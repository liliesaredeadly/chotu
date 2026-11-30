# Mobile sign-in setup

CHOTU's default sign-in is an Indian mobile number followed by an SMS code. The browser asks
Supabase Auth to send and verify the code; the API continues to verify the resulting JWT and scope
every shop record by its user UUID. No SMS or service-role credentials belong in browser variables.

## Connect a real SMS provider

For a first-device test, use **Twilio Verify**, which Supabase recommends for phone OTP:

1. Create a [Twilio account](https://www.twilio.com/try-twilio). Complete its account and phone
   verification yourself. Check the current trial terms before upgrading or paying.
2. On the current Twilio trial, open **Identity → Verify → Overview → Try out Verify** (or
   **Home → Identity → Send a verification**). The request preview contains the trial's existing
   **Verify Service SID**: the `VA…` identifier in `/Services/VA…/Verifications`. Twilio documents
   using that service with its Verification and VerificationCheck APIs during the trial. Creating
   or managing your own custom Verify Service requires upgrading; do not assume the trial allows
   that step. Use your own verified recipient and follow the trial's country and recipient limits.
   With an upgraded account, create a dedicated Verify Service and configure its SMS channel and
   geographic permissions. The trial integration still needs an actual end-to-end SMS check.
3. In your existing Supabase project, open **Authentication → Sign In / Providers → Phone**.
   Choose **Twilio Verify** and enter the Twilio **Account SID**, **Auth Token**, and
   **Verify Service SID** directly in the provider settings. Enable Phone sign-in and save.
   Keep credentials out of chat, source files, and `NEXT_PUBLIC_*` variables.
4. Refresh CHOTU, choose **Sign in**, and enter your Indian mobile number. **Send SMS code**
   should advance to the code field only after the provider accepts the request.
5. Enter the latest code on that same CHOTU screen. Verify that the dialog closes and the Profile
   shows your mobile number. Delivery and real sign-in must be checked on your device; unit tests
   do not prove that your provider account can send SMS.

If the provider is disabled, CHOTU explains that SMS sign-in needs setup and keeps email available.
If delivery is rejected, check the provider console's recipient, country, trial and delivery settings.
Do not repeatedly request codes: provider rate limits apply. Codes are not written to logs or storage
by CHOTU, and missing sessions are never treated as successful verification.

## Before serving other shopkeepers

Use the provider's current India onboarding and sender requirements for your business and route;
do not assume a successful trial establishes production delivery. Review pricing, geographic
permissions, spending limits, abuse controls and recipient support before opening signups widely.
Supabase supports a CAPTCHA integration, but CHOTU does not yet present a CAPTCHA challenge:
do not enable a required challenge until that UI is implemented and verified.

Existing email users should continue with email to access their khata. Starting phone sign-in as a
new user can produce a different Supabase UUID and an independent empty shop. Attaching a phone
to an existing account must be a separate verified action while signed into that account; CHOTU
does not implement account linking or ownership transfers.

The database must also be configured and migrated before customer and ledger operations work.
Phone authentication and database readiness are separate setup steps.

Official references: [Supabase phone sign-in](https://supabase.com/docs/guides/auth/phone-login),
[Twilio trial rules](https://www.twilio.com/docs/usage/trials), and
[Twilio Verify trial API setup](https://www.twilio.com/docs/usage/trials/try-out-verify), and
[Twilio India SMS guidance](https://www.twilio.com/en-us/guidelines/in/sms).
