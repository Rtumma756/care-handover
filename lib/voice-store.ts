// Voice-note storage for handovers.
//
// The app's records live in localStorage, but audio blobs do not fit there
// (5 MB quota, and a 2-minute note is ~1–2 MB of base64). Voice notes are
// therefore stored as blobs in IndexedDB on this device — same $0 stack, no
// server, no account. The handover record in localStorage only carries the
// note's id, length and mime type; the audio itself lives here, keyed by id.
// Same-device demo: the incoming caregiver listens on the same browser, so
// the note is there when they open the handover.

import { storageKey } from "./data-env.mjs";

const DB_NAME = "care-handover-voice";
// Isolation: production keeps the legacy IndexedDB name; Preview/
// Development get their own database; ambiguous env = null = voice-note
// storage disabled (fail closed, nothing read or written).
function dbName(): string | null {
  return storageKey(DB_NAME);
}
const STORE = "notes";
const VERSION = 1;

/** A voice note is kept short: 2 minutes max, so it stays small and quick to play. */
export const VOICE_NOTE_MAX_SECONDS = 120;

export function fmtVoiceSeconds(total: number): string {
  const s = Math.max(0, Math.round(total));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function voiceStoreSupported(): boolean {
  if (typeof window === "undefined") return false;
  if (!dbName()) return false; // ambiguous env: storage fail-closed
  return "indexedDB" in window && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia;
}

/** Best audio format this browser can record — iOS Safari records audio/mp4, desktop Chrome prefers webm/opus. */
export function pickVoiceMimeType(): string {
  if (typeof window === "undefined" || !("MediaRecorder" in window)) return "";
  const candidates = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"];
  for (const t of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      // ignore — try the next one
    }
  }
  return "";
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const name = dbName();
    if (!name) {
      reject(new Error("Voice-note storage disabled: data environment unproven."));
      return;
    }
    const req = indexedDB.open(name, VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

function tx<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
        t.oncomplete = () => db.close();
        t.onerror = () => db.close();
      }),
  );
}

export async function saveVoiceNote(id: string, blob: Blob): Promise<void> {
  await tx("readwrite", (store) => store.put(blob, id));
}

export async function getVoiceNote(id: string): Promise<Blob | null> {
  try {
    const blob = await tx<Blob | undefined>("readonly", (store) => store.get(id));
    return blob ?? null;
  } catch {
    return null;
  }
}

export async function deleteVoiceNote(id: string): Promise<void> {
  try {
    await tx("readwrite", (store) => store.delete(id));
  } catch {
    // best effort — a missing note is harmless
  }
}

/** Remove every stored voice note (used by "Reset demo"). */
export async function clearAllVoiceNotes(): Promise<void> {
  try {
    await tx("readwrite", (store) => store.clear());
  } catch {
    // best effort
  }
}
