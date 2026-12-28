import {calculateDrawerParts} from '../../src/domain/details.js';
import {facadeAxisRule} from '../../src/domain/facades.js';
import {drawerFloorOffset} from '../../src/domain/drawer-guides.js';

export type Builtin = 'grass'|'dtc';

// Derive editable defaults from the same calculations used by older projects.
export function drawerPreset(system:Builtin) {
  const rule=facadeAxisRule(system)!;
  const part=(type:string)=>calculateDrawerParts(600,{depth_mm:500,type},system);
  const low=part('low');
  return {
    id:system, builtin:system, baseSystem:system, name:rule.name,
    firstGuideOffsetMm:rule.first, nextGuideOffsetMm:rule.next,
    floorOffsetMm:drawerFloorOffset(system),
    bottomWidthReductionMm:600-low.bottomWidth, bottomDepthReductionMm:500-low.bottomDepth,
    rearWidthReductionMm:600-low.rearWidth!,
    lowRearHeightMm:low.rearHeight!, highRearHeightMm:part('high').rearHeight!,
    mediumRearHeightMm:system==='grass'?part('medium').rearHeight!:undefined,
    hasMedium:system==='grass'
  };
}
