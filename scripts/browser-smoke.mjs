import assert from "node:assert/strict";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const candidates = [
  process.env.CHROME_PATH,
  "/Applications/Yandex.app/Contents/MacOS/Yandex",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);
let executable = null;
for (const candidate of candidates) {
  try { await access(candidate); executable = candidate; break; } catch {}
}
if (!executable) throw new Error("Chromium/Chrome not found. Set CHROME_PATH to run the browser smoke.");

const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const smokeHarness = `<script>
  (() => {
    const errors = [];
    addEventListener("error", (event) => errors.push(event.message || "window error"));
    addEventListener("unhandledrejection", (event) => errors.push(String(event.reason || "unhandled rejection")));
    const finish = (status, details) => {
      document.documentElement.dataset.browserSmoke = status;
      document.documentElement.dataset.browserSmokeDetails = details;
    };
    const addModule = (id, type, width) => {
      document.querySelector("#add-module-top").click();
      document.querySelector("#modal-id").value = id;
      document.querySelector("#modal-type").value = type;
      document.querySelector("#modal-width").value = String(width);
      document.querySelector("#module-modal button[type=submit]").click();
    };
    addEventListener("load", () => setTimeout(() => {
      try {
        if (!sessionStorage.getItem("cabinet-master-browser-smoke")) {
          const drawerSystem = document.querySelector("#drawer-slide-system");
          drawerSystem.value = "dtc";
          drawerSystem.dispatchEvent(new Event("change", { bubbles: true }));
          addModule("sink-smoke", "sink", 800);
          addModule("ind-smoke", "induction", 900);
          addModule("drawer-smoke", "cabinet", 600);
          const drawerCard = document.querySelector('[data-module-id="drawer-smoke"]');
          drawerCard.querySelector(".drawer-add").click();
          const drawerType = drawerCard.querySelector('[data-drawer-field="type"]');
          drawerType.value = "rear300";
          drawerType.dispatchEvent(new Event("change", { bubbles: true }));
          sessionStorage.setItem("cabinet-master-browser-smoke", "reload");
          location.reload();
          return;
        }
        const rows = [...document.querySelectorAll("#details-body tr")].map((row) => ({
          text: row.textContent.replace(/\\s+/g, " ").trim(),
          values: [...row.querySelectorAll("input")].map((input) => input.value)
        }));
        const sinkRail = rows.find((row) => row.text.includes("sink-smoke Планка верхняя"));
        const inductionRail = rows.find((row) => row.text.includes("ind-smoke Планка верхняя"));
        const drawerRear = rows.find((row) => row.text.includes("drawer-smoke Спинка ящика 1"));
        const roof = rows.some((row) => /(?:sink-smoke|ind-smoke) Крыша/.test(row.text));
        const persistedDrawerType = document.querySelector('[data-module-id="drawer-smoke"] [data-drawer-field="type"]')?.value;
        document.querySelector('[data-module-id="drawer-smoke"] .module-copy').click();
        const copiedDrawer = [...document.querySelectorAll('.module-card:not([data-module-id="drawer-smoke"]) [data-drawer-field="type"]')]
          .find((select) => select.value === "rear300");
        document.querySelector("#strip-maps-panel").open = true;
        document.querySelector("#nesting-toggle").click();
        const groupingMode = document.querySelector("#nesting-grouping-mode");
        groupingMode.value = "auto";
        groupingMode.dispatchEvent(new Event("change", { bubbles: true }));
        const maxMembers = document.querySelector("#nesting-max-group-members");
        maxMembers.value = "4";
        maxMembers.dispatchEvent(new Event("change", { bubbles: true }));
        const compoundContours = document.querySelectorAll("#nesting-page [data-compound-group].nest-work-contour").length;
        const compoundSeparators = document.querySelectorAll("#nesting-page .nest-separation").length;
        const externalLayer = document.querySelector("#nesting-layer-external");
        externalLayer.checked = false;
        externalLayer.dispatchEvent(new Event("change", { bubbles: true }));
        const layerOffOk = document.querySelectorAll("#nesting-page .nest-work-contour").length === 0
          && document.querySelectorAll("#nesting-page .nest-separation").length === compoundSeparators;
        externalLayer.checked = true;
        externalLayer.dispatchEvent(new Event("change", { bubbles: true }));
        const nestingText = [...document.querySelectorAll("#nesting-page text")].map((node) => node.textContent);
        const nestingOk = nestingText.filter((text) => text === "H · sink-smoke · 767*120").length === 2
          && nestingText.filter((text) => text === "H · ind-smoke · 867*50").length === 3
          && nestingText.filter((text) => text.endsWith("527*300")).length === 2;
        document.querySelector("#nesting-page-back").click();
        document.querySelector("#export-pdf").click();
        const pdfOk = !document.querySelector("#pdf-modal").hidden;
        document.querySelector("#pdf-modal-close").click();
        document.querySelector("#label-pdf").click();
        const labelOk = !document.querySelector("#label-modal").hidden;
        const ok = document.querySelectorAll(".module-card").length === 4
          && sinkRail?.values.join("|") === "on|767|120|2"
          && inductionRail?.values.join("|") === "on|867|50|3"
          && drawerRear?.values.join("|") === "on|527|300|1"
          && persistedDrawerType === "rear300" && copiedDrawer
          && !roof && nestingOk && compoundContours > 0 && compoundSeparators > 0 && layerOffOk
          && pdfOk && labelOk && errors.length === 0;
        finish(ok ? "pass" : "fail", JSON.stringify({ sinkRail, inductionRail, drawerRear, persistedDrawerType, copiedDrawer: Boolean(copiedDrawer), roof, nestingOk, compoundContours, compoundSeparators, layerOffOk, pdfOk, labelOk, errors }));
      } catch (error) {
        finish("fail", String(error?.stack || error));
      }
    }, 50), { once: true });
  })();
</script>`;
const server = createServer(async (request, response) => {
  try {
    const requestPath = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    const relative = normalize(requestPath === "/__browser-smoke.html" ? "index.html" : requestPath === "/" ? "index.html" : requestPath.slice(1));
    if (relative.startsWith("..")) throw new Error("Invalid path");
    const source = await readFile(join(root, relative));
    const body = requestPath === "/__browser-smoke.html"
      ? Buffer.from(String(source).replace('<script type="module" src="./src/app.js"></script>', `${smokeHarness}<script type="module" src="./src/app.js"></script>`))
      : source;
    response.writeHead(200, { "content-type": `${mime[extname(relative)] || "application/octet-stream"};charset=utf-8` });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const portProbe = createServer();
await new Promise((resolve) => portProbe.listen(0, "127.0.0.1", resolve));
const debugPort = portProbe.address().port;
await new Promise((resolve) => portProbe.close(resolve));
const profile = await mkdtemp(join(tmpdir(), "cabinet-portable-smoke-"));
const child = spawn(executable, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
  `--user-data-dir=${profile}`, "--no-first-run",
  `--remote-debugging-port=${debugPort}`, "about:blank"
], { stdio: ["ignore", "ignore", "pipe"] });
let stderr = "";
child.stderr.on("data", (chunk) => { stderr += chunk; });

const waitForJson = async (url) => {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return response.json();
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Browser debugging endpoint did not start: ${stderr.slice(-2000)}`);
};

let socket;
try {
  await waitForJson(`http://127.0.0.1:${debugPort}/json/version`);
  const targetResponse = await fetch(
    `http://127.0.0.1:${debugPort}/json/new?${encodeURIComponent(`http://127.0.0.1:${port}/__browser-smoke.html`)}`,
    { method: "PUT" }
  );
  const target = await targetResponse.json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  const pending = new Map();
  let nextId = 1;
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    });
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  await send("Runtime.enable");
  const deadline = Date.now() + 20_000;
  let result;
  while (Date.now() < deadline) {
    result = await evaluate(`(() => {
      const status = document.documentElement.dataset.browserSmoke;
      if (!status) return null;
      return {
        status,
        details: document.documentElement.dataset.browserSmokeDetails,
        main: Boolean(document.querySelector('#main-app')),
        warningHidden: Boolean(document.querySelector('#file-launch-warning')?.hidden),
        primaryModules: document.querySelectorAll('[data-module-id="sink-smoke"], [data-module-id="ind-smoke"]').length,
        drawer: Boolean(document.querySelector('[data-module-id="drawer-smoke"]')),
        initError: document.body.textContent.includes('Cabinet Master: интерфейс не инициализирован')
      };
    })()`);
    if (result) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(result, "Browser smoke did not finish");
  assert.equal(result.status, "pass", result.details);
  assert.equal(result.main, true);
  assert.equal(result.warningHidden, true);
  assert.equal(result.primaryModules, 2);
  assert.equal(result.drawer, true);
  assert.equal(result.initError, false);
} finally {
  socket?.close();
  child.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => child.once("close", resolve)),
    new Promise((resolve) => setTimeout(() => { child.kill("SIGKILL"); resolve(); }, 2_000))
  ]);
  server.close();
  await rm(profile, { recursive: true, force: true });
}

console.log(`Browser smoke passed with ${executable}.`);
