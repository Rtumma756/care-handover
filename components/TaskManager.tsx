"use client";

import { useState } from "react";
import { DemoBanner, SectionCard, residentName, roomOf, staffName, type ScreenProps } from "./common";
import { fmtDateTime, isOverdue, uid, type TaskStatus } from "../lib/types";
import { logAudit } from "../lib/store";

/** Screen 5 — Task management: assign owner, due time, status, escalation. */
export default function TaskManager({ db, update, session, go }: ScreenProps) {
  const [filter, setFilter] = useState<"all" | "mine" | "overdue">("all");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [residentId, setResidentId] = useState(db.residents[0]?.id ?? "");
  const [ownerId, setOwnerId] = useState(session.staffId);
  const [due, setDue] = useState("");
  const [createdMsg, setCreatedMsg] = useState("");

  const openTasks = db.tasks.filter((t) => t.status !== "done");
  const shown = db.tasks
    .slice()
    .sort((a, b) => +new Date(a.dueAt) - +new Date(b.dueAt))
    .filter((t) => {
      if (filter === "mine") return t.ownerId === session.staffId;
      if (filter === "overdue") return isOverdue(t);
      return true;
    });

  function setStatus(t: (typeof db.tasks)[number], status: TaskStatus) {
    update((d) => {
      const task = d.tasks.find((x) => x.id === t.id);
      if (!task) return;
      task.status = status;
      if (status === "done") task.completedAt = new Date().toISOString();
      logAudit(
        d,
        session.staffId,
        status === "done" ? "Completed task" : "Changed task status",
        `${task.title} — ${residentName(d, task.residentId)} → ${status}.`,
      );
    });
  }

  function toggleEscalate(t: (typeof db.tasks)[number]) {
    update((d) => {
      const task = d.tasks.find((x) => x.id === t.id);
      if (!task) return;
      task.escalated = !task.escalated;
      logAudit(
        d,
        session.staffId,
        task.escalated ? "Escalated task" : "Removed escalation",
        `${task.title} — ${residentName(d, task.residentId)}.`,
      );
    });
  }

  function createTask() {
    if (!title.trim() || !due) return;
    const dueAt = new Date(due).toISOString();
    update((d) => {
      d.tasks.push({
        id: uid("task"),
        residentId,
        title: title.trim(),
        ownerId,
        dueAt,
        status: "open",
        escalated: false,
        createdBy: session.staffId,
        createdAt: new Date().toISOString(),
      });
      logAudit(d, session.staffId, "Created task", `${title.trim()} — ${residentName(d, residentId)}, owner ${staffName(d, ownerId)}.`);
    });
    setCreatedMsg(`Task created for ${residentName(db, residentId)}.`);
    setTitle("");
    setDue("");
    setShowCreate(false);
  }

  return (
    <div data-testid="task-list">
      <DemoBanner />
      <h1 className="h5">Tasks</h1>

      <div className="btn-group w-100 mb-3" role="group">
        {(["all", "mine", "overdue"] as const).map((f) => (
          <button
            key={f}
            type="button"
            data-testid={`task-filter-${f}`}
            onClick={() => setFilter(f)}
            className={`btn ${filter === f ? "btn-primary" : "btn-outline-primary"}`}
          >
            {f === "all" ? `All (${db.tasks.length})` : f === "mine" ? `Mine (${openTasks.filter((t) => t.ownerId === session.staffId).length})` : `Overdue (${openTasks.filter((t) => isOverdue(t)).length})`}
          </button>
        ))}
      </div>

      <button
        type="button"
        data-testid="task-create-toggle"
        className="btn btn-outline-primary w-100 mb-3"
        onClick={() => setShowCreate((v) => !v)}
      >
        {showCreate ? "− Hide new task form" : "+ New task"}
      </button>
      {createdMsg && !showCreate && <p className="small text-success mt-n2 mb-3" data-testid="task-created-msg">{createdMsg}</p>}

      {showCreate && (
      <SectionCard title="New task" testId="task-create-card">
        <div className="mb-2">
          <label className="form-label" htmlFor="task-resident">Resident</label>
          <select id="task-resident" data-testid="task-new-resident" className="form-select" value={residentId} onChange={(e) => setResidentId(e.target.value)}>
            {db.residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} — Room {r.room}
              </option>
            ))}
          </select>
        </div>
        <div className="mb-2">
          <label className="form-label" htmlFor="task-title">What needs doing?</label>
          <input
            id="task-title"
            data-testid="task-new-title"
            className="form-control"
            placeholder="e.g. Offer water every hour"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="row g-2 mb-2">
          <div className="col-6">
            <label className="form-label" htmlFor="task-owner">Owner</label>
            <select id="task-owner" data-testid="task-new-owner" className="form-select" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              {db.staff
                .filter((s) => s.role === "caregiver")
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="col-6">
            <label className="form-label" htmlFor="task-due">Due by</label>
            <input
              id="task-due"
              data-testid="task-new-due"
              type="datetime-local"
              className="form-control"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </div>
        </div>
        <button type="button" data-testid="task-create" className="btn btn-primary w-100" disabled={!title.trim() || !due} onClick={createTask}>
          Create task
        </button>
      </SectionCard>
      )}

      {shown.length === 0 ? (
        <p className="text-muted">No tasks match this filter.</p>
      ) : (
        <ul className="list-group">
          {shown.map((t) => (
            <li key={t.id} className="list-group-item" data-testid="task-row" data-task-id={t.id}>
              <div className="d-flex justify-content-between">
                <strong>{t.title}</strong>
                <span className={`badge ${t.status === "done" ? "text-bg-success" : isOverdue(t) ? "text-bg-danger" : "text-bg-primary"}`}>
                  {t.status === "done" ? "Done" : isOverdue(t) ? "Overdue" : t.status}
                </span>
              </div>
              <div className="small text-muted">
                {residentName(db, t.residentId)} (Room {roomOf(db, t.residentId)}) · Owner: {staffName(db, t.ownerId)} · due {fmtDateTime(t.dueAt)}
                {t.escalated && <span className="badge text-bg-danger ms-1">Escalated</span>}
              </div>
              <div className="d-flex gap-2 mt-2 flex-wrap">
                {t.status === "open" && (
                  <button type="button" className="btn btn-sm btn-outline-primary" data-testid="task-start" onClick={() => setStatus(t, "in-progress")}>
                    Start
                  </button>
                )}
                {t.status !== "done" && (
                  <button type="button" className="btn btn-sm btn-success" data-testid="task-complete" onClick={() => setStatus(t, "done")}>
                    Mark done
                  </button>
                )}
                {t.status !== "done" && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    data-testid="task-escalate"
                    onClick={() => toggleEscalate(t)}
                  >
                    {t.escalated ? "Remove escalation" : "Escalate"}
                  </button>
                )}
                {t.status === "done" && <span className="small text-muted">Done {t.completedAt ? fmtDateTime(t.completedAt) : ""}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        data-testid="tasks-next-handover"
        className="btn btn-success w-100 mt-3"
        onClick={() => go({ name: "handover" })}
      >
        Next: start handover →
      </button>
    </div>
  );
}
