'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateEntry, Customer, Page } from '@chotu/contracts';
import { Button, Dialog, Field, Pagination, Select } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import type { Copy, Locale } from '@/lib/i18n';
import { currency, parseRupees } from '@/lib/money';
import { isValidTransactionDate, todayIstDate } from '@/lib/transaction-date';
import { TransactionReview } from './transaction-review';

interface EntryDialogProps {
  initialKind?: 'udhaar' | 'payment';
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  token: string;
  ownerId: string;
  copy: Copy;
  locale: Locale;
}

export function EntryDialog({
  initialKind = 'udhaar',
  open,
  onClose,
  onSaved,
  token,
  ownerId,
  copy,
  locale,
}: EntryDialogProps) {
  const id = useId();
  const submitting = useRef(false);
  const [review, setReview] = useState<{ draft: CreateEntry; customer: Customer } | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [kind, setKind] = useState<'udhaar' | 'payment'>(initialKind);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [transactionDate, setTransactionDate] = useState('');
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [customers, setCustomers] = useState<Page<Customer> | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [errors, setErrors] = useState<{
    customer?: string;
    amount?: string;
    note?: string;
    date?: string;
  }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !token) return;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setLoadError('');
      try {
        const page = await api<Page<Customer>>(`/v1/customers?limit=20&offset=${offset}`, token, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setCustomers(page);
      } catch (failure) {
        if (!controller.signal.aborted)
          setLoadError(
            failure instanceof ApiError && failure.status === 401
              ? copy.sessionExpired
              : copy.error,
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [open, token, offset, reload, copy.sessionExpired, copy.error]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const amountPaise = parseRupees(amount);
    const nextErrors = {
      customer: !customer ? copy.invalidCustomer : undefined,
      amount: amountPaise === null ? copy.invalidAmount : undefined,
      note: note.trim().length > 500 ? copy.invalidNote : undefined,
      date:
        transactionDate && !isValidTransactionDate(transactionDate)
          ? copy.invalidTransactionDate
          : undefined,
    };
    setErrors(nextErrors);
    const first = nextErrors.customer
      ? `${id}-customer`
      : nextErrors.amount
        ? `${id}-amount`
        : nextErrors.note
          ? `${id}-note`
          : nextErrors.date
            ? `${id}-date`
            : null;
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    if (!customer || amountPaise === null) return;
    if (!token) {
      setError(copy.sessionExpired);
      return;
    }
    if (!navigator.onLine) {
      setError(copy.offline);
      return;
    }
    const body: CreateEntry = {
      customerId: customer.id,
      kind,
      amountPaise,
      ...(note.trim() ? { note: note.trim() } : {}),
      transactionDate: transactionDate || todayIstDate(),
    };
    setError('');
    setReview({ draft: body, customer });
  }

  function close() {
    if (submitting.current) return;
    setError('');
    setErrors({});
    onClose();
  }

  const items = customers?.items || [];
  const selectedOutsidePage = customer && !items.some((item) => item.id === customer.id);
  return (
    <Dialog
      open={open}
      onClose={close}
      title={copy.recordEntry}
      closeLabel={copy.cancel}
      busy={busy}
    >
      {review ? (
        <div className="dialog-body">
          <TransactionReview
            draft={review.draft}
            customer={review.customer}
            token={token}
            ownerId={ownerId}
            copy={copy}
            locale={locale}
            onBack={() => setReview(null)}
            onCancel={close}
            onSaved={() => {
              setErrors({});
              onSaved();
            }}
            onNew={() => {
              setReview(null);
              setAmount('');
              setNote('');
              setTransactionDate('');
            }}
            onBusyChange={(value) => {
              submitting.current = value;
              setBusy(value);
            }}
          />
        </div>
      ) : (
        <form
          className="dialog-body form-stack"
          noValidate
          onSubmit={submit}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
          }}
        >
          <Select
            id={`${id}-customer`}
            label={copy.customer}
            error={errors.customer}
            hint={copy.selectHint}
            value={customer?.id || ''}
            onChange={(event) => {
              const selected = items.find((item) => item.id === event.target.value);
              setCustomer(selected || null);
            }}
            disabled={busy || loading || !!loadError}
            required
            autoFocus
          >
            <option value="">{copy.chooseCustomer}</option>
            {selectedOutsidePage && (
              <option value={customer.id}>
                {customer.name} · {currency(customer.balancePaise, locale)}
              </option>
            )}
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {currency(item.balancePaise, locale)}
              </option>
            ))}
          </Select>
          {loading && (
            <p className="field-hint" role="status">
              {copy.loading}
            </p>
          )}
          {loadError && (
            <div className="form-error" role="alert">
              <p>{loadError}</p>
              <Button variant="secondary" onClick={() => setReload((value) => value + 1)}>
                {copy.retry}
              </Button>
            </div>
          )}
          {!loading && !loadError && customers?.total === 0 && (
            <p className="field-hint">{copy.noCustomersHint}</p>
          )}
          {customers && (
            <Pagination
              offset={offset}
              total={customers.total}
              limit={20}
              onChange={setOffset}
              previous={copy.previous}
              next={copy.next}
              page={copy.page}
              of={copy.of}
              disabled={busy || loading}
            />
          )}
          <fieldset className="entry-kind" disabled={busy}>
            <legend>{copy.entryType}</legend>
            <div className="radio-options">
              <label className="radio-option">
                <input
                  type="radio"
                  name={`${id}-kind`}
                  value="udhaar"
                  checked={kind === 'udhaar'}
                  onChange={() => setKind('udhaar')}
                />
                {copy.udhaar}
              </label>
              <label className="radio-option">
                <input
                  type="radio"
                  name={`${id}-kind`}
                  value="payment"
                  checked={kind === 'payment'}
                  onChange={() => setKind('payment')}
                />
                {copy.payment}
              </label>
            </div>
          </fieldset>
          <Field
            id={`${id}-amount`}
            label={copy.amount}
            hint={copy.amountHint}
            error={errors.amount}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            maxLength={10}
            autoComplete="off"
            required
            disabled={busy}
          />
          <Field
            id={`${id}-note`}
            label={copy.note}
            hint={copy.noteHint}
            error={errors.note}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            disabled={busy}
          />
          <Field
            id={`${id}-date`}
            label={copy.transactionDate}
            hint={copy.todayIst}
            type="date"
            min="2000-01-01"
            value={transactionDate}
            onChange={(event) => setTransactionDate(event.target.value)}
            error={errors.date}
          />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <Button variant="secondary" onClick={close} disabled={busy}>
              {copy.cancel}
            </Button>
            <Button type="submit" busy={busy} disabled={loading || !!loadError || !customer}>
              {copy.reviewTransaction}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
