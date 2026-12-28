import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function walk(directory) {
  const entries = await readdir(directory);
  const files = [];
  for (const entry of entries) {
    if (["node_modules", ".git"].includes(entry)) continue;
    const path = join(directory, entry);
    const info = await stat(path);
    if (info.isDirectory()) files.push(...await walk(path));
    else files.push(path);
  }
  return files;
}

const files = await walk(root);
const scripts = files.filter((path) => [".js", ".mjs"].includes(extname(path)));
for (const script of scripts) {
  const result = spawnSync(process.execPath, ["--check", script], { encoding: "utf8" });
  assert.equal(result.status, 0, `${script}\n${result.stderr}`);
}

async function assertReferences(path, pattern) {
  const text = await readFile(path, "utf8");
  for (const match of text.matchAll(pattern)) {
    const reference = match[1].split("?")[0];
    if (!reference.startsWith(".")) continue;
    const target = resolve(dirname(path), reference);
    await stat(target).catch(() => assert.fail(`Missing reference ${reference} from ${path}`));
  }
}

await assertReferences(join(root, "index.html"), /(?:src|href)="([^"]+)"/g);
for (const script of files.filter((path) => extname(path) === ".js")) {
  await assertReferences(script, /from\s+"([^"]+)"/g);
}
for (const stylesheet of files.filter((path) => extname(path) === ".css")) {
  await assertReferences(stylesheet, /@import\s+url\("([^"]+)"\)/g);
}

console.log(`Static checks passed: ${scripts.length} scripts and local references.`);
