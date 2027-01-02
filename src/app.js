import { bindMobileInputVisibility } from "./ui/mobile-input.js";
import { bindNumericInputs } from "./ui/numeric-input.js";
import { bindFloatingAddButton, bindKeyboardShortcuts } from "./ui/workspace-comfort.js";
import { createVisualHistory } from "./domain/visual-history.js";
import {
  copySectionShelves, copySectionWidths, defaultDrawerSection, drawerSectionIndex, drawerSectionProblem, drawerSpace, hasSectionDrilling, moduleSections, setSectionWidth, countSectionShelves, drillingFaces, equalizeSectionShelves, hasSectionShelves, MAX_SECTION_SHELVES,
  moveSectionShelf, sectionLayout, sectionShelfProblems, setSectionShelfCount, setSectionShelfMode, splitCommonShelves
} from "./domain/section-shelves.js";
import { renderSectionShelvesFeature } from "./ui/features/section-shelves.js";
import { moveVisualShelf, insertVisualShelf, visualShelfOpenings } from "./domain/visual-shelves.js";
import { renderVisualHistory } from "./ui/features/visual-history.js";
import { openVisualCreate } from "./ui/features/visual-create.js";
import { openModuleMaterial } from "./ui/features/module-material.js";
import { renderVisualWorkspace, standaloneVisualGroup, openVisualDimension } from "./ui/features/visual-workspace.js";
import { selectWorkspaceModule } from "./domain/workspace-selection.js";
import { hasOpenBottom, hasBottomPanel, moduleInteriorHeight, correctPadModule, setModuleBottomPanel, standaloneBaseMode, setStandaloneBase, moduleSupportHeight, moduleThickness, moduleMaterial, copyModuleMaterial, isFrontMaterial } from "./domain/cabinet-base.js";
import { collectCombinas, combinaFromModule, renameCombina, planModuleDeletion, modulesFromCombina, sanitizeCombinaMeta, sanitizeCombinaVoids, combinaOuterDimensions, combinaDepth, draftFromCombina, distributeCombinaWidths, setCombinaColumnHeight, combinaColumnHeight, setCombinaRowOption, combinaFloorModuleBase, combinaBaseOptions } from "./domain/combina.js";
import { sanitizeModuleFront } from "./domain/combina-front-settings.js";
import { combinaFrontNotes, combinaFrontParts, combinaFrontProblems, combinaHinges, isManagedFront, planCombinaFronts, summarizeFrontParts, syncCombinaFronts } from "./domain/combina-fronts.js";
import { blocksFromCombina, blockSlotHeight, modulesFromBlocks } from "./domain/combina-blocks.js";
import { resizeBlock, resizeLayoutHeight, resizeLayoutWidth } from "./domain/block-layout.js";
import { buildCombinaPicture } from "./exports/combina-picture.js";
import { openCombinaPicture } from "./ui/features/combina-picture-dialog.js";
import { openCombinaBlocks } from "./ui/features/combina-blocks-editor.js";
import { openCombinaFrontsWizard, renderFrontPartsTable } from "./ui/features/combina-fronts-wizard.js";
import { renderFrontsPanel } from "./ui/features/fronts-panel.js";
import { renderFrontsPage } from "./ui/features/fronts-page.js";
import { openCombinaTrim } from "./ui/features/combina-trim-dialog.js";
import { openCoverSheet } from "./ui/features/cover-sheet-dialog.js";
import { openFrontsSheet } from "./ui/features/fronts-sheet-dialog.js";
import { renderCombinaFrontsSvg } from "./renderers/combina-fronts-svg.js";
import { renderCombinaSideSvg } from "./renderers/combina-side-svg.js";
import { renderCombinaIsometric } from "./renderers/combina-isometric.js";
import { renderCombinaSvg } from "./renderers/combina-svg.js";
import { openCombinaEditor, renderCombinaOverviews } from "./ui/features/combina-editor.js";
import { GRASS_40_PATTERN, guidePatternMode, parseGuideHoleOverride } from "./domain/slide-hole-patterns.js";
import { drawerGuideSlots } from "./domain/drawer-guides.js";
import {
  applyDrawerSet, changeLinkedFacadeHeight, changeLinkedGaps, linkedGapScopes, describeDrawerSet, drawerSectionProblems, drillingExportProblems, releaseMovedDrawers,
  relinkDrawerSet, removeLinkedDrawer, setDrawerFacadeLink
} from "./domain/drawer-sets.js";
import { openDrawerSetWizard } from "./ui/features/drawer-set-wizard.js";
import { moduleAppearance } from "./renderers/module-appearance.js";
import { copyFacades, copyOpeningFacades, facadeAxisRule, facadeTemplates, planOpeningFacades } from "./domain/facades.js";
import { renderFacadeEditor } from "./ui/features/facade-editor.js";
import {
  STORAGE_KEY, STORAGE_BACKUP_KEY, PROJECT_FILE_TYPE, PROJECT_FILE_VERSION,
  STRIP_LAYOUT_MODE_EFFICIENT, STRIP_LAYOUT_MODE_GROUPED, STRIP_LAYOUT_MODE_STRICT,
  DEFAULTS, DETAIL_GROUP_VERTICAL, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_OTHER, DETAIL_GROUP_DRAWER,
  MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION,
  MODULE_TYPE_CHEBURASHKA, MODULE_TYPE_LABELS,
  CHEBURASHKA_DIRECTION_LEFT, CHEBURASHKA_DIRECTION_RIGHT, DEFAULT_CHEBURASHKA_EAR_MM,
  DRAWER_SLIDE_BLUM_TANDEM, DRAWER_SLIDE_DTC, DRAWER_SLIDE_GRASS, DRAWER_TYPE_BLUM_TANDEM, DRAWER_TYPE_REAR_300, DEFAULT_SHELF_HOLE_EDGE_MM,
  SHELF_HOLE_VERTICAL_OFFSET_MM, SHELF_HOLE_DIAMETER_MM, DEFAULT_MODULE_DIMENSIONS_MM
} from "./config.js";
import {
  clampNumber, round1, displayMaterial, bindTap, bindStandaloneSteppers,
  positiveOrFallback, nonNegativeInteger, positiveInteger
} from "./utils.js";
import { calculateDrawerParts as calculateDrawerPartsDomain } from "./domain/details.js";
import { backDepthAllowance, copyFacadeLink, moduleHasBack, countDrawers, defaultDrawerSlideLength, drawerQuantity } from "./domain/project.js";
import { backSheet } from "./domain/back-cut.js";
import { renderBackCut } from "./ui/features/back-cut.js";
import { calculateExtendedDetails } from "./domain/extended-details.js";
import { buildCutNotes } from "./exports/cut-notes.js";
import { calculateShelfDrilling, sanitizeGuideHoleOffsets, removeShelfKeepingPositions, calculateShelfGaps, hangerOpeningIndices, setHangerOpenings, canFitHanger } from "./domain/drilling.js";
import { sanitizeStripManualLayout } from "./domain/strip-mixer.js";
import { planNesting } from "./domain/nesting.js";
import { planSheetNesting } from "./domain/sheet-nesting.js";
import { sanitizeNestingSettings } from "./domain/nesting-settings.js";
import { createProjectDocument, readProjectDocument, parseProjectImportText, readProjectImportFile } from "./data/project-document.js";
import { createProjectStore } from "./data/project-store.js";
import { importIntoEditor } from "./data/editor-import.js";
import { collectElements as collectUiElements, missingRequiredElements } from "./ui/elements.js";
import { onDocumentReady } from "./ui/bootstrap.js";
import { escapeHtml } from "./ui/html.js";
import {
  buildProjectSummaryViewModel,
  buildStripComparisonViewModel,
  buildStripSummaryViewModel,
  buildWarningsViewModel
} from "./ui/view-models/project-overview.js";
import {
  renderProjectSummary as renderProjectSummaryFeature,
  renderStripComparison as renderStripComparisonFeature,
  renderStripSummary as renderStripSummaryFeature,
  renderWarnings as renderWarningsFeature
} from "./ui/features/project-overview.js";
import {
  buildNestingViewModel,
  getNestingPieceFilterKey,
  renderNestingFeature
} from "./ui/features/nesting.js";
import { buildDetailsTableViewModel } from "./ui/view-models/details-table.js";
import { renderDetailsTable } from "./ui/features/details-table.js";
import {
  buildCutPageViewModel,
  buildStripMapsViewModel,
  renderCutPageFeature,
  renderStripMapsFeature,
  setStripInactive as setStripInactiveView,
  toggleCutInactive as toggleCutInactiveView
} from "./ui/features/strip-maps.js";
import { createPreviewLightbox } from "./ui/features/preview-lightbox.js";
import { buildDrawerWorkspaceViewModel, drawerNoun, renderDrawerWorkspaceFeature } from "./ui/features/drawer-workspace.js";
import { buildShelfWorkspaceViewModel, renderShelfWorkspaceFeature } from "./ui/features/shelf-workspace.js";
import { createRenderController } from "./ui/controllers/render-controller.js";
import { bindModuleCreationController } from "./ui/controllers/module-creation-controller.js";
import { bindWorkspaceNavigationController } from "./ui/controllers/workspace-navigation-controller.js";
import { createStripMixerController } from "./ui/controllers/strip-mixer-controller.js";
import { bindCustomDetailController } from "./ui/controllers/custom-detail-controller.js";
import {
  bindCoreProjectFields,
  bindPlanningFields,
  syncProjectFieldElements
} from "./ui/controllers/project-fields-controller.js";
import {
  bindModuleCardFeature,
  buildModuleCardTitle,
  buildDrawerEditorViewModel,
  createModuleCardFeature,
  renderDrawerEditorFeature,
  renderGuideEditorFeature,
  renderShelfEditorFeature,
  updateModuleCardFeature
} from "./ui/features/module-editors.js";
import { createBrowserIo } from "./platform/browser-io.js";
import { renderCanvasModel } from "./platform/canvas-renderer.js";
import { moduleGeometry, renderModuleIsometric } from "./renderers/module-isometric.js";
import {
  PDF_MM_TO_PT,
  buildLabelCanvasModel,
  buildLabelPdfPages as buildLabelPages,
  buildNestingLabelCanvasModel,
  buildNestingPartLabelPages as buildNestingLabelPages,
  getLabelFormatConfig
} from "./renderers/labels.js";
import { buildDrillingFaceSvg, buildShelfSideSvg } from "./exports/shelf-side-svg.js";
import { renderNestingDxf } from "./exports/nesting-dxf.js";
import { renderCombinedNestingSvg, renderNestingSvg, withoutNestingCutLines } from "./exports/nesting-svg.js";
import { renderSheetPartsSvg } from "./exports/sheet-parts-svg.js";
import { encodeJpegPagesPdf } from "./exports/pdf-encoder.js";
import { renderProjectDrillingPages } from "./exports/project-drilling-pages.js";
import { renderProjectPdfHtml, renderProjectModulePdfPage, renderSectionShelvesPdfPage } from "./exports/project-pdf-html.js";

function normalizeStripLayoutMode(value) {
  return [STRIP_LAYOUT_MODE_EFFICIENT, STRIP_LAYOUT_MODE_GROUPED, STRIP_LAYOUT_MODE_STRICT].includes(value)
    ? value
    : STRIP_LAYOUT_MODE_GROUPED;
}

function normalizeActivePage(value) {
  return ["main", "visual", "fronts", "drawers", "shelves", "cut", "backs", "nesting", "mixer"].includes(value) ? value : "main";
}

function sanitizeStripSettings(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const filters = source.filters && typeof source.filters === "object" ? source.filters : {};
  return {
    length_mm: round1(positiveOrFallback(source.length_mm, DEFAULTS.strip.length_mm)),
    trimEdge_mm: round1(Math.max(0, clampNumber(source.trimEdge_mm, DEFAULTS.strip.trimEdge_mm))),
    kerf_mm: round1(Math.max(0, clampNumber(source.kerf_mm, DEFAULTS.strip.kerf_mm))),
    layoutMode: normalizeStripLayoutMode(source.layoutMode),
    filters: {
      vertical: filters.vertical !== false,
      horizontal: filters.horizontal !== false,
      custom: filters.custom !== false,
      shelves: filters.shelves !== false,
      partitions: filters.partitions !== false,
      drawerBottoms: filters.drawerBottoms == null ? filters.drawers !== false : filters.drawerBottoms !== false,
      drawerRears: filters.drawerRears == null ? filters.drawers !== false : filters.drawerRears !== false
    }
  };
}

function sanitizeBooleanMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, checked]) => Boolean(checked))
      .map(([key, checked]) => [String(key), Boolean(checked)])
  );
}

function sanitizeDetailOverrides(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).map(([id, override]) => [
      String(id),
      {
        width_mm: round1(Math.max(0.1, clampNumber(override?.width_mm, 0.1))),
        height_mm: round1(Math.max(0.1, clampNumber(override?.height_mm, 0.1))),
        qty: positiveInteger(override?.qty, 1)
      }
    ])
  );
}

function sanitizeCutChecklist(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { strips: {}, cuts: {} };
  }

  return {
    strips: sanitizeBooleanMap(value.strips),
    cuts: value.cuts ? sanitizeBooleanMap(value.cuts) : sanitizeBooleanMap(value)
  };
}

function sanitizeLabelSettings(value) {
  const companyName = value?.companyName == null ? DEFAULTS.label.companyName : String(value.companyName).trim();
  const companyDescription =
    value?.companyDescription == null
      ? DEFAULTS.label.companyDescription
      : String(value.companyDescription).trim();

  return {
    companyName,
    companyDescription,
    format: value?.format === "50x30" ? "50x30" : "100x100"
  };
}

function normalizePartGroup(value, fallback = DETAIL_GROUP_OTHER) {
  return [DETAIL_GROUP_VERTICAL, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER].includes(value)
    ? value
    : fallback;
}

function isGeneratedBackPanel(item) {
  return item?.source === "generated" && item?.partName === "Задняя стенка";
}

function normalizeModuleType(value) {
  if (value === "shelf_module" || value == null || value === "") {
    return MODULE_TYPE_CABINET;
  }
  return Object.prototype.hasOwnProperty.call(MODULE_TYPE_LABELS, value) ? value : MODULE_TYPE_CABINET;
}

function getModuleTypeLabel(type) {
  return MODULE_TYPE_LABELS[normalizeModuleType(type)] || MODULE_TYPE_LABELS[MODULE_TYPE_CABINET];
}

function normalizeCheburashkaDirection(value) {
  return value === CHEBURASHKA_DIRECTION_LEFT ? CHEBURASHKA_DIRECTION_LEFT : CHEBURASHKA_DIRECTION_RIGHT;
}

function moduleSupportsInterior(module) {
  const type = typeof module === "string" ? module : module?.type;
  return normalizeModuleType(type) === MODULE_TYPE_CABINET;
}

function moduleSupportsShelves(module) {
  const type = normalizeModuleType(typeof module === "string" ? module : module?.type);
  return [MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION, MODULE_TYPE_CHEBURASHKA].includes(type);
}

function moduleSupportsDrawers(module) {
  const type = normalizeModuleType(typeof module === "string" ? module : module?.type);
  return [MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(type);
}

function createCustomDetailId() {
  return `custom:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeShelfGuide(value, index = 0) {
  const holePositions = parseGuideHoleOverride(value?.holePositions_mm);
  return {
    ...(holePositions?.length ? { holePositions_mm: holePositions } : {}),
    id: String(value?.id || `guide-${index + 1}`),
    edge: value?.edge === "bottom" ? "bottom" : "top",
    axisOffset_mm: round1(Math.max(0, clampNumber(value?.axisOffset_mm, 100))),
    order: positiveInteger(value?.order, index + 1)
  };
}

function nextShelfGuideOrder(guides) {
  return guides.reduce((max, guide) => Math.max(max, positiveInteger(guide?.order, 0)), 0) + 1;
}

function createShelfGuide(index = 0, slideSystem = DEFAULTS.drawerSlideSystem, order = index + 1) {
  const firstOffset = drawerSlideFirstGuideOffset(slideSystem);
  return sanitizeShelfGuide({
    id: `guide-${Date.now().toString(36)}-${index + 1}`,
    edge: "bottom",
    axisOffset_mm: firstOffset + index * 100,
    order
  }, index);
}

function normalizeDrawerSlideSystem(value) {
  if (typeof value === "string" && value.startsWith("custom:") && findCustomDrawerSlideOption(value)) {
    return value;
  }
  if (value === DRAWER_SLIDE_GRASS || value === DRAWER_SLIDE_BLUM_TANDEM) return value;
  return DRAWER_SLIDE_DTC;
}

function findCustomDrawerSlideOption(value) {
  if (typeof document === "undefined") return null;
  const select = document.querySelector("#drawer-slide-system");
  if (!select) return null;
  return Array.from(select.options).find((option) =>
    option.value === value && [DRAWER_SLIDE_DTC, DRAWER_SLIDE_GRASS].includes(option.dataset.drawerSlideBase)
  ) || null;
}

function drawerSlideBaseSystem(value) {
  const custom = findCustomDrawerSlideOption(value);
  if (custom) return custom.dataset.drawerSlideBase;
  return normalizeDrawerSlideSystem(value) === DRAWER_SLIDE_GRASS ? DRAWER_SLIDE_GRASS : DRAWER_SLIDE_DTC;
}

function drawerSlideFirstGuideOffset(value) {
  const customOffset = Number(findCustomDrawerSlideOption(value)?.dataset.firstGuideOffsetMm);
  if (Number.isFinite(customOffset) && customOffset >= 0) return customOffset;
  return facadeAxisRule(drawerSlideBaseSystem(value)).first;
}

function drawerSlideCalculationSettings(value) {
  const custom = findCustomDrawerSlideOption(value);
  if (!custom) return null;
  return {
    builtin: custom.dataset.builtin,
    firstGuideOffsetMm: Number(custom.dataset.firstGuideOffsetMm),
    nextGuideOffsetMm: Number(custom.dataset.nextGuideOffsetMm),
    floorOffsetMm: Number(custom.dataset.floorOffsetMm),
    lowSideMm: Number(custom.dataset.lowSideMm),
    mediumSideMm: Number(custom.dataset.mediumSideMm),
    highSideMm: Number(custom.dataset.highSideMm),
    bottomWidthReductionMm: Number(custom.dataset.bottomWidthReductionMm),
    bottomDepthReductionMm: Number(custom.dataset.bottomDepthReductionMm),
    rearWidthReductionMm: Number(custom.dataset.rearWidthReductionMm),
    lowRearHeightMm: Number(custom.dataset.lowRearHeightMm),
    mediumRearHeightMm: Number(custom.dataset.mediumRearHeightMm),
    highRearHeightMm: Number(custom.dataset.highRearHeightMm)
  };
}

function drawerSlideLabel(value) {
  const custom = findCustomDrawerSlideOption(value);
  if (custom) return custom.textContent?.trim() || "Пользовательский тип";
  if (normalizeDrawerSlideSystem(value) === DRAWER_SLIDE_BLUM_TANDEM) return "Blum Tandem";
  return drawerSlideBaseSystem(value) === DRAWER_SLIDE_GRASS ? "Grass" : "DTC";
}

function supportsMediumDrawer(system) {
  const custom = findCustomDrawerSlideOption(system);
  return custom ? custom.dataset.hasMedium !== "false" : drawerSlideBaseSystem(system) === DRAWER_SLIDE_GRASS;
}

function sanitizeDrawerType(value, slideSystem = DEFAULTS.drawerSlideSystem) {
  const allowed = supportsMediumDrawer(slideSystem)
    ? ["low", "medium", "high", DRAWER_TYPE_REAR_300, DRAWER_TYPE_BLUM_TANDEM]
    : ["low", "high", DRAWER_TYPE_REAR_300, DRAWER_TYPE_BLUM_TANDEM];
  return allowed.includes(value) ? value : "low";
}

function sanitizeDrawer(value, index = 0, slideSystem = DEFAULTS.drawerSlideSystem) {
  return {
    id: String(value?.id || `drawer-${index + 1}`),
    ...(Number.isFinite(value?.rearHeight_mm) && value.rearHeight_mm > 0 ? {rearHeight_mm:round1(value.rearHeight_mm)} : {}),
    depth_mm: round1(Math.max(1, clampNumber(value?.depth_mm ?? value?.depth, 550))),
    height_mm: round1(Math.max(1, clampNumber(value?.height_mm, 150))),
    type: sanitizeDrawerType(value?.type, slideSystem),
    qty: drawerQuantity(value),
    order: positiveInteger(value?.order, index + 1),
    ...copyFacadeLink(value?.facadeLink)
  };
}

function nextDrawerOrder(drawers) {
  return drawers.reduce((max, drawer) => Math.max(max, positiveInteger(drawer?.order, 0)), 0) + 1;
}

function sanitizeModule(module, index) {
  module=correctPadModule(module);
  const type = normalizeModuleType(module?.type);
  const interiorEnabled = moduleSupportsInterior(type);
  const shelvesEnabled = moduleSupportsShelves(type);
  const shelvesCount = shelvesEnabled ? nonNegativeInteger(module?.shelves_count, index === 0 ? 2 : 1) : 0;
  const fallbackGapCount = shelvesCount + 1;
  const rawGaps = Array.isArray(module?.shelfGaps_mm) ? module.shelfGaps_mm : [];
  const rawGapLocks = Array.isArray(module?.shelfGapLocks) ? module.shelfGapLocks : [];
  const rawHoleModes = Array.isArray(module?.shelfHoleModes) ? module.shelfHoleModes : [];
  const validGaps =
    rawGaps.length === fallbackGapCount
      ? rawGaps.map((gap) => round1(Math.max(0, clampNumber(gap, 0))))
      : [];
  const validGapLocks =
    rawGapLocks.length === fallbackGapCount ? rawGapLocks.map((value) => Boolean(value)) : [];
  const validHoleModes = Array.from({ length: shelvesCount }, (_, shelfIndex) =>
    rawHoleModes[shelfIndex] === 1 ? 1 : 3
  );
  const drawers = moduleSupportsDrawers(type) && Array.isArray(module?.drawers)
    ? module.drawers.map((drawer, drawerIndex) => sanitizeDrawer(drawer, drawerIndex, DRAWER_SLIDE_GRASS))
    : [];
  const guideHoleOffsets = sanitizeGuideHoleOffsets(
    module?.shelfGuideHoleOffsets_mm ?? module?.shelfGuides?.[0]?.holeOffsets_mm
  );

  return {
    id: String(module?.id || `m${index + 1}`),
    type,
    ...(sanitizeCombinaMeta(module?.combina) ? { combina: sanitizeCombinaMeta(module.combina) } : {}),
    ...(module?.combina && sanitizeModuleFront(module?.front) ? { front: sanitizeModuleFront(module.front) } : {}),
    width_mm: round1(Math.max(0, clampNumber(module?.width_mm, 600))),
    height_mm: round1(Math.max(0, clampNumber(module?.height_mm, 2400))),
    depth_mm: round1(Math.max(0, clampNumber(module?.depth_mm, 600))),
    qty: positiveInteger(module?.qty, 1),
    // Нижний модуль: стоит на ножках. На раскрой не влияет — ножки покупные.
    bottomModule: Boolean(module?.bottomModule),
    ...(hasOpenBottom(module)?{openBottomRearRail:true}:{}),
    backCutExcluded: module?.backCutExcluded === true,
    ...(typeof module?.backPanelEnabled==="boolean"?{backPanelEnabled:module.backPanelEnabled}:{}),
    ...copyModuleMaterial(module),
    ...(module?.bottomPanelEnabled===false?{bottomPanelEnabled:false}:{}),
    ...([0,1,2].includes(module?.rearRailCount)?{rearRailCount:module.rearRailCount}:{}),
    shelves_count: shelvesCount,
    partitions_count: interiorEnabled ? nonNegativeInteger(module?.partitions_count, 0) : 0,
    ...(interiorEnabled&&hasSectionShelves({...module,type})?{sectionShelves:copySectionShelves({...module,type})}:{}),
    ...(drawerSectionIndex({...module,type})!==null?{drawerSection:module.drawerSection}:{}),
    ...(copySectionWidths({...module,type}).length?{sectionWidths_mm:copySectionWidths({...module,type})}:{}),
    cheburashkaDirection: normalizeCheburashkaDirection(module?.cheburashkaDirection),
    cheburashkaEar_mm: round1(
      Math.max(
        0,
        clampNumber(
          module?.cheburashkaEar_mm ?? module?.ear_mm,
          type === MODULE_TYPE_CHEBURASHKA ? DEFAULT_CHEBURASHKA_EAR_MM : 0
        )
      )
    ),
    shelfGaps_mm: shelvesEnabled ? validGaps : [],
    shelfGapLocks: shelvesEnabled ? validGapLocks : [],
    shelfHoleEdgeFront_mm: round1(Math.max(0, clampNumber(module?.shelfHoleEdgeFront_mm, DEFAULT_SHELF_HOLE_EDGE_MM))),
    shelfHoleEdgeBack_mm: round1(Math.max(0, clampNumber(module?.shelfHoleEdgeBack_mm, DEFAULT_SHELF_HOLE_EDGE_MM))),
    shelfHoleModes: shelvesEnabled ? validHoleModes : [],
    ...(shelvesEnabled&&hangerOpeningIndices(module,shelvesCount).length?{hangerOpenings:hangerOpeningIndices(module,shelvesCount)}:{}),
    ...(module?.facadeScheme ? { facadeScheme: copyFacades(module.facadeScheme) } : {}),
    ...(Object.keys(copyOpeningFacades(module?.openingFacadeSchemes,shelvesCount)).length?{openingFacadeSchemes:copyOpeningFacades(module.openingFacadeSchemes,shelvesCount)}:{}),
    shelfGuidesEnabled: shelvesEnabled ? Boolean(module?.shelfGuidesEnabled) : false,
    ...(shelvesEnabled && guidePatternMode(module?.shelfGuidePattern) !== "manual" ? { shelfGuidePattern: module.shelfGuidePattern } : {}),
    shelfGuides: shelvesEnabled && Array.isArray(module?.shelfGuides)
      ? module.shelfGuides.map((guide, guideIndex) => sanitizeShelfGuide(guide, guideIndex))
      : [],
    shelfGuideHoleOffsets_mm: shelvesEnabled ? guideHoleOffsets : sanitizeGuideHoleOffsets(),
    ...(typeof module?.drawerSetKey === "string" && drawers.some(drawer => drawer.facadeLink) ? { drawerSetKey: module.drawerSetKey } : {}),
    drawers
  };
}

function sanitizeCustomDetail(detail, index = 0) {
  const fallbackMaterial = materialLabel("ЛДСП", DEFAULTS.materialThickness_mm);
  const partName = String(detail?.partName || `Одиночная деталь ${index + 1}`).trim();
  const moduleId = String(detail?.moduleId || "ручная").trim();
  const partGroup = normalizePartGroup(detail?.partGroup, DETAIL_GROUP_HORIZONTAL);

  return {
    id: String(detail?.id || createCustomDetailId()),
    source: "custom",
    moduleId: moduleId || "ручная",
    partName: partName || `Одиночная деталь ${index + 1}`,
    width_mm: round1(Math.max(0, clampNumber(detail?.width_mm, 0))),
    height_mm: round1(Math.max(0, clampNumber(detail?.height_mm, 0))),
    qty: Math.max(1, nonNegativeInteger(detail?.qty, 1)),
    material: String(detail?.material || fallbackMaterial).trim() || fallbackMaterial,
    partGroup
  };
}

function sanitizeDetailGroupEnabled(value) {
  return {
    horizontal: value?.horizontal !== false,
    vertical: value?.vertical !== false,
    custom: value?.custom !== false,
    drawer: value?.drawer !== false
  };
}

function sanitizePdfSettings(value) {
  return {
    summary: value?.summary !== false,
    details: value?.details !== false,
    modules: value?.modules !== false,
    drilling: value?.drilling !== false,
    strips: value?.strips !== false,
    labels: Boolean(value?.labels)
  };
}

function sanitizeModuleTemplates(value) {
  if (!Array.isArray(value)) return [];
  return value.map((template, index) => ({
    id: String(template?.id || `template-${index + 1}`),
    name: String(template?.name || `Шаблон ${index + 1}`).trim() || `Шаблон ${index + 1}`,
    module: withoutCombina(sanitizeModule(template?.module, index))
  }));
}

function createDefaultModule(index, referenceModule = null) {
  const source = sanitizeModule(
    referenceModule || {
      width_mm: DEFAULT_MODULE_DIMENSIONS_MM.width,
      height_mm: DEFAULT_MODULE_DIMENSIONS_MM.height,
      depth_mm: DEFAULT_MODULE_DIMENSIONS_MM.depth
    },
    index
  );

  return {
    id: `m${index + 1}`,
    type: MODULE_TYPE_CABINET,
    width_mm: round1(source.width_mm),
    height_mm: round1(source.height_mm),
    depth_mm: round1(source.depth_mm),
    qty: 1,
    shelves_count: 0,
    partitions_count: 0,
    cheburashkaDirection: CHEBURASHKA_DIRECTION_RIGHT,
    cheburashkaEar_mm: DEFAULT_CHEBURASHKA_EAR_MM,
    shelfGaps_mm: [],
    shelfGapLocks: [],
    shelfHoleEdgeFront_mm: DEFAULT_SHELF_HOLE_EDGE_MM,
    shelfHoleEdgeBack_mm: DEFAULT_SHELF_HOLE_EDGE_MM,
    shelfHoleModes: [],
    shelfGuidesEnabled: false,
    shelfGuides: [],
    shelfGuideHoleOffsets_mm: sanitizeGuideHoleOffsets(),
    drawers: []
  };
}

function createNextModuleId(modules) {
  const used = new Set(modules.map((module) => String(module.id || "")));
  let index = 1;
  while (used.has(`m${index}`)) {
    index += 1;
  }
  return `m${index}`;
}

function createDefaultState(includeStarterModules = false) {
  return {
    projectName: DEFAULTS.projectName,
    materialThickness_mm: DEFAULTS.materialThickness_mm,
    backPanelThickness_mm: DEFAULTS.backPanelThickness_mm,
    backDepthAllowance_mm: DEFAULTS.backPanelThickness_mm,
    backSheet: backSheet(),
    backPanelInset_mm: DEFAULTS.backPanelInset_mm,
    moduleAppearance: moduleAppearance(null),
    backPanelEnabled: DEFAULTS.backPanelEnabled,
    drawerSlideSystem: DEFAULTS.drawerSlideSystem,
    strip: sanitizeStripSettings(DEFAULTS.strip),
    nesting: sanitizeNestingSettings(DEFAULTS.nesting),
    excludedDetailIds: [],
    detailOverrides: {},
    detailGroupEnabled: sanitizeDetailGroupEnabled(),
    customDetails: [],
    facadeTemplates: [],
    combinaVoids: [],
    moduleTemplates: [],
    selectedModuleIds: [],
    pdfSettings: sanitizePdfSettings(),
    labelSettings: sanitizeLabelSettings(DEFAULTS.label),
    cutChecklist: {
      strips: {},
      cuts: {}
    },
    stripManualLayout: null,
    cutActiveWidthKey: "",
    drawerActiveModuleId: "",
    shelfActiveModuleId: "",
    activePage: "main",
    modules: includeStarterModules
      ? [createDefaultModule(0), createDefaultModule(1), createDefaultModule(2)]
      : []
  };
}

let storageWritesEnabled = true;
const projectStore = createProjectStore();

// Preserve the original cabinet geometry when opening a project made before
// stock thickness and the allowance for the cabinet back were separated.
function savedBackAllowance(data) {
  return round1(Math.max(0, clampNumber(data.backDepthAllowance_mm ?? data.backPanelThickness_mm, DEFAULTS.backPanelThickness_mm)));
}

function loadState() {
  try {
    const stored = projectStore.load({
      key: STORAGE_KEY,
      backupKey: STORAGE_BACKUP_KEY
    });
    if (!stored.found) {
      return createDefaultState(false);
    }
    const parsed = stored.data;
    return {
      ...createDefaultState(false),
      ...parsed,
      moduleAppearance: moduleAppearance(parsed.moduleAppearance),
      strip: sanitizeStripSettings(parsed.strip),
      nesting: sanitizeNestingSettings(parsed.nesting),
      backSheet: backSheet(parsed.backSheet),
      backDepthAllowance_mm: savedBackAllowance(parsed),
      excludedDetailIds: Array.isArray(parsed.excludedDetailIds)
        ? parsed.excludedDetailIds.map((id) => String(id))
        : [],
      detailOverrides: sanitizeDetailOverrides(parsed.detailOverrides),
      detailGroupEnabled: sanitizeDetailGroupEnabled(parsed.detailGroupEnabled),
      customDetails: Array.isArray(parsed.customDetails)
        ? parsed.customDetails.map((detail, index) => sanitizeCustomDetail(detail, index))
        : [],
      facadeTemplates: facadeTemplates(parsed.facadeTemplates),
      combinaVoids: sanitizeCombinaVoids(parsed.combinaVoids),
      moduleTemplates: sanitizeModuleTemplates(parsed.moduleTemplates),
      selectedModuleIds: Array.isArray(parsed.selectedModuleIds) ? parsed.selectedModuleIds.map(String) : [],
      pdfSettings: sanitizePdfSettings(parsed.pdfSettings),
      backPanelInset_mm: round1(Math.max(0, clampNumber(parsed.backPanelInset_mm, DEFAULTS.backPanelInset_mm))),
      drawerSlideSystem: normalizeDrawerSlideSystem(parsed.drawerSlideSystem),
      labelSettings: sanitizeLabelSettings(parsed.labelSettings),
      cutChecklist: sanitizeCutChecklist(parsed.cutChecklist),
      stripManualLayout: sanitizeStripManualLayout(parsed.stripManualLayout),
      cutActiveWidthKey: typeof parsed.cutActiveWidthKey === "string" ? parsed.cutActiveWidthKey : "",
      drawerActiveModuleId: typeof parsed.drawerActiveModuleId === "string" ? parsed.drawerActiveModuleId : "",
      shelfActiveModuleId: typeof parsed.shelfActiveModuleId === "string" ? parsed.shelfActiveModuleId : "",
      activePage: normalizeActivePage(parsed.activePage),
      modules: Array.isArray(parsed.modules) && parsed.modules.length
        ? parsed.modules.map((module, index) => sanitizeModule(module, index))
        : createDefaultState(false).modules
    };
  } catch (error) {
    storageWritesEnabled = false;
    console.warn("Cabinet Master: сохранённый проект не загружен; запись отключена до явного импорта или сброса.", error);
    return createDefaultState(false);
  }
}

const state = loadState();
const facadeOpeningSelections=new Map();
const visualUi={tab:"body",view:"front",shelfIndex:null,openingIndex:null,advanced:false,historyOpen:false,fronts3d:true};
let visualHistory=null, historyPaused=false, pendingHistoryLabel="";
function historySnapshot(data=buildPersistedState()){
  const snapshot={...data};
  for(const key of ["visualHistory","activePage","selectedModuleIds","drawerActiveModuleId","shelfActiveModuleId","cutActiveWidthKey","cutChecklist","pdfSettings","labelSettings"])delete snapshot[key];
  snapshot.modules=(data.modules||[]).map((raw,i)=>{
    const m=sanitizeModule(raw,i),{workingGaps,locks}=calculateShelfGaps(m,data.materialThickness_mm);
    m.shelfGaps_mm=workingGaps;m.shelfGapLocks=locks;
    return m;
  });
  return snapshot;
}
function resetVisualHistory(){visualHistory=createVisualHistory(historySnapshot(),state.visualHistory);}
function historyManager(){if(!visualHistory)resetVisualHistory();return visualHistory;}
function restoreVisualSnapshot(snapshot){
  if(!snapshot)return;
  const keep={activePage:state.activePage,drawerActiveModuleId:state.drawerActiveModuleId,shelfActiveModuleId:state.shelfActiveModuleId,
    pdfSettings:state.pdfSettings,labelSettings:state.labelSettings,visualHistory:historyManager().serialize()};
  historyPaused=true;
  try{
    replaceState({...normalizeImportedProjectState(snapshot),...keep,cutChecklist:{strips:{},cuts:{}}});
    visualUi.shelfIndex=null;visualUi.openingIndex=null;visualUi.advanced=false;
    selectWorkspaceModule(state);rerender();
  }finally{historyPaused=false;}
}

let elements = null;
let latestNestingPlan = null;
let latestNestingPieces = [];
let browserIo = null;
let previewLightbox = null;

function buildPersistedState() {
  return {
    projectName: state.projectName,
    materialThickness_mm: state.materialThickness_mm,
    backPanelThickness_mm: state.backPanelThickness_mm,
    moduleAppearance: moduleAppearance(state.moduleAppearance),
    backPanelEnabled: state.backPanelEnabled,
    drawerSlideSystem: normalizeDrawerSlideSystem(state.drawerSlideSystem),
    strip: sanitizeStripSettings(state.strip),
    nesting: sanitizeNestingSettings(state.nesting),
    backSheet: backSheet(state.backSheet),
    backDepthAllowance_mm: state.backDepthAllowance_mm,
    excludedDetailIds: Array.isArray(state.excludedDetailIds)
      ? Array.from(new Set(state.excludedDetailIds.map((id) => String(id))))
      : [],
    detailOverrides: sanitizeDetailOverrides(state.detailOverrides),
    detailGroupEnabled: sanitizeDetailGroupEnabled(state.detailGroupEnabled),
    customDetails: Array.isArray(state.customDetails)
      ? state.customDetails.map((detail, index) => sanitizeCustomDetail(detail, index))
      : [],
    facadeTemplates: facadeTemplates(state.facadeTemplates),
    combinaVoids: sanitizeCombinaVoids(state.combinaVoids),
    moduleTemplates: sanitizeModuleTemplates(state.moduleTemplates),
    selectedModuleIds: Array.isArray(state.selectedModuleIds) ? state.selectedModuleIds.map(String) : [],
    pdfSettings: sanitizePdfSettings(state.pdfSettings),
    backPanelInset_mm: round1(Math.max(0, clampNumber(state.backPanelInset_mm, DEFAULTS.backPanelInset_mm))),
    labelSettings: sanitizeLabelSettings(state.labelSettings),
    cutChecklist: sanitizeCutChecklist(state.cutChecklist),
    stripManualLayout: sanitizeStripManualLayout(state.stripManualLayout),
    cutActiveWidthKey: typeof state.cutActiveWidthKey === "string" ? state.cutActiveWidthKey : "",
    drawerActiveModuleId: typeof state.drawerActiveModuleId === "string" ? state.drawerActiveModuleId : "",
    shelfActiveModuleId: typeof state.shelfActiveModuleId === "string" ? state.shelfActiveModuleId : "",
    activePage: normalizeActivePage(state.activePage),
    ...(state.visualHistory?{visualHistory:state.visualHistory}:{}),
    modules: state.modules.map((module) => ({
      ...module,
      shelfGaps_mm: Array.isArray(module.shelfGaps_mm) ? [...module.shelfGaps_mm] : [],
      shelfGapLocks: Array.isArray(module.shelfGapLocks) ? [...module.shelfGapLocks] : []
    }))
  };
}

function normalizeImportedProjectState(value) {
  const source = value?.type === PROJECT_FILE_TYPE
    ? readProjectDocument(value).data
    : value;

  if (!source || typeof source !== "object" || Array.isArray(source)) {
    throw new Error("Некорректный файл проекта.");
  }

  return {
    ...createDefaultState(false),
    projectName: String(source.projectName || DEFAULTS.projectName),
    materialThickness_mm: round1(Math.max(0, clampNumber(source.materialThickness_mm, DEFAULTS.materialThickness_mm))),
    backPanelThickness_mm: round1(Math.max(0, clampNumber(source.backPanelThickness_mm, DEFAULTS.backPanelThickness_mm))),
    moduleAppearance: moduleAppearance(source.moduleAppearance),
    backPanelEnabled: source.backPanelEnabled !== false,
    drawerSlideSystem: normalizeDrawerSlideSystem(source.drawerSlideSystem),
    strip: sanitizeStripSettings(source.strip),
    nesting: sanitizeNestingSettings(source.nesting),
    backSheet: backSheet(source.backSheet),
    backDepthAllowance_mm: savedBackAllowance(source),
    excludedDetailIds: Array.isArray(source.excludedDetailIds)
      ? source.excludedDetailIds.map((id) => String(id))
      : [],
    detailOverrides: sanitizeDetailOverrides(source.detailOverrides),
    detailGroupEnabled: sanitizeDetailGroupEnabled(source.detailGroupEnabled),
    customDetails: Array.isArray(source.customDetails)
      ? source.customDetails.map((detail, index) => sanitizeCustomDetail(detail, index))
      : [],
    facadeTemplates: facadeTemplates(source.facadeTemplates),
    combinaVoids: sanitizeCombinaVoids(source.combinaVoids),
    moduleTemplates: sanitizeModuleTemplates(source.moduleTemplates),
    selectedModuleIds: [],
    pdfSettings: sanitizePdfSettings(source.pdfSettings),
    backPanelInset_mm: round1(Math.max(0, clampNumber(source.backPanelInset_mm, DEFAULTS.backPanelInset_mm))),
    labelSettings: sanitizeLabelSettings(source.labelSettings),
    cutChecklist: sanitizeCutChecklist(source.cutChecklist),
    stripManualLayout: sanitizeStripManualLayout(source.stripManualLayout),
    cutActiveWidthKey: typeof source.cutActiveWidthKey === "string" ? source.cutActiveWidthKey : "",
    drawerActiveModuleId: typeof source.drawerActiveModuleId === "string" ? source.drawerActiveModuleId : "",
    shelfActiveModuleId: typeof source.shelfActiveModuleId === "string" ? source.shelfActiveModuleId : "",
    activePage: "main",
    ...(source.visualHistory&&typeof source.visualHistory==="object"?{visualHistory:source.visualHistory}:{}),
    modules: Array.isArray(source.modules)
      ? source.modules.map((module, index) => sanitizeModule(module, index))
      : []
  };
}

function replaceState(nextState) {
  Object.keys(state).forEach((key) => {
    delete state[key];
  });
  Object.assign(state, nextState);
}

function buildProjectFilePayload() {
  return createProjectDocument(buildPersistedState());
}

function buildProjectFileName(projectName) {
  const safeName =
    String(projectName || "cabphp-project")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "_")
      .slice(0, 80) || "cabphp-project";
  return `${safeName}.cabphp.json`;
}

function exportProjectFile() {
  saveState();
  const blob = new Blob([JSON.stringify(buildProjectFilePayload(), null, 2)], {
    type: "application/json"
  });
  browserIo.downloadBlob(blob, buildProjectFileName(state.projectName));
}

async function importProjectFile(file) {
  return openImportedProject(await readProjectImportFile(file));
}

function openImportedProject(parsed) {
  return importIntoEditor(parsed, {
    store: projectStore, confirm: browserIo.confirm, alert: browserIo.alert,
    replace: replaceImportedProject
  });
}

function replaceImportedProject(parsed) {
  const nextState = normalizeImportedProjectState(parsed);
  replaceState(nextState);
  resetVisualHistory();
  storageWritesEnabled = true;
  saveState();
  rerender();
  browserIo.alert(`Проект "${state.projectName}" открыт.`);
}

function relinkDrawerSets() {
  const settings=drawerSlideCalculationSettings(state.drawerSlideSystem);
  // Схемы ящичных фасадов сначала встают на сетку изделия, затем за ними идут оси и ящики.
  syncCombinaFronts(state);
  for(const module of state.modules)relinkDrawerSet(module,state,settings);
}

function openDrawerSet(module, openingIndex=null) {
  if(!moduleSupportsDrawers(module)){browserIo.alert("Для этого типа модуля ящики не предусмотрены.");return;}
  openDrawerSetWizard({documentRef:document,module,project:state,settings:drawerSlideCalculationSettings(state.drawerSlideSystem),openingIndex,
    onApply(next,count){
      const target=state.modules.find(candidate=>candidate.id===module.id);
      if(!target)return;
      applyDrawerSet(target,next);
      syncMainModuleCard(target);
      saveState(`Ящики с фасадами · ${target.id} · ${count} шт.`);
      refreshCalculatedViews();
    }});
}

function saveState(label) {
  relinkDrawerSets();
  if (!storageWritesEnabled) return false;
  try {
    const history=historyManager();
    const selected=state.shelfActiveModuleId||state.drawerActiveModuleId;
    if(!historyPaused)history.record(historySnapshot(),(typeof label==="string"&&label)||pendingHistoryLabel||(state.activePage==="visual"?({"drawers":"Ящики","facades":"Фасады","guides":"Присадка","shelves":"Полки","body":"Корпус"}[visualUi.tab]||"Изменение")+(selected?" · "+selected:""):"Изменение проекта"));
    pendingHistoryLabel="";
    if(state.visualHistory||history.entries().length>1)state.visualHistory=history.serialize();
    projectStore.save(buildPersistedState(), { key: STORAGE_KEY });
    return true;
  } catch (error) {
    console.warn("Cabinet Master: не удалось сохранить проект локально.", error);
    return false;
  }
}

function materialLabel(base, thickness) {
  return `${base} ${round1(thickness)} мм`;
}

function isDetailIncluded(detailId) {
  return !state.excludedDetailIds?.includes(String(detailId));
}

function setDetailIncluded(detailId, included) {
  const normalizedId = String(detailId);
  const current = new Set(Array.isArray(state.excludedDetailIds) ? state.excludedDetailIds : []);
  if (included) {
    current.delete(normalizedId);
  } else {
    current.add(normalizedId);
  }
  state.excludedDetailIds = Array.from(current);
}

function updateDetailValue(item, field, value) {
  const normalizedValue = field === "qty"
    ? positiveInteger(value, 1)
    : round1(Math.max(0.1, clampNumber(value, 0.1)));

  if (item.source === "custom") {
    const detail = (state.customDetails || []).find((candidate) => candidate.id === item.id);
    if (detail) detail[field] = normalizedValue;
  } else {
    state.detailOverrides = sanitizeDetailOverrides({
      ...state.detailOverrides,
      [item.id]: {
        width_mm: field === "width_mm" ? normalizedValue : item.width_mm,
        height_mm: field === "height_mm" ? normalizedValue : item.height_mm,
        qty: field === "qty" ? normalizedValue : item.qty
      }
    });
  }
}

function getWorkingDepth(module) {
  return Math.max(
    0,
    module.depth_mm - backDepthAllowance(state,module)
  );
}

function buildEqualShelfGaps(module) {
  if (module.shelves_count <= 0) {
    return [];
  }

  const gapCount = module.shelves_count + 1;
  if (gapCount <= 0) {
    return [];
  }

  const totalGapMm = Math.max(
    0,
    moduleInteriorHeight(module,state.materialThickness_mm) - module.shelves_count * moduleThickness(module,state)
  );
  const gap = gapCount > 0 ? totalGapMm / gapCount : 0;
  return Array.from({ length: gapCount }, () => round1(gap));
}

function resetModuleShelfGaps(module) {
  const sanitized = sanitizeModule(module, 0);
  if (!moduleSupportsShelves(sanitized) || sanitized.shelves_count <= 0) {
    return {
      ...module,
      shelves_count: sanitized.shelves_count,
      partitions_count: sanitized.partitions_count,
      shelfGaps_mm: [],
      shelfGapLocks: []
    };
  }

  return {
    ...module,
    shelfGaps_mm: buildEqualShelfGaps(sanitized),
    shelfGapLocks: Array.from({ length: sanitized.shelves_count + 1 }, () => false)
  };
}

function ensureShelfGaps(module) {
  if (module.shelves_count <= 0) {
    module.shelfGaps_mm = [];
    module.shelfGapLocks = [];
    return module.shelfGaps_mm;
  }

  if (!Array.isArray(module.shelfGaps_mm) || module.shelfGaps_mm.length !== module.shelves_count + 1) {
    module.shelfGaps_mm = buildEqualShelfGaps(module);
  }
  if (!Array.isArray(module.shelfGapLocks) || module.shelfGapLocks.length !== module.shelves_count + 1) {
    module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
  }

  module.shelfGaps_mm = module.shelfGaps_mm.map((gap) => round1(Math.max(0, clampNumber(gap, 0))));
  module.shelfGapLocks = module.shelfGapLocks.map((value) => Boolean(value));
  return module.shelfGaps_mm;
}

function ensureShelfDrillingSettings(module) {
  module.shelfHoleEdgeFront_mm = round1(Math.max(0, clampNumber(module.shelfHoleEdgeFront_mm, DEFAULT_SHELF_HOLE_EDGE_MM)));
  module.shelfHoleEdgeBack_mm = round1(Math.max(0, clampNumber(module.shelfHoleEdgeBack_mm, DEFAULT_SHELF_HOLE_EDGE_MM)));
  setHangerOpenings(module,hangerOpeningIndices(module));
  module.shelfHoleModes = Array.from({ length: module.shelves_count }, (_, index) =>
    module.shelfHoleModes?.[index] === 1 ? 1 : 3
  );
  module.shelfGuidesEnabled = Boolean(module.shelfGuidesEnabled);
  module.shelfGuides = Array.isArray(module.shelfGuides)
    ? module.shelfGuides.map((guide, index) => sanitizeShelfGuide(guide, index))
    : [];
  module.shelfGuideHoleOffsets_mm = sanitizeGuideHoleOffsets(
    module.shelfGuideHoleOffsets_mm ?? module.shelfGuides?.[0]?.holeOffsets_mm
  );
}

function calculateWorkingShelfGaps(module) {
  ensureShelfGaps(module);
  const totalGapMm = Math.max(
    0,
    moduleInteriorHeight(module,state.materialThickness_mm) - module.shelves_count * moduleThickness(module,state)
  );
  const fixedSum = module.shelfGaps_mm.reduce(
    (sum, gap, index) => (module.shelfGapLocks[index] ? sum + gap : sum),
    0
  );
  const unlockedIndexes = module.shelfGapLocks
    .map((locked, index) => (locked ? -1 : index))
    .filter((index) => index >= 0);
  const remainingMm = totalGapMm - fixedSum;
  const autoGapMm = unlockedIndexes.length > 0 ? round1(Math.max(0, remainingMm) / unlockedIndexes.length) : 0;

  return {
    autoGapMm,
    remainingMm: round1(remainingMm),
    workingGaps: module.shelfGaps_mm.map((gap, index) =>
      module.shelfGapLocks[index] ? round1(gap) : autoGapMm
    )
  };
}

function validateProject() {
  const warnings = [];

  if (!state.modules.length) {
    warnings.push("В проекте нет ни одного модуля.");
  }

  state.modules.forEach((module) => {
    if (module.width_mm <= 0) warnings.push(`${module.id}: ширина должна быть больше 0.`);
    if (module.height_mm <= 0) warnings.push(`${module.id}: высота должна быть больше 0.`);
    if (module.depth_mm <= 0) warnings.push(`${module.id}: глубина должна быть больше 0.`);
    if (clampNumber(module.qty, 0) <= 0) warnings.push(`${module.id}: количество должно быть больше 0.`);
    if (module.shelves_count < 0) warnings.push(`${module.id}: полки не могут быть отрицательными.`);
    if (module.partitions_count < 0) warnings.push(`${module.id}: перегородки не могут быть отрицательными.`);
    if (module.width_mm <= moduleThickness(module,state) * 2) warnings.push(`${module.id}: ширина недостаточна для двух боковин.`);
    if (module.height_mm <= moduleThickness(module,state) * 2) warnings.push(`${module.id}: высота недостаточна для дна и крыши.`);
    if (getWorkingDepth(module) <= 0) warnings.push(`${module.id}: рабочая глубина должна быть больше 0.`);
    for(const [i,scheme] of Object.entries(copyOpeningFacades(module.openingFacadeSchemes,module.shelves_count))){const plan=planOpeningFacades(module,scheme,visualShelfOpenings(module,state)[Number(i)],state.drawerSlideSystem,drawerSlideCalculationSettings(state.drawerSlideSystem),moduleThickness(module,state));if(plan.error)warnings.push(`${module.id}, проём ${Number(i)+1}: ${plan.error}`);}
    if(hangerOpeningIndices(module).length){const error=calculateShelfDrilling(module,state).hangerError;if(error)warnings.push(`${module.id}: ${error}`);}
    warnings.push(...drawerSectionProblems(module,state,drawerSlideCalculationSettings(state.drawerSlideSystem)).map(problem=>`${module.id}: ${problem}`));
    warnings.push(...sectionShelfProblems(module,state).map(problem=>`${module.id}: ${problem}`));
    const setError=relinkDrawerSet(module,state,drawerSlideCalculationSettings(state.drawerSlideSystem)).error;
    if(setError)warnings.push(`${module.id}: ящики не пересчитаны вместе с фасадами. ${setError}`);
    if(module.drawers?.some(d=>d.depth_mm>getWorkingDepth(module)))warnings.push(`${module.id}: направляющая длиннее рабочей глубины. Проверьте ящики.`);
  });

  warnings.push(...facadeProblemLines());

  const usableLength = state.strip.length_mm - state.strip.trimEdge_mm * 2;
  if (state.materialThickness_mm <= 0) warnings.push("Толщина материала должна быть больше 0.");
  if ((state.backPanelEnabled || state.modules.some(m=>moduleHasBack(state,m))) && state.backPanelThickness_mm <= 0) warnings.push("Толщина задней стенки должна быть больше 0.");
  if (state.backPanelInset_mm < 0) warnings.push("Уменьшение задней стенки не может быть отрицательным.");
  if (usableLength <= 0) warnings.push("Торцовка превышает доступную длину полосы.");

  return Array.from(new Set(warnings));
}

function calculateDetails() {
  const result = calculateExtendedDetails(state, { drawerSlideSettings: drawerSlideCalculationSettings(state.drawerSlideSystem) });
  state.customDetails = result.normalizedCustomDetails;
  state.excludedDetailIds = result.validExcludedDetailIds;
  return result;
}

function getGapLetter(index) {
  return String.fromCharCode(65 + index);
}

function buildMarksFromGaps(topBottomThicknessMm, shelfThicknessMm, gaps, shelfCount) {
  if (shelfCount <= 0) {
    return [];
  }

  const marks = [];
  let hole = topBottomThicknessMm + gaps[0] + topBottomThicknessMm + 5;
  marks.push(round1(hole));

  for (let index = 1; index < shelfCount; index += 1) {
    hole += gaps[index] + shelfThicknessMm;
    marks.push(round1(hole));
  }

  return marks;
}

function facadeProblemLines(project = state) {
  return combinaFrontProblems(project, drawerSlideCalculationSettings(state.drawerSlideSystem)).map(({ moduleId, text }) => `${moduleId}: ${text}`);
}

function facadeExportStop() {
  const problems = facadeProblemLines();
  return problems.length ? `Экспорт остановлен, в фасадах есть ошибки:\n${problems.join("\n")}\n\nИсправьте их кнопкой «Двери и фасады» у составного изделия или отмените изменение, после которого они появились.` : "";
}

// Одна сетка на всё изделие, поэтому ошибка фасадов останавливает выпуск целиком.
function blockInvalidFacadeExport() {
  const message = facadeExportStop();
  if (message) browserIo.alert(message);
  return Boolean(message);
}

function blockInvalidDrillingExport(modules = state.modules, { drilling = true } = {}) {
  if (blockInvalidFacadeExport()) return true;
  const settings = drawerSlideCalculationSettings(state.drawerSlideSystem);
  const errors = modules.flatMap((module) =>
    (drilling ? drillingExportProblems : drawerSectionProblems)(module, state, settings).map((message) => `${module.id}: ${message}`));
  if (!errors.length) return false;
  browserIo.alert(`Экспорт остановлен, проверьте ${drilling ? "присадку" : "ящики"}:\n` + errors.join("\n"));
  return true;
}

function downloadShelfSideSvg(module) {
  if (blockInvalidDrillingExport([module])) return;
  const project = String(state.projectName || "project").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_");
  const save = (svg, name) => browserIo.downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), `${project}_${module.id}_${name}.svg`);
  if (!hasSectionDrilling(module)) return save(buildShelfSideSvg(module, state), "side");
  // Полки в частях: у боковин и у сторон перегородок присадка своя.
  drillingFaces(module, state).filter((face) => face.points.length).forEach((face) => save(buildDrillingFaceSvg(module, face), face.key));
}

function renderShelfSidePreviewSvg(module) {
  const width = Math.max(1, getWorkingDepth(module));
  const height = Math.max(1, module.height_mm);
  const boardThickness = Math.max(1, moduleThickness(module,state));
  const shelfThickness = boardThickness;
  const { workingGaps: gaps } = calculateWorkingShelfGaps(module);
  // Fit the preview to the actual side, including tall cabinets, with a small stroke margin.
  const scale = Math.min(260 / width, 680 / height);
  const scaledWidth = width * scale;
  const scaledHeight = height * scale;
  const x = 4;
  const y = 4;
  const viewWidth = scaledWidth + 2 * x;
  const viewHeight = scaledHeight + 2 * y;
  const labelSize = Math.min(13, scaledWidth / 7, scaledHeight / 8);
  const boardPx = Math.max(2, boardThickness * scale);
  const shelfPx = Math.max(2, shelfThickness * scale);
  const drilling = calculateShelfDrilling(module, state);

  const boards = [
    `<rect x="${x}" y="${y}" width="${scaledWidth}" height="${boardPx}" fill="#c7ccd4" />`,
    ...(hasBottomPanel(module)?[`<rect x="${x}" y="${y + scaledHeight - boardPx}" width="${scaledWidth}" height="${boardPx}" fill="#c7ccd4" />`]:[])
  ];

  const labels = [];
  let cursorMm = boardThickness + gaps[0];

  for (let index = 0; index < module.shelves_count; index += 1) {
    const shelfTop = y + cursorMm * scale;
    boards.push(
      `<rect x="${x}" y="${shelfTop}" width="${scaledWidth}" height="${shelfPx}" fill="#c7ccd4" />`
    );

    const gapCenterMm =
      boardThickness +
      gaps.slice(0, index + 1).reduce((sum, gap) => sum + gap, 0) +
      shelfThickness * index -
      gaps[index] / 2;

    const guideY = y + gapCenterMm * scale;
    labels.push(
      `<text x="${x + scaledWidth / 2}" y="${guideY}" fill="#344253" font-size="${labelSize}" text-anchor="middle" dominant-baseline="middle">${getGapLetter(index)} = ${round1(gaps[index])}</text>`
    );

    cursorMm += shelfThickness + gaps[index + 1];
  }

  if (gaps.length > 0) {
    const bottomCenterMm =
      boardThickness +
      gaps.slice(0, gaps.length).reduce((sum, gap) => sum + gap, 0) +
      shelfThickness * module.shelves_count -
      gaps[gaps.length - 1] / 2;
    labels.push(
      `<text x="${x + scaledWidth / 2}" y="${y + bottomCenterMm * scale}" fill="#344253" font-size="${labelSize}" text-anchor="middle" dominant-baseline="middle">${getGapLetter(gaps.length - 1)} = ${round1(gaps[gaps.length - 1])}</text>`
    );
  }

  const holes = drilling.points.map((point) =>
    `<circle ${point.kind==="hanger"?'data-hanger-hole="true"':""} cx="${x + point.x * scale}" cy="${y + point.y * scale}" r="${Math.max(1.5, SHELF_HOLE_DIAMETER_MM * scale / 2)}" fill="none" stroke="${point.invalid ? "#c24141" : "#111"}" stroke-width="1.2" />`
  ).join("");

  for(const point of drilling.points.filter(p=>p.kind==="hanger"))labels.push(`<text data-hanger-mark="true" x="${round1(x+point.x*scale+5)}" y="${round1(y+point.y*scale-5)}" font-size="${Math.min(labelSize,10)}" fill="#344253">Ш ↓ ${point.y}</text>`);
  return `
    <svg class="shelf-side-diagram" viewBox="0 0 ${viewWidth} ${viewHeight}" role="img" aria-label="Боковина ${escapeHtml(module.id)}">
      <rect x="${x}" y="${y}" width="${scaledWidth}" height="${scaledHeight}" fill="none" stroke="#2c241b" stroke-width="1.2" />
      ${boards.join("")}
      ${holes}
      ${labels.join("")}
    </svg>
  `;
}

function openPreviewLightbox(title, svgMarkup) {
  previewLightbox.open(title, svgMarkup);
}

function moduleThumbnail(module, detailed = false) {
  return renderModuleIsometric(module, state, drawerSlideCalculationSettings(state.drawerSlideSystem), detailed);
}

function getCombinaForModule(module) {
  return module.combina ? collectCombinas(state.modules,state.combinaVoids).find(g=>g.id===module.combina.id) : null;
}
function moduleThumbnailWithLocation(module) {
  const view = moduleThumbnail(module);
  if (!module.combina) return view;
  const group = getCombinaForModule(module);
  if (!group) return view;
  return `<span class="combina-preview-pair"><span class="combina-part-view">${view}</span><span class="combina-location"><small>В изделии</small>${renderCombinaSvg(group,{thickness:state.materialThickness_mm,selectedId:module.id,compact:true})}</span></span>`;
}
function combinaGeometry(module) {
  return moduleGeometry(module,state,drawerSlideCalculationSettings(state.drawerSlideSystem));
}
function openModuleCard(id,page="main") {
  if(!state.modules.some(m=>m.id===id))return;
  selectWorkspaceModule(state,id);
  if(page==="drawers"||page==="shelves"){
    state.activePage=page;
    updateActivePage();
    if(page==="drawers")renderDrawerWorkspace();else renderShelfWorkspace();
    saveState();
    browserIo.nextFrame(()=>browserIo.scrollToElement(page==="drawers"?"#drawer-workspace-editor":"#shelf-workspace-editor"));
    return;
  }
  state.activePage="main";updateActivePage();
  const card = Array.from(elements.modulesList.querySelectorAll(".module-card")).find(c=>c.dataset.moduleId===id);
  if (!card) return;
  selectWorkspaceModule(state,id);
  saveState();
  card.classList.add("is-expanded");
  card.querySelector(".module-expand")?.setAttribute("aria-expanded","true");
  card.scrollIntoView({behavior:"smooth",block:"center"});
  card.classList.remove("module-card-highlight");
  browserIo.nextFrame(()=>card.classList.add("module-card-highlight"));
}
function openCombina(groupId) {
  const group = groupId ? collectCombinas(state.modules,state.combinaVoids).find(g=>g.id===groupId) : null;
  if (groupId && !group) return;
  if (group?.free) { openBlocks(groupId); return; }
  const id = group?.id || `combina:${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
  openCombinaEditor({documentRef:document,group,thickness:state.materialThickness_mm,onSave(draft,open){
    // Editing retains the module IDs at existing positions, so existing
    // project/detail data continues to address the same physical cabinets.
    const previous = group ? group.modules : [];
    const compact = group ? group.columns.flatMap((col,i)=>col.cells.map((c,j)=>({...c.module,combina:{...c.module.combina,column:i,row:col.cells.length-1-j}})).filter(m=>!m.empty)) : [];
    const result = modulesFromCombina(draft,{id,previous:compact,thickness:state.materialThickness_mm,makeModule(created){
      const module = createDefaultModule(state.modules.length+created.length);
      module.id = createNextModuleId([...state.modules,...created]);
      return module;
    }});
    const previousIds = new Set(previous.map(m=>m.id));
    const changed = result.modules.some(m=>{const old=previous.find(p=>p.id===m.id);return old && (old.width_mm!==m.width_mm||old.height_mm!==m.height_mm||old.depth_mm!==m.depth_mm);});
    if (group && (changed || result.removed.length)) {
      const removal = result.removed.length ? ` Будут удалены корпуса: ${result.removed.map(m=>m.id).join(", ")}.` : "";
      if(!browserIo.confirm("Изменятся габариты корпусов. Зазоры полок при изменении высоты пересчитываются; ящики, фасады и присадку нужно перепроверить."+removal+" Сохранить?")) return false;
    }
    const index = group ? state.modules.findIndex(m=>previousIds.has(m.id)) : 0;
    const rest=state.modules.filter(m=>!previousIds.has(m.id));
    rest.splice(Math.max(0,index),0,...result.modules);
    state.modules=rest;
    state.combinaVoids=[...(state.combinaVoids||[]).filter(v=>v.combina?.id!==id),...result.voids];
    state.cutChecklist={strips:{},cuts:{}};
    pendingHistoryLabel=group?"Разбивка: "+group.name:"Создано изделие: "+draft.name;
    rerender();
    if(open){
      const picked=result.modules.find(m=>m.combina.column===open.column&&m.combina.row===draft.columns[open.column].rows.length-1-open.row);
      if(picked)browserIo.nextFrame(()=>state.activePage==="visual"?visualSelect(picked.id,open.page==="drawers"?"drawers":open.page==="shelves"?"guides":"body"):openModuleCard(picked.id,open.page));
    }else if(state.activePage!=="visual")browserIo.nextFrame(()=>elements.combinaOverviews?.scrollIntoView({behavior:"smooth",block:"start"}));
    return true;
  }});
}
function openPicture(groupId,view=combinaViewModes.get(groupId)||"front") {
  if(view==="3d"&&visualUi.fronts3d)view="3d-fronts";
  const group=collectCombinas(state.modules,state.combinaVoids).find(g=>g.id===groupId);
  if(!group)return;
  const thickness=state.materialThickness_mm,outer=combinaOuterDimensions(group);
  const views={
    ...Object.fromEntries([["3d",false],["3d-fronts",true]].map(([key,fronts])=>[key,()=>({caption:fronts?"3D с фасадами":group.fronts?"3D без фасадов":"3D",svg:renderCombinaIsometric(group,{project:state,settings:drawerSlideCalculationSettings(state.drawerSlideSystem),fronts})})])),
    side:from=>({caption:from==="left"?"Вид слева":"Вид справа",svg:renderCombinaSideSvg(group,{thickness,geometry:combinaGeometry,from})}),
    front:()=>({caption:"Без фасадов",svg:renderCombinaSvg(group,{thickness,geometry:combinaGeometry})}),
    fronts:()=>({caption:"С фасадами",svg:renderCombinaFrontsSvg(group,{project:state,thickness,geometry:combinaGeometry})})
  };
  const subtitle=`${outer.width} × ${outer.height} × ${outer.depth} мм${group.trim?.enabled?" с планками":outer.width>group.width?" со щитом":""}`;
  openCombinaPicture({documentRef:document,group,initial:view,
    draw:(kinds,side,layout)=>buildCombinaPicture({title:[state.projectName,group.name].filter(Boolean).join(" · "),subtitle,layout,views:kinds.map(key=>views[key](side))}),
    toPng:picture=>browserIo.svgToPng(picture.svg,picture.pngWidth,picture.pngHeight),
    save:(blob,name)=>browserIo.downloadBlob(blob,name),share:browserIo.fileSharer("image/png"),onError:message=>browserIo.alert(message)});
}
function openBlocks(groupId,selectedId=null) {
  const group=collectCombinas(state.modules,state.combinaVoids).find(g=>g.id===groupId);
  if(!group)return;
  openCombinaBlocks({documentRef:document,group,thickness:state.materialThickness_mm,selectedId,
    nextId:ids=>createNextModuleId([...state.modules,...ids.map(id=>({id}))]),
    renderIsometric:(preview,selection)=>renderCombinaIsometric(preview,{project:state,settings:drawerSlideCalculationSettings(state.drawerSlideSystem),selection,interactive:true}),
    onSave:blocks=>applyBlocks(group,blocks,`Блоки: ${group.name}`)});
}
/** Сохраняет раскладку блоков. Возвращает true, false при отказе или текст ошибки. */
function applyBlocks(group,blocks,label) {
  if(!blocks)return "Соседнему блоку не хватает места.";
  let result;
  try{
    result=modulesFromBlocks(blocks,{group,thickness:state.materialThickness_mm,makeModule(block,created){
      return {...createDefaultModule(state.modules.length+created.length),id:block.id};
    }});
  }catch(error){return error.message;}
  const {removed}=result,configured=m=>m.shelves_count||m.partitions_count||hasSectionShelves(m)||m.drawers?.length||m.shelfGuides?.length||m.facadeScheme||Object.keys(m.openingFacadeSchemes||{}).length;
  const affected=result.modules.filter(m=>{
    const old=group.modules.find(p=>p.id===m.id);
    return old&&(old.height_mm!==m.height_mm||old.width_mm!==m.width_mm||old.depth_mm!==m.depth_mm)&&configured(old);
  });
  const plan=planModuleDeletion(state,removed.map(m=>m.id)),lines=[];
  if(removed.length){
    const lost=removed.filter(configured).map(m=>m.id);
    lines.push(`Будут удалены корпуса: ${removed.map(m=>m.id).join(", ")}.${lost.length?` Вместе с ними пропадут полки, ящики и фасады: ${lost.join(", ")}.`:""}`);
    if(plan.removedCustomCount)lines.push(`Удалятся связанные ручные детали: ${plan.removedCustomCount}.`);
  }
  if(affected.length)lines.push(`Изменятся размеры настроенных корпусов: ${affected.map(m=>m.id).join(", ")}. При изменении высоты зазоры полок пересчитываются; перепроверьте ящики, присадку и фасады.`);
  if(lines.length&&!browserIo.confirm([...lines,"Сохранить?"].join("\n\n")))return false;
  historyManager();
  const previousIds=new Set(group.modules.map(m=>m.id)),index=state.modules.findIndex(m=>previousIds.has(m.id));
  const rest=state.modules.filter(m=>!previousIds.has(m.id));rest.splice(Math.max(0,index),0,...result.modules);
  state.modules=rest;
  state.combinaVoids=[...(state.combinaVoids||[]).filter(v=>v.combina?.id!==group.id),...result.voids];
  if(removed.length)Object.assign(state,{customDetails:plan.customDetails,detailOverrides:plan.detailOverrides,excludedDetailIds:plan.excludedDetailIds});
  const valid=new Set(state.modules.map(m=>m.id));
  state.selectedModuleIds=(state.selectedModuleIds||[]).filter(id=>valid.has(id));
  if(!valid.has(state.shelfActiveModuleId))selectWorkspaceModule(state,result.modules[0].id);
  state.cutChecklist={strips:{},cuts:{}};
  Object.assign(visualUi,{shelfIndex:null,openingIndex:null});
  visualCommit(label);
  return true;
}
function applyBlockEdit(group,label,edit) {
  const result=applyBlocks(group,edit(blocksFromCombina(group)),label);
  return result===false?"Изменение отменено.":result;
}
function deleteProjectModules(ids=[], groupIds=[]) {
  const plan=planModuleDeletion(state,ids,groupIds);
  if(!plan.removed.length)return false;
  const names=collectCombinas(state.modules,state.combinaVoids).filter(g=>plan.removedGroups.has(g.id)).map(g=>g.name);
  const lines=[`Удалить модули (${plan.removed.length}): ${plan.removed.map(m=>m.id).join(", ")}?`];
  if(names.length)lines.push(`Целиком будут удалены изделия: ${names.join(", ")}.`);
  if(plan.openings.length)lines.push("На месте удалённых шкафов в оставшихся комбинах появятся проёмы. Другие шкафы не сдвинутся.");
  if(plan.removedCustomCount)lines.push(`Удалятся также связанные ручные детали: ${plan.removedCustomCount}.`);
  if(state.stripManualLayout)lines.push("Ручная компоновка распила будет сброшена для пересчёта деталей.");
  const known=new Set(facadeProblemLines()),broken=facadeProblemLines({...state,modules:plan.modules,combinaVoids:plan.voids}).filter(line=>!known.has(line));
  if(broken.length)lines.push(`Фасады придётся поправить, до этого экспорт будет закрыт:\n${broken.join("\n")}`);
  lines.push("Действие можно отменить в визуальном редакторе.");
  if(!browserIo.confirm(lines.join("\n\n")))return false;
  historyManager(); // Capture the pre-deletion state, even for the first edit.
  state.modules=plan.modules;
  state.combinaVoids=plan.voids;
  state.customDetails=plan.customDetails;
  state.detailOverrides=plan.detailOverrides;
  state.excludedDetailIds=plan.excludedDetailIds;
  state.stripManualLayout=null;
  const valid=new Set(state.modules.map(m=>m.id));
  state.selectedModuleIds=(state.selectedModuleIds||[]).filter(id=>valid.has(id));
  selectWorkspaceModule(state);
  state.cutChecklist={strips:{},cuts:{}};
  Object.assign(visualUi,{shelfIndex:null,openingIndex:null,advanced:false});
  pendingHistoryLabel=names.length?`Удалено изделие: ${names.join(", ")}`:`Удалены модули: ${plan.removed.map(m=>m.id).join(", ")}`;
  rerender();return true;
}
function openModuleDeletionPicker(active){
  const modal=document.createElement("div");modal.className="modal-backdrop module-deletion-modal";
  const selected=new Set(state.selectedModuleIds?.length?state.selectedModuleIds:active?[active.id]:[]);
  modal.innerHTML=`<section class="modal-panel" role="dialog" aria-modal="true" aria-label="Удаление модулей"><header class="modal-head"><h2>Удаление модулей</h2><button type="button" class="icon-button" data-delete-close aria-label="Закрыть">×</button></header><p>Отметьте шкафы. В комбине их места станут проёмами; если удалить все шкафы, удалится вся комбина.</p><form><div class="module-deletion-list">${state.modules.map(m=>`<label><input type="checkbox" name="module" value="${escapeHtml(m.id)}" ${selected.has(m.id)?"checked":""}><span><strong>${escapeHtml(m.id)}</strong> ${escapeHtml(m.combina?.name||"Отдельный шкаф")}<small>${m.width_mm} × ${m.height_mm} × ${m.depth_mm} мм</small></span></label>`).join("")}</div><div class="modal-form-actions"><button type="button" class="button button-light" data-delete-close>Отмена</button><button type="submit" class="button button-light button-delete">Удалить выбранные</button></div></form></section>`;
  document.body.append(modal);
  const form=modal.querySelector("form"),submit=form.querySelector('[type="submit"]');
  const checked=()=>[...form.querySelectorAll('input:checked')].map(e=>e.value);
  const sync=()=>{const n=checked().length;submit.disabled=!n;submit.textContent=`Удалить выбранные (${n})`;};
  sync();form.addEventListener("change",sync);
  form.addEventListener("submit",e=>{e.preventDefault();if(deleteProjectModules(checked()))modal.remove();});
  modal.querySelectorAll("[data-delete-close]").forEach(b=>b.onclick=()=>modal.remove());
  modal.addEventListener("keydown",e=>{if(e.key==="Escape")modal.remove();});
  modal.querySelector('input:checked')?.focus();
}
const combinaViewModes=new Map();
function refreshCombinaOverviews() {
  renderCombinaOverviews({host:elements.combinaOverviews,groups:collectCombinas(state.modules,state.combinaVoids),
    thickness:state.materialThickness_mm,geometry:combinaGeometry,onEdit:openCombina,onBlocks:openBlocks,onPicture:openPicture,onFronts:openCombinaFronts,onFrontsSheet:openCombinaFrontsSheet,
    renderFronts:group=>renderCombinaFrontsSvg(group,{project:state,thickness:state.materialThickness_mm,geometry:combinaGeometry}),
    renderFrontTable:group=>group.fronts||group.boards||group.trim?.enabled||group.modules.some(isFrontMaterial)?renderFrontPartsTable(combinaFrontSummary(group)):"",onOpen:openModuleCard,
    viewMode:group=>combinaViewModes.get(group.id)||"front",
    fronts3d:visualUi.fronts3d,onFronts3d(on){visualUi.fronts3d=on;refreshCombinaOverviews();},
    renderIsometric:group=>renderCombinaIsometric(group,{project:state,settings:drawerSlideCalculationSettings(state.drawerSlideSystem),interactive:true,fronts:visualUi.fronts3d}),
    onViewChange(id,mode){combinaViewModes.set(id,["3d","fronts"].includes(mode)?mode:"front");refreshCombinaOverviews();},
    onRename(id,name){
      if(!renameCombina(state,id,name))return false;
      rerender();
      return true;
    },
    onDelete(id){deleteProjectModules([],[id]);},
    onDissolve(id){
      if(!browserIo.confirm("Разъединить конструкцию? Все корпуса и их параметры останутся в проекте как отдельные модули."))return;
      state.modules.filter(m=>m.combina?.id===id).forEach(withoutCombina);
      state.combinaVoids=(state.combinaVoids||[]).filter(v=>v.combina?.id!==id);
      rerender();
    }});
}


function openCombinaFronts(groupId,{moduleId="",kind=""}={}){
  const group=collectCombinas(state.modules,state.combinaVoids).find(g=>g.id===groupId);
  if(group)showFrontsWizard(group,state,{moduleId,kind,onEditBreakdown(){openCombina(groupId);}});
}
/** Двери одного корпуса. Отдельный шкаф становится изделием из одного корпуса, только когда фасады сохранили. */
function openModuleFronts(module,kind=""){
  if(module.combina){openCombinaFronts(module.combina.id,{moduleId:module.id,kind});return;}
  if(module.qty>1){browserIo.alert("Двери считаются для одного шкафа. Поставьте количество 1.");return;}
  const id=`combina:${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
  const project={...state,modules:state.modules.map(m=>m.id===module.id?combinaFromModule(m,id):m)};
  showFrontsWizard(collectCombinas(project.modules,project.combinaVoids).find(g=>g.id===id),project,{moduleId:module.id,kind,trimByDefault:false});
}
function showFrontsWizard(group,project,options){
  openCombinaFrontsWizard({documentRef:document,group,project,settings:drawerSlideCalculationSettings(state.drawerSlideSystem),...options,
    onApply(result){
      state.modules=result.modules;
      state.combinaVoids=result.voids;
      state.cutChecklist={strips:{},cuts:{}};
      combinaViewModes.set(group.id,"fronts");
      visualUi.view="fronts";
      pendingHistoryLabel=`Фасады: ${group.name}`;
      rerender();
    }});
}
/** Одни закрывные планки: двери и ящики остаются как есть. */
function openCombinaTrimDialog(groupId){
  const group=collectCombinas(state.modules,state.combinaVoids).find(g=>g.id===groupId);
  if(!group)return;
  openCombinaTrim({documentRef:document,group,
    renderDrawing:preview=>renderCombinaFrontsSvg(preview,{project:state,thickness:state.materialThickness_mm,geometry:combinaGeometry}),
    onEditBreakdown(){openCombina(groupId);},
    onApply(trim){
      for(const item of [...state.modules,...(state.combinaVoids||[])])if(item.combina?.id===groupId){
        item.combina={...item.combina};
        if(trim)item.combina.trim=trim;else delete item.combina.trim;
      }
      state.cutChecklist={strips:{},cuts:{}};
      pendingHistoryLabel=`Закрывные детали: ${group.name}`;
      rerender();
    }});
}
/** Закрывные детали на А4 и их раскладка на листе материала. */
function openCombinaCover(groupId){
  if(blockInvalidFacadeExport())return;
  const group=collectCombinas(state.modules,state.combinaVoids).find(g=>g.id===groupId);
  if(!group)return;
  openCoverSheet({documentRef:document,group,project:state,settings:drawerSlideCalculationSettings(state.drawerSlideSystem),
    onPrint:html=>browserIo.printHtmlDocument(html,"cover-sheet-frame"),
    onSave(cover){
      for(const item of [...state.modules,...(state.combinaVoids||[])])if(item.combina?.id===groupId){
        item.combina={...item.combina};
        if(cover)item.combina.cover=cover;else delete item.combina.cover;
      }
      saveState(`Раскладка закрывных деталей: ${group.name}`);
    }});
}
function openCombinaFrontsSheet(groupId){
  if(blockInvalidFacadeExport())return;
  const group=collectCombinas(state.modules,state.combinaVoids).find(g=>g.id===groupId);
  if(!group?.fronts)return;
  openFrontsSheet({documentRef:document,group,project:state,settings:drawerSlideCalculationSettings(state.drawerSlideSystem),
    onPrint:html=>browserIo.printHtmlDocument(html,"fronts-sheet-frame"),
    onSave(sheet){
      for(const item of [...state.modules,...(state.combinaVoids||[])])if(item.combina?.id===groupId&&item.combina.fronts)item.combina.fronts={...item.combina.fronts,sheet};
      saveState(`Лист фасадов: ${group.name}`);
    }});
}
function combinaFrontSummary(group){
  return {rows:summarizeFrontParts(combinaFrontParts(group,state,drawerSlideCalculationSettings(state.drawerSlideSystem))),
    problems:planCombinaFronts(group, state.materialThickness_mm)?.problems||[],notes:combinaFrontNotes(group,state),hinges:combinaHinges(group,state).rows};
}

function buildLabelPdfFilename(projectName, format) {
  const safeName =
    String(projectName || "labels")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "_")
      .slice(0, 80) || "labels";
  return `${safeName}-labels-${format}.pdf`;
}

function renderLabelCanvas(settings) {
  return renderCanvasModel(buildLabelCanvasModel(settings), browserIo.createCanvas);
}

function buildLabelPdfPages(settings) {
  const modules = state.modules.map((module, index) => sanitizeModule(module, index));
  return buildLabelPages(modules, settings, {
    materialThicknessMm: state.materialThickness_mm,
    getWorkingShelfGaps: (module) => calculateWorkingShelfGaps(module).workingGaps,
    getCombinaLocation: getCombinaForModule
  });
}

function buildLabelPdfBlob(settings) {
  const config = getLabelFormatConfig(settings.format);
  const pages = buildLabelPdfPages(settings).map((pageSettings) => {
    const canvas = renderLabelCanvas(pageSettings);
    return {
      widthPt: config.widthMm * PDF_MM_TO_PT,
      heightPt: config.heightMm * PDF_MM_TO_PT,
      imageWidth: canvas.width,
      imageHeight: canvas.height,
      imageBytes: browserIo.dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.96))
    };
  });

  return encodeJpegPagesPdf(pages);
}

function buildNestingPartLabelPages(plan) {
  return buildNestingLabelPages(plan, state.projectName);
}

function renderNestingPartLabelCanvas(label) {
  return renderCanvasModel(buildNestingLabelCanvasModel(label), browserIo.createCanvas);
}

function buildNestingPartLabelsPdfBlob(plan) {
  const config = getLabelFormatConfig("50x30");
  const pages = buildNestingPartLabelPages(plan).map((label) => {
    const canvas = renderNestingPartLabelCanvas(label);
    return {
      widthPt: config.widthMm * PDF_MM_TO_PT,
      heightPt: config.heightMm * PDF_MM_TO_PT,
      imageWidth: canvas.width,
      imageHeight: canvas.height,
      imageBytes: browserIo.dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.96))
    };
  });
  return encodeJpegPagesPdf(pages);
}

function downloadNestingSheetPartLabels(sheet) {
  if (!sheet?.placements?.length || blockInvalidFacadeExport()) return;
  const safeProject = String(state.projectName || "project")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "_")
    .slice(0, 80) || "project";
  const plan = { sheets: [sheet] };
  browserIo.downloadBlob(
    buildNestingPartLabelsPdfBlob(plan),
    `${safeProject}_sheet-${sheet.sheetNo}_parts-labels-50x30.pdf`
  );
}

function buildModulePdfPage(module) {
  const hasShelves = moduleSupportsShelves(module) && module.shelves_count > 0;
  const hasGuides = moduleSupportsShelves(module) && module.shelfGuidesEnabled && module.shelfGuides.length > 0;
  const drilling = (hasShelves || hasGuides || hangerOpeningIndices(module).length) ? calculateShelfDrilling(module, state) : null;
  const group=getCombinaForModule(module);
  return renderProjectModulePdfPage({
    module,
    locationSvg:group?renderCombinaSvg(group,{thickness:state.materialThickness_mm,selectedId:module.id,compact:true}):"",
    moduleSvg: moduleThumbnail(module),
    sideSvg: drilling ? renderShelfSidePreviewSvg(module) : "",
    drilling,
    gaps: hasShelves ? calculateWorkingShelfGaps(module).workingGaps : [],
    supportsShelves: moduleSupportsShelves(module),
    supportsPartitions: moduleSupportsInterior(module)
  });
}

function combinaFrontsPdfPage(group){
  if(!group.fronts&&!group.boards&&!group.trim?.enabled&&!group.modules.some(isFrontMaterial))return "";
  return `<section class="pdf-page pdf-combina-page pdf-fronts-page"><div class="pdf-page-head"><div><div class="pdf-kicker">${group.fronts?"Фасады и планки":group.modules.some(isFrontMaterial)?"Закрывные детали":"Планки и щиты"}</div><h1>${escapeHtml(group.name)}</h1></div></div><style>.pdf-fronts-drawing svg{display:block;width:100%;height:125mm;margin-bottom:5mm}</style><div class="pdf-fronts-drawing">${renderCombinaFrontsSvg(group,{project:state,thickness:state.materialThickness_mm,geometry:combinaGeometry})}</div>${renderFrontPartsTable(combinaFrontSummary(group),{pdf:true})}</section>`;
}

function buildProjectPdfHtml(options = state.pdfSettings) {
  const settings = sanitizePdfSettings(options);
  const details = calculateDetails();
  const groupPages = collectCombinas(state.modules,state.combinaVoids).map(group=>`<section class="pdf-page pdf-combina-page"><div class="pdf-page-head"><div><div class="pdf-kicker">Составное изделие</div><h1>${escapeHtml(group.name)}</h1><p>${group.width} × ${group.height} × ${combinaDepth(group)} мм${group.trim?.enabled?` · с планками ${combinaOuterDimensions(group).width} × ${combinaOuterDimensions(group).height} × ${combinaOuterDimensions(group).depth} мм`:""}</p></div></div><div class="pdf-combina-drawing">${renderCombinaSvg(group,{thickness:state.materialThickness_mm,geometry:combinaGeometry})}</div></section>${combinaFrontsPdfPage(group)}`).join("");
  const modulePages = settings.modules ? groupPages + state.modules.map(module => buildModulePdfPage(module) + renderSectionShelvesPdfPage(module, state)).join("") : "";
  const drillingPages = renderProjectDrillingPages(state,{geometry:combinaGeometry,selected:settings.drilling});
  return renderProjectPdfHtml({ project: state, details, settings, modulePages, drillingPages });
}

function getExportValidationIssues() {
  const details = calculateDetails();
  const issues = [...validateProject()];
  const usableLength = Math.max(0, state.strip.length_mm - state.strip.trimEdge_mm * 2);
  details.stripPieces.forEach((piece) => {
    if (piece.cutLength_mm > usableLength) {
      issues.push(`${piece.moduleId}: ${piece.partName} (${piece.cutLength_mm} мм) длиннее полезной полосы ${usableLength} мм.`);
    }
  });
  details.allItems.forEach((item) => {
    if (item.width_mm <= 0 || item.height_mm <= 0) {
      issues.push(`${item.moduleId}: ${item.partName} имеет невозможный размер ${item.width_mm} × ${item.height_mm} мм.`);
    }
  });
  state.customDetails.forEach((item) => {
    if (!String(item.partName || "").trim()) issues.push("У пользовательской детали не заполнено название.");
  });
  return Array.from(new Set(issues));
}

function getExportValidationWarnings() {
  const details = calculateDetails();
  const warnings = [];
  const excludedCount = details.allItems.filter((item) => !isGeneratedBackPanel(item) && !isDetailIncluded(item.id)).length;
  if (excludedCount) warnings.push(`Исключено из расчета отдельных деталей: ${excludedCount}.`);
  Object.entries(sanitizeDetailGroupEnabled(state.detailGroupEnabled)).forEach(([key, enabled]) => {
    if (!enabled) warnings.push(`Отключена группа деталей: ${{ horizontal: "горизонтальные", vertical: "вертикальные", custom: "пользовательские" }[key]}.`);
  });
  return warnings;
}

function openPdfModal() {
  if (!state.modules.length) {
    browserIo.alert("Сначала добавьте модуль.");
    return;
  }
  const settings = sanitizePdfSettings(state.pdfSettings);
  Object.entries(settings).forEach(([key, checked]) => {
    const input = elements.pdfModalForm.elements.namedItem(key);
    if (input) input.checked = checked;
  });
  const issues = getExportValidationIssues();
  const warnings = getExportValidationWarnings();
  elements.pdfValidation.hidden = issues.length === 0 && warnings.length === 0;
  elements.pdfValidation.innerHTML = [
    issues.length ? `<strong>Исправьте перед экспортом:</strong><ul>${issues.map((issue) => `<li>${escapeHtml(issue)}</li>`).join("")}</ul>` : "",
    warnings.length ? `<strong>Проверьте состав:</strong><ul>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("")}</ul>` : ""
  ].join("");
  elements.pdfModalForm.querySelector('[type="submit"]').disabled = issues.length > 0;
  elements.pdfModal.hidden = false;
}

function openLabelModal() {
  if (!state.modules.length) {
    browserIo.alert("Сначала добавьте модуль.");
    return;
  }

  const settings = sanitizeLabelSettings(state.labelSettings);
  elements.labelCompanyName.value = settings.companyName;
  elements.labelCompanyDescription.value = settings.companyDescription;
  elements.labelProjectName.value = state.projectName || DEFAULTS.projectName;
  elements.labelFormat.value = settings.format;
  elements.labelModal.hidden = false;
}

function closeLabelModal() {
  if (elements?.labelModal) {
    elements.labelModal.hidden = true;
  }
}

function exportLabelPdfFromForm() {
  if (!state.modules.length) {
    browserIo.alert("Сначала добавьте модуль.");
    return;
  }

  const labelSettings = sanitizeLabelSettings({
    companyName: elements.labelCompanyName.value,
    companyDescription: elements.labelCompanyDescription.value,
    format: elements.labelFormat.value
  });
  const projectName = String(elements.labelProjectName.value || state.projectName || DEFAULTS.projectName).trim();
  state.labelSettings = labelSettings;
  state.projectName = projectName || DEFAULTS.projectName;
  saveState();
  elements.projectName.value = state.projectName;
  elements.companyName.value = labelSettings.companyName;
  elements.companyDescription.value = labelSettings.companyDescription;

  try {
    const blob = buildLabelPdfBlob({
      ...labelSettings,
      projectName: state.projectName
    });
    browserIo.downloadBlob(blob, buildLabelPdfFilename(state.projectName, labelSettings.format));
    closeLabelModal();
  } catch (error) {
    console.error(error);
    browserIo.alert("Не удалось скачать PDF этикеток.");
  }
}


function renderSummary() {
  renderProjectSummaryFeature({
    host: elements?.summaryGrid,
    model: buildProjectSummaryViewModel(state.modules),
    onOpenModule: (moduleId) => {
      const card = Array.from(elements.modulesList.querySelectorAll(".module-card"))
        .find((candidate) => candidate.dataset.moduleId === moduleId);
      if (!card) return;
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.remove("module-card-highlight");
      browserIo.nextFrame(() => card.classList.add("module-card-highlight"));
    }
  });
}

function renderWarnings(warnings) {
  const badge = document.querySelector("#warnings-count");
  if (badge) {
    badge.textContent = String(warnings.length);
    // В пустом проекте о первом модуле уже говорит подсказка в списке.
    badge.hidden = warnings.length === 0 || state.modules.length === 0;
  }
  renderWarningsFeature({
    host: elements?.warningsList,
    model: buildWarningsViewModel(warnings)
  });
}

function renderDetails(items) {
  const usableLength = Math.max(0, state.strip.length_mm - state.strip.trimEdge_mm * 2);
  const model = buildDetailsTableViewModel(items, {
    excludedDetailIds: state.excludedDetailIds,
    detailGroupEnabled: state.detailGroupEnabled,
    detailOverrides: state.detailOverrides,
    usableLength_mm: usableLength
  });
  const persistAndRefresh = () => {
    saveState();
    refreshCalculatedViews();
  };
  renderDetailsTable({
    bodyHost: elements?.detailsBody,
    backPanelsHost: elements?.backPanelsSection,
    model,
    bindTap,
    onToggle: (detailId, included) => {
      setDetailIncluded(detailId, included);
      persistAndRefresh();
    },
    onRemove: (detailId) => {
      state.customDetails = (state.customDetails || []).filter((detail) => detail.id !== detailId);
      setDetailIncluded(detailId, true);
      persistAndRefresh();
    },
    onCommit: (detailId, field, value) => {
      const detail = items.find((candidate) => candidate.id === detailId);
      if (!detail) return;
      updateDetailValue(detail, field, value);
      persistAndRefresh();
    },
    onStep: (detailId, value, step) => {
      const detail = items.find((candidate) => candidate.id === detailId);
      if (!detail) return;
      updateDetailValue(detail, "qty", clampNumber(value, 1) + clampNumber(step, 0));
      persistAndRefresh();
    },
    onReset: (detailId) => {
      delete state.detailOverrides?.[detailId];
      persistAndRefresh();
    }
  });
}

function renderStripSummary(requirements) {
  renderStripSummaryFeature({
    host: elements?.stripSummary,
    model: buildStripSummaryViewModel(requirements)
  });
}

function renderStripComparison(pieces) {
  renderStripComparisonFeature({
    host: elements?.stripComparison,
    model: buildStripComparisonViewModel(pieces, state.strip),
    onSelectMode: (mode) => {
      state.strip.layoutMode = normalizeStripLayoutMode(mode);
      rerender();
    }
  });
}

function buildNestingFileName(sheet) {
  const project = String(state.projectName || "project")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "_")
    .slice(0, 60) || "project";
  const depth = sheet.minDepth_mm && sheet.minDepth_mm !== sheet.depth_mm
    ? `${round1(sheet.minDepth_mm)}-${round1(sheet.depth_mm)}`
    : round1(sheet.depth_mm);
  return `${project}_depth-${depth}_sheet-${sheet.sheetNo}.svg`;
}

function downloadNestingDxf(sheet) {
  const ids = new Set(sheet.placements.map(part => part.moduleId));
  if (blockInvalidDrillingExport(state.modules.filter(module => ids.has(module.id)))) return;
  try {
    const blob = new Blob([renderNestingDxf(sheet)], { type: "application/dxf" });
    browserIo.downloadBlob(blob, buildNestingFileName(sheet).replace(/\.svg$/, ".dxf"));
  } catch (error) {
    browserIo.alert("Не удалось создать DXF. " + error.message);
  }
}

function downloadNestingSheet(sheet) {
  if (blockInvalidDrillingExport(state.modules, { drilling: sanitizeNestingSettings(state.nesting).exportLayers.drilling })) return;
  const blob = new Blob([renderNestingSvg(sheet, { modules: state.modules, layers: sanitizeNestingSettings(state.nesting).exportLayers })], { type: "image/svg+xml;charset=utf-8" });
  browserIo.downloadBlob(blob, buildNestingFileName(sheet));
}

function downloadAllNestingSheets(plan, withoutCutLines = false) {
  if (!plan?.sheets?.length) return;
  const project = String(state.projectName || "project")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "_")
    .slice(0, 60) || "project";
  const configuredLayers = sanitizeNestingSettings(state.nesting).exportLayers;
  const layers = withoutCutLines ? withoutNestingCutLines(configuredLayers) : configuredLayers;
  if (blockInvalidDrillingExport(state.modules, { drilling: layers.drilling })) return;
  const blob = new Blob([renderCombinedNestingSvg(plan, { modules: state.modules, layers })], { type: "image/svg+xml;charset=utf-8" });
  browserIo.downloadBlob(blob, `${project}_nesting-all.svg`);
}

function downloadSheetPartsSvg() {
  if (!latestNestingPieces.length || blockInvalidDrillingExport()) return;
  const project = String(state.projectName || "project")
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "_")
    .slice(0, 60) || "project";
  const plan = planSheetNesting(latestNestingPieces, { toolDiameter_mm: sanitizeNestingSettings(state.nesting).toolDiameter_mm });
  if (plan.sheets.length > 1) {
    plan.sheets.forEach((sheet) => {
      const blob = new Blob([renderSheetPartsSvg(sheet)], { type: "image/svg+xml;charset=utf-8" });
      browserIo.downloadBlob(blob, `${project}_all-parts_sheet-${sheet.sheetNo}.svg`);
    });
  } else if (plan.sheets.length === 1) {
    const blob = new Blob([renderSheetPartsSvg(plan.sheets[0])], { type: "image/svg+xml;charset=utf-8" });
    browserIo.downloadBlob(blob, `${project}_all-parts.svg`);
  }
  if (plan.warnings.length) browserIo.alert(plan.warnings.join("\n"));
}

function renderNesting(pieces) {
  if (!elements?.nestingLayouts) return;
  const filters = sanitizeNestingSettings(state.nesting).filters;
  const filteredPieces = pieces.filter((piece) => filters[getNestingPieceFilterKey(piece)] !== false);
  const plan = planNesting(filteredPieces, sanitizeNestingSettings(state.nesting));
  latestNestingPlan = plan;
  latestNestingPieces = filteredPieces;
  renderNestingFeature({
    summaryHost: elements.nestingSummary,
    layoutsHost: elements.nestingLayouts,
    downloadButton: elements.downloadNestingSvg,
    downloadNoLinesButton: elements.downloadNestingSvgNoLines,
    downloadSheetPartsButton: elements.downloadSheetPartsSvg,
    model: buildNestingViewModel(plan),
    modules: state.modules,
    renderSvg: (sheet, options) => renderNestingSvg(sheet, { ...options, preview: true, layers: { ...sanitizeNestingSettings(state.nesting).exportLayers, labels: true, individualContours: true } }),
    onDownloadLabels: downloadNestingSheetPartLabels,
    onDownloadSvg: downloadNestingSheet,
    onDownloadDxf: downloadNestingDxf,
    onOpenPreview: (title, markup) => previewLightbox.open(`${state.projectName} · ${title}`, markup, { printable: true })
  });
}

function ensureCutChecklist() {
  state.cutChecklist = sanitizeCutChecklist(state.cutChecklist);
  return state.cutChecklist;
}

function createNewDrawer(module, order) {
  const depth = defaultDrawerSlideLength(module.type, getWorkingDepth(module), drawerSlideBaseSystem(state.drawerSlideSystem));
  if (depth === null) {
    browserIo.alert("Для этого модуля нет направляющей подходящей длины.");
    return null;
  }
  const type = state.drawerSlideSystem === DRAWER_SLIDE_BLUM_TANDEM ? DRAWER_TYPE_BLUM_TANDEM : "low";
  return sanitizeDrawer({ id: `drawer-${Date.now().toString(36)}`, depth_mm: depth, type, qty: 1, order }, module.drawers.length, state.drawerSlideSystem);
}

function renderDrawerWorkspace({moduleListHost=elements?.drawerModuleList,editorHost=elements?.drawerWorkspaceEditor,embedded=false}={}) {
  if (!moduleListHost || !editorHost) return;
  const selectedId=selectWorkspaceModule(state);
  const activeModule = state.modules.find((module) => module.id === selectedId) || null;
  const slideSystem = drawerSlideBaseSystem(state.drawerSlideSystem);
  const guidePlan = activeModule && moduleSupportsDrawers(activeModule) && drawerGuideSlots(activeModule,state,drawerSlideCalculationSettings(state.drawerSlideSystem));
  const calculationSettings=drawerSlideCalculationSettings(state.drawerSlideSystem);
  const model = buildDrawerWorkspaceViewModel({
    drawerSet: activeModule ? describeDrawerSet(activeModule,state,calculationSettings,guidePlan?.slots) : [],
    // На общей сетке изделия зазоры задаёт мастер фасадов, а не отдельный корпус.
    gapScopes: activeModule && !isManagedFront(activeModule) ? linkedGapScopes(activeModule,state) : [],
    setError: activeModule ? relinkDrawerSet(activeModule,state,calculationSettings).error : "",
    sections: activeModule ? moduleSections(activeModule,state.materialThickness_mm) : [],
    drawerSection: drawerSectionIndex(activeModule),
    sectionError: activeModule ? drawerSectionProblem(activeModule) : "",
    guidePlan, thickness:state.materialThickness_mm,
    thumbnail: embedded?undefined:moduleThumbnailWithLocation,
    modules: embedded?(activeModule?[activeModule]:[]):state.modules,
    activeModuleId: state.drawerActiveModuleId,
    slideSystem,
    slideLabel: drawerSlideLabel(state.drawerSlideSystem),
    customSystem: supportsMediumDrawer(state.drawerSlideSystem),
    getTypeLabel: getModuleTypeLabel,
    calculateParts: (_width, drawer, system) => calculateDrawerPartsDomain(drawerSpace(activeModule,state.materialThickness_mm).width, drawer, system, drawerSlideCalculationSettings(state.drawerSlideSystem))
  });
  if (elements.drawerWorkspaceSummary) elements.drawerWorkspaceSummary.textContent = `${model.totalDrawers} ${drawerNoun(model.totalDrawers)}`;
  const refreshWorkspace = () => {
    if (activeModule) syncMainModuleCard(activeModule);
    saveState();
    refreshCalculatedViews();
  };
  const currentModule = () => state.modules.find((module) => module.id === state.drawerActiveModuleId && moduleSupportsDrawers(module));
  const normalizeDrawerOrder = (module) => {
    module.drawers.forEach((drawer, index) => { drawer.order = index + 1; });
  };
  renderDrawerWorkspaceFeature({
    moduleListHost,
    editorHost,
    model,
    callbacks: {
      onSelectModule(moduleId) {
        selectWorkspaceModule(state,moduleId);
        saveState();
        renderDrawerWorkspace();
        revealWorkspaceSelection();
      },
      onImportGuides() {
        const module = currentModule();
        if (!module || !guidePlan?.slots) return;
        const prototype = createNewDrawer(module,1);
        if (!prototype) return;
        const slots = guidePlan.slots;
        if (module.drawers.length && !browserIo.confirm(`Заменить ящики модуля ${module.id} (${countDrawers(module)} шт.) по присадке? Будет создано ${slots.length} шт. Текущие размеры ящиков будут заменены. Присадка сохранится.`)) return;
        module.drawers = slots.map((slot,i) => ({
          ...prototype, id:prototype.id+"-"+i, order:i+1,
          ...(prototype.type===DRAWER_TYPE_BLUM_TANDEM ? {height_mm:Math.max(30,Math.min(150,slot.available))} : {})
        }));
        refreshWorkspace();
      },
      onSection(index) {
        const module = currentModule();
        if (!module) return;
        module.drawerSection = index;
        state.cutChecklist = {strips:{},cuts:{}};
        refreshWorkspace();
      },
      onDrawerSet() {
        const module = currentModule();
        if (module) openDrawerSet(module, embedded ? visualUi.openingIndex : null);
      },
      onFacadeHeight(index, height) {
        const module = currentModule();
        if (!module) return;
        const changed = changeLinkedFacadeHeight(module, state, calculationSettings, index, height);
        if (changed !== true) browserIo.alert(changed);
        refreshWorkspace();
      },
      onGap(openingIndex, key, value) {
        const module = currentModule();
        if (!module) return;
        const changed = changeLinkedGaps(module, state, calculationSettings, openingIndex, { [key]: value });
        if (changed !== true) browserIo.alert(changed);
        refreshWorkspace();
      },
      onLink(index, enabled) {
        const module = currentModule();
        if (!module) return;
        const changed = setDrawerFacadeLink(module, state, calculationSettings, index, enabled);
        if (changed !== true) browserIo.alert(changed);
        refreshWorkspace();
      },
      onFit(index) {
        const module = currentModule();
        const drawer = module?.drawers?.[index];
        const suggestion = module && describeDrawerSet(module, state, calculationSettings, guidePlan?.slots)[index]?.suggestion;
        if (!drawer || !suggestion) return;
        delete drawer.rearHeight_mm;
        Object.assign(drawer, suggestion);
        if (drawer.facadeLink) delete drawer.facadeLink.side;
        refreshWorkspace();
      },
      onAdd() {
        const module = currentModule();
        if (!module) return;
        const drawer = createNewDrawer(module, module.drawers.length + 1);
        if (!drawer) return;
        const section = module.drawers.length ? null : defaultDrawerSection(module, state.materialThickness_mm);
        if (section !== null) module.drawerSection = section;
        module.drawers.push(drawer);
        refreshWorkspace();
      },
      onCommit(index, field, value) {
        const module = currentModule();
        const drawer = module?.drawers?.[index];
        if (!drawer) return;
        // A blur without an edit must not turn an automatic side into a manual one.
        if (value === String(drawer[field] ?? "")) return;
        if (drawer.facadeLink) {
          if (field === "qty") delete drawer.facadeLink;
          else drawer.facadeLink[field === "depth_mm" ? "depth" : "side"] = false;
        }
        if (field === "depth_mm") drawer.depth_mm = round1(Math.max(1, clampNumber(value, 550)));
        else if (field === "height_mm") drawer.height_mm = round1(Math.max(30, clampNumber(value, 150)));
        else if (field === "rearHeight_mm") {
          if (Number.isFinite(Number(value)) && Number(value)>=0.1) drawer.rearHeight_mm=round1(Number(value));
          else delete drawer.rearHeight_mm;
        }
        else if (field === "qty") drawer.qty = positiveInteger(value, 1);
        else { delete drawer.rearHeight_mm; drawer.type = sanitizeDrawerType(value, state.drawerSlideSystem); }
        refreshWorkspace();
      },
      onStep(index, step) {
        const module = currentModule();
        if (!module?.drawers?.[index]) return;
        module.drawers[index].qty = positiveInteger(module.drawers[index].qty + step, 1);
        if (module.drawers[index].qty > 1) delete module.drawers[index].facadeLink;
        refreshWorkspace();
      },
      onDelete(index) {
        const module = currentModule();
        if (!module?.drawers?.[index]) return;
        removeLinkedDrawer(module, state, calculationSettings, index);
        normalizeDrawerOrder(module);
        refreshWorkspace();
      },
      onDuplicate(index) {
        const module = currentModule();
        const source = module?.drawers?.[index];
        if (!source) return;
        module.drawers.splice(index + 1, 0, sanitizeDrawer({ ...source, facadeLink: null, id: `drawer-${Date.now().toString(36)}`, order: index + 2 }, index + 1, state.drawerSlideSystem));
        normalizeDrawerOrder(module);
        refreshWorkspace();
      },
      onMove(index, direction) {
        const module = currentModule();
        const target = index + direction;
        if (!module?.drawers?.[index] || target < 0 || target >= module.drawers.length) return;
        [module.drawers[index], module.drawers[target]] = [module.drawers[target], module.drawers[index]];
        // The place in the cabinet keeps its facade; the moved box keeps its chosen side.
        const [first, second] = [module.drawers[index], module.drawers[target]], links = [second.facadeLink, first.facadeLink];
        [first, second].forEach((drawer, i) => {
          if (links[i]) drawer.facadeLink = { ...links[i], side: false };
          else delete drawer.facadeLink;
        });
        normalizeDrawerOrder(module);
        refreshWorkspace();
      }
    }
  });
}

function syncModuleSummary(module, card) {
  const edit = card.querySelector(".module-expand");
  if (edit) edit.textContent = `${module.width_mm} × ${module.height_mm} × ${module.depth_mm} мм · ${module.shelves_count + countSectionShelves(module)} пол. · ${countDrawers(module)} ящ.`;
  const material = card.querySelector(".module-material");
  if (material) {
    const own = Object.keys(copyModuleMaterial(module)).length > 0;
    material.textContent = own ? `Материал · ${displayMaterial(moduleMaterial(module,state).label).replace("Толщина ","")}` : "Материал";
    material.classList.toggle("is-own", own);
  }
}

/** Редкая настройка: вставка в нишу или её облицовка из другой плиты. */
function editModuleMaterial(id) {
  const module=state.modules.find(m=>m.id===id);
  if(!module)return;
  openModuleMaterial({documentRef:document,module,project:state,onApply(next){
    const draft={...module};delete draft.boardMaterial;delete draft.boardThickness_mm;
    Object.assign(draft,copyModuleMaterial(next));
    const t=moduleThickness(draft,state);
    if(module.width_mm<=2*t||module.height_mm<=2*t)return "При такой толщине корпус не помещается в свои размеры.";
    historyManager();
    const index=state.modules.indexOf(module);
    state.modules[index>=0?index:state.modules.findIndex(m=>m.id===id)]=draft;
    state.cutChecklist={strips:{},cuts:{}};
    visualCommit(`Материал · ${id}`);
    browserIo.nextFrame(()=>openModuleCard(id));
    return true;
  }});
}

function syncMainModuleCard(module) {
  const card = Array.from(elements?.modulesList?.querySelectorAll?.(".module-card") || [])
    .find((candidate) => candidate.dataset.moduleId === module.id);
  if (!card) return;
  syncModuleSummary(module, card);
  const shelvesInput = card.querySelector('[data-field="shelves_count"]');
  if (shelvesInput && shelvesInput !== card.ownerDocument?.activeElement) shelvesInput.value = module.shelves_count;
  const preview = card.querySelector(".module-preview-box");
  if (preview) preview.innerHTML = moduleThumbnailWithLocation(module);
}

function checkShelfCountChange(module,count){
  if(count!==module.shelves_count&&Object.keys(module.openingFacadeSchemes||{}).length){browserIo.alert("У проёмов есть сохранённые фасады. Используйте добавление полки в свободном проёме или удалите схему фасадов перед изменением количества полок.");return false;}
  return true;
}
function renderShelfWorkspace() {
  if (!elements?.shelfModuleList || !elements?.shelfWorkspaceEditor) return;
  const selectedId=selectWorkspaceModule(state);
  const activeModule = state.modules.find((module) => module.id === selectedId) || null;
  const model = buildShelfWorkspaceViewModel({
    thumbnail: moduleThumbnailWithLocation,
    modules: state.modules,
    activeModuleId: state.shelfActiveModuleId,
    getTypeLabel: getModuleTypeLabel
  });
  const commitCount = (value) => {
    const module = state.modules.find((candidate) => candidate.id === state.shelfActiveModuleId);
    if (!module || !moduleSupportsShelves(module)) return;
    const count = nonNegativeInteger(value, 0);
    if (count === module.shelves_count) return;
    if(!checkShelfCountChange(module,count)){renderShelfWorkspace();return;}
    module.shelves_count = count;
    setHangerOpenings(module,hangerOpeningIndices(module));
    module.shelfGaps_mm = buildEqualShelfGaps(module);
    module.shelfGapLocks = Array.from({ length: module.shelves_count > 0 ? module.shelves_count + 1 : 0 }, () => false);
    ensureShelfDrillingSettings(module);
    syncMainModuleCard(module);
    saveState();
    refreshCalculatedViews();
  };
  const hosts = renderShelfWorkspaceFeature({
    moduleListHost: elements.shelfModuleList,
    editorHost: elements.shelfWorkspaceEditor,
    model,
    callbacks: {
      onSelectModule(moduleId) {
        selectWorkspaceModule(state,moduleId);
        saveState();
        renderShelfWorkspace();
        revealWorkspaceSelection();
      },
      onCountCommit: commitCount,
      onCountStep(step) {
        const module = state.modules.find((candidate) => candidate.id === state.shelfActiveModuleId);
        if (module) commitCount(Math.max(0, nonNegativeInteger(module.shelves_count, 0) + step));
      }
    }
  });
  if (activeModule) {
    renderSectionShelves(activeModule, hosts.sectionHost, renderShelfWorkspace);
    renderFacadeEditor(hosts.facadeHost, activeModule, state, () => {
      const saved = saveState();
      if (saved) {
        syncMainModuleCard(activeModule);
        refreshCombinaOverviews();
        renderDrawerWorkspace();
        const item=Array.from(elements.shelfModuleList.querySelectorAll("[data-shelf-module-id]"))
          .find(button=>button.dataset.shelfModuleId===activeModule.id);
        const preview=item?.querySelector(".workspace-module-preview");
        if (preview) preview.innerHTML=moduleThumbnailWithLocation(activeModule);
      }
      return saved;
    }, () => {
      syncMainModuleCard(activeModule);
      saveState();
      refreshCalculatedViews();
      const editor = elements.shelfWorkspaceEditor.querySelector(".facades");
      editor.open = true;
      editor.querySelector("[data-message]").textContent = "Оси перенесены в редактор направляющих.";
    }, drawerSlideCalculationSettings(state.drawerSlideSystem),{openingIndex:facadeOpeningSelections.get(activeModule.id),onScopeChange:index=>facadeOpeningSelections.set(activeModule.id,index)});
    renderShelfEditor(activeModule, hosts.shelfHost, { forceOpen: true });
    renderGuideEditor(activeModule, hosts.guideHost, { forceOpen: true });
  }
}

function renderCutPage(layouts) {
  if (!elements?.cutPageContent) return;
  const model = buildCutPageViewModel(layouts, ensureCutChecklist(), state.cutActiveWidthKey, state.strip.filters);
  state.cutActiveWidthKey = model.activeKey;
  const rerenderCut = () => {
    saveState();
    renderCutPage(layouts);
  };
  renderCutPageFeature({
    host: elements.cutPageContent,
    model,
    onSelectSection: (key) => {
      state.cutActiveWidthKey = key;
      rerenderCut();
    },
    onSetStrip: (group, inactive) => {
      state.cutChecklist = setStripInactiveView(ensureCutChecklist(), group, inactive);
      rerenderCut();
    },
    onToggleCut: (group, cutIndex) => {
      state.cutChecklist = toggleCutInactiveView(ensureCutChecklist(), group, cutIndex);
      rerenderCut();
    }
  });
}

function revealWorkspaceSelection() {
  const page=state.activePage;
  if(page!=="drawers"&&page!=="shelves")return;
  browserIo.nextFrame(()=>{
    if(state.activePage!==page)return;
    const list=page==="drawers"?elements.drawerModuleList:elements.shelfModuleList;
    const active=list?.querySelector(".is-active");
    if(!active)return;
    // Only scroll the module rail, never the editor or the entire document.
    for(const container of [list,list.closest(".drawer-workspace-modules")].filter(Boolean)){
      const r=active.getBoundingClientRect(), area=container.getBoundingClientRect();
      if(container.scrollWidth>container.clientWidth){
        if(r.left<area.left)container.scrollLeft+=r.left-area.left;
        else if(r.right>area.right)container.scrollLeft+=r.right-area.right;
      }
      if(container.scrollHeight>container.clientHeight){
        if(r.top<area.top)container.scrollTop+=r.top-area.top;
        else if(r.bottom>area.bottom)container.scrollTop+=r.bottom-area.bottom;
      }
    }
  });
}
function updateActivePage() {
  document.querySelector("#v2-demo").hidden = state.modules.length > 0;
  const emptyState = document.querySelector("#modules-empty");
  if (emptyState) emptyState.hidden = state.modules.length > 0;
  document.querySelectorAll("[data-workspace]").forEach((button) => {
    const current = ["mixer", "backs"].includes(state.activePage) ? "cut" : state.activePage;
    button.setAttribute("aria-pressed", String(button.dataset.workspace === current));
  });
  if (!elements?.mainApp || !elements?.drawerPage || !elements?.shelfPage || !elements?.cutPage || !elements?.nestingPage || !elements?.stripMixerPage) {
    return;
  }

  const isVisualPage = state.activePage === "visual";
  const visualPage = document.querySelector("#visual-page");
  if(visualPage)visualPage.hidden=!isVisualPage;
  document.body.classList.toggle("is-visual-page",isVisualPage);
  const isDrawerPage = state.activePage === "drawers";
  const isShelfPage = state.activePage === "shelves";
  const isCutPage = state.activePage === "cut";
  const isNestingPage = state.activePage === "nesting";
  const isMixerPage = state.activePage === "mixer";
  const isBackCut = state.activePage === "backs";
  const isFrontsPage = state.activePage === "fronts", frontsPage = document.querySelector("#fronts-page");
  if (frontsPage) frontsPage.hidden = !isFrontsPage;
  elements.backCutPage.hidden = !isBackCut;
  document.body.classList.toggle("is-back-cut", isBackCut);
  elements.mainApp.hidden = isVisualPage || isFrontsPage || isBackCut || isDrawerPage || isShelfPage || isCutPage || isNestingPage || isMixerPage;
  elements.drawerPage.hidden = !isDrawerPage;
  elements.shelfPage.hidden = !isShelfPage;
  elements.cutPage.hidden = !isCutPage;
  elements.nestingPage.hidden = !isNestingPage;
  elements.stripMixerPage.hidden = !isMixerPage;
  document.body.classList.toggle("is-drawer-page", isDrawerPage);
  document.body.classList.toggle("is-shelf-page", isShelfPage);
  document.body.classList.toggle("is-cut-page", isCutPage);
  document.body.classList.toggle("is-nesting-page", isNestingPage);
  document.body.classList.toggle("is-strip-mixer-page", isMixerPage);
  revealWorkspaceSelection();
}

function renderStripMaps(layouts, manualStatus = null) {
  renderStripMapsFeature({
    host: elements?.stripMaps,
    model: buildStripMapsViewModel(layouts, state.strip.filters)
  });
  const host = elements?.stripMaps;
  const manualIsActive = Boolean(state.stripManualLayout && manualStatus?.applicable !== false);
  if (elements?.stripLayoutMode) elements.stripLayoutMode.disabled = manualIsActive;
  if (elements?.cutStripLayoutMode) elements.cutStripLayoutMode.disabled = manualIsActive;
  if (elements?.stripMixerReset) elements.stripMixerReset.hidden = !state.stripManualLayout;
  if (!host || !state.stripManualLayout) return;
  const notice = host.ownerDocument.createElement("div");
  notice.className = `strip-manual-layout-notice${manualStatus?.valid === false ? " is-warning" : ""}`;
  notice.textContent = manualStatus?.applicable === false
    ? "Ручная компоновка устарела — используется автоматический расчет."
    : manualStatus?.valid === false
      ? "Ручная компоновка сохранена с ошибками. Перед распилом проверьте переполнения и буфер."
      : "Используется сохраненная ручная компоновка. Откройте «Миксер», чтобы изменить ее.";
  host.prepend(notice);
}

function refreshCalculatedViews() {
  selectWorkspaceModule(state);
  refreshCombinaOverviews();
  const projectWarnings = validateProject();
  const details = calculateDetails();
  const warnings = Array.from(new Set([...projectWarnings, ...details.warnings]));

  renderWarnings(warnings);
  renderDetails(details.allItems);
  renderSummary();
  renderStripSummary(details.stripPlanning.requirements);
  renderStripComparison(details.stripPieces);
  renderStripMaps(details.stripPlanning.layouts, details.stripManualLayoutStatus);
  renderDrawerWorkspace();
  renderShelfWorkspace();
  renderNesting(details.nestingPieces);
  renderCutPage(details.stripPlanning.layouts);
  if (state.activePage === "backs") {
    renderBackCut(elements, state, details.allItems.filter(isGeneratedBackPanel), saveState);
  }
  updateActivePage();
  if(state.activePage==="visual")renderVisualPage();
  if(state.activePage==="fronts")refreshFrontsPage();
}

function refreshFrontsPage(){
  renderFrontsPage({host:document.querySelector("#fronts-page-content"),groups:collectCombinas(state.modules,state.combinaVoids),standalone:state.modules.filter(m=>!m.combina),
    renderDrawing:group=>renderCombinaFrontsSvg(group,{project:state,thickness:state.materialThickness_mm,geometry:combinaGeometry,interactive:true}),
    renderTable:group=>group.fronts||group.boards||group.trim?.enabled||group.modules.some(isFrontMaterial)?renderFrontPartsTable(combinaFrontSummary(group)):"",
    callbacks:{fronts:(groupId,moduleId)=>openCombinaFronts(groupId,{moduleId}),trim:openCombinaTrimDialog,boards:openBlocks,sheet:openCombinaFrontsSheet,cover:openCombinaCover,picture:groupId=>openPicture(groupId,"fronts"),
      doors:id=>{const module=state.modules.find(m=>m.id===id);if(module)openModuleFronts(module);},create:()=>openCombina()}});
}

function currentVisualModule(){
  return state.modules.find(m=>m.id===selectWorkspaceModule(state))||null;
}
function openVisualPage(){
  state.activePage="visual";
  selectWorkspaceModule(state);
  saveState();
  updateActivePage();
  renderVisualPage();
  browserIo.scrollToTop();
}
function visualSelect(id,tab=visualUi.tab){
  if(!state.modules.some(m=>m.id===id))return;
  selectWorkspaceModule(state,id);
  Object.assign(visualUi,{tab,shelfIndex:null,openingIndex:null,advanced:false});
  saveState();renderVisualPage();
}
function visualCommit(label){
  pendingHistoryLabel=label;
  rerender();
}
function visualApplyDraft(group,draft,label){
  const id=group?.id||`combina:${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
  try{
    const previous=group?.modules||[];
    const compact=group?group.columns.flatMap((col,i)=>col.cells.map((c,j)=>({...c.module,combina:{...c.module.combina,column:i,row:col.cells.length-1-j}})).filter(m=>!m.empty)):[];
    const result=modulesFromCombina(draft,{id,previous:compact,thickness:state.materialThickness_mm,makeModule(created){
      const m=createDefaultModule(state.modules.length+created.length);
      m.id=createNextModuleId([...state.modules,...created]);
      m.shelves_count=0;m.shelfGaps_mm=[];m.shelfGapLocks=[];m.shelfHoleModes=[];
      return m;
    }});
    const affected=result.modules.filter(m=>{
      const old=previous.find(p=>p.id===m.id);
      return old&&(old.height_mm!==m.height_mm||old.width_mm!==m.width_mm||old.depth_mm!==m.depth_mm)&&(old.shelves_count||hasSectionShelves(old)||old.drawers?.length||old.shelfGuides?.length||old.facadeScheme);
    });
    if(group&&(affected.length||result.removed.length)&&!browserIo.confirm("Изменяются размеры настроенных корпусов. При изменении высоты зазоры пересчитываются; перепроверьте ящики, присадку и фасады. Доступна отмена. Продолжить?"))return "Изменение отменено.";
    const previousIds=new Set(previous.map(m=>m.id)),index=group?state.modules.findIndex(m=>previousIds.has(m.id)):0;
    const rest=state.modules.filter(m=>!previousIds.has(m.id));rest.splice(Math.max(0,index),0,...result.modules);state.modules=rest;
    state.combinaVoids=[...(state.combinaVoids||[]).filter(v=>v.combina?.id!==id),...result.voids];
    if(!group||!state.modules.some(m=>m.id===state.shelfActiveModuleId))selectWorkspaceModule(state,result.modules[0]?.id);
    state.cutChecklist={strips:{},cuts:{}};
    visualUi.shelfIndex=null;visualUi.openingIndex=null;
    visualCommit(label);
    return true;
  }catch(error){return error.message||"Проверьте размеры изделия.";}
}
function changeCombinaFloorBase(group,module,value){
  const base=combinaFloorModuleBase(group,module?.id);
  if(!base||!["legs","pads","body"].includes(value))return "Основание доступно только нижнему шкафу.";
  if(value===base.mode)return true;
  // Free layout keeps the outline, so the body takes the difference in base height.
  if(group.free)return applyBlockEdit(group,`Основание · ${module.id}`,blocks=>blocks.map(b=>b.id===module.id?{...b,base:value}:b));
  const draft=draftFromCombina(group,{bottomUp:true});
  // Preserve every nominal carcass height, including in opening mode.
  draft.columns[base.index].baseMode=value;
  return visualApplyDraft(group,draft,`Основание · ${module.id}`);
}
function changeModuleBase(module,value){
  if(module.combina)return changeCombinaFloorBase(getCombinaForModule(module),module,value);
  const previous=standaloneBaseMode(module);
  if(value===previous)return true;
  if((previous==="pads"||value==="pads")&&(module.shelves_count||module.drawers?.length||module.shelfGuides?.length||module.facadeScheme)&&!browserIo.confirm("При смене подпятника изменяется высота боковин и устройство дна. Проверьте полки, ящики, фасады и присадку. Продолжить?"))return "Изменение отменено.";
  if(!setStandaloneBase(module,value,state.materialThickness_mm))return "Проверьте размеры корпуса.";
  state.cutChecklist={strips:{},cuts:{}};
  visualCommit(`Основание · ${module.id}`);
  return true;
}
function visualDimensionValue(group,module,kind,index,value){
  const t=state.materialThickness_mm;
  if(!(Number.isFinite(value)&&value>0&&value<=100000))return "Введите положительный размер.";
  if(!group){
    const key=kind==="height"?"height_mm":"width_mm", n=kind==="height"?round1(value-moduleSupportHeight(module)):value;
    return visualBodyField(module,key,n);
  }
  if(group.free)return applyBlockEdit(group,`Изменён размер: ${group.name}`,blocks=>kind==="width"?resizeLayoutWidth(blocks,value)
    :kind==="height"?resizeLayoutHeight(blocks,value):resizeBlock(blocks,group.baseline[index]?.module.id,"x",value));
  const draft=draftFromCombina(group,{bottomUp:true});
  if(kind==="column"){
    if(!draft.columns[index])return "Колонка не найдена.";
    if(draft.columns.length===1){draft.width=value;draft.columns[0].width=value;}
    else {
      const c=draft.columns[index];c.width=value;c.widthLocked=true;
      if(draft.columns.every(c=>c.widthLocked)){
        const other=draft.columns.map((c,i)=>({c,i})).reverse().find(v=>v.i!==index);
        if(other){other.c.widthLocked=false;other.c.widthShare="1";}
      }
      distributeCombinaWidths(draft);
    }
  }else if(kind==="width"){
    draft.width=value;
    if(draft.columns.length===1)draft.columns[0].width=value;
    else{
      if(draft.columns.every(c=>c.widthLocked)){const c=draft.columns.at(-1);c.widthLocked=false;c.widthShare="1";}
      distributeCombinaWidths(draft);
    }
  }else if(kind==="height"){
    const delta=round1(value-group.height);
    draft.columns.forEach(c=>setCombinaColumnHeight(c,round1(combinaColumnHeight(c)+delta)));
    draft.height=Math.max(...draft.columns.map(combinaColumnHeight));
  }
  if(draft.columns.some(c=>c.width<=2*t))return "Ширина корпуса недостаточна для двух боковин.";
  return visualApplyDraft(group,draft,`Изменён размер: ${group.name}`);
}
function visualBodyField(m,key,input){
  if(!m)return "Корпус не выбран.";
  if(input===""||!Number.isFinite(Number(input)))return "Введите размер.";
  const t=moduleThickness(m,state);
  const value=round1(Number(input));
  if(["qty","partitions_count"].includes(key)){
    if(!Number.isInteger(value)||value<(key==="qty"?1:0)||value>1000)return "Введите целое допустимое число.";
    if(key==="qty"&&m.combina)return "Количество корпусов комбины изменяется через разбивку.";
    if(m[key]!==value){m[key]=value;visualCommit(`Количество · ${m.id}`);}return true;
  }
  if(!["width_mm","height_mm","depth_mm"].includes(key)||value>100000||value<=(key==="depth_mm"?0:2*t))return "Размер недостаточен.";
  if(m[key]===value)return true;
  const group=getCombinaForModule(m);
  if(group?.free)return applyBlockEdit(group,`Габариты · ${m.id}`,blocks=>{
    const block=blocks.find(b=>b.id===m.id);
    return key==="depth_mm"?blocks.map(b=>b===block?{...b,depth:value}:b):key==="width_mm"?resizeBlock(blocks,m.id,"x",value):resizeBlock(blocks,m.id,"y",blockSlotHeight(block,value));
  });
  if(group){
    if(key==="width_mm")return visualDimensionValue(group,m,"column",m.combina.column,value);
    const draft=draftFromCombina(group,{bottomUp:true}),col=draft.columns[m.combina.column],row=col?.rowIds.indexOf(m.id);
    if(!col||row<0)return "Корпус не найден в разбивке.";
    if(key==="depth_mm"){col.rowDepths=col.rows.map((_,i)=>col.rowDepths?.[i]??null);col.rowDepths[row]=value;}
    else{
      const nominal=round1(value-(m.combina.extension_mm||0));
      const diff=round1(nominal-col.rows[row]);col.rows[row]=nominal;
      if(!draft.differentHeights){
        if(row<col.rows.length-1)col.rows[col.rows.length-1]=round1(col.rows.at(-1)-diff);
        else{draft.columns.forEach(c=>{if(c!==col)setCombinaColumnHeight(c,round1(combinaColumnHeight(c)+diff));});}
      }
      draft.height=Math.max(...draft.columns.map(combinaColumnHeight));
    }
    return visualApplyDraft(group,draft,`Габариты · ${m.id}`);
  }
  if(key==="height_mm"&&(m.shelves_count||hasSectionShelves(m)||m.drawers?.length||m.shelfGuides?.length||m.facadeScheme)&&!browserIo.confirm("Высота корпуса изменится. Проверьте полки, ящики, фасады и присадку. Продолжить?"))return "Изменение отменено.";
  m[key]=value;
  if(key==="height_mm"){m.shelfGaps_mm=buildEqualShelfGaps(m);m.shelfGapLocks=m.shelfGaps_mm.map(()=>false);}
  state.cutChecklist={strips:{},cuts:{}};
  visualCommit(`Габариты · ${m.id}`);return true;
}
function visualSplit(m,kind,requested){
  const group=getCombinaForModule(m);
  if(!group)return "Сначала создайте составное изделие.";
  const draft=draftFromCombina(group,{bottomUp:true}),ci=m.combina.column,col=draft.columns[ci],ri=col?.rowIds.indexOf(m.id);
  if(!col||ri<0)return "Корпус не найден.";
  if(kind==="row"){
    const old=col.rows[ri];if(!(requested>2*state.materialThickness_mm&&old-requested>2*state.materialThickness_mm))return "Обе части должны вмещать крышку и дно.";
    col.rows.splice(ri,1,requested,round1(old-requested));
    for(const [key,defaultValue,newValue] of [["rowIds",null,null],["rowOptions",{},{}],["rowDepths",null,col.rowDepths?.[ri]??null],["emptyRows",false,false]]){
      const arr=Array.from({length:col.rows.length-1},(_,i)=>col[key]?.[i]??defaultValue);
      arr.splice(ri+1,0,newValue);col[key]=arr;
    }
  }else{
    const other=round1(col.width-requested);
    if(!(requested>2*state.materialThickness_mm&&other>2*state.materialThickness_mm))return "Обе колонки должны вмещать по две боковины.";
    col.width=requested;col.widthLocked=true;
    draft.columns.splice(ci+1,0,{width:other,widthLocked:true,widthShare:String(other),rows:[combinaColumnHeight(col)],baseMode:col.baseMode,rowIds:[null],rowOptions:[{}]});
    // Keep exact current widths; the overall width can still be changed via
    // the last free column or the original разбивка editor.
  }
  return visualApplyDraft(group,draft,`Разделён ${kind==="row"?"корпус":"столбец"} · ${m.id}`);
}
function visualShowHistory(host){
  const box=host.querySelector("[data-visual-history-host]");if(!box)return;
  box.hidden=false;
  renderVisualHistory({host:box,history:historyManager(),
    onClose(){visualUi.historyOpen=false;box.hidden=true;box.innerHTML="";},
    onRestore(id){
      if(!browserIo.confirm("Восстановить выбранное состояние проекта? Текущая версия останется в истории."))return;
      const snapshot=historyManager().restore(id);restoreVisualSnapshot(snapshot);
    },
    onCheckpoint(name){const id=historyManager().checkpoint(name);if(!id)return false;saveState();renderVisualPage();return id;}
  });
}
function toggleModuleHanger(module,index,enabled){
  const opening=visualShelfOpenings(module,state)[index];
  if(!opening)return false;
  if(enabled&&(!canFitHanger(opening)||getWorkingDepth(module)<SHELF_HOLE_DIAMETER_MM)){browserIo.alert("Для штанги нужен свободный проём выше 100 мм.");return false;}
  const rods=new Set(hangerOpeningIndices(module));
  enabled?rods.add(index):rods.delete(index);
  setHangerOpenings(module,[...rods]);
  state.cutChecklist={strips:{},cuts:{}};
  visualCommit(`${enabled?"Добавлена":"Удалена"} штанга · ${module.id}`);
  return true;
}
// Общий для визуального редактора и страницы «Полки»: какая часть открыта.
const sectionShelvesUi={open:false,index:0};
function renderSectionShelves(module,host,redraw){
  const commit=label=>{state.cutChecklist={strips:{},cuts:{}};visualCommit(`${label} · ${module.id}`);};
  renderSectionShelvesFeature({host,module,project:state,ui:sectionShelvesUi,callbacks:{
    onToggle(open){sectionShelvesUi.open=open;redraw();},
    onSelect(index){sectionShelvesUi.index=index;redraw();},
    onCount(index,count){
      if(!Number.isInteger(count)||count<0||count>MAX_SECTION_SHELVES){if(count!==-1)browserIo.alert(`Количество полок от 0 до ${MAX_SECTION_SHELVES}.`);redraw();return;}
      if(count===(sectionLayout(module,state.materialThickness_mm)[index]?.marks.length||0))return;
      setSectionShelfCount(module,index,count);commit(`Полки части ${index+1}`);
    },
    onWidth(index,width){
      if(!setSectionWidth(module,state,index,width)){browserIo.alert("Такая ширина не помещается: остальным частям не хватает места.");redraw();return;}
      commit(`Ширина части ${index+1}`);
    },
    onEqualWidths(){delete module.sectionWidths_mm;commit("Одинаковые части");},
    onMark(index,shelf,mark){
      if(!moveSectionShelf(module,state,index,shelf,mark)){browserIo.alert("Полка пересекает соседнюю деталь или выходит за границы части.");redraw();return;}
      commit(`Перемещена полка части ${index+1}`);
    },
    onMode(index,mode){setSectionShelfMode(module,index,mode);commit(`Отверстия полок части ${index+1}`);},
    onEqual(index){equalizeSectionShelves(module,index);commit(`Равные зазоры части ${index+1}`);},
    onSplit(){
      if(!splitCommonShelves(module,state)){browserIo.alert("К проёмам общих полок привязаны штанги или фасады. Сначала уберите их.");return;}
      commit("Полки перенесены в части");
    },
    onDownload:()=>downloadShelfSideSvg(module)
  }});
}
function renderVisualPage(){
  const host=document.querySelector("#visual-page");if(!host||state.activePage!=="visual")return;
  const m=currentVisualModule(), actual=m?getCombinaForModule(m):null;
  const group=actual||standaloneVisualGroup(m), history=historyManager();
  if(m&&visualUi.shelfIndex!==null&&visualUi.shelfIndex>=m.shelves_count)visualUi.shelfIndex=null;
  if(m&&visualUi.openingIndex!==null&&visualUi.openingIndex>m.shelves_count)visualUi.openingIndex=null;
  if(m)visualUi.sectionIndex=sectionShelvesUi.open?(sectionLayout(m,state.materialThickness_mm)[sectionShelvesUi.index]?sectionShelvesUi.index:0):null;
  const callbacks={
    select:visualSelect,
    fronts3d(on){visualUi.fronts3d=on;renderVisualPage();},
    view(v){visualUi.view=["3d","fronts"].includes(v)?v:"front";renderVisualPage();},
    tab(v){visualUi.tab=v;visualUi.advanced=false;if(v==="facades"&&visualUi.view==="front")visualUi.view="fronts";else if(["shelves","guides"].includes(v)&&visualUi.view==="fronts")visualUi.view="front";renderVisualPage();},
    shelf(id,index){selectWorkspaceModule(state,id);Object.assign(visualUi,{tab:"shelves",shelfIndex:index,openingIndex:null,advanced:false});saveState();renderVisualPage();},
    opening(id,index){selectWorkspaceModule(state,id);Object.assign(visualUi,{tab:visualUi.tab==="facades"?"facades":"shelves",openingIndex:index,shelfIndex:null,advanced:false});saveState();renderVisualPage();},
    hanger(index,enabled){if(!m)return;toggleModuleHanger(m,index,enabled);renderVisualPage();},
    mode(mode){if(m&&Number.isInteger(visualUi.shelfIndex)&&visualUi.shelfIndex<m.shelves_count){ensureShelfDrillingSettings(m);m.shelfHoleModes[visualUi.shelfIndex]=mode===1?1:3;visualCommit(`Отверстия полки · ${m.id}`);}},
    dimension(kind,index){
      if(!m||!group)return;
      const v=kind==="height"?group.height:kind==="column"?(group.baseline||group.columns)[index]?.width:group.width;
      openVisualDimension(document,{label:kind==="height"?"Высота от пола, без верхней планки":kind==="column"?`Ширина ${group.free?"нижнего блока":"колонки"} ${index+1}`:"Ширина корпусов, без планок",value:v,submit:n=>visualDimensionValue(actual,m,kind,index,n)});
    },
    field(key,value){
      if(!m)return;
      if(key==="shelfCount"){
        const n=Number(value);if(value===""||!Number.isInteger(n)||n<0||n>100){browserIo.alert("Количество полок от 0 до 100.");renderVisualPage();return;}
        if(n===m.shelves_count)return;
        if(!checkShelfCountChange(m,n)){renderVisualPage();return;}
        m.shelves_count=n;setHangerOpenings(m,hangerOpeningIndices(m));m.shelfGaps_mm=buildEqualShelfGaps(m);m.shelfGapLocks=m.shelfGaps_mm.map(()=>false);ensureShelfDrillingSettings(m);
        visualUi.shelfIndex=null;visualUi.openingIndex=null;visualCommit(`Количество полок · ${m.id}`);return;
      }
      if(key==="markTop"||key==="markBottom"){
        const mark=value===""?NaN:key==="markBottom"?m.height_mm-Number(value):Number(value);
        if(!moveVisualShelf(m,state,visualUi.shelfIndex,mark)){browserIo.alert("Полка пересекает соседнюю деталь или выходит за границы корпуса.");renderVisualPage();return;}
        visualCommit(`Перемещена полка ${visualUi.shelfIndex+1} · ${m.id}`);return;
      }
      const r=visualBodyField(m,key,value);if(r!==true){browserIo.alert(r);renderVisualPage();}
    },
    construction(key,value){
      if(!m)return;
      if(key==="base"){
        const r=changeModuleBase(m,value);
        if(r!==true){browserIo.alert(r);renderVisualPage();}
        return;
      }
      if(key==="align"){
        if(!m.combina)return;
        if(value==="back")m.combina.depthAlign="back";else delete m.combina.depthAlign;
        visualCommit(`Выравнивание по глубине · ${m.id}`);return;
      }
      if(key==="back"){if(value==="inherit")delete m.backPanelEnabled;else m.backPanelEnabled=value==="on";}
      if(key==="bottom"){if(!setModuleBottomPanel(m,value)){renderVisualPage();return;}state.cutChecklist={strips:{},cuts:{}};}
      if(key==="rails"&&!hasBottomPanel(m)&&[0,1,2].includes(Number(value)))m.rearRailCount=Number(value);
      visualCommit(`Конструкция · ${m.id}`);
    },
    action(action,root){
      if(action==="classic"){state.activePage="main";saveState();updateActivePage();browserIo.scrollToTop();return;}
      if(action==="create"){openVisualCreate({documentRef:document,thickness:state.materialThickness_mm,onCreate:draft=>{visualUi.tab="body";const r=visualApplyDraft(null,draft,`Создано изделие: ${draft.name}`);if(r!==true)throw new Error(r);return true;}});return;}
      if(action==="undo"){restoreVisualSnapshot(history.undo());return;}
      if(action==="redo"){restoreVisualSnapshot(history.redo());return;}
      if(action==="history"){visualUi.historyOpen=true;visualShowHistory(root);return;}
      if(action==="pdf"){openPdfModal();return;}
      if(!m)return;
      if(action==="delete-group"&&actual){deleteProjectModules([],[actual.id]);return;}
      if(action==="delete-picker"){openModuleDeletionPicker(m);return;}
      if(action==="combina-fronts"){if(actual)openCombinaFronts(actual.id,{moduleId:m.id});return;}
      if(action==="picture"){if(actual)openPicture(actual.id,visualUi.view);return;}
      if(action==="blocks"){if(actual)openBlocks(actual.id,m.id);return;}
      if(action==="drawer-set"){if(m)openDrawerSet(m,visualUi.openingIndex);return;}
      if(action==="opening-facades"){visualUi.tab="facades";renderVisualPage();return;}
      if(action==="classic-body"){openModuleCard(m.id);return;}
      if(action==="dimensions"||action==="breakdown"){if(actual)openCombina(actual.id);else{visualUi.tab="body";renderVisualPage();}return;}
      if(action==="split-row"||action==="split-column"){
        const kind=action==="split-row"?"row":"column",value=kind==="row"?round1((m.height_mm-(m.combina?.extension_mm||0))/2):round1(m.width_mm/2);
        openVisualDimension(document,{label:kind==="row"?"Высота нижней части корпуса":"Ширина левой части колонки",value,submit:n=>visualSplit(m,kind,n)});return;
      }
      if(action==="advanced-shelves"){visualUi.advanced=true;renderVisualPage();return;}
      if(action==="equal-shelves"){m.shelfGaps_mm=buildEqualShelfGaps(m);m.shelfGapLocks=m.shelfGaps_mm.map(()=>false);visualUi.openingIndex=null;visualCommit(`Равные зазоры · ${m.id}`);return;}
      if(action==="remove-shelf"&&(m.openingFacadeSchemes?.[visualUi.shelfIndex]||m.openingFacadeSchemes?.[visualUi.shelfIndex+1])){browserIo.alert("Сначала удалите схемы фасадов в соседних проёмах.");return;}
      if(action==="remove-shelf"&&removeShelfKeepingPositions(m,state.materialThickness_mm,visualUi.shelfIndex)){const label=`Удалена полка ${visualUi.shelfIndex+1} · ${m.id}`;visualUi.shelfIndex=null;visualUi.openingIndex=null;visualCommit(label);return;}
      if(action==="insert-shelf"){
        const index=Number(root.querySelector("[data-visual-gap]")?.value);
        if(m.openingFacadeSchemes?.[index]){browserIo.alert("Сначала удалите схему фасадов этого проёма.");return;}
        if(!insertVisualShelf(m,state,index)){browserIo.alert("В выбранном проёме полка не помещается.");return;}
        visualUi.shelfIndex=index;visualUi.openingIndex=null;visualCommit(`Добавлена полка · ${m.id}`);
      }
    }
  };
  const refs=renderVisualWorkspace({host,project:state,groups:collectCombinas(state.modules,state.combinaVoids),module:m,group,ui:visualUi,history,geometry:combinaGeometry,settings:drawerSlideCalculationSettings(state.drawerSlideSystem),callbacks});
  if(m&&refs?.sectionHost)renderSectionShelves(m,refs.sectionHost,renderVisualPage);
  if(m&&refs?.embedded){
    if(visualUi.tab==="drawers")renderDrawerWorkspace({moduleListHost:document.createElement("div"),editorHost:refs.embedded,embedded:true});
    else if(visualUi.tab==="facades"){
      const panel=document.createElement("div"),manual=document.createElement("div");refs.embedded.append(panel,manual);
      renderFrontsPanel(panel,{module:m,group:actual,project:state,onOpen:kind=>openModuleFronts(m,kind),onSheet:()=>openCombinaFrontsSheet(actual.id)});
      renderFacadeEditor(manual,m,state,()=>{const saved=saveState(`Фасады · ${m.id}`);syncMainModuleCard(m);refreshCombinaOverviews();renderDrawerWorkspace();renderVisualPage();return saved;},()=>{visualCommit(`Фасады и направляющие · ${m.id}`);},drawerSlideCalculationSettings(state.drawerSlideSystem),{openingIndex:visualUi.openingIndex,onScopeChange:index=>{visualUi.openingIndex=index;}});
      const details=refs.embedded.querySelector("details");if(details)details.open=visualUi.openingIndex!==null||(!!m.facadeScheme&&!isManagedFront(m));
    }else if(visualUi.tab==="guides")renderGuideEditor(m,refs.embedded,{forceOpen:true});
    else if(visualUi.tab==="shelves"){
      const back=document.createElement("button");back.type="button";back.className="button button-light";back.textContent="К полкам на чертеже";back.onclick=()=>{visualUi.advanced=false;renderVisualPage();};refs.embedded.appendChild(back);
      const inner=document.createElement("div");refs.embedded.appendChild(inner);renderShelfEditor(m,inner,{forceOpen:true});
    }
  }
  if(visualUi.historyOpen)visualShowHistory(host);
}

function withoutCombina(module) {
  // Толщина фасадов записана в изделии: отдельный шкаф запоминает её сам.
  if(module.combina&&isFrontMaterial(module))module.boardThickness_mm=moduleThickness(module,state);
  delete module.combina;
  delete module.front;
  return module;
}

function cloneModuleWithNewId(module) {
  const clone = withoutCombina(sanitizeModule(module, state.modules.length));
  clone.id = createNextModuleId(state.modules);
  clone.shelfGaps_mm = Array.isArray(module.shelfGaps_mm) ? [...module.shelfGaps_mm] : [];
  clone.shelfGapLocks = Array.isArray(module.shelfGapLocks) ? [...module.shelfGapLocks] : [];
  clone.shelfHoleModes = Array.isArray(module.shelfHoleModes) ? [...module.shelfHoleModes] : [];
  setHangerOpenings(clone,hangerOpeningIndices(module));
  clone.shelfGuides = Array.isArray(module.shelfGuides)
    ? module.shelfGuides.map((guide, index) => sanitizeShelfGuide(guide, index))
    : [];
  return clone;
}

function setInputError(input, message = "") {
  if (!input) return;
  input.classList.toggle("input-invalid", Boolean(message));
  input.setAttribute("aria-invalid", message ? "true" : "false");
  const host = input.closest?.(".field") || input.parentElement;
  let error = host?.querySelector(":scope > .field-error");
  if (!message) {
    error?.remove();
    return;
  }
  if (!error) {
    error = document.createElement("div");
    error.className = "field-error";
    host?.appendChild(error);
  }
  error.textContent = message;
}

function applyModuleFieldValidation(card, module) {
  const usableLength = Math.max(0, state.strip.length_mm - state.strip.trimEdge_mm * 2);
  const widthInput = card.querySelector('[data-field="width_mm"]');
  const heightInput = card.querySelector('[data-field="height_mm"]');
  const depthInput = card.querySelector('[data-field="depth_mm"]');
  const qtyInput = card.querySelector('[data-field="qty"]');
  setInputError(widthInput, module.width_mm <= moduleThickness(module,state) * 2 ? "Недостаточно для двух боковин" : module.width_mm > usableLength ? `Превышает полезную длину ${usableLength} мм` : "");
  setInputError(heightInput, module.height_mm <= moduleThickness(module,state) * 2 ? "Недостаточно для дна и крыши" : module.height_mm > usableLength ? `Превышает полезную длину ${usableLength} мм` : "");
  setInputError(depthInput, getWorkingDepth(module) <= 0 ? "Рабочая глубина должна быть больше 0" : "");
  setInputError(qtyInput, module.qty < 1 ? "Количество должно быть больше 0" : "");
}

function renderModuleTools() {
  const validIds = new Set(state.modules.map((module) => module.id));
  state.selectedModuleIds = (state.selectedModuleIds || []).filter((id) => validIds.has(id));
  const count = state.selectedModuleIds.length;
  elements.bulkSelectedCount.textContent = `Выбрано: ${count}`;
  // Панели показываем, только когда с ними есть что делать.
  const bulkToolbar = document.querySelector("#bulk-toolbar");
  if (bulkToolbar) bulkToolbar.hidden = count === 0;
  const moduleTools = document.querySelector(".module-tools");
  if (moduleTools) moduleTools.hidden = state.moduleTemplates.length === 0;
  document.querySelector("#main-app")?.classList.toggle("has-module-selection", count > 0);
  elements.bulkApply.disabled = count === 0;
  elements.bulkClear.disabled = count === 0;
  elements.bulkDelete.disabled = count === 0;

  const selectedTemplate = elements.moduleTemplateSelect.value;
  elements.moduleTemplateSelect.innerHTML = state.moduleTemplates.length
    ? state.moduleTemplates.map((template) => `<option value="${escapeHtml(template.id)}">${escapeHtml(template.name)}</option>`).join("")
    : `<option value="">Нет сохраненных шаблонов</option>`;
  if (state.moduleTemplates.some((template) => template.id === selectedTemplate)) {
    elements.moduleTemplateSelect.value = selectedTemplate;
  }
  elements.addFromTemplate.disabled = state.moduleTemplates.length === 0;
  elements.deleteTemplate.disabled = state.moduleTemplates.length === 0;
}

function renderModules() {
  if (!elements) return;
  elements.modulesList.innerHTML = "";
  state.modules = state.modules.map((module, index) => sanitizeModule(module, index));
  renderModuleTools();

  state.modules.forEach((module, index) => {
    const syncInteriorFields = () => {
      if (!moduleSupportsInterior(module)) {
        module.partitions_count = 0;
      }
      if (!moduleSupportsDrawers(module)) module.drawers = [];
    };
    const titleText = () => buildModuleCardTitle(module, getModuleTypeLabel(module.type));
    const cardModel = () => ({
      module,
      title: titleText(),
      previewSvg: moduleThumbnailWithLocation(module),
      interiorEnabled: moduleSupportsInterior(module),
      shelvesEnabled: moduleSupportsShelves(module),
      cheburashka: normalizeModuleType(module.type) === MODULE_TYPE_CHEBURASHKA
    });

    syncInteriorFields();
    const refs = createModuleCardFeature({
      template: elements.moduleCardTemplate,
      selected: state.selectedModuleIds.includes(module.id),
      ...cardModel()
    });
    if (module.combina) {
      for (const field of ["width_mm","height_mm","qty","id"]) {
        const input=refs.card.querySelector(`[data-field="${field}"]`);
        if(input){input.disabled=true;input.title="Изменяется в разбивке комбинации";}
      }
      refs.card.querySelectorAll('[data-step-field="qty"]').forEach(b=>b.disabled=true);
      refs.removeButton.title="Удалить шкаф, оставив проём на его месте";
      const actions=refs.card.querySelector(".module-card-actions");
      const editGroup=actions?.ownerDocument.createElement("button");
      if(editGroup){editGroup.type="button";editGroup.className="button button-light";editGroup.textContent="Разбивка";editGroup.addEventListener("click",()=>openCombina(module.combina.id));actions.append(editGroup);}
    }
    // Foundation lives next to the bottom setting, not in a separate preview
    // checkbox. Upper combination modules have no independent foundations.
    const base=module.combina?combinaFloorModuleBase(getCombinaForModule(module),module.id):{mode:standaloneBaseMode(module)};
    const oldBase=refs.bottomInput?.closest("label");
    if(oldBase){refs.bottomInput.disabled=true;oldBase.hidden=true;}
    const bottomLabel=refs.card.querySelector('[data-field="bottomPanelMode"]')?.closest("label");
    if(bottomLabel){
      const block=document.createElement("section");block.className="module-foundation-block";
      const heading=document.createElement("strong");heading.textContent=base?"Дно и основание":"Дно и планки";
      const railsLabel=refs.card.querySelector('[data-field="rearRailCount"]')?.closest("label");
      bottomLabel.before(block);block.append(heading,bottomLabel);
      if(base){
      const label=document.createElement("label");label.className="field module-combina-base";
      const title=document.createElement("span");title.textContent="Тип опоры";
      const select=document.createElement("select");select.dataset.moduleCombinaBase=module.id;
      for(const [value,text] of combinaBaseOptions(base.mode)){
        const option=document.createElement("option");option.value=value;option.textContent=text;option.selected=value===base.mode;select.append(option);
      }
      const hint=document.createElement("small");hint.dataset.moduleBaseHeight="";hint.textContent=`Высота от пола: ${round1(module.height_mm+(module.combina?(module.combina.base_mm||0):moduleSupportHeight(module)))} мм`;
      select.addEventListener("change",()=>{
        const current=state.modules.find(m=>m.id===module.id);
        const result=current?changeModuleBase(current,select.value):"Корпус не найден.";
        if(result!==true){browserIo.alert(result);select.value=base.mode;}
        else browserIo.nextFrame(()=>openModuleCard(module.id));
      });
      label.append(title,select,hint);block.append(label);
      }
      if(railsLabel)block.append(railsLabel);
    }
    refs.previewBox.addEventListener("click", () => {
      const note = countDrawers(module) ? " · Расположение ящиков условное" : "";
      openPreviewLightbox(titleText() + note, moduleThumbnail(module, true));
    });
    const edit = refs.card.querySelector(".module-expand");
    syncModuleSummary(module, refs.card);
    edit.addEventListener("click", () => {
      const expanded = refs.card.classList.toggle("is-expanded");
      edit.setAttribute("aria-expanded", String(expanded));
      if(expanded){selectWorkspaceModule(state,module.id);saveState();}
    });

    const updateCardView = () => {
      syncInteriorFields();
      syncModuleSummary(module, refs.card);
      updateModuleCardFeature(refs, cardModel());
      refs.shelfEditorHost.innerHTML = "";
      refs.guideEditorHost.innerHTML = "";
      refs.drawerEditorHost.innerHTML = "";
      saveState();
      refreshCalculatedViews();
      applyModuleFieldValidation(refs.card, module);
    };

    bindModuleCardFeature(refs, {
      onFieldCommit: (field, value) => {
        if(module.combina && ["width_mm","height_mm","qty","id"].includes(field)) return;
        let nextValue = value;
        const previousId = module.id;
        if (field === "backPanelMode") {
          if (value==="inherit") delete module.backPanelEnabled;
          else module.backPanelEnabled=value==="on";
          updateCardView();return;
        }
        if (field === "bottomPanelMode") {
          if (!setModuleBottomPanel(module,value)) {updateCardView();return;}
          state.cutChecklist={strips:{},cuts:{}};
          updateCardView();return;
        }
        if (field === "rearRailCount") {
          if (hasBottomPanel(module)||!["0","1","2"].includes(value))return;
          module.rearRailCount=Number(value);
          updateCardView();return;
        }
        if (field === "type") {
          nextValue = normalizeModuleType(nextValue);
          if (nextValue === MODULE_TYPE_CHEBURASHKA && module.cheburashkaEar_mm <= 0) module.cheburashkaEar_mm = DEFAULT_CHEBURASHKA_EAR_MM;
        } else if (field === "cheburashkaDirection") nextValue = normalizeCheburashkaDirection(nextValue);
        else if (["width_mm", "height_mm", "depth_mm", "qty", "shelves_count", "partitions_count", "cheburashkaEar_mm"].includes(field)) {
          nextValue = clampNumber(nextValue);
          if (field === "qty") nextValue = positiveInteger(nextValue, 1);
          if (field === "cheburashkaEar_mm") nextValue = round1(Math.max(0, nextValue));
          if (field === "shelves_count" || field === "partitions_count") nextValue = Math.max(0, Math.round(nextValue));
        }
        if(field==="depth_mm" && module.combina && nextValue!==module.depth_mm){
          const group=getCombinaForModule(module);
          const defaultDepth=group?.defaultDepth??module.depth_mm;
          state.modules.filter(m=>m.combina?.id===module.combina.id).forEach(m=>{m.combina.defaultDepth_mm=defaultDepth;});
        }
        if (field === "shelves_count" && nextValue === module.shelves_count) return;
        if(field==="shelves_count"&&!checkShelfCountChange(module,nextValue)){rerender();return;}
        module[field] = nextValue;
        if(field==="id" && previousId!==module.id && (state.drawerActiveModuleId===previousId||state.shelfActiveModuleId===previousId))selectWorkspaceModule(state,module.id);
        if (field === "id" && previousId !== module.id && state.selectedModuleIds.includes(previousId)) {
          state.selectedModuleIds = state.selectedModuleIds.map((id) => id === previousId ? module.id : id);
          refs.selectInput.checked = true;
          renderModuleTools();
        }
        if (field === "shelves_count") {
          setHangerOpenings(module,hangerOpeningIndices(module));
          module.shelfGaps_mm = buildEqualShelfGaps(module);
          module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
        }
        updateCardView();
      },
      onSelect: (selected) => {
        const selectedIds = new Set(state.selectedModuleIds || []);
        selected ? selectedIds.add(module.id) : selectedIds.delete(module.id);
        state.selectedModuleIds = Array.from(selectedIds);
        saveState();
        renderModuleTools();
      },
      onDoors: () => openModuleFronts(module),
      onMaterial: () => editModuleMaterial(module.id),
      onCopy: () => {
        const clone = cloneModuleWithNewId(module);
        state.modules.splice(index + 1, 0, clone);
        rerender();
        browserIo.nextFrame(() => {
          const card = Array.from(elements.modulesList.querySelectorAll(".module-card")).find((candidate) => candidate.dataset.moduleId === clone.id);
          card?.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      },
      onSaveTemplate: () => {
        const name = browserIo.prompt("Название шаблона", `${module.id} · ${getModuleTypeLabel(module.type)}`)?.trim();
        if (!name) return;
        const existing = state.moduleTemplates.find(t=>t.name===name);
        if (existing) {
          if (!browserIo.confirm(`Обновить шаблон «${name}» по текущему модулю?`)) return;
          existing.module = withoutCombina(sanitizeModule(module,0));
        } else state.moduleTemplates.push({ id: `template:${Date.now().toString(36)}`, name, module: withoutCombina(sanitizeModule(module, 0)) });
        saveState();
        renderModuleTools();
      },
      onStep: (field, stepValue) => {
        if(module.combina && field==="qty") return;
        if (field === "partitions_count" && !moduleSupportsInterior(module)) {
          updateCardView();
          return;
        }
        if (field === "shelves_count" && !moduleSupportsShelves(module)) {
          updateCardView();
          return;
        }
        const step = clampNumber(stepValue, 0);
        const minimum = field === "qty" ? 1 : 0;
        const next=Math.max(minimum, Math.round(clampNumber(module[field], minimum) + step));
        if(field==="shelves_count"&&!checkShelfCountChange(module,next))return;
        module[field] = next;
        if (field === "shelves_count") {
          setHangerOpenings(module,hangerOpeningIndices(module));
          module.shelfGaps_mm = buildEqualShelfGaps(module);
          module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
          updateCardView();
          return;
        }
        updateCardView();
      },
      onBottomToggle: (value) => {
        if(module.combina)return;
        const result=changeModuleBase(module,value?"legs":"body");
        if(result!==true){browserIo.alert(result);updateCardView();}
      },
      onRemove: () => {
        deleteProjectModules([module.id]);
      }
    }, bindTap);

    refs.shelfEditorHost.innerHTML = "";
    refs.guideEditorHost.innerHTML = "";
    refs.drawerEditorHost.innerHTML = "";
    elements.modulesList.appendChild(refs.fragment);
    applyModuleFieldValidation(refs.card, module);
  });
}

function renderDrawerEditor(module, host, options = {}) {
  if (!host) return;
  if (!moduleSupportsDrawers(module)) {
    host.innerHTML = "";
    return;
  }
  module.drawers = Array.isArray(module.drawers)
    ? module.drawers.map((drawer, index) => sanitizeDrawer(drawer, index, state.drawerSlideSystem))
    : [];
  const slideSystem = drawerSlideBaseSystem(state.drawerSlideSystem);
  const rerenderDrawer = () => {
    syncMainModuleCard(module);
    saveState();
    refreshCalculatedViews();
    renderDrawerEditor(module, host, { forceOpen: true });
  };
  renderDrawerEditorFeature({
    host,
    model: buildDrawerEditorViewModel(
      module,
      slideSystem,
      (_width, drawer, system) => calculateDrawerPartsDomain(drawerSpace(module,state.materialThickness_mm).width, drawer, system, drawerSlideCalculationSettings(state.drawerSlideSystem)),
      drawerSlideLabel(state.drawerSlideSystem),
      supportsMediumDrawer(state.drawerSlideSystem)
    ),
    forceOpen: options.forceOpen,
    callbacks: {
      onCommit: (index, field, value) => {
        const drawer = module.drawers[index];
        if (!drawer) return;
        if (field === "depth_mm") drawer.depth_mm = round1(Math.max(1, clampNumber(value, 550)));
        else if (field === "height_mm") drawer.height_mm = round1(Math.max(30, clampNumber(value, 150)));
        else if (field === "rearHeight_mm") {
          if (Number.isFinite(Number(value)) && Number(value)>=0.1) drawer.rearHeight_mm=round1(Number(value));
          else delete drawer.rearHeight_mm;
        }
        else if (field === "qty") drawer.qty = positiveInteger(value, 1);
        else { delete drawer.rearHeight_mm; drawer.type = sanitizeDrawerType(value, slideSystem); }
        rerenderDrawer();
      },
      onAdd: () => {
        const drawer = createNewDrawer(module, nextDrawerOrder(module.drawers));
        if (!drawer) return;
        module.drawers.unshift(drawer);
        rerenderDrawer();
      },
      onDelete: (index) => {
        removeLinkedDrawer(module, state, drawerSlideCalculationSettings(state.drawerSlideSystem), index);
        rerenderDrawer();
      },
      onStep: (index, step) => {
        if (!module.drawers[index]) return;
        module.drawers[index].qty = positiveInteger(module.drawers[index].qty + step, 1);
        if (module.drawers[index].qty > 1) delete module.drawers[index].facadeLink;
        rerenderDrawer();
      }
    }
  });
}

function renderShelfEditor(module, host, options = {}) {
  if (!host) return;
  if (!moduleSupportsShelves(module)) {
    host.innerHTML = "";
    return;
  }
  ensureShelfGaps(module);
  ensureShelfDrillingSettings(module);
  const { autoGapMm, remainingMm, workingGaps: gaps } = calculateWorkingShelfGaps(module);
  const marksTop = buildMarksFromGaps(moduleThickness(module,state), moduleThickness(module,state), gaps, module.shelves_count);
  const marksBottom = marksTop.map((mark) => round1(module.height_mm - mark));
  const model = {
    moduleId: module.id,
    autoGapMm,
    remainingMm,
    frontOffset: module.shelfHoleEdgeFront_mm,
    backOffset: module.shelfHoleEdgeBack_mm,
    gaps: gaps.map((gap, index) => ({
      index,
      letter: getGapLetter(index),
      label: index === 0 ? "Верхний зазор" : index === gaps.length - 1 ? "Нижний зазор" : `Зазор ${index + 1}`,
      locked: module.shelfGapLocks[index],
      value: module.shelfGapLocks[index] ? module.shelfGaps_mm[index] : gap
    })),
    hangers: visualShelfOpenings(module,state).map(o=>({...o,checked:hangerOpeningIndices(module).includes(o.index),fits:canFitHanger(o)})),
    shelves: marksTop.map((mark, index) => ({
      index,
      markTop: mark,
      markBottom: marksBottom[index],
      mode: module.shelfHoleModes[index] === 1 ? 1 : 3
    })),
    sectionShelves: hasSectionDrilling(module),
    previewSvg: renderShelfSidePreviewSvg(module)
  };
  const rerenderShelf = ({ refresh = false, updatePreview = false } = {}) => {
    saveState();
    syncMainModuleCard(module);
    if (updatePreview) {
      const previewBox = host.closest(".module-card")?.querySelector(".module-preview-box");
      if (previewBox) previewBox.innerHTML = moduleThumbnailWithLocation(module);
    }
    if (refresh) refreshCalculatedViews();
    renderShelfEditor(module, host, { forceOpen: true });
  };
  renderShelfEditorFeature({
    host,
    model,
    forceOpen: options.forceOpen,
    callbacks: {
      onFacadeOpening: index=>{if(state.activePage==="visual"){visualUi.openingIndex=index;visualUi.tab="facades";renderVisualPage();return;}const facade=elements.shelfWorkspaceEditor?.querySelector(".facades");const select=facade?.querySelector("[data-facade-scope]");if(select){facade.open=true;select.value=String(index);select.dispatchEvent(new Event("change"));facade.scrollIntoView({block:"start",behavior:"smooth"});}},
      onHanger: (index,enabled) => {if(!toggleModuleHanger(module,index,enabled))renderShelfEditor(module,host,{forceOpen:true});},
      onEqualize: () => {
        module.shelfGaps_mm = buildEqualShelfGaps(module);
        module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
        rerenderShelf({ refresh: true, updatePreview: true });
      },
      onFixAll: () => {
        module.shelfGaps_mm = [...gaps];
        module.shelfGapLocks = Array.from({ length: gaps.length }, () => true);
        rerenderShelf();
      },
      onUnfixAll: () => {
        module.shelfGapLocks = Array.from({ length: gaps.length }, () => false);
        rerenderShelf({ refresh: true });
      },
      onHoleOffset: (field, value) => {
        module[field] = round1(Math.max(0, clampNumber(value, DEFAULT_SHELF_HOLE_EDGE_MM)));
        rerenderShelf();
      },
      onShelfMode: (index, value) => {
        module.shelfHoleModes[index] = value === 1 ? 1 : 3;
        rerenderShelf();
      },
      onShelfRemove: (index) => {
        if(module.openingFacadeSchemes?.[index]||module.openingFacadeSchemes?.[index+1]){browserIo.alert("Сначала удалите схемы фасадов в соседних проёмах.");return;}
        if (!removeShelfKeepingPositions(module, state.materialThickness_mm, index)) return;
        syncMainModuleCard(module);
        saveState();
        refreshCalculatedViews();
      },
      onDownload: () => downloadShelfSideSvg(module),
      onGapChange: (index, value) => {
        ensureShelfGaps(module);
        module.shelfGaps_mm[index] = round1(Math.max(0, clampNumber(value, 0)));
        rerenderShelf({ refresh: true, updatePreview: true });
      },
      onGapLock: (index, locked) => {
        ensureShelfGaps(module);
        module.shelfGapLocks[index] = locked;
        if (!locked) module.shelfGaps_mm[index] = calculateWorkingShelfGaps(module).autoGapMm;
        rerenderShelf({ refresh: true, updatePreview: true });
      },
      onPreview: () => openPreviewLightbox(`Боковина ${module.id}`, renderShelfSidePreviewSvg(module))
    }
  });
}

function renderGuideEditor(module, host, options = {}) {
  if (!host) return;
  if (!moduleSupportsShelves(module)) {
    host.innerHTML = "";
    return;
  }
  ensureShelfDrillingSettings(module);
  const drilling = calculateShelfDrilling(module, state);
  const model = {
    moduleId: module.id,
    slideLabel: drawerSlideLabel(state.drawerSlideSystem),
    guidesEnabled: module.shelfGuidesEnabled,
    guides: module.shelfGuides.map((guide, index) => ({ ...guide, index, pattern: drilling.guidePatternRows?.find(row => row.index === index) })),
    guidePattern: guidePatternMode(module.shelfGuidePattern),
    allowGrassPattern: drawerSlideBaseSystem(state.drawerSlideSystem) === DRAWER_SLIDE_GRASS,
    guidePatternError: drilling.guidePatternError,
    guideOffsets: module.shelfGuideHoleOffsets_mm.join(", "),
    guideSources: state.modules
      .filter((candidate) => candidate.id !== module.id && Array.isArray(candidate.shelfGuides) && candidate.shelfGuides.length)
      .map((candidate) => ({ id: candidate.id, label: `${candidate.id} · ${candidate.width_mm}×${candidate.height_mm} · ${candidate.shelfGuides.length} шт.` })),
    invalidGuideHoleCount: drilling.points.filter((point) => point.kind === "guide" && point.invalid).length
  };
  const rerenderGuides = () => {
    releaseMovedDrawers(module, state, drawerSlideCalculationSettings(state.drawerSlideSystem));
    syncMainModuleCard(module);
    saveState();
    refreshCalculatedViews();
    renderGuideEditor(module, host, { forceOpen: true });
  };
  renderGuideEditorFeature({
    host,
    model,
    forceOpen: options.forceOpen,
    callbacks: {
      onGuidesToggle: (enabled) => {
        module.shelfGuidesEnabled = enabled;
        if (enabled && !module.shelfGuides.length) module.shelfGuides.push(createShelfGuide(0, state.drawerSlideSystem, 1));
        rerenderGuides();
      },
      onGuideAdd: () => {
        module.shelfGuidesEnabled = true;
        const order = nextShelfGuideOrder(module.shelfGuides);
        module.shelfGuides.unshift(createShelfGuide(module.shelfGuides.length, state.drawerSlideSystem, order));
        rerenderGuides();
      },
      onGuideCopy: (sourceId) => {
        const source = state.modules.find((candidate) => candidate.id === sourceId);
        if (!source?.shelfGuides?.length) return;
        module.shelfGuides = source.shelfGuides.map((guide, index) => sanitizeShelfGuide({ ...guide, id: `guide-${Date.now().toString(36)}-${index + 1}`, order: index + 1 }, index));
        module.shelfGuideHoleOffsets_mm = sanitizeGuideHoleOffsets(source.shelfGuideHoleOffsets_mm);
        module.shelfGuidesEnabled = true;
        rerenderGuides();
      },
      onGuideDelete: (index) => {
        module.shelfGuides.splice(index, 1);
        rerenderGuides();
      },
      onGuideChange: (index, field, value) => {
        const guide = module.shelfGuides[index];
        if (!guide) return;
        if (field === "edge") guide.edge = value === "bottom" ? "bottom" : "top";
        else if (field === "holePositions_mm") {
          const positions = parseGuideHoleOverride(value);
          if (!positions) return browserIo.alert("Введите координаты в мм через пробел. Для дробной части используйте точку.");
          if (positions.length) guide.holePositions_mm = positions;
          else delete guide.holePositions_mm;
        }
        else guide[field] = round1(Math.max(0, clampNumber(value, 0)));
        rerenderGuides();
      },
      onGuidePattern: (value) => {
        const mode = guidePatternMode(value);
        if (mode === GRASS_40_PATTERN) module.shelfGuidePattern = mode;
        else delete module.shelfGuidePattern;
        rerenderGuides();
      },
      onGuideOffsets: (value) => {
        module.shelfGuideHoleOffsets_mm = sanitizeGuideHoleOffsets(value);
        rerenderGuides();
      }
    }
  });
}

let renderProject = null;

function buildCutShareSnapshot() {
  const stop = facadeExportStop();
  if (stop) throw new Error(stop);
  const details = calculateDetails();
  return {
    version: 1,
    projectName: String(state.projectName || "Распил"),
    layouts: details.stripPlanning.layouts.map((layout) => ({
      stripNo: layout.stripNo,
      material: displayMaterial(layout.material),
      stripWidth_mm: layout.stripWidth_mm,
      usableLength_mm: layout.usableLength_mm,
      leftover_mm: layout.leftover_mm,
      cuts: layout.cuts.map((cut) => ({
        cutLength_mm: cut.cutLength_mm,
        partName: cut.partName,
        partGroup: cut.partGroup,
        moduleId: cut.moduleId,
        detailId: cut.detailId
      }))
    }))
  };
}

function rerender() {
  if (elements) renderProject?.();
}

function bindProjectActions() {
  if (!elements) return;

  elements.stripMixerReset?.addEventListener("click", () => {
    if (!state.stripManualLayout) return;
    if (!browserIo.confirm("Сбросить ручную компоновку полос и вернуться к автоматическому расчету?")) return;
    state.stripManualLayout = null;
    state.cutChecklist = { strips: {}, cuts: {} };
    saveState();
    refreshCalculatedViews();
  });

  elements.detailGroupFilters.querySelectorAll("[data-detail-group-filter]").forEach((checkbox) => {
    const key = checkbox.dataset.detailGroupFilter;
    checkbox.checked = sanitizeDetailGroupEnabled(state.detailGroupEnabled)[key];
    checkbox.addEventListener("change", () => {
      state.detailGroupEnabled = sanitizeDetailGroupEnabled({
        ...state.detailGroupEnabled,
        [key]: checkbox.checked
      });
      saveState();
      refreshCalculatedViews();
    });
  });

  const syncStripFilterControls = () => {
    const filters = state.strip.filters;
    document.querySelectorAll("[data-strip-filter]").forEach((checkbox) => {
      checkbox.checked = filters[checkbox.dataset.stripFilter] !== false;
    });
    document.querySelectorAll("[data-strip-filter-container]").forEach((container) => {
      const boxes = Array.from(container.querySelectorAll("[data-strip-filter]"));
      const all = container.querySelector("[data-strip-filter-all]");
      if (!all) return;
      const enabled = boxes.filter((box) => box.checked).length;
      all.checked = enabled === boxes.length;
      all.indeterminate = enabled > 0 && enabled < boxes.length;
    });
  };
  const stripFilterCheckboxes = Array.from(document.querySelectorAll("[data-strip-filter]"));
  stripFilterCheckboxes.forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      state.strip.filters[checkbox.dataset.stripFilter] = checkbox.checked;
      syncStripFilterControls();
      saveState();
      refreshCalculatedViews();
    });
  });
  document.querySelectorAll("[data-strip-filter-all]").forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      Object.keys(state.strip.filters).forEach((key) => { state.strip.filters[key] = checkbox.checked; });
      syncStripFilterControls();
      saveState();
      refreshCalculatedViews();
    });
  });

  elements.bulkDelete.addEventListener("click", () => deleteProjectModules(state.selectedModuleIds));
  document.querySelector("#bulk-all")?.addEventListener("click", () => {
    state.selectedModuleIds = state.modules.map((module) => module.id);
    rerender();
  });
  elements.bulkClear.addEventListener("click", () => {
    state.selectedModuleIds = [];
    rerender();
  });
  elements.bulkApply.addEventListener("click", () => {
    const selected = new Set(state.selectedModuleIds || []);
    const field = elements.bulkField.value;
    let value = clampNumber(elements.bulkValue.value, NaN);
    if (!Number.isFinite(value) || !selected.size) {
      setInputError(elements.bulkValue, "Введите корректное значение");
      return;
    }
    if (["width_mm","height_mm","depth_mm","qty"].includes(field) && state.modules.some(m=>selected.has(m.id)&&m.combina)) {
      browserIo.alert("Габариты и количество корпусов в комбинации изменяются в её разбивке. Снимите выбор этих корпусов для массовой правки.");
      return;
    }
    setInputError(elements.bulkValue, "");
    if (["qty", "shelves_count", "partitions_count"].includes(field)) value = Math.round(value);
    if (field === "qty") value = Math.max(1, value);
    else value = Math.max(0, value);
    if(field==="shelves_count"&&state.modules.some(m=>selected.has(m.id)&&!checkShelfCountChange(m,value)))return;
    state.modules.forEach((module) => {
      if (!selected.has(module.id)) return;
      if (module.combina && ["width_mm","height_mm","depth_mm","qty"].includes(field)) return;
      if (field === "partitions_count" && !moduleSupportsInterior(module)) return;
      if (field === "shelves_count" && !moduleSupportsShelves(module)) return;
      module[field] = value;
      if (field === "shelves_count") {
      setHangerOpenings(module,hangerOpeningIndices(module));
        module.shelfGaps_mm = buildEqualShelfGaps(module);
        module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
      }
    });
    rerender();
  });

  elements.addFromTemplate.addEventListener("click", () => {
    const template = state.moduleTemplates.find((item) => item.id === elements.moduleTemplateSelect.value);
    if (!template) return;
    state.modules.push(cloneModuleWithNewId(template.module));
    rerender();
  });
  elements.deleteTemplate.addEventListener("click", () => {
    const template = state.moduleTemplates.find((item) => item.id === elements.moduleTemplateSelect.value);
    if (!template || !browserIo.confirm(`Удалить шаблон «${template.name}»?`)) return;
    state.moduleTemplates = state.moduleTemplates.filter((item) => item.id !== template.id);
    saveState();
    renderModuleTools();
  });

  elements.exportPdf?.addEventListener("click", openPdfModal);
  elements.pdfModalClose?.addEventListener("click", () => {
    elements.pdfModal.hidden = true;
  });
  elements.pdfModalForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const settings = sanitizePdfSettings(Object.fromEntries(
      ["summary", "details", "modules", "drilling", "strips", "labels"].map((key) => [key, Boolean(event.currentTarget.elements.namedItem(key)?.checked)])
    ));
    const issues = getExportValidationIssues();
    if (issues.length) {
      openPdfModal();
      return;
    }
    if (![settings.summary, settings.details, settings.modules, settings.drilling, settings.strips, settings.labels].some(Boolean)) {
      elements.pdfValidation.hidden = false;
      elements.pdfValidation.textContent = "Выберите хотя бы один раздел.";
      return;
    }
    state.pdfSettings = settings;
    saveState();
    elements.pdfModal.hidden = true;
    if (settings.summary || settings.details || settings.modules || settings.drilling || settings.strips) {
      browserIo.printHtmlDocument(buildProjectPdfHtml(settings), "pdf-print-frame");
    }
    if (settings.labels) {
      const labelSettings = sanitizeLabelSettings(state.labelSettings);
      const blob = buildLabelPdfBlob({ ...labelSettings, projectName: state.projectName });
      browserIo.downloadBlob(blob, buildLabelPdfFilename(state.projectName, labelSettings.format));
    }
  });
  elements.labelPdf?.addEventListener("click", openLabelModal);
  elements.saveProjectFile?.addEventListener("click", exportProjectFile);
  const importDialog = document.querySelector("#project-import-text-dialog");
  const importText = document.querySelector("#project-import-text-input");
  const importError = document.querySelector("#project-import-text-error");
  const importTextButton = document.querySelector("#open-project-text");
  const importSubmit = importDialog?.querySelector('button[type="submit"]');
  const importCancel = document.querySelector("#project-import-text-cancel");
  let importBusy = false;
  if (typeof projectStore.importProject === "function") {
    const hint = importDialog?.querySelector(".project-import-body > p");
    if (hint) hint.textContent = "Вставьте весь текст JSON проекта. Будет создан отдельный облачный проект; открытый проект не изменится.";
    if (importSubmit) importSubmit.textContent = "Импортировать";
  }
  function setImportBusy(busy) {
    importBusy = busy;
    for (const element of [elements.openProjectFile, importTextButton, importText, importSubmit, importCancel]) {
      if (element) element.disabled = busy;
    }
  }
  elements.openProjectFile?.addEventListener("click", () => {
    if (!importBusy) elements.projectFileInput?.click();
  });
  elements.projectFileInput?.addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file || importBusy) { input.value = ""; return; }
    setImportBusy(true);
    try {
      await importProjectFile(file);
    } catch (error) {
      browserIo.alert(error instanceof Error ? error.message : "Не удалось открыть файл проекта.");
    } finally {
      input.value = "";
      setImportBusy(false);
    }
  });
  importTextButton?.addEventListener("click", () => {
    if (importBusy) return;
    importError.hidden = true;
    importDialog.showModal();
  });
  importCancel?.addEventListener("click", () => { if (!importBusy) importDialog.close(); });
  importDialog?.addEventListener("cancel", event => { if (importBusy) event.preventDefault(); });
  document.querySelector("#project-import-text-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (importBusy) return;
    setImportBusy(true);
    try {
      const parsed = parseProjectImportText(importText.value);
      if (!(await openImportedProject(parsed))) {
        importError.textContent = "Импорт отменён.";
        importError.hidden = false;
        return;
      }
      importDialog.close();
      importText.value = "";
      importError.hidden = true;
    } catch (error) {
      importError.textContent = error instanceof Error ? error.message : "Не удалось открыть проект.";
      importError.hidden = false;
      if (!importDialog.open) importDialog.showModal();
    } finally {
      setImportBusy(false);
    }
  });
  elements.labelModalClose?.addEventListener("click", closeLabelModal);
  elements.labelModal?.addEventListener("click", (event) => {
    if (event.target === elements.labelModal) {
      closeLabelModal();
    }
  });
  elements.labelModalForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    exportLabelPdfFromForm();
  });

  elements.resetProject.addEventListener("click", () => {
    if (!browserIo.confirm("Сбросить проект и удалить локально сохраненные данные?")) {
      return;
    }
    const preservedLabelSettings = sanitizeLabelSettings(state.labelSettings);
    const preservedTemplates = sanitizeModuleTemplates(state.moduleTemplates);
    const preservedPdfSettings = sanitizePdfSettings(state.pdfSettings);
    const freshState = createDefaultState(false);
    freshState.labelSettings = preservedLabelSettings;
    freshState.moduleTemplates = preservedTemplates;
    freshState.pdfSettings = preservedPdfSettings;
    Object.assign(state, freshState);
    delete state.visualHistory;resetVisualHistory();
    storageWritesEnabled = true;
    projectStore.clear({ key: STORAGE_KEY });
    rerender();
  });
}

function bindProjectControllers() {
  const menu = document.querySelector("#project-menu");
  if (menu) {
    document.addEventListener("click", (event) => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    }, true);
    menu.addEventListener("click", (event) => {
      if (event.target.closest("button")) menu.open = false;
    });
    menu.addEventListener("keydown", (event) => {
      if (menu.open && event.key === "Escape") {
        menu.open = false;
        menu.querySelector("summary").focus();
      }
    });
    menu.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });
  }
  const helpers = {
    normalizeDrawerSlideSystem,
    drawerSlideBaseSystem, supportsMediumDrawer,
    normalizeStripLayoutMode,
    resetModuleShelfGaps,
    sanitizeDetailGroupEnabled,
    sanitizeLabelSettings,
    setInputError
  };
  bindModuleCreationController({
    elements,
    state,
    render: rerender,
    nextFrame: (callback) => browserIo.nextFrame(callback),
    helpers: {
      cabinetType: MODULE_TYPE_CABINET,
      cheburashkaRight: CHEBURASHKA_DIRECTION_RIGHT,
      cheburashkaType: MODULE_TYPE_CHEBURASHKA,
      defaultCheburashkaEarMm: DEFAULT_CHEBURASHKA_EAR_MM,
      createDefaultModule,
      openCombina,
      createNextModuleId,
      moduleSupportsInterior,
      moduleSupportsShelves,
      normalizeModuleType,
      sanitizeModule
    }
  });
  createStripMixerController({
    elements,
    state,
    calculateDetails,
    save: saveState,
    refresh: refreshCalculatedViews,
    updateVisibility: updateActivePage,
    browserIo,
    scrollToTop: () => browserIo.scrollToTop(),
    scrollToStripMaps: () => browserIo.scrollToElement("#strip-maps-panel")
  });
  bindWorkspaceNavigationController({
    elements,
    state,
    save: saveState,
    refresh: refreshCalculatedViews,
    updateVisibility: updateActivePage,
    scrollToTop: () => browserIo.scrollToTop(),
    scrollToStripMaps: () => browserIo.scrollToElement("#strip-maps-panel"),
    beforePrintBacks: () => !blockInvalidFacadeExport(),
    beforeOpenCut: () => {
      if (blockInvalidFacadeExport()) return false;
      const status = calculateDetails().stripManualLayoutStatus;
      if (status.valid) return true;
      const issues = status.errors.slice(0, 5).join("\n");
      return browserIo.confirm(`В ручной компоновке есть ошибки:\n\n${issues}\n\nВсё равно открыть распил?`);
    }
  });
  const workspaceButtons = {
    drawers: elements.drawerWorkspaceToggle,
    shelves: elements.shelfWorkspaceToggle,
    cut: elements.stripChecklistToggle,
    backs: elements.backCutToggle,
    nesting: elements.nestingToggle
  };
  document.querySelectorAll("[data-workspace]").forEach((button) => {
    button.addEventListener("click", () => {
      const page = button.dataset.workspace;
      if (state.activePage === "mixer") {
        elements.stripMixerBack?.click();
        if (state.activePage === "mixer") return;
      }
      if (page === "visual") {
        if(state.activePage!=="visual")openVisualPage();
      } else if (page === "fronts") {
        state.activePage = "fronts";
        saveState();
        refreshCalculatedViews();
        browserIo.scrollToTop();
      } else if (page === "main") {
        state.activePage = "main";
        updateActivePage();
        browserIo.scrollToElement(".modules-panel");
      } else if (page !== state.activePage) {
        workspaceButtons[page]?.click();
      }
    });
  });
  document.querySelectorAll("[data-cut-page]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.cutPage !== state.activePage) workspaceButtons[button.dataset.cutPage]?.click();
  }));
  document.querySelector("#visual-workspace-toggle")?.addEventListener("click",openVisualPage);
  document.querySelector("#cut-mixer")?.addEventListener("click", () => elements.stripMixerToggle?.click());
  document.querySelector("#v2-demo")?.addEventListener("click", () => {
    if (state.modules.length) return;
    state.modules = [
      { type: MODULE_TYPE_CABINET, width_mm: 600, shelves_count: 2 },
      { type: MODULE_TYPE_SINK, width_mm: 800, shelves_count: 0 },
      { type: MODULE_TYPE_INDUCTION, width_mm: 900, shelves_count: 0, drawers: [{ depth_mm: 500, type: "low", qty: 2 }] }
    ].map((module, index) => sanitizeModule({ height_mm: 720, depth_mm: 580, ...module }, index));
    rerender();
  });
  document.querySelector("#cut-notes")?.addEventListener("click", () => {
    if (blockInvalidFacadeExport()) return;
    const notes = buildCutNotes(state.projectName, calculateDetails());
    browserIo.downloadBlob(new Blob([notes], { type: "text/plain;charset=utf-8" }), "примечания-к-распилу.txt");
  });
  bindCustomDetailController({
    elements,
    state,
    save: saveState,
    refresh: refreshCalculatedViews,
    helpers: { createCustomDetailId, materialLabel, sanitizeCustomDetail, setInputError }
  });
  bindCoreProjectFields({ elements, state, rerender, helpers });
  bindPlanningFields({
    elements,
    state,
    rerender,
    helpers,
    onDownloadNesting: () => downloadAllNestingSheets(latestNestingPlan),
    onDownloadNestingNoLines: () => downloadAllNestingSheets(latestNestingPlan, true),
    onDownloadSheetParts: () => downloadSheetPartsSvg()
  });
  bindProjectActions();
}

function init() {
  elements = collectUiElements(document);

  // The mixer draft is intentionally ephemeral and is never restored from a
  // persisted page state after a hard reload.
  if (state.activePage === "mixer") state.activePage = "main";

  const missing = missingRequiredElements(elements);
  if (missing.length) {
    console.error(`Cabinet Master: интерфейс не инициализирован; отсутствуют элементы: ${missing.join(", ")}.`);
    return;
  }

  browserIo = createBrowserIo({ windowRef: window, documentRef: document });
  previewLightbox = createPreviewLightbox({ documentRef: document, beforePrint: () => !blockInvalidFacadeExport() });
  renderProject = createRenderController({
    save: saveState,
    syncProjectFields: () => syncProjectFieldElements(elements, state, {
      moduleThumbnail,
      normalizeDrawerSlideSystem,
      drawerSlideBaseSystem, supportsMediumDrawer,
      normalizeStripLayoutMode,
      sanitizeDetailGroupEnabled,
      sanitizeLabelSettings,
      setInputError
    }),
    renderModules,
    refreshCalculatedViews
  });
  bindProjectControllers();
  bindStandaloneSteppers();
  bindNumericInputs();
  bindMobileInputVisibility();
  bindFloatingAddButton();
  bindKeyboardShortcuts();
  rerender();
  if (storageWritesEnabled) projectStore.finishLoading?.(buildPersistedState());
  globalThis.__CABINET_CUT_SHARE_SNAPSHOT__ = buildCutShareSnapshot;
}

onDocumentReady(init);
