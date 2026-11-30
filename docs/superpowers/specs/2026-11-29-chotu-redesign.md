# CHOTU interface redesign

The current user brief authorizes a full visual and navigation redesign of the existing application.
Preserve authentication, owner isolation, migrations001–003, API compatibility, customer forms,
voice capture/transcription/understanding, financial confirmation, receipts and retry recovery.

## Direction

An approachable neighbourhood shop assistant: warm cream surfaces, brown ink, deep red actions,
soft orange accents and green received-payment labels. Chotu, wearing a red turban, cream kurta
and checked gamcha, welcomes the shopkeeper and anchors the conversation. No reference image
was attached or found in the workspace; create an original mascot from the written description.
Use a single optimized local asset, not an image of an application screen. All controls remain HTML.

Desktop uses a quiet side navigation and a working dashboard. Mobile uses five bottom destinations:
Home, Customers, Chotu AI, Reports and Profile. Preserve access to the complete Udhaar book from
recent activity and Reports. The AI action is prominent but every destination has a readable label.

Home: greeting, four real summary figures, the existing voice assistant, six useful quick actions,
and recent activity. The assistant shows editable recognized text, then a validated real-customer
draft, then explicit Confirm / Edit / Cancel. No generated reply claims a financial write succeeded.

## Existing-data additions

No schema changes. Extend read projections only: today's IST credit-purchase total and customer
last posting timestamp. Add a server-side outstanding/settled customer filter, preserving pagination
and search. Reports display authoritative overview values and link to the complete paginated ledger.
WhatsApp sharing previews a real owned customer's current balance and latest20 ledger entries,
clearly identifies truncation, and opens a composer only on a separate explicit action. Never claim
delivery, call an external message API, or silently share the ledger.

Notification icon opens actual service/connectivity/save information for this visit. It does not claim
a push-notification integration or display invented unread counts. Profile reuses account/settings.

## Quality

44px minimum targets, 16px input text, native accessible selects/dialogs, keyboard focus, high
contrast, Hindi layout, no horizontal document overflow at320px, and sufficient bottom-nav padding.
Mascot entrance animation is finite; microphone pulses only during recording. Reduced motion
disables decorative motion. No remote fonts, chart libraries or new runtime dependencies.
Verify existing tests, additive read models, share formatting, all five mobile destinations, customer
edit/history, voice draft/confirmation, financial receipts, errors and desktop layout.
