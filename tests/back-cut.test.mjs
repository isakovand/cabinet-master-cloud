import test from "node:test";
import assert from "node:assert/strict";
import { backSheet, planBackCut } from "../src/domain/back-cut.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { bindWorkspaceNavigationController } from "../src/ui/controllers/workspace-navigation-controller.js";
import { createEventElement } from "./helpers/dom-harness.mjs";
import { round1 } from "../src/utils.js";

const row = (width_mm, height_mm, qty = 1, moduleId = "M1") => ({ width_mm, height_mm, qty, moduleId });
const key = ({x,y,w,h}) => [x,y,w,h].join("|");
const shape = (w,h) => [w,h].sort((a,b) => a-b).join("x");

function replay(plan) {
  for (const sheet of plan.sheets) {
    const blanks = new Set([key(plan.stock)]);
    for (const { blank, kept, offcut, axis, size } of sheet.steps) {
      assert.ok(blanks.delete(key(blank)), "рез только по существующей заготовке");
      assert.ok(size > 0 && size < blank[axis]);
      assert.deepEqual(kept, { ...blank, [axis]: size });
      blanks.add(key(kept));
      const left = round1(blank[axis] - size - 3);
      if (left <= 0) assert.equal(offcut, null);
      else {
        const offset = axis === "w" ? "x" : "y";
        assert.deepEqual(offcut, { ...blank, [axis]: left, [offset]: round1(blank[offset] + size + 3) });
        blanks.add(key(offcut));
      }
    }
    for (const piece of [...sheet.pieces, ...sheet.free]) assert.ok(blanks.delete(key(piece)));
    assert.equal(blanks.size, 0);
  }
}

test("задники: один лист на шесть деталей, общая серия и отдельные модули", () => {
  const plan = planBackCut([row(598,718,4), row(598,718,2,"M2")]);
  assert.deepEqual(plan.sheet, { length:2440, width:1220 });
  assert.deepEqual(plan.stock, {x:0,y:0,w:2420,h:1200});
  assert.equal(plan.sheets.length, 1);
  assert.equal(plan.sizes.length, 1);
  assert.equal(plan.sizes[0].qty, 6);
  assert.equal(plan.sheets[0].pieces.filter(p => p.moduleId === "M2").length, 2);
  assert.equal(plan.sheets[0].steps.length, 8);
  assert.equal(planBackCut([row(598,718,7)]).sheets.length, 2);
  replay(plan);
});

test("точное заполнение, поворот, пропил 3 мм и непоместившиеся детали", () => {
  const exact = planBackCut([row(1200,2420),row(2420.1,1200),row(0,12)]);
  assert.equal(exact.count, 1);
  assert.equal(exact.rejected.length, 2);
  assert.equal(exact.sheets[0].steps.length, 0);
  replay(exact);
  const pair = planBackCut([row(1208.5,1200,2)]);
  assert.equal(pair.sheets.length, 1);
  assert.equal(pair.sheets[0].steps.length, 1);
  assert.equal(planBackCut([row(1208.6,1200,2)]).sheets.length, 2);
  assert.deepEqual(backSheet({width:20, length:-3}), backSheet());
  assert.equal(planBackCut([]).sheets.length, 0);
  replay(pair);
});

test("последовательность резов воспроизводит все размеры и остатки без наложений", () => {
  let seed = 23;
  const next = n => (seed = seed * 16807 % 2147483647) % n;
  for (let i=0; i<20; i++) {
    const rows = Array.from({length:12}, (_,j) => row(100+next(9000)/10,220+next(15000)/10,1+next(3),"M"+j));
    const plan = planBackCut(rows,{length:2320,width:1150});
    replay(plan);
    const actual = plan.sheets.flatMap(s => s.pieces.map(p => p.moduleId+":"+shape(p.w,p.h))).sort();
    const expected = rows.flatMap(r => Array(r.qty).fill(r.moduleId+":"+shape(r.width_mm,r.height_mm))).sort();
    assert.deepEqual(actual,expected);
  }
});

test("толщина — общая пометка, изменение не меняет присадку, корпус и раскрой", () => {
  const project = { backPanelEnabled:true, materialThickness_mm:16.5, modules:[
    {id:"sink",type:"sink",width_mm:800,height_mm:720,depth_mm:580},
    {id:"M1",type:"cabinet",width_mm:600,height_mm:720,depth_mm:580,shelves_count:1,qty:2}
  ]};
  const details = t => calculateExtendedDetails({...project, backPanelThickness_mm:t});
  const backs = d => d.allItems.filter(p => p.partName === "Задняя стенка");
  const standard = details(5), thick = details(17);
  assert.equal(backs(standard)[0].moduleIndex,0);
  assert.deepEqual(backs(standard).map(p => [p.width_mm,p.height_mm,p.qty]), [[798,718,1],[598,718,2]]);
  assert.deepEqual(standard.nestingPieces,thick.nestingPieces);
  assert.deepEqual(standard.stripPlanning,thick.stripPlanning);
  assert.deepEqual(planBackCut(backs(standard)),planBackCut(backs(thick)));
  assert.equal(standard.nestingPieces[0].stripWidth_mm,575);
  const legacy = calculateExtendedDetails({...project,backDepthAllowance_mm:9,backPanelThickness_mm:17});
  assert.equal(legacy.nestingPieces[0].stripWidth_mm,571);
  const adjusted = calculateExtendedDetails({...project,detailOverrides:{"auto:M1:Задняя стенка":row(500,700,3)}});
  assert.equal(planBackCut(backs(adjusted)).count,4);
  assert.equal(backs(adjusted)[1].width_mm,500);
});

test("открытие задников и возврат к картам полос", () => {
  const elements = { backCutToggle:createEventElement(), backCutBack:createEventElement() };
  const state = { activePage:"main" };
  let returned = false;
  bindWorkspaceNavigationController({elements,state,save(){},refresh(){},updateVisibility(){},scrollToTop(){},scrollToStripMaps(){returned=true;}});
  elements.backCutToggle.dispatch("click");
  assert.equal(state.activePage,"backs");
  elements.backCutBack.dispatch("click");
  assert.equal(state.activePage,"main");
  assert.ok(returned);
});

test("задники всех типов модулей учитываются по количеству только в отдельном раскрое",()=>{
  const modules=["cabinet","sink","induction","cheburashka"].map((type,i)=>({
    id:type,type,width_mm:600,height_mm:720,depth_mm:580,qty:i+1
  }));
  const details=calculateExtendedDetails({modules,backPanelEnabled:true});
  const backs=details.allItems.filter(p=>p.partName==="Задняя стенка");
  assert.deepEqual(backs.map(p=>[p.moduleId,p.width_mm,p.height_mm,p.qty]),modules.map(m=>[m.id,598,718,m.qty]));
  assert.equal(planBackCut(backs).count,10);
  for(const pieces of [details.stripPieces,details.nestingPieces])
    assert.ok(pieces.every(piece=>!backs.some(b=>b.id===piece.detailId)));
  assert.ok(!calculateExtendedDetails({modules,backPanelEnabled:false}).allItems.some(p=>p.partName==="Задняя стенка"));
});
