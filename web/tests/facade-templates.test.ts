import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { api, call, resetDatabase } from './helpers/api.mjs';
const routes = await import('../app/api/facade-templates/route');
const path = '/api/facade-templates';
const scheme = { top:4, bottom:0, left:0, right:0, rows:[
  { height:150, locked:true, guide:true, gap:3, offset:null },
  { height:563, locked:false, guide:true, gap:3, offset:null }
]};
const input = { name:'Кухня', scheme };
beforeEach(async()=>resetDatabase());

test('library spans projects and isolates accounts',async()=>{
  await api.create('alice','Один');
  assert.equal((await call(routes.POST,path,{method:'POST',user:'alice',body:input})).status,201);
  await api.create('alice','Два');
  const result = await call(routes.GET,path,{user:'alice'});
  assert.deepEqual(result.body.templates[0].scheme,scheme);
  assert.deepEqual((await call(routes.GET,path,{user:'bob'})).body.templates,[]);
  assert.equal((await call(routes.POST,path,{method:'POST',user:'alice',body:{...input,name:' кухня '}})).status,409);
  assert.equal((await call(routes.POST,path,{method:'POST',user:'bob',body:input})).status,201);
});

test('library requires authentication, origin and valid sizes',async()=>{
  assert.equal((await call(routes.GET,path)).status,401);
  assert.equal((await call(routes.POST,path,{method:'POST',body:input})).status,401);
  assert.equal((await call(routes.POST,path,{method:'POST',user:'alice',body:input,headers:{origin:'https://other.example'}})).status,403);
  assert.equal((await call(routes.POST,path,{method:'POST',user:'alice',body:{...input,scheme:{...scheme,top:-1}}})).status,400);
});

test('editing a template is scoped to its account and preserves the original on collision',async()=>{
  const created=await call(routes.POST,path,{method:'POST',user:'alice',body:input});
  const body={...input,id:created.body.id,name:'Новый',scheme:{...scheme,top:6}};
  const update=(user:string,data=body)=>call(routes.PATCH,path,{method:'PATCH',user,body:data});
  assert.equal((await update('bob')).status,404);
  assert.equal((await update('alice')).status,200);
  await call(routes.POST,path,{method:'POST',user:'alice',body:input});
  assert.equal((await update('alice',{...body,name:input.name})).status,409);
  const items=(await call(routes.GET,path,{user:'alice'})).body.templates;
  assert.equal(items.length,2);
  assert.deepEqual(items.find((t:{id:string})=>t.id===body.id),body);
});

test('library preserves the inset-front option without changing legacy schemes',async()=>{
  const created=await call(routes.POST,path,{method:'POST',user:'alice',body:{...input,name:'Внутренний',scheme:{...scheme,inset:true}}});
  assert.equal(created.status,201);
  assert.equal(created.body.scheme.inset,true);
  const loaded=await call(routes.GET,path,{user:'alice'});
  assert.equal(loaded.body.templates[0].scheme.inset,true);
});

test('library preserves batch equal-height and reference/auto-gap settings',async()=>{
  const settings={referenceEdge:'top',autoGap:false,equalFreeHeights:true,autoGapTarget:3};
  const created=await call(routes.POST,path,{method:'POST',user:'alice',body:{...input,name:'Пакет',scheme:{...scheme,...settings}}});
  assert.equal(created.status,201);
  for(const [key,value] of Object.entries(settings))assert.equal(created.body.scheme[key],value);
  const loaded=await call(routes.GET,path,{user:'alice'});
  for(const [key,value] of Object.entries(settings))assert.equal(loaded.body.templates[0].scheme[key],value);
});
