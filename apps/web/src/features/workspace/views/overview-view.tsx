import type { ReactNode } from 'react';
import type { Overview } from '@chotu/contracts';
import { Icon } from '@/components/icon';
import { Button, EmptyState } from '@/components/ui';
import type { Copy, Locale } from '@/lib/i18n';
import type { Panel } from '../use-book';
import { EntryList } from './entry-list';
import { SummaryCards } from './summary-cards';
import { QuickActions, type QuickAction } from './quick-actions';

interface OverviewViewProps {
  copy: Copy;
  locale: Locale;
  overview: Overview | null;
  busy: boolean;
  signedIn: boolean;
  canWrite: boolean;
  assistant: ReactNode;
  assistantOnly?: boolean;
  onAction: (action: QuickAction) => void;
  onNavigate: (panel: Panel) => void;
}

export function OverviewView({
  copy,
  locale,
  overview,
  busy,
  signedIn,
  canWrite,
  assistant,
  assistantOnly = false,
  onAction,
  onNavigate,
}: OverviewViewProps) {
  return (
    <>
      {!assistantOnly && (
        <SummaryCards overview={overview} copy={copy} locale={locale} signedIn={signedIn} />
      )}
      <div className={`dashboard-grid ${assistantOnly ? 'assistant-only' : ''}`}>
        <div className="dashboard-assistant">{assistant}</div>
        {!assistantOnly && (
          <QuickActions copy={copy} onAction={onAction} disabled={signedIn && !canWrite} />
        )}
      </div>
      {!assistantOnly && (
        <section className="surface activity-card">
          <div className="section-heading">
            <h2>{copy.recent}</h2>
            <Button variant="ghost" onClick={() => onNavigate('ledger')}>
              {copy.viewBook}
              <Icon name="chevron" size={16} />
            </Button>
          </div>
          {busy && !overview ? (
            <div className="loading-state" role="status">
              <span className="spinner" />
              {copy.loading}
            </div>
          ) : overview?.recentEntries.length ? (
            <EntryList entries={overview.recentEntries} copy={copy} locale={locale} />
          ) : signedIn && !overview ? (
            <EmptyState title={copy.unavailable} hint={copy.figuresUnavailable} />
          ) : (
            <EmptyState title={copy.noEntries} hint={copy.noEntriesHint}>
              <Button
                variant="secondary"
                onClick={() => onAction('udhaar')}
                disabled={signedIn && !canWrite}
              >
                <Icon name="plus" size={18} />
                {copy.addUdhaar}
              </Button>
            </EmptyState>
          )}
        </section>
      )}
    </>
  );
}
