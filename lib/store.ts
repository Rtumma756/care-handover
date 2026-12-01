// Client-side data layer: localStorage only. No server, no account, no key.
// Every mutation appends an audit event (spec: audit history).

import type { AuditEvent, DB, Handover, Observation, CareTask } from "./types";
import { CATEGORIES, DB_KEY, uid } from "./types";
import { buildSeed } from "./seed";

export function loadDB(): DB {
  if (typeof window === "undefined") return buildSeed();
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (!raw) {
      const seed = buildSeed();
      window.localStorage.setItem(DB_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as DB;
    if (parsed.version !== 1 || !parsed.residents?.length) return buildSeed();
    return parsed;
  } catch {
    return buildSeed();
  }
}

export function saveDB(db: DB): void {
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Storage full or unavailable — the app still works in memory for this visit.
  }
}

export function resetDemo(): DB {
  const seed = buildSeed();
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(seed));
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

/** Rule-based shift summary (no AI call): compiles a shift's observations + open tasks. */
export interface SummarySection {
  heading: string;
  lines: string[];
}

export function buildSummary(db: DB, shiftId: string, observationIds?: string[], taskIds?: string[]): SummarySection[] {
  const obs = (observationIds
    ? db.observations.filter((o) => observationIds.includes(o.id))
    : db.observations.filter((o) => o.shiftId === shiftId)
  ).slice().sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const tasks = (taskIds
    ? db.tasks.filter((t) => taskIds.includes(t.id))
    : db.tasks.filter((t) => t.status !== "done")
  ).slice().sort((a, b) => +new Date(a.dueAt) - +new Date(b.dueAt));

  const residentName = (id: string) => db.residents.find((r) => r.id === id)?.name ?? "Unknown resident";
  const roomOf = (id: string) => db.residents.find((r) => r.id === id)?.room ?? "?";
  const staffName = (id: string) => db.staff.find((s) => s.id === id)?.name ?? "Unknown staff";

  const sections: SummarySection[] = [];
  const dementiaObs = obs.filter((o) => o.dementiaFlags.length > 0);
  if (dementiaObs.length > 0) {
    sections.push({
      heading: "Needs extra attention — dementia-related",
      lines: dementiaObs.map(
        (o) =>
          `${residentName(o.residentId)} (Room ${roomOf(o.residentId)}): ${o.text} [${o.dementiaFlags.join(", ")}]`,
      ),
    });
  }
  for (const cat of CATEGORIES) {
    const inCat = obs.filter((o) => o.category === cat);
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
      lines: done.map((t) => `${residentName(t.residentId)}: ${t.title}`),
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

export function tasksForResident(db: DB, residentId: string): CareTask[] {
  return db.tasks
    .filter((t) => t.residentId === residentId)
    .slice()
    .sort((a, b) => +new Date(a.dueAt) - +new Date(b.dueAt));
}
