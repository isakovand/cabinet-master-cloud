import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { planNesting } from "../src/domain/nesting.js";
import {
  buildNestingViewModel,
  getNestingPieceFilterKey,
  renderNestingGroupHeaderHtml,
  renderNestingSheetHtml,
  renderNestingSummaryHtml
} from "../src/ui/features/nesting.js";
import {
  renderProjectLegsHtml,
  renderProjectSummaryRowHtml,
  renderStripComparisonHtml,
  renderStripSummaryRowHtml
} from "../src/ui/features/project-overview.js";
import { cutChipGroup, isStripInactive, nextStripInactive, renderStripLegendHtml, toggleCutInactive } from "../src/ui/features/strip-maps.js";
import {
  buildProjectSummaryViewModel,
  buildStripComparisonViewModel,
  buildStripSummaryViewModel,
  buildWarningsViewModel
} from "../src/ui/view-models/project-overview.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/extended-project.json", import.meta.url), "utf8"));
const details = calculateExtendedDetails(fixture);

test("project overview view models preserve values and render escaped HTML", () => {
  const summary = buildProjectSummaryViewModel([{ id: "m<1>", type: "sink", width_mm: 600, height_mm: 780, depth_mm: 580, qty: 0 }]);
  assert.deepEqual(summary, {
    empty: false,
    rows: [{ id: "m<1>", typeLabel: "Мойка", width_mm: 600, height_mm: 780, depth_mm: 580, qty: 1, legs: 0 }],
    legsTotal: 0
  });
  const html = renderProjectSummaryRowHtml(summary.rows[0]);
  assert.match(html, /m&lt;1&gt;/);
  assert.match(html, /Ш 600 × В 780 × Г 580 мм/);
  assert.doesNotMatch(html, /m<1>/);

  // Ножки нижних модулей: спереди две, от 700 мм — три, и всё это вдвое, с учётом копий.
  const legs = buildProjectSummaryViewModel([
    { id: "low", type: "cabinet", width_mm: 600, height_mm: 780, depth_mm: 580, qty: 2, bottomModule: true },
    { id: "wide", type: "cabinet", width_mm: 900, height_mm: 780, depth_mm: 580, qty: 1, bottomModule: true },
    { id: "top", type: "cabinet", width_mm: 900, height_mm: 780, depth_mm: 580, qty: 1 }
  ]);
  assert.deepEqual(legs.rows.map((row) => row.legs), [8, 6, 0]);
  assert.equal(legs.legsTotal, 14);
  assert.match(renderProjectLegsHtml(legs), /Ножки 100 мм[\s\S]*14 шт/);
  assert.equal(renderProjectLegsHtml({ legsTotal: 0 }), "", "без нижних модулей строки нет");

  assert.deepEqual(buildWarningsViewModel([]), { empty: true, items: [] });
  assert.deepEqual(buildWarningsViewModel(["Размер < 1"]), { empty: false, items: ["Размер < 1"] });
});

test("strip summary and comparison view models characterize current planning", () => {
  const summary = buildStripSummaryViewModel(details.stripPlanning.requirements);
  assert.equal(summary.empty, false);
  assert.equal(summary.rows.length, details.stripPlanning.requirements.length);
  assert.doesNotMatch(renderStripSummaryRowHtml({ ...summary.rows[0], material: "ЛДСП <16>" }), /ЛДСП <16>/);

  const comparison = buildStripComparisonViewModel(details.stripPieces, fixture.strip);
  assert.deepEqual(comparison.modes, [
    { mode: "grouped", label: "Группировать", active: true, stripsCount: 9, waste_mm: 7806, cutsCount: 20 },
    { mode: "strict", label: "Максимально", active: false, stripsCount: 9, waste_mm: 7806, cutsCount: 20 },
    { mode: "efficient", label: "Экономный", active: false, stripsCount: 9, waste_mm: 7806, cutsCount: 20 }
  ]);
  assert.equal((renderStripComparisonHtml(comparison).match(/data-comparison-mode=/g) || []).length, 3);
});

test("оптимистичная готовность полосы совпадает с редьюсером чек-листа", () => {
  // Строка в «Распиле» показывает результат клика сразу, а перерисовку списка
  // отдаёт анимации. Если локальный расчёт разойдётся с toggleCutInactive,
  // пауза перед пересортировкой встанет не там, где строка реально уезжает.
  const group = { signature: "s1", layout: { cuts: [{ cutLength_mm: 100 }, { cutLength_mm: 200 }, { cutLength_mm: 300 }] } };
  const cuts = group.layout.cuts.map((_, index) => ({ index }));
  let checklist = {};
  const inactive = new Set();

  [0, 2, 1, 1, 0].forEach((index) => {
    checklist = toggleCutInactive(checklist, group, index);
    if (inactive.has(index)) inactive.delete(index);
    else inactive.add(index);
    assert.equal(
      nextStripInactive(cuts, inactive),
      isStripInactive(checklist, group),
      `после клика по размеру ${index} локальное состояние разошлось с чек-листом`
    );
  });

  assert.equal(nextStripInactive([], new Set()), false, "полоса без размеров не считается готовой");
});

test("nesting view model and render helpers characterize sheets without DOM", () => {
  const plan = planNesting(details.nestingPieces, fixture.nesting);
  const model = buildNestingViewModel(plan);
  assert.deepEqual(
    { empty: model.empty, sheetsCount: model.sheetsCount, totalPieces: model.totalPieces, averageUse: model.averageUse, tool: model.toolDiameter_mm },
    { empty: false, sheetsCount: 3, totalPieces: 20, averageUse: 63.3, tool: 5 }
  );
  // Мелочь (120/100/50 мм) больше не занимает собственные листы: она укладывается
  // свободно в остатки листов основной полосы 570–575 мм — 6 листов → 3.
  assert.deepEqual(model.groups.map((group) => [group.title, group.piecesCount, group.sheetsCount]), [
    ["Глубины 570–575 мм", 20, 3]
  ]);
  assert.match(renderNestingSummaryHtml(model), /3 листов/);
  assert.match(renderNestingGroupHeaderHtml({ ...model.groups[0], material: "ЛДСП <x>" }), /Толщина &lt;x&gt;/);
  assert.match(renderNestingSheetHtml(model.groups[0].sheets[0], "<svg data-test></svg>"), /data-sheet-svg/);
  assert.equal(getNestingPieceFilterKey({ detailId: "custom:1", partName: "X", partGroup: "other" }), "custom");
  assert.equal(getNestingPieceFilterKey({ detailId: "x", partName: "Дно ящика 1", partGroup: "drawer" }), "drawerBottoms");
});

test("полки в распиле получают собственный цвет, а подпись полосы не меняется", () => {
  // Полки формально горизонтальные и сливались с дном и крышей; на полосе их
  // обычно больше всего, поэтому у них свой чип.
  assert.equal(cutChipGroup({ partName: "Полка", partGroup: "horizontal" }), "shelf");
  assert.equal(cutChipGroup({ partName: "Дно", partGroup: "horizontal" }), "horizontal");
  assert.equal(cutChipGroup({ partName: "Левая боковина", partGroup: "vertical" }), "vertical");
  assert.equal(cutChipGroup({ partName: "Дно ящика 1", partGroup: "drawer" }), "drawer");
  assert.equal(cutChipGroup({ partName: "Что-то", partGroup: "неизвестно" }), "other");
  assert.equal(cutChipGroup(undefined), "other");

  assert.match(renderStripLegendHtml(), /part-shelf"><\/i>Полки/, "в легенде появилась строка «Полки»");
});
