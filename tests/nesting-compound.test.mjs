import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createProjectDocument, readProjectDocument } from "../src/data/project-document.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { getCompoundCompatibilityKey, planNesting } from "../src/domain/nesting.js";
import { sanitizeNestingSettings } from "../src/domain/nesting-settings.js";
import { renderNestingSvg, withoutNestingCutLines } from "../src/exports/nesting-svg.js";
import { round1 } from "../src/utils.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/nesting-compound.json", import.meta.url), "utf8"));
const golden = JSON.parse(await readFile(new URL("./golden/nesting-compound.json", import.meta.url), "utf8"));
const clone = (value) => JSON.parse(JSON.stringify(value));
const piece = (instanceId, changes = {}) => ({ ...clone(fixture.pieces[0]), instanceId, ...changes });

test("превью подписывает каждую деталь группы и различает модуль, копию и тип", () => {
  const sheet = planNesting(fixture.pieces, fixture.settings).sheets[0];
  const preview = renderNestingSvg(sheet, { preview: true, layers: { labels: false } });
  assert.equal((preview.match(/>M1H<\/text>/g) || []).length, sheet.placements.length);
  assert.doesNotMatch(renderNestingSvg(sheet, { layers: {} }), /nest-preview-code/);
  const base = { ...sheet.placements[0], compoundGroupId: null, width_mm: 90, height_mm: 500 };
  const singles = { ...sheet, compoundGroups: [], placements: [
    { ...base, partGroup: "vertical", rotated: true },
    { ...base, partName: "Полка", moduleCopyCount: 3, moduleCopyIndex: 2 },
    { ...base, detailId: "custom:1", moduleId: "A&B" }
  ] };
  const svg = renderNestingSvg(singles, { preview: true, layers: { drilling: false } });
  assert.match(svg, /rotate\(-90\)/);
  for (const code of ["M1V", "M1-2S", "A&amp;BC"]) assert.ok(svg.includes(`>${code}</text>`));
});

test("golden: auto compound keeps exact members and sequential kerf-safe geometry", () => {
  const plan = planNesting(fixture.pieces, fixture.settings);
  const groups = plan.sheets.flatMap((sheet) => sheet.compoundGroups);
  const actual = {
    sheetCount: plan.sheets.length,
    placementIds: plan.sheets.flatMap((sheet) => sheet.placements.map((item) => item.instanceId)).sort(),
    groupMembers: groups.map((group) => group.memberCount),
    groupBounds: groups.map((group) => [group.x_mm, group.y_mm, group.width_mm, group.height_mm]),
    memberY: groups.flatMap((group) => group.members.map((member) => member.y_mm)),
    separatorY: groups.flatMap((group) => group.separators.map((line) => line.y_mm))
  };
  assert.deepEqual(actual, golden);
});

test("pairs and auto form deterministic 2/3/4-member groups and preserve odd leftovers", () => {
  for (const [mode, maxGroupMembers, count, expected] of [
    ["pairs", 4, 5, [2, 2]], ["auto", 3, 3, [3]], ["auto", 4, 4, [4]], ["auto", 4, 9, [4, 4]]
  ]) {
    const pieces = Array.from({ length: count }, (_, index) => piece(`i${index + 1}`));
    const settings = { ...fixture.settings, groupingMode: mode, maxGroupMembers };
    const first = planNesting(pieces, settings);
    const second = planNesting(pieces, settings);
    assert.deepEqual(first, second);
    assert.deepEqual(first.sheets.flatMap((sheet) => sheet.compoundGroups.map((group) => group.memberCount)), expected);
    assert.equal(first.sheets.flatMap((sheet) => sheet.placements).length, count);
    assert.equal(new Set(first.sheets.flatMap((sheet) => sheet.placements.map((item) => item.instanceId))).size, count);
  }
});

test("strict compatibility rejects mixed dimensions, materials and drilling", () => {
  const drilled = piece("drilled", { drillPoints: [{ x: 10, y: 20 }] });
  assert.notEqual(getCompoundCompatibilityKey(piece("plain")), getCompoundCompatibilityKey(drilled));
  const pieces = [piece("base"), piece("size", { cutLength_mm: 100.02 }), piece("material", { material: "Other" }), drilled];
  const plan = planNesting(pieces, fixture.settings);
  assert.equal(plan.sheets.flatMap((sheet) => sheet.compoundGroups).length, 0);
  assert.equal(plan.sheets.flatMap((sheet) => sheet.placements).length, 4);
});

test("grouping off is parity-safe and all grouped geometry stays in bounds without overlap", () => {
  const implicit = planNesting(fixture.pieces, { ...fixture.settings, groupingMode: undefined });
  const explicit = planNesting(fixture.pieces, { ...fixture.settings, groupingMode: "off" });
  assert.deepEqual(implicit, explicit);
  assert.ok(explicit.sheets.every((sheet) => sheet.compoundGroups == null));

  const grouped = planNesting(fixture.pieces, fixture.settings);
  grouped.sheets.forEach((sheet) => {
    sheet.placements.forEach((placement) => {
      assert.ok(placement.x_mm >= sheet.marginLeft_mm);
      assert.ok(placement.y_mm >= sheet.marginTop_mm);
      assert.ok(placement.x_mm + placement.width_mm <= sheet.width_mm - sheet.marginRight_mm + 0.001);
      assert.ok(placement.y_mm + placement.height_mm <= sheet.length_mm - sheet.marginBottom_mm + 0.001);
    });
    sheet.compoundGroups.forEach((group) => {
      assert.ok(group.y_mm + group.height_mm <= sheet.length_mm - sheet.marginBottom_mm + 0.001);
      for (let index = 1; index < group.members.length; index++) {
        assert.ok(group.members[index].y_mm >= group.members[index - 1].y_mm + group.members[index - 1].height_mm + sheet.toolDiameter_mm - 0.001);
      }
    });
    for (let leftIndex = 0; leftIndex < sheet.placements.length; leftIndex++) {
      for (let rightIndex = leftIndex + 1; rightIndex < sheet.placements.length; rightIndex++) {
        const left = sheet.placements[leftIndex];
        const right = sheet.placements[rightIndex];
        const overlaps = left.x_mm < right.x_mm + right.width_mm - 0.001
          && left.x_mm + left.width_mm > right.x_mm + 0.001
          && left.y_mm < right.y_mm + right.height_mm - 0.001
          && left.y_mm + left.height_mm > right.y_mm + 0.001;
        assert.equal(overlaps, false, `${left.instanceId} overlaps ${right.instanceId}`);
      }
    }
  });
});

test("compound SVG uses one closed outer contour, open separators and independent layers", () => {
  const plan = planNesting(fixture.pieces.slice(0, 4), fixture.settings);
  const sheet = plan.sheets[0];
  const group = sheet.compoundGroups[0];
  const svg = renderNestingSvg(sheet, { layers: {} });
  assert.equal((svg.match(/<rect class="nest-work-contour"/g) || []).length, 1);
  assert.equal((svg.match(/<line class="nest-separation"/g) || []).length, 3);
  assert.doesNotMatch(svg, /<rect class="nest-piece"/);
  // Компаунд-блэнк — одна группа: контур и разделительные линии живут внутри неё, а не
  // раскиданы по слоям-по-типу. Так связь "это один физический кусок" переживает импорт
  // в другие программы (id группы сохраняется, произвольные data-*-атрибуты — нет).
  assert.ok(svg.includes(`<g id="${group.id}" data-compound-group="${group.id}"`));
  assert.doesNotMatch(svg, /<g id="individual-contours">|<g id="DRILL">|<g id="labels">|<g id="work-contour">/);
  const groupMarkup = svg.match(new RegExp(`<g id="${group.id}"[^>]*>([\\s\\S]*?)</g>`))?.[1] || "";
  assert.match(groupMarkup, /<rect class="nest-work-contour"/);
  assert.equal((groupMarkup.match(/<line class="nest-separation"/g) || []).length, 3);
  assert.doesNotMatch(svg.match(/<g id="internal-cuts">([\s\S]*?)<\/g>/)?.[1] || "", /\bZ\b|<rect|<line class="nest-separation"/);

  const legacy = renderNestingSvg(sheet, { layers: { individualContours: true, externalContours: false, separationLines: false, drilling: false, labels: false, sheetBoundary: false } });
  assert.equal((legacy.match(/<rect class="nest-piece"/g) || []).length, 4);
  assert.doesNotMatch(legacy, /<rect class="nest-work-contour"|<line class="nest-separation"|<circle class="nest-drill"/);

  const drilledSheet = planNesting([piece("d1", { drillPoints: [{ x: 10, y: 20 }] }), piece("d2", { drillPoints: [{ x: 10, y: 20 }] })], fixture.settings).sheets[0];
  const drillAndLabels = renderNestingSvg(drilledSheet, { layers: { sheetBoundary: false, externalContours: false, separationLines: false, drilling: true, labels: true } });
  assert.equal((drillAndLabels.match(/<circle class="nest-drill"/g) || []).length, 2);
  assert.equal((drillAndLabels.match(/<text class="nest-label"/g) || []).length, 2);
  assert.doesNotMatch(drillAndLabels, /<rect class="nest-sheet"|<rect class="nest-work-contour"|<line class="nest-separation"/);
  assert.deepEqual(withoutNestingCutLines({ drilling: true, labels: true }), { sheetBoundary: true, externalContours: false, separationLines: false, individualContours: false, drilling: true, labels: true });
});

test("legacy settings migrate safely and v2 round-trip preserves grouping/export preferences", () => {
  const legacy = sanitizeNestingSettings({ sheetWidth_mm: 900, filters: { drawers: false } });
  assert.equal(legacy.groupingMode, "off");
  assert.equal(legacy.maxGroupMembers, 4);
  assert.deepEqual(legacy.exportLayers, { sheetBoundary: true, externalContours: true, separationLines: true, individualContours: false, drilling: true, labels: false });
  const nesting = sanitizeNestingSettings({ ...legacy, groupingMode: "auto", maxGroupMembers: 7, exportLayers: { labels: true, drilling: false } });
  const document = createProjectDocument({ projectName: "Compound", nesting });
  const restored = readProjectDocument(document);
  assert.equal(restored.data.nesting.groupingMode, "auto");
  assert.equal(restored.data.nesting.maxGroupMembers, 7);
  assert.equal(restored.data.nesting.exportLayers.labels, true);
  assert.equal(restored.data.nesting.exportLayers.drilling, false);
});

// --- "pairs" mode: relaxed same-size (not same-detail) pairing, max 2 members ---

test("pairs mode stacks two different details sharing stripWidth but not cutLength", () => {
  const a = piece("rear-m1", { detailId: "rear:m1", moduleId: "m1", stripWidth_mm: 100, cutLength_mm: 300 });
  const b = piece("rear-m2", { detailId: "rear:m2", moduleId: "m2", stripWidth_mm: 100, cutLength_mm: 500 });
  const settings = { ...fixture.settings, groupingMode: "pairs" };
  const plan = planNesting([a, b], settings);
  const groups = plan.sheets.flatMap((sheet) => sheet.compoundGroups);
  assert.equal(groups.length, 1);
  const group = groups[0];
  assert.equal(group.orientation, "stacked");
  assert.equal(group.memberCount, 2);
  assert.equal(group.height_mm, 805, "805 = 300 + 500 + 5mm kerf, lengths are summed, not equalized");
  assert.deepEqual(group.members.map((member) => member.height_mm).sort((x, y) => x - y), [300, 500], "each member keeps its OWN length");
  const [first, second] = [...group.members].sort((x, y) => x.y_mm - y.y_mm);
  assert.equal(second.y_mm, round1(first.y_mm + first.height_mm + fixture.settings.toolDiameter_mm));
  assert.equal(group.separators.length, 1);
  assert.equal(group.separators[0].orientation, "horizontal");
});

test("pairs mode places two different details side by side sharing cutLength but not stripWidth, and the boundary cut spans the full combined width", () => {
  const a = piece("narrow", { detailId: "narrow", moduleId: "m1", stripWidth_mm: 60, cutLength_mm: 400 });
  const b = piece("wide", { detailId: "wide", moduleId: "m2", stripWidth_mm: 80, cutLength_mm: 400 });
  // Одна деталь ниже в той же колонке (глубина 145 = 60+80+5 совпадает специально),
  // чтобы граница пары не совпадала с нижним краем листа и реально попала в internal-cuts.
  const filler = piece("filler", { detailId: "filler", moduleId: "m3", stripWidth_mm: 145, cutLength_mm: 250 });
  const settings = { ...fixture.settings, sheetWidth_mm: 250, groupingMode: "pairs" };
  const plan = planNesting([a, b, filler], settings);
  const sheet = plan.sheets[0];
  const group = sheet.compoundGroups[0];
  assert.equal(sheet.compoundGroups.length, 1);
  assert.equal(group.orientation, "sideBySide");
  assert.equal(group.width_mm, 145, "145 = 60 + 80 + 5mm kerf, widths are summed");
  assert.equal(group.height_mm, 400, "shared cutLength stays as-is");
  assert.deepEqual(group.members.map((member) => member.width_mm).sort((x, y) => x - y), [60, 80]);
  assert.equal(group.separators.length, 1);
  assert.equal(group.separators[0].orientation, "vertical");

  const svg = renderNestingSvg(sheet, { layers: {} });
  const internalCuts = svg.match(/<g id="internal-cuts">([\s\S]*?)<\/g>/)?.[1] || "";
  const boundaryY = round1(group.y_mm + group.height_mm + fixture.settings.toolDiameter_mm / 2);
  const boundaryLine = [...internalCuts.matchAll(/<line class="nest-cut" x1="([\d.]+)" y1="([\d.]+)" x2="([\d.]+)" y2="\2" \/>/g)]
    .find((match) => Math.abs(Number(match[2]) - boundaryY) < 0.5);
  assert.ok(boundaryLine, "pair's own boundary must be a real internal cut, not swallowed by the sheet edge");
  const span = Number(boundaryLine[3]) - Number(boundaryLine[1]);
  assert.ok(span >= group.width_mm, `boundary cut (${span}mm) must cover the full pair width (${group.width_mm}mm), not just the last member's own width`);
});

test("pairs mode prefers a stacked (vertical) partner over a same-cutLength row partner when both are available", () => {
  const pivot = piece("pivot", { detailId: "pivot", partName: "AAA", stripWidth_mm: 90, cutLength_mm: 600 });
  const rowPartner = piece("row-partner", { detailId: "row-partner", partName: "ZZZ", stripWidth_mm: 140, cutLength_mm: 600 });
  const verticalPartner = piece("vertical-partner", { detailId: "vertical-partner", partName: "MMM", stripWidth_mm: 90, cutLength_mm: 300 });
  const settings = { ...fixture.settings, groupingMode: "pairs" };
  const plan = planNesting([pivot, rowPartner, verticalPartner], settings);
  const groups = plan.sheets.flatMap((sheet) => sheet.compoundGroups);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].orientation, "stacked");
  const groupedIds = new Set(groups[0].members.map((member) => member.detailId));
  assert.deepEqual(groupedIds, new Set(["pivot", "vertical-partner"]));
  const singles = plan.sheets.flatMap((sheet) => sheet.placements).filter((placement) => !placement.compoundGroupId);
  assert.deepEqual(singles.map((placement) => placement.detailId), ["row-partner"]);
});

test("an unpairable piece among otherwise-compatible siblings stays a plain single", () => {
  const a = piece("u-a", { detailId: "u-a", stripWidth_mm: 100, cutLength_mm: 300 });
  const b = piece("u-b", { detailId: "u-b", stripWidth_mm: 100, cutLength_mm: 450 });
  const odd = piece("u-odd", { detailId: "u-odd", stripWidth_mm: 222, cutLength_mm: 350 });
  const settings = { ...fixture.settings, groupingMode: "pairs" };
  const plan = planNesting([a, b, odd], settings);
  const groups = plan.sheets.flatMap((sheet) => sheet.compoundGroups);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].memberCount, 2);
  const oddPlacement = plan.sheets.flatMap((sheet) => sheet.placements).find((placement) => placement.detailId === "u-odd");
  assert.ok(oddPlacement);
  assert.equal(oddPlacement.compoundGroupId, undefined);
});

test("pairs that would overflow the sheet in either axis are rejected and stay singles", () => {
  const settings = { ...fixture.settings, groupingMode: "pairs" };

  const tooLongForVertical = [
    piece("v1", { detailId: "v1", stripWidth_mm: 90, cutLength_mm: 500 }),
    // разная cutLength_mm нарочно исключает попытку сложить их "в ряд" вместо этого
    piece("v2", { detailId: "v2", stripWidth_mm: 90, cutLength_mm: 490 })
  ];
  const verticalPlan = planNesting(tooLongForVertical, settings);
  assert.equal(verticalPlan.sheets.flatMap((sheet) => sheet.compoundGroups).length, 0, "500+490+5 > available length(940) — must not pair");
  assert.equal(verticalPlan.sheets.flatMap((sheet) => sheet.placements).length, 2);

  const tooWideForRow = [
    piece("r1", { detailId: "r1", stripWidth_mm: 300, cutLength_mm: 300 }),
    piece("r2", { detailId: "r2", stripWidth_mm: 200, cutLength_mm: 300 })
  ];
  const rowPlan = planNesting(tooWideForRow, settings);
  assert.equal(rowPlan.sheets.flatMap((sheet) => sheet.compoundGroups).length, 0, "300+200+5 > available width(440) — must not pair");
  assert.equal(rowPlan.sheets.flatMap((sheet) => sheet.placements).length, 2);
});

test("auto mode keeps requiring an identical detail — different detailId never combines", () => {
  const a = piece("x1", { detailId: "detail-A" });
  const b = piece("x2", { detailId: "detail-B" });
  const settings = { ...fixture.settings, groupingMode: "auto", maxGroupMembers: 4 };
  const plan = planNesting([a, b], settings);
  assert.equal(plan.sheets.flatMap((sheet) => sheet.compoundGroups).length, 0);
  assert.equal(plan.sheets.flatMap((sheet) => sheet.placements).length, 2);
});

test("realistic drawer scenario: same-type rears from different-width cabinets pair up under pairs mode", () => {
  const project = {
    projectName: "Pair test", materialThickness_mm: 16.5, backPanelThickness_mm: 5, backPanelInset_mm: 2, backPanelEnabled: true,
    drawerSlideSystem: "dtc",
    modules: [
      { id: "m1", type: "cabinet", width_mm: 600, height_mm: 780, depth_mm: 580, qty: 1, shelves_count: 0, partitions_count: 0, drawers: [{ id: "d1", depth_mm: 550, type: "high", qty: 1 }] },
      { id: "m2", type: "cabinet", width_mm: 900, height_mm: 780, depth_mm: 580, qty: 1, shelves_count: 0, partitions_count: 0, drawers: [{ id: "d1", depth_mm: 550, type: "high", qty: 1 }] }
    ]
  };
  const details = calculateExtendedDetails(project);
  const rears = details.nestingPieces.filter((piece) => piece.partName === "Задняя деталь ящика 1");
  assert.equal(rears.length, 2);
  assert.deepEqual(rears.map((piece) => piece.stripWidth_mm), [148, 148], "same DTC 'high' rear height regardless of cabinet width");
  assert.deepEqual(rears.map((piece) => piece.cutLength_mm).sort((x, y) => x - y), [527, 827], "rear width depends on cabinet width — 600-73 and 900-73");

  const settings = sanitizeNestingSettings({ sheetWidth_mm: 1220, sheetLength_mm: 2440, toolDiameter_mm: 5, marginTop_mm: 30, marginRight_mm: 30, marginBottom_mm: 30, marginLeft_mm: 30, groupingMode: "pairs" });
  const plan = planNesting(rears, settings);
  const groups = plan.sheets.flatMap((sheet) => sheet.compoundGroups);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].orientation, "stacked");
  assert.deepEqual(new Set(groups[0].members.map((member) => member.moduleId)), new Set(["m1", "m2"]));
});
