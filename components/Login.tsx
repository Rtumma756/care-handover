"use client";

import { useState } from "react";
import type { DB, Session } from "../lib/types";
import { DemoBanner } from "./common";

/** Screen 1 — Staff login: identity, role, unit, shift selection. Demo sign-in only. */
export default function Login(props: {
  db: DB;
  onLogin: (session: Session) => void;
}) {
  const { db, onLogin } = props;
  const [staffId, setStaffId] = useState("");
  const [shiftId, setShiftId] = useState("");

  const caregivers = db.staff.filter((s) => s.role === "caregiver");
  const supervisors = db.staff.filter((s) => s.role === "supervisor");
  const selected = db.staff.find((s) => s.id === staffId);

  return (
    <div data-testid="login-screen">
      <DemoBanner />
      <div className="card mb-3">
        <div className="card-body">
          <h1 className="h4 mb-1">Care Handover</h1>
          <p className="text-muted mb-0">
            {db.facility.name} · {db.unit.name}
          </p>
          <p className="text-muted small mb-0">
            Demo sign-in — synthetic data only. In production, staff would sign in
            with a real account.
          </p>
        </div>
      </div>

      <h2 className="h6">Who are you?</h2>
      <div className="mb-3" data-testid="login-staff-list">
        <p className="text-muted small mb-1">Caregivers</p>
        <div className="list-group mb-2">
          {caregivers.map((s) => (
            <button
              key={s.id}
              type="button"
              data-testid={`login-staff-${s.id}`}
              onClick={() => setStaffId(s.id)}
              className={`list-group-item list-group-item-action d-flex justify-content-between ${staffId === s.id ? "active" : ""}`}
            >
              <span>{s.name}</span>
              <span className="small">Caregiver</span>
            </button>
          ))}
        </div>
        <p className="text-muted small mb-1">Supervisors</p>
        <div className="list-group">
          {supervisors.map((s) => (
            <button
              key={s.id}
              type="button"
              data-testid={`login-staff-${s.id}`}
              onClick={() => setStaffId(s.id)}
              className={`list-group-item list-group-item-action d-flex justify-content-between ${staffId === s.id ? "active" : ""}`}
            >
              <span>{s.name}</span>
              <span className="small">Supervisor</span>
            </button>
          ))}
        </div>
      </div>

      <h2 className="h6">Which shift?</h2>
      <div className="btn-group w-100 mb-3" role="group" data-testid="login-shift-list">
        {db.shifts.map((sh) => (
          <button
            key={sh.id}
            type="button"
            data-testid={`login-shift-${sh.id}`}
            onClick={() => setShiftId(sh.id)}
            className={`btn ${shiftId === sh.id ? "btn-primary" : "btn-outline-primary"}`}
          >
            {sh.name}
            <span className="d-block small">{sh.hours}</span>
          </button>
        ))}
      </div>

      <p className="small text-muted">
        Unit: <strong>{db.unit.name}</strong> (one unit in this pilot).
      </p>

      <button
        type="button"
        data-testid="login-start"
        className="btn btn-success btn-lg w-100"
        disabled={!selected || !shiftId}
        onClick={() =>
          onLogin({ staffId: staffId, shiftId, startedAt: new Date().toISOString() })
        }
      >
        Start shift
      </button>
      {!selected && <p className="text-muted small mt-2">Pick your name first.</p>}
      {selected && !shiftId && <p className="text-muted small mt-2">Pick your shift.</p>}
    </div>
  );
}
