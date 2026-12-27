import type { NextConfig } from "next";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// The build's short commit SHA, baked into the client so the stale-tab
// banner (components/VersionCheck.tsx) can compare it with the live
// version.json. Single source of truth: public/version.json, written by
// scripts/write-version.mjs in the prebuild step.
let appVersion = "dev";
try {
  const versionPath = join(process.cwd(), "public", "version.json");
  if (existsSync(versionPath)) {
    const data = JSON.parse(readFileSync(versionPath, "utf8")) as { sha?: string };
    if (data.sha) appVersion = data.sha;
  }
} catch {
  // keep "dev" — the banner stays hidden for local builds
}

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_APP_VERSION: appVersion,
    // Preview/production data isolation: bake Vercel's injected
    // VERCEL_ENV into the client so storage keys are namespaced per
    // environment (lib/data-env.mjs). Empty outside Vercel = ambiguous
    // production build = storage fail-closed.
    NEXT_PUBLIC_DATA_ENV: process.env.VERCEL_ENV ?? "",
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), display-capture=()" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default nextConfig;
