'use client';
import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateEntry, Customer, LedgerEntry, AdjustmentDirection } from '@chotu/contracts';
import { Button, Dialog, Field, Select } from '@/components/ui';
import type { Copy, Locale } from '@/lib/i18n';
import { api } from '@/lib/api';
import { currency, parseRupees } from '@/lib/money';
import { todayIstDate } from '@/lib/transaction-date';
import { TransactionReview } from './transaction-review';

export function CorrectionDialog({
  entry,
  open,
  token,
  ownerId,
  copy,
  locale,
  onClose,
  onSaved,
}: {
  entry: LedgerEntry;
  open: boolean;
  token: string;
  ownerId: string;
  copy: Copy;
  locale: Locale;
  onClose: () => void;
  onSaved: () => void;
}) {
  const id = useId();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [direction, setDirection] = useState<AdjustmentDirection>('decrease');
  const [errors, setErrors] = useState<{ amount?: string; reason?: string }>({});
  const [draft, setDraft] = useState<CreateEntry | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api<Customer>(`/v1/customers/${entry.customerId}`, token, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) {
          setCustomer(value);
          setLoadError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [open, token, entry.customerId, revision]);
  function review(event: FormEvent) {
    event.preventDefault();
    const paise = parseRupees(amount);
    const next = {
      amount: paise === null ? copy.invalidAmount : undefined,
      reason: !reason.trim() || reason.trim().length > 500 ? copy.invalidReason : undefined,
    };
    setErrors(next);
    if (next.amount || next.reason) {
      document.getElementById(next.amount ? `${id}-amount` : `${id}-reason`)?.focus();
      return;
    }
    if (!customer || paise === null) return;
    setDraft({
      customerId: entry.customerId,
      kind: 'adjustment',
      amountPaise: paise,
      note: reason.trim(),
      adjustmentDirection: direction,
      correctsEntryId: entry.id,
      transactionDate: todayIstDate(),
    });
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={copy.correctEntry}
      closeLabel={copy.cancel}
      busy={busy}
    >
      <div className="dialog-body">
        {draft && customer ? (
          <TransactionReview
            draft={draft}
            customer={customer}
            token={token}
            ownerId={ownerId}
            copy={copy}
            locale={locale}
            onBack={() => setDraft(null)}
            onCancel={onClose}
            onSaved={onSaved}
            onNew={() => {
              setDraft(null);
              setAmount('');
              setReason('');
              onClose();
            }}
            onBusyChange={setBusy}
          />
        ) : (
          <form className="form-stack" noValidate onSubmit={review}>
            <div className="correction-reference">
              <strong>
                {entry.customerName} · {currency(entry.amountPaise, locale)}
              </strong>
              <p>{copy.correctionHint}</p>
              <small>{entry.id}</small>
            </div>
            {loadError && (
              <div className="form-error" role="alert">
                {copy.error}
                <Button variant="secondary" onClick={() => setRevision((value) => value + 1)}>
                  {copy.retry}
                </Button>
              </div>
            )}
            <Select
              label={copy.adjustmentDirection}
              value={direction}
              onChange={(event) => setDirection(event.target.value as AdjustmentDirection)}
            >
              <option value="decrease">{copy.decreaseBalance}</option>
              <option value="increase">{copy.increaseBalance}</option>
            </Select>
            <Field
              id={`${id}-amount`}
              label={copy.amount}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
              maxLength={10}
              error={errors.amount}
              required
            />
            <Field
              id={`${id}-reason`}
              label={copy.correctionReason}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              error={errors.reason}
              required
            />
            <Button type="submit" disabled={!customer || loadError}>
              {copy.reviewTransaction}
            </Button>
          </form>
        )}
      </div>
    </Dialog>
  );
}
