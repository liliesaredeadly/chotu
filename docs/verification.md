# CHOTU verification

Verified locally on Windows with Node.js 22.14.0, on 29 November 2026.

- TypeScript across frontend, API and shared contracts; ESLint and Prettier.
- Production API and Next.js builds.
- 65 passing tests (29 API, 36 frontend) cover HTTP boundaries, JWT cryptography, real PostgreSQL WASM persistence,
  tenant isolation, integer paise, payment limits, idempotency, normalized customer identities,
  versioned edits, history filters, safe migration rollback and pagination recovery. Financial tests
  also cover exact paise, partial/full payments, linked adjustments, unchanged original entries,
  immutable receipt snapshots after customer renames, safe retries and request-key retirement.
- Assistant tests cover real owned-customer database lookup for multilingual drafts, ambiguous
  names, invalid amounts/dates, compound commands, malformed/refused provider output, configured
  transport payloads, timeouts, bounded audio and safe service-unavailable responses. Browser
  capture tests cover permission failure, cancel/unmount races, recording limits and track cleanup.
- Client tests cover uncertain 5xx responses, sticky uncertainty after session failure and late
  responses that must not clear the retry key of a newer identical transaction.
- English/Hindi overview, customers and settings inspected in a browser at 375px and 1280px.
  Keyboard language switching works; no document horizontal overflow at 375px and no console
  errors in the inspected workflow. Native selects intentionally use platform popup behavior.
- Local HTTP: frontend 200; proxied readiness 503 with database/auth `not_configured`.
- PostgreSQL Compose configuration validates. The installed dependency audit reports zero advisories.
- Customer UI was exercised against a separate, temporary PostgreSQL WASM database through
  the real API and production customer components: create, required fields, edit, canonical phone
  duplicates, code duplicates, formatted phone search, profile details, transaction pagination,
  payment filtering and Hindi layout at 375px. That test process was stopped afterwards.
- Ledger and voice production components were exercised against a second isolated PostgreSQL
  WASM database through the real API: rejected zero amount, explicit review before financial POST,
  ₹500.29 purchase, partial ₹300.29 payment, full ₹1,000 payment to zero outstanding, understood
  draft confirmation, linked correction and server-confirmed receipts. A test-only provider returned
  extraction fixtures; this browser check does not demonstrate live LLM or speech accuracy.
- Controlled transport failures exercised a commit followed by a lost 504 response, a subsequent
  401, disabled close/back/Escape while unresolved, and reconciliation returning the original receipt
  without another financial entry. A request lost before reaching the engine was reconciled as
  not saved, unlocked for editing, then saved only after a fresh explicit confirmation. Backend
  tests verify delayed original requests cannot save with the retired key.
- Compound commands disable review; invalid AI amounts require correction; customer search
  shows no-results correctly. Hindi UI and Bengali/Hinglish input selection were inspected at
  375px with no document horizontal overflow. Dashboard overview, customer and ledger navigation
  remain available; the inspected dashboard reported no browser console errors. Temporary
  verification server and tab were stopped/closed, and viewport overrides reset afterwards.
- The premium UI static audit passes in strict mode. Its result is static evidence alongside,
  rather than a substitute for, the runtime checks above.

No Supabase project credentials were supplied, so live OTP delivery and the production Supabase
sign-in journey were not exercised. The isolated UI test used a test-only verifier, not a production
authentication bypass. Docker's daemon was unavailable, so native PostgreSQL concurrency
tests were not run locally. `npm run test:db` and CI cover concurrency with a configured PostgreSQL
instance. PGlite runs PostgreSQL itself in WASM but uses one connection, so its results are not
evidence for native multi-connection concurrency. Physical low-end Android performance and
Hindi usability still require device and native-user review.

No production credentials were supplied for OpenAI. Real provider adapters are implemented, but
live transcription/LLM requests and physical microphone recognition in Hindi, Bengali, English and
Hinglish were not exercised. Run those checks with the configured provider on representative Android
hardware. Production data is never replaced with fixtures; missing services remain visibly unavailable.
Reminders and external payment collection are not implemented.

## Mascot interface redesign

The existing application was redesigned in place. Authentication, ledger writes, correction rules,
receipt snapshots, idempotency/reconciliation and migrations001–003 were preserved. Additive read
projections supply today's IST credit purchases and customer last-posting dates. Balance filters run
before counting and pagination. WhatsApp sharing opens a composer after a real ledger preview; it
does not send a message or claim delivery.

The new mascot is an original illustration from the user's written description because the referenced
image was not attached or present in the workspace. The local transparent WebP is 43,952 bytes.
Its prompt and replacement location are recorded in `docs/mascot.md`. No remote fonts or new
runtime dependencies were added. Reduced-motion CSS disables mascot and microphone animation.

The production Workspace and feature components were browser-tested against an isolated PostgreSQL
WASM instance with test-only authentication and AI extraction fixtures, including:

- Home, Customers, Chotu AI, Reports, Profile and the retained Udhaar book; desktop side navigation
  and the five-item mobile bottom bar. No document horizontal overflow in inspected English/Hindi
  screens at 320px/375px or desktop at 1280px; inspected app console contained no errors.
- Actual dashboard figures; a transcript retained across Home/AI navigation; language popup options;
  corrected AI amount reflected in the question; Edit returned to the same draft; Cancel cleared the
  proposal without writing; explicit confirmation produced the authoritative receipt.
- Payment shortcut preselected payment, paginated actual customer choices, partial payment receipt,
  lost-response guards with disabled Edit/Cancel/Escape, and safe reconciliation to the original receipt.
- Server-filtered pending/settled customer counts, no-results recovery, retained search after profile
  return, customer phone editing, required-field validation, customer creation, dates and history.
- Real WhatsApp preview and encoded composer link inspected locally; the external link was not
  activated and no WhatsApp message was sent. Unit tests cover bounded history and authoritative balance.
- Auditable correction receipt, truthful local notification status, reports-to-ledger navigation, and
  sign-out immediately replacing private metrics with unavailable values.

The UI static audit and official DESIGN.md linter were run. DESIGN.md has zero errors; orphan-token
warnings reflect documented CSS token ownership. Physical Android speech accuracy, live Supabase
OTP and OpenAI calls, and native multi-connection PostgreSQL checks remain the configured-service
checks described above, not claims inferred from the isolated browser fixture.
