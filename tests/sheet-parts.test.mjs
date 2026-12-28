import assert from "node:assert/strict";
import test from "node:test";
import { SINGLE_SHEET_SIZE_MM, planSheetNesting } from "../src/domain/sheet-nesting.js";
import { renderSheetPartsSvg } from "../src/exports/sheet-parts-svg.js";

const piece = (overrides) => ({
  detailId: "d1", moduleId: "m1", partName: "Полка", material: "ЛДСП 16.5 мм",
  stripWidth_mm: 580, cutLength_mm: 800, drillPoints: [], drillShapes: [], ...overrides
});

test("all parts pack onto one 5770 mm sheet and overflow to the next", () => {
  assert.equal(SINGLE_SHEET_SIZE_MM, 5770);
  const small = planSheetNesting([piece(), piece({ detailId: "d2" })], { toolDiameter_mm: 5 });
  assert.equal(small.sheets.length, 1);
  assert.equal(small.sheets[0].width_mm, 5770);
  assert.equal(small.sheets[0].length_mm, 5770);
  assert.equal(small.sheets[0].placements.length, 2);
  assert.equal(small.sheets[0].placements[0].x_mm, 0);
  assert.equal(small.sheets[0].placements[1].x_mm, 585, "второй экземпляр смещён на ширину и диаметр инструмента");
  assert.equal(small.warnings.length, 0);

  const many = planSheetNesting(Array.from({ length: 120 }, (_, index) => piece({ detailId: `d${index}` })), { toolDiameter_mm: 5 });
  assert.ok(many.sheets.length >= 2, "переполнение добавляет следующий лист");
  many.sheets.forEach((sheet) => sheet.placements.forEach((placement) => {
    assert.ok(placement.x_mm + placement.width_mm <= 5770.001, "деталь не выходит за правый край");
    assert.ok(placement.y_mm + placement.height_mm <= 5770.001, "деталь не выходит за нижний край");
  }));
  const total = many.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0);
  assert.equal(total, 120, "ни одна деталь не потеряна");
});

test("parts larger than the sheet are reported instead of placed", () => {
  const plan = planSheetNesting([piece({ cutLength_mm: 6000 })], { toolDiameter_mm: 5 });
  assert.equal(plan.sheets.length, 0);
  assert.match(plan.warnings[0], /не помещается на лист 5770×5770 мм/);
});

test("each detail is grouped together with its own drilling", () => {
  const plan = planSheetNesting([piece({
    drillPoints: [{ x: 37, y: 100 }, { x: 37, y: 132 }],
    drillShapes: [{ type: "roundedRect", x: 50, y: 60, width: 65, height: 30, radius: 15 }]
  })], { toolDiameter_mm: 5 });
  const svg = renderSheetPartsSvg(plan.sheets[0]);
  const group = svg.match(/<g class="part"[^>]*>[\s\S]*?<\/g>/)?.[0] || "";
  assert.match(group, /data-detail-id="d1"/);
  assert.equal((group.match(/<rect class="part-contour"/g) || []).length, 1, "контур детали внутри её группы");
  assert.equal((group.match(/<circle class="part-drill"/g) || []).length, 2, "оба отверстия внутри той же группы");
  assert.equal((group.match(/<rect class="part-drill"/g) || []).length, 1, "паз внутри той же группы");
  assert.equal((svg.match(/class="part-drill"/g) || []).length, 3, "отверстий вне групп деталей нет");
});

test("each sheet renders as its own standalone document when the plan has several", () => {
  const plan = planSheetNesting(Array.from({ length: 120 }, (_, index) => piece({ detailId: `d${index}` })), { toolDiameter_mm: 5 });
  assert.ok(plan.sheets.length >= 2, "тест актуален только при переполнении на несколько листов");
  const documents = plan.sheets.map((sheet) => renderSheetPartsSvg(sheet));
  documents.forEach((svg, index) => {
    assert.match(svg, /^<\?xml version="1\.0" encoding="UTF-8"\?>/, "у каждого листа своя декларация — отдельный файл");
    assert.match(svg, /viewBox="0 0 5770 5770"/);
    const partsOnSheet = plan.sheets[index].placements.length;
    assert.equal((svg.match(/<g class="part"/g) || []).length, partsOnSheet, "в файле только детали своего листа");
  });
  const total = documents.reduce((sum, svg) => sum + (svg.match(/<g class="part"/g) || []).length, 0);
  assert.equal(total, 120, "суммарно по всем файлам ни одна деталь не потеряна");
});

test("правая боковина зеркалится по X во всех экспортах, левая — никогда", () => {
  // Сверловка у пары боковин одна и та же (X от передней кромки), поэтому одна деталь
  // пары обязана быть отражена. Признак — имя детали: в «Все детали на одном листе»
  // позиция на листе произвольна, и зеркала по позиции там не было вообще.
  const drillPoints = [{ x: 37, y: 100 }, { x: 538, y: 100 }];
  const left = piece({ detailId: "left", partName: "Левая боковина", stripWidth_mm: 575, cutLength_mm: 780, drillPoints });
  const right = piece({ detailId: "right", partName: "Правая боковина", stripWidth_mm: 575, cutLength_mm: 780, drillPoints });
  const sheet = planSheetNesting([left, right], { toolDiameter_mm: 5 }).sheets[0];
  const svg = renderSheetPartsSvg(sheet);

  const holesOf = (detailId) => {
    const group = svg.match(new RegExp(`<g class="part"[^>]*data-detail-id="${detailId}"[^>]*>([\\s\\S]*?)</g>`))?.[1] || "";
    const placement = sheet.placements.find((item) => item.detailId === detailId);
    return [...group.matchAll(/<circle class="part-drill" cx="([\d.]+)"/g)]
      .map((match) => Number(match[1]) - placement.x_mm).sort((a, b) => a - b);
  };

  assert.deepEqual(holesOf("left"), [37, 538], "левая боковина сверлится как есть");
  assert.deepEqual(holesOf("right"), [575 - 538, 575 - 37], "правая боковина отражена по своей ширине");
});
