"use client";

import { useEffect, useRef, useState } from "react";
import { DemoBanner, DementiaBadge, StepHero, staffName, type ScreenProps } from "./common";
import { CATEGORIES, DEMENTIA_FLAGS, uid, type Category } from "../lib/types";
import { logAudit } from "../lib/store";

/**
 * Screen 4 — Record observation: voice or text entry, category selection,
 * dementia prompts, review and confirmation before saving.
 * Voice uses the free Web Speech API built into the browser (no key, no service).
 */

/** Minimal shape of a SpeechRecognition instance (standard or webkit-prefixed). */
interface SpeechRec {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string; isFinal: boolean }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
export default function RecordObservation({ db, update, session, go, residentId }: ScreenProps & { residentId?: string }) {
  const [selectedResident, setSelectedResident] = useState(residentId ?? db.residents[0]?.id ?? "");
  const [category, setCategory] = useState<Category>("General");
  const [text, setText] = useState("");
  const [dementiaRelated, setDementiaRelated] = useState(false);
  const [flags, setFlags] = useState<string[]>([]);
  const [step, setStep] = useState<"edit" | "review">("edit");
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [voiceSupported, setVoiceSupported] = useState<boolean | null>(null);
  /** What has been heard so far in this listening session (interim text, live). */
  const [heardSoFar, setHeardSoFar] = useState("");
  /** Hint shown while listening with no result yet (e.g. after 6s of silence). */
  const [listenHint, setListenHint] = useState("");
  const recRef = useRef<unknown>(null);
  // Refs the auto-restart loop reads — state alone is stale inside onend.
  const wantListeningRef = useRef(false);
  const heardAnythingRef = useRef(false);
  const restartsRef = useRef(0);
  const restartTimerRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const SR =
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    setVoiceSupported(!!SR);
    return () => {
      // Stop any recognition still running when leaving the screen.
      wantListeningRef.current = false;
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      if (silenceTimerRef.current !== null) window.clearTimeout(silenceTimerRef.current);
      try {
        (recRef.current as { stop?: () => void } | null)?.stop?.();
      } catch {
        // already stopped
      }
    };
  }, []);

  function clearListenTimers() {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }

  function stopListening(message?: string) {
    wantListeningRef.current = false;
    clearListenTimers();
    try {
      (recRef.current as { stop?: () => void } | null)?.stop?.();
    } catch {
      // already stopped
    }
    setListening(false);
    setListenHint("");
    if (message) setVoiceNote(message);
  }

  function startRecognition() {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRec;
      webkitSpeechRecognition?: new () => SpeechRec;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceNote("Voice isn't available in this browser — type the note instead.");
      setListening(false);
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-CA";
    rec.interimResults = true;
    // Continuous mode + the restart loop below: iOS Safari ignores
    // `continuous` and ends recognition after the first short pause, so a
    // single session is not enough — see the diagnosis in toggleListening.
    rec.continuous = true;
    rec.onresult = (e) => {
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
        if (res[0].isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      if (interim.trim()) setHeardSoFar(interim.trim());
      if (finalText.trim()) {
        setHeardSoFar("");
        setText((prev) => (prev ? `${prev} ${finalText.trim()}` : finalText.trim()));
      }
    };
    rec.onerror = (e) => {
      // Errors that mean "stop for good" vs "keep trying".
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        stopListening(
          "Microphone is blocked — allow it in this browser's site settings, then tap the mic to try again.",
        );
      } else if (e.error === "network") {
        stopListening("Speech needs a connection — check Wi-Fi or data and try again.");
      } else if (e.error === "no-speech") {
        // iOS ends a session on silence with no-speech. The restart loop
        // below keeps listening; just tell the caregiver nothing came through.
        setListenHint("Didn't hear anything yet — keep talking.");
      } else if (e.error === "aborted") {
        // Expected when we call stop() ourselves — stay quiet.
      } else {
        setListenHint(`Voice paused (${e.error}) — still listening.`);
      }
    };
    rec.onend = () => {
      // iOS Safari ends recognition after a short pause even in continuous
      // mode. While the caregiver still wants to listen, restart it — that
      // is what keeps a real sentence from being cut off mid-thought.
      if (!wantListeningRef.current) {
        setListening(false);
        return;
      }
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
            stopListening("Voice couldn't start here — type the note instead.");
          }
        }
      }, 200);
    };
    recRef.current = rec;
    try {
      rec.start();
    } catch {
      // start() throws if called twice in quick succession (iOS) — retry once.
      restartTimerRef.current = window.setTimeout(() => {
        if (!wantListeningRef.current) return;
        try {
          rec.start();
        } catch {
          stopListening("Voice couldn't start here — type the note instead.");
        }
      }, 300);
    }
  }

  function toggleListening() {
    if (listening) {
      // Tapped Stop: if nothing was heard at all, say so plainly.
      const heard = heardAnythingRef.current;
      stopListening(heard ? undefined : "Didn't hear anything — try again, speaking a little closer to the phone.");
      return;
    }
    // Diagnosis (Dec 1): the old code started a one-shot session
    // (continuous: false) that iOS Safari ends after the first short pause —
    // often before the caregiver has even started speaking — and it kept
    // only final results, discarding interim text, while onend silently
    // flipped the button back with no message. The result looked like voice
    // detection simply didn't work: "Listening… speak now", then nothing.
    // The fix: continuous mode + restart on end while listening, live
    // interim text, and a plain message whenever nothing was heard.
    wantListeningRef.current = true;
    heardAnythingRef.current = false;
    restartsRef.current = 0;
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

  function save() {
    const note = text.trim();
    if (!note || !resident) return;
    const chosenFlags = dementiaRelated ? flags : [];
    update((d) => {
      d.observations.push({
        id: uid("obs"),
        residentId: resident.id,
        staffId: session.staffId,
        category,
        text: note,
        dementiaFlags: chosenFlags,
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
      <h1 className="h5">Record an observation</h1>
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
              onChange={(e) => setText(e.target.value)}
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
            <p className="small text-muted mt-1 mb-0">
              Voice uses your browser's free built-in speech recognition. Nothing is sent to a paid service.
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
            <div className="card-header fw-semibold">Check before you save</div>
            <div className="card-body">
              <p className="mb-1">
                <strong>Resident:</strong> {resident?.name} (Room {resident?.room})
              </p>
              <p className="mb-1">
                <strong>Category:</strong> {category}
                {dementiaRelated && flags.length > 0 && <DementiaBadge />}
              </p>
              {dementiaRelated && flags.length > 0 && (
                <p className="mb-1">
                  <strong>Flags:</strong> {flags.join(", ")}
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
              Save note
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
