import { normalizeIndianMobile } from '@chotu/contracts';
import type { Customer, LedgerEntry, Page } from '@chotu/contracts';
import type { Copy, Locale } from '@/lib/i18n';
import { currency, dateTime } from '@/lib/money';

/** A bounded statement from real API responses. The account balance is never summed here. */
export function ledgerMessage(
  customer: Customer,
  entries: Page<LedgerEntry>,
  checkedAt: string,
  locale: Locale,
  copy: Copy,
): string {
  const displayed = entries.items.slice(0, 20);
  const range = copy.statementRange
    .replace('{shown}', String(displayed.length))
    .replace('{total}', String(entries.total));
  return [
    `CHOTU · ${customer.customerCode}`,
    customer.name.replace(/\s+/g, ' ').trim(),
    `${copy.statementBalance}: ${currency(customer.balancePaise, locale)}`,
    `${copy.statementChecked}: ${dateTime(checkedAt, locale)} · IST`,
    '',
    copy.statementRecent,
    range,
    ...displayed.map((entry) => {
      const kind =
        entry.kind === 'payment'
          ? copy.payment
          : entry.kind === 'adjustment'
            ? copy.adjustment
            : copy.udhaar;
      const sign = entry.balanceChangePaise < 0 ? '−' : '+';
      const note = entry.note?.replace(/\s+/g, ' ').trim();
      const shortNote = note
        ? ` · ${Array.from(note).slice(0, 70).join('')}${Array.from(note).length > 70 ? '…' : ''}`
        : '';
      return `${entry.transactionDate} · ${kind} · ${sign}${currency(entry.amountPaise, locale)}${shortNote}`;
    }),
  ].join('\n');
}

/** Opens a prefilled composer; it does not send or report delivery. */
export function whatsAppLedgerUrl(phone: string | null, message: string): string | null {
  if (!phone) return null;
  const canonical = normalizeIndianMobile(phone);
  if (!canonical) return null;
  return `https://wa.me/${canonical.slice(1)}?text=${encodeURIComponent(message)}`;
}
