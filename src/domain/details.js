import { hasBottomPanel, moduleInteriorHeight, rearRailCount, REAR_BASE_RAIL_MM, moduleMaterial } from "./cabinet-base.js";
import {
  DETAIL_GROUP_DRAWER,
  DETAIL_GROUP_HORIZONTAL,
  DETAIL_GROUP_OTHER,
  DETAIL_GROUP_VERTICAL,
  DRAWER_TYPE_BLUM_TANDEM,
  DRAWER_TYPE_REAR_300,
  LEG_CENTER_MIN_WIDTH_MM,
  MODULE_TYPE_CABINET,
  MODULE_TYPE_CHEBURASHKA,
  MODULE_TYPE_INDUCTION,
  MODULE_TYPE_RAIL_HEIGHTS_MM,
  MODULE_TYPE_SINK
} from "../config.js";
import { clampNumber, positiveInteger, round1 } from "../utils.js";
import { copySectionWidths, countSectionShelves, drawerSpace, hasSectionDrilling, sectionLayout } from "./section-shelves.js";
import { backDepthAllowance, moduleHasBack, drawerSlideBaseSystem, moduleSupportsDrawers, moduleSupportsShelves, normalizeDrawer, normalizeProject } from "./project.js";

/**
 * Ножки нижнего модуля. На виде спереди их две, при ширине от 700 мм добавляется
 * третья по центру. В сводку они идут в двойном объёме — спереди и сзади, — и
 * домножаются на количество копий модуля.
 *
 * В деталировку и раскрой ножки не попадают: это покупная фурнитура, а не
 * выпиливаемая деталь.
 */
export function countModuleLegs(module) {
  if (!module?.bottomModule) return 0;
  const acrossFront = clampNumber(module.width_mm, 0) >= LEG_CENTER_MIN_WIDTH_MM ? 3 : 2;
  return acrossFront * 2 * positiveInteger(module.qty, 1);
}

export function calculateDrawerParts(cabinetWidth, drawer, slideSystem = "dtc", customSettings = null) {
  if (drawer.type === DRAWER_TYPE_BLUM_TANDEM) {
    const height = Math.max(0, clampNumber(drawer.height_mm, 150));
    return {
      isBlumTandem: true,
      bottomWidth: round1(cabinetWidth - 63),
      bottomDepth: round1(drawer.depth_mm - 10),
      frontBackWidth: round1(cabinetWidth - 75),
      frontBackHeight: round1(height - 29),
      sideWidth: round1(drawer.depth_mm - 10),
      sideHeight: round1(height)
    };
  }
  const customRearHeight = drawer.rearHeight_mm ?? (drawer.type === DRAWER_TYPE_REAR_300 ? 300 : null);
  if (customSettings) {
    const value = (key, fallback) => Number.isFinite(Number(customSettings[key])) ? Number(customSettings[key]) : fallback;
    return {
      bottomWidth: round1(cabinetWidth - value("bottomWidthReductionMm", 52)),
      bottomDepth: round1(drawer.depth_mm - value("bottomDepthReductionMm", 29)),
      rearWidth: round1(cabinetWidth - value("rearWidthReductionMm", 73)),
      rearHeight: customRearHeight ?? (drawer.type === "high"
        ? value("highRearHeightMm", 148)
        : drawer.type === "medium"
          ? value("mediumRearHeightMm", 105)
          : value("lowRearHeightMm", 63))
    };
  }
  const system = drawerSlideBaseSystem(slideSystem);
  if (system === "grass") {
    return {
      bottomWidth: round1(cabinetWidth - 91),
      bottomDepth: round1(drawer.depth_mm - 19),
      rearWidth: round1(cabinetWidth - 91),
      rearHeight: customRearHeight ?? (drawer.type === "high" ? 185 : drawer.type === "medium" ? 116 : 84)
    };
  }
  return {
    bottomWidth: round1(cabinetWidth - 52),
    bottomDepth: round1(drawer.depth_mm - 29),
    rearWidth: round1(cabinetWidth - 73),
    rearHeight: customRearHeight ?? (drawer.type === "high" ? 148 : 63)
  };
}

function item(moduleId, partName, partGroup, width_mm, height_mm, qty, material, id = null, metadata = {}) {
  return {
    id: id || `auto:${moduleId}:${partName}`,
    source: "generated",
    moduleId,
    partName,
    partGroup,
    width_mm: round1(Math.max(0, width_mm)),
    height_mm: round1(Math.max(0, height_mm)),
    qty: positiveInteger(qty, 1),
    material,
    ...metadata
  };
}

/**
 * Pure characterization-friendly calculation of generated cabinet details.
 * UI-only overrides, drilling and inclusion filters are deliberately applied by
 * the application adapter after this base calculation.
 */
export function calculateBaseDetails(rawProject, options = {}) {
  const project = normalizeProject(rawProject);
  // Ящики остаются из плиты проекта: под неё рассчитаны направляющие.
  const drawerMaterial = `ЛДСП ${round1(project.materialThickness_mm)} мм`;
  const backMaterial = `ХДФ ${round1(project.backPanelThickness_mm)} мм`;
  const items = [];
  const warnings = [];

  project.modules.forEach((module, moduleIndex) => {
    const qty = positiveInteger(module.qty, 1);
    const { thickness_mm: thickness, label: material, withFronts } = moduleMaterial(module, project), first = items.length;
    const innerWidth = Math.max(0, module.width_mm - thickness * 2);
    const innerHeight = moduleInteriorHeight(module,thickness);
    const workingDepth = Math.max(0, module.depth_mm - backDepthAllowance(project, module));
    const railModule = [MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(module.type);
    const cabinet = module.type === MODULE_TYPE_CABINET;
    const cheburashka = module.type === MODULE_TYPE_CHEBURASHKA;
    const horizontalWidth = cheburashka
      ? Math.max(0, module.width_mm - thickness + module.cheburashkaEar_mm)
      : innerWidth;
    const leftHeight = cheburashka && module.cheburashkaDirection === "left" ? innerHeight : module.height_mm;
    const rightHeight = cheburashka && module.cheburashkaDirection !== "left" ? innerHeight : module.height_mm;

    items.push(item(module.id, "Левая боковина", DETAIL_GROUP_VERTICAL, workingDepth, leftHeight, qty, material));
    items.push(item(module.id, "Правая боковина", DETAIL_GROUP_VERTICAL, workingDepth, rightHeight, qty, material));
    if (hasBottomPanel(module)) items.push(item(module.id, "Дно", DETAIL_GROUP_HORIZONTAL, horizontalWidth, workingDepth, qty, material));
    const rearRails=rearRailCount(module);
    if (rearRails >= 1) items.push(item(module.id, "Планка нижняя задняя", DETAIL_GROUP_HORIZONTAL, innerWidth, REAR_BASE_RAIL_MM, qty, material));
    if (rearRails === 2) items.push(item(module.id, "Планка верхняя задняя", DETAIL_GROUP_HORIZONTAL, innerWidth, REAR_BASE_RAIL_MM, qty, material));
    if (rearRails && (module.height_mm < rearRails*REAR_BASE_RAIL_MM + thickness || workingDepth < thickness)) {
      warnings.push(`${module.id}: задние планки 100 мм не помещаются в корпус. Проверьте высоту и глубину.`);
    }
    if (!railModule) items.push(item(module.id, "Крыша", DETAIL_GROUP_HORIZONTAL, horizontalWidth, workingDepth, qty, material));
    if (railModule) {
      const railQty = module.type === MODULE_TYPE_SINK ? 2 : 3;
      items.push(item(
        module.id,
        "Планка верхняя",
        DETAIL_GROUP_HORIZONTAL,
        horizontalWidth,
        MODULE_TYPE_RAIL_HEIGHTS_MM[module.type],
        qty * railQty,
        material
      ));
    }
    if (moduleSupportsShelves(module) && module.shelves_count > 0) {
      items.push(item(module.id, "Полка", DETAIL_GROUP_HORIZONTAL, innerWidth, Math.max(0, workingDepth - 5), module.shelves_count * qty, material));
    }
    const sectionShelves = countSectionShelves(module);
    if (sectionShelves) {
      // Полки одинаковой ширины — одна деталь, из какой бы части они ни были.
      const byWidth = new Map();
      for (const { width, marks } of sectionLayout(module, thickness)) {
        if (marks.length) byWidth.set(width, (byWidth.get(width) || 0) + marks.length);
      }
      const customWidths = copySectionWidths(module).length > 0;
      byWidth.forEach((count, width) => items.push(item(module.id, "Полка", DETAIL_GROUP_HORIZONTAL, width, Math.max(0, workingDepth - 5), count * qty, material,
        `auto:${module.id}:Полка:sections${customWidths ? `:${width}` : ""}`)));
    }
    if (cabinet && module.partitions_count > 0) {
      if (hasSectionDrilling(module) && module.partitions_count > 1) {
        // Присадка у перегородок разная, их нельзя считать копиями одной детали.
        for (let index = 1; index <= module.partitions_count; index += 1) {
          items.push(item(module.id, `Внутренняя перегородка ${index}`, DETAIL_GROUP_VERTICAL, workingDepth, innerHeight, qty, material, null, { partitionIndex: index }));
        }
      } else {
        items.push(item(module.id, "Внутренняя перегородка", DETAIL_GROUP_VERTICAL, workingDepth, innerHeight, module.partitions_count * qty, material, null, hasSectionDrilling(module) ? { partitionIndex: 1 } : {}));
      }
    }
    if (moduleSupportsDrawers(module)) {
      module.drawers.forEach((rawDrawer, drawerIndex) => {
        const drawer = normalizeDrawer(rawDrawer, drawerIndex, project.drawerSlideSystem);
        const calculated = calculateDrawerParts(drawerSpace(module, project.materialThickness_mm).width, drawer, project.drawerSlideSystem, options.drawerSlideSettings);
        const drawerQty = drawer.qty * qty;
        if (calculated.isBlumTandem) {
          items.push(item(module.id, `Дно ящика ${drawerIndex + 1}`, DETAIL_GROUP_DRAWER, calculated.bottomWidth, calculated.bottomDepth, drawerQty, drawerMaterial, `auto:${module.id}:drawer:${drawer.id}:bottom`));
          items.push(item(module.id, `Перед и задник ящика ${drawerIndex + 1}`, DETAIL_GROUP_DRAWER, calculated.frontBackWidth, calculated.frontBackHeight, drawerQty * 2, drawerMaterial, `auto:${module.id}:drawer:${drawer.id}:front-back`));
          items.push(item(module.id, `Боковина ящика ${drawerIndex + 1}`, DETAIL_GROUP_DRAWER, calculated.sideWidth, calculated.sideHeight, drawerQty * 2, drawerMaterial, `auto:${module.id}:drawer:${drawer.id}:side`, { blumTandemSide: true }));
          return;
        }
        const rearPartName = drawer.type === DRAWER_TYPE_REAR_300
          ? `Спинка ящика ${drawerIndex + 1}`
          : `Задняя деталь ящика ${drawerIndex + 1}`;
        items.push(item(module.id, `Дно ящика ${drawerIndex + 1}`, DETAIL_GROUP_DRAWER, calculated.bottomWidth, calculated.bottomDepth, drawerQty, drawerMaterial, `auto:${module.id}:drawer:${drawer.id}:bottom`));
        items.push(item(module.id, rearPartName, DETAIL_GROUP_DRAWER, calculated.rearWidth, calculated.rearHeight, drawerQty, drawerMaterial, `auto:${module.id}:drawer:${drawer.id}:rear`));
      });
    }
    // Корпус из фасадного материала пилят вместе с фасадами: в общий раскрой он не идёт.
    if (withFronts) items.slice(first).forEach((part) => { if (part.partGroup !== DETAIL_GROUP_DRAWER) part.withFronts = true; });
    if (moduleHasBack(project,module)) {
      items.push(item(module.id, "Задняя стенка", DETAIL_GROUP_OTHER, module.width_mm - project.backPanelInset_mm, module.height_mm - project.backPanelInset_mm, qty, backMaterial, null, { moduleIndex }));
      warnings.push(`${module.id}: глубина корпуса уменьшена на ${backDepthAllowance(project, module)} мм из-за задней стенки.`);
    }
  });

  return { items, warnings };
}
