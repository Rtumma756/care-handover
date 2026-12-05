"use client";

import { useState } from "react";
import { DemoBanner, PriorityBadge, SectionCard, StepHero, staffName, roomOf, shiftName, type ScreenProps } from "./common";
import { fmtTime, isOverdue } from "../lib/types";
import { carriedForwardTasks, isDementiaObs, latestPendingHandover, observationsForShift, priorityFlagsOf } from "../lib/store";

/** Screen 2 — Dashboard: residents, new observations, open tasks, pending handovers. */
export default function Dashboard({ db, session, go }: ScreenProps) {
  const [residentQuery, setResidentQuery] = useState("");
  const me = db.staff.find((s) => s.id === session.staffId);
  const openTasks = db.tasks.filter((t) => t.status !== "done");
  const myTasks = openTasks.filter((t) => t.ownerId === session.staffId);
  const newObs = observationsForShift(db, session.shiftId);
  const pending = latestPendingHandover(db);
  const overdue = openTasks.filter((t) => isOverdue(t));
  const carried = carriedForwardTasks(db);
  const q = residentQuery.trim().toLowerCase();
  const visibleResidents = q
    ? db.residents.filter((r) => r.name.toLowerCase().includes(q) || r.room.includes(q))
    : db.residents;

  return (
    <div data-testid="dashboard">
      <DemoBanner />
      <StepHero step={1} title="Start shift" line="Your shift, your residents — at a glance." />
      <div className="mb-3">
        <h1 className="h5 mb-0">
          Hello, {me?.name} <span className="badge text-bg-secondary">{me?.role}</span>
        </h1>
        <p className="text-muted mb-0">
          {shiftName(db, session.shiftId)} shift · {db.unit.name} · started {fmtTime(session.startedAt)}
        </p>
      </div>

      <div className="row g-2 mb-3">
        <div className="col-6">
          <div className="card text-center">
            <div className="card-body py-2">
              <div className="h4 mb-0" data-testid="dash-residents-count">{db.residents.length}</div>
              <div className="small text-muted">Residents</div>
            </div>
          </div>
        </div>
        <div className="col-6">
          <div className="card text-center">
            <div className="card-body py-2">
              <div className="h4 mb-0" data-testid="dash-open-tasks">{openTasks.length}</div>
              <div className="small text-muted">Open tasks</div>
            </div>
          </div>
        </div>
        <div className="col-6">
          <div className="card text-center">
            <div className="card-body py-2">
              <div className="h4 mb-0" data-testid="dash-new-observations">{newObs.length}</div>
              <div className="small text-muted">Notes this shift</div>
            </div>
          </div>
        </div>
        <div className="col-6">
          <div className="card text-center">
            <div className="card-body py-2">
              <div className="h4 mb-0" data-testid="dash-pending-handovers">
                {db.handovers.filter((h) => !h.acknowledgedBy).length}
              </div>
              <div className="small text-muted">Handovers waiting</div>
            </div>
          </div>
        </div>
      </div>

      {pending && (
        <div className="alert alert-info" data-testid="dash-pending-handover-card">
          <strong>A handover is waiting for you.</strong> The {shiftName(db, pending.shiftId)} shift
          left notes and open tasks.{" "}
          <button type="button" className="btn btn-sm btn-primary ms-1" onClick={() => go({ name: "incoming" })}>
            Review it
          </button>
        </div>
      )}

      {carried.length > 0 && (
        <div className="alert alert-warning py-2" data-testid="dash-carried-forward">
          <strong>{carried.length} task{carried.length > 1 ? "s" : ""} carried forward from earlier shifts {carried.length > 1 ? "are" : "is"} still outstanding.</strong>{" "}
          Nothing is lost between shifts — review them on the Incoming screen.{" "}
          <button type="button" className="btn btn-sm btn-outline-warning ms-1" onClick={() => go({ name: "incoming" })}>
            Review
          </button>
        </div>
      )}

      <div className="d-flex gap-2 mb-3" data-testid="dash-quick-actions">
        <button type="button" className="btn btn-primary btn-sm flex-fill" onClick={() => go({ name: "record" })}>
          Record a note
        </button>
        <button type="button" className="btn btn-outline-primary btn-sm flex-fill" onClick={() => go({ name: "tasks" })}>
          Tasks
        </button>
        <button type="button" className="btn btn-outline-primary btn-sm flex-fill" onClick={() => go({ name: "handover" })}>
          Handover
        </button>
      </div>
      <p className="text-muted small mt-n2 mb-3">Tip: swipe left or right to move between screens.</p>

      {overdue.length > 0 && (
        <div className="alert alert-danger py-2" data-testid="dash-overdue-alert">
          <strong>{overdue.length} task{overdue.length > 1 ? "s are" : " is"} overdue.</strong>{" "}
          <button type="button" className="btn btn-sm btn-outline-danger ms-1" onClick={() => go({ name: "tasks" })}>
            See tasks
          </button>
        </div>
      )}

      {myTasks.length > 0 && (
        <SectionCard title={`My tasks — ${myTasks.length}`} testId="dash-my-tasks">
          <ul className="list-group list-group-flush">
            {myTasks.map((t) => (
              <li key={t.id} className="list-group-item px-0">
                <div>
                  <strong>{db.residents.find((r) => r.id === t.residentId)?.name}</strong> (Room{" "}
                  {roomOf(db, t.residentId)}): {t.title}
                  {t.escalated && <span className="badge text-bg-danger ms-1">Escalated</span>}
                </div>
                <div className="small text-muted">due {fmtTime(t.dueAt)}</div>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-sm btn-outline-primary mt-2" onClick={() => go({ name: "tasks" })}>
            All tasks
          </button>
        </SectionCard>
      )}

      <SectionCard title="Residents" testId="dash-residents">
        <input
          type="search"
          className="form-control form-control-sm mb-2"
          placeholder="Find a resident — name or room"
          aria-label="Find a resident"
          data-testid="dash-resident-search"
          value={residentQuery}
          onChange={(e) => setResidentQuery(e.target.value)}
        />
        {visibleResidents.length === 0 ? (
          <p className="text-muted mb-0">No resident matches "{residentQuery}".</p>
        ) : (
          <div className="list-group list-group-flush">
            {visibleResidents.map((r) => {
            const open = db.tasks.filter((t) => t.residentId === r.id && t.status !== "done").length;
            const dementiaNotes = db.observations.filter(
              (o) => o.residentId === r.id && isDementiaObs(o),
            ).length;
            const priorityNotes = db.observations.filter(
              (o) => o.residentId === r.id && priorityFlagsOf(o).length > 0,
            ).length;
            return (
              <button
                key={r.id}
                type="button"
                data-testid={`resident-row-${r.id}`}
                onClick={() => go({ name: "resident", residentId: r.id })}
                className="list-group-item list-group-item-action px-0 text-start"
              >
                {/* Line 1: name + room, open-count pill pinned right.
                    Line 2 (only when present): the care badges, left-aligned.
                    One layout on every width — badges used to wrap onto the
                    name line on some rows and below it on others at 390px. */}
                <span className="d-flex justify-content-between align-items-start gap-2">
                  <span>
                    <strong>{r.name}</strong> <span className="text-muted">· Room {r.room}</span>
                  </span>
                  {open > 0 && <span className="badge text-bg-primary rounded-pill flex-shrink-0">{open} open</span>}
                </span>
                {(r.dementia || dementiaNotes > 0 || priorityNotes > 0) && (
                  <span className="d-flex flex-wrap gap-1 mt-1">
                    {r.dementia && <span className="badge text-bg-warning">Dementia care</span>}
                    {dementiaNotes > 0 && (
                      <span className="badge text-bg-warning">{dementiaNotes} dementia note{dementiaNotes > 1 ? "s" : ""}</span>
                    )}
                    {priorityNotes > 0 && (
                      <span className="badge text-bg-danger">{priorityNotes} need{priorityNotes > 1 ? "" : "s"} attention</span>
                    )}
                  </span>
                )}
              </button>
            );
            })}
          </div>
        )}
      </SectionCard>

      <details data-testid="dash-latest-notes">
        <summary className="fw-semibold mb-2" style={{ cursor: "pointer" }}>
          Latest notes ({db.observations.length})
        </summary>
        {db.observations.length === 0 ? (
          <p className="text-muted mb-0">No notes yet.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {db.observations
              .slice()
              .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
              .slice(0, 5)
              .map((o) => (
                <li key={o.id} className="list-group-item px-0">
                  <strong>{db.residents.find((r) => r.id === o.residentId)?.name}</strong>{" "}
                  <span className="badge text-bg-light">{o.category}</span>
                  {isDementiaObs(o) && (
                    <span className="badge text-bg-warning ms-1">Dementia-related</span>
                  )}
                  {priorityFlagsOf(o).length > 0 && <PriorityBadge />}
                  <br />
                  <span className="text-muted small">
                    {o.text} — {staffName(db, o.staffId)}, {fmtTime(o.createdAt)}
                  </span>
                </li>
              ))}
          </ul>
        )}
      </details>
    </div>
  );
}
