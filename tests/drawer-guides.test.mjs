import test from "node:test";
import assert from "node:assert/strict";
import { drawerGuideSlots } from "../src/domain/drawer-guides.js";
import { calculateBaseDetails } from "../src/domain/details.js";
import { moduleGeometry } from "../src/renderers/module-isometric.js";
import { normalizeProject } from "../src/domain/project.js";

const project = {materialThickness_mm:17,drawerSlideSystem:"grass"};
const m={id:"M1",type:"cabinet",width_mm:600,height_mm:720,depth_mm:580,shelves_count:0,
  shelfGuidesEnabled:true,shelfGuideHoleOffsets_mm:[0,32,320],
  shelfGuides:[{edge:"bottom",axisOffset_mm:75},{edge:"top",axisOffset_mm:90},{edge:"bottom",axisOffset_mm:342}]};
test("guide positions use axes, not hole count, in physical order without editing drilling",()=>{
  const before=structuredClone(m);
  const {slots}=drawerGuideSlots(m,project);
  assert.deepEqual(slots.map(s=>s.axis),[630,342,75]);
  assert.deepEqual(slots.map(s=>s.available),[115.5,288,267]);
  assert.deepEqual(m,before);
  for(const mod of [{...m,shelfGuidesEnabled:false},{...m,depth_mm:310},{...m,shelfGuides:[m.shelfGuides[0],m.shelfGuides[0]]}])
    assert.ok(drawerGuideSlots(mod,project).error);
});
test("custom back height reaches the cutting list without changing high sides or other drawers",()=>{
  const data=normalizeProject({...project,modules:[{...m,drawers:[
    {type:"high",depth_mm:500,rearHeight_mm:242.5},{type:"high",depth_mm:500}]}]});
  const backs=calculateBaseDetails(data).items.filter(item=>item.id.endsWith(":rear"));
  assert.deepEqual(backs.map(x=>x.height_mm),[242.5,185]);
  assert.deepEqual(moduleGeometry(data.modules[0],data).drawers.map(d=>d.sideHeight),[202,202]);
});

test("Grass keeps the 42.5 mm axis-to-floor distance with the push-to-open allowance",()=>{
  const mod={...m,drawers:[{type:"low"},{type:"high",qty:2}],
    facadeScheme:{top:4,bottom:0,left:0,right:0,rows:[140,285,285].map(height=>({height,gap:3,locked:true,guide:true}))}};
  for(const t of [16.5,17]){
    const state={...project,materialThickness_mm:t};
    const check=(module,expected)=>{
      const g=moduleGeometry(module,state);
      assert.deepEqual(g.drawers.map(d=>d.bottom),expected);
      const {slots}=drawerGuideSlots(module,state);
      assert.deepEqual(slots.map(s=>720-s.axis+42.5),expected);
      assert.equal(slots.at(-1).floorGap,720-t-expected.at(-1));
    };
    check(mod,[132.5,420.5,687.5]);
    check({...mod,shelfGuides:[{edge:"bottom",axisOffset_mm:82},...m.shelfGuides.slice(1)]},[132.5,420.5,680.5]);
    assert.equal(moduleGeometry({...mod,shelfGuidesEnabled:false},state).drawers.at(-1).bottom,687.5);
  }
});

test("Grass warns below the 58 mm cassette clearance without moving a manual axis",()=>{
  for (const axis of [69,75,82]) {
    const mod={...m,shelfGuides:[{edge:"bottom",axisOffset_mm:axis}],drawers:[{type:"high"}]};
    const [slot]=drawerGuideSlots(mod,project).slots;
    assert.equal(slot.pushClearanceLow,axis<75);
    assert.equal(slot.floorGap,axis-17-42.5);
    assert.equal(moduleGeometry(mod,project).drawers[0].bottom,720-axis+42.5);
  }
});

test("custom side, back and runner offsets are independent",async()=>{
  const {planFacades,presetFacades}=await import("../src/domain/facades.js");
  const state={...project,drawerSlideSystem:"custom:9b2e3f45-5a53-4dc8-b94b-5f9b41940f33:dtc"};
  const settings={firstGuideOffsetMm:80,nextGuideOffsetMm:60,floorOffsetMm:40,mediumSideMm:122,mediumRearHeightMm:116};
  const mod={...m,drawers:[{type:"medium",qty:2}],shelfGuides:[]};
  const plan=planFacades(mod,presetFacades(720,[1,1]),state.drawerSlideSystem,settings);
  assert.deepEqual(plan.guides.map(g=>g.axisOffset_mm),[419.5,80]);
  mod.shelfGuides=plan.guides;
  const g=moduleGeometry(mod,state,settings);
  assert.deepEqual(g.drawers.map(d=>d.bottom),[340.5,680]);
  assert.equal(g.drawers[0].sideHeight,122);
  assert.equal(g.drawers[0].parts.rearHeight,116);
  assert.equal(drawerGuideSlots(mod,state,settings).slots.at(-1).floorGap,23);
});
