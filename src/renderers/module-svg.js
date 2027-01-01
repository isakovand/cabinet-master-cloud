import { calculateShelfDrilling, hangerOpeningIndices } from "../domain/drilling.js";
import { modulePadHeight, hasOpenBottom, hasBottomPanel, rearRailCount, REAR_BASE_RAIL_MM, BASE_SIDE_EXTENSION_MM, moduleThickness } from "../domain/cabinet-base.js";
import {
  CHEBURASHKA_DIRECTION_LEFT,
  CHEBURASHKA_DIRECTION_RIGHT,
  LEG_CENTER_MIN_WIDTH_MM,
  LEG_HEIGHT_MM,
  MODULE_TYPE_CABINET,
  MODULE_TYPE_CHEBURASHKA,
  MODULE_TYPE_INDUCTION,
  MODULE_TYPE_RAIL_HEIGHTS_MM,
  MODULE_TYPE_SINK
} from "../config.js";
import { partitionLayout, sectionLayout } from "../domain/section-shelves.js";
import { positiveInteger, round1 } from "../utils.js";

const MODULE_TYPES = new Set([MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION, MODULE_TYPE_CHEBURASHKA]);

function normalizeModuleType(value) {
  return MODULE_TYPES.has(value) ? value : MODULE_TYPE_CABINET;
}

export function buildModulePreviewOffsets(module, innerY, innerHeight, shelfThicknessPx, workingGapsMm = []) {
  if (module.shelves_count <= 0) return [];
  const totalWorkingGapMm = workingGapsMm.reduce((sum, gap) => sum + gap, 0);
  if (totalWorkingGapMm <= 0) {
    const totalShelfThickness = shelfThicknessPx * module.shelves_count;
    const clearGap = Math.max(0, (innerHeight - totalShelfThickness) / (module.shelves_count + 1));
    return Array.from({ length: module.shelves_count }, (_, index) =>
      innerY + clearGap * (index + 1) + shelfThicknessPx * index
    );
  }
  const totalVisualGapPx = Math.max(0, innerHeight - shelfThicknessPx * module.shelves_count);
  const gapScale = totalVisualGapPx / totalWorkingGapMm;
  let cursor = innerY + workingGapsMm[0] * gapScale;
  const offsets = [cursor];
  for (let shelfIndex = 1; shelfIndex < module.shelves_count; shelfIndex += 1) {
    cursor += shelfThicknessPx + workingGapsMm[shelfIndex] * gapScale;
    offsets.push(cursor);
  }
  return offsets;
}

/** Отступ центра крайней ножки от края модуля, мм. */
const LEG_INSET_MM = 60;

function buildLegCentres(module, x, scaledWidth, scale) {
  const inset = Math.min(LEG_INSET_MM * scale, scaledWidth / 2 - 2);
  const centres = [x + inset, x + scaledWidth - inset];
  // Широкому модулю середина провисает — третья ножка по центру.
  if ((Number(module.width_mm) || 0) >= LEG_CENTER_MIN_WIDTH_MM) centres.splice(1, 0, x + scaledWidth / 2);
  return centres;
}

/**
 * Геометрия ножек: площадка под дном, стойка и опорная пятка — по три
 * прямоугольника на ножку. Вынесено сюда, чтобы превью модуля и этикетка
 * рисовали одно и то же; этикетка добавляет их своими командами board().
 */
export function buildModuleLegGeometry(module, { x, top, scaledWidth, scale, legHeight }) {
  const plateWidth = Math.min(55 * scale, scaledWidth / 3);
  const postWidth = Math.max(0.6, Math.min(31 * scale, scaledWidth / 4));
  const footWidth = Math.min(48 * scale, scaledWidth / 3.5);
  const plateHeight = Math.min(legHeight * 0.18, 18 * scale);
  const footHeight = Math.min(legHeight * 0.18, 18 * scale);
  const postHeight = Math.max(0, legHeight - plateHeight - footHeight);
  const footTop = top + legHeight - footHeight;
  return buildLegCentres(module, x, scaledWidth, scale).flatMap((centre) => [
    { centre, part: "plate", x: centre - plateWidth / 2, y: top, width: plateWidth, height: plateHeight },
    { centre, part: "post", x: centre - postWidth / 2, y: top + plateHeight, width: postWidth, height: postHeight },
    { centre, part: "foot", x: centre - footWidth / 2, y: footTop, width: footWidth, height: footHeight }
  ]);
}

/** Ножки на превью: те же прямоугольники плюс насечка на пятке. */
function buildModuleLegsSvg(module, geometryOptions) {
  return buildModuleLegGeometry(module, geometryOptions).map((piece) => {
    const rect = `<rect class="module-leg" x="${round1(piece.x)}" y="${round1(piece.y)}" width="${round1(piece.width)}" height="${round1(piece.height)}" />`;
    if (piece.part !== "foot") return rect;
    const hatch = [-0.28, 0, 0.28].map((offset) => {
      const hatchX = round1(piece.centre + piece.width * offset);
      return `<line class="module-leg-hatch" x1="${hatchX}" y1="${round1(piece.y + piece.height * 0.22)}" x2="${hatchX}" y2="${round1(piece.y + piece.height * 0.78)}" />`;
    }).join("");
    return rect + hatch;
  }).join("");
}

export function renderModuleSvg(module, options = {}) {
  const viewBox = 320;
  const padding = 34;
  const available = viewBox - padding * 2;
  const moduleType = normalizeModuleType(module.type);
  const width = Math.max(1, module.width_mm);
  const height = Math.max(1, module.height_mm);
  // Ножки входят в габарит превью, иначе они вылезли бы за рамку.
  const padHeightMm = modulePadHeight(module);
  const legHeightMm = module.bottomModule ? LEG_HEIGHT_MM : padHeightMm;
  const scale = Math.min(available / width, available / (height + legHeightMm));
  const scaledWidth = width * scale;
  const scaledHeight = height * scale;
  const scaledLegHeight = legHeightMm * scale;
  const x = (viewBox - scaledWidth) / 2;
  const y = (viewBox - (scaledHeight + scaledLegHeight)) / 2;
  const boardThickness = Math.max(1.2, Number(moduleThickness(module, options.materialThicknessMm) || 0) * scale);
  const rawEarWidth = moduleType === MODULE_TYPE_CHEBURASHKA ? Math.max(0, module.cheburashkaEar_mm) * scale : 0;
  const maxEarWidth = Math.max(0, scaledWidth - boardThickness * 3);
  const earWidth = Math.min(rawEarWidth, maxEarWidth);
  const cheburashkaLeft = moduleType === MODULE_TYPE_CHEBURASHKA && module.cheburashkaDirection === CHEBURASHKA_DIRECTION_LEFT;
  const cheburashkaRight = moduleType === MODULE_TYPE_CHEBURASHKA && module.cheburashkaDirection === CHEBURASHKA_DIRECTION_RIGHT;
  const leftBoardX = cheburashkaLeft ? x + boardThickness + earWidth : x;
  const rightBoardX = cheburashkaRight ? x + scaledWidth - boardThickness * 2 - earWidth : x + scaledWidth - boardThickness;
  const leftBoardFull = moduleType !== MODULE_TYPE_CHEBURASHKA || cheburashkaRight;
  const rightBoardFull = moduleType !== MODULE_TYPE_CHEBURASHKA || cheburashkaLeft;
  const leftBoardY = leftBoardFull ? y : y + boardThickness;
  const rightBoardY = rightBoardFull ? y : y + boardThickness;
  const shortBoardHeight = Math.max(0, scaledHeight - boardThickness - (hasOpenBottom(module)?BASE_SIDE_EXTENSION_MM*scale+boardThickness:hasBottomPanel(module)?boardThickness:0));
  const leftBoardHeight = leftBoardFull ? scaledHeight : shortBoardHeight;
  const rightBoardHeight = rightBoardFull ? scaledHeight : shortBoardHeight;
  const innerX = x + boardThickness;
  const innerY = y + boardThickness;
  const innerWidth = Math.max(0, scaledWidth - boardThickness * 2);
  const innerHeight = Math.max(0, hasOpenBottom(module)||hasBottomPanel(module) ? scaledHeight - boardThickness*2 - (hasOpenBottom(module)?BASE_SIDE_EXTENSION_MM*scale:0) : scaledHeight - boardThickness);
  const railHeight = Math.min(innerHeight, Math.max(boardThickness, (MODULE_TYPE_RAIL_HEIGHTS_MM[moduleType] || 0) * scale));
  const interiorEnabled = moduleType === MODULE_TYPE_CABINET;
  const shelfOffsets = interiorEnabled
    ? buildModulePreviewOffsets(module, innerY, innerHeight, boardThickness, options.workingShelfGaps || [])
    : [];
  const parts = partitionLayout({ ...module, type: moduleType }, innerX, innerWidth, boardThickness, Number(options.materialThicknessMm) || 16.5);
  const shelvesSvg = shelfOffsets.map((top) =>
    `<rect class="module-shelf" x="${innerX}" y="${top}" width="${innerWidth}" height="${boardThickness}" />`
  ).join("");
  const rodsSvg=hangerOpeningIndices(module).length?calculateShelfDrilling(module,{materialThickness_mm:Number(options.materialThicknessMm)||16.5,backPanelEnabled:false}).points.filter(p=>p.kind==="hanger"&&!p.invalid).map(p=>`<line data-part="hanger-rod" x1="${innerX}" y1="${y+p.y*scale}" x2="${innerX+innerWidth}" y2="${y+p.y*scale}" stroke="#626a6c" stroke-width="${Math.max(1.5,20*scale)}"/>`).join(""):"";
  const sectionShelvesSvg = sectionLayout(module, Number(options.materialThicknessMm) || 16.5).flatMap((section) => section.error ? [] : section.marks.map((mark) =>
    `<rect class="module-shelf" x="${parts.sections[section.index]}" y="${y + (mark - 5) * scale - boardThickness}" width="${parts.widths[section.index]}" height="${boardThickness}" />`
  )).join("");
  const partitionsSvg = sectionShelvesSvg + parts.partitions.map((position) =>
    `<rect class="module-partition" x="${position}" y="${innerY}" width="${boardThickness}" height="${innerHeight}" />`
  ).join("");
  const railSvg = [MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(moduleType)
    ? `<rect class="module-rail" x="${innerX}" y="${innerY}" width="${innerWidth}" height="${railHeight}" />`
    : "";
  const legsSvg = module.bottomModule
    ? buildModuleLegsSvg(module, { x, top: y + scaledHeight, scaledWidth, scale, legHeight: scaledLegHeight })
    : padHeightMm ? [x,x+scaledWidth-boardThickness].map(px=>`<rect data-part="foot" x="${round1(px)}" y="${round1(y+scaledHeight)}" width="${round1(boardThickness)}" height="${round1(scaledLegHeight)}" fill="#85898d"/>`).join(""):"";

  return `
    <svg viewBox="0 0 ${viewBox} ${viewBox}" role="img" aria-label="${module.id}">
      <rect class="module-board" x="${leftBoardX}" y="${leftBoardY}" width="${boardThickness}" height="${leftBoardHeight}" />
      <rect class="module-board" x="${rightBoardX}" y="${rightBoardY}" width="${boardThickness}" height="${rightBoardHeight}" />
      <rect class="module-board" x="${innerX}" y="${y}" width="${innerWidth}" height="${boardThickness}" />
      ${rearRailCount(module)>=1?`<rect class="module-board" data-part="rear-base-rail" x="${innerX}" y="${y+scaledHeight-REAR_BASE_RAIL_MM*scale}" width="${innerWidth}" height="${REAR_BASE_RAIL_MM*scale}" />`:hasBottomPanel(module)?`<rect class="module-board" x="${innerX}" y="${y + scaledHeight - boardThickness}" width="${innerWidth}" height="${boardThickness}" />`:""}${rearRailCount(module)===2?`<rect class="module-board" data-part="rear-top-rail" x="${innerX}" y="${innerY}" width="${innerWidth}" height="${REAR_BASE_RAIL_MM*scale}" />`:""}
      ${railSvg}
      ${shelvesSvg}${rodsSvg}
      ${partitionsSvg}${legsSvg}
      <text class="module-label" x="${x}" y="${Math.max(22, y - 8)}">${module.id}${positiveInteger(module.qty, 1) > 1 ? ` ×${positiveInteger(module.qty, 1)}` : ""}</text>
      <text class="module-subtle" x="${x}" y="${y + scaledHeight + scaledLegHeight + 18}">
        ${round1(module.width_mm)} × ${round1(module.height_mm)} × ${round1(module.depth_mm)} мм
      </text>
    </svg>
  `;
}
