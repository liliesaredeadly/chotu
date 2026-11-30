# Customer management

The current account model is one shop per authenticated owner. The server obtains that owner
from a verified Supabase JWT; callers cannot supply or change ownership.

## Customer record

| Field          | Meaning                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| `id`           | Permanent globally unique customer UUID                                                                        |
| `customerCode` | Editable, uppercase shop-specific identifier; 1–32 letters, digits or hyphens, starting with a letter or digit |
| `name`         | Customer name, 1–100 characters after trimming                                                                 |
| `phone`        | Indian mobile, saved in canonical `+91` format for new/updated records; legacy records may have no phone       |
| `balancePaise` | Current udhaar minus recorded payments, computed from the ledger                                               |
| `createdAt`    | Original account creation timestamp                                                                            |
| `updatedAt`    | Timestamp of the latest detail edit                                                                            |
| `version`      | Server-managed edit version; send the last-read value when updating                                            |

The profile displays INR and Indian Standard Time. All activity includes both udhaar and
payments; filters expose each history separately. Histories are newest-first and paginated.

## Add, find and edit

Create through `POST /v1/customers`:

```json
{ "name": "Ravi Kumar", "phone": "98765 43210", "customerCode": "RAVI-01" }
```

Omit `customerCode` to generate one. Both phone and customer code must be unique within the
authenticated shop. The same name may be reused, and another shop can independently use the
same phone/code. Phone normalization accepts ten-digit, `+91` and `91`-prefixed input with
spaces, parentheses or hyphens. This contact number is not proof of identity or consent.

Search using `GET /v1/customers?search=RAVI-01&limit=20&offset=0`. Names, phone numbers,
customer codes and UUIDs are searchable. `limit` is 1–100; `offset` is 0–1,000,000.

Read a profile using `GET /v1/customers/{id}`. Update through `PATCH /v1/customers/{id}`:

```json
{ "name": "Ravi Kumar", "phone": "+919876543210", "customerCode": "RAVI-01", "version": 1 }
```

All four update fields are required. Use the version returned by the latest profile request.
UUID, ownership, creation date and balance cannot be submitted as editable fields. The server
updates details atomically and returns the new version; a stale edit returns `409` instead of
overwriting a newer change.

Read activity with `GET /v1/customers/{id}/entries?limit=20&offset=0`; add `kind=payment` for
payment history or `kind=udhaar` for udhaar history. Parent ownership is checked first. A customer
from another shop returns `404`, even when its history would be empty.

## Errors and recovery

- `409 DUPLICATE_PHONE`: a customer in this shop already uses the normalized phone.
- `409 DUPLICATE_CUSTOMER_CODE`: the shop-specific code is already in use.
- `409 CUSTOMER_VERSION_CONFLICT`: reload the profile and review the newer details before editing again.
- `404 NOT_FOUND`: the customer is missing or does not belong to the signed-in shop.
- A write whose response is interrupted may already have completed. Check the customer list/profile
  before repeating it; the UI retains the draft and does not claim the write failed or succeeded.

## Upgrade existing data

Run `npm run db:migrate` before serving this version. Migration 002 assigns codes and version
metadata while preserving original UUIDs, creation dates and all ledger references. Legacy records
without phones stay readable; editing such a record requires a mobile number.

The migration file is `apps/api/migrations/002_customer_management.sql`. Existing customer codes
are backfilled from the full uppercase UUID hex value, so they are deterministic and collision-free.
Their initial update timestamp remains the creation timestamp. New generated codes use `C-`
followed by twelve hexadecimal characters. Readiness requires this migration and the new columns.

If two old records in one shop use equivalent phones, such as `9876543210` and `+919876543210`,
the migration stops and rolls back. A maintainer must review and resolve confirmed data errors
with the shopkeeper before retrying. Do not remove or merge customers, rewrite ledger ownership,
or bypass the constraint just to complete the migration. Keep a database backup before remediation.

Database constraints provide the final duplicate check, including concurrent requests. Application
owner predicates and composite customer/owner foreign keys preserve cross-shop ledger isolation.
These rules do not replace the trusted API database-role boundary described in [architecture](architecture.md).
