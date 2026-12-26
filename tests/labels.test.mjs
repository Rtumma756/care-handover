// Stale-labels guard (Dec 25, 2026): Beta/demo/synthetic labels consistent.
import { readFileSync } from "node:fs";
import assert from "node:assert";
const manifest = JSON.parse(readFileSync(new URL("../public/manifest.webmanifest", import.meta.url), "utf8"));
assert.match(manifest.name, /\(Beta Demo\)/);
assert.match(manifest.description, /Beta demo with synthetic data only/);
assert.match(manifest.description, /PHIPA/);
const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
assert.match(layout, /\(Beta Demo\)/);
assert.match(layout, /Synthetic data only/);
console.log("labels OK");
