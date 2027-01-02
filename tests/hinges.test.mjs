import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeFrontSettings, sanitizeModuleFront } from "../src/domain/combina-front-settings.js";
import { collectCombinas, combinaFromModule, modulesFromCombina } from "../src/domain/combina.js";
import { buildCombinaFronts, combinaFrontNotes, combinaFrontProblems, combinaHinges, draftCombinaFronts } from "../src/domain/combina-fronts.js";
import { HINGE_CLEARANCE_MM, hingeCount, hingeMeasure, placeHinges, wallObstacles } from "../src/domain/hinges.js";
import { buildFrontsSheet, renderFrontsSheetHtml, sheetNumber } from "../src/exports/fronts-sheet.js";
import { renderCombinaFrontsSvg } from "../src/renderers/combina-fronts-svg.js";
import { describeFronts, renderFrontsPanel } from "../src/ui/features/fronts-panel.js";

let serial = 0;
const makeModule = () => ({ id: `m${++serial}`, type: "cabinet", qty: 1, shelves_count: 0, partitions_count: 0, shelfGaps_mm: [], shelfGapLocks: [], shelfGuides: [], shelfGuidesEnabled: false, drawers: [] });
function product(columns, edit = () => {}) {
  serial = 0;
  const height = Math.max(...columns.map(column => column.rows.reduce((a, b) => a + b, 0)));
  const { modules, voids } = modulesFromCombina({ name: "Шкаф", width: columns.reduce((sum, column) => sum + column.width, 0), height, depth: 580, bottomUp: true, heightModel: "body", baseMode: "legs", dimensionMode: "cabinet", columns }, { id: "g", thickness: 17, makeModule });
  const project = { projectName: "Проект", materialThickness_mm: 17, backPanelThickness_mm: 3, backPanelInset_mm: 0, backPanelEnabled: false, drawerSlideSystem: "grass", strip: { length_mm: 2750, trimEdge_mm: 10, kerf_mm: 4 }, modules, combinaVoids: voids, customDetails: [] };
  edit(modules);
  return project;
}
const groupOf = project => collectCombinas(project.modules, project.combinaVoids)[0];
function apply(project, edit = () => {}) {
  const draft = draftCombinaFronts(groupOf(project));
  edit(draft);
  const result = buildCombinaFronts(project, "g", draft, null);
  assert.deepEqual(result.errors, []);
  Object.assign(project, { modules: result.modules, combinaVoids: result.voids });
  return combinaHinges(groupOf(project), project);
}

test("small doors get 2 hinges, medium 3, large more", () => {
  assert.deepEqual([500, 800, 1200, 1800, 2100, 2517].map(height => hingeCount(444, height, 18)), [2, 2, 3, 4, 5, 5]);
  assert.equal(hingeCount(590, 1500, 22), 4, "тяжёлой двери нужна ещё одна петля");
  assert.equal(hingeCount(640, 700, 18), 4, "двери шире 600 мм нужна ещё одна петля");
});

test("hinges stand 100 mm from the ends and one in the middle", () => {
  assert.deepEqual(placeHinges(1200, 3), [100, 600, 1100]);
  assert.deepEqual(placeHinges(797, 2), [100, 697]);
  assert.deepEqual(placeHinges(200, 2), [50, 150]);
  assert.deepEqual(placeHinges(100, 2), [50]);
});

test("a shelf moves a hinge by a 50 mm step, a tight place falls back to 10 mm", () => {
  assert.deepEqual(placeHinges(1200, 3, [{ start: 590, end: 607 }]), [100, 550, 1100]);
  assert.deepEqual(placeHinges(1200, 3, [{ start: 90, end: 107 }]), [150, 600, 1100]);
  const [top] = placeHinges(400, 2, [{ start: 0, end: 72 }, { start: 148, end: 400 }]);
  assert.equal(top, 110);
});

test("random cabinets: no hinge hits a shelf silently, every measure is on the grid", () => {
  let seed = 11; const rnd = (a, b) => a + (seed = seed * 16807 % 2147483647) % (b - a);
  for (let n = 0; n < 120; n += 1) {
    const low = rnd(500, 900), high = rnd(700, 1700);
    const p = product([{ width: rnd(300, 1100), rows: [low, high] }, { width: rnd(300, 600), rows: [low + high] }], modules => modules.forEach(module => { module.shelves_count = rnd(0, 6); }));
    const { hinges, notes } = apply(p, draft => { if (n % 3 === 0) draft.cells.m1.kind = "joined"; });
    const cells = new Map(groupOf(p).columns.flatMap(column => column.cells).map(cell => [cell.module.id, cell]));
    assert.ok(hinges.size);
    for (const [front, hinge] of hinges) {
      assert.ok(hinge.marks.length >= 2);
      hinge.marks.forEach((mark, i) => {
        const { offset } = hingeMeasure(mark, front.h);
        assert.ok(Math.abs(offset / 10 - Math.round(offset / 10)) < 1e-6, `${offset}`);
        if (i) assert.ok(mark - hinge.marks[i - 1] >= 50 - .1);
        const hit = front.modules.some(id => wallObstacles(cells.get(id).module, p).some(item => front.y + mark > cells.get(id).y + item.start - HINGE_CLEARANCE_MM + .2 && front.y + mark < cells.get(id).y + item.end + HINGE_CLEARANCE_MM - .2));
        assert.equal(hit, hinge.bad[i]);
        if (hit) assert.ok(notes.some(note => note.moduleId === front.moduleId));
      });
    }
  }
});

test("a door over two cabinets avoids the joint between them", () => {
  const p = product([{ width: 500, rows: [600, 600] }]);
  const { hinges } = apply(p, draft => { draft.cells.m1.kind = "joined"; });
  const [[front, hinge]] = hinges;
  assert.equal(front.modules.length, 2);
  assert.equal(hinge.marks.length, 3);
  assert.ok(Math.abs(hinge.marks[1] - 600) >= 17 + HINGE_CLEARANCE_MM);
  assert.deepEqual(hinge.bad, [false, false, false]);
});

test("moving a shelf recalculates automatic hinges and flags manual ones", () => {
  const p = product([{ width: 500, rows: [1200] }]);
  assert.deepEqual([...apply(p).hinges.values()][0].signed, [100, 600, -100]);
  p.modules[0].shelves_count = 1;
  const moved = [...combinaHinges(groupOf(p), p).hinges.values()][0];
  assert.deepEqual(moved.bad, [false, false, false]);
  assert.notEqual(moved.marks[1], 600);
  const manual = apply(p, draft => { draft.cells.m1.hinges = { marks_mm: [100, 600, -100] }; });
  assert.deepEqual([...manual.hinges.values()][0].bad, [false, true, false]);
  assert.match(combinaFrontNotes(groupOf(p), p).map(note => note.text).join(), /попадает на полку/);
  assert.deepEqual(combinaFrontProblems(p), []);
  assert.deepEqual(draftCombinaFronts(groupOf(p)).cells.m1.hinges, { marks_mm: [100, 600, -100] });
});

test("a middle door on a partition takes half-overlay hinges, inner drawers take 155°", () => {
  const p = product([{ width: 1200, rows: [800] }], modules => { modules[0].partitions_count = 2; });
  const list = [...apply(p, draft => { draft.cells.m1.doors = 3; }).hinges.values()];
  assert.deepEqual(list.map(hinge => hinge.half), [false, true, false]);
  const q = product([{ width: 600, rows: [800] }]);
  assert.ok([...apply(q, draft => { draft.cells.m1.inner = { count: 2, gaps: { top: 30, gap: 30, bottom: 4 }, openingIndex: null }; }).hinges.values()].every(hinge => hinge.wide));
});

test("saved hinges are cleaned, automatic mode is not stored", () => {
  assert.equal("hinges" in sanitizeModuleFront({ kind: "doors", hinges: { count: 99 } }), false);
  assert.deepEqual(sanitizeModuleFront({ kind: "doors", hinges: { marks_mm: [100, "x", -100] } }).hinges, { marks_mm: [100, -100] });
  assert.equal("hinges" in sanitizeModuleFront({ kind: "drawers", hinges: { count: 3 } }), false);
  assert.equal(sanitizeFrontSettings({}).cup_mm, 21.5);
  assert.deepEqual(sanitizeFrontSettings({ sheet: { note: " лак ", unit: "mm", grain: true } }).sheet, { note: "лак", unit: "mm" });
});

test("the sheet draws every front once with its hinges, in centimetres by default", () => {
  const p = product([{ width: 450, rows: [2400] }, { width: 900, rows: [717, 1683] }, { width: 900, rows: [717, 1683] }]);
  const { hinges } = apply(p), group = groupOf(p);
  const sheet = buildFrontsSheet(group, p, null, { note: "Лак <35%>" }), all = sheet.pages.join("");
  assert.equal(sheet.items.filter(item => !item.plank).reduce((sum, item) => sum + item.qty, 0), hinges.size);
  assert.equal(sheet.items.reduce((sum, item) => sum + item.marks.length * item.qty, 0), sheet.hingeRows.reduce((sum, row) => sum + row.qty, 0));
  assert.equal((all.match(/data-sheet-front/g) || []).length, sheet.items.length);
  assert.equal((all.match(/data-sheet-hinge/g) || []).length, sheet.items.reduce((sum, item) => sum + item.marks.length, 0));
  assert.match(all, /Размеры в сантиметрах/);
  assert.match(all, /Лак &lt;35%&gt;/);
  assert.doesNotMatch(all, /NaN|undefined/);
  assert.match(renderFrontsSheetHtml(sheet.pages), /A3 landscape/);
  assert.equal(sheetNumber(495.5, "cm"), "49,55");
  assert.equal(sheetNumber(495.5, "mm"), "495,5");
  assert.equal((renderCombinaFrontsSvg(group, { project: p }).match(/data-hinge-cup/g) || []).length, [...hinges.values()].reduce((sum, hinge) => sum + hinge.marks.length, 0));
});

test("opening lines start at the hinges and meet on the handle side", () => {
  const p = product([{ width: 900, rows: [2400] }]);
  apply(p);
  const svg = renderCombinaFrontsSvg(groupOf(p), { project: p });
  const cups = Object.fromEntries([...svg.matchAll(/data-hinge-cup="(\w+)" cx="([\d.]+)"/g)].map(([, side, x]) => [side, Number(x)]));
  const lines = [...svg.matchAll(/data-hinge="(\w+)" d="M([\d.]+) [\d.]+L([\d.]+) [\d.]+L([\d.]+) /g)];
  assert.deepEqual(lines.map(([, side]) => side).sort(), ["left", "right"]);
  for (const [, side, start, apex, end] of lines) {
    assert.equal(start, end);
    assert.ok(Math.abs(start - cups[side]) < Math.abs(apex - cups[side]), side);
  }
});

test("only the ticked parts go to the sheet, codes stay the same", () => {
  const p = product([{ width: 600, rows: [2000] }, { width: 450, rows: [2000] }]);
  apply(p, draft => { draft.trim = { enabled: true, left: { type: "panel", thickness_mm: 18, over_mm: 20 }, right: { type: "ear", size_mm: 30 }, top_mm: 30 }; });
  const all = buildFrontsSheet(groupOf(p), p, null);
  assert.deepEqual(all.items.map(item => [item.code, item.qty]), [["Ф1", 1], ["Ф2", 1], ["П1", 1], ["П2", 1], ["П3", 1]]);
  const skip = [...all.items[0].ids, ...all.items[3].ids], some = buildFrontsSheet(groupOf(p), p, null, { skip }), svg = some.pages.join("");
  assert.deepEqual([...svg.matchAll(/data-sheet-front="([^"]+)"/g)].map(match => match[1]).sort(), ["П1", "П3", "Ф2"]);
  assert.equal(some.hingeRows[0].qty, all.items[1].marks.length);
  assert.equal(buildFrontsSheet(groupOf(p), p, null, { skip: all.items.flatMap(item => item.ids) }).pages.length, 0);
  assert.deepEqual(sanitizeFrontSettings({ sheet: { skip: [skip[0], skip[0], 5, "<b>"] } }).sheet, { skip: [skip[0]] });
});

test("a door whose hinge hits a shelf is not hidden among the same sound doors", () => {
  const p = product([{ width: 600, rows: [1200] }, { width: 600, rows: [1200] }], modules => { modules[1].shelves_count = 1; });
  apply(p, draft => { for (const cell of Object.values(draft.cells)) { cell.hinge = "left"; cell.hinges = { marks_mm: [100, 600, -100] }; } });
  const sheet = buildFrontsSheet(groupOf(p), p, null, { unit: "mm" }), doors = sheet.items.filter(item => !item.plank), svg = sheet.pages.join("");
  assert.deepEqual([doors[0].w, doors[0].h, doors[0].marks], [doors[1].w, doors[1].h, doors[1].marks]);
  assert.deepEqual(doors.map(item => [item.code, item.qty, item.owners, item.bad]), [["Ф1", 1, ["m1"], [false, false, false]], ["Ф2", 1, ["m2"], [false, true, false]]]);
  assert.match(svg, /Петля 600 от верха попадает на полку/);
  assert.match(svg, /Не сверлить, проверьте петли: Ф2</);
  // Снятая с листа деталь в предупреждение не попадает.
  assert.doesNotMatch(buildFrontsSheet(groupOf(p), p, null, { skip: doors[1].ids }).pages.join(""), /Не сверлить/);
});

test("a standalone cabinet becomes a one-cabinet product with doors and keeps its size", () => {
  for (const extra of [{ bottomModule: true }, {}, { openBottomRearRail: true, height_mm: 893 }]) {
    const own = { ...makeModule(), id: "solo", width_mm: 500, height_mm: 800, depth_mm: 560, shelves_count: 1, ...extra };
    const p = product([{ width: 500, rows: [900] }]);
    p.modules.push(combinaFromModule(own, "one"));
    const group = collectCombinas(p.modules, p.combinaVoids).find(item => item.id === "one"), cell = group.columns[0].cells[0];
    assert.deepEqual([group.width, cell.module.height_mm, cell.module.shelves_count], [500, own.height_mm, 1]);
    assert.equal(group.height, own.height_mm + (extra.bottomModule ? 100 : extra.openBottomRearRail ? 7 : 0));
    const draft = draftCombinaFronts(group);
    draft.trim = null;
    const result = buildCombinaFronts(p, "one", draft, null);
    assert.deepEqual(result.errors, []);
    const door = result.plan.fronts[0];
    assert.equal(door.kind, "door");
    assert.ok(door.y + door.h <= 800);
    assert.match(describeFronts(result.modules.at(-1), result.group, p), /^Сейчас: 1 дверь, 2 петли\.$/);
    assert.equal(own.combina, undefined);
  }
});

test("the fronts tab offers doors before anything is set up", () => {
  const p = product([{ width: 500, rows: [900] }]), host = { innerHTML: "", querySelectorAll: () => [], querySelector: () => null };
  renderFrontsPanel(host, { module: p.modules[0], group: groupOf(p), project: p });
  assert.match(host.innerHTML, /button-primary" data-fronts-kind="doors">Двери</);
  assert.match(host.innerHTML, /пока нет/);
  apply(p, draft => { draft.cells.m1.kind = "drawers"; draft.cells.m1.rows = null; });
  renderFrontsPanel(host, { module: p.modules[0], group: groupOf(p), project: p });
  assert.match(host.innerHTML, /3 фасада ящиков/);
  assert.match(host.innerHTML, /Лист фасадов/);
});

test("unsupported middle door has its own flagged sheet entry and cannot hide among healthy doors", () => {
  for (const partitions of [0, 2]) {
    const p = product([{ width: 1200, rows: [800] }], modules => {
      modules[0].partitions_count = partitions;
      if (partitions) modules[0].sectionWidths_mm = [275, 450, null];
    });
    const { hinges } = apply(p, draft => { draft.cells.m1.doors = 3; });
    const values = [...hinges.values()];
    assert.ok(values[0].bad.every(v => !v));
    assert.ok(values[1].bad.every(Boolean));
    assert.ok(values[2].bad.every(v => !v));
    const sheet = buildFrontsSheet(groupOf(p), p, null, { unit: "mm" });
    const doors = sheet.items.filter(item => item.marks.length);
    assert.equal(doors.length, 3);
    const wrong = doors.find(item => item.bad.some(Boolean));
    assert.equal(wrong.qty, 1);
    assert.match(sheet.pages.join(""), /не имеет опоры на боковину или перегородку/);
    assert.match(sheet.pages.join(""), new RegExp(`Не сверлить, проверьте петли: ${wrong.code}`));
    assert.doesNotMatch(buildFrontsSheet(groupOf(p), p, null, {skip: wrong.ids}).pages.join(""), /Не сверлить/);
  }
});

test("correctly aligned partitions and ordinary one or two leaves have no support warnings", () => {
  for (const doors of [1, 2, 3]) {
    const p = product([{ width: 1200, rows: [800] }], modules => { modules[0].partitions_count = doors === 3 ? 2 : 0; });
    const { hinges } = apply(p, draft => { draft.cells.m1.doors = doors; });
    assert.ok([...hinges.values()].flatMap(h => h.issues).every(issue => !issue.includes("не имеет опоры")));
    assert.doesNotMatch(buildFrontsSheet(groupOf(p), p, null).pages.join(""), /Не сверлить/);
  }
});

test("new standalone door wizard leaves the original cabinet and other project modules unchanged and flags unsupported doors", () => {
  const own = {...makeModule(), id:"solo", width_mm:1200,height_mm:800,depth_mm:580,bottomModule:true,partitions_count:0};
  const p = product([{width:500,rows:[900]}]);
  p.modules.push(own);
  const snapshot=structuredClone(p);
  const virtual={...p,modules:p.modules.map(m=>m.id==="solo"?combinaFromModule(m,"one"):m)};
  const group=collectCombinas(virtual.modules,virtual.combinaVoids).find(g=>g.id==="one");
  const draft=draftCombinaFronts(group);
  draft.trim=null;
  draft.cells.solo.doors=3;
  const result=buildCombinaFronts(virtual,"one",draft,null);
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(p,snapshot);
  assert.deepEqual(result.modules[0],snapshot.modules[0]);
  assert.equal(result.group.height,900);
  const updated={...virtual,modules:result.modules,combinaVoids:result.voids};
  const {hinges}=combinaHinges(result.group,updated);
  assert.ok([...hinges.values()][1].bad.every(Boolean));
  assert.match(buildFrontsSheet(result.group,updated,null).pages.join(""),/Не сверлить/);
});
