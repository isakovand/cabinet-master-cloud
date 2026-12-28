import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileInputViewport,focusScrollDelta} from '../src/ui/mobile-input.js';
test('visual viewport reflects a keyboard that does not resize the layout viewport',()=>{
 const v=mobileInputViewport(844,410,0);
 assert.deepEqual(v,{height:410,top:0,bottom:410,keyboardInset:434});
 assert.equal(focusScrollDelta({top:300,bottom:342},v),0);
 assert.ok(focusScrollDelta({top:430,bottom:472},v)>0);
});
test('panned visual viewport uses its top offset; unobstructed input is not scrolled',()=>{
 const v=mobileInputViewport(844,360,230);
 assert.deepEqual(v,{height:360,top:230,bottom:590,keyboardInset:254});
 assert.equal(focusScrollDelta({top:300,bottom:344},v),0);
 assert.ok(focusScrollDelta({top:100,bottom:144},v)<0);
 assert.ok(focusScrollDelta({top:570,bottom:614},v)>0);
});
test('content-resizing keyboards do not add redundant bottom padding',()=>{
 assert.equal(mobileInputViewport(390,390,0).keyboardInset,0);
 assert.equal(focusScrollDelta({top:20,bottom:64},mobileInputViewport(390,390)),0);
});

test('focus stays on the original input while a keyboard shrinks and expands viewport',async()=>{
 const {bindMobileInputVisibility}=await import('../src/ui/mobile-input.js');
 const docEvents={},winEvents={},viewEvents={},classes=new Set(),vars=new Map(),callbacks=new Map();let seq=0;
 const style={setProperty:(k,v)=>vars.set(k,v),removeProperty:k=>vars.delete(k)};
 const root={clientHeight:844,style,classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}};
 let scrolls=0;
 const input={isConnected:true,disabled:false,readOnly:false,matches:()=>true,contains:()=>false,getBoundingClientRect:()=>({top:610,bottom:652,left:20,width:290,height:42}),scrollIntoView:()=>{scrolls++;}};
 const visual={height:844,offsetTop:0,addEventListener:(k,fn)=>viewEvents[k]=fn};
 const doc={documentElement:root,activeElement:null,addEventListener:(k,fn)=>docEvents[k]=fn,elementFromPoint:()=>input};
 const w={visualViewport:visual,innerHeight:844,matchMedia:()=>({matches:true}),addEventListener:(k,fn)=>winEvents[k]=fn,requestAnimationFrame:fn=>{callbacks.set(++seq,fn);return seq;},cancelAnimationFrame:i=>callbacks.delete(i),setTimeout:()=>++seq,clearTimeout:()=>{},scrollBy:()=>{}};
 input.closest=()=>null;
 bindMobileInputVisibility({windowRef:w,documentRef:doc});doc.activeElement=input;docEvents.focusin({target:input});
 const flush=()=>{for(const [id,fn] of [...callbacks]){callbacks.delete(id);fn();}};
 flush();assert.equal(scrolls,0);assert.ok(classes.has('is-mobile-input-active'));
 visual.height=420;viewEvents.resize();flush();assert.equal(scrolls,1);assert.equal(vars.get('--mobile-input-height'),'420px');assert.equal(doc.activeElement,input);
 visual.height=844;viewEvents.resize();assert.equal(classes.has('is-mobile-input-active'),false);assert.equal(doc.activeElement,input);
 docEvents.pointerdown({target:input});assert.ok(classes.has('is-mobile-input-active'));
});
