import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { planNesting } from "../src/domain/nesting.js";
import { renderCombinedNestingSvg, renderNestingSvg } from "../src/exports/nesting-svg.js";
import { encodeJpegPagesPdf } from "../src/exports/pdf-encoder.js";
import { renderProjectPdfHtml, renderProjectModulePdfPage } from "../src/exports/project-pdf-html.js";

import { renderModuleIsometric } from "../src/renderers/module-isometric.js";
import { calculateShelfDrilling } from "../src/domain/drilling.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/extended-project.json", import.meta.url), "utf8"));
const golden = JSON.parse(await readFile(new URL("./golden/exports.json", import.meta.url), "utf8"));
const details = calculateExtendedDetails(fixture);
const sha256 = (value) => createHash("sha256").update(value).digest("hex");

test("nesting SVG renderer emits stable CNC layers and a combined document", () => {
  const plan = planNesting(details.nestingPieces, fixture.nesting);
  assert.ok(plan.sheets.length >= 2);
  const first = renderNestingSvg(plan.sheets[0], { modules: fixture.modules });
  assert.match(first, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(first, /<g id="sheet">/);
  assert.match(first, /<g id="work-contour">/);
  assert.match(first, /<g id="pieces">/);
  assert.match(first, /<g id="DRILL">/);
  assert.match(first, /<g id="cut-lines">/);
  assert.doesNotMatch(first, /NaN|undefined/);
  assert.equal(sha256(first), golden.nestingSvgSha256);
  const combined = renderCombinedNestingSvg(plan, { modules: fixture.modules });
  assert.equal((combined.match(/<svg /g) || []).length, plan.sheets.length + 1);
  assert.match(combined, new RegExp(`height="${plan.sheets.reduce((sum, sheet) => sum + sheet.length_mm, 0) + (plan.sheets.length - 1) * 20}mm"`));
  assert.equal(sha256(combined), golden.combinedNestingSvgSha256);
});

test("PDF encoder creates a deterministic multi-page PDF structure", async () => {
  const pages = [
    { widthPt: 100.125, heightPt: 200.5, imageWidth: 2, imageHeight: 2, imageBytes: new Uint8Array([255, 216, 255, 217]) },
    { widthPt: 50, heightPt: 30, imageWidth: 1, imageHeight: 1, imageBytes: new Uint8Array([255, 216, 0, 255, 217]) }
  ];
  const blob = encodeJpegPagesPdf(pages);
  assert.equal(blob.type, "application/pdf");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const text = new TextDecoder("latin1").decode(bytes);
  assert.match(text, /^%PDF-1\.4/);
  assert.match(text, /\/Type \/Pages \/Count 2/);
  assert.equal((text.match(/\/Subtype \/Image/g) || []).length, 2);
  assert.match(text, /xref\n0 9/);
  assert.match(text, /startxref\n\d+\n%%EOF$/);
  assert.equal(sha256(bytes), golden.jpegPagesPdfSha256);
});

test("project PDF HTML renderer escapes data and respects selected sections", () => {
  const project = { ...fixture, projectName: "Проект <CNC>" };
  const html = renderProjectPdfHtml({
    project,
    details,
    settings: { summary: true, details: true, modules: false, strips: true, labels: false },
    modulePages: ""
  });
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<title>Проект &lt;CNC&gt;<\/title>/);
  assert.equal((html.match(/<section class="pdf-page">/g) || []).length, 3);
  assert.match(html, /Деталировка всех корпусов/);
  assert.match(html, /Карта полос/);
  assert.match(html, /pdf-chip-vertical/);
  assert.doesNotMatch(html, /\[object Object\]|undefined|NaN/);
  assert.doesNotMatch(html, /ЛДСП|ХДФ/);
  assert.match(html, /Толщина 5 мм/);
  assert.equal(sha256(html), golden.projectPdfHtmlSha256);
});

test("project PDF groups the actual isometric render and guide-only drilling on one module page", () => {
  const project = { ...fixture, moduleAppearance: { style: "matte", palette: "ivory" }, drawerSlideSystem: "grass" };
  const module = { ...project.modules[0], id: "Шкаф <1>", shelves_count: 0, shelfGuidesEnabled: true,
    shelfGuides: [{ axisOffset_mm: 75, edge: "bottom" }],
    drawers: [{ depth_mm: 500, type: "low", qty: 1 }], shelfGuidePattern: "grass-40" };
  const svg = renderModuleIsometric(module, project, null);
  const drilling = calculateShelfDrilling(module, project);
  const page = renderProjectModulePdfPage({ module, moduleSvg: svg, drilling,
    sideSvg: '<svg class="shelf-side-diagram" viewBox="0 0 100 100"/>', supportsShelves: true, supportsPartitions: true });
  assert.equal((page.match(/<section/g) || []).length, 1);
  assert.match(page, /Модуль и присадка/);
  assert.ok(page.includes(svg));
  assert.match(page, /class="module-iso"/);
  assert.match(page, /shelf-side-diagram/);
  assert.match(page, /Шкаф &lt;1&gt;/);
  assert.match(page, /Отверстия направляющих/);
  assert.match(page, /<td>75 мм<\/td><td>37 · 69 · 325 · 357<\/td>/);
  assert.doesNotMatch(page, /Присадка полок|>Зазоры</);
});

test("a PDF module without drilling has a single isometric view and no empty drilling section", () => {
  const module = fixture.modules[0];
  const page = renderProjectModulePdfPage({ module, moduleSvg: renderModuleIsometric(module, fixture, null) });
  assert.match(page, /pdf-module-figures-single/);
  assert.match(page, /class="module-iso"/);
  assert.doesNotMatch(page, /Присадка боковины|<table/);
});

test("превью красит детали и метит лицевую кромку, а выгружаемый SVG остаётся чистым", () => {
  const plan = planNesting(details.nestingPieces, fixture.nesting);
  const layers = { externalContours: true, separationLines: true, individualContours: true, drilling: true, labels: true, sheetBoundary: true };
  const sheet = plan.sheets[0];

  const preview = renderNestingSvg(sheet, { modules: fixture.modules, preview: true, layers });
  const withFace = sheet.placements.filter((item) => item.partGroup !== "drawer").length;
  assert.equal((preview.match(/class="nest-tone"/g) || []).length, sheet.placements.length, "заливка у каждой детали");
  assert.equal((preview.match(/class="nest-face"/g) || []).length, withFace, "кромка у всех, кроме деталей ящика");

  // Лицо у правой боковины — на противоположном крае, как и зеркало сверловки.
  const faceX = (detailId) => Number(preview.match(new RegExp(`data-detail-id="${detailId}">[\\s\\S]*?<line class="nest-face" x1="([\\d.]+)"`))?.[1]);
  const left = sheet.placements.find((item) => item.partName === "Левая боковина");
  const right = sheet.placements.find((item) => item.partName === "Правая боковина");
  if (left && right) {
    assert.ok(faceX(left.detailId) < left.x_mm + left.width_mm / 2, "у левой боковины лицо у ближнего края");
    assert.ok(faceX(right.detailId) > right.x_mm + right.width_mm / 2, "у правой — у дальнего");
  }

  const exported = renderNestingSvg(sheet, { modules: fixture.modules, layers });
  assert.doesNotMatch(exported, /nest-tone|nest-face/, "в файле на станок нет ни заливки, ни метки кромки");
});

test("контур боковины учитывает заднюю стенку, диаметр меняет только зазор", () => {
  for (const backPanelEnabled of [true, false]) {
    const project = calculateExtendedDetails({
      backPanelEnabled, backPanelThickness_mm: 5, materialThickness_mm: 16,
      modules: [{ id: "m1", type: "cabinet", width_mm: 600, height_mm: 720, depth_mm: 580 }]
    });
    const sides = project.nestingPieces.filter(piece => piece.partName.includes("боковина"));
    assert.equal(sides.length, 2);
    for (const toolDiameter_mm of [3, 5, 8]) {
      const plan = planNesting(sides, { toolDiameter_mm, sheetWidth_mm: 1000, sheetLength_mm: 2440 });
      const sheet = plan.sheets[0];
      const [first, second] = sheet.placements;
      assert.equal(second.y_mm - first.y_mm - 720, toolDiameter_mm);
      for (const svg of [renderNestingSvg(sheet), renderNestingSvg(sheet, { layers: {} }),
        renderCombinedNestingSvg(plan, { layers: {} })]) {
        const rects = svg.match(/<rect class="nest-work-contour"[^>]+>/g);
        assert.equal(rects.length, 2);
        assert.ok(rects[0].includes(`x="${first.x_mm}" y="${first.y_mm}" width="${backPanelEnabled ? 575 : 580}" height="720"`));
      }
    }
  }
});
