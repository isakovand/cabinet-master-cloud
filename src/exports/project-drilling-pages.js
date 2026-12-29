import { moduleSupportHeight } from "../domain/cabinet-base.js";
import { SHELF_HOLE_VERTICAL_OFFSET_MM } from "../config.js";
import { collectCombinas } from "../domain/combina.js";
import { calculateShelfDrilling } from "../domain/drilling.js";
import { drawerSectionProblem, hasSectionShelves, sectionShelfProblems } from "../domain/section-shelves.js";
import { moduleSupportsShelves } from "../domain/project.js";
import { renderCombinaSvg } from "../renderers/combina-svg.js";
import { escapeHtml } from "../ui/html.js";
import { round1 } from "../utils.js";

function singleCabinetGroup(module) {
  const base = moduleSupportHeight(module);
  const height = round1(module.height_mm + base);
  return { name: module.id, width: module.width_mm, height, depth: module.depth_mm,
    defaultDepth: module.depth_mm, modules: [module],
    columns: [{x:0,width:module.width_mm,height,cells:[{module,x:0,y:0,width:module.width_mm,
      height,bodyHeight:module.height_mm,base_mm:base}]}] };
}

export function renderProjectDrillingPages(project, { geometry, selected = true } = {}) {
  if (!selected) return "";
  const combinations = collectCombinas(project.modules, project.combinaVoids);
  const grouped = new Set(combinations.flatMap(group => group.modules.map(m => m.id)));
  const groups = [...combinations, ...project.modules.filter(m=>!grouped.has(m.id)).map(singleCabinetGroup)];
  const pages = [];
  for (const group of groups) {
    const data = new Map();
    const warnings = [];
    for(const module of group.modules) {
      if (!moduleSupportsShelves(module)) continue;
      const d = calculateShelfDrilling(module,project);
      data.set(module.id,d);
      if(d.hangerError || d.guidePatternError || d.points.some(p=>p.invalid))
        warnings.push(`${module.id}: ${d.hangerError || d.guidePatternError || "проверьте отверстия за пределами боковины."}`);
      warnings.push(...[drawerSectionProblem(module),...sectionShelfProblems(module,project)].filter(Boolean).map(problem=>`${module.id}: ${problem}`));
    }
    if(!warnings.length && !group.modules.some(hasSectionShelves) && ![...data.values()].some(d=>d.marksTop.length||d.points.some(p=>["guide","hanger"].includes(p.kind)))) continue;
    const drawing = renderCombinaSvg(group,{
      thickness:project.materialThickness_mm,drillingSheet:true,
      geometry: m => {
        // The displayed measurements use exactly the same drilling result
        // as the standard side-panel PDF and CNC; geometry is only the picture.
        let shape;
        try { shape=geometry?.(m); } catch {}
        const drilling=data.get(m.id);
        return {...shape, ...(drilling && !shape?{shelves:drilling.marksTop.map(y=>round1(y-5))}:{}),drilling};
      }
    });
    pages.push(`<section class="pdf-page pdf-combina-page pdf-drilling-page"><div class="pdf-page-head" style="margin-bottom:3mm"><div><div class="pdf-kicker">Присадочный лист · вид спереди</div><h1>${escapeHtml(group.name)}</h1></div></div>
      <div style="font-size:11px;line-height:1.5;margin-bottom:2mm"><strong>↓</strong> Полки: от верхнего торца боковины до центра отверстия. <strong>Н ↑</strong> Направляющие: от нижнего торца боковины до оси (без ножек). <strong>Ш ↓</strong> Штанга: от верхнего торца боковины, по центру глубины. Все размеры в мм.<br>Для полок с тремя отверстиями: среднее отверстие и ±${SHELF_HOLE_VERTICAL_OFFSET_MM} мм. Горизонтальная присадка — на чертеже боковины.</div>
      ${warnings.length?`<div class="pdf-drill-note pdf-drill-warning">${warnings.map(escapeHtml).join("<br>")}</div>`:""}
      <div class="pdf-combina-drawing">${drawing}</div></section>`);
  }
  return pages.join("") || '<section class="pdf-page pdf-drilling-page"><h1>Присадочный лист</h1><p>В проекте нет заданной присадки полок, штанг или направляющих.</p></section>';
}
