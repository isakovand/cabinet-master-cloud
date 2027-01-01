import { sanitizeCover } from "./cover-cut.js";
import { BASE_SIDE_EXTENSION_MM, PAD_HEIGHT_MM, correctPadModule, moduleInteriorHeight, standaloneBaseMode } from "./cabinet-base.js";
import { round1 } from "../utils.js";
import { sanitizeFrontSettings } from "./combina-front-settings.js";
import { blocksOverlap, isFloorBlock, layoutHeight, layoutSections, layoutSkyline, layoutWidth } from "./block-layout.js";

export const COMBINA_TYPE = "combina";
const LIMIT = 24;
export const COMBINA_BASE_HEIGHTS = Object.freeze({legs:100,pads:PAD_HEIGHT_MM,body:0,pads7:7,pads3old:3,legacy:0});
export const combinaBaseMode = value=>Object.hasOwn(COMBINA_BASE_HEIGHTS,value) ? value : "legacy";
export const combinaColumnBase = (draft,col)=>combinaBaseMode(col.baseMode ?? draft.baseMode);
// Only a real carcass touching the column's floor can carry its foundation.
// Col.cells is ordered from top to bottom, even when the draft is bottom-up.
export function combinaFloorModuleBase(group,moduleId) {
  if(!group||!moduleId)return null;
  if(group.free) {
    const floor=group.baseline.find(cell=>cell.module.id===moduleId&&!cell.module.empty);
    return floor?{index:floor.module.combina.column,mode:combinaBaseMode(floor.module.combina.baseMode)}:null;
  }
  const index=group.columns.findIndex(col=>{
    const bottom=col.cells.at(-1)?.module;
    return bottom&&!bottom.empty&&bottom.id===moduleId;
  });
  return index<0?null:{index,mode:combinaBaseMode(group.columns[index].baseMode)};
}
export const COMBINA_BASE_OPTIONS=Object.freeze([
  ["legs","Ножки · 100 мм"],["pads","Подпятник · 7 мм (+93 мм, без дна)"],["body","Просто корпус"]
]);
export function combinaBaseOptions(mode) {
  const legacy={pads3old:"Подпятник · 3 мм (старый)",pads7:"Подпятник · 7 мм (старый)",legacy:"Без учёта основания (старый)"};
  return [...COMBINA_BASE_OPTIONS,...(Object.hasOwn(legacy,mode)?[[mode,legacy[mode]]]:[])];
}

export const combinaBodyExtension = (draft,col)=>draft.heightModel==="body" && combinaColumnBase(draft,col)==="pads" ? BASE_SIDE_EXTENSION_MM : 0;
export function combinaColumnOuterHeight(draft,col) {
  return round1(combinaColumnHeight(col)+(draft.heightModel==="body"?COMBINA_BASE_HEIGHTS[combinaColumnBase(draft,col)]+combinaBodyExtension(draft,col):0));
}
export function combinaDraftOuterHeight(draft) {
  return Math.max(0,...draft.columns.map(col=>combinaColumnOuterHeight(draft,col)));
}
export function combinaColumnHeight(col) {
  return round1((col.rows||[]).reduce((sum,h)=>sum+Number(h),0));
}
export function setCombinaColumnHeight(col, height) {
  if(!col.rows?.length || !Number.isFinite(Number(height)))return;
  // The row list in the new editor starts at the floor; the uppermost
  // cabinet takes the difference, so lower cabinets never move down.
  const last=col.rows.length-1;
  col.rows[last]=round1(Number(height)-col.rows.slice(0,last).reduce((sum,h)=>sum+Number(h),0));
}
export function combinaRowDepth(draft,col,row) {
  const v=col.rowDepths?.[row];
  return v===undefined||v===null||v==="" ? Number(draft.depth) : Number(v);
}
// Row-level construction choices are coupled to the row ID (not the
// column's dimensions). An empty object means project defaults.
export function combinaRowOptions(module) {
  return {
    ...(typeof module?.backPanelEnabled==="boolean"?{backPanelEnabled:module.backPanelEnabled}:{}),
    ...(module?.bottomPanelEnabled===false?{bottomPanelEnabled:false}:{}),
    ...([0,1,2].includes(module?.rearRailCount)?{rearRailCount:module.rearRailCount}:{}),
    ...(module?.bottomModule===true?{legacyBottomModule:true}:{}),
    ...(module?.type?{type:module.type}:{})
  };
}
export function combinaRowPreviewOptions(draft,col,row) {
  const options=col.rowOptions?.[row]??{};
  const base=combinaColumnBase(draft,col),isBottom=draft.bottomUp?row===0:row===col.rows.length-1;
  return {...options,
    bottomModule:(isBottom&&base==="legs")||(base==="legacy"&&options.legacyBottomModule===true),
    openBottomRearRail:isBottom&&combinaBodyExtension(draft,col)>0
  };
}
export function setCombinaRowOption(col,row,key,value) {
  col.rowOptions=col.rows.map((_,i)=>({...col.rowOptions?.[i]}));
  const entry=col.rowOptions[row];
  if(value===undefined||value===null)delete entry[key];else entry[key]=value;
}
export function combinaDraftDepth(draft) {
  return Math.max(0,...draft.columns.flatMap(col=>col.rows.map((_,j)=>col.emptyRows?.[j]?0:combinaRowDepth(draft,col,j))));
}
export function combinaDraftHeight(draft) {
  return draft.differentHeights ? Math.max(0,...draft.columns.map(combinaColumnHeight)) : Number(draft.height);
}

// Closing strips around the product. They are not cabinet panels: calculations
// see them only through the facade specification (combina-fronts.js).
// Each side has its own treatment, seen from the front:
//   ear    — a strip on angle brackets, flush with the facades, size_mm wide;
//   return — a plank standing on edge, size_mm deep, seen as thickness_mm;
//   panel  — a full side panel from floor to top, seen as thickness_mm; it is
//            over_mm deeper than the product (without over_mm, flush with facades);
//   none   — nothing on this side.
export const TRIM_SIDE_TYPES = Object.freeze([
  ["ear","Планка на уголке"],["return","Планка в глубину"],["panel","Боковая стенка целиком"],["none","Ничего"]
]);
export const TRIM_SIDE_DEFAULTS = Object.freeze({ear_mm:30,return_mm:70,thickness_mm:18,over_mm:20});
const trimSize=(v,fallback)=>v!==null&&v!==""&&Number.isFinite(Number(v))&&Number(v)>0?round1(Math.min(300,Number(v))):fallback;

function sanitizeTrimSide(value) {
  if(!value||!TRIM_SIDE_TYPES.some(([type])=>type===value.type))return null;
  return {type:value.type,
    ...(value.type==="ear"||value.type==="return"?{size_mm:trimSize(value.size_mm,value.type==="ear"?TRIM_SIDE_DEFAULTS.ear_mm:TRIM_SIDE_DEFAULTS.return_mm)}:{}),
    ...(value.type==="return"||value.type==="panel"?{thickness_mm:trimSize(value.thickness_mm,TRIM_SIDE_DEFAULTS.thickness_mm)}:{}),
    ...(value.type==="panel"&&validOver(value.over_mm)?{over_mm:round1(Number(value.over_mm))}:{})};
}
/** How far a full side panel may stand out in front of the cabinets. */
const validOver=v=>v!==null&&v!==undefined&&v!==""&&Number(v)>=0&&Number(v)<=300;
/**
 * The top is a strip (no field), nothing (false) or a whole roof. The bottom is a plinth that hides the legs,
 * a strip under the cabinets or a whole lower panel. A panel covers the ends of the sides unless inside is set.
 */
function sanitizeTrimFlat(value,types) {
  if(!value||!types.includes(value.type))return null;
  return {type:value.type,
    ...(value.type==="strip"?{size_mm:trimSize(value.size_mm,TRIM_SIDE_DEFAULTS.ear_mm)}:{}),
    ...(value.type==="plinth"&&Number(value.back_mm)>0?{back_mm:round1(Math.min(300,Number(value.back_mm)))}:{}),
    ...(value.type==="panel"?{thickness_mm:trimSize(value.thickness_mm,TRIM_SIDE_DEFAULTS.thickness_mm),
      ...(validOver(value.over_mm)?{over_mm:round1(Number(value.over_mm))}:{}),...(value.inside===true?{inside:true}:{})}:{})};
}
/** Projects made before the sides were separate keep a single side_mm: two equal ears. */
export function sanitizeCombinaTrim(value) {
  if(value?.enabled!==true)return null;
  const left=sanitizeTrimSide(value.left), right=sanitizeTrimSide(value.right);
  const roof=sanitizeTrimFlat(value.top,["panel"]), bottom=sanitizeTrimFlat(value.bottom,["plinth","strip","panel"]);
  return {enabled:true,side_mm:trimSize(value.side_mm,30),top_mm:trimSize(value.top_mm,30),mode:value.mode==="stepped"?"stepped":"straight",
    ...(left?{left}:{}),...(right?{right}:{}),...(value.top===false?{top:false}:roof?{top:roof}:{}),...(bottom?{bottom}:{})};
}
/** What is really mounted: visible widths of both sides, heights of the top and of the part below the floor line. */
export function combinaTrimEdges(value) {
  const trim=sanitizeCombinaTrim(value);
  if(!trim)return {left:{type:"none",width:0},right:{type:"none",width:0},top:0,bottom:0,stepped:false};
  const side=saved=>{
    const item=saved??{type:"ear",size_mm:trim.side_mm};
    return {...item,width:item.type==="none"?0:item.type==="ear"?item.size_mm:item.thickness_mm};
  };
  return {left:side(trim.left),right:side(trim.right),top:trim.top===false?0:trim.top?.thickness_mm??trim.top_mm,bottom:trim.bottom?.thickness_mm??trim.bottom?.size_mm??0,
    ...(trim.top?{roof:trim.top}:{}),...(trim.bottom?{base:trim.bottom}:{}),stepped:trim.mode==="stepped"};
}
export function combinaOuterDimensions(group) {
  const {left,right,top,bottom,roof,base,stepped}=combinaTrimEdges(group?.trim);
  const face=(sanitizeFrontSettings(group?.fronts)??sanitizeFrontSettings({})).outer.thickness_mm;
  const over=(flat,edge)=>{
    if(flat?.type!=="panel")return 0;
    const spans=edge==="top"&&stepped?(group.skyline||group.columns||[]):[];
    return Math.max(0,...(spans.length?spans:[undefined]).map(span=>(flat.over_mm??face)-combinaEdgeDepth(group,edge,span).front));
  };
  const reach=combinaBoardReach(group);
  return {width:round1(group.width+Math.max(left.width,reach.left)+Math.max(right.width,reach.right)),height:round1(group.height+top+bottom),depth:combinaDepth(group,Math.max(left.over_mm||0,right.over_mm||0,over(roof,"top"),over(base,"bottom")))};
}
/** Face and depth of the cabinets along the upper or lower edge between x and x+width. */
export function combinaEdgeDepth(group,edge,{x=0,width=Number(group.width)}={}) {
  const over=(group.columns||[]).flatMap(col=>col.cells||[]).filter(cell=>cell.module&&!cell.module.empty&&cell.x<x+width-.05&&cell.x+cell.width>x+.05);
  const at=cell=>edge==="top"?-cell.y:cell.y+cell.height, far=Math.max(...over.map(at));
  const beside=over.filter(cell=>at(cell)>far-.05).map(cell=>cell.module);
  if(!beside.length)return {front:0,depth:Number(group.depth)||0};
  const front=Math.min(...beside.map(module=>combinaSetback(group,module)));
  return {front,depth:round1(Math.max(...beside.map(module=>combinaSetback(group,module)+Number(module.depth_mm)))-front)};
}
/** Free height between the floor and the cabinets that stand on it: legs, or sides that reach the floor. */
export function combinaClearance(group) {
  const ends=(group.columns||[]).flatMap(col=>col.cells||[]).filter(cell=>cell.module&&!cell.module.empty&&Math.abs(cell.y+cell.height-group.height)<.05)
    .map(cell=>cell.y+(cell.bodyHeight??cell.height)-(cell.module.combina?.extension_mm||0));
  return ends.length?round1(Math.max(0,group.height-Math.max(...ends))):0;
}
/** A horizontal board may stand out past its slot to the left and right. Other cells are returned as is. */
export function boardCell(cell) {
  const {over_left_mm:left=0,over_right_mm:right=0}=cell.module.board||{};
  return left||right?{...cell,x:round1(cell.x-left),width:round1(cell.width+left+right)}:cell;
}
/** How far the boards stand out past the sides of the product. */
export function combinaBoardReach(group) {
  const reach={left:0,right:0};
  for(const cell of (group?.boards?group.columns:[]).flatMap(col=>col.cells)){
    if(!cell.module.board)continue;
    const {x,width}=boardCell(cell);
    reach.left=Math.max(reach.left,round1(-x)); reach.right=Math.max(reach.right,round1(x+width-group.width));
  }
  return reach;
}
/** From the wall to the farthest front edge: a board may be deeper than the cabinets (group.depth). Facades are not counted. */
export function combinaDepth(group,over=0) {
  let near=-over, far=Number(group.depth);
  for(const board of group.boards||[]){
    const at=combinaSetback(group,board);
    near=Math.min(near,at); far=Math.max(far,at+Number(board.depth_mm));
  }
  return round1(far-near);
}

// The physical cabinet width is always the sum of independent carcasses.
// Opening measurements include only the decorative strips on the outside.
export function combinaInputDimensions(draft) {
  const envelope=combinaOuterDimensions({width:Number(draft.width),height:combinaDraftOuterHeight(draft),depth:Number(draft.depth),trim:draft.trim});
  return draft.dimensionMode==="opening"?{...envelope,depth:Number(draft.depth)}:{width:Number(draft.width),height:combinaDraftHeight(draft),depth:Number(draft.depth)};
}

export function combinaWidthWeight(value) {
  const raw=String(value??"").trim().replace(",",".");
  if(!raw)return 1;
  const fraction=raw.match(/^([0-9]+(?:\.[0-9]+)?)\s*\/\s*([0-9]+(?:\.[0-9]+)?)$/);
  const n=fraction?Number(fraction[1])/Number(fraction[2]):/^\d+(?:\.\d+)?%$/.test(raw)?Number(raw.slice(0,-1))/100:/^\d+(?:\.\d+)?$/.test(raw)?Number(raw):NaN;
  return Number.isFinite(n)&&n>0&&n<=100000?n:NaN;
}
export function distributeCombinaWidths(draft) {
  const free=draft.columns.filter(c=>!c.widthLocked);
  const fixed=draft.columns.filter(c=>c.widthLocked).reduce((s,c)=>s+Number(c.width),0);
  if(!free.length)return;
  const remainder=round1(Number(draft.width)-fixed);
  const weights=free.map(c=>combinaWidthWeight(c.widthShare)||1);
  const widths=resizeDimension(weights,remainder);
  free.forEach((c,i)=>{c.width=widths[i]??0;});
}

export function setCombinaInputWidth(draft,value) {
  const {left,right}=combinaTrimEdges(draft.dimensionMode==="opening"?draft.trim:null);
  draft.width=value===""?"":round1(Number(value)-left.width-right.width);
  distributeCombinaWidths(draft);
}

export function setCombinaInputHeight(draft,value) {
  const n=Number(value);
  if(!Number.isFinite(n))return;
  if(draft.dimensionMode==="opening"){
    const delta=round1(n-combinaInputDimensions(draft).height);
    if(draft.differentHeights)draft.columns.forEach(c=>setCombinaColumnHeight(c,round1(combinaColumnHeight(c)+delta)));
    else {
      draft.height=round1(Number(draft.height)+delta);
      draft.columns.forEach(c=>setCombinaColumnHeight(c,draft.height));
    }
  }else {
    draft.height=n;
    draft.columns.forEach(c=>setCombinaColumnHeight(c,n));
  }
}

// Cabinets of different depth share either the front plane (default) or the rear
// one. The setback is the distance from the product's front to the cabinet's.
export const combinaDepthAlign = module => module?.combina?.depthAlign==="back"?"back":"front";
// A board deeper than the cabinets and aligned by the back stands out in front, its setback is negative.
export const combinaSetback = (group,module) => combinaDepthAlign(module)==="back"&&(!module.empty||module.board)?round1(Math.max(module.board?-Infinity:0,group.depth-module.depth_mm)):0;

// Position of a cabinet in a free layout: from the left edge and from the floor.
function sanitizeBlockPosition(value) {
  const x=value?.x_mm,y=value?.y_mm;
  return [x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=100000)?{x_mm:round1(x),y_mm:round1(y)}:null;
}
export function sanitizeCombinaMeta(value) {
  if (!value || typeof value.id !== "string" || !value.id || value.id.length > 100) return null;
  if (!Number.isInteger(value.column) || value.column < 0 || value.column >= LIMIT ||
      !Number.isInteger(value.row) || value.row < 0 || value.row >= LIMIT) return null;
  const corrected=value.baseMode==="pads"&&value.base_mm===3&&value.extension_mm===97;
  const baseMode=value.baseMode==="pads"&&!value.extension_mm&&value.base_mm===7?"pads7":value.baseMode==="pads"&&!value.extension_mm&&value.base_mm===3?"pads3old":combinaBaseMode(value.baseMode);
  const base_mm = corrected?PAD_HEIGHT_MM:value.base_mm === COMBINA_BASE_HEIGHTS[baseMode] && baseMode!=="legacy" ? value.base_mm : 0;
  return { id: value.id, name: String(value.name || "Комбина").slice(0, 80), column: value.column, row: value.row,
    ...(value.depthAlign==="back"?{depthAlign:"back"}:{}),
    ...(sanitizeBlockPosition(value.block)?{block:sanitizeBlockPosition(value.block)}:{}),
    ...(baseMode!=="legacy"?{baseMode,base_mm}:{}),
    ...((value.extension_mm===BASE_SIDE_EXTENSION_MM||corrected) && baseMode==="pads" && base_mm===PAD_HEIGHT_MM?{extension_mm:BASE_SIDE_EXTENSION_MM}:{}),
    ...(value.dimensionMode==="opening"||value.dimensionMode==="cabinet"?{dimensionMode:value.dimensionMode}:{}),
    ...(typeof value.widthLocked==="boolean"?{widthLocked:value.widthLocked}:{}),
    ...(typeof value.widthShare==="string"&&value.widthShare.length<=24&&Number.isFinite(combinaWidthWeight(value.widthShare))?{widthShare:value.widthShare}:{}),
    ...(value.differentHeights===true?{differentHeights:true}:{}),
    ...(Number.isFinite(value.defaultDepth_mm)&&value.defaultDepth_mm>0&&value.defaultDepth_mm<=100000?{defaultDepth_mm:round1(value.defaultDepth_mm)}:{}),
    ...(sanitizeCombinaTrim(value.trim)?{trim:sanitizeCombinaTrim(value.trim)}:{}),
    ...(sanitizeFrontSettings(value.fronts)?{fronts:sanitizeFrontSettings(value.fronts)}:{}),
    ...(sanitizeCover(value.cover)?{cover:sanitizeCover(value.cover)}:{}) };
}

// A rename is deliberately independent from the dimensional editor. Keep
// module IDs, geometry, shelf settings and every opening exactly as stored.
export function renameCombina(project,id,value) {
  const name=String(value ?? "").trim().slice(0,80);
  if(!name || !id || !(project.modules||[]).some(m=>m.combina?.id===id)) return false;
  let changed=false;
  for(const m of [...project.modules,...(project.combinaVoids||[])]) {
    if(m.combina?.id===id&&m.combina.name!==name) {
      m.combina={...m.combina,name};
      changed=true;
    }
  }
  return changed;
}

// Deletion preserves the arrangement of every surviving cabinet. A partial
// deletion turns the vacated slot into an opening; deleting every physical
// cabinet of a combination removes that combination and all its openings.
export function planModuleDeletion(project, ids = [], groupIds = []) {
  const requested = new Set(ids), groups = new Set(groupIds);
  const removed = (project.modules || []).filter(m=>requested.has(m.id)||groups.has(m.combina?.id));
  const removedIds = new Set(removed.map(m=>m.id));
  const modules = (project.modules || []).filter(m=>!removedIds.has(m.id));
  const survivingGroups = new Set(modules.filter(m=>m.combina).map(m=>m.combina.id));
  const removedGroups = new Set(removed.filter(m=>m.combina&&!survivingGroups.has(m.combina.id)).map(m=>m.combina.id));
  const openings = sanitizeCombinaVoids(removed.filter(m=>m.combina&&survivingGroups.has(m.combina.id)).map(m=>{
    const corrected=correctPadModule(m), meta=sanitizeCombinaMeta(corrected.combina);
    // A vacated floor slot is empty, including its former legs/pads. Fold
    // their height into the opening so neighboring geometry stays unchanged.
    return {...corrected,height_mm:round1(corrected.height_mm+(meta?.base_mm||0)),combina:{...meta,baseMode:meta?.base_mm?"body":meta?.baseMode,base_mm:0,extension_mm:undefined}};
  }));
  const voids = sanitizeCombinaVoids([...(project.combinaVoids||[]).filter(v=>!removedGroups.has(v.combina?.id)),...openings]);
  const customDetails = (project.customDetails||[]).filter(d=>!removedIds.has(d.moduleId));
  const deletedCustomIds=new Set((project.customDetails||[]).filter(d=>removedIds.has(d.moduleId)).map(d=>d.id));
  // IDs can be reused after a deletion. Do not leave overrides or exclusions
  // for the removed cabinet to affect a newly created cabinet with that ID.
  const owners=[...(project.modules||[])].sort((a,b)=>String(b.id).length-String(a.id).length);
  const isDeletedDetail=id=>deletedCustomIds.has(id)||removedIds.has(owners.find(m=>id.startsWith(`auto:${m.id}:`))?.id);
  const detailOverrides=Object.fromEntries(Object.entries(project.detailOverrides||{}).filter(([id])=>!isDeletedDetail(id)));
  const excludedDetailIds=(project.excludedDetailIds||[]).filter(id=>!isDeletedDetail(id));
  return {removed,removedGroups,openings,modules,voids,customDetails,detailOverrides,excludedDetailIds,removedCustomCount:(project.customDetails||[]).length-customDetails.length};
}

export const BOARD_OVER_MAX_MM = 1000;
// A board between cabinets: a full or partial depth panel in its own slot of the
// free layout. It is stored with the openings, so cabinet calculations skip it.
export function sanitizeCombinaBoard(value) {
  if(!value||!["h","v"].includes(value.dir)||typeof value.id!=="string"||!/^[a-z0-9-]{1,20}$/i.test(value.id))return null;
  const over=key=>{const mm=round1(Number(value[key]));return value.dir==="h"&&mm>0&&mm<=BOARD_OVER_MAX_MM?{[key]:mm}:{};};
  return {id:value.id,dir:value.dir,material:value.material==="body"?"body":"front",...(value.flush===true?{flush:true}:{}),
    ...over("over_left_mm"),...over("over_right_mm"),
    ...(typeof value.color==="string"&&/^#[0-9a-f]{6}$/i.test(value.color)?{color:value.color.toLowerCase()}:{})};
}

// Voids live separately from the physical module list. They cannot reach
// detailing, drilling, labels, or cutting even when exporting an old project.
export function sanitizeCombinaVoids(value) {
  const seen=new Set();
  return (Array.isArray(value)?value:[]).flatMap(raw=>{
    const v=correctPadModule(raw);
    const meta=sanitizeCombinaMeta(v?.combina);
    const dimensions=[v?.width_mm,v?.height_mm,v?.depth_mm].map(Number);
    if(!meta||dimensions.some(n=>!Number.isFinite(n)||n<=0||n>100000))return [];
    const key=`${meta.id}:${meta.column}:${meta.row}`;
    if(seen.has(key))return [];
    seen.add(key);
    return [{id:`void:${key}`,empty:true,width_mm:round1(dimensions[0]),height_mm:round1(dimensions[1]),depth_mm:round1(dimensions[2]),...(meta.block&&sanitizeCombinaBoard(v.board)?{board:sanitizeCombinaBoard(v.board)}:{}),combina:meta}];
  });
}

export function splitDimension(total, count) {
  const ticks = Math.round(Number(total) * 10);
  if (!Number.isFinite(ticks) || count < 1) return [];
  return Array.from({ length: count }, (_, i) => (Math.round(ticks*(i+1)/count)-Math.round(ticks*i/count))/10);
}

export function resizeDimension(values, total) {
  const sum = values.reduce((s, x) => s + Number(x), 0);
  if (!(sum > 0) || !Number.isFinite(total)) return splitDimension(total, values.length);
  let prev = 0, next = 0;
  return values.map(value => {
    next += Number(value);
    const end = round1(next/sum*total);
    const result = round1(end-prev);
    prev = end;
    return result;
  });
}

export function validateCombina(draft, thickness = 17) {
  const errors = [];
  const number = value => Number(value);
  const valid = value => value !== "" && Number.isFinite(number(value)) && number(value) > 0 && number(value) <= 100000;
  const width = number(draft.width), height = combinaDraftHeight(draft), depth = number(draft.depth);
  const min = 2 * Math.max(0, Number(thickness) || 17);
  if (![draft.width, height, draft.depth].every(valid)) errors.push("Введите положительные габариты изделия.");
  if (!Array.isArray(draft.columns) || !draft.columns.length || draft.columns.length > LIMIT) return ["Добавьте от 1 до 24 колонок."];
  if (Math.abs(draft.columns.reduce((s, col) => s+number(col.width),0)-width) > .05) errors.push("Сумма ширин колонок должна совпадать с общей шириной. Снимите фиксацию одной из колонок или измените ширину.");
  if(draft.columns.some(c=>c.widthLocked) && draft.columns.some(c=>!c.widthLocked&&number(c.width)<=0))errors.push("Фиксированные колонки заняли всё доступное место. Уменьшите их ширину.");
  for (const [i, col] of draft.columns.entries()) {
    if(!col.widthLocked&&!Number.isFinite(combinaWidthWeight(col.widthShare)))errors.push(`Колонка ${i+1}: введите положительную долю, например 1/4.`);
    if (!valid(col.width) || (col.rows?.some((_,j)=>!col.emptyRows?.[j]) && number(col.width) <= min)) errors.push(`Колонка ${i+1}: недостаточная ширина для двух боковин.`);
    if (!Array.isArray(col.rows) || !col.rows.length || col.rows.length > LIMIT) { errors.push(`Колонка ${i+1}: добавьте шкафы.`); continue; }
    if (!draft.differentHeights && Math.abs(col.rows.reduce((s,row)=>s+number(row),0)-height) > .05) errors.push(`Колонка ${i+1}: сумма высот должна быть ${height} мм.`);
    const bottom = draft.bottomUp ? 0 : col.rows.length-1;
    if(col.rows.some((_,j)=>!col.emptyRows?.[j]&&!valid(combinaRowDepth(draft,col,j)))) errors.push(`Колонка ${i+1}: глубина каждого шкафа должна быть больше нуля.`);
    if (col.rows.some((row,j) => !valid(row) || number(row) <= (col.emptyRows?.[j]?0:min)+(j===bottom&&draft.heightModel!=="body"?COMBINA_BASE_HEIGHTS[combinaColumnBase(draft,col)]:0))) errors.push(`Колонка ${i+1}: каждый шкаф должен вмещать дно и крышку.`);
  }
  if (!draft.columns.some(col=>col.rows?.some((_,j)=>!col.emptyRows?.[j]))) errors.push("В комбине должен оставаться хотя бы один шкаф.");
  if (draft.columns.reduce((s,col)=>s+(col.rows?.length||0),0)>100) errors.push("В прототипе не более 100 корпусов в одном изделии.");
  const trimSizes=draft.trim?.enabled?[...(draft.trim.left&&draft.trim.right?[]:[draft.trim.side_mm]),...(draft.trim.top===false?[]:[draft.trim.top?draft.trim.top.thickness_mm:draft.trim.top_mm]),
    ...[draft.trim.left,draft.trim.right,draft.trim.bottom].flatMap(side=>[side?.size_mm,side?.thickness_mm].filter(v=>v!==undefined))]:[];
  if(!trimSizes.every(v=>valid(v)&&Number(v)<=300)) errors.push("Размеры закрывных планок должны быть от 0,1 до 300 мм.");
  if([draft.trim?.left,draft.trim?.right,draft.trim?.top,draft.trim?.bottom].some(side=>draft.trim?.enabled&&side?.type==="panel"&&side.over_mm!==undefined&&!validOver(side.over_mm))) errors.push("Вынос стенки, крыши или дна должен быть от 0 до 300 мм.");
  if (Number.isFinite(depth) && depth <= 0) errors.push("Глубина должна быть больше нуля.");
  return errors;
}

// Free layout: borders of neighboring levels need not coincide. Columns here are
// parts of the product between full-height verticals; cells keep exact places.
function collectFreeLayout(items) {
  const blocks=items.map(module=>{
    const meta=module.combina,base_mm=Number(meta.base_mm)||0;
    return {module,base_mm,x:meta.block?.x_mm,y:meta.block?.y_mm,w:module.width_mm,h:round1(module.height_mm+base_mm)};
  });
  if(blocks.some(b=>b.x===undefined)||blocksOverlap(blocks))return null;
  const height=layoutHeight(blocks);
  const cells=new Map(blocks.map(b=>[b,{module:b.module,x:b.x,y:round1(height-b.y-b.h),width:b.w,height:b.h,...(b.base_mm?{bodyHeight:b.module.height_mm,base_mm:b.base_mm}:{})}]));
  const cellsOf=list=>list.map(b=>cells.get(b)).sort((a,b)=>a.y-b.y||a.x-b.x);
  const floorMode=list=>list.find(b=>isFloorBlock(b)&&!b.module.board)?.module.combina.baseMode||"legacy";
  return {free:true,width:layoutWidth(blocks),height,
    columns:layoutSections(blocks).map(s=>({x:s.x,width:s.width,height:layoutHeight(s.blocks),cells:cellsOf(s.blocks),baseMode:floorMode(s.blocks)})),
    skyline:layoutSkyline(blocks).map(s=>({x:s.x,width:s.width,height:s.height,cells:cellsOf(s.blocks)})),
    baseline:cellsOf(blocks.filter(b=>isFloorBlock(b)&&!b.module.board)).sort((a,b)=>a.x-b.x)};
}

export function collectCombinas(modules, voids=[]) {
  const groups = new Map();
  const physical = new Set();
  for (const raw of modules || []) {
    const module=correctPadModule(raw);
    const meta=sanitizeCombinaMeta(module.combina);
    if(!meta)continue;
    const key=`${meta.id}:${meta.column}:${meta.row}`;
    physical.add(key);
    if (!groups.has(meta.id)) groups.set(meta.id, {id:meta.id,name:meta.name,modules:[],voids:[]});
    groups.get(meta.id).modules.push(module);
  }
  for(const v of sanitizeCombinaVoids(voids)){
    const meta=v.combina,key=`${meta.id}:${meta.column}:${meta.row}`;
    if(!groups.has(meta.id)||physical.has(key))continue;
    groups.get(meta.id).voids.push(v);
  }
  return [...groups.values()].map(group => {
    const free=group.modules[0].combina.block?collectFreeLayout([...group.modules,...group.voids]):null;
    const map = new Map();
    for (const module of [...group.modules,...group.voids]) {
      const {column} = module.combina;
      if (!map.has(column)) map.set(column, []);
      map.get(column).push(module);
    }
    let x = 0;
    const columns = free?.columns ?? [...map.entries()].sort(([a],[b])=>a-b).map(([,modules]) => {
      const sorted = [...modules].sort((a,b)=>a.combina.row-b.combina.row);
      const width = Math.max(...sorted.map(m => m.width_mm));
      let y = 0;
      const cells = sorted.map((module,row) => {
        const base_mm=Number(sanitizeCombinaMeta(module.combina)?.base_mm)||0;
        const height=round1(module.height_mm+base_mm);
        const cell = { module, x, y, width:module.width_mm, height, ...(base_mm?{bodyHeight:module.height_mm,base_mm}:{}) };
        y = round1(y + height);
        return cell;
      });
      const col = { x, width, height:y, cells, baseMode:sanitizeCombinaMeta(sorted.at(-1)?.combina)?.baseMode||"legacy", ...(typeof sorted[0]?.combina?.widthLocked==="boolean"?{widthLocked:sorted[0].combina.widthLocked}:{}), ...(typeof sorted[0]?.combina?.widthShare==="string"?{widthShare:sorted[0].combina.widthShare}:{}) };
      x = round1(x+width);
      return col;
    });
    const height=Math.max(...columns.map(c=>c.height));
    // Column top positions are offset from the tallest column, bottoms align.
    if(free)x=free.width;
    else for(const col of columns)for(const cell of col.cells)cell.y=round1(cell.y+height-col.height);
    const meta=group.modules[0].combina;
    const depth=Math.max(...group.modules.filter(m=>!m.empty).map(m=>m.depth_mm));
    const boards=[...group.modules,...group.voids].filter(m=>m.board);
    return { ...group, ...free, ...(boards.length?{boards,voids:group.voids.filter(v=>!v.board)}:{}), columns, width:x, height, depth, defaultDepth:meta.defaultDepth_mm??depth,
      baseMode:columns[0].baseMode, ...(meta.dimensionMode?{dimensionMode:meta.dimensionMode}:{}), differentHeights:meta.differentHeights===true||(free?.skyline??columns).some(c=>c.height!==height),
      ...(sanitizeCombinaTrim(meta.trim)?{trim:sanitizeCombinaTrim(meta.trim)}:{}),
      ...(sanitizeFrontSettings(meta.fronts)?{fronts:sanitizeFrontSettings(meta.fronts)}:{}), ...(sanitizeCover(meta.cover)?{cover:sanitizeCover(meta.cover)}:{}) };
  });
}

export function draftFromCombina(group,{bottomUp=false}={}) {
  if (!group) {
    const draft={name:"Комбина",width:1600,height:2800,depth:580,
      columns:[{width:400,rows:[1400,1400]},{width:800,rows:[1000,1800]},{width:400,rows:[1500,1300]}]};
    if(bottomUp){draft.bottomUp=true;draft.heightModel="body";draft.baseMode="legs";draft.dimensionMode="cabinet";draft.differentHeights=false;draft.columns.forEach((c,i)=>{c.rows.reverse();c.widthLocked=false;c.widthShare=i===1?"1/2":"1/4";});}
    return draft;
  }
  const draft={ name:group.name, width:group.width, height:group.height, depth:group.defaultDepth??group.depth,
    columns:group.columns.map(col=>{
      const cells=bottomUp?[...col.cells].reverse():col.cells;
      const defaultDepth=group.defaultDepth??group.depth;
      const rowDepths=cells.map(c=>!c.module.empty&&c.module.depth_mm!==defaultDepth?c.module.depth_mm:null);
      return {width:col.width,...(typeof col.widthLocked==="boolean"?{widthLocked:col.widthLocked}:{}),...(typeof col.widthShare==="string"?{widthShare:col.widthShare}:{}),...(rowDepths.some(v=>v!==null)?{rowDepths}:{}),rows:cells.map(c=>bottomUp ? round1(c.module.height_mm-(c.module.combina?.extension_mm||0)) : c.height),...(cells.some(c=>c.module.empty)?{emptyRows:cells.map(c=>c.module.empty===true)}:{}),...(bottomUp?{baseMode:col.baseMode,rowIds:cells.map(c=>c.module.empty?null:c.module.id),rowOptions:cells.map(c=>c.module.empty?{}:combinaRowOptions(c.module))}:{})};
    }) };
  if(bottomUp){draft.dimensionMode=group.dimensionMode||"cabinet";
    const equal=splitDimension(group.width,draft.columns.length);
    const wasEqual=draft.columns.every((c,i)=>Math.abs(c.width-equal[i])<.05);
    // Legacy projects had proportional resizing; retain that layout as ratios
    // rather than unexpectedly locking old dimensions.
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    draft.columns.forEach(c=>{
      if(c.widthLocked===undefined){
        c.widthLocked=false;
        if(!wasEqual&&c.widthShare===undefined){
          const n=Math.round(c.width*10),d=Math.round(group.width*10),g=gcd(n,d)||1;
          c.widthShare=`${n/g}/${d/g}`;
        }
      }
    });
    draft.bottomUp=true;draft.heightModel="body";draft.baseMode=group.baseMode||"legacy";draft.height=Math.max(...draft.columns.map(combinaColumnHeight));draft.differentHeights=group.modules[0]?.combina?.differentHeights===true||draft.columns.some(c=>combinaColumnHeight(c)!==draft.height); if(group.trim) draft.trim=structuredClone(group.trim);}
  // Facade rules belong to the product and survive every change of its layout.
  if(group.fronts) draft.fronts=structuredClone(group.fronts);
  if(group.cover) draft.cover=structuredClone(group.cover);
  return draft;
}

/** Отдельный шкаф как изделие из одного корпуса: размеры, полки и ящики не меняются. */
export function combinaFromModule(module, id) {
  const base=standaloneBaseMode(module);
  return {...structuredClone(module),qty:1,combina:{id,name:String(module.id).slice(0,80),column:0,row:0,dimensionMode:"cabinet",
    defaultDepth_mm:module.depth_mm,baseMode:base,base_mm:COMBINA_BASE_HEIGHTS[base],...(base==="pads"?{extension_mm:BASE_SIDE_EXTENSION_MM}:{})}};
}

export function modulesFromCombina(draft, { id, previous = [], makeModule, thickness }) {
  const errors = validateCombina(draft, thickness);
  if (errors.length) throw new Error(errors.join("\n"));
  // Preserve every surviving physical module and its settings by its current
  // column/row position. New cells are normal cabinet modules with unique IDs.
  const old = new Map(previous.map(m=>[`${m.combina.column}:${m.combina.row}`,m]));
  const modules = [], voids=[];
  for (const [column,col] of draft.columns.entries()) {
    for (const [row,height] of col.rows.entries()) {
      const key = `${column}:${row}`;
      const storedRow = draft.bottomUp ? col.rows.length-1-row : row;
      const isBottom = draft.bottomUp ? row===0 : row===col.rows.length-1;
      const oldKey=col.rowIds ? [...old].find(([,m])=>m.id===col.rowIds[row])?.[0] : key;
      const former = old.get(oldKey);
      const width = round1(Number(col.width)), slotHeight=round1(Number(height)), depth=round1(col.emptyRows?.[row]?Number(draft.depth):combinaRowDepth(draft,col,row));
      const selectedBaseMode=combinaColumnBase(draft,col);
      const baseMode=selectedBaseMode==="pads"&&draft.heightModel!=="body"?"pads7":selectedBaseMode;
      const base_mm=isBottom?COMBINA_BASE_HEIGHTS[baseMode]:0;
      const extension_mm=isBottom?combinaBodyExtension(draft,col):0;
      const h=round1(draft.heightModel==="body"?slotHeight+extension_mm:slotHeight-base_mm);
      const meta={id,name:String(draft.name || "Комбина").slice(0,80),column,row:storedRow,
        ...(draft.dimensionMode?{dimensionMode:draft.dimensionMode}:{}),...(typeof col.widthLocked==="boolean"?{widthLocked:col.widthLocked}:{}),...(typeof col.widthShare==="string"&&col.widthShare.trim()?{widthShare:col.widthShare.trim()}:{}),defaultDepth_mm:round1(Number(draft.depth)),
        ...(former&&!col.emptyRows?.[row]&&combinaDepthAlign(former)==="back"?{depthAlign:"back"}:{}),
        ...(baseMode!=="legacy"?{baseMode,base_mm}:{}),...(extension_mm?{extension_mm}:{}),...(draft.differentHeights?{differentHeights:true}:{}),
        ...(sanitizeCombinaTrim(draft.trim)?{trim:sanitizeCombinaTrim(draft.trim)}:{}),
        ...(sanitizeFrontSettings(draft.fronts)?{fronts:sanitizeFrontSettings(draft.fronts)}:{}),
        ...(sanitizeCover(draft.cover)?{cover:sanitizeCover(draft.cover)}:{})};
      if(col.emptyRows?.[row]){
        voids.push({id:`void:${id}:${column}:${storedRow}`,empty:true,width_mm:width,height_mm:h,depth_mm:depth,combina:meta});
        // If the former cabinet was converted to a space, retain it in
        // the removed set so the editor asks before deleting its settings.
        continue;
      }
      const module = former ? structuredClone(former) : makeModule(modules, column, row);
      Object.assign(module, {width_mm:width,height_mm:h,depth_mm:depth,qty:1,
        ...(draft.bottomUp?{bottomModule:base_mm===100||(baseMode==="legacy"&&!!former?.bottomModule),openBottomRearRail:extension_mm===BASE_SIDE_EXTENSION_MM}:{}),
        combina:meta});
      // Apply only editable settings from the draft. Resetting to project
      // defaults clears the explicit override instead of retaining stale data.
      if(col.rowOptions?.[row]){
        const options=col.rowOptions[row];
        for(const key of ["backPanelEnabled","bottomPanelEnabled","rearRailCount"])delete module[key];
        if(typeof options.backPanelEnabled==="boolean")module.backPanelEnabled=options.backPanelEnabled;
        if(options.bottomPanelEnabled===false)module.bottomPanelEnabled=false;
        if([0,1,2].includes(options.rearRailCount))module.rearRailCount=options.rearRailCount;
      }
      // Adding/removing the 93 mm pad extension does not change the usable
      // interior. Keep all shelf positions/locks when only that extension changes.
      if(former&&former.height_mm!==h&&Math.abs(moduleInteriorHeight(former,thickness??17)-moduleInteriorHeight(module,thickness??17))>0.05){
        module.shelfGaps_mm=[];
        module.shelfGapLocks=[];
      }
      modules.push(module);
      old.delete(oldKey);
    }
  }
  return {modules, voids, removed:[...old.values()]};
}
