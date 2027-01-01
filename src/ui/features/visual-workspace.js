import { escapeHtml } from "../html.js";
import { round1 } from "../../utils.js";
import { renderCombinaSvg } from "../../renderers/combina-svg.js";
import { renderCombinaFrontsSvg } from "../../renderers/combina-fronts-svg.js";
import { renderCombinaIsometric } from "../../renderers/combina-isometric.js";
import { hasBottomPanel, canEditBottomPanel, rearRailCount, standaloneBaseMode, moduleSupportHeight } from "../../domain/cabinet-base.js";
import { combinaDepth, combinaFloorModuleBase, combinaBaseOptions, combinaDepthAlign, combinaSetback } from "../../domain/combina.js";
import { visualShelfOpenings } from "../../domain/visual-shelves.js";
import { calculateShelfDrilling, hangerOpeningIndices, canFitHanger } from "../../domain/drilling.js";

export const VISUAL_TABS=[["body","Корпус"],["shelves","Полки"],["drawers","Ящики"],["facades","Двери и фасады"],["guides","Присадка"]];
const esc=escapeHtml;
const button=(text,attrs="",active=false,primary=false)=>`<button type="button" class="button ${primary?"button-primary":"button-light"}${active?" is-selected":""}" ${attrs}>${esc(text)}</button>`;
const numberField=(label,key,value)=>`<label class="field"><span>${esc(label)}</span><input type="number" inputmode="decimal" step="0.1" min="${["shelfCount","partitions_count"].includes(key)?0:0.1}" data-visual-field="${key}" value="${esc(value)}"></label>`;
const option=(v,l,selected)=>`<option value="${v}"${selected?' selected':""}>${l}</option>`;
const dims=m=>`${m.width_mm} × ${m.height_mm} × ${m.depth_mm} мм`;

export function standaloneVisualGroup(module) {
  if (!module) return null;
  const base=moduleSupportHeight(module);
  const height=round1(module.height_mm+base);
  return {id:"standalone:"+module.id,name:module.id,width:module.width_mm,height,depth:module.depth_mm,defaultDepth:module.depth_mm,modules:[module],columns:[{x:0,width:module.width_mm,height,cells:[{module,x:0,y:0,width:module.width_mm,height,bodyHeight:module.height_mm,base_mm:base}]}]};
}
export function visualWorkspaceDrawing(group,module,project,ui,geometry,settings) {
  if(!group)return "";
  if(ui.view==="3d")return renderCombinaIsometric(group,{project,settings,selectedId:module?.id,interactive:true,fronts:ui.fronts3d===true});
  if(ui.view==="fronts"&&group.fronts)return renderCombinaFrontsSvg(group,{project,thickness:project.materialThickness_mm,geometry,interactive:true,selectedId:module?.id});
  return renderCombinaSvg(group,{thickness:project.materialThickness_mm,selectedId:module?.id,interactive:true,geometry,visualEditor:ui});
}
function tree(groups,standalone,module){
  const item=(m,label)=>button(label,`data-visual-select="${esc(m.id)}" aria-pressed="${m.id===module?.id}"`,m.id===module?.id);
  return groups.map(g=>`<details class="visual-tree-group" ${g.modules.some(m=>m.id===module?.id)?"open":""}><summary><strong>${esc(g.name)}</strong><small>${g.width} × ${g.height} мм · ${g.modules.length} корп.</small></summary>${g.columns.map((col,i)=>`<div class="visual-tree-column"><small>${g.free?"Часть":"Колонка"} ${i+1}</small>${col.cells.filter(c=>!c.module.empty).map(c=>item(c.module,`${g.free?"":`К${i+1} · `}${c.module.id} · ${c.module.height_mm} мм`)).join("")}</div>`).join("")}</details>`).join("")+(standalone.length?`<details class="visual-tree-group" ${standalone.some(m=>m.id===module?.id)?"open":""}><summary><strong>Отдельные шкафы</strong><small>${standalone.length} корп.</small></summary>${standalone.map(m=>item(m,`${m.id} · ${m.width_mm} × ${m.height_mm}`)).join("")}</details>`:"");
}
function bodyPanel(m,group,project){
 const combo=Boolean(m.combina), hasBottom=hasBottomPanel(m), base=combo?combinaFloorModuleBase(group,m.id):{mode:standaloneBaseMode(m)};
 return `<div class="visual-panel-fields">
   ${numberField("Ширина, мм","width_mm",m.width_mm)}${numberField("Высота корпуса, мм","height_mm",m.height_mm)}${numberField("Глубина, мм","depth_mm",m.depth_mm)}
   ${combo?"":numberField("Количество","qty",m.qty||1)}
   <label class="field"><span>Задняя стенка</span><select data-visual-construction="back">${option("inherit","По проекту",typeof m.backPanelEnabled!=="boolean")}${option("on","Есть",m.backPanelEnabled===true)}${option("off","Без задника",m.backPanelEnabled===false)}</select></label>
   <section class="visual-foundation"><h3>${base?"Дно и основание":"Дно и планки"}</h3><label class="field"><span>Дно корпуса</span><select data-visual-construction="bottom" ${!canEditBottomPanel(m)?"disabled":""}>${option("on","Есть",hasBottom)}${option("off","Без дна",!hasBottom)}</select>${!canEditBottomPanel(m)?'<small>Подпятник: дно отсутствует.</small>':m.bottomModule&&!hasBottom?'<small>Предусмотрите отдельное крепление ножек.</small>':""}</label>
   ${base?`<label class="field visual-base-field"><span>Тип опоры</span><select data-visual-construction="base">${combinaBaseOptions(base.mode).map(([v,l])=>option(v,l,v===base.mode)).join("")}</select><small>Высота от пола: ${round1(m.height_mm+(combo?(m.combina.base_mm||0):moduleSupportHeight(m)))} мм</small></label>`:""}
   ${!hasBottom?`<label class="field"><span>Задние планки 100 мм</span><select data-visual-construction="rails">${[0,1,2].map(v=>option(v,String(v),rearRailCount(m)===v)).join("")}</select></label>`:""}
   </section>
   ${combo?`<label class="field"><span>Выровнять по глубине</span><select data-visual-construction="align">${option("front","По лицу",combinaDepthAlign(m)==="front")}${option("back","По задней стенке",combinaDepthAlign(m)==="back")}</select>${combinaDepthAlign(m)==="back"||m.depth_mm<group.depth?`<small>Отступ от лица изделия: ${combinaSetback(group,m)} мм</small>`:""}</label>`:""}
   ${m.type==="cabinet"?numberField("Перегородки","partitions_count",m.partitions_count||0):""}</div>
   <div class="visual-panel-actions">${combo?button("Разбить или объединить блоки",'data-visual-action="blocks"',false,true)+(group.free?"":button("Разделить шкаф по высоте",'data-visual-action="split-row"')+button("Разделить колонку",'data-visual-action="split-column"')+button("Разбивка и проёмы",'data-visual-action="breakdown"'))+button("Двери и фасады",'data-visual-action="combina-fronts"'):""}${button("Все настройки корпуса",'data-visual-action="classic-body"')}</div>`;
}
function shelfPanel(m,project,ui){
 const marks=calculateShelfDrilling(m,project).marksTop, openings=visualShelfOpenings(m,project);
 const index=Number.isInteger(ui.shelfIndex)&&ui.shelfIndex>=0&&ui.shelfIndex<marks.length?ui.shelfIndex:null;
 const gap=Number.isInteger(ui.openingIndex)?openings[ui.openingIndex]:null;
 const rodOption=o=>{const checked=hangerOpeningIndices(m).includes(o.index);return `<label class="hanger-option"><input type="checkbox" data-visual-hanger="${o.index}" ${checked?"checked":""} ${!checked&&!canFitHanger(o)?"disabled":""}><span>Штанга · проём ${o.index+1}<small>${o.clearance} мм${canFitHanger(o)?" · 100 мм от верха":" · недостаточная высота"}</small></span></label>`;};
 const field=index!==null?`<div class="visual-shelf-title"><h3>Полка ${index+1}</h3><span class="visual-tag">Выбрана на схеме</span></div><div class="visual-two-fields">${numberField("Метка от верха, мм","markTop",marks[index])}${numberField("Метка от низа, мм","markBottom",round1(m.height_mm-marks[index]))}</div>
 <p class="visual-subhead">Отверстия полкодержателей</p><div class="visual-two-fields">${button("1 отверстие",'data-visual-mode="1"',m.shelfHoleModes?.[index]===1)}${button("3 отверстия",'data-visual-mode="3"',m.shelfHoleModes?.[index]!==1)}</div>${button("Убрать полку без смещения",'data-visual-action="remove-shelf"')}`:
 gap?`<div class="visual-shelf-title"><h3>Проём ${gap.index+1}</h3><span class="visual-tag">${gap.clearance} мм</span></div>${rodOption(gap)}${["cabinet","sink","induction"].includes(m.type)?button("Ящики с фасадами",'data-visual-action="drawer-set"',false,true):""}${button("Фасады этого проёма",'data-visual-action="opening-facades"')}<p>Добавить полку можно посередине свободного пространства.</p>`:`<p>Выберите отдельную полку или проём на схеме.</p>`;
 return `<div class="visual-shelf-panel"><div class="visual-panel-actions">${numberField("Количество полок","shelfCount",m.shelves_count||0)}${button("Разбить поровну",'data-visual-action="equal-shelves"')}</div>${field}
 <div class="visual-shelf-add"><label class="field"><span>Добавить полку в проём</span><select data-visual-gap>${openings.map(o=>option(o.index,`Проём ${o.index+1} · ${o.clearance} мм`,o.index===(gap?.index??Math.min((index??-1)+1,openings.length-1)))).join("")}</select></label>${button("+ Полка в проём",'data-visual-action="insert-shelf"',false,true)}</div>
 ${gap?"":`<h3>Штанги в проёмах</h3><div class="hanger-options">${openings.map(rodOption).join("")}</div>`}<h3>Все полки корпуса</h3><div class="visual-shelf-list">${marks.map((mark,i)=>button(`Полка ${i+1} · ${mark} мм от верха`,`data-visual-shelf-list="${i}"`,i===index)).join("")||'<p class="empty">В корпусе нет полок.</p>'}</div>
 ${button("Точные зазоры и присадка полок",'data-visual-action="advanced-shelves"')}<div data-section-shelves-host></div></div>`;
}

export function renderVisualWorkspace({host,project,groups,module,group,ui,history,geometry,settings,callbacks}){
 if(!host)return;
 const standalone=project.modules.filter(m=>!m.combina);
 const groupName=group?.name||"Нет изделий";
 const choose=project.modules.map(m=>option(esc(m.id),esc((m.combina?.name?m.combina.name+" · ":"")+m.id+" · "+dims(m)),m.id===module?.id)).join("");
 let panel="";
 if(module) panel=ui.tab==="body"?bodyPanel(module,group,project):ui.tab==="shelves"&&!ui.advanced?shelfPanel(module,project,ui):'<div data-visual-embedded></div>';
 host.innerHTML=`<header class="visual-workspace-toolbar"><div><h1>Визуальный редактор</h1><p>${esc(project.projectName)}</p></div><div class="visual-toolbar-actions">${button("↶ Отмена",`data-visual-action="undo" ${history.canUndo()?"":"disabled"}`)}${button("↷ Повтор",`data-visual-action="redo" ${history.canRedo()?"":"disabled"}`)}${button("История",'data-visual-action="history"')}${button("Габариты",'data-visual-action="dimensions"',false)}${button("PDF",'data-visual-action="pdf"')}${module?.combina?button("Картинка",'data-visual-action="picture"'):""}${button("Обычный режим",'data-visual-action="classic"')}</div></header>
 <div class="visual-workspace-grid">
 <aside class="visual-sidebar"><div class="visual-sidebar-head"><h2>Изделия</h2>${button("+",'data-visual-action="create" aria-label="Создать изделие"',false,true)}</div><label class="field visual-mobile-select"><span>Выбранный корпус</span><select data-visual-module-list ${module?"":"disabled"}>${choose||'<option>Нет корпусов</option>'}</select></label><div class="visual-tree"><label class="field"><span>Поиск корпуса</span><input data-visual-search placeholder="Номер или название"></label>${tree(groups,standalone,module)}</div>${button("+ Добавить изделие",'data-visual-action="create"',false,true)}</aside>
 <section class="visual-canvas-card"><div class="visual-canvas-head"><div><h2>${esc(groupName)}</h2><small>${group?`${group.width} × ${group.height} × ${combinaDepth(group)} мм · от пола`:"Добавьте изделие"}</small></div><div class="visual-view-tabs">${button("Спереди",'data-visual-view="front"',ui.view!=="3d"&&!(ui.view==="fronts"&&group?.fronts))}${group?.fronts?button("Фасады",'data-visual-view="fronts"',ui.view==="fronts"):""}${button("3D",'data-visual-view="3d"',ui.view==="3d")}</div><div class="visual-mobile-history">${button("↶",`data-visual-action="undo" aria-label="Отменить последнее действие" ${history.canUndo()?"":"disabled"}`)}${button("↷",`data-visual-action="redo" aria-label="Повторить действие" ${history.canRedo()?"":"disabled"}`)}${button("⋯",'data-visual-action="history" aria-label="История проекта"')}</div></div>
 ${ui.view==="3d"&&group?.fronts?`<label class="vc-check fronts-3d-toggle"><input type="checkbox" data-visual-fronts3d ${ui.fronts3d?"checked":""}> Показать фасады</label>`:""}
 <div class="visual-drawing" data-visual-drawing>${group?visualWorkspaceDrawing(group,module,project,ui,geometry,settings):'<div class="empty">Начните с выбора размеров и разбивки изделия.</div>'}</div>
 ${group?`<div class="visual-dim-chips">${button(`Ш ${group.width}`,'data-visual-dim="width"')}${button(`В ${group.height}`,'data-visual-dim="height"')}${(group.baseline||group.columns).length>1?(group.baseline||group.columns).map((c,i)=>button(`${group.free?"Низ ":"К"}${i+1} · ${c.width}`,`data-visual-dim="column" data-visual-column="${i}"`)).join(""):""}</div><p class="visual-drawing-note">Нажмите на корпус, полку, проём или размер. Точные размеры показаны в мм.</p><div class="visual-delete-actions"><button type="button" class="button button-light button-delete" data-visual-action="delete-picker">Удалить модули…</button>${module?.combina?'<button type="button" class="button button-light button-delete" data-visual-action="delete-group">Удалить комбину</button>':""}</div>`:""}</section>
 <section class="visual-inspector">${module?`<div class="visual-inspector-head"><h2>${module.combina&&!group.free?`Колонка ${module.combina.column+1} · `:""}${esc(module.id)}</h2><p>${esc(dims(module))}</p></div><nav class="visual-inspector-tabs" aria-label="Настройки корпуса">${VISUAL_TABS.map(([v,l])=>button(l,`data-visual-tab="${v}" aria-pressed="${ui.tab===v}"`,ui.tab===v)).join("")}</nav><div class="visual-settings" data-visual-settings>${panel}</div>`:'<div class="empty">Создайте изделие или откройте существующий корпус.</div>'}</section></div><div data-visual-history-host hidden></div>`;
 const listen=(sel,event,fn)=>host.querySelectorAll(sel).forEach(e=>e.addEventListener(event,fn));
 listen("[data-visual-action]","click",e=>callbacks.action(e.currentTarget.dataset.visualAction,host));
 listen("[data-visual-select]","click",e=>callbacks.select(e.currentTarget.dataset.visualSelect));
 listen("[data-visual-module-list]","change",e=>callbacks.select(e.currentTarget.value));
 listen("[data-visual-tab]","click",e=>callbacks.tab(e.currentTarget.dataset.visualTab));
 listen("[data-visual-view]","click",e=>callbacks.view(e.currentTarget.dataset.visualView));
 listen("[data-visual-fronts3d]","change",e=>callbacks.fronts3d(e.currentTarget.checked));
 listen("[data-visual-field]","change",e=>callbacks.field(e.currentTarget.dataset.visualField,e.currentTarget.value));
 listen("[data-visual-construction]","change",e=>callbacks.construction(e.currentTarget.dataset.visualConstruction,e.currentTarget.value));
 listen("[data-visual-shelf-list]","click",e=>callbacks.shelf(module.id,Number(e.currentTarget.dataset.visualShelfList)));
 listen("[data-visual-hanger]","change",e=>callbacks.hanger?.(Number(e.currentTarget.dataset.visualHanger),e.currentTarget.checked));
 listen("[data-visual-mode]","click",e=>callbacks.mode(Number(e.currentTarget.dataset.visualMode)));
 const interact=target=>{
  const d=target.closest("[data-visual-dim]");
  if(d){callbacks.dimension(d.dataset.visualDim,d.dataset.visualColumn==null?undefined:Number(d.dataset.visualColumn));return;}
  const shelf=target.closest("[data-visual-shelf]");
  if(shelf){callbacks.shelf(shelf.dataset.visualModule,Number(shelf.dataset.visualShelf));return;}
  const gap=target.closest("[data-visual-opening]");
  if(gap){callbacks.opening(gap.dataset.visualModule,Number(gap.dataset.visualOpening));return;}
  const front=target.closest("[data-front-cell]");
  if(front){callbacks.select(front.dataset.frontCell);return;}
  const cabinet=target.closest("[data-combina-module]");
  if(cabinet)callbacks.select(cabinet.dataset.combinaModule);
 };
 host.querySelector("[data-visual-drawing]")?.addEventListener("click",e=>interact(e.target));
 host.querySelector("[data-visual-drawing]")?.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();interact(e.target);}});
 listen(".visual-dim-chips [data-visual-dim]","click",e=>interact(e.currentTarget));
 listen("[data-visual-search]","input",e=>{
  const query=e.currentTarget.value.trim().toLowerCase();
  host.querySelectorAll(".visual-tree-group").forEach(g=>{
   const matches=g.textContent.toLowerCase().includes(query);g.hidden=!matches;if(query&&matches)g.open=true;
   g.querySelectorAll("[data-visual-select]").forEach(b=>b.hidden=!!query&&!b.textContent.toLowerCase().includes(query)&&!g.querySelector("summary").textContent.toLowerCase().includes(query));
  });
 });
 return {sectionHost:host.querySelector("[data-section-shelves-host]"),embedded:host.querySelector("[data-visual-embedded]"),historyHost:host.querySelector("[data-visual-history-host]")};
}

export function openVisualDimension(documentRef,{label,value,submit}){
 const dialog=documentRef.createElement("div");dialog.className="modal-backdrop visual-number-modal";
 dialog.innerHTML=`<section class="modal-panel" role="dialog" aria-modal="true" aria-label="${esc(label)}"><header class="modal-head"><h2>${esc(label)}</h2><button type="button" class="icon-button" data-visual-close aria-label="Закрыть">×</button></header><form><label class="field"><span>Размер, мм</span><input required type="number" inputmode="decimal" min="0.1" step="0.1" value="${esc(value)}"></label><p role="status" data-visual-error></p><div class="modal-form-actions">${button("Отмена",'data-visual-close')}<button type="submit" class="button button-primary">Применить</button></div></form></section>`;
 documentRef.body.appendChild(dialog);
 dialog.querySelectorAll("[data-visual-close]").forEach(b=>b.onclick=()=>dialog.remove());
 dialog.addEventListener("keydown",e=>{if(e.key==="Escape")dialog.remove();});
 const input=dialog.querySelector("input");input.focus();input.select();
 dialog.querySelector("form").onsubmit=e=>{e.preventDefault();const value=input.valueAsNumber;if(!Number.isFinite(value)||value<=0)return;const result=submit(round1(value));if(result===true)dialog.remove();else dialog.querySelector("[data-visual-error]").textContent=typeof result==="string"?result:"Проверьте размер.";};
 return dialog;
}
