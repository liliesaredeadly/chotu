import type { Overview } from '@chotu/contracts';
import { Icon, type IconName } from '@/components/icon';
import type { Copy, Locale } from '@/lib/i18n';
import { currency } from '@/lib/money';

export function SummaryCards({
  overview,
  copy,
  locale,
  signedIn,
}: {
  overview: Overview | null;
  copy: Copy;
  locale: Locale;
  signedIn: boolean;
}) {
  const summary = overview?.summary;
  const cards: { key: string; label: string; hint: string; value: string; icon: IconName }[] = [
    {
      key: 'udhaar',
      label: copy.outstanding,
      hint: copy.outstandingHint,
      value: summary ? currency(summary.outstandingPaise, locale) : '—',
      icon: 'book',
    },
    {
      key: 'today',
      label: copy.todayUdhaar,
      hint: copy.todayUdhaarHint,
      value: summary ? currency(summary.todayUdhaarPaise, locale) : '—',
      icon: 'calendar',
    },
    {
      key: 'customers',
      label: copy.customerCount,
      hint: copy.customerHint,
      value: summary
        ? summary.customerCount.toLocaleString(locale === 'hi' ? 'hi-IN' : 'en-IN')
        : '—',
      icon: 'customers',
    },
    {
      key: 'payments',
      label: copy.received,
      hint: copy.paymentsPeriod,
      value: summary ? currency(summary.receivedThisMonthPaise, locale) : '—',
      icon: 'wallet',
    },
  ];
  return (
    <section className="summary-grid" aria-label={copy.reportSummary}>
      {cards.map((card) => (
        <article key={card.key} className={`summary-card summary-${card.key}`}>
          <div className="summary-label">
            <span>{card.label}</span>
            <span className="summary-icon">
              <Icon name={card.icon} />
            </span>
          </div>
          <strong className="summary-number">{card.value}</strong>
          <p className="summary-hint">
            {summary ? card.hint : signedIn ? copy.figuresUnavailable : copy.privateNote}
          </p>
        </article>
      ))}
    </section>
  );
}
