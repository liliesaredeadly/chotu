import type { LedgerEntry } from '@chotu/contracts';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui';
import type { Copy, Locale } from '@/lib/i18n';
import { currency, dateTime } from '@/lib/money';

export function EntryList({
  entries,
  copy,
  locale,
  onCorrect,
}: {
  entries: LedgerEntry[];
  copy: Copy;
  locale: Locale;
  onCorrect?: (entry: LedgerEntry) => void;
}) {
  return (
    <ul className="entry-list">
      {entries.map((entry) => (
        <li key={entry.id} className="entry-row">
          <span className={`entry-symbol ${entry.kind}`}>
            <Icon name={entry.kind === 'payment' ? 'wallet' : 'book'} size={20} />
          </span>
          <div className="entry-person">
            <strong>{entry.customerName}</strong>
            <span>
              {entry.kind === 'payment'
                ? copy.payment
                : entry.kind === 'adjustment'
                  ? copy.adjustment
                  : copy.udhaar}
              {entry.note ? ` · ${entry.note}` : ''}
              {entry.correctsEntryId ? ` · ${copy.correctsEntry}: ${entry.correctsEntryId}` : ''}
            </span>
          </div>
          <div className="entry-value">
            <strong className={entry.kind === 'payment' ? 'payment-text' : ''}>
              {entry.balanceChangePaise < 0 ? '−' : '+'}
              {currency(entry.amountPaise, locale)}
            </strong>
            <time dateTime={entry.createdAt}>
              {entry.transactionDate} · {dateTime(entry.createdAt, locale)} IST
            </time>
            {entry.currentBalancePaise !== null && (
              <span className="entry-balance">
                {copy.balanceAfterEntry}: {currency(entry.currentBalancePaise, locale)}
              </span>
            )}
            {onCorrect && (
              <Button variant="ghost" className="entry-correct" onClick={() => onCorrect(entry)}>
                {copy.correctEntry}
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
