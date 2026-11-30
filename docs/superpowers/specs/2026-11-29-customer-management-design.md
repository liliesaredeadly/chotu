# Customer management

Extend the existing Next.js/Fastify/PostgreSQL product. One authenticated owner represents one
shop in the current account model. All customer and history lookups and edits derive owner ID
from the verified JWT; owner IDs cannot be supplied by clients.

## Customer identity and duplicate rules

Customer UUID is immutable and globally unique. A human-readable `customerCode` is unique within
each shop, normalized to uppercase and editable, with 1–32 letters/digits/hyphens. Generate a
code when creation leaves it blank. New customers and all detail edits require a valid Indian
mobile. Normalize 10-digit, +91 and 91-prefixed formatted inputs to +91 plus 10 digits. A database
unique index over owner and canonical phone prevents concurrent duplicate creates/edits. Same
names remain allowed; the same phone/code can exist in different shops.

Migration 002 preserves UUIDs, creation dates, balances, ledgers and legacy null phones. Existing
canonical duplicate phones must cause an actionable migration failure; never merge/delete customer
or ledger data automatically. Legacy null phones remain visible and require completion on edit.

## API and UI

Customers return code, creation/update timestamps, version and computed outstanding balance.
GET /v1/customers/:id returns the owned customer or404; PATCH accepts complete name/phone/code
and the last-read version, returns409 if stale, and never accepts balance, ownership or creation
date changes. Search matches name, phone, customer code and UUID, with bounded pagination.
GET /v1/customers/:id/entries supports optional kind=udhaar|payment with pagination; customer
ownership is checked even for empty history. Existing general entries and append-only rules remain.

List rows open a focused profile panel. Profile shows name, mobile, code, UUID, creation date,
current outstanding and paginated all/udhaar/payment histories. Customer form is shared by create
and edit. Duplicate/stale/uncertain failures are localized and preserve drafts. No optimistic money
or detail saves, no offline writes, and no synthetic profile data in the production application.

## Verification

Test create/read/edit/search/history, normalized duplicate phone and code, cross-shop isolation,
immutable fields, stale edits, migration legacy duplicates and concurrent uniqueness in native PG
where available. Keep English/Hindi copy, shared primitives and existing visual tokens. Run
typecheck, lint, formatting, tests, build and browser checks with available service configuration.
