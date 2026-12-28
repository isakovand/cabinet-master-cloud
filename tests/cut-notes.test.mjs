import assert from "node:assert/strict";
import test from "node:test";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { createDefaultProject } from "../src/domain/project.js";
import { buildCutNotes } from "../src/exports/cut-notes.js";

test("примечания считают полки по экземплярам и исключают снятые с расчёта", () => {
  const project = {
    ...createDefaultProject(),
    modules: [
      { id: "m1", width_mm: 600, height_mm: 720, depth_mm: 580, shelves_count: 2, qty: 2 },
      { id: "m2", width_mm: 450, height_mm: 720, depth_mm: 580, shelves_count: 1 }
    ],
    excludedDetailIds: ["auto:m2:Полка"]
  };
  const notes = buildCutNotes("Кухня", calculateExtendedDetails(project));
  assert.match(notes, /Полок к распилу — 4 шт\./);
  assert.match(notes, /Полок, которым нужно изменить размер — 4 шт\./);
  assert.match(notes, /m1 · 4 шт\. · 567 × 575 мм → 567 × 570 мм/);
  assert.doesNotMatch(notes, /m2/);
});
