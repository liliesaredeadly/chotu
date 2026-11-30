'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { AssistantUnderstanding, CreateEntry, Customer, Page } from '@chotu/contracts';
import { parseInrToPaise } from '@chotu/contracts';
import { Button, Field, Pagination, Select } from '@/components/ui';
import { Icon } from '@/components/icon';
import { ChotuMascot } from '@/components/chotu-mascot';
import { api, ApiError } from '@/lib/api';
import type { Copy, Locale } from '@/lib/i18n';
import { currency } from '@/lib/money';
import { todayInIndia, validateVoiceDraft } from './draft';

interface DraftEditorProps {
  result: AssistantUnderstanding;
  token: string;
  copy: Copy;
  locale: Locale;
  online: boolean;
  canWrite: boolean;
  onDraft: (draft: CreateEntry, customer: Customer) => void;
}

export function VoiceDraftEditor({
  result,
  token,
  copy,
  locale,
  online,
  canWrite,
  onDraft,
}: DraftEditorProps) {
  const id = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const [customer, setCustomer] = useState<Customer | null>(result.customer);
  const [kind, setKind] = useState<string>(result.extraction.kind || '');
  const [amount, setAmount] = useState(result.extraction.amountRupees || '');
  const [note, setNote] = useState(result.extraction.description || '');
  const [transactionDate, setDate] = useState(
    result.draft?.transactionDate || result.extraction.transactionDate || todayInIndia(),
  );
  const [reviewed, setReviewed] = useState(false);
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [searchPage, setPage] = useState<{ key: string; data: Page<Customer> } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pageKey = JSON.stringify([query, offset]);
  const page = searchPage?.key === pageKey ? searchPage.data : null;
  const needsReview = result.status === 'clarification_required';
  const multiple =
    result.issues.includes('multiple_transactions') || result.extraction.multipleTransactions;

  useEffect(() => {
    if (query === null || !online) return;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError('');
      try {
        const next = await api<Page<Customer>>(
          `/v1/customers?search=${encodeURIComponent(query!)}&limit=20&offset=${offset}`,
          token,
          { signal: controller.signal },
        );
        if (!controller.signal.aborted)
          setPage({ key: JSON.stringify([query, offset]), data: next });
      } catch (failure) {
        if (!controller.signal.aborted)
          setError(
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
  }, [query, offset, token, online, reload, copy.sessionExpired, copy.error]);

  function clearSearch() {
    setSearch('');
    setQuery(null);
    setOffset(0);
    setPage(null);
    setError('');
    searchInput.current?.focus();
  }
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validated = validateVoiceDraft({
      customer,
      kind,
      amount,
      note,
      transactionDate,
      multipleTransactions: multiple,
      needsReview,
      reviewed,
    });
    setErrors(validated.errors);
    const first = ['customer', 'kind', 'amount', 'note', 'transactionDate', 'review'].find(
      (field) => validated.errors[field as keyof typeof validated.errors],
    );
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    if (validated.draft && customer && online && canWrite) onDraft(validated.draft, customer);
  }
  const items = query === null ? result.candidates : page?.items || [];
  const choices =
    customer && !items.some((item) => item.id === customer.id) ? [customer, ...items] : items;
  const proposedAmount = parseInrToPaise(amount);
  const responsePrompt =
    customer && proposedAmount !== null && (kind === 'udhaar' || kind === 'payment') && !multiple
      ? (kind === 'payment' ? copy.voiceDraftPaymentPrompt : copy.voiceDraftCreditPrompt)
          .replace('{name}', () => customer.name)
          .replace('{amount}', () => currency(proposedAmount, locale))
      : copy.voiceClarify;

  return (
    <div className="voice-draft">
      <div className="voice-response">
        <ChotuMascot size="small" />
        <div className="voice-message">
          <span className="voice-response-name">{copy.assistantName}</span>
          <h3>{responsePrompt}</h3>
          <p>{copy.voiceCheckDetails}</p>
        </div>
      </div>
      <details className="voice-customer-disclosure" open={!result.customer}>
        <summary>
          {copy.voiceFindCustomer}
          <Icon name="chevron" size={16} />
        </summary>
        <form
          className="voice-customer-search search-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            setOffset(0);
            setPage(null);
            setQuery(search.trim());
            setReload((value) => value + 1);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
          }}
        >
          <div className="search-input">
            <label className="sr-only" htmlFor={`${id}-search`}>
              {copy.voiceFindCustomer}
            </label>
            <input
              id={`${id}-search`}
              ref={searchInput}
              type="search"
              value={search}
              placeholder={copy.searchCustomersHint}
              maxLength={100}
              onChange={(event) => setSearch(event.target.value)}
            />
            {(search || query !== null) && (
              <Button variant="ghost" aria-label={copy.clear} onClick={clearSearch}>
                ×
              </Button>
            )}
          </div>
          <Button type="submit" variant="secondary" disabled={!online || !canWrite}>
            {copy.searchAction}
          </Button>
        </form>
        {loading && (
          <p className="field-hint" role="status">
            {copy.loading}
          </p>
        )}
        {error && (
          <div className="form-error" role="alert">
            <p>{error}</p>
            <Button variant="secondary" onClick={() => setReload((value) => value + 1)}>
              {copy.retry}
            </Button>
          </div>
        )}
        {query !== null && !loading && !error && page?.total === 0 && (
          <p className="field-hint">{copy.voiceNoMatches}</p>
        )}
      </details>
      <form
        className="form-stack voice-draft-form"
        noValidate
        onSubmit={review}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
        }}
      >
        <Select
          id={`${id}-customer`}
          label={copy.customer}
          value={customer?.id || ''}
          error={errors.customer ? copy.invalidCustomer : undefined}
          hint={copy.voiceChooseCustomer}
          disabled={loading || !!error || !online || !canWrite}
          onChange={(event) => {
            setCustomer(choices.find((item) => item.id === event.target.value) || null);
            setReviewed(false);
          }}
        >
          <option value="">{copy.chooseCustomer}</option>
          {choices.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · {item.customerCode} · {currency(item.balancePaise, locale)}
            </option>
          ))}
        </Select>
        {page && query !== null && (
          <Pagination
            offset={offset}
            total={page.total}
            limit={20}
            onChange={setOffset}
            previous={copy.previous}
            next={copy.next}
            page={copy.page}
            of={copy.of}
            disabled={loading || !online || !canWrite}
          />
        )}
        <div className="voice-draft-fields">
          <Select
            id={`${id}-kind`}
            label={copy.entryType}
            value={kind}
            error={errors.kind ? copy.voiceTypeIssue : undefined}
            onChange={(event) => {
              setKind(event.target.value);
              setReviewed(false);
            }}
            disabled={!canWrite}
            required
          >
            <option value="">{copy.voiceTypeIssue}</option>
            <option value="udhaar">{copy.udhaar}</option>
            <option value="payment">{copy.payment}</option>
          </Select>
          <Field
            id={`${id}-amount`}
            label={copy.amount}
            hint={copy.amountHint}
            value={amount}
            inputMode="decimal"
            maxLength={10}
            onChange={(event) => {
              setAmount(event.target.value);
              setReviewed(false);
            }}
            error={errors.amount ? copy.invalidAmount : undefined}
            disabled={!canWrite}
            required
          />
          <Field
            id={`${id}-note`}
            label={copy.note}
            value={note}
            maxLength={500}
            onChange={(event) => {
              setNote(event.target.value);
              setReviewed(false);
            }}
            error={errors.note ? copy.invalidNote : undefined}
            disabled={!canWrite}
          />
          <Field
            id={`${id}-transactionDate`}
            label={copy.voiceDate}
            type="date"
            value={transactionDate}
            min="2000-01-01"
            max={todayInIndia()}
            onChange={(event) => {
              setDate(event.target.value);
              setReviewed(false);
            }}
            error={errors.transactionDate ? copy.voiceInvalidDate : undefined}
            disabled={!canWrite}
            required
          />
        </div>
        {needsReview && !multiple && (
          <div className="field">
            <label className="radio-option" htmlFor={`${id}-review`}>
              <input
                id={`${id}-review`}
                type="checkbox"
                checked={reviewed}
                onChange={(event) => setReviewed(event.target.checked)}
                aria-invalid={!!errors.review}
                aria-describedby={errors.review ? `${id}-review-error` : undefined}
              />
              {copy.voiceCheckDetails}
            </label>
            {errors.review && (
              <p className="field-error" id={`${id}-review-error`}>
                {copy.voiceCheckDetails}
              </p>
            )}
          </div>
        )}
        <Button type="submit" disabled={!canWrite || !online || multiple || loading}>
          {copy.voiceReview}
        </Button>
      </form>
    </div>
  );
}
