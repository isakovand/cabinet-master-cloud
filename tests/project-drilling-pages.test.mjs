import assert from "node:assert/strict";
import test from "node:test";
import { renderProjectDrillingPages } from "../src/exports/project-drilling-pages.js";
import { renderProjectPdfHtml } from "../src/exports/project-pdf-html.js";
import { calculateShelfDrilling } from "../src/domain/drilling.js";
import { moduleGeometry } from "../src/renderers/module-isometric.js";
import { renderDrillingAnnotations, drillingAxes } from "../src/renderers/drilling-annotations.js";
import { renderCombinaSvg } from "../src/renderers/combina-svg.js";
import { collectCombinas } from "../src/domain/combina.js";

const base = {type:"cabinet",width_mm:500,height_mm:900,depth_mm:580,qty:1,shelves_count:2,
  shelfGapLocks:[true,true,true],shelfGaps_mm:[180,300,354],shelfHoleModes:[1,3],
  shelfGuidesEnabled:true,shelfGuides:[{edge:"bottom",axisOffset_mm:74},{edge:"top",axisOffset_mm:240}],
  shelfGuideHoleOffsets_mm:[0,32,320],partitions_count:0,drawers:[]};
const meta = {id:"group",name:"Комбина <1>",column:0,row:0,base_mm:0};
const lower = {...base,id:"m2",combina:{...meta,row:1,base_mm:100,baseMode:"legs"},bottomModule:true};
const upper = {...base,id:"m1",height_mm:1000,shelves_count:1,shelfGaps_mm:[300,650],shelfGapLocks:[true,true],
  shelfGuidesEnabled:false,combina:meta};
const blank = {...base,id:"m3",combina:{...meta,column:1,row:0},shelves_count:0,shelfGuidesEnabled:false};
const voids = [{id:"empty",empty:true,width_mm:500,height_mm:1000,depth_mm:580,combina:{...meta,column:1,row:1}}];
const project = {projectName:"test",modules:[upper,lower,blank,{...base,id:"standalone"}],combinaVoids:voids,materialThickness_mm:16.5,backPanelEnabled:false,drawerSlideSystem:"grass"};

test("drilling sheet uses exact side panel marks, local top and lower edge without feet",()=>{
  const d=calculateShelfDrilling(lower,project);
  assert.deepEqual(drillingAxes(d).shelves.map(m=>m.size),d.marksTop);
  assert.deepEqual(drillingAxes(d).guides.map(m=>m.size),[660,74]);
  const markup=renderDrillingAnnotations(d,{x:0,y:100,width:160,height:180},.2);
  assert.match(markup,/data-drill-kind="guide" data-drill-from="bottom" data-drill-mm="74" data-drill-axis-top="826"/);
  assert.match(markup,/>Н 74 ↑</);
  assert.match(markup,new RegExp(`>↓ ${d.marksTop[0]}<`));
  assert.equal((markup.match(/data-drill-kind="guide"/g)||[]).length,2,"each axis is marked once");
  assert.equal((markup.match(/data-drill-kind="shelf"/g)||[]).length,2);
});

test("one combined sheet and a separate standalone sheet, pale cabinet/void/gap sizes, normal overview unchanged",()=>{
  const pages=renderProjectDrillingPages(project,{geometry:m=>moduleGeometry(m,project)});
  assert.equal((pages.match(/class="pdf-page pdf-combina-page pdf-drilling-page"/g)||[]).length,2);
  assert.match(pages,/Комбина &lt;1&gt;/);
  assert.match(pages,/data-opening-size="true"[^>]*fill="#a3a7aa"/);
  assert.match(pages,/data-cabinet-size="true"[^>]*fill="#a3a7aa"/);
  assert.match(pages,/data-shelf-gap="[^"]+"[^]*?fill="#a3a7aa"/);
  assert.match(pages,/>Н 74 ↑</);
  assert.match(pages,/без ножек/);
  assert.doesNotMatch(pages,/NaN|undefined/);
  const ordinary=renderCombinaSvg(collectCombinas(project.modules,voids)[0],{geometry:m=>moduleGeometry(m,project)});
  assert.doesNotMatch(ordinary,/data-drill-kind|data-opening-size/);
  assert.match(ordinary,/data-cabinet-size="true"[^>]*fill="#253236"/);
  assert.equal(renderProjectDrillingPages(project,{selected:false}),"");
  const details={items:[],summary:[],stripPlanning:{layouts:[]}};
  const html=renderProjectPdfHtml({project,details,settings:{drilling:true},drillingPages:pages});
  assert.ok(html.includes(pages));
  assert.doesNotMatch(renderProjectPdfHtml({project,details,settings:{drilling:false},drillingPages:pages}),/pdf-drilling-page/);
});
