'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import type { Customer, CustomerBalanceFilter, CreateEntry, LedgerEntry } from '@chotu/contracts';
import { Icon, type IconName } from '@/components/icon';
import { ChotuMascot } from '@/components/chotu-mascot';
import { AccountBoundary, Button, Dialog, EmptyState } from '@/components/ui';
import { dictionaries, type Locale } from '@/lib/i18n';
import { useLocale, useToday } from '@/lib/use-preferences';
import { useAuth } from '@/features/auth/use-auth';
import { useBook, type Panel } from './use-book';
import { OverviewView } from './views/overview-view';
import { CustomersView } from './views/customers-view';
import { LedgerView } from './views/ledger-view';
import { SettingsView } from './views/settings-view';
import { ReportsView } from './views/reports-view';
import type { QuickAction } from './views/quick-actions';
import { AssistantWelcome } from './views/assistant-welcome';

const CustomerDialog = dynamic(() =>
  import('@/features/customers/customer-dialog').then((m) => m.CustomerDialog),
);
const EntryDialog = dynamic(() =>
  import('@/features/ledger/entry-dialog').then((m) => m.EntryDialog),
);
const AuthDialog = dynamic(() => import('@/features/auth/auth-dialog').then((m) => m.AuthDialog));
const CustomerProfile = dynamic(() =>
  import('@/features/customers/customer-profile').then((m) => m.CustomerProfile),
);
const VoicePanel = dynamic(() => import('@/features/voice/voice-panel').then((m) => m.VoicePanel));
const ConfirmationDialog = dynamic(() =>
  import('@/features/ledger/confirmation-dialog').then((m) => m.ConfirmationDialog),
);
const CorrectionDialog = dynamic(() =>
  import('@/features/ledger/correction-dialog').then((m) => m.CorrectionDialog),
);

export function Workspace() {
  const auth = useAuth();
  return (
    <AccountBoundary ownerId={auth.session?.user.id}>
      <WorkspaceContent auth={auth} />
    </AccountBoundary>
  );
}

function WorkspaceContent({ auth }: { auth: ReturnType<typeof useAuth> }) {
  const [locale, setLocale] = useLocale();
  const [panel, setPanel] = useState<Panel>('overview');
  const [query, setQuery] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<CustomerBalanceFilter>('all');
  const [customerOffset, setCustomerOffset] = useState(0);
  const [entryOffset, setEntryOffset] = useState(0);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<{ ownerId: string; id: string } | null>(
    null,
  );
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryIntent, setEntryIntent] = useState<{ kind: 'udhaar' | 'payment'; version: number }>({
    kind: 'udhaar',
    version: 0,
  });
  const [authOpen, setAuthOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [voiceVersion, setVoiceVersion] = useState(0);
  const [voiceDraft, setVoiceDraft] = useState<{
    ownerId: string;
    draft: CreateEntry;
    customer: Customer;
    nonce: number;
  } | null>(null);
  const [voiceConfirmOpen, setVoiceConfirmOpen] = useState(false);
  const [correction, setCorrection] = useState<{ ownerId: string; entry: LedgerEntry } | null>(
    null,
  );
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [signoutBusy, setSignoutBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const selectedId =
    auth.session && selectedCustomer?.ownerId === auth.session.user.id ? selectedCustomer.id : null;
  const copy = dictionaries[locale];
  const today = useToday(locale);
  const book = useBook(
    auth.session?.access_token,
    auth.session?.user.id,
    panel,
    query,
    customerOffset,
    entryOffset,
    balanceFilter,
  );
  const canWrite = Boolean(
    auth.session && book.health?.status === 'ready' && book.online && !book.error && book.overview,
  );
  const requiresSetup = !auth.configured || book.health?.status === 'not_ready';
  const pageLabel =
    panel === 'settings'
      ? copy.profile
      : panel === 'customers' && selectedId
        ? copy.customerProfile
        : copy[panel];

  useEffect(() => {
    document.documentElement.lang = locale === 'hi' ? 'hi-IN' : 'en-IN';
    document.title = 'CHOTU · ' + pageLabel;
  }, [locale, pageLabel]);

  function changeLocale(value: Locale) {
    setLocale(value);
    setNotice('');
  }
  async function signout() {
    setSignoutBusy(true);
    try {
      await auth.signout();
      setCustomerOpen(false);
      setSelectedCustomer(null);
      setEntryOpen(false);
      setVoiceDraft(null);
      setCorrection(null);
      setVoiceConfirmOpen(false);
      setCorrectionOpen(false);
      setNotice('');
    } catch {
      setNotice(copy.authError);
    } finally {
      setSignoutBusy(false);
    }
  }
  function navigate(next: Panel) {
    setPanel(next);
    setSelectedCustomer(null);
    setNotice('');
    requestAnimationFrame(() => {
      headingRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  }
  function openGate() {
    if (auth.configured && !requiresSetup) setAuthOpen(true);
    else navigate('settings');
  }
  function start(action: 'customer' | 'entry', kind: 'udhaar' | 'payment' = 'udhaar') {
    if (canWrite) {
      if (action === 'customer') setCustomerOpen(true);
      else {
        setEntryIntent((previous) => ({ kind, version: previous.version + 1 }));
        setEntryOpen(true);
      }
    } else openGate();
  }
  function saved(kind: 'customer' | 'entry') {
    setNotice(kind === 'customer' ? copy.customerSaved : copy.entrySaved);
    book.refresh();
  }
  function openCustomer(id: string) {
    if (!auth.session) return;
    setSelectedCustomer({ ownerId: auth.session.user.id, id });
    setPanel('customers');
  }
  function customerCreated(customer: Customer) {
    saved('customer');
    openCustomer(customer.id);
  }
  function customerUpdated() {
    setNotice(copy.customerUpdated);
    book.refresh();
  }
  function closeProfile() {
    const id = selectedId;
    setSelectedCustomer(null);
    requestAnimationFrame(() => {
      const row = id ? document.getElementById('customer-open-' + id) : null;
      (row || headingRef.current)?.focus();
    });
  }
  function quickAction(action: QuickAction) {
    if (action === 'udhaar' || action === 'payment') {
      start('entry', action);
      return;
    }
    if (action === 'reports') {
      navigate('reports');
      return;
    }
    navigate('customers');
    if (action === 'balance' || action === 'share') {
      setQuery('');
      setSearchDraft('');
      setCustomerOffset(0);
      setBalanceFilter('all');
      setNotice(action === 'balance' ? copy.chooseCustomerBalance : copy.chooseCustomerShare);
    }
  }
  const nav: { panel: Panel; icon: IconName; label: string }[] = [
    { panel: 'overview', icon: 'home', label: copy.home },
    { panel: 'customers', icon: 'customers', label: copy.customers },
    { panel: 'assistant', icon: 'mic', label: copy.assistant },
    { panel: 'reports', icon: 'reports', label: copy.reports },
    { panel: 'settings', icon: 'profile', label: copy.profile },
  ];
  const desktopNav = [
    ...nav.slice(0, 3),
    { panel: 'ledger' as const, icon: 'book' as const, label: copy.ledger },
    ...nav.slice(3),
  ];
  const gate = (
    <EmptyState
      title={requiresSetup ? copy.setupTitle : copy.signedOut}
      hint={requiresSetup ? copy.configureHint : copy.signedOutHint}
    >
      <Button onClick={openGate}>{requiresSetup ? copy.setupAction : copy.signin}</Button>
    </EmptyState>
  );
  const assistant = auth.session ? (
    <VoicePanel
      key={auth.session.user.id + '-' + voiceVersion}
      token={auth.session.access_token}
      copy={copy}
      locale={locale}
      online={book.online}
      canWrite={canWrite}
      onDraft={(draft, customer) => {
        setVoiceDraft({ ownerId: auth.session!.user.id, draft, customer, nonce: Date.now() });
        setVoiceConfirmOpen(true);
      }}
    />
  ) : (
    <AssistantWelcome
      copy={copy}
      requiresSetup={!auth.configured}
      loading={auth.loading}
      onGate={() => {
        if (auth.configured) setAuthOpen(true);
        else navigate('settings');
      }}
    />
  );

  return (
    <div className="chotu-shell">
      <a className="skip-link" href="#main">
        {copy.skip}
      </a>
      <aside className="shop-sidebar">
        <div className="brand">
          <ChotuMascot size="small" />
          <div>
            <span className="brand-wordmark">
              chotu<span>·</span>
            </span>
            <span className="brand-tagline">{copy.tagline}</span>
          </div>
        </div>
        <nav className="shop-nav" aria-label={copy.shop}>
          {desktopNav.map((item) => (
            <button
              type="button"
              key={item.panel}
              aria-current={panel === item.panel ? 'page' : undefined}
              onClick={() => navigate(item.panel)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-assistant">
          <ChotuMascot size="medium" />
          <strong>{copy.bookSafe}</strong>
          <p>{copy.bookSafeHint}</p>
          <span className="gamcha-rule" aria-hidden="true" />
        </div>
        <div className="sidebar-account">
          <Icon name="shield" />
          <span>{auth.session?.user.phone || auth.session?.user.email || copy.privateTitle}</span>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="shop-topbar">
          <div className="topbar-brand">
            <ChotuMascot size="small" />
            <span className="brand-wordmark">
              chotu<span>·</span>
            </span>
          </div>
          <div className="topbar-context">
            <span>{copy.shop}</span>
            <strong>{pageLabel}</strong>
          </div>
          <div className="topbar-actions">
            <div className="language-control">
              <Icon name="globe" size={17} />
              <label className="sr-only" htmlFor="locale">
                {copy.language}
              </label>
              <select
                id="locale"
                value={locale}
                onChange={(event) => changeLocale(event.target.value as Locale)}
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
              </select>
            </div>
            <button
              type="button"
              className="header-icon"
              aria-label={copy.notifications}
              onClick={() => setUpdatesOpen(true)}
            >
              <Icon name="bell" />
            </button>
            <button
              type="button"
              className="header-icon"
              aria-label={copy.profile}
              onClick={() => navigate('settings')}
            >
              <Icon name="profile" />
            </button>
          </div>
        </header>
        <main id="main" className="shop-content">
          <section className="greeting">
            <div className="greeting-copy">
              {panel === 'overview' ? (
                <>
                  <span className="today-label">{today} · IST</span>
                  <h1 className="page-title" ref={headingRef} tabIndex={-1}>
                    {copy.namaste}
                  </h1>
                  <p className="page-caption">{copy.namasteHint}</p>
                </>
              ) : (
                <>
                  <span className="today-label">CHOTU · {today}</span>
                  <h1 className="page-title" ref={headingRef} tabIndex={-1}>
                    {pageLabel}
                  </h1>
                  <p className="page-caption">
                    {panel === 'customers'
                      ? copy.customersIntro
                      : panel === 'assistant'
                        ? copy.assistantIntro
                        : panel === 'reports'
                          ? copy.reportIntro
                          : panel === 'settings'
                            ? copy.profileIntro
                            : copy.ledgerIntro}
                  </p>
                </>
              )}
            </div>
            {panel === 'overview' && (
              <ChotuMascot size="large" className="greeting-mascot" animated />
            )}
          </section>
          {!book.online && (
            <div className="alert warning" role="status">
              <Icon name="connection" />
              <span>{copy.offline}</span>
            </div>
          )}
          {(book.error || book.healthError || auth.failed) && (
            <div className="alert error" role="alert">
              <Icon name="connection" />
              <span>
                {book.error?.status === 401 ? copy.sessionExpired : copy.error}
                {book.overview && <small>{copy.stale}</small>}
              </span>
              <Button
                variant="secondary"
                busy={auth.loading}
                onClick={() => {
                  if (auth.failed) auth.retry();
                  book.refresh();
                  if (book.error?.status === 401) setAuthOpen(true);
                }}
              >
                {book.error?.status === 401 ? copy.signin : copy.retry}
              </Button>
            </div>
          )}
          <div className="notice" role="status" aria-live="polite">
            {notice}
          </div>

          {(panel === 'overview' || panel === 'assistant') && (
            <OverviewView
              copy={copy}
              locale={locale}
              overview={book.overview}
              busy={book.busy}
              signedIn={Boolean(auth.session)}
              canWrite={canWrite}
              assistant={assistant}
              assistantOnly={panel === 'assistant'}
              onAction={quickAction}
              onNavigate={navigate}
            />
          )}
          {panel === 'customers' && selectedId && auth.session && (
            <CustomerProfile
              key={auth.session.user.id + '-' + selectedId}
              customerId={selectedId}
              token={auth.session.access_token}
              copy={copy}
              locale={locale}
              online={book.online}
              canWrite={canWrite}
              onBack={closeProfile}
              onSaved={customerUpdated}
              onSignIn={() => setAuthOpen(true)}
            />
          )}
          {panel === 'customers' && !selectedId && (
            <CustomersView
              copy={copy}
              locale={locale}
              customers={book.customers}
              busy={book.busy}
              hasError={Boolean(book.error)}
              signedIn={Boolean(auth.session)}
              canWrite={canWrite}
              gate={gate}
              query={query}
              searchDraft={searchDraft}
              offset={customerOffset}
              balanceFilter={balanceFilter}
              onBalanceFilterChange={(filter) => {
                setBalanceFilter(filter);
                setCustomerOffset(0);
              }}
              onSearchDraftChange={setSearchDraft}
              onSearch={() => {
                setCustomerOffset(0);
                setQuery(searchDraft.trim());
              }}
              onClearSearch={() => {
                setSearchDraft('');
                setQuery('');
                setCustomerOffset(0);
              }}
              onOffsetChange={setCustomerOffset}
              onAddCustomer={() => start('customer')}
              onOpenCustomer={openCustomer}
            />
          )}
          {panel === 'ledger' && (
            <LedgerView
              copy={copy}
              locale={locale}
              entries={book.entries}
              busy={book.busy}
              hasError={Boolean(book.error)}
              signedIn={Boolean(auth.session)}
              canWrite={canWrite}
              gate={gate}
              offset={entryOffset}
              onOffsetChange={setEntryOffset}
              onRecordEntry={() => start('entry')}
              onCorrect={(entry) => {
                if (auth.session) {
                  setCorrection({ ownerId: auth.session.user.id, entry });
                  setCorrectionOpen(true);
                }
              }}
            />
          )}
          {panel === 'reports' && (
            <>
              <ReportsView
                overview={book.overview}
                copy={copy}
                locale={locale}
                signedIn={Boolean(auth.session)}
                onOpenLedger={() => navigate('ledger')}
              />
              {!auth.session && gate}
            </>
          )}
          {panel === 'settings' && (
            <SettingsView
              copy={copy}
              health={book.health}
              healthBusy={book.healthBusy}
              authConfigured={auth.configured}
              signedIn={Boolean(auth.session)}
              accountLabel={auth.session?.user.phone || auth.session?.user.email}
              signoutBusy={signoutBusy}
              onRefresh={book.refresh}
              onSignIn={() => setAuthOpen(true)}
              onSignOut={signout}
            />
          )}
          <footer className="page-footer">
            <span>{copy.footer}</span>
            <span className="connection-label">
              <span
                className={
                  book.health?.status === 'ready' ? 'connection-dot ready' : 'connection-dot'
                }
              />
              {book.healthBusy
                ? copy.checking
                : book.health?.status === 'ready'
                  ? copy.connected
                  : copy.notConnected}
            </span>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label={copy.shop}>
        {nav.map((item) => (
          <button
            type="button"
            key={item.panel}
            className={item.panel === 'assistant' ? 'mobile-ai' : ''}
            aria-current={
              panel === item.panel || (item.panel === 'reports' && panel === 'ledger')
                ? 'page'
                : undefined
            }
            onClick={() => navigate(item.panel)}
          >
            <span className="mobile-nav-icon">
              <Icon name={item.icon} size={22} />
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      <Dialog
        open={updatesOpen}
        onClose={() => setUpdatesOpen(false)}
        title={copy.updatesTitle}
        closeLabel={copy.cancel}
      >
        <div className="dialog-body form-stack">
          <p className="field-hint">{copy.updatesHint}</p>
          <p>{notice || copy.noUpdates}</p>
          <div className="inline-status">
            <Icon name="connection" />
            <span>
              {!book.online
                ? copy.offline
                : book.health?.status === 'ready'
                  ? copy.connected
                  : copy.notConnected}
            </span>
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              setUpdatesOpen(false);
              navigate('ledger');
            }}
          >
            {copy.viewBook}
          </Button>
        </div>
      </Dialog>
      {auth.configured && (
        <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} copy={copy} />
      )}
      {auth.session && (
        <>
          <CustomerDialog
            key={'customer-' + auth.session.user.id}
            open={customerOpen}
            onClose={() => setCustomerOpen(false)}
            onSaved={customerCreated}
            token={auth.session.access_token}
            copy={copy}
          />
          <EntryDialog
            key={'entry-' + auth.session.user.id + '-' + entryIntent.version}
            initialKind={entryIntent.kind}
            open={entryOpen}
            onClose={() => setEntryOpen(false)}
            onSaved={() => saved('entry')}
            token={auth.session.access_token}
            ownerId={auth.session.user.id}
            copy={copy}
            locale={locale}
          />
          {voiceDraft?.ownerId === auth.session.user.id && (
            <ConfirmationDialog
              key={voiceDraft.ownerId + '-' + voiceDraft.nonce}
              open={voiceConfirmOpen}
              draft={voiceDraft.draft}
              customer={voiceDraft.customer}
              token={auth.session.access_token}
              ownerId={auth.session.user.id}
              copy={copy}
              locale={locale}
              onClose={() => setVoiceConfirmOpen(false)}
              onCancel={() => {
                setVoiceConfirmOpen(false);
                setVoiceDraft(null);
                setVoiceVersion((value) => value + 1);
                setNotice(copy.transactionCancelled);
              }}
              onSaved={() => {
                saved('entry');
                setVoiceVersion((value) => value + 1);
              }}
              onNew={() => {
                setVoiceDraft(null);
                setVoiceConfirmOpen(false);
              }}
            />
          )}
          {correction?.ownerId === auth.session.user.id && (
            <CorrectionDialog
              key={correction.ownerId + '-' + correction.entry.id}
              entry={correction.entry}
              open={correctionOpen}
              token={auth.session.access_token}
              ownerId={auth.session.user.id}
              copy={copy}
              locale={locale}
              onClose={() => setCorrectionOpen(false)}
              onSaved={() => saved('entry')}
            />
          )}
        </>
      )}
    </div>
  );
}
