import assert from "node:assert/strict";
import test from "node:test";
import { calculateBaseDetails } from "../src/domain/details.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { planNesting } from "../src/domain/nesting.js";
import { renderProjectPdfHtml } from "../src/exports/project-pdf-html.js";
import { buildNestingPartLabelPages } from "../src/renderers/labels.js";

const railId = "auto:ind:Планка верхняя";
const project = {
  projectName: "Индукция с планками",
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
  modules: [{ id: "ind", type: "induction", width_mm: 900, height_mm: 780, depth_mm: 580, qty: 1 }]
};

test("induction has three 50 mm top rails matching the calculated bottom width and no roof", () => {
  const details = calculateBaseDetails(project).items;
  const bottom = details.find((item) => item.partName === "Дно");
  const rail = details.find((item) => item.id === railId);
  assert.ok(bottom);
  assert.ok(rail);
  assert.equal(details.some((item) => item.partName === "Крыша"), false);
  assert.deepEqual(
    { width_mm: rail.width_mm, height_mm: rail.height_mm, qty: rail.qty, material: rail.material },
    { width_mm: bottom.width_mm, height_mm: 50, qty: 3, material: bottom.material }
  );
});

test("induction top rails flow through strips, nesting, PDF and part labels", () => {
  const details = calculateExtendedDetails(project);
  assert.equal(details.stripPieces.filter((piece) => piece.detailId === railId).length, 3);
  assert.equal(details.nestingPieces.filter((piece) => piece.detailId === railId).length, 3);
  assert.ok(details.stripPlanning.layouts.some((layout) => layout.cuts.some((cut) => cut.detailId === railId)));

  const nesting = planNesting(details.nestingPieces, project.nesting);
  const placements = nesting.sheets.flatMap((sheet) => sheet.placements).filter((piece) => piece.detailId === railId);
  assert.equal(placements.length, 3);
  assert.ok(placements.every((piece) => piece.width_mm === 50 && piece.height_mm === 867));

  const html = renderProjectPdfHtml({
    project, details,
    settings: { summary: false, details: true, modules: false, strips: true, labels: false }
  });
  assert.match(html, /Планка верхняя/);
  assert.match(html, /867 × 50/);

  const labels = buildNestingPartLabelPages(nesting, project.projectName)
    .filter((label) => label.moduleName === "ind" && label.dimensions === "867\*50");
  assert.equal(labels.length, 3);
  assert.ok(labels.every((label) => label.category === "H"));
});
