import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const guardSource = html.match(/<script id="file-launch-guard">([\s\S]*?)<\/script>/)?.[1];

function runGuard(protocol) {
  const warning = { hidden: true };
  const application = { hidden: false };
  const document = {
    readyState: "complete",
    title: "Cabinet Master",
    getElementById(id) { return id === "file-launch-warning" ? warning : id === "main-app" ? application : null; },
    addEventListener() { throw new Error("DOMContentLoaded listener is not expected for a complete document"); }
  };
  const context = { document, window: { location: { protocol } } };
  vm.runInNewContext(guardSource, context);
  return { warning, application, title: document.title };
}

test("file protocol shows an actionable diagnostic instead of dead controls", () => {
  assert.ok(guardSource, "file launch guard must be embedded before the module entrypoint");
  const file = runGuard("file:");
  assert.equal(file.warning.hidden, false);
  assert.equal(file.application.hidden, true);
  assert.match(file.title, /требуется запуск/);

  const http = runGuard("http:");
  assert.equal(http.warning.hidden, true);
  assert.equal(http.application.hidden, false);
  assert.equal(http.title, "Cabinet Master");
});

test("macOS launcher is executable and serves only the modular folder", async () => {
  const url = new URL("../start-cabinet-master.command", import.meta.url);
  const [source, info] = await Promise.all([readFile(url, "utf8"), stat(url)]);
  assert.ok(info.mode & 0o100, "launcher must be executable by its owner");
  assert.match(source, /app_dir="\$\{0:A:h\}"/);
  assert.match(source, /python3 -m http\.server/);
  assert.match(source, /--bind 127\.0\.0\.1/);
  assert.match(source, /open "\$url"/);
});
