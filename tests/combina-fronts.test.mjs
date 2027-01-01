import test from "node:test";
import assert from "node:assert/strict";
import { collectCombinas, combinaOuterDimensions, combinaTrimEdges, draftFromCombina, modulesFromCombina, planModuleDeletion, sanitizeCombinaTrim, setCombinaInputWidth, validateCombina } from "../src/domain/combina.js";
import { buildCombinaFronts, combinaFrontNotes, combinaFrontParts, combinaFrontProblems, draftCombinaFronts, drawerRows, innerSets, isManagedFront, moduleFront, planCombinaFronts, summarizeFrontParts, syncCombinaFronts } from "../src/domain/combina-fronts.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { changeLinkedFacadeHeight, drillingExportProblems, relinkDrawerSet } from "../src/domain/drawer-sets.js";
import { planFacades } from "../src/domain/facades.js";
import { renderCombinaFrontsSvg } from "../src/renderers/combina-fronts-svg.js";
import { renderCombinaIsometric } from "../src/renderers/combina-isometric.js";

let serial = 0;
const makeModule = () => ({ id: `m${++serial}`, type: "cabinet", qty: 1, shelves_count: 0, partitions_count: 0, shelfGaps_mm: [], shelfGapLocks: [], shelfGuides: [], shelfGuidesEnabled: false, drawers: [] });
function product(columns, extra = {}) {
  serial = 0;
  const height = Math.max(...columns.map(column => column.rows.reduce((a, b) => a + b, 0)));
  const draft = { name: "Шкаф", width: columns.reduce((sum, column) => sum + column.width, 0), height, depth: 580, bottomUp: true, heightModel: "body", baseMode: "legs", dimensionMode: "cabinet", columns, ...extra };
  const { modules, voids } = modulesFromCombina(draft, { id: "g", thickness: 17, makeModule });
  return { materialThickness_mm: 17, backPanelThickness_mm: 3, backPanelInset_mm: 0, backPanelEnabled: false, drawerSlideSystem: "grass",
    strip: { length_mm: 2750, trimEdge_mm: 10, kerf_mm: 4 }, modules, combinaVoids: voids, customDetails: [] };
}
const groupOf = project => collectCombinas(project.modules, project.combinaVoids)[0];
function apply(project, edit = () => {}, options) {
  const draft = draftCombinaFronts(groupOf(project));
  edit(draft);
  const result = buildCombinaFronts(project, "g", draft, null, options);
  assert.deepEqual(result.errors, []);
  Object.assign(project, { modules: result.modules, combinaVoids: result.voids });
  return result;
}
const near = (actual, expected, limit = 0.11) => assert.ok(Math.abs(actual - expected) <= limit, `${actual} вместо ${expected}`);

test("the owner's example: 1000 mm with two doors gives 495.5 mm each", () => {
  const p = product([{ width: 1000, rows: [800] }]);
  const { plan } = apply(p);
  assert.deepEqual(plan.fronts.map(front => front.w), [495.5, 495.5]);
  assert.deepEqual(plan.fronts.map(front => front.x), [3, 501.5]);
  assert.deepEqual(plan.fronts.map(front => front.hinge), ["left", "right"]);
  // Карниза нет: сверху вровень с корпусом, снизу 3 мм.
  assert.deepEqual(plan.fronts.map(front => [front.y, front.h]), [[0, 797], [0, 797]]);
});

test("a cornice adds 3 mm on top, and a side without a plank has no gap", () => {
  const p = product([{ width: 1000, rows: [800] }]);
  const { plan } = apply(p, draft => { delete draft.trim.top; draft.trim.left = { type: "none" }; });
  assert.deepEqual([plan.fronts[0].y, plan.fronts[0].h], [3, 794]);
  assert.equal(plan.fronts[0].x, 0);
  assert.equal(plan.fronts[0].w, 497); // (1000 − 3 − 3) / 2
});

test("equal shares give equal fronts, and every gap in the plane is 3 mm", () => {
  const p = product([{ width: 400, rows: [800, 1200] }, { width: 800, rows: [1000, 1000] }, { width: 400, rows: [2000] }]);
  const { plan } = apply(p);
  assert.ok(plan.fronts.every(front => front.w === 396.2)); // (1600 − 15) / 4 = 396,25, вниз до 0,1
  for (const y of [100, 1900]) {
    const row = plan.fronts.filter(front => front.y < y && front.y + front.h > y).sort((a, b) => a.x - b.x);
    assert.equal(row.length, 4);
    row.slice(1).forEach((front, i) => near(front.x - row[i].x - row[i].w, 3));
    near(1600 - row.at(-1).x - row.at(-1).w, 3);
  }
  for (const id of new Set(plan.fronts.map(front => front.column))) {
    const stack = [...new Map(plan.fronts.filter(front => front.column === id).map(front => [front.y, front])).values()].sort((a, b) => a.y - b.y);
    stack.slice(1).forEach((front, i) => near(front.y - stack[i].y - stack[i].h, 3));
  }
});

test("random products never overlap and never leave the edges", () => {
  let seed = 7; const rnd = (a, b) => a + (seed = seed * 16807 % 2147483647) % (b - a);
  for (let n = 0; n < 150; n += 1) {
    const height = rnd(1200, 2600), columns = Array.from({ length: rnd(1, 5) }, () => {
      const cut = rnd(400, height - 400);
      return { width: rnd(250, 1100), rows: rnd(0, 2) ? [cut, height - cut] : [height] };
    });
    const p = product(columns), group = groupOf(p);
    const { plan } = apply(p, draft => { if (n % 2) delete draft.trim.top; draft.settings.side_mm = n % 6; draft.settings.gap_mm = 1 + n % 4; });
    const g = plan.settings.gap_mm;
    for (const [i, a] of plan.fronts.entries()) {
      assert.ok(a.x >= plan.gaps.left - 0.02 && a.x + a.w <= group.width - plan.gaps.right + 0.02);
      const column = group.columns[a.column];
      assert.ok(a.x >= column.x - 0.02 && a.x + a.w <= column.x + column.width + 0.02);
      for (const b of plan.fronts.slice(i + 1)) {
        const dx = Math.max(b.x - a.x - a.w, a.x - b.x - b.w), dy = Math.max(b.y - a.y - a.h, a.y - b.y - b.h);
        assert.ok(Math.max(dx, dy) >= g - 0.1, `${dx} ${dy} при зазоре ${g}`);
      }
    }
  }
});

test("drawer fronts share the plane with doors and carry real drawers", () => {
  const p = product([{ width: 600, rows: [800, 1200] }, { width: 600, rows: [2000] }]);
  const [low] = groupOf(p).columns[0].cells.slice(-1).map(cell => cell.module.id);
  const { plan } = apply(p, draft => { Object.assign(draft.cells[low], { kind: "drawers", rows: drawerRows("drawers", 3) }); });
  const m = p.modules.find(module => module.id === low), drawers = plan.fronts.filter(front => front.kind === "drawer"), door = plan.fronts.find(front => front.kind === "door" && front.column === 0);
  assert.equal(drawers.length, 3);
  assert.equal(new Set([...drawers, door].map(front => `${front.x}|${front.w}`)).size, 1);
  near(drawers[0].y - door.y - door.h, 3, 0.3); // равные ящики важнее: десятые доли уходят в верхний зазор
  drawers.slice(1).forEach((front, i) => near(front.y - drawers[i].y - drawers[i].h, 3));
  near(drawers[2].y + drawers[2].h, 2000 - 3);
  assert.equal(m.drawers.length, 3);
  assert.deepEqual(drillingExportProblems(m, p, null), []);
  // Схема корпуса, от которой идут оси, даёт тот же размер, что и сетка.
  const own = planFacades(m, m.facadeScheme, "grass", null, 17);
  assert.equal(own.width, drawers[0].w);
  assert.deepEqual(own.fronts.map(front => front.height), drawers.map(front => front.h));
});

test("doors and inner drawers stand in the same cabinet independently", () => {
  const p = product([{ width: 600, rows: [2000] }]), id = p.modules[0].id;
  const before = planCombinaFronts(groupOf({ ...p, modules: apply(product([{ width: 600, rows: [2000] }])).modules })).fronts;
  const { plan } = apply(p, draft => { draft.cells[id].inner = { count: 4 }; });
  assert.deepEqual(plan.fronts, before); // внешняя сетка не изменилась
  const [m] = p.modules, [set] = innerSets(m);
  assert.equal(set.count, 4);
  assert.deepEqual([set.scheme.top, set.scheme.rows[0].gap, set.scheme.bottom], [30, 30, 4]);
  assert.equal(moduleFront(m).kind, "doors");
  assert.match(combinaFrontNotes(groupOf(p), p).map(note => note.text).join(), /155°/);
  // Повторное открытие мастера ничего не пересобирает.
  const saved = JSON.stringify(p.modules);
  apply(p);
  assert.equal(JSON.stringify(p.modules), saved);
  apply(p, draft => { draft.cells[id].inner = { count: 0 }; });
  assert.equal(p.modules[0].drawers.length, 0);
  assert.equal(p.modules[0].shelfGuidesEnabled, false);
});

test("one cabinet can have a door above and drawers below", () => {
  const p = product([{ width: 1000, rows: [2000] }]), id = p.modules[0].id;
  const { plan } = apply(p, draft => { Object.assign(draft.cells[id], { kind: "mixed", rows: drawerRows("mixed", 2) }); });
  assert.deepEqual(plan.fronts.map(front => front.kind), ["door", "door", "drawer", "drawer"]);
  assert.deepEqual(plan.fronts.map(front => front.w), [495.5, 495.5, 994, 994]);
  assert.deepEqual(plan.fronts.map(front => front.h), [1591, 1591, 200, 200]);
  assert.equal(p.modules[0].drawers.length, 2);
  assert.equal(moduleFront(p.modules[0]).kind, "mixed");
});

test("one tall door covers two cabinets", () => {
  const p = product([{ width: 500, rows: [800, 1200] }]);
  const low = groupOf(p).columns[0].cells[1].module.id, high = groupOf(p).columns[0].cells[0].module.id;
  const { plan } = apply(p, draft => { draft.cells[low].kind = "joined"; });
  assert.equal(plan.fronts.length, 1);
  assert.deepEqual([plan.fronts[0].h, plan.fronts[0].modules], [1997, [high, low]]);
  const draft = draftCombinaFronts(groupOf(p));
  draft.cells[high].kind = null;
  assert.match(buildCombinaFronts(p, "g", draft, null).errors[0].text, /сверху нет двери/);
});

test("fronts end above the plinth on every type of support", () => {
  for (const baseMode of ["legs", "pads", "body"]) {
    const p = product([{ width: 600, rows: [800] }], { baseMode }), id = p.modules[0].id;
    const { plan } = apply(p, draft => { Object.assign(draft.cells[id], { kind: "drawers", rows: drawerRows("drawers", 2) }); });
    near(plan.fronts.at(-1).y + plan.fronts.at(-1).h, 797);
    assert.equal(p.modules[0].drawers.length, 2);
  }
});

test("resizing the product moves drawer fronts, axes and boxes together", () => {
  const p = product([{ width: 600, rows: [800] }, { width: 600, rows: [800] }]), id = p.modules[0].id;
  apply(p, draft => { Object.assign(draft.cells[id], { kind: "drawers", rows: drawerRows("drawers", 3) }); });
  assert.equal(changeLinkedFacadeHeight(p.modules[0], p, null, 0, 150), true);
  const group = groupOf(p), draft = draftFromCombina(group, { bottomUp: true });
  draft.width = 1400; draft.height = 900;
  draft.columns.forEach(column => { column.width = 700; column.rows = [900]; });
  const next = modulesFromCombina(draft, { id: "g", previous: group.modules, thickness: 17, makeModule });
  Object.assign(p, { modules: next.modules, combinaVoids: next.voids });
  syncCombinaFronts(p);
  assert.equal(relinkDrawerSet(p.modules[0], p, null).error, undefined);
  const plan = planCombinaFronts(groupOf(p)), drawers = plan.fronts.filter(front => front.kind === "drawer");
  assert.equal(drawers[0].h, 150);
  near(drawers[2].y + drawers[2].h, 897);
  assert.equal(drawers[0].w, 695.5); // (1400 − 9) / 2, двери соседней колонки уже
  assert.deepEqual(drillingExportProblems(p.modules[0], p, null), []);
  assert.ok(isManagedFront(p.modules[0]));
});

test("impossible fronts are reported per cabinet and the project stays untouched", () => {
  const p = product([{ width: 600, rows: [300, 700] }]), saved = JSON.stringify(p), low = groupOf(p).columns[0].cells[1].module.id;
  const draft = draftCombinaFronts(groupOf(p));
  Object.assign(draft.cells[low], { kind: "drawers", rows: drawerRows("drawers", 5) });
  const result = buildCombinaFronts(p, "g", draft, null);
  assert.equal(result.errors[0].moduleId, low);
  assert.equal(JSON.stringify(p), saved);
  p.modules.find(module => module.id !== low).partitions_count = 1;
  const other = draftCombinaFronts(groupOf(p)), high = groupOf(p).columns[0].cells[0].module.id;
  Object.assign(other.cells[high], { kind: "drawers", rows: drawerRows("drawers", 2) });
  assert.match(buildCombinaFronts(p, "g", other, null).errors[0].text, /перегородка/);
});

test("each side is chosen on its own and changes the outer size", () => {
  const trim = sanitizeCombinaTrim({ enabled: true, left: { type: "panel", thickness_mm: 18 }, right: { type: "return" }, top: false });
  assert.deepEqual(combinaOuterDimensions({ width: 1000, height: 2000, depth: 580, trim }), { width: 1036, height: 2000, depth: 580 });
  assert.equal(trim.right.size_mm, 70);
  // Старый проект с одной общей шириной читается как две планки на уголке.
  assert.deepEqual(combinaTrimEdges({ enabled: true, side_mm: 40, top_mm: 20 }), { left: { type: "ear", size_mm: 40, width: 40 }, right: { type: "ear", size_mm: 40, width: 40 }, top: 20, bottom: 0, stepped: false });
  const draft = { dimensionMode: "opening", width: 0, trim: { enabled: true, left: { type: "ear", size_mm: 30 }, right: { type: "none" } }, columns: [{ width: 0 }] };
  setCombinaInputWidth(draft, 1500);
  assert.equal(draft.width, 1470);
  const p = product([{ width: 1000, rows: [2000] }]);
  const bad = draftFromCombina(groupOf(p), { bottomUp: true });
  bad.trim = { enabled: true, top: false, side_mm: 30, top_mm: 30, left: { type: "ear", size_mm: "" }, right: { type: "none" } };
  assert.match(validateCombina(bad, 17).join(), /планок/);
  apply(p, d => { d.trim = trim; });
  assert.match(renderCombinaIsometric(groupOf(p), { project: p }), /data-combina-trim="behind"/);
});

test("a plank, a deeper wall and a top strip may differ side by side", () => {
  const trim = sanitizeCombinaTrim({ enabled: true, left: { type: "panel", thickness_mm: 16.5, over_mm: 20 }, right: { type: "return", size_mm: 70, thickness_mm: 17 }, top_mm: 30 });
  assert.deepEqual(sanitizeCombinaTrim(JSON.parse(JSON.stringify(trim))), trim);
  assert.deepEqual(combinaOuterDimensions({ width: 1000, height: 2000, depth: 580, trim }), { width: 1033.5, height: 2030, depth: 600 });
  assert.equal(sanitizeCombinaTrim({ ...trim, left: { type: "panel", over_mm: 0 } }).left.over_mm, 0);
  const p = product([{ width: 600, rows: [2000] }]);
  apply(p, draft => { draft.trim = trim; });
  const depth = groupOf(p).depth;
  assert.deepEqual(combinaFrontParts(groupOf(p), p, null).filter(part => part.scope === "trim").map(part => [part.name, part.width_mm, part.height_mm, part.material]), [
    ["Боковая стенка левая", depth + 20, 2130, "Фасад 16.5 мм"], ["Планка в глубину правая", 70, 2130, "Фасад 17 мм"],
    ["Планка на уголке верхняя", 600, 30, "Фасад 18 мм"]]);
  const iso = renderCombinaIsometric(groupOf(p), { project: p });
  // Лицо планки вынесено на толщину фасада: 18 мм вперёд по проекции.
  assert.ok(iso.split('data-trim="top"')[1].includes(`matrix(1 0.15 0 1 -8.1 ${Math.round((-groupOf(p).height + 0.24 * 18) * 10) / 10})`));
  assert.ok(iso.indexOf('data-trim="right"') > iso.indexOf('data-trim="top"'), "the right side covers the end of the top strip");
  const draft = draftFromCombina(groupOf(p), { bottomUp: true });
  draft.trim.left.over_mm = "";
  assert.match(validateCombina(draft, 17).join(), /Вынос/);
});

test("closing planks are listed and drawn even before the facades are set up", () => {
  const p = product([{ width: 600, rows: [1500] }, { width: 600, rows: [2000] }], { differentHeights: true });
  for (const module of p.modules) module.combina.trim = sanitizeCombinaTrim({ enabled: true, mode: "stepped", left: { type: "panel", over_mm: 20 }, right: { type: "ear", size_mm: 40 }, top_mm: 30 });
  const group = groupOf(p), parts = combinaFrontParts(group, p, null), depth = group.depth;
  assert.equal(group.fronts, undefined);
  assert.deepEqual(parts.map(part => [part.name, part.width_mm, part.height_mm]), [
    ["Боковая стенка левая", depth + 20, 1630], ["Планка на уголке правая", 40, 2130],
    ["Планка на уголке у ступени", 40, 500], ["Планка на уголке верхняя", 600, 30], ["Планка на уголке верхняя", 600, 30]]);
  assert.equal(new Set(parts.map(part => part.id)).size, 5);
  const svg = renderCombinaFrontsSvg(group);
  assert.ok(svg.includes(`>${depth + 20} × 1630<`) && svg.includes(">600 × 30<"));
  assert.doesNotMatch(svg, /Планка|стенка|Щит/);
});

test("materials are separate and reach the cutting only when asked", () => {
  const p = product([{ width: 600, rows: [2000] }]), id = p.modules[0].id;
  apply(p, draft => {
    draft.cells[id].inner = { count: 2 };
    draft.trim = sanitizeCombinaTrim({ enabled: true, left: { type: "ear" }, right: { type: "panel" } });
    Object.assign(draft.settings.outer, { name: "МДФ эмаль", thickness_mm: 22 });
  });
  const parts = combinaFrontParts(groupOf(p), p, null);
  assert.deepEqual([...new Set(parts.map(part => `${part.scope}: ${part.material}`))], ["outer: МДФ эмаль 22 мм", "inner: ЛДСП 17 мм", "trim: МДФ эмаль 22 мм", "trim: МДФ эмаль 18 мм"]);
  // Полная боковина доходит до лицевой плоскости фасадов и до верха карниза, с ножками 100 мм.
  assert.deepEqual(parts.filter(part => part.scope === "trim").map(part => [part.name, part.width_mm, part.height_mm]),
    [["Планка на уголке левая", 30, 2130], ["Боковая стенка правая", 602, 2130], ["Планка на уголке верхняя", 600, 30]]);
  const names = () => calculateExtendedDetails(p).nestingPieces.filter(piece => piece.detailId.includes(":front")).map(piece => piece.material);
  assert.deepEqual(names(), ["ЛДСП 17 мм", "ЛДСП 17 мм"]);
  apply(p, draft => { draft.settings.outer.cut = true; Object.assign(draft.settings.inner, { mode: "own", name: "Дуб", thickness_mm: 16, cut: true }); });
  assert.deepEqual([...new Set(names())].sort(), ["Дуб 16 мм", "МДФ эмаль 18 мм", "МДФ эмаль 22 мм"]);
  assert.equal(summarizeFrontParts(combinaFrontParts(groupOf(p), p, null)).find(row => row.name === "Внутренний фасад ящика").qty, 2);
  assert.match(renderCombinaFrontsSvg(groupOf(p)), /data-front="door"/);
});

test("the wizard keeps doors, sides and gaps through editing and deletion", () => {
  const p = product([{ width: 600, rows: [800, 1200] }]);
  apply(p, draft => { draft.settings.gap_mm = 4; });
  const again = draftFromCombina(groupOf(p), { bottomUp: true });
  assert.equal(again.fronts.gap_mm, 4);
  const next = modulesFromCombina(again, { id: "g", previous: groupOf(p).modules, thickness: 17, makeModule });
  assert.ok(next.modules.every(module => module.front.kind === "doors" && module.combina.fronts.gap_mm === 4));
  const gone = planModuleDeletion(p, [p.modules[0].id]);
  assert.equal(planCombinaFronts(collectCombinas(gone.modules, gone.voids)[0]).fronts.length, 1);
});

test("saved slide offsets stay until they are typed again", () => {
  const p = { ...product([{ width: 600, rows: [800] }]), drawerSlideSystem: "blum_tandem" }, id = p.modules[0].id;
  const rows = () => p.modules[0].facadeScheme.rows.map(row => row.offset);
  apply(p, draft => { Object.assign(draft.cells[id], { kind: "drawers", rows: drawerRows("drawers", 2) }); }, { offsets: { next: 40, last: 55 } });
  assert.deepEqual(rows(), [40, 55]);
  apply(p, () => {}, { offsets: { next: 60, last: 60 } });
  assert.deepEqual(rows(), [40, 55]);
  apply(p, () => {}, { offsets: { next: 60, last: 62, edited: true } });
  assert.deepEqual(rows(), [60, 62]);
});

test("overlay drawers made by the older wizard join the grid instead of being lost", () => {
  const p = product([{ width: 600, rows: [800] }]), id = p.modules[0].id;
  apply(p, draft => { Object.assign(draft.cells[id], { kind: "drawers", rows: drawerRows("drawers", 3) }); });
  delete p.modules[0].front; delete p.modules[0].combina.fronts; delete p.modules[0].combina.trim;
  Object.assign(p.modules[0].facadeScheme, { left: 0, right: 0 });
  p.modules[0].drawers[0].id = "mine";
  const { plan } = apply(p);
  assert.equal(plan.fronts[0].w, 594);
  assert.equal(p.modules[0].drawers[0].id, "mine");
});

function resize(project, width, rows) {
  const group = groupOf(project), draft = draftFromCombina(group, { bottomUp: true });
  Object.assign(draft, { width, height: rows.reduce((a, b) => a + b, 0) });
  draft.columns = [{ ...draft.columns[0], width, rows }];
  const next = modulesFromCombina(draft, { id: "g", previous: group.modules, thickness: 17, makeModule });
  Object.assign(project, { modules: next.modules, combinaVoids: next.voids });
  syncCombinaFronts(project);
}

test("deleting the cabinet that carries a joined door is an export error", () => {
  const p = product([{ width: 600, rows: [800, 1200] }]), [high, low] = groupOf(p).columns[0].cells.map(cell => cell.module.id);
  apply(p, draft => { draft.cells[low].kind = "joined"; });
  assert.deepEqual(combinaFrontProblems(p, null), []);
  const gone = planModuleDeletion(p, [high]), after = { ...p, modules: gone.modules, combinaVoids: gone.voids };
  assert.deepEqual(combinaFrontProblems(after, null).map(item => item.moduleId), [low]);
  assert.match(combinaFrontProblems(after, null)[0].text, /сверху нет двери/);
  // Своя дверь снимает ошибку.
  apply(after, draft => { draft.cells[low].kind = "doors"; });
  assert.deepEqual(combinaFrontProblems(after, null), []);
});

test("shrinking the product until fronts do not fit is an export error, and growing back clears it", () => {
  const cases = [
    [cell => Object.assign(cell, { kind: "drawers", rows: drawerRows("drawers", 3) }), 600, [200]],
    [cell => Object.assign(cell, { kind: "mixed", rows: drawerRows("mixed", 2) }), 600, [405]],
    [cell => Object.assign(cell, { kind: "mixed", rows: drawerRows("mixed", 2) }), 600, [420]], // дверь 11 мм
    [cell => { cell.inner = { count: 3, openingIndex: null }; }, 600, [300]],
    [cell => Object.assign(cell, { kind: "doors", doors: 4 }), 180, [800]]
  ];
  for (const [edit, width, rows] of cases) {
    const p = product([{ width: 600, rows: [800] }]);
    apply(p, draft => edit(draft.cells.m1));
    assert.deepEqual(combinaFrontProblems(p, null), []);
    resize(p, width, rows);
    const saved = JSON.stringify(p);
    assert.ok(combinaFrontProblems(p, null).length, `${width} × ${rows}`);
    assert.equal(JSON.stringify(p), saved);
    resize(p, 600, [800]);
    assert.deepEqual(combinaFrontProblems(p, null), []);
  }
});

test("products without the facade wizard are never stopped", () => {
  const p = product([{ width: 600, rows: [800, 1200] }]);
  assert.deepEqual(combinaFrontProblems(p, null), []);
  assert.deepEqual(combinaFrontProblems({ modules: [] }, null), []);
});
