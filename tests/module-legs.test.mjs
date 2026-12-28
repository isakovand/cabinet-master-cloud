import assert from "node:assert/strict";
import test from "node:test";
import { LEG_CENTER_MIN_WIDTH_MM, LEG_HEIGHT_MM } from "../src/config.js";
import { calculateBaseDetails, countModuleLegs } from "../src/domain/details.js";
import { buildModuleShapeCommands } from "../src/renderers/labels.js";
import { renderModuleSvg } from "../src/renderers/module-svg.js";

const module = (extra = {}) => ({
  id: "m1", type: "cabinet", width_mm: 600, height_mm: 780, depth_mm: 580, qty: 1,
  shelves_count: 2, partitions_count: 0, cheburashkaEar_mm: 0, shelfGaps_mm: [], shelfGapLocks: [], ...extra
});
const project = (modules) => ({
  materialThickness_mm: 16.5, backPanelThickness_mm: 5, backPanelInset_mm: 2, backPanelEnabled: true,
  drawerSlideSystem: "dtc", modules
});

test("ножек спереди две, от 700 мм — три, в сводку идут вдвое и с учётом копий", () => {
  assert.equal(LEG_HEIGHT_MM, 100);
  assert.equal(LEG_CENTER_MIN_WIDTH_MM, 700);

  assert.equal(countModuleLegs(module({ bottomModule: true })), 4, "600 мм: две спереди, две сзади");
  assert.equal(countModuleLegs(module({ width_mm: 699, bottomModule: true })), 4);
  assert.equal(countModuleLegs(module({ width_mm: 700, bottomModule: true })), 6, "с 700 мм добавляется средняя");
  assert.equal(countModuleLegs(module({ width_mm: 900, qty: 3, bottomModule: true })), 18, "×3 копии");
  assert.equal(countModuleLegs(module()), 0, "без флага ножек нет");
  assert.equal(countModuleLegs(undefined), 0);
});

test("ножки не влияют на деталировку", () => {
  // Ножки покупные: в деталях и в раскрое их быть не должно ни одной.
  const plain = calculateBaseDetails(project([module()]));
  const onLegs = calculateBaseDetails(project([module({ bottomModule: true })]));
  assert.deepEqual(
    onLegs.items.map((item) => `${item.partName}:${item.width_mm}x${item.height_mm}:${item.qty}`),
    plain.items.map((item) => `${item.partName}:${item.width_mm}x${item.height_mm}:${item.qty}`)
  );
  assert.deepEqual(onLegs.warnings, plain.warnings);
});

test("превью рисует ножки только у нижнего модуля", () => {
  const legCount = (svg) => (svg.match(/class="module-leg"/g) || []).length / 3;
  const options = { materialThicknessMm: 16.5 };

  assert.equal(legCount(renderModuleSvg(module(), options)), 0);
  assert.equal(legCount(renderModuleSvg(module({ bottomModule: true }), options)), 2);
  assert.equal(legCount(renderModuleSvg(module({ width_mm: 900, bottomModule: true }), options)), 3);

  // Ножки входят в габарит превью — корпус ужимается, ничего не выходит за рамку.
  const withLegs = renderModuleSvg(module({ bottomModule: true }), options);
  assert.doesNotMatch(withLegs, /NaN|undefined/);
  const coordinates = [...withLegs.matchAll(/(?:x|y)1?="(-?[\d.]+)"/g)].map((match) => Number(match[1]));
  assert.ok(coordinates.every((value) => value >= -0.01 && value <= 320.01), "вся геометрия внутри viewBox");
});

test("на этикетке ножки рисуются так же, как на превью", () => {
  const box = { x: 5, y: 5, width: 60, height: 60 };
  const options = { materialThicknessMm: 16.5 };
  const commandCount = (extra) => buildModuleShapeCommands(module(extra), box, options).length;

  // Ножка — три прямоугольника: площадка, стойка, пятка.
  const plain = commandCount({});
  assert.equal(commandCount({ bottomModule: true }) - plain, 6, "две ножки");
  assert.equal(commandCount({ width_mm: 900, bottomModule: true }) - plain, 9, "три ножки при 900 мм");

  // Корпус ужимается под ножки — за рамку этикетки ничего не выходит.
  const withLegs = buildModuleShapeCommands(module({ width_mm: 900, bottomModule: true }), box, options);
  withLegs.forEach((command) => {
    assert.ok(command.x >= box.x - 0.01 && command.y >= box.y - 0.01, "команда не левее и не выше рамки");
    assert.ok(command.x + command.width <= box.x + box.width + 0.01, "не выходит вправо");
    assert.ok(command.y + command.height <= box.y + box.height + 0.01, "не выходит вниз");
  });

  // Без ножек рисунок не изменился ни на команду.
  assert.equal(plain, buildModuleShapeCommands(module({ bottomModule: false }), box, options).length);
});
