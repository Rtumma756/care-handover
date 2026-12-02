"use client";

import { useState } from "react";
import { DemoBanner, SectionCard, StepHero, shiftName, staffName, type ScreenProps } from "./common";
import { uid } from "../lib/types";
import { addTaskHistory, buildSummary, logAudit, nextShiftId, observationsForShift } from "../lib/store";
import VoiceRecorder, { type AttachedVoiceNote } from "./VoiceRecorder";
import VoiceNotePlayer from "./VoiceNotePlayer";
import { fmtVoiceSeconds } from "../lib/voice-store";

/** Screen 6 — Shift handover: consolidated observations, unresolved tasks, outgoing confirmation.
 * One handover per caregiver per shift. If notes are recorded after the handover was sent,
 * a follow-up handover carries only the new notes — the Confirm button never comes back
 * for the same notes twice. */
export default function Handover({ db, update, session, go }: ScreenProps) {
  const [confirmed, setConfirmed] = useState(false);
  // Whether the handover just sent was a follow-up, captured at send time:
  // once the update lands, latestHo below includes the handover just sent,
  // so isFollowUp flips true even for a first (full) handover.
  const [sentFollowUp, setSentFollowUp] = useState(false);
  // Voice note recorded for the handover about to be sent (not yet saved —
  // the audio blob is already in IndexedDB; this just attaches it).
  const [pendingVoice, setPendingVoice] = useState<AttachedVoiceNote | null>(null);
  const allMyObs = observationsForShift(db, session.shiftId);
  const openTasks = db.tasks.filter((t) => t.status !== "done");
  const myHandovers = db.handovers
    .filter((h) => h.shiftId === session.shiftId && h.outgoingStaffId === session.staffId)
    .slice()
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const latestHo = myHandovers[0];
  const isFollowUp = !!latestHo;
  const newObs = latestHo
    ? allMyObs.filter((o) => +new Date(o.createdAt) > +new Date(latestHo.createdAt))
    : allMyObs;
  const obsToSend = isFollowUp ? newObs : allMyObs;
  const alreadyDone = !!latestHo && newObs.length === 0;
  // Before sending, preview exactly what will go out. After it is sent, show the
  // full shift review instead of an empty follow-up preview.
  const previewObs = alreadyDone ? allMyObs : obsToSend;
  const sections = buildSummary(
    db,
    session.shiftId,
    previewObs.map((o) => o.id),
    openTasks.map((t) => t.id),
  );

  function confirmHandover() {
    const wasFollowUp = isFollowUp;
    const voice = pendingVoice;
    const nextShift = nextShiftId(session.shiftId);
    update((d) => {
      d.handovers.push({
        id: uid("ho"),
        shiftId: session.shiftId,
        outgoingStaffId: session.staffId,
        createdAt: new Date().toISOString(),
        observationIds: obsToSend.map((o) => o.id),
        taskIds: openTasks.map((t) => t.id),
        ...(voice
          ? { voiceNoteId: voice.id, voiceNoteSeconds: voice.seconds, voiceNoteMime: voice.mime }
          : {}),
      });
      // Carry-forward: every open task in this handover stays outstanding
      // for the next shift — record it on the task's history so it is
      // never silently lost, and so the supervisor can see the whole chain.
      for (const t of openTasks) {
        const task = d.tasks.find((x) => x.id === t.id);
        if (!task) continue;
        addTaskHistory(
          task,
          session.staffId,
          "Carried forward",
          `Carried forward from the ${shiftName(d, session.shiftId)} shift handover — still open for the ${shiftName(d, nextShift)} shift.`,
          nextShift,
        );
      }
      logAudit(
        d,
        session.staffId,
        isFollowUp ? "Sent follow-up handover" : "Confirmed handover",
        `${shiftName(d, session.shiftId)} shift ${isFollowUp ? "follow-up handover" : "handover"} created — ${obsToSend.length} observations, ${openTasks.length} open tasks${voice ? `, voice note ${fmtVoiceSeconds(voice.seconds)}` : ""}.`,
      );
    });
    setPendingVoice(null);
    setSentFollowUp(wasFollowUp);
    setConfirmed(true);
  }

  return (
    <div data-testid="handover-screen">
      <DemoBanner />
      <h1 className="h5">Shift handover — {shiftName(db, session.shiftId)} shift</h1>
      <StepHero step={3} title="Hand over" line="Compile the shift — the next shift reviews it." />
      <p className="text-muted small">
        Outgoing: {staffName(db, session.staffId)} · {allMyObs.length} observations this shift · {openTasks.length} open tasks
        {isFollowUp && ` · handover already sent ${latestHo ? new Date(latestHo.createdAt).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" }) : ""}`}
      </p>

      {confirmed || alreadyDone ? (
        <div className="alert alert-success" data-testid="handover-confirmed">
          <strong>
            {confirmed
              ? sentFollowUp
                ? "Follow-up handover sent."
                : "Handover sent."
              : "Handover confirmed."}
          </strong> The incoming caregiver will review it and
          acknowledge receipt on the Incoming screen.{" "}
          <button type="button" className="btn btn-sm btn-outline-success ms-1" onClick={() => go({ name: "incoming" })}>
            See it as incoming
          </button>
        </div>
      ) : null}

      <div data-testid="handover-summary">
        {sections.map((s) => (
          <SectionCard
            key={s.heading}
            title={s.heading}
            testId={s.heading.startsWith("Needs extra attention") ? "handover-dementia-section" : undefined}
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

      {/* Voice note attached to the handover just sent (or the latest one). */}
      {latestHo?.voiceNoteId && (
        <SectionCard title="Voice note for the next shift" testId="handover-voice-note-card">
          <VoiceNotePlayer
            voiceNoteId={latestHo.voiceNoteId}
            seconds={latestHo.voiceNoteSeconds}
            testId="handover-voice-note"
          />
          <p className="small text-muted mt-2 mb-0">
            From {staffName(db, latestHo.outgoingStaffId)} ·{" "}
            {new Date(latestHo.createdAt).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" })}
          </p>
        </SectionCard>
      )}

      {!confirmed && !alreadyDone && (
        <SectionCard title="Voice note — optional" testId="handover-voice-recorder-card">
          <p className="small text-muted mb-2">
            Record a quick voice note for the next shift — it goes with this handover, and they can listen before
            they acknowledge it.
          </p>
          <VoiceRecorder onNoteChange={setPendingVoice} />
        </SectionCard>
      )}

      {openTasks.length > 0 && (
        <p className="text-muted small" data-testid="handover-carry-note">
          {openTasks.length} open task{openTasks.length > 1 ? "s" : ""} will carry forward to the{" "}
          {shiftName(db, nextShiftId(session.shiftId))} shift — they stay visible until they are done.
        </p>
      )}

      {!confirmed && !alreadyDone && (
        <button
          type="button"
          data-testid="handover-confirm"
          className="btn btn-success btn-lg w-100"
          onClick={confirmHandover}
        >
          {isFollowUp
            ? `Send follow-up — ${newObs.length} new note${newObs.length > 1 ? "s" : ""} since your handover`
            : "Confirm handover — hand it to the next shift"}
        </button>
      )}
      {(confirmed || alreadyDone) && (
        <p className="text-muted small mt-2">
          Items needing extra attention are listed first, at the top, so the incoming shift sees them right away.
        </p>
      )}
    </div>
  );
}
