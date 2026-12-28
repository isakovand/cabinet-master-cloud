import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = resolve(webRoot, '..', 'index.html');
const outputPath = resolve(webRoot, 'generated', 'editor-shell.ts');
const source = await readFile(sourcePath, 'utf8');
const body = source.match(/<body>([\s\S]*?)<\/body>/i)?.[1];

if (!body) throw new Error('Cabinet Master editor body was not found.');

const shell = body
  .replace(/\s*<section id="file-launch-warning"[\s\S]*?<\/section>/i, '')
  .replace(/\s*<script id="file-launch-guard">[\s\S]*?<\/script>/i, '')
  .replace(/\s*<script type="module" src="\.\/src\/app\.js"><\/script>/i, '')
  .trim();

if (!shell.includes('id="main-app"') || !shell.includes('id="module-modal"')) {
  throw new Error('Generated editor shell is missing required Cabinet Master markup.');
}

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(
  outputPath,
  `// Generated from ../index.html. Do not edit.\nexport const editorShellHtml = ${JSON.stringify(shell)};\n`,
);

console.log('Generated Cabinet Master editor shell.');
