import type { Metadata, Viewport } from "next";
import "./globals.css";
import VersionCheck from "../components/VersionCheck";
import DataEnvBanner from "../components/DataEnvBanner";

export const metadata: Metadata = {
  title: "Care Handover — Shift handover for care homes (Beta Demo)",
  description:
    "Beta demo. Digital shift handover and task coordination for care homes. Synthetic data only — real resident information requires facility approval, a privacy/security review, and PHIPA arrangements.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Care Handover",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f766e",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/icon-192.png" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
      </head>
      <body>
        {/* A11y (Dec 28, 2026): first focusable element, bypass banner/nav. */}
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <DataEnvBanner demoLabel="Synthetic demo data only — real resident information still requires facility approval and PHIPA arrangements" />
        <VersionCheck />
        {children}
      </body>
    </html>
  );
}
