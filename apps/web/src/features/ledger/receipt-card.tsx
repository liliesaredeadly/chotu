import type { LedgerEntry } from '@chotu/contracts';
import { Icon } from '@/components/icon';
import type { Copy, Locale } from '@/lib/i18n';
import { currency, dateTime } from '@/lib/money';

export function ReceiptCard({
  entry,
  copy,
  locale,
}: {
  entry: LedgerEntry;
  copy: Copy;
  locale: Locale;
}) {
  return (
    <section className="receipt-card" aria-label={copy.transactionReceipt}>
      <div className="receipt-heading">
        <span className="receipt-check">
          <Icon name="check" size={24} />
        </span>
        <div>
          <h3>{copy.transactionSaved}</h3>
          <p>{copy.transactionReceipt}</p>
        </div>
      </div>
      <div className="receipt-amount">
        <span>
          {entry.kind === 'udhaar'
            ? copy.udhaar
            : entry.kind === 'payment'
              ? copy.payment
              : copy.adjustment}
        </span>
        <strong>{currency(entry.amountPaise, locale)}</strong>
        <p>{entry.customerName}</p>
      </div>
      <dl className="receipt-details">
        <div>
          <dt>{copy.previousBalance}</dt>
          <dd>
            {entry.previousBalancePaise === null
              ? copy.balanceUnavailable
              : currency(entry.previousBalancePaise, locale)}
          </dd>
        </div>
        <div>
          <dt>{copy.newPurchases}</dt>
          <dd>{currency(entry.kind === 'udhaar' ? entry.amountPaise : 0, locale)}</dd>
        </div>
        <div>
          <dt>{copy.payments}</dt>
          <dd>{currency(entry.kind === 'payment' ? entry.amountPaise : 0, locale)}</dd>
        </div>
        {entry.kind === 'adjustment' && (
          <div>
            <dt>{copy.adjustment}</dt>
            <dd>
              {entry.adjustmentDirection === 'decrease' ? '−' : '+'}
              {currency(entry.amountPaise, locale)}
            </dd>
          </div>
        )}
        <div className="receipt-total">
          <dt>{copy.balanceAfterEntry}</dt>
          <dd>
            {entry.currentBalancePaise === null
              ? copy.balanceUnavailable
              : currency(entry.currentBalancePaise, locale)}
          </dd>
        </div>
        <div>
          <dt>{copy.transactionDate}</dt>
          <dd>{entry.transactionDate}</dd>
        </div>
        <div>
          <dt>{copy.recordedAt}</dt>
          <dd>{dateTime(entry.createdAt, locale)} IST</dd>
        </div>
        {entry.note && (
          <div className="receipt-wide">
            <dt>{entry.kind === 'adjustment' ? copy.correctionReason : copy.note}</dt>
            <dd>{entry.note}</dd>
          </div>
        )}
        <div className="receipt-wide">
          <dt>{copy.receiptId}</dt>
          <dd>{entry.id}</dd>
        </div>
        {entry.correctsEntryId && (
          <div className="receipt-wide">
            <dt>{copy.correctsEntry}</dt>
            <dd>{entry.correctsEntryId}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
