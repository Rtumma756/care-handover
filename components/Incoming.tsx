"use client";

import { DemoBanner, SectionCard, residentName, roomOf, staffName, shiftName, type ScreenProps } from "./common";
import { fmtDateTime } from "../lib/types";
import { buildSummary, latestPendingHandover, logAudit } from "../lib/store";
import VoiceNotePlayer from "./VoiceNotePlayer";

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
