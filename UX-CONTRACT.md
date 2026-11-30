# CHOTU interaction contract

Business authority: `docs/superpowers/specs/2026-11-29-chotu-design.md` and
`docs/superpowers/specs/2026-11-29-customer-management-design.md` and
`docs/superpowers/specs/2026-11-29-voice-ledger-design.md` and
`docs/superpowers/specs/2026-11-29-chotu-redesign.md`; JSON contracts:
`packages/contracts/src/index.ts`; HTTP contract: `docs/api.openapi.yaml`.

| Capability     | Canonical owner                              | Source of truth | Allowed variants                              | Verification                     |
| -------------- | -------------------------------------------- | --------------- | --------------------------------------------- | -------------------------------- |
| Select/Listbox | components/ui.tsx Select                     | DESIGN.md       | native platform popup                         | Browser keyboard/narrow check    |
| Form           | components/ui.tsx Field                      | This contract   | customer, ledger, sign-in                     | Inline errors, first error focus |
| Scrollbar      | app/globals.css                              | DESIGN.md       | global standard + WebKit fallback             | Static audit and browser         |
| Toast          | features/workspace/workspace.tsx live region | This contract   | confirmed success                             | Browser                          |
| CRUD           | lib/api.ts and feature hooks                 | API contract    | customer create/read/edit; ledger create/read | API tests and browser            |

## Navigation and state

Home, Customers, Chotu AI, Reports and Profile are the five mobile bottom-navigation destinations.
Desktop also exposes the Udhaar book directly; the mobile book is available from recent activity
and Reports. Profile reuses the existing account/settings workflow. Notifications show actual
connection and saved-entry information from the current visit, without invented unread counts or
an implied push-notification service. Tabs use ordinary
buttons with aria-current because they navigate panels rather than implement an ARIA tab widget.
Search and pagination remain in memory across panel changes. Open dialogs retain their account-bound
draft until the user cancels or starts a new entry. No customer data persists in browser storage.
Home and Chotu AI keep the same assistant component mounted when switching between them.
Leaving that surface stops microphone capture through the existing unmount cleanup.
Customer list rows open individual profiles. Returning to the list preserves search and pagination.
Customer details can be edited through the shared customer form. Ledger entries remain append-only;
no customer/ledger deletion control exists and deletion policy is future work.

Profiles show permanent UUID, shop-specific code, mobile, creation date and outstanding balance.
All activity, udhaar and payment history filters are ordinary buttons with `aria-pressed`, reset
history pagination, and preserve safe list context. Histories remain paginated rather than downloading
the full account. A missing/foreign customer has an explicit unavailable state and return action.

## Forms and reads

Forms use noValidate, labels, inline aria-describedby errors and first-error focus. Failed writes
retain all inputs. Saved means server-confirmed. Monetary forms reuse their idempotency key after
uncertain completion; changed payloads get a fresh key. Duplicate submits are blocked synchronously.
Network errors on customer creation ask users to check the list before retrying (no idempotency claim).
New customers and customer edits require a valid Indian mobile. Duplicate phone/code errors identify
the conflicting field without revealing another shop's records. Edits submit the last-read version;
a stale-version conflict preserves the draft and offers an explicit reload path. No automatic edit
retry or optimistic success is allowed. An uncertain edit requires reloading the authoritative profile.
Native select is intentional for small option sets, with a paginated customer choice surface for large lists.
Search submits explicitly to avoid requests per keystroke, has a clear action and resets pagination.
Customer search covers names, mobile numbers, shop codes and UUIDs; phone formatting is normalized
on the API as defined by the customer-management specification.
All/udhaar-pending/settled filters execute on the server before counting and pagination, reset the
list offset and retain the committed search. Last-transaction dates are real owned ledger posting
timestamps; an account without entries displays an explicit no-transactions label.
Reads use AbortController, timeouts, generation-safe commits and explicit retry. No automatic financial retries.
Payment conflicts keep the form open and request a balance refresh.

## Transaction confirmation, corrections and receipts

The shared ledger review component owns the confirm/save boundary for manual entries, voice
drafts and adjustments. Recognised text is editable before a separate understanding action.
The confirmation card shows the actual selected customer, transaction type, exact INR amount,
description and transaction date. Only the explicit confirmation action sends a financial POST.
No model response, microphone event or draft preview may write a financial record.

After acknowledgement, show the server receipt and its balance before/after the saved entry.
Those snapshots describe the entry's posting result, not a live balance after later entries.
Legacy null snapshots display an unavailable label rather than a fabricated zero.
Corrections require a direction, positive amount, reason and original entry reference, then the
same confirmation. The original transaction remains immutable and the adjustment is visible.

An uncertain financial request freezes the reviewed payload and retains its idempotency key.
The **Check transaction result** action reconciles that key: a saved result displays the original
receipt; a `not_saved` result means the unused key has been retired and a delayed original cannot
commit. Only a resolved outcome permits a fresh transaction identity and new confirmation.
Duplicate activation is blocked synchronously. Retained retry identities are not an offline queue;
do not encourage reload/abandon-and-resubmit recovery for an unknown financial outcome.

## Voice and clarification

Microphone capture begins only after the recording action and permission. Cancel releases media
tracks/timers, including a permission request that completes after cancellation. Capture stops at
30 seconds and rejects audio over 4 MiB. Permission denial, unsupported capture, empty audio,
network failure and missing provider configuration leave the manual path available.

Hindi, Bengali, English and Hinglish are voice hints; the interface remains English/Hindi.
The signed-out microphone is an actionable sign-in/configuration button. Authentication alone
gates access to transcription; a disconnected ledger must not disable recording or transcript review.
Customer matching, transaction understanding and financial confirmation retain ledger readiness checks.
Provider usage limits and microphone permission/device failures have distinct localized recovery text.
Exhausted provider credits or account limits require setup-person attention; they do not show the
temporary rate-limit instruction to wait and retry. Provider error messages and billing details stay
server-side; the browser receives only a safe application code and localized recovery copy.
Transcription is shown before understanding. Model confidence is labelled as an estimate.
Customer selection uses owned database records; ambiguous/missing matches require explicit choice.
Unclear amount/type/date fields are editable and validated. Low-confidence clarification requires
explicit review; multiple-transaction commands stay blocked until edited to one command and rerun.
The voice flow never produces adjustment entries.

## Dashboard, reports and sharing

Home and Reports share the same authoritative summary values. Today's udhaar is a read-only
server aggregate of today's IST credit purchases, not a sum over recent entries. Payments received
is explicitly labelled as this calendar month's recorded payments. Missing figures stay unavailable.
No graph or demo metric substitutes for a disconnected database.

Quick Add udhaar and Record payment open the existing financial form with the corresponding type
preselected. Balance and sharing actions lead to the customer directory; the selected profile
provides the complete paginated ledger and the sharing action.

WhatsApp sharing independently fetches the selected owned customer and latest20 ledger entries.
The preview identifies the number shown and total, states when the balance was checked, and uses
the authoritative current balance. An explicit Open WhatsApp action opens a prefilled composer;
nothing is sent automatically and delivery is never claimed. Offline, load and session failures
disable that action. The preview does not claim a bounded selection is the full ledger.

## Session and connectivity

Authentication defaults to an Indian mobile number and Supabase SMS OTP, with email sign-in retained
for existing accounts. Number formatting uses the contracts normalizer; possession is verified only
by Supabase. A code is requested before showing the code step, and verification requires an actual
session. SMS-provider setup, delivery failure, rate limits and invalid/expired codes have localized
recovery text. Phone-only sessions display their phone number in the account surfaces. Phone and email
identities are never automatically merged; existing email users retain email access to their khata.
The API independently verifies JWTs. No development bypass.
On session loss, clear private fetched data and account-bound drafts. Offline signals block
writes and display a persistent banner. Reconnect revalidates data. Session refresh comes from Supabase.
Unconfigured services show setup guidance; unavailable figures never display pretend zeros.

## Localization and access

English/Hindi strings live in lib/i18n.ts; preference alone is stored locally. Currency uses INR,
dates use Asia/Kolkata. Native-user Hindi copy review remains a release consideration. Dialogs
use native showModal focus containment, Escape and trigger restoration. Normal document scrolling,
44px controls, visible focus and reduced motion are baseline behaviors.
