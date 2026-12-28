import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPortableManifest } from "./portable-manifest.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = join(root, "dist-portable");
const expected = JSON.parse(await readFile(join(outputDirectory, "build-manifest.json"), "utf8"));
const actual = await createPortableManifest(root, outputDirectory);

assert.deepEqual(actual, expected, "dist-portable is stale or was edited; run npm run build:portable");
console.log(`Portable build is current: ${actual.sourceHash.slice(0, 12)}`);
