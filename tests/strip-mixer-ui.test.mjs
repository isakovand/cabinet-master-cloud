import assert from "node:assert/strict";
import test from "node:test";
import { bindStripMixerInsertActions, renderStripMixerCut } from "../src/ui/features/strip-mixer.js";

function insertButton(stripId, position) {
  return {
    dataset: { mixerStripId: stripId, mixerPosition: String(position) },
    listeners: new Map(),
    addEventListener(type, handler) { this.listeners.set(type, handler); },
    click(event) { this.listeners.get("click")?.(event); }
  };
}

test("mixer plus buttons invoke insertion directly with strip and position", () => {
  const between = insertButton("strip:1", 2);
  const atEnd = insertButton("strip:2", 5);
  const content = { querySelectorAll: () => [between, atEnd] };
  const calls = [];
  const eventCalls = [];

  bindStripMixerInsertActions(content, (stripId, position) => calls.push([stripId, position]));
  between.click({ preventDefault: () => eventCalls.push("prevented"), stopPropagation: () => eventCalls.push("stopped") });
  atEnd.click({ preventDefault: () => eventCalls.push("prevented"), stopPropagation: () => eventCalls.push("stopped") });

  assert.deepEqual(calls, [["strip:1", 2], ["strip:2", 5]]);
  assert.deepEqual(eventCalls, ["prevented", "stopped", "prevented", "stopped"]);
});

test("mixer plus markup carries an insertion target between details", () => {
  const html = renderStripMixerCut({ pieceInstanceId: "piece:1", cutLength_mm: 420, partName: "Полка", title: "Полка", index: 0 }, { id: "strip:1" }, true);
  assert.match(html, /data-mixer-insert/);
  assert.match(html, /data-mixer-position="0"/);
});
