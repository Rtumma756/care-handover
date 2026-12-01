"use client";

import type { DB, Session } from "../lib/types";

export type View =
  | { name: "dashboard" }
  | { name: "resident"; residentId: string }
  | { name: "record"; residentId?: string }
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
