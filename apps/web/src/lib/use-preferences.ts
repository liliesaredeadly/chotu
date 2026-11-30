'use client';

import { useSyncExternalStore } from 'react';
import type { Locale } from './i18n';

let volatileLocale: Locale | undefined;
function subscribeLocale(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('chotu-locale', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('chotu-locale', callback);
  };
}
function localeSnapshot(): Locale {
  try {
    return localStorage.getItem('chotu.locale') === 'hi' ? 'hi' : 'en';
  } catch {
    return volatileLocale || 'en';
  }
}
export function useLocale() {
  const locale = useSyncExternalStore(subscribeLocale, localeSnapshot, () => 'en' as Locale);
  function setLocale(next: Locale) {
    volatileLocale = next;
    try {
      localStorage.setItem('chotu.locale', next);
    } catch {
      /* Persistence is optional. */
    }
    window.dispatchEvent(new Event('chotu-locale'));
  }
  return [locale, setLocale] as const;
}
function subscribeClock(callback: () => void) {
  const timer = window.setInterval(callback, 60_000);
  document.addEventListener('visibilitychange', callback);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', callback);
  };
}
export function useToday(locale: Locale) {
  return useSyncExternalStore(
    subscribeClock,
    () =>
      new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      }).format(new Date()),
    () => '',
  );
}
