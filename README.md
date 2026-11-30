# CHOTU

The existing application now uses a mascot-led cream, brown and deep red interface, with Home,
Customers, Chotu AI, Reports and Profile in the mobile bottom bar. All financial actions still use
the original validated ledger engine. Reports display real read-only totals; customer filters and
last-transaction dates come from the owned database. WhatsApp sharing previews a customer's
real balance and latest20 entries, then opens a composer without sending automatically.

See [design context](DESIGN.md), [mascot asset and prompt](docs/mascot.md), and
[verification evidence](docs/verification.md). The mascot was generated from the written description
because no reference image was attached; its single local asset can be replaced without altering UI logic.

A mobile-first udhaar ledger foundation for neighbourhood shopkeepers in India. Built with
Next.js, React, a standalone Fastify API, PostgreSQL and Supabase Auth. The interface supports
English and Hindi.

This product includes customer creation, editing and searchable profiles with transaction
and payment histories, credit purchases, full/partial payments, auditable corrections and receipts.
Voice-assisted drafts support Hindi, Bengali, English and Hinglish. It starts
without external credentials and clearly shows what needs configuration.
It never substitutes sample shop data, simulated transcripts or successful writes.
WhatsApp reminders and external payment collection are not implemented.

## Run locally

Requirements: Node.js 22.14 or newer, npm, Docker with a running daemon, and a Supabase project
for sign-in. A separately installed PostgreSQL 17 database also works.

1. Install the locked dependencies:

   ```sh
   npm ci
   ```

2. Copy the environment examples. In PowerShell:

   ```powershell
   Copy-Item .env.example .env
   Copy-Item apps/api/.env.example apps/api/.env
   Copy-Item apps/web/.env.example apps/web/.env.local
   ```

   In a POSIX shell, use `cp` in place of `Copy-Item`. Each example documents its settings.
   The root `.env` configures Compose; the two application env files configure their own services.

3. Start PostgreSQL and apply the migrations:

   ```sh
   docker compose up -d --wait db
   npm run db:migrate
   ```

   The local connection is
   `postgresql://chotu:chotu_local_only@127.0.0.1:5432/chotu`.
   Set `DATABASE_URL` in `apps/api/.env` to match. The Compose password is only for local
   development. Database data persists in the `chotu_postgres` Docker volume.

4. Configure Supabase Auth as described below, then start both applications:

   ```sh
   npm run dev
   ```

   Open [CHOTU](http://localhost:3000). The API listens on port 4000. The frontend forwards
   `/api/*` to its server-only `API_ORIGIN`; the browser never needs database credentials.

You can also run `npm run dev` before configuring the database or Supabase to inspect the
setup state. Customer and ledger operations require the configured services and a valid session.

On Windows, if Node reports `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, start CHOTU with
`pwsh -File scripts/start-chotu.ps1` instead of `npm run dev`. This helper exports only public
certificates from the Windows trusted-root stores into ignored `artifacts/services`, then sets
`NODE_EXTRA_CA_CERTS` before starting Node. Certificate verification stays enabled; Windows
certificate stores and global environment settings are unchanged.

## Customer management

Each customer has a permanent UUID, a shop-specific customer code, mobile number, creation
date, current outstanding balance and paginated activity/payment histories. Search supports
names, phone numbers, customer codes and UUIDs. Detail edits use a version check so a stale
form cannot overwrite a newer edit.

New customers and detail edits require an Indian mobile number. Common 10-digit, `+91` and
`91`-prefixed formats are normalized before saving. A phone or customer code can appear only
once per shop; another shop may have its own independent record with the same phone or code.
Names alone are not unique. See [customer management](docs/customer-management.md) for API
examples and migration notes.

After updating an existing installation, run `npm run db:migrate` before restarting the API.
Migration 002 preserves existing customers and ledgers. If it detects duplicate phone numbers
within a shop after normalization, it stops for explicit remediation instead of merging records.
Existing customers with no mobile number remain readable; editing them requires adding one.

## Ledger and voice recording

Manual and voice drafts share a confirmation step: check the customer, exact amount, type,
description and date, then explicitly confirm. Only the validated backend transaction engine
saves financial records. Its receipt includes the previous balance and balance after that entry.
Corrections add a linked adjustment with a reason; the original transaction remains unchanged.
If a save response is interrupted, keep the reviewed transaction and use **Check transaction
result**. The backend either returns its saved receipt or retires the unused request key before
reporting `not_saved`, so a delayed original request cannot later commit under that key. Checking
the result does not create a transaction. Do not submit an unknown outcome under a fresh key.

For voice and AI understanding, set these **API-only** variables in `apps/api/.env`:

```dotenv
OPENAI_API_KEY=your_server_side_key
OPENAI_UNDERSTANDING_MODEL=gpt-4.1-mini
OPENAI_TRANSCRIPTION_MODEL=gpt-transcribe
```

Keep the key out of `NEXT_PUBLIC_*` and frontend files. Restart the API after configuration.
An upstream `insufficient_quota` error means API credits or a spending/usage limit needs attention;
waiting and retrying will not restore access. CHOTU reports this as `AI_QUOTA_EXCEEDED`, separately
from temporary request throttling. Check the configured key's OpenAI project/organization using the
[API quota guidance](https://developers.openai.com/api/docs/guides/error-codes).
Recording requires microphone permission and a secure context: HTTPS in production, or a
browser-supported localhost exception during development. Capture stops after 30 seconds and
rejects audio larger than 4 MiB. Type instead when recording is unavailable.

Review and correct the recognised text before requesting understanding. The assistant extracts
a draft and resolves customer candidates only within the signed-in shop. Ambiguous customers,
unclear amounts/dates or low confidence need clarification. Compound commands must be reduced
to one transaction and processed again. Model confidence is an estimate, not a correctness guarantee.

Run `npm run db:migrate` before serving this version. Migration 003 adds transaction dates,
correction links, receipt snapshots and append-only request-retirement metadata without rewriting
earlier monetary entries. Older
entries expose unavailable balance snapshots as `null`. See [voice and ledger recording](docs/voice-ledger.md)
for request examples, recovery rules and verification limits.

## Configure sign-in

CHOTU defaults to **mobile number + SMS code** using Supabase Auth. Indian mobile numbers are
normalized to `+91…`; no password or email link is needed for this path. Existing email sign-in
remains available under **Use email instead**. Real SMS delivery requires enabling Phone in
Supabase and connecting an SMS provider; see [phone sign-in setup](docs/phone-signin.md).

Phone and email sign-in can create separate accounts. Existing email users should keep using email
for their existing khata until their phone is attached to the same Supabase account through a verified
account-linking flow. CHOTU does not automatically link accounts or move ledger records.

For email sign-in:

1. Enable the email provider in your Supabase project's Authentication settings.
2. Allow your app's exact `/auth/callback` URL in Authentication → URL Configuration. For local
   development, allow `http://127.0.0.1:3000/auth/callback` and
   `http://localhost:3000/auth/callback`. The default email template's confirmation link works
   with the PKCE flow: request the link in CHOTU and open it in the same browser and origin.
   The callback exchanges the single-use code for a Supabase session, then returns to CHOTU.
   If your email template includes `{{ .Token }}`, the existing manual code field also verifies
   it with `verifyOtp` using type `email`. Expired links, failed exchanges or links opened in
   another browser require a new sign-in request.
3. Use an asymmetric JWT signing key supported by this API: **ES256 or RS256**. Legacy HS256
   project JWT secrets are deliberately unsupported. See the official
   [Supabase JWT guide](https://supabase.com/docs/guides/auth/jwts) and
   [signing-key documentation](https://supabase.com/docs/guides/auth/signing-keys).
4. Set `SUPABASE_URL` in `apps/api/.env`. Set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `apps/web/.env.local` from the same project.
5. Restart the applications after changing configuration. Public frontend variables are embedded
   during a production build, so rebuild the frontend when those values change.

Supabase handles email delivery, expiry and provider rate limits. Configure production SMTP
before using real customer accounts. No development token, fake user, service-role browser key,
or authentication bypass is provided. SMS OTP uses the configured Supabase phone provider.

## Database options

- **Local PostgreSQL:** use the included Compose service, or point `DATABASE_URL` to your own
  PostgreSQL instance and run the migrations.
- **Supabase Postgres:** use a server-side database connection string that can run the migrations
  and access the tables. Keep it in the API environment. Apply migrations using a direct or
  session-pooler connection; use your provider's verified TLS configuration.

The database can be independent of the Supabase project used for authentication. User IDs come
from verified Supabase JWT subjects. The API enforces ownership on every query. Row-level security
is enabled without public policies to deny direct browser/Data API access; the API's trusted
database role accesses the tables. Do not add anonymous or authenticated public table policies
to make frontend calls work—the browser calls the API. See [architecture](docs/architecture.md).

## Development commands

| Command                | Purpose                                                   |
| ---------------------- | --------------------------------------------------------- |
| `npm run dev`          | Start the API and Next.js together                        |
| `npm run db:migrate`   | Apply tracked SQL migrations                              |
| `npm run typecheck`    | Check TypeScript across workspaces                        |
| `npm test`             | Run unit and HTTP boundary tests                          |
| `npm run test:db`      | Run PostgreSQL integration tests with `TEST_DATABASE_URL` |
| `npm run lint`         | Run ESLint                                                |
| `npm run format:check` | Check formatting                                          |
| `npm run format`       | Format source and documentation                           |
| `npm run build`        | Build the API and frontend for production                 |

Use a dedicated disposable database for `TEST_DATABASE_URL`; integration tests create test
records and clean them up. CI runs the database tests against PostgreSQL 17. Real Supabase
email delivery still requires an external project and must be verified with that project.

## Production deployment

Deploy the applications as separate Node.js services after `npm ci` and `npm run build`:

```sh
npm run start -w @chotu/api
npm run start -w @chotu/web
```

Set production environment variables through your hosting provider, run migrations before
starting the API, and set the frontend's `API_ORIGIN` to the API's private address. Set `HOST`
as needed for your container environment. Terminate HTTPS at your reverse proxy and keep
PostgreSQL off the public internet. Use a supported Node.js version, encrypted database
connections, backups and a rotation process for secrets. Configure the database role according
to the ownership model in [architecture](docs/architecture.md).

Use `/health/live` for process liveness and `/health/ready` for database/auth configuration
readiness. A successful readiness check does not verify email delivery or a live user login.
Manual customer/ledger operations do not need an AI key. Transcription and AI understanding
call the configured OpenAI service; missing configuration is reported explicitly. Readiness
does not establish provider availability or speech accuracy.

## Layout

```text
apps/web/                Next.js frontend, UI, locale and auth adapters
apps/api/                Fastify routes, auth, validation and persistence
apps/api/migrations/     Versioned PostgreSQL migrations
packages/contracts/      Shared JSON types and monetary limits
docs/api.openapi.yaml    HTTP API contract
docs/architecture.md     Boundaries, data rules and extension points
```

Money is stored as integer paise, ledger writes are idempotent, and payments cannot exceed a
customer's outstanding balance. Customer/ledger data is not stored offline and financial writes
are never queued while disconnected. The small client UI, system fonts, bounded API responses
and explicit retry controls target slower connections and modest Android devices. Physical-device
performance and Indian-language usability should be measured before a public launch.
