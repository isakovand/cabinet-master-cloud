import { build } from "esbuild";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPortableManifest } from "./portable-manifest.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = join(root, "dist-portable");

if (dirname(outputDirectory) !== root || !outputDirectory.endsWith("dist-portable")) {
  throw new Error("Refusing to clean an unexpected portable output directory.");
}

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(outputDirectory, { recursive: true });

await Promise.all([
  build({
    entryPoints: [join(root, "src/app.js")],
    outfile: join(outputDirectory, "app.bundle.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["safari15", "chrome100"],
    legalComments: "none",
    sourcemap: false
  }),
  build({
    entryPoints: [join(root, "assets/css/main.css")],
    outfile: join(outputDirectory, "app.bundle.css"),
    bundle: true,
    target: ["safari15", "chrome100"],
    legalComments: "none"
  })
]);

let html = await readFile(join(root, "index.html"), "utf8");
html = html
  .replace(/\s*<section id="file-launch-warning"[\s\S]*?<\/section>/, "")
  .replace(/\s*<script id="file-launch-guard">[\s\S]*?<\/script>/, "")
  .replace('./assets/css/main.css', './app.bundle.css')
  .replace('<script type="module" src="./src/app.js"></script>', '<script src="./app.bundle.js"></script>');

if (/type="module"|\bsrc="\.\/src\//.test(html)) {
  throw new Error("Portable HTML still references the ES module graph.");
}

await writeFile(join(outputDirectory, "index.html"), html);
const manifest = await createPortableManifest(root, outputDirectory);
await writeFile(join(outputDirectory, "build-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Portable build created: ${outputDirectory}`);
