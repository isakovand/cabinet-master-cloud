import test from "node:test";
import assert from "node:assert/strict";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { collectCombinas } from "../src/domain/combina.js";
import { combinaFrontParts } from "../src/domain/combina-fronts.js";
import { sanitizeFrontSettings } from "../src/domain/combina-front-settings.js";
import { calculateShelfDrilling } from "../src/domain/drilling.js";
import { drawerSpace } from "../src/domain/sections.js";
import { createDefaultProject } from "../src/domain/project.js";
import { coverItems, buildCoverSheets } from "../src/exports/cover-sheet.js";
import { renderCombinaSvg } from "../src/renderers/combina-svg.js";
import { renderCombinaIsometric } from "../src/renderers/combina-isometric.js";

const module = (id, row, height_mm, extra = {}) => ({ id, type: "cabinet", width_mm: 800, height_mm, depth_mm: 400, qty: 1, shelves_count: 0, partitions_count: 0, drawers: [],
  combina: { id: "g", name: "Стенка", column: 0, row }, ...extra });
// Корпус, П-образная облицовка ниши под ним и ещё один корпус.
const project = (niche = {}, fronts) => {
  const modules = [module("m1", 0, 600), module("m2", 1, 500, { bottomPanelEnabled: false, backPanelEnabled: false, ...niche }), module("m3", 2, 700)];
  if (fronts) for (const m of modules) m.combina.fronts = sanitizeFrontSettings(fronts);
  return { ...createDefaultProject(), materialThickness_mm: 16.5, backPanelEnabled: false, modules };
};
const of = (items, id) => items.filter(item => item.moduleId === id);
const sizes = items => items.map(item => [item.partName ?? item.name, item.width_mm, item.height_mm, item.material]);

test("своя толщина меняет детали только этого модуля и даёт отдельный материал", () => {
  const before = calculateExtendedDetails(project()), after = calculateExtendedDetails(project({ boardThickness_mm: 25 }));
  assert.deepEqual(sizes(of(after.items, "m1")), sizes(of(before.items, "m1")));
  assert.deepEqual(sizes(of(after.items, "m2")), [["Левая боковина", 400, 500, "ЛДСП 25 мм"], ["Правая боковина", 400, 500, "ЛДСП 25 мм"], ["Крыша", 750, 400, "ЛДСП 25 мм"]]);
  assert.ok(after.nestingPieces.filter(piece => piece.moduleId === "m2").every(piece => piece.material === "ЛДСП 25 мм"));
});

test("полки и присадка считаются от толщины модуля, ящики остаются из плиты проекта", () => {
  const base = { ...createDefaultProject(), materialThickness_mm: 16, drawerSlideSystem: "dtc" }, thick = { ...module("m1", 0, 800, { shelves_count: 1, boardThickness_mm: 26 }) };
  const same = calculateShelfDrilling({ ...thick, boardThickness_mm: undefined }, { ...base, materialThickness_mm: 26 });
  assert.deepEqual(calculateShelfDrilling(thick, base).marksTop, same.marksTop);
  // В свету 800 − 52 = 748, как у корпуса 780 из 16 мм.
  assert.deepEqual(drawerSpace(thick, 16), { x: 10, width: 780 });
  const withDrawer = { ...thick, shelves_count: 0, drawers: [{ id: "d", type: "low", depth_mm: 350, qty: 1 }] };
  const items = calculateExtendedDetails({ ...base, backPanelEnabled: false, modules: [withDrawer] }).items;
  const floor = items.find(item => item.partName === "Дно ящика 1");
  assert.deepEqual([floor.width_mm, floor.material], [780 - 52, "ЛДСП 16 мм"]);
});

test("материал фасадов: деталей нет в общем раскрое, они есть в распиле фасадов", () => {
  const p = project({ boardMaterial: "front" }, { outer: { name: "МДФ", thickness_mm: 19 } }), details = calculateExtendedDetails(p), [group] = collectCombinas(p.modules);
  assert.equal(of(details.items, "m2").length + of(details.nestingPieces, "m2").length + of(details.stripPieces, "m2").length, 0);
  assert.ok(of(details.items, "m1").length);
  const parts = combinaFrontParts(group, p).filter(part => part.scope === "module");
  assert.deepEqual(sizes(parts), [["Левая боковина", 400, 500, "МДФ 19 мм"], ["Правая боковина", 400, 500, "МДФ 19 мм"], ["Крыша", 762, 400, "МДФ 19 мм"]]);
  assert.equal(coverItems(group, p).cover.length, 3);
  assert.equal(buildCoverSheets(group, p).plans[0].count, 3);
});

test("материал фасадов работает и без настроенных фасадов, своя толщина важнее", () => {
  const p = project({ boardMaterial: "front", boardThickness_mm: 22 }), [group] = collectCombinas(p.modules);
  assert.equal(of(calculateExtendedDetails(p).items, "m2").length, 0);
  assert.deepEqual([...new Set(combinaFrontParts(group, p).map(part => part.material))], ["Фасад 22 мм"]);
});

test("если раскрой фасадов включён, детали попадают в общий раскрой один раз и с присадкой", () => {
  const p = project({ boardMaterial: "front", shelves_count: 1 }, { outer: { name: "МДФ", thickness_mm: 18, cut: true } });
  const pieces = of(calculateExtendedDetails(p).nestingPieces, "m2");
  assert.deepEqual(pieces.map(piece => [piece.partName, piece.material]), [["Левая боковина", "МДФ 18 мм"], ["Правая боковина", "МДФ 18 мм"], ["Крыша", "МДФ 18 мм"], ["Полка", "МДФ 18 мм"]]);
  assert.ok(pieces[0].drillPoints.length);
});

test("у отдельного шкафа детали из фасадного материала не теряются", () => {
  const p = project({ boardMaterial: "front" }); p.modules = [p.modules[1]]; delete p.modules[0].combina;
  assert.deepEqual([...new Set(calculateExtendedDetails(p).items.map(item => item.material))], ["Фасад 18 мм"]);
});

test("на схеме и в 3D плита модуля нарисована своей толщины", () => {
  const plain = project(), thick = project({ boardThickness_mm: 40 });
  const draw = p => renderCombinaSvg(collectCombinas(p.modules)[0], { thickness: 16.5 }), iso = p => renderCombinaIsometric(collectCombinas(p.modules)[0], { project: p });
  assert.notEqual(draw(plain), draw(thick));
  assert.notEqual(iso(plain), iso(thick));
  const scale = Number(draw(thick).match(/data-mm-scale="([^"]+)"/)[1]);
  assert.ok(draw(thick).includes(`width="${Math.round(40 * scale * 10) / 10}" height="${Math.round(500 * scale * 10) / 10}"`));
});
