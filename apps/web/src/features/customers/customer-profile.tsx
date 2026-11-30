'use client';

import { useEffect, useRef, useState } from 'react';
import type { Customer, EntryKind } from '@chotu/contracts';
import { Button, EmptyState, Pagination } from '@/components/ui';
import { Icon } from '@/components/icon';
import type { Copy, Locale } from '@/lib/i18n';
import { currency } from '@/lib/money';
import { EntryList } from '@/features/workspace/views/entry-list';
import { CustomerDialog } from './customer-dialog';
import { useCustomerProfile } from './use-customer-profile';
import { ShareLedgerDialog } from './share-ledger-dialog';
import './customer-surfaces.css';

interface CustomerProfileProps {
  customerId: string;
  token: string;
  copy: Copy;
  locale: Locale;
  online: boolean;
  canWrite: boolean;
  onBack: () => void;
  onSaved: (customer: Customer) => void;
  onSignIn: () => void;
}

export function CustomerProfile({
  customerId,
  token,
  copy,
  locale,
  online,
  canWrite,
  onBack,
  onSaved,
  onSignIn,
}: CustomerProfileProps) {
  const [kind, setKind] = useState<EntryKind | undefined>(undefined);
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [editTarget, setEditTarget] = useState<Customer | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const profile = useCustomerProfile(customerId, token, kind, offset, online);
  const customer = profile.customer;
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const errorMessage =
    profile.error?.status === 404
      ? copy.customerNotFound
      : profile.error?.status === 401 || profile.error?.status === 403
        ? copy.sessionExpired
        : copy.error;
  const created = customer
    ? new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      }).format(new Date(customer.createdAt))
    : '';
  const filters: { kind: EntryKind | undefined; label: string }[] = [
    { kind: undefined, label: copy.allActivity },
    { kind: 'udhaar', label: copy.udhaarHistory },
    { kind: 'payment', label: copy.paymentHistory },
    { kind: 'adjustment', label: copy.adjustment },
  ];

  return (
    <section className="customer-profile" aria-label={copy.customerProfile}>
      <div className="profile-toolbar">
        <Button variant="secondary" onClick={onBack}>
          {copy.backToCustomers}
        </Button>
        <Button variant="ghost" onClick={profile.refresh} busy={profile.busy} disabled={!online}>
          <Icon name="refresh" size={18} />
          {copy.refresh}
        </Button>
      </div>
      <div className="surface">
        <div className="section-heading profile-heading">
          <div className="customer-profile-identity">
            {customer && (
              <span className="customer-profile-avatar" aria-hidden="true">
                {Array.from(customer.name)[0]}
              </span>
            )}
            <div>
              <span className="eyebrow">{copy.customerProfile}</span>
              <h2 ref={heading} tabIndex={-1}>
                {customer?.name || copy.customerProfile}
              </h2>
              {customer && <p className="customer-code">{customer.customerCode}</p>}
            </div>
          </div>
          {customer && (
            <div className="customer-profile-actions">
              <Button
                variant="secondary"
                onClick={() => setSharing(true)}
                disabled={!online || profile.busy || !!profile.error}
              >
                <Icon name="whatsapp" size={18} />
                {copy.shareLedger}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setEditTarget((previous) => previous || customer);
                  setEditing(true);
                }}
                disabled={!online || !canWrite || profile.busy || !!profile.error}
              >
                {copy.editCustomer}
              </Button>
            </div>
          )}
        </div>
        {profile.error && (
          <div className="profile-error alert error" role="alert">
            <span>
              {errorMessage}
              {customer && <small>{copy.stale}</small>}
            </span>
            {profile.error.status !== 404 && (
              <Button
                variant="secondary"
                onClick={
                  profile.error.status === 401 || profile.error.status === 403
                    ? onSignIn
                    : profile.refresh
                }
              >
                {profile.error.status === 401 || profile.error.status === 403
                  ? copy.signin
                  : copy.retry}
              </Button>
            )}
          </div>
        )}
        {!customer && profile.busy && (
          <div className="loading-state" role="status">
            <span className="spinner" />
            {copy.loading}
          </div>
        )}
        {customer && (
          <div className="profile-grid">
            <div className={`profile-balance ${customer.balancePaise === 0 ? 'is-settled' : ''}`}>
              <span>
                {customer.balancePaise > 0 ? copy.statementBalance : copy.customerSettled}
              </span>
              <strong>{currency(customer.balancePaise, locale)}</strong>
              <p>{copy.outstandingHint}</p>
            </div>
            <dl className="profile-details">
              <div>
                <dt>{copy.phone}</dt>
                <dd>
                  {customer.phone ? (
                    <a href={`tel:${customer.phone}`}>
                      <Icon name="phone" size={16} />
                      {customer.phone}
                    </a>
                  ) : (
                    copy.phoneMissing
                  )}
                </dd>
              </div>
              <div>
                <dt>{copy.lastTransaction}</dt>
                <dd>
                  {customer.lastTransactionAt ? (
                    <time dateTime={customer.lastTransactionAt}>
                      {new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        timeZone: 'Asia/Kolkata',
                      }).format(new Date(customer.lastTransactionAt))}{' '}
                      · IST
                    </time>
                  ) : (
                    copy.noTransactionsYet
                  )}
                </dd>
              </div>
              <div>
                <dt>{copy.accountCreated}</dt>
                <dd>
                  <time dateTime={customer.createdAt}>{created} · IST</time>
                </dd>
              </div>
              <div className="profile-detail-wide">
                <dt>{copy.customerId}</dt>
                <dd>{customer.id}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
      {customer && (
        <section className="surface profile-history" aria-label={copy.transactionHistory}>
          <div className="section-heading">
            <h2>{copy.transactionHistory}</h2>
            <div className="history-filters" aria-label={copy.transactionHistory}>
              {filters.map((filter) => (
                <Button
                  key={filter.kind || 'all'}
                  variant="ghost"
                  aria-pressed={kind === filter.kind}
                  onClick={() => {
                    setKind(filter.kind);
                    setOffset(0);
                  }}
                  disabled={profile.busy && kind === filter.kind}
                >
                  {filter.label}
                </Button>
              ))}
            </div>
          </div>
          {profile.busy ? (
            <div className="loading-state" role="status">
              <span className="spinner" />
              {copy.loading}
            </div>
          ) : profile.entries?.items.length ? (
            <EntryList entries={profile.entries.items} copy={copy} locale={locale} />
          ) : profile.entries && !profile.error ? (
            <EmptyState
              title={kind === 'payment' ? copy.noPayments : copy.noCustomerActivity}
              hint={kind === 'payment' ? copy.noPaymentsHint : copy.noCustomerActivityHint}
            />
          ) : null}
          {profile.entries && (
            <Pagination
              previous={copy.previous}
              next={copy.next}
              page={copy.page}
              of={copy.of}
              offset={offset}
              total={profile.entries.total}
              limit={20}
              onChange={setOffset}
              disabled={profile.busy || !online}
            />
          )}
        </section>
      )}
      {customer && editTarget && (
        <CustomerDialog
          key={`${editTarget.id}-${editTarget.version}`}
          customer={editTarget}
          open={editing}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false);
            setEditTarget(null);
            profile.refresh();
            onSaved(saved);
          }}
          onReload={() => {
            setEditing(false);
            setEditTarget(null);
            profile.refresh();
          }}
          token={token}
          copy={copy}
        />
      )}
      {customer && (
        <ShareLedgerDialog
          open={sharing}
          onClose={() => setSharing(false)}
          customerId={customer.id}
          token={token}
          copy={copy}
          locale={locale}
          online={online}
        />
      )}
    </section>
  );
}
