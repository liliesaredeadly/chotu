# CHOTU redesign implementation

Spec: `docs/superpowers/specs/2026-11-29-chotu-redesign.md`.

- [x] Inspect existing architecture, UI, domain contracts, assets and canonical components.
- [x] Create and optimize the original mascot; reconcile DESIGN.md with the approved brand.
- [x] Add authoritative read-only metrics, customer dates and server-side balance filters.
- [x] Redesign the shared shell, home, five-destination navigation and real reports.
- [x] Reshape the existing voice workflow as a conversation without changing capture or writes.
- [x] Redesign customer directory/profile and preview real ledger sharing.
- [x] Verify important flows, narrow/desktop layouts, accessibility and build/test checks.

Use the current checkout. Independent agents own read models, voice surfaces and customer surfaces;
the primary agent owns brand assets, shell, overview/reports and integration. The read-model agent
also completed shared CSS/design-context work after its independent API changes passed.

Final evidence: 65 tests pass, TypeScript/ESLint/Prettier pass, production API/Next build exits0,
strict UI audit has zero findings, and the official DESIGN.md lint has zero errors. Inspected
mobile widths320/375 and desktop1280 have no document overflow. See `docs/verification.md` for
the real-component workflow matrix and the configured-service limits.
