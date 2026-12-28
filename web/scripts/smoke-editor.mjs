import assert from 'node:assert/strict';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const baseUrl = new URL(process.env.SMOKE_BASE_URL || 'http://localhost:3000');
const smokeLogin = process.env.CM_SMOKE_LOGIN || 'browser-smoke';
const smokePassword = process.env.CM_SMOKE_PASSWORD;
if (!smokePassword) throw new Error('CM_SMOKE_PASSWORD is required for the authenticated editor smoke.');
const candidates = [
  process.env.CHROME_PATH,
  '/Applications/Yandex.app/Contents/MacOS/Yandex',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].filter(Boolean);

let executable = null;
for (const candidate of candidates) {
  try {
    await access(candidate);
    executable = candidate;
    break;
  } catch {}
}
if (!executable) throw new Error('Chromium browser not found. Set CHROME_PATH.');

async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function waitForJson(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return response.json();
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Browser debugging endpoint did not start: ${lastError || url}`);
}

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.socket.addEventListener('open', resolve, { once: true });
      this.socket.addEventListener('error', reject, { once: true });
      this.socket.addEventListener('message', (event) => {
        const message = JSON.parse(String(event.data));
        if (!message.id) return;
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) pending.reject(new Error(message.error.message));
        else pending.resolve(message.result);
      });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.socket.close();
  }
}

async function evaluate(client, expression) {
  const result = await client.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Runtime.evaluate failed');
  return result.result.value;
}

async function waitFor(client, expression, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  let value;
  while (Date.now() < deadline) {
    value = await evaluate(client, expression);
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Timed out waiting for browser condition: ${expression}; last value: ${JSON.stringify(value)}`);
}

const projectName = `Browser smoke ${Date.now()}`;
const login = await fetch(new URL('/api/auth/login', baseUrl), {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: baseUrl.origin },
  body: JSON.stringify({ login: smokeLogin, password: smokePassword })
});
assert.equal(login.status, 204, `Login failed: ${login.status} ${await login.text()}`);
const sessionCookie = login.headers.get('set-cookie')?.split(';')[0];
assert.ok(sessionCookie, 'Login did not return a session cookie');
const created = await fetch(new URL('/api/projects', baseUrl), {
  method: 'POST',
  headers: { 'content-type': 'application/json', origin: baseUrl.origin, cookie: sessionCookie },
  body: JSON.stringify({ name: projectName })
});
const createdBody = await created.text();
assert.equal(created.status, 201, `Project seed failed: ${created.status} ${createdBody}`);
const project = JSON.parse(createdBody);

const port = await freePort();
const profile = await mkdtemp(join(tmpdir(), 'cabinet-editor-smoke-'));
const child = spawn(executable, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${profile}`,
  '--no-first-run',
  'about:blank'
], { stdio: 'ignore' });

let client;
try {
  await waitForJson(`http://127.0.0.1:${port}/json/version`);
  const targetResponse = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' });
  assert.equal(targetResponse.ok, true, `Cannot create browser target: ${targetResponse.status}`);
  const target = await targetResponse.json();
  client = new CdpClient(target.webSocketDebuggerUrl);
  await client.open();
  await client.send('Runtime.enable');
  await client.send('Network.enable');
  await client.send('Network.setCookie', {
    name: 'cm_session',
    value: sessionCookie.slice(sessionCookie.indexOf('=') + 1),
    url: baseUrl.origin,
    httpOnly: true,
    sameSite: 'Lax'
  });
  await client.send('Page.enable');
  await client.send('Page.navigate', { url: new URL(`/projects/${project.id}`, baseUrl).href });

  const defaults = await waitFor(client, `(() => {
    const name = document.querySelector('#project-name');
    const thickness = document.querySelector('#material-thickness');
    const host = document.querySelector('[data-editor-shell-insertions]');
    return name?.value && thickness?.value && host ? {
      name: name.value,
      thickness: thickness.value,
      insertions: Number(host.dataset.editorShellInsertions)
    } : null;
  })()`);
  assert.equal(defaults.name, projectName);
  assert.ok(Number(defaults.thickness) > 0, 'Material thickness must contain its default');
  assert.equal(defaults.insertions, 1, 'Editor DOM must be inserted exactly once');

  const modalOpened = await evaluate(client, `(() => {
    document.querySelector('#add-module-top').click();
    return !document.querySelector('#module-modal').hidden;
  })()`);
  assert.equal(modalOpened, true, 'Add-module button must open the real modal');

  await evaluate(client, `(() => {
    const values = { '#modal-id': 'browser-smoke-module', '#modal-width': '600', '#modal-height': '780', '#modal-depth': '580' };
    for (const [selector, value] of Object.entries(values)) {
      const input = document.querySelector(selector);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    document.querySelector('#module-modal-form').requestSubmit();
  })()`);

  const result = await waitFor(client, `(() => {
    const card = document.querySelector('[data-module-id="browser-smoke-module"]');
    const status = document.querySelector('.cloud-save-state')?.textContent?.trim();
    const host = document.querySelector('[data-editor-shell-insertions]');
    return card && status === 'Сохранено' ? {
      card: true,
      status,
      insertions: Number(host?.dataset.editorShellInsertions || 0),
      projectName: document.querySelector('#project-name')?.value,
      thickness: document.querySelector('#material-thickness')?.value
    } : null;
  })()`, 20_000);
  assert.equal(result.card, true);
  assert.equal(result.status, 'Сохранено');
  assert.equal(result.insertions, 1, 'React must not replace the editor DOM after state updates');
  assert.equal(result.projectName, projectName);
  assert.ok(Number(result.thickness) > 0);
  console.log(`Cloud editor smoke passed with ${executable}.`);
} finally {
  client?.close();
  child.kill('SIGTERM');
  await new Promise((resolve) => child.once('close', resolve));
  await fetch(new URL(`/api/projects/${project.id}`, baseUrl), {
    method: 'DELETE',
    headers: { origin: baseUrl.origin, 'content-type': 'application/json', cookie: sessionCookie }
  }).catch(() => {});
  await rm(profile, { recursive: true, force: true });
}
