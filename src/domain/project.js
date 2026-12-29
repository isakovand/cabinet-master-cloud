import { correctPadModule } from "./cabinet-base.js";
import {
  DEFAULTS,
  DRAWER_SLIDE_BLUM_TANDEM,
  DRAWER_SLIDE_LENGTHS_MM,
  DRAWER_TYPE_BLUM_TANDEM,
  DRAWER_TYPE_REAR_300,
  MODULE_TYPE_CABINET,
  MODULE_TYPE_CHEBURASHKA,
  MODULE_TYPE_INDUCTION,
  MODULE_TYPE_LABELS,
  MODULE_TYPE_SINK
} from "../config.js";
import { clampNumber, nonNegativeInteger, positiveInteger, round1 } from "../utils.js";

const MODULE_TYPES = new Set([
  MODULE_TYPE_CABINET,
  MODULE_TYPE_SINK,
  MODULE_TYPE_INDUCTION,
  MODULE_TYPE_CHEBURASHKA
]);

export function normalizeModuleType(value) {
  return MODULE_TYPES.has(value) ? value : MODULE_TYPE_CABINET;
}

export function moduleHasBack(project, module) {
  return typeof module?.backPanelEnabled === "boolean" ? module.backPanelEnabled : Boolean(project?.backPanelEnabled);
}

export function backDepthAllowance(project, module) {
  return moduleHasBack(project,module)
    ? round1(Math.max(0, clampNumber(project.backDepthAllowance_mm, DEFAULTS.backPanelThickness_mm))) : 0;
}

export function drawerSlideLengths(system) {
  return system === "grass" || drawerSlideBaseSystem(system) === "grass"
    ? [270, ...DRAWER_SLIDE_LENGTHS_MM] : DRAWER_SLIDE_LENGTHS_MM;
}

export function defaultDrawerSlideLength(moduleType, workingDepthMm, system) {
  return drawerSlideLengths(system).findLast((length) =>
    length < workingDepthMm && (moduleType !== MODULE_TYPE_INDUCTION || length <= 500)
  ) ?? null;
}

export function moduleSupportsDrawers(module) {
  const type = normalizeModuleType(typeof module === "string" ? module : module?.type);
  return [MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(type);
}

export function moduleSupportsShelves(module) {
  const type = normalizeModuleType(typeof module === "string" ? module : module?.type);
  return MODULE_TYPES.has(type);
}

export function normalizeDrawerSlideSystem(value) {
  if (typeof value === "string" && /^custom:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?::(?:dtc|grass))?$/i.test(value)) {
    return value;
  }
  return value === "grass" ? "grass" : value === DRAWER_SLIDE_BLUM_TANDEM ? DRAWER_SLIDE_BLUM_TANDEM : "dtc";
}

export function drawerSlideBaseSystem(value) {
  const system = normalizeDrawerSlideSystem(value);
  return system === "grass" || system.endsWith(":grass") ? "grass" : "dtc";
}

export function drawerQuantity(drawer) {
  return positiveInteger(drawer?.qty ?? drawer?.count, 1);
}

// Per cabinet. Multiply by the number of cabinets only in project totals.
export function countDrawers(module) {
  return (module.drawers || []).reduce((sum, drawer) => sum + drawerQuantity(drawer), 0);
}

// Which guide a facade-linked drawer follows; side/depth === false means "chosen by hand".
export function copyFacadeLink(link) {
  return link && typeof link.guide === "string" && link.guide ? { facadeLink: {
    guide: link.guide, ...(link.side === false ? { side: false } : {}), ...(link.depth === false ? { depth: false } : {})
  } } : {};
}

export function normalizeDrawer(drawer, index = 0, slideSystem = DEFAULTS.drawerSlideSystem) {
  const system = drawerSlideBaseSystem(slideSystem);
  const allowedTypes = (String(slideSystem).startsWith("custom:") || system === "grass")
    ? ["low", "medium", "high", DRAWER_TYPE_REAR_300, DRAWER_TYPE_BLUM_TANDEM]
    : ["low", "high", DRAWER_TYPE_REAR_300, DRAWER_TYPE_BLUM_TANDEM];
  return {
    id: String(drawer?.id || `drawer-${index + 1}`),
    ...(Number.isFinite(drawer?.rearHeight_mm) && drawer.rearHeight_mm > 0 ? {rearHeight_mm:round1(drawer.rearHeight_mm)} : {}),
    depth_mm: round1(Math.max(1, clampNumber(drawer?.depth_mm ?? drawer?.depth, 550))),
    height_mm: round1(Math.max(1, clampNumber(drawer?.height_mm, 150))),
    type: allowedTypes.includes(drawer?.type) ? drawer.type : "low",
    qty: drawerQuantity(drawer),
    order: positiveInteger(drawer?.order, index + 1),
    ...copyFacadeLink(drawer?.facadeLink)
  };
}

export function normalizeModule(module, index = 0, slideSystem = DEFAULTS.drawerSlideSystem) {
  module=correctPadModule(module);
  const type = normalizeModuleType(module?.type);
  const supportsInterior = type === MODULE_TYPE_CABINET;
  const supportsShelves = moduleSupportsShelves(type);
  const supportsDrawers = moduleSupportsDrawers(type);
  return {
    ...module,
    id: String(module?.id || `m${index + 1}`),
    type,
    width_mm: round1(Math.max(0, clampNumber(module?.width_mm, 600))),
    height_mm: round1(Math.max(0, clampNumber(module?.height_mm, 780))),
    depth_mm: round1(Math.max(0, clampNumber(module?.depth_mm, 580))),
    qty: positiveInteger(module?.qty, 1),
    shelves_count: supportsShelves ? nonNegativeInteger(module?.shelves_count, 0) : 0,
    partitions_count: supportsInterior ? nonNegativeInteger(module?.partitions_count, 0) : 0,
    cheburashkaDirection: module?.cheburashkaDirection === "left" ? "left" : "right",
    cheburashkaEar_mm: round1(Math.max(0, clampNumber(module?.cheburashkaEar_mm, 50))),
    drawers: supportsDrawers && Array.isArray(module?.drawers)
      ? module.drawers.map((drawer, drawerIndex) => normalizeDrawer(drawer, drawerIndex, slideSystem))
      : []
  };
}

export function createDefaultProject() {
  return {
    projectName: DEFAULTS.projectName,
    materialThickness_mm: DEFAULTS.materialThickness_mm,
    backPanelThickness_mm: DEFAULTS.backPanelThickness_mm,
    backPanelInset_mm: DEFAULTS.backPanelInset_mm,
    backPanelEnabled: DEFAULTS.backPanelEnabled,
    drawerSlideSystem: DEFAULTS.drawerSlideSystem,
    strip: { ...DEFAULTS.strip },
    nesting: { ...DEFAULTS.nesting, filters: { ...DEFAULTS.nesting.filters } },
    modules: [],
    customDetails: []
  };
}

export function normalizeProject(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const slideSystem = normalizeDrawerSlideSystem(source.drawerSlideSystem);
  return {
    ...createDefaultProject(),
    ...source,
    projectName: String(source.projectName || DEFAULTS.projectName),
    materialThickness_mm: round1(Math.max(0, clampNumber(source.materialThickness_mm, DEFAULTS.materialThickness_mm))),
    backPanelThickness_mm: round1(Math.max(0, clampNumber(source.backPanelThickness_mm, DEFAULTS.backPanelThickness_mm))),
    backPanelInset_mm: round1(Math.max(0, clampNumber(source.backPanelInset_mm, DEFAULTS.backPanelInset_mm))),
    backPanelEnabled: source.backPanelEnabled !== false,
    drawerSlideSystem: slideSystem,
    modules: Array.isArray(source.modules)
      ? source.modules.map((module, index) => normalizeModule(module, index, slideSystem))
      : [],
    customDetails: Array.isArray(source.customDetails) ? source.customDetails.map((detail) => ({ ...detail })) : []
  };
}

export { MODULE_TYPE_LABELS };
