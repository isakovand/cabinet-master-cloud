import { collectCombinas, combinaDepth, draftFromCombina, splitDimension, validateCombina, combinaInputDimensions, distributeCombinaWidths, setCombinaInputWidth, setCombinaInputHeight, combinaBaseMode, combinaColumnBase, combinaBodyExtension, combinaColumnOuterHeight, combinaDraftOuterHeight, COMBINA_BASE_HEIGHTS, combinaColumnHeight, combinaDraftHeight, setCombinaColumnHeight, sanitizeCombinaTrim, combinaOuterDimensions, combinaRowDepth, combinaDraftDepth, combinaRowPreviewOptions, setCombinaRowOption, combinaBaseOptions } from "../../domain/combina.js";
import { hasBottomPanel, canEditBottomPanel, rearRailCount } from "../../domain/cabinet-base.js";
import { renderCombinaSvg } from "../../renderers/combina-svg.js";
import { applyTrimField, renderTrimFields } from "./trim-fields.js";
import { escapeHtml } from "../html.js";
import { round1 } from "../../utils.js";

const numberField = (label,value,attrs) => `<label class="field"><span>${label}</span><input type="number" min="0.1" step="0.1" value="${escapeHtml(value)}" ${attrs}/></label>`;

function renderBaseChoice(draft,col,i) {
  const mode=combinaColumnBase(draft,col);
  return `<label class="field combina-slot-base"><span>Тип опоры</span><select data-combo-base="${i}">${combinaBaseOptions(mode).map(([v,label])=>`<option value="${v}" ${v===mode?"selected":""}>${label}</option>`).join("")}</select><small data-combo-outer-height="${i}">Колонка с основанием: ${combinaColumnOuterHeight(draft,col)} мм</small></label>`;
}

function renderRowConstruction(draft,col,i,j) {
  const opts=combinaRowPreviewOptions(draft,col,j),key=`${i}:${j}`;
  const fixedBottom=!canEditBottomPanel(opts);
  const back=opts.backPanelEnabled===true?"on":opts.backPanelEnabled===false?"off":"inherit";
  const option=(value,label,selected)=>`<option value="${value}" ${value===selected?"selected":""}>${label}</option>`;
  return `<div class="combina-row-construction">
    <label class="field"><span>Задняя стенка</span><select data-combo-back="${key}">${[["inherit","По проекту"],["on","Есть"],["off","Без задника"]].map(([v,l])=>option(v,l,back)).join("")}</select></label>
    <label class="field"><span>Дно корпуса</span><select data-combo-bottom="${key}" ${fixedBottom?"disabled":""}>${[["on","Есть"],["off","Без дна"]].map(([v,l])=>option(v,l,hasBottomPanel(opts)?"on":"off")).join("")}</select>${fixedBottom?'<small>Подпятник: дно отсутствует.</small>':opts.bottomModule&&!hasBottomPanel(opts)?'<small>Предусмотрите отдельное крепление ножек.</small>':""}</label>
    ${j===0?renderBaseChoice(draft,col,i):""}
    ${hasBottomPanel(opts)?"":`<label class="field combina-row-rails"><span>Задние планки · 100 мм</span><select data-combo-rails="${key}">${[["0","Без планок"],["1","Одна нижняя"],["2","Две: нижняя и верхняя"]].map(([v,l])=>option(v,l,String(rearRailCount(opts)))).join("")}</select></label>`}
  </div>`;
}

export function renderCombinaEditorFields(draft, selectedColumn=0, selectedRow=0, settingsOpen=true) {
  const dims=combinaInputDimensions(draft), opening=draft.dimensionMode==="opening";
  return `<nav class="combina-column-tabs" aria-label="Колонки слева направо">${draft.columns.map((c,i)=>`<button type="button" class="combina-column-tab" data-combo-select-column="${i}" aria-pressed="${i===selectedColumn}"><strong>Кол. ${i+1}</strong><span data-combo-tab-width="${i}">${escapeHtml(c.width)} мм</span></button>`).join("")}</nav>
  <details class="combina-general-settings" ${settingsOpen?"open":""}><summary>Габариты и планки <strong data-combo-summary>${dims.width} × ${dims.height} мм</strong></summary>
  <div class="combina-dimensions">
    <label class="field"><span>Задать габариты</span><select data-combo-dimension-mode><option value="cabinet" ${!opening?"selected":""}>Шкаф</option><option value="opening" ${opening?"selected":""}>Проём</option></select></label>
    <label class="field"><span>Название</span><input type="text" maxlength="80" data-combo-name value="${escapeHtml(draft.name)}"/></label>
    ${numberField(opening?"Ширина проёма, мм":"Ширина шкафов, мм",dims.width,'data-combo-total="width"')}
    ${numberField(opening?"Высота проёма от пола, мм":"Высота шкафов без основания, мм",dims.height,'data-combo-total="height"'+(draft.differentHeights&&!opening?' readonly':""))}
    ${numberField("Общая глубина по умолчанию, мм",draft.depth,'data-combo-total="depth"')}
  </div><small class="combina-dimension-note">${opening?"Из проёма вычитаются боковые и верхняя планки, по высоте также учитывается основание.":"Планки и основание добавляются к габаритам шкафов."}</small><div class="combina-overall-height"><strong>Общая высота от пола: <span data-combo-overall-height>${combinaDraftOuterHeight(draft)}</span> мм</strong></div><div class="combina-base-controls">

    <label class="checkbox"><input type="checkbox" data-combo-different ${draft.differentHeights?"checked":""}/> Разные высоты</label>
  </div><section class="combina-trim-controls">
    <label class="checkbox"><input type="checkbox" data-combo-trim ${draft.trim?.enabled?"checked":""}/> Закрывные планки</label>
    ${draft.trim?.enabled ? `<div data-combo-trim-fields>${renderTrimFields(draft.trim,draft.fronts?.outer.thickness_mm)}
      ${draft.differentHeights?`<label class="field"><span>Верхний контур</span><select data-combo-trim-mode><option value="straight" ${draft.trim.mode!=="stepped"?"selected":""}>Одна линия</option><option value="stepped" ${draft.trim.mode==="stepped"?"selected":""}>По ступеням</option></select></label>`:""}
      </div><small>Верхняя планка по ширине шкафов, боковые от пола до её верхнего края. Размеры планок попадают в список фасадов изделия.</small>`:""}
  </section></details>
  <div class="combina-actions combina-column-actions"><button class="button button-primary" type="button" data-combo-action="add-column">+ Колонка</button><button class="button button-light" type="button" data-combo-action="equal-columns">Равные ширины</button></div>
  <div class="combina-editor-columns">
  ${draft.columns.map((col,i)=>`<section class="combina-column ${i===selectedColumn?"is-selected":""}" data-combo-col="${i}">
    <div class="combina-column-heading"><strong>Колонка ${i+1}</strong>${draft.columns.length>1?`<button class="button button-light" type="button" data-combo-action="remove-column" data-index="${i}" aria-label="Удалить колонку ${i+1}">− Колонка</button>`:""}</div>
    <div class="combina-width-control">${numberField(`Ширина колонки ${i+1}, мм`,col.width,`data-combo-width="${i}"`)}
    <label class="checkbox"><input type="checkbox" data-combo-width-lock="${i}" ${col.widthLocked?"checked":""}/> Фиксировать ширину</label><label class="field"><span>Доля свободной ширины</span><input type="text" maxlength="24" data-combo-share="${i}" value="${escapeHtml(col.widthShare??"")}" placeholder="1 или 1/4" title="Например 1/4, 1/2, 1/4"/></label><small data-combo-width-status="${i}">${col.widthLocked?"Фиксированная":"Авто · от остатка"}</small></div>
    ${draft.differentHeights?numberField("Высота шкафов в колонке",combinaColumnHeight(col),`data-combo-column-height="${i}"`):""}
    <nav class="combina-row-tabs" aria-label="Шкафы снизу вверх">${col.rows.map((h,j)=>`<button type="button" class="combina-column-tab" data-combo-select-row="${i}:${j}" aria-pressed="${i===selectedColumn&&j===selectedRow}"><strong>${col.emptyRows?.[j]?"Проём":"Шкаф"} ${j+1}</strong><span data-combo-row-tab="${i}:${j}">${h} мм</span></button>`).join("")}</nav>
    <div class="combina-row-list">${col.rows.map((h,j)=>`<div class="combina-slot ${i===selectedColumn&&j===selectedRow?"is-selected":""}" data-combo-slot="${i}:${j}">
      <div class="combina-slot-context">
        <div class="combina-slot-title"><strong>Кол. ${i+1} · ${col.emptyRows?.[j]?"Проём":"Шкаф"} ${j+1}</strong><span>${j===0?"Нижний":"Уровень "+(j+1)}${!col.emptyRows?.[j]&&col.rowIds?.[j]? ` · ${escapeHtml(col.rowIds[j])}`:""}</span></div>
        ${i===selectedColumn&&j===selectedRow?`<div class="combina-slot-locator"><small>В изделии</small><span data-combo-locator></span></div>`:""}
      </div>
      ${`<button class="combina-slot-remove" type="button" aria-label="Удалить ${col.emptyRows?.[j]?"проём":"шкаф"} ${j+1}" title="Удалить" data-combo-action="remove-row" data-index="${i}" data-row="${j}" ${col.rows.length===1&&draft.columns.length===1?"disabled":""}>×</button>`}
      ${numberField("Высота, мм",h,`data-combo-height="${i}:${j}"`)}
      ${!col.emptyRows?.[j]?numberField("Своя глубина, мм",col.rowDepths?.[j]??"",`data-combo-depth="${i}:${j}" placeholder="${escapeHtml(draft.depth)}" title="Пустое поле: общая глубина"`):""}
      ${j===0?`<small data-combo-body="${i}">${col.emptyRows?.[0]?"Проём":"Корпус"}: ${round1(Number(h)+(draft.heightModel==="body"?combinaBodyExtension(draft,col):-COMBINA_BASE_HEIGHTS[combinaColumnBase(draft,col)]))} мм</small>`:""}
      <label class="checkbox"><input type="checkbox" data-combo-empty="${i}:${j}" ${col.emptyRows?.[j]?"checked":""}/> Проём · без корпуса</label>
      ${!col.emptyRows?.[j]?renderRowConstruction(draft,col,i,j):j===0?renderBaseChoice(draft,col,i):""}
      ${!col.emptyRows?.[j]?`<div class="combina-cell-tools"><button type="button" class="button button-light combina-back-columns" data-combo-action="back-columns">К колонкам</button><button type="button" class="button button-light" data-combo-open="main" title="Сохранить разбивку и открыть корпус" data-index="${i}" data-row="${j}">Корпус</button><button type="button" class="button button-light" data-combo-open="shelves" title="Сохранить разбивку и открыть присадку" data-index="${i}" data-row="${j}">Присадка</button><button type="button" class="button button-light" data-combo-open="drawers" title="Сохранить разбивку и открыть ящики" data-index="${i}" data-row="${j}">Ящики</button></div>`:""}
      </div>`).join("")}</div>
    <div class="combina-actions combina-add-actions"><button class="button button-light" type="button" data-combo-action="add-row" data-index="${i}">+ Шкаф</button><button class="button button-light" type="button" data-combo-action="add-opening" data-index="${i}">+ Проём</button>
    <button class="button button-light" type="button" data-combo-action="equal-rows" data-index="${i}">Поровну</button></div>

  </section>`).join("")}</div>`;
}

function draftPreviewGroup(draft) {
  const modules = draft.columns.flatMap((col,i)=>col.rows.map((h,j)=>{
    const baseMode=combinaColumnBase(draft,col),empty=col.emptyRows?.[j]===true,base_mm=j===0?COMBINA_BASE_HEIGHTS[baseMode]:0;
    return {...combinaRowPreviewOptions(draft,col,j),id:`${i+1}.${j+1}`,width_mm:Math.max(0.1,Number(col.width)||0),height_mm:Math.max(0,(draft.heightModel==="body"?Number(h)+(j===0?combinaBodyExtension(draft,col):0):Number(h)-base_mm)||0),
      depth_mm:(empty?Number(draft.depth):combinaRowDepth(draft,col,j))||0,empty,combina:{id:"preview",name:draft.name,column:i,row:col.rows.length-1-j,defaultDepth_mm:Number(draft.depth),
      ...(baseMode!=="legacy"?{baseMode,base_mm}:{}),...(j===0&&combinaBodyExtension(draft,col)?{extension_mm:combinaBodyExtension(draft,col)}:{}),...(draft.differentHeights?{differentHeights:true}:{}),...(sanitizeCombinaTrim(draft.trim)?{trim:sanitizeCombinaTrim(draft.trim)}:{})}};
  }));
  return collectCombinas(modules.filter(m=>!m.empty),modules.filter(m=>m.empty))[0];
}
function draftSelectedId(draft,i,j) {
  return draft.columns[i]?.emptyRows?.[j] ? `void:preview:${i}:${draft.columns[i].rows.length-1-j}` : `${i+1}.${j+1}`;
}
export function previewDraft(draft, thickness, selectedColumn, selectedRow, compact=false) {
  const group=draftPreviewGroup(draft);
  return group ? renderCombinaSvg(group,{thickness,interactive:!compact,compact,selectedId:draftSelectedId(draft,selectedColumn,selectedRow)}) : "";
}

export function openCombinaEditor({ documentRef, group, thickness, onSave }) {
  const draft=draftFromCombina(group,{bottomUp:true});
  const modal=documentRef.createElement("div");
  modal.className="modal-backdrop combina-modal";
  modal.innerHTML=`<section class="modal-panel combina-modal-panel" role="dialog" aria-modal="true" aria-labelledby="combina-title">
    <header class="modal-head"><div><h2 id="combina-title">${group?"Редактор «Комбина»":"Новая комбина"}</h2><p>Выберите колонку или нажмите на шкаф на схеме.</p></div><button class="button button-light combina-gabarit-button" type="button" data-combo-global>Габариты</button><button class="icon-button" type="button" data-combo-close aria-label="Закрыть">×</button></header>
    <form class="combina-editor-form"><div class="combina-editor-preview" data-combo-preview></div><div class="combina-editor-fields" data-combo-fields></div>
      <p class="combina-status" data-combo-status aria-live="polite"></p>
      <div class="modal-form-actions"><button class="button button-light" type="button" data-combo-close>Отмена</button><button class="button button-primary" type="submit">${group?"Сохранить конструкцию":"Создать корпуса"}</button></div></form></section>`;
  documentRef.body.appendChild(modal);
  const fields=modal.querySelector("[data-combo-fields]"), form=modal.querySelector("form");
  const status=modal.querySelector("[data-combo-status]"), submit=form.querySelector('[type="submit"]');
  let selectedColumn=0, selectedRow=0;
  let settingsOpen=false;
  const close=()=>modal.remove();
  const select=(i,j=0,focusModule=false)=>{
    if(!draft.columns[i])return;
    selectedColumn=i;selectedRow=Math.max(0,Math.min(j,draft.columns[i].rows.length-1));
    render();
    const tab=fields.querySelector(`[data-combo-select-column="${i}"]`);
    const rail=tab?.parentElement;
    if(rail&&tab){if(tab.offsetLeft<rail.scrollLeft)rail.scrollLeft=tab.offsetLeft;else if(tab.offsetLeft+tab.offsetWidth>rail.scrollLeft+rail.clientWidth)rail.scrollLeft=tab.offsetLeft+tab.offsetWidth-rail.clientWidth;}
    if(focusModule&&documentRef.defaultView?.matchMedia("(max-width:760px)").matches)
      fields.querySelector(".combina-slot.is-selected")?.scrollIntoView({block:"start",behavior:"smooth"});
  };
  const preserveOpening=fn=>{
    const dims=combinaInputDimensions(draft);
    fn();
    if(draft.dimensionMode==="opening"){
      const after=combinaInputDimensions(draft);
      if(after.width!==dims.width)setCombinaInputWidth(draft,dims.width);
      if(after.height!==dims.height)setCombinaInputHeight(draft,dims.height);
    }
  };
  const update=()=>{
    const errors=validateCombina(draft,thickness);
    const dims=combinaInputDimensions(draft);
    for(const key of ["width","height"]){
      const total=fields.querySelector(`[data-combo-total="${key}"]`);
      if(total&&total!==documentRef.activeElement)total.value=dims[key];
    }
    const summary=fields.querySelector("[data-combo-summary]");if(summary)summary.textContent=`${dims.width} × ${dims.height} мм`;
    draft.columns.forEach((col,i)=>{
      const input=fields.querySelector(`[data-combo-width="${i}"]`);
      if(input&&input!==documentRef.activeElement)input.value=col.width;
      const check=fields.querySelector(`[data-combo-width-lock="${i}"]`);if(check)check.checked=!!col.widthLocked;
      const hint=fields.querySelector(`[data-combo-width-status="${i}"]`);if(hint)hint.textContent=col.widthLocked?"Фиксированная":"Авто · от остатка";
      const tab=fields.querySelector(`[data-combo-tab-width="${i}"]`);if(tab)tab.textContent=`${col.width} мм`;
      col.rows.forEach((h,j)=>{const el=fields.querySelector(`[data-combo-row-tab="${i}:${j}"]`);if(el)el.textContent=`${h} мм`;});
    });
    if(draft.differentHeights){
      fields.querySelectorAll("[data-combo-column-height]").forEach(input=>{
        if(input!==documentRef.activeElement)input.value=combinaColumnHeight(draft.columns[Number(input.dataset.comboColumnHeight)]);
      });
    }
    fields.querySelectorAll("[data-combo-body]").forEach(hint=>{
      const col=draft.columns[Number(hint.dataset.comboBody)];
      hint.textContent=`${col.emptyRows?.[0]?"Проём":"Корпус"}: ${round1(Number(col.rows[0])+(draft.heightModel==="body"?combinaBodyExtension(draft,col):-COMBINA_BASE_HEIGHTS[combinaColumnBase(draft,col)]))} мм`;
    });
    fields.querySelectorAll("[data-combo-depth]").forEach(input=>{input.placeholder=draft.depth;});
    const overall=fields.querySelector("[data-combo-overall-height]");if(overall)overall.textContent=combinaDraftOuterHeight(draft);
    fields.querySelectorAll("[data-combo-outer-height]").forEach(hint=>{hint.textContent=`С основанием: ${combinaColumnOuterHeight(draft,draft.columns[Number(hint.dataset.comboOuterHeight)])} мм`;});
    submit.disabled=!!errors.length;
    const outer=combinaOuterDimensions({width:Number(draft.width)||0,height:combinaDraftOuterHeight(draft),depth:combinaDraftDepth(draft),trim:draft.trim});
    status.textContent= errors.length?errors.join(" "):`${draft.columns.length} кол. · ${draft.columns.reduce((a,c)=>a+c.rows.filter((_,j)=>!c.emptyRows?.[j]).length,0)} корпусов · проёмов: ${draft.columns.reduce((a,c)=>a+c.rows.filter((_,j)=>c.emptyRows?.[j]).length,0)} · Шкафы: ${draft.width} × ${combinaDraftHeight(draft)} × ${combinaDraftDepth(draft)} мм. Общая высота от пола: ${combinaDraftOuterHeight(draft)} мм.${draft.trim?.enabled?` С планками: ${outer.width} × ${outer.height} мм.`:""}`;
    status.classList.toggle("is-error",!!errors.length);
    const previewGroup=draftPreviewGroup(draft);
    const selectedId=draftSelectedId(draft,selectedColumn,selectedRow);
    modal.querySelector("[data-combo-preview]").innerHTML=previewGroup?renderCombinaSvg(previewGroup,{thickness,interactive:true,selectedId}):"";
    const locator=fields.querySelector("[data-combo-locator]");
    if(locator)locator.innerHTML=previewGroup?renderCombinaSvg(previewGroup,{thickness,compact:true,selectedId}):"";
    fields.querySelectorAll("[data-combo-open]").forEach(b=>b.disabled=!!errors.length);
  };
  const render=()=>{
    const details=fields.querySelector(".combina-general-settings");if(details)settingsOpen=details.open;
    selectedColumn=Math.min(selectedColumn,draft.columns.length-1);
    selectedRow=Math.min(selectedRow,draft.columns[selectedColumn].rows.length-1);
    const oldScroll=fields.querySelector(".combina-column-tabs")?.scrollLeft??0;
    fields.innerHTML=renderCombinaEditorFields(draft,selectedColumn,selectedRow,settingsOpen);
    const rail=fields.querySelector(".combina-column-tabs");rail.scrollLeft=oldScroll;
    const active=rail.querySelector("[aria-pressed=true]");if(active){if(active.offsetLeft<rail.scrollLeft)rail.scrollLeft=active.offsetLeft;else if(active.offsetLeft+active.offsetWidth>rail.scrollLeft+rail.clientWidth)rail.scrollLeft=active.offsetLeft+active.offsetWidth-rail.clientWidth;}
    update();
  };
  const preview=modal.querySelector("[data-combo-preview]");
  const selectCell=e=>{const target=e.target.closest("[data-combina-module]");if(!target)return;const [i,j]=target.dataset.combinaModule.split(".").map(n=>Number(n)-1);select(i,j,true);};
  preview.addEventListener("click",selectCell);
  preview.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();selectCell(e);}});
  modal.querySelectorAll("[data-combo-close]").forEach(b=>b.addEventListener("click",close));
  modal.querySelector("[data-combo-global]").addEventListener("click",()=>{
    const details=fields.querySelector(".combina-general-settings");
    if(details){details.open=true;details.scrollIntoView({block:"start",behavior:"smooth"});}
  });
  modal.addEventListener("keydown",e=>{if(e.key==="Escape")close();});
  fields.addEventListener("input",event=>{
    const el=event.target;
    if(el.type==="checkbox"||el.tagName==="SELECT")return;
    if(el.hasAttribute("data-combo-name")) draft.name=el.value;
    else if(el.hasAttribute("data-combo-width")) {
      const col=draft.columns[Number(el.dataset.comboWidth)];col.width=el.value;col.widthLocked=true;distributeCombinaWidths(draft);
    }
    else if(el.hasAttribute("data-combo-share")) {
      const col=draft.columns[Number(el.dataset.comboShare)];col.widthShare=el.value;col.widthLocked=false;distributeCombinaWidths(draft);
    }
    else if(el.hasAttribute("data-combo-height")) {const [i,j]=el.dataset.comboHeight.split(":").map(Number);draft.columns[i].rows[j]=el.value;}
    else if(el.hasAttribute("data-combo-depth")) {const [i,j]=el.dataset.comboDepth.split(":").map(Number);const col=draft.columns[i];col.rowDepths=col.rows.map((_,k)=>k===j?(el.value===""?null:el.value):col.rowDepths?.[k]??null);}
    else if(el.hasAttribute("data-combo-total")) {
      const key=el.dataset.comboTotal;
      if(key==="width")setCombinaInputWidth(draft,el.value);
      else if(key==="height"){return;}
      else draft[key]=el.value;
    }
    else if(el.closest("[data-combo-trim-fields]")&&draft.trim) preserveOpening(()=>applyTrimField(draft.trim,el,draft.fronts?.outer.thickness_mm));
    update();
  });
  fields.addEventListener("change",event=>{
    for(const [attribute,key] of [["comboBack","backPanelEnabled"],["comboBottom","bottomPanelEnabled"],["comboRails","rearRailCount"]]){
      if(event.target.dataset[attribute]===undefined)continue;
      const [i,j]=event.target.dataset[attribute].split(":").map(Number);
      const col=draft.columns[i],value=event.target.value;
      setCombinaRowOption(col,j,key,key==="rearRailCount"?Number(value):value==="off"?false:value==="on"&&key==="backPanelEnabled"?true:null);
      render();return;
    }
    if(event.target.hasAttribute("data-combo-dimension-mode")){
      draft.dimensionMode=event.target.value;render();return;
    }
    if(event.target.hasAttribute("data-combo-width-lock")){
      draft.columns[Number(event.target.dataset.comboWidthLock)].widthLocked=event.target.checked;
      distributeCombinaWidths(draft);render();return;
    }
    if(event.target.closest("[data-combo-trim-fields]")&&!event.target.hasAttribute("data-combo-trim-mode")){
      if(event.target.type==="number")return;
      preserveOpening(()=>applyTrimField(draft.trim,event.target,draft.fronts?.outer.thickness_mm));
      render();return;
    }
    if(event.target.hasAttribute("data-combo-trim")){
      preserveOpening(()=>{
        if(event.target.checked)draft.trim={enabled:true,side_mm:30,top_mm:30,mode:draft.differentHeights?"stepped":"straight"};
        else delete draft.trim;
      });
      render();return;
    }
    if(event.target.hasAttribute("data-combo-trim-mode")){
      draft.trim.mode=event.target.value;update();return;
    }
    if(event.target.hasAttribute("data-combo-base")){
      draft.columns[Number(event.target.dataset.comboBase)].baseMode=event.target.value;render();return;
    }
    if(event.target.hasAttribute("data-combo-different")){
      draft.differentHeights=event.target.checked;
      if(!draft.differentHeights){
        draft.height=Math.max(...draft.columns.map(combinaColumnHeight));
        draft.columns.forEach(col=>setCombinaColumnHeight(col,draft.height));
      }
      render();return;
    }
    if(event.target.hasAttribute("data-combo-column-height")){
      const col=draft.columns[Number(event.target.dataset.comboColumnHeight)];
      setCombinaColumnHeight(col,Number(event.target.value));render();return;
    }
    if(event.target.hasAttribute("data-combo-empty")){
      const [i,j]=event.target.dataset.comboEmpty.split(":").map(Number);
      const col=draft.columns[i];
      col.emptyRows=col.rows.map((_,k)=>k===j?event.target.checked:!!col.emptyRows?.[k]);
      render();
      return;
    }
    if(event.target.hasAttribute("data-combo-height")){
      if(!draft.differentHeights){
        const [i,j]=event.target.dataset.comboHeight.split(":").map(Number);
        const col=draft.columns[i];
        if(j===col.rows.length-1){
          draft.height=combinaColumnHeight(col);
          draft.columns.forEach((c,k)=>{if(k!==i)setCombinaColumnHeight(c,draft.height);});
        }else setCombinaColumnHeight(col,Number(draft.height));
        fields.querySelectorAll("[data-combo-height]").forEach(input=>{const [ci,rj]=input.dataset.comboHeight.split(":").map(Number);if(input!==documentRef.activeElement)input.value=draft.columns[ci].rows[rj];});
        update();return;
      }
      update();return;
    }
    const key=event.target.dataset.comboTotal;
    const val=Number(event.target.value);
    if(!(val>0)||!Number.isFinite(val))return;
    if(key==="width")setCombinaInputWidth(draft,val);
    else if(key==="height"){
      setCombinaInputHeight(draft,val);
      fields.querySelectorAll("[data-combo-height]").forEach(input=>{const [i,j]=input.dataset.comboHeight.split(":").map(Number);input.value=draft.columns[i].rows[j];});
    }else return;
    update();
  });
  form.addEventListener("click",event=>{
    const rowTab=event.target.closest("[data-combo-select-row]");
    if(rowTab){const [i,j]=rowTab.dataset.comboSelectRow.split(":").map(Number);select(i,j,true);return;}
    const tab=event.target.closest("[data-combo-select-column]");
    if(tab){select(Number(tab.dataset.comboSelectColumn));return;}
    const open=event.target.closest("[data-combo-open]");
    if(open){
      if(validateCombina(draft,thickness).length)return;
      if(onSave(draft,{column:Number(open.dataset.index),row:Number(open.dataset.row),page:open.dataset.comboOpen})!==false)close();
      return;
    }
    const button=event.target.closest("[data-combo-action]");if(!button)return;
    const action=button.dataset.comboAction, i=Number(button.dataset.index);
    if(action==="back-columns"){fields.querySelector(".combina-column-tabs")?.scrollIntoView({block:"start",behavior:"smooth"});return;}
    if(action==="add-column"&&draft.columns.length<24){
      draft.columns.push({width:0,widthLocked:false,rows:[combinaDraftHeight(draft)],baseMode:"legs",rowIds:[null]});
      distributeCombinaWidths(draft);selectedColumn=draft.columns.length-1;selectedRow=0;
    }else if(action==="remove-column"&&draft.columns.length>1){
      draft.columns.splice(i,1);distributeCombinaWidths(draft);selectedColumn=Math.min(i,draft.columns.length-1);selectedRow=0;
    }else if(action==="equal-columns"){
      draft.columns.forEach(c=>{c.widthLocked=false;delete c.widthShare;});distributeCombinaWidths(draft);
    }else if(draft.columns[i]){
      const rows=draft.columns[i].rows;
      if((action==="add-row"||action==="add-opening")&&rows.length<24){const parts=splitDimension(Number(rows.at(-1)),2);if(parts.length){
        const col=draft.columns[i];const last=!!col.emptyRows?.[rows.length-1];
        col.emptyRows=rows.map((_,k)=>!!col.emptyRows?.[k]);
        col.emptyRows.splice(rows.length-1,1,last,action==="add-opening");
        rows.splice(rows.length-1,1,...parts);
        if(col.rowIds)col.rowIds.push(null);
        if(col.rowDepths)col.rowDepths.push(null);if(col.rowOptions)col.rowOptions.push({});selectedColumn=i;selectedRow=rows.length-1;
      }}
      if(action==="remove-row"&&rows.length===1&&draft.columns.length>1){draft.columns.splice(i,1);distributeCombinaWidths(draft);selectedColumn=Math.min(i,draft.columns.length-1);selectedRow=0;}
      if(action==="remove-row"&&rows.length>1){selectedColumn=i;const col=draft.columns[i],j=Number(button.dataset.row);if(Number.isInteger(j)&&j>=0&&j<rows.length){const [h]=rows.splice(j,1);col.emptyRows?.splice(j,1);col.rowIds?.splice(j,1);col.rowDepths?.splice(j,1);col.rowOptions?.splice(j,1);const neighbor=Math.max(0,j-1);rows[neighbor]=round1(Number(rows[neighbor])+Number(h));selectedRow=neighbor;}}
      if(action==="equal-rows") draft.columns[i].rows=splitDimension(draft.differentHeights?combinaColumnHeight(draft.columns[i]):Number(draft.height),rows.length);
    }
    render();
  });
  form.addEventListener("submit",e=>{
    e.preventDefault();const errors=validateCombina(draft,thickness);
    if(errors.length){update();return;}
    if(onSave(draft)!==false)close();
  });
  render();
  return modal;
}

function outerLabel(group) {
  const outer=combinaOuterDimensions(group);
  return group.trim?.enabled||outer.width!==group.width?` · ${group.trim?.enabled?"с планками":"со щитом"} ${outer.width} × ${outer.height}`:"";
}
export function renderCombinaOverviews({ host, groups, thickness, geometry, viewMode, renderIsometric, renderFronts, renderFrontTable, onFronts, onFrontsSheet, fronts3d = false, onFronts3d, onViewChange, onBlocks, onPicture, onEdit, onOpen, onDissolve, onRename, onDelete }) {
  if(!host)return;
  host.innerHTML=groups.map(group=>`<article class="combina-overview">
    <div class="combina-overview-head"><div class="combina-overview-title"><h3>${escapeHtml(group.name)}</h3><small>${group.width} × ${group.height} × ${combinaDepth(group)} мм${outerLabel(group)} · ${group.modules.length} корпусов${group.voids?.length? ` · проёмов: ${group.voids.length}`:""}</small></div>
    <div class="combina-actions"><button type="button" class="button ${group.fronts?"button-light":"button-primary"}" data-combo-fronts="${escapeHtml(group.id)}">Двери и фасады</button>${group.fronts?`<button type="button" class="button button-light" data-combo-fronts-sheet="${escapeHtml(group.id)}">Лист фасадов</button>`:""}<button type="button" class="button button-light" data-combo-rename aria-expanded="false">Переименовать</button>${group.free?"":`<button type="button" class="button button-light" data-combo-edit="${escapeHtml(group.id)}">Разбивка</button>`}<button type="button" class="button button-light" data-combo-blocks="${escapeHtml(group.id)}">Блоки</button><button type="button" class="button button-light" data-combo-picture="${escapeHtml(group.id)}">Картинка</button><button type="button" class="button button-light" data-combo-dissolve="${escapeHtml(group.id)}">Разъединить</button><button type="button" class="button button-light button-delete" data-combo-delete="${escapeHtml(group.id)}">Удалить комбину</button></div></div>
    <form class="combina-rename-form" data-combo-rename-form="${escapeHtml(group.id)}" hidden>
      <label class="field"><span>Название изделия</span><input name="name" type="text" maxlength="80" required value="${escapeHtml(group.name)}"/></label>
      <div class="combina-actions"><button type="submit" class="button button-primary">Сохранить название</button><button type="button" class="button button-light" data-combo-rename-cancel>Отмена</button></div>
    </form>
    <div class="combina-view-switch" aria-label="Вид составного изделия"><button type="button" class="button button-light" data-combo-view="${escapeHtml(group.id)}" data-mode="front" aria-pressed="${!["3d","fronts"].includes(viewMode?.(group))}">Спереди</button><button type="button" class="button button-light" data-combo-view="${escapeHtml(group.id)}" data-mode="3d" aria-pressed="${viewMode?.(group)==="3d"}">3D</button>${group.fronts&&renderFronts?`<button type="button" class="button button-light" data-combo-view="${escapeHtml(group.id)}" data-mode="fronts" aria-pressed="${viewMode?.(group)==="fronts"}">С фасадами</button>`:""}</div>
    ${viewMode?.(group)==="3d"&&group.fronts?`<label class="vc-check fronts-3d-toggle"><input type="checkbox" data-combo-fronts3d ${fronts3d?"checked":""}> Показать фасады</label>`:""}
    <div class="combina-overview-drawing">${viewMode?.(group)==="3d" && renderIsometric ? renderIsometric(group) : viewMode?.(group)==="fronts" && group.fronts && renderFronts ? renderFronts(group) : renderCombinaSvg(group,{thickness,geometry,interactive:true})}</div>
    ${renderFrontTable?.(group)||""}
    <div class="combina-quick-panel" hidden><strong data-combo-quick-label></strong><div class="combina-quick-actions"><button type="button" class="button button-light" data-combo-quick="main">Корпус</button><button type="button" class="button button-light" data-combo-quick="shelves">Присадка</button><button type="button" class="button button-light" data-combo-quick="drawers">Ящики</button></div><button type="button" class="button button-primary combina-quick-blocks" data-combo-quick-blocks="${escapeHtml(group.id)}">Разбить или объединить</button></div>
    <div class="combina-module-links">${group.columns.flatMap(col=>col.cells).filter(c=>!c.module.empty).map(c=>`<button class="button button-light" data-combina-module="${escapeHtml(c.module.id)}" type="button">${escapeHtml(c.module.id)} · ${c.module.width_mm}×${c.module.height_mm}${c.module.depth_mm!==group.defaultDepth?`×${c.module.depth_mm}`:""}${c.base_mm?` + ${c.base_mm}`:""}</button>`).join("")}</div>
    <p class="combina-note">Нажмите на корпус, чтобы открыть его настройки, присадку или ящики. ${group.columns.every(c=>c.baseMode==="legacy")?"Ножки не включены в габариты схемы.":"Высота измеряется от пола, включая основание."}</p>
  </article>`).join("");
  host.querySelectorAll("[data-combina-module]").forEach(el=>{
    const open=()=>{
      const id=el.dataset.combinaModule;
      if(!host.ownerDocument.defaultView?.matchMedia("(max-width: 760px)").matches){onOpen(id);return;}
      const overview=el.closest(".combina-overview");
      const panel=overview?.querySelector(".combina-quick-panel");
      if(!panel){onOpen(id);return;}
      const module=groups.flatMap(g=>g.modules).find(m=>m.id===id);
      if(!module)return;
      overview.querySelectorAll(".combina-module-selected").forEach(n=>n.classList.remove("combina-module-selected"));
      overview.querySelectorAll("[data-combina-module]").forEach(n=>{if(n.dataset.combinaModule===id)n.classList.add("combina-module-selected");});
      panel.hidden=false;
      panel.dataset.moduleId=id;
      panel.querySelector("[data-combo-quick-label]").textContent=`${id} · ${module.width_mm} × ${module.height_mm} × ${module.depth_mm} мм`;
      panel.scrollIntoView({block:"nearest",behavior:"smooth"});
    };
    el.addEventListener("click",open);
    if(el.tagName.toLowerCase()==="g")el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}});
  });
  host.querySelectorAll("[data-combo-quick]").forEach(b=>b.addEventListener("click",()=>onOpen(b.closest(".combina-quick-panel").dataset.moduleId,b.dataset.comboQuick)));
  host.querySelectorAll("[data-combo-blocks]").forEach(b=>b.addEventListener("click",()=>onBlocks?.(b.dataset.comboBlocks)));
  host.querySelectorAll("[data-combo-picture]").forEach(b=>b.addEventListener("click",()=>onPicture?.(b.dataset.comboPicture)));
  host.querySelectorAll("[data-combo-quick-blocks]").forEach(b=>b.addEventListener("click",()=>onBlocks?.(b.dataset.comboQuickBlocks,b.closest(".combina-quick-panel").dataset.moduleId)));
  host.querySelectorAll("[data-combo-fronts-sheet]").forEach(b=>b.addEventListener("click",()=>onFrontsSheet?.(b.dataset.comboFrontsSheet)));
  host.querySelectorAll("[data-combo-fronts3d]").forEach(b=>b.addEventListener("change",()=>onFronts3d?.(b.checked)));
  host.querySelectorAll("[data-combo-view]").forEach(b=>b.addEventListener("click",()=>onViewChange?.(b.dataset.comboView,b.dataset.mode)));
  host.querySelectorAll("[data-combo-rename-form]").forEach(form=>{
    const toggle=form.closest(".combina-overview").querySelector("[data-combo-rename]");
    const input=form.elements.namedItem("name");
    const close=()=>{form.hidden=true;toggle.setAttribute("aria-expanded","false");form.reset();input.setCustomValidity("");toggle.focus();};
    toggle.addEventListener("click",()=>{
      if(!form.hidden){close();return;}
      form.hidden=false;toggle.setAttribute("aria-expanded","true");input.focus();input.select();
    });
    form.querySelector("[data-combo-rename-cancel]").addEventListener("click",close);
    input.addEventListener("input",()=>input.setCustomValidity(""));
    form.addEventListener("submit",event=>{
      event.preventDefault();
      const name=input.value.trim();
      if(!name){input.setCustomValidity("Введите название изделия.");input.reportValidity();return;}
      if(!onRename?.(form.dataset.comboRenameForm,name))close();
    });
  });
  host.querySelectorAll("[data-combo-fronts]").forEach(b=>b.addEventListener("click",()=>onFronts?.(b.dataset.comboFronts)));
  host.querySelectorAll("[data-combo-edit]").forEach(b=>b.addEventListener("click",()=>onEdit(b.dataset.comboEdit)));
  host.querySelectorAll("[data-combo-delete]").forEach(b=>b.addEventListener("click",()=>onDelete?.(b.dataset.comboDelete)));
  host.querySelectorAll("[data-combo-dissolve]").forEach(b=>b.addEventListener("click",()=>onDissolve(b.dataset.comboDissolve)));
}
