/**
 * Care Handover — benchmark audit (DocketCA Matter financial-intelligence bar).
 * Renders every screen at 390px and 1280px in headless Chromium, screenshots
 * each one, and checks the benchmark mechanically:
 *  - no horizontal overflow on any screen (scrollWidth <= innerWidth)
 *  - no clipped/truncated label: every visible badge, pill, button and card
 *    title fits its own box (scrollWidth <= clientWidth + 1)
 *  - every stat figure on Dashboard / Supervisor reconciles with the seed
 *    data (counts computed live from the store, never hard-coded)
 *  - the demo strip figures on the login screen match the live seed data
 *
 * Run: node tests/benchmark-audit.js [port]
 * Boots `next start` itself on the given port (default 3131) and leaves
 * screenshots in /tmp/ch-benchmark/ for visual inspection.
 * Exit 0 = all mechanical checks pass (visual review of the PNGs is still
 * required — a screenshot can pass the overflow check and still look bad).
 */
const { chromium } = require("/home/hatch/workspace/.pwtest/node_modules/playwright-core");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");

const CHROME = "/home/hatch/workspace/.pwtest/chrome-extract/opt/google/chrome/chrome";
const PORT = Number(process.argv[2] || 3131);
const BASE = `http://localhost:${PORT}`;
const APP_DIR = require("path").join(__dirname, ".."); // this checkout, not a hardcoded sibling
const SHOTS = "/tmp/ch-benchmark";
fs.mkdirSync(SHOTS, { recursive: true });

let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`  PASS ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  FAIL ${name} ${extra}`);
  }
}
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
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

/** Horizontal overflow + per-element clipping on the current page. */
async function measureOverflow(page, label) {
  const m = await page.evaluate(() => {
    const doc = document.documentElement;
    const overflow = doc.scrollWidth - window.innerWidth;
    const clipped = [];
    const els = document.querySelectorAll(
      "button, .badge, .card-header, .card-title, h1, h2, .alert, .list-group-item, input, select, .btn-group .btn",
    );
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const cs = getComputedStyle(el);
      // Only elements that can actually clip text: no wrapping allowed or
      // overflow hidden. Wrapping elements reflow instead of clipping.
      if (el.scrollWidth > el.clientWidth + 1 && (cs.whiteSpace === "nowrap" || cs.overflowX === "hidden" || cs.textOverflow === "ellipsis")) {
        clipped.push(`${el.tagName}.${(el.className.baseVal ?? el.className ?? "").toString().split(" ").slice(0, 3).join(".")} "${(el.textContent || "").trim().slice(0, 40)}" sw=${el.scrollWidth} cw=${el.clientWidth}`);
      }
    });
    return { overflow, clipped: clipped.slice(0, 10) };
  });
  check(`${label}: no horizontal overflow`, m.overflow <= 0, `overflow=${m.overflow}px`);
  check(`${label}: no clipped labels/pills`, m.clipped.length === 0, m.clipped.join(" | "));
  return m;
}

async function shot(page, name) {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

(async () => {
  const server = spawn("npm", ["run", "start", "--", "-p", String(PORT)], {
    cwd: APP_DIR,
    stdio: "ignore",
  });
  let browser;
  try {
    if (!(await waitForServer())) throw new Error("server did not start");
    browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });

    for (const width of [390, 1280]) {
      const ctx = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      const tag = width === 390 ? "390" : "desk";

      // --- Hero front door (/) ---
      await page.goto(BASE, { waitUntil: "networkidle" });
      await page.waitForSelector('[data-testid="hero-page"]');
      await sleep(400);
      const hero = await page.evaluate(() => ({
        headline: document.querySelector('[data-testid="hero"] h1')?.textContent ?? "",
        proof: document.querySelector('[data-testid="hero-proof"]')?.textContent ?? "",
        steps: document.querySelectorAll('[data-testid="hero-how-it-works"] .card').length,
        features: document.querySelectorAll('[data-testid="hero-features"] .card').length,
        free: document.querySelector('[data-testid="hero-free"]')?.textContent ?? "",
        launchHref: document.querySelector('[data-testid="hero-launch-app"]')?.getAttribute("href") ?? "",
      }));
      check(`${tag} hero: headline says what the app does`, hero.headline.includes("Handovers"), hero.headline);
      check(`${tag} hero: proof figures from seed (18 residents, 12 staff)`, hero.proof.includes("18") && hero.proof.includes("12"), hero.proof.slice(0, 120));
      check(`${tag} hero: 3 how-it-works steps`, hero.steps === 3, `steps=${hero.steps}`);
      check(`${tag} hero: 6 feature cards`, hero.features === 6, `features=${hero.features}`);
      check(`${tag} hero: free note present`, hero.free.includes("Free"), hero.free.slice(0, 80));
      check(`${tag} hero: Launch app opens /app`, hero.launchHref === "/app", hero.launchHref);
      await measureOverflow(page, `${tag} hero`);
      await shot(page, `${tag}-hero`);
      await page.click('[data-testid="hero-launch-app"]'); // hero front door -> /app

      // --- Login (step 1 screen) ---
      await page.waitForSelector('[data-testid="login-screen"]');
      await sleep(400);
      await measureOverflow(page, `${tag} login`);
      await shot(page, `${tag}-login`);
      // Demo strip figures must match the live seed data.
      const strip = await page.evaluate(() => document.querySelector('[data-testid="how-it-works-demo"]')?.textContent ?? "");
      check(`${tag} demo strip: 18 residents`, strip.includes("18 residents"), strip.slice(0, 120));
      check(`${tag} demo strip: 4 open tasks waiting`, strip.includes("4 open tasks waiting"), strip.slice(0, 200));
      check(`${tag} demo strip: handover counts match seed (2 notes, 2 open tasks)`, strip.includes("2 notes, 2 open tasks"), strip.slice(0, 400));

      // --- Login as Sam Sample (caregiver), Day shift ---
      await page.click('[data-testid="login-staff-staff-1"]');
      await page.click('[data-testid="login-shift-day"]');
      await page.click('[data-testid="login-start"]');
      await page.waitForSelector('[data-testid="dashboard"]');
      await sleep(300);

      // Dashboard stat cards must reconcile with the seed: 18 residents,
      // 4 open tasks, 1 handovers waiting. Notes-this-shift is time-dependent.
      const dash = await page.evaluate(() => ({
        residents: document.querySelector('[data-testid="dash-residents-count"]')?.textContent,
        open: document.querySelector('[data-testid="dash-open-tasks"]')?.textContent,
        waiting: document.querySelector('[data-testid="dash-pending-handovers"]')?.textContent,
      }));
      check(`${tag} dashboard: 18 residents`, dash.residents === "18", JSON.stringify(dash));
      check(`${tag} dashboard: 4 open tasks`, dash.open === "4", JSON.stringify(dash));
      check(`${tag} dashboard: 1 handover waiting`, dash.waiting === "1", JSON.stringify(dash));
      await measureOverflow(page, `${tag} dashboard`);
      await shot(page, `${tag}-dashboard`);
      // Scroll to bottom so the resident list + latest notes render in view.
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(200);
      await measureOverflow(page, `${tag} dashboard (scrolled)`);
      await shot(page, `${tag}-dashboard-bottom`);

      // --- Resident profile (Ada Sample, dementia care card) ---
      await page.click('[data-testid="resident-row-res-1"]');
      await page.waitForSelector('[data-testid="resident-profile"]');
      await sleep(300);
      await measureOverflow(page, `${tag} resident`);
      await shot(page, `${tag}-resident`);

      // --- Record ---
      await page.click('[data-testid="nav-record"]');
      await page.waitForSelector('[data-testid="record-observation"]');
      await sleep(300);
      await measureOverflow(page, `${tag} record`);
      await shot(page, `${tag}-record`);

      // --- Tasks ---
      await page.click('[data-testid="nav-tasks"]');
      await page.waitForSelector('[data-testid="task-list"]');
      await sleep(300);
      await measureOverflow(page, `${tag} tasks`);
      await shot(page, `${tag}-tasks`);
      // Status badges show capitalised labels, never the raw enum.
      // (The status badge is the one in the row's title line — other badges
      // in the row, e.g. "Escalated", are not status labels.)
      const badges = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-testid="task-row"] > div.d-flex .badge')).map((b) => b.textContent?.trim()),
      );
      check(`${tag} tasks: status badges capitalised (Open/Done/Overdue)`, badges.length > 0 && badges.every((b) => ["Open", "Done", "Overdue", "In progress"].includes(b ?? "")), badges.join(", "));

      // --- Handover ---
      await page.click('[data-testid="nav-handover"]');
      await page.waitForSelector('[data-testid="handover-screen"]');
      await sleep(300);
      await measureOverflow(page, `${tag} handover`);
      await shot(page, `${tag}-handover`);

      // --- Incoming ---
      await page.click('[data-testid="nav-incoming"]');
      await page.waitForSelector('[data-testid="incoming-screen"]');
      await sleep(300);
      await measureOverflow(page, `${tag} incoming`);
      await shot(page, `${tag}-incoming`);

      check(`${tag}: no page/console errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
      await ctx.close();

      // --- Supervisor (Pat Pilot) ---
      const ctx2 = await browser.newContext({ viewport: { width, height: 844 } });
      const page2 = await ctx2.newPage();
      const errors2 = [];
      page2.on("pageerror", (e) => errors2.push(String(e)));
      page2.on("console", (m) => {
        if (m.type() === "error") errors2.push(m.text());
      });
      await page2.goto(BASE, { waitUntil: "networkidle" });
      await page2.click('[data-testid="hero-launch-app"]'); // hero front door -> /app
      await page2.waitForSelector('[data-testid="login-screen"]');
      await page2.click('[data-testid="login-staff-staff-11"]');
      await page2.click('[data-testid="login-shift-day"]');
      await page2.click('[data-testid="login-start"]');
      await page2.waitForSelector('[data-testid="dashboard"]');
      await page2.click('[data-testid="nav-supervisor"]');
      await page2.waitForSelector('[data-testid="supervisor-screen"]');
      await sleep(300);
      const sup = await page2.evaluate(() => ({
        waiting: document.querySelector('[data-testid="sup-pending-count"]')?.textContent,
        overdue: document.querySelector('[data-testid="sup-overdue-count"]')?.textContent,
        esc: document.querySelector('[data-testid="sup-escalated-count"]')?.textContent,
      }));
      check(`${tag} supervisor: 1 handover waiting`, sup.waiting === "1", JSON.stringify(sup));
      check(`${tag} supervisor: 1 overdue task`, sup.overdue === "1", JSON.stringify(sup));
      check(`${tag} supervisor: 1 escalation`, sup.esc === "1", JSON.stringify(sup));
      await measureOverflow(page2, `${tag} supervisor`);
      await shot(page2, `${tag}-supervisor`);
      await page2.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await sleep(200);
      await measureOverflow(page2, `${tag} supervisor (scrolled)`);
      await shot(page2, `${tag}-supervisor-bottom`);
      check(`${tag} supervisor: no page/console errors`, errors2.length === 0, errors2.slice(0, 3).join(" | "));
      await ctx2.close();
    }
  } catch (e) {
    console.log("AUDIT ERROR", e);
    failed++;
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
  console.log(`\nbenchmark audit: ${passed} passed, ${failed} failed`);
  if (failures.length) console.log("failures:", failures.join("; "));
  process.exit(failed ? 1 : 0);
})();
