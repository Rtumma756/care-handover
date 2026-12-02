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
import { logVoiceEvent } from "../lib/voice-diag";
import { micBlockedMessage } from "../lib/voice-env";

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
 *
 * iOS Safari notes (Dec 1): getUserMedia can fail silently when the audio
 * session is in "playback" mode (e.g. after playing a voice note), so the
 * session is set to "play-and-record" before opening the mic; a denied mic
 * rejects immediately with NotAllowedError and no prompt; sub-1s takes can
 * come back empty. Every step is logged to the on-device voice diagnostics
 * (window.__CARE_HANDOVER__.voiceDiag()) so the next failure leaves
 * evidence instead of a bare error.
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
  // Live mic-level meter (proves the mic is hearing something while recording).
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const levelBarRef = useRef<HTMLDivElement | null>(null);
  const micLiveRef = useRef<HTMLSpanElement | null>(null);
  const micLabelRef = useRef("");

  useEffect(() => {
    if (!voiceStoreSupported()) setState("unsupported");
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      stopLevelMeter();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  /** iOS audio session: "playback" (after playing a note) silently kills
   * the mic track; "play-and-record" is the correct type for mic use. */
  function setAudioSession(type: string) {
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = type;
    } catch {
      // Not supported here — ignore.
    }
  }

  function stopLevelMeter() {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    analyserRef.current = null;
    try {
      void audioCtxRef.current?.close();
    } catch {
      // ignore
    }
    audioCtxRef.current = null;
  }

  /** Live level bar from the mic stream — a silent mic is visible at once
   * instead of only showing up as an empty note after Stop. Best effort;
   * never blocks recording. */
  function startLevelMeter(stream: MediaStream) {
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      void ctx.resume().catch(() => undefined);
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      const buf = new Uint8Array(analyser.fftSize);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const level = Math.min(1, Math.sqrt(sum / buf.length) * 4);
        if (levelBarRef.current) levelBarRef.current.style.width = `${Math.round(level * 100)}%`;
        const label = level > 0.02 ? "Mic live — hearing you" : "Mic silent — speak a little louder";
        if (label !== micLabelRef.current) {
          micLabelRef.current = label;
          if (micLiveRef.current) micLiveRef.current.textContent = label;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Meter is a diagnostic aid — recording works without it.
    }
  }

  async function startRecording() {
    setMessage("");
    if (!voiceStoreSupported()) {
      setState("unsupported");
      return;
    }
    setAudioSession("play-and-record");
    const mime = pickVoiceMimeType();
    logVoiceEvent("record", "start", `mime:${mime || "(default)"}`);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const err = e as { name?: string; message?: string };
      logVoiceEvent("record", `gum-error:${err?.name ?? "unknown"}`, err?.message ?? "");
      setAudioSession("auto");
      if (err?.name === "NotAllowedError" || err?.name === "SecurityError") {
        setState("blocked");
        setMessage(micBlockedMessage());
      } else if (err?.name === "NotFoundError" || err?.name === "OverconstrainedError") {
        setState("no-mic");
        setMessage("No microphone was found on this device.");
      } else if (err?.name === "NotReadableError" || err?.name === "AbortError") {
        setState("blocked");
        setMessage("The microphone is busy — close any other app using it, then try again.");
      } else {
        setState("blocked");
        setMessage("Couldn't start the microphone — try again.");
      }
      return;
    }
    logVoiceEvent("record", "gum-ok");
    streamRef.current = stream;
    chunksRef.current = [];
    // MediaRecorder construction: the picked mime type can throw on some
    // iOS versions even when isTypeSupported said yes — retry with no
    // mimeType (the browser default) before giving up.
    let recorder: MediaRecorder | null = null;
    let usedMime = mime;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch (err) {
      logVoiceEvent("record", `recorder-ctor-error:${mime}`, (err as { name?: string })?.name ?? "");
      try {
        recorder = new MediaRecorder(stream);
        usedMime = "";
      } catch {
        stopStream();
        setAudioSession("auto");
        setState("blocked");
        setMessage("Couldn't start recording in this browser — the written summary still goes through.");
        return;
      }
    }
    recorderRef.current = recorder;
    logVoiceEvent("record", "recorder-created", `mime:${usedMime || "(default)"} actual:${recorder.mimeType || "?"}`);
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onerror = (e) => {
      const err = (e as { error?: { name?: string; message?: string } }).error;
      logVoiceEvent("record", `recorder-error:${err?.name ?? "unknown"}`, err?.message ?? "");
    };
    recorder.onstop = () => {
      clearTimer();
      stopLevelMeter();
      stopStream();
      setAudioSession("auto");
      const bytes = chunksRef.current.reduce((n, c) => n + c.size, 0);
      const secs = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      logVoiceEvent("record", "stop", `chunks:${chunksRef.current.length} bytes:${bytes} secs:${secs}`);
      if (bytes === 0) {
        // iOS can hand back an empty take (too short, or the mic never
        // actually fed the recorder). Say so plainly; save nothing.
        setState("idle");
        setSeconds(0);
        setMessage("Nothing was recorded — speak for a second or two before tapping Stop.");
        return;
      }
      const blob = new Blob(chunksRef.current, { type: usedMime || recorder.mimeType || "audio/mp4" });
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
          logVoiceEvent("record", "save-ok", `id:${id} secs:${secs} bytes:${bytes}`);
          onNoteChange(attached);
        })
        .catch((err) => {
          logVoiceEvent("record", "save-error", (err as { name?: string })?.name ?? "");
          setState("blocked");
          setMessage("Couldn't save the voice note on this device — the written summary still goes through.");
        });
    };
    // start() with a timeslice can throw on some iOS versions — retry
    // without it (chunks then arrive in one batch at stop).
    try {
      recorder.start(250);
    } catch {
      logVoiceEvent("record", "start-timeslice-error");
      try {
        recorder.start();
      } catch {
        stopLevelMeter();
        stopStream();
        setAudioSession("auto");
        setState("blocked");
        setMessage("Couldn't start recording in this browser — the written summary still goes through.");
        return;
      }
    }
    startedAtRef.current = Date.now();
    setSeconds(0);
    setState("recording");
    setMessage("");
    micLabelRef.current = "";
    startLevelMeter(stream);
    logVoiceEvent("record", "recording");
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
      stopLevelMeter();
      stopStream();
      setAudioSession("auto");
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
          <div className="mt-2" data-testid="voice-mic-level">
            <div className="progress" style={{ height: 6 }}>
              <div ref={levelBarRef} className="progress-bar bg-danger" style={{ width: "0%" }} />
            </div>
            <span ref={micLiveRef} className="small text-muted">
              Mic — speak now
            </span>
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
