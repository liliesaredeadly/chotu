import type { Overview } from '@chotu/contracts';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui';
import type { Copy, Locale } from '@/lib/i18n';
import { SummaryCards } from './summary-cards';

/** Read-only overview values; a page of entries never stands in for a full-book total. */
export function ReportsView({
  overview,
  copy,
  locale,
  signedIn,
  onOpenLedger,
}: {
  overview: Overview | null;
  copy: Copy;
  locale: Locale;
  signedIn: boolean;
  onOpenLedger: () => void;
}) {
  return (
    <div className="report-grid">
      <SummaryCards overview={overview} copy={copy} locale={locale} signedIn={signedIn} />
      <p className="field-hint">{copy.reportPeriod}</p>
      <section className="surface report-ledger-card">
        <span className="quick-action-icon">
          <Icon name="book" size={30} />
        </span>
        <div>
          <h2>{copy.reportBookTitle}</h2>
          <p>{copy.reportBookHint}</p>
        </div>
        <Button onClick={onOpenLedger}>
          {copy.openLedger}
          <Icon name="chevron" size={17} />
        </Button>
      </section>
    </div>
  );
}
