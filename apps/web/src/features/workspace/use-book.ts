'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type {
  Customer,
  CustomerBalanceFilter,
  LedgerEntry,
  Overview,
  Page,
  Readiness,
} from '@chotu/contracts';
import { api, ApiError, readiness } from '@/lib/api';

export type Panel = 'overview' | 'customers' | 'assistant' | 'ledger' | 'reports' | 'settings';
function subscribeOnline(notify: () => void) {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
}
const onlineSnapshot = () => navigator.onLine;
const serverOnlineSnapshot = () => true;

interface BookRequest {
  ownerId: string | undefined;
  token: string | undefined;
  panel: Panel;
  query: string;
  customerOffset: number;
  balanceFilter: CustomerBalanceFilter;
  entryOffset: number;
  version: number;
  online: boolean;
}

interface BookSnapshot {
  ownerId: string | undefined;
  request: BookRequest | null;
  overview: Overview | null;
  customers: { key: string; data: Page<Customer> } | null;
  entries: { offset: number; data: Page<LedgerEntry> } | null;
  pending: boolean;
  error: ApiError | null;
}

const emptyBook: BookSnapshot = {
  ownerId: undefined,
  request: null,
  overview: null,
  customers: null,
  entries: null,
  pending: false,
  error: null,
};

export function useBook(
  token: string | undefined,
  ownerId: string | undefined,
  panel: Panel,
  query: string,
  customerOffset: number,
  entryOffset: number,
  balanceFilter: CustomerBalanceFilter = 'all',
) {
  const [version, setVersion] = useState(0);
  const [healthState, setHealthState] = useState<{
    version: number;
    value: Readiness | null;
    pending: boolean;
    error: boolean;
  }>({ version: -1, value: null, pending: false, error: false });
  const [snapshot, setSnapshot] = useState<BookSnapshot>(emptyBook);
  const online = useSyncExternalStore(subscribeOnline, onlineSnapshot, serverOnlineSnapshot);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  const request = useMemo<BookRequest>(
    () => ({
      ownerId,
      token,
      panel,
      query,
      customerOffset,
      entryOffset,
      balanceFilter,
      version,
      online,
    }),
    [ownerId, token, panel, query, customerOffset, entryOffset, balanceFilter, version, online],
  );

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
    async function loadHealth() {
      setHealthState((previous) => ({ ...previous, version, pending: true, error: false }));
      try {
        const value = await readiness(controller.signal);
        if (!controller.signal.aborted) {
          setHealthState({ version, value, pending: false, error: false });
        }
      } catch {
        if (!controller.signal.aborted) {
          setHealthState({ version, value: null, pending: false, error: true });
        }
      }
    }
    void loadHealth();
    return () => controller.abort();
  }, [version, online]);

  useEffect(() => {
    if (!request.ownerId || !request.token || !request.online) return;
    const controller = new AbortController();
    const currentOwnerId = request.ownerId;
    const currentToken = request.token;
    async function loadBook() {
      // Keep same-owner data readable during refresh. A new account starts with an empty book.
      setSnapshot((previous) => ({
        ...(previous.ownerId === currentOwnerId ? previous : emptyBook),
        ownerId: currentOwnerId,
        request,
        pending: true,
        error: previous.ownerId === currentOwnerId ? previous.error : null,
      }));
      try {
        const overviewRequest = api<Overview>('/v1/overview', currentToken, {
          signal: controller.signal,
        });
        const panelRequest =
          request.panel === 'customers'
            ? api<Page<Customer>>(
                `/v1/customers?limit=20&offset=${request.customerOffset}&search=${encodeURIComponent(request.query)}&balance=${request.balanceFilter}`,
                currentToken,
                { signal: controller.signal },
              )
            : request.panel === 'ledger'
              ? api<Page<LedgerEntry>>(
                  `/v1/entries?limit=20&offset=${request.entryOffset}`,
                  currentToken,
                  { signal: controller.signal },
                )
              : Promise.resolve(null);
        const [overview, result] = await Promise.all([overviewRequest, panelRequest]);
        if (controller.signal.aborted) return;
        setSnapshot((previous) => {
          if (controller.signal.aborted || previous.request !== request) return previous;
          return {
            ...previous,
            overview,
            error: null,
            customers:
              request.panel === 'customers'
                ? {
                    key: JSON.stringify([
                      request.query,
                      request.customerOffset,
                      request.balanceFilter,
                    ]),
                    data: result as Page<Customer>,
                  }
                : previous.customers,
            entries:
              request.panel === 'ledger'
                ? { offset: request.entryOffset, data: result as Page<LedgerEntry> }
                : previous.entries,
          };
        });
      } catch (failure) {
        if (controller.signal.aborted) return;
        const error =
          failure instanceof ApiError ? failure : new ApiError('SERVICE_UNAVAILABLE', 503);
        setSnapshot((previous) => {
          if (controller.signal.aborted || previous.request !== request) return previous;
          return {
            ...(error.status === 401 || error.status === 403 ? emptyBook : previous),
            ownerId: currentOwnerId,
            request,
            pending: true,
            error,
          };
        });
      } finally {
        if (!controller.signal.aborted) {
          setSnapshot((previous) =>
            previous.request === request && !controller.signal.aborted
              ? { ...previous, pending: false }
              : previous,
          );
        }
      }
    }
    void loadBook();
    return () => controller.abort();
  }, [request]);

  // Ownership is checked during render, before effects run: old-account data cannot flash.
  const ownsData = Boolean(token && ownerId && snapshot.ownerId === ownerId);
  const error = ownsData ? snapshot.error : null;
  const allowed = ownsData && error?.status !== 401 && error?.status !== 403;
  const customerKey = JSON.stringify([query, customerOffset, balanceFilter]);
  return {
    health: online ? healthState.value : null,
    healthError: online && healthState.error,
    healthBusy: online && (healthState.version !== version || healthState.pending),
    overview: allowed ? snapshot.overview : null,
    customers: allowed && snapshot.customers?.key === customerKey ? snapshot.customers.data : null,
    entries: allowed && snapshot.entries?.offset === entryOffset ? snapshot.entries.data : null,
    busy: Boolean(token && ownerId && online && (snapshot.request !== request || snapshot.pending)),
    error,
    online,
    refresh,
  };
}
