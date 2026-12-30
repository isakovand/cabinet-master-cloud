import assert from 'node:assert/strict';
import test from 'node:test';
import { api, resetDatabase, documentFor } from './helpers/api.mjs';
import { CloudProjectStore } from '../lib/cloud-project-store';
import { importIntoEditor } from '../../src/data/editor-import.js';
import { parseProjectImportText, readProjectImportFile } from '../../src/data/project-document.js';

test('actual cloud store and import API: file/paste create independent projects, original stays unchanged', async () => {
  await resetDatabase();
  const {body: original} = await api.create('alice','Original');
  const storage=new Map<string,string>();
  const opened:string[]=[];
  const requests:string[]=[];
  Object.assign(globalThis,{
    window:{addEventListener(){},removeEventListener(){}},
    localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},
    fetch:async(path:string,init:RequestInit)=>{
      requests.push(`${init.method} ${path}`);
      const parsed=JSON.parse(String(init.body));
      const r=path==='/api/projects/import'
        ? await api.import('alice',parsed)
        : await api.save('alice',original.id,parsed);
      return Response.json(r.body,{status:r.status});
    }
  });
  const store=new CloudProjectStore(original,()=>{},p=>opened.push(p.id));
  const initial=store.load().data;
  store.finishLoading(initial);
  const common={store,confirm:()=>assert.fail('unexpected prompt'),replace:()=>assert.fail('replacement'),alert:()=>{}};
  const document=documentFor('Imported',[{id:'m1'},{id:'m2'}]);
  const file=new File([JSON.stringify(document)],'project.txt');
  assert.equal(await importIntoEditor(await readProjectImportFile(file),common),true);
  assert.equal(opened.length,1);
  assert.notEqual(opened[0],original.id);
  const first=await api.get('alice',opened[0]);
  assert.equal(first.body.moduleCount,2);
  const text=parseProjectImportText(JSON.stringify(document));
  assert.equal(await importIntoEditor(text,{...common,confirm:()=>false}),false);
  assert.equal(opened.length,1);
  assert.equal(await importIntoEditor(text,{...common,confirm:()=>true}),true);
  assert.equal(opened.length,2);
  assert.notEqual(opened[0],opened[1]);
  assert.equal((await api.get('alice',opened[1])).body.moduleCount,2);
  await api.remove('alice',opened[0]); await api.remove('alice',opened[1]);
  assert.equal(await importIntoEditor(text,common),true);
  assert.equal(opened.length,3);
  await store.flushNow();
  assert.deepEqual((await api.get('alice',original.id)).body.document,original.document);
  assert.equal((await api.get('alice',original.id)).body.revision,1);
  assert.ok(requests.every(s=>s==='POST /api/projects/import'));
  // Subsequent edits to the original still save to the original.
  store.save({...initial,projectName:'Original edited'});
  await store.flushNow();
  assert.equal((await api.get('alice',original.id)).body.name,'Original edited');
  assert.equal((await api.get('alice',opened[2])).body.name,'Imported');
  store.dispose();
});
