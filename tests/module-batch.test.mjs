import assert from "node:assert/strict";
import test from "node:test";
import { parseModuleBatch, setBatchRowType } from "../src/domain/module-batch.js";
import { calculateBaseDetails } from "../src/domain/details.js";
import { createDefaultProject } from "../src/domain/project.js";

const defaults = { height: "720", depth: "580", shelves: "2" };
const project = { ...createDefaultProject(), modules: [{ id: "M1" }, { id: "m3" }] };
const parse = (text) => parseModuleBatch(text, defaults, project);

test("пакет ширин сохраняет порядок, повторы и пропускает занятые коды", () => {
  const batch = parse("600\r\n450\n\n600\n");
  assert.equal(batch.errorCount, 0);
  assert.equal(batch.quantity, 3);
  assert.deepEqual(batch.rows.map(({module: m}) => [m.id, m.width_mm, m.height_mm, m.depth_mm, m.shelves_count]),
    [["m2", 600,720,580,2],["m4",450,720,580,2],["m5",600,720,580,2]]);
  assert.deepEqual(project.modules, [{ id: "M1" }, { id: "m3" }]);
});

test("вставка из Excel с заголовком, пустыми ячейками, типами и количеством", () => {
  const batch = parse("Ширина\tВысота\tГлубина\tПолки\tКоличество\tТип\r\n800\t\t560,5\t0\t2\tМойка\n900;750;;1;1;Индукция");
  assert.equal(batch.errorCount, 0);
  assert.equal(batch.quantity, 3);
  const modules = batch.rows.map(row => row.module);
  assert.deepEqual(modules.map(m => [m.type,m.height_mm,m.depth_mm,m.shelves_count]), [["sink",720,560.5,0],["induction",750,580,1]]);
  const { items } = calculateBaseDetails({ ...project, modules });
  assert.deepEqual(items.filter(i=>i.partName === "Планка верхняя").map(i=>i.qty), [4,3]);
});

test("пакет распознаёт разные обозначения размеров и сохраняет изменённый тип", () => {
  const text = "500 × 750 × 600\n600х780х580\n700x720x570\n800 750 580 1 2";
  const batch = parse(setBatchRowType(text, 2, "sink"));
  assert.equal(batch.errorCount, 0);
  assert.deepEqual(batch.rows.map(r => r.module.depth_mm), [600,580,570,580]);
  assert.equal(batch.rows[1].module.type, "sink");
  assert.equal(batch.quantity,5);
});

test("короткая запись типа и выбор в списке не закрепляют общие размеры", () => {
  const text = setBatchRowType("800\n600;;;0\n900 Индукция", 1, "sink");
  assert.equal(text.split("\n")[0], "800 Мойка");
  const updated = setBatchRowType(text, 2, "induction");
  const batch = parseModuleBatch(updated, {...defaults, depth: "560"}, project);
  assert.deepEqual(batch.rows.map(r => [r.module.type, r.module.depth_mm,r.module.shelves_count]),
    [["sink",560,2],["induction",560,0],["induction",560,2]]);
  assert.equal(setBatchRowType("800 Мойка", 1, "cabinet"), "800");
});

test("ошибки привязаны к строкам исходного списка", () => {
  const batch = parse("600\n\n0\n-500\n600;700;0\n400;;;-1\n500;;;;0\n400;;;;1;Ошибка\n800;500;400;2;1;шкаф;4\n450,5");
  assert.deepEqual(batch.rows.filter(r=>r.error).map(r=>r.line), [3,4,5,6,7,8,9]);
  assert.equal(batch.rows.at(-1).module.width_mm,450.5);
  assert.equal(parse("\n  ").quantity,0);
});
