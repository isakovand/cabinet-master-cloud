import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calculateBaseDetails } from "../src/domain/details.js";
import { planNesting } from "../src/domain/nesting.js";
import { planStrips } from "../src/domain/strips.js";

const readJson = async (relativePath) => JSON.parse(await readFile(new URL(relativePath, import.meta.url), "utf8"));
const projects = await readJson("./fixtures/projects.json");
const planning = await readJson("./fixtures/planning.json");
const golden = await readJson("./golden/results.json");

const partKey = (part) => `${part.partName}:${part.width_mm}x${part.height_mm}:${part.qty}`;

test("golden: generated details for supported module types", () => {
  const actual = Object.fromEntries(Object.entries(projects).map(([name, project]) => {
    const result = calculateBaseDetails(project);
    return [name, { parts: result.items.map(partKey), warnings: result.warnings }];
  }));
  assert.deepEqual(actual, golden.details);
});

test("golden: grouped strip planning", () => {
  const result = planStrips(planning.pieces, planning.stripSettings);
  const actual = {
    requirements: result.requirements.map((item) => `${item.stripWidth_mm}:${item.stripsCount}:${item.piecesCount}:${item.totalWaste_mm}`),
    layouts: result.layouts.map((layout) => `${layout.stripWidth_mm}#${layout.stripNo}:${layout.cuts.map((cut) => cut.detailId).join(",")}:${layout.leftover_mm}`)
  };
  assert.deepEqual(actual, golden.strips);
});

test("golden: nesting placement and oversize warning", () => {
  const result = planNesting(planning.pieces, planning.nestingSettings);
  const oversize = planNesting([planning.oversizePiece], planning.nestingSettings);
  const actual = {
    sheets: result.sheets.map((sheet) => `${sheet.depth_mm}:${sheet.columnCount}:${sheet.placements.map((piece) => `${piece.detailId}@${piece.column},${piece.x_mm},${piece.y_mm}`).join(";")}:${sheet.utilizationPercent}`),
    warnings: result.warnings,
    oversizeWarnings: oversize.warnings
  };
  assert.deepEqual(actual, golden.nesting);
});
