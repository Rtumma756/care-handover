"use client";

import { useEffect, useRef, useState } from "react";
import { uid } from "../lib/types";
import {
  VOICE_NOTE_MAX_SECONDS,
  deleteVoiceNote,
  fmtVoiceSeconds,
  pickVoiceMimeType,
  saveVoiceNote,
  voiceStoreSupported,
} from "../lib/voice-store";

export interface AttachedVoiceNote {
  id: string;
  seconds: number;
  mime: string;
}

type RecState = "idle" | "recording" | "recorded" | "unsupported" | "blocked" | "no-mic";

/**
 * Voice recorder for the handover screen (step 3).
 * Record → stop → play it back to check → it is attached to the handover
 * when the caregiver confirms. Re-record or remove to change it.
 * Recording caps at 2 minutes and stops itself there. Audio is kept in
 * IndexedDB on this device — nothing leaves the browser.
 */
export default function VoiceRecorder({
  onNoteChange,
}: {
  /** Called whenever the attached note changes (recorded, re-recorded, removed). */
  onNoteChange: (note: AttachedVoiceNote | null) => void;
}) {
  const [state, setState] = useState<RecState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [note, setNote] = useState<AttachedVoiceNote | null>(null);
  const [message, setMessage] = useState("");
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const noteRef = useRef<AttachedVoiceNote | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!voiceStoreSupported()) setState("unsupported");
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  function stopStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  async function startRecording() {
    setMessage("");
    if (!voiceStoreSupported()) {
      setState("unsupported");
      return;
    }
    const mime = pickVoiceMimeType();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const name = (e as { name?: string })?.name ?? "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setState("blocked");
        setMessage("Microphone is blocked — allow it in this browser's site settings, then try again.");
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        setState("no-mic");
        setMessage("No microphone was found on this device.");
      } else {
        setState("blocked");
        setMessage("Couldn't start the microphone — try again.");
      }
      return;
    }
    streamRef.current = stream;
    chunksRef.current = [];
    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      stopStream();
      setState("blocked");
      setMessage("Couldn't start recording in this browser — the written summary still goes through.");
      return;
    }
    recorderRef.current = recorder;
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      clearTimer();
      stopStream();
      const blob = new Blob(chunksRef.current, { type: mime || recorder.mimeType || "audio/mp4" });
      const secs = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      const id = uid("vn");
      saveVoiceNote(id, blob)
        .then(() => {
          const attached: AttachedVoiceNote = { id, seconds: secs, mime: blob.type };
          noteRef.current = attached;
          setNote(attached);
          if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;
          setAudioUrl(url);
          setSeconds(secs);
          setState("recorded");
          setMessage(
            secs >= VOICE_NOTE_MAX_SECONDS
              ? `Voice note saved at the ${fmtVoiceSeconds(VOICE_NOTE_MAX_SECONDS)} limit.`
              : "Voice note saved — listen to check it, then it goes with the handover.",
          );
          onNoteChange(attached);
        })
        .catch(() => {
          setState("blocked");
          setMessage("Couldn't save the voice note on this device — the written summary still goes through.");
        });
    };
    try {
      recorder.start(250);
    } catch {
      stopStream();
      setState("blocked");
      setMessage("Couldn't start recording in this browser — the written summary still goes through.");
      return;
    }
    startedAtRef.current = Date.now();
    setSeconds(0);
    setState("recording");
    setMessage("");
    timerRef.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setSeconds(s);
      if (s >= VOICE_NOTE_MAX_SECONDS) {
        // Auto-stop at the cap; onstop handles the save.
        try {
          recorderRef.current?.stop();
        } catch {
          // ignore — the recorder is already stopping
        }
      }
    }, 250);
  }

  function stopRecording() {
    clearTimer();
    try {
      recorderRef.current?.stop();
    } catch {
      stopStream();
      setState("idle");
    }
  }

  async function removeNote() {
    const old = noteRef.current;
    if (old) await deleteVoiceNote(old.id);
    noteRef.current = null;
    setNote(null);
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = null;
    setAudioUrl(null);
    setSeconds(0);
    setMessage("");
    setState("idle");
    onNoteChange(null);
  }

  async function reRecord() {
    await removeNote();
    await startRecording();
  }

  if (state === "unsupported") {
    return (
      <div data-testid="voice-recorder">
        <p className="small text-muted mb-0" data-testid="voice-recorder-unsupported">
          Voice recording isn't available in this browser — the written summary still goes through.
        </p>
      </div>
    );
  }

  return (
    <div data-testid="voice-recorder">
      {state === "idle" && (
        <div className="d-flex gap-2 align-items-center flex-wrap">
          <button type="button" data-testid="voice-record" className="btn btn-outline-danger" onClick={startRecording}>
            🎙️ Record a voice note
          </button>
          <span className="small text-muted">Optional · up to 2:00 · stays on this device</span>
        </div>
      )}

      {state === "recording" && (
        <div>
          <div className="d-flex gap-2 align-items-center flex-wrap">
            <span className="rec-dot" aria-hidden="true" />
            <strong className="text-danger">Recording… {fmtVoiceSeconds(seconds)}</strong>
            <span className="small text-muted">/ {fmtVoiceSeconds(VOICE_NOTE_MAX_SECONDS)}</span>
            <button type="button" data-testid="voice-stop" className="btn btn-danger btn-sm" onClick={stopRecording}>
              ■ Stop
            </button>
          </div>
          <p className="small text-muted mt-1 mb-0">Speak clearly — this goes to the next shift with the handover.</p>
        </div>
      )}

      {state === "recorded" && note && (
        <div>
          <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
            <span className="badge text-bg-success">✓ Voice note ready · {fmtVoiceSeconds(note.seconds)}</span>
            <span className="small text-muted">Attached — it goes with this handover.</span>
          </div>
          {audioUrl && (
            <audio data-testid="voice-playback" controls preload="metadata" src={audioUrl} className="w-100" />
          )}
          <div className="d-flex gap-2 mt-2">
            <button type="button" data-testid="voice-rerecord" className="btn btn-sm btn-outline-secondary" onClick={reRecord}>
              Re-record
            </button>
            <button type="button" data-testid="voice-remove" className="btn btn-sm btn-outline-secondary" onClick={removeNote}>
              Remove
            </button>
          </div>
        </div>
      )}

      {(state === "blocked" || state === "no-mic") && (
        <div>
          <p className="small text-danger mb-2" data-testid="voice-recorder-error">
            {message}
          </p>
          <button type="button" data-testid="voice-record" className="btn btn-outline-danger btn-sm" onClick={startRecording}>
            🎙️ Try again
          </button>
        </div>
      )}

      {message && state !== "blocked" && state !== "no-mic" && (
        <p className="small text-muted mt-2 mb-0" data-testid="voice-recorder-message">
          {message}
        </p>
      )}
    </div>
  );
}
