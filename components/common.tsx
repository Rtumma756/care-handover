"use client";

import type { DB, Session } from "../lib/types";

export type View =
  | { name: "dashboard" }
  | { name: "resident"; residentId: string }
  | { name: "record"; residentId?: string; editObservationId?: string }
  | { name: "tasks" }
  | { name: "handover" }
  | { name: "incoming" }
  | { name: "supervisor" };

export interface ScreenProps {
  db: DB;
  /** Mutate a fresh copy of the DB, then it is saved + re-rendered. */
  update: (fn: (db: DB) => void) => void;
  session: Session;
  go: (view: View) => void;
}

export function staffName(db: DB, id: string): string {
  return db.staff.find((s) => s.id === id)?.name ?? "Unknown staff";
}

export function residentName(db: DB, id: string): string {
  return db.residents.find((r) => r.id === id)?.name ?? "Unknown resident";
}

export function roomOf(db: DB, id: string): string {
  return db.residents.find((r) => r.id === id)?.room ?? "?";
}

export function shiftName(db: DB, id: string): string {
  return db.shifts.find((s) => s.id === id)?.name ?? id;
}

/** PHIPA banner — shown on every screen. Synthetic demo data only. */
export function DemoBanner() {
  return (
    <div data-testid="demo-banner" className="alert alert-warning mb-3 py-2" role="note">
      <strong>Demo data — synthetic residents only.</strong> Real resident information
      requires facility approval, a privacy/security review, and PHIPA arrangements
      before it may be entered.
    </div>
  );
}

export function SectionCard(props: { title: string; children: React.ReactNode; testId?: string }) {
  return (
    <div className="card mb-3" data-testid={props.testId}>
      <div className="card-header fw-semibold">{props.title}</div>
      <div className="card-body">{props.children}</div>
    </div>
  );
}

export function DementiaBadge() {
  return <span className="badge text-bg-warning ms-1">Dementia-related</span>;
}

/** Red badge for a note flagged as needing extra attention (fall, infection
 *  control, medication change noted) — the priority counterpart of DementiaBadge. */
export function PriorityBadge() {
  return <span className="badge text-bg-danger ms-1">Needs attention</span>;
}

const STEPS: Array<{ n: 1 | 2 | 3; view: View; label: string }> = [
  { n: 1, view: { name: "dashboard" }, label: "Start shift" },
  { n: 2, view: { name: "record" }, label: "Record" },
  { n: 3, view: { name: "handover" }, label: "Hand over" },
];

/**
 * 3-step shift stepper (Start shift → Record → Hand over): shows where you are
 * and where to go next. Tapping a step jumps to that step's home screen.
 * Supervisor has no step (current=null) — it is oversight, reachable from the nav.
 */
export function Stepper({ current, go }: { current: 1 | 2 | 3 | null; go: (view: View) => void }) {
  return (
    <div className="d-flex gap-1 mb-3" data-testid="stepper" role="navigation" aria-label="Shift steps">
      {STEPS.map((s) => (
        <button
          key={s.n}
          type="button"
          data-testid={`stepper-step-${s.n}`}
          onClick={() => go(s.view)}
          className={`btn btn-sm flex-fill ${current === s.n ? "btn-primary" : "btn-outline-secondary"}`}
        >
          <span className="stepper-num">{s.n}</span> {s.label}
        </button>
      ))}
    </div>
  );
}

/** Slim banner for a step's home screen: the step's photo, title, one line. */
export function StepHero({ step, title, line }: { step: 1 | 2 | 3; title: string; line: string }) {
  return (
    <div
      className="step-hero mb-3"
      data-testid={`step-hero-${step}`}
      style={{ backgroundImage: `url(/steps/step${step}.jpg)` }}
    >
      <div className="step-scrim" />
      <div className="step-body p-3">
        <span className="step-num">{step}</span>
        <strong className="ms-2">{title}</strong>
        <div className="small step-sub">{line}</div>
      </div>
    </div>
  );
}
