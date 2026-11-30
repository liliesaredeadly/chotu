# CHOTU voice button repair

**Goal:** Make the existing microphone entry point actionable and permit authenticated speech transcription independently of ledger readiness, while retaining editable transcripts, customer validation and explicit financial confirmation.

**Architecture:** Preserve the existing MediaRecorder → authenticated transcription → editable text → read-only understanding/customer lookup → shared TransactionReview → ledger engine pipeline. No new provider, unauthenticated endpoint, database schema or financial write path. Existing owned customer retrieval supplies transaction context; no speculative knowledge base or vector store is needed for recording.

**Constraints:** Keep Hindi/Bengali/English/Hinglish, 30-second and 4-MiB audio limits, cancel/track cleanup, account isolation, decimal-safe money, idempotency and confirmation-only writes. Retain the existing CHOTU visual system and shared controls.

1. Reproduce signed-out decorative microphone and signed-in database-dependent microphone through an isolated browser fixture of the real components. Add focused regression tests for actionable gating, provider errors and capture lifecycle defects discovered during inspection.
2. Make AssistantWelcome microphone a named keyboard-accessible button that opens sign-in/configuration. Use authentication configuration alone for this gate. Remove financial readiness from recording/transcription/retry; preserve it for customer understanding, draft review and saving. Explain unavailable services, permission failures, rate limits and ledger unavailability in English/Hindi. Preserve failed audio for explicit retries; never auto-process a transcript or auto-save.
3. Exercise recording, stop, text review/edit, permission denial, provider429, cancellation, network recovery and confirmation in the isolated fixture. Verify the actual signed-out dashboard on mobile/desktop. Run focused tests, full workspace tests/typecheck/lint/build, then verify live provider/configuration boundaries without creating real financial data.

External setup remains distinct: the previous real OpenAI call returned429; PostgreSQL migrations cannot run until a real saved database credential is present. Do not replace those dependencies with pretend success.
