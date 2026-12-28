import test from 'node:test';
import assert from 'node:assert/strict';
import {moveVisualShelf,insertVisualShelf,visualShelfOpenings} from '../src/domain/visual-shelves.js';
import {calculateShelfDrilling} from '../src/domain/drilling.js';
const p={materialThickness_mm:16.5,backPanelEnabled:false};
const m=()=>({type:'cabinet',width_mm:600,height_mm:1800,depth_mm:580,shelves_count:3,shelfHoleModes:[1,3,1]});
test('moving one shelf preserves other drilling positions; rejects overlap',()=>{
  const a=m();const old=calculateShelfDrilling(a,p).marksTop;
  assert.equal(moveVisualShelf(a,p,1,old[1]+100),true);
  assert.deepEqual(calculateShelfDrilling(a,p).marksTop,[old[0],old[1]+100,old[2]]);
  const saved=structuredClone(a);
  assert.equal(moveVisualShelf(a,p,1,old[0]),false);
  assert.deepEqual(a,saved);
});
test('inserting in a gap preserves all former shelves and hole modes, new mark fits',()=>{
  const a=m();const old=calculateShelfDrilling(a,p).marksTop, gap=visualShelfOpenings(a,p)[1];
  assert.equal(insertVisualShelf(a,p,1),true);
  const marks=calculateShelfDrilling(a,p).marksTop;
  assert.deepEqual(marks.filter((_,i)=>i!==1),old);
  assert.ok(marks[1]-5-16.5>=gap.start&&marks[1]-5<=gap.end);
  assert.deepEqual(a.shelfHoleModes,[1,3,3,1]);
});
test('a bottomless pad cabinet can add its first shelf without changing its physical height',()=>{
  const a={...m(),height_mm:1893,shelves_count:0,openBottomRearRail:true};assert.ok(insertVisualShelf(a,p,0));
  assert.equal(a.height_mm,1893);assert.equal(a.shelves_count,1);
});
