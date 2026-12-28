import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultProject } from "../src/domain/project.js";
import { collectCombinas, modulesFromCombina, draftFromCombina } from "../src/domain/combina.js";
import { combinaModuleTranslation, renderCombinaIsometric } from "../src/renderers/combina-isometric.js";

const fixtureModule = (id, width_mm = 400, height_mm = 600, depth_mm = 580) => ({
  id, width_mm, height_mm, depth_mm, type: "cabinet", qty: 1, shelves_count: 1,
  partitions_count: 0, drawers: []
});
const baseProject = () => ({ ...createDefaultProject(), materialThickness_mm: 17 });

test("isometric translation joins each cabinet's front edge to its neighbour", () => {
  assert.deepEqual(combinaModuleTranslation(1200, {x: 0, y: 0, height: 600}), [0, -600]);
  assert.deepEqual(combinaModuleTranslation(1200, {x: 0, y: 600, height: 600}), [0, 0]);
  assert.deepEqual(combinaModuleTranslation(1200, {x: 400, y: 0, height: 600}), [400, -540]);
});

test("real combination reuses each module geometry; stacked and side-by-side seams remain independent", () => {
  const draft = draftFromCombina();
  const {modules} = modulesFromCombina(draft, {
    id:"g", thickness:17, makeModule: made => fixtureModule(`cab${made.length}`)
  });
  const group = collectCombinas(modules)[0];
  const svg = renderCombinaIsometric(group,{project:baseProject(),selectedId: modules[3].id,interactive:true});
  assert.match(svg,/^<svg class="combina-elevation combina-isometric"/);
  assert.match(svg,/data-combina-module="cab0"/);
  assert.equal((svg.match(/data-part="left"/g)||[]).length, modules.length);
  assert.equal((svg.match(/data-part="right"/g)||[]).length, modules.length);
  assert.equal((svg.match(/data-part="roof"/g)||[]).length, modules.length);
  assert.equal((svg.match(/data-part="bottom"/g)||[]).length, modules.length);
  assert.equal((svg.match(/data-combina-module=/g)||[]).length, modules.length);
  assert.equal((svg.match(/stroke="#16806f"/g)||[]).length,1);
  // Six ordinary module ground planes must not appear at the seams.
  assert.doesNotMatch(svg, /#e7efec|#e5e5e5/);
  assert.ok(svg.indexOf('data-combina-module="cab1"')<svg.indexOf('data-combina-module="cab0"'));
  assert.ok(svg.indexOf('data-combina-module="cab0"')<svg.indexOf('data-combina-module="cab2"'));
});

test("an empty cell contributes no geometry or selectable cabinet; appearance and overall bounds stay valid", () => {
  const module = fixtureModule("physical");
  const group = {
    name:"TV <space>", width:1200, height:1200, depth:580,
    columns: [
      {cells:[{ module, x:0,y:0,width:400,height:600 },{module:{...fixtureModule("voidOne"),empty:true},x:0,y:600,width:400,height:600}]},
      {cells:[{module:{...fixtureModule("voidTwo",800,1200),empty:true},x:400,y:0,width:800,height:1200}]}
    ]
  };
  const svg=renderCombinaIsometric(group,{project:{...baseProject(),moduleAppearance:{style:"matte",palette:"ivory"}},interactive:true});
  assert.doesNotMatch(svg,/voidOne|voidTwo/);
  assert.match(svg,/TV &lt;space&gt;/);
  assert.equal((svg.match(/data-part="left"/g)||[]).length,1);
  assert.equal((svg.match(/data-combina-module=/g)||[]).length,1);
  assert.match(svg,/<linearGradient/);
  const bounds=svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  assert.ok(bounds.every(Number.isFinite));
  assert.ok(bounds[0] + bounds[2] >= 1200 + .45*580);
});

test("uneven columns stand on one floor: module bodies offset by their own legs or pads", async () => {
  const {renderCombinaSvg}=await import("../src/renderers/combina-svg.js");
  const tall={...fixtureModule("legs",400,900),bottomModule:true,combina:{base_mm:100}};
  const short={...fixtureModule("pads",800,793),bottomModule:false,combina:{base_mm:7}};
  const cellA={module:tall,x:0,y:0,width:400,height:1000,bodyHeight:900,base_mm:100};
  const cellB={module:short,x:400,y:200,width:800,height:800,bodyHeight:793,base_mm:7};
  const group={name:"Uneven",width:1200,height:1000,depth:580,columns:[
    {x:0,width:400,height:1000,cells:[cellA]},
    {x:400,width:800,height:800,cells:[cellB]}
  ]};
  assert.deepEqual(combinaModuleTranslation(1000,cellA),[0,-100]);
  assert.deepEqual(combinaModuleTranslation(1000,cellB),[400,53]);
  const iso=renderCombinaIsometric(group,{project:baseProject()});
  assert.match(iso,/translate\(0 -100\)/);
  assert.match(iso,/translate\(400 53\)/);
  assert.equal((iso.match(/data-part="leg"/g)||[]).length,4);
  assert.equal((iso.match(/data-part="foot"/g)||[]).length,6);
  assert.match(iso,/fill="#303536"/);
  const front=renderCombinaSvg(group);
  assert.match(front,/data-column-height="1000"/);
  assert.match(front,/data-column-height="800"/);
  assert.equal((front.match(/data-part="leg"/g)||[]).length,2);
  assert.equal((front.match(/data-part="foot"/g)||[]).length,3);
  for(const [,y,h] of front.matchAll(/<rect x="[^"]+" y="([^"]+)" width="[^"]+" height="([^"]+)" data-part="(?:foot|leg)"/g)){
    assert.ok(Math.abs(+y + +h - 700/1200*1000)<.11,"base touches nominal floor");
  }
  for(const [,y] of front.matchAll(/data-part="leg" data-floor-y="([^"]+)"/g))assert.ok(Math.abs(+y-700/1200*1000)<.11,"leg touches nominal floor");
  assert.equal((front.match(/data-leg-piece="thread"/g)||[]).length,2);
  assert.equal((iso.match(/data-leg-piece="thread"/g)||[]).length,4);
  assert.match(front,/>800 × 793<\/text>/);
});

test("visual cover trim extends the external outline, including stepped top and raised side", async () => {
  const {renderCombinaSvg,combinaTrimGeometry}=await import("../src/renderers/combina-svg.js");
  const group={width:1200,height:1000,depth:580,columns:[
    {x:0,width:400,height:800,cells:[{module:fixtureModule("a",400,800),x:0,y:200,width:400,height:800}]},
    {x:400,width:800,height:1000,cells:[{module:fixtureModule("b",800,1000),x:400,y:0,width:800,height:1000}]}
  ],trim:{enabled:true,mode:"straight"}};
  const straight=combinaTrimGeometry(group);
  assert.deepEqual([straight.width,straight.height],[1260,1030]);
  assert.deepEqual(straight.entries.map(({kind,x,y,w,h})=>[kind,x,y,w,h]),[
    ["left",-30,-30,30,1030],["right",1200,-30,30,1030],["top",0,-30,1200,30]
  ]);
  group.trim={enabled:true,mode:"stepped",side_mm:40,top_mm:20};
  const stepped=combinaTrimGeometry(group);
  assert.deepEqual([stepped.width,stepped.height],[1280,1020]);
  assert.deepEqual(stepped.entries.map(({kind,x,y,w,h})=>[kind,x,y,w,h]),[
    ["left",-40,180,40,820],["right",1200,-20,40,1020],["riser",360,-20,40,200],
    ["top",0,180,400,20],["top",400,-20,800,20]
  ]);
  const front=renderCombinaSvg(group,{interactive:true});
  assert.match(front,/data-trim="riser"/);
  assert.match(front,/С планками: 1280 × 1020 мм/);
  assert.equal((front.match(/data-combina-module=/g)||[]).length,2);
  assert.doesNotMatch(renderCombinaSvg(group,{compact:true,selectedId:"a"}),/data-trim=/);
  const iso=renderCombinaIsometric(group,{project:baseProject(),interactive:true});
  assert.match(iso,/data-trim="riser"/);
  assert.match(iso,/с планками 1280 × 1020 мм/);
  assert.equal((iso.match(/data-part="left"/g)||[]).length,2);
  assert.equal((iso.match(/data-combina-module=/g)||[]).length,2);
  const bounds=iso.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
  assert.ok(bounds[0] < -40,"outside trim is included in the isometric viewport");
  delete group.trim;
  assert.doesNotMatch(renderCombinaIsometric(group,{project:baseProject()}),/data-trim=/);
});

test("bottom opening can display legs without manufacturing a cabinet, and three bases coexist",async()=>{
  const {renderCombinaSvg}=await import("../src/renderers/combina-svg.js");
  const draft={name:"Mix",width:1200,height:1000,depth:580,bottomUp:true,columns:[
    {width:400,rows:[400,600],emptyRows:[true,false],baseMode:"legs"},
    {width:400,rows:[1000],baseMode:"pads"},
    {width:400,rows:[1000],baseMode:"body"}
  ]};
  const {modules,voids}=modulesFromCombina(draft,{id:"g",thickness:17,makeModule:made=>fixtureModule("m"+made.length)});
  assert.equal(modules.length,3);assert.equal(voids.length,1);
  const group=collectCombinas(modules,voids)[0];
  assert.equal(group.height,1000);
  assert.equal(group.columns[0].cells.at(-1).base_mm,100);
  const front=renderCombinaSvg(group);
  const iso=renderCombinaIsometric(group,{project:baseProject()});
  assert.equal((front.match(/data-part="leg"/g)||[]).length,2);
  assert.equal((front.match(/data-part="foot"/g)||[]).length,2);
  assert.equal((iso.match(/data-part="leg"/g)||[]).length,4);
  assert.equal((iso.match(/data-part="foot"/g)||[]).length,4);
  assert.equal((iso.match(/data-part="left"/g)||[]).length,3);
});

test("full combination front and 3D previews show shelf gaps and facade contours, but locator stays clean", async () => {
  const {renderCombinaSvg}=await import("../src/renderers/combina-svg.js");
  const {moduleGeometry}=await import("../src/renderers/module-isometric.js");
  const project=baseProject();
  const module={...fixtureModule("a",400,600),facadeScheme:{top:4,bottom:0,left:0,right:0,rows:[{height:250,locked:true,gap:3,guide:false},{height:300,locked:true,gap:3,guide:false}]}};
  const group={width:400,height:600,depth:580,columns:[{x:0,width:400,height:600,cells:[{module,x:0,y:0,width:400,height:600}]}]};
  for(const svg of [renderCombinaSvg(group,{thickness:17,geometry:m=>moduleGeometry(m,project)}),renderCombinaIsometric(group,{project})]){
    assert.deepEqual([...svg.matchAll(/data-shelf-gap="([^"]+)"/g)].map(x=>+x[1]),[274.5,274.5]);
    assert.equal([...svg.matchAll(/data-facade-outline=/g)].length,2);
    assert.match(svg,/data-shelf-gap="274.5"[\s\S]*?<text[^>]*font-weight="400" fill="#777c80"/);
    assert.match(svg,/data-cabinet-size="true"[^>]*font-weight="700"[^>]*>400 × 600<\/text>/);
  }
  assert.doesNotMatch(renderCombinaSvg(group,{compact:true,geometry:m=>moduleGeometry(m,project)}),/data-(?:facade-outline|shelf-gap)=/);
});
