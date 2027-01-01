import assert from "node:assert/strict";
import test from "node:test";
import { addBoard } from "../src/domain/block-layout.js";
import { blocksFromCombina, modulesFromBlocks, validateBlocks } from "../src/domain/combina-blocks.js";
import { collectCombinas, combinaOuterDimensions, modulesFromCombina } from "../src/domain/combina.js";
import { combinaFrontParts } from "../src/domain/combina-fronts.js";
import { sanitizeFrontSettings } from "../src/domain/combina-front-settings.js";
import { combinaTrimGeometry } from "../src/domain/combina-trim.js";
import { buildCombinaPicture } from "../src/exports/combina-picture.js";
import { buildFrontsSheet } from "../src/exports/fronts-sheet.js";
import { renderCombinaFrontsSvg } from "../src/renderers/combina-fronts-svg.js";
import { renderCombinaIsometric } from "../src/renderers/combina-isometric.js";
import { renderCombinaSvg } from "../src/renderers/combina-svg.js";
import { renderCombinaSideSvg } from "../src/renderers/combina-side-svg.js";
import { renderFrontsPage } from "../src/ui/features/fronts-page.js";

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

test("выступ щита по ширине удлиняет деталь и делит боковые стенки по глубине корпусов", () => {
  const { group, project } = product(), parts = combinaFrontParts(group, project, {}), size = name => parts.filter(p => p.name.startsWith(name)).map(p => [p.name, p.width_mm, p.height_mm]);
  assert.equal(group.width, 1200);
  assert.deepEqual(size("Щит"), [["Щит горизонтальный", 570, 1236]]);
  assert.deepEqual(size("Боковая стенка левая"), [["Боковая стенка левая верхняя", 400, 1582], ["Боковая стенка левая нижняя", 570, 715]]);
  assert.equal(new Set(parts.map(p => p.id)).size, parts.length);
  assert.deepEqual(combinaOuterDimensions(group), { width: 1236, height: 2315, depth: 570 });
  // Без выступа стенки остаются целыми.
  assert.deepEqual(combinaTrimGeometry(product({}).group).entries.map(e => [e.kind, e.h]), [["left", 2315], ["right", 2315]]);
});

test("выступ шире планок входит в габарит, а в соседний корпус не упирается", () => {
  const { group, blocks } = product({ over_left_mm: 50 });
  assert.equal(combinaOuterDimensions(group).width, 1268);
  assert.match(renderCombinaSvg(group), /С планками: 1268 × 2315 мм/);
  assert.match(renderCombinaSvg({ ...group, trim: null }), /Со щитом: 1250 × 2315 мм/);
  assert.deepEqual(validateBlocks(blocks, T), []);
  const half = addBoard(blocks.filter(b => !b.board), new Set(["m2"]), "bottom", { id: "p2", key: "b2", thickness: 18, depth: 570, material: "front", over_right_mm: 30 });
  assert.match(validateBlocks(half, T).join(), /Выступ щита упирается в m5/);
});

test("в 3D нижняя стенка рисуется до щита, верхняя правая после, лист и схемы строятся", () => {
  const { group, project } = product(), iso = renderCombinaIsometric(group, { project, settings: {} }), at = iso.indexOf('data-part="board"');
  const rights = [...iso.matchAll(/data-trim="right"/g)].map(m => m.index), lefts = [...iso.matchAll(/data-trim="left"/g)].map(m => m.index);
  assert.deepEqual([rights.map(i => i > at), lefts.map(i => i > at)], [[false, true], [false, true]]);
  assert.ok(buildFrontsSheet(group, project, {}).pages.length);
});

test("на картинке изделие одного размера на обоих видах и стоит на одной линии", () => {
  const { group, project } = product();
  const views = [renderCombinaSvg(group, { thickness: T, geometry }), renderCombinaFrontsSvg(group, { thickness: T, geometry, project })].map(svg => ({ caption: "", svg }));
  const { svg } = buildCombinaPicture({ title: "Шкаф", subtitle: "", views });
  const placed = [...svg.matchAll(/<svg x="[\d.]+" y="([\d.]+)" width="[\d.]+" height="([\d.]+)" viewBox="\S+ (\S+) \S+ (\S+)"/g)].map(m => m.slice(1).map(Number));
  const scale = placed.map(([, h, , box]) => h / box), top = placed.map(([y, , min], i) => y - min * scale[i]);
  assert.equal(placed.length, 2);
  assert.ok(Math.abs(scale[0] - scale[1]) < 0.001 && Math.abs(top[0] - top[1]) < 0.5, `${scale} ${top}`);
});

test("полки без фасада обычные, за дверью бледный пунктир внутри двери", () => {
  const { group, project } = product(), svg = renderCombinaFrontsSvg(group, { thickness: T, geometry, project });
  assert.equal(svg.match(/data-part="shelf"/g).length, 12);
  assert.ok(svg.lastIndexOf('data-part="shelf"') < svg.indexOf('data-front="door"') && svg.indexOf('data-front="door"') < svg.indexOf('data-part="hidden-shelf"'));
  assert.equal(svg.match(/data-part="hidden-shelf"/g).length, 2 * svg.match(/data-front="door"/g).length);
});

test("раздел «Фасады» ведёт к дверям, планкам и щитам каждого изделия", () => {
  const { group } = product(), clicks = [], buttons = ["trim", "boards"].map(name => ({ dataset: { frontsAction: name, group: "c" }, addEventListener(_, run) { this.run = run; } }));
  const host = { innerHTML: "", querySelector: () => null, querySelectorAll: selector => selector === "[data-fronts-action]" ? buttons : [] };
  renderFrontsPage({ host, groups: [group], standalone: [{ id: "solo", width_mm: 600, height_mm: 720, depth_mm: 560 }], renderDrawing: () => "<svg/>", renderTable: () => "", callbacks: { trim: id => clicks.push(["trim", id]), boards: id => clicks.push(["boards", id]) } });
  for (const name of ["fronts", "trim", "boards", "sheet"]) assert.match(host.innerHTML, new RegExp(`data-fronts-action="${name}"`));
  assert.match(host.innerHTML, /слева стенка целиком 18 мм, справа стенка целиком 18 мм/);
  assert.match(host.innerHTML, /data-fronts-doors="solo"/);
  buttons.forEach(button => button.run());
  assert.deepEqual(clicks, [["trim", "c"], ["boards", "c"]]);
});

test("два выступа над одним проёмом не могут пересекаться друг с другом", () => {
  const { blocks: original } = product({});
  const template = original.find(b => !b.empty);
  const cabinet = (id, x, w) => ({ ...template, key:id, id, x, y:0, w, h:900, base:"body", depth:580, empty:false });
  const blocks = [cabinet("left",0,400), {...cabinet("opening",400,200),empty:true}, cabinet("right",600,400)];
  const model = over => addBoard(addBoard(blocks,new Set(["left"]),"top",{id:"left",key:"board:left",thickness:18,depth:580,material:"body",over_right_mm:150}),new Set(["right"]),"top",{id:"right",key:"board:right",thickness:18,depth:580,material:"body",over_left_mm:over});
  assert.match(validateBlocks(model(150),T).join(),/Выступ щита упирается в другой щит/);
  assert.deepEqual(validateBlocks(model(50),T),[],"выступы соприкасаются, но не пересекаются");
  assert.deepEqual(validateBlocks(model(40),T),[],"между выступами есть зазор");
});

test("3D показывает фасады только по просьбе и ставит их у своих корпусов", () => {
  const { group, project } = product(), draw = fronts => renderCombinaIsometric(group, { project, settings: {}, fronts });
  assert.doesNotMatch(draw(false), /data-front-3d/);
  assert.equal(draw(true).match(/data-front-3d="door"/g).length, renderCombinaFrontsSvg(group).match(/data-front="door"/g).length);
  assert.doesNotMatch(renderCombinaIsometric({ ...group, fronts: undefined }, { project, settings: {}, fronts: true }), /data-front-3d/);
});

test("вид сбоку: утопленный верх, щит, двери и общая глубина, слева зеркально", () => {
  const { group } = product(), plain = { ...group, trim: null }, view = from => renderCombinaSideSvg(plain, { geometry, from });
  const scale = Number(view("right").match(/data-mm-scale="([^"]+)"/)[1]);
  assert.equal(scale, Number(renderCombinaSvg(plain).match(/data-mm-scale="([^"]+)"/)[1]));
  const rects = from => [...view(from).matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="[\d.]+" data-side="(\w+)"/g)].map(m => ({ kind: m[4], x: +m[1], y: +m[2], w: +m[3] }));
  const top = list => list.filter(r => r.kind === "cabinet" && r.y === 0).at(-1), low = list => list.filter(r => r.kind === "cabinet").sort((a, b) => b.y - a.y)[0];
  const right = rects("right"), left = rects("left"), close = (a, b) => assert.ok(Math.abs(a - b) < .3, `${a} ${b}`);
  close(top(right).x - low(right).x, 170 * scale); close(top(right).w, 400 * scale);
  close(top(left).x, low(left).x);
  assert.ok(right.some(r => r.kind === "board") && right.some(r => r.kind === "front"));
  assert.match(view("right"), />570</); assert.match(view("right"), /400 × 500/);
  // Боковая стенка ближе корпуса и рисуется последней.
  const covered = [...renderCombinaSideSvg(group).matchAll(/data-side="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual([covered[0], covered.at(-1)], ["left", "right"]);
});

test("вид сбоку показывает выступающую высокую среднюю секцию, но не полки за соседним корпусом", () => {
  let n = 0;
  const makeModule = () => ({ id: `tower${++n}`, type:"cabinet",qty:1,shelves_count:2,partitions_count:0,drawers:[],shelfGaps_mm:[],shelfGapLocks:[] });
  const draft = { name:"Разные высоты",width:1600,height:2500,depth:580,bottomUp:true,heightModel:"body",baseMode:"body",dimensionMode:"cabinet",differentHeights:true,columns:[{width:400,rows:[1800]},{width:800,rows:[2500]},{width:400,rows:[1800]}] };
  const {modules,voids} = modulesFromCombina(draft,{id:"stepped",thickness:T,makeModule}), group = collectCombinas(modules,voids)[0];
  const geometry = m => ({shelves:m.id==="tower2"?[500,1000]:[500]});
  for(const from of ["left","right"]){
    const svg=renderCombinaSideSvg(group,{geometry,from});
    assert.match(svg,/580 × 2500/);
    assert.equal((svg.match(/data-part="hidden-shelf"/g)||[]).length,2,"верхняя полка центра и видимая полка боковой секции; нижняя полка центра перекрыта");
  }
});
