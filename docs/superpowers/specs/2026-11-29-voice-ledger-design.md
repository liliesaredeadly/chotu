# Voice-assisted ledger extension

Extend the existing monorepo and preserve completed authentication, customer management, search,
profiles and migrations 001–002. The current one-owner/one-shop boundary remains unchanged.

## Financial engine

Keep integer paise, owner-scoped queries, database transactions, customer row locks and required
UUID idempotency keys. Add migration 003; never rewrite or delete historical monetary records.
New entries store previous/current balance snapshots and transaction date separately from posting
timestamp. Legacy entries retain their original data and expose null snapshots where none were stored.
Adjustments use positive amounts plus increase/decrease direction, a mandatory reason in note and
a link to an existing same-customer, same-owner entry. Reject a decrease below zero. Customer
balances, overview and all histories include adjustment deltas. Payment totals count only payments.
Server receipt snapshots are authoritative and replay unchanged for an identical idempotent retry.
Transaction dates default to today's IST date, accept valid past dates from 2000, and reject future dates.

## Voice and understanding

Use bounded MediaRecorder audio via an authenticated backend transcription adapter. Support Hindi,
Bengali, English and Hinglish language hints; always offer manual text. Microphone access occurs
only after a button press, stops tracks on cancel/unmount, and is limited to 30 seconds/4 MiB.
The transcript is shown and editable before a separate understanding request.

Use real OpenAI REST adapters, with server-only OPENAI_API_KEY, configurable understanding and
transcription model names. Missing configuration returns an explicit service-unavailable response,
never a simulated transcript or deterministic parser advertised as AI. Provider responses are strictly
validated. Extraction contains customer name, type, decimal amount string, description, date,
language, confidence and multiple-transaction flag. LLMs never receive a balance and never write SQL.
The read-only understanding service resolves customers only within the authenticated shop; only
unique exact matches may auto-select. Missing/ambiguous names, invalid amounts/dates, low model
confidence or multiple transactions require clarification. Confidence is a model estimate, not certainty.
The UI allows verified customer selection and manual correction before confirmation. Process one
transaction at a time; compound commands require clarification rather than dropping extra transactions.

## Confirmation and receipt

Both manual and voice entry share a review/confirm/save boundary. Review shows selected real
customer, type, exact amount, description and date. Only the explicit confirmation action sends a
financial POST. Uncertain requests freeze the payload and retain the same idempotency key. Offer
Check transaction result via authenticated POST /v1/entries/reconcile with the customer and original
key. Return the existing receipt when saved; otherwise durably retire the unused key before reporting
not_saved. Creation and reconciliation serialize on the same owner/key advisory transaction lock
before the customer row lock, so a delayed original request cannot commit after not_saved. A retired
key cannot create an entry. Keep the draft locked until reconciliation resolves; only not_saved permits
a fresh draft/key and another explicit confirmation. Reconciliation never deletes financial records.
Display the server-confirmed receipt and balance after saving. AI/voice cannot create adjustment entries;
corrections use a separate manually confirmed flow with audit linkage and reason.

## Verification

Keep existing tests. Add SQL/HTTP coverage for partial/full payments, adjustments, immutable history,
balances/receipts, duplicate retries, concurrent updates and schema upgrades. Test provider adapters
with transport doubles only in tests, rejection of malformed output and actual owner database lookup.
Test capture lifecycle, permission errors, wrong amounts, multiple commands, manual fallback and
network ambiguity. Browser-test production components against an isolated real PostgreSQL WASM
database. Live provider speech quality and delivery require credentials; disclose that limit.
