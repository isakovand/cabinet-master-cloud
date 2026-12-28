import assert from "node:assert/strict";
import test from "node:test";
import { deserializeProjectDocument, serializeProjectDocument } from "../src/data/project-document.js";
import { calculateBaseDetails } from "../src/domain/details.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { planNesting } from "../src/domain/nesting.js";
import { renderProjectPdfHtml } from "../src/exports/project-pdf-html.js";
import { buildNestingPartLabelPages } from "../src/renderers/labels.js";

const railId = "auto:sink:Планка верхняя";
const project = {
  projectName: "Мойка с планками",
  materialThickness_mm: 16.5,
  backPanelThickness_mm: 5,
  backPanelInset_mm: 2,
  backPanelEnabled: true,
  strip: { length_mm: 2440, trimEdge_mm: 10, kerf_mm: 4, layoutMode: "grouped" },
  nesting: {
    sheetWidth_mm: 1220, sheetLength_mm: 2440, toolDiameter_mm: 5,
    marginTop_mm: 30, marginRight_mm: 30, marginBottom_mm: 30, marginLeft_mm: 30,
    allowMixedDepths: false, depthTolerance_mm: 0
  },
  modules: [{ id: "sink", type: "sink", width_mm: 800, height_mm: 780, depth_mm: 580, qty: 1 }]
};

test("sink has two 120 mm top rails matching the calculated bottom width and no roof", () => {
  const details = calculateBaseDetails(project).items;
  const bottom = details.find((item) => item.partName === "Дно");
  const rail = details.find((item) => item.id === railId);
  assert.ok(bottom);
  assert.ok(rail);
  assert.equal(details.some((item) => item.partName === "Крыша"), false);
  assert.deepEqual(
    { width_mm: rail.width_mm, height_mm: rail.height_mm, qty: rail.qty, material: rail.material },
    { width_mm: bottom.width_mm, height_mm: 120, qty: 2, material: bottom.material }
  );
});

test("sink top rails flow through strips, nesting, PDF and part labels", () => {
  const details = calculateExtendedDetails(project);
  assert.equal(details.stripPieces.filter((piece) => piece.detailId === railId).length, 2);
  assert.equal(details.nestingPieces.filter((piece) => piece.detailId === railId).length, 2);
  assert.ok(details.stripPlanning.layouts.some((layout) => layout.cuts.some((cut) => cut.detailId === railId)));

  const nesting = planNesting(details.nestingPieces, project.nesting);
  const railPlacements = nesting.sheets.flatMap((sheet) => sheet.placements).filter((piece) => piece.detailId === railId);
  assert.equal(railPlacements.length, 2);
  assert.ok(railPlacements.every((piece) => piece.width_mm === 120 && piece.height_mm === 767));

  const html = renderProjectPdfHtml({
    project, details,
    settings: { summary: false, details: true, modules: false, strips: true, labels: false }
  });
  assert.match(html, /Планка верхняя/);
  assert.match(html, /767 × 120/);

  const railLabels = buildNestingPartLabelPages(nesting, project.projectName)
    .filter((label) => label.moduleName === "sink" && label.dimensions === "767\*120");
  assert.equal(railLabels.length, 2);
  assert.ok(railLabels.every((label) => label.category === "H"));
});

test("sink top rail supports overrides, exclusions and schema-v2 round-trip", () => {
  const changed = {
    ...project,
    detailOverrides: { [railId]: { width_mm: 700, height_mm: 120, qty: 4 } },
    excludedDetailIds: [railId]
  };
  const restored = deserializeProjectDocument(serializeProjectDocument(changed)).data;
  const excluded = calculateExtendedDetails(restored);
  assert.deepEqual(excluded.validExcludedDetailIds, [railId]);
  assert.equal(excluded.items.some((item) => item.id === railId), false);

  const included = calculateExtendedDetails({ ...restored, excludedDetailIds: [] });
  const rail = included.items.find((item) => item.id === railId);
  assert.deepEqual({ width_mm: rail.width_mm, height_mm: rail.height_mm, qty: rail.qty }, { width_mm: 700, height_mm: 120, qty: 4 });
});
