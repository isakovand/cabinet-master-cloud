import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { renderCanvasModel } from "../src/platform/canvas-renderer.js";
import { renderModuleSvg } from "../src/renderers/module-svg.js";
import {
  buildLabelCanvasModel,
  buildLabelPdfPages,
  buildNestingLabelCanvasModel,
  buildNestingPartLabelPages
} from "../src/renderers/labels.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/extended-project.json", import.meta.url), "utf8"));
const golden = JSON.parse(await readFile(new URL("./golden/renderers.json", import.meta.url), "utf8"));
const gaps = [100, 200, 414];
const hash = (value) => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");
const plan = { sheets: [{ sheetNo: 2, placements: [
  { column: 1, x_mm: 600, y_mm: 100, moduleId: "m1", moduleCopyCount: 2, moduleCopyIndex: 2,
    partName: "Полка", partGroup: "horizontal", detailId: "auto:m1:Полка", height_mm: 500, width_mm: 575 },
  { column: 0, x_mm: 30, y_mm: 30, moduleId: "sink", partName: "Боковина", partGroup: "vertical",
    detailId: "auto:sink:Боковина", height_mm: 780, width_mm: 575 }
] }] };

test("module SVG and label view models match characterization goldens", () => {
  const svg = fixture.modules.map((module) => renderModuleSvg(module, {
    materialThicknessMm: fixture.materialThickness_mm,
    workingShelfGaps: module.id === "m1" ? gaps : []
  })).join("\n");
  const pages = buildLabelPdfPages(fixture.modules, {
    format: "100x100", projectName: fixture.projectName, companyName: "CM", companyDescription: "CNC"
  }, {
    materialThicknessMm: fixture.materialThickness_mm,
    getWorkingShelfGaps: (module) => module.id === "m1" ? gaps : []
  });
  const models = pages.map(buildLabelCanvasModel);
  const nestingPages = buildNestingPartLabelPages(plan, fixture.projectName);
  const nestingModels = nestingPages.map(buildNestingLabelCanvasModel);
  assert.deepEqual({
    moduleSvgSha256: hash(svg), labelPagesSha256: hash(pages), labelModelsSha256: hash(models),
    nestingPagesSha256: hash(nestingPages), nestingModelsSha256: hash(nestingModels)
  }, golden);
  assert.deepEqual(nestingPages.map(({ moduleName, category, columnNo }) => [moduleName, category, columnNo]), [
    ["sink", "V", 1], ["m1-2", "S", 2]
  ]);
});

test("canvas adapter executes the portable command contract", () => {
  const operations = [];
  const context = new Proxy({
    measureText: (value) => ({ width: String(value).length * 2 }),
    scale: (...args) => operations.push(["scale", ...args]),
    fillRect: (...args) => operations.push(["fillRect", ...args]),
    strokeRect: (...args) => operations.push(["strokeRect", ...args]),
    save: () => operations.push(["save"]), beginPath: () => operations.push(["beginPath"]),
    rect: (...args) => operations.push(["rect", ...args]), clip: () => operations.push(["clip"]),
    fillText: (...args) => operations.push(["fillText", ...args]), restore: () => operations.push(["restore"])
  }, { set(target, property, value) { target[property] = value; operations.push(["set", property, value]); return true; } });
  const canvas = { getContext: (type) => type === "2d" ? context : null };
  const model = buildNestingLabelCanvasModel({ category: "V", projectName: "P", moduleName: "m1", dimensions: "780*575" });
  const result = renderCanvasModel(model, (width, height) => {
    canvas.width = width;
    canvas.height = height;
    return canvas;
  });
  assert.equal(result, canvas);
  assert.deepEqual([canvas.width, canvas.height], [700, 420]);
  assert.deepEqual(operations[0], ["scale", 14, 14]);
  assert.equal(operations.filter(([name]) => name === "fillText").length, 4);
  assert.ok(operations.some(([name, x, y, width, height]) => name === "strokeRect" && x === 5.2 && y === 9.1 && width === 11.5 && height === 11.5));
});

test("labels preserve entered names and use English for missing nesting project names", () => {
  for (const name of [undefined, "", "  "]) {
    const pages = buildNestingPartLabelPages(plan, name);
    assert.ok(pages.every(page => page.projectName === "Untitled"));
  }
  const customName = "Шкаф 42";
  assert.ok(buildNestingPartLabelPages(plan, customName).every(page => page.projectName === customName));
  for (const format of ["100x100", "50x30"]) {
    const [page] = buildLabelPdfPages(fixture.modules, {
      format, projectName: customName, companyName: "Мастер", companyDescription: "CNC"
    });
    const values = buildLabelCanvasModel(page).commands.filter(c => c.type === "text").map(c => c.value);
    assert.ok(values.includes(customName));
    assert.ok(values.includes("Мастер"));
    assert.ok(values.every(value => !/[А-Яа-яЁё]/.test(value) || ["Мастер", customName].includes(value)));
  }
});


test("printed module labels have no outside border in either format", () => {
  for (const format of ["100x100", "50x30"]) {
    const pages = buildLabelPdfPages(fixture.modules, {
      format, projectName: "P", companyName: "CM", companyDescription: "CNC"
    });
    for (const page of pages) {
      const model = buildLabelCanvasModel(page);
      assert.deepEqual(model.commands[0], {
        type: "fill", color: "white", x: 0, y: 0, width: model.widthMm, height: model.heightMm
      });
      assert.ok(!model.commands.some(c => c.type === "stroke" && c.width > model.widthMm - 1 && c.height > model.heightMm - 1));
      assert.ok(model.commands.some(c => c.type === "text" && c.value === page.moduleName));
    }
  }
});
