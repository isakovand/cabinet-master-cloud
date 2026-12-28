import assert from "node:assert/strict";
import test from "node:test";
import { bindCustomDetailController } from "../src/ui/controllers/custom-detail-controller.js";
import { createEventElement } from "./helpers/dom-harness.mjs";

test("custom detail submit event validates and appends a detail", () => {
  const form = createEventElement({ resetCalls: 0, reset() { this.resetCalls += 1; } });
  const elements = {
    customDetailForm: form,
    customDetailName: createEventElement({ value: "Фасад" }),
    customDetailGroup: createEventElement({ value: "horizontal" }),
    customDetailWidth: createEventElement({ value: "500" }),
    customDetailHeight: createEventElement({ value: "300" }),
    customDetailQty: createEventElement({ value: "2" })
  };
  const state = { materialThickness_mm: 16.5, strip: { length_mm: 2440, trimEdge_mm: 10 }, customDetails: [] };
  const calls = [];
  bindCustomDetailController({
    elements, state,
    save: () => calls.push("save"), refresh: () => calls.push("refresh"),
    helpers: {
      createCustomDetailId: () => "custom:test",
      materialLabel: (name, thickness) => `${name} ${thickness} мм`,
      sanitizeCustomDetail: (detail) => ({ ...detail, source: "custom" }),
      setInputError: (element, message) => { element.error = message; }
    }
  });
  const event = form.dispatch("submit");
  assert.equal(event.defaultPrevented, true);
  assert.deepEqual(state.customDetails, [{
    id: "custom:test", moduleId: "ручная", partName: "Фасад", partGroup: "horizontal",
    width_mm: 500, height_mm: 300, qty: 2, material: "ЛДСП 16.5 мм", source: "custom"
  }]);
  assert.equal(form.resetCalls, 1);
  assert.deepEqual(calls, ["save", "refresh"]);
});
