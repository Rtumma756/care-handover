"use client";

import { DemoBanner, SectionCard, residentName, roomOf, staffName, shiftName, type ScreenProps } from "./common";
import { fmtDateTime, isOverdue } from "../lib/types";

/** Screen 8 — Supervisor: pending handovers, overdue tasks, escalations, audit history. */
export default function Supervisor({ db, go }: ScreenProps) {
  const pendingHandovers = db.handovers.filter((h) => !h.acknowledgedBy);
  const overdue = db.tasks.filter((t) => isOverdue(t));
  const escalated = db.tasks.filter((t) => t.escalated && t.status !== "done");
  const unacked = db.handovers.filter((h) => !h.acknowledgedBy).length;

  return (
    <div data-testid="supervisor-screen">
      <DemoBanner />
      <h1 className="h5">Supervisor dashboard</h1>
      <p className="text-muted small">
        {db.facility.name} · {db.unit.name}
      </p>

      <div className="row g-2 mb-3">
        <div className="col-4">
          <div className="card text-center">
            <div className="card-body py-2">
              <div className="h4 mb-0" data-testid="sup-pending-count">{unacked}</div>
              <div className="small text-muted">Handovers waiting</div>
            </div>
          </div>
        </div>
        <div className="col-4">
          <div className="card text-center">
            <div className="card-body py-2">
              <div className="h4 mb-0" data-testid="sup-overdue-count">{overdue.length}</div>
              <div className="small text-muted">Overdue tasks</div>
            </div>
          </div>
        </div>
        <div className="col-4">
          <div className="card text-center">
            <div className="card-body py-2">
              <div className="h4 mb-0" data-testid="sup-escalated-count">{escalated.length}</div>
              <div className="small text-muted">Escalations</div>
            </div>
          </div>
        </div>
      </div>

      <SectionCard title={`Pending handovers — ${pendingHandovers.length}`} testId="sup-pending-handovers">
        {pendingHandovers.length === 0 ? (
          <p className="text-muted mb-0">All handovers acknowledged.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {pendingHandovers.map((h) => (
              <li key={h.id} className="list-group-item px-0">
                <strong>{shiftName(db, h.shiftId)} shift</strong> — from {staffName(db, h.outgoingStaffId)}, {fmtDateTime(h.createdAt)}
                <br />
                <span className="text-muted small">
                  {h.observationIds.length} observations · {h.taskIds.length} open tasks · not yet acknowledged
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title={`Overdue tasks — ${overdue.length}`} testId="sup-overdue-tasks">
        {overdue.length === 0 ? (
          <p className="text-muted mb-0">Nothing overdue.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {overdue.map((t) => (
              <li key={t.id} className="list-group-item px-0">
                <strong>{t.title}</strong>
                <br />
                <span className="text-muted small">
                  {residentName(db, t.residentId)} (Room {roomOf(db, t.residentId)}) · Owner: {staffName(db, t.ownerId)} · due {fmtDateTime(t.dueAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title={`Escalations — ${escalated.length}`} testId="sup-escalations">
        {escalated.length === 0 ? (
          <p className="text-muted mb-0">No escalations open.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {escalated.map((t) => (
              <li key={t.id} className="list-group-item px-0">
                <strong>{t.title}</strong>
                <br />
                <span className="text-muted small">
                  {residentName(db, t.residentId)} (Room {roomOf(db, t.residentId)}) · Owner: {staffName(db, t.ownerId)} · due {fmtDateTime(t.dueAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="Audit history — who did what, when" testId="sup-audit">
        {db.audit.length === 0 ? (
          <p className="text-muted mb-0">No audit events yet.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {db.audit.slice(0, 50).map((a) => (
              <li key={a.id} className="list-group-item px-0" data-testid="audit-row">
                <strong>{a.action}</strong> — {a.detail}
                <br />
                <span className="text-muted small">
                  {staffName(db, a.actorId)} · {fmtDateTime(a.at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <button type="button" className="btn btn-outline-secondary w-100" onClick={() => go({ name: "dashboard" })}>
        Back to dashboard
      </button>
    </div>
  );
}
