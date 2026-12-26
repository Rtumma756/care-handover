// On-device voice diagnostics — triage only, nothing user-facing.
//
// The app has no server, so when Speak or the voice recorder fails on a
// real phone there is no log anywhere to look at. Every voice transition
// (recognition start/result/error/end, recorder getUserMedia/MediaRecorder
// steps, version checks) appends one small event here, kept in localStorage
// (last 100 events). During triage, read it from the phone's browser
// console with:  window.__CARE_HANDOVER__.voiceDiag()
// and clear it with:       window.__CARE_HANDOVER__.voiceDiagClear()

export interface VoiceDiagEvent {
  /** ISO time the event was recorded. */
  t: string;
  /** Which voice path: Speak-now dictation, voice-note recorder, or version check. */
  area: "speak" | "record" | "version";
  /** Short event name, e.g. "start", "onerror:not-allowed", "gum-error:NotAllowedError". */
  kind: string;
  /** Free-form detail (error message, mime type, byte counts). Never audio. */
  detail?: string;
}

import { storageKey } from "./data-env.mjs";

const KEY = "care-handover-voice-diag";
const MAX_EVENTS = 100;

export function logVoiceEvent(area: VoiceDiagEvent["area"], kind: string, detail?: string): void {
  try {
    const key = storageKey(KEY);
    if (!key) return;
    const raw = localStorage.getItem(key);
    const parsedDiag: unknown = raw ? JSON.parse(raw) : [];
    const events: VoiceDiagEvent[] = Array.isArray(parsedDiag) ? (parsedDiag as VoiceDiagEvent[]) : [];
    events.push({ t: new Date().toISOString(), area, kind, detail });
    localStorage.setItem(key, JSON.stringify(events.slice(-MAX_EVENTS)));
  } catch {
    // Diagnostics must never break the feature they watch.
  }
}

export function getVoiceDiag(): VoiceDiagEvent[] {
  try {
    const key = storageKey(KEY);
    if (!key) return [];
    const raw = localStorage.getItem(key);
    const parsedDiag: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsedDiag) ? (parsedDiag as VoiceDiagEvent[]) : [];
  } catch {
    return [];
  }
}

export function clearVoiceDiag(): void {
  try {
    const key = storageKey(KEY);
    if (key) localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/** Test hook for triage from the phone's browser console. Safe to call repeatedly. */
export function installVoiceDiagHook(): void {
  try {
    (window as unknown as { __CARE_HANDOVER__?: unknown }).__CARE_HANDOVER__ = {
      voiceDiag: getVoiceDiag,
      voiceDiagClear: clearVoiceDiag,
    };
  } catch {
    // ignore
  }
}
