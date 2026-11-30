import type { ReactNode } from 'react';
import type { LedgerEntry, Page } from '@chotu/contracts';
import { Icon } from '@/components/icon';
import { Button, EmptyState, Pagination } from '@/components/ui';
import type { Copy, Locale } from '@/lib/i18n';
import { EntryList } from './entry-list';

interface LedgerViewProps {
  copy: Copy;
  locale: Locale;
  entries: Page<LedgerEntry> | null;
  busy: boolean;
  hasError: boolean;
  signedIn: boolean;
  canWrite: boolean;
  gate: ReactNode;
  offset: number;
  onOffsetChange: (offset: number) => void;
  onRecordEntry: () => void;
  onCorrect: (entry: LedgerEntry) => void;
}

export function LedgerView({
  copy,
  locale,
  entries,
  busy,
  hasError,
  signedIn,
  canWrite,
  gate,
  offset,
  onOffsetChange,
  onRecordEntry,
  onCorrect,
}: LedgerViewProps) {
  return (
    <section className="surface">
      <div className="section-heading">
        <h2>{copy.ledger}</h2>
        <Button onClick={onRecordEntry} disabled={signedIn && !canWrite}>
          <Icon name="plus" size={18} />
          {copy.recordEntry}
        </Button>
      </div>
      {!signedIn ? (
        gate
      ) : busy ? (
        <div className="loading-state" role="status">
          <span className="spinner" />
          {copy.loading}
        </div>
      ) : entries?.items.length ? (
        <EntryList
          entries={entries.items}
          copy={copy}
          locale={locale}
          onCorrect={canWrite ? onCorrect : undefined}
        />
      ) : !hasError ? (
        <EmptyState title={copy.noEntries} hint={copy.noEntriesHint}>
          <Button onClick={onRecordEntry} disabled={!canWrite}>
            {copy.recordEntry}
          </Button>
        </EmptyState>
      ) : null}
      {entries && (
        <Pagination
          previous={copy.previous}
          next={copy.next}
          page={copy.page}
          of={copy.of}
          offset={offset}
          total={entries.total}
          limit={20}
          onChange={onOffsetChange}
          disabled={busy}
        />
      )}
    </section>
  );
}
