import test from "node:test";
import assert from "node:assert/strict";
import {
  applyDrawerSet, buildDrawerSet, changeLinkedFacadeHeight, changeLinkedGaps, defaultDrawerSetGaps, linkedGapScopes, describeDrawerSet, drawerSetOpenings, drawerSetScheme, drillingExportProblems,
  releaseMovedDrawers, relinkDrawerSet, removeLinkedDrawer, setDrawerFacadeLink, setFrontHeight, fitDrawerSetScheme
} from "../src/domain/drawer-sets.js";
import { DRAWER_SLIDE_BLUM_TANDEM, DRAWER_TYPE_BLUM_TANDEM } from "../src/config.js";
import { drawerGuideSlots } from "../src/domain/drawer-guides.js";
import { combineOpeningGuides } from "../src/domain/facades.js";
import { removeShelfKeepingPositions } from "../src/domain/drilling.js";
import { insertVisualShelf, moveVisualShelf } from "../src/domain/visual-shelves.js";
import { normalizeDrawer } from "../src/domain/project.js";
import { moduleGeometry } from "../src/renderers/module-isometric.js";

const project = { materialThickness_mm: 17, drawerSlideSystem: "grass", backPanelEnabled: false };
const cabinet = (extra = {}) => ({ id: "M1", type: "cabinet", width_mm: 600, height_mm: 720, depth_mm: 580, qty: 1, shelves_count: 0,
  shelfGuidesEnabled: false, shelfGuides: [], shelfGuideHoleOffsets_mm: [0, 32, 320], drawers: [], ...extra });
const make = (m, p, options, settings = null) => buildDrawerSet(m, p, settings, { ...options, scheme: drawerSetScheme(m, p, options) });
const axes = m => m.shelfGuides.map(g => g.axisOffset_mm);

test("one action creates fronts, axes and fitting drawers without editing the source", () => {
  const m = cabinet(), before = structuredClone(m);
  const { module, error } = make(m, project, { count: 3, picture: "low-top" });
  assert.equal(error, undefined);
  assert.deepEqual(m, before);
  assert.equal(module.facadeScheme.rows.length, 3);
  assert.equal(module.drawers.length, 3);
  assert.equal(module.shelfGuides.at(-1).axisOffset_mm, 75);
  assert.deepEqual(module.drawers.map(d => d.type), ["low", "high", "high"]);
  assert.ok(module.drawers.every(d => d.depth_mm === 550));
  const geometry = moduleGeometry(module, project);
  assert.equal(geometry.missing, 0);
  assert.equal(geometry.warning, "");
});

test("every created box stays under its own front and inside the free slot", () => {
  for (const system of ["grass", "dtc"]) for (const height of [450, 600, 720, 900]) for (let count = 1; count <= 5; count += 1) for (const picture of ["equal", "low-top"]) {
    const p = { ...project, drawerSlideSystem: system }, m = cabinet({ height_mm: height });
    const { module, plan, error } = make(m, p, { count, picture });
    if (error) { assert.match(error, /[а-я]/i); continue; }
    const geometry = moduleGeometry(module, p);
    assert.equal(geometry.missing, 0, `${system} ${height} ${count} ${picture}`);
    geometry.drawers.forEach((d, i) => assert.ok(d.bottom - d.height >= plan.fronts[i].top, `${system} ${height} ${count} ${picture}`));
  }
});

test("too many drawers give a readable reason instead of a broken set", () => {
  const { error, module } = make(cabinet({ height_mm: 400 }), project, { count: 5 });
  assert.equal(module, undefined);
  assert.match(error, /Ящик \d: для самого низкого борта не хватает/);
  assert.match(make(cabinet({ depth_mm: 200 }), project, { count: 2 }).error, /Глубины/);
  assert.match(make(cabinet({ hangerOpenings: [0] }), project, { count: 2 }).error, /штанга/);
});

test("changing one facade height moves its axis and picks another side", () => {
  const { module } = make(cabinet(), project, { count: 3, picture: "low-top" });
  const before = axes(module);
  assert.equal(changeLinkedFacadeHeight(module, project, null, 0, 260), true);
  assert.equal(module.facadeScheme.rows[0].height, 260);
  assert.equal(module.drawers[0].type, "high");
  assert.notDeepEqual(axes(module), before);
  assert.equal(axes(module).at(-1), 75);
  const saved = structuredClone(module);
  assert.match(changeLinkedFacadeHeight(module, project, null, 0, 700), /не помещаются|не хватает|за границу фасада/);
  assert.deepEqual(module, saved, "a rejected height changes nothing");
});

test("cabinet height and thickness changes recalculate; an untouched set does not move", () => {
  const { module } = make(cabinet(), project, { count: 3 });
  assert.equal(relinkDrawerSet(module, project, null).changed, false);
  module.height_mm = 820;
  assert.equal(relinkDrawerSet(module, project, null).changed, true);
  const total = module.facadeScheme.rows.reduce((s, r) => s + r.height, 0) + 6 + module.facadeScheme.top;
  assert.ok(Math.abs(total - 820) < 0.05);
  assert.equal(relinkDrawerSet(module, { ...project, materialThickness_mm: 16 }, null).changed, true);
  module.depth_mm = 420;
  relinkDrawerSet(module, project, null);
  assert.ok(module.drawers.every(d => d.depth_mm === 400));
  module.height_mm = 200;
  const saved = structuredClone(module);
  assert.ok(relinkDrawerSet(module, project, null).error);
  assert.deepEqual(module, saved);
});

test("hand-made choices and unlinked drawers survive a recalculation", () => {
  const { module } = make(cabinet(), project, { count: 3 });
  Object.assign(module.drawers[1], { type: "low", facadeLink: { ...module.drawers[1].facadeLink, side: false } });
  assert.equal(setDrawerFacadeLink(module, project, null, 2, false), true);
  const fixed = axes(module)[2];
  module.height_mm = 800;
  assert.equal(relinkDrawerSet(module, project, null).changed, true);
  assert.equal(module.drawers[1].type, "low");
  assert.equal(axes(module)[2], fixed);
  assert.equal(setDrawerFacadeLink(module, project, null, 2, true), true);
  assert.equal(module.drawers[2].facadeLink.guide, "facade-3");
});

test("a manually moved axis releases only its own drawer", () => {
  const { module } = make(cabinet(), project, { count: 3 });
  module.shelfGuides[1].axisOffset_mm += 5;
  releaseMovedDrawers(module, project, null);
  assert.deepEqual(module.drawers.map(d => !!d.facadeLink), [true, false, true]);
});

test("a side that does not fit comes with a fitting suggestion", () => {
  const { module } = make(cabinet(), project, { count: 3, picture: "low-top" });
  module.drawers[0].type = "high";
  const [row] = describeDrawerSet(module, project, null, drawerGuideSlots(module, project).slots);
  assert.equal(row.tooTall, true);
  assert.deepEqual(row.suggestion, { type: "low" });
  assert.equal(row.facade.linked, true);
});

test("an opening gets its own set and keeps the neighbours", () => {
  const m = cabinet({ height_mm: 1400, shelves_count: 1, shelfGaps_mm: [], shelfGapLocks: [] });
  assert.equal(drawerSetOpenings(m, project).length, 2);
  const lower = make(m, project, { openingIndex: 1, count: 3 }).module;
  const lowerDrawers = structuredClone(lower.drawers);
  const both = make(lower, project, { openingIndex: 0, count: 2 });
  assert.equal(both.error, undefined);
  assert.equal(both.module.drawers.length, 5);
  assert.deepEqual(both.module.drawers.slice(2).map(d => [d.type, d.facadeLink]), lowerDrawers.map(d => [d.type, d.facadeLink]));
  assert.equal(new Set(both.module.drawers.map(d => d.id)).size, 5);
  assert.equal(moduleGeometry(both.module, project).missing, 0);
  assert.equal(changeLinkedFacadeHeight(both.module, project, null, 0, 300), true);
  assert.deepEqual(axes(both.module).slice(2), axes(lower));
});

test("moving from a whole-cabinet set to one opening drops the obsolete links", () => {
  const m = cabinet({ height_mm: 1400 });
  const whole = make(m, project, { count: 4 }).module;
  whole.shelves_count = 1;
  const result = make(whole, project, { openingIndex: 0, count: 2 });
  if (!result.error) assert.ok(result.module.drawers.slice(2).every(d => !d.facadeLink));
});

test("deleting a linked drawer removes its axis and the rest stay linked", () => {
  const { module } = make(cabinet(), project, { count: 3 });
  removeLinkedDrawer(module, project, null, 1);
  assert.deepEqual(module.shelfGuides.map(g => g.id), ["facade-1", "facade-2"]);
  assert.deepEqual(module.drawers.map(d => d.facadeLink.guide), ["facade-1", "facade-2"]);
  assert.equal(module.facadeScheme.rows[1].guide, false);
  const expected = axes(module);
  const result = relinkDrawerSet(module, project, null);
  assert.equal(result.error, undefined);
  assert.deepEqual(axes(module), expected);
});

test("own heights keep typed values and give the rest to free fronts", () => {
  const m = cabinet(), scheme = drawerSetScheme(m, project, { count: 3 });
  setFrontHeight(scheme, 0, 150); setFrontHeight(scheme, 1, 250); fitDrawerSetScheme(m, project, null, scheme);
  assert.deepEqual(scheme.rows.slice(0, 2).map(r => r.height), [150, 250]);
  setFrontHeight(scheme, 2, 300); fitDrawerSetScheme(m, project, null, scheme);
  assert.equal(scheme.rows[2].height, 300);
  assert.equal(scheme.rows.filter(r => !r.locked).length, 1);
});

test("Blum Tandem asks for axis offsets and uses them", () => {
  const p = { ...project, drawerSlideSystem: DRAWER_SLIDE_BLUM_TANDEM }, m = cabinet();
  assert.match(make(m, p, { count: 2 }).error, /отступ оси/);
  const { module, error } = make(m, p, { count: 2, offsets: { next: 40, last: 60 } });
  assert.equal(error, undefined);
  assert.equal(axes(module).at(-1), 60);
  assert.ok(module.drawers.every(d => d.type === DRAWER_TYPE_BLUM_TANDEM && d.height_mm === 150));
});

test("custom slides wait for the account library before recalculating", () => {
  const { module } = make(cabinet(), project, { count: 2 });
  module.height_mm = 800;
  assert.deepEqual(relinkDrawerSet(module, { ...project, drawerSlideSystem: "custom:9b2e3f45-5a53-4dc8-b94b-5f9b41940f33:grass" }, null), { changed: false });
});

test("the link survives save and load", () => {
  const { module } = make(cabinet(), project, { count: 2 });
  module.drawers[0].facadeLink.side = false;
  const loaded = module.drawers.map((d, i) => normalizeDrawer(JSON.parse(JSON.stringify(d)), i, "grass"));
  assert.deepEqual(loaded.map(d => d.facadeLink), [{ guide: "facade-1", side: false }, { guide: "facade-2" }]);
  assert.equal("facadeLink" in normalizeDrawer({}, 0), false);
  const target = cabinet(); applyDrawerSet(target, module);
  assert.equal(target.drawers.length, 2);
});

const withSetBelowShelf = () => make(cabinet({ height_mm: 2000, shelves_count: 1, shelfGaps_mm: [], shelfGapLocks: [] }), project, { openingIndex: 1, count: 3 }).module;

test("adding a shelf above an existing set keeps its links and all its drawers", () => {
  const module = withSetBelowShelf(), ids = module.drawers.map(d => d.id), before = axes(module);
  assert.equal(insertVisualShelf(module, project, 0), true);
  assert.deepEqual(module.drawers.map(d => d.facadeLink.guide), [1, 2, 3].map(n => `facade-opening-2-${n}`));
  const relinked = relinkDrawerSet(module, project, null);
  assert.equal(relinked.error, undefined);
  assert.deepEqual(axes(module), before);
  assert.equal(changeLinkedFacadeHeight(module, project, null, 0, 250), true);
  for (const openingIndex of [0, 1]) {
    const result = make(module, project, { openingIndex, count: 1 });
    assert.equal(result.error, undefined);
    assert.equal(result.module.drawers.length, 4);
    assert.deepEqual(result.module.drawers.slice(1).map(d => d.id), ids);
    assert.ok(result.module.drawers.every(d => d.facadeLink));
    assert.equal(relinkDrawerSet(result.module, project, null, { force: true }).error, undefined);
  }
});

test("removing a shelf above a set keeps its links", () => {
  const module = withSetBelowShelf();
  insertVisualShelf(module, project, 0);
  assert.equal(removeShelfKeepingPositions(module, 17, 0), true);
  assert.deepEqual(module.drawers.map(d => d.facadeLink.guide), [1, 2, 3].map(n => `facade-opening-1-${n}`));
  assert.equal(relinkDrawerSet(module, project, null).error, undefined);
});

test("a project saved with shifted opening numbers is repaired, not trimmed", () => {
  const broken = withSetBelowShelf(), ids = broken.drawers.map(d => d.id);
  const guides = structuredClone(broken.shelfGuides), drawers = structuredClone(broken.drawers);
  insertVisualShelf(broken, project, 0);
  Object.assign(broken, { shelfGuides: guides, drawers }); // What the first version stored.
  const relinked = structuredClone(broken);
  assert.equal(relinkDrawerSet(relinked, project, null).error, undefined);
  assert.deepEqual(relinked.drawers.map(d => d.facadeLink.guide), [1, 2, 3].map(n => `facade-opening-2-${n}`));
  for (const source of [broken, { ...broken, drawers: drawers.map(({ facadeLink, ...d }) => d) }]) {
    const result = make(source, project, { openingIndex: 1, count: 2 });
    assert.equal(result.error, undefined);
    assert.equal(result.module.drawers.length, 5);
    assert.deepEqual(result.module.drawers.slice(2).map(d => d.id), ids);
    assert.equal(new Set(result.module.shelfGuides.map(g => g.id)).size, 5);
  }
});

test("a neighbour's own axis with a clashing name survives a facade change", () => {
  const module = withSetBelowShelf(), opening = drawerSetOpenings(module, project)[0];
  module.shelfGuides[0].id = "facade-opening-0-1";
  module.shelfGuides[0].holePositions_mm = [40];
  const plan = { guides: [{ id: "facade-opening-0-1", edge: "bottom", axisOffset_mm: 1500, order: 1 }] };
  const guides = combineOpeningGuides(module, opening, plan);
  assert.equal(guides.length, 4);
  assert.equal(new Set(guides.map(g => g.id)).size, 4);
  assert.equal(guides[0].holePositions_mm, undefined);
  assert.deepEqual(guides[1].holePositions_mm, [40]);
});

test("two neighbouring sets both survive a shelf added above them", () => {
  const start = cabinet({ height_mm: 2400, shelves_count: 2, shelfGaps_mm: [], shelfGapLocks: [] });
  let module = make(start, project, { openingIndex: 2, count: 2 }).module;
  module = make(module, project, { openingIndex: 1, count: 3 }).module;
  const ids = module.drawers.map(d => d.id), before = axes(module);
  assert.equal(insertVisualShelf(module, project, 0), true);
  assert.deepEqual(module.drawers.map(d => d.facadeLink.guide), ["2-1", "2-2", "2-3", "3-1", "3-2"].map(n => `facade-opening-${n}`));
  assert.equal(relinkDrawerSet(module, project, null).error, undefined);
  assert.deepEqual(axes(module), before);
  const next = make(module, project, { openingIndex: 1, count: 1 });
  assert.equal(next.error, undefined);
  assert.deepEqual(next.module.drawers.slice(1).map(d => d.id), ids);
});

test("CNC export stops while a shrunken opening still holds the previous holes", () => {
  const module = withSetBelowShelf(), before = axes(module);
  assert.deepEqual(drillingExportProblems(module, project, null), []);
  assert.equal(moveVisualShelf(module, project, 0, 1650), true);
  assert.ok(relinkDrawerSet(module, project, null).error);
  assert.deepEqual(axes(module), before, "the stale axes are still stored");
  const saved = structuredClone(module);
  const [problem] = drillingExportProblems(module, project, null);
  assert.match(problem, /прежние отверстия/);
  assert.deepEqual(module, saved, "the check does not edit the project");
  assert.equal(moveVisualShelf(module, project, 0, 1000), true);
  assert.equal(relinkDrawerSet(module, project, null).error, undefined);
  assert.deepEqual(drillingExportProblems(module, project, null), []);
});

test("CNC export also covers unlinked sets, a whole cabinet and an unloaded slide library", () => {
  const unlinked = withSetBelowShelf();
  unlinked.drawers.forEach(d => { delete d.facadeLink; });
  unlinked.openingFacadeSchemes[1].rows.forEach(row => { row.locked = true; });
  moveVisualShelf(unlinked, project, 0, 1650);
  assert.match(drillingExportProblems(unlinked, project, null)[0], /Проём 2/);
  unlinked.shelfGuidesEnabled = false;
  assert.deepEqual(drillingExportProblems(unlinked, project, null), []);
  const whole = make(cabinet(), project, { count: 3 }).module;
  whole.height_mm = 250;
  assert.match(drillingExportProblems(whole, project, null)[0], /прежние отверстия/);
  const custom = { ...project, drawerSlideSystem: "custom:9b2e3f45-5a53-4dc8-b94b-5f9b41940f33:grass" };
  assert.match(drillingExportProblems(whole, custom, null)[0], /ещё не загружены/);
  assert.deepEqual(drillingExportProblems(cabinet({ shelfGuidesEnabled: true, shelfGuides: [{ id: "g", edge: "bottom", axisOffset_mm: 200 }] }), project, null), []);
});

const measuredGaps = plan => {
  const edges = plan.fronts.map(f => [f.top, f.top + f.height]);
  return edges.slice(1).map(([top], i) => Math.round((top - edges[i][1]) * 10) / 10);
};

test("inset drawers take 30 mm above each front and 4 mm below the lowest", () => {
  const gaps = { top: 30, gap: 30, bottom: 4 };
  for (const [m, openingIndex] of [[cabinet(), null], [cabinet({ height_mm: 2000, shelves_count: 1 }), 1]]) {
    const { module, plan, error } = make(m, project, { count: 3, inset: true, openingIndex, gaps });
    assert.equal(error, undefined);
    const start = openingIndex === null ? 17 : drawerSetOpenings(m, project)[1].start;
    assert.ok(Math.abs(plan.fronts[0].top - start - 30) < 0.05);
    assert.deepEqual(measuredGaps(plan), [30, 30]);
    const last = plan.fronts.at(-1);
    assert.ok(Math.abs(m.height_mm - 17 - last.top - last.height - 4) < 0.05);
    assert.equal(axes(module).at(-1), 17 + 4 + 58);
    assert.deepEqual(linkedGapScopes(module, project).map(s => s.gaps), [gaps]);
  }
});

test("reveals of a finished set change together with fronts, axes and drawers", () => {
  const { module } = make(cabinet(), project, { count: 3, inset: true });
  const before = axes(module);
  for (const [key, value] of [["gap", 30], ["top", 30], ["bottom", 4]]) assert.equal(changeLinkedGaps(module, project, null, null, { [key]: value }), true);
  assert.deepEqual(linkedGapScopes(module, project)[0].gaps, { top: 30, gap: 30, bottom: 4 });
  assert.notDeepEqual(axes(module), before);
  const saved = structuredClone(module);
  assert.equal(typeof changeLinkedGaps(module, project, null, null, { gap: 400 }), "string");
  assert.match(changeLinkedGaps(module, project, null, null, { gap: NaN }), /зазор/);
  assert.deepEqual(module, saved);
  module.height_mm = 800;
  relinkDrawerSet(module, project, null);
  assert.deepEqual(linkedGapScopes(module, project)[0].gaps, { top: 30, gap: 30, bottom: 4 });
});

test("typed reveals hold when every height was fixed, and own heights stay", () => {
  const { module } = make(cabinet(), project, { count: 3, inset: true });
  module.facadeScheme.rows.forEach(row => { row.locked = true; });
  assert.equal(changeLinkedGaps(module, project, null, null, { top: 30 }), true);
  assert.equal(linkedGapScopes(module, project)[0].gaps.top, 30);
  assert.equal(module.facadeScheme.rows.filter(row => !row.locked).length, 1);
});

test("a new set starts from the reveals already used in the project for that kind of front", () => {
  const { module } = make(cabinet(), project, { count: 3, inset: true, gaps: { top: 30, gap: 30, bottom: 4 } });
  assert.deepEqual(defaultDrawerSetGaps({ modules: [module, cabinet()] }, true), { top: 30, gap: 30, bottom: 4 });
  assert.deepEqual(defaultDrawerSetGaps({ modules: [module] }, false), { top: 4, gap: 3, bottom: 0 });
  assert.deepEqual(defaultDrawerSetGaps({}, true), { top: 4, gap: 3, bottom: 2 });
});
