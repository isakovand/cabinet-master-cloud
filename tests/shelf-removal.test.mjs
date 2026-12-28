import assert from "node:assert/strict";
import test from "node:test";
import { calculateShelfGaps, calculateShelfDrilling, removeShelfKeepingPositions } from "../src/domain/drilling.js";
import { calculateBaseDetails } from "../src/domain/details.js";
import { createDefaultProject } from "../src/domain/project.js";
import { createProjectDocument, readProjectDocument } from "../src/data/project-document.js";
import { moduleGeometry } from "../src/renderers/module-isometric.js";

const moduleFixture = () => ({
  id: "m1", type: "cabinet", width_mm: 600, height_mm: 2200, depth_mm: 580, qty: 2,
  shelves_count: 5, partitions_count: 0, drawers: [], shelfHoleModes: [1,3,1,3,1],
  shelfGuidesEnabled: true, shelfGuides: [{edge:"bottom",axisOffset_mm:74}],
  shelfGuideHoleOffsets_mm:[0,32,320]
});
const projectFor = m => ({...createDefaultProject(), materialThickness_mm:16.5, backPanelEnabled:false, modules:[m]});
const without = (array, index) => array.filter((_, i) => i !== index);
const xy = points => points.map(({x,y,kind})=>({x,y,kind}));
const shelfQty = p => calculateBaseDetails(p).items.find(i=>i.partName==="Полка")?.qty || 0;

for (const setup of ["equal", "mixed", "bottomless", "pads"]) {
  for (const index of [0,2,4]) {
    test(`${setup}: removing shelf ${index+1} leaves every other shelf and rail at its old position`, () => {
      const m = moduleFixture(), p = projectFor(m), t = p.materialThickness_mm;
      if (setup==="mixed") {
        m.shelfGaps_mm=[100,0,270,0,130,0];
        m.shelfGapLocks=[true,false,true,false,true,false];
      }
      if (setup==="bottomless") m.bottomPanelEnabled=false;
      if (setup==="pads") {
        m.height_mm+=93;
        m.openBottomRearRail=true;
        m.combina={id:"g",name:"Шкаф",column:0,row:0,baseMode:"pads",base_mm:7,extension_mm:93};
      }
      const before=calculateShelfDrilling(m,p), gaps=calculateShelfGaps(m,t).workingGaps,
        geometry=moduleGeometry(m,p).shelves, modes=[...m.shelfHoleModes];
      assert.equal(shelfQty(p),10);
      assert.equal(removeShelfKeepingPositions(m,t,index),true);
      const after=calculateShelfDrilling(m,p);
      assert.equal(m.shelves_count,4);
      assert.equal(shelfQty(p),8);
      assert.deepEqual(m.shelfHoleModes,without(modes,index));
      assert.deepEqual(after.marksTop,without(before.marksTop,index));
      assert.deepEqual(xy(after.points),xy(before.points.filter(point=>point.kind==="guide"||point.shelfIndex!==index)));
      assert.deepEqual(moduleGeometry(m,p).shelves,without(geometry,index));
      const result=calculateShelfGaps(m,t);
      assert.equal(result.locks.at(-1),false);
      assert.ok(result.locks.slice(0,-1).every(Boolean));
      if(index<4) assert.equal(result.workingGaps[index],Math.round((gaps[index]+gaps[index+1]+t)*10)/10);
      const saved=readProjectDocument(createProjectDocument(p)).data;
      assert.deepEqual(calculateShelfDrilling(saved.modules[0],saved).marksTop,after.marksTop);
    });
  }
}

test("sequential removals do not move other shelves, removing the last keeps guide data and clears shelf state",()=>{
  const m=moduleFixture(),p=projectFor(m),t=p.materialThickness_mm;
  let marks=calculateShelfDrilling(m,p).marksTop;
  for (const index of [2,0,2,1,0]) {
    assert.equal(removeShelfKeepingPositions(m,t,index),true);
    marks=without(marks,index);
    assert.deepEqual(calculateShelfDrilling(m,p).marksTop,marks);
  }
  assert.equal(m.shelves_count,0);
  assert.deepEqual(m.shelfGaps_mm,[]);
  assert.deepEqual(m.shelfGapLocks,[]);
  assert.deepEqual(m.shelfHoleModes,[]);
  assert.equal(shelfQty(p),0);
  assert.equal(calculateShelfDrilling(m,p).points.length,3);
  assert.ok(calculateShelfDrilling(m,p).points.every(i=>i.kind==="guide"));
  const previous=structuredClone(m);
  assert.equal(removeShelfKeepingPositions(m,t,0),false);
  assert.deepEqual(m,previous);
});
