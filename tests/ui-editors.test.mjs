import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calculateDrawerParts } from "../src/domain/details.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { renderDetailRowHtml } from "../src/ui/features/details-table.js";
import {
  buildDrawerEditorViewModel,
  buildModuleCardTitle,
  renderDrawerEditorHtml,
  renderShelfEditorHtml
} from "../src/ui/features/module-editors.js";
import { updateModuleCardFeature } from "../src/ui/features/module-editors.js";
import { renderPreviewLightboxHtml } from "../src/ui/features/preview-lightbox.js";
import {
  buildCutPageViewModel,
  buildStripMapsViewModel,
  renderCutGroupHtml,
  renderStripMapRowHtml,
  setStripInactive,
  toggleCutInactive
} from "../src/ui/features/strip-maps.js";
import { buildDetailsTableViewModel } from "../src/ui/view-models/details-table.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/extended-project.json", import.meta.url), "utf8"));
const details = calculateExtendedDetails(fixture);

test("details table view model characterizes rows, back panels and escaping", () => {
  const model = buildDetailsTableViewModel(details.allItems, {
    excludedDetailIds: fixture.excludedDetailIds,
    detailGroupEnabled: fixture.detailGroupEnabled,
    detailOverrides: fixture.detailOverrides,
    usableLength_mm: fixture.strip.length_mm - fixture.strip.trimEdge_mm * 2
  });
  assert.deepEqual(
    { regular: model.regularRows.length, backPanels: model.backPanelRows.length, backPanelsQty: model.backPanelsQty },
    { regular: 17, backPanels: 3, backPanelsQty: 3 }
  );
  assert.deepEqual(model.regularRows[0], {
    id: "auto:m1:Левая боковина", moduleId: "m1", partName: "Левая боковина",
    width_mm: 575, height_mm: 780, qty: 1, group: "vertical", groupLabel: "Вертикаль",
    groupClass: "part-vertical", groupEnabled: true, checked: true, included: true,
    source: "generated", overridden: false, backPanel: false, validation: ""
  });
  const escaped = renderDetailRowHtml({ ...model.regularRows[0], moduleId: "m<1>", partName: "Side <unsafe>" });
  assert.match(escaped, /m&lt;1&gt;/);
  assert.doesNotMatch(escaped, /Side <unsafe>/);
});

test("strip maps and cut checklist view models preserve grouping and transitions", () => {
  const stripModel = buildStripMapsViewModel(details.stripPlanning.layouts);
  assert.deepEqual(stripModel.sections.map((section) => [section.title, section.stripsCount, section.groups.length]), [
    ["575 мм · Толщина 16.5 мм", 4, 4],
    ["570 мм · Толщина 16.5 мм", 1, 1],
    ["120 мм · Толщина 16.5 мм", 1, 1],
    ["100 мм · Толщина 16.5 мм", 1, 1],
    ["50 мм · Толщина 16.5 мм", 2, 2]
  ]);
  assert.match(renderStripMapRowHtml(stripModel.sections[0].groups[0]), /chip-vertical/);

  const cutModel = buildCutPageViewModel(details.stripPlanning.layouts, {}, "");
  assert.equal(cutModel.activeKey, "ЛДСП 16.5 мм|575|2420");
  assert.deepEqual(cutModel.tabs.map((tab) => [tab.label, tab.activeCount, tab.totalCount]), [
    ["575 мм", 4, 4], ["570 мм", 1, 1], ["120 мм", 1, 1], ["100 мм", 1, 1], ["50 мм", 2, 2]
  ]);
  const firstGroup = cutModel.section.groups[0].group;
  const withCut = toggleCutInactive({}, firstGroup, 0);
  const cutUpdated = buildCutPageViewModel(details.stripPlanning.layouts, withCut, cutModel.activeKey).section.groups.find((item) => item.group.signature === firstGroup.signature);
  assert.equal(cutUpdated.cuts[0].inactive, true);
  const withStrip = setStripInactive(withCut, firstGroup, true);
  const inactive = buildCutPageViewModel(details.stripPlanning.layouts, withStrip, cutModel.activeKey).section.groups.find((item) => item.group.signature === firstGroup.signature);
  assert.equal(inactive.inactive, true);
  assert.match(renderCutGroupHtml(inactive), /is-strip-inactive|checked/);
  assert.deepEqual(setStripInactive(withStrip, firstGroup, false), { strips: {}, cuts: {} });
});

test("strip and cut filters show the same selected detail categories", () => {
  const filters = {
    vertical: true,
    horizontal: false,
    custom: false,
    shelves: false,
    partitions: false,
    drawerBottoms: false,
    drawerRears: false
  };
  const stripModel = buildStripMapsViewModel(details.stripPlanning.layouts, filters);
  const cutModel = buildCutPageViewModel(details.stripPlanning.layouts, {}, "", filters);
  assert.ok(stripModel.sections.every((section) => section.groups.every((group) => group.cuts.every((cut) => cut.group === "vertical"))));
  assert.ok(cutModel.section.groups.every((group) => group.cuts.every((cut) => cut.group === "vertical")));
  assert.ok(stripModel.sections.some((section) => section.groups.length));
  assert.ok(cutModel.section.groups.length);
});

test("module, drawer, shelf and lightbox render helpers keep the DOM contract", () => {
  assert.equal(buildModuleCardTitle({ id: "m2", qty: 3 }, "Шкаф"), "m2 ×3 · Шкаф");
  const module = { width_mm: 600, drawers: [{ id: "d1", depth_mm: 550, type: "low", qty: 2 }] };
  const drawerModel = buildDrawerEditorViewModel(module, "dtc", calculateDrawerParts);
  assert.deepEqual(drawerModel.drawers[0].calculated, { bottomWidth: 548, bottomDepth: 521, rearWidth: 527, rearHeight: 63 });
  const drawerHtml = renderDrawerEditorHtml(drawerModel, true);
  assert.match(drawerHtml, /<details open>/);
  assert.match(drawerHtml, /<span>2 шт[.]<\/span>/);
  assert.match(drawerHtml, /data-drawer-field="qty"/);

  const shelfHtml = renderShelfEditorHtml({
    moduleId: "m<1>", autoGapMm: 200, remainingMm: 0, frontOffset: 37, backOffset: 37,
    gaps: [{ index: 0, letter: "A", label: "Верхний зазор", locked: false, value: 200 }],
    shelves: [{ index: 0, markTop: 216.5, markBottom: 563.5, mode: 3 }],
    guidesEnabled: false, guides: [], guideOffsets: "0, 32, 256", guideSources: [], invalidGuideHoleCount: 0,
    previewSvg: "<svg data-preview></svg>"
  }, false);
  assert.match(shelfHtml, /shelf-equalize/);
  assert.match(shelfHtml, /data-shelf-remove="0"/);
  assert.match(shelfHtml, /Убрать полку 1, не смещая остальные/);
  assert.match(shelfHtml, /name="shelf-hole-mode-m&lt;1&gt;-0"/);
  assert.match(shelfHtml, /<svg data-preview><\/svg>/);
  assert.match(renderPreviewLightboxHtml(), /role="dialog"/);
});

test("обновление карточки не переписывает поле, в котором стоит курсор", () => {
  // На телефоне «+» у полок вызывает перерисовку карточки. Пока она переписывала
  // value всем полям подряд, каретка в поле размера прыгала в конец, а фокус и
  // клавиатуру дёргало — ввод сбивался на полуслове.
  const field = (name, value) => ({ dataset: { field: name }, value, tagName: "INPUT" });
  const width = field("width_mm", "60");      // пользователь набрал 60, хотел 600
  const shelves = field("shelves_count", "2");
  const inputs = [width, shelves];
  const refs = {
    card: {
      dataset: {},
      ownerDocument: { activeElement: width },
      querySelectorAll: (selector) => (selector === "[data-field]" ? inputs : [])
    },
    title: { textContent: "" },
    previewBox: { innerHTML: "" }
  };

  updateModuleCardFeature(refs, {
    module: { id: "m1", width_mm: 600, shelves_count: 3 },
    title: "m1", previewSvg: "<svg></svg>", interiorEnabled: true, cheburashka: false
  });

  assert.equal(width.value, "60", "поле под курсором осталось нетронутым");
  assert.equal(shelves.value, 3, "остальные поля обновились");
});

test("обновление карточки не трогает поля с уже совпадающим значением", () => {
  // Лишняя запись в DOM на мобильном дёргает прокрутку, поэтому пишем только
  // при реальном расхождении.
  let writes = 0;
  const input = {
    dataset: { field: "qty" }, tagName: "INPUT",
    get value() { return "4"; },
    set value(_next) { writes += 1; }
  };
  const refs = {
    card: { dataset: {}, ownerDocument: { activeElement: null }, querySelectorAll: (selector) => (selector === "[data-field]" ? [input] : []) },
    title: { textContent: "" },
    previewBox: { innerHTML: "" }
  };
  updateModuleCardFeature(refs, { module: { id: "m1", qty: 4 }, title: "m1", previewSvg: "", interiorEnabled: true, cheburashka: false });
  assert.equal(writes, 0);
});
