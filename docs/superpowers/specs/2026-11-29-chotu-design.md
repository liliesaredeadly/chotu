# CHOTU foundation

Build a local, maintainable product foundation for neighbourhood shopkeepers in India.
The user authorizes Next.js/React, Node.js, PostgreSQL/Supabase, API separation, environment
management and an authentication-ready structure. Implementation defaults below are builder choices.

## Approach

Use an npm TypeScript monorepo: Next.js App Router frontend, standalone Fastify API,
PostgreSQL through pg, and Supabase Auth with asymmetric JWT verification via JWKS.
A FastAPI backend is also viable, but one language and shared JSON contracts reduce maintenance.
No hosting platform is provisioned; deployment instructions cover these separate services.

## Scope and boundaries

- English and Hindi dictionaries, INR integer paise, Asia/Kolkata display dates.
- A real customer/ledger vertical slice validates architecture; no seeded customer balances.
- Unconfigured, signed-out, empty, loading, offline and failed states are explicit.
- Authenticated API calls always scope by verified user UUID. No development auth bypass.
- PostgreSQL tables deny direct public Data API access. The API is the data boundary.
- Append-only ledger; positive udhaar/payment entries. Payments cannot exceed outstanding.
- Entry writes require an idempotency key; retrying a key cannot duplicate a monetary entry.
- Bounded pagination and parameterized queries; no monetary writes queued offline.
- No AI, voice, WhatsApp, reminders or payment integration is simulated or activated.
- System fonts, CSS/SVG visual language, no UI framework, chart bundle or remote imagery.

## Verification

Typecheck, lint, formatting, production build, HTTP/auth/error tests and real PostgreSQL
integration tests where available. Inspect the rendered UI at desktop and phone width.
Document unavailable external services and distinguish integration evidence from live auth testing.
