import test from "node:test";
import assert from "node:assert/strict";
import { calculateDrawerParts } from "../src/domain/details.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { applyDrawerSet, buildDrawerSet, drawerSectionProblems, drawerSetScheme, drillingExportProblems, relinkDrawerSet } from "../src/domain/drawer-sets.js";
import { defaultDrawerSection, drawerSpace, facadeSpace, setSectionWidth } from "../src/domain/sections.js";
import { drillingFaces, sectionLayout, setSectionShelfCount } from "../src/domain/section-shelves.js";
import { moduleGeometry, renderModuleIsometric } from "../src/renderers/module-isometric.js";
import { renderProjectDrillingPages } from "../src/exports/project-drilling-pages.js";
import { renderSectionShelvesPdfPage } from "../src/exports/project-pdf-html.js";

// Шкаф 1000 мм, части 300 / 649 при плите 17 мм.
const cabinet = (extra = {}) => ({ id: "m1", type: "cabinet", width_mm: 1000, height_mm: 800, depth_mm: 580, qty: 1,
  shelves_count: 0, partitions_count: 1, sectionWidths_mm: [300, null], shelfGuides: [], shelfGuidesEnabled: false, drawers: [], ...extra });
const project = (module, system = "grass") => ({ materialThickness_mm: 17, backPanelThickness_mm: 3, backPanelInset_mm: 0, backPanelEnabled: false,
  drawerSlideSystem: system, strip: { length_mm: 2750, trimEdge_mm: 10, kerf_mm: 4 }, modules: [module], customDetails: [] });
const withSet = (section, inset = false) => {
  const m = cabinet({ drawerSection: section }), p = project(m);
  const result = buildDrawerSet(m, p, null, { scheme: drawerSetScheme(m, p, { count: 3, inset }) });
  assert.equal(result.error, undefined);
  applyDrawerSet(m, result.module);
  return { m, p, plan: result.plan };
};
const bottoms = p => calculateExtendedDetails(p).items.filter(item => item.partName.startsWith("Дно ящика")).map(item => item.width_mm);

test("drawers across a partition stop every cutting export until a part is chosen", () => {
  const m = cabinet({ drawers: [{ id: "d", type: "low", depth_mm: 500, qty: 1 }] }), p = project(m);
  assert.equal(bottoms(p)[0], 909); // прежний расчёт на всю ширину
  assert.match(drawerSectionProblems(m, p, null)[0], /пересекают перегородку/);
  assert.match(drillingExportProblems(m, p, null)[0], /пересекают перегородку/);
  assert.match(buildDrawerSet(m, p, null, { scheme: drawerSetScheme(m, p) }).error, /Выберите часть/);
  m.drawerSection = 1;
  assert.deepEqual(drillingExportProblems(m, p, null), []);
  assert.equal(bottoms(p)[0], 592); // 649 + 2*17 - 91
  m.drawerSection = 0;
  assert.equal(bottoms(p)[0], 243);
});

test("a set in either part is sized, drilled and drawn inside that part", () => {
  for (const section of [0, 1]) {
    const { m, p } = withSet(section);
    const { x, width } = sectionLayout(m, 17)[section];
    assert.equal(bottoms(p)[0], calculateDrawerParts(width + 34, m.drawers[0], "grass").bottomWidth);
    assert.ok(bottoms(p).every(value => value < width));
    const guides = Object.fromEntries(drillingFaces(m, p).map(face => [face.key, face.points.filter(point => point.kind === "guide")]));
    const [near, far, idle, idle2] = section ? ["right", "partition1-right", "left", "partition1-left"] : ["left", "partition1-left", "right", "partition1-right"];
    assert.ok(guides[near].length);
    assert.deepEqual(guides[far].map(point => Math.round((point.y + 17) * 10)), guides[near].map(point => Math.round(point.y * 10)));
    assert.equal(guides[idle].length + guides[idle2].length, 0);
    const pieces = calculateExtendedDetails(p).nestingPieces;
    assert.equal(pieces.find(piece => piece.partName === (section ? "Левая боковина" : "Правая боковина")).drillPoints.length, 0);
    assert.equal(pieces.find(piece => piece.partName === "Внутренняя перегородка").drillPoints.length, guides[near].length);
    const g = moduleGeometry(m, p, null);
    assert.equal(g.drawers.length, 3);
    assert.deepEqual([g.space.x, g.space.width], [x - 17, width + 34]);
    assert.match(renderModuleIsometric(m, p, null), /drawer-bottom/);
    assert.match(renderProjectDrillingPages(p), /data-drill-kind="guide"/);
    assert.match(renderSectionShelvesPdfPage(m, p), /Перегородка, сторона/);
  }
});

test("fronts cover their own part", () => {
  const overlay = withSet(0).plan, inset = withSet(1, true).plan;
  assert.deepEqual([overlay.left, overlay.width], [0, 325.5]); // боковина 17 + 300 + половина перегородки
  assert.deepEqual([inset.left, inset.width], [336, 645]); // 649 минус зазоры 2 + 2
  assert.equal(facadeSpace(cabinet({ drawerSection: 1 }), { rows: [{ height: 800, guide: false }] }, 17).width, 1000);
});

test("shelves in the drawers' part are obstacles, in the other part they are not", () => {
  const { m, p } = withSet(1);
  setSectionShelfCount(m, 0, 3);
  assert.equal(relinkDrawerSet(m, p, null).error, undefined);
  assert.deepEqual(drillingExportProblems(m, p, null), []);
  setSectionShelfCount(m, 1, 3);
  assert.ok(drillingExportProblems(m, p, null).length);
});

test("default part, narrow part and cabinets without partitions", () => {
  assert.equal(defaultDrawerSection(cabinet(), 17), 1);
  assert.equal(defaultDrawerSection(cabinet({ sectionShelves: { 1: { count: 2 } } }), 17), 0);
  const m = cabinet({ drawerSection: 0 }), p = project(m);
  setSectionWidth(m, p, 0, 50);
  assert.match(buildDrawerSet(m, p, null, { scheme: drawerSetScheme(m, p) }).error, /слишком узкая/);
  const plain = cabinet({ partitions_count: 0, drawerSection: 1 });
  assert.deepEqual(drawerSpace(plain, 17), { x: 0, width: 1000 });
  assert.deepEqual(drawerSectionProblems({ ...plain, drawers: [{ type: "low", depth_mm: 500 }] }, project(plain), null), []);
});
