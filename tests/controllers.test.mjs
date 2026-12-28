import assert from "node:assert/strict";
import test from "node:test";
import { createRenderController } from "../src/ui/controllers/render-controller.js";
import {
  bindCoreProjectFields,
  bindPlanningFields,
  syncProjectFieldElements
} from "../src/ui/controllers/project-fields-controller.js";
import { createElementGroup, createEventElement } from "./helpers/dom-harness.mjs";

function fields() {
  const result = Object.fromEntries([
    "moduleStyle", "modulePalette", "appearancePreview", "projectName", "companyName", "companyDescription", "materialThickness", "backPanelThickness", "backPanelInset",
    "backPanelEnabled", "drawerSlideSystem", "stripLength", "stripTrimEdge", "stripKerf", "nestingSheetWidth",
    "nestingSheetLength", "nestingToolDiameter", "nestingGroupSpacing", "nestingMarginTop", "nestingMarginRight", "nestingMarginBottom",
    "nestingMarginLeft", "nestingLayoutMode", "nestingAllowMixedDepths", "nestingRotateSmallParts", "nestingFilterAll", "downloadNestingSvg",
    "nestingGroupingMode", "nestingMaxGroupMembers", "nestingLayerExternal", "nestingLayerSeparation",
    "nestingLayerIndividual", "nestingLayerDrilling", "nestingLayerLabels", "nestingLayerSheet",
    "downloadNestingSvgNoLines", "stripLayoutMode", "cutStripLayoutMode"
  ].map((name) => [name, createEventElement()]));
  result.nestingFilters = createElementGroup([
    createEventElement({ dataset: { nestingFilter: "vertical" } }),
    createEventElement({ dataset: { nestingFilter: "horizontal" } })
  ]);
  result.detailGroupFilters = createElementGroup([
    createEventElement({ dataset: { detailGroupFilter: "vertical" } }),
    createEventElement({ dataset: { detailGroupFilter: "horizontal" } })
  ]);
  return result;
}

const helpers = {
  normalizeDrawerSlideSystem: (value) => value === "grass" ? "grass" : "dtc",
  normalizeStripLayoutMode: (value) => value || "grouped",
  resetModuleShelfGaps: (module) => ({ ...module, reset: true }),
  sanitizeDetailGroupEnabled: (value) => ({ vertical: value?.vertical !== false, horizontal: value?.horizontal !== false }),
  sanitizeLabelSettings: (value) => ({ companyName: value?.companyName || "", companyDescription: value?.companyDescription || "" }),
  setInputError: (element, message) => { element.error = message; }
};

function state() {
  return {
    projectName: "Проект", labelSettings: { companyName: "CM", companyDescription: "CNC" },
    materialThickness_mm: 16.5, backPanelThickness_mm: 5, backPanelInset_mm: 2, backPanelEnabled: true,
    drawerSlideSystem: "grass", modules: [{ drawers: [{ type: "medium" }, { type: "rear300" }] }],
    strip: { length_mm: 2440, trimEdge_mm: 10, kerf_mm: 4, layoutMode: "grouped" },
    nesting: { sheetWidth_mm: 1220, sheetLength_mm: 2440, toolDiameter_mm: 5, marginTop_mm: 30,
      marginRight_mm: 30, marginBottom_mm: 30, marginLeft_mm: 30, allowMixedDepths: true,
      depthTolerance_mm: 15, groupingMode: "auto", maxGroupMembers: 4,
      exportLayers: { externalContours: true, separationLines: true, individualContours: false, drilling: true, labels: false, sheetBoundary: true },
      filters: { vertical: true, horizontal: false } },
    detailGroupEnabled: { vertical: true, horizontal: false }
  };
}

test("render controller preserves save/sync/modules/calculated order", () => {
  const calls = [];
  const render = createRenderController({
    save: () => calls.push("save"), syncProjectFields: () => calls.push("sync"),
    renderModules: () => calls.push("modules"), refreshCalculatedViews: () => calls.push("calculated")
  });
  render();
  assert.deepEqual(calls, ["save", "sync", "modules", "calculated"]);
});

test("project field sync and event controllers keep state semantics", () => {
  const elements = fields();
  const project = state();
  const renders = [];
  syncProjectFieldElements(elements, project, helpers);
  assert.equal(elements.projectName.value, "Проект");
  assert.equal(elements.nestingRotateSmallParts.disabled, false);
  assert.equal(elements.nestingMaxGroupMembers.disabled, false);
  assert.equal(elements.nestingFilterAll.indeterminate, true);
  assert.equal(elements.detailGroupFilters.children[1].checked, false);

  bindCoreProjectFields({ elements, state: project, rerender: () => renders.push("core"), helpers });
  elements.projectName.value = "Новый";
  elements.projectName.dispatch("input");
  elements.materialThickness.value = "18";
  elements.materialThickness.dispatch("change");
  elements.drawerSlideSystem.value = "dtc";
  elements.drawerSlideSystem.dispatch("change");
  assert.equal(project.projectName, "Новый");
  assert.equal(project.materialThickness_mm, 18);
  assert.equal(project.modules[0].reset, true);
  assert.equal(project.modules[0].drawers[0].type, "low");
  assert.equal(project.modules[0].drawers[1].type, "rear300");

  let downloads = 0;
  let noLineDownloads = 0;
  bindPlanningFields({ elements, state: project, rerender: () => renders.push("planning"), helpers, onDownloadNesting: () => downloads++, onDownloadNestingNoLines: () => noLineDownloads++ });
  elements.nestingMarginTop.value = "5";
  elements.nestingMarginTop.dispatch("blur");
  elements.nestingFilters.children[1].checked = true;
  elements.nestingFilters.children[1].dispatch("change");
  elements.downloadNestingSvg.dispatch("click");
  elements.nestingGroupingMode.value = "pairs";
  elements.nestingGroupingMode.dispatch("change");
  elements.nestingLayerIndividual.checked = true;
  elements.nestingLayerIndividual.dispatch("change");
  elements.downloadNestingSvgNoLines.dispatch("click");
  // Минимум полей снят: 2×600 + рез не помещаются в лист 1220 при обязательных 30 мм,
  // и вторая колонка глубоких деталей терялась целиком. Теперь принимается введённое значение.
  assert.equal(project.nesting.marginTop_mm, 5);
  assert.equal(project.nesting.filters.horizontal, true);
  assert.equal(downloads, 1);
  assert.equal(noLineDownloads, 1);
  assert.equal(project.nesting.groupingMode, "pairs");
  assert.equal(project.nesting.exportLayers.individualContours, true);
  assert.ok(renders.length >= 5);
});

test("style and palette edits are project settings and keep module dimensions",()=>{
  const elements=fields(), project=state(), before=structuredClone(project.modules);
  syncProjectFieldElements(elements,project,helpers);
  assert.equal(elements.moduleStyle.value,"drawing");
  assert.equal(elements.modulePalette.value,"gray");
  assert.equal(elements.modulePalette.innerHTML,
    '<option value="gray">Серый</option><option value="graphite">Графит</option><option value="ivory">Слоновая кость</option>');
  for (const retired of ["auto", "mint", "sage", "blue"]) {
    project.moduleAppearance = { style: "drawing", palette: retired };
    syncProjectFieldElements(elements,project,helpers);
    assert.equal(elements.modulePalette.value,"gray");
  }
  bindCoreProjectFields({elements,state:project,helpers,rerender:()=>syncProjectFieldElements(elements,project,helpers)});
  elements.moduleStyle.value="matte";
  elements.moduleStyle.dispatch("change");
  elements.modulePalette.value="graphite";
  elements.modulePalette.dispatch("change");
  assert.deepEqual(project.moduleAppearance,{style:"matte",palette:"graphite"});
  assert.deepEqual(project.modules,before);
});
