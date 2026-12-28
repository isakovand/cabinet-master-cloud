import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const SOURCE_DIRECTORIES = ["src", "assets/css"];
const SOURCE_FILES = ["index.html", "package.json", "pnpm-lock.yaml", "scripts/build-portable.mjs", "scripts/portable-manifest.mjs"];

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else if ([".js", ".css"].includes(extname(path))) files.push(path);
  }
  return files;
}

export function hashEntries(entries) {
  const hash = createHash("sha256");
  for (const [path, content] of [...entries].sort(([a], [b]) => a.localeCompare(b))) {
    hash.update(`${path}\0${content.length}\0`);
    hash.update(content);
  }
  return hash.digest("hex");
}

export async function collectSourceEntries(root) {
  const paths = [...SOURCE_FILES.map((path) => join(root, path))];
  for (const directory of SOURCE_DIRECTORIES) paths.push(...await walk(join(root, directory)));
  const entries = [];
  for (const path of paths) entries.push([relative(root, path), await readFile(path)]);
  return entries;
}

export async function createPortableManifest(root, outputDirectory) {
  const sourceEntries = await collectSourceEntries(root);
  const outputNames = ["index.html", "app.bundle.css", "app.bundle.js"];
  const outputEntries = [];
  for (const name of outputNames) outputEntries.push([name, await readFile(join(outputDirectory, name))]);
  return {
    schemaVersion: 1,
    sourceHash: hashEntries(sourceEntries),
    outputHash: hashEntries(outputEntries),
    sourceFiles: sourceEntries.map(([path]) => path),
    outputFiles: outputNames
  };
}
