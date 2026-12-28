// A cabinet on small pads removes its horizontal bottom and defaults to one
// 100 mm vertical rear brace. The extra 93 mm belongs to the supporting side panels;
// the nominal interior remains anchored to the top of the original cabinet.
export const REAR_BASE_RAIL_MM = 100;
export const BASE_SIDE_EXTENSION_MM = 93;
export const PAD_HEIGHT_MM = 7;
// v64 used 3 mm pads and a 97 mm side extension. Correct the pair without
// changing the nominal cabinet height or the total floor-to-top dimension.
export function correctPadModule(module) {
  const meta=module?.combina;
  if(meta?.baseMode!=="pads" || meta.base_mm!==3 || meta.extension_mm!==97)return module;
  const height=Number(module.height_mm);
  if(!Number.isFinite(height)||height<=4)return module;
  return {...module,height_mm:Math.round((height-4)*10)/10,combina:{...meta,base_mm:PAD_HEIGHT_MM,extension_mm:BASE_SIDE_EXTENSION_MM}};
}
export const hasOpenBottom = module => module?.openBottomRearRail === true || module?.combina?.extension_mm === BASE_SIDE_EXTENSION_MM;
// Feet and module type are independent of the horizontal bottom panel.
// The pad construction is the sole exception: its extended side panels
// replace the bottom, by definition.
export const canEditBottomPanel = module => !hasOpenBottom(module);
export const hasBottomPanel = module => canEditBottomPanel(module) && module?.bottomPanelEnabled !== false;
export function setModuleBottomPanel(module,value) {
  if(!module||!canEditBottomPanel(module)||!["on","off"].includes(value))return false;
  if(value==="off")module.bottomPanelEnabled=false;
  else delete module.bottomPanelEnabled;
  return true;
}
// Intentionally independent of hasOpenBottom: that flag also records the pad
// geometry, which must not change even when the rear braces are removed.
export function rearRailCount(module) {
  if (hasBottomPanel(module)) return 0;
  return [0,1,2].includes(module?.rearRailCount) ? module.rearRailCount : hasOpenBottom(module) ? 1 : 0;
}
export const moduleLowerClearance = (module,t) => hasOpenBottom(module) ? BASE_SIDE_EXTENSION_MM+t : hasBottomPanel(module) ? t : 0;
export const moduleInteriorHeight = (module,t) => Math.max(0,Number(module?.height_mm||0)-t-moduleLowerClearance(module,t));

// Standalone cabinets use the same structural flags as modern combinations.
// A pad's 93 mm is already included in height_mm; the remaining 7 mm is
// rendered as hardware. No new persisted field or document migration is needed.
export const standaloneBaseMode = module => hasOpenBottom(module) ? "pads" : module?.bottomModule ? "legs" : "body";
export function modulePadHeight(module) {
  if(module?.bottomModule)return 0;
  if([3,7].includes(module?.combina?.base_mm))return module.combina.base_mm;
  return !module?.combina&&hasOpenBottom(module)?PAD_HEIGHT_MM:0;
}
export const moduleSupportHeight = module => module?.bottomModule ? 100 : modulePadHeight(module);
export function setStandaloneBase(module,mode,thickness=17) {
  if(!module||module.combina||!["legs","pads","body"].includes(mode))return false;
  const previous=standaloneBaseMode(module);
  if(previous===mode)return true;
  const height=Number(module.height_mm);
  const nominal=height-(previous==="pads"?BASE_SIDE_EXTENSION_MM:0);
  if(!Number.isFinite(nominal)||nominal<=2*thickness)return false;
  const interior=moduleInteriorHeight(module,thickness);
  module.height_mm=Math.round((nominal+(mode==="pads"?BASE_SIDE_EXTENSION_MM:0))*10)/10;
  module.bottomModule=mode==="legs";
  if(mode==="pads")module.openBottomRearRail=true;
  else delete module.openBottomRearRail;
  if(Math.abs(moduleInteriorHeight(module,thickness)-interior)>0.05){
    module.shelfGaps_mm=[];module.shelfGapLocks=[];
  }
  return true;
}
