"use client";

import { useState } from "react";
import { DemoBanner, DementiaBadge, PriorityBadge, SectionCard, staffName, type ScreenProps } from "./common";
import { fmtDateTime, isOverdue } from "../lib/types";
import { isDementiaObs, logAudit, observationsForResident, tasksForResident } from "../lib/store";
import { priorityFlagsOf } from "../lib/store";

/** Screen 3 — Resident profile: identification, recent notes, outstanding actions, dementia care. */
export default function ResidentProfile({ db, update, session, go, residentId }: ScreenProps & { residentId: string }) {
  // Two-tap delete: first tap arms the button, second tap deletes the note.
  const [deleteArmed, setDeleteArmed] = useState<string | null>(null);

  function deleteObservation(id: string) {
    update((d) => {
      const idx = d.observations.findIndex((x) => x.id === id);
      if (idx < 0) return;
      const [removed] = d.observations.splice(idx, 1);
      const name = d.residents.find((r) => r.id === removed.residentId)?.name ?? "Unknown resident";
      logAudit(d, session.staffId, "Deleted observation", `${removed.category} note for ${name} deleted.`);
    });
    setDeleteArmed(null);
  }
  const resident = db.residents.find((r) => r.id === residentId);
  if (!resident) {
    return (
      <div>
        <p>Resident not found.</p>
        <button type="button" className="btn btn-outline-primary" onClick={() => go({ name: "dashboard" })}>
          Back to dashboard
        </button>
      </div>
    );
  }
  const obs = observationsForResident(db, resident.id);
  const tasks = tasksForResident(db, resident.id);
  const openTasks = tasks.filter((t) => t.status !== "done");

  return (
    <div data-testid="resident-profile">
      <DemoBanner />
      <button type="button" className="btn btn-sm btn-outline-secondary mb-2" onClick={() => go({ name: "dashboard" })}>
        ← All residents
      </button>
      <h1 className="h5 mb-0">
        {resident.name} <span className="text-muted">· Room {resident.room}</span>
      </h1>
      <p className="text-muted">
        {db.unit.name} · {db.facility.name}
      </p>

      {resident.dementia && (
        <div className="card border-warning mb-3" data-testid="dementia-care-card">
          <div className="card-header bg-warning-subtle fw-semibold">Dementia care — what helps</div>
          <div className="card-body">
            <p className="mb-1">
              <strong>Known triggers:</strong> {resident.dementia.triggers.join("; ")}
            </p>
            <p className="mb-1">
              <strong>What calms them:</strong> {resident.dementia.calms.join("; ")}
            </p>
            <p className="mb-1">
              <strong>Routine:</strong> {resident.dementia.routine}
            </p>
            <p className="mb-0">
              <strong>How to talk with them:</strong> {resident.dementia.communication}
            </p>
          </div>
        </div>
      )}

      <div className="d-grid gap-2 mb-3">
        <button
          type="button"
          className="btn btn-primary"
          data-testid="resident-add-observation"
          onClick={() => go({ name: "record", residentId: resident.id })}
        >
          + Add a note
        </button>
        <button
          type="button"
          className="btn btn-outline-primary"
          data-testid="resident-add-task"
          onClick={() => go({ name: "tasks" })}
        >
          Manage tasks
        </button>
      </div>

      <SectionCard title={`Outstanding tasks — ${openTasks.length}`} testId="resident-tasks">
        {openTasks.length === 0 ? (
          <p className="text-muted mb-0">Nothing outstanding for this resident.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {openTasks.map((t) => (
              <li key={t.id} className="list-group-item px-0">
                <strong>{t.title}</strong>
                {t.escalated && <span className="badge text-bg-danger ms-1">Escalated</span>}
                {isOverdue(t) && <span className="badge text-bg-danger ms-1">Overdue</span>}
                <br />
                <span className="text-muted small">
                  Owner: {staffName(db, t.ownerId)} · due {fmtDateTime(t.dueAt)} · {t.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title={`Recent notes — ${obs.length}`} testId="resident-observations">
        {obs.length === 0 ? (
          <p className="text-muted mb-0">No notes yet for this resident.</p>
        ) : (
          <ul className="list-group list-group-flush">
            {obs.map((o) => (
              <li key={o.id} className="list-group-item px-0" data-testid={`observation-row-${o.id}`}>
                <span className="badge text-bg-light">{o.category}</span>
                {isDementiaObs(o) && <DementiaBadge />}
                {priorityFlagsOf(o).length > 0 && <PriorityBadge />}
                <br />
                {o.text}
                {isDementiaObs(o) && (
                  <div className="small text-muted">
                    Dementia-related{o.dementiaFlags.length > 0 ? `: ${o.dementiaFlags.join(", ")}` : ""}
                  </div>
                )}
                {priorityFlagsOf(o).length > 0 && (
                  <div className="small text-muted">Needs attention: {priorityFlagsOf(o).join(", ")}</div>
                )}
                <div className="text-muted small">
                  {staffName(db, o.staffId)} · {fmtDateTime(o.createdAt)}
                  {o.editedAt ? ` · edited ${fmtDateTime(o.editedAt)}` : ""}
                </div>
                <div className="d-flex gap-2 mt-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    data-testid={`obs-edit-${o.id}`}
                    onClick={() => go({ name: "record", residentId: o.residentId, editObservationId: o.id })}
                  >
                    Edit
                  </button>
                  {deleteArmed === o.id ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        data-testid={`obs-delete-confirm-${o.id}`}
                        onClick={() => deleteObservation(o.id)}
                      >
                        Tap again to delete
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => setDeleteArmed(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      data-testid={`obs-delete-${o.id}`}
                      onClick={() => setDeleteArmed(o.id)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
