import {test} from "node:test";
import assert from "node:assert/strict";
import { createVisualHistory, VISUAL_HISTORY_MAX_BYTES } from "../src/domain/visual-history.js";
import { renderVisualHistoryHtml } from "../src/ui/features/visual-history.js";

const snapshot = (height, extras = {}) => ({
  projectName:"Шкаф в спальню",
  modules:[{id:"m1",type:"cabinet",height_mm:height,shelves_count:2}],
  combinaVoids:[], ...extras
});
const size = x=>new TextEncoder().encode(JSON.stringify(x)).byteLength;

test("undo / redo clones snapshots and ignores identical operations",()=>{
  const h=createVisualHistory(snapshot(2000));
  const next=snapshot(2100);
  assert.equal(h.record(next,"Высота 2100"),true);
  next.modules[0].height_mm=9999;
  assert.equal(h.record(snapshot(2100),"Повторная запись"),false);
  assert.equal(h.canUndo(),true);
  const before=h.undo();
  assert.deepEqual(before,snapshot(2000));
  before.modules[0].height_mm=10;
  assert.equal(h.canUndo(),false);
  assert.equal(h.canRedo(),true);
  assert.deepEqual(h.redo(),snapshot(2100));
  assert.equal(h.canRedo(),false);
  assert.deepEqual(h.undo(),snapshot(2000));
});

test("new branch clears redo but still permits restoration of old states and named versions",()=>{
  const h=createVisualHistory(snapshot(2000));
  const id=h.checkpoint("До наполнения");
  h.record(snapshot(2100),"A");
  const a=h.entries()[0].id;
  h.record(snapshot(2200),"B");
  assert.deepEqual(h.undo(),snapshot(2100));
  assert.equal(h.record(snapshot(2300),"C"),true);
  assert.equal(h.canRedo(),false);
  assert.ok(h.entries().some(e=>e.label==="B"));
  assert.deepEqual(h.restore(id),snapshot(2000));
  assert.ok(h.entries().some(e=>e.id===id&&e.kind==="checkpoint"));
  assert.deepEqual(h.undo(),snapshot(2300));
  assert.deepEqual(h.restore(a),snapshot(2100));
  assert.equal(h.entries().filter(e=>e.current).length,1);
  assert.equal(h.restore("missing"),null);
});

test("saved timeline reconstructs current separately, maintains undo/redo and checkpoints",()=>{
  const h=createVisualHistory(snapshot(2000));
  const id=h.checkpoint("Этап 1");
  h.record(snapshot(2100),"A");
  h.record(snapshot(2200),"B");
  h.undo();
  const encoded=h.serialize();
  assert.equal(encoded.entries.find(e=>e.id===encoded.currentId).snapshot,undefined);
  const loaded=createVisualHistory(snapshot(2100),encoded);
  assert.ok(loaded.canRedo());
  assert.deepEqual(loaded.redo(),snapshot(2200));
  assert.deepEqual(loaded.restore(id),snapshot(2000));
  assert.deepEqual(loaded.undo(),snapshot(2200));
});

test("property-order-only changes do not reset persisted history",()=>{
  const h=createVisualHistory(snapshot(2000));
  h.record(snapshot(2100));
  const newer={combinaVoids:[], modules:[{shelves_count:2,height_mm:2100,type:"cabinet",id:"m1"}],projectName:"Шкаф в спальню"};
  const loaded=createVisualHistory(newer,h.serialize());
  assert.equal(loaded.canUndo(),true);
  assert.deepEqual(loaded.undo(),snapshot(2000));
});

test("malformed or stale history cannot replace actual project",()=>{
  const h=createVisualHistory(snapshot(2000));
  const id=h.checkpoint("Сохранить");
  h.record(snapshot(2100));
  const stale=createVisualHistory(snapshot(3000),h.serialize());
  assert.equal(stale.canUndo(),false);
  assert.ok(stale.entries().some(e=>e.id===id));
  assert.deepEqual(stale.restore(id),snapshot(2000));
  assert.deepEqual(stale.undo(),snapshot(3000));
  const corrupted=h.serialize();
  corrupted.entries.push({id:"bad",kind:"operation",label:"bad",time:new Date().toISOString(),snapshot:{modules:"bad"}});
  corrupted.undo.push("bad");
  const recovered=createVisualHistory(snapshot(2100),corrupted);
  assert.equal(recovered.entries().some(e=>e.id==="bad"),false);
  assert.equal(recovered.undo(),null);
  assert.throws(()=>createVisualHistory(null));
  assert.equal(h.record({modules:null},"not valid"),false);
});

test("history keeps recent entries and named checkpoints within count and byte budgets",()=>{
  const large = n=>snapshot(n,{payload:"А".repeat(14000)});
  const h=createVisualHistory(large(2000));
  const original=h.checkpoint("Подготовлено");
  for(let i=0;i<60;i++) h.record(large(2100+i),"Шаг "+i);
  assert.ok(size(h.serialize())<=VISUAL_HISTORY_MAX_BYTES);
  assert.ok(h.entries().length<=40);
  assert.ok(h.entries().some(e=>e.id===original));
  assert.deepEqual(h.undo(),large(2158));
  for(let i=0;i<20;i++) h.checkpoint("Версия "+i);
  assert.ok(h.entries().filter(e=>e.kind==="checkpoint").length<=8);
  assert.ok(size(h.serialize())<=VISUAL_HISTORY_MAX_BYTES);
  const huge=createVisualHistory(snapshot(2000,{payload:"X".repeat(400000)}));
  assert.equal(huge.checkpoint("Слишком большой"),null);
  assert.ok(size(huge.serialize())<VISUAL_HISTORY_MAX_BYTES);
});

test("history view escapes labels, marks active position and provides restore controls",()=>{
  const h=createVisualHistory(snapshot(2000));
  h.checkpoint("<script>boom</script>");
  h.record(snapshot(2100),"Высота");
  const html=renderVisualHistoryHtml(h);
  assert.ok(html.includes("История проекта"));
  assert.ok(html.includes("aria-current"));
  assert.ok(html.includes("&lt;script&gt;boom&lt;/script&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes('data-history-restore="'));
  assert.ok(html.includes("data-history-checkpoint"));
});
