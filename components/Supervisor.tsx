"use client";

import { DemoBanner, SectionCard, residentName, roomOf, staffName, shiftName, type ScreenProps } from "./common";
import { fmtDateTime, isOverdue } from "../lib/types";
import { carriedShiftsOf } from "../lib/store";

/** Screen 8 — Supervisor: pending handovers, overdue tasks, escalations, audit history. */
export default function Supervisor({ db, go }: ScreenProps) {
  const pendingHandovers = db.handovers.filter((h) => !h.acknowledgedBy);
  const overdue = db.tasks.filter((t) => isOverdue(t));
  const escalated = db.tasks.filter((t) => t.escalated && t.status !== "done");
  const unacked = db.handovers.filter((h) => !h.acknowledgedBy).length;
  // Every task, start to finish: open first (soonest due), then done
  // (most recently completed) — each with its full lifecycle history.
  const tasksByHistory = db.tasks
    .slice()
    .sort((a, b) => {
      if ((a.status === "done") !== (b.status === "done")) return a.status === "done" ? 1 : -1;
      if (a.status === "done") return +new Date(b.completedAt ?? b.createdAt) - +new Date(a.completedAt ?? a.createdAt);
      return +new Date(a.dueAt) - +new Date(b.dueAt);
    });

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

      <SectionCard title={`Task history — every task, start to finish (${db.tasks.length})`} testId="sup-task-history">
        {db.tasks.length === 0 ? (
          <p className="text-muted mb-0">No tasks yet.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {tasksByHistory.map((t) => {
              const carried = carriedShiftsOf(t);
              return (
                <li key={t.id} className="list-group-item px-0">
                  <details data-testid="sup-task-history-row" data-task-id={t.id}>
                    <summary style={{ cursor: "pointer" }}>
                      <strong>{t.title}</strong>{" "}
                      <span className={`badge ${t.status === "done" ? "text-bg-success" : isOverdue(t) ? "text-bg-danger" : "text-bg-primary"}`}>
                        {t.status === "done" ? "Done" : isOverdue(t) ? "Overdue" : t.status}
                      </span>
                      <br />
                      <span className="text-muted small">
                        {residentName(db, t.residentId)} (Room {roomOf(db, t.residentId)}) · Owner: {staffName(db, t.ownerId)} · From{" "}
                        {shiftName(db, t.originShiftId)} shift · {staffName(db, t.createdBy)}
                        {carried.length > 0 &&
                          ` · Carried through ${carried.length} shift${carried.length > 1 ? "s" : ""} (${carried.map((s) => shiftName(db, s)).join(", ")})`}
                      </span>
                    </summary>
                    <ul className="list-group list-group-flush mt-2">
                      {(t.history ?? []).map((e) => (
                        <li key={e.id} className="list-group-item px-0 py-1" data-testid="sup-task-history-event">
                          <strong>{e.action}</strong> — {e.detail}
                          <br />
                          <span className="text-muted small">
                            {staffName(db, e.actorId)} · {fmtDateTime(e.at)}
                          </span>
                        </li>
                      ))}
                      {t.status === "done" && t.completedNote && (
                        <li className="list-group-item px-0 py-1">
                          <strong>What was done:</strong> {t.completedNote}
                        </li>
                      )}
                    </ul>
                  </details>
                </li>
              );
            })}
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
