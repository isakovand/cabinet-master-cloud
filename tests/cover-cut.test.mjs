import assert from "node:assert/strict";
import test from "node:test";
import { addBoard } from "../src/domain/block-layout.js";
import { blocksFromCombina, modulesFromBlocks } from "../src/domain/combina-blocks.js";
import { collectCombinas, modulesFromCombina } from "../src/domain/combina.js";
import { combinaFrontParts } from "../src/domain/combina-fronts.js";
import { sanitizeFrontSettings } from "../src/domain/combina-front-settings.js";
import { coverSettings, partGrain, planCoverCut, sanitizeCover } from "../src/domain/cover-cut.js";
import { buildCoverSheets, coverPrintProblem, renderCoverHtml } from "../src/exports/cover-sheet.js";
import { renderCombinaSideSvg } from "../src/renderers/combina-side-svg.js";

const T = 17, trim = { enabled: true, left: { type: "panel", thickness_mm: 18, over_mm: 0 }, right: { type: "panel", thickness_mm: 18, over_mm: 0 }, top: false };
/** Низ глубиной 570, верх 400 у стены, между ними щит; двери только у верхнего ряда. */
function product(over = { over_left_mm: 18, over_right_mm: 18 }) {
  let n = 0;
  const makeModule = () => ({ id: `m${++n}`, type: "cabinet", qty: 1, shelves_count: 2, partitions_count: 0, shelfGaps_mm: [], shelfGapLocks: [], drawers: [] });
  const draft = { name: "Шкаф", width: 1200, height: 2215, depth: 570, bottomUp: true, heightModel: "body", baseMode: "legs", dimensionMode: "cabinet", columns: [{ width: 600, rows: [615, 1100, 500] }, { width: 600, rows: [615, 1100, 500] }] };
  const { modules } = modulesFromCombina(draft, { id: "c", thickness: T, makeModule }), group = collectCombinas(modules)[0];
  const deep = blocksFromCombina(group).map(b => b.y > 0 ? { ...b, depth: 400, align: "back" } : b);
  const blocks = addBoard(deep, new Set(["m2", "m5"]), "bottom", { id: "p1", key: "board:p1", thickness: 18, depth: 570, material: "front", align: "front", ...over });
  const result = modulesFromBlocks(blocks, { group, thickness: T, makeModule });
  for (const item of [...result.modules, ...result.voids]) Object.assign(item.combina, { trim, fronts: sanitizeFrontSettings({}) });
  for (const id of ["m3", "m6"]) result.modules.find(m => m.id === id).front = { kind: "doors" };
  const project = { projectName: "П", materialThickness_mm: T, backPanelThickness_mm: 3, modules: result.modules, combinaVoids: result.voids };
  return { blocks, project, group: collectCombinas(...JSON.parse(JSON.stringify([result.modules, result.voids])))[0] };
}
const geometry = () => ({ shelves: [200, 350], drawers: [] });

const item = (w, h, grain = "x", qty = 1) => ({ code: "П1", material: "МДФ", w, h, grain, qty });
const placed = plan => plan.flatMap(p => p.sheets.flat());

test("настройки раскладки: пишутся только отличия, мусор отбрасывается", () => {
  assert.equal(sanitizeCover({ length_mm: 2800, rotate: false, kerf_mm: -1, grain: { x: "w" } }), null);
  assert.deepEqual(sanitizeCover({ length_mm: 2440, width_mm: 1220, rotate: true, fronts: true, grain: { "auto:a": "any", "auto:b": "z" } }), { length_mm: 2440, width_mm: 1220, rotate: true, fronts: true, grain: { "auto:a": "any" } });
  assert.equal(coverSettings(null).length_mm, 2800);
  assert.deepEqual([{ id: "a", scope: "trim", width_mm: 60, height_mm: 2000 }, { id: "a", scope: "trim", width_mm: 900, height_mm: 40 }, { id: "a", scope: "outer", width_mm: 900, height_mm: 300 }].map(p => partGrain(p)), ["h", "w", "h"]);
});

test("направление текстуры и запрет поворота меняют раскладку", () => {
  const [along] = placed(planCoverCut([item(1000, 300)], {})), [across] = placed(planCoverCut([item(1000, 300, "y")], {}));
  assert.deepEqual([along.w, along.h, along.grain, across.w, across.h, across.grain], [1000, 300, "x", 300, 1000, "x"]);
  // Поперёк листа 2440 × 1220 деталь 1500 встаёт только с поворотом.
  const sheet = { length_mm: 2440, width_mm: 1220 }, tall = [item(300, 1500, "x")];
  assert.deepEqual(planCoverCut(tall, sheet)[0].rejected.map(r => r.turn), [true]);
  const [turned] = placed(planCoverCut(tall, { ...sheet, rotate: true }));
  assert.deepEqual([turned.w, turned.h, turned.grain], [1500, 300, "y"]);
  assert.equal(placed(planCoverCut([item(300, 1500, null)], sheet)).length, 1);
});

test("детали не пересекаются, не выходят за отступ и держат пропил", () => {
  const settings = { length_mm: 2440, width_mm: 1220, kerf_mm: 4, edge_mm: 15, rotate: true };
  const plans = planCoverCut([item(1582, 400, "x", 3), item(715, 570, "x", 4), item(1236, 570), item(2300, 30, "x", 5), item(2500, 100)], settings);
  assert.equal(plans[0].rejected.length, 1);
  assert.equal(placed(plans).length, 13);
  for (const sheet of plans[0].sheets) for (const [i, a] of sheet.entries()) {
    assert.ok(a.x >= 15 && a.y >= 15 && a.x + a.w <= 2425.05 && a.y + a.h <= 1205.05);
    for (const b of sheet.slice(i + 1)) assert.ok(a.x + a.w + 3.9 <= b.x || b.x + b.w + 3.9 <= a.x || a.y + a.h + 3.9 <= b.y || b.y + b.h + 3.9 <= a.y);
  }
});

test("детали на А4 и раскладка строятся из изделия, настройки переживают правку блоков", () => {
  const { group, project } = product(), built = buildCoverSheets(group, project, {});
  assert.ok(built.cover.every(i => i.plank) && built.cover.length === 5, built.cover.map(i => i.name).join());
  const drawn = built.parts.join("");
  for (const { code } of built.cover) assert.match(drawn, new RegExp(`data-sheet-front="${code}"`));
  assert.match(built.parts[0], /viewBox="0 0 210 297"/); assert.match(built.layout[0], /viewBox="0 0 297 210"/);
  assert.match(renderCoverHtml(built.parts, { title: "т" }), /A4 portrait/);
  assert.equal(built.layout.join("").match(/data-cut-piece/g).length, 5);
  assert.equal(buildCoverSheets(group, project, {}, { fronts: true }).layout.join("").match(/data-cut-piece/g).length, 5 + combinaFrontParts(group, project, {}).filter(p => p.front).length);
  const cover = { rotate: true, grain: { "auto:x": "w" } };
  for (const m of [...project.modules, ...project.combinaVoids]) m.combina.cover = cover;
  const next = collectCombinas(project.modules, project.combinaVoids)[0], saved = modulesFromBlocks(blocksFromCombina(next), { group: next, thickness: T, makeModule: () => null });
  assert.deepEqual(collectCombinas(saved.modules, saved.voids)[0].cover, cover);
});

test("сбоку крыша и дно каждого корпуса видны голубым пунктиром", () => {
  const svg = renderCombinaSideSvg(product().group, { geometry: () => ({ shelves: [] }) });
  for (const part of ["roof", "bottom"]) assert.equal(svg.match(new RegExp(`data-part="hidden-${part}"[^>]*stroke="#8cc4e6"`, "g")).length, 6);
});

test("Печать неполной раскладки блокируется, чертежи деталей остаются доступны", () => {
  const { group, project } = product();
  const partial = buildCoverSheets(group, project, {}, { length_mm: 1450, width_mm: 800 });
  assert.ok(partial.layout.length > 0 && partial.plans.some(plan => plan.rejected.length > 0));
  assert.match(coverPrintProblem(partial, "layout"), /Не помещаются.*напечатать полную раскладку/);
  assert.equal(coverPrintProblem(partial, "parts"), "");
  const complete = buildCoverSheets(group, project, {}, { length_mm: 2800, width_mm: 2070 });
  assert.equal(coverPrintProblem(complete, "layout"), "");
});
