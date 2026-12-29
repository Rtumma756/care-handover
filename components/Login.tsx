"use client";

import { useState } from "react";
import type { DB, Session } from "../lib/types";
import { fmtTime } from "../lib/types";
import { DemoBanner } from "./common";

/**
 * Screen 1 — Start shift, as step 1 of a simple 3-step flow:
 *   1 · Start shift — pick your name and shift (this screen).
 *   2 · Record — notes and tasks as the shift goes.
 *   3 · Hand over — compile the handover; the next shift reviews, acknowledges
 *       and accepts tasks.
 * Same pattern as JusTalk: each step is a big tappable card with its own photo,
 * a looping silent demo on top shows how a shift flows. Demo sign-in only.
 */
function StepCard(props: {
  n: 1 | 2 | 3;
  img: string;
  title: string;
  sub: string;
  open: boolean;
  delay: string;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  const { n, img, title, sub, open, delay, onOpen, children } = props;
  return (
    <section
      data-testid={`step-${n}`}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      aria-label={`Step ${n}: ${title}`}
      className={`step-card step-enter mb-3 ${open ? "open" : ""}`}
      style={{ backgroundImage: `url(${img})`, animationDelay: delay }}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="step-scrim" />
      <div className="step-body p-3">
        <div className="d-flex align-items-start justify-content-between">
          <div>
            <span className="step-num">{n}</span>
            <h2 className="h5 mb-0 mt-2 fw-bold">{title}</h2>
            <div className="small step-sub">{sub}</div>
          </div>
          <span className={`step-chevron ${open ? "rot" : ""}`} aria-hidden="true">
            ▾
          </span>
        </div>
        {open && (
          <div data-testid={`step-${n}-detail`} className="mt-3" onClick={(e) => e.stopPropagation()}>
            {children}
          </div>
        )}
      </div>
    </section>
  );
}

export default function Login(props: {
  db: DB;
  onLogin: (session: Session) => void;
}) {
  const { db, onLogin } = props;
  const [staffId, setStaffId] = useState("");
  const [shiftId, setShiftId] = useState("");
  const [openStep, setOpenStep] = useState<1 | 2 | 3>(1);

  const caregivers = db.staff.filter((s) => s.role === "caregiver");
  const supervisors = db.staff.filter((s) => s.role === "supervisor");
  const selected = db.staff.find((s) => s.id === staffId);
  // Demo-strip figures are computed from the live seed data, never
  // hard-coded showcase numbers (benchmark): the counts below must stay
  // true to the data the app actually holds.
  const openTasks = db.tasks.filter((t) => t.status !== "done").length;
  const latestHandover = db.handovers
    .slice()
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];
  const waterTask = db.tasks.find((t) => t.title.startsWith("Offer water every hour"));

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

      {/* Looping silent demo: how one shift flows. */}
      <div className="card mb-3" data-testid="how-it-works-demo">
        <div className="card-body py-2">
          <p className="small fw-semibold mb-1">How a shift flows</p>
          <div className="demo-stage">
            <div className="demo-exchange">
              <div className="demo-row">
                <span className="demo-avatar demo-avatar-sam">S</span>
                <div className="demo-bubble">Sam Sample starts the Day shift — 7:00 am, Unit A.</div>
              </div>
              <div className="demo-row demo-row-end">
                <span className="demo-tag">{db.residents.length} residents</span>
                <div className="demo-bubble demo-bubble-blue">{openTasks} open tasks waiting</div>
              </div>
            </div>
            <div className="demo-exchange demo-exchange-2">
              <div className="demo-row">
                <span className="demo-avatar demo-avatar-sam">S</span>
                <div className="demo-bubble">Ada Sample — ate half her lunch, drank a full glass of water.</div>
              </div>
              <div className="demo-mid">
                <span className="demo-dot" />
                <span className="demo-dot" />
                <span className="demo-dot" />
                <span className="demo-mid-text">task added…</span>
              </div>
              <div className="demo-row demo-row-end">
                <div className="demo-bubble demo-bubble-blue">Offer water every hour — due {waterTask ? fmtTime(waterTask.dueAt) : "2:00 pm"}</div>
              </div>
            </div>
            <div className="demo-exchange demo-exchange-3">
              <div className="demo-row">
                <span className="demo-avatar demo-avatar-sam">S</span>
                <div className="demo-bubble">
                  Handover sent — {latestHandover ? `${latestHandover.observationIds.length} notes, ${latestHandover.taskIds.length} open tasks` : "notes and open tasks"}. ✓
                </div>
              </div>
              <div className="demo-row demo-row-end">
                <span className="demo-avatar demo-avatar-alex">A</span>
                <div className="demo-bubble demo-bubble-blue">Alex Test reviews it on the Incoming screen</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Step 1 — Start shift (the sign-in itself). */}
      <StepCard
        n={1}
        img="/steps/step1.jpg"
        title="Start shift"
        sub="Pick your name and your shift."
        open={openStep === 1}
        delay="0.05s"
        onOpen={() => setOpenStep(1)}
      >
        <h3 className="h6" style={{ color: "#fff" }}>Who are you?</h3>
        <div className="mb-3" data-testid="login-staff-list">
          <p className="small mb-1" style={{ color: "rgba(255,255,255,0.85)" }}>Caregivers</p>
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
          <p className="small mb-1" style={{ color: "rgba(255,255,255,0.85)" }}>Supervisors</p>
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

        <h3 className="h6" style={{ color: "#fff" }}>Which shift?</h3>
        <div className="btn-group w-100 mb-3" role="group" data-testid="login-shift-list">
          {db.shifts.map((sh) => (
            <button
              key={sh.id}
              type="button"
              data-testid={`login-shift-${sh.id}`}
              onClick={() => setShiftId(sh.id)}
              className={`btn ${shiftId === sh.id ? "btn-success" : "btn-outline-light"}`}
            >
              {sh.name}
              <span className="d-block small">{sh.hours}</span>
            </button>
          ))}
        </div>

        <p className="small" style={{ color: "rgba(255,255,255,0.85)" }}>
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
        {!selected && <p className="small mt-2" style={{ color: "rgba(255,255,255,0.85)" }}>Pick your name first.</p>}
        {selected && !shiftId && <p className="small mt-2" style={{ color: "rgba(255,255,255,0.85)" }}>Pick your shift.</p>}
      </StepCard>

      {/* Step 2 — Record. */}
      <StepCard
        n={2}
        img="/steps/step2.jpg"
        title="Record"
        sub="Notes and tasks as the shift goes."
        open={openStep === 2}
        delay="0.15s"
        onOpen={() => setOpenStep(2)}
      >
        <div className="step-sample p-2 mb-2">
          <span className="badge text-bg-light">Nutrition</span>{" "}
          <strong>Ada Sample</strong> — ate half her lunch, drank a full glass of water.
          <div className="small text-muted mt-1">Sam Sample · 12:40 pm</div>
        </div>
        <p className="mb-2" style={{ color: "rgba(255,255,255,0.92)" }}>
          Type a note or speak it, pick a category, flag anything dementia-related
          or needing extra attention. Tasks get an owner and a due time.
        </p>
        <button type="button" className="btn btn-light w-100" onClick={() => setOpenStep(1)}>
          Start your shift first →
        </button>
      </StepCard>

      {/* Step 3 — Hand over. */}
      <StepCard
        n={3}
        img="/steps/step3.jpg"
        title="Hand over"
        sub="The next shift reviews and acknowledges."
        open={openStep === 3}
        delay="0.25s"
        onOpen={() => setOpenStep(3)}
      >
        <div className="step-sample p-2 mb-2">
          <strong>Needs extra attention</strong>
          <div className="small">Frank Trial (Room 106): restless after 5 pm, settled after a walk.</div>
          <div className="small text-muted mt-1">Open tasks — 2 · Urgent items first, always.</div>
        </div>
        <p className="mb-2" style={{ color: "rgba(255,255,255,0.92)" }}>
          One tap compiles the shift. The incoming caregiver reviews it, acknowledges
          receipt, and accepts their tasks.
        </p>
        <button type="button" className="btn btn-light w-100" onClick={() => setOpenStep(1)}>
          Start your shift first →
        </button>
      </StepCard>
    </div>
  );
}
