// Stored-DB validation guard (2026-12-26): a partial/corrupted v1
// record must reseed, never crash screens reading db.staff/db.tasks/
// db.handovers unguarded. Source-pinned (extensionless TS imports do
// not load under plain node; live behaviour is covered by the
// regression suite + local UAT in the QA report).
import assert from "node:assert";
import { readFileSync } from "node:fs";
const store = readFileSync(new URL("../lib/store.ts", import.meta.url), "utf8");
for (const field of ["residents", "staff", "shifts", "observations", "tasks", "handovers", "audit"]) {
  assert.match(store, new RegExp(`Array\\.isArray\\(parsed\\.${field}\\)`), field);
}
assert.match(store, /if \(!shapeOk\) return buildSeed\(\);/);
const diag = readFileSync(new URL("../lib/voice-diag.ts", import.meta.url), "utf8");
assert.equal((diag.match(/Array\.isArray\(parsedDiag\)/g) ?? []).length, 2);
console.log("store-validation OK");
