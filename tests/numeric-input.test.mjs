import assert from "node:assert/strict";
import test from "node:test";
import { bindNumericInputs, numericInputMode } from "../src/ui/numeric-input.js";

function setup() {
  const handlers = {};
  const documentRef = { activeElement: null, addEventListener: (type, handler) => { handlers[type] = handler; } };
  bindNumericInputs({ documentRef, defer: (callback) => callback() });
  const input = (extra = {}) => {
    const attributes = {};
    const node = {
      min: "0", step: "0.1", disabled: false, readOnly: false, selected: 0, attributes,
      hasAttribute: (name) => name in attributes,
      setAttribute: (name, value) => { attributes[name] = value; },
      select() { this.selected += 1; },
      closest() { return this; },
      ...extra
    };
    return node;
  };
  const press = (target, pointerType) => {
    handlers.pointerdown({ target, pointerType });
    if (documentRef.activeElement !== target) { documentRef.activeElement = target; handlers.focusin({ target }); }
    target.selected = 0; // Браузер снимает выделение при отпускании кнопки.
    handlers.click({ target });
  };
  return { documentRef, handlers, input, press };
}

test("whole-number fields get a digit keypad and millimetres get a decimal one", () => {
  assert.equal(numericInputMode({ min: "1", step: "1" }), "numeric");
  assert.equal(numericInputMode({ min: "0", step: "0.1" }), "decimal");
  assert.equal(numericInputMode({ step: "any" }), "decimal");
  assert.equal(numericInputMode({ min: "-5", step: "1" }), null);
});

test("keypad mode is set before focus and never overrides the markup", () => {
  const { handlers, input } = setup();
  const plain = input();
  handlers.pointerdown({ target: plain, pointerType: "touch" });
  assert.equal(plain.attributes.inputmode, "decimal");
  const explicit = input();
  explicit.attributes.inputmode = "numeric";
  handlers.pointerdown({ target: explicit, pointerType: "touch" });
  assert.equal(explicit.attributes.inputmode, "numeric");
});

test("every tap selects the value, while a second mouse click keeps the caret", () => {
  const { input, press } = setup();
  const field = input();
  press(field, "touch");
  assert.equal(field.selected, 1);
  press(field, "touch");
  assert.equal(field.selected, 1);
  const desktop = input();
  press(desktop, "mouse");
  assert.equal(desktop.selected, 1);
  press(desktop, "mouse");
  assert.equal(desktop.selected, 0);
});

test("keyboard focus selects the value; read-only and text fields are left alone", () => {
  const { documentRef, handlers, input } = setup();
  const field = input();
  documentRef.activeElement = field;
  handlers.focusin({ target: field });
  assert.equal(field.selected, 1);
  const readOnly = input({ readOnly: true });
  documentRef.activeElement = readOnly;
  handlers.focusin({ target: readOnly });
  assert.equal(readOnly.selected, 0);
  handlers.focusin({ target: { closest: () => null } });
});
