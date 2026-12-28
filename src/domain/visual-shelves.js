import { calculateShelfDrilling, shelfOpeningsFromMarks, hangerOpeningIndices, setHangerOpenings, canFitHanger } from "./drilling.js";
import { moduleLowerClearance } from "./cabinet-base.js";
import { MODULE_TYPE_RAIL_HEIGHTS_MM } from "../config.js";
import { round1 } from "../utils.js";

// Marks use the same datum as the physical side CNC export: 5 mm below
// the shelf underside. Other shelves keep exactly their prior mark positions.
function replaceMarks(module, project, marks, modes) {
  const t=Number(project.materialThickness_mm);
  const h=Number(module.height_mm);
  if (!(t>0&&h>0) || marks.some(v=>!Number.isFinite(v))) return false;
  const lower=h-moduleLowerClearance(module,t);
  const gaps=marks.length?[round1(marks[0]-2*t-5),...marks.slice(1).map((mark,i)=>round1(mark-marks[i]-t)),round1(lower-(marks.at(-1)-5))]:[];
  const roof=MODULE_TYPE_RAIL_HEIGHTS_MM[module.type]||t;
  if (gaps.some(v=>v<0) || (marks.length && marks[0]<roof+t+5-.05)) return false;
  module.shelves_count=marks.length;
  module.shelfHoleModes=[...modes];
  module.shelfGapLocks=gaps.map((_,i)=>i<gaps.length-1);
  module.shelfGaps_mm=gaps;
  return true;
}
export function moveVisualShelf(module, project, index, mark) {
  const {marksTop}=calculateShelfDrilling(module,project);
  if (!Number.isInteger(index)||index<0||index>=marksTop.length||mark===""||!Number.isFinite(Number(mark))) return false;
  const modes=marksTop.map((_,i)=>module.shelfHoleModes?.[i]===1?1:3);
  marksTop[index]=round1(Number(mark));
  return replaceMarks(module,project,marksTop,modes);
}
export function visualShelfOpenings(module, project) {
  return shelfOpeningsFromMarks(module,Number(project.materialThickness_mm),calculateShelfDrilling(module,project).marksTop);
}
export function insertVisualShelf(module, project, openingIndex, mark) {
  const {marksTop}=calculateShelfDrilling(module,project), t=Number(project.materialThickness_mm);
  const opening=visualShelfOpenings(module,project)[openingIndex];
  if (module.openingFacadeSchemes?.[openingIndex]) return false;
  if (!opening||opening.clearance<t||!Number.isInteger(openingIndex)||marksTop.length>=100) return false;
  const proposed=mark===undefined?round1((opening.start+opening.end+t)/2+5):Number(mark);
  if (!Number.isFinite(proposed))return false;
  const modes=marksTop.map((_,i)=>module.shelfHoleModes?.[i]===1?1:3);
  const rods=hangerOpeningIndices(module);
  // Do not silently place a new board through an existing hanging rod.
  if(rods.includes(openingIndex)&&!canFitHanger({clearance:proposed-5-t-opening.start}))return false;
  marksTop.splice(openingIndex,0,round1(proposed));
  modes.splice(openingIndex,0,3);
  if(!replaceMarks(module,project,marksTop,modes))return false;
  setHangerOpenings(module,rods.map(i=>i>openingIndex?i+1:i));
  if(module.openingFacadeSchemes)module.openingFacadeSchemes=Object.fromEntries(Object.entries(module.openingFacadeSchemes).map(([i,s])=>[Number(i)>openingIndex?Number(i)+1:Number(i),s]));
  return true;
}
