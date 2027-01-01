import test from "node:test";
import assert from "node:assert/strict";
import { collectCombinas, combinaOuterDimensions, modulesFromCombina } from "../src/domain/combina.js";
import { combinaTrimGeometry, plankReach } from "../src/domain/combina-trim.js";
import { combinaFrontParts } from "../src/domain/combina-fronts.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { createDefaultProject } from "../src/domain/project.js";
import { coverItems, buildCoverSheets } from "../src/exports/cover-sheet.js";
import { frontSheetItems } from "../src/exports/fronts-sheet.js";
import { renderFrontsPage } from "../src/ui/features/fronts-page.js";

function fixture({ cut = false, over = 40 } = {}) {
  let n = 0;
  const draft={name:"Ниша",width:1200,height:2200,depth:580,bottomUp:true,heightModel:"body",baseMode:"body",dimensionMode:"cabinet",differentHeights:true,columns:[{width:600,rows:[2200]},{width:600,rows:[2000]}]};
  const {modules}=modulesFromCombina(draft,{id:"c",thickness:17,makeModule:()=>({id:"m"+ ++n,type:"cabinet",qty:1,shelves_count:0,partitions_count:0,drawers:[]})});
  for(const m of modules){
    m.combina.trim={enabled:true,mode:"stepped",left:{type:"none"},right:{type:"none"},top:{type:"panel",thickness_mm:18,...(over===null?{}:{over_mm:over})},bottom:{type:"panel",thickness_mm:18,over_mm:0}};
    m.combina.fronts={outer:{name:"МДФ",thickness_mm:18,cut}};
    if(m.id==="m1"){m.depth_mm=400;m.combina.depthAlign="back";m.boardMaterial="front";m.boardThickness_mm=25;m.bottomPanelEnabled=false;m.backPanelEnabled=false;}
  }
  const p={...createDefaultProject(),materialThickness_mm:17,backPanelEnabled:false,modules},g=collectCombinas(modules)[0]; return {p,g};
}
test("совмещённые обновления: ниша из другого материала и крыши с выступами на ступенях", () => {
  const {p,g}=fixture(), geometry=combinaTrimGeometry(g);
  assert.deepEqual(combinaOuterDimensions(g),{width:1200,height:2236,depth:620});
  const roofs=geometry.entries.filter(e=>e.kind==="top").map(e=>plankReach(g,geometry,e,18));
  assert.deepEqual(roofs,[[140,580],[-40,580]]);
  assert.equal(combinaOuterDimensions(fixture({over:null}).g).depth,598);
  const parts=combinaFrontParts(g,p);
  const niche=parts.filter(e=>e.scope==="module");
  assert.equal(niche.length,3); assert.ok(niche.every(e=>e.material==="МДФ 25 мм"));
  assert.equal(niche.find(e=>e.name==="Крыша").width_mm,550);
  const cover=buildCoverSheets(g,p);
  assert.equal(cover.cover.reduce((n,e)=>n+e.qty,0),6);
  assert.equal(cover.plans.reduce((n,e)=>n+e.count,0),6);
  assert.equal(calculateExtendedDetails(p).items.filter(e=>e.moduleId==="m1").length,0);
  const cutting=fixture({cut:true}), all=calculateExtendedDetails(cutting.p).items.filter(e=>e.moduleId==="m1"&&e.material==="МДФ 25 мм");
  assert.equal(all.length,3);
  assert.equal(new Set(all.map(e=>e.id)).size,3);
});
test("крыша корпуса и наружная крыша не смешиваются под одним номером",()=>{
  const parts=["module","trim"].map(scope=>({scope,id:"auto:"+scope,moduleId:"m1",name:"Крыша",material:"МДФ 18 мм",width_mm:600,height_mm:580,qty:1}));
  const items=frontSheetItems(parts,[],{"auto:module":"w"});
  assert.deepEqual(items.map(e=>e.code),["К1","П1"]);
});
test("в комбине без фасадов, но со вставкой из фасадного материала доступен лист А4",()=>{
  const {g}=fixture(); delete g.trim; delete g.fronts;
  const host={innerHTML:"",querySelectorAll(){return []},querySelector(){return null}};
  renderFrontsPage({host,groups:[g],standalone:[],renderDrawing:()=>"",renderTable:()=>"",callbacks:{}});
  assert.match(host.innerHTML,/data-fronts-action="cover"/);
});
