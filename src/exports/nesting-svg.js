import {
  DETAIL_GROUP_DRAWER,
  DETAIL_GROUP_VERTICAL,
  SHELF_HOLE_DIAMETER_MM
} from "../config.js";
import { drillLocalX, isMirroredSidePart } from "../domain/drilling.js";
import { buildNestingPlacementModuleName, getNestingPartLabelCategory } from "../renderers/labels.js";
import { clampNumber, positiveInteger, round1 } from "../utils.js";

const escapeXml = (value) => String(value)
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#039;");

function mergeHorizontalCutSegments(segments) {
  const grouped = new Map();
  segments.forEach((segment) => {
    const key = String(round1(segment.y));
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(segment);
  });
  const merged = [];
  grouped.forEach((sameY, key) => {
    sameY.sort((a, b) => a.x1 - b.x1).forEach((segment) => {
      const previous = merged.at(-1);
      if (previous && previous.y === clampNumber(key) && segment.x1 <= previous.x2 + 0.01) previous.x2 = Math.max(previous.x2, segment.x2);
      else merged.push({ ...segment, y: clampNumber(key) });
    });
  });
  return merged;
}

export function getNestingPartCategory(placement) {
  if (String(placement.detailId || "").startsWith("custom:")) return "C";
  if (placement.partName === "Полка") return "S";
  if (placement.partGroup === DETAIL_GROUP_VERTICAL) return "V";
  return "H";
}

export function buildNestingPlacementLabel(placement, modules = []) {
  // Подпись всегда «длина*глубина» самой детали. У повёрнутой на 90° мелочи
  // width_mm/height_mm — это уже размеры НА ЛИСТЕ, поэтому их надо вернуть обратно.
  const dimensions = placement.rotated
    ? `${round1(placement.width_mm)}*${round1(placement.height_mm)}`
    : `${round1(placement.height_mm)}*${round1(placement.width_mm)}`;
  if (placement.partGroup === DETAIL_GROUP_DRAWER) {
    const fallback = modules.find((module) => module.id === placement.moduleId);
    const moduleWidth = round1(Math.max(0, clampNumber(placement.moduleWidth_mm, fallback?.width_mm || 0)));
    return `D-${moduleWidth} · ${dimensions}`;
  }
  const copyCount = positiveInteger(placement.moduleCopyCount, 1);
  const copyIndex = Math.min(copyCount, positiveInteger(placement.moduleCopyIndex, 1));
  const moduleName = `${placement.moduleId}${copyCount > 1 ? `-${copyIndex}` : ""}`;
  return `${getNestingPartCategory(placement)} · ${moduleName} · ${dimensions}`;
}

function buildPreviewLabel(placement) {
  const { width_mm: width, height_mm: height, x_mm, y_mm } = placement;
  const moduleName = buildNestingPlacementModuleName(placement).replace(/^m(?=\d)/, "M");
  const code = moduleName + getNestingPartLabelCategory(placement);
  const dimensions = placement.rotated
    ? `${round1(width)} × ${round1(height)}`
    : `${round1(height)} × ${round1(width)}`;
  const vertical = width < 240 && height > width * 1.25;
  const length = (vertical ? height : width) * 0.88;
  const breadth = (vertical ? width : height) * 0.84;
  const size = Math.min(64, length / (code.length * 0.9), breadth / 1.1);
  const subSize = Math.min(size * 0.58, length / (dimensions.length * 0.62));
  const showSize = breadth >= 85 && subSize >= 14;
  const font = showSize ? Math.min(size, (breadth - subSize) / 1.2) : size;
  const transform = `translate(${round1(x_mm + width / 2)} ${round1(y_mm + height / 2)})${vertical ? " rotate(-90)" : ""}`;
  return `<g class="nest-preview-code" transform="${transform}">
    <text y="${showSize ? -round1(subSize * 0.62) : 0}" font-size="${round1(font)}" font-weight="800">${escapeXml(code)}</text>
    ${showSize ? `<text y="${round1(font * 0.6)}" font-size="${round1(subSize)}">${dimensions}</text>` : ""}
  </g>`;
}

function buildLabelSvg(placement, modules) {
  const label = buildNestingPlacementLabel(placement, modules);
  const narrow = placement.width_mm < 240;
  const availableLength = narrow ? placement.height_mm : placement.width_mm;
  const fontSize = round1(Math.max(32, Math.min(52, availableLength / Math.max(1, label.length * 0.56))));
  const centerX = round1(placement.x_mm + placement.width_mm / 2);
  const centerY = round1(placement.y_mm + placement.height_mm / 2);
  const transform = narrow ? ` transform="rotate(90 ${centerX} ${centerY})"` : "";
  return `<text class="nest-label" x="${centerX}" y="${centerY}" font-size="${fontSize}"${transform}>${escapeXml(label)}</text>`;
}

function buildWorkContour(item, attributes = "") {
  return `<rect class="nest-work-contour"${attributes} x="${item.x_mm}" y="${item.y_mm}" width="${item.width_mm}" height="${item.height_mm}" />`;
}

function renderLegacyNestingSvg(sheet, options = {}) {
  const showLabels = options.showLabels !== false;
  const declaration = options.xmlDeclaration === false ? "" : `<?xml version="1.0" encoding="UTF-8"?>\n`;
  const nestedPosition = options.nested ? ` x="${clampNumber(options.x, 0)}" y="${clampNumber(options.y, 0)}"` : "";
  const physicalUnit = options.nested ? "" : "mm";
  const groupSpacing = sheet.groupSpacing_mm ?? sheet.toolDiameter_mm;
  const groupSpacingHalf = groupSpacing / 2;
  const usableLeft = sheet.marginLeft_mm;
  const occupiedWidth = sheet.columnCount * sheet.depth_mm + Math.max(0, sheet.columnCount - 1) * groupSpacing;
  const usableRight = Math.min(sheet.width_mm - sheet.marginRight_mm, usableLeft + occupiedWidth);
  const contourTop = Math.max(0, Math.min(...sheet.placements.map((placement) => placement.y_mm)));
  const contourBottom = Math.min(sheet.length_mm, Math.max(...sheet.placements.map((placement) => placement.y_mm + placement.height_mm)));
  const horizontalSegments = mergeHorizontalCutSegments((sheet.freeLayout ? [] : sheet.placements.filter((placement) => placement.column !== -1)).map((placement) => ({
    y: Math.min(sheet.length_mm - sheet.marginBottom_mm, placement.y_mm + placement.height_mm + groupSpacingHalf),
    x1: Math.max(usableLeft, placement.x_mm - groupSpacingHalf),
    x2: Math.min(usableRight, placement.x_mm + placement.width_mm + groupSpacingHalf)
  }))).filter((segment) => segment.y < contourBottom - 0.01).map((segment) => ({
    ...segment, x1: Math.max(0, segment.x1 - 10), x2: Math.min(sheet.width_mm, segment.x2 + 10)
  }));
  const pieceRects = sheet.placements.map((placement) => `

    ${showLabels ? buildLabelSvg(placement, options.modules || []) : ""}
  `).join("");
  const workContours = sheet.placements.map((item) => buildWorkContour(item)).join("");
  const drillCircles = sheet.placements.flatMap((placement) => (placement.drillPoints || []).map((point) =>
    `<circle class="nest-drill" cx="${round1(placement.x_mm + drillLocalX(placement, point.x))}" cy="${round1(placement.y_mm + point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" />`
  )).join("");
  const drillSlots = sheet.placements.flatMap((placement) => (placement.drillShapes || []).map((shape) =>
    shape.type === "roundedRect"
      ? `<rect class="nest-drill" x="${round1(placement.x_mm + shape.x)}" y="${round1(placement.y_mm + shape.y)}" width="${round1(shape.width)}" height="${round1(shape.height)}" rx="${round1(shape.radius)}" ry="${round1(shape.radius)}" />`
      : ""
  )).join("");
  const horizontalLines = horizontalSegments.map((line) => `<line class="nest-cut" x1="${round1(line.x1)}" y1="${round1(line.y)}" x2="${round1(line.x2)}" y2="${round1(line.y)}" />`).join("");
  const verticalLines = Array.from({ length: Math.max(0, sheet.columnCount - 1) }, (_, index) => {
    const x = round1(usableLeft + (index + 1) * sheet.depth_mm + index * groupSpacing + groupSpacingHalf);
    return `<line class="nest-cut" x1="${x}" y1="${round1(Math.max(0, contourTop - 10))}" x2="${x}" y2="${round1(Math.min(sheet.length_mm, contourBottom + 10))}" />`;
  }).join("");
  return `${declaration}<svg xmlns="http://www.w3.org/2000/svg"${nestedPosition} width="${sheet.width_mm}${physicalUnit}" height="${sheet.length_mm}${physicalUnit}" viewBox="0 0 ${sheet.width_mm} ${sheet.length_mm}">
  <style>
    .nest-sheet { fill: none; stroke: #2C241B; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-work-contour { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-piece { fill: none; stroke: #4EA1FF; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-cut { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-drill { fill: none; stroke: #111; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-label { fill: #2c241b; stroke: white; stroke-width: 7; paint-order: stroke fill; font-family: Arial, sans-serif; font-weight: 800; text-anchor: middle; dominant-baseline: central; }
  </style>
  <g id="sheet"><rect class="nest-sheet" x="0" y="0" width="${sheet.width_mm}" height="${sheet.length_mm}" /></g>
  <g id="work-contour">${workContours}</g>
  <g id="pieces">${pieceRects}</g>
  <g id="DRILL">${drillCircles}${drillSlots}</g>
  <g id="cut-lines">${verticalLines}${horizontalLines}</g>
</svg>`;
}

export const DEFAULT_NESTING_EXPORT_LAYERS = Object.freeze({
  sheetBoundary: true,
  externalContours: true,
  separationLines: true,
  individualContours: false,
  drilling: true,
  labels: false
});

export function normalizeNestingExportLayers(value) {
  const source = value && typeof value === "object" ? value : {};
  return {
    sheetBoundary: source.sheetBoundary !== false,
    externalContours: source.externalContours !== false,
    separationLines: source.separationLines !== false,
    individualContours: source.individualContours === true,
    drilling: source.drilling !== false,
    labels: source.labels === true
  };
}

export function withoutNestingCutLines(value) {
  return { ...normalizeNestingExportLayers(value), externalContours: false, separationLines: false, individualContours: false };
}

/**
 * Сверловка одной детали. Вынесено отдельно от individual/label — эти три вида геометрии
 * должны попасть в ОДНУ группу на физическую деталь (см. buildPieceGroup), иначе при
 * импорте SVG в внешние программы (например Adobe Illustrator) контур и его отверстия
 * разъезжаются как разные объекты: связывающий их атрибут data-detail-id при импорте
 * не сохраняется, а группа — сохраняется.
 */
function buildDrillMarkup(placement) {
  const points = (placement.drillPoints || []).map((point) =>
    `<circle class="nest-drill" cx="${round1(placement.x_mm + drillLocalX(placement, point.x))}" cy="${round1(placement.y_mm + point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" />`);
  const shapes = (placement.drillShapes || []).map((shape) => shape.type === "roundedRect"
    ? `<rect class="nest-drill" x="${round1(placement.x_mm + shape.x)}" y="${round1(placement.y_mm + shape.y)}" width="${round1(shape.width)}" height="${round1(shape.height)}" rx="${round1(shape.radius)}" ry="${round1(shape.radius)}" />`
    : "");
  return [...points, ...shapes].join("");
}

function buildIndividualRect(placement) {
  return `<rect class="nest-piece" x="${placement.x_mm}" y="${placement.y_mm}" width="${placement.width_mm}" height="${placement.height_mm}" />`;
}

/**
 * Заливка по типу детали — те же цвета, что у чипов в «Распиле». Только для
 * превью на экране: в выгружаемый на станок SVG цвет не идёт.
 */
const PREVIEW_TONES = {
  vertical: "#eef9f0",
  horizontal: "#edf4ff",
  shelf: "#fbeef6",
  drawer: "#fff0df",
  custom: "#f1eee8"
};

/** Отдельно от getNestingPartCategory: та участвует в подписях и в эталонных SVG. */
function previewTone(placement) {
  if (placement.partGroup === DETAIL_GROUP_DRAWER) return PREVIEW_TONES.drawer;
  if (String(placement.detailId || "").startsWith("custom:")) return PREVIEW_TONES.custom;
  if (placement.partName === "Полка") return PREVIEW_TONES.shelf;
  if (placement.partGroup === DETAIL_GROUP_VERTICAL) return PREVIEW_TONES.vertical;
  return PREVIEW_TONES.horizontal;
}

function buildPreviewFill(placement) {
  return `<rect class="nest-tone" x="${placement.x_mm}" y="${placement.y_mm}" width="${placement.width_mm}" height="${placement.height_mm}" fill="${previewTone(placement)}" />`;
}

/** Отступ линии лицевой кромки внутрь контура детали, мм. */
const FACE_EDGE_INSET_MM = 4;

/**
 * Лицевая кромка на превью. Ось stripWidth детали — это глубина модуля, и её
 * нулевой конец смотрит вперёд: от него же отмеряется сверловка (edgeFront в
 * calculateShelfDrilling). У правой боковины деталь отражена, поэтому лицо
 * оказывается на противоположном краю — признак тот же, что у зеркала
 * сверловки. У повёрнутой на 90° детали ось глубины идёт по вертикали.
 *
 * У деталей ящика лицевой кромки нет — там её не оклеивают.
 */
function buildFaceEdge(placement) {
  if (placement.partGroup === DETAIL_GROUP_DRAWER) return "";
  const farSide = isMirroredSidePart(placement);
  const inset = FACE_EDGE_INSET_MM;
  if (placement.rotated) {
    const y = farSide ? placement.y_mm + placement.height_mm - inset : placement.y_mm + inset;
    return `<line class="nest-face" x1="${round1(placement.x_mm + inset)}" y1="${round1(y)}" x2="${round1(placement.x_mm + placement.width_mm - inset)}" y2="${round1(y)}" />`;
  }
  const x = farSide ? placement.x_mm + placement.width_mm - inset : placement.x_mm + inset;
  return `<line class="nest-face" x1="${round1(x)}" y1="${round1(placement.y_mm + inset)}" x2="${round1(x)}" y2="${round1(placement.y_mm + placement.height_mm - inset)}" />`;
}

function renderStructuredNestingSvg(sheet, options) {
  const layers = normalizeNestingExportLayers(options.layers);
  // Заливка по типам и метка лицевой кромки — только для экрана. В файле,
  // который уходит на станок, лишней геометрии и цвета быть не должно.
  const preview = options.preview === true;
  const previewStyle = preview
    ? `
    .nest-tone { stroke: none; }
    .nest-preview-code { font-family: Arial, sans-serif; fill: #191d22; stroke: white; stroke-width: 0.08em; paint-order: stroke fill; text-anchor: middle; dominant-baseline: central; }
    .nest-face { fill: none; stroke: #2c241b; stroke-width: 6; stroke-linecap: round; }`
    : "";
  const modules = options.modules || [];
  const declaration = options.xmlDeclaration === false ? "" : `<?xml version="1.0" encoding="UTF-8"?>\n`;
  const nestedPosition = options.nested ? ` x="${clampNumber(options.x, 0)}" y="${clampNumber(options.y, 0)}"` : "";
  const physicalUnit = options.nested ? "" : "mm";
  // Расстояние между СОСЕДНИМИ деталями/группами (не между деталями внутри одной пары —
  // там зазор всегда равен диаметру инструмента, см. expandCompoundPlacements).
  const groupSpacing = sheet.groupSpacing_mm ?? sheet.toolDiameter_mm;
  const groupSpacingHalf = groupSpacing / 2;
  const compoundGroups = sheet.compoundGroups || [];
  const groupedIds = new Set(compoundGroups.flatMap((group) => group.members.map((member) => member.compoundGroupId)));
  const singles = sheet.placements
    .map((placement, index) => ({ placement, index }))
    .filter(({ placement }) => !groupedIds.has(placement.compoundGroupId));
  const usableLeft = sheet.marginLeft_mm;
  const occupiedWidth = sheet.columnCount * sheet.depth_mm + Math.max(0, sheet.columnCount - 1) * groupSpacing;
  const usableRight = Math.min(sheet.width_mm - sheet.marginRight_mm, usableLeft + occupiedWidth);
  const contourTop = Math.max(0, Math.min(...sheet.placements.map((placement) => placement.y_mm)));
  const contourBottom = Math.min(sheet.length_mm, Math.max(...sheet.placements.map((placement) => placement.y_mm + placement.height_mm)));
  const contour = buildWorkContour;

  // Каждая физическая деталь (или общий блэнк из нескольких деталей в компаунд-группе) —
  // это ОДНА <g id="..."> с уникальным id, а не разбросанные по типу-слоям фрагменты.
  // Программы импорта SVG (Illustrator и т.п.) сохраняют group id как имя объекта, но не
  // произвольные data-*-атрибуты на отдельных элементах — поэтому связь "контур+отверстия+
  // подпись = одна деталь" должна быть выражена вложенностью, а не атрибутом.
  const pieceGroups = singles.map(({ placement, index }) => {
    const parts = [
      preview ? buildPreviewFill(placement) : "",
      layers.externalContours ? contour(placement) : "",
      layers.individualContours && !layers.externalContours ? buildIndividualRect(placement) : "",
      layers.drilling ? buildDrillMarkup(placement) : "",
      preview ? buildFaceEdge(placement) : "",
      preview ? buildPreviewLabel(placement) : layers.labels ? buildLabelSvg(placement, modules) : ""
    ].join("");
    return `<g id="piece-${index}" data-detail-id="${escapeXml(placement.detailId || "")}">${parts}</g>`;
  }).join("");

  const compoundGroupMarkup = compoundGroups.map((group) => {
    const outer = layers.externalContours ? contour(group, ` data-compound-group="${escapeXml(group.id)}" data-members="${group.memberCount}"`) : "";
    const members = group.members.map((member) => [
      preview ? buildPreviewFill(member) : "",
      layers.individualContours ? buildIndividualRect(member) : "",
      layers.drilling ? buildDrillMarkup(member) : "",
      preview ? buildFaceEdge(member) : "",
      preview ? buildPreviewLabel(member) : layers.labels ? buildLabelSvg(member, modules) : ""
    ].join("")).join("");
    const separators = layers.separationLines ? group.separators.map((line) => line.orientation === "vertical"
      ? `<line class="nest-separation" x1="${line.x_mm}" y1="${line.y1_mm}" x2="${line.x_mm}" y2="${line.y2_mm}" />`
      : `<line class="nest-separation" x1="${line.x1_mm}" y1="${line.y_mm}" x2="${line.x2_mm}" y2="${line.y_mm}" />`
    ).join("") : "";
    return `<g id="${escapeXml(group.id)}" data-compound-group="${escapeXml(group.id)}" data-members="${group.memberCount}">${outer}${members}${separators}</g>`;
  }).join("");

  const groupsById = new Map(compoundGroups.map((group) => [group.id, group]));
  // Линия разделения имеет смысл только между деталями, стоящими в одной колонке
  // друг над другом. Деталь, уложенная свободно (column === -1), режется по
  // собственному контуру, а на листе свободной раскладки колонок нет вообще —
  // линия там прошла бы поперёк соседних деталей.
  const cutBoundaryPlacements = sheet.freeLayout ? [] : sheet.placements
    .filter((placement) => placement.column !== -1)
    .filter((placement) => !placement.compoundGroupId || placement.compoundMemberIndex === placement.compoundMemberCount)
    .map((placement) => placement.compoundGroupId ? groupsById.get(placement.compoundGroupId) || placement : placement);
  const horizontalSegments = layers.separationLines ? mergeHorizontalCutSegments(cutBoundaryPlacements.map((placement) => ({
    y: Math.min(sheet.length_mm - sheet.marginBottom_mm, placement.y_mm + placement.height_mm + groupSpacingHalf),
    x1: Math.max(usableLeft, placement.x_mm - groupSpacingHalf),
    x2: Math.min(usableRight, placement.x_mm + placement.width_mm + groupSpacingHalf)
  }))).filter((segment) => segment.y < contourBottom - 0.01).map((segment) => ({
    ...segment, x1: Math.max(0, segment.x1 - 10), x2: Math.min(sheet.width_mm, segment.x2 + 10)
  })) : [];
  const horizontalLines = horizontalSegments.map((line) => `<line class="nest-cut" x1="${round1(line.x1)}" y1="${round1(line.y)}" x2="${round1(line.x2)}" y2="${round1(line.y)}" />`).join("");
  const verticalLines = layers.separationLines ? Array.from({ length: Math.max(0, sheet.columnCount - 1) }, (_, index) => {
    const x = round1(usableLeft + (index + 1) * sheet.depth_mm + index * groupSpacing + groupSpacingHalf);
    return `<line class="nest-cut" x1="${x}" y1="${round1(Math.max(0, contourTop - 10))}" x2="${x}" y2="${round1(Math.min(sheet.length_mm, contourBottom + 10))}" />`;
  }).join("") : "";
  const metadata = escapeXml(JSON.stringify(sheet.placements.map((placement) => ({ detailId: placement.detailId, moduleId: placement.moduleId, compoundGroupId: placement.compoundGroupId || null, memberIndex: placement.compoundMemberIndex || null }))));
  const sheetBoundary = layers.sheetBoundary ? `<rect class="nest-sheet" x="0" y="0" width="${sheet.width_mm}" height="${sheet.length_mm}" />` : "";
  return `${declaration}<svg xmlns="http://www.w3.org/2000/svg"${nestedPosition} width="${sheet.width_mm}${physicalUnit}" height="${sheet.length_mm}${physicalUnit}" viewBox="0 0 ${sheet.width_mm} ${sheet.length_mm}">
  <style>
    .nest-sheet { fill: none; stroke: #2C241B; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-work-contour { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-piece { fill: none; stroke: #4EA1FF; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-separation { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-cut { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-drill { fill: none; stroke: #111; stroke-width: ${options.preview ? 1 : 0.01}; }${previewStyle}
    .nest-label { fill: #2c241b; stroke: white; stroke-width: 7; paint-order: stroke fill; font-family: Arial, sans-serif; font-weight: 800; text-anchor: middle; dominant-baseline: central; }
  </style>
  <metadata id="member-metadata">${metadata}</metadata>
  <g id="sheet">${sheetBoundary}</g>
  <g id="internal-cuts">${verticalLines}${horizontalLines}</g>
  ${pieceGroups}
  ${compoundGroupMarkup}
</svg>`;
}

export function renderNestingSvg(sheet, options = {}) {
  if (!options.preview && !options.layers && !(sheet.compoundGroups || []).length) return renderLegacyNestingSvg(sheet, options);
  return renderStructuredNestingSvg(sheet, options);
}

export function renderCombinedNestingSvg(plan, options = {}) {
  const gap = 20;
  const width = Math.max(1, ...plan.sheets.map((sheet) => sheet.width_mm));
  const height = plan.sheets.reduce((sum, sheet) => sum + sheet.length_mm, 0) + Math.max(0, plan.sheets.length - 1) * gap;
  let offsetY = 0;
  const sheets = plan.sheets.map((sheet) => {
    const svg = renderNestingSvg(sheet, { showLabels: false, xmlDeclaration: false, nested: true, x: 0, y: offsetY, modules: options.modules, layers: options.layers });
    offsetY += sheet.length_mm + gap;
    return svg;
  }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
${sheets}
</svg>`;
}
