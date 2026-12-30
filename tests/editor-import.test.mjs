import assert from 'node:assert/strict';
import test from 'node:test';
import { importIntoEditor } from '../src/data/editor-import.js';

const data={projectName:'Imported',modules:[]};
const fail=()=>assert.fail('The open project must not be replaced');
test('cloud editor imports independently, not into current state',async()=>{
  const alerts=[];
  assert.equal(await importIntoEditor(data,{
    store:{importProject:async(doc,confirm)=>{assert.equal(doc,data);return {id:'new',name:'Imported'};}},
    confirm:()=>assert.fail('fresh import needs no duplicate prompt'),replace:fail,alert:m=>alerts.push(m)
  }),true);
  assert.match(alerts[0],/Текущий проект не изменён/);
});
test('cloud editor cancellation and failure never fall back to replacement',async()=>{
  const common={confirm:()=>false,replace:fail,alert:fail};
  assert.equal(await importIntoEditor(data,{...common,store:{importProject:async(_,confirm)=>{assert.equal(confirm('Existing'),false);return null;}}}),false);
  await assert.rejects(importIntoEditor(data,{...common,store:{importProject:async()=>{throw Error('offline');}}}),/offline/);
});
test('portable file and text imports must explicitly confirm replacement',async()=>{
  let replaced=0;
  const options={store:{},confirm:()=>false,alert:fail,replace:doc=>{assert.equal(doc,data);replaced++;}};
  assert.equal(await importIntoEditor(data,options),false);
  assert.equal(replaced,0);
  assert.equal(await importIntoEditor(data,{...options,confirm:()=>true}),true);
  assert.equal(replaced,1);
});
