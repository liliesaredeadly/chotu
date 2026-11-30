'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Customer, EntryKind, LedgerEntry, Page } from '@chotu/contracts';
import { api, ApiError } from '@/lib/api';

interface ProfileState {
  request: object | null;
  customer: Customer | null;
  entries: Page<LedgerEntry> | null;
  pending: boolean;
  error: ApiError | null;
}

/** The parent keys this hook's component by authenticated owner and customer ID. */
export function useCustomerProfile(
  customerId: string,
  token: string,
  kind: EntryKind | undefined,
  offset: number,
  online: boolean,
) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<ProfileState>({
    request: null,
    customer: null,
    entries: null,
    pending: false,
    error: null,
  });
  const request = useMemo(
    () => ({ customerId, token, kind, offset, online, revision }),
    [customerId, token, kind, offset, online, revision],
  );
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const visible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [refresh]);

  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    const path = `/v1/customers/${encodeURIComponent(customerId)}`;
    async function load() {
      setState((previous) => ({ ...previous, request, entries: null, pending: true, error: null }));
      try {
        const [customer, entries] = await Promise.all([
          api<Customer>(path, token, { signal: controller.signal }),
          api<Page<LedgerEntry>>(
            `${path}/entries?limit=20&offset=${offset}${kind ? `&kind=${kind}` : ''}`,
            token,
            { signal: controller.signal },
          ),
        ]);
        if (!controller.signal.aborted)
          setState((previous) =>
            previous.request === request
              ? { request, customer, entries, pending: false, error: null }
              : previous,
          );
      } catch (failure) {
        if (controller.signal.aborted) return;
        const error =
          failure instanceof ApiError ? failure : new ApiError('SERVICE_UNAVAILABLE', 503);
        const clear = [401, 403, 404].includes(error.status);
        setState((previous) =>
          previous.request === request
            ? {
                request,
                customer: clear ? null : previous.customer,
                entries: null,
                pending: false,
                error,
              }
            : previous,
        );
      }
    }
    void load();
    return () => controller.abort();
  }, [request, customerId, token, kind, offset, online]);

  const current = state.request === request;
  return {
    customer: state.customer,
    entries: current ? state.entries : null,
    error: current ? state.error : null,
    busy: online && (!current || state.pending),
    refresh,
  };
}
