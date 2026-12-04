"use client";

import { useState } from "react";
import { DemoBanner, SectionCard, residentName, roomOf, staffName, shiftName, type ScreenProps } from "./common";
import { fmtDateTime, isOverdue, type Session } from "../lib/types";
import { addTaskHistory, buildSummary, carriedForwardTasks, carriedShiftsOf, latestPendingHandover, logAudit } from "../lib/store";
import VoiceNotePlayer from "./VoiceNotePlayer";
import type { DB } from "../lib/types";

/**
 * Outstanding tasks carried forward from earlier shifts — the "never lose a
 * task" list. Shows every open task that has been carried at a handover and
 * is not owned by the caregiver now on shift, labelled with the shift and
 * caregiver it came from. The incoming caregiver can accept it (take
 * ownership), record what was done and mark it done, or reassign it. A task
 * left unresolved stays here shift after shift until it is done.
 */
function CarriedForwardSection({ db, update, session }: { db: DB; update: (fn: (d: DB) => void) => void; session: Session }) {
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const carried = carriedForwardTasks(db).filter((t) => t.ownerId !== session.staffId);

  function acceptTask(taskId: string) {
    update((d) => {
      const t = d.tasks.find((x) => x.id === taskId);
      if (!t) return;
      t.ownerId = session.staffId;
      t.status = "in-progress";
      t.acceptedAt = new Date().toISOString();
      addTaskHistory(t, session.staffId, "Accepted", `${t.title} — accepted by ${staffName(d, session.staffId)}.`);
      logAudit(d, session.staffId, "Accepted task", `${t.title} — ${residentName(d, t.residentId)}.`);
    });
  }

  function confirmDone(taskId: string) {
    const doneNote = note.trim();
    update((d) => {
      const t = d.tasks.find((x) => x.id === taskId);
      if (!t) return;
      t.status = "done";
      t.completedAt = new Date().toISOString();
      t.completedShiftId = session.shiftId;
      if (doneNote) t.completedNote = doneNote;
      addTaskHistory(
        t,
        session.staffId,
        "Completed",
        doneNote ? `${t.title} — marked done. What was done: ${doneNote}` : `${t.title} — marked done.`,
      );
      logAudit(d, session.staffId, "Completed task", `${t.title} — ${residentName(d, t.residentId)}${doneNote ? `. ${doneNote}` : ""}.`);
    });
    setCompletingId(null);
    setNote("");
  }

  function reassign(taskId: string, newOwnerId: string) {
    update((d) => {
      const t = d.tasks.find((x) => x.id === taskId);
      if (!t || newOwnerId === t.ownerId) return;
      const from = staffName(d, t.ownerId);
      t.ownerId = newOwnerId;
      addTaskHistory(t, session.staffId, "Reassigned", `${t.title} — reassigned from ${from} to ${staffName(d, newOwnerId)}.`);
      logAudit(d, session.staffId, "Reassigned task", `${t.title} — ${residentName(d, t.residentId)}, now ${staffName(d, newOwnerId)}.`);
    });
  }

  return (
    <SectionCard title={`Carried forward — outstanding from earlier shifts (${carried.length})`} testId="incoming-carried-forward">
      {carried.length === 0 ? (
        <p className="text-muted mb-0">No outstanding tasks carried forward from earlier shifts.</p>
      ) : (
        <ul className="list-group list-group-flush">
          {carried.map((t) => {
            const shifts = carriedShiftsOf(t);
            return (
              <li key={t.id} className="list-group-item px-0" data-testid="carried-task-row" data-task-id={t.id}>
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
                  From {shiftName(db, t.originShiftId)} shift · {staffName(db, t.createdBy)} · Carried through{" "}
                  {shifts.length} shift{shifts.length > 1 ? "s" : ""} ({shifts.map((s) => shiftName(db, s)).join(", ")})
                </div>
                {completingId === t.id ? (
                  <div className="mt-2">
                    <label className="form-label small mb-1" htmlFor={`cf-note-${t.id}`}>What did you do? (optional)</label>
                    <input
                      id={`cf-note-${t.id}`}
                      data-testid="cf-done-note"
                      className="form-control form-control-sm mb-2"
                      placeholder="e.g. Offered water at 4 pm, drank half a glass"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                    <div className="d-flex gap-2">
                      <button type="button" className="btn btn-sm btn-success" data-testid="cf-done-confirm" onClick={() => confirmDone(t.id)}>
                        Confirm done
                      </button>
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { setCompletingId(null); setNote(""); }}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="d-flex gap-2 mt-2 flex-wrap align-items-center">
                    {t.status === "open" && (
                      <button type="button" className="btn btn-sm btn-primary" data-testid="cf-accept" data-task-id={t.id} onClick={() => acceptTask(t.id)}>
                        Accept
                      </button>
                    )}
                    {t.status === "in-progress" && <span className="badge text-bg-primary">Accepted</span>}
                    <button type="button" className="btn btn-sm btn-success" data-testid="cf-done" data-task-id={t.id} onClick={() => setCompletingId(t.id)}>
                      Mark done
                    </button>
                    <label className="small text-muted mb-0" htmlFor={`cf-reassign-${t.id}`}>Reassign</label>
                    <select
                      id={`cf-reassign-${t.id}`}
                      data-testid="cf-reassign"
                      data-task-id={t.id}
                      className="form-select form-select-sm w-auto"
                      value={t.ownerId}
                      onChange={(e) => reassign(t.id, e.target.value)}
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
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

/** Screen 7 — Incoming shift: review the handover, acknowledge receipt, accept assigned tasks. */
export default function Incoming({ db, update, session, go }: ScreenProps) {
  const pending = latestPendingHandover(db);
  const myOpenTasks = db.tasks.filter((t) => t.ownerId === session.staffId && t.status !== "done");

  function acknowledge() {
    if (!pending) return;
    update((d) => {
      const h = d.handovers.find((x) => x.id === pending.id);
      if (!h) return;
      h.acknowledgedBy = session.staffId;
      h.acknowledgedAt = new Date().toISOString();
      logAudit(
        d,
        session.staffId,
        "Acknowledged handover",
        `${shiftName(d, h.shiftId)} shift handover from ${staffName(d, h.outgoingStaffId)} acknowledged.`,
      );
    });
  }

  function acceptTask(taskId: string) {
    update((d) => {
      const t = d.tasks.find((x) => x.id === taskId);
      if (!t) return;
      t.status = "in-progress";
      t.acceptedAt = new Date().toISOString();
      addTaskHistory(t, session.staffId, "Accepted", `${t.title} — accepted by ${staffName(d, session.staffId)}.`);
      logAudit(d, session.staffId, "Accepted task", `${t.title} — ${residentName(d, t.residentId)}.`);
    });
  }

  if (!pending) {
    return (
      <div data-testid="incoming-screen">
        <DemoBanner />
        <h1 className="h5">Incoming shift</h1>
        <div className="alert alert-success" data-testid="incoming-none">
          No handover is waiting. The last handover has been acknowledged.
        </div>
        <CarriedForwardSection db={db} update={update} session={session} />
        {myOpenTasks.length > 0 && (
          <SectionCard title={`My tasks — ${myOpenTasks.length}`} testId="incoming-my-tasks">
            <ul className="list-group list-group-flush">
              {myOpenTasks.map((t) => (
                <li key={t.id} className="list-group-item px-0 d-flex justify-content-between align-items-center">
                  <span>
                    <strong>{residentName(db, t.residentId)}</strong> (Room {roomOf(db, t.residentId)}): {t.title}
                  </span>
                  {t.status === "open" && (
                    <button type="button" className="btn btn-sm btn-primary" data-testid="incoming-accept" data-task-id={t.id} onClick={() => acceptTask(t.id)}>
                      Accept
                    </button>
                  )}
                  {t.status === "in-progress" && <span className="badge text-bg-primary">Accepted</span>}
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
        <button
          type="button"
          data-testid="incoming-next-tasks"
          className="btn btn-success w-100 mt-2"
          onClick={() => go({ name: "tasks" })}
        >
          Next: check your tasks →
        </button>
      </div>
    );
  }

  const sections = buildSummary(db, pending.shiftId, pending.observationIds, pending.taskIds);
  const outgoing = staffName(db, pending.outgoingStaffId);

  return (
    <div data-testid="incoming-screen">
      <DemoBanner />
      <h1 className="h5">Incoming shift — review the handover</h1>
      <p className="text-muted">
        From {outgoing} · {shiftName(db, pending.shiftId)} shift · {fmtDateTime(pending.createdAt)}
      </p>

      {pending.voiceNoteId && (
        <SectionCard title="Voice note from the outgoing shift" testId="incoming-voice-note-card">
          <VoiceNotePlayer
            voiceNoteId={pending.voiceNoteId}
            seconds={pending.voiceNoteSeconds}
            testId="incoming-voice-note"
          />
          <p className="small text-muted mt-2 mb-0">Listen first — then acknowledge below.</p>
        </SectionCard>
      )}

      <div data-testid="incoming-summary">
        {sections.map((s) => (
          <SectionCard
            key={s.heading}
            title={s.heading}
            testId={s.heading.startsWith("Needs extra attention") ? "incoming-dementia-section" : undefined}
          >
            <ul className="mb-0">
              {s.lines.map((line, i) => (
                <li key={i} className={s.heading.startsWith("Needs extra attention") ? "fw-semibold" : ""}>
                  {line}
                </li>
              ))}
            </ul>
          </SectionCard>
        ))}
      </div>

      <CarriedForwardSection db={db} update={update} session={session} />

      {myOpenTasks.length > 0 && (
        <SectionCard title={`Tasks assigned to you — ${myOpenTasks.length}`} testId="incoming-my-tasks">
          <ul className="list-group list-group-flush">
            {myOpenTasks.map((t) => (
              <li key={t.id} className="list-group-item px-0 d-flex justify-content-between align-items-center">
                <span>
                  <strong>{residentName(db, t.residentId)}</strong> (Room {roomOf(db, t.residentId)}): {t.title}
                  {t.escalated && <span className="badge text-bg-danger ms-1">Escalated</span>}
                </span>
                {t.status === "open" && (
                  <button type="button" className="btn btn-sm btn-primary" data-testid="incoming-accept" data-task-id={t.id} onClick={() => acceptTask(t.id)}>
                    Accept
                  </button>
                )}
                {t.status === "in-progress" && <span className="badge text-bg-primary">Accepted</span>}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <button
        type="button"
        data-testid="incoming-acknowledge"
        className="btn btn-success btn-lg w-100"
        onClick={acknowledge}
      >
        I have read this — acknowledge receipt
      </button>
      <p className="text-muted small mt-2">
        Acknowledging records your name and the time. Nothing is lost — the full handover stays in the audit history.
      </p>
      <button type="button" className="btn btn-outline-secondary mt-2" onClick={() => go({ name: "dashboard" })}>
        Back to dashboard
      </button>
    </div>
  );
}
