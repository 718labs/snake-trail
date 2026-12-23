import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

test("manifest is installable standalone with 192/512/maskable", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.equal(m.name, "Snake Trail");
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, ".");
  assert.equal(m.scope, ".");
  const sizes = m.icons.map(i => i.sizes + ":" + i.purpose);
  assert.ok(sizes.includes("192x192:any"));
  assert.ok(sizes.includes("512x512:any"));
  assert.ok(sizes.includes("512x512:maskable"));
  for (const icon of m.icons) assert.ok(existsSync(new URL(icon.src.replace("./", ""), root)));
});

test("index wires versioned assets, favicons, install section", () => {
  const html = read("index.html");
  assert.match(html, /src\/app\.js\?v=20261223-snake01/);
  assert.match(html, /src\/styles\/app\.css\?v=20261223-snake01/);
  assert.match(html, /favicon\.ico/);
  assert.match(html, /apple-touch-icon\.png/);
  assert.match(html, /manifest\.webmanifest/);
  assert.match(html, /Install on your phone/);
  assert.match(html, /Add to Home Screen/);
});

test("service worker precaches shell with matching cache version", () => {
  const sw = read("sw.js");
  assert.match(sw, /snake-trail-20261223-snake01/);
  assert.match(sw, /index\.html/);
  assert.match(sw, /icon-512\.png/);
});

test("unified pointer input: swipe + pad pointerdown, keys, no hover requirement", () => {
  const app = read("src/app.js");
  assert.match(app, /pointerdown/);
  assert.match(app, /pointermove/);
  assert.match(app, /ArrowUp/);
  assert.match(app, /KEYMAP/);
  const css = read("src/styles/app.css");
  assert.match(css, /@media \(hover:hover\) and \(pointer:fine\)/);
  assert.match(css, /overflow-x: hidden/);
  assert.match(css, /touch-action:none/);
});
