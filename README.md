# Care Handover — MVP (free stack, demo)

Digital shift handover and task coordination for care homes.

**Front door:** the root URL (`/`) is a hero landing page — what the app
does, how it works in 3 steps, features, and the free note — with a
"Launch app" button that opens the app itself at `/app`. The app's
screens, data, seed and entry flow are unchanged; only the front door
moved (Dec 6, 2026).

**$0 build — no paid services, no API keys, no card.** The spec named Azure
hosting, Azure Speech and a commercial AI API; this build replaces them with:

- **Hosting:** Vercel Hobby (free)
- **Backend + database:** client-side data layer in `localStorage` (Next.js 16 + React 19 + TypeScript + Bootstrap 5.3.8)
- **Voice-to-text:** Web Speech API, built into the browser (typed entry always available as fallback)
- **Shift summaries:** rule-based compilation from the shift's observations + open tasks (no LLM call)
- **Auth:** seeded demo staff accounts with roles (caregiver / supervisor); labelled in the UI as demo sign-in

## Synthetic data only (PHIPA)

One demo facility, one unit, 18 synthetic residents (clearly fake names, Rooms
101–118), 12 demo staff. A banner on every screen says: *Demo data — synthetic
residents only. Real resident information requires facility approval, a
privacy/security review, and PHIPA arrangements before it may be entered.*
Nothing in the app invites entering real resident data.

## Dementia support (practical, plain language — no diagnosis or recommendations)

- Observation prompts/flags: wandering, sundowning/agitation, confusion/disorientation,
  refusal of care, repetitive behaviour, sleep disturbance.
- Resident profile "Dementia care" card: known triggers, what calms them, routine
  preferences, communication approach.
- Handover + incoming screens list dementia-related items first, highlighted.

## The 8 screens

Login · Dashboard · Resident profile · Record observation · Task management ·
Shift handover · Incoming shift · Supervisor (pending handovers, overdue tasks,
escalations, audit history).

## MVP flow

One resident → one observation → one task → one acknowledged handover.

## Pilot

Built to hand to ONE caregiver at ONE home for testing and feedback: pick any
caregiver name on the login screen, pick a shift, tap "Start shift".

## Excluded (per spec — not built)

Medication administration/prescribing, EMR, AI diagnosis or clinical
recommendations, GPS/wearable integration, billing/payroll, staff scheduling,
family messaging portal, predictive health analytics, multi-facility analytics.

## Run locally

```sh
npm install
npm run build
npm start
```

## Verify

```sh
node ~/workspace/.pwtest/care-handover-verify.js
```
