import assert from "node:assert/strict";
import test from "node:test";
import { buildCombinaLocationCommands, buildLabelPdfPages, buildLabelCanvasModel } from "../src/renderers/labels.js";
import { renderProjectModulePdfPage } from "../src/exports/project-pdf-html.js";

const cabinet = {id:"m1",type:"cabinet",width_mm:500,height_mm:900,depth_mm:580,qty:1,shelves_count:1,partitions_count:0};
const combination = {width:1000,height:1500,columns:[
  {cells:[
    {x:0,y:0,width:500,height:900,module:cabinet},
    {x:0,y:900,width:500,height:600,module:{id:"empty-1",empty:true}}
  ]},
  {cells:[
    {x:500,y:0,width:500,height:600,module:{id:"m2"}},
    {x:500,y:600,width:500,height:900,module:{id:"m3"}}
  ]}
]};
const settings = {format:"100x100",companyName:"Компания",companyDescription:"Столярная мастерская",projectName:"Шкаф для ТВ"};
const options = {materialThicknessMm:17, getWorkingShelfGaps:()=>[420,430]};

test("100×100 combined label displays module geometry and black-highlighted location without drawing the void",()=>{
  const location = buildCombinaLocationCommands(combination, cabinet.id, {x:54,y:38,width:40,height:40});
  assert.equal(location.filter(c=>c.type==="fill").length,1);
  assert.equal(location.filter(c=>c.type==="stroke").length,3, "each physical cabinet has one outline");
  assert.equal(location[0].color,"#171717");
  for(const cmd of location) {
    assert.ok(cmd.x>=54&&cmd.y>=38&&cmd.x+cmd.width<=94&&cmd.y+cmd.height<=78);
  }
  const [page] = buildLabelPdfPages([cabinet],settings,{...options,getCombinaLocation:()=>combination});
  assert.equal(page.combinaLocation,combination);
  const model = buildLabelCanvasModel(page);
  assert.deepEqual([model.widthMm,model.heightMm],[100,100]);
  assert.ok(model.commands.some(c=>c.type==="board"&&c.x<46));
  assert.ok(model.commands.some(c=>c.type==="fill"&&c.color==="#171717"&&c.x>54));
  assert.deepEqual(model.commands.filter(c=>c.type==="text").map(c=>c.value),
    ["Компания","Столярная мастерская","Шкаф для ТВ","m1","900*500*580"]);
});

test("standalone and 50×30 label command models are unchanged and malformed/foreign layouts are ignored",()=>{
  const [standalone] = buildLabelPdfPages([cabinet],settings,options);
  const [absent] = buildLabelPdfPages([cabinet],settings,{...options,getCombinaLocation:()=>undefined});
  assert.deepEqual(absent,standalone);
  assert.deepEqual(buildLabelCanvasModel(absent),buildLabelCanvasModel(standalone));
  assert.deepEqual(buildLabelCanvasModel({...standalone,combinaLocation:{...combination,columns:[]}}),buildLabelCanvasModel(standalone));
  const smallSettings={...settings,format:"50x30"};
  const [small] = buildLabelPdfPages([cabinet],smallSettings,options);
  const [smallCombination]=buildLabelPdfPages([cabinet],smallSettings,{...options,getCombinaLocation:()=>combination});
  assert.deepEqual(smallCombination,small);
  assert.deepEqual(buildLabelCanvasModel({...smallCombination,combinaLocation:combination}),buildLabelCanvasModel(small));
});

test("project module PDF co-locates the mini plan with the volume and drilling figures only when supplied",()=>{
  const moduleSvg='<svg class="module-iso"></svg>';
  const locationSvg='<svg class="combina-mini" aria-label="Комбина"></svg>';
  const sideSvg='<svg class="shelf-diagram"></svg>';
  const page = renderProjectModulePdfPage({module:cabinet,moduleSvg,locationSvg,sideSvg});
  assert.match(page,/pdf-module-location-pair/);
  assert.ok(page.includes(moduleSvg)&&page.includes(locationSvg)&&page.includes(sideSvg));
  assert.match(page,/В комбине/);
  assert.match(page,/Присадка боковины/);
  assert.match(page,/pdf-module-location svg\{height:auto;max-height:65mm/);
  const without = renderProjectModulePdfPage({module:cabinet,moduleSvg,sideSvg});
  assert.equal(without,renderProjectModulePdfPage({module:cabinet,moduleSvg,sideSvg,locationSvg:""}));
  assert.doesNotMatch(without,/pdf-module-location|В комбине/);
  const shelfFree = renderProjectModulePdfPage({module:cabinet,moduleSvg,locationSvg});
  assert.match(shelfFree,/pdf-module-figures-single/);
  assert.ok(shelfFree.includes(locationSvg));
});
