import { DEFAULTS } from "../config.js";
import { clampNumber, positiveInteger, positiveOrFallback, round1 } from "../utils.js";

export function sanitizeNestingSettings(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const filters = source.filters && typeof source.filters === "object" ? source.filters : {};
  const exportLayers = source.exportLayers && typeof source.exportLayers === "object" ? source.exportLayers : {};
  const groupingMode = ["off", "pairs", "auto"].includes(source.groupingMode) ? source.groupingMode : DEFAULTS.nesting.groupingMode;
  // "columns" — полосы с общим резом; "free" — каждая деталь сама по себе,
  // единственное ограничение — зазор между деталями.
  const layoutMode = ["columns", "free"].includes(source.layoutMode) ? source.layoutMode : DEFAULTS.nesting.layoutMode;
  const toolDiameter_mm = round1(Math.max(0.1, clampNumber(source.toolDiameter_mm, DEFAULTS.nesting.toolDiameter_mm)));
  return {
    sheetWidth_mm: round1(positiveOrFallback(source.sheetWidth_mm, DEFAULTS.nesting.sheetWidth_mm)),
    sheetLength_mm: round1(positiveOrFallback(source.sheetLength_mm, DEFAULTS.nesting.sheetLength_mm)),
    toolDiameter_mm,
    // Безопасное расстояние между соседними деталями/группами на листе (не между деталями
    // внутри одной пары — там зазор всегда равен диаметру инструмента). По умолчанию равно
    // диаметру инструмента — так старые проекты без этого поля ведут себя как раньше.
    groupSpacing_mm: round1(Math.max(0, clampNumber(source.groupSpacing_mm, toolDiameter_mm))),
    marginTop_mm: round1(Math.max(0, clampNumber(source.marginTop_mm, DEFAULTS.nesting.marginTop_mm))),
    marginRight_mm: round1(Math.max(0, clampNumber(source.marginRight_mm, DEFAULTS.nesting.marginRight_mm))),
    marginBottom_mm: round1(Math.max(0, clampNumber(source.marginBottom_mm, DEFAULTS.nesting.marginBottom_mm))),
    marginLeft_mm: round1(Math.max(0, clampNumber(source.marginLeft_mm, DEFAULTS.nesting.marginLeft_mm))),
    layoutMode,
    allowMixedDepths: source.allowMixedDepths == null ? DEFAULTS.nesting.allowMixedDepths : Boolean(source.allowMixedDepths),
    // Мелкие детали (спинки ящиков, планки мойки/индукции) укладываются в остатки
    // листа свободно; поворот на 90° нужен, чтобы они попадали в поперечные обрезки
    // в хвосте листа. Направления текстуры в модели детали нет, поэтому поворот
    // запрещён только для деталей со сверловкой — её координаты привязаны к неповёрнутой детали.
    rotateSmallParts: source.rotateSmallParts == null ? DEFAULTS.nesting.rotateSmallParts : Boolean(source.rotateSmallParts),
    depthTolerance_mm: round1(Math.max(0, clampNumber(source.depthTolerance_mm, DEFAULTS.nesting.depthTolerance_mm))),
    groupingMode,
    maxGroupMembers: Math.max(2, Math.min(12, positiveInteger(source.maxGroupMembers, DEFAULTS.nesting.maxGroupMembers))),
    exportLayers: {
      sheetBoundary: exportLayers.sheetBoundary !== false,
      externalContours: exportLayers.externalContours !== false,
      separationLines: exportLayers.separationLines !== false,
      individualContours: exportLayers.individualContours === true,
      drilling: exportLayers.drilling !== false,
      labels: exportLayers.labels === true
    },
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
