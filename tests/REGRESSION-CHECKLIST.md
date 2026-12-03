# Care Handover regression checklist — QUALITY-BAR item → check

Every item in `QUALITY-BAR.md` maps to exactly one row below. A row is
either an automated check (suite + what it asserts) or a PHONE-TEST item
— something that cannot be automated without his phone and must never be
claimed verified by a suite run.

Run the automated gate with `npm run regression`. Phone-test items are
checked by him, on his phone, and recorded here with the date when done.

## Standing rules

| # | QUALITY-BAR item | Check |
|---|---|---|
| S1 | Synthetic demo data only; banner on every screen | verify.js #1 (banner), uat.js; smoke: homepage contains "Care Handover" |
| S2 | Free stack, $0 (no paid services / keys) | Code review per change — no new paid dependency may land; `package.json` has no paid SDK |
| S3 | 3-step flow: Start shift → Record → Hand over, photo + demo strip + stepper | verify.js #2–#7 (whole flow); uat.js |
| S4 | Voice honesty: recorder on-device; Speak disclosure (Chrome → Google) | dec02-fixes.js (disclosure present); code grep in review: `RecordObservation.tsx` disclosure line |
| S5 | Demo name-picker auth only; pilot = 1 caregiver, 1 home, Reset demo first | PHONE-TEST — pilot step, his call |
| S6 | Nothing clinical beyond spec (med-change flag is a flag only) | Code review per change — no new clinical workflow may land |

## The shift flow

| # | QUALITY-BAR item | Check |
|---|---|---|
| F1 | All 8 screens + full shift workflow | verify.js #1–#10 |
| F2 | Start shift gated on name + shift | verify.js #1 |
| F3 | Record save-review step ("Check before you save") | verify.js #4; uat.js |
| F4 | Notes editable + deletable (pre-filled edit, edited stamp, audit; two-tap delete) | dec02-fixes.js; uat-fixes.js |
| F5 | Task never lost between shifts (carry-forward) | carryforward.js |
| F6 | Mark-done notes show on Tasks (proven, N1a) + Incoming "Done this shift" + Handover preview (**OPEN DEFECT** — `ee58590` wording unreachable, done tasks excluded at both call sites; see QUALITY-BAR.md) | tests/notes-on-incoming.js — N1 passes, N2/N3 FAIL until the app fix lands; carryforward.js S2h (Tasks shows Done + note) |
| F7 | Rule-based handover summary updates at once | verify.js #7 |
| F8 | Incoming acknowledgement; accept assigned task | verify.js #8–#9 |
| F9 | Supervisor view (pending, overdue, escalations, audit) | verify.js #10 |
| F10 | Mobile fits — 390px, no overflow, compact banners | verify.js #12; uat.js #F (1280px + 390px screenshots in `~/workspace/.pwtest/uat-390px-*.png`) |
| F11 | PWA assets serve (manifest, icons, sw.js) | verify.js #11; smoke-live.mjs |
| F12 | No page/console errors through the flow | verify.js #13 (every suite asserts this) |

## Voice

| # | QUALITY-BAR item | Check |
|---|---|---|
| V1 | Speak works on his phone | PHONE-TEST — confirmed Dec 2, ~1:10 p.m. Re-confirm after any voice change; a suite pass is NOT proof |
| V2 | Speak push-to-talk on iOS, continuous on desktop | voice.js (48/48 Dec 2); PHONE-TEST for iOS behaviour |
| V3 | Voice note ≤ 2:00, IndexedDB on-device, plays back, in summary + on Incoming | voice.js; PHONE-TEST for playback on his phone |
| V4 | Speak failures leave evidence (on-device diag log, version banner) | voice.js; code review — `lib/voice-diag.ts`, `components/VersionCheck.tsx` |
| V5 | Typed entry always available as fallback | verify.js #5 (mic button or honest fallback note, no page error) |

## Dementia care

| # | QUALITY-BAR item | Check |
|---|---|---|
| D1 | Dementia notes first + highlighted ("Needs extra attention") | verify.js #7; dec02-fixes.js |
| D2 | Each dementia note appears exactly once (dedupe) | dec02-fixes.js (45/45 at `01c3262`) |
| D3 | Box-only dementia note counts (`isDementiaObs()`, commit `05da1d0`) | dec02-fixes.js R1 — 59/59 at `05da1d0` |
| D4 | Edit pre-fills dementia checkbox + priority flags; no-change save keeps flag | dec02-fixes.js R2 — 59/59 at `05da1d0` |
| D5 | Dementia care card on 6 of 18 residents | verify.js #3 (Ada Sample card); seed check: `lib/seed.ts` DEMENTIA_NOTES has 6 entries |
| D6 | Six dementia behaviours as prompts/flags | verify.js #4 (dementia flag on record); seed/code review |
| D7 | Priority flags: falls, infection control, medication change | dec02-fixes.js; verify.js (PriorityBadge) |

## Dec 2 demo fixes (never regress)

| # | Item | Check |
|---|---|---|
| X1 | Dementia note once | dec02-fixes.js |
| X2 | Compact photo banners on phones | dec02-fixes.js; verify.js #12 (390px) |
| X3 | Edit/delete for notes | dec02-fixes.js; uat-fixes.js |
| X4 | Priority flagging falls + infection control | dec02-fixes.js |
| X5 | Speak disclosure live | dec02-fixes.js (see S4) |

## Phone-test items (never claim verified without his phone)

- V1 — Speak works on his phone (last confirmed Dec 2, ~1:10 p.m.)
- V2 (iOS half) — push-to-talk behaviour on iOS Safari
- V3 (playback half) — voice-note playback on his phone
- S5 — the one-caregiver / one-home pilot, after Reset demo
- D3/D4 re-confirmation — the two Dec 2 parent-check bugs are fixed in
  code (`05da1d0`) and green in dec02-fixes.js (59/59), but he has not
  re-confirmed them on his phone since the fix
- Real-caregiver usability judgement on a phone/tablet (assessment:
  "Not tested: the Tasks tab, confirming a handover, or the Incoming
  acknowledgement" — since covered by verify.js #6–#9 locally, but not
  by a caregiver)
