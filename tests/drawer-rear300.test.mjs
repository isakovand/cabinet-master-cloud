import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { DRAWER_TYPE_REAR_300 } from "../src/config.js";
import { deserializeProjectDocument, serializeProjectDocument } from "../src/data/project-document.js";
import { calculateBaseDetails, calculateDrawerParts } from "../src/domain/details.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { planNesting } from "../src/domain/nesting.js";
import { normalizeProject } from "../src/domain/project.js";
import { renderProjectPdfHtml } from "../src/exports/project-pdf-html.js";
import { buildNestingPartLabelPages } from "../src/renderers/labels.js";
import { buildDrawerEditorViewModel, renderDrawerEditorHtml } from "../src/ui/features/module-editors.js";

const fixtures = JSON.parse(await readFile(new URL("./fixtures/drawer-rear300-projects.json", import.meta.url), "utf8"));
const golden = JSON.parse(await readFile(new URL("./golden/drawer-rear300.json", import.meta.url), "utf8"));
const nestingSettings = {
  sheetWidth_mm: 1220, sheetLength_mm: 2440, toolDiameter_mm: 5,
  marginTop_mm: 30, marginRight_mm: 30, marginBottom_mm: 30, marginLeft_mm: 30,
  allowMixedDepths: false, depthTolerance_mm: 0
};

test("rear300 golden preserves DTC and Grass bottom formulas and sets only rear height", () => {
  const actual = Object.fromEntries(Object.entries(fixtures).map(([system, rawProject]) => {
    const project = normalizeProject(rawProject);
    const drawer = project.modules[0].drawers[0];
    const calculated = calculateDrawerParts(project.modules[0].width_mm, drawer, system);
    const parts = calculateBaseDetails(project).items
      .filter((item) => item.partGroup === "drawer")
      .map((item) => `${item.partName}:${item.width_mm}x${item.height_mm}:${item.qty}`);
    return [system, { type: drawer.type, calculated, parts }];
  }));
  assert.deepEqual(actual, golden);
});

test("existing low, medium and high rear heights remain unchanged", () => {
  assert.equal(calculateDrawerParts(600, { depth_mm: 550, type: "low" }, "dtc").rearHeight, 63);
  assert.equal(calculateDrawerParts(600, { depth_mm: 550, type: "high" }, "dtc").rearHeight, 148);
  assert.equal(calculateDrawerParts(800, { depth_mm: 500, type: "low" }, "grass").rearHeight, 84);
  assert.equal(calculateDrawerParts(800, { depth_mm: 500, type: "medium" }, "grass").rearHeight, 116);
  assert.equal(calculateDrawerParts(800, { depth_mm: 500, type: "high" }, "grass").rearHeight, 185);
});

test("rear300 is available and selected in both drawer editor systems", () => {
  for (const [system, rawProject] of Object.entries(fixtures)) {
    const project = normalizeProject(rawProject);
    const model = buildDrawerEditorViewModel(project.modules[0], system, calculateDrawerParts);
    assert.ok(model.drawers[0].typeOptions.some(([value, label]) => value === DRAWER_TYPE_REAR_300 && label === "300 мм"));
    const html = renderDrawerEditorHtml(model, true);
    assert.match(html, /<option value="rear300" selected>300 мм<\/option>/);
    assert.match(html, /Спинка: \d+×300 мм/);
  }
});

test("rear300 round-trips and flows through details, cut, nesting, PDF and labels for both systems", () => {
  for (const [system, rawProject] of Object.entries(fixtures)) {
    const restored = deserializeProjectDocument(serializeProjectDocument(rawProject)).data;
    assert.equal(restored.modules[0].drawers[0].type, DRAWER_TYPE_REAR_300);
    const project = { ...restored, nesting: nestingSettings };
    const details = calculateExtendedDetails(project);
    const drawerId = project.modules[0].drawers[0].id;
    const rearId = `auto:${project.modules[0].id}:drawer:${drawerId}:rear`;
    const rear = details.items.find((item) => item.id === rearId);
    assert.equal(rear.partName, "Спинка ящика 1", system);
    assert.equal(rear.height_mm, 300, system);
    assert.equal(details.stripPieces.filter((piece) => piece.detailId === rearId).length, 1, system);
    assert.ok(details.stripPlanning.layouts.some((layout) => layout.cuts.some((cut) => cut.detailId === rearId)), system);
    assert.equal(details.nestingPieces.filter((piece) => piece.detailId === rearId).length, 1, system);

    const nesting = planNesting(details.nestingPieces, nestingSettings);
    const placement = nesting.sheets.flatMap((sheet) => sheet.placements).find((piece) => piece.detailId === rearId);
    assert.equal(placement.width_mm, 300, system);
    const html = renderProjectPdfHtml({
      project, details,
      settings: { summary: false, details: true, modules: false, strips: true, labels: false }
    });
    assert.match(html, new RegExp(`${rear.width_mm} × 300`));
    const labels = buildNestingPartLabelPages(nesting, project.projectName);
    assert.ok(labels.some((label) => label.moduleName === project.modules[0].id && label.dimensions === `${rear.width_mm}*300`), system);
  }
});

test("legacy drawer types and unknown values retain backward-compatible normalization", () => {
  const grass = normalizeProject({ drawerSlideSystem: "grass", modules: [{ drawers: [
    { type: "low" }, { type: "medium" }, { type: "high" }, { type: "rear300" }, { type: "future" }
  ] }] });
  assert.deepEqual(grass.modules[0].drawers.map((drawer) => drawer.type), ["low", "medium", "high", "rear300", "low"]);
  const dtc = normalizeProject({ drawerSlideSystem: "dtc", modules: [{ drawers: [
    { type: "low" }, { type: "high" }, { type: "rear300" }, { type: "medium" }
  ] }] });
  assert.deepEqual(dtc.modules[0].drawers.map((drawer) => drawer.type), ["low", "high", "rear300", "low"]);
});

test("пользовательский тип применяет вручную заданные параметры расчёта", () => {
  const customType = "custom:9b2e3f45-5a53-4dc8-b94b-5f9b41940f33:dtc";
  const project = normalizeProject({ drawerSlideSystem: customType, modules: [{ width_mm: 800, drawers: [{ type: "medium" }] }] });
  assert.equal(project.drawerSlideSystem, customType);
  assert.equal(project.modules[0].drawers[0].type, "medium");
  const settings = {
    bottomWidthReductionMm: 88, bottomDepthReductionMm: 22, rearWidthReductionMm: 95,
    lowRearHeightMm: 80, mediumRearHeightMm: 120, highRearHeightMm: 190
  };
  assert.deepEqual(calculateDrawerParts(800, project.modules[0].drawers[0], customType, settings), {
    bottomWidth: 712, bottomDepth: 528, rearWidth: 705, rearHeight: 120
  });
  const details = calculateBaseDetails(project, { drawerSlideSettings: settings }).items.filter((item) => item.partGroup === "drawer");
  assert.ok(details.some((item) => item.width_mm === 712 && item.height_mm === 528));
  assert.ok(details.some((item) => item.width_mm === 705 && item.height_mm === 120));
});
