import assert from "node:assert/strict";
import test from "node:test";
import { calculateShelfDrilling } from "../src/domain/drilling.js";
import { buildShelfSideSvg } from "../src/exports/shelf-side-svg.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { renderGuideEditorHtml } from "../src/ui/features/module-editors.js";
import { defaultDrawerSlideLength } from "../src/domain/project.js";
import { GRASS_40_PATTERN, parseGuideHoleOverride, slideHolePattern } from "../src/domain/slide-hole-patterns.js";

const project = { drawerSlideSystem: "grass", materialThickness_mm: 17, backPanelEnabled: false };
const label = ([length, positions]) => length + " → " + positions.join(",");
const cases = [
  [270, [37, 69, 229]], [300, [37, 69, 293]], [350, [37, 69, 293]], [400, [37, 69, 293]],
  ...[450, 500, 550, 600].map(length => [length, [37, 69, 325, 357]])
];
const guide = (axisOffset_mm, extra = {}) => ({ axisOffset_mm, edge: "bottom", ...extra });
const model = {
  id: "m1", type: "cabinet", depth_mm: 620, width_mm: 600, height_mm: 780, qty: 1, shelves_count: 0,
  shelfGuidesEnabled: true, shelfGuidePattern: GRASS_40_PATTERN,
  shelfGuides: [guide(52), guide(250)],
  drawers: [{ depth_mm: 350, qty: 1, type: "low" }, { depth_mm: 550, qty: 1, type: "low" }]
};
const drilling = (m = model, p = project) => calculateShelfDrilling(m, p);
const pointsAt = (y, result = drilling()) => result.points.filter(p => p.kind === "guide" && p.y === y).map(p => p.x);

test("verified Grass factory positions from cabinet front, with the short shop pattern", () => {
  for (const data of cases) assert.deepEqual(slideHolePattern(GRASS_40_PATTERN, data[0]), data[1], label(data));
  for (const length of [275, 425, 650]) assert.equal(slideHolePattern(GRASS_40_PATTERN, length), null);
  assert.equal(defaultDrawerSlideLength("cabinet", 290, "grass"), 270);
  assert.equal(defaultDrawerSlideLength("cabinet", 290, "dtc"), null);
});

test("each axis follows its drawer depth, sorted top down, including quantity", () => {
  assert.deepEqual(pointsAt(530), [37, 69, 293]);
  assert.deepEqual(pointsAt(728), [37, 69, 325, 357]);
  const afterEdit = drilling({ ...model, drawers: [{ depth_mm: 270, qty: 2 }] });
  assert.deepEqual(pointsAt(530, afterEdit), [37, 69, 229]);
  assert.deepEqual(pointsAt(728, afterEdit), [37, 69, 229]);
});

test("manual edits work on one axis and old manual projects keep their points", () => {
  const adjusted = drilling({ ...model, shelfGuides: [guide(52, { holePositions_mm: [38, 70, 360] }), guide(250)] });
  assert.deepEqual(pointsAt(728, adjusted), [38, 70, 360]);
  assert.deepEqual(pointsAt(530, adjusted), [37, 69, 293]);
  const legacy = drilling({ ...model, shelfGuidePattern: undefined, shelfGuideHoleOffsets_mm: [0, 32, 200] });
  assert.deepEqual(pointsAt(728, legacy), [37, 69, 237]);
  assert.deepEqual(pointsAt(530, legacy), [37, 69, 237]);
  assert.deepEqual(parseGuideHoleOverride("42 10.5 42"), [10.5, 42]);
  assert.equal(parseGuideHoleOverride("abc"), null);
});

test("unsupported rail, unmatched axes, insufficient depth and other brands do not use guessed points", () => {
  for (const result of [
    drilling({ ...model, shelfGuides: [guide(52)] }),
    drilling({ ...model, depth_mm: 552 }),
    drilling(model, {...project, drawerSlideSystem: "dtc"}),
    drilling({ ...model, drawers:[{ depth_mm: 500, qty: 1 }, { depth_mm: 425, qty: 1 }] }),
    drilling({ ...model, shelfGuides: [guide(52), guide(52)] })
  ]) {
    assert.ok(result.guidePatternError);
    assert.equal(result.points.filter(p => p.kind === "guide").length, 0);
  }
});

test("new points flow to the side SVG and both nesting side pieces", () => {
  const svg = buildShelfSideSvg(model, project);
  assert.match(svg, /cx="357" cy="728"/);
  assert.match(svg, /cx="293" cy="530"/);
  assert.doesNotMatch(svg, /cx="357" cy="530"/);
  const result = calculateExtendedDetails({ ...project, modules: [model] });
  const sides = result.nestingPieces.filter(p => /боковина/.test(p.partName));
  assert.equal(sides.length, 2);
  for (const side of sides) assert.deepEqual(side.drillPoints.filter(p => p.y === 728).map(p => p.x), [37, 69, 325, 357]);
  const html = renderGuideEditorHtml({ moduleId:"m1", slideLabel:"Grass", guidesEnabled:true, guidePattern:GRASS_40_PATTERN, guides: [{ index: 0, edge: "bottom", axisOffset_mm: 52, pattern: drilling().guidePatternRows[1] }], guideSources:[], guideOffsets:"0, 32, 320" }, true);
  assert.match(html, /550 мм · от переднего края: 37 \/ 69 \/ 325 \/ 357 мм/);
  assert.match(html, /Свои координаты от передней кромки/);
});
