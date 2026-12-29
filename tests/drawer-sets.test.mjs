import test from "node:test";
import assert from "node:assert/strict";
import {
  applyDrawerSet, buildDrawerSet, changeLinkedFacadeHeight, describeDrawerSet, drawerSetOpenings, drawerSetScheme,
  releaseMovedDrawers, relinkDrawerSet, removeLinkedDrawer, setDrawerFacadeLink, setFrontHeight, fitDrawerSetScheme
} from "../src/domain/drawer-sets.js";
import { DRAWER_SLIDE_BLUM_TANDEM, DRAWER_TYPE_BLUM_TANDEM } from "../src/config.js";
import { drawerGuideSlots } from "../src/domain/drawer-guides.js";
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
