"use client";

import { useEffect, useState } from "react";
import { installVoiceDiagHook, logVoiceEvent } from "../lib/voice-diag";

/**
 * Stale-tab guard. An open phone tab keeps running the JS it loaded — a
 * deploy never refreshes it — so after a fix ships, a caregiver can still
 * be tapping the old build. The build stamps its short commit SHA into
 * public/version.json (prebuild) and into NEXT_PUBLIC_APP_VERSION; this
 * component re-fetches version.json and, when they differ, shows one slim
 * banner offering a refresh. Nothing renders when the build is current.
 */
export default function VersionCheck() {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    // Test hook for triage from the phone's browser console:
    // window.__CARE_HANDOVER__.voiceDiag()
    installVoiceDiagHook();
    const baked = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
    if (baked === "dev") return; // local dev — no release to compare with
    let stopped = false;
    async function check() {
      try {
        const res = await fetch("/version.json", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { sha?: string };
        if (!stopped && data.sha && data.sha !== baked) {
          logVoiceEvent("version", "stale", `running:${baked} live:${data.sha}`);
          setUpdateReady(true);
        }
      } catch {
        // Offline or unreachable — stay quiet, the app still works.
      }
    }
    void check();
    const timer = window.setInterval(check, 60000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  if (!updateReady) return null;
  return (
    <div
      className="alert alert-warning py-2 mb-2 d-flex justify-content-between align-items-center"
      data-testid="version-update-banner"
    >
      <span className="small">A newer version of Care Handover is ready.</span>
      <button type="button" className="btn btn-sm btn-warning" onClick={() => window.location.reload()}>
        Refresh
      </button>
    </div>
  );
}
