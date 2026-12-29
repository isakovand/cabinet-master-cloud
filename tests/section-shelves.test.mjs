import test from "node:test";
import assert from "node:assert/strict";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { planNesting } from "../src/domain/nesting.js";
import { calculateShelfDrilling } from "../src/domain/drilling.js";
import { drillingExportProblems } from "../src/domain/drawer-sets.js";
import {
  drillingFaces, equalizeSectionShelves, moveSectionShelf, sectionLayout, sectionShelfProblems,
  partitionLayout, setSectionWidth, setSectionShelfCount, setSectionShelfMode, splitCommonShelves
} from "../src/domain/section-shelves.js";
import { renderModuleIsometric } from "../src/renderers/module-isometric.js";
import { renderProjectDrillingPages } from "../src/exports/project-drilling-pages.js";
import { renderSectionShelvesPdfPage } from "../src/exports/project-pdf-html.js";
import { buildDrillingFaceSvg } from "../src/exports/shelf-side-svg.js";
import { sectionShelvesHtml } from "../src/ui/features/section-shelves.js";

const cabinet = (extra = {}) => ({ id: "m1", type: "cabinet", width_mm: 616, height_mm: 816, depth_mm: 500, qty: 1,
  shelves_count: 0, partitions_count: 1, drawers: [], ...extra });
const project = (...modules) => ({ materialThickness_mm: 16, backPanelThickness_mm: 3, backPanelInset_mm: 0, backPanelEnabled: false,
  drawerSlideSystem: "dtc", strip: { length_mm: 2750, trimEdge_mm: 10, kerf_mm: 4 }, modules, customDetails: [] });
const pieces = (p, name) => calculateExtendedDetails(p).nestingPieces.filter((piece) => piece.partName.startsWith(name));

test("shelves of one part are cut to its clear width and drill only the boards facing it", () => {
  const m = cabinet(), p = project(m);
  setSectionShelfCount(m, 1, 2);
  assert.deepEqual(m.sectionShelves, { 1: { count: 2 } });
  // 616 - 2*16 - 16 = 568 → две части по 284.
  const shelf = calculateExtendedDetails(p).items.find((item) => item.partName === "Полка");
  assert.deepEqual([shelf.width_mm, shelf.height_mm, shelf.qty], [284, 495, 2]);
  assert.equal(pieces(p, "Левая")[0].drillPoints.length, 0);
  assert.equal(pieces(p, "Правая")[0].drillPoints.length, 12);
  const [partition] = pieces(p, "Внутренняя");
  assert.equal(partition.drillPoints.length, 12);
  assert.equal(partition.mirrored, undefined);
  // Верх перегородки на 16 мм ниже верха боковины.
  assert.deepEqual(partition.drillPoints.map((point) => point.y + 16), pieces(p, "Правая")[0].drillPoints.map((point) => point.y));
});

test("equal section shelves use the same marks as ordinary shelves", () => {
  for (const count of [1, 2, 5]) {
    const m = cabinet({ height_mm: 2000 });
    setSectionShelfCount(m, 0, count);
    const ordinary = calculateShelfDrilling(cabinet({ height_mm: 2000, partitions_count: 0, shelves_count: count }), project()).marksTop;
    sectionLayout(m, 16)[0].marks.forEach((mark, i) => assert.ok(Math.abs(mark - ordinary[i]) <= .3, `${mark} ${ordinary[i]}`));
  }
});

test("a partition drilled only from the left is mirrored through nesting", () => {
  const m = cabinet({ shelfHoleEdgeFront_mm: 40, shelfHoleEdgeBack_mm: 60 }), p = project(m);
  setSectionShelfCount(m, 0, 1);
  const result = calculateExtendedDetails(p);
  const plan = planNesting(result.nestingPieces, { sheetWidth_mm: 1220, sheetLength_mm: 2440, toolDiameter_mm: 5, marginTop_mm: 10, marginRight_mm: 10, marginBottom_mm: 10, marginLeft_mm: 10 });
  const placement = plan.sheets.flatMap((sheet) => sheet.placements).find((item) => item.partName === "Внутренняя перегородка");
  assert.equal(placement.mirrored, true);
  const face = drillingFaces(m, p).find((item) => item.key === "partition1-left");
  assert.match(buildDrillingFaceSvg(m, face), /cx="460"/);
});

test("different faces of one partition: one goes to CNC and the user is told about the other", () => {
  const m = cabinet(), p = project(m);
  setSectionShelfCount(m, 0, 1);
  setSectionShelfCount(m, 1, 2);
  assert.equal(pieces(p, "Внутренняя")[0].drillPoints.length, 12);
  assert.ok(calculateExtendedDetails(p).warnings.some((warning) => /разная с двух сторон.*только сторона части 2/.test(warning)));
  setSectionShelfCount(m, 0, 2);
  assert.ok(calculateExtendedDetails(p).warnings.some((warning) => /совпадают/.test(warning)));
});

test("several partitions become separate details only when section shelves need it", () => {
  const m = cabinet({ width_mm: 1000, partitions_count: 2, qty: 2 }), p = project(m);
  assert.deepEqual(calculateExtendedDetails(p).items.filter((item) => /перегородка/.test(item.partName)).map((item) => item.qty), [4]);
  setSectionShelfCount(m, 1, 1);
  assert.deepEqual(calculateExtendedDetails(p).items.filter((item) => /перегородка/.test(item.partName)).map((item) => [item.partName, item.qty]),
    [["Внутренняя перегородка 1", 2], ["Внутренняя перегородка 2", 2]]);
  assert.equal(pieces(p, "Внутренняя перегородка 1")[0].mirrored, undefined);
  assert.equal(pieces(p, "Внутренняя перегородка 2")[0].mirrored, true);
  assert.equal(calculateExtendedDetails(p).items.find((item) => item.partName === "Полка").width_mm, 312);
});

test("moving, equalizing and hole mode", () => {
  const m = cabinet(), p = project(m);
  setSectionShelfCount(m, 0, 2);
  const [first, second] = sectionLayout(m, 16)[0].marks;
  assert.equal(moveSectionShelf(m, p, 0, 0, second), false);
  assert.equal(moveSectionShelf(m, p, 0, 0, NaN), false);
  assert.equal(moveSectionShelf(m, p, 0, 0, 200), true);
  assert.deepEqual(sectionLayout(m, 16)[0].marks, [200, second]);
  setSectionShelfMode(m, 0, 1);
  assert.equal(drillingFaces(m, p)[0].points.length, 4);
  equalizeSectionShelves(m, 0);
  assert.deepEqual(sectionLayout(m, 16)[0].marks, [first, second]);
  setSectionShelfCount(m, 0, 0);
  assert.equal(m.sectionShelves, undefined);
});

test("full-width shelves move into every part at the same height", () => {
  const m = cabinet({ shelves_count: 2, shelfHoleModes: [1, 3] }), p = project(m);
  const marks = calculateShelfDrilling(m, p).marksTop;
  assert.equal(splitCommonShelves({ ...m, hangerOpenings: [0] }, p), false);
  assert.equal(splitCommonShelves(m, p), true);
  assert.equal(m.shelves_count, 0);
  assert.deepEqual(sectionLayout(m, 16).map((section) => section.marks), [marks, marks]);
  assert.deepEqual(sectionLayout(m, 16)[1].modes, [1, 3]);
});

test("unusable settings block the drilling export", () => {
  const m = cabinet({ sectionShelves: { 0: { marks_mm: [700] } } }), p = project(m);
  assert.deepEqual(sectionShelfProblems(m, p), []);
  m.height_mm = 600;
  assert.match(drillingExportProblems(m, p)[0], /Часть 1: полки не помещаются/);
  assert.match(sectionShelfProblems(cabinet({ shelves_count: 1, sectionShelves: { 0: { count: 1 } } }), p)[0], /на всю ширину/);
});

test("nothing changes or appears without a partition", () => {
  const stale = cabinet({ partitions_count: 0, sectionShelves: { 0: { count: 3 } } });
  assert.equal(sectionShelvesHtml(stale, project(stale)), "");
  assert.equal(calculateExtendedDetails(project(stale)).items.some((item) => item.partName === "Полка"), false);
});

test("the block is one collapsed line and drawings show the shelves", () => {
  const m = cabinet({ sectionShelves: { 1: { count: 3 } } }), p = project(m);
  const html = sectionShelvesHtml(m, p);
  assert.match(html, /<details class="section-shelves"><summary>/);
  assert.match(html, /часть 2: 3 полки/);
  assert.equal((renderModuleIsometric(m, p).match(/data-part="section-shelf"/g) || []).length, 3);
  const page = renderProjectDrillingPages(p);
  assert.equal((page.match(/data-part="section-shelf"/g) || []).length, 3);
  assert.equal((page.match(/data-drill-kind="shelf"/g) || []).length, 3);
  assert.equal((renderSectionShelvesPdfPage(m, p).match(/<figure>/g) || []).length, 2);
});

test("unequal parts: fixed widths, the rest is shared, shelves are cut per part", () => {
  const m = cabinet({ width_mm: 1000, partitions_count: 2 }), p = project(m); // в свету 936
  assert.equal(setSectionWidth(m, p, 0, 300), true);
  assert.deepEqual(sectionLayout(m, 16).map((section) => section.width), [300, 318, 318]);
  assert.equal(setSectionWidth(m, p, 1, 200.5), true);
  assert.deepEqual(sectionLayout(m, 16).map((section) => section.width), [300, 200.5, 435.5]);
  assert.deepEqual(partitionLayout(m, 16, 968, 16).partitions.map(Math.round), [316, 533]);
  setSectionShelfCount(m, 0, 2);
  setSectionShelfCount(m, 2, 3);
  const cut = calculateExtendedDetails(p).items.filter((item) => item.partName === "Полка");
  assert.deepEqual(cut.map((item) => [item.width_mm, item.qty]), [[300, 2], [435.5, 3]]);
  assert.equal(new Set(cut.map((item) => item.id)).size, 2);
  // Последняя заданная часть освобождает соседнюю, сумма всегда сходится.
  assert.equal(setSectionWidth(m, p, 2, 400), true);
  assert.deepEqual(sectionLayout(m, 16).map((section) => section.width), [300, 236, 400]);
  assert.equal(setSectionWidth(m, p, 0, 540), false);
  m.width_mm = 1100;
  assert.deepEqual(sectionLayout(m, 16).map((section) => section.width), [300, 336, 400]);
  m.width_mm = 700;
  assert.match(drillingExportProblems(m, p)[0], /больше ширины модуля/);
});

test("widths follow the partition count and pixels keep the same proportions", () => {
  const m = cabinet({ sectionWidths_mm: [200, null] });
  const px = partitionLayout(m, 0, 292, 8, 16);
  assert.deepEqual(px.widths.map(Math.round), [100, 184]);
  m.partitions_count = 0;
  assert.deepEqual(sectionLayout(m, 16), []);
  assert.deepEqual(partitionLayout(m, 0, 292, 8, 16).partitions, []);
});
