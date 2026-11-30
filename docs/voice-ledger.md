# Voice-assisted Udhaar ledger

CHOTU extends the existing customer and ledger services; it does not create a separate AI book.
All balances and financial writes come from the validated backend transaction engine.

## Configure and record

Apply `npm run db:migrate`, including migration 003, before starting the updated API. Configure
Supabase and PostgreSQL as in the [setup guide](../README.md), then set the API-only variables:

```dotenv
OPENAI_API_KEY=your_server_side_key
OPENAI_UNDERSTANDING_MODEL=gpt-4.1-mini
OPENAI_TRANSCRIPTION_MODEL=gpt-transcribe
```

The real adapters call OpenAI's [structured output API](https://developers.openai.com/api/docs/guides/structured-outputs)
and [file transcription API](https://developers.openai.com/api/docs/guides/speech-to-text).
Never put the API key in frontend variables. Provider configuration does not prove availability,
account credit or recognition quality. Missing configuration reports an unavailable service.

1. Choose Hindi, Bengali, English or Hinglish and start recording. Microphone access needs user
   permission and HTTPS, except supported localhost development contexts.
2. Stop and transcribe. Capture is limited to 30 seconds and 4 MiB. Type instead if recording fails.
3. Read and correct the recognised text, then request understanding.
4. Check the real customer selection, amount, type, description and date. Resolve any ambiguity.
5. Review the confirmation card and explicitly confirm. The backend saves atomically and returns
   a receipt with balance snapshots.

The interface is English/Hindi; additional voice languages do not imply a full Bengali interface.
Compound commands must be edited to one transaction and processed again. Low model confidence
requires review. Confidence is the model's estimate, not a guarantee of a correct interpretation.

## Financial contract

`POST /v1/entries` requires a UUID `Idempotency-Key`. For example:

```json
{
  "customerId": "the-owned-customer-uuid",
  "kind": "payment",
  "amountPaise": 25050,
  "note": "Partial cash payment",
  "transactionDate": "2026-11-29"
}
```

Amounts are positive integer paise; 100 paise is ₹1. The maximum single entry is ₹10,00,000.
A customer row lock protects the balance check and insert. Full and partial payments work the
same way; payments and decreasing adjustments cannot make outstanding negative. Dates are
valid IST calendar dates from 2000 through today; an omitted date defaults to today.

`GET /v1/entries/{id}` reads an owned entry/receipt. New receipts store `previousBalancePaise`,
`currentBalancePaise` and signed `balanceChangePaise`. Snapshot balances are server calculated
and remain unchanged on an idempotent replay. A replay does not return a later live balance.

## Auditable corrections

Corrections append a new adjustment and retain the original entry:

```json
{
  "customerId": "the-owned-customer-uuid",
  "kind": "adjustment",
  "amountPaise": 5000,
  "adjustmentDirection": "decrease",
  "correctsEntryId": "the-original-owned-entry-uuid",
  "note": "Original purchase was overstated by ₹50"
}
```

The reason, direction and reference are mandatory. The reference must belong to the same shop
and customer. Adjustments affect outstanding; they are not counted as received payments.
Financial records have no update/delete endpoint. AI cannot propose or save adjustments.

Migration `003_transaction_engine.sql` adds metadata without rewriting old monetary rows or
removing the append-only trigger. Legacy transaction dates fall back to their IST posting date;
unrecorded historical balance snapshots remain `null` and the UI labels them unavailable.

## Assistant API and recovery

- `GET /v1/assistant/status` returns configuration booleans, not provider-health guarantees.
- `POST /v1/assistant/transcribe?language=hi|bn|en|hinglish` accepts nonempty raw `audio/webm`,
  `audio/mp4`, `audio/ogg`, `audio/wav` or `audio/mpeg`, at most 4 MiB, and returns text.
- `POST /v1/assistant/understand` accepts `{ "transcript": "...", "language": "hinglish" }`.
  The transcript limit is 2,000 characters. It returns extraction, owned candidates, issues and
  either a validated draft or a clarification request. It never saves a transaction.

The model receives the command and date context, not the customer's balance or complete shop
database. The service resolves candidates through owner-scoped reads and auto-selects only one
exact normalized name match. Missing/ambiguous names, invalid amounts/dates, unknown language,
confidence below 0.8 and compound commands require clarification.

Provider errors use safe codes such as `AI_NOT_CONFIGURED`, `AI_UNAVAILABLE`, `AI_RESPONSE_INVALID`,
`AI_RATE_LIMITED`, `AI_REFUSED` and `TRANSCRIPTION_EMPTY`. Requests have bounded timeouts and
per-owner limits. Audio/transcripts are not written to the ledger by the assistant service.

If a financial response is interrupted, the transaction may already have committed. Keep the
reviewed transaction open and use **Check transaction result**. This calls the authenticated
reconciliation endpoint with the same owned customer and request key:

```json
{ "customerId": "the-owned-customer-uuid", "idempotencyKey": "the-original-request-uuid" }
```

`POST /v1/entries/reconcile` returns either `{ "status": "saved", "entry": { ... } }` with the
original receipt, or `{ "status": "not_saved" }`. Before reporting `not_saved`, the server
retires that unused key under the same advisory lock used by creation. A delayed original
request cannot commit afterwards; creation with a retired key returns `409 REQUEST_RETIRED`.
Reconciliation does not record or remove money. Only after the outcome is resolved can the
shopkeeper safely review and explicitly confirm a new transaction with a new key.
Retry an interrupted reconciliation with the same customer/key. A key already associated with
another customer in the same shop returns `409 IDEMPOTENCY_CONFLICT`; missing or foreign
customers return `404 NOT_FOUND`. Migration 003 stores retirements in an append-only,
RLS-enabled registry with a same-owner customer foreign key.

An identical retry of a saved request still returns its original entry. Reusing a key for a
different payload conflicts. Do not replace an unresolved request key or discard its identity
to try again. No financial writes are queued offline.

Tests use transport doubles only for provider/capture failures and real PostgreSQL WASM for SQL
behavior. Live provider accuracy, microphone hardware, Supabase delivery and native PostgreSQL
concurrency require their corresponding configured services; local adapter tests do not prove them.
