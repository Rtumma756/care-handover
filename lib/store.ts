// Client-side data layer: localStorage only. No server, no account, no key.
// Every mutation appends an audit event (spec: audit history).

import type { AuditEvent, CareTask, DB, Handover, Observation } from "./types";
import { CATEGORIES, DB_KEY, uid } from "./types";
import { buildSeed } from "./seed";
import { storageKey } from "./data-env.mjs";

/** Shift order, for carry-forward: Day → Evening → Night → Day. */
export const SHIFT_ORDER = ["day", "evening", "night"] as const;

export function nextShiftId(shiftId: string): string {
  const i = (SHIFT_ORDER as readonly string[]).indexOf(shiftId);
  return SHIFT_ORDER[(i + 1) % SHIFT_ORDER.length] ?? "day";
}

/** Which shift a time falls in (same windows as shiftWindowStart). */
export function shiftIdForTime(d: Date): string {
  const h = d.getHours();
  if (h >= 7 && h < 15) return "day";
  if (h >= 15 && h < 23) return "evening";
  return "night";
}

/** Append one step to a task's lifecycle history (mutates the draft task). */
export function addTaskHistory(
  task: CareTask,
  actorId: string,
  action: string,
  detail: string,
  shiftId?: string,
): void {
  if (!Array.isArray(task.history)) task.history = [];
  task.history.push({
    id: uid("tev"),
    at: new Date().toISOString(),
    actorId,
    action,
    detail,
    ...(shiftId ? { shiftId } : {}),
  });
}

/** Shifts this task has been carried into, oldest first (from its history). */
export function carriedShiftsOf(task: CareTask): string[] {
  return (task.history ?? [])
    .filter((e) => e.action === "Carried forward" && e.shiftId)
    .map((e) => e.shiftId as string);
}

/** Open tasks that have been carried forward at least once — the outstanding
 *  items from earlier shifts that must never silently disappear. */
export function carriedForwardTasks(db: DB): CareTask[] {
  return db.tasks
    .filter((t) => t.status !== "done" && carriedShiftsOf(t).length > 0)
    .slice()
    .sort((a, b) => +new Date(a.dueAt) - +new Date(b.dueAt));
}

export function loadDB(): DB {
  if (typeof window === "undefined") return buildSeed();
  // Isolation: production keeps the legacy DB_KEY; Preview/Development
  // get their own namespace; ambiguous env fails closed (null key =
  // read/write nothing, fresh synthetic seed in memory only).
  const key = storageKey(DB_KEY);
  if (!key) return buildSeed();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      const seed = buildSeed();
      window.localStorage.setItem(key, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as DB;
    // Stored JSON is untrusted: a partial/corrupted v1 record (e.g.
    // residents present but staff/tasks/handovers missing) used to
    // crash every screen on db.staff.find / db.tasks.filter. Require
    // the full shape; anything else reseeds the synthetic demo.
    const shapeOk =
      parsed.version === 1 &&
      Array.isArray(parsed.residents) && parsed.residents.length > 0 &&
      Array.isArray(parsed.staff) && parsed.staff.length > 0 &&
      Array.isArray(parsed.shifts) && parsed.shifts.length > 0 &&
      Array.isArray(parsed.observations) &&
      Array.isArray(parsed.tasks) &&
      Array.isArray(parsed.handovers) &&
      Array.isArray(parsed.audit) &&
      !!parsed.facility && typeof parsed.facility.name === "string" &&
      !!parsed.unit && typeof parsed.unit.name === "string";
    if (!shapeOk) return buildSeed();
    // Older demo data (saved before priority flags existed) has no
    // priorityFlags on its observations — backfill so the summary never
    // reads a missing field. Same for dementiaRelated (added Dec 2): older
    // notes only carry dementiaFlags, so derive the tick from them.
    for (const o of parsed.observations ?? []) {
      if (!Array.isArray(o.priorityFlags)) o.priorityFlags = [];
      if (typeof o.dementiaRelated !== "boolean") {
        o.dementiaRelated = (o.dementiaFlags ?? []).length > 0;
      }
    }
    // Tasks saved before carry-forward existed have no originShiftId or
    // history — rebuild them from what is on file so a task never loses
    // its origin. A task created before any handover has no carry events,
    // which is correct: it was never carried.
    for (const t of parsed.tasks ?? []) {
      if (!t.originShiftId) t.originShiftId = shiftIdForTime(new Date(t.createdAt));
      if (!Array.isArray(t.history)) {
        const evs: CareTask["history"] = [
          {
            id: uid("tev"),
            at: t.createdAt,
            actorId: t.createdBy,
            action: "Created",
            detail: `${t.title} — created.`,
          },
        ];
        if (t.acceptedAt) {
          evs.push({
            id: uid("tev"),
            at: t.acceptedAt,
            actorId: t.ownerId,
            action: "Accepted",
            detail: `${t.title} — accepted.`,
          });
        }
        if (t.status === "done" && t.completedAt) {
          evs.push({
            id: uid("tev"),
            at: t.completedAt,
            actorId: t.ownerId,
            action: "Completed",
            detail: `${t.title} — marked done.`,
          });
        }
        t.history = evs.sort((a, b) => +new Date(a.at) - +new Date(b.at));
      }
    }
    return parsed;
  } catch {
    return buildSeed();
  }
}

export function saveDB(db: DB): void {
  const key = storageKey(DB_KEY);
  if (!key) return; // ambiguous env: fail closed, persist nothing
  try {
    window.localStorage.setItem(key, JSON.stringify(db));
  } catch {
    // Storage full or unavailable — the app still works in memory for this visit.
  }
}

export function resetDemo(): DB {
  const seed = buildSeed();
  const key = storageKey(DB_KEY);
  if (!key) return seed; // ambiguous env: fail closed
  try {
    window.localStorage.setItem(key, JSON.stringify(seed));
  } catch {
    // ignore
  }
  return seed;
}

export function logAudit(db: DB, actorId: string, action: string, detail: string): AuditEvent {
  const ev: AuditEvent = { id: uid("audit"), at: new Date().toISOString(), actorId, action, detail };
  db.audit = [ev, ...db.audit].slice(0, 200);
  return ev;
}

/** Priority flags on an observation (tolerates pre-flag demo data). */
export function priorityFlagsOf(o: Observation): string[] {
  return o.priorityFlags ?? [];
}

/** Whether this observation is dementia-related — the ticked box, or
 *  specific flags on older demo data that predates the boolean. */
export function isDementiaObs(o: Observation): boolean {
  return o.dementiaRelated === true || o.dementiaFlags.length > 0;
}

/** Whether this observation needs extra attention in the handover —
 *  dementia-related, or flagged as a fall, infection control, or a
 *  medication change noted. */
export function isPriorityObs(o: Observation): boolean {
  return isDementiaObs(o) || priorityFlagsOf(o).length > 0;
}

/** Rule-based shift summary (no AI call): compiles a shift's observations,
 *  open tasks, and tasks completed during this shift. */
export interface SummarySection {
  heading: string;
  lines: string[];
}

export function buildSummary(db: DB, shiftId: string, observationIds?: string[], taskIds?: string[]): SummarySection[] {
  const obs = (observationIds
    ? db.observations.filter((o) => observationIds.includes(o.id))
    : db.observations.filter((o) => o.shiftId === shiftId)
  ).slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  // Tasks completed during this shift always belong in the summary, even
  // when an explicit taskIds list is passed: the Handover preview and the
  // saved handover record list open tasks only, and that is what made the
  // "Done this shift" section unreachable before this fix (commit ee58590
  // added the wording, but `done` was always empty in every live path).
  const doneThisShift = (t: CareTask) => t.status === "done" && t.completedShiftId === shiftId;
  const tasks = (taskIds
    ? db.tasks.filter((t) => taskIds.includes(t.id) || doneThisShift(t))
    : db.tasks.filter((t) => t.status !== "done" || doneThisShift(t))
  ).slice().sort((a, b) => +new Date(a.dueAt) - +new Date(b.dueAt));

  const residentName = (id: string) => db.residents.find((r) => r.id === id)?.name ?? "Unknown resident";
  const roomOf = (id: string) => db.residents.find((r) => r.id === id)?.room ?? "?";
  const staffName = (id: string) => db.staff.find((s) => s.id === id)?.name ?? "Unknown staff";

  const sections: SummarySection[] = [];
  // Priority first: every observation needing extra attention appears here
  // exactly once — and NOT again under its category below (a dementia note
  // used to show twice: here and under Behaviour/Nutrition/etc.).
  const priorityObs = obs.filter(isPriorityObs);
  if (priorityObs.length > 0) {
    sections.push({
      heading: "Needs extra attention",
      lines: priorityObs.map((o) => {
        const allFlags = [
          ...(isDementiaObs(o) ? ["Dementia-related", ...o.dementiaFlags] : []),
          ...priorityFlagsOf(o),
        ];
        return `${residentName(o.residentId)} (Room ${roomOf(o.residentId)}): ${o.text} [${allFlags.join(", ")}]`;
      }),
    });
  }
  for (const cat of CATEGORIES) {
    const inCat = obs.filter((o) => o.category === cat && !isPriorityObs(o));
    if (inCat.length === 0) continue;
    sections.push({
      heading: `${cat} — ${inCat.length} note${inCat.length > 1 ? "s" : ""}`,
      lines: inCat.map((o) => `${residentName(o.residentId)} (Room ${roomOf(o.residentId)}): ${o.text}`),
    });
  }
  if (obs.length === 0) {
    sections.push({ heading: "Observations", lines: ["No observations recorded this shift."] });
  }
  const open = tasks.filter((t) => t.status !== "done");
  const done = tasks.filter((t) => t.status === "done");
  sections.push({
    heading: `Open tasks — ${open.length}`,
    lines:
      open.length > 0
        ? open.map(
            (t) =>
              `${residentName(t.residentId)} (Room ${roomOf(t.residentId)}): ${t.title} — ${staffName(t.ownerId)}, due ${new Date(t.dueAt).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}${t.escalated ? " — ESCALATED" : ""}`,
          )
        : ["No open tasks."],
  });
  if (done.length > 0) {
    sections.push({
      heading: `Done this shift — ${done.length}`,
      lines: done.map(
        (t) => `${residentName(t.residentId)}: ${t.title}${t.completedNote ? ` — What was done: ${t.completedNote}` : ""}`,
      ),
    });
  }
  return sections;
}

/** The latest handover that has not been acknowledged yet. */
export function latestPendingHandover(db: DB): Handover | undefined {
  return db.handovers
    .filter((h) => !h.acknowledgedBy)
    .slice()
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];
}

export function observationsForResident(db: DB, residentId: string): Observation[] {
  return db.observations
    .filter((o) => o.residentId === residentId)
    .slice()
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

/**
 * Start of the current window for a shift, so "this shift" counts only
 * observations recorded during the shift now running — not ones left over in
 * localStorage from a previous day's same shift.
 * Day 7:00–15:00, Evening 15:00–23:00, Night 23:00–7:00 (spans midnight).
 */
export function shiftWindowStart(shiftId: string, now: Date = new Date()): Date {
  const start = new Date(now);
  if (shiftId === "day") {
    start.setHours(7, 0, 0, 0);
  } else if (shiftId === "evening") {
    start.setHours(15, 0, 0, 0);
  } else {
    // Night: 23:00 — yesterday's if it is currently before 7:00.
    start.setHours(23, 0, 0, 0);
    if (now.getHours() < 7) start.setDate(start.getDate() - 1);
  }
  return start;
}

/** Observations recorded during the current window of a shift (newest first). */
export function observationsForShift(db: DB, shiftId: string, now: Date = new Date()): Observation[] {
  const from = shiftWindowStart(shiftId, now).getTime();
  return db.observations
    .filter((o) => o.shiftId === shiftId && +new Date(o.createdAt) >= from)
    .slice()
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export function tasksForResident(db: DB, residentId: string): CareTask[] {
  return db.tasks
    .filter((t) => t.residentId === residentId)
    .slice()
    .sort((a, b) => +new Date(a.dueAt) - +new Date(b.dueAt));
}
