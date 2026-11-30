'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChotuMascot } from '@/components/chotu-mascot';
import { Button } from '@/components/ui';
import { getAuthClient } from '@/features/auth/client';
import { createEmailLinkCompletion } from '@/features/auth/email-link';
import { dictionaries } from '@/lib/i18n';
import { useLocale } from '@/lib/use-preferences';

export function AuthCallback() {
  const router = useRouter();
  const [locale] = useLocale();
  const copy = dictionaries[locale];
  const [failed, setFailed] = useState(false);
  const complete = useRef<ReturnType<typeof createEmailLinkCompletion> | null>(null);

  useEffect(() => {
    let active = true;
    complete.current ??= createEmailLinkCompletion({
      href: window.location.href,
      clearUrl: () => window.history.replaceState(window.history.state, '', '/auth/callback'),
      exchangeCode: async (code) => {
        const client = await getAuthClient();
        const { data, error } = await client.auth.exchangeCodeForSession(code);
        if (error || !data.session) throw new Error('Sign-in link verification failed');
      },
    });
    void complete.current().then(
      () => {
        if (active) router.replace('/');
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main
      lang={locale === 'hi' ? 'hi-IN' : 'en-IN'}
      aria-busy={!failed}
      style={{ minHeight: '100svh', display: 'grid', placeItems: 'center', padding: 24 }}
    >
      <section className="surface empty-state" style={{ width: '100%', maxWidth: 440 }}>
        <ChotuMascot size="medium" className="empty-mascot" />
        <h1>{copy.signin}</h1>
        {failed ? (
          <>
            <p className="form-error" role="alert">
              {copy.authCallbackError}
            </p>
            <Button onClick={() => router.replace('/')}>{copy.returnToChotu}</Button>
          </>
        ) : (
          <p role="status">
            <span className="spinner" aria-hidden="true" /> {copy.authCallbackLoading}
          </p>
        )}
      </section>
    </main>
  );
}
