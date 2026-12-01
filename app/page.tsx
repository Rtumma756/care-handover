"use client";

import { useCallback, useEffect, useState } from "react";
import type { DB, Session } from "../lib/types";
import { loadDB, resetDemo, saveDB } from "../lib/store";
import type { View } from "../components/common";
import Login from "../components/Login";
import Dashboard from "../components/Dashboard";
import ResidentProfile from "../components/ResidentProfile";
import RecordObservation from "../components/RecordObservation";
import TaskManager from "../components/TaskManager";
import Handover from "../components/Handover";
import Incoming from "../components/Incoming";
import Supervisor from "../components/Supervisor";

export default function Home() {
  const [db, setDb] = useState<DB | null>(null);
  const [view, setView] = useState<View>({ name: "dashboard" });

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
      <main className="container py-4">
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
      setDb(resetDemo());
      setView({ name: "dashboard" });
    }
  }

  if (!session) {
    return (
      <main className="container py-3" style={{ maxWidth: 640 }}>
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

  return (
    <div>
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

      <main className="container py-3" style={{ maxWidth: 720 }}>
        {view.name === "dashboard" && <Dashboard {...screenProps} />}
        {view.name === "resident" && <ResidentProfile {...screenProps} residentId={view.residentId} />}
        {view.name === "record" && <RecordObservation {...screenProps} residentId={view.residentId} />}
        {view.name === "tasks" && <TaskManager {...screenProps} />}
        {view.name === "handover" && <Handover {...screenProps} />}
        {view.name === "incoming" && <Incoming {...screenProps} />}
        {view.name === "supervisor" && isSupervisor && <Supervisor {...screenProps} />}
        {view.name === "supervisor" && !isSupervisor && (
          <p className="text-muted">The supervisor view is for supervisors only.</p>
        )}
      </main>

      <nav className="bottom-nav" data-testid="bottom-nav">
        {navItems.map((item) => (
          <button
            key={item.testId}
            type="button"
            data-testid={item.testId}
            className={view.name === item.view.name ? "active" : ""}
            onClick={() => setView(item.view)}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
