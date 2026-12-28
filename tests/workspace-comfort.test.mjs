import assert from "node:assert/strict";
import test from "node:test";
import { bindFloatingAddButton, bindKeyboardShortcuts, historyShortcut } from "../src/ui/workspace-comfort.js";

const key = (extra) => ({ key: "", code: "", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, target: null, preventDefault() { this.prevented = true; }, ...extra });

function setup({ pageHidden = false, modalHidden = true, overlay = false, undoDisabled = false } = {}) {
  const clicks = [];
  const undo = { disabled: undoDisabled, click: () => clicks.push("undo") };
  const nodes = {
    "#visual-page": { hidden: pageHidden, querySelector: (selector) => selector.includes('"undo"') ? undo : null },
    "#module-modal": { hidden: modalHidden },
    "#module-modal-close": { click: () => clicks.push("close") }
  };
  let handler;
  bindKeyboardShortcuts({ documentRef: {
    addEventListener: (_type, callback) => { handler = callback; },
    querySelector: (selector) => nodes[selector] ?? (overlay && selector.includes("dialog[open]") ? {} : null)
  } });
  return { clicks, press: (event) => handler(event) };
}

test("undo and redo shortcuts work by physical key in any keyboard layout", () => {
  assert.equal(historyShortcut(key({ key: "я", code: "KeyZ", ctrlKey: true })), "undo");
  assert.equal(historyShortcut(key({ code: "KeyZ", metaKey: true, shiftKey: true })), "redo");
  assert.equal(historyShortcut(key({ code: "KeyY", ctrlKey: true })), "redo");
  assert.equal(historyShortcut(key({ code: "KeyZ" })), null);
  assert.equal(historyShortcut(key({ code: "KeyZ", ctrlKey: true, altKey: true })), null);
});

test("Ctrl+Z undoes a project edit only on the visual page outside text fields and dialogs", () => {
  const event = key({ code: "KeyZ", ctrlKey: true });
  const active = setup();
  active.press(event);
  assert.deepEqual(active.clicks, ["undo"]);
  assert.equal(event.prevented, true);
  for (const options of [{ pageHidden: true }, { overlay: true }, { undoDisabled: true }]) {
    const page = setup(options);
    page.press(key({ code: "KeyZ", ctrlKey: true }));
    assert.deepEqual(page.clicks, []);
  }
  const typing = setup();
  const inField = key({ code: "KeyZ", ctrlKey: true, target: { closest: () => ({}) } });
  typing.press(inField);
  assert.deepEqual(typing.clicks, []);
  assert.equal(inField.prevented, undefined);
});

test("Escape closes only an open dialog", () => {
  const open = setup({ modalHidden: false });
  open.press(key({ key: "Escape" }));
  assert.deepEqual(open.clicks, ["close"]);
  const closed = setup();
  closed.press(key({ key: "Escape" }));
  assert.deepEqual(closed.clicks, []);
});

test("floating add button hides while the main button is on screen", () => {
  const states = [];
  let notify;
  const nodes = { "#add-module": {}, "#add-module-fab": { classList: { toggle: (name, on) => states.push([name, on]) } } };
  class Observer { constructor(callback) { notify = callback; } observe(node) { assert.equal(node, nodes["#add-module"]); } }
  bindFloatingAddButton({ documentRef: { querySelector: (selector) => nodes[selector] }, Observer });
  notify([{ isIntersecting: true }]);
  notify([{ isIntersecting: false }]);
  assert.deepEqual(states, [["is-redundant", true], ["is-redundant", false]]);
});
