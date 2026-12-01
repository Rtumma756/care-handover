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
  const recRef = useRef<unknown>(null);

  useEffect(() => {
    const SR =
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    setVoiceSupported(!!SR);
  }, []);

  const resident = db.residents.find((r) => r.id === selectedResident);

  function toggleFlag(flag: string) {
    setFlags((prev) => (prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag]));
  }

  function toggleListening() {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; isFinal: boolean }>> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; isFinal: boolean }>> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceNote("Voice isn't available in this browser — type the note instead.");
      return;
    }
    if (listening) {
      (recRef.current as { stop: () => void } | null)?.stop();
      setListening(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = "en-CA";
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (e) => {
        let finalText = "";
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          if (res[0]?.isFinal) finalText += res[0].transcript;
        }
        if (finalText.trim()) {
          setText((prev) => (prev ? `${prev} ${finalText.trim()}` : finalText.trim()));
        }
      };
      rec.onerror = (e) => {
        setVoiceNote(`Voice didn't work (${e.error}). You can type the note instead.`);
        setListening(false);
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      rec.start();
      setListening(true);
      setVoiceNote("");
    } catch {
      setVoiceNote("Voice couldn't start here — type the note instead.");
      setListening(false);
    }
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
            <div className="d-flex gap-2 mt-2 align-items-center">
              <button
                type="button"
                data-testid="obs-mic"
                className={`btn ${listening ? "btn-danger" : "btn-outline-secondary"}`}
                onClick={toggleListening}
              >
                {listening ? "● Stop listening" : "🎙️ Speak instead"}
              </button>
              {voiceSupported === false && (
                <span className="small text-muted" data-testid="obs-voice-unsupported">
                  Voice isn't available in this browser — type the note instead.
                </span>
              )}
              {listening && <span className="small text-danger">Listening… speak now.</span>}
            </div>
            {voiceNote && <p className="small text-muted mt-1">{voiceNote}</p>}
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
