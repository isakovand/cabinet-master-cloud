import { test } from "node:test";
import assert from "node:assert/strict";
import { hasBottomPanel, rearRailCount, moduleLowerClearance } from "../src/domain/cabinet-base.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { createDefaultProject } from "../src/domain/project.js";
import { collectCombinas, draftFromCombina, modulesFromCombina } from "../src/domain/combina.js";
import { renderModuleIsometric, moduleGeometry } from "../src/renderers/module-isometric.js";
import { renderModuleSvg } from "../src/renderers/module-svg.js";
import { renderCombinaSvg } from "../src/renderers/combina-svg.js";
import { buildModuleShapeCommands } from "../src/renderers/labels.js";
import { createProjectDocument, readProjectDocument } from "../src/data/project-document.js";
import { updateModuleCardFeature } from "../src/ui/features/module-editors.js";

const base={id:"m1",type:"cabinet",width_mm:600,height_mm:900,depth_mm:200,qty:1,shelves_count:0,partitions_count:0,drawers:[]};
const pad={...base,height_mm:993,openBottomRearRail:true,combina:{id:"g",name:"g",column:0,row:0,baseMode:"pads",base_mm:7,extension_mm:93}};
const project={...createDefaultProject(),materialThickness_mm:16.5,backPanelEnabled:true};
const rails=items=>items.filter(i=>/Планка (нижняя|верхняя) задняя/.test(i.partName));

test("legacy defaults and explicit rear rail switches don't change body or back settings",()=>{
  assert.equal(rearRailCount(base),0);
  assert.equal(rearRailCount({...base,bottomPanelEnabled:false}),0);
  assert.equal(rearRailCount(pad),1);
  for(const m of [{...base,bottomPanelEnabled:false},pad]) {
    for(const rearRailCountValue of [0,1,2]) {
      const module={...m,rearRailCount:rearRailCountValue,qty:2};
      const current={...project,modules:[module]};
      assert.equal(hasBottomPanel(module),false);
      assert.equal(moduleLowerClearance(module,16.5),moduleLowerClearance(m,16.5));
      assert.equal(rearRailCount(module),rearRailCountValue);
      const result=calculateExtendedDetails(current);
      assert.equal(rails(result.allItems).length,rearRailCountValue);
      assert.ok(rails(result.allItems).every(r=>r.width_mm===567 && r.height_mm===100 && r.qty===2));
      assert.ok(!result.allItems.some(i=>i.partName==="Дно"));
      assert.ok(result.allItems.some(i=>i.partName==="Задняя стенка"));
      assert.equal(rails(result.nestingPieces).length,2*rearRailCountValue);
      assert.equal(rails(result.stripPieces).length,2*rearRailCountValue);
      assert.ok(rails(result.stripPieces).every(r=>r.cutLength_mm===567 && r.stripWidth_mm===100));
      const saved=readProjectDocument(createProjectDocument(current)).data.modules[0];
      assert.equal(saved.rearRailCount,rearRailCountValue);
    }
  }
  const m={...base,rearRailCount:2};
  assert.equal(rearRailCount(m),0);
  assert.equal(rails(calculateExtendedDetails({...project,modules:[m]}).allItems).length,0);
});

test("rear braces match in plan, elevation, isometric and label",()=>{
  const m={...pad,backPanelEnabled:false};
  const drawings=module=>[
    renderModuleSvg(module,{materialThicknessMm:16.5}),
    renderModuleIsometric(module,project),
    renderCombinaSvg(collectCombinas([module])[0],{thickness:16.5})
  ];
  for(const count of [0,1,2]) {
    const module={...m,rearRailCount:count};
    const geometry=moduleGeometry(module,project);
    assert.equal(!!geometry.rearBaseRail,count>=1);
    assert.equal(!!geometry.rearTopRail,count===2);
    assert.equal(geometry.bottom,undefined);
    assert.equal(geometry.back,undefined);
    for(const svg of drawings(module)){
      assert.equal((svg.match(/data-part="rear-base-rail"/g)||[]).length,count>=1?1:0);
      assert.equal((svg.match(/data-part="rear-top-rail"/g)||[]).length,count===2?1:0);
    }
    const shapes=buildModuleShapeCommands(module,{x:0,y:0,width:600,height:1000},{materialThicknessMm:16.5});
    const control=buildModuleShapeCommands({...module,rearRailCount:0},{x:0,y:0,width:600,height:1000},{materialThicknessMm:16.5});
    assert.equal(shapes.length-control.length,count);
  }
});

test("reopening a combination keeps explicit brace choice and warns on tiny cabinets",()=>{
  const m={...pad,rearRailCount:0};
  const group=collectCombinas([m])[0];
  const draft=draftFromCombina(group,{bottomUp:true});
  const result=modulesFromCombina(draft,{id:"g",previous:[m],thickness:16.5,makeModule:()=>{throw Error("unexpected new module")}});
  assert.equal(result.modules[0].rearRailCount,0);
  assert.equal(result.modules[0].height_mm,993);
  const short={...base,height_mm:180,bottomPanelEnabled:false,rearRailCount:2};
  assert.ok(calculateExtendedDetails({...project,modules:[short]}).warnings.some(w=>w.includes("задние планки 100 мм не помещаются")));
});

test("rear rail dropdown appears for a pad or plain bottomless cabinet",()=>{
  const label={hidden:true};
  const input={dataset:{field:"rearRailCount"},value:"",disabled:false,closest:()=>label};
  const refs={card:{dataset:{},ownerDocument:{activeElement:null},querySelectorAll:sel=>sel==="[data-field]"?[input]:[]},title:{},previewBox:{}};
  const update=module=>updateModuleCardFeature(refs,{module,title:"m1",previewSvg:"",interiorEnabled:true});
  update(base); assert.equal(label.hidden,true); assert.equal(input.disabled,true);
  update({...base,bottomPanelEnabled:false}); assert.equal(label.hidden,false); assert.equal(Number(input.value),0);
  update(pad); assert.equal(label.hidden,false); assert.equal(Number(input.value),1);
  update({...pad,rearRailCount:2}); assert.equal(Number(input.value),2);
});

test("bottom panel can be toggled independently of legs and type; pads remain structurally bottomless",async()=>{
  const {canEditBottomPanel,setModuleBottomPanel}=await import("../src/domain/cabinet-base.js");
  const {countModuleLegs}=await import("../src/domain/details.js");
  for(const type of ["cabinet","sink","induction","cheburashka"]){
    const m={...base,type,bottomModule:true};
    assert.equal(canEditBottomPanel(m),true);
    assert.equal(hasBottomPanel(m),true);
    const oldLegs=countModuleLegs(m);
    assert.ok(setModuleBottomPanel(m,"off"));
    assert.equal(hasBottomPanel(m),false);
    assert.equal(countModuleLegs(m),oldLegs);
    assert.equal(m.height_mm,900);assert.equal(moduleLowerClearance(m,16.5),0);
    m.rearRailCount=2;
    const result=calculateExtendedDetails({...project,modules:[m]});
    assert.ok(!result.allItems.some(x=>x.partName==="Дно"));
    assert.equal(rails(result.allItems).length,2);
    assert.ok(!result.nestingPieces.some(x=>x.partName==="Дно"));
    assert.equal(moduleGeometry(m,project).bottom,undefined);
    assert.doesNotMatch(renderModuleIsometric(m,project),/data-part="bottom"/);
    const saved=readProjectDocument(createProjectDocument({...project,modules:[m]})).data.modules[0];
    assert.equal(hasBottomPanel(saved),false);
    assert.ok(setModuleBottomPanel(m,"on"));
    assert.equal(hasBottomPanel(m),true);
    assert.equal(rearRailCount(m),0);
    assert.ok(calculateExtendedDetails({...project,modules:[m]}).allItems.some(i=>i.partName==="Дно"));
  }
  const fixed={...pad};assert.equal(canEditBottomPanel(fixed),false);assert.equal(setModuleBottomPanel(fixed,"on"),false);assert.equal(hasBottomPanel(fixed),false);
});

test("the ordinary module card enables bottom editing with legs and clearly locks pads",()=>{
  const input={dataset:{field:"bottomPanelMode"},value:"",disabled:false};
  const refs={card:{dataset:{},ownerDocument:{activeElement:null},querySelectorAll:sel=>sel==="[data-field]"?[input]:[]},title:{},previewBox:{}};
  const update=module=>updateModuleCardFeature(refs,{module,title:"m1",previewSvg:"",interiorEnabled:true});
  update({...base,bottomModule:true});assert.equal(input.disabled,false);assert.equal(input.value,"on");
  update({...base,bottomModule:true,bottomPanelEnabled:false});assert.equal(input.disabled,false);assert.equal(input.value,"off");
  update(pad);assert.equal(input.disabled,true);assert.equal(input.value,"off");assert.match(input.title,/Подпятник/);
});

test("standalone support modes use the identical 100 mm envelope and real 93+7 pad construction",async()=>{
  const {standaloneBaseMode,setStandaloneBase,moduleSupportHeight,modulePadHeight}=await import("../src/domain/cabinet-base.js");
  const {calculateShelfDrilling}=await import("../src/domain/drilling.js");
  const {standaloneVisualGroup,visualWorkspaceDrawing}=await import("../src/ui/features/visual-workspace.js");
  const {renderProjectDrillingPages}=await import("../src/exports/project-drilling-pages.js");
  const m={...base,shelves_count:1,shelfGaps_mm:[300,550.5],shelfGapLocks:[true,false],shelfHoleModes:[1]};
  const marks=calculateShelfDrilling(m,project).marksTop;
  assert.equal(standaloneBaseMode(m),"body");
  assert.ok(setStandaloneBase(m,"legs",16.5));
  assert.equal(m.height_mm,900);assert.equal(moduleSupportHeight(m),100);
  assert.equal(standaloneVisualGroup(m).height,1000);
  assert.ok(setStandaloneBase(m,"pads",16.5));
  assert.equal(m.height_mm,993);assert.equal(modulePadHeight(m),7);assert.equal(moduleSupportHeight(m),7);
  assert.equal(standaloneVisualGroup(m).height,1000);
  assert.equal(m.bottomModule,false);assert.equal(hasBottomPanel(m),false);assert.equal(rearRailCount(m),1);
  assert.deepEqual(calculateShelfDrilling(m,project).marksTop,marks);
  const p={...project,modules:[m]};
  const result=calculateExtendedDetails(p);
  assert.ok(result.allItems.some(x=>x.partName==="Левая боковина"&&x.height_mm===993));
  assert.ok(result.allItems.some(x=>x.partName==="Планка нижняя задняя"&&x.height_mm===100));
  assert.ok(result.allItems.some(x=>x.partName==="Задняя стенка"));
  assert.ok(!result.allItems.some(x=>x.partName==="Дно"));
  assert.match(renderModuleSvg(m,{materialThicknessMm:16.5}),/data-part="foot"/);
  assert.match(renderModuleIsometric(m,p),/data-part="foot"/);
  const group=standaloneVisualGroup(m);
  assert.match(visualWorkspaceDrawing(group,m,p,{view:"3d"},m=>moduleGeometry(m,p)),/data-part="foot"/);
  const sheet=renderProjectDrillingPages(p,{geometry:m=>moduleGeometry(m,p)});
  assert.match(sheet,/1000 мм/);
  const control=buildModuleShapeCommands({...m,openBottomRearRail:false},{x:0,y:0,width:600,height:1000},{materialThicknessMm:16.5});
  const shapes=buildModuleShapeCommands(m,{x:0,y:0,width:600,height:1000},{materialThicknessMm:16.5});
  assert.equal(shapes.length-control.length,2);
  const saved=readProjectDocument(createProjectDocument(p)).data.modules[0];
  assert.equal(standaloneBaseMode(saved),"pads");
  assert.equal(modulePadHeight(saved),7);
  assert.ok(setStandaloneBase(saved,"body",16.5));assert.equal(saved.height_mm,900);assert.equal(moduleSupportHeight(saved),0);assert.equal(hasBottomPanel(saved),true);
  assert.ok(setStandaloneBase(saved,"pads",16.5));assert.equal(saved.height_mm,993);
  assert.ok(setStandaloneBase(saved,"legs",16.5));assert.equal(saved.height_mm,900);assert.equal(moduleSupportHeight(saved),100);
});
