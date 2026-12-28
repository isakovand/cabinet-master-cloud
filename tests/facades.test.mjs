import test from "node:test";
import assert from "node:assert/strict";
import { distributeFacades, copyFacades, facadeTemplates, planFacades, presetFacades } from "../src/domain/facades.js";
import { calculateShelfDrilling } from "../src/domain/drilling.js";
import { createDefaultProject } from "../src/domain/project.js";
import { renderModuleIsometric } from "../src/renderers/module-isometric.js";
import { serializeProjectDocument, deserializeProjectDocument } from "../src/data/project-document.js";

const m = { id:"M1", type:"cabinet", width_mm:600, height_mm:720, depth_mm:580 };
test("two fronts include edge and inter-front gaps, drilling is opt-in",()=>{
  const scheme=presetFacades(720,[1,1]);
  assert.deepEqual(scheme.rows.map(r=>r.height),[356.5,356.5]);
  assert.equal(planFacades(m,scheme).ready,false);
  scheme.rows[0].offset=60;
  scheme.rows[1].offset=65;
  const result=planFacades(m,scheme);
  assert.equal(result.ready,true);
  assert.equal(result.width,600);
  assert.deepEqual(result.guides.map(g=>g.axisOffset_mm),[419.5,65]);
  const drilling=calculateShelfDrilling({...m,shelfGuidesEnabled:true,shelfGuides:result.guides},createDefaultProject());
  assert.deepEqual([...new Set(drilling.points.map(p=>p.y))],[300.5,655]);
  assert.equal(m.shelfGuides,undefined);
});
test("unequal panels, disabled guides and validation",()=>{
  const scheme=presetFacades(720,[1,2,2]);
  scheme.rows[0].guide=false;
  scheme.rows[1].offset=55;
  scheme.rows[2].offset=60;
  assert.equal(planFacades(m,scheme).guides.length,2);
  scheme.rows[1].offset=500;
  assert.equal(planFacades(m,scheme).ready,false);
  scheme.rows[1].gap=-1;
  assert.ok(planFacades(m,scheme).error);
  scheme.rows[1].gap=5;
  assert.equal(planFacades(m,scheme).top,2);
  scheme.rows[1].gap=3;
  assert.ok(planFacades(m,{...scheme,left:600}).error);
});
test("saved templates and imported project schemes remain independent",()=>{
  const scheme=presetFacades(720,[1,1,1]);
  const source={modules:[{...m,facadeScheme:scheme}],facadeTemplates:[{name:"Три",scheme}]};
  const loaded=deserializeProjectDocument(serializeProjectDocument(source)).data;
  const template=facadeTemplates(loaded.facadeTemplates)[0];
  const draft=copyFacades(template.scheme);
  draft.rows[0].height=50;
  assert.deepEqual(loaded.modules[0].facadeScheme,scheme);
  assert.deepEqual(template.scheme,scheme);
});
test("closed drawer bottom meets both inner side faces including Tandem",()=>{
  for(const type of ["low","blum_tandem"]) {
    const svg=renderModuleIsometric({...m,drawers:[{type,depth_mm:500}]},createDefaultProject());
    const faces=Array.from(svg.matchAll(/data-part="drawer-(bottom|side)"><polygon points="([^"]+)/g),match=>match[2].split(" ").map(pt=>Number(pt.split(",")[0])));
    const [left,floor,right]=faces;
    assert.equal(floor[0],left[1]);
    assert.equal(floor[1],right[0]);
    assert.equal(floor[0]+floor[1],m.width_mm);
  }
});

test("Grass and DTC start at the cabinet bottom and include each lower front and gap exactly once",()=>{
  const scheme=presetFacades(720,[1,1,1]);
  scheme.top=2;
  scheme.bottom=4;
  scheme.rows[0].height=150;
  scheme.rows[0].gap=3;
  scheme.rows[1].height=256;
  scheme.rows[1].gap=5;
  scheme.rows[2].height=300;
  for (const [system,expected] of [["grass",[75,367,626]],["dtc",[55,347,606]]]) {
    const plan=planFacades(m,scheme,system);
    assert.equal(plan.ready,true);
    assert.deepEqual(plan.guides.map(g=>g.axisOffset_mm).reverse(),expected);
    const result=calculateShelfDrilling({...m,shelfGuidesEnabled:true,shelfGuides:plan.guides},createDefaultProject());
    assert.deepEqual([...new Set(result.points.map(p=>720-p.y))].reverse(),expected);
  }
  scheme.rows[1].guide=false;
  assert.deepEqual(planFacades(m,scheme,"grass").guides.map(g=>g.axisOffset_mm),[626,75]);
  assert.equal(planFacades(m,presetFacades(720,[100,1]),"grass").ready,false);
});

test("single and stacked fronts default to 4 above, 3 between and 0 below with editable bottom",()=>{
  const single=presetFacades(720,[1]);
  assert.deepEqual([single.top,single.bottom,single.rows[0].height],[4,0,716]);
  single.bottom=8;
  single.rows[0].height=708;
  assert.equal(planFacades(m,single,"grass").guides[0].axisOffset_mm,75);
  const stack=presetFacades(720,[1,1,1]);
  assert.deepEqual(stack.rows.slice(0,-1).map(r=>r.gap),[3,3]);
  assert.equal(planFacades(m,stack,"dtc").width,600);
});

test("new guide offsets use 320 mm; saved custom or legacy offsets stay unchanged",()=>{
  const module={...m,shelfGuidesEnabled:true,shelfGuides:[{edge:"bottom",axisOffset_mm:75}]};
  const positions=offsets=>calculateShelfDrilling({...module,shelfGuideHoleOffsets_mm:offsets},createDefaultProject()).points.map(p=>p.x);
  assert.deepEqual(positions(),[37,69,357]);
  assert.deepEqual(positions([]),[37,69,357]);
  assert.deepEqual(positions([0,32,256]),[37,69,293]);
  assert.deepEqual(positions([0,96,288]),[37,133,325]);
});

test("free fronts divide the remainder without changing gaps, even across module sizes",()=>{
  const s=presetFacades(720,[1,1,1]);
  Object.assign(s.rows[0],{height:150,locked:true,gap:5});
  s.rows[1].gap=3;
  s.bottom=2;
  distributeFacades(s,720);
  assert.deepEqual(s.rows.map(r=>r.height),[150,278,278]);
  const other=distributeFacades(copyFacades(s),781.1);
  assert.deepEqual(other.rows.map(r=>r.height),[150,308.6,308.5]);
  assert.deepEqual([other.top,other.rows[0].gap,other.rows[1].gap,other.bottom],[4,5,3,2]);
  assert.equal(planFacades({...m,height_mm:781.1},other,"grass").ready,true);
  assert.equal(s.rows[1].height,278);
  distributeFacades(s,100);
  assert.ok(planFacades(m,s,"grass").error);
  assert.equal(s.rows[0].height,150);
});
test("existing manual layouts retain their heights until unlocked",()=>{
  const s=presetFacades(720,[1,2,2]);
  assert.deepEqual(s.rows.map(r=>r.locked),[true,false,false]);
  s.rows.forEach(r=>delete r.locked);
  const old=copyFacades(s);
  assert.ok(old.rows.every(r=>r.locked));
  distributeFacades(old,800);
  assert.deepEqual(old.rows.map(r=>r.height),s.rows.map(r=>r.height));
  assert.equal(old.top,84);
  assert.equal(planFacades({...m,height_mm:800},old,"grass").top,84);
});

test("inset front uses the opening and the lower edge of each front, not the cabinet bottom",()=>{
  const t=16.5;
  const scheme=presetFacades(720,[1,1],{inset:true,thickness:t});
  assert.equal(scheme.inset,true);
  assert.equal(scheme.rows.reduce((sum,row)=>sum+row.height,0)+scheme.top+scheme.bottom+3+2*t,720);
  for(const [system,offset] of [["grass",58],["dtc",38]]){
    const result=planFacades(m,scheme,system,null,t);
    assert.equal(result.ready,true);
    assert.equal(result.width,600-2*t-4);
    assert.equal(result.left,t+2);
    assert.equal(result.guides.at(-1).axisOffset_mm,t+scheme.bottom+offset);
    const drilling=calculateShelfDrilling({...m,shelfGuidesEnabled:true,shelfGuides:result.guides},createDefaultProject());
    assert.ok(drilling.points.some(p=>720-p.y===t+scheme.bottom+offset));
  }
  assert.equal(copyFacades(scheme).inset,true);
  const overlay=planFacades(m,presetFacades(720,[1,1]),"grass",null,t);
  assert.equal(overlay.guides.at(-1).axisOffset_mm,75);
  assert.equal(overlay.width,600);
});

test("fixed heights and manual lower gaps automatically determine the upper reveal",()=>{
  for (const inset of [false,true]) {
    const t=16.5;
    const s=presetFacades(720,[1,1],{inset,thickness:t});
    s.rows.forEach((r,i)=>Object.assign(r,{locked:true,height:i===0?300:350,gap:5}));
    s.bottom=7;
    distributeFacades(s,720,t);
    assert.equal(s.top,720-300-350-5-7-(inset?33:0));
    const plan=planFacades(m,s,"grass",null,t);
    assert.equal(plan.fronts.at(-1).top+350,720-7-(inset?t:0));
    const axes=plan.guides.map(g=>g.axisOffset_mm);
    s.rows[0].height=320;
    distributeFacades(s,720,t);
    assert.deepEqual(planFacades(m,s,"grass",null,t).guides.map(g=>g.axisOffset_mm),axes);
    s.bottom=100;
    distributeFacades(s,720,t);
    assert.ok(s.top<0);
    assert.match(planFacades(m,s,"grass",null,t).error,/Превышение/);
  }
});

test("batch creates equal inset fronts in a 967 mm opening, with all tenth-mm remainder in auto gap",async()=>{
  const {batchFacades,facadeAutoEdge}=await import("../src/domain/facades.js");
  const t=16.5, module={...m,height_mm:1000};
  const starting=presetFacades(1000,[1,1],{inset:true,thickness:t});
  const s=batchFacades(starting,1000,{count:3,gap:3,thickness:t});
  assert.equal(facadeAutoEdge(s),"top");
  assert.deepEqual(s.rows.map(r=>r.height),[318.3,318.3,318.3]);
  assert.deepEqual([s.top,s.bottom],[3.1,3]);
  assert.ok(s.rows.every(r=>r.locked===false&&r.gap===3));
  assert.equal(planFacades(module,s,"grass",null,t).ready,true);
  const copy=copyFacades(s);
  distributeFacades(copy,1000,t);
  assert.deepEqual(copy,s);
  distributeFacades(copy,1100,t);
  assert.deepEqual(copy.rows.map(r=>r.height),[351.6,351.6,351.6]);
  assert.deepEqual([copy.top,copy.bottom],[3.2,3]);
  assert.equal(batchFacades(starting,1000,{count:0,gap:3}),null);
});

test("fixed equal inset fronts calculate opposite auto reveal and exact drilling from each lower edge",async()=>{
  const {batchFacades,facadeAutoEdge}=await import("../src/domain/facades.js");
  const t=16.5, module={...m,height_mm:1000};
  const starting={...presetFacades(1000,[1,1],{inset:true,thickness:t}),referenceEdge:"top"};
  const top=batchFacades(starting,1000,{count:3,gap:3,frontHeight:300,thickness:t});
  assert.equal(facadeAutoEdge(top),"bottom");
  assert.deepEqual([top.top,top.bottom],[3,58]);
  const p=planFacades(module,top,"grass",null,t);
  assert.deepEqual(p.fronts.map(f=>f.top),[19.5,322.5,625.5]);
  assert.equal(p.guides.at(-1).axisOffset_mm,132.5);
  assert.equal(p.ready,true);
  // Stale stored bottom gap must not affect the calculation or drilling.
  assert.equal(planFacades(module,{...top,bottom:1},"grass",null,t).guides.at(-1).axisOffset_mm,132.5);
  const bottom=batchFacades({...starting,referenceEdge:"bottom"},1000,{count:3,gap:3,frontHeight:300,thickness:t});
  assert.deepEqual([bottom.top,bottom.bottom],[58,3]);
  const q=planFacades(module,bottom,"grass",null,t);
  assert.equal(q.guides.at(-1).axisOffset_mm,77.5);
  assert.equal(planFacades(module,{...top,top:100},"grass",null,t).error,"Превышение по высоте на 39 мм.");
  assert.deepEqual(copyFacades(top),top);
  const document=deserializeProjectDocument(serializeProjectDocument({modules:[{...module,facadeScheme:top}]})).data;
  assert.deepEqual(document.modules[0].facadeScheme,top);
});

test("manual edge gaps do not change and mismatch cannot be saved",async()=>{
  const {batchFacades,facadeAutoEdge}=await import("../src/domain/facades.js");
  const t=16.5, module={...m,height_mm:1000};
  const s=batchFacades({...presetFacades(1000,[1],{inset:true,thickness:t}),autoGap:false},1000,{count:3,gap:3,frontHeight:300,thickness:t});
  assert.equal(facadeAutoEdge(s),null);
  assert.deepEqual([s.top,s.bottom],[3,3]);
  assert.match(planFacades(module,s,"grass",null,t).error,/Осталось распределить 55 мм/);
  s.bottom=58;distributeFacades(s,1000,t);
  assert.equal(planFacades(module,s,"grass",null,t).ready,true);
  assert.deepEqual(copyFacades(s),s);
});
