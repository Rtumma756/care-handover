"use client";

import { useState } from "react";
import { DemoBanner, SectionCard, staffName, shiftName, type ScreenProps } from "./common";
import { uid } from "../lib/types";
import { buildSummary, logAudit } from "../lib/store";

/** Screen 6 — Shift handover: consolidated observations, unresolved tasks, outgoing confirmation. */
export default function Handover({ db, update, session, go }: ScreenProps) {
  const [confirmed, setConfirmed] = useState(false);
  const myObs = db.observations.filter((o) => o.shiftId === session.shiftId);
  const openTasks = db.tasks.filter((t) => t.status !== "done");
  const sections = buildSummary(db, session.shiftId);
  const alreadyConfirmed = db.handovers.some(
    (h) => h.shiftId === session.shiftId && h.outgoingStaffId === session.staffId && !h.acknowledgedBy,
  );

  function confirmHandover() {
    update((d) => {
      d.handovers.push({
        id: uid("ho"),
        shiftId: session.shiftId,
        outgoingStaffId: session.staffId,
        createdAt: new Date().toISOString(),
        observationIds: myObs.map((o) => o.id),
        taskIds: openTasks.map((t) => t.id),
      });
      logAudit(
        d,
        session.staffId,
        "Confirmed handover",
        `${shiftName(d, session.shiftId)} shift handover created — ${myObs.length} observations, ${openTasks.length} open tasks.`,
      );
    });
    setConfirmed(true);
  }

  return (
    <div data-testid="handover-screen">
      <DemoBanner />
      <h1 className="h5">Shift handover — {shiftName(db, session.shiftId)} shift</h1>
      <p className="text-muted small">
        Outgoing: {staffName(db, session.staffId)} · {myObs.length} observations this shift · {openTasks.length} open tasks
      </p>

      {confirmed || alreadyConfirmed ? (
        <div className="alert alert-success" data-testid="handover-confirmed">
          <strong>Handover confirmed.</strong> The incoming caregiver will review it and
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

      {!confirmed && !alreadyConfirmed && (
        <button
          type="button"
          data-testid="handover-confirm"
          className="btn btn-success btn-lg w-100"
          onClick={confirmHandover}
        >
          Confirm handover — hand it to the next shift
        </button>
      )}
      {(confirmed || alreadyConfirmed) && (
        <p className="text-muted small mt-2">
          Dementia-related items are listed first, at the top, so the incoming shift sees them right away.
        </p>
      )}
    </div>
  );
}
