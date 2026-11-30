import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { Customer, CustomerBalanceFilter, Page } from '@chotu/contracts';
import { Icon } from '@/components/icon';
import { Button, EmptyState, Pagination } from '@/components/ui';
import type { Copy, Locale } from '@/lib/i18n';
import { currency } from '@/lib/money';
import { customerPageOffset } from '@/features/customers/pagination';
import '@/features/customers/customer-surfaces.css';

interface CustomersViewProps {
  copy: Copy;
  locale: Locale;
  customers: Page<Customer> | null;
  busy: boolean;
  hasError: boolean;
  signedIn: boolean;
  canWrite: boolean;
  gate: ReactNode;
  query: string;
  searchDraft: string;
  offset: number;
  balanceFilter?: CustomerBalanceFilter;
  onBalanceFilterChange?: (filter: CustomerBalanceFilter) => void;
  onSearchDraftChange: (value: string) => void;
  onSearch: () => void;
  onClearSearch: () => void;
  onOffsetChange: (offset: number) => void;
  onAddCustomer: () => void;
  onOpenCustomer: (customerId: string) => void;
}

export function CustomersView({
  copy,
  locale,
  customers,
  busy,
  hasError,
  signedIn,
  canWrite,
  gate,
  query,
  searchDraft,
  offset,
  balanceFilter = 'all',
  onBalanceFilterChange,
  onSearchDraftChange,
  onSearch,
  onClearSearch,
  onOffsetChange,
  onAddCustomer,
  onOpenCustomer,
}: CustomersViewProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const lastTransaction = new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
  const filters: { value: CustomerBalanceFilter; label: string }[] = [
    { value: 'all', label: copy.customersAll },
    { value: 'outstanding', label: copy.customersOutstanding },
    { value: 'settled', label: copy.customersSettled },
  ];
  // Only a successful, current online result may invalidate the retained list position.
  const recoveredOffset =
    signedIn && customers && customers.offset === offset && !busy && !hasError && canWrite
      ? customerPageOffset(offset, customers.total, customers.limit)
      : offset;
  const recoveringPage = recoveredOffset !== offset;
  useEffect(() => {
    if (recoveringPage) onOffsetChange(recoveredOffset);
  }, [recoveringPage, recoveredOffset, onOffsetChange]);
  return (
    <section className="surface customer-directory">
      <div className="section-heading customer-directory-heading">
        <h2>
          {copy.customers}
          {customers ? <span className="count-badge">{customers.total}</span> : null}
        </h2>
        <Button
          className="customer-add-button"
          onClick={onAddCustomer}
          disabled={signedIn && !canWrite}
        >
          <Icon name="plus" size={18} />
          {copy.addCustomer}
        </Button>
      </div>
      {!signedIn ? (
        gate
      ) : (
        <>
          <form
            noValidate
            className="search-form"
            onSubmit={(e) => {
              e.preventDefault();
              onSearch();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault();
            }}
          >
            <div className="search-input">
              <Icon name="search" />
              <label htmlFor="customer-search" className="sr-only">
                {copy.search}
              </label>
              <input
                ref={searchRef}
                id="customer-search"
                type="search"
                placeholder={copy.searchCustomersHint}
                value={searchDraft}
                maxLength={100}
                aria-describedby="customer-search-hint"
                onChange={(e) => onSearchDraftChange(e.target.value)}
              />
              {searchDraft && (
                <button
                  type="button"
                  className="clear-search"
                  aria-label={copy.clear}
                  onClick={() => {
                    onClearSearch();
                    searchRef.current?.focus();
                  }}
                >
                  <Icon name="close" size={16} />
                </button>
              )}
            </div>
            <Button type="submit" variant="secondary">
              {copy.searchAction}
            </Button>
          </form>
          <p id="customer-search-hint" className="customer-search-hint field-hint">
            {copy.searchCustomersHint}
          </p>
          {onBalanceFilterChange && (
            <div className="customer-filter-list" role="group" aria-label={copy.customerFilters}>
              {filters.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  className="customer-filter"
                  aria-pressed={balanceFilter === filter.value}
                  onClick={() => onBalanceFilterChange(filter.value)}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          )}
          {busy || recoveringPage ? (
            <div className="loading-state" role="status">
              <span className="spinner" />
              {copy.loading}
            </div>
          ) : customers?.items.length ? (
            <ul className="customer-list">
              {customers.items.map((customer) => (
                <li key={customer.id}>
                  <button
                    id={`customer-open-${customer.id}`}
                    className={`customer-row-button ${customer.balancePaise > 0 ? 'has-outstanding' : 'is-settled'}`}
                    onClick={() => onOpenCustomer(customer.id)}
                    aria-label={`${copy.customerProfile}: ${customer.name} · ${customer.customerCode}`}
                  >
                    <span className="customer-avatar" aria-hidden="true">
                      {Array.from(customer.name)[0]}
                    </span>
                    <span className="customer-identity">
                      <strong>{customer.name}</strong>
                      <span className="customer-phone">{customer.phone || copy.phoneMissing}</span>
                      <span className="customer-code">{customer.customerCode}</span>
                    </span>
                    <span className="customer-balance">
                      <strong>{currency(customer.balancePaise, locale)}</strong>
                      <span>
                        {customer.balancePaise > 0
                          ? copy.customersOutstanding
                          : copy.customerSettled}
                      </span>
                    </span>
                    <span className="customer-last-transaction">
                      <Icon name="calendar" size={14} />
                      <span>
                        {copy.lastTransaction}:{' '}
                        {customer.lastTransactionAt ? (
                          <time dateTime={customer.lastTransactionAt}>
                            {lastTransaction.format(new Date(customer.lastTransactionAt))} · IST
                          </time>
                        ) : (
                          copy.noTransactionsYet
                        )}
                      </span>
                    </span>
                    <span className="customer-row-chevron">
                      <Icon name="chevron" size={18} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : !hasError ? (
            <EmptyState
              title={query || balanceFilter !== 'all' ? copy.noResults : copy.noCustomers}
              hint={query || balanceFilter !== 'all' ? copy.noResultsHint : copy.noCustomersHint}
            >
              {balanceFilter !== 'all' && onBalanceFilterChange ? (
                <Button variant="secondary" onClick={() => onBalanceFilterChange('all')}>
                  {copy.customersAll}
                </Button>
              ) : (
                !query && (
                  <Button onClick={onAddCustomer} disabled={!canWrite}>
                    {copy.addCustomer}
                  </Button>
                )
              )}
            </EmptyState>
          ) : null}
          {customers && !recoveringPage && (
            <Pagination
              previous={copy.previous}
              next={copy.next}
              page={copy.page}
              of={copy.of}
              offset={offset}
              total={customers.total}
              limit={20}
              onChange={onOffsetChange}
              disabled={busy || !canWrite}
            />
          )}
        </>
      )}
    </section>
  );
}
