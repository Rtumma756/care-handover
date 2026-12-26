/**
 * Care Handover — notes-on-Incoming regression (commit ee58590).
 *
 * Run:  node tests/notes-on-incoming.js
 *       (also run by tests/run-regression.sh / `npm run regression`)
 * Starts `next start` itself on port 3127; needs a production build first
 * (`npm run build`). One browser context carries the whole flow in
 * localStorage, like a real handover.
 *
 * QUALITY-BAR.md item F6: the Mark-done "What did you do?" note must show
 * not only on the Tasks page, but in Incoming "Done this shift" and in the
 * Handover preview — both share buildSummary(). Before ee58590 the note
 * saved and showed on Tasks, but Incoming showed titles only, so the
 * incoming worker never saw what was done.
 *
 * Checks:
 *  N1 Mark a task done with a note -> Tasks row shows Done + the note.
 *  N2 Handover preview ("Done this shift") shows "What was done: <note>".
 *  N3 After handover + shift change, Incoming "Done this shift" shows the
 *     note; a task with no note renders unchanged (title only, no
 *     "What was done:" fragment).
 *  N4 No page/console errors throughout.
 *
 * NOT verified here: voice-note playback, or a real caregiver reading the
 * note on a phone — those are phone-test items (see REGRESSION-CHECKLIST.md).
 */
const { chromium } = require("/home/hatch/workspace/.pwtest/node_modules/playwright-core");
const { spawn } = require("child_process");
const http = require("http");

const CHROME = "/home/hatch/workspace/.pwtest/chrome-extract/opt/google/chrome/chrome";
const PORT = 3127;
const BASE = `http://localhost:${PORT}`;
const APP_DIR = require("path").join(__dirname, ".."); // this checkout, not a hardcoded sibling

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL ${name} ${extra}`); }
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function getOk(url) {
  return new Promise((resolve) => {
    http.get(url, (res) => resolve(res.statusCode)).on("error", () => resolve(0));
  });
}
async function waitForServer(tries = 40) {
  for (let i = 0; i < tries; i++) {
    if ((await getOk(BASE)) === 200) return true;
    await sleep(500);
  }
  return false;
}
function startAppServer() {
  return new Promise((resolve, reject) => {
    const proc = spawn("npm", ["start", "--", "-p", String(PORT)], {
      cwd: APP_DIR,
      env: { ...process.env, PORT: String(PORT) },
      stdio: "ignore",
    });
    proc.on("error", reject);
    resolve(proc);
  });
}

async function loginAs(page, staffTestId, shiftTestId) {
  await page.click(`[data-testid="${staffTestId}"]`);
  await page.click(`[data-testid="${shiftTestId}"]`);
  await page.click('[data-testid="login-start"]');
  await page.waitForSelector('[data-testid="dashboard"]', { timeout: 10000 });
}

async function endShift(page) {
  await page.click('[data-testid="end-shift"]');
  await page.waitForSelector('[data-testid="login-screen"]', { timeout: 10000 });
}

/** "YYYY-MM-DDTHH:MM" in the page's local time, hoursAhead from now. */
async function dueValue(page, hoursAhead) {
  return await page.evaluate((h) => {
    const d = new Date(Date.now() + h * 3600 * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }, hoursAhead);
}

async function createTask(page, opts) {
  await page.click('[data-testid="nav-tasks"]');
  await page.waitForSelector('[data-testid="task-list"]');
  await page.click('[data-testid="task-create-toggle"]');
  await page.waitForSelector('[data-testid="task-create-card"]');
  await page.selectOption('[data-testid="task-new-resident"]', opts.resident);
  await page.fill('[data-testid="task-new-title"]', opts.title);
  if (opts.owner) await page.selectOption('[data-testid="task-new-owner"]', opts.owner);
  await page.fill('[data-testid="task-new-due"]', await dueValue(page, opts.dueInHours ?? 2));
  await page.click('[data-testid="task-create"]');
  await page.waitForSelector('[data-testid="task-created-msg"]', { timeout: 10000 });
}

const NOTE = "Helped with lunch, ate half the meal";

(async () => {
  let appProc = null;
  let browser = null;
  try {
    appProc = await startAppServer();
    check("0a server starts", await waitForServer());
    browser = await chromium.launch({
      executablePath: CHROME,
      args: ["--no-sandbox", "--no-proxy-server", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
    });
    const errors = [];
    const page = await browser.newPage({
      timezoneId: "America/Toronto",
      viewport: { width: 390, height: 844 },
      permissions: ["microphone"],
    });
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e).slice(0, 300)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push("console: " + m.text().slice(0, 300));
    });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.click('[data-testid="hero-launch-app"]'); // hero front door -> /app
    await page.waitForSelector('[data-testid="login-screen"]', { timeout: 10000 });

    // ---- Day shift (Sam Sample): two tasks, one done WITH a note, one done WITHOUT ----
    await loginAs(page, "login-staff-staff-1", "login-shift-day");
    await createTask(page, { resident: "res-1", title: "N1 task: help with lunch", owner: "staff-1", dueInHours: 2 });
    await createTask(page, { resident: "res-1", title: "N1 task: tidy the room", owner: "staff-1", dueInHours: 2 });

    const rowWith = page.locator('[data-testid="task-row"]', { hasText: "N1 task: help with lunch" });
    await rowWith.locator('[data-testid="task-complete"]').click();
    await page.waitForSelector('[data-testid="task-done-note"]');
    await page.fill('[data-testid="task-done-note"]', NOTE);
    await page.click('[data-testid="task-done-confirm"]');
    await sleep(500);
    const doneRow = await page.locator('[data-testid="task-row"]', { hasText: "N1 task: help with lunch" }).innerText();
    check("N1a Tasks shows Done + the action note", doneRow.includes("Done") && doneRow.includes(NOTE), doneRow.slice(0, 200));

    const rowWithout = page.locator('[data-testid="task-row"]', { hasText: "N1 task: tidy the room" });
    await rowWithout.locator('[data-testid="task-complete"]').click();
    await page.waitForSelector('[data-testid="task-done-note"]');
    await page.click('[data-testid="task-done-confirm"]');
    await sleep(500);

    // ---- Handover preview shares buildSummary: note must already show there ----
    await page.click('[data-testid="nav-handover"]');
    await page.waitForSelector('[data-testid="handover-screen"]');
    const preview = await page.locator('[data-testid="handover-summary"]').innerText();
    check("N2a handover preview has a 'Done this shift' section", preview.includes("Done this shift"), preview.slice(0, 300));
    check("N2b handover preview shows the done note", preview.includes(`What was done: ${NOTE}`), preview.slice(0, 400));
    check("N2c task without a note renders title only, no 'What was done:'", preview.includes("N1 task: tidy the room") && !preview.includes("tidy the room — What was done"), preview.slice(0, 400));
    await page.click('[data-testid="handover-confirm"]');
    await page.waitForSelector('[data-testid="handover-confirmed"]', { timeout: 10000 });

    // ---- Evening shift (Alex Test): Incoming must show the note ----
    await endShift(page);
    await loginAs(page, "login-staff-staff-2", "login-shift-evening");
    await page.click('[data-testid="nav-incoming"]');
    await page.waitForSelector('[data-testid="incoming-screen"]');
    const incoming = await page.locator('[data-testid="incoming-summary"]').innerText();
    check("N3a incoming has a 'Done this shift' section", incoming.includes("Done this shift"), incoming.slice(0, 300));
    check("N3b incoming shows the done note", incoming.includes(`What was done: ${NOTE}`), incoming.slice(0, 400));
    check("N3c incoming task without a note renders title only", incoming.includes("N1 task: tidy the room") && !incoming.includes("tidy the room — What was done"), incoming.slice(0, 400));

    check("N4 no page/console errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  } catch (e) {
    failed++;
    failures.push("threw: " + String(e).slice(0, 300));
    console.log("  FAIL threw: " + String(e).slice(0, 500));
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (appProc) appProc.kill();
  }
  console.log(`\nnotes-on-incoming: ${passed} passed, ${failed} failed`);
  if (failures.length) console.log("FAILURES:\n- " + failures.join("\n- "));
  process.exit(failed ? 1 : 0);
})();
