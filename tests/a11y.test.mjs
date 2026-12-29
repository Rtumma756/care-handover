// A11y guard (Dec 28, 2026): skip link, focusable mains, branded Beta
// 404/error, StepCard + bottom-nav accessible names. Source-level, no POST.
import { readFileSync } from "node:fs";
import assert from "node:assert";
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
assert.match(read("app/layout.tsx"), /className="skip-link" href="#main-content"/);
for (const f of ["app/page.tsx", "app/app/page.tsx", "app/not-found.tsx", "app/error.tsx"]) {
  const src = read(f);
  assert.ok(!/<main(?! id="main-content" tabIndex=\{-1\})/.test(src), `${f}: every main is skip target`);
}
assert.match(read("app/globals.css"), /\.skip-link:focus\{[^}]*max-width:calc\(100vw - 1\.5rem\)/);
assert.match(read("app/not-found.tsx"), /Beta Demo/);
assert.match(read("app/error.tsx"), /Beta Demo/);
assert.match(read("app/error.tsx"), /role="alert"/);
assert.match(read("components/Login.tsx"), /aria-label=\{`Step \$\{n\}: \$\{title\}`\}/);
assert.match(read("app/app/page.tsx"), /aria-label="Primary"/);
assert.match(read("app/app/page.tsx"), /aria-current=\{view\.name === item\.view\.name/);
console.log("a11y OK");
