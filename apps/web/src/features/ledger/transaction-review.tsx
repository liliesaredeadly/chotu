'use client';

import { useEffect, useRef, useState } from 'react';
import type { CreateEntry, Customer, EntryReconciliation, LedgerEntry } from '@chotu/contracts';
import { Button } from '@/components/ui';
import { ChotuMascot } from '@/components/chotu-mascot';
import type { Copy, Locale } from '@/lib/i18n';
import { currency } from '@/lib/money';
import { api, ApiError } from '@/lib/api';
import { writeError } from '@/lib/form-errors';
import {
  operationKey,
  acknowledgeOperation,
  operationIsUnresolved,
  retainOperationOutcome,
} from './pending-operations';
import { ReceiptCard } from './receipt-card';
import { AuthDialog } from '@/features/auth/auth-dialog';
import { isAuthConfigured } from '@/features/auth/client';

export function TransactionReview({
  draft,
  customer,
  token,
  ownerId,
  copy,
  locale,
  onBack,
  onCancel,
  onSaved,
  onNew,
  onBusyChange,
}: {
  draft: CreateEntry;
  customer: Customer;
  token: string;
  ownerId: string;
  copy: Copy;
  locale: Locale;
  onBack: () => void;
  onCancel?: () => void;
  onSaved: (entry: LedgerEntry) => void;
  onNew: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [receipt, setReceipt] = useState<LedgerEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [uncertain, setUncertain] = useState(() => operationIsUnresolved(ownerId, draft));
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [notSaved, setNotSaved] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    onBusyChange(busy || uncertain);
  }, [busy, uncertain, onBusyChange]);
  useEffect(() => {
    if (!busy && !uncertain) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [busy, uncertain]);
  async function confirm() {
    if (inFlight.current || receipt) return;
    if (!navigator.onLine) {
      setError(copy.offline);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    onBusyChange(true);
    setError('');
    setNotSaved(false);
    const key = operationKey(ownerId, draft);
    try {
      const entry = await api<LedgerEntry>('/v1/entries', token, {
        method: 'POST',
        body: draft,
        idempotencyKey: key,
      });
      acknowledgeOperation(ownerId, draft, key);
      if (!mounted.current) return;
      setReceipt(entry);
      setUncertain(false);
      onSaved(entry);
    } catch (failure) {
      const stillUnresolved = retainOperationOutcome(ownerId, draft, failure, key);
      if (!mounted.current) return;
      setUncertain(stillUnresolved);
      setNeedsSignIn(failure instanceof ApiError && failure.status === 401);
      setError(
        failure instanceof ApiError && failure.code === 'IDEMPOTENCY_CONFLICT'
          ? copy.idempotencyConflict
          : writeError(failure, copy, 'entry'),
      );
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setBusy(false);
        onBusyChange(operationIsUnresolved(ownerId, draft));
      }
    }
  }
  async function reconcile() {
    if (inFlight.current || receipt) return;
    if (!navigator.onLine) {
      setError(copy.offline);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    onBusyChange(true);
    setError('');
    const key = operationKey(ownerId, draft);
    try {
      const result = await api<EntryReconciliation>('/v1/entries/reconcile', token, {
        method: 'POST',
        body: { customerId: draft.customerId, idempotencyKey: key },
      });
      // The backend either returns the saved receipt or retires the unused key.
      // A delayed original request cannot save after a not_saved response.
      acknowledgeOperation(ownerId, draft, key);
      if (!mounted.current) return;
      setUncertain(false);
      setNeedsSignIn(false);
      if (result.status === 'saved') {
        setReceipt(result.entry);
        onSaved(result.entry);
      } else {
        setNotSaved(true);
      }
    } catch (failure) {
      retainOperationOutcome(ownerId, draft, failure, key);
      if (!mounted.current) return;
      setNeedsSignIn(failure instanceof ApiError && failure.status === 401);
      setError(writeError(failure, copy, 'entry'));
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setBusy(false);
        onBusyChange(operationIsUnresolved(ownerId, draft));
      }
    }
  }
  if (receipt)
    return (
      <div className="form-stack">
        <ReceiptCard entry={receipt} copy={copy} locale={locale} />
        <Button onClick={onNew}>{copy.recordAnother}</Button>
      </div>
    );
  return (
    <section className="transaction-review form-stack" aria-label={copy.reviewTransaction}>
      <div className="confirmation-speaker">
        <ChotuMascot size="small" />
        <div>
          <p className="eyebrow">{copy.reviewTransaction}</p>
          <h3>{customer.name}</h3>
          <p className="field-hint">
            {customer.customerCode} {customer.phone ? `· ${customer.phone}` : ''}
          </p>
        </div>
      </div>
      <div className="confirmation-amount">
        <span>
          {draft.kind === 'payment'
            ? copy.payment
            : draft.kind === 'adjustment'
              ? copy.adjustment
              : copy.udhaar}
        </span>
        <strong>{currency(draft.amountPaise, locale)}</strong>
      </div>
      <dl className="receipt-details">
        <div>
          <dt>{copy.transactionDate}</dt>
          <dd>{draft.transactionDate || copy.todayIst}</dd>
        </div>
        {draft.adjustmentDirection && (
          <div>
            <dt>{copy.adjustmentDirection}</dt>
            <dd>
              {draft.adjustmentDirection === 'increase'
                ? copy.increaseBalance
                : copy.decreaseBalance}
            </dd>
          </div>
        )}
        {draft.note && (
          <div className="receipt-wide">
            <dt>{draft.kind === 'adjustment' ? copy.correctionReason : copy.note}</dt>
            <dd>{draft.note}</dd>
          </div>
        )}
        {draft.correctsEntryId && (
          <div className="receipt-wide">
            <dt>{copy.correctsEntry}</dt>
            <dd>{draft.correctsEntryId}</dd>
          </div>
        )}
      </dl>
      <p className="confirmation-note">{copy.confirmationHint}</p>
      {notSaved && (
        <p className="field-hint" role="status">
          {copy.transactionNotSaved}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        {uncertain && error !== copy.uncertain && (
          <p className="field-hint" role="status">
            {copy.uncertain}
          </p>
        )}
        {uncertain && (
          <Button variant="secondary" onClick={reconcile} disabled={busy}>
            {copy.checkTransactionResult}
          </Button>
        )}
        {needsSignIn && isAuthConfigured() && (
          <Button variant="secondary" onClick={() => setSignInOpen(true)}>
            {copy.signin}
          </Button>
        )}
        {isAuthConfigured() && (
          <AuthDialog open={signInOpen} onClose={() => setSignInOpen(false)} copy={copy} />
        )}
        <Button variant="secondary" onClick={onBack} disabled={busy || uncertain}>
          {copy.editTransaction}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={busy || uncertain}>
            {copy.cancelTransaction}
          </Button>
        )}
        <Button onClick={confirm} busy={busy}>
          {uncertain ? copy.retrySameTransaction : copy.confirmAndSave}
        </Button>
      </div>
    </section>
  );
}
