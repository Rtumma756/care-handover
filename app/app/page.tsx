"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DB, Session } from "../../lib/types";
import { loadDB, resetDemo, saveDB } from "../../lib/store";
import { clearAllVoiceNotes } from "../../lib/voice-store";
import type { View } from "../../components/common";
import { Stepper } from "../../components/common";
import Login from "../../components/Login";
import Dashboard from "../../components/Dashboard";
import ResidentProfile from "../../components/ResidentProfile";
import RecordObservation from "../../components/RecordObservation";
import TaskManager from "../../components/TaskManager";
import Handover from "../../components/Handover";
import Incoming from "../../components/Incoming";
import Supervisor from "../../components/Supervisor";

export default function Home() {
  const [db, setDb] = useState<DB | null>(null);
  const [view, setView] = useState<View>({ name: "dashboard" });
  // Swipe start point — declared up here with the other hooks (never after an early return).
  const pointerStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setDb(loadDB());
    // PWA: register the (passthrough) service worker when available.
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  const update = useCallback((fn: (d: DB) => void) => {
    setDb((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      fn(next);
      saveDB(next);
      return next;
    });
  }, []);

  if (!db) {
    return (
      <main id="main-content" tabIndex={-1} className="container py-4">
        <p className="text-muted">Loading Care Handover…</p>
      </main>
    );
  }

  const session: Session | null = db.session;

  function login(s: Session) {
    update((d) => {
      d.session = s;
    });
    setView({ name: "dashboard" });
  }

  function endShift() {
    update((d) => {
      d.session = null;
    });
    setView({ name: "dashboard" });
  }

  function doReset() {
    if (window.confirm("Reset the demo? All notes, tasks and handovers you added will be removed.")) {
      // The audio blobs live in IndexedDB, not localStorage — clear them too.
      clearAllVoiceNotes().catch(() => undefined);
      setDb(resetDemo());
      setView({ name: "dashboard" });
    }
  }

  if (!session) {
    return (
      <main id="main-content" tabIndex={-1} className="container py-3" style={{ maxWidth: 640 }}>
        <Login db={db} onLogin={login} />
        <p className="text-center text-muted small mt-3">
          Free demo — no account, no server, no paid service. Data stays in this browser.
        </p>
      </main>
    );
  }

  const me = db.staff.find((s) => s.id === session.staffId);
  const isSupervisor = me?.role === "supervisor";
  const navItems: Array<{ view: View; label: string; testId: string }> = [
    { view: { name: "dashboard" }, label: "Dashboard", testId: "nav-dashboard" },
    { view: { name: "record" }, label: "Record", testId: "nav-record" },
    { view: { name: "tasks" }, label: "Tasks", testId: "nav-tasks" },
    { view: { name: "handover" }, label: "Handover", testId: "nav-handover" },
    { view: { name: "incoming" }, label: "Incoming", testId: "nav-incoming" },
    ...(isSupervisor
      ? [{ view: { name: "supervisor" } as View, label: "Supervisor", testId: "nav-supervisor" }]
      : []),
  ];

  const screenProps = { db, update, session, go: setView };

  // 3-step structure: 1 Start shift (dashboard/resident), 2 Record (record/tasks),
  // 3 Hand over (handover/incoming). Supervisor is oversight — no step.
  const currentStep: 1 | 2 | 3 | null =
    view.name === "dashboard" || view.name === "resident"
      ? 1
      : view.name === "record" || view.name === "tasks"
        ? 2
        : view.name === "handover" || view.name === "incoming"
          ? 3
          : null;

  // Swipe left/right to move between the bottom-nav screens (mobile rule for
  // all apps). Pointer Events cover touch AND mouse drags — a mouse drag
  // left/right navigates just like a finger swipe. Vertical drags still
  // scroll (touch-action: pan-y on the wrapper). Drags starting on form
  // fields or the bottom nav itself are left alone.
  function onPointerDown(e: React.PointerEvent) {
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, [data-testid='bottom-nav']")) return;
    pointerStart.current = { x: e.clientX, y: e.clientY };
  }
  function onPointerMove(e: React.PointerEvent) {
    const start = pointerStart.current;
    if (!start) return;
    // Once a horizontal drag is clearly under way, drop any text selection
    // the browser started, so a mouse drag reads as a swipe, not a selection.
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      window.getSelection()?.removeAllRanges();
    }
  }
  function onPointerUp(e: React.PointerEvent) {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const order = navItems.map((i) => i.view.name);
    let idx = order.indexOf(view.name);
    if (view.name === "resident") idx = 0; // resident profile sits off the nav; treat as dashboard
    if (idx < 0) return;
    const next = dx < 0 ? navItems[idx + 1] : navItems[idx - 1];
    if (next) setView(next.view);
  }
  function onPointerCancel() {
    pointerStart.current = null;
  }

  return (
    <div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      style={{ touchAction: "pan-y" }}
    >
      <header className="bg-white border-bottom sticky-top">
        <div className="container d-flex justify-content-between align-items-center py-2" style={{ maxWidth: 720 }}>
          <div>
            <strong>Care Handover</strong>
            <span className="text-muted small d-block">
              {me?.name} · {db.shifts.find((s) => s.id === session.shiftId)?.name} shift
            </span>
          </div>
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-sm btn-outline-secondary" data-testid="reset-demo" onClick={doReset}>
              Reset demo
            </button>
            <button type="button" className="btn btn-sm btn-outline-secondary" data-testid="end-shift" onClick={endShift}>
              End shift
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="container py-3" style={{ maxWidth: 720 }}>
        <Stepper current={currentStep} go={setView} />
        {/* Keyed by view so each screen change replays the .view-enter
            fade (see globals.css); state changes inside a screen do not. */}
        <div
          key={`${view.name}-${view.name === "resident" ? view.residentId : ""}${view.name === "record" ? `${view.residentId ?? ""}:${view.editObservationId ?? ""}` : ""}`}
          className="view-enter"
        >
        {view.name === "dashboard" && <Dashboard {...screenProps} />}
        {view.name === "resident" && <ResidentProfile {...screenProps} residentId={view.residentId} />}
        {view.name === "record" && (
          <RecordObservation {...screenProps} residentId={view.residentId} editObservationId={view.editObservationId} />
        )}
        {view.name === "tasks" && <TaskManager {...screenProps} />}
        {view.name === "handover" && <Handover {...screenProps} />}
        {view.name === "incoming" && <Incoming {...screenProps} />}
        {view.name === "supervisor" && isSupervisor && <Supervisor {...screenProps} />}
        {view.name === "supervisor" && !isSupervisor && (
          <p className="text-muted">The supervisor view is for supervisors only.</p>
        )}
        </div>
      </main>

      <nav className="bottom-nav" data-testid="bottom-nav" aria-label="Primary">
        {navItems.map((item) => (
          <button
            key={item.testId}
            type="button"
            data-testid={item.testId}
            className={view.name === item.view.name ? "active" : ""}
            aria-current={view.name === item.view.name ? "page" : undefined}
            onClick={() => setView(item.view)}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
