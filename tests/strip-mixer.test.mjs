import assert from "node:assert/strict";
import test from "node:test";
import { buildStripMixerDraft, insertPieceFromBuffer, movePiece, movePieceToBuffer, swapPieces, applyStripManualLayout, toStripManualLayout, validateStripMixerDraft, createMixerStrip, deleteMixerStrip } from "../src/domain/strip-mixer.js";
import { planStrips } from "../src/domain/strips.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { groupStripLayouts } from "../src/ui/features/strip-maps.js";
import { readFile } from "node:fs/promises";

const extendedFixture = JSON.parse(await readFile(new URL("./fixtures/extended-project.json", import.meta.url), "utf8"));

const settings = { length_mm: 1000, trimEdge_mm: 10, kerf_mm: 4, layoutMode: "grouped" };
const pieces = [
  { pieceInstanceId: "a:1", detailId: "a", moduleId: "m1", partName: "Полка", partGroup: "horizontal", material: "ЛДСП", stripWidth_mm: 100, cutLength_mm: 400 },
  { pieceInstanceId: "b:1", detailId: "b", moduleId: "m1", partName: "Дно", partGroup: "horizontal", material: "ЛДСП", stripWidth_mm: 100, cutLength_mm: 300 },
  { pieceInstanceId: "c:1", detailId: "c", moduleId: "m1", partName: "Планка", partGroup: "horizontal", material: "ЛДСП", stripWidth_mm: 100, cutLength_mm: 200 },
  { pieceInstanceId: "x:1", detailId: "x", moduleId: "m2", partName: "Полка", partGroup: "horizontal", material: "ЛДСП", stripWidth_mm: 120, cutLength_mm: 500 }
];

function createDraft() {
  const planned = planStrips(pieces, settings);
  return buildStripMixerDraft(planned.layouts, pieces, settings);
}

test("physical copies receive deterministic unique instance ids", () => {
  const result = calculateExtendedDetails(extendedFixture);
  const copies = result.stripPieces.filter((piece) => piece.detailId === "auto:m1:Дно");
  assert.deepEqual(copies.map((piece) => piece.pieceInstanceId), ["auto:m1:Дно:1", "auto:m1:Дно:2"]);
});

test("mixer expands physical strips and validates a complete draft", () => {
  const draft = createDraft();
  assert.equal(draft.sections.length, 2);
  assert.equal(draft.sections[0].strips.length, 1);
  assert.equal(validateStripMixerDraft(draft).valid, true);
});

test("mixer moves details to a buffer and back without losing identity", () => {
  const draft = createDraft();
  const section = draft.sections.find((item) => item.stripWidth_mm === 100);
  const strip = section.strips[0];
  const moved = movePieceToBuffer(draft, section.key, "b:1");
  assert.equal(moved.buffers[section.key][0], "b:1");
  assert.equal(validateStripMixerDraft(moved).valid, false);
  const restored = insertPieceFromBuffer(moved, section.key, "b:1", strip.id, 0);
  assert.equal(validateStripMixerDraft(restored).valid, true);
  assert.equal(restored.sections.find((item) => item.key === section.key).strips[0].cuts[0].pieceInstanceId, "b:1");
});

test("mixer moves and reorders details with kerf-aware lengths", () => {
  const draft = createDraft();
  const section = draft.sections.find((item) => item.stripWidth_mm === 100);
  const strip = section.strips[0];
  const moved = movePiece(draft, section.key, "c:1", strip.id, 0);
  assert.deepEqual(moved.sections.find((item) => item.key === section.key).strips[0].cuts.map((cut) => cut.pieceInstanceId), ["c:1", "a:1", "b:1"]);
  assert.equal(moved.sections.find((item) => item.key === section.key).strips[0].usedLength_mm, 908);
});

test("clicking a second detail swaps two physical pieces", () => {
  const draft = createDraft();
  const section = draft.sections.find((item) => item.stripWidth_mm === 100);
  const swapped = swapPieces(draft, section.key, "a:1", "c:1");
  assert.deepEqual(swapped.sections.find((item) => item.key === section.key).strips[0].cuts.map((cut) => cut.pieceInstanceId), ["c:1", "b:1", "a:1"]);
  assert.deepEqual(draft.sections.find((item) => item.key === section.key).strips[0].cuts.map((cut) => cut.pieceInstanceId), ["a:1", "b:1", "c:1"]);
});

test("mixer operations stay inside a compatible material and width section", () => {
  const draft = createDraft();
  const source = draft.sections.find((item) => item.stripWidth_mm === 100);
  const other = draft.sections.find((item) => item.stripWidth_mm === 120);
  const unchanged = movePiece(draft, source.key, "a:1", other.strips[0].id, 0);
  assert.deepEqual(unchanged.sections.find((item) => item.key === source.key).strips[0].cuts.map((cut) => cut.pieceInstanceId), source.strips[0].cuts.map((cut) => cut.pieceInstanceId));
});

test("mixer can add and remove only an empty strip", () => {
  const draft = createDraft();
  const section = draft.sections.find((item) => item.stripWidth_mm === 100);
  const expanded = createMixerStrip(draft, section.key);
  const added = expanded.sections.find((item) => item.key === section.key).strips.at(-1);
  assert.equal(added.cuts.length, 0);
  assert.equal(deleteMixerStrip(expanded, section.key, added.id).sections.find((item) => item.key === section.key).strips.length, section.strips.length);
  assert.equal(deleteMixerStrip(draft, section.key, section.strips[0].id).sections.find((item) => item.key === section.key).strips.length, section.strips.length);
});

test("manual layout round-trips into strip planning and rejects changed settings", () => {
  const draft = createDraft();
  const section = draft.sections.find((item) => item.stripWidth_mm === 100);
  const strip = section.strips[0];
  const changed = movePiece(draft, section.key, "c:1", strip.id, 0);
  const { layout, validation } = toStripManualLayout(changed);
  assert.equal(validation.valid, true);
  const applied = applyStripManualLayout(pieces, settings, layout);
  assert.equal(applied.valid, true);
  assert.deepEqual(applied.layouts.find((item) => item.stripWidth_mm === 100).cuts.map((cut) => cut.pieceInstanceId), ["c:1", "a:1", "b:1"]);
  assert.equal(applyStripManualLayout(pieces, { ...settings, kerf_mm: 5 }, layout).valid, false);
});

test("a layout with buffered pieces can be saved, restored and reported as an applicable error", () => {
  const draft = createDraft();
  const section = draft.sections.find((item) => item.stripWidth_mm === 100);
  const buffered = movePieceToBuffer(draft, section.key, "b:1");
  const { layout, validation } = toStripManualLayout(buffered);
  assert.equal(validation.valid, false);
  assert.deepEqual(layout.sections.find((item) => item.key === section.key).bufferPieceInstanceIds, ["b:1"]);
  const applied = applyStripManualLayout(pieces, settings, layout);
  assert.equal(applied.applicable, true);
  assert.equal(applied.valid, false);
  const restored = buildStripMixerDraft(applied.layouts, pieces, settings, layout);
  assert.deepEqual(restored.buffers[section.key], ["b:1"]);
});

test("strips with the same pieces group regardless of piece order", () => {
  const layouts = [
    { material: "ЛДСП", stripWidth_mm: 100, usableLength_mm: 980, stripNo: 1, leftover_mm: 72, cuts: [pieces[0], pieces[1], pieces[2]] },
    { material: "ЛДСП", stripWidth_mm: 100, usableLength_mm: 980, stripNo: 2, leftover_mm: 72, cuts: [pieces[2], pieces[0], pieces[1]] }
  ];
  assert.equal(groupStripLayouts(layouts)[0].count, 2);
});
