import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calculateBottomDrillShapes, calculateShelfDrilling } from "../src/domain/drilling.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { buildShelfSideSvg } from "../src/exports/shelf-side-svg.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/extended-project.json", import.meta.url), "utf8"));

test("extended details golden: overrides, exclusions, filters and custom parts", () => {
  const result = calculateExtendedDetails(fixture);
  assert.deepEqual(result.validExcludedDetailIds, ["auto:m1:Крыша"]);
  assert.ok(!result.items.some((item) => item.id === "auto:m1:Крыша"));
  assert.ok(!result.items.some((item) => item.partGroup === "drawer"));
  assert.ok(result.items.some((item) => item.id === "custom:rail"));
  assert.ok(result.items.some((item) => item.partName === "Задняя стенка"));
  const overriddenBottom = result.items.find((item) => item.id === "auto:m1:Дно");
  assert.deepEqual(
    { width_mm: overriddenBottom.width_mm, height_mm: overriddenBottom.height_mm, qty: overriddenBottom.qty },
    { width_mm: 500, height_mm: 570, qty: 2 }
  );
  assert.equal(result.nestingPieces.filter((piece) => piece.detailId === "auto:m1:Дно").length, 2);
  assert.equal(result.nestingPieces.filter((piece) => piece.detailId === "custom:rail").length, 2);
  assert.ok(result.stripPlanning.layouts.length > 0);
});

test("drilling golden: shelf holes, guide holes and rail-module bottom shapes", () => {
  const module = fixture.modules[0];
  const drilling = calculateShelfDrilling(module, fixture);
  assert.deepEqual(drilling.marksTop, [138, 461.5]);
  assert.equal(drilling.width, 575);
  assert.equal(drilling.points.length, 11);
  assert.deepEqual(drilling.points.slice(0, 4).map(({ x, y, invalid }) => ({ x, y, invalid })), [
    { x: 37, y: 138, invalid: false },
    { x: 538, y: 138, invalid: false },
    { x: 37, y: 429.5, invalid: false },
    { x: 538, y: 429.5, invalid: false }
  ]);
  assert.deepEqual(calculateBottomDrillShapes(fixture.modules[1], { width_mm: 767, height_mm: 575 }), [
    { type: "roundedRect", x: 475, y: 30, width: 70, height: 100, radius: 12.7 },
    { type: "roundedRect", x: 475, y: 637, width: 70, height: 100, radius: 12.7 }
  ]);
  const inductionShapes = calculateBottomDrillShapes(fixture.modules[2], { width_mm: 867, height_mm: 575 });
  assert.ok(inductionShapes.length > 4);
  assert.ok(inductionShapes.every((shape) => shape.type === "roundedRect" && shape.width === 65 && shape.height === 30));
});

test("shelf-side export adapter produces stable CUT and DRILL layers", () => {
  const svg = buildShelfSideSvg(fixture.modules[0], fixture);
  assert.match(svg, /width="575mm" height="780mm" viewBox="0 0 575 780"/);
  assert.match(svg, /<g id="CUT">/);
  assert.match(svg, /<g id="DRILL">/);
  assert.equal((svg.match(/<circle /g) || []).length, 11);
  assert.match(svg, /<circle cx="37" cy="138" r="2.5"/);
});

test("each cabinet can omit the back and bottom independently, with correct working depth, drilling and cut list", async()=>{
  const {createDefaultProject}=await import("../src/domain/project.js");
  const {renderModuleIsometric,moduleGeometry}=await import("../src/renderers/module-isometric.js");
  const {presetFacades,planFacades}=await import("../src/domain/facades.js");
  const base={id:"a",type:"cabinet",width_mm:400,height_mm:600,depth_mm:100,shelves_count:1,partitions_count:0,drawers:[],qty:1};
  const a={...base,backPanelEnabled:false,bottomPanelEnabled:false};
  const b={...base,id:"b",depth_mm:200};
  const c={...base,id:"c",depth_mm:580,backPanelEnabled:true};
  const state={...createDefaultProject(),materialThickness_mm:20,backDepthAllowance_mm:5,modules:[a,b,c]};
  const result=calculateExtendedDetails(state);
  const part=(id,name)=>result.allItems.find(item=>item.moduleId===id&&item.partName===name);
  assert.equal(part("a","Задняя стенка"),undefined);
  assert.equal(part("a","Дно"),undefined);
  assert.equal(part("a","Левая боковина").width_mm,100);
  assert.equal(part("a","Крыша").height_mm,100);
  assert.equal(part("a","Полка").height_mm,95);
  assert.equal(part("b","Левая боковина").width_mm,195);
  assert.ok(part("b","Задняя стенка"));
  assert.ok(part("b","Дно"));
  assert.equal(calculateShelfDrilling(a,state).width,100);
  assert.equal(calculateShelfDrilling(b,state).width,195);
  assert.equal(moduleGeometry(a,state).d,100);
  assert.equal(moduleGeometry(a,state).back,undefined);
  assert.equal(moduleGeometry(a,state).bottom,undefined);
  assert.doesNotMatch(renderModuleIsometric(a,state),/data-part="bottom"|data-part="rear-base-rail"/);
  assert.equal(result.stripPieces.find(p=>p.moduleId==="a"&&p.partName==="Полка").stripWidth_mm,100);
  const disabled=calculateExtendedDetails({...state,backPanelEnabled:false});
  assert.deepEqual(disabled.allItems.filter(x=>x.partName==="Задняя стенка").map(x=>x.moduleId),["c"]);
  const scheme=presetFacades(600,[1],{inset:true,thickness:20,bottomThickness:0});
  const plan=planFacades(a,scheme,"grass",null,20);
  assert.equal(plan.bottom,2);
  assert.equal(plan.fronts[0].height,574);
});
