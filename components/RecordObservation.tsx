"use client";

import { useEffect, useRef, useState } from "react";
import { DemoBanner, DementiaBadge, StepHero, staffName, type ScreenProps } from "./common";
import { CATEGORIES, DEMENTIA_FLAGS, PRIORITY_FLAGS, uid, type Category } from "../lib/types";
import { isDementiaObs, logAudit } from "../lib/store";
import { getVoiceDiag, logVoiceEvent, type VoiceDiagEvent } from "../lib/voice-diag";
import { micBlockedMessage, needsPushToTalk } from "../lib/voice-env";

/**
 * Screen 4 — Record observation: voice or text entry, category selection,
 * dementia prompts, review and confirmation before saving.
 * Voice uses the free Web Speech API built into the browser (no key, no service).
 */

/** Minimal shape of a SpeechRecognition instance (standard or webkit-prefixed).
 * NOTE: in the real Web Speech API, `isFinal` lives on the RESULT
 * (SpeechRecognitionResult), never on the alternative — the alternative
 * carries only transcript + confidence. Reading res[0].isFinal always
 * yields undefined, so every result looked interim and final text never
 * reached the note box (Dec 2: Speak showed "Heard:" live, then nothing
 * was ever saved). */
interface SpeechRec {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: (() => void) | null;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
export default function RecordObservation({
  db,
  update,
  session,
  go,
  residentId,
  editObservationId,
}: ScreenProps & { residentId?: string; editObservationId?: string }) {
  // Edit mode: the note being changed (pre-fills the form; saving updates
  // it in place instead of adding a new note). Undefined for a new note.
  const editing = editObservationId
    ? db.observations.find((o) => o.id === editObservationId)
    : undefined;
  const [selectedResident, setSelectedResident] = useState(
    editing?.residentId ?? residentId ?? db.residents[0]?.id ?? "",
  );
  const [category, setCategory] = useState<Category>(editing?.category ?? "General");
  const [text, setText] = useState(editing?.text ?? "");
  // Mirror of the note text for the recognition handlers, which close over
  // the render they were created in — state alone is stale inside onend.
  const textRef = useRef(editing?.text ?? "");
  const [dementiaRelated, setDementiaRelated] = useState(
    editing ? isDementiaObs(editing) : false,
  );
  const [flags, setFlags] = useState<string[]>(editing?.dementiaFlags ?? []);
  /** Priority flags — fall, infection control, medication change noted. */
  const [priority, setPriority] = useState<string[]>(editing?.priorityFlags ?? []);
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [voiceSupported, setVoiceSupported] = useState<boolean | null>(null);
  /** What has been heard so far in this listening session (interim text, live). */
  const [heardSoFar, setHeardSoFar] = useState("");
  /** Hint shown while listening with no result yet (e.g. after 6s of silence). */
  const [listenHint, setListenHint] = useState("");
  /** Last Speak events from the on-device diag log, shown on screen so a
   * failed Speak leaves evidence the caregiver can read (no console). */
  const [diagEvents, setDiagEvents] = useState<VoiceDiagEvent[]>([]);
  const recRef = useRef<unknown>(null);
  // Refs the auto-restart loop reads — state alone is stale inside onend.
  const wantListeningRef = useRef(false);
  const heardAnythingRef = useRef(false);
  const restartsRef = useRef(0);
  const restartTimerRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  // iOS/Safari: start() only works from a user gesture, so sessions are
  // one utterance per tap (push-to-talk) — no timer restart. See voice-env.
  const pushToTalkRef = useRef(false);
  // Whether onstart ever fired for the current session — distinguishes "the
  // session never really started" (permission/abort) from "it ran and ended".
  const startedRef = useRef(false);
  // Whether ANY recognition event fired for the current session — the
  // watchdog uses it to spot the silent hang (WebKit bug 321436: after an
  // <audio> element plays, start() can hang with no events at all).
  const anyEventRef = useRef(false);
  const watchdogRef = useRef<number | null>(null);
  // Mic stream held only while priming permission (see primeAndRetry).
  const primerRef = useRef<MediaStream | null>(null);
  const primerTriedRef = useRef(false);
  const retryStartRef = useRef(false);
  // A permission/abort retry is in flight — the old instance's onend must
  // not tear down the new session.
  const recoveringRef = useRef(false);
  // Generation counter — events from a superseded instance are ignored.
  const genRef = useRef(0);

  useEffect(() => {
    const SR =
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    setVoiceSupported(!!SR);
    pushToTalkRef.current = needsPushToTalk();
    refreshDiag();
    return () => {
      // Stop any recognition still running when leaving the screen.
      wantListeningRef.current = false;
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      if (silenceTimerRef.current !== null) window.clearTimeout(silenceTimerRef.current);
      if (watchdogRef.current !== null) window.clearTimeout(watchdogRef.current);
      primerRef.current?.getTracks().forEach((t) => t.stop());
      primerRef.current = null;
      try {
        (recRef.current as { stop?: () => void } | null)?.stop?.();
      } catch {
        // already stopped
      }
    };
  }, []);

  /** Re-read the last Speak events from the on-device diag log into the
   * on-screen status list. Diagnostics must never break the feature. */
  function refreshDiag() {
    try {
      setDiagEvents(getVoiceDiag().filter((e) => e.area === "speak").slice(-6));
    } catch {
      // ignore
    }
  }

  /** Short name of the most recent Speak diag event, for the plain-language
   * note shown when a session ends with nothing captured. */
  function lastSpeakReason(): string {
    try {
      const evs = getVoiceDiag().filter((e) => e.area === "speak");
      const last = evs[evs.length - 1];
      return last ? `${last.kind}${last.detail ? `: ${last.detail}` : ""}` : "no events";
    } catch {
      return "no events";
    }
  }

  function clearListenTimers() {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }

  function stopPrimer() {
    primerRef.current?.getTracks().forEach((t) => t.stop());
    primerRef.current = null;
  }

  function stopListening(message?: string) {
    wantListeningRef.current = false;
    recoveringRef.current = false;
    clearListenTimers();
    stopPrimer();
    try {
      (recRef.current as { stop?: () => void } | null)?.stop?.();
    } catch {
      // already stopped
    }
    setListening(false);
    setListenHint("");
    setHeardSoFar("");
    logVoiceEvent("speak", "stop", message ?? (heardAnythingRef.current ? "heard something" : "heard nothing"));
    if (message) setVoiceNote(message);
    refreshDiag();
  }

  /** Push-to-talk path (iOS/Safari): a session ended. No timer restart —
   * Safari refuses start() outside a gesture — so return to idle with the
   * text kept and one tap away from continuing. */
  function endSessionToIdle() {
    wantListeningRef.current = false;
    recoveringRef.current = false;
    clearListenTimers();
    stopPrimer();
    setListening(false);
    setListenHint("");
    setHeardSoFar("");
    // Read the reason BEFORE logging session-end, so the note names the
    // recognition event that ended the session (e.g. "onend: never-started"),
    // not the app's own bookkeeping entry.
    const reason = lastSpeakReason();
    logVoiceEvent("speak", "session-end", heardAnythingRef.current ? "heard something" : "heard nothing");
    setVoiceNote(
      textRef.current.trim()
        ? "Tap the mic to add more to the note."
        : `Didn't hear anything — tap the mic to try again. (Voice status: ${reason})`,
    );
    refreshDiag();
  }

  /**
   * Mic primer (iOS): SpeechRecognition's permission is separate from the
   * microphone permission, and start() can fail — or abort the moment the
   * user grants permission (iOS 18) — unless the mic was primed with
   * getUserMedia first, from the same tap. Ask for the mic, then retry
   * recognition once. If the mic itself is blocked, that is the real
   * answer, and the message says how to fix it on the device in hand.
   */
  async function primeAndRetry() {
    if (primerTriedRef.current) {
      stopListening("Voice couldn't start here — type the note instead.");
      return;
    }
    primerTriedRef.current = true;
    logVoiceEvent("speak", "primer:gum-request");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const err = e as { name?: string; message?: string };
      logVoiceEvent("speak", `primer:gum-error:${err?.name ?? "unknown"}`, err?.message ?? "");
      if (err?.name === "NotAllowedError" || err?.name === "SecurityError") {
        stopListening(micBlockedMessage());
      } else {
        stopListening("Couldn't start the microphone — try again.");
      }
      return;
    }
    primerRef.current = stream;
    logVoiceEvent("speak", "primer:gum-ok");
    recoveringRef.current = true;
    startRecognition();
    // Permission is granted now; recognition has its own access — release
    // the primer stream right away so it never holds the mic open.
    stopPrimer();
  }

  function startRecognition() {
    const gen = ++genRef.current;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceNote("Voice isn't available in this browser — type the note instead.");
      setListening(false);
      logVoiceEvent("speak", "unsupported");
      return;
    }
    const pushToTalk = pushToTalkRef.current;
    const rec = new Ctor();
    rec.lang = "en-CA";
    rec.interimResults = true;
    // iOS Safari ignores `continuous` and ends the session after the first
    // short pause; on push-to-talk that is the design (one tap = one
    // utterance), on desktop continuous + the restart loop keeps listening.
    rec.continuous = !pushToTalk;
    const stale = () => gen !== genRef.current;
    const markEvent = () => {
      anyEventRef.current = true;
      if (watchdogRef.current !== null) {
        window.clearTimeout(watchdogRef.current);
        watchdogRef.current = null;
      }
    };
    rec.onstart = () => {
      if (stale()) return;
      markEvent();
      startedRef.current = true;
      // A retry landed — the old instance's onend must no longer be held off.
      recoveringRef.current = false;
      logVoiceEvent("speak", "onstart", pushToTalk ? "push-to-talk" : "continuous");
    };
    rec.onresult = (e) => {
      if (stale()) return;
      markEvent();
      recoveringRef.current = false;
      heardAnythingRef.current = true;
      setListenHint("");
      if (silenceTimerRef.current !== null) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      let interim = "";
      let finalText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res[0]) continue;
        // isFinal is on the RESULT, not the alternative (see the interface
        // note above) — res[0].isFinal is always undefined in a real browser.
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (interim.trim()) setHeardSoFar(interim.trim());
      if (finalText.trim()) {
        setHeardSoFar("");
        logVoiceEvent("speak", "onresult:final", `${finalText.trim().length} chars`);
        setText((prev) => {
          const next = prev ? `${prev} ${finalText.trim()}` : finalText.trim();
          textRef.current = next;
          return next;
        });
      }
    };
    rec.onerror = (e) => {
      if (stale()) return;
      markEvent();
      logVoiceEvent("speak", `onerror:${e.error}`);
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        // A restart refusal looks identical to a blocked mic — it is not
        // one. Only the first attempt from the tap may prime the mic; a
        // refusal after that really is a blocked mic.
        if (!startedRef.current && !primerTriedRef.current) {
          recoveringRef.current = true;
          void primeAndRetry();
        } else {
          stopListening(micBlockedMessage());
        }
      } else if (e.error === "network") {
        stopListening("Speech needs a connection — check Wi-Fi or data and try again.");
      } else if (e.error === "no-speech") {
        // iOS ends a session on silence with no-speech. On push-to-talk the
        // session ends anyway; on desktop the restart loop keeps listening.
        setListenHint("Didn't hear anything yet — keep talking.");
      } else if (e.error === "aborted") {
        // iOS 18 fires "aborted" the moment the user grants permission —
        // the session never started. Retry once from the same tap's window;
        // after that, re-arm with one tap instead of dead-ending.
        if (!startedRef.current && !retryStartRef.current) {
          retryStartRef.current = true;
          recoveringRef.current = true;
          restartTimerRef.current = window.setTimeout(() => {
            if (wantListeningRef.current) startRecognition();
          }, 300);
        } else if (pushToTalk) {
          endSessionToIdle();
        } else {
          stopListening("Voice stopped — tap the mic to listen again.");
        }
      } else {
        setListenHint(`Voice paused (${e.error}) — still listening.`);
      }
    };
    rec.onend = () => {
      if (stale()) return;
      markEvent();
      logVoiceEvent("speak", "onend", recoveringRef.current ? "recovering" : startedRef.current ? "started" : "never-started");
      // A retry is in flight — the new session owns the state now.
      if (recoveringRef.current) return;
      if (!wantListeningRef.current) {
        setListening(false);
        return;
      }
      if (pushToTalk) {
        // Safari refuses start() outside a user gesture, so there is no
        // timer restart here by design — one tap, one utterance, text kept.
        endSessionToIdle();
        return;
      }
      // Desktop Chrome: keep listening across pauses with the restart loop.
      if (restartsRef.current >= 20) {
        stopListening("Voice stopped after several tries — tap the mic to listen again.");
        return;
      }
      restartsRef.current += 1;
      restartTimerRef.current = window.setTimeout(() => {
        if (wantListeningRef.current) {
          try {
            startRecognition();
          } catch {
            stopListening("Voice couldn't restart — tap the mic to listen again.");
          }
        }
      }, 200);
    };
    recRef.current = rec;
    anyEventRef.current = false;
    try {
      rec.start();
      logVoiceEvent("speak", "start", pushToTalk ? "push-to-talk" : "continuous");
    } catch (err) {
      // start() throws synchronously when Safari refuses it outside a
      // gesture, or when called twice in quick succession. Prime the mic
      // once; after that, say so plainly instead of looping.
      logVoiceEvent("speak", "start-throw", (err as { name?: string })?.name ?? "");
      if (!primerTriedRef.current) {
        recoveringRef.current = true;
        void primeAndRetry();
        return;
      }
      stopListening("Voice couldn't start here — type the note instead.");
      return;
    }
    // Watchdog: WebKit bug 321436 — after an <audio> element plays, a later
    // start() can hang with NO events at all (no onresult/onerror/onend),
    // so the UI would show "Listening…" forever. 15s gives a permission
    // prompt time to be answered; a real hang never fires anything.
    watchdogRef.current = window.setTimeout(() => {
      if (gen !== genRef.current || anyEventRef.current) return;
      logVoiceEvent("speak", "watchdog:stuck");
      stopListening("Voice seems stuck — tap the mic to try again.");
    }, 15000);
  }

  function toggleListening() {
    if (listening) {
      // Tapped Stop: if nothing was heard at all, say so plainly.
      const heard = heardAnythingRef.current;
      stopListening(heard ? undefined : "Didn't hear anything — try again, speaking a little closer to the phone.");
      return;
    }
    // Diagnosis (Dec 1, from WebKit bug 321436 + field reports): the 53dd23d
    // fix added continuous mode + a timer restart loop, but Safari only
    // allows recognition.start() from a user gesture — a restart from a
    // timer is refused (not-allowed), so on iOS the first session still
    // ended after the first pause, the restart was refused, and the code
    // then wrongly reported "Microphone is blocked". Two more iOS traps:
    // start() can fail or abort right after the user grants permission
    // unless the mic was primed with getUserMedia first, and after any
    // <audio> playback a later start() can hang with no events at all.
    // The fix: on iOS/Safari, push-to-talk (one tap = one utterance, text
    // accumulates, tap again to add more); prime the mic from the tap when
    // start fails; retry once on the grant-abort; a 15s watchdog catches
    // the silent hang; and a restart refusal is never reported as a
    // blocked mic. Desktop Chrome keeps continuous + restart.
    wantListeningRef.current = true;
    heardAnythingRef.current = false;
    restartsRef.current = 0;
    startedRef.current = false;
    primerTriedRef.current = false;
    retryStartRef.current = false;
    recoveringRef.current = false;
    setHeardSoFar("");
    setListenHint("");
    setVoiceNote("");
    setListening(true);
    startRecognition();
    // If nothing comes back after 6 seconds, say so — the caregiver should
    // not have to guess whether the mic is hearing them.
    silenceTimerRef.current = window.setTimeout(() => {
      if (wantListeningRef.current && !heardAnythingRef.current) {
        setListenHint("Still listening — speak now, a little louder or closer to the phone.");
      }
    }, 6000);
  }

  const resident = db.residents.find((r) => r.id === selectedResident);

  function toggleFlag(flag: string) {
    setFlags((prev) => (prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]));
  }

  function togglePriority(flag: string) {
    setPriority((prev) => (prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]));
  }

  function save() {
    const note = text.trim();
    if (!note || !resident) return;
    const chosenFlags = dementiaRelated ? flags : [];
    // Edit mode: update the existing note in place (keeps its id, so any
    // handover that already carries it still points at it) and stamp it.
    if (editing) {
      update((d) => {
        const o = d.observations.find((x) => x.id === editing.id);
        if (!o) return;
        o.residentId = resident.id;
        o.category = category;
        o.text = note;
        o.dementiaRelated = dementiaRelated;
        o.dementiaFlags = chosenFlags;
        o.priorityFlags = priority;
        o.editedAt = new Date().toISOString();
        logAudit(
          d,
          session.staffId,
          "Edited observation",
          `${category} note for ${resident.name} (Room ${resident.room}) updated.`,
        );
      });
      go({ name: "resident", residentId: resident.id });
      return;
    }
    update((d) => {
      d.observations.push({
        id: uid("obs"),
        residentId: resident.id,
        staffId: session.staffId,
        category,
        text: note,
        dementiaRelated,
        dementiaFlags: chosenFlags,
        priorityFlags: priority,
        createdAt: new Date().toISOString(),
        shiftId: session.shiftId,
      });
      logAudit(
        d,
        session.staffId,
        "Recorded observation",
        `${category} note for ${resident.name} (Room ${resident.room})${chosenFlags.length ? " — dementia-related." : "."}`,
      );
    });
    go({ name: "resident", residentId: resident.id });
  }

  return (
    <div data-testid="record-observation">
      <DemoBanner />
      <h1 className="h5">{editing ? "Edit note" : "Record an observation"}</h1>
      <StepHero step={2} title="Record" line="Notes and tasks as the shift goes." />
      <p className="text-muted small">Demo only — do not enter real resident information.</p>

      {step === "edit" ? (
        <>
          <div className="mb-3">
            <label className="form-label" htmlFor="obs-resident">Resident</label>
            <select
              id="obs-resident"
              data-testid="obs-resident"
              className="form-select"
              value={selectedResident}
              onChange={(e) => setSelectedResident(e.target.value)}
            >
              {db.residents.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} — Room {r.room}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-3">
            <label className="form-label">Category</label>
            <div className="d-flex flex-wrap gap-2" data-testid="obs-category-list">
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  data-testid={`obs-category-${c}`}
                  onClick={() => setCategory(c)}
                  className={`btn btn-sm ${category === c ? "btn-primary" : "btn-outline-primary"}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3">
            <label className="form-label" htmlFor="obs-text">What did you see?</label>
            <textarea
              id="obs-text"
              data-testid="obs-text"
              className="form-control"
              rows={4}
              placeholder="Type the note here, or tap the mic and speak."
              value={text}
              onChange={(e) => {
                textRef.current = e.target.value;
                setText(e.target.value);
              }}
            />
            <div className="d-flex gap-2 mt-2 align-items-center flex-wrap">
              <button
                type="button"
                data-testid="obs-mic"
                className={`btn ${listening ? "btn-danger" : "btn-outline-secondary"}`}
                onClick={toggleListening}
              >
                {listening ? "■ Stop listening" : "🎙️ Speak instead"}
              </button>
              {voiceSupported === false && (
                <span className="small text-muted" data-testid="obs-voice-unsupported">
                  Voice isn't available in this browser — type the note instead.
                </span>
              )}
              {listening && (
                <span className="small text-danger d-flex align-items-center gap-1" data-testid="obs-listening">
                  <span className="rec-dot" aria-hidden="true" /> Listening… speak now.
                </span>
              )}
            </div>
            {listening && heardSoFar && (
              <p className="small text-primary mt-1 mb-0" data-testid="obs-heard-so-far">
                Heard: {heardSoFar}
              </p>
            )}
            {listening && listenHint && (
              <p className="small text-muted mt-1 mb-0" data-testid="obs-listen-hint">
                {listenHint}
              </p>
            )}
            {voiceNote && (
              <p className="small text-muted mt-1" data-testid="obs-voice-note">
                {voiceNote}
              </p>
            )}
            <details className="small mt-1" data-testid="obs-voice-diag" onToggle={refreshDiag}>
              <summary className="text-muted">Voice status — what Speak heard</summary>
              {diagEvents.length === 0 ? (
                <p className="text-muted mb-0 mt-1">No Speak attempts yet on this device.</p>
              ) : (
                <ul className="text-muted mb-0 mt-1 ps-3">
                  {diagEvents.map((e, i) => (
                    <li key={`${e.t}-${i}`}>
                      {new Date(e.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })} ·{" "}
                      {e.kind}
                      {e.detail ? ` — ${e.detail}` : ""}
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-muted mb-0">
                If Speak hears nothing, this list shows why — share it when reporting a problem.
              </p>
            </details>
            <p className="small text-muted mt-1 mb-0" data-testid="obs-speak-privacy">
              Speak uses your browser's built-in speech recognition — in Chrome, audio is sent to
              Google to transcribe it. Voice-note recordings stay on this device.
            </p>
          </div>

          <div className="form-check mb-2">
            <input
              className="form-check-input"
              type="checkbox"
              id="obs-dementia-toggle"
              data-testid="obs-dementia-toggle"
              checked={dementiaRelated}
              onChange={(e) => {
                setDementiaRelated(e.target.checked);
                if (!e.target.checked) setFlags([]);
              }}
            />
            <label className="form-check-label" htmlFor="obs-dementia-toggle">
              Dementia-related <span className="text-muted">(wandering, confusion, agitation…)</span>
            </label>
          </div>

          {dementiaRelated && (
            <div className="card border-warning mb-3" data-testid="obs-dementia-flags">
              <div className="card-body py-2">
                <p className="small fw-semibold mb-2">What happened? Tap all that apply:</p>
                <div className="d-flex flex-wrap gap-2">
                  {DEMENTIA_FLAGS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      data-testid={`obs-dementia-flag-${f}`}
                      onClick={() => toggleFlag(f)}
                      className={`btn btn-sm ${flags.includes(f) ? "btn-warning" : "btn-outline-warning"}`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                {resident?.dementia && (
                  <p className="small text-muted mt-2 mb-0">
                    Reminder for {resident.name}: triggers — {resident.dementia.triggers.join("; ")}. Calms —{" "}
                    {resident.dementia.calms.join("; ")}.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="mb-3" data-testid="obs-priority-flags">
            <p className="form-label mb-1">
              Needs extra attention? <span className="text-muted">(tap all that apply)</span>
            </p>
            <div className="d-flex flex-wrap gap-2">
              {PRIORITY_FLAGS.map((f) => (
                <button
                  key={f}
                  type="button"
                  data-testid={`obs-priority-flag-${f}`}
                  onClick={() => togglePriority(f)}
                  className={`btn btn-sm ${priority.includes(f) ? "btn-danger" : "btn-outline-danger"}`}
                >
                  {f}
                </button>
              ))}
            </div>
            <p className="small text-muted mt-1 mb-0">
              Falls and infection control stand out in the handover, like dementia-related notes.
              "Medication change noted" is a flag only — this app does not manage medication.
            </p>
          </div>

          <button
            type="button"
            data-testid="obs-review"
            className="btn btn-primary w-100"
            disabled={!text.trim()}
            onClick={() => setStep("review")}
          >
            Review note
          </button>
        </>
      ) : (
        <div data-testid="obs-review-card">
          <div className="card mb-3">
            <div className="card-header fw-semibold">
              {editing ? "Check before you save changes" : "Check before you save"}
            </div>
            <div className="card-body">
              <p className="mb-1">
                <strong>Resident:</strong> {resident?.name} (Room {resident?.room})
              </p>
              <p className="mb-1">
                <strong>Category:</strong> {category}
                {dementiaRelated && <DementiaBadge />}
              </p>
              {dementiaRelated && (
                <p className="mb-1">
                  <strong>Dementia-related:</strong> Yes
                  {flags.length > 0 ? ` — ${flags.join(", ")}` : ""}
                </p>
              )}
              {priority.length > 0 && (
                <p className="mb-1">
                  <strong>Needs attention:</strong> {priority.join(", ")}
                </p>
              )}
              <p className="mb-1">
                <strong>Note:</strong> {text}
              </p>
              <p className="mb-0 text-muted small">
                Recorded by {staffName(db, session.staffId)} · {db.shifts.find((s) => s.id === session.shiftId)?.name} shift
              </p>
            </div>
          </div>
          <div className="d-grid gap-2">
            <button type="button" data-testid="obs-confirm" className="btn btn-success" onClick={save}>
              {editing ? "Save changes" : "Save note"}
            </button>
            <button type="button" className="btn btn-outline-secondary" onClick={() => setStep("edit")}>
              Back — change it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
