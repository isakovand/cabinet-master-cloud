import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { api, resetDatabase } from './helpers/api.mjs';

beforeEach(async () => resetDatabase());

const calculation = {
  firstGuideOffsetMm: 71.5,
  bottomWidthReductionMm: 87,
  bottomDepthReductionMm: 21,
  rearWidthReductionMm: 93,
  lowRearHeightMm: 79,
  mediumRearHeightMm: 121,
  highRearHeightMm: 188
};

test('пользовательский тип направляющих доступен во всех проектах своего аккаунта', async () => {
  const created = await api.createDrawerSlideType('alice', { name: 'Hettich Quadro V6', ...calculation });
  assert.equal(created.status, 201);
  assert.match(created.body.id, /^[0-9a-f-]{36}$/);
  assert.equal(created.body.baseSystem, 'dtc');
  assert.equal(created.body.firstGuideOffsetMm, 71.5);
  assert.equal(created.body.bottomWidthReductionMm, 87);
  assert.equal(created.body.mediumRearHeightMm, 121);

  const visibleToAlice = await api.drawerSlideTypes('alice');
  assert.equal(visibleToAlice.status, 200);
  assert.deepEqual(visibleToAlice.body.drawerSlideTypes.map((type: { name: string }) => type.name), ['Hettich Quadro V6']);

  const visibleToBob = await api.drawerSlideTypes('bob');
  assert.equal(visibleToBob.status, 200);
  assert.deepEqual(visibleToBob.body.drawerSlideTypes, []);
});

test('пользовательский тип можно назначить настройкой по умолчанию только своему аккаунту', async () => {
  const created = await api.createDrawerSlideType('alice', { name: 'Hettich', ...calculation });
  const selected = `custom:${created.body.id}:dtc`;
  assert.equal((await api.setDefaultDrawerSlideSystem('alice', selected)).status, 200);
  assert.equal((await api.create('alice', 'С настройкой')).body.document.data.drawerSlideSystem, selected);
  assert.equal((await api.setDefaultDrawerSlideSystem('bob', selected)).status, 400);
});

test('создание типа проверяет вход, источник, данные и уникальность в пределах аккаунта', async () => {
  assert.equal((await api.drawerSlideTypes()).status, 401);
  assert.equal((await api.createDrawerSlideType('alice', { name: '', ...calculation })).status, 400);
  assert.equal((await api.createDrawerSlideType('alice', { name: 'X', ...calculation, bottomWidthReductionMm: -1 })).status, 400);
  assert.equal((await api.createDrawerSlideType('alice', { name: 'X', ...calculation, mediumRearHeightMm: 0 })).status, 400);
  assert.equal((await api.createDrawerSlideType('alice', { name: 'X', ...calculation })).status, 201);
  const duplicate = await api.createDrawerSlideType('alice', { name: 'x', ...calculation });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.code, 'DRAWER_SLIDE_TYPE_EXISTS');
  assert.equal((await api.createDrawerSlideType('bob', { name: 'X', ...calculation })).status, 201);
});

test('изменение типа сохраняет прежнюю геометрию проектов и обновляет настройку владельца',async()=>{
  const {call}=await import('./helpers/api.mjs');
  const {PATCH}=await import('../app/api/drawer-slide-types/route');
  const body={name:'Scala',...calculation,nextGuideOffsetMm:58,floorOffsetMm:42.5,lowSideMm:90,mediumSideMm:122,highSideMm:186};
  const initial=await api.createDrawerSlideType('alice',body);
  const id=initial.body.id;
  const old='custom:'+id+':dtc';
  await api.setDefaultDrawerSlideSystem('alice',old);
  const project=await api.create('alice','Старая кухня');
  const patch=(user:string,nextGuideOffsetMm:number)=>call(PATCH,'/api/drawer-slide-types',{method:'PATCH',user,body:{...body,id,nextGuideOffsetMm}});
  assert.equal((await patch('bob',66)).status,404);
  assert.equal((await patch('alice',-1)).status,400);
  const saved=await patch('alice',66);
  assert.equal(saved.status,200);
  assert.notEqual(saved.body.id,id);
  assert.equal((await api.get('alice',project.body.id)).body.document.data.drawerSlideSystem,old);
  assert.equal((await api.create('alice','Новая кухня')).body.document.data.drawerSlideSystem,'custom:'+saved.body.id+':dtc');
  const list=(await api.drawerSlideTypes('alice')).body.drawerSlideTypes;
  assert.equal(list.find((t:{id:string})=>t.id===id).nextGuideOffsetMm,58);
  assert.equal(list.find((t:{id:string})=>t.id===saved.body.id).nextGuideOffsetMm,66);
  assert.equal((await patch('alice',60)).status,404);
});

test('Grass and DTC edits stay private, copies are independent and original projects retain their system',async()=>{
  const {call}=await import('./helpers/api.mjs');
  const {PATCH}=await import('../app/api/drawer-slide-types/route');
  const {drawerPreset}=await import('../lib/drawer-presets');
  for(const key of ['grass','dtc'] as const){
    const preset=drawerPreset(key);
    assert.deepEqual([preset.firstGuideOffsetMm,preset.nextGuideOffsetMm,preset.floorOffsetMm],key==='grass'?[75,58,42.5]:[55,38,28]);
    assert.deepEqual([preset.bottomWidthReductionMm,preset.bottomDepthReductionMm,preset.rearWidthReductionMm],key==='grass'?[91,19,91]:[52,29,73]);
    await api.setDefaultDrawerSlideSystem('alice',key);
    const before=await api.create('alice',key);
    const patch=(body:unknown)=>call(PATCH,'/api/drawer-slide-types',{method:'PATCH',user:'alice',body});
    const r=await patch({...preset,nextGuideOffsetMm:65});
    assert.equal(r.status,200);
    assert.equal(r.body.builtin,key);
    assert.equal(r.body.hasMedium,key==='grass');
    assert.equal((await api.get('alice',before.body.id)).body.document.data.drawerSlideSystem,key);
    assert.equal((await api.create('alice','after')).body.document.data.drawerSlideSystem,'custom:'+r.body.id+':'+key);
    const copy=await api.createDrawerSlideType('alice',{...r.body,name:key+' copy',floorOffsetMm:30});
    assert.equal(copy.status,201);
    assert.equal(copy.body.builtin,undefined);
    assert.equal(copy.body.nextGuideOffsetMm,65);
    const changed=await patch({...r.body,firstGuideOffsetMm:79});
    assert.equal(changed.body.builtin,key);
    assert.equal(changed.body.firstGuideOffsetMm,79);
  }
  assert.deepEqual((await api.drawerSlideTypes('bob')).body.drawerSlideTypes,[]);
});
