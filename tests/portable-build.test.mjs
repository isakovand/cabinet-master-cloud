import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPortableManifest, hashEntries } from "../scripts/portable-manifest.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = join(root, "dist-portable");

test("portable artifact is a current classic bundle with local assets", async () => {
  const [html, script, stylesheet, storedManifest] = await Promise.all([
    readFile(join(outputDirectory, "index.html"), "utf8"),
    readFile(join(outputDirectory, "app.bundle.js"), "utf8"),
    readFile(join(outputDirectory, "app.bundle.css"), "utf8"),
    readFile(join(outputDirectory, "build-manifest.json"), "utf8")
  ]);
  assert.match(html, /<script src="\.\/app\.bundle\.js"><\/script>/);
  assert.match(html, /href="\.\/app\.bundle\.css"/);
  assert.doesNotMatch(html, /type="module"|file-launch-guard|\.\/src\//);
  assert.doesNotMatch(script, /^\s*import\s|\bimport\s*\(/m);
  assert.doesNotMatch(script, /\bfetch\s*\(/);
  assert.doesNotMatch(stylesheet, /@import\s/);
  assert.match(html, /id="nesting-grouping-mode"/);
  assert.match(html, /id="nesting-layer-separation"/);
  assert.match(script, /compoundGroups/);
  assert.match(script, /nest-separation/);
  assert.deepEqual(await createPortableManifest(root, outputDirectory), JSON.parse(storedManifest));
});

test("source hash changes deterministically when an input changes", () => {
  const original = [["src/a.js", Buffer.from("one")], ["index.html", Buffer.from("two")]];
  const changed = [["index.html", Buffer.from("two")], ["src/a.js", Buffer.from("one changed")]];
  assert.equal(hashEntries(original), hashEntries([...original].reverse()));
  assert.notEqual(hashEntries(original), hashEntries(changed));
});

test("double-click build launcher is executable and never edits the bundle manually", async () => {
  const launcher = await readFile(join(root, "Build Portable.command"), "utf8");
  const mode = (await stat(join(root, "Build Portable.command"))).mode;
  assert.ok(mode & 0o100, "Build Portable.command must be executable");
  assert.match(launcher, /npm run build:portable/);
  assert.match(launcher, /npm run check:portable/);
  assert.doesNotMatch(launcher, /app\.bundle\.(?:js|css).*>>?/);
});
