import {
  MODULE_TYPE_CABINET,
  MODULE_TYPE_LABELS,
  STRIP_LAYOUT_MODE_EFFICIENT,
  STRIP_LAYOUT_MODE_GROUPED,
  STRIP_LAYOUT_MODE_STRICT
} from "../../config.js";
import { countModuleLegs } from "../../domain/details.js";
import { planStrips } from "../../domain/strips.js";
import { positiveInteger, round1 } from "../../utils.js";

const STRIP_MODES = [
  [STRIP_LAYOUT_MODE_GROUPED, "Группировать"],
  [STRIP_LAYOUT_MODE_STRICT, "Максимально"],
  [STRIP_LAYOUT_MODE_EFFICIENT, "Экономный"]
];

export function buildProjectSummaryViewModel(modules = []) {
  return {
    empty: modules.length === 0,
    rows: modules.map((module) => ({
      id: String(module.id),
      typeLabel: MODULE_TYPE_LABELS[module.type] || MODULE_TYPE_LABELS[MODULE_TYPE_CABINET],
      width_mm: module.width_mm,
      height_mm: module.height_mm,
      depth_mm: module.depth_mm,
      qty: positiveInteger(module.qty, 1),
      legs: countModuleLegs(module)
    })),
    // Ножки — покупная фурнитура: в деталировку и раскрой они не идут, но их
    // надо заказать, поэтому итог показывается в сводке.
    legsTotal: modules.reduce((sum, module) => sum + countModuleLegs(module), 0)
  };
}

export function buildWarningsViewModel(warnings = []) {
  return {
    empty: warnings.length === 0,
    items: warnings.map((warning) => String(warning))
  };
}

export function buildStripSummaryViewModel(requirements = []) {
  return {
    empty: requirements.length === 0,
    rows: requirements.map((item) => ({
      stripWidth_mm: item.stripWidth_mm,
      stripsCount: item.stripsCount,
      material: String(item.material),
      piecesCount: item.piecesCount,
      usableLength_mm: item.usableLength_mm,
      totalWaste_mm: item.totalWaste_mm
    }))
  };
}

export function buildStripComparisonViewModel(pieces = [], stripSettings = {}) {
  return {
    empty: pieces.length === 0,
    modes: pieces.length ? STRIP_MODES.map(([mode, label]) => {
      const planning = planStrips(pieces, stripSettings, mode);
      return {
        mode,
        label,
        active: stripSettings.layoutMode === mode,
        stripsCount: planning.layouts.length,
        waste_mm: round1(planning.requirements.reduce((sum, item) => sum + item.totalWaste_mm, 0)),
        cutsCount: planning.layouts.reduce((sum, layout) => sum + layout.cuts.length, 0)
      };
    }) : []
  };
}
