import { moduleInteriorHeight, moduleLowerClearance, moduleThickness } from "./cabinet-base.js";
import { renumberOpeningFacades } from "./facades.js";
import { backDepthAllowance } from "./project.js";
import {
  DEFAULT_SHELF_HOLE_EDGE_MM,
  MODULE_TYPE_INDUCTION,
  MODULE_TYPE_RAIL_HEIGHTS_MM,
  MODULE_TYPE_SINK,
  SHELF_HOLE_DIAMETER_MM,
  SHELF_HOLE_VERTICAL_OFFSET_MM
} from "../config.js";
import { clampNumber, nonNegativeInteger, round1 } from "../utils.js";
import { normalizeModuleType } from "./project.js";
import { guidePatternMode, planGuideHolePattern } from "./slide-hole-patterns.js";

export function sanitizeGuideHoleOffsets(value) {
  const source = Array.isArray(value) ? value : String(value ?? "").split(/[;,\s]+/).filter(Boolean);
  const offsets = source.map((item) => round1(clampNumber(item, NaN))).filter((item) => Number.isFinite(item) && item >= 0);
  return offsets.length ? Array.from(new Set(offsets)).sort((a, b) => a - b) : [0, 32, 320];
}

function normalizedGuides(module) {
  return Array.isArray(module?.shelfGuides) ? module.shelfGuides.map((guide, index) => ({
    id: String(guide?.id || `guide-${index + 1}`),
    edge: guide?.edge === "bottom" ? "bottom" : "top",
    holePositions_mm: guide?.holePositions_mm,
    axisOffset_mm: round1(Math.max(0, clampNumber(guide?.axisOffset_mm, 100)))
  })) : [];
}

export function calculateShelfGaps(module, projectThickness_mm) {
  const materialThickness_mm = moduleThickness(module, projectThickness_mm);
  const shelfCount = nonNegativeInteger(module?.shelves_count, 0);
  if (!shelfCount) return { gaps: [], locks: [], autoGapMm: 0, remainingMm: 0, workingGaps: [] };
  const totalGapMm = Math.max(0, moduleInteriorHeight(module,materialThickness_mm) - shelfCount * materialThickness_mm);
  const equalGap = round1(totalGapMm / (shelfCount + 1));
  const gaps = Array.isArray(module?.shelfGaps_mm) && module.shelfGaps_mm.length === shelfCount + 1
    ? module.shelfGaps_mm.map((gap) => round1(Math.max(0, clampNumber(gap, 0))))
    : Array.from({ length: shelfCount + 1 }, () => equalGap);
  const locks = Array.isArray(module?.shelfGapLocks) && module.shelfGapLocks.length === shelfCount + 1
    ? module.shelfGapLocks.map(Boolean)
    : Array.from({ length: shelfCount + 1 }, () => false);
  const fixedSum = gaps.reduce((sum, gap, index) => locks[index] ? sum + gap : sum, 0);
  const unlockedCount = locks.filter((locked) => !locked).length;
  const remainingMm = totalGapMm - fixedSum;
  const autoGapMm = unlockedCount ? round1(Math.max(0, remainingMm) / unlockedCount) : 0;
  return {
    gaps,
    locks,
    autoGapMm,
    remainingMm: round1(remainingMm),
    workingGaps: gaps.map((gap, index) => locks[index] ? round1(gap) : autoGapMm)
  };
}

export const HANGER_OFFSET_MM = 100;
export function hangerOpeningIndices(module, count=nonNegativeInteger(module?.shelves_count,0)) {
  return [...new Set((Array.isArray(module?.hangerOpenings)?module.hangerOpenings:[]).filter(i=>Number.isInteger(i)&&i>=0&&i<=count))].sort((a,b)=>a-b);
}
export function setHangerOpenings(module, indices) {
  const value=hangerOpeningIndices({...module,hangerOpenings:indices});
  if(value.length)module.hangerOpenings=value;else delete module.hangerOpenings;
}
export function shelfOpeningsFromMarks(module, projectThickness, marks) {
  const thickness = moduleThickness(module, projectThickness);
  return Array.from({length:marks.length+1},(_,i)=>{
    const start=i===0?(MODULE_TYPE_RAIL_HEIGHTS_MM[module.type]||thickness):marks[i-1]-5;
    const end=i===marks.length?module.height_mm-moduleLowerClearance(module,thickness):marks[i]-5-thickness;
    return {index:i,start:round1(start),end:round1(end),clearance:round1(end-start)};
  });
}
export function canFitHanger(opening) {
  return !!opening && opening.clearance>=HANGER_OFFSET_MM+SHELF_HOLE_DIAMETER_MM/2;
}

// Merge the two adjacent clearances and the removed board's thickness.
// Fix every gap that determines a surviving shelf's position. The final
// gap is derived from the real height (including rounding residuals).
export function removeShelfKeepingPositions(module, materialThickness_mm, index) {
  const count = nonNegativeInteger(module?.shelves_count, 0);
  if (!Number.isInteger(index) || index < 0 || index >= count) return false;
  if(module.openingFacadeSchemes?.[index]||module.openingFacadeSchemes?.[index+1])return false;
  const thickness = Math.max(0, clampNumber(moduleThickness(module, materialThickness_mm), 0));
  const { workingGaps } = calculateShelfGaps(module, thickness);
  const modes = Array.from({ length: count }, (_, i) => module.shelfHoleModes?.[i] === 1 ? 1 : 3);
  modes.splice(index, 1);
  const rods=hangerOpeningIndices(module).map(i=>i>index?i-1:i);
  module.shelves_count = count - 1;
  setHangerOpenings(module,rods);
  renumberOpeningFacades(module,i=>i>index?i-1:i);
  module.shelfHoleModes = modes;
  if (!module.shelves_count) {
    module.shelfGaps_mm = [];
    module.shelfGapLocks = [];
    return true;
  }
  workingGaps.splice(index, 2, round1(workingGaps[index] + thickness + workingGaps[index + 1]));
  module.shelfGaps_mm = workingGaps;
  module.shelfGapLocks = workingGaps.map((_, i) => i < workingGaps.length - 1);
  // Store the recalculated lower clearance as well, not a stale rounded value.
  module.shelfGaps_mm = calculateShelfGaps(module, thickness).workingGaps;
  return true;
}

export function buildShelfMarks(materialThickness_mm, gaps, shelfCount) {
  if (shelfCount <= 0) return [];
  const marks = [];
  let hole = materialThickness_mm + gaps[0] + materialThickness_mm + 5;
  marks.push(round1(hole));
  for (let index = 1; index < shelfCount; index += 1) {
    hole += gaps[index] + materialThickness_mm;
    marks.push(round1(hole));
  }
  return marks;
}

export function calculateShelfDrilling(module, project) {
  const materialThickness = Math.max(0, clampNumber(moduleThickness(module, project), 0));
  const backThickness = backDepthAllowance(project, module);
  const width = Math.max(0, clampNumber(module?.depth_mm, 0) - backThickness);
  const height = Math.max(0, clampNumber(module?.height_mm, 0));
  const shelfCount = nonNegativeInteger(module?.shelves_count, 0);
  const { workingGaps } = calculateShelfGaps(module, materialThickness);
  const marksTop = buildShelfMarks(materialThickness, workingGaps, shelfCount);
  const edgeFront = round1(Math.max(0, clampNumber(module?.shelfHoleEdgeFront_mm, DEFAULT_SHELF_HOLE_EDGE_MM)));
  const edgeBack = round1(Math.max(0, clampNumber(module?.shelfHoleEdgeBack_mm, DEFAULT_SHELF_HOLE_EDGE_MM)));
  const modes = Array.from({ length: shelfCount }, (_, index) => module?.shelfHoleModes?.[index] === 1 ? 1 : 3);
  const points = [];
  marksTop.forEach((mark, shelfIndex) => {
    const ys = modes[shelfIndex] === 1 ? [mark] : [mark - SHELF_HOLE_VERTICAL_OFFSET_MM, mark, mark + SHELF_HOLE_VERTICAL_OFFSET_MM];
    ys.forEach((y) => {
      points.push({ shelfIndex, x: edgeFront, y });
      points.push({ shelfIndex, x: width - edgeBack, y });
    });
  });
  const openings=shelfOpeningsFromMarks(module,materialThickness,marksTop);
  const hangerErrors=[];
  const hangerIndices=hangerOpeningIndices(module);
  for(const openingIndex of hangerIndices){
    const opening=openings[openingIndex];
    if(!canFitHanger(opening)||width<SHELF_HOLE_DIAMETER_MM){hangerErrors.push(`Проём ${openingIndex+1}: недостаточно места для штанги на 100 мм ниже верха.`);continue;}
    points.push({kind:"hanger",openingIndex,x:round1(width/2),y:round1(opening.start+HANGER_OFFSET_MM)});
  }
  const guides = normalizedGuides(module);
  const offsets = sanitizeGuideHoleOffsets(module?.shelfGuideHoleOffsets_mm ?? module?.shelfGuides?.[0]?.holeOffsets_mm);
  const mode = guidePatternMode(module?.shelfGuidePattern);
  const autoPlan = module?.shelfGuidesEnabled && mode !== "manual"
    ? planGuideHolePattern({ mode, guides, drawers: module.drawers || [], slideSystem: project?.drawerSlideSystem, width, height })
    : null;
  if (autoPlan) {
    autoPlan.rows.forEach(({ index, positions, y }) => positions.forEach(x =>
      points.push({ guideIndex: index, kind: "guide", x, y })));
  } else if (module?.shelfGuidesEnabled) {
    guides.forEach((guide, guideIndex) => {
      const y = guide.edge === "bottom" ? height - guide.axisOffset_mm : guide.axisOffset_mm;
      offsets.forEach((offset) => points.push({ guideIndex, kind: "guide", x: DEFAULT_SHELF_HOLE_EDGE_MM + offset, y }));
    });
  }
  const radius = SHELF_HOLE_DIAMETER_MM / 2;
  points.forEach((point) => {
    point.invalid = point.x < radius || point.x > width - radius || point.y < radius || point.y > height - radius;
  });
  const guidePatternError = autoPlan && (autoPlan.error ||
    (points.some(point => point.kind === "guide" && point.invalid) ? "Отверстия направляющих выходят за пределы боковины. Проверьте высоту осей." : ""));
  return { width, height, marksTop, points, ...(hangerErrors.length?{hangerError:hangerErrors.join(" ")}:{}), ...(autoPlan ? { guidePatternError, guidePatternRows: autoPlan.rows } : {}) };
}

export function calculateBottomDrillShapes(module, item) {
  const depth = item.height_mm;
  const length = item.width_mm;
  const type = normalizeModuleType(module?.type);
  if (type === MODULE_TYPE_INDUCTION) {
    const edgeClearance = 70;
    const legClearance = module.width_mm > 700 ? 90 : 0;
    const slotHeight = 30;
    const intervals = legClearance
      ? [[edgeClearance, length / 2 - legClearance / 2], [length / 2 + legClearance / 2, length - edgeClearance]]
      : [[edgeClearance, length - edgeClearance]];
    return intervals.flatMap(([start, end]) => {
      const available = end - start;
      if (available < slotHeight) return [];
      const count = Math.max(1, Math.floor((available + 25) / (slotHeight + 25)));
      const gap = count > 1 ? Math.min(30, (available - count * slotHeight) / (count - 1)) : 0;
      const occupied = count * slotHeight + Math.max(0, count - 1) * gap;
      const first = start + (available - occupied) / 2;
      return Array.from({ length: count }, (_, index) => ({ type: "roundedRect", x: round1(depth - 107), y: round1(first + index * (slotHeight + gap)), width: 65, height: slotHeight, radius: 15 }));
    });
  }
  if (type === MODULE_TYPE_SINK) {
    return [30, length - 130].map((y) => ({ type: "roundedRect", x: round1(depth - 100), y: round1(y), width: 70, height: 100, radius: 12.7 }));
  }
  return [];
}

/**
 * Левая и правая боковины модуля — зеркальные детали, но сверловка у них считается
 * одна и та же (calculateShelfDrilling): X отмеряется от ПЕРЕДНЕЙ кромки. Значит
 * одна деталь пары обязана быть отражена по X при выводе на лист.
 *
 * Признак — имя детали, а не её позиция на листе. Раньше зеркалилась деталь, чей
 * центр попал в правую половину листа; это совпадало с правильным ответом только
 * потому, что раскладка ставила пару боковин в один ряд — левую в колонку 0, правую
 * в колонку 1. В экспорте «все детали одним листом» позиция не значит ничего, и
 * зеркало не применялось вообще.
 */
export const MIRRORED_SIDE_PART_NAME = "Правая боковина";

export function isMirroredSidePart(piece) {
  // mirrored — перегородка, которую сверлят с левой стороны: она смотрит туда же,
  // куда и внутренняя сторона правой боковины.
  return piece?.partName === MIRRORED_SIDE_PART_NAME || piece?.mirrored === true;
}

/** X отверстия внутри детали, с учётом зеркала для правой боковины. */
export function drillLocalX(placement, x) {
  return isMirroredSidePart(placement) ? placement.width_mm - x : x;
}
