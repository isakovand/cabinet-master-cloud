// Android/iOS keyboards can shrink only the visual viewport, leaving CSS
// sticky/fixed elements sized to the old layout viewport. Never rebuild the
// editor or change the input's value in response to focus/keyboard events.
const editableSelector='input:not([type]),input[type="text"],input[type="number"],input[type="search"],input[type="tel"],input[type="email"],input[type="url"],input[type="password"],textarea,[contenteditable="true"]';

export function mobileInputViewport(layoutHeight, visualHeight, offsetTop=0) {
  const height=Math.max(1,Number(visualHeight)||Number(layoutHeight)||1);
  const top=Math.max(0,Number(offsetTop)||0);
  return {height,top,bottom:top+height,keyboardInset:Math.max(0,(Number(layoutHeight)||height)-(top+height))};
}
export function focusScrollDelta(rect,viewport,margin=12) {
  const top=viewport.top+margin,bottom=viewport.bottom-margin;
  if(rect.top>=top&&rect.bottom<=bottom)return 0;
  const middle=(top+bottom)/2;
  return Math.round((rect.top+rect.bottom)/2-middle);
}

export function bindMobileInputVisibility({windowRef=window,documentRef=document}={}) {
  const root=documentRef.documentElement, media=windowRef.matchMedia('(max-width: 760px), (max-width: 1024px) and (pointer: coarse)');
  const visual=windowRef.visualViewport;
  let active=null,frame=0,settle=0,blurTimer=0,lastHeight=0,lastTop=0,baselineHeight=0,keyboardOpened=false;
  const isEditable=node=>node?.matches?.(editableSelector)&&!node.disabled&&!node.readOnly&&node.isConnected;
  const viewport=()=>mobileInputViewport(root.clientHeight,visual?.height||windowRef.innerHeight,visual?.offsetTop||0);
  function updateViewport(v){
    root.style.setProperty('--mobile-input-height',`${v.height}px`);
    root.style.setProperty('--mobile-input-top',`${v.top}px`);
    root.style.setProperty('--mobile-input-inset',`${v.keyboardInset}px`);
    lastHeight=v.height;lastTop=v.top;
  }
  function clear(){
    active=null;lastHeight=0;lastTop=0;baselineHeight=0;keyboardOpened=false;
    root.classList.remove('is-mobile-input-active');
    for(const key of ['--mobile-input-height','--mobile-input-top','--mobile-input-inset'])root.style.removeProperty(key);
    if(frame)windowRef.cancelAnimationFrame(frame);frame=0;
    windowRef.clearTimeout(settle);windowRef.clearTimeout(blurTimer);
  }
  function keepVisible(){
    frame=0;
    if(!media.matches||!isEditable(active)||documentRef.activeElement!==active){clear();return;}
    const v=viewport();updateViewport(v);
    const rect=active.getBoundingClientRect(),gap=focusScrollDelta(rect,v);
    const centerX=rect.left+rect.width/2,centerY=rect.top+rect.height/2;
    const hit=documentRef.elementFromPoint(centerX,centerY);
    const obscured=hit&&hit!==active&&!active.contains(hit);
    if(gap||obscured){
      // This also scrolls the inner modal or creation wizard, not just body.
      active.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      const after=active.getBoundingClientRect(),rest=focusScrollDelta(after,v);
      if(rest&&!active.closest('dialog,.modal-panel,.cloud-modal-backdrop,.visual-history-panel'))windowRef.scrollBy({top:rest,behavior:'instant'});
    }
  }
  function schedule(){if(frame)windowRef.cancelAnimationFrame(frame);frame=windowRef.requestAnimationFrame(keepVisible);}
  function activate(node){
    if(!media.matches||!isEditable(node))return;
    windowRef.clearTimeout(blurTimer);windowRef.clearTimeout(settle);
    const v=viewport();
    if(!active){baselineHeight=v.height;keyboardOpened=v.keyboardInset>100;}
    active=node;updateViewport(v);root.classList.add('is-mobile-input-active');
    schedule();
    // Some devices report final keyboard geometry after the focus event.
    settle=windowRef.setTimeout(schedule,280);
  }
  function release(){
    windowRef.clearTimeout(blurTimer);
    blurTimer=windowRef.setTimeout(()=>{const node=documentRef.activeElement;if(media.matches&&isEditable(node))activate(node);else clear();},100);
  }
  function resize(){
    if(!active)return;
    if(!media.matches||!isEditable(active)){clear();return;}
    const next=viewport();
    if(next.keyboardInset>100||baselineHeight-next.height>100)keyboardOpened=true;
    // Android Back can close the keyboard while leaving the input focused.
    if(keyboardOpened&&next.keyboardInset<70&&next.height>=baselineHeight-50){clear();return;}
    if(Math.abs(next.height-lastHeight)>1||Math.abs(next.top-lastTop)>1){updateViewport(next);schedule();}
  }
  documentRef.addEventListener('focusin',e=>{if(isEditable(e.target))activate(e.target);});
  documentRef.addEventListener('focusout',()=>{if(active)release();});
  documentRef.addEventListener('pointerdown',e=>{if(!active&&documentRef.activeElement===e.target&&isEditable(e.target))activate(e.target);},{passive:true});
  // A committing field may be removed by the editor's rerender; browsers
  // do not always dispatch focusout for removed nodes.
  documentRef.addEventListener('change',()=>{if(active)windowRef.setTimeout(()=>{if(active&&(!active.isConnected||documentRef.activeElement!==active))release();},0);},true);
  // Do not respond to normal page scrolling: users can look around while typing.
  visual?.addEventListener('resize',resize,{passive:true});
  visual?.addEventListener('scroll',resize,{passive:true});
  windowRef.addEventListener('resize',resize,{passive:true});
  media.addEventListener?.('change',()=>{if(!media.matches)clear();else if(isEditable(documentRef.activeElement))activate(documentRef.activeElement);});
  if(isEditable(documentRef.activeElement))activate(documentRef.activeElement);
}
