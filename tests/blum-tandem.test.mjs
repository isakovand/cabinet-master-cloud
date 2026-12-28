import assert from "node:assert/strict";
import test from "node:test";
import { DRAWER_SLIDE_BLUM_TANDEM, DRAWER_TYPE_BLUM_TANDEM } from "../src/config.js";
import { calculateBaseDetails, calculateDrawerParts } from "../src/domain/details.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { normalizeProject } from "../src/domain/project.js";
import { buildDrawerEditorViewModel, renderDrawerEditorHtml } from "../src/ui/features/module-editors.js";

const project = normalizeProject({
  drawerSlideSystem: "grass",
  modules: [{
    id: "m1", width_mm: 600, height_mm: 780, depth_mm: 580,
    drawers: [{ id: "blum-1", depth_mm: 500, height_mm: 140, type: DRAWER_TYPE_BLUM_TANDEM, qty: 1 }]
  }]
});

test("Blum Tandem creates five calculated parts with its own formulas", () => {
  const drawer = project.modules[0].drawers[0];
  assert.deepEqual(calculateDrawerParts(600, drawer, "grass"), {
    isBlumTandem: true,
    bottomWidth: 537,
    bottomDepth: 490,
    frontBackWidth: 525,
    frontBackHeight: 111,
    sideWidth: 490,
    sideHeight: 140
  });
  const parts = calculateBaseDetails(project).items.filter((item) => item.partGroup === "drawer");
  assert.deepEqual(parts.map((item) => [item.partName, item.width_mm, item.height_mm, item.qty]), [
    ["Дно ящика 1", 537, 490, 1],
    ["Перед и задник ящика 1", 525, 111, 2],
    ["Боковина ящика 1", 490, 140, 2]
  ]);
});

test("Blum Tandem side walls carry a 17.1 mm slot with 3 mm extension at each end", () => {
  const details = calculateExtendedDetails(project);
  const sides = details.nestingPieces.filter((piece) => piece.detailId === "auto:m1:drawer:blum-1:side");
  assert.equal(sides.length, 2);
  sides.forEach((side) => {
    assert.equal(side.cutLength_mm, 490);
    assert.equal(side.stripWidth_mm, 140);
    assert.deepEqual(side.drillShapes, [{
    type: "roundedRect",
    x: 111,
    y: -3,
    width: 17.1,
    height: 496,
    radius: 0
    }]);
  });
});

test("Blum Tandem is selectable and asks for the drawer height", () => {
  const model = buildDrawerEditorViewModel(project.modules[0], "grass", calculateDrawerParts);
  assert.ok(model.drawers[0].typeOptions.some(([value, label]) => value === DRAWER_TYPE_BLUM_TANDEM && label === "Blum Tandem"));
  const dtcModel = buildDrawerEditorViewModel(project.modules[0], "dtc", calculateDrawerParts);
  assert.ok(dtcModel.drawers[0].typeOptions.some(([value]) => value === DRAWER_TYPE_BLUM_TANDEM));
  const html = renderDrawerEditorHtml(model, true);
  assert.match(html, /data-drawer-field="height_mm"/);
  assert.match(html, /Перед и задник: 525×111 мм · 2 шт\./);
  assert.match(html, /Боковины: 490×140 мм · 2 шт\./);
});

test("два ящика Blum Tandem дают два дна, четыре боковины и четыре поперечные детали", () => {
  const cabinet = { ...project.modules[0], drawers: [{ ...project.modules[0].drawers[0], qty: 2 }] };
  const html = renderDrawerEditorHtml(buildDrawerEditorViewModel(cabinet, "grass", calculateDrawerParts), true);
  assert.match(html, /Дно: 537×490 мм · 2 шт/);
  assert.match(html, /Перед и задник: 525×111 мм · 4 шт/);
  assert.match(html, /Боковины: 490×140 мм · 4 шт/);
  const pieces = calculateExtendedDetails({ ...project, modules: [cabinet] }).stripPieces;
  assert.equal(pieces.filter(p => p.partGroup === "drawer").length, 10);
});

test("Blum Tandem remains selected as the project drawer system", () => {
  const restored = normalizeProject({ drawerSlideSystem: DRAWER_SLIDE_BLUM_TANDEM });
  assert.equal(restored.drawerSlideSystem, DRAWER_SLIDE_BLUM_TANDEM);
});
