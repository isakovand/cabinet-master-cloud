import test from "node:test";
import assert from "node:assert/strict";
import { moduleGeometry, renderModuleIsometric } from "../src/renderers/module-isometric.js";
import { createDefaultProject } from "../src/domain/project.js";

const state = { ...createDefaultProject(), materialThickness_mm: 17, drawerSlideSystem: "grass" };
const cabinet = { id: "M1", type: "cabinet", width_mm: 600, height_mm: 720, depth_mm: 580 };
const count = (svg, key) => svg.split('data-part="' + key + '"').length - 1;

test("cabinet uses working depth, inset panels and fixed gaps from the drilling model", () => {
  const m = { ...cabinet, shelves_count: 2, partitions_count: 1, shelfGapLocks: [true,false,false], shelfGaps_mm: [195,0,0] };
  const g = moduleGeometry(m, state);
  assert.deepEqual([g.d, g.bottom.width_mm, g.shelf.height_mm], [575,566,570]);
  assert.deepEqual(g.shelves, [229,474.5]);
  assert.equal(moduleGeometry(m, {...state,backPanelEnabled:false}).d,580);
  const svg = renderModuleIsometric(m,state);
  assert.equal(count(svg,"shelf"),2);
  assert.equal(count(svg,"partition"),1);
  assert.equal(count(svg,"roof"),1);
});

test("rails replace the roof and the number of copies does not multiply parts in the preview", () => {
  for (const [type,qty,height] of [["sink",2,120],["induction",3,50]]) {
    const m = {...cabinet,type,qty:4,bottomModule:true,width_mm:800};
    const svg = renderModuleIsometric(m,state);
    assert.equal(count(svg,"rail"),2);
    assert.equal(count(renderModuleIsometric(m,state,null,true),"rail"),2);
    assert.equal(moduleGeometry(m,state).rail.qty,qty);
    assert.equal(count(svg,"roof"),0);
    assert.equal(count(svg,"leg"),6);
    assert.equal(moduleGeometry(m,state).rail.height_mm,height);
  }
});

test("drawer order, actual quantities, depth and custom settings drive the open boxes", () => {
  const m = {...cabinet,drawers:[{type:"low",depth_mm:450},{type:"high",depth_mm:500,qty:2}]};
  const g = moduleGeometry(m,state);
  assert.deepEqual(g.drawers.map(d=>d.parts.rearHeight),[84,185,185]);
  assert.deepEqual(g.drawers.map(d=>d.parts.bottomDepth),[431,481,481]);
  assert.equal(moduleGeometry(m,state,{highRearHeightMm:155}).drawers[1].parts.rearHeight,155);
  const svg = renderModuleIsometric(m,state);
  assert.equal(count(svg,"drawer-bottom"),3);
  assert.equal(count(svg,"drawer-side"),6);
  assert.equal(count(svg,"drawer-back"),3);
  assert.equal(count(svg,"drawer-front"),0);
  assert.match(renderModuleIsometric({...m,height_mm:200},state),/iso-warning/);
});

test("Blum Tandem uses the entered side height, and module names are escaped", () => {
  const m = {...cabinet,id:'"><script>',drawers:[{type:"blum_tandem",height_mm:170,depth_mm:500}]};
  const {drawers} = moduleGeometry(m,state);
  assert.equal(drawers[0].height,170);
  assert.equal(drawers[0].parts.bottomDepth,490);
  assert.doesNotMatch(renderModuleIsometric(m,state,null,true),/<script>|NaN|Infinity/);
});

test("closed drawers follow matching front openings without changing the project or drilling",()=>{
  const m = {...cabinet,drawers:[{type:"low",depth_mm:500},{type:"high",depth_mm:500,qty:2}],
    facadeScheme:{top:4,bottom:0,left:0,right:0,rows:[
      {height:140,locked:true,gap:3,guide:true},
      {height:0,locked:false,gap:3,guide:true},
      {height:0,locked:false,gap:3,guide:true}
    ]}};
  const original = structuredClone(m);
  const g=moduleGeometry(m,state);
  const openings=[[17,144],[147,432],[435,703]];
  g.drawers.forEach(({height,bottom},i)=>{
    assert.ok(bottom-height >= openings[i][0]);
    assert.ok(bottom <= openings[i][1]);
    assert.equal(bottom,openings[i][1]-15.5);
  });
  for(const detailed of [true,false]){
    const svg=renderModuleIsometric(m,state,null,detailed);
    assert.equal(count(svg,"drawer-back"),3);
    assert.equal(count(svg,"drawer-side"),6);
    assert.equal(count(svg,"drawer-bottom"),3);
    assert.doesNotMatch(svg,/NaN|Infinity/);
  }
  assert.deepEqual(m,original);
  assert.deepEqual(g.drilling,moduleGeometry({...m,facadeScheme:null},state).drilling);
  const mismatched=moduleGeometry({...m,drawers:[m.drawers[0]]},state);
  assert.equal(mismatched.drawers.length,1);
});

test("300 mm back retains high drawer sides and reserves space for the full back", () => {
  const m = {...cabinet, drawers:[{type:"high",depth_mm:500},{type:"rear300",depth_mm:500}]};
  for (const [drawerSlideSystem,settings,high] of [["grass",null,185],["dtc",null,148],["grass",{highRearHeightMm:155},155]]) {
    const project={...state,drawerSlideSystem};
    const [regular,tall]=moduleGeometry(m,project,settings).drawers;
    assert.equal(tall.sideHeight,regular.sideHeight);
    assert.equal(tall.sideHeight,high+17);
    assert.equal(tall.parts.rearHeight,300);
    assert.equal(tall.height,317);
    assert.ok(tall.bottom-tall.height>=regular.bottom);
  }
});

test("drawer floor joins the inner edges of both sides in both preview sizes", () => {
  for (const type of ["low","high","rear300","blum_tandem"]) for (const detailed of [false,true]) {
    const svg=renderModuleIsometric({...cabinet,drawers:[{type,depth_mm:500}]},state,null,detailed);
    const faces=[...svg.matchAll(/data-part="drawer-(side|bottom)"><polygon points="([^"]+)"/g)];
    assert.deepEqual(faces.map(f=>f[1]),["side","bottom","side"]);
    const [left,floor,right]=faces.map(f=>f[2].split(" ").map(pt=>pt.split(",").map(Number)));
    assert.equal(floor[0][0],left[1][0]);
    assert.equal(floor[1][0],right[0][0]);
    if(type!=="blum_tandem"){
      assert.deepEqual(floor[0],left[1]);
      assert.deepEqual(floor[1],right[0]);
    }
    if(type==="rear300") assert.equal(Math.round(left[0][1]-left[3][1]),202);
  }
});

test("drawers and shelves use the same projection in both preview sizes",()=>{
  for(const detailed of [true,false]){
    const outline=type=>renderModuleIsometric({...cabinet,drawers:[{type,depth_mm:500}]},state,null,detailed)
      .match(/data-part="roof">(.+?)<\/g>/)[1];
    const shelfRoof = renderModuleIsometric({...cabinet,shelves_count:2},state,null,detailed)
      .match(/data-part="roof">(.+?)<\/g>/)[1];
    for (const type of ["low","high","rear300","blum_tandem"]) assert.equal(outline(type),shelfRoof);
  }
});

test("manual guide axes position each drawer, from either edge, without crossing shelves",()=>{
  for (const [system,first,next] of [["grass",75,58],["dtc",55,38]]) {
    const m={...cabinet,drawers:[{type:"high",qty:2,depth_mm:500}],shelfGuidesEnabled:true,
      shelfGuides:[{edge:"bottom",axisOffset_mm:first},{edge:"top",axisOffset_mm:325-next}]};
    const project={...state,drawerSlideSystem:system};
    assert.deepEqual(moduleGeometry(m,project).drawers.map(d=>d.bottom),system==="grass"?[309.5,687.5]:[315,693]);
    m.shelfGuides[1].axisOffset_mm+=20;
    assert.deepEqual(moduleGeometry(m,project).drawers.map(d=>d.bottom),system==="grass"?[329.5,687.5]:[335,693]);
    m.shelves_count=1;
    m.shelfGuides[1].axisOffset_mm+=50;
    const g=moduleGeometry(m,project);
    assert.equal(g.missing,1);
    assert.match(g.warning,/оси/);
    assert.equal(g.drawers[0].bottom,system==="grass"?687.5:693);
    for (const d of g.drawers) assert.ok(d.bottom<=g.shelves[0]-17 || d.bottom-d.height>=g.shelves[0]);
  }
});

test("project palettes change only paint and keep SVG gradients independent",()=>{
  const m={...cabinet,shelves_count:1,drawers:[{type:"high",depth_mm:500}]};
  const preview=(style,palette)=>renderModuleIsometric(m,{...state,moduleAppearance:{style,palette}});
  const original=renderModuleIsometric(m,state);
  assert.equal(original,preview("drawing","mint"));
  assert.equal(original,preview("bad","<script>"));
  const points=svg=>svg.match(/points="[^"]+"/g);
  const ids=new Set();
  for(const palette of ["mint","gray","ivory","sage","blue","graphite"]){
    for(const style of ["drawing","matte"]){
      const svg=preview(style,palette);
      assert.deepEqual(points(svg),points(original));
      assert.equal(svg.includes("<linearGradient"),style==="matte");
      for(const [,id] of svg.matchAll(/linearGradient id="([^"]+)"/g)){
        assert.ok(!ids.has(id));
        ids.add(id);
      }
      for(const [,id] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(svg.includes('id="'+id+'"'));
    }
  }
});

test("preview annotates actual shelf clearances and saved transparent facade outlines", () => {
  const m={...cabinet,shelves_count:2,shelfGapLocks:[true,false,false],shelfGaps_mm:[195,0,0],
    facadeScheme:{inset:true,top:4,bottom:2,left:2,right:2,rows:[
      {height:300,locked:true,gap:3,guide:false},{height:300,locked:true,gap:3,guide:false}
    ]}};
  const original=structuredClone(m);
  const g=moduleGeometry(m,state);
  assert.deepEqual(g.shelfOpenings.map(([a,b])=>b-a),[195,228.5,228.5]);
  assert.equal(g.facadePlan.left,19);
  for(const detailed of [true,false]){
    const svg=renderModuleIsometric(m,state,null,detailed);
    assert.deepEqual([...svg.matchAll(/data-shelf-gap="([^"]+)"/g)].map(x=>+x[1]),[195,228.5,228.5]);
    assert.equal([...svg.matchAll(/data-facade-outline=/g)].length,2);
    assert.match(svg,/data-facade-outline="1"[^>]+fill="none"/);
    assert.equal(count(svg,"shelf"),2);
    assert.doesNotMatch(svg,/NaN|Infinity/);
  }
  assert.doesNotMatch(renderModuleIsometric({...m,facadeScheme:null},state),/data-facade-outline=/);
  assert.doesNotMatch(renderModuleIsometric({...m,shelves_count:0},state),/data-shelf-gap=/);
  assert.deepEqual(m,original);
});
