import { hasBottomPanel, hasOpenBottom } from "./cabinet-base.js";
import { facadeSpace } from "./sections.js";
import { DEFAULTS } from "../config.js";
import { round1 } from "../utils.js";

export function copyFacades(value) {
  if (!Array.isArray(value?.rows) || !value.rows.length) return null;
  const { top, bottom, left, right } = value;
  const rows = value.rows.map(r => ({
    height: r?.height, locked: r?.locked !== false, gap: r?.gap, offset: r?.offset ?? null, guide: r?.guide !== false
  }));
  return { top, bottom, left, right, rows, ...(value.inset === true ? {inset:true} : {}),
    ...(value.referenceEdge==="top"||value.referenceEdge==="bottom"?{referenceEdge:value.referenceEdge}:{}),
    ...(value.autoGap===false?{autoGap:false}:{}),
    ...(value.equalFreeHeights===true?{equalFreeHeights:true}:{}),
    ...(Number.isFinite(value.autoGapTarget)&&value.autoGapTarget>=0?{autoGapTarget:value.autoGapTarget}:{}) };
}

export function facadeTemplates(value) {
  return (Array.isArray(value) ? value : []).map(item => ({
    name: String(item?.name || "").trim(), scheme: copyFacades(item?.scheme)
  })).filter(item => item.name && item.scheme);
}

// For inset fronts the editable reveals are measured from the opening,
 // not from the outer panel edges. Keep historical overlay schemes unchanged.
export const facadeBottomThickness = (module,t) => hasBottomPanel(module)||hasOpenBottom(module) ? t : 0;
export function facadeInsets(scheme, thickness=DEFAULTS.materialThickness_mm, bottomThickness=thickness) {
  const t=scheme.inset===true ? Math.max(0,Number(thickness)||0) : 0;
  return Object.fromEntries(["top","bottom","left","right"].map(key=>[key,Number.isFinite(scheme[key])?round1(scheme[key]+(key==="bottom" && scheme.inset===true ? bottomThickness : t)):null]));
}

const DEFAULT_TOP_GAP_MM = 4;
const validDimension = n => Number.isFinite(n) && n >= 0;

// Legacy schemes work from the bottom, with the top reveal automatic.
export function facadeAutoEdge(scheme) {
  return scheme.autoGap===false ? null : scheme.referenceEdge==="top" ? "bottom" : "top";
}
export function remainingFacadeGap(scheme, height, edge, thickness=DEFAULTS.materialThickness_mm, bottomThickness=thickness) {
  const opposite=edge==="top"?"bottom":"top";
  if (!validDimension(height) || !validDimension(scheme[opposite])) return null;
  let available = height - scheme[opposite] - (scheme.inset===true ? thickness+bottomThickness : 0);
  for (const [i,row] of scheme.rows.entries()) {
    if (!validDimension(row.height) || (i < scheme.rows.length-1 && !validDimension(row.gap))) return null;
    available -= row.height + (i < scheme.rows.length-1 ? row.gap : 0);
  }
  return round1(available);
}
export function remainingFacadeTop(scheme, height, thickness=DEFAULTS.materialThickness_mm, bottomThickness=thickness) {
  return remainingFacadeGap(scheme,height,"top",thickness,bottomThickness);
}

export function distributeFacades(scheme, height, thickness=DEFAULTS.materialThickness_mm, bottomThickness=thickness) {
  const free = scheme.rows.filter(row => !row.locked);
  const auto=facadeAutoEdge(scheme);
  const manualEdges=["top","bottom"].filter(edge=>edge!==auto);
  if (free.length && manualEdges.every(edge=>validDimension(scheme[edge])) &&
      scheme.rows.every((row,i)=> (!row.locked || validDimension(row.height)) &&
        (i===scheme.rows.length-1 || validDimension(row.gap)))) {
    let available = height - manualEdges.reduce((sum,edge)=>sum+scheme[edge],0) - (scheme.inset===true ? thickness+bottomThickness : 0);
    scheme.rows.forEach((row, i) => {
      if (row.locked) available -= row.height;
      if (i < scheme.rows.length - 1) available -= row.gap;
    });
    const target = auto ? validDimension(scheme.autoGapTarget)?scheme.autoGapTarget:validDimension(scheme[auto])?scheme[auto]:DEFAULT_TOP_GAP_MM : 0;
    const reserve = Math.min(target, Math.max(0, available-free.length*0.1));
    const units = Math.max(0, Math.round((available-reserve)*10));
    free.forEach((row, i) => {
      // Batch fronts stay physically equal; a tenth-mm remainder goes into
      // the automatic reveal rather than producing two different cut sizes.
      row.height = (Math.floor(units/free.length) + Number(!scheme.equalFreeHeights && i < units % free.length)) / 10;
    });
  }
  if(auto) scheme[auto] = remainingFacadeGap(scheme,height,auto,thickness,bottomThickness);
  return scheme;
}

export function batchFacades(scheme,height,{count,gap,frontHeight=null,topGap=gap,bottomGap=gap,thickness=DEFAULTS.materialThickness_mm,bottomThickness=thickness}={}) {
  if(!Number.isInteger(count)||count<1||count>50||![gap,topGap,bottomGap].every(validDimension)||
     (frontHeight!==null&&(!validDimension(frontHeight)||frontHeight===0)))return null;
  const result={...copyFacades(scheme),top:topGap,bottom:bottomGap,equalFreeHeights:true,autoGapTarget:scheme.referenceEdge==="top"?bottomGap:topGap,
    rows:Array.from({length:count},()=>({height:frontHeight??0,locked:frontHeight!==null,gap,guide:true,offset:null}))};
  return distributeFacades(result,height,thickness,bottomThickness);
}

export const FACADE_GAP_MM = 3;

export function presetFacades(height, weights, {inset=false,thickness=DEFAULTS.materialThickness_mm,bottomThickness=thickness}={}) {
  const top=4,bottom=inset?2:0,left=inset?2:0,right=inset?2:0;
  const available = height - top - bottom - (inset?thickness+bottomThickness:0) - (weights.length-1)*FACADE_GAP_MM;
  const total = weights.reduce((a,b)=>a+b,0);
  const largest = Math.max(...weights);
  return distributeFacades({
    top, bottom, left, right, ...(inset?{inset:true}:{}),
    rows: weights.map(weight => ({
      height: round1(available*weight/total), locked: weight < largest,
      gap: FACADE_GAP_MM, guide: true, offset: null
    }))
  }, height, thickness,bottomThickness);
}

export function facadeAxisRule(system, settings) {
  if (system?.startsWith("custom:") && Number.isFinite(settings?.firstGuideOffsetMm) && Number.isFinite(settings?.nextGuideOffsetMm))
    return {name:settings.builtin==="grass"?"Grass":settings.builtin==="dtc"?"DTC":"Своя система",first:settings.firstGuideOffsetMm,next:settings.nextGuideOffsetMm};
  if (system === "grass") return { name: "Grass", first: 75, next: 58 };
  if (system === "dtc") return { name: "DTC", first: 55, next: 38 };
  return null;
}

export function planFacades(m, scheme, system, settings, thickness=DEFAULTS.materialThickness_mm, {opening=false}={}) {
  const rule = facadeAxisRule(system,settings);
  const {rows}=scheme;
  const bottomThickness=facadeBottomThickness(m,thickness);
  const auto=facadeAutoEdge(scheme);
  const remainder=auto?remainingFacadeGap(scheme,m.height_mm,auto,thickness,bottomThickness):null;
  if(auto && remainder===null)return {error:"Укажите высоты фасадов и неотрицательные зазоры."};
  if(auto && remainder<0)return {error:`Превышение по высоте на ${-remainder} мм.`};
  const resolved=auto?{...scheme,[auto]:remainder}:scheme;
  const { top, bottom, left, right } = facadeInsets(resolved,thickness,bottomThickness);
  const valid = validDimension;
  const space = facadeSpace(m,scheme,thickness);
  const width = round1(space.width-left-right);
  if (![resolved.top,resolved.bottom,resolved.left,resolved.right,top,bottom,left,right].every(valid) || width <= 0)
    return { error: "Проверьте ширину фасадов и зазоры сверху и снизу." };
  let cursor = top;
  const fronts = [];
  for (const [index,r] of rows.entries()) {
    const gap = index === rows.length-1 ? 0 : r.gap;
    if (!valid(r.height) || !r.height || !valid(gap))
      return { error: "Укажите высоты фасадов и неотрицательные зазоры." };
    const end = round1(cursor+r.height);
    // For every upper front its lower edge already includes all lower heights and reveals.
    const base = round1(m.height_mm-end);
    const offset = rule ? (index === rows.length-1 && scheme.inset!==true && !opening && base < rule.first ? rule.first-base : rule.next) : r.offset;
    const axis = r.guide && valid(offset) && offset > 0 && offset < r.height
      ? round1(base+offset) : null;
    fronts.push({ top: cursor, height: r.height, axis, guide: r.guide });
    cursor = round1(end+gap);
  }
  const rest = round1(m.height_mm-bottom-cursor);
  if (rest) return { error: rest > 0 ? `Осталось распределить ${rest} мм.` : `Превышение по высоте на ${-rest} мм.` };
  const selected = fronts.filter(row => row.guide);
  const guides = selected.map((row,i) => ({
    id: `facade-${i+1}`, edge:"bottom", axisOffset_mm:row.axis, order:selected.length-i
  }));
  return { width, left: round1(space.x+left), top, bottom, right, fronts, guides, ready: !!guides.length && selected.every(row=>row.axis !== null) };
}

// Scope is a real free opening inside a cabinet, indexed from the top.
// Its trim/reveals are relative to the opening, while CNC uses the full side.
export function copyOpeningFacades(value, shelfCount=100) {
  if(!value||typeof value!=="object"||Array.isArray(value))return {};
  return Object.fromEntries(Object.entries(value).flatMap(([key,raw])=>{
    const i=Number(key),scheme=copyFacades(raw);
    return Number.isInteger(i)&&i>=0&&i<=shelfCount&&scheme?[[String(i),scheme]]:[];
  }));
}
export function facadeFrameHeight(m,scheme,t,opening) {
  return opening?round1(opening.clearance+(scheme.inset===true?2*t:0)):m.height_mm;
}
export function planOpeningFacades(m,scheme,opening,system,settings,t) {
  if(!opening||!(opening.clearance>0))return {error:"В выбранном проёме нет свободной высоты."};
  const frameHeight=facadeFrameHeight(m,scheme,t,opening);
  const local={...m,height_mm:frameHeight,bottomPanelEnabled:true,openBottomRearRail:false};delete local.combina;
  const plan=planFacades(local,distributeFacades(scheme,frameHeight,t,t),system,settings,t,{opening:true});
  if(plan.error)return plan;
  const origin=opening.start-(scheme.inset===true?t:0);
  const toAbsoluteAxis=axis=>axis==null?null:round1(m.height_mm-(origin+frameHeight-axis));
  const fronts=plan.fronts.map(f=>({...f,top:round1(origin+f.top),axis:toAbsoluteAxis(f.axis),left:plan.left,width:plan.width,openingIndex:opening.index}));
  const guides=plan.guides.map((g,i)=>({...g,id:`facade-opening-${opening.index}-${i+1}`,axisOffset_mm:toAbsoluteAxis(g.axisOffset_mm)}));
  return {...plan,top:round1(origin+plan.top),fronts,guides};
}
// An axis elsewhere may still carry the name that a new axis needs.
export function clashingGuideIds(retained,added) {
  const wanted=new Set(added.map(g=>g.id)),taken=new Set([...wanted,...retained.map(g=>g.id)]),names=new Map();
  for(const {id} of retained){
    if(!wanted.has(id))continue;
    let n=1;while(taken.has(`guide-kept-${n}`))n+=1;
    names.set(id,`guide-kept-${n}`);taken.add(`guide-kept-${n}`);
  }
  return names;
}
const renameGuides=(guides,names)=>guides.map(g=>names.has(g.id)?{...g,id:names.get(g.id)}:g);
export function renameModuleGuides(module,names) {
  if(!names.size)return;
  if(Array.isArray(module.shelfGuides))module.shelfGuides=renameGuides(module.shelfGuides,names);
  if(Array.isArray(module.drawers))module.drawers=module.drawers.map(d=>names.has(d.facadeLink?.guide)?{...d,facadeLink:{...d.facadeLink,guide:names.get(d.facadeLink.guide)}}:d);
}
// Openings are numbered from the top, so a shelf added or removed above renumbers
// the ones below. Schemes, axis names and drawer links must move together.
export function renumberOpeningFacades(module,moveIndex) {
  if(module.openingFacadeSchemes)module.openingFacadeSchemes=Object.fromEntries(Object.entries(module.openingFacadeSchemes).map(([i,s])=>[moveIndex(Number(i)),s]));
  const names=new Map();
  for(const {id} of module.shelfGuides||[]){
    const match=/^facade-opening-(\d+)-(\d+)$/.exec(id);
    if(match&&moveIndex(Number(match[1]))!==Number(match[1]))names.set(id,`facade-opening-${moveIndex(Number(match[1]))}-${match[2]}`);
  }
  renameModuleGuides(module,names);
}
export function combineOpeningGuides(module,opening,plan) {
  const old=Array.isArray(module.shelfGuides)?module.shelfGuides:[];
  // Replace only axes in this clear opening, not neighboring drawer stacks.
  const retained=old.filter(g=>{const y=g.edge==="bottom"?module.height_mm-g.axisOffset_mm:g.axisOffset_mm;return y<opening.start||y>opening.end;});
  const replaced=old.filter(g=>!retained.includes(g));
  const offsets=new Map(replaced.map(g=>[g.id,g.holePositions_mm]));
  const renamed=renameGuides(retained,clashingGuideIds(retained,plan.guides));
  const inserted=plan.guides.map(g=>offsets.get(g.id)?.length?{...g,holePositions_mm:offsets.get(g.id)}:g);
  const y=g=>g.edge==="bottom"?module.height_mm-g.axisOffset_mm:g.axisOffset_mm;
  return [...renamed,...inserted].sort((a,b)=>y(a)-y(b)).map((g,i,list)=>({...g,order:list.length-i}));
}
