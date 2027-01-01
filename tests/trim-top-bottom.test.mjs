import assert from "node:assert/strict";
import test from "node:test";
import { combinaPlateParts } from "../src/domain/combina-fronts.js";
import { combinaExtent, combinaTrimGeometry, plankReach } from "../src/domain/combina-trim.js";
import { renderCombinaIsometric } from "../src/renderers/combina-isometric.js";
import { addBoard } from "../src/domain/block-layout.js";
import { blocksFromCombina, modulesFromBlocks } from "../src/domain/combina-blocks.js";
import { collectCombinas, combinaClearance, combinaOuterDimensions, modulesFromCombina, sanitizeCombinaTrim } from "../src/domain/combina.js";
import { sanitizeFrontSettings } from "../src/domain/combina-front-settings.js";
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
const reach = (group, kind, face = 18) => { const geometry = combinaTrimGeometry(group); return geometry.entries.filter(e => e.kind === kind).map(e => plankReach(group, geometry, e, face)); };
const withTrim = (trim, change = () => {}) => {
  const { project } = product();
  for (const item of [...project.modules, ...project.combinaVoids]) item.combina.trim = trim;
  change(project);
  return { project, group: collectCombinas(project.modules, project.combinaVoids)[0] };
};

const panel = { type: "panel", thickness_mm: 18 };
const part = (group, name) => combinaPlateParts(group, { materialThickness_mm: T }).find(p => p.name === name);
const entry = (group, kind) => combinaTrimGeometry(group).entries.find(e => e.kind === kind);

test("крыша и низ: лишнее отбрасывается, старые проекты не меняются", () => {
  assert.equal(sanitizeCombinaTrim({ enabled: true, top: { type: "x" } }).top, undefined);
  assert.equal(sanitizeCombinaTrim({ enabled: true, top: false }).top, false);
  assert.deepEqual(sanitizeCombinaTrim({ enabled: true, top: { ...panel, over_mm: 5, inside: true, a: 1 }, bottom: { type: "plinth", back_mm: 40, size_mm: 3 } }).top, { ...panel, over_mm: 5, inside: true });
  assert.deepEqual(sanitizeCombinaTrim({ enabled: true, bottom: { type: "plinth", back_mm: 40, size_mm: 3 } }).bottom, { type: "plinth", back_mm: 40 });
  assert.equal("bottom" in sanitizeCombinaTrim({ enabled: true, bottom: { type: "none" } }), false);
});

test("крыша накрывает боковые стенки или стоит между ними", () => {
  const over = withTrim({ ...trim, top: panel }).group, inside = withTrim({ ...trim, top: { ...panel, inside: true } }).group;
  assert.deepEqual([part(over, "Крыша").width_mm, part(over, "Крыша").height_mm], [418, 1236]);
  assert.equal(part(inside, "Крыша").height_mm, 1200);
  // Накрытая стенка кончается под крышей, иначе она на толщину крыши выше.
  assert.equal(entry(over, "left").y, 0); assert.equal(entry(inside, "left").y, -18);
  assert.equal(combinaOuterDimensions(over).height, over.height + 18);
  assert.deepEqual(reach(over, "top"), [[152, 570]]);
});

test("цоколь закрывает ножки и не меняет высоту изделия", () => {
  const { group } = withTrim({ ...trim, bottom: { type: "plinth", back_mm: 40 } });
  assert.equal(combinaClearance(group), 100);
  assert.deepEqual([part(group, "Цоколь").width_mm, part(group, "Цоколь").height_mm], [1200, 100]);
  assert.equal(entry(group, "bottom").y, group.height - 100);
  assert.equal(combinaExtent(group).bottom, 0);
  assert.deepEqual(reach(group, "bottom"), [[22, 40]]);
});

test("дно и планка снизу стоят под корпусами и входят в общую высоту", () => {
  const base = withTrim(trim).group, { group } = withTrim({ ...trim, bottom: { ...panel, over_mm: 0 } });
  assert.deepEqual([part(group, "Дно закрывное").width_mm, part(group, "Дно закрывное").height_mm], [570, 1236]);
  assert.equal(combinaOuterDimensions(group).height, base.height + 18);
  const strip = withTrim({ ...trim, bottom: { type: "strip", size_mm: 50 } }).group;
  assert.deepEqual([part(strip, "Планка на уголке нижняя").width_mm, part(strip, "Планка на уголке нижняя").height_mm], [1200, 50]);
  assert.equal(entry(strip, "left").h + entry(strip, "left").y < entry(strip, "bottom").y + 50, true);
});

test("крыша по ступеням: своя деталь на каждой высоте, соседние одинаковые вместе", () => {
  const stepped = { ...trim, mode: "stepped", top: panel };
  assert.equal(combinaTrimGeometry(withTrim(stepped).group).entries.filter(e => e.kind === "top").length, 1);
  const { group, project } = withTrim(stepped, project => { project.modules = project.modules.filter(m => m.id !== "m3"); });
  const roofs = combinaPlateParts(group, { materialThickness_mm: T }).filter(p => p.name.startsWith("Крыша"));
  assert.deepEqual(roofs.map(p => [p.name, p.height_mm]), [["Крыша левая", 618], ["Крыша правая", 618]]);
  assert.equal(new Set(roofs.map(p => p.id)).size, 2);
  assert.doesNotMatch(renderCombinaIsometric(group, { project, settings: {} }), /NaN/);
});
