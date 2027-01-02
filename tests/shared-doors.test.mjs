import test from "node:test";
import assert from "node:assert/strict";
import { blocksFromCombina, modulesFromBlocks } from "../src/domain/combina-blocks.js";
import { splitBlocks } from "../src/domain/block-layout.js";
import { sanitizeModuleFront } from "../src/domain/combina-front-settings.js";
import { collectCombinas, modulesFromCombina, planModuleDeletion } from "../src/domain/combina.js";
import { buildCombinaFronts, combinaFrontNotes, combinaFrontParts, combinaFrontProblems, combinaHinges, draftCombinaFronts, expandShared, summarizeFrontParts } from "../src/domain/combina-fronts.js";
import { buildFrontsSheet } from "../src/exports/fronts-sheet.js";
import { renderCombinaIsometric } from "../src/renderers/combina-isometric.js";
import { describeFronts } from "../src/ui/features/fronts-panel.js";

const makeModule = id => ({ id, type: "cabinet", qty: 1, shelves_count: 0, partitions_count: 0, shelfGaps_mm: [], shelfGapLocks: [], shelfGuides: [], shelfGuidesEnabled: false, drawers: [] });
const groupOf = project => collectCombinas(project.modules, project.combinaVoids)[0];
const asProject = ({ modules, voids }) => ({ materialThickness_mm: 17, backPanelThickness_mm: 3, backPanelInset_mm: 0, backPanelEnabled: false, drawerSlideSystem: "grass",
  strip: { length_mm: 2750, trimEdge_mm: 10, kerf_mm: 4 }, modules, combinaVoids: voids, customDetails: [] });
function columns(list) {
  let n = 0;
  const height = Math.max(...list.map(column => column.rows.reduce((a, b) => a + b, 0)));
  return asProject(modulesFromCombina({ name: "Шкаф", width: list.reduce((sum, column) => sum + column.width, 0), height, depth: 580, bottomUp: true, heightModel: "body", baseMode: "legs", dimensionMode: "cabinet", differentHeights: true, columns: list },
    { id: "g", thickness: 17, makeModule: () => makeModule(`m${++n}`) }));
}
/** Шкаф с картинки: верх m2 на всю ширину, внизу слева m1 под n2, справа высокий n1; стык на 700 из 1000. */
function pictured() {
  const group = groupOf(columns([{ width: 1000, rows: [2000, 600] }]));
  let fresh = 0;
  const newBlock = () => { const id = `n${++fresh}`; return { key: id, id }; };
  const across = splitBlocks(blocksFromCombina(group), new Set(["m1"]), "x", [700, 300], newBlock);
  const low = across.blocks.find(block => block.key === "m1");
  const { blocks } = splitBlocks(across.blocks, new Set(["m1"]), "y", [700, low.h - 700], newBlock);
  return asProject(modulesFromBlocks(blocks, { group, thickness: 17, makeModule: block => makeModule(block.id) }));
}
const share = (draft, ids, extra = {}) => ids.forEach(id => Object.assign(draft.cells[id], { kind: "doors", share: "s1", ...extra }));
function build(project, edit) {
  const draft = draftCombinaFronts(groupOf(project));
  edit(draft);
  return buildCombinaFronts(project, "g", draft, null);
}
function apply(project, edit) {
  const result = build(project, edit);
  assert.deepEqual(result.errors, []);
  Object.assign(project, { modules: result.modules, combinaVoids: result.voids });
  return result.plan;
}
const LOW = ["m1", "n1", "n2"];

test("two doors over three cabinets ignore the off-centre joint and line up with the doors above", () => {
  const p = pictured(), plan = apply(p, draft => share(draft, LOW));
  const top = plan.fronts.filter(front => front.moduleId === "m2"), low = plan.fronts.filter(front => front.shared);
  assert.equal(plan.fronts.length, 4);
  assert.deepEqual(low.map(front => [front.x, front.w]), top.map(front => [front.x, front.w]));
  assert.deepEqual(low.map(front => front.w), [495.5, 495.5]);
  assert.deepEqual(low.map(front => front.hinge), ["left", "right"]);
  assert.ok(Math.abs(low[0].y - top[0].y - top[0].h - 3) < .11);
  // Низ закрыт до ножек с зазором 3 мм.
  assert.ok(Math.abs(low[0].y + low[0].h - (groupOf(p).height - 100 - 3)) < .11);
  assert.deepEqual(low[0].shared.toSorted(), LOW);
  assert.deepEqual(low.map(front => front.modules.toSorted()), [["m1", "n2"], LOW]);
  assert.deepEqual(combinaFrontProblems(p, null), []);
});

test("hinges stand on the outer sides and avoid only the shelves beside them", () => {
  const p = pictured();
  p.modules.find(module => module.id === "n2").shelves_count = 4;
  apply(p, draft => share(draft, LOW));
  const { hinges, notes } = combinaHinges(groupOf(p), p), low = [...hinges].filter(([front]) => front.shared);
  assert.deepEqual(low.map(([, hinge]) => hinge.supports.toSorted()), [["m1", "n2"], ["n1"]]);
  assert.ok(low.every(([, hinge]) => hinge.bad.every(bad => !bad) && !hinge.half));
  assert.deepEqual(notes.filter(note => /опоры|крепиться/.test(note.text)), []);
  // Левые петли обходят стык m1 и n2, он на 700 мм от низа корпуса.
  const [front, hinge] = low[0], joint = groupOf(p).height - 700;
  assert.ok(hinge.marks.every(mark => Math.abs(front.y + mark - joint) >= 17 + 35 - .1));
});

test("one door over two neighbours hangs on the chosen side", () => {
  const p = columns([{ width: 250, rows: [800] }, { width: 300, rows: [800] }]);
  const plan = apply(p, draft => share(draft, ["m1", "m2"], { hinge: "right" }));
  assert.deepEqual(plan.fronts.map(front => [front.w, front.leaves, front.hinge]), [[544, 1, "right"]]);
  assert.deepEqual([...combinaHinges(groupOf(p), p).hinges.values()].map(hinge => hinge.supports), [["m2"]]);
  assert.match(describeFronts(p.modules[0], groupOf(p), p), /^Общая дверь на 2 корпуса: 1 дверь, /);
  const [row] = summarizeFrontParts(combinaFrontParts(groupOf(p), p, null)).filter(part => part.scope === "outer");
  assert.deepEqual([row.qty, row.modules], [1, ["m1", "m2"]]);
  assert.deepEqual(buildFrontsSheet(groupOf(p), p, null).items.find(item => item.scope === "outer").modules, ["m1", "m2"]);
});

test("a middle leaf uses a side wall at its edge, otherwise a note says there is none", () => {
  const two = columns([{ width: 1000, rows: [800] }, { width: 1000, rows: [800] }]);
  const plan = apply(two, draft => share(draft, ["m1", "m2"], { doors: 4 }));
  assert.deepEqual(plan.fronts.map(front => front.hinge), ["left", "right", "left", "right"]);
  const held = [...combinaHinges(groupOf(two), two).hinges.values()];
  assert.ok(held.every(hinge => hinge.supports.length === 1 && hinge.bad.every(bad => !bad)));
  assert.deepEqual(held.map(hinge => hinge.half), [false, false, false, false]);
  const off = columns([{ width: 900, rows: [800] }, { width: 600, rows: [800] }]);
  apply(off, draft => share(draft, ["m1", "m2"], { doors: 3 }));
  const notes = combinaFrontNotes(groupOf(off), off).filter(note => /крепиться/.test(note.text));
  assert.equal(notes.length, 1);
  assert.ok([...combinaHinges(groupOf(off), off).hinges.values()][1].bad.every(Boolean));
});

test("a partition behind the leaf edge holds the hinges", () => {
  const p = columns([{ width: 1000, rows: [800] }, { width: 500, rows: [800] }]);
  p.modules[0].partitions_count = 1;
  apply(p, draft => share(draft, ["m1", "m2"], { doors: 3 }));
  const middle = [...combinaHinges(groupOf(p), p).hinges.values()][1];
  assert.deepEqual([middle.supports, middle.half], [["m1"], true]);
});

test("a middle leaf prefers a real cabinet edge over unrelated partitions", () => {
  const p = columns([{ width: 1000, rows: [800] }, { width: 500, rows: [800] }]);
  p.modules[0].partitions_count = 2;
  apply(p, draft => share(draft, ["m1", "m2"], { doors: 3 }));
  const [, middle] = [...combinaHinges(groupOf(p), p).hinges.values()];
  assert.equal(middle.side, "right");
  assert.deepEqual(middle.supports, ["m1"]);
  assert.ok(middle.bad.every(bad => !bad));
});

test("the choice grows to a rectangle", () => {
  const group = groupOf(pictured()), cells = group.columns.flatMap(column => column.cells);
  const pick = (...ids) => { const { ids: got, complete } = expandShared(cells, new Set(ids)); return [[...got].sort(), complete]; };
  assert.deepEqual(pick("m1", "n2"), [["m1", "n2"], true]);
  assert.deepEqual(pick("m1", "n1"), [LOW, true]);
  assert.deepEqual(pick("n1", "m2"), [[...LOW, "m2"].sort(), true]);
  const steps = groupOf(columns([{ width: 400, rows: [800] }, { width: 400, rows: [1200] }]));
  assert.equal(expandShared(steps.columns.flatMap(column => column.cells), new Set(["m1", "m2"])).complete, false);
});

test("wrong combinations are blocked", () => {
  const texts = (p, edit) => build(p, edit).errors.map(error => error.text).join("\n");
  assert.match(texts(pictured(), draft => share(draft, ["m1", "n1"])), /задевает корпус n2/);
  assert.match(texts(columns([{ width: 400, rows: [800] }, { width: 400, rows: [1200] }]), draft => share(draft, ["m1", "m2"])), /прямоугольник/);
  const deep = columns([{ width: 400, rows: [800] }, { width: 400, rows: [800] }]);
  deep.modules[1].depth_mm = 400; deep.modules[1].combina.depthAlign = "back";
  assert.match(texts(deep, draft => share(draft, ["m1", "m2"])), /на разной глубине/);
  assert.match(texts(columns([{ width: 400, rows: [800, 400] }, { width: 400, rows: [800, 400] }]), draft => { share(draft, ["m2", "m4"]); draft.cells.m1.kind = "joined"; }), /сверху общая дверь/);
});

test("the mark survives saving, and a deleted cabinet is reported or leaves an ordinary door", () => {
  assert.deepEqual(sanitizeModuleFront({ kind: "doors", share: "a-1" }), { kind: "doors", share: "a-1" });
  assert.deepEqual(sanitizeModuleFront({ kind: "doors", share: "<b>" }), { kind: "doors" });
  assert.deepEqual(sanitizeModuleFront({ kind: "drawers", share: "a" }), { kind: "drawers" });
  const p = pictured();
  apply(p, draft => share(draft, LOW));
  assert.deepEqual(Object.values(draftCombinaFronts(groupOf(p)).cells).filter(cell => cell.share).length, 3);
  const without = (...ids) => { const { modules, voids } = planModuleDeletion(p, ids); return { ...p, modules, combinaVoids: voids }; };
  assert.deepEqual(combinaFrontProblems(without("m1", "n2"), null), []);
  const hole = without("m1");
  assert.deepEqual(combinaFrontProblems(hole, null), []);
  assert.match(combinaFrontNotes(groupOf(hole), hole).map(note => note.text).join(), /пустое место.*не имеет опоры/);
  const pair = columns([{ width: 400, rows: [800] }, { width: 400, rows: [800] }]);
  assert.equal(apply(pair, draft => share(draft, ["m1"])).fronts.length, 2);
  assert.ok(pair.modules.every(module => !module.front.share));
});

test("inner drawers need wide hinges only where the hinges are", () => {
  const p = columns([{ width: 400, rows: [800] }, { width: 400, rows: [800] }, { width: 400, rows: [800] }]);
  const result = build(p, draft => { share(draft, ["m1", "m2", "m3"], { doors: 2 }); draft.cells.m2.inner = { count: 2, openingIndex: null }; });
  assert.deepEqual(result.errors, []);
  const project = { ...p, modules: result.modules };
  assert.ok([...combinaHinges(result.group, project).hinges.values()].every(hinge => !hinge.wide));
  assert.deepEqual(combinaFrontNotes(result.group, project).filter(note => /155/.test(note.text)), []);
});

test("in 3D the shared doors are painted over every cabinet behind them", () => {
  const p = pictured();
  apply(p, draft => share(draft, LOW));
  const svg = renderCombinaIsometric(groupOf(p), { project: p, interactive: true, fronts: true });
  const modules = [...svg.matchAll(/data-combina-module="(\w+)"/g)].filter(match => LOW.includes(match[1])), doors = [...svg.matchAll(/data-front-3d="door"/g)];
  assert.equal(doors.length, 4);
  assert.ok(doors.filter(door => door.index > modules.at(-1).index).length >= 1);
});
