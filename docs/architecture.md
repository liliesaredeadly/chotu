# CHOTU architecture

CHOTU is a locally runnable foundation for a server-backed udhaar ledger. It is not an
offline ledger: PostgreSQL is the source of truth and monetary writes require a server response.

## Request boundary

```text
Browser (Next.js UI + Supabase Auth client)
  | same-origin /api/* + Bearer access token
Next.js proxy (API_ORIGIN is server-only)
  | /v1/*
Fastify API
  | verified identity -> validated input -> service -> owner-scoped repository
PostgreSQL
```

Next.js owns presentation and the same-origin transport boundary. Fastify owns authorization,
input validation, business invariants and persistence. `packages/contracts` owns the JSON shapes
shared by both. Runtime validation remains on the API even when the UI validates a field.

## Authentication and ownership

Supabase Auth issues user access tokens. The API verifies signatures using the project's JWKS,
checks the issuer and authenticated audience, permits ES256/RS256 only, and requires a UUID
subject. Identity never comes from a request body's user/owner field. Every customer and entry
query includes the verified owner ID. There is no environment setting that bypasses authentication.

One authenticated owner represents one shop in the current account model. There is no client-
supplied shop selector or ownership-transfer operation. A customer profile, history and detail
edit must match both the customer UUID and the verified owner; a missing or foreign customer
returns the same `404 NOT_FOUND` response. Duplicate checks are also scoped to that owner.

JWKS verification uses cached public keys. Signing-key rotation follows the provider's key
lifetime/cache behavior; JWT validity is not an immediate per-request check of account revocation.
Keep token lifetimes and revocation requirements in mind before introducing higher-risk actions.

The database connection is a trusted server credential. Tables have row-level security enabled
with no browser-facing policies. The PostgreSQL table-owner role used by the API bypasses RLS;
application ownership predicates and composite foreign keys provide tenant isolation at this
boundary. A pooled runtime role that cannot bypass RLS will be denied access until an explicit
server-side policy/role design is added. Never give this credential or a Supabase service-role
key to the frontend. A future move to database-enforced tenant policies must be designed with
transaction-scoped identity and connection-pool behavior; it cannot be accomplished by adding
permissive public policies.

Supabase Auth users are not joined to `auth.users`. This allows independent PostgreSQL hosting.
Account deletion/retention and shop ownership transfer require an explicit future lifecycle design;
there is no deletion endpoint in this foundation.

## Data rules

- A customer belongs to exactly one verified user/shop. Names support Unicode and need not be
  unique. New customers and detail edits require a valid Indian mobile; legacy null phones remain
  readable. Phone numbers identify contact details, not authenticated identity.
- Customer UUIDs are permanent. A separate editable `customerCode` is normalized to uppercase
  and is unique within the shop. The API generates a code when creation omits it.
- Indian mobile input is normalized to `+91` followed by ten digits. Database constraints enforce
  uniqueness of the normalized phone and customer code per owner, including concurrent creates
  and edits. The same phone/code can belong to independent records in different shops.
- Customer detail edits accept name, phone, code and the last-read version only. An atomic owner-
  scoped version check prevents lost updates. UUID, owner, creation date and balance are never
  editable customer fields; balance remains derived from the append-only ledger.
- Ledger entries are append-only and have kind `udhaar`, `payment` or `adjustment`, a positive
  integer `amountPaise`, a transaction date and a server posting timestamp. INR is the only currency.
- One rupee is 100 paise. API input rejects fractional paise and non-positive amounts. The shared
  single-entry limit is 100,000,000 paise (₹10,00,000). Do not calculate money with floats.
- Outstanding is udhaar minus payments plus signed adjustments. Neither a payment nor a decreasing
  adjustment can exceed the customer's outstanding balance. Customer row locks serialize competing
  financial writes and their balance checks. Full and partial payments use the same engine.
- Adjustments require `increase`/`decrease`, a nonempty reason and an existing same-owner,
  same-customer entry reference. Composite database constraints enforce that linkage; they do not
  edit or erase the original entry. The server, not a model, derives every financial delta.
- New entries atomically store previous/current balance snapshots. A receipt replay returns those
  original snapshots even after subsequent transactions. A receipt's balance is the balance after
  that particular entry, rather than a promise about the latest account state.
- A composite customer/owner foreign key prevents an entry from linking to another owner's
  customer even if a caller guesses its UUID.
- Entry creation requires a UUID `Idempotency-Key`. An identical retry returns the saved entry;
  reusing a key for a different payload is a conflict. Reuse the same key when the original write's
  outcome is uncertain. Do not silently generate a new key for an automatic retry.
- `POST /v1/entries/reconcile` resolves an uncertain outcome using the owned customer UUID and
  idempotency key. It shares a database advisory lock with entry creation. A saved key returns
  its original receipt. An unused key is durably retired before `not_saved` is returned; a delayed
  original request then receives `409 REQUEST_RETIRED` instead of committing. Reconciliation
  neither inserts a financial entry nor deletes one.
- Posting timestamps are stored with timezone. A separate date-only transaction date defaults to
  today in `Asia/Kolkata`, accepts valid dates from 2000 through today, and rejects future dates.
  Display dates and the received-this-month summary use that IST business calendar; amounts
  received are recorded payments, not payment-provider settlement data.

Customer creation is an ordinary POST and is not an idempotent financial operation. A network
timeout can leave its result uncertain; check the customer list before manually repeating it.
Uniqueness constraints prevent saving another record with that shop's same phone or code.
Customer edits increment the version and update timestamp; an uncertain edit should be reloaded
before retrying. A stale version returns `CUSTOMER_VERSION_CONFLICT` without overwriting data.
Future imports, refunds, exports and reminder delivery need their own explicit contracts.

Migration 002 backfills customer identification and version metadata without changing UUIDs,
creation dates, ledger references or balances. Existing normalized phone duplicates cause a
transactional migration failure requiring explicit remediation; no automatic record merge or
ledger reassignment occurs. See [customer management](customer-management.md).

Migration 003 adds date, correction and receipt metadata without updating old monetary rows.
For legacy entries the transaction date falls back to the IST date of `createdAt`, and missing
previous/current balance snapshots remain `null`; they are never invented. The append-only trigger
remains active. Readiness requires migration 003 and its schema.
It also creates `ledger_request_retirements`, an append-only, RLS-enabled registry keyed by
owner and idempotency key with an owned-customer foreign key. This registry records safely
retired requests, not financial transactions. Both creation and reconciliation acquire the same
canonical owner/key advisory transaction lock before the customer row lock. Repeated checks
can therefore safely resolve a previously interrupted reconciliation response too.

## API behavior

Routes are versioned under `/v1`. `/health/live` checks the process; `/health/ready` checks
configured auth and database availability/latest required schema. Configuration readiness does not promise
Supabase network availability or email delivery.

Errors have a stable `{ error: { code, message, requestId } }` envelope. Caller-facing messages
exclude SQL, connection strings and token content. Requests have bounded bodies, bounded list
limits and rate controls. Search and pagination remain server-side; the browser does not download
the complete ledger. See [the OpenAPI contract](api.openapi.yaml) for request/response shapes.

Customer search matches name, mobile, customer code and UUID. A profile history endpoint checks
customer ownership before returning a bounded page, with an optional `udhaar`, `payment` or `adjustment` filter.
A foreign customer's history does not become an apparently valid empty page.

The API can boot without database/auth variables so the UI can explain setup. Business endpoints
remain unavailable until configured. Partial configuration and malformed environment values
must fail validation rather than enable an insecure fallback.

## Frontend behavior and performance

The UI uses a small React surface, shared controls, CSS and SVG, and device system fonts. No
remote font request, illustration download, charting library, animation framework or AI SDK is
required for the ledger. English and Hindi copy live in explicit dictionaries. Dates and INR
display use locale-aware formatting; the data model is language-independent.

Initial data, loading, empty, no-results, authentication, setup, offline and error states are
distinguishable. Customer/ledger writes show success only after server acknowledgement. Failed
forms retain their draft. Requests can time out and be retried; reads must not overwrite newer
state when an older request finishes late. Monetary writes are never optimistically marked saved
or queued offline. Authentication SDK session storage is distinct from customer/ledger storage.

Customer list rows open an individual profile without discarding list search/page state. Profiles
show the full UUID, shop code, mobile, creation date, outstanding and separate activity/payment
views. A shared form handles create and edit, maps duplicate/stale errors to localized guidance,
and retains input on server failure. Profile and edit state are scoped to the signed-in owner.

Manual entries, voice drafts and correction flows share explicit review, confirmation and server-
confirmed receipt behavior. Financial writes never start merely because a transcript or model
response arrived. An uncertain write retains its reviewed payload and retry identity. The
**Check transaction result** action reconciles that exact key before the UI treats the outcome
as saved or safely not saved. The UI does not encourage abandoning an unknown write and
resubmitting it under a new key.

## Voice and AI boundary

The browser captures at most 30 seconds/4 MiB through MediaRecorder after a user microphone action.
Audio goes through the authenticated API to a real transcription provider. Tracks and capture timers
are released on stop/cancel/unmount. Manual text remains available. The UI supports English/Hindi;
voice language hints support Hindi, Bengali, English and Hinglish.

`modules/assistant` uses server-only OpenAI configuration and built-in fetch. Structured extraction
returns a decimal INR string, customer name, purchase/payment type, description, date, language,
confidence and a compound-command flag. Provider output is strictly validated. The model receives
the command and date context, never customer balances or the shop's full customer list.

The understanding service has read-only customer repository capabilities. It resolves only owned
records and auto-selects only a unique exact normalized name match. Missing/ambiguous customers,
invalid amounts or dates, low confidence and multiple transactions require clarification. One
transaction is reviewed at a time; AI cannot create correction adjustments or invoke financial writes.
Manual corrections follow the same confirmation boundary and financial engine.

The provider adapters have bounded requests/responses and timeouts. Costly assistant routes have
per-owner rate limits. Audio is raw binary with a route-specific size limit; ordinary JSON retains
the smaller 16 KiB limit. Missing keys, provider refusals, invalid output and network failures are
explicit failures, never simulated success. See [voice ledger details](voice-ledger.md).

The target is affordable Android devices on slow networks. Lightweight dependencies and bounded
responses support that target; they do not replace measurement on physical devices, low-memory
browsers, poor signal and real Hindi-language workflows.

## Environment and deployment

Root `.env` is used by Compose. `apps/api/.env` is API-only; `apps/web/.env.local` is Next.js-only.
All are ignored by Git. Examples contain local development values, never production secrets.
`NEXT_PUBLIC_*` variables are public build-time frontend configuration. `API_ORIGIN`, database
credentials and API logging settings remain server-side.
`OPENAI_API_KEY` is API-only; configurable model defaults are `gpt-4.1-mini` for understanding and
`gpt-transcribe` for transcription. Microphone recording needs HTTPS outside permitted localhost
contexts. The frontend Permissions-Policy permits microphone access only for its own origin.

The two Node.js processes can scale separately. Keep the API/database on private networking and
expose the frontend over HTTPS. Run migrations as a deployment step, then gate API traffic on
readiness. Configure pool sizes for the total number of replicas, not a single process. Preserve
database backups and test restoration before relying on the ledger for business records.

## Extension boundaries

AI and voice produce a reviewable entry draft through a dedicated provider adapter. They use
the validated ledger service only after explicit user confirmation; model output never writes
directly to the database. Additional interface languages extend the dictionaries and locale
formats. Phone sign-in belongs in the auth adapter with a configured SMS provider.
Reminders and WhatsApp delivery belong in a background-job integration with consent, scheduling,
delivery state and idempotency. None of those future external services are simulated.
