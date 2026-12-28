import assert from "node:assert/strict";
import test from "node:test";
import { planNesting } from "../src/domain/nesting.js";
import { sanitizeNestingSettings } from "../src/domain/nesting-settings.js";
import { renderNestingSvg } from "../src/exports/nesting-svg.js";
import { round1 } from "../src/utils.js";

const base = { material: "Корпус 16.5", thickness_mm: 16.5, partName: "Планка", partGroup: "horizontal", drillPoints: [], drillShapes: [] };
const piece = (instanceId, changes) => ({ ...base, instanceId, ...changes });
const settings = (extra) => ({
  sheetWidth_mm: 1220, sheetLength_mm: 2440, toolDiameter_mm: 5, groupSpacing_mm: 40,
  marginTop_mm: 30, marginRight_mm: 30, marginBottom_mm: 30, marginLeft_mm: 30,
  allowMixedDepths: false, depthTolerance_mm: 0, groupingMode: "off",
  ...extra
});

test("sanitizeNestingSettings defaults groupSpacing_mm to toolDiameter_mm when not set", () => {
  const withoutSpacing = sanitizeNestingSettings({ toolDiameter_mm: 7 });
  assert.equal(withoutSpacing.groupSpacing_mm, 7);
  const withSpacing = sanitizeNestingSettings({ toolDiameter_mm: 7, groupSpacing_mm: 25 });
  assert.equal(withSpacing.groupSpacing_mm, 25);
  assert.equal(withSpacing.toolDiameter_mm, 7, "tool diameter itself is untouched by the new field");
});

test("stacked singles in one column are spaced by groupSpacing_mm, not toolDiameter_mm", () => {
  // stripWidth 1100 форсирует ровно одну колонку на листе 1220мм — гарантированное сложение в столбик
  const a = piece("a", { stripWidth_mm: 1100, cutLength_mm: 400 });
  const b = piece("b", { stripWidth_mm: 1100, cutLength_mm: 600 });
  const plan = planNesting([a, b], settings());
  const placements = [...plan.sheets[0].placements].sort((x, y) => x.y_mm - y.y_mm);
  assert.equal(placements.length, 2);
  const gap = round1(placements[1].y_mm - (placements[0].y_mm + placements[0].height_mm));
  assert.equal(gap, 40, "между двумя независимыми деталями зазор — новая настройка, не диаметр инструмента (5мм)");
});

test("adjacent columns of the same depth are spaced by groupSpacing_mm", () => {
  // stripWidth 500 на листе 1220мм (доступно 1160) даёт ровно 2 колонки при зазоре 40мм
  const a = piece("a", { stripWidth_mm: 500, cutLength_mm: 300 });
  const b = piece("b", { stripWidth_mm: 500, cutLength_mm: 300 });
  const plan = planNesting([a, b], settings());
  const sheet = plan.sheets[0];
  assert.equal(sheet.columnCount, 2);
  const [first, second] = [...sheet.placements].sort((x, y) => x.column - y.column);
  assert.equal(round1(second.x_mm - first.x_mm), 540, "540 = 500 (глубина) + 40 (новый зазор между группами)");
});

test("pairs mode keeps the in-pair kerf at tool diameter while the gap to the next single uses groupSpacing_mm", () => {
  const a = piece("a", { stripWidth_mm: 1100, cutLength_mm: 300 });
  const b = piece("b", { stripWidth_mm: 1100, cutLength_mm: 200 });
  const odd = piece("odd", { stripWidth_mm: 1100, cutLength_mm: 150 });
  const plan = planNesting([a, b, odd], settings({ groupingMode: "pairs" }));
  const sheet = plan.sheets[0];
  const group = sheet.compoundGroups[0];
  assert.equal(group.memberCount, 2);
  const [firstMember, secondMember] = [...group.members].sort((x, y) => x.y_mm - y.y_mm);
  assert.equal(round1(secondMember.y_mm - (firstMember.y_mm + firstMember.height_mm)), 5, "зазор ВНУТРИ пары остаётся равен диаметру инструмента");

  const oddPlacement = sheet.placements.find((placement) => placement.instanceId === "odd");
  assert.equal(round1(oddPlacement.y_mm - (group.y_mm + group.height_mm)), 40, "зазор МЕЖДУ группой и соседней одиночной деталью — новая настройка");

  const svg = renderNestingSvg(sheet, { layers: {} });
  const boundaryY = round1(group.y_mm + group.height_mm + 40 / 2);
  const internalCuts = svg.match(/<g id="internal-cuts">([\s\S]*?)<\/g>/)?.[1] || "";
  assert.ok(
    [...internalCuts.matchAll(/y1="([\d.]+)"/g)].some((match) => Math.abs(Number(match[1]) - boundaryY) < 0.5),
    "линия внутреннего реза между группой и соседней деталью должна проходить по середине зазора groupSpacing, а не диаметра инструмента"
  );
});
