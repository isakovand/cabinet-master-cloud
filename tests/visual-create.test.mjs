import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVisualCreateDraft, describeVisualCreate, VISUAL_CREATE_PRESETS, visualProportions, visualPresetShares } from '../src/domain/visual-create.js';
import { collectCombinas, combinaInputDimensions, combinaOuterDimensions, modulesFromCombina, validateCombina } from '../src/domain/combina.js';
import { renderVisualCreateMarkup } from '../src/ui/features/visual-create.js';

const generate = draft => {
  let next = 0;
  return modulesFromCombina(draft, { id:'quick', thickness:16.5, makeModule() {return {id: 'm'+(++next), type:'cabinet', shelves_count:0};} });
};
test('preselected three columns are independent stacked modules and exact widths', () => {
  const desc = describeVisualCreate({name:'Спальня'},16.5), {draft} = desc;
  assert.deepEqual(desc.errors, []);
  assert.deepEqual(draft.columns.map(c=>c.width), [400,800,400]);
  assert.deepEqual(draft.columns.map(c=>c.rows), [[1400,1400],[1800,1000],[1300,1500]]);
  assert.deepEqual(visualProportions(draft), [25,50,25]);
  assert.deepEqual(visualPresetShares('three'),['1/4','1/2','1/4']);
  assert.deepEqual(desc.outer,{width:1600,height:2900,depth:580});
  const made=generate(draft); assert.equal(made.modules.length,6); assert.equal(made.voids.length,0);
  const group=collectCombinas(made.modules,made.voids)[0]; assert.equal(group.name,'Спальня'); assert.equal(group.height,2900);
  assert.equal(group.columns[1].cells[1].module.bottomModule,true);
  assert.equal(group.columns[1].cells[0].module.bottomModule,false);
});
test('opening basis deducts both strips and support; pad physical side extension is exactly 93mm', () => {
  const desc=describeVisualCreate({dimensionMode:'opening',preset:'one',baseMode:'pads',width:1600,height:2800,trimEnabled:true,trimSide:30,trimTop:30},16.5);
  assert.deepEqual(desc.errors,[]);
  assert.deepEqual(combinaInputDimensions(desc.draft),{width:1600,height:2800,depth:580});
  assert.equal(desc.draft.width,1540); assert.equal(desc.draft.height,2670);
  const made=generate(desc.draft); assert.equal(made.modules.length,1);
  const m=made.modules[0];assert.equal(m.openBottomRearRail,true);assert.equal(m.height_mm,2763);assert.equal(m.combina.base_mm,7);assert.equal(m.combina.extension_mm,93);
  assert.deepEqual(combinaOuterDimensions(collectCombinas(made.modules)[0]),{width:1600,height:2800,depth:580});
});
test('TV opening is a void and other presets create valid combinations, including custom and 1 column', () => {
  for(const preset of VISUAL_CREATE_PRESETS){
    const {draft, errors, moduleCount,openingCount}=describeVisualCreate({preset:preset.id,baseMode:'body',width:1800.1,height:2400.1},16.5);
    assert.deepEqual(errors,[],preset.id);
    assert.deepEqual(validateCombina(draft,16.5),[]);
    const made=generate(draft);
    assert.equal(made.modules.length,moduleCount);
    assert.equal(made.voids.length,openingCount);
    assert.equal(made.modules.some(m=>m.empty),false);
    assert.equal(draft.columns.length,preset.rows.length);
    if(preset.id==='tv') {assert.equal(openingCount,1);assert.equal(moduleCount,4);assert.equal(made.voids[0].combina.column,1);assert.equal(made.voids[0].height_mm,1200.1);}
    if(preset.id==='one'||preset.id==='custom')assert.equal(moduleCount,1);
    assert.equal(collectCombinas(made.modules,made.voids)[0].height,2400.1);
  }
});
test('width shares are editable, invalid dimensions, trim and name block creation', () => {
  const d=buildVisualCreateDraft({width:1000,preset:'two',shares:['35%','65%'],baseMode:'body'});
  assert.deepEqual(d.columns.map(c=>c.width),[350,650]);
  for(const options of [{name:' '},{width:''},{height:50},{depth:0},{trimEnabled:true,trimTop:301},{preset:'two',shares:['1/0','1']},{dimensionMode:'opening',width:50,trimEnabled:true}]) {
    assert.ok(describeVisualCreate(options,16.5).errors.length,JSON.stringify(options));
  }
});
test('wizard markup includes accessible controls, all presets and escapes a supplied name',()=>{
  const html=renderVisualCreateMarkup({...{name:'<x>"',width:1600,height:2800,depth:580,dimensionMode:'cabinet',baseMode:'legs',preset:'three',trimEnabled:false,trimSide:30,trimTop:30}});
  for(const p of VISUAL_CREATE_PRESETS) assert.ok(html.includes('data-value="'+p.id+'"'));
  assert.ok(html.includes('data-vc-submit'));assert.ok(html.includes('aria-live="polite"'));
  assert.ok(html.includes('&lt;x&gt;&quot;'));assert.ok(!html.includes('value="<x>"'));
  assert.ok(html.indexOf('vc-presets')<html.indexOf('vc-base-fields'));
});
