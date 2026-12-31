import { renderCombinaFrontsSvg } from "../src/renderers/combina-fronts-svg.js";
import assert from "node:assert/strict";
import test from "node:test";
import { addBoard, layoutColumns, mergeBlocks, removeBoard, resizeBlock, resizeLayoutHeight, resizeLayoutWidth, selectionRect, splitBlocks } from "../src/domain/block-layout.js";
import { blocksFromCombina, modulesFromBlocks, validateBlocks } from "../src/domain/combina-blocks.js";
import { collectCombinas, combinaDepth, combinaOuterDimensions, combinaFloorModuleBase, combinaSetback, draftFromCombina, modulesFromCombina, planModuleDeletion, sanitizeCombinaMeta, sanitizeCombinaVoids } from "../src/domain/combina.js";
import { alignedCell, combinaFrontParts, frontCutParts, planCombinaFronts } from "../src/domain/combina-fronts.js";
import { sanitizeFrontSettings } from "../src/domain/combina-front-settings.js";
import { renderCombinaSvg, combinaTrimGeometry } from "../src/renderers/combina-svg.js";
import { renderCombinaIsometric } from "../src/renderers/combina-isometric.js";
import { BOARD_PAINT } from "../src/renderers/module-appearance.js";
import { splitSizes } from "../src/ui/features/combina-blocks-editor.js";

const T = 17;
const makeModule = id => ({ id, type: "cabinet", qty: 1, shelves_count: 0, partitions_count: 0, shelfGaps_mm: [], shelfGapLocks: [], drawers: [] });
/** Колонна 600 и две колонки 600 с уровнями 645, 770 и 800; ножки 100. */
function product({ base = "legs", extra = {} } = {}) {
  let n = 0;
  const draft = { name: "Шкаф", width: 1800, height: 2215, depth: 550, bottomUp: true, heightModel: "body", baseMode: base, dimensionMode: "cabinet", ...extra,
    columns: [{ width: 600, rows: [2215] }, { width: 600, rows: [645, 770, 800] }, { width: 600, rows: [645, 770, 800] }] };
  const { modules } = modulesFromCombina(draft, { id: "c", thickness: T, makeModule: () => makeModule(`m${++n}`) });
  return collectCombinas(modules)[0]; // m1 колонна; m2 m3 m4 и m5 m6 m7 снизу вверх
}
const keys = (...ids) => new Set(ids);
let fresh = 0;
const newBlock = () => { const id = `n${++fresh}`; return { key: id, id }; };
const save = (group, blocks) => modulesFromBlocks(blocks, { group, thickness: T, makeModule: block => makeModule(block.id) });
const regroup = ({ modules, voids }) => collectCombinas(modules, voids)[0];
const topInThree = group => splitBlocks(blocksFromCombina(group), keys("m4", "m7"), "x", [400, 400, 400], newBlock).blocks;
const cellOf = (group, id) => group.columns.flatMap(c => c.cells).find(c => c.module.id === id);

test("верх делится на три, низ и колонна сбоку остаются на месте", () => {
  const group = product(), result = save(group, topInThree(group)), next = regroup(result);
  assert.equal(next.free, true);
  assert.deepEqual([next.width, next.height], [1800, 2315]);
  assert.equal(result.removed.length, 0);
  assert.equal(next.modules.length, 8);
  assert.deepEqual([next.columns.length, next.columns[1].width], [2, 1200]);
  for (const id of ["m1", "m2", "m3", "m5", "m6"]) {
    const { module: was, ...before } = cellOf(group, id), { module: now, ...after } = cellOf(next, id);
    assert.deepEqual(after, before);
    assert.deepEqual([now.width_mm, now.height_mm, now.bottomModule], [was.width_mm, was.height_mm, was.bottomModule]);
  }
  assert.deepEqual(next.columns[1].cells.slice(0, 3).map(c => [c.x, c.y, c.width, c.height]), [[600, 0, 400, 800], [1000, 0, 400, 800], [1400, 0, 400, 800]]);
  assert.deepEqual(next.columns[1].cells.slice(0, 2).map(c => c.module.id), ["m4", "m7"]);
});

test("координаты блоков переживают сохранение и повторное открытие", () => {
  const group = product(), result = save(group, topInThree(group));
  const stored = JSON.parse(JSON.stringify(result.modules)).map(m => ({ ...m, combina: sanitizeCombinaMeta(m.combina) }));
  const next = collectCombinas(stored)[0];
  assert.deepEqual(blocksFromCombina(next).map(b => [b.id, b.x, b.y, b.w, b.h]), blocksFromCombina(regroup(result)).map(b => [b.id, b.x, b.y, b.w, b.h]));
  assert.equal(sanitizeCombinaMeta({ ...result.modules[0].combina, block: { x_mm: -5, y_mm: 0 } }).block, undefined);
});

test("раскладка, которая сводится к колонкам, снова хранится колонками", () => {
  const group = product(), next = regroup(save(group, topInThree(group)));
  const top = next.columns[1].cells.slice(0, 3).map(c => c.module.id);
  const back = splitBlocks(blocksFromCombina(next), keys(...top), "x", [600, 600], newBlock);
  const result = save(next, back.blocks), again = regroup(result);
  assert.equal(again.free, undefined);
  assert.equal(again.columns.length, 3);
  assert.deepEqual(result.removed.map(m => m.id), [top[2]]);
  assert.ok(result.modules.every(m => !m.combina.block));
  assert.equal(draftFromCombina(again, { bottomUp: true }).columns[1].rows.length, 3);
});

test("объединение по ширине и по высоте даёт один корпус с основанием нижнего", () => {
  const group = product({ base: "pads" }), all = blocksFromCombina(group);
  const wide = save(group, mergeBlocks(all, keys("m3", "m6")).blocks);
  assert.deepEqual(wide.removed.map(m => m.id), ["m6"]);
  assert.equal(wide.modules.find(m => m.id === "m3").width_mm, 1200);
  const tall = save(group, mergeBlocks(all, keys("m2", "m3", "m4")).blocks), kept = tall.modules.find(m => m.id === "m4");
  assert.deepEqual([kept.height_mm, kept.combina.base_mm, kept.combina.extension_mm, kept.openBottomRearRail], [2308, 7, 93, true]);
  assert.equal(regroup(tall).free, undefined);
});

test("не прямоугольник объединить и разбить нельзя", () => {
  const all = blocksFromCombina(product());
  assert.equal(selectionRect(all, keys("m2", "m6")), null);
  assert.equal(mergeBlocks(all, keys("m1", "m2")), null);
  assert.equal(splitBlocks(all, keys("m2", "m3", "m5"), "x", [600, 600], newBlock), null);
  assert.equal(splitBlocks(all, keys("m4", "m7"), "x", [400, 400], newBlock), null);
});

test("разбивка по высоте оставляет основание только нижнему корпусу", () => {
  const group = product(), result = save(group, splitBlocks(blocksFromCombina(group), keys("m1"), "y", [715, 1600], newBlock).blocks);
  const column = regroup(result).columns[0];
  assert.deepEqual(column.cells.map(c => [c.module.height_mm, c.module.combina.base_mm, c.module.bottomModule]), [[1600, 0, false], [615, 100, true]]);
});

test("ширина и высота блока двигают только его стык", () => {
  const group = product(), blocks = topInThree(group), at = (list, id) => list.find(b => b.id === id);
  const wide = resizeBlock(blocks, "m4", "x", 500);
  assert.deepEqual([at(wide, "m4").w, at(wide, "m7").x, at(wide, "m7").w, at(wide, "m2").w], [500, 1100, 300, 600]);
  const tall = resizeBlock(blocks, "m3", "y", 700); // стык под всем верхним рядом
  assert.deepEqual([at(tall, "m3").h, at(tall, "m6").h, at(tall, "m4").y, at(tall, "m4").h, at(tall, "m1").h], [700, 700, 1445, 870, 2315]);
  assert.equal(resizeBlock(blocks, "m4", "x", 900), null);
  const narrower = resizeLayoutWidth(blocks, 1500);
  assert.equal(Math.max(...narrower.map(b => b.x + b.w)), 1500);
  assert.deepEqual(validateBlocks(narrower, T), []);
  const lower = resizeLayoutHeight(blocks, 2215);
  assert.deepEqual([at(lower, "m1").h, at(lower, "m4").h, at(lower, "m3").h], [2215, 700, 770]);
});

test("слишком узкие части не сохраняются", () => {
  const group = product(), blocks = splitBlocks(blocksFromCombina(group), keys("m4", "m7"), "x", [1170, 30], newBlock).blocks;
  assert.match(validateBlocks(blocks, T).join(), /слишком мало/);
  assert.throws(() => save(group, blocks), /слишком мало/);
});

test("проём внутри свободной раскладки и удаление корпуса держат остальные на месте", () => {
  const group = product(), blocks = topInThree(group).map(b => b.id === "m7" ? { ...b, empty: true } : b);
  const result = save(group, blocks), next = regroup(result);
  assert.deepEqual([result.voids.length, result.removed[0].id, next.free, next.voids.length], [1, "m7", true, 1]);
  const plan = planModuleDeletion({ modules: result.modules, combinaVoids: sanitizeCombinaVoids(result.voids) }, ["m2"]);
  const after = collectCombinas(plan.modules, plan.voids)[0];
  assert.deepEqual([after.free, after.width, after.height, after.voids.length], [true, 1800, 2315, 2]);
});

test("тип опоры есть только у нижних блоков", () => {
  const group = product(), next = regroup(save(group, topInThree(group)));
  assert.equal(combinaFloorModuleBase(next, "m5").mode, "legs");
  assert.equal(combinaFloorModuleBase(next, "m4"), null);
  assert.deepEqual(next.baseline.map(c => c.module.id), ["m1", "m2", "m5"]);
});

test("фасады обычных колонок и тех же корпусов блоками совпадают", () => {
  const group = product(), fronts = sanitizeFrontSettings({}), blocks = blocksFromCombina(group);
  const doors = g => ({ ...g, fronts, columns: g.columns.map(c => ({ ...c, cells: c.cells.map(cell => ({ ...cell, module: { ...cell.module, front: { kind: "doors" } } })) })) });
  const free = regroup({ modules: group.modules.map(m => { const b = blocks.find(x => x.id === m.id); return { ...m, combina: { ...m.combina, block: { x_mm: b.x, y_mm: b.y } } }; }) });
  assert.equal(free.free, true);
  for (const trim of [undefined, { enabled: true, side_mm: 30, top_mm: 30, mode: "straight" }, { enabled: true, side_mm: 30, top_mm: 30, mode: "stepped" }]) {
    const plan = g => planCombinaFronts({ ...doors(g), trim }).fronts.map(({ column, ...f }) => f).sort((a, b) => a.moduleId.localeCompare(b.moduleId));
    assert.deepEqual(plan(free), plan(group));
  }
});

test("фасады трёх верхних не перекрываются, общая дверь требует совпадения стыков", () => {
  const group = product(), result = save(group, topInThree(group)), fronts = sanitizeFrontSettings({});
  result.modules.forEach(m => { m.combina.fronts = fronts; m.front = { kind: "doors" }; });
  const next = regroup(result), plan = planCombinaFronts(next), gap = plan.settings.gap_mm;
  assert.deepEqual(plan.problems, []);
  const top = plan.fronts.filter(f => f.y < 100 && f.x > 590).sort((a, b) => a.x - b.x);
  assert.equal(top.length, 3);
  for (let i = 1; i < 3; i += 1) assert.ok(top[i].x - top[i - 1].x - top[i - 1].w >= gap - 0.01);
  for (const [i, a] of plan.fronts.entries()) for (const b of plan.fronts.slice(i + 1))
    assert.ok(a.x + a.w <= b.x + .01 || b.x + b.w <= a.x + .01 || a.y + a.h <= b.y + .01 || b.y + b.h <= a.y + .01, `${a.moduleId}/${b.moduleId}`);
  assert.equal(combinaFrontParts(next, { materialThickness_mm: T, modules: next.modules }, {}).length, 8);
  const cells = next.columns.flatMap(c => c.cells);
  assert.equal(alignedCell(cells, cellOf(next, "m3"), -1), undefined);
  assert.equal(alignedCell(cells, cellOf(next, "m2"), -1).module.id, "m3");
  result.modules.find(m => m.id === "m3").front = { kind: "joined" };
  assert.match(planCombinaFronts(regroup(result)).problems.map(p => p.text).join(), /сверху нет двери/);
});

test("ступенчатый карниз идёт по верхнему контуру блоков", () => {
  const group = product(), blocks = topInThree(group).map(b => b.id === "m7" ? { ...b, h: 700 } : b);
  const result = save(group, blocks);
  result.modules.forEach(m => { m.combina.trim = { enabled: true, side_mm: 30, top_mm: 30, mode: "stepped" }; });
  const next = regroup(result);
  assert.deepEqual(next.skyline.map(s => [s.x, s.width, s.height]), [[0, 1000, 2315], [1000, 400, 2215], [1400, 400, 2315]]);
  assert.equal(combinaTrimGeometry(next).entries.filter(e => e.kind === "top").length, 3);
});

test("чертёж и 3D показывают все блоки, широкий корпус рисуется после нижних", () => {
  const group = product(), merged = mergeBlocks(topInThree(group), keys("m3", "m6")).blocks, next = regroup(save(group, merged));
  const svg = renderCombinaSvg(next, { selection: new Set(["m3"]) });
  assert.equal([...svg.matchAll(/data-block="/g)].length, 7);
  assert.equal([...svg.matchAll(/aria-pressed="true"/g)].length, 1);
  assert.match(svg, />1200 × 770</);
  const iso = renderCombinaIsometric(next, { project: { materialThickness_mm: T, modules: next.modules, backPanelThickness_mm: 3 }, settings: {}, interactive: true });
  const order = [...iso.matchAll(/data-combina-module="([^"]+)"/g)].map(m => m[1]);
  assert.equal(order.length, 7);
  assert.ok(order.indexOf("m3") > order.indexOf("m5") && order.indexOf("m4") > order.indexOf("m3"));
});

test("введённые размеры стоят, остальные делят остаток", () => {
  assert.deepEqual(splitSizes(1200, 3), [400, 400, 400]);
  assert.deepEqual(splitSizes(1200, 3, [500]), [500, 350, 350]);
  assert.deepEqual(splitSizes(1000, 3, [null, 333.3]), [333.4, 333.3, 333.3]);
  assert.ok(layoutColumns(blocksFromCombina(product())));
});

test("мелкий корпус выравнивается по задней стенке", () => {
  const group = product(), set = (list, id, patch) => list.map(b => b.id === id ? { ...b, ...patch } : b);
  const result = save(group, set(blocksFromCombina(group), "m4", { depth: 350, align: "back" })), next = regroup(result);
  const m4 = next.modules.find(m => m.id === "m4"), m7 = next.modules.find(m => m.id === "m7");
  assert.equal(next.free, undefined);
  assert.deepEqual([next.depth, combinaSetback(next, m4), combinaSetback(next, m7)], [550, 200, 0]);
  assert.equal(sanitizeCombinaMeta(m4.combina).depthAlign, "back");
  assert.match(renderCombinaSvg(next), /data-setback="200"/);
  // В 3D корпус уходит вглубь на 200 мм: вправо на 0,45 и вверх на 0,24 глубины.
  const iso = g => renderCombinaIsometric(g, { project: { materialThickness_mm: T, modules: g.modules, backPanelThickness_mm: 3 }, settings: {}, interactive: true });
  const place = svg => svg.match(/data-combina-module="m4"[^>]*translate\(([-\d.]+) ([-\d.]+)\)/).slice(1).map(Number);
  const front = regroup(save(group, set(blocksFromCombina(group), "m4", { depth: 350 })));
  const [ax, ay] = place(iso(next)), [bx, by] = place(iso(front));
  assert.deepEqual([Math.round(ax - bx), Math.round(ay - by)], [90, -48]);
  // «Разбивка» колонок и новые части при разбивке сохраняют выравнивание.
  const draft = draftFromCombina(next, { bottomUp: true }), kept = modulesFromCombina(draft, { id: "c", previous: next.modules.map(m => ({ ...m, combina: { ...m.combina } })), thickness: T, makeModule: () => makeModule("x") });
  assert.equal(kept.modules.find(m => m.id === "m4").combina.depthAlign, "back");
  const parts = splitBlocks(blocksFromCombina(next), keys("m4"), "x", [300, 300], newBlock);
  assert.ok(parts.blocks.filter(b => parts.keys.includes(b.key)).every(b => b.align === "back" && b.depth === 350));
});

test("одна дверь не закрывает корпуса с лицом на разной глубине", () => {
  const group = product(), blocks = blocksFromCombina(group).map(b => b.id === "m3" ? { ...b, depth: 400, align: "back" } : b);
  const result = save(group, blocks), fronts = sanitizeFrontSettings({});
  result.modules.forEach(m => { m.combina.fronts = fronts; m.front = { kind: m.id === "m3" ? "joined" : "doors" }; });
  assert.match(planCombinaFronts(regroup(result)).problems.map(p => p.text).join(), /на разной глубине/);
  result.modules.find(m => m.id === "m3").combina.depthAlign = undefined;
  assert.deepEqual(planCombinaFronts(regroup(result)).problems, []);
});

const board = (patch = {}) => ({ id: "p1", key: "board:p1", thickness: 18, depth: 550, material: "front", align: "front", ...patch });
const byId = (list, id) => list.find(b => b.id === id);

test("планка под верхним рядом забирает толщину у него и попадает в детали", () => {
  const group = product(), blocks = addBoard(blocksFromCombina(group), keys("m4", "m7"), "bottom", board());
  assert.deepEqual([byId(blocks, "m4").h, byId(blocks, "m4").y, byId(blocks, "m3").h], [782, 1533, 770]);
  const result = save(group, blocks), next = regroup(JSON.parse(JSON.stringify(result)));
  assert.deepEqual([next.free, next.height, next.width, next.boards.length, next.voids.length], [true, 2315, 1800, 1, 0]);
  const project = { materialThickness_mm: T, modules: result.modules, combinaVoids: result.voids };
  const [part] = combinaFrontParts(next, project, {});
  assert.deepEqual([part.name, part.width_mm, part.height_mm, part.material, part.cut, part.moduleId], ["Щит горизонтальный", 550, 1200, "Фасад 18 мм", false, "m3"]);
  assert.equal(frontCutParts(project, {}).length, 0);
  result.voids[0].board = { ...result.voids[0].board, material: "body", flush: true };
  const [cut] = frontCutParts(project, {});
  assert.deepEqual([cut.width_mm, cut.material], [568, "ЛДСП 18 мм"]);
  assert.match(renderCombinaSvg(next), new RegExp(`data-part="board" fill="${BOARD_PAINT.edge}"`));
  assert.match(renderCombinaIsometric(next, { project: { ...project, backPanelThickness_mm: 3 }, settings: {} }), new RegExp(`data-part="board"[\\s\\S]*fill="${BOARD_PAINT.top}"`));
});

test("цвет щита сохраняется и виден на всех картинках, чужая строка в проект не попадает", () => {
  const blocks = addBoard(blocksFromCombina(product()), keys("m4", "m7"), "bottom", board({ thickness: 16.5, color: "#4B5056" }));
  const result = save(product(), blocks), next = regroup(JSON.parse(JSON.stringify(result))), project = { materialThickness_mm: T, backPanelThickness_mm: 3, modules: result.modules };
  assert.deepEqual([next.boards[0].board.color, next.boards[0].height_mm], ["#4b5056", 16.5]);
  for (const svg of [renderCombinaSvg(next), renderCombinaFrontsSvg(next), renderCombinaIsometric(next, { project, settings: {} })]) assert.match(svg, /fill="#4b5056"/);
  result.voids[0].board.color = '#fff" onload="x';
  assert.equal("color" in regroup(result).boards[0].board, false);
});

test("щит глубже корпусов задаёт габарит изделия и выступает назад или вперёд", () => {
  const make = patch => regroup(save(product(), addBoard(blocksFromCombina(product()), keys("m4", "m7"), "bottom", board({ depth: 700, ...patch }))));
  const back = make({}), front = make({ align: "back" });
  assert.deepEqual([back.depth, combinaDepth(back), combinaOuterDimensions(back).depth, combinaSetback(back, back.boards[0])], [550, 700, 700, 0]);
  assert.deepEqual([combinaDepth(front), combinaSetback(front, front.boards[0])], [700, -150]);
  // Стенка на 20 мм впереди корпуса прибавляется, только если щит не выступает дальше неё.
  const trim = { enabled: true, left: { type: "panel", over_mm: 20 }, right: { type: "none" }, top: false };
  assert.deepEqual([combinaOuterDimensions({ ...back, trim }).depth, combinaOuterDimensions({ ...front, trim }).depth], [720, 700]);
  assert.equal(combinaDepth(make({ depth: 400 })), 550);
});

test("сдвиг стыка переносит планку, не меняя её толщину", () => {
  const blocks = addBoard(blocksFromCombina(product()), keys("m4", "m7"), "bottom", board());
  const next = resizeBlock(blocks, "m3", "y", 700);
  assert.deepEqual([byId(next, "m3").h, byId(next, "m6").h, byId(next, "board:p1").y, byId(next, "board:p1").h, byId(next, "m4").h], [700, 700, 1445, 18, 852]);
  assert.deepEqual([byId(resizeBlock(blocks, "board:p1", "y", 22), "board:p1").h], [22]);
  const side = addBoard(blocksFromCombina(product()), keys("m1"), "right", board());
  assert.deepEqual([byId(side, "m1").w, byId(side, "board:p1").h], [582, 2315]);
  const wide = resizeLayoutWidth(side, 2100);
  assert.deepEqual([byId(wide, "board:p1").w, Math.max(...wide.map(b => b.x + b.w))], [18, 2100]);
  const roof = addBoard(blocksFromCombina(product()), keys("m1", "m4", "m7"), "top", board());
  assert.equal(roof, null); // верх колонны и двух корпусов разной высоты не прямоугольник
  const lid = addBoard(blocksFromCombina(product()), keys("m4", "m7"), "top", board()), taller = resizeLayoutHeight(lid, 2415);
  assert.deepEqual([byId(taller, "board:p1").h, byId(taller, "board:p1").y, byId(taller, "m4").h, byId(taller, "m1").h], [18, 2397, 882, 2415]);
});

test("планка снимается и возвращает место, под нижние корпуса её не поставить", () => {
  const before = blocksFromCombina(product()), blocks = addBoard(before, keys("m4", "m7"), "bottom", board());
  assert.equal(removeBoard(blocks, "board:p1").reduce((sum, b) => sum + b.w * b.h, 0), before.reduce((sum, b) => sum + b.w * b.h, 0));
  assert.equal(addBoard(before, keys("m2", "m5"), "bottom", board()), null);
  const merged = mergeBlocks(blocks, new Set(["board:p1", "m4", "m7"]));
  assert.equal(merged.blocks.some(b => b.board), false);
});

test("дверь не проходит через планку, фасады вокруг неё не пересекаются", () => {
  const group = product(), blocks = addBoard(blocksFromCombina(group), keys("m3"), "top", board()), result = save(group, blocks), fronts = sanitizeFrontSettings({});
  [...result.modules, ...result.voids].forEach(m => { m.combina.fronts = fronts; });
  result.modules.forEach(m => { m.front = { kind: m.id === "m3" ? "joined" : "doors" }; });
  assert.match(planCombinaFronts(regroup(result)).problems.map(p => p.text).join(), /сверху нет двери/);
  result.modules.find(m => m.id === "m3").front = { kind: "doors" };
  const plan = planCombinaFronts(regroup(result)), at = id => plan.fronts.find(f => f.moduleId === id);
  assert.deepEqual(plan.problems, []);
  assert.ok(at("m3").y - at("m4").y - at("m4").h >= 18);
});
