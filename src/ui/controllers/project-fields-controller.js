import { moduleAppearance, palettes } from "../../renderers/module-appearance.js";
import { DEFAULTS, DRAWER_SLIDE_DTC } from "../../config.js";
import { clampNumber, round1 } from "../../utils.js";

function bindCommittedNumber(input, update) {
  const handler = (event) => update(event.currentTarget.value);
  input.addEventListener("change", handler);
  input.addEventListener("blur", handler);
}

export function syncProjectFieldElements(elements, state, helpers) {
  const labelSettings = helpers.sanitizeLabelSettings(state.labelSettings);
  const appearance = moduleAppearance(state.moduleAppearance);
  elements.moduleStyle.value = appearance.style;
  elements.modulePalette.innerHTML = palettes.map(([key,name]) => `<option value="${key}">${name}</option>`).join("");
  elements.modulePalette.value = appearance.palette;
  if (helpers.moduleThumbnail) {
    elements.appearancePreview.innerHTML = helpers.moduleThumbnail(state.modules[0] ||
      {id:"М1",type:"cabinet",width_mm:600,height_mm:720,depth_mm:580,shelves_count:2});
  }
  elements.projectName.value = state.projectName;
  elements.companyName.value = labelSettings.companyName;
  elements.companyDescription.value = labelSettings.companyDescription;
  elements.materialThickness.value = state.materialThickness_mm;
  elements.backPanelThickness.value = state.backPanelThickness_mm;
  elements.backPanelInset.value = state.backPanelInset_mm;
  elements.backPanelEnabled.checked = state.backPanelEnabled;
  elements.drawerSlideSystem.value = helpers.normalizeDrawerSlideSystem(state.drawerSlideSystem);
  if (elements.drawerPageSlideSystem) elements.drawerPageSlideSystem.value = helpers.normalizeDrawerSlideSystem(state.drawerSlideSystem);
  elements.stripLength.value = state.strip.length_mm;
  elements.stripTrimEdge.value = state.strip.trimEdge_mm;
  elements.stripKerf.value = state.strip.kerf_mm;
  elements.nestingSheetWidth.value = state.nesting.sheetWidth_mm;
  elements.nestingSheetLength.value = state.nesting.sheetLength_mm;
  elements.nestingToolDiameter.value = state.nesting.toolDiameter_mm;
  elements.nestingGroupSpacing.value = state.nesting.groupSpacing_mm;
  elements.nestingMarginTop.value = state.nesting.marginTop_mm;
  elements.nestingMarginRight.value = state.nesting.marginRight_mm;
  elements.nestingMarginBottom.value = state.nesting.marginBottom_mm;
  elements.nestingMarginLeft.value = state.nesting.marginLeft_mm;
  elements.nestingLayoutMode.value = state.nesting.layoutMode;
  const columnsLayout = state.nesting.layoutMode !== "free";
  elements.nestingAllowMixedDepths.checked = state.nesting.allowMixedDepths;
  // В свободной раскладке полос нет, поэтому «разные глубины» нечего смешивать;
  // поворот, наоборот, доступен всегда — там свободно кладётся каждая деталь.
  elements.nestingAllowMixedDepths.disabled = !columnsLayout;
  elements.nestingRotateSmallParts.checked = state.nesting.rotateSmallParts;
  elements.nestingRotateSmallParts.disabled = columnsLayout && !state.nesting.allowMixedDepths;
  elements.nestingGroupingMode.value = state.nesting.groupingMode;
  elements.nestingMaxGroupMembers.value = state.nesting.maxGroupMembers;
  elements.nestingMaxGroupMembers.disabled = state.nesting.groupingMode !== "auto";
  elements.nestingLayerExternal.checked = state.nesting.exportLayers.externalContours;
  elements.nestingLayerSeparation.checked = state.nesting.exportLayers.separationLines;
  elements.nestingLayerIndividual.checked = state.nesting.exportLayers.individualContours;
  elements.nestingLayerDrilling.checked = state.nesting.exportLayers.drilling;
  elements.nestingLayerLabels.checked = state.nesting.exportLayers.labels;
  elements.nestingLayerSheet.checked = state.nesting.exportLayers.sheetBoundary;

  const nestingFilters = Array.from(elements.nestingFilters.querySelectorAll("[data-nesting-filter]"));
  nestingFilters.forEach((checkbox) => {
    checkbox.checked = state.nesting.filters[checkbox.dataset.nestingFilter] !== false;
  });
  const enabledNestingFilters = nestingFilters.filter((checkbox) => checkbox.checked).length;
  elements.nestingFilterAll.checked = enabledNestingFilters === nestingFilters.length;
  elements.nestingFilterAll.indeterminate = enabledNestingFilters > 0 && enabledNestingFilters < nestingFilters.length;

  if (elements.stripLayoutMode) elements.stripLayoutMode.value = helpers.normalizeStripLayoutMode(state.strip.layoutMode);
  if (elements.cutStripLayoutMode) elements.cutStripLayoutMode.value = helpers.normalizeStripLayoutMode(state.strip.layoutMode);
  const stripFilterState = state.strip.filters || {};
  [elements.stripFilters, elements.cutStripFilters].filter(Boolean).forEach((container) => {
    const stripFilters = Array.from(container.querySelectorAll("[data-strip-filter]"));
    stripFilters.forEach((checkbox) => {
      checkbox.checked = stripFilterState[checkbox.dataset.stripFilter] !== false;
    });
    const enabledStripFilters = stripFilters.filter((checkbox) => checkbox.checked).length;
    const all = container.querySelector("[data-strip-filter-all]");
    if (all) {
      all.checked = enabledStripFilters === stripFilters.length;
      all.indeterminate = enabledStripFilters > 0 && enabledStripFilters < stripFilters.length;
    }
  });
  const detailGroups = helpers.sanitizeDetailGroupEnabled(state.detailGroupEnabled);
  elements.detailGroupFilters.querySelectorAll("[data-detail-group-filter]").forEach((checkbox) => {
    checkbox.checked = detailGroups[checkbox.dataset.detailGroupFilter];
  });

  helpers.setInputError(elements.materialThickness, state.materialThickness_mm <= 0 ? "Укажите толщину материала" : "");
  helpers.setInputError(elements.backPanelThickness, state.backPanelEnabled && state.backPanelThickness_mm <= 0 ? "Укажите толщину задней стенки" : "");
  helpers.setInputError(elements.backPanelInset, state.backPanelInset_mm < 0 ? "Значение не может быть отрицательным" : "");
  helpers.setInputError(elements.stripLength, state.strip.length_mm <= state.strip.trimEdge_mm * 2 ? "Торцовка превышает длину полосы" : "");
  helpers.setInputError(elements.nestingSheetWidth, state.nesting.sheetWidth_mm <= state.nesting.marginLeft_mm + state.nesting.marginRight_mm ? "Боковые отступы превышают ширину листа" : "");
  helpers.setInputError(elements.nestingSheetLength, state.nesting.sheetLength_mm <= state.nesting.marginTop_mm + state.nesting.marginBottom_mm ? "Верхний и нижний отступы превышают длину листа" : "");
  helpers.setInputError(elements.nestingToolDiameter, state.nesting.toolDiameter_mm <= 0 ? "Укажите диаметр инструмента" : "");
}

export function bindCoreProjectFields({ elements, state, rerender, helpers }) {
  for (const field of [elements.moduleStyle,elements.modulePalette]) {
    field.addEventListener("change", () => {
      state.moduleAppearance = moduleAppearance({style:elements.moduleStyle.value,palette:elements.modulePalette.value});
      rerender();
    });
  }
  elements.projectName.addEventListener("input", (event) => {
    state.projectName = event.currentTarget.value || DEFAULTS.projectName;
    rerender();
  });
  elements.companyName.addEventListener("input", (event) => {
    state.labelSettings = helpers.sanitizeLabelSettings({ ...state.labelSettings, companyName: event.currentTarget.value });
    rerender();
  });
  elements.companyDescription.addEventListener("input", (event) => {
    state.labelSettings = helpers.sanitizeLabelSettings({ ...state.labelSettings, companyDescription: event.currentTarget.value });
    rerender();
  });
  bindCommittedNumber(elements.materialThickness, (value) => {
    state.materialThickness_mm = clampNumber(value, 0);
    state.modules = state.modules.map((module) => helpers.resetModuleShelfGaps(module));
    rerender();
  });
  bindCommittedNumber(elements.backPanelThickness, (value) => {
    state.backPanelThickness_mm = clampNumber(value, 0);
    rerender();
  });
  bindCommittedNumber(elements.backPanelInset, (value) => {
    state.backPanelInset_mm = round1(Math.max(0, clampNumber(value, DEFAULTS.backPanelInset_mm)));
    rerender();
  });
  elements.backPanelEnabled.addEventListener("change", (event) => {
    state.backPanelEnabled = event.currentTarget.checked;
    rerender();
  });
  const updateDrawerSlideSystem = (event) => {
    state.drawerSlideSystem = helpers.normalizeDrawerSlideSystem(event.currentTarget.value);
    const isCustom = String(state.drawerSlideSystem).startsWith("custom:");
    const baseSystem = helpers.drawerSlideBaseSystem?.(state.drawerSlideSystem)
      ?? helpers.normalizeDrawerSlideSystem(state.drawerSlideSystem);
    if ((!isCustom && baseSystem === DRAWER_SLIDE_DTC) || (isCustom && helpers.supportsMediumDrawer?.(state.drawerSlideSystem) === false)) {
      state.modules.forEach((module) => module.drawers?.forEach((drawer) => {
        if (drawer.type === "medium") drawer.type = "low";
      }));
    }
    rerender();
  };
  elements.drawerSlideSystem.addEventListener("change", updateDrawerSlideSystem);
  elements.drawerPageSlideSystem?.addEventListener("change", updateDrawerSlideSystem);
}

export function bindPlanningFields({ elements, state, rerender, helpers, onDownloadNesting, onDownloadNestingNoLines, onDownloadSheetParts }) {
  bindCommittedNumber(elements.stripLength, (value) => {
    state.strip.length_mm = clampNumber(value, 1);
    rerender();
  });
  bindCommittedNumber(elements.stripTrimEdge, (value) => {
    state.strip.trimEdge_mm = clampNumber(value, 0);
    rerender();
  });
  bindCommittedNumber(elements.stripKerf, (value) => {
    state.strip.kerf_mm = clampNumber(value, 0);
    rerender();
  });
  bindCommittedNumber(elements.nestingSheetWidth, (value) => {
    state.nesting.sheetWidth_mm = round1(Math.max(1, clampNumber(value, DEFAULTS.nesting.sheetWidth_mm)));
    rerender();
  });
  bindCommittedNumber(elements.nestingSheetLength, (value) => {
    state.nesting.sheetLength_mm = round1(Math.max(1, clampNumber(value, DEFAULTS.nesting.sheetLength_mm)));
    rerender();
  });
  bindCommittedNumber(elements.nestingToolDiameter, (value) => {
    const followTool = state.nesting.groupSpacing_mm === state.nesting.toolDiameter_mm;
    state.nesting.toolDiameter_mm = round1(Math.max(0.1, clampNumber(value, DEFAULTS.nesting.toolDiameter_mm)));
    if (followTool) state.nesting.groupSpacing_mm = state.nesting.toolDiameter_mm;
    rerender();
  });
  bindCommittedNumber(elements.nestingGroupSpacing, (value) => {
    state.nesting.groupSpacing_mm = round1(Math.max(0, clampNumber(value, state.nesting.toolDiameter_mm)));
    rerender();
  });
  for (const [input, key] of [
    [elements.nestingMarginTop, "marginTop_mm"], [elements.nestingMarginRight, "marginRight_mm"],
    [elements.nestingMarginBottom, "marginBottom_mm"], [elements.nestingMarginLeft, "marginLeft_mm"]
  ]) {
    bindCommittedNumber(input, (value) => {
      state.nesting[key] = round1(Math.max(0, clampNumber(value, DEFAULTS.nesting[key])));
      rerender();
    });
  }
  elements.nestingLayoutMode.addEventListener("change", (event) => {
    state.nesting.layoutMode = event.currentTarget.value === "free" ? "free" : "columns";
    rerender();
  });
  elements.nestingAllowMixedDepths.addEventListener("change", (event) => {
    state.nesting.allowMixedDepths = event.currentTarget.checked;
    rerender();
  });
  elements.nestingRotateSmallParts.addEventListener("change", (event) => {
    state.nesting.rotateSmallParts = event.currentTarget.checked;
    rerender();
  });
  elements.nestingGroupingMode.addEventListener("change", (event) => {
    state.nesting.groupingMode = ["off", "pairs", "auto"].includes(event.currentTarget.value) ? event.currentTarget.value : "off";
    rerender();
  });
  bindCommittedNumber(elements.nestingMaxGroupMembers, (value) => {
    state.nesting.maxGroupMembers = Math.max(2, Math.min(12, Math.round(clampNumber(value, DEFAULTS.nesting.maxGroupMembers))));
    rerender();
  });
  for (const [input, key] of [
    [elements.nestingLayerExternal, "externalContours"], [elements.nestingLayerSeparation, "separationLines"],
    [elements.nestingLayerIndividual, "individualContours"], [elements.nestingLayerDrilling, "drilling"],
    [elements.nestingLayerLabels, "labels"], [elements.nestingLayerSheet, "sheetBoundary"]
  ]) {
    input.addEventListener("change", (event) => {
      state.nesting.exportLayers[key] = event.currentTarget.checked;
      rerender();
    });
  }
  elements.nestingFilters.querySelectorAll("[data-nesting-filter]").forEach((checkbox) => {
    checkbox.addEventListener("change", (event) => {
      state.nesting.filters[event.currentTarget.dataset.nestingFilter] = event.currentTarget.checked;
      rerender();
    });
  });
  elements.nestingFilterAll.addEventListener("change", (event) => {
    Object.keys(state.nesting.filters).forEach((key) => { state.nesting.filters[key] = event.currentTarget.checked; });
    rerender();
  });
  elements.downloadNestingSvg.addEventListener("click", onDownloadNesting);
  elements.downloadNestingSvgNoLines.addEventListener("click", onDownloadNestingNoLines);
  elements.downloadSheetPartsSvg?.addEventListener("click", () => onDownloadSheetParts?.());
  const updateStripLayoutMode = (event) => {
    state.strip.layoutMode = helpers.normalizeStripLayoutMode(event.currentTarget.value);
    rerender();
  };
  elements.stripLayoutMode?.addEventListener("change", updateStripLayoutMode);
  elements.cutStripLayoutMode?.addEventListener("change", updateStripLayoutMode);
}
