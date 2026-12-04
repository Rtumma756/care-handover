"use client";

import { useState } from "react";
import { DemoBanner, SectionCard, residentName, roomOf, shiftName, staffName, type ScreenProps } from "./common";
import { fmtDateTime, isOverdue, uid, type TaskStatus } from "../lib/types";
import { addTaskHistory, carriedShiftsOf, logAudit } from "../lib/store";

/** Screen 5 — Task management: assign owner, due time, status, escalation. */
export default function TaskManager({ db, update, session, go }: ScreenProps) {
  const [filter, setFilter] = useState<"all" | "mine" | "overdue">("all");
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [residentId, setResidentId] = useState(db.residents[0]?.id ?? "");
  const [ownerId, setOwnerId] = useState(session.staffId);
  const [due, setDue] = useState("");
  const [createdMsg, setCreatedMsg] = useState("");
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [note, setNote] = useState("");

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
      if (status === "done") {
        task.completedAt = new Date().toISOString();
        task.completedShiftId = session.shiftId;
      } else {
        task.completedShiftId = undefined;
      }
      if (status === "in-progress") {
        task.acceptedAt = new Date().toISOString();
        addTaskHistory(task, session.staffId, "Accepted", `${task.title} — accepted.`);
      }
      if (status === "done") {
        addTaskHistory(task, session.staffId, "Completed", `${task.title} — marked done.`);
      }
      logAudit(
        d,
        session.staffId,
        status === "done" ? "Completed task" : "Changed task status",
        `${task.title} — ${residentName(d, task.residentId)} → ${status}.`,
      );
    });
  }

  function confirmDone(t: (typeof db.tasks)[number]) {
    const doneNote = note.trim();
    update((d) => {
      const task = d.tasks.find((x) => x.id === t.id);
      if (!task) return;
      task.status = "done";
      task.completedAt = new Date().toISOString();
      task.completedShiftId = session.shiftId;
      if (doneNote) task.completedNote = doneNote;
      addTaskHistory(
        task,
        session.staffId,
        "Completed",
        doneNote ? `${task.title} — marked done. What was done: ${doneNote}` : `${task.title} — marked done.`,
      );
      logAudit(d, session.staffId, "Completed task", `${task.title} — ${residentName(d, task.residentId)}${doneNote ? `. ${doneNote}` : ""}.`);
    });
    setCompletingId(null);
    setNote("");
  }

  function reassign(t: (typeof db.tasks)[number], newOwnerId: string) {
    if (newOwnerId === t.ownerId) return;
    update((d) => {
      const task = d.tasks.find((x) => x.id === t.id);
      if (!task) return;
      const from = staffName(d, task.ownerId);
      task.ownerId = newOwnerId;
      addTaskHistory(task, session.staffId, "Reassigned", `${task.title} — reassigned from ${from} to ${staffName(d, newOwnerId)}.`);
      logAudit(d, session.staffId, "Reassigned task", `${task.title} — ${residentName(d, task.residentId)}, now ${staffName(d, newOwnerId)}.`);
    });
  }

  function toggleEscalate(t: (typeof db.tasks)[number]) {
    update((d) => {
      const task = d.tasks.find((x) => x.id === t.id);
      if (!task) return;
      task.escalated = !task.escalated;
      addTaskHistory(task, session.staffId, task.escalated ? "Escalated" : "Removed escalation", `${task.title} — ${task.escalated ? "escalated" : "escalation removed"}.`);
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
      const task = {
        id: uid("task"),
        residentId,
        title: title.trim(),
        ownerId,
        dueAt,
        status: "open" as const,
        escalated: false,
        createdBy: session.staffId,
        createdAt: new Date().toISOString(),
        originShiftId: session.shiftId,
        history: [
          {
            id: uid("tev"),
            at: new Date().toISOString(),
            actorId: session.staffId,
            action: "Created",
            detail: `${title.trim()} — created.`,
          },
        ],
      };
      d.tasks.push(task);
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
              <div className="small text-muted">
                From {shiftName(db, t.originShiftId)} shift · {staffName(db, t.createdBy)}
                {carriedShiftsOf(t).length > 0 &&
                  ` · Carried through ${carriedShiftsOf(t).length} shift${carriedShiftsOf(t).length > 1 ? "s" : ""} (${carriedShiftsOf(t).map((s) => shiftName(db, s)).join(", ")})`}
              </div>
              {t.status === "done" && t.completedNote && (
                <div className="small text-muted">What was done: {t.completedNote}</div>
              )}
              {t.status !== "done" && (
                <div className="d-flex gap-2 mt-2 align-items-center">
                  <label className="small text-muted mb-0" htmlFor={`reassign-${t.id}`}>Reassign to</label>
                  <select
                    id={`reassign-${t.id}`}
                    data-testid="task-reassign"
                    data-task-id={t.id}
                    className="form-select form-select-sm w-auto"
                    value={t.ownerId}
                    onChange={(e) => reassign(t, e.target.value)}
                  >
                    {db.staff
                      .filter((s) => s.role === "caregiver")
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
              {completingId === t.id ? (
                <div className="mt-2">
                  <label className="form-label small mb-1" htmlFor={`task-note-${t.id}`}>What did you do? (optional)</label>
                  <input
                    id={`task-note-${t.id}`}
                    data-testid="task-done-note"
                    className="form-control form-control-sm mb-2"
                    placeholder="e.g. Offered water at 4 pm, drank half a glass"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <div className="d-flex gap-2">
                    <button type="button" className="btn btn-sm btn-success" data-testid="task-done-confirm" onClick={() => confirmDone(t)}>
                      Confirm done
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { setCompletingId(null); setNote(""); }}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
              <div className="d-flex gap-2 mt-2 flex-wrap">
                {t.status === "open" && (
                  <button type="button" className="btn btn-sm btn-outline-primary" data-testid="task-start" onClick={() => setStatus(t, "in-progress")}>
                    Start
                  </button>
                )}
                {t.status !== "done" && (
                  <button type="button" className="btn btn-sm btn-success" data-testid="task-complete" onClick={() => setCompletingId(t.id)}>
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
              )}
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
