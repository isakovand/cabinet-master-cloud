import assert from "node:assert/strict";
import test from "node:test";
import { collectCombinas, renameCombina, draftFromCombina, modulesFromCombina, sanitizeCombinaMeta, splitDimension, resizeDimension, validateCombina } from "../src/domain/combina.js";
import { renderCombinaSvg } from "../src/renderers/combina-svg.js";
import { renderCombinaEditorFields } from "../src/ui/features/combina-editor.js";
import { calculateBaseDetails } from "../src/domain/details.js";
import { createProjectDocument, readProjectDocument } from "../src/data/project-document.js";
import { calculateShelfDrilling } from "../src/domain/drilling.js";
import { moduleGeometry } from "../src/renderers/module-isometric.js";
const T=20;
const draft={name:"Комбина <1>",width:1600,height:2800,depth:580,
  columns:[{width:400,rows:[1400,1400]},{width:800,rows:[1000,1800]},{width:400,rows:[1500,1300]}]};
const options={id:"combina:test",thickness:T,makeModule:(made)=>({id:"m"+(made.length+1),type:"cabinet",shelves_count:0,partitions_count:0,drawers:[]})};

test("three columns and individually positioned cabinet divisions fill the overall frame",()=>{
  assert.deepEqual(validateCombina(draft,T),[]);
  const {modules}=modulesFromCombina(draft,options);
  assert.equal(modules.length,6);
  assert.deepEqual(modules.map(m=>[m.width_mm,m.height_mm,m.depth_mm,m.qty]),[[400,1400,580,1],[400,1400,580,1],[800,1000,580,1],[800,1800,580,1],[400,1500,580,1],[400,1300,580,1]]);
  const group=collectCombinas(modules)[0];
  assert.deepEqual([group.width,group.height,group.depth],[1600,2800,580]);
  assert.deepEqual(group.columns.map(col=>col.cells.map(c=>[c.x,c.y])),[[[0,0],[0,1400]],[[400,0],[400,1000]],[[1200,0],[1200,1500]]]);
  assert.deepEqual(draftFromCombina(group),draft);
});

test("all cells are real independent physical cabinets: doubled seams, no artificial grouping shell",()=>{
  const {modules}=modulesFromCombina(draft,options);
  modules[0].shelves_count=1;
  modules[3].drawers=[{type:"low",depth_mm:550,qty:2}];
  const project={materialThickness_mm:T,backPanelEnabled:false,drawerSlideSystem:"grass",modules};
  const items=calculateBaseDetails(project).items;
  assert.equal(items.filter(x=>["Левая боковина","Правая боковина"].includes(x.partName)).reduce((a,x)=>a+x.qty,0),12);
  assert.equal(items.filter(x=>x.partName==="Дно"||x.partName==="Крыша").reduce((a,x)=>a+x.qty,0),12);
  assert.equal(items.filter(x=>x.moduleId==="m1"&&x.partName==="Полка").length,1);
  assert.ok(calculateShelfDrilling(modules[0],project).points.length>0);
  const group=collectCombinas(modules)[0];
  const full=renderCombinaSvg(group,{thickness:T,geometry:m=>moduleGeometry(m,project,null),interactive:true});
  assert.equal((full.match(/data-combina-module=/g)||[]).length,6);
  assert.match(full,/>1600 мм</);
  assert.match(full,/>2800 мм</);
  assert.match(full,/Комбина &lt;1&gt;/);
  const mini=renderCombinaSvg(group,{selectedId:"m4",compact:true});
  assert.match(mini,/class="combina-mini"/);
  assert.equal((mini.match(/#16806f/g)||[]).length,1);
});

test("geometry edits preserve existing module identities and their independent drill/drawer settings",()=>{
  const {modules}=modulesFromCombina(draft,options);
  modules[3].shelfGuidesEnabled=true; modules[3].shelfGuides=[{axisOffset_mm:70,edge:"bottom"}];
  modules[3].drawers=[{depth_mm:500,type:"low",qty:1}];
  const edit=structuredClone(draft); edit.columns[1].rows=[900,1900]; edit.columns[0].rows=[2800];
  const result=modulesFromCombina(edit,{...options,previous:modules});
  assert.deepEqual(result.removed.map(m=>m.id),["m2"]);
  const retained=result.modules.find(m=>m.id==="m4");
  assert.equal(retained.height_mm,1900);
  assert.deepEqual(retained.shelfGuides,modules[3].shelfGuides);
  assert.deepEqual(retained.drawers,modules[3].drawers);
  assert.equal(modules[3].height_mm,1800);
  const roundtrip=readProjectDocument(createProjectDocument({modules:result.modules})).data.modules;
  assert.equal(collectCombinas(roundtrip)[0].modules.length,5);
  assert.deepEqual(sanitizeCombinaMeta(retained.combina),retained.combina);
});

test("invalid splits are rejected rather than silently changing dimensions",()=>{
  const bad=structuredClone(draft); bad.columns[1].rows=[1000,1600];
  assert.ok(validateCombina(bad,T).length);
  assert.throws(()=>modulesFromCombina(bad,options));
  const tooThin=structuredClone(draft); tooThin.columns[1].rows=[2780,20];assert.ok(validateCombina(tooThin,T).length);
  const widths=splitDimension(1600,3);assert.equal(widths.reduce((s,w)=>s+Math.round(w*10),0),16000);
  assert.deepEqual(resizeDimension([400,800,400],2000),[500,1000,500]);
  const html=renderCombinaEditorFields(draft);
  assert.equal((html.match(/data-combo-height=/g)||[]).length,6);
  assert.match(html,/data-combo-action="add-column"/);
  assert.match(html,/Комбина &lt;1&gt;/);
});

test("a TV niche is a real void, never a cabinet or panel in production",()=>{
  const tv=structuredClone(draft);
  tv.columns[1].rows=[400,1800,600];tv.columns[1].emptyRows=[false,true,false];
  const result=modulesFromCombina(tv,options);
  assert.equal(result.modules.length,6);
  assert.equal(result.voids.length,1);
  assert.ok(result.modules.every(m=>!m.empty));
  const group=collectCombinas(result.modules,result.voids)[0];
  assert.deepEqual([group.width,group.height],[1600,2800]);
  const hole=group.columns[1].cells[1];
  assert.equal(hole.module.empty,true);assert.deepEqual([hole.x,hole.y,hole.width,hole.height],[400,400,800,1800]);
  assert.equal(group.columns[1].cells[2].y,2200);
  assert.deepEqual(draftFromCombina(group).columns[1].emptyRows,[false,true,false]);
  const project={materialThickness_mm:T,backPanelEnabled:false,modules:result.modules,combinaVoids:result.voids};
  const items=calculateBaseDetails(project).items;
  assert.equal(items.filter(x=>["Левая боковина","Правая боковина"].includes(x.partName)).reduce((n,x)=>n+x.qty,0),12);
  assert.ok(items.every(x=>!x.moduleId.startsWith("void:")));
  const svg=renderCombinaSvg(group,{thickness:T,interactive:true});
  assert.match(svg,/>Проём</);
  assert.doesNotMatch(svg,/data-combina-module="void:/);
  assert.equal((svg.match(/data-combina-module=/g)||[]).length,6);
  const roundtrip=readProjectDocument(createProjectDocument(project)).data;
  assert.equal(collectCombinas(roundtrip.modules,roundtrip.combinaVoids)[0].columns[1].cells[1].module.empty,true);
});

test("conversion from cabinet to void is reported as removal for confirmation",()=>{
  const old=modulesFromCombina(draft,options).modules;
  const edit=structuredClone(draft);edit.columns[1].emptyRows=[false,true];
  const result=modulesFromCombina(edit,{...options,previous:old});
  assert.deepEqual(result.removed.map(m=>m.id),["m4"]);
  assert.equal(result.modules.length,5);
  assert.equal(result.voids.length,1);
  assert.equal(collectCombinas(result.modules,result.voids)[0].height,2800);
});

test("new bottom-up layout measures from the floor, with 100 mm legs or 7 mm pads",()=>{
  const input=structuredClone(draft);
  input.bottomUp=true; input.baseMode="legs"; input.differentHeights=true;
  input.columns[1].rows=[1300,1200];
  const a=modulesFromCombina(input,options);
  const group=collectCombinas(a.modules,a.voids)[0];
  assert.equal(group.height,2800);assert.equal(group.columns[1].height,2500);
  for(const col of group.columns){
    const last=col.cells.at(-1);
    assert.equal(last.y+last.height,2800);
    assert.equal(last.base_mm,100); assert.equal(last.module.bottomModule,true);
    assert.equal(last.module.height_mm,last.height-100);
  }
  assert.equal(group.columns[1].cells[0].y,300);
  const pads=structuredClone(input);pads.baseMode="pads";
  const b=modulesFromCombina(pads,options);
  const g=collectCombinas(b.modules)[0];
  for(let i=0;i<g.columns.length;i++){
    const aBottom=group.columns[i].cells.at(-1), bBottom=g.columns[i].cells.at(-1);
    assert.equal(aBottom.height,bBottom.height);
    assert.equal(bBottom.module.height_mm-aBottom.module.height_mm,93);
    assert.equal(bBottom.base_mm,7);assert.equal(bBottom.module.bottomModule,false);
  }
  assert.equal(draftFromCombina(g,{bottomUp:true}).baseMode,"pads7");
  assert.deepEqual(draftFromCombina(g,{bottomUp:true}).columns[1].rows,[1293,1200]);
});

test("height changes resize only the uppermost cabinet and retain known bottom module settings",async()=>{
  const {setCombinaColumnHeight}=await import("../src/domain/combina.js");
  const input={...structuredClone(draft),bottomUp:true,baseMode:"legs",differentHeights:true};
  const {modules}=modulesFromCombina(input,options);
  const group=collectCombinas(modules)[0];
  const bottom=group.columns[1].cells.at(-1).module;
  bottom.drawers=[{id:"drawer1",type:"low",qty:1,depth_mm:500}];
  const edited=draftFromCombina(group,{bottomUp:true});
  setCombinaColumnHeight(edited.columns[1],3100);
  assert.equal(edited.columns[1].rows[0],900);
  assert.equal(edited.columns[1].rows[1],2200);
  const compact=group.columns.flatMap((col,i)=>col.cells.map((cell,j)=>({...cell.module,combina:{...cell.module.combina,column:i,row:col.cells.length-1-j}})));
  const result=modulesFromCombina(edited,{...options,previous:compact});
  const newer=collectCombinas(result.modules)[0];
  assert.equal(newer.height,3200);
  assert.equal(newer.columns[1].cells.at(-1).module.id,bottom.id);
  assert.deepEqual(newer.columns[1].cells.at(-1).module.drawers,bottom.drawers);
  for(const col of newer.columns)assert.equal(col.cells.at(-1).y+col.cells.at(-1).height,3200);
});

test("closing strips change only decorative envelope, never the production parts",async()=>{
  const {combinaOuterDimensions}=await import("../src/domain/combina.js");
  const base={...structuredClone(draft),bottomUp:true,baseMode:"legs",differentHeights:false};
  const trim={...base,trim:{enabled:true,side_mm:30,top_mm:30,mode:"straight"}};
  const a=modulesFromCombina(base,options), b=modulesFromCombina(trim,options);
  const production=modules=>calculateBaseDetails({materialThickness_mm:T,backPanelEnabled:false,modules}).items;
  assert.deepEqual(production(a.modules),production(b.modules));
  const g=collectCombinas(b.modules)[0];
  assert.deepEqual(combinaOuterDimensions(g),{width:1660,height:2830,depth:580});
  assert.deepEqual(draftFromCombina(g,{bottomUp:true}).trim,trim.trim);
  assert.match(renderCombinaEditorFields(trim),/Закрывные детали/);
  assert.match(renderCombinaEditorFields(trim),/\+ Проём/);
});

test("individual columns retain their bases, floor and physical cut dimensions",()=>{
  const input={...structuredClone(draft),bottomUp:true,baseMode:"legs"};
  input.columns[0].baseMode="legs";input.columns[1].baseMode="pads";input.columns[2].baseMode="body";
  const result=modulesFromCombina(input,options);
  const g=collectCombinas(result.modules)[0];
  assert.deepEqual(g.columns.map(c=>c.baseMode),["legs","pads7","body"]);
  assert.deepEqual(g.columns.map(c=>c.cells.at(-1).module.height_mm),[1300,993,1500]);
  assert.deepEqual(g.columns.map(c=>c.cells.at(-1).y+c.cells.at(-1).height),[2800,2800,2800]);
  assert.deepEqual(draftFromCombina(g,{bottomUp:true}).columns.map(c=>c.baseMode),["legs","pads7","body"]);
  const html=renderCombinaEditorFields(input);
  assert.equal((html.match(/data-combo-base=/g)||[]).length,3);
  assert.equal((html.match(/class="combina-slot-remove"/g)||[]).length,6);
  assert.equal((html.match(/>\+ Проём</g)||[]).length,3);
  const single={...input,width:400,columns:[input.columns[0]]};
  assert.equal(collectCombinas(modulesFromCombina(single,options).modules)[0].columns.length,1);
});
test("old 7 mm pads remain unchanged until user chooses new open-bottom mode",()=>{
  const input={...structuredClone(draft),bottomUp:true,baseMode:"pads7"};
  const result=modulesFromCombina(input,options);
  for(const m of result.modules) if(m.combina.base_mm===7)m.combina.baseMode="pads";
  const group=collectCombinas(result.modules)[0];
  assert.equal(group.height,2800);
  const edit=draftFromCombina(group,{bottomUp:true});
  assert.equal(edit.columns[0].baseMode,"pads7");
  assert.equal(sanitizeCombinaMeta({id:"old",name:"old",column:0,row:0,baseMode:"pads",base_mm:7}).baseMode,"pads7");
});
test("deleting an individual lower card retains the selected surviving cabinet ID",()=>{
  const input={...structuredClone(draft),bottomUp:true,baseMode:"legs"};
  const before=modulesFromCombina(input,options);
  const g=collectCombinas(before.modules)[0],edit=draftFromCombina(g,{bottomUp:true});
  const keep=edit.columns[0].rowIds[1],remove=edit.columns[0].rowIds[0];
  edit.columns[0].rows=[2700];edit.columns[0].rowIds=[keep];
  const after=modulesFromCombina(edit,{...options,previous:before.modules});
  assert.equal(after.modules[0].id,keep);
  assert.deepEqual(after.removed.map(m=>m.id),[remove]);
});

test("body height is independent of feet; 2800 body plus 100 legs is 2900 total",async()=>{
  const {combinaDraftOuterHeight}=await import("../src/domain/combina.js");
  const d={name:"One",width:800,height:2800,depth:580,bottomUp:true,heightModel:"body",columns:[{width:800,rows:[2800],baseMode:"legs"}]};
  let result=modulesFromCombina(d,options);assert.equal(result.modules[0].height_mm,2800);assert.equal(collectCombinas(result.modules)[0].height,2900);assert.equal(combinaDraftOuterHeight(d),2900);
  d.columns[0].baseMode="body";result=modulesFromCombina(d,options);assert.equal(result.modules[0].height_mm,2800);assert.equal(collectCombinas(result.modules)[0].height,2800);
  d.columns[0].baseMode="pads";result=modulesFromCombina(d,options);assert.equal(result.modules[0].height_mm,2893);assert.equal(result.modules[0].combina.extension_mm,93);assert.equal(collectCombinas(result.modules)[0].height,2900);
  const edit=draftFromCombina(collectCombinas(result.modules)[0],{bottomUp:true});assert.equal(edit.columns[0].rows[0],2800);assert.equal(edit.columns[0].baseMode,"pads");
  assert.match(renderCombinaEditorFields(d),/Общая высота от пола: <span data-combo-overall-height>2900/);
});

test("pad cabinet adds 93 mm sides, omits bottom, keeps back and adds one rear brace 100 mm",async()=>{
  const {renderModuleIsometric}=await import("../src/renderers/module-isometric.js");
  const {renderModuleSvg}=await import("../src/renderers/module-svg.js");
  const d={name:"Pads",width:800,height:2800,depth:580,heightModel:"body",bottomUp:true,columns:[{width:800,rows:[2800],baseMode:"pads"}]};
  const result=modulesFromCombina(d,options),m=result.modules[0];
  m.shelves_count=2;m.partitions_count=1;
  const p={materialThickness_mm:20,backPanelThickness_mm:5,backPanelInset_mm:2,backPanelEnabled:true,drawerSlideSystem:"grass",modules:result.modules};
  const parts=calculateBaseDetails(p).items;
  assert.equal(parts.filter(i=>i.partName==="Дно").length,0);
  assert.deepEqual(parts.filter(i=>i.partName==="Планка нижняя задняя").map(i=>[i.width_mm,i.height_mm,i.qty]),[[760,100,1]]);
  assert.equal(parts.find(i=>i.partName==="Левая боковина").height_mm,2893);
  assert.ok(parts.some(i=>i.partName==="Задняя стенка"));
  assert.equal(parts.find(i=>i.partName==="Внутренняя перегородка").height_mm,2760);
  assert.equal(moduleGeometry(m,p).bottom,undefined);
  const iso=renderModuleIsometric(m,p);assert.match(iso,/data-part="rear-base-rail"/);assert.doesNotMatch(iso,/data-part="bottom"/);
  assert.match(renderModuleSvg(m,{materialThicknessMm:20}),/data-part="rear-base-rail"/);
  const group=collectCombinas(result.modules)[0];
  assert.match(renderCombinaSvg(group),/data-part="rear-base-rail"/);
  const edit=draftFromCombina(group,{bottomUp:true});edit.columns[0].baseMode="legs";
  const changed=modulesFromCombina(edit,{...options,previous:result.modules});
  assert.equal(changed.modules[0].height_mm,2800);
  const after=calculateBaseDetails({...p,modules:changed.modules}).items;
  assert.ok(after.some(i=>i.partName==="Дно"));assert.ok(!after.some(i=>i.partName==="Планка нижняя задняя"));
});

test("v64 pad correction preserves overall height and updates only side extension by four mm",async()=>{
 const {correctPadModule}=await import("../src/domain/cabinet-base.js");
 const old={id:"old",type:"cabinet",width_mm:800,height_mm:2897,depth_mm:580,combina:{id:"g",column:0,row:0,baseMode:"pads",base_mm:3,extension_mm:97},openBottomRearRail:true};
 const m=correctPadModule(old);
 assert.equal(m.height_mm,2893);assert.equal(m.combina.base_mm,7);assert.equal(m.combina.extension_mm,93);
 assert.deepEqual(correctPadModule(m),m);
 assert.equal(collectCombinas([old])[0].height,2900);
 const edit=draftFromCombina(collectCombinas([old])[0],{bottomUp:true});assert.equal(edit.columns[0].rows[0],2800);assert.equal(edit.columns[0].baseMode,"pads");
});

test("individual depth overrides follow their row and common depth changes only inherited cabinets",()=>{
  const d=structuredClone(draft);
  d.columns[0].rowDepths=[100,null];
  d.columns[1].rowDepths=[null,200];
  const {modules}=modulesFromCombina(d,options);
  assert.deepEqual(modules.map(m=>m.depth_mm),[100,580,580,200,580,580]);
  const group=collectCombinas(modules)[0];
  assert.equal(group.depth,580);
  assert.equal(group.defaultDepth,580);
  assert.equal(sanitizeCombinaMeta(modules[0].combina).defaultDepth_mm,580);
  const edited=draftFromCombina(group,{bottomUp:true});
  assert.deepEqual(edited.columns[0].rowDepths,[null,100]);
  assert.deepEqual(edited.columns[1].rowDepths,[200,null]);
  edited.depth=620;
  const next=modulesFromCombina(edited,{...options,previous:modules}).modules;
  assert.equal(next.find(m=>m.id===modules[0].id).depth_mm,100);
  assert.equal(next.find(m=>m.id===modules[1].id).depth_mm,620);
  assert.equal(next.find(m=>m.id===modules[3].id).depth_mm,200);
  assert.match(renderCombinaEditorFields(edited),/data-combo-depth="0:1"/);
  assert.match(renderCombinaSvg(collectCombinas(next)[0]),/400 × 1400 × 100/);
  edited.columns[0].rowDepths[1]=-100;
  assert.ok(validateCombina(edited,T).some(s=>s.includes("глубина")));
});

test("fixed widths and fractions distribute the remaining cabinet width exactly",async()=>{
  const {distributeCombinaWidths,setCombinaInputWidth,combinaWidthWeight}=await import("../src/domain/combina.js");
  const d={...structuredClone(draft),width:1000,columns:[{width:350,widthLocked:true,rows:[2800]},{width:650,rows:[2800]}]};
  distributeCombinaWidths(d);assert.deepEqual(d.columns.map(c=>c.width),[350,650]);
  setCombinaInputWidth(d,1200);assert.deepEqual(d.columns.map(c=>c.width),[350,850]);
  const ratio={...structuredClone(draft),width:2000};
  ratio.columns.forEach((c,i)=>c.widthShare=["1/4","1/2","1/4"][i]);
  distributeCombinaWidths(ratio);assert.deepEqual(ratio.columns.map(c=>c.width),[500,1000,500]);
  ratio.columns[0].widthLocked=true;
  setCombinaInputWidth(ratio,2300);assert.deepEqual(ratio.columns.map(c=>c.width),[500,1200,600]);
  assert.equal(combinaWidthWeight("25%"),.25);assert.equal(combinaWidthWeight("1/0"),NaN);
  const result=modulesFromCombina(ratio,options);
  const edit=draftFromCombina(collectCombinas(result.modules)[0],{bottomUp:true});
  assert.equal(edit.columns[0].widthLocked,true);assert.equal(edit.columns[1].widthShare,"1/2");
  assert.deepEqual(edit.columns.map(c=>c.width),[500,1200,600]);
  ratio.columns[0].width=2400;distributeCombinaWidths(ratio);assert.ok(validateCombina(ratio,T).length);
});

test("opening measurements subtract decorative trim and floor base only once",async()=>{
  const {combinaInputDimensions,setCombinaInputWidth,setCombinaInputHeight,combinaOuterDimensions}=await import("../src/domain/combina.js");
  const d={...draftFromCombina(null,{bottomUp:true}),dimensionMode:"opening",width:1000,height:2800,columns:[{width:350,widthLocked:true,rows:[2800],baseMode:"legs"},{width:650,widthLocked:false,rows:[2800],baseMode:"body"}],trim:{enabled:true,side_mm:30,top_mm:30,mode:"straight"}};
  setCombinaInputWidth(d,1000);setCombinaInputHeight(d,2800);
  assert.deepEqual(d.columns.map(c=>c.width),[350,590]);
  assert.deepEqual(d.columns.map(c=>c.rows[0]),[2670,2670]);
  assert.deepEqual(combinaInputDimensions(d),{width:1000,height:2800,depth:580});
  const {modules}=modulesFromCombina(d,options);
  const group=collectCombinas(modules)[0];
  assert.deepEqual(combinaOuterDimensions(group),{width:1000,height:2800,depth:580});
  const edit=draftFromCombina(group,{bottomUp:true});
  assert.equal(edit.dimensionMode,"opening");assert.deepEqual(combinaInputDimensions(edit),combinaInputDimensions(d));
  edit.dimensionMode="cabinet";
  assert.equal(combinaInputDimensions(edit).width,940);assert.equal(combinaInputDimensions(edit).height,2670);
  assert.match(renderCombinaEditorFields(edit,1,0,false),/data-combo-select-column="1" aria-pressed="true"/);
  assert.match(renderCombinaEditorFields(edit,1,0,false),/combina-column is-selected" data-combo-col="1"/);
});

test("construction settings in combination inspector apply only to selected row and persist",async()=>{
  const {setCombinaRowOption,combinaRowPreviewOptions}=await import("../src/domain/combina.js");
  const {previewDraft}=await import("../src/ui/features/combina-editor.js");
  const input=draftFromCombina(null,{bottomUp:true});
  input.columns[0].baseMode="body";
  setCombinaRowOption(input.columns[0],0,"backPanelEnabled",false);
  setCombinaRowOption(input.columns[0],0,"bottomPanelEnabled",false);
  setCombinaRowOption(input.columns[0],0,"rearRailCount",2);
  assert.equal(combinaRowPreviewOptions(input,input.columns[0],0).bottomPanelEnabled,false);
  const html=renderCombinaEditorFields(input,0,0);
  assert.match(html,/data-combo-back="0:0"/);assert.match(html,/data-combo-rails="0:0"/);
  const preview=previewDraft(input,T,0,0);
  assert.match(preview,/data-part="rear-base-rail"/);assert.match(preview,/data-part="rear-top-rail"/);
  const {modules}=modulesFromCombina(input,options);
  const first=modules[0];assert.equal(first.backPanelEnabled,false);assert.equal(first.bottomPanelEnabled,false);assert.equal(first.rearRailCount,2);
  assert.equal(modules[1].rearRailCount,undefined);
  const group=collectCombinas(modules)[0], edit=draftFromCombina(group,{bottomUp:true});
  assert.equal(edit.columns[0].rowOptions[0].rearRailCount,2);
  const parts=calculateBaseDetails({materialThickness_mm:T,backPanelEnabled:true,modules}).items.filter(i=>i.moduleId===first.id);
  assert.equal(parts.filter(p=>p.partName==="Дно"||p.partName==="Задняя стенка").length,0);
  assert.equal(parts.filter(p=>p.partName.includes("задняя")).length,2);
  setCombinaRowOption(edit.columns[0],0,"backPanelEnabled",null);
  setCombinaRowOption(edit.columns[0],0,"rearRailCount",0);
  const result=modulesFromCombina(edit,{...options,previous:modules}).modules;
  const updated=result.find(m=>m.id===first.id);
  assert.equal(updated.backPanelEnabled,undefined);assert.equal(updated.rearRailCount,0);
  assert.equal(updated.bottomPanelEnabled,false);
});

test("selected inspector includes a live complete layout locator, including openings",async()=>{
  const {previewDraft}=await import("../src/ui/features/combina-editor.js");
  const d=draftFromCombina(null,{bottomUp:true});
  const html=renderCombinaEditorFields(d,1,0);
  assert.equal((html.match(/data-combo-locator/g)||[]).length,1);
  assert.match(html,/combina-slot is-selected" data-combo-slot="1:0"/);
  const left=previewDraft(d,T,0,0,true), right=previewDraft(d,T,2,1,true);
  assert.match(left,/class="combina-mini"/);
  assert.equal((left.match(/stroke="#16806f"/g)||[]).length,1);
  assert.equal((right.match(/stroke="#16806f"/g)||[]).length,1);
  assert.notEqual(left,right);
  assert.doesNotMatch(left,/data-combina-module=/);
  d.columns[1].emptyRows=[true,false];
  const opening=previewDraft(d,T,1,0,true);
  assert.match(opening,/data-selected-opening="true"/);
  assert.equal((opening.match(/stroke="#16806f"/g)||[]).length,1);
});

test("renaming only the group updates every cabinet and opening, persists, and leaves dimensions untouched",()=>{
  const edited=structuredClone(draft);
  edited.columns[1].emptyRows=[true,false];
  const {modules,voids}=modulesFromCombina(edited,options);
  const unrelated={...structuredClone(modules[0]),id:"other",combina:{...modules[0].combina,id:"other-group"}};
  modules.push(unrelated);
  const state={modules,combinaVoids:voids};
  const before=structuredClone(state);
  const name='Спальня <2> / ארון';
  assert.equal(renameCombina(state,options.id,"   "),false);
  assert.deepEqual(state,before);
  assert.equal(renameCombina(state,options.id," "+name+" "),true);
  assert.equal(collectCombinas(state.modules,state.combinaVoids)[0].name,name);
  assert.equal(draftFromCombina(collectCombinas(state.modules,state.combinaVoids)[0]).name,name);
  for(const item of [...before.modules,...before.combinaVoids]) {
    if(item.combina.id===options.id)item.combina.name=name;
  }
  assert.deepEqual(state,before);
  const loaded=readProjectDocument(createProjectDocument(state)).data;
  assert.equal(collectCombinas(loaded.modules,loaded.combinaVoids)[0].name,name);
  assert.match(renderCombinaSvg(collectCombinas(loaded.modules,loaded.combinaVoids)[0]),/Спальня &lt;2&gt; \/ ארון/);
  assert.equal(renameCombina(state,options.id,name),false);
});

test("per-floor base changes preserve every other cabinet and keep shelves at the same positions",async()=>{
 const {combinaFloorModuleBase}=await import("../src/domain/combina.js");
 const d={name:"Independent floor supports",width:1600,height:1800,depth:580,bottomUp:true,heightModel:"body",dimensionMode:"opening",
 columns:[{width:800,rows:[900,900],baseMode:"legs"},{width:800,rows:[600,1200],baseMode:"legs"}]};
 const initial=modulesFromCombina(d,options),m=initial.modules[0];
 m.shelves_count=2;m.shelfGaps_mm=[250,250,320];m.shelfGapLocks=[true,true,false];
 const project={materialThickness_mm:T,backPanelEnabled:true,backPanelThickness_mm:5,modules:initial.modules};
 const beforeMarks=calculateShelfDrilling(m,project).marksTop;
 const g=collectCombinas(initial.modules)[0];
 assert.deepEqual(combinaFloorModuleBase(g,m.id),{index:0,mode:"legs"});
 assert.equal(combinaFloorModuleBase(g,initial.modules[1].id),null);
 assert.deepEqual(combinaFloorModuleBase(g,initial.modules[2].id),{index:1,mode:"legs"});
 const edit=draftFromCombina(g,{bottomUp:true});edit.columns[0].baseMode="pads";
 const r=modulesFromCombina(edit,{...options,previous:initial.modules});
 const pad=r.modules.find(x=>x.id===m.id);
 assert.equal(pad.height_mm,993);assert.equal(pad.combina.base_mm,7);assert.equal(pad.bottomModule,false);
 assert.deepEqual(r.modules.map(x=>x.height_mm),[993,900,600,1200]);
 assert.deepEqual(calculateShelfDrilling(pad,{...project,modules:r.modules}).marksTop,beforeMarks);
 assert.deepEqual(pad.shelfGapLocks,m.shelfGapLocks);
 const other=r.modules.find(x=>x.id===initial.modules[2].id);
 assert.equal(other.bottomModule,true);assert.equal(other.combina.base_mm,100);
 const parts=calculateBaseDetails({...project,modules:r.modules}).items.filter(x=>x.moduleId===m.id);
 assert.ok(parts.some(x=>x.partName==="Левая боковина"&&x.height_mm===993));
 assert.ok(parts.some(x=>x.partName==="Планка нижняя задняя"&&x.height_mm===100));
 assert.ok(!parts.some(x=>x.partName==="Дно"));
 const next=collectCombinas(r.modules)[0];
 assert.equal(next.height,1900);
 const undo=draftFromCombina(next,{bottomUp:true});undo.columns[0].baseMode="body";
 const plain=modulesFromCombina(undo,{...options,previous:r.modules});
 assert.equal(plain.modules[0].height_mm,900);assert.equal(plain.modules[0].combina.base_mm,0);
 assert.deepEqual(collectCombinas(plain.modules)[0].columns.map(c=>c.height),[1800,1900]);
 assert.ok(calculateBaseDetails({...project,modules:plain.modules}).items.some(x=>x.moduleId===m.id&&x.partName==="Дно"));
 assert.deepEqual(calculateShelfDrilling(plain.modules[0],project).marksTop,beforeMarks);
 const portable=readProjectDocument(createProjectDocument({...project,modules:r.modules})).data;
 assert.deepEqual(combinaFloorModuleBase(collectCombinas(portable.modules)[0],m.id),{index:0,mode:"pads"});
});

test("batch deletion leaves exact slots, including former support, and removes only selected production data", async()=>{
  const {planModuleDeletion}=await import('../src/domain/combina.js');
  const next=draftFromCombina(null,{bottomUp:true});
  next.columns[0].baseMode='pads';
  const {modules,voids}=modulesFromCombina(next,options);
  const standalone={id:'single',width_mm:400,height_mm:800,depth_mm:580};
  const before=collectCombinas(modules,voids)[0];
  const selected=before.columns[0].cells.at(-1).module;
  const others=before.columns.flatMap(c=>c.cells).filter(c=>c.module.id!==selected.id).map(c=>[c.module.id,c.x,c.y,c.width,c.height]);
  const p={modules:[...modules,standalone],combinaVoids:voids,customDetails:[{id:'a',moduleId:selected.id},{id:'b',moduleId:'other'}],detailOverrides:{[`auto:${selected.id}:Полка`]:{},'auto:other:Полка':{}},excludedDetailIds:[`auto:${selected.id}:Дно`,'a','b']};
  const result=planModuleDeletion(p,[selected.id,'single']);
  assert.equal(result.removed.length,2); assert.equal(result.openings.length,1);
  assert.equal(result.openings[0].combina.base_mm,0);
  const after=collectCombinas(result.modules,result.voids)[0];
  assert.deepEqual([after.width,after.height],[before.width,before.height]);
  assert.deepEqual(after.columns.flatMap(c=>c.cells).filter(c=>!c.module.empty).map(c=>[c.module.id,c.x,c.y,c.width,c.height]),others);
  assert.deepEqual(result.customDetails,[{id:'b',moduleId:'other'}]);
  assert.deepEqual(result.detailOverrides,{'auto:other:Полка':{}});
  assert.deepEqual(result.excludedDetailIds,['b']);
  assert.deepEqual(p.modules,[...modules,standalone]);
  assert.deepEqual(validateCombina(draftFromCombina(after,{bottomUp:true}),T),[]);
  const details=calculateBaseDetails({materialThickness_mm:T,backPanelEnabled:false,modules:result.modules}).items;
  assert.ok(details.every(d=>d.moduleId!==selected.id&&d.moduleId!=='single'));
  const complete=planModuleDeletion({...p,modules:[...result.modules,standalone],combinaVoids:result.voids},[],[before.id]);
  assert.deepEqual(complete.modules,[standalone]);assert.deepEqual(complete.voids,[]);
  assert.deepEqual([...complete.removedGroups],[before.id]);
  const all=planModuleDeletion(p,modules.map(m=>m.id));assert.deepEqual(all.modules,[standalone]);assert.deepEqual(all.voids,[]);
});
