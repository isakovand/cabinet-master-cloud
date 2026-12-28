import assert from "node:assert/strict";
import test from "node:test";
import { planNesting } from "../src/domain/nesting.js";
import { sanitizeNestingSettings } from "../src/domain/nesting-settings.js";
import { renderNestingSvg } from "../src/exports/nesting-svg.js";
import { round1 } from "../src/utils.js";

const settings = (extra) => sanitizeNestingSettings({
  sheetWidth_mm: 1220, sheetLength_mm: 2440, toolDiameter_mm: 5, groupSpacing_mm: 5,
  marginTop_mm: 30, marginRight_mm: 30, marginBottom_mm: 30, marginLeft_mm: 30,
  allowMixedDepths: true, groupingMode: "off", ...extra
});

let sequence = 0;
const piece = (stripWidth_mm, cutLength_mm, extra = {}) => ({
  detailId: `d${stripWidth_mm}x${cutLength_mm}`, moduleId: `m${++sequence}`,
  partName: "Деталь", partGroup: "horizontal", material: "ЛДСП 16", thickness_mm: 16.5,
  stripWidth_mm, cutLength_mm, drillPoints: [], drillShapes: [], ...extra
});
const repeat = (count, ...args) => Array.from({ length: count }, () => piece(...args));

const defects = (plan, options) => {
  const s = sanitizeNestingSettings(options);
  let count = 0;
  plan.sheets.forEach((sheet) => sheet.placements.forEach((a, index) => {
    if (a.x_mm < s.marginLeft_mm - 0.01 || a.y_mm < s.marginTop_mm - 0.01
      || a.x_mm + a.width_mm > sheet.width_mm - s.marginRight_mm + 0.01
      || a.y_mm + a.height_mm > sheet.length_mm - s.marginBottom_mm + 0.01) count += 1;
    sheet.placements.slice(index + 1).forEach((b) => {
      const overlapX = Math.min(a.x_mm + a.width_mm, b.x_mm + b.width_mm) - Math.max(a.x_mm, b.x_mm);
      const overlapY = Math.min(a.y_mm + a.height_mm, b.y_mm + b.height_mm) - Math.max(a.y_mm, b.y_mm);
      if (overlapX > 0.01 && overlapY > 0.01) count += 1;
    });
  }));
  return count;
};

test("глубины с одинаковым числом колонок делят один лист и один центральный рез", () => {
  // 2×575 + 5 = 1155 при полезной ширине 1160 — 575, 500 и 450 все дают 2 колонки.
  const pieces = [...repeat(2, 575, 700), ...repeat(2, 500, 700), ...repeat(2, 450, 700)];
  const options = settings();
  const plan = planNesting(pieces, options);
  assert.equal(plan.groups.length, 1, "все три глубины — одна полоса, а не три группы листов");
  assert.equal(plan.groups[0].depth_mm, 575);
  assert.equal(plan.groups[0].minDepth_mm, 450);
  assert.equal(plan.sheets[0].columnCount, 2);

  const cut = 30 + 575; // правый край нулевой колонки — он же линия центрального реза
  plan.sheets.flatMap((sheet) => sheet.placements).filter((item) => item.column === 0).forEach((item) => {
    assert.equal(round1(item.x_mm + item.width_mm), cut, "чётная колонка прижата к центральному резу справа");
  });
  plan.sheets.flatMap((sheet) => sheet.placements).filter((item) => item.column === 1).forEach((item) => {
    assert.equal(round1(item.x_mm), cut + 5, "нечётная колонка прижата к тому же резу слева");
  });
  assert.equal(defects(plan, options), 0);
});

test("мелочь уходит в остатки основной полосы, а не на собственные листы", () => {
  const pieces = [...repeat(4, 575, 700), ...repeat(4, 450, 700), ...repeat(6, 120, 468)];
  const options = settings();
  const plan = planNesting(pieces, options);
  assert.equal(plan.groups.length, 1, "мелочь не образует своей группы листов");
  const small = plan.sheets.flatMap((sheet) => sheet.placements).filter((item) => item.column === -1);
  assert.equal(small.length, 6, "все мелкие детали размещены свободно");
  assert.equal(defects(plan, options), 0);
});

test("поворот мелочи включается чекбоксом и никогда не применяется к деталям со сверловкой", () => {
  // Три ряда по 700 мм оставляют в хвосте листа полосу 270×1160: деталь 120×900
  // стоймя туда не входит, а поперёк — входит.
  const pieces = [...repeat(6, 575, 700), piece(120, 900), piece(120, 900, { drillPoints: [{ x: 10, y: 20 }] })];
  const options = settings();
  const rotated = planNesting(pieces, options).sheets.flatMap((sheet) => sheet.placements).filter((item) => item.rotated);
  assert.equal(rotated.length, 1, "повёрнута только деталь без сверловки");
  assert.equal(rotated[0].width_mm, 900);
  assert.equal(rotated[0].height_mm, 120);

  const off = planNesting(pieces, settings({ rotateSmallParts: false }));
  assert.equal(off.sheets.flatMap((sheet) => sheet.placements).filter((item) => item.rotated).length, 0);
});

test("allowMixedDepths=false сохраняет прежнее деление по точной глубине", () => {
  const pieces = [...repeat(2, 575, 700), ...repeat(2, 450, 700)];
  const plan = planNesting(pieces, settings({ allowMixedDepths: false }));
  assert.deepEqual(plan.groups.map((group) => group.depth_mm), [575, 450]);
});

test("снятый минимум полей открывает вторую колонку для глубины 600", () => {
  const pieces = repeat(8, 600, 1180);
  const wide = sanitizeNestingSettings({ ...settings(), marginTop_mm: 5, marginRight_mm: 5, marginBottom_mm: 5, marginLeft_mm: 5 });
  assert.equal(wide.marginLeft_mm, 5, "поле 5 мм больше не поднимается до 30");
  assert.equal(planNesting(pieces, settings()).sheets[0].columnCount, 1);
  assert.equal(planNesting(pieces, wide).sheets[0].columnCount, 2);
  assert.ok(planNesting(pieces, wide).sheets.length < planNesting(pieces, settings()).sheets.length);
});

test("случайные наборы укладываются без пересечений и выходов за поля", () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let run = 0; run < 40; run += 1) {
    const pieces = Array.from({ length: 5 + Math.floor(random() * 30) }, () =>
      piece(round1(60 + random() * 540), round1(80 + random() * 1200)));
    const options = settings({ groupSpacing_mm: round1(random() * 20) });
    const plan = planNesting(pieces, options);
    assert.equal(defects(plan, options), 0, `набор ${run}: раскладка с дефектом`);
    assert.equal(plan.sheets.flatMap((sheet) => sheet.placements).length + plan.warnings.length, pieces.length);
  }
});

test("ряд достраивает уже начатый лист, а не только последний созданный", () => {
  // Пара высоких боковин занимает лист на 1480 из 2430 мм полезной длины.
  // Следующая пара (1460) туда не влезает и открывает второй лист — но ряды
  // полок 903 обязаны вернуться и добрать хвост ПЕРВОГО листа
  // (1480 + 5 + 903 = 2388 ≤ 2430), а не уходить на третий.
  const pieces = [
    ...repeat(2, 430, 1480), ...repeat(2, 430, 1460), ...repeat(4, 430, 903)
  ];
  const options = settings({ sheetLength_mm: 2490 });
  const plan = planNesting(pieces, options);
  assert.equal(plan.sheets.length, 2);
  plan.sheets.forEach((sheet) => assert.equal(sheet.placements.length, 4));
  assert.equal(defects(plan, options), 0);
});

test("ряд добирает самый заполненный из подходящих листов, а не самый пустой", () => {
  // Два листа с хвостами 945 и 1025 мм. Ряд полок 903 обязан уйти в МЕНЬШИЙ
  // хвост: больший остаётся живым под следующий ряд. Обратный порядок
  // (worst-fit) размазал бы детали по листам и потребовал лишний лист.
  const pieces = [...repeat(2, 430, 1480), ...repeat(2, 430, 1400), ...repeat(2, 430, 903)];
  const options = settings({ sheetLength_mm: 2490 });
  const plan = planNesting(pieces, options);
  assert.equal(plan.sheets.length, 2);
  const withShelves = plan.sheets.find((sheet) => sheet.placements.some((item) => item.height_mm === 903));
  assert.ok(withShelves.placements.some((item) => item.height_mm === 1480), "полки легли к паре 1480, а не к 1400");
  assert.equal(defects(plan, options), 0);
});

test("свободная раскладка кладёт детали по одной: без колонок, без общего реза, только зазор", () => {
  const pieces = [...repeat(4, 575, 700), ...repeat(4, 300, 480), ...repeat(6, 120, 468)];
  const options = settings({ layoutMode: "free", groupSpacing_mm: 8 });
  const plan = planNesting(pieces, options);

  assert.equal(defects(plan, options), 0);
  assert.equal(plan.sheets.flatMap((sheet) => sheet.placements).length, pieces.length);
  plan.sheets.forEach((sheet) => {
    assert.equal(sheet.columnCount, 1, "колонок в свободной раскладке нет");
    assert.ok(sheet.freeLayout, "лист помечен как свободный");
    sheet.placements.forEach((item) => assert.equal(item.column, -1));
  });

  // Единственное ограничение — минимальный промежуток между деталями.
  let closest = Infinity;
  plan.sheets.forEach((sheet) => sheet.placements.forEach((a, index) => sheet.placements.slice(index + 1).forEach((b) => {
    const dx = Math.max(a.x_mm - (b.x_mm + b.width_mm), b.x_mm - (a.x_mm + a.width_mm));
    const dy = Math.max(a.y_mm - (b.y_mm + b.height_mm), b.y_mm - (a.y_mm + a.height_mm));
    closest = Math.min(closest, Math.max(dx, dy));
  })));
  assert.ok(closest >= 8 - 0.01, `детали ближе заданного зазора: ${closest}`);
});

test("на листе свободной раскладки экспорт не рисует линий реза", () => {
  const pieces = [...repeat(4, 500, 700), ...repeat(4, 200, 300)];
  const columns = settings();
  const free = settings({ layoutMode: "free" });
  const cutsIn = (plan, options) => plan.sheets
    .map((sheet) => renderNestingSvg(sheet, { layers: options.exportLayers }))
    .join("").match(/class="nest-cut"/g)?.length || 0;

  assert.ok(cutsIn(planNesting(pieces, columns), columns) > 0, "в колоночном режиме линии реза есть");
  assert.equal(cutsIn(planNesting(pieces, free), free), 0, "в свободном режиме их быть не должно");
});

test("свободная раскладка не зависит от allowMixedDepths и даёт одну группу на материал", () => {
  const pieces = [...repeat(3, 575, 700), ...repeat(3, 300, 700), ...repeat(3, 120, 700)];
  const on = planNesting(pieces, settings({ layoutMode: "free", allowMixedDepths: true }));
  const off = planNesting(pieces, settings({ layoutMode: "free", allowMixedDepths: false }));
  const layout = (plan) => plan.sheets.map((sheet) => sheet.placements.map((item) => `${item.detailId}@${item.x_mm},${item.y_mm}`));
  assert.deepEqual(layout(on), layout(off), "переключатель глубин в свободной раскладке ни на что не влияет");
  assert.equal(on.groups.length, 1);
});
