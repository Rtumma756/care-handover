# Care Handover quality bar — the good aspects, kept

This file is the permanent record of what is good about Care Handover and
must never be lost to a new fix. The items are grouped the way the user
gave them: the shift flow, voice, dementia care, and the demo/PHIPA
boundary. Every item is covered by the regression suite
(`tests/run-regression.sh`, checklist in `tests/REGRESSION-CHECKLIST.md`),
and no fix or update ships unless the suite is green.
Last updated: Dec 5, 2026.

## Standing rules (never drop)

1. **Synthetic demo data only (PHIPA).** Maple Grove demo: 18 synthetic
   residents (Rooms 101–118), 12 demo staff, clearly fake names. A banner
   on every screen says demo data only — real resident information
   requires facility approval, a privacy/security review, and PHIPA
   arrangements before it may be entered. Nothing in the app invites
   entering real resident data.
2. **Free stack, $0.** Vercel Hobby hosting, browser storage
   (localStorage / IndexedDB), browser voice typing, rule-based summaries
   — no paid services, no API keys, no card.
3. **3-step flow, always.** Start shift → Record → Hand over, each step
   with its own photo, a looping demo strip on the landing page, and an
   in-app stepper. (User, Dec 1: this 3-step pattern is now the standing
   rule for ALL future builds.)
4. **Voice is honest about where audio goes.** The voice-note recorder
   keeps recordings on the device. Speak-to-text uses
   webkitSpeechRecognition, which in Chrome sends audio to Google — the
   Record screen says so, before any pilot. Never claim "nothing leaves
   the browser" for Speak; that claim covers the recorder only (verified
   in code Dec 2).
5. **No real resident data, no real auth claim.** The login is a demo
   name picker (no sign-in or PIN) — fine for a demo, real
   authentication is required before any live use. The pilot is one
   caregiver at one home, and the demo is reset first (test notes are
   still in the demo data).
6. **Dashboard quality benchmark (user, Dec 5, 2026).** The ChatGPT
   "Matter financial intelligence" dashboard
   (`~/workspace/docketca/DOCKETCA-MATTER-PAGE-REVIEW.md`,
   `~/workspace/docketca/DOCKETCA-FINANCIAL-INTELLIGENCE.md`) is the bar
   for every screen, dashboard, report and transition in this app: clean
   typography and hierarchy, generous spacing, restrained colour (one
   accent + muted neutrals; colour never the only signal — every status
   carries a text label), a visible value on every bar/segment, axes with
   units where a chart exists, every label fully legible at 390px (no
   truncated labels, no dropped chart labels, no clipped pills, no
   overflow), every figure computed live from the underlying data (never
   hard-coded showcase numbers), smooth transitions between screens and
   states. Covered by `tests/benchmark-audit.js` (390px + desktop renders
   of all 8 screens, overflow/clipping checks, stat reconciliation) —
   it runs in the regression gate. The app has no charts, so the
   chart rules apply to the stat cards, counts and lists instead.
7. **Nothing clinical beyond the spec.** No medication administration /
   prescribing, no EMR, no AI diagnosis or clinical recommendations, no
   GPS/wearables, no billing/payroll, no staff scheduling, no family
   messaging portal, no predictive health analytics, no multi-facility
   analytics. A medication-change flag is a flag only — not a
   medication workflow.

## The shift flow (never drop)

1. **All 8 screens + full shift workflow work.** Login · Dashboard ·
   Resident profile · Record observation · Task management · Shift
   handover · Incoming shift · Supervisor. Built + live Dec 1, 2026
   (https://care-handover-ltc.vercel.app). End-to-end verified by
   `care-handover-verify.js` (65/67 on Dec 2; the 2 misses are a
   pre-existing morning time artefact — the seed day note is 3h old,
   before the 07:00 day window — identical on the pristine build).
2. **Start shift is gated.** The Start shift button stays disabled until
   both a name and a shift are picked (user-tested Dec 2).
3. **Record has a save-review step.** "Check before you save" shows the
   resident, category and note, with Save note and Back — it guards
   against mistakes (user-tested Dec 2, assessment).
4. **Notes can be edited and deleted.** Edit opens a pre-filled form
   with the same review step, saves with an edited stamp + audit entry;
   Delete is two-tap confirm (Dec 2 demo fix, live).
5. **A task is never lost between shifts.** Outstanding tasks carry
   forward to the next shift (commit `1ab4fd3`, covered by
   `care-handover-carryforward.js`).
6. **Mark-done notes surface on Tasks AND in the handover.** The
   Mark-done "What did you do?" note saves and shows on Tasks
   (commit `5e37715`; suite check N1a passes). It now also shows in the
   Handover preview and on Incoming under "Done this shift"
   (`tests/notes-on-incoming.js` 9/9, N2/N3). Fix, Dec 4: tasks record
   the completing caregiver's session shift as `completedShiftId` at
   mark-done time (TaskManager setStatus + confirmDone, Incoming
   carried-forward confirmDone), and `buildSummary()` includes tasks
   completed during the summary's shift even when an explicit
   (open-only) taskIds list is passed. The shift is recorded, not
   derived from the wall clock — the login shift and the clock can
   disagree in the demo, so a clock-derived shift would miss notes
   completed outside the 07:00–15:00 window. Pre-existing done tasks
   (seed data, completed before this fix) carry no `completedShiftId`
   and still do not appear in "Done this shift" — same as before, no
   behaviour change for old data.
7. **Handover summary is rule-based and updates at once.** "2
   observations · 4 open tasks" updated straight away in the user's Dec 2
   test. No LLM call.
8. **Incoming acknowledgement works.** The incoming worker reviews the
   handover, acknowledges it, and the waiting count drops; assigned
   tasks can be accepted (verify suite checks 8–9).
9. **Supervisor view works.** Pending handovers, overdue tasks,
   escalations, audit history (verify suite check 10; supervisor login
   Pat Pilot).
10. **Mobile fits.** No horizontal overflow at 390px on any screen
    (verify suite check 12; UAT screenshots in `~/workspace/.pwtest/`).
    Step photo banners are compact on phones (54px, no subtitle) so the
    form starts above the fold (Dec 2 demo fix).
11. **PWA assets serve.** Manifest + icons + `sw.js` all return 200
    (verify suite check 11; also in the live smoke check).
12. **No page or console errors** through the whole shift flow (verify
    suite check 13).

## Voice (never drop)

1. **Speak works on his phone.** CONFIRMED by his phone test Dec 2,
   ~1:10 p.m. ("Yes tested works").
2. **Speak: push-to-talk on iOS, continuous on desktop.** iOS Safari
   allows `recognition.start()` only from a user gesture, so iOS is one
   tap = one utterance with results accumulating; desktop keeps
   continuous + auto-restart (root cause found Dec 1 evening, commit
   `2df809c`). Live interim text ("Heard: …"), plain-language errors,
   never a silent button reset.
3. **Voice note on the Handover step.** Up to 2:00, stored in IndexedDB
   on the device, plays back, and appears in the summary and on
   Incoming before Acknowledge. (Voice suite 48/48, Dec 2.)
4. **Speak failures leave evidence.** On-device diagnostics (localStorage
   event log + console hook) and a stale-tab version banner, so the next
   failure can be diagnosed instead of guessed at.
5. **Typed entry is always available** as a fallback to voice.

## Dementia care (never drop)

1. **Dementia-related notes come first, highlighted.** In handover they
   sit first under "Needs extra attention", then notes grouped by
   category (user-tested Dec 2).
2. **Each dementia note appears exactly once.** Priority items (dementia,
   falls, infection control, medication change) live only in "Needs extra
   attention", never again under their category (Dec 2 demo fix,
   `buildSummary` dedupe).
3. **A box-only dementia note counts.** Ticking "Dementia-related"
   without picking a specific flag still lands the note in "Needs extra
   attention" — the tick itself is persisted as
   `Observation.dementiaRelated` and priority keys on `isDementiaObs()`
   everywhere (commit `05da1d0`, Dec 2, 13:47 UTC — the fix for the
   parent live check's bug 1).
4. **Edit never silently drops the dementia flag.** The Edit form
   pre-fills the checkbox (and the priority flags) from `isDementiaObs()`,
   so a no-change save keeps the flag (commit `05da1d0` — the fix for
   the parent live check's bug 2, Dec 2, ~08:40).
5. **Dementia care card on 6 of 18 residents.** Triggers, what calms
   them, routine preferences, communication approach — plain language,
   no diagnosis or recommendations (seed data: residents 0, 2, 5, 8, 11,
   15).
6. **Dementia handles cover six behaviours.** Wandering,
   sundowning/agitation, confusion/disorientation, refusal of care,
   repetitive behaviour, sleep disturbance — as observation prompts/flags.
7. **Priority flagging beyond dementia.** Falls, infection control and
   medication change stand out the same way as dementia (Dec 2 demo
   fix, user assessment ask).

## Demo fixes, Dec 2 (never regress)

- Dementia note shown once (see above).
- Compact photo banners on phones.
- Edit/delete for notes.
- Priority flagging for falls + infection control.
- Speak disclosure live (Chrome sends audio to Google).
- Suite at the time: `care-handover-dec02-fixes.js` 59/59 (14 new R
  checks in `05da1d0`), verify 65/67, uat-fixes 75/76, voice 48/48.

## Process rule (user, Dec 3 — applies to ALL products)

New fixes must never compromise the basics. Regression test cases run
after EACH fix or any update to hold the good aspects above. The suite
is the gate: no ship without green.

## Open defect — FIXED Dec 4, 2026 (was: found Dec 3 by the new suite)

**"Done this shift" never rendered — Mark-done notes did not reach
Incoming or the Handover preview.** The user chose "show notes on
Incoming" Dec 2, 7:44 p.m. and the fix was recorded as DONE + LIVE Dec 2
evening (commit `ee58590`), but no suite covered it and the live flow
was never run end-to-end. The new suite `tests/notes-on-incoming.js`
failed 6 of 9 checks (N2a/b/c, N3a/b/c) on the old build.

Root cause: `buildSummary()` only built a "Done this shift" section
from tasks in its `tasks` list — but when `taskIds` are passed it took
exactly those ids, and when they are not passed it filtered
`status !== "done"`. The Handover preview passed only open tasks
(`openTasks.map(t => t.id)`), and the saved handover stored those same
open-only ids, so Incoming got them too. In every live path `done` was
empty; the `ee58590` wording sat on a line that never executed.

Fix (Dec 4, commit pending below): `CareTask.completedShiftId` records
the completing caregiver's session shift at mark-done time, and
`buildSummary()` includes tasks completed during the summary's shift
in both the explicit-ids and the no-args paths. No call-site change
was needed — the Handover preview and Incoming both flow through
`buildSummary()`. `tests/notes-on-incoming.js` is now 9/9; the full
gate is green except the documented uat.js time artefact below.

## Dashboard quality benchmark audit — Dec 5, 2026

Audited all 8 screens against the Matter financial-intelligence bar
(standing rule 6) by code review + `tests/benchmark-audit.js`, which
renders every screen at 390px and desktop in headless Chromium,
screenshots each one, and checks overflow, clipped labels and stat
reconciliation. The app has no charts; the chart rules were applied to
the stat cards, counts and lists instead.

**Gaps found (all fixed, same day):**

1. **Two competing accents.** Bootstrap's blue primary (#0d6efd) fought
   the teal brand accent (#0f766e) on buttons, pills and the stepper.
   Fixed: the primary palette is overridden to teal in
   `app/globals.css` (`--bs-primary`, `.btn-primary`,
   `.btn-outline-primary`, `.text-bg-primary`). Semantic colours
   (success/danger/warning/info) stay — every status carries a text
   label, so colour is never the only signal. The two demo-strip bubble
   colours stay: they distinguish two speakers, with avatar letters and
   left/right position as well.
2. **Dashboard resident rows wrapped inconsistently at 390px.** Badges
   landed on the name line on some rows and below it on others, with the
   "N open" pill floating. Nothing was clipped, but the hierarchy was
   untidy. Fixed: every row is now two lines — name + room with the pill
   pinned right, badges on their own left-aligned line below
   (`components/Dashboard.tsx`).
3. **"My tasks" due time landed mid-title.** The due time floated right
   of a wrapping title ("…quiet lounge due 1:53 a.m. / after 5 pm").
   Fixed: the due time is on its own muted line under the title.
4. **Status badges showed the raw enum.** Open tasks read "open",
   in-progress read "in-progress". Fixed: `taskStatusLabel()` in
   `lib/types.ts` — "Open" / "In progress" / "Done" / "Overdue" — used in
   TaskManager, Incoming and Supervisor.
5. **Demo strip figures were hard-coded showcase numbers.** "Handover
   sent — 3 notes, 2 open tasks" disagreed with the seeded handover
   (2 observations, 2 open tasks), and "Alex Test acknowledged it —
   3:05 pm" claimed an acknowledgement the seed never records (the
   seeded handover is unacknowledged). Fixed: the strip now computes its
   figures from the live seed data — resident count, open-task count,
   latest handover's note/task counts, the water task's due time — and
   the acknowledgement line became "Alex Test reviews it on the
   Incoming screen" (`components/Login.tsx`).
6. **No screen transition.** Views switched instantly. Fixed: a
   `.view-enter` fade + 6px rise (0.25s) on a view-keyed wrapper in
   `app/page.tsx`; `prefers-reduced-motion` disables it along with the
   step/demo animations.

**Already at the bar (verified, no change):** no horizontal overflow
and no clipped pills/labels on any screen at 390px or desktop; all
stat figures reconcile with the seed (Dashboard 18 residents / 4 open
tasks / 1 handover waiting; Supervisor 1 / 1 / 1); the PHIPA banner
stays on every screen; the 3-step UI, stepper and bottom nav (6 items
for supervisors) all fit 390px; no page/console errors.

## Known suite artefact (not a regression) — uat.js day-shift checks fail overnight UTC

`care-handover-uat.js` runs its browser contexts with no `timezoneId`,
so the page runs in the VM's UTC clock, while the suite logs in as the
Day shift and records observations "now". `observationsForShift()`
counts only observations created after the current 07:00 window start,
so between 00:00–07:00 UTC the Day-shift observation checks fail: A4,
A17, A18, A19, A24, B3, B4 (91/98). Proven pre-existing Dec 4, ~00:00
EST: the pristine build (fix stashed) fails the identical 7 checks,
91/98. Per the gate rule in `tests/run-regression.sh`, a miss is not a
regression unless the count grows or a new check fails — neither
happened. Re-running the gate in Toronto daytime hours should show
98/98 (as on Dec 3). Do not "fix" this by changing the app's shift
windows — the windows are the design.

## What is NOT proven — do not claim it

- **Real voice transcription** needs a real mic + network speech service;
  the browser suites only check the mic button, the honest fallback
  note, and no page errors. His phone is the only proof (Dec 2,
  ~1:10 p.m.).
- **A real caregiver's usability judgement** on a phone/tablet, and the
  one-caregiver / one-home pilot itself — his step, after Reset demo.
- **The two Dec 2 parent-check bugs are fixed in code** (`05da1d0`) and
  covered by the dec02-fixes suite (59/59), but they have not been
  re-confirmed by him on his phone since the fix.
- **PHIPA gaps before real use** (from his Dec 2 assessment): encrypted
  server storage in Canada, role-based access, audit logs, session
  timeouts, privacy impact assessment, breach-response process, PHIPA
  agreement + home approval. Browser-only storage of health information
  is not acceptable for real use, and a cleared cache loses a whole
  shift's notes.

## Regression suite

Run after every fix or update, before any deploy:

```sh
npm run regression        # local build + all Playwright suites + live smoke check
npm run smoke:live        # live site only: homepage 200, PWA assets 200
```

### Gate state, Dec 5 (after the benchmark fixes)

Everything green. The gate run itself shows `uat.js` as an abort, not a
failure of the app — see the port note below; re-run on a free port
gives 98/98:

| Suite | Result |
|---|---|
| `tests/benchmark-audit.js` | **64/64 — Dec 5 benchmark fixes** |
| `tests/notes-on-incoming.js` | **9/9 — defect fixed** |
| `care-handover-verify.js` | 67/67 |
| `care-handover-uat.js` | **98/98** — re-run on port 3129 (see port note); the gate's 3122 run aborted on the HCM server holding that port |
| `care-handover-uat-fixes.js` | 76/76 |
| `care-handover-dec02-fixes.js` | 59/59 |
| `care-handover-voice.js` | 54/54 |
| `care-handover-carryforward.js` | 28/28 |
| `tests/smoke-live.mjs` (live site) | 6/6 |

The gate is green: the only red in the scripted run is the
environmental port collision below, not the app.

### Port note — uat.js aborts when port 3122 is held by another app (Dec 5)

`care-handover-uat.js` boots `next start` on port 3122 and only checks
that the port answers 200 — it does not check WHO answers. On Dec 5 a
parallel agent's HCM server (`/home/hatch/workspace/hcm`, pid 5114)
held 3122, so the suite's own server failed to bind, the wait-for-server
check passed against the HCM app, and the suite aborted on the first
`login-screen` wait (the HCM page has no such element). Proven
environmental, not the app: the same build scores 98/98 when the suite
runs on a free port (`sed 's/3122/3129/'` copy), and `verify.js`
(67/67) plus the benchmark audit (64/64) log in fine against the same
build. Do not "fix" this by changing the app. If the gate shows uat.js
aborting on `login-screen`, check `ss -ltnp | grep 3122` and the
holder's cwd before touching anything; re-run uat.js on a free port.

### Suite maintenance, Dec 3

The first full gate run on Dec 3 exposed stale checks, not app breakage:
commit `5e37715` (Dec 2, 23:33) intentionally changed Mark-done to open
an optional "What did you do?" note field instead of completing
immediately, but no suite was updated — so `verify.js` 6c/10h,
`dec02-fixes.js` T1b and `uat-fixes.js` F4f failed, and `uat.js`
aborted on the collapsed-by-default new-task form (it never opened it
via the toggle). All four suites were updated Dec 3 to follow the
current flow (complete → note → confirm; open the form via
`task-create-toggle`). No app code was touched. The new in-repo suite
`tests/notes-on-incoming.js` proves the new Mark-done flow end to end
(N1a passes).

Fixing the abort also let `uat.js` run to completion for the first time
in a while, surfacing two more stale checks: E2 measured nav overlap at
initial scroll, which any scrollable page with a fixed nav fails — it
now scrolls to the bottom first, the same invariant as F8 in
`uat-fixes.js` (which passes); E3 dispatched synthetic TouchEvents,
which never reach the Pointer-Event swipe handler (commit `80ffa4c`) —
it now uses a real mouse drag, the same method as F2 in `uat-fixes.js`.

Suites (all self-boot `next start` on their own ports; see
`tests/REGRESSION-CHECKLIST.md` for the item-by-item map):

- `tests/notes-on-incoming.js` — **in-repo, new Dec 3**: Mark-done notes
  on Tasks + Incoming "Done this shift" + Handover preview (commit
  `ee58590`); no pre-existing suite covered this. **9/9 since the Dec 4
  fix** (`completedShiftId` + `buildSummary` done-this-shift inclusion).
- `tests/benchmark-audit.js` — **in-repo, new Dec 5**: the DocketCA
  Matter financial-intelligence bar (standing rule 6) — renders all 8
  screens at 390px and desktop, checks no horizontal overflow, no
  clipped labels/pills, stat figures reconciling with the seed, demo
  strip figures computed from live data, capitalised status badges.
  **64/64 since the Dec 5 fixes.** Since Dec 6 it also renders the
  hero front door (`/`) at 390px + desktop: headline, proof figures
  from the seed (18 residents, 12 staff), 3 how-it-works steps,
  6 feature cards, free note, Launch app → `/app`, no overflow.
  **80/80 Dec 6.**
- `~/workspace/.pwtest/care-handover-verify.js` — full shift flow, 8
  screens, PWA, 390px, no errors.
- `~/workspace/.pwtest/care-handover-uat.js` — UAT scenarios.
- `~/workspace/.pwtest/care-handover-uat-fixes.js` — UAT fix re-checks.
- `~/workspace/.pwtest/care-handover-dec02-fixes.js` — Dec 2 demo
  fixes + the two parent live-check bugs (R1 box-only note, R2 edit
  pre-fill).
- `~/workspace/.pwtest/care-handover-voice.js` — Speak + voice notes
  (48/48 Dec 2).
- `~/workspace/.pwtest/care-handover-carryforward.js` — task
  carry-forward between shifts.
- `tests/smoke-live.mjs` — live site smoke check (no Playwright needed).
  Since Dec 6 it also checks the hero (`/` contains "Launch app") and
  the app route (`/app` 200).

## Preview/production data isolation (2026-12-25, Preview only)

All user data lives in the browser (localStorage/IndexedDB); there is no
server database. Storage keys are now namespaced by Vercel's injected
`VERCEL_ENV` (baked into the client at build time as `NEXT_PUBLIC_DATA_ENV`
via next.config; `lib/data-env.mjs`), never from client input or hostname:
production keeps the legacy keys unchanged (care-handover-v1 / care-handover-voice (IndexedDB) / care-handover-voice-diag — no migration, no
copy), Preview uses `<key>:preview`, development `<key>:development`.
A production-mode build with missing/unknown `VERCEL_ENV` fails closed:
nothing is read or written, fresh demo data shows in memory only, and a
banner says storage is disabled. Preview/Development builds show a
"separate from production" banner; production UI is unchanged. Local
`next dev`/tests count as development; a local production build must set
`VERCEL_ENV` explicitly (e.g. `VERCEL_ENV=development npm run build`).
Synthetic demo data only; the PHIPA gate is unchanged — real resident information still requires facility approval, a privacy/security review, and PHIPA arrangements. Residuals: older Preview deployments running pre-isolation code
still use the legacy keys on their own origin until superseded; browser
storage is per-origin, so this namespace is defence-in-depth, not a
server-side boundary.

## Conditional-fix harness repair (2026-12-26, Preview only)

Tester could not reproduce the builder's 478/1 on Preview f1ccc20:
`uat-fixes` aborted at 62/2. Root causes were harness-only, no app
defect: (1) `.pwtest` suites hardcoded the old `care-handover`
checkout as APP_DIR, so a branch/worktree build was never tested —
suites now honour `CARE_APP_DIR` and `tests/run-regression.sh`
exports it as this checkout; (2) `uat.js`/`uat-fixes.js` seeded the
legacy `care-handover-v1` key, which is null under Preview/
development namespacing — they now resolve the actual namespaced
key; (3) F3c dashboard-height measured the Preview data-env banner
(89px, added Dec 25 after the Dec 1 UAT 2626px baseline) — it now
excludes that banner, threshold unchanged (2711 total, 2622 excl.);
(4) `uat.js` contexts had no timezone, so on the UTC VM after
19:00 EST the day-shift window start lay in the future and shift
counts read 0 — contexts now pin America/Toronto like every other
suite, and `dueLocal` builds Toronto wall time. The gate also now
runs labels + store-validation tests and builds with `--webpack`
(Turbopack fails on symlinked worktree node_modules). Clean full
rerun after the repair: see commit message / QA evidence; Preview
remains SSO-walled, so signed-in Preview check is still owed and
production is untouched.
