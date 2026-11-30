# CHOTU Foundation Implementation Plan

> **For agentic workers:** Use subagent-driven development for independent API and infrastructure tasks.

**Goal:** A runnable mobile-first frontend, API and PostgreSQL foundation with a real ledger boundary.

**Architecture:** Next.js calls a same-origin API proxy. Fastify validates JWTs, inputs and owner scope.
PostgreSQL owns ledger persistence; shared TypeScript types define transport contracts.

**Tech Stack:** Next.js, React, TypeScript, Fastify, pg, jose, Supabase Auth.

**Spec:** docs/superpowers/specs/2026-11-29-chotu-design.md

## Global constraints

No fake data or auth bypass. Integer paise only. No offline financial writes. No unconfigured AI controls.
Client bundles contain no database credentials. User access derives from verified JWTs only.

## Review focus

Tenant isolation, concurrent/duplicate payment writes, unavailable dependencies, expired sessions,
and narrow-screen keyboard/input behavior.

### Task 1: API and database vertical slice

- [x] Create apps/api with validated config, auth, errors, routes, service/repository boundaries and migration runner.
- [x] Add health, me, overview, paginated customers/entries and customer/entry creation endpoints.
- [x] Add SQL migration, transactional payment validation, idempotency and tests.

### Task 2: Operations and documentation

- [x] Add Compose PostgreSQL, environment examples, CI, OpenAPI and setup/deployment guidance.
- [x] Document auth signing keys, DB trust boundary, performance constraints and deliberate future work.

### Task 3: Product frontend

- [x] Add branded responsive shell, English/Hindi locale, shared controls and honest service states.
- [x] Add Supabase email OTP sign-in, authenticated API client, customers and ledger forms.
- [x] Keep drafts on failed requests, prevent duplicate submissions, cancel stale reads and support pagination.

### Task 4: Integration and verification

- [x] Install/lock dependencies; run typecheck, tests, lint, format and production build.
- [x] Review security and integration boundaries; fix findings.
- [x] Inspect mobile/desktop UI, keyboard, locale, setup and error states; report external-service limits.
