// Care Handover — data model (spec section 5).
// All records are client-side only (localStorage). No server, no account,
// no real resident data — synthetic demo data only (PHIPA: real resident
// information requires facility approval, a privacy/security review and
// PHIPA arrangements before it may be entered).

export type Role = "caregiver" | "supervisor";

export interface Staff {
  id: string;
  name: string;
  role: Role;
}

export interface DementiaCare {
  /** Plain-language notes for the caregiver on shift. No diagnosis, no clinical recommendations. */
  triggers: string[];
  calms: string[];
  routine: string;
  communication: string;
}

export interface Resident {
  id: string;
  name: string;
  room: string;
  unitId: string;
  dementia?: DementiaCare;
}

export interface ShiftDef {
  id: string;
  name: string;
  hours: string;
}

export type Category =
  | "Nutrition"
  | "Mobility"
  | "Behaviour"
  | "Sleep"
  | "Personal care"
  | "General";

export const CATEGORIES: Category[] = [
  "Nutrition",
  "Mobility",
  "Behaviour",
  "Sleep",
  "Personal care",
  "General",
];

/** Dementia-related observation prompts/flags — plain language, for the caregiver on shift. */
export const DEMENTIA_FLAGS = [
  "Wandering",
  "Sundowning / agitation",
  "Confusion / disorientation",
  "Refusal of care",
  "Repetitive behaviour",
  "Sleep disturbance",
] as const;

/**
 * Priority flags — things that need extra attention in the handover, the
 * same way dementia-related notes do. Plain observation flags only:
 * "Medication change noted" is a flag that something changed — this app
 * does not manage medication (no prescribing, no dosing, no med workflow).
 */
export const PRIORITY_FLAGS = [
  "Fall",
  "Infection control",
  "Medication change noted",
] as const;

export interface Observation {
  id: string;
  residentId: string;
  staffId: string;
  category: Category;
  text: string;
  /** Dementia-related flags attached to this observation (subset of DEMENTIA_FLAGS). */
  dementiaFlags: string[];
  /**
   * Whether the caregiver ticked "Dementia-related" on the note. Persisted
   * separately from dementiaFlags: a caregiver can tick the box without
   * picking a specific flag, and that tick alone must survive (it is what
   * puts the note under "Needs extra attention" and what Edit pre-fills).
   */
  dementiaRelated: boolean;
  /** Priority flags attached to this observation (subset of PRIORITY_FLAGS) —
   *  falls, infection control, medication change noted. */
  priorityFlags: string[];
  createdAt: string; // ISO
  shiftId: string;
  editedAt?: string;
}

export type TaskStatus = "open" | "in-progress" | "done";

/** One step in a task's life, oldest first in `CareTask.history`: created,
 *  carried forward at a handover, accepted, reassigned, completed…
 *  This is what the supervisor's task-history view renders, and what makes
 *  a task "carried forward" — a "Carried forward" event with a shiftId. */
export interface TaskHistoryEvent {
  id: string;
  at: string; // ISO
  actorId: string;
  action: string;
  detail: string;
  /** Shift the task was carried INTO (only on "Carried forward" events). */
  shiftId?: string;
}

export interface CareTask {
  id: string;
  residentId: string;
  title: string;
  ownerId: string;
  dueAt: string; // ISO
  status: TaskStatus;
  escalated: boolean;
  createdBy: string;
  createdAt: string;
  completedAt?: string;
  acceptedAt?: string;
  /** Shift in effect when the task was marked done (the completing
   *  caregiver's session shift) — drives "Done this shift" in the
   *  handover summary (buildSummary). Not the wall clock: the login
   *  shift and the clock can disagree in the demo, so the shift must be
   *  recorded at completion time, not derived later. */
  completedShiftId?: string;
  /** Shift in effect when the task was created (the creator's session shift). */
  originShiftId: string;
  /** Full lifecycle, oldest first — the complete history the supervisor sees. */
  history: TaskHistoryEvent[];
  /** What the completing caregiver did — the action note recorded on completion. */
  completedNote?: string;
}

export interface Handover {
  id: string;
  shiftId: string;
  outgoingStaffId: string;
  createdAt: string;
  observationIds: string[];
  taskIds: string[];
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  /** Voice note attached to this handover. The audio blob lives in IndexedDB
   *  (lib/voice-store.ts) under this id; only the metadata lives here. */
  voiceNoteId?: string;
  voiceNoteSeconds?: number;
  voiceNoteMime?: string;
}

export interface AuditEvent {
  id: string;
  at: string; // ISO
  actorId: string;
  action: string;
  detail: string;
}

export interface Session {
  staffId: string;
  shiftId: string;
  startedAt: string; // ISO
}

export interface DB {
  version: 1;
  facility: { id: string; name: string };
  unit: { id: string; name: string };
  staff: Staff[];
  residents: Resident[];
  shifts: ShiftDef[];
  observations: Observation[];
  tasks: CareTask[];
  handovers: Handover[];
  audit: AuditEvent[];
  session: Session | null;
}

export const DB_KEY = "care-handover-v1";

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function fmtTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" });
}

export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("en-CA", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function isOverdue(t: CareTask, now: Date = new Date()): boolean {
  return t.status !== "done" && new Date(t.dueAt).getTime() < now.getTime();
}

/** Display label for a task's status badge — capitalised words, never the
 * raw enum ("open" / "in-progress" read as unfinished labels). */
export function taskStatusLabel(t: CareTask, now: Date = new Date()): string {
  if (t.status === "done") return "Done";
  if (isOverdue(t, now)) return "Overdue";
  return t.status === "in-progress" ? "In progress" : "Open";
}
