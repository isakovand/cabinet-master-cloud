import assert from "node:assert/strict";
import test from "node:test";

test("browser entry module loads with the static DOM contract", async () => {
  const storage = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key)
    },
    setTimeout
  };
  globalThis.document = {
    readyState: "complete",
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };
  const originalError = console.error;
  console.error = () => {};
  try {
    await import(`../src/app.js?smoke=${Date.now()}`);
    assert.ok(true);
  } finally {
    console.error = originalError;
    delete globalThis.window;
    delete globalThis.document;
  }
});
