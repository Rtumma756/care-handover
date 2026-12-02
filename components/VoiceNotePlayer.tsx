"use client";

import { useEffect, useState } from "react";
import { fmtVoiceSeconds, getVoiceNote } from "../lib/voice-store";

/**
 * Plays back a handover voice note stored in IndexedDB.
 * Loads the blob on mount, turns it into an object URL, revokes it on
 * unmount. Shows a plain message if the note cannot be found (for example
 * after a demo reset wiped the audio but not the handover record).
 */
export default function VoiceNotePlayer({
  voiceNoteId,
  seconds,
  testId,
}: {
  voiceNoteId: string;
  seconds?: number;
  testId: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    setState("loading");
    getVoiceNote(voiceNoteId)
      .then((blob) => {
        if (!alive) return;
        if (!blob) {
          setState("missing");
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        setState("ready");
      })
      .catch(() => {
        if (alive) setState("missing");
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [voiceNoteId]);

  return (
    <div data-testid={testId} className="d-flex align-items-center gap-2 flex-wrap">
      <span className="badge text-bg-info">🎙️ Voice note{seconds ? ` · ${fmtVoiceSeconds(seconds)}` : ""}</span>
      {state === "loading" && <span className="small text-muted">Loading voice note…</span>}
      {state === "missing" && (
        <span className="small text-muted">Voice note couldn't be loaded — it may have been removed with a demo reset.</span>
      )}
      {state === "ready" && url && (
        <audio data-testid={`${testId}-audio`} controls preload="metadata" src={url} className="w-100" />
      )}
    </div>
  );
}
