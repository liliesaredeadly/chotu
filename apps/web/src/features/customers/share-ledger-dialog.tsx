'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Customer, LedgerEntry, Page } from '@chotu/contracts';
import { Button, Dialog } from '@/components/ui';
import { Icon } from '@/components/icon';
import { api, ApiError } from '@/lib/api';
import type { Copy, Locale } from '@/lib/i18n';
import { ledgerMessage, whatsAppLedgerUrl } from './share-ledger';

interface StatementState {
  request: object | null;
  customer: Customer | null;
  entries: Page<LedgerEntry> | null;
  checkedAt: string;
  pending: boolean;
  error: ApiError | null;
}

export function ShareLedgerDialog({
  open,
  onClose,
  customerId,
  token,
  copy,
  locale,
  online,
}: {
  open: boolean;
  onClose: () => void;
  customerId: string;
  token: string;
  copy: Copy;
  locale: Locale;
  online: boolean;
}) {
  const [revision, setRevision] = useState(0);
  const request = useMemo(
    () => ({ open, customerId, token, online, revision }),
    [open, customerId, token, online, revision],
  );
  const [state, setState] = useState<StatementState>({
    request: null,
    customer: null,
    entries: null,
    checkedAt: '',
    pending: false,
    error: null,
  });
  useEffect(() => {
    if (!open || !online) return;
    const controller = new AbortController();
    async function load() {
      setState({
        request,
        customer: null,
        entries: null,
        checkedAt: '',
        pending: true,
        error: null,
      });
      try {
        const path = `/v1/customers/${encodeURIComponent(customerId)}`;
        const [customer, entries] = await Promise.all([
          api<Customer>(path, token, { signal: controller.signal }),
          api<Page<LedgerEntry>>(`${path}/entries?limit=20&offset=0`, token, {
            signal: controller.signal,
          }),
        ]);
        if (!controller.signal.aborted)
          setState({
            request,
            customer,
            entries,
            checkedAt: new Date().toISOString(),
            pending: false,
            error: null,
          });
      } catch (failure) {
        if (!controller.signal.aborted)
          setState({
            request,
            customer: null,
            entries: null,
            checkedAt: '',
            pending: false,
            error: failure instanceof ApiError ? failure : new ApiError('SERVICE_UNAVAILABLE', 503),
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [open, online, request, customerId, token]);
  const current = state.request === request;
  const busy = open && online && (!current || state.pending);
  const error = current ? state.error : null;
  const message =
    current && online && state.customer && state.entries && !error
      ? ledgerMessage(state.customer, state.entries, state.checkedAt, locale, copy)
      : '';
  const url = message && state.customer ? whatsAppLedgerUrl(state.customer.phone, message) : null;
  return (
    <Dialog open={open} onClose={onClose} title={copy.sharePreview} closeLabel={copy.cancel}>
      <div className="dialog-body form-stack ledger-share-dialog">
        <p className="share-introduction">
          <Icon name="whatsapp" size={24} />
          {copy.shareHint}
        </p>
        {!online && (
          <p className="form-error" role="alert">
            {copy.offline}
          </p>
        )}
        {busy && (
          <div className="loading-state" role="status">
            <span className="spinner" />
            {copy.loading}
          </div>
        )}
        {error && (
          <div className="form-error" role="alert">
            <p>
              {error.status === 401 || error.status === 403
                ? copy.sessionExpired
                : error.status === 404
                  ? copy.customerNotFound
                  : copy.error}
            </p>
            <Button
              variant="secondary"
              onClick={() => setRevision((value) => value + 1)}
              disabled={!online}
            >
              {copy.retry}
            </Button>
          </div>
        )}
        {!!message && (
          <pre className="ledger-share-preview" tabIndex={0}>
            {message}
          </pre>
        )}
        {!!message && !url && <p className="form-error">{copy.sharePhoneMissing}</p>}
        <p className="field-hint">{copy.shareNotSent}</p>
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            {copy.cancel}
          </Button>
          {url && !busy && !error && online ? (
            <a
              className="button primary whatsapp-composer"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
            >
              <Icon name="whatsapp" size={20} />
              {copy.openWhatsApp}
            </a>
          ) : (
            <Button disabled>
              <Icon name="whatsapp" size={20} />
              {copy.openWhatsApp}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
