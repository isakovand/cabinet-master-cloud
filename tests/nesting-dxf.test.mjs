import test from "node:test";
import assert from "node:assert/strict";
import { renderNestingDxf } from "../src/exports/nesting-dxf.js";
import { calculateExtendedDetails } from "../src/domain/extended-details.js";
import { normalizeProject } from "../src/domain/project.js";
import { planNesting } from "../src/domain/nesting.js";
import { DRAWER_TYPE_BLUM_TANDEM } from "../src/config.js";

const sheet = { width_mm: 1220, length_mm: 2440 };
function read(data) {
  assert.match(data, /\$INSUNITS\r\n70\r\n4\r\n/);
  const objects = data.split("ENTITIES\r\n")[1].split("0\r\nENDSEC")[0].trim().split(/(?:^|\r\n)0\r\n(?=[A-Z])/).slice(1);
  return objects.map(object => {
    const [type,...tags] = object.split("\r\n");
    const values = code => tags.filter((_,i) => i%2 && tags[i-1] === String(code));
    return { type, layer: values(8)[0], nums: code => values(code).map(Number), text: values(1)[0] };
  });
}

test("DXF preserves shelf and guide operations through nesting, mirrored in X and Y-up", () => {
  const project = normalizeProject({modules:[{id:"m1",width_mm:600,height_mm:720,depth_mm:580,
    shelves_count:1,shelfGuidesEnabled:true,shelfGuides:[{axisOffset_mm:75,edge:"bottom"}]}]});
  const sides = calculateExtendedDetails(project).nestingPieces.filter(p => p.partName.includes("боковина"));
  const [layout] = planNesting(sides,{sheetWidth_mm:1220,sheetLength_mm:2440,marginLeft_mm:10,marginTop_mm:10}).sheets;
  const objects = read(renderNestingDxf(layout));
  assert.equal(objects.filter(o=>o.layer==="CUT_OUTER").length,2);
  assert.ok(objects.some(o=>o.layer==="DRILL_SHELF"));
  const guides = objects.filter(o=>o.layer==="DRILL_GUIDE");
  assert.equal(guides.length,6);
  for (const p of layout.placements) {
    const x = p.x_mm + (p.partName.startsWith("Правая") ? p.width_mm-37 : 37);
    assert.ok(guides.some(o=>o.type==="CIRCLE" && o.nums(40)[0]===2.5 && o.nums(10)[0]===x && o.nums(20)[0]===2440-p.y_mm-720+75));
  }
  assert.ok(objects.some(o=>o.layer==="INFO" && o.text==="M1V"));
});

test("closed contours preserve nominal size, Tandem overrun and true quarter arcs", () => {
  const project = normalizeProject({modules:[{id:"m1",width_mm:600,height_mm:720,depth_mm:580,
    drawers:[{id:"d",type:DRAWER_TYPE_BLUM_TANDEM,height_mm:140,depth_mm:500,qty:1}]}]});
  const side = calculateExtendedDetails(project).nestingPieces.find(p=>p.blumTandemSide);
  const objects = read(renderNestingDxf({...sheet,placements:[
    {...side,x_mm:10,y_mm:10,width_mm:140,height_mm:490},
    {moduleId:"m2",x_mm:200,y_mm:10,width_mm:575,height_mm:566,drillShapes:[
      {type:"roundedRect",x:20,y:40,width:65,height:30,radius:15}]}
  ]}));
  const poly = layer => objects.find(o=>o.layer===layer);
  assert.deepEqual(poly("CUT_OUTER").nums(10),[10,150,150,10]);
  assert.deepEqual(poly("POCKET_TANDEM").nums(20),[1937,1937,2433,2433]);
  assert.deepEqual(poly("POCKET_TANDEM").nums(10),[121,138.1,138.1,121]);
  assert.equal(poly("CUT_INNER").nums(10).length,6);
  assert.equal(poly("CUT_INNER").nums(42).length,4);
  for (const o of objects.filter(o=>o.type==="LWPOLYLINE")) assert.deepEqual(o.nums(70),[1]);
});

test("invalid and conflicting holes cannot silently reach Aspire", () => {
  const render = drillPoints => renderNestingDxf({...sheet,placements:[{moduleId:"m1",x_mm:0,y_mm:0,width_mm:300,height_mm:500,drillPoints}]});
  const hole = {x:37,y:75};
  assert.throws(()=>render([{x:1,y:75}]),/край/);
  assert.throws(()=>render([hole,{...hole,kind:"guide"}]),/совпадают/);
  assert.equal(read(render([hole,hole])).filter(o=>o.type==="CIRCLE").length,1);
});
