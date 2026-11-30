---
version: alpha
name: CHOTU
description: A familiar shop assistant and clear digital khata for neighbourhood shopkeepers in India.
colors:
  primary: '#9d3c2d'
  primary-hover: '#7d2b22'
  ink: '#463027'
  muted: '#7c6659'
  background: '#f8f0e3'
  surface: '#fffcf6'
  border: '#e7d9c4'
  border-strong: '#a1836d'
  accent: '#f0b86e'
  soft: '#fbedd9'
  danger: '#a33b2b'
  success: '#3f714d'
  success-soft: '#edf4e8'
typography:
  sans:
    fontFamily: 'Segoe UI, Nirmala UI, Arial, sans-serif'
    fontSize: '1rem'
    lineHeight: '1.6'
  display:
    fontFamily: 'Trebuchet MS, Segoe UI, Nirmala UI, sans-serif'
  mono:
    fontFamily: 'ui-monospace, Consolas, monospace'
rounded:
  DEFAULT: '0.75rem'
  sm: '0.5rem'
  lg: '1.25rem'
spacing:
  page-max: '76rem'
  section-gap: '1.5rem'
components:
  button:
    height: '2.875rem'
  card:
    rounded: '1.25rem'
  dialog:
    width: '30rem'
---

# CHOTU design system

## Overview

CHOTU should feel like a helpful shop assistant sitting beside a neighbourhood shopkeeper at a
busy counter. The user-approved redesign replaces the former green ledger identity with warm
cream, earthy brown, deep red and the friendly Chotu character. He has brown skin, a smiling face,
a red turban, cream kurta and checked gamcha. The original local illustration was generated from
the written brief because no reference image was attached; its provenance and replacement path
are recorded in `docs/mascot.md`. It is a reusable image asset inside real frontend components,
never a flattened picture of the interface.

The signature is Chotu beside a plain-language conversation and a large microphone. Financial
figures and the next action remain easy to find. Use a practical product register: friendly and
familiar without turning every screen into a promotion. Avoid corporate fintech dashboards,
complicated charts, noisy badges, fabricated activity and perpetual decorative animation.
English and Hindi are interface locales; voice input supports Hindi, Bengali, English and
Hinglish. Show editable recognised text before a separate understanding action.

## Colors

Deep red is the brand/action colour and identifies outstanding credit. Earthy brown is the body
ink; warm cream and off-white separate the page from its cards. Soft orange is an accent, never
essential text. Subtle green identifies received payments, settled balances and confirmed saves.
Every financial state also has a text label or icon, so colour alone never carries its meaning.
Errors use explicit text with the danger tone; an ordinary brand-red button is not an error.
Only light mode is provided. Forced-colors retains system outlines and operable scrollbars.
`apps/web/src/app/globals.css` is the canonical runtime token source. Its `:root` variables
implement the named palette mirrored here. Field borders use `--border-strong` for an identifiable
input boundary. Shared controls, feature styles and semantic financial states consume these
tokens rather than retaining the old green values. Change runtime tokens and this mirror together.

## Typography

System fonts avoid network font downloads. Trebuchet MS lends a rounded, familiar voice to
display headings; Segoe UI and Nirmala UI, with native script fallback, keep body copy readable.
Hindi body line-height is at least 1.6. Body and input text are 16px, ordinary labels 14px, and
secondary metadata 12–13px. Compact phone navigation uses short labels and visible icons.
Financial figures are bold, use tabular numerals, Indian grouping and INR, and wrap rather than
overflow. Large balance and receipt figures lead their cards. No essential information relies on
uppercase microtext or a remote font loading successfully.

## Layout

Use natural document scrolling and a 76rem content cap. At 768px and above, a 216px sidebar
exposes Home, Customers, Chotu AI, the Udhaar book, Reports and Profile. Below 768px, five fixed
bottom destinations are Home, Customers, Chotu AI, Reports and Profile; the AI microphone is
visually prominent and the detailed ledger remains reachable through reports and recent activity.
Phone content reserves space for the bottom bar and device safe area.

Dashboard figures form two columns on phones/tablets and four from 1080px. The assistant and
six quick actions stack on smaller screens, then sit beside each other from 1080px. Quick actions
retain two columns and short, explicit labels. The dedicated AI view is a single column capped at
820px. Ledger rows move amounts/dates below the customer at narrow widths without hiding data.
The minimum supported phone width is 320px; avoid hiding overflow to conceal layout defects.
Controls have at least 44px touch targets, visible keyboard focus and reachable actions. No chart,
animation or icon library is needed; the single small local mascot asset is browser cached.

## Elevation & Depth

Warm, thin borders and a faint brown shadow define rounded cards. A stronger shadow belongs to
the modal; no background blur or parallax is used. Chotu has a single gentle entrance movement.
Only an active microphone or active loading indicator may animate continuously, and all motion
respects the reduced-motion preference. No idle animation should consume a budget phone's CPU.

## Shapes

Cards use 20px corners, phone cards may use 17px, and controls use 12px. Speech bubbles use a
small corner tail; the microphone and compact profile/notification actions are circular. A small
checked-colour rule echoes the gamcha without covering the page in a pattern. Simple stroke
icons have round caps and accompany readable labels. Mascot images preserve their aspect ratio
and reserve their dimensions before loading.

## Components

The shared Button, Field, Select and Dialog remain the canonical control owners. Native select
and date popups deliberately use Android/browser geometry and locale. Native dialog owns focus
containment and background inertness; its sticky title and scrollable body keep long forms usable.
Buttons retain their dimensions while a centred busy indicator replaces the visible label, and their
accessible action names remain available. Selected navigation has a labelled, warm-red state.

Global CSS owns the shell, common controls, ledger, receipts and account surfaces.
`features/voice/voice-panel.css` owns the conversation/capture layout;
`features/customers/customer-surfaces.css` owns customer directory/profile/share presentation.
Both consume the same runtime tokens. The mascot component is reused in greetings, conversation,
confirmation, settings and helpful empty states. `UX-CONTRACT.md` owns behavior and recovery.

Errors remain near the affected form; the shell has one polite notice region. Readiness, empty,
no-results, loading, offline and error states remain distinct. Manual and voice drafts share explicit
review/confirmation and a server-confirmed receipt. Uncertain saves keep the reviewed details and
offer Check transaction result before another transaction. A share action previews real ledger text
and opens a composer; it does not claim that a message was sent. Reports display real read models
without charts or totals inferred from a partial page of history.

## Do's and Don'ts

- Do display unavailable figures as an em dash and explain how to connect.
- Do keep monetary drafts in memory after a failed request.
- Don't announce a save until the API confirms it.
- Do explain unavailable voice/AI configuration and keep manual entry available.
- Don't add reminder controls until their service exists.
- Do use the character to explain a next step, without allowing illustrations to replace real controls.
- Don't show notification badges, successful sends or financial figures without an actual source.
