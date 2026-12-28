import assert from "node:assert/strict";
import test from "node:test";
import { createBrowserIo, decodeBase64DataUrl } from "../src/platform/browser-io.js";

const decode = (value) => Buffer.from(value, "base64").toString("binary");

test("browser IO decodes data URLs and delegates canvas, dialogs and scrolling", () => {
  const calls = [];
  const documentRef = {
    createElement: (tag) => ({ tag }),
    body: { appendChild: () => {} },
    querySelector: (selector) => (selector === "#strip-maps-panel"
      ? { scrollIntoView: (options) => calls.push(["scroll-into-view", selector, options]) }
      : null)
  };
  const windowRef = {
    atob: decode,
    setTimeout: (callback) => callback(),
    alert: (message) => calls.push(["alert", message]),
    confirm: (message) => (calls.push(["confirm", message]), true),
    prompt: (message, initial) => (calls.push(["prompt", message, initial]), "answer"),
    scrollTo: (options) => calls.push(["scroll", options]),
    requestAnimationFrame: (callback) => (calls.push(["frame"]), callback(), 7)
  };
  const io = createBrowserIo({ windowRef, documentRef });
  assert.deepEqual([...decodeBase64DataUrl("data:application/octet-stream;base64,AQID", decode)], [1, 2, 3]);
  assert.deepEqual({ ...io.createCanvas(320, 180) }, { tag: "canvas", width: 320, height: 180 });
  io.alert("hello");
  assert.equal(io.confirm("continue?"), true);
  assert.equal(io.prompt("name", "m1"), "answer");
  io.scrollToTop();
  io.scrollToElement("#strip-maps-panel");
  assert.equal(io.nextFrame(() => calls.push(["callback"])), 7);
  assert.deepEqual(calls, [
    ["alert", "hello"], ["confirm", "continue?"], ["prompt", "name", "m1"],
    ["scroll", { top: 0, behavior: "auto" }],
    ["scroll-into-view", "#strip-maps-panel", { behavior: "auto", block: "start" }],
    ["frame"], ["callback"]
  ]);
});

test("browser IO download and print contracts contain browser side effects", async () => {
  const calls = [];
  const scheduled = [];
  const frameDocument = {
    readyState: "complete",
    open: () => calls.push("open"),
    write: (html) => calls.push(["write", html]),
    close: () => calls.push("close")
  };
  const frameWindow = {
    focus: () => calls.push("focus"),
    print: () => calls.push("print")
  };
  const documentRef = {
    querySelector: () => null,
    createElement: (tag) => {
      if (tag === "iframe") return { style: {}, setAttribute: () => {}, contentDocument: frameDocument, contentWindow: frameWindow };
      if (tag === "a") return { click: () => calls.push("click"), remove: () => calls.push("remove") };
      return { tag };
    },
    body: { appendChild: (node) => calls.push(["append", node]) }
  };
  const windowRef = {
    atob: decode,
    URL: {
      createObjectURL: () => (calls.push("create-url"), "blob:test"),
      revokeObjectURL: (url) => calls.push(["revoke", url])
    },
    setTimeout: (callback, delay) => (scheduled.push([callback, delay]), scheduled.length),
    alert: (message) => calls.push(["alert", message])
  };
  const io = createBrowserIo({ windowRef, documentRef });
  const blob = new Blob(["x"]);
  io.downloadBlob(blob, "project.json");
  assert.equal(calls.includes("click"), true);
  assert.equal(scheduled[0][1], 1000);
  scheduled[0][0]();
  assert.equal(calls.some((entry) => Array.isArray(entry) && entry[0] === "revoke"), true);

  assert.equal(await io.readFileAsText({ text: async () => "project" }), "project");
  assert.equal(io.printHtmlDocument("<h1>PDF</h1>"), true);
  assert.equal(scheduled[1][1], 50);
  scheduled[1][0]();
  assert.deepEqual(calls.slice(-2), ["focus", "print"]);
  const written = calls.find((entry) => Array.isArray(entry) && entry[0] === "write");
  assert.deepEqual(written, ["write", "<h1>PDF</h1>"]);
});
