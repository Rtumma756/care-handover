#!/usr/bin/env bash
# Care Handover — regression gate.
#
# Run after EVERY fix or update, before any deploy:
#   npm run regression
#   (or: bash tests/run-regression.sh)
#
# 1. Builds the production bundle (suites run against `next start`).
# 2. Runs each Playwright suite in ~/workspace/.pwtest/ — each boots its
#    own `next start` on its own port, so they run sequentially.
# 3. Runs the live smoke check against the deployed site.
#
# Exit code 0 = gate green (ship). Anything else = STOP, fix, re-run.
# Known pre-existing artefact (see QUALITY-BAR.md): the verify and
# uat-fixes suites can miss morning time checks because the seed day note
# is 3h old, before the 07:00 day window. That artefact predates Dec 2 and
# is identical on a pristine build — a miss there is not a regression
# unless the count grows or a new check fails. Record the counts in the
# run log either way; do not wave a new failure through.
set -u
cd "$(dirname "$0")/.." || exit 1
# Suites in .pwtest must test THIS checkout's build, not a hardcoded
# sibling checkout (Dec 26: tester rerun silently tested the old
# care-handover checkout / aborted on the namespaced storage key).
export CARE_APP_DIR="$PWD"

PWTEST="$HOME/workspace/.pwtest"
SUITES=(
  care-handover-verify.js
  care-handover-uat.js
  care-handover-uat-fixes.js
  care-handover-dec02-fixes.js
  care-handover-voice.js
  care-handover-carryforward.js
)

echo "== regression gate: isolation + labels + store-validation tests =="
node --test tests/isolation.test.mjs || { echo "GATE RED: isolation tests failed"; exit 1; }
node tests/labels.test.mjs || { echo "GATE RED: labels test failed"; exit 1; }
node tests/a11y.test.mjs || { echo "GATE RED: a11y test failed"; exit 1; }
node tests/store-validation.test.mjs || { echo "GATE RED: store-validation test failed"; exit 1; }

echo "== regression gate: build =="
# Isolation: local production build must declare its data environment;
# development namespace keeps regression data out of any production keys.
# --webpack: Turbopack fails on symlinked node_modules in git worktrees
# (harness artefact, not code); Vercel build is unaffected.
VERCEL_ENV=development npx next build --webpack || { echo "GATE RED: build failed"; exit 1; }

overall=0

echo "== regression gate: tests/notes-on-incoming.js (in-repo, ee58590) =="
node tests/notes-on-incoming.js || overall=1

echo ""
echo "== regression gate: tests/benchmark-audit.js (DocketCA bar, Dec 5) =="
node tests/benchmark-audit.js || overall=1

for suite in "${SUITES[@]}"; do
  echo ""
  echo "== regression gate: $suite =="
  if [ ! -f "$PWTEST/$suite" ]; then
    echo "GATE RED: suite missing: $PWTEST/$suite"
    overall=1
    continue
  fi
  node "$PWTEST/$suite" || overall=1
done

echo ""
echo "== regression gate: live smoke check =="
node tests/smoke-live.mjs || overall=1

echo ""
if [ "$overall" -eq 0 ]; then
  echo "GATE GREEN: regression suite passed — safe to ship."
else
  echo "GATE RED: one or more suites failed — do not ship. Fix and re-run."
fi
exit "$overall"
