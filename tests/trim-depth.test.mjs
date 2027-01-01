import assert from "node:assert/strict";
import test from "node:test";
import { combinaTrimGeometry, plankReach } from "../src/domain/combina-trim.js";
import { renderCombinaIsometric } from "../src/renderers/combina-isometric.js";
import { addBoard } from "../src/domain/block-layout.js";
import { blocksFromCombina, modulesFromBlocks } from "../src/domain/combina-blocks.js";
import { collectCombinas, modulesFromCombina } from "../src/domain/combina.js";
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

test("верхняя планка лежит на лице верхних шкафов, а не самых глубоких нижних", () => {
  const { group, project } = withTrim({ ...trim, top: true, top_mm: 40 });
  assert.deepEqual(reach(group, "top"), [[152, 170]]);
  const side = renderCombinaSideSvg(group), x = part => Number(side.match(new RegExp(`<rect x="([-\\d.]+)"[^>]*data-side="${part}"`))[1]);
  assert.equal(x("top"), x("front"));
  // Планка нарисована сразу за своим шкафом и раньше правой стенки.
  const svg = renderCombinaIsometric(group, { project, settings: {}, fronts: true });
  assert.ok(svg.lastIndexOf('data-front-3d') < svg.indexOf('data-trim="top"') && svg.indexOf('data-trim="top"') < svg.lastIndexOf('data-trim="right"'));
});

test("планка на верхних шкафах разной глубины идёт по самому выступающему", () => {
  const { group } = withTrim({ ...trim, top: true, top_mm: 40 }, project => { const m = project.modules.find(m => m.id === "m6"); m.depth_mm = 570; delete m.combina.depthAlign; });
  assert.deepEqual(reach(group, "top"), [[-18, 0]]);
});

test("три верхних шкафа над двумя нижними: планка идёт по лицу верхних", () => {
  const { group, project } = withTrim({ ...trim, top: true, top_mm: 40 }), blocks = blocksFromCombina(group), ids = ["m2", "m3", "m5"];
  const low = blocks.filter(b => !["m2", "m3", "m5", "m6"].includes(b.id));
  const tall = ids.map((id, i) => ({ ...blocks.find(b => b.id === id), x: i * 400, y: 733, w: 400, h: 1582 }));
  const saved = modulesFromBlocks([...low, ...tall], { group, thickness: T, makeModule: () => null }), next = collectCombinas(saved.modules, saved.voids)[0];
  assert.ok(next.free);
  assert.deepEqual(reach(next, "top"), [[152, 170]]);
  assert.match(renderCombinaIsometric(next, { project, settings: {} }), /data-trim="top"/);
});
