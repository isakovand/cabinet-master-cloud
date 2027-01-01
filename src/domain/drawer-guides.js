import { moduleThickness } from "./cabinet-base.js";
import { calculateShelfDrilling } from "./drilling.js";
import { drawerSectionIndex, sectionLayout } from "./section-shelves.js";
import { facadeAxisRule } from "./facades.js";
import { MODULE_TYPE_RAIL_HEIGHTS_MM } from "../config.js";
import { round1 } from "../utils.js";

// Grass Nova Pro Scala: axis to underside of the drawer floor.
// The 58 mm push-to-open allowance locates the axis, not the floor.
export function drawerFloorOffset(system, settings) {
  if (system?.startsWith("custom:") && Number.isFinite(settings?.floorOffsetMm)) return settings.floorOffsetMm;
  if (system === "grass") return 42.5;
  const rule = facadeAxisRule(system);
  return rule ? rule.next - 10 : 0; // Existing DTC illustration allowance.
}

export function guideAxes(points) {
  return [...new Map(points.filter(p=>p.kind==="guide")
    .map(p=>[p.guideIndex,round1(p.y)])).values()].sort((a,b)=>a-b);
}

// A guide may have several holes. Group by guide, then order from the roof down.
export function drawerGuideSlots(module, project, settings) {
  const {points, marksTop, height, guidePatternError} = calculateShelfDrilling(module,project);
  if (guidePatternError) return {error:guidePatternError};
  const holes = points.filter(p=>p.kind==="guide");
  if (!holes.length) return {error:"В разделе «Присадка» добавьте направляющие и включите их для этого модуля."};
  if (holes.some(p=>p.invalid)) return {error:"Отверстия направляющих выходят за боковину. Проверьте присадку."};
  const axes = guideAxes(holes);
  const t=moduleThickness(module,project);
  const rule=facadeAxisRule(project.drawerSlideSystem,settings);
  const sectionMarks=sectionLayout(module,t)[drawerSectionIndex(module)]?.marks||[];
  const shelves=[...marksTop,...sectionMarks].sort((a,b)=>a-b).map(y=>round1(y-5));
  let limit=MODULE_TYPE_RAIL_HEIGHTS_MM[module.type] || t;
  const slots=[];
  for (const y of axes) {
    const base=round1(y+drawerFloorOffset(project.drawerSlideSystem,settings));
    for (const shelf of shelves) {
      if (shelf<=y) limit=Math.max(limit,shelf);
      else if (base>shelf-t) return {error:"Направляющая пересекается с полкой. Проверьте присадку."};
    }
    if (base<=limit || y<limit || base>height-t)
      return {error:"Проверьте расстояния между осями, полками и краями корпуса."};
    const floorGap = (project.drawerSlideSystem==="grass" || Number.isFinite(settings?.floorOffsetMm)) && y===axes.at(-1) && !shelves.some(s=>s>y)
      ? round1(height-t-base) : null;
    const pushClearanceLow = (project.drawerSlideSystem==="grass" || settings?.builtin==="grass") && floorGap != null && round1(height-t-y) < 58;
    slots.push({floorGap,pushClearanceLow,axis:round1(height-y),available:round1(base-limit),estimated:!!rule});
    limit=base;
  }
  return {slots};
}
