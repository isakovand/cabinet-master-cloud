import { moduleThickness } from "../../domain/cabinet-base.js";
import { facadeSpace } from "../../domain/sections.js";
import { FACADE_GAP_MM, facadeAutoEdge, batchFacades, facadeBottomThickness, facadeInsets, facadeAxisRule, copyFacades, distributeFacades, planFacades, presetFacades, copyOpeningFacades, facadeFrameHeight, planOpeningFacades, combineOpeningGuides } from "../../domain/facades.js";
import { calculateShelfDrilling, shelfOpeningsFromMarks } from "../../domain/drilling.js";
import { relinkDrawerSet } from "../../domain/drawer-sets.js";
import { countDrawers } from "../../domain/project.js";
import { escapeHtml } from "../html.js";
import { round1 } from "../../utils.js";

const presets = [
  ["Один фасад",[1]],["Два равных",[1,1]],["Три равных",[1,1,1]],
  ["Низкий сверху, два высоких",[1,2,2]],["Четыре равных",[1,1,1,1]]
];

export function renderFacadeEditor(host, m, state, save, apply, settings, options={}) {
  if (!host) return;
  const n = countDrawers(m);
  const rule = facadeAxisRule(state.drawerSlideSystem,settings);
  const thickness=moduleThickness(m,state);
  const openings=shelfOpeningsFromMarks(m,thickness,calculateShelfDrilling(m,state).marksTop);
  const selected=Number.isInteger(options.openingIndex)?openings[options.openingIndex]:null;
  const bottomThickness=selected?thickness:facadeBottomThickness(m,thickness);
  const savedScheme=()=>selected?m.openingFacadeSchemes?.[selected.index]:m.facadeScheme;
  const workingHeight=scheme=>facadeFrameHeight(m,scheme,thickness,selected);
  const newPreset=(weights,inset=!!selected)=>presetFacades(workingHeight({inset}),weights,{inset,thickness,bottomThickness});
  let draft = copyFacades(savedScheme()) || newPreset(Array(Math.min(n || 2, 50)).fill(1));
  const planDraft=()=>selected?planOpeningFacades(m,draft,selected,state.drawerSlideSystem,settings,thickness):planFacades(m,draft,state.drawerSlideSystem,settings,thickness);
  const saveDraft=()=>{
    if(selected){
      if(m.facadeScheme&&!window.confirm("Схема всего корпуса будет заменена фасадами отдельных проёмов. Продолжить?"))return false;
      delete m.facadeScheme;
      m.openingFacadeSchemes={...copyOpeningFacades(m.openingFacadeSchemes,m.shelves_count),[selected.index]:copyFacades(draft)};
    }else{
      if(Object.keys(m.openingFacadeSchemes||{}).length&&!window.confirm("Схемы отдельных проёмов будут заменены схемой всего корпуса. Продолжить?"))return false;
      delete m.openingFacadeSchemes;m.facadeScheme=copyFacades(draft);
    }
    return true;
  };
  const originals = state.modules.filter(item => item !== m && item.facadeScheme);
  const templates = state.facadeTemplates;
  const library = globalThis.__CABINET_FACADE_LIBRARY__;
  let shared = [];
  let pending = false;
  let revision = 0;
  const input = (label,key,value,readonly=false) => `<label class="field"><span>${label}</span><input data-facade="${key}" type="number" min="0" step="0.1" inputmode="decimal" ${readonly?'readonly aria-readonly="true"':''} value="${Number.isFinite(value)?value:""}"></label>`;
  const option = (key,name) => `<option value="${key}">${escapeHtml(name)}</option>`;
  host.innerHTML = `<details class="facades"><summary>Фасады ящиков вручную <small></small></summary>
    <div class="facade-body">
      <label class="field"><span>Область фасадов</span><select data-facade-scope><option value="all" ${!selected?"selected":""}>Весь корпус</option>${openings.map(o=>`<option value="${o.index}" ${selected?.index===o.index?"selected":""}>Проём ${o.index+1} · ${o.clearance} мм${m.openingFacadeSchemes?.[o.index]?" · сохранён":""}</option>`).join("")}</select></label>
      <label class="field"><span>Шаблон или модуль</span><select data-source></select></label>
      <label class="checkbox"><input data-inset type="checkbox" /> Внутренний фасад</label>
      <label class="field"><span>Ширина фасадов, мм</span><input type="number" min="0" step="0.1" inputmode="decimal" data-width></label>
      <div class="facade-gap-options">
        <label class="field"><span>Отсчёт от</span><select data-reference><option value="bottom">Низа</option><option value="top">Верха</option></select></label>
        <label class="checkbox"><input data-auto-gap type="checkbox" /> Авто зазор</label>
      </div>
      <section class="facade-batch">
        <div class="facade-batch-head"><strong>Пакет одинаковых фасадов</strong><small data-opening-height></small></div>
        <div class="facade-batch-fields">
          <label class="field"><span>Количество</span><input type="number" min="1" max="50" step="1" inputmode="numeric" data-batch-count value="${Math.min(selected?draft.rows.length:n||draft.rows.length,50)}"></label>
          <label class="field"><span>Между фасадами, мм</span><input type="number" min="0" step="0.1" inputmode="decimal" data-batch-gap value="${FACADE_GAP_MM}"></label>
          <label class="field"><span>Зазор сверху, мм</span><input type="number" min="0" step="0.1" inputmode="decimal" data-batch-top value="${FACADE_GAP_MM}"></label>
          <label class="field"><span>Зазор снизу, мм</span><input type="number" min="0" step="0.1" inputmode="decimal" data-batch-bottom value="${FACADE_GAP_MM}"></label>
          <label class="field"><span>Высота фасада, мм</span><input type="number" min="0.1" step="0.1" inputmode="decimal" data-batch-height placeholder="Авто"></label>
        </div>
        <button type="button" class="button button-light" data-batch-create>Создать фасады</button>
        <small class="facade-note">Высота пустая → равные фасады по свободному месту. Заменяет черновик схемы.</small>
        <div role="status" data-batch-status></div>
      </section>
      <div class="facade-actions"><button type="button" data-add>+ Фасад</button><button type="button" data-lock-all>Зафиксировать все</button><button type="button" data-unlock-all>Снять фиксации</button></div>
      <div class="facade-note" data-gap-note></div>
      <div class="facade-content"><div data-rows></div><div data-diagram></div></div>
      <div data-validation role="status"></div>
      <div class="facade-note" data-axis-note></div>
      <div class="facade-actions"><button type="button" data-remove-scope>Удалить схему</button><button type="button" data-save>Сохранить схему</button><button type="button" data-apply>Применить к присадке</button></div>
      <div class="facade-actions"><input data-name placeholder="Название шаблона" aria-label="Название шаблона" maxlength="80"><button type="button" data-template>В шаблоны проекта</button>
        ${library ? '<button type="button" data-library>В библиотеку аккаунта</button>' : ""}</div>
      <div role="status" data-message></div>
    </div></details>`;
  const el = key => host.querySelector(`[data-${key}]`);
  const message = text => { el("message").textContent = text; };
  const summary = () => {
    const current=savedScheme();
    host.querySelector("summary small").textContent = current ? ` · ${current.rows.length} шт.` : "";
    el("remove-scope").disabled=!current;
    if(selected){const opt=el("facade-scope").querySelector(`option[value="${selected.index}"]`);if(opt)opt.textContent=`Проём ${selected.index+1} · ${selected.clearance} мм${current?" · сохранён":""}`;}
  };
  function sources() {
    el("source").innerHTML = option("", "Выбрать…") +
      (savedScheme() ? option("current","Сохранённая схема") : "") +
      '<optgroup label="Готовые">' + presets.map(([name],i)=>option("p"+i,name)).join("") + '</optgroup>' +
      (shared.length ? '<optgroup label="Библиотека аккаунта">' + shared.map((item,i)=>option("a"+i,item.name)).join("") + '</optgroup>' : "") +
      (templates.length ? '<optgroup label="Шаблоны проекта">' + templates.map((item,i)=>option("t"+i,item.name)).join("") + '</optgroup>' : "") +
      (originals.length ? '<optgroup label="Из других модулей">' + originals.map((item,i)=>option("m"+i,item.id)).join("") + '</optgroup>' : "");
  }
  function update() {
    distributeFacades(draft,workingHeight(draft),thickness,bottomThickness);
    const auto=facadeAutoEdge(draft);
    for(const edge of ["top","bottom"]){
      const gapField=host.querySelector(`[data-facade="${edge}"]`);
      if(gapField && (auto===edge||document.activeElement!==gapField))gapField.value=Number.isFinite(draft[edge])?draft[edge]:"";
    }
    el("reference").value=draft.referenceEdge==="top"?"top":"bottom";
    el("auto-gap").checked=auto!==null;
    el("opening-height").textContent=selected?`Проём ${selected.index+1}: ${selected.clearance} мм`:`${draft.inset?"Внутренняя высота":"Высота корпуса"}: ${round1(m.height_mm-(draft.inset?thickness+bottomThickness:0))} мм`;
    el("gap-note").textContent=(auto===null?"Верхний и нижний зазоры задаются вручную.":`${auto==="top"?"Верхний":"Нижний"} зазор рассчитывается из остатка; противоположный задаётся вручную.`)+" Свободные фасады делят остаток поровну. Чтобы ввести высоту, включите «Фикс».";
    el("inset").checked=draft.inset===true;
    el("axis-note").textContent = "Все размеры в мм. Фасады идут сверху вниз. "+(selected?"Зазоры от границ выбранного проёма. Оси присадки от низа всего корпуса. ":"")+(draft.inset
      ? "Внутренний фасад: зазоры измеряются от внутренних краёв корпуса. "+(rule?`${rule.name} · Каждая ось (включая нижнюю) — ${rule.next} мм от нижней кромки своего фасада.`:"Отступ оси измеряется от нижней кромки своего фасада.")
      : (rule?`${rule.name} · Нижняя ось — ${rule.first} мм от низа корпуса. Остальные — ${rule.next} мм выше нижней кромки своего фасада с учётом зазоров.`:"Отступ оси измеряется вверх от нижней кромки каждого фасада. Сверьте его с чертежом направляющей."));
    draft.rows.forEach((row,i)=>{
      const height = host.querySelector('[data-facade="'+i+'.height"]');
      height.disabled = !row.locked;
      if (!row.locked) height.value = row.height;
    });
    const plan = planDraft();
    if (library) el("library").disabled = pending || !!plan.error;
    if (document.activeElement !== el("width")) {
      const edges=facadeInsets(draft,thickness,bottomThickness);
      el("width").value=round1(facadeSpace(m,draft,thickness).width-edges.left-edges.right);
    }
    const status = el("validation");
    el("save").disabled = el("template").disabled = !!plan.error;
    el("apply").disabled = true;
    el("diagram").innerHTML = "";
    message("");
    status.classList.toggle("facade-error",!!plan.error);
    if (plan.error) {
      status.textContent = draft.rows.some(row=>!row.locked && row.height===0)
        ? "Для свободных фасадов не осталось высоты. Уменьшите фиксированные размеры или зазоры."
        : plan.error;
      return;
    }
    const scale = 260 / Math.max(m.height_mm,m.width_mm);
    const width = m.width_mm*scale, height = m.height_mm*scale;
    const shelves = (selected||draft.inset) ? calculateShelfDrilling(m,state).marksTop.map((mark,i)=>{
      // Support-hole centre is 5 mm below the shelf underside.
      const y = (mark-5-thickness)*scale;
      return `<rect data-facade-shelf="${i+1}" x="${thickness*scale}" y="${y}" width="${Math.max(0,width-2*thickness*scale)}" height="${thickness*scale}" fill="#737b80" fill-opacity=".15" stroke="#616b72" stroke-width=".8" stroke-dasharray="3 2"/>`;
    }).join("") : "";
    const shapes = plan.fronts.map((f,i)=>{
      const y=f.top*scale, h=f.height*scale;
      const axis=(m.height_mm-f.axis)*scale;
      return `<rect x="${plan.left*scale}" y="${y}" width="${plan.width*scale}" height="${h}" fill="#e5f4ed" stroke="#3b847e" stroke-width="1"/>
        ${f.axis !== null ? `<path d="M0 ${axis}H${width}" stroke="#b25023" stroke-dasharray="4 3"/>` : ""}
        ${h>20 && plan.width*scale>65 ? `<text x="${(plan.left+plan.width/2)*scale}" y="${y+h/2}" fill="#163d34" font-size="12" text-anchor="middle" dominant-baseline="middle">${i+1} · ${f.height}</text>` : ""}`;
    }).join("");
    el("diagram").innerHTML = `<svg role="img" aria-label="Фасады и оси направляющих" viewBox="-2 -2 ${width+4} ${height+4}">${draft.inset ? `<rect width="${width}" height="${height}" fill="#e4e4e4" stroke="#6c7476"/><rect x="${thickness*scale}" y="${thickness*scale}" width="${Math.max(0,width-2*thickness*scale)}" height="${Math.max(0,height-(thickness+bottomThickness)*scale)}" fill="#fff"/>` : ""}${selected?`<rect x="0" y="${selected.start*scale}" width="${width}" height="${selected.clearance*scale}" fill="none" stroke="#8aac91" stroke-dasharray="3 2"/>`:""}${shapes}${shelves}</svg>${shelves?'<div class="facade-note">Пунктир — полки внутри корпуса</div>':""}`;
    const notes = [`Ширина фасадов ${plan.width} мм`];
    if (plan.ready) {
      notes.push("Оси от низа корпуса сверху вниз — " + plan.guides.map(g=>g.axisOffset_mm).join(" / ") + " мм");
      const {points, guidePatternError} = calculateShelfDrilling({...m,shelfGuidesEnabled:true,shelfGuides:selected?combineOpeningGuides(m,selected,plan):plan.guides},state);
      if (guidePatternError) notes.push(guidePatternError);
      const invalid = points.some(p=>p.kind==="guide" && p.invalid);
      if (invalid) notes.push("Отверстия выходят за границы боковины");
      el("apply").disabled = invalid;
    } else if (plan.guides.length) notes.push(rule ? "Ось выходит за границу фасада. Проверьте высоты и зазоры" : "Для присадки укажите отступ каждой оси внутри фасада");
    if (!selected && n && plan.guides.length !== n) notes.push(`Проверьте количество. Ящиков ${n}, осей ${plan.guides.length}`);
    status.textContent = notes.join(". ");
  }
  function render() {
    const auto=facadeAutoEdge(draft);
    el("rows").innerHTML = draft.rows.map((r,i)=>`<div class="facade-row">
      <div class="facade-actions"><strong>Фасад ${i+1}</strong>
      <label><input type="checkbox" data-locked="${i}" ${r.locked?"checked":""}> Фикс</label>
      <label><input type="checkbox" data-guide="${i}" ${r.guide?"checked":""}> Направляющая</label>
      <button type="button" data-remove="${i}" aria-label="Удалить фасад ${i+1}" ${draft.rows.length===1?"disabled":""}>×</button></div>
      <div class="facade-sizes">
      ${i===0?input("Зазор сверху"+(auto==="top"?" · авто":""),"top",draft.top,auto==="top"):""}
      ${input("Высота",i+".height",r.height)}
      ${i<draft.rows.length-1?input("Зазор ниже",i+".gap",r.gap):input("Зазор снизу"+(auto==="bottom"?" · авто":""),"bottom",draft.bottom,auto==="bottom")}
      ${r.guide && !rule?input("Отступ оси",i+".offset",r.offset):""}</div></div>`).join("");
    update();
  }
  el("source").onchange = event => {
    const key=event.target.value;
    if (!key) return;
    const index=Number(key.slice(1));
    if (key[0]==="p") {
      const old=draft;
      draft=newPreset(presets[index][1],old.inset===true);
      if(old.referenceEdge)draft.referenceEdge=old.referenceEdge;
      if(old.autoGap===false)draft.autoGap=false;
    }
    else if (key==="current") draft=copyFacades(savedScheme());
    else if (key[0]==="m") draft=copyFacades(originals[index].facadeScheme);
    else {
      const item=(key[0]==="a"?shared:templates)[index];
      draft=copyFacades(item.scheme);
      el("name").value=item.name;
    }
    render();
    event.target.value="";
  };
  el("inset").onchange=event=>{
    if(event.target.checked){
      draft.inset=true;
      for(const key of ["top","bottom","left","right"]) if(draft[key]===0) draft[key]=2;
    }else delete draft.inset;
    render();
  };
  host.oninput = event => {
    if (event.target===el("width")) {
      const width=event.target.valueAsNumber;
      const remain=round1(facadeSpace(m,draft,thickness).width-width-(draft.inset?2*thickness:0));
      draft.left=Number.isFinite(width) ? round1(remain/2) : null;
      draft.right=Number.isFinite(width) ? round1(remain-draft.left) : null;
      update();
      return;
    }
    const field=event.target.dataset.facade;
    if (!field || field===facadeAutoEdge(draft)) return;
    const [key,prop]=field.split(".");
    const value=event.target.value===""?null:round1(event.target.valueAsNumber);
    if (prop) draft.rows[key][prop]=value;
    else draft[key]=value;
    update();
  };
  el("reference").onchange=event=>{draft.referenceEdge=event.target.value;render();};
  el("auto-gap").onchange=event=>{if(event.target.checked)delete draft.autoGap;else draft.autoGap=false;render();};
  el("batch-create").onclick=()=>{
    const count=el("batch-count").valueAsNumber, gap=el("batch-gap").valueAsNumber;
    const frontHeight=el("batch-height").value===""?null:el("batch-height").valueAsNumber;
    const topGap=el("batch-top").valueAsNumber,bottomGap=el("batch-bottom").valueAsNumber;
    const next=batchFacades(draft,workingHeight(draft),{count,gap,frontHeight,topGap,bottomGap,thickness,bottomThickness});
    if(!next){el("batch-status").textContent="Введите количество от 1 до 50, неотрицательный зазор и положительную высоту (или оставьте высоту пустой).";return;}
    draft=next;render();
    const plan=planDraft();
    el("batch-status").textContent=plan.error?plan.error:`Создано: ${count} × ${draft.rows[0].height} мм. ${facadeAutoEdge(draft)==="top"?"Верхний":facadeAutoEdge(draft)==="bottom"?"Нижний":"Крайние"} зазор${facadeAutoEdge(draft)===null?"ы":""}: ${facadeAutoEdge(draft)===null?`${draft.top} / ${draft.bottom}`:draft[facadeAutoEdge(draft)]} мм.`;
  };
  const resetAutoTarget=()=>{const edge=facadeAutoEdge(draft);if(edge)draft[edge]=draft.autoGapTarget??4;};
  el("rows").onchange = event => {
    const locked=event.target.dataset.locked;
    if (locked!==undefined) {
      if (!event.target.checked && draft.rows.every(row=>row.locked)) resetAutoTarget();
      draft.rows[locked].locked=event.target.checked;
      update();
      return;
    }
    const i=event.target.dataset.guide;
    if (i===undefined) return;
    draft.rows[i].guide=event.target.checked;
    render();
  };
  el("rows").onclick = event => {
    const i=event.target.dataset.remove;
    if (i===undefined) return;
    draft.rows.splice(Number(i),1);
    render();
  };
  el("add").onclick=()=>{if(draft.rows.every(row=>row.locked)) resetAutoTarget();draft.rows.push({height:0,locked:false,gap:FACADE_GAP_MM,guide:true,offset:null});render();};
  function lockAll(locked) {
    if (!locked && draft.rows.every(row=>row.locked)) resetAutoTarget();
    draft.rows.forEach(row=>{row.locked=locked;});
    render();
  }
  el("lock-all").onclick=()=>lockAll(true);
  el("unlock-all").onclick=()=>lockAll(false);
  if (library) {
    host.querySelector("details").ontoggle = async event => {
      if (!event.target.open) return;
      const request = ++revision;
      try {
        const result = await library.list();
        if (request !== revision) return;
        shared = result;
        sources();
      } catch {
        message("Не удалось загрузить библиотеку. Закройте и снова откройте схему.");
      }
    };
    el("library").onclick=async()=>{
      const name=el("name").value.trim();
      if (!name) return message("Введите название шаблона.");
      if (pending) return;
      pending=true;
      el("library").disabled=true;
      try {
        const record=await library.add(name,copyFacades(draft));
        revision++;
        shared=[...shared.filter(item=>item.id!==record.id),record];
        sources();
        message("Шаблон доступен во всех проектах вашего аккаунта.");
      } catch (error) {
        message(error.message || "Не удалось сохранить шаблон в библиотеке.");
      } finally {
        pending=false;
        el("library").disabled=el("save").disabled;
      }
    };
  }
  el("template").onclick=()=>{
    const name=el("name").value.trim();
    if (!name) return message("Введите название шаблона.");
    const existing = templates.find(item=>item.name===name);
    if (existing) {
      if (!window.confirm(`Обновить шаблон проекта «${name}»?`)) return;
      existing.scheme=copyFacades(draft);
    } else templates.push({name,scheme:copyFacades(draft)});
    sources();message(save() ? "Шаблон сохранён в проекте." : "Не удалось сохранить шаблон.");
  };
  el("save").onclick=()=>{
    if(!saveDraft())return;
    const linked=m.drawers?.some(drawer=>drawer.facadeLink);
    summary();sources();message(save() ? linked&&!relinkDrawerSet(m,state,settings).error ? "Схема сохранена. Связанные оси и ящики пересчитаны." : "Схема сохранена. Для изменения отверстий нажмите «Применить к присадке»." : "Не удалось сохранить схему.");
  };
  el("apply").onclick=()=>{
    const plan=planDraft();
    if (!plan.ready || el("apply").disabled) return;
    const axes=plan.guides.map(g=>g.axisOffset_mm).join(" / ");
    if (!window.confirm(`Модуль ${m.id}. Оси от низа корпуса сверху вниз — ${axes} мм. ${selected?"Заменить направляющие только выбранного проёма?":"Заменить текущие направляющие ("+m.shelfGuides.length+")?"}`)) return;
    if(!saveDraft())return;
    m.shelfGuidesEnabled=true;
    const savedCoordinates = new Map(m.shelfGuides.map(guide => [guide.id, guide.holePositions_mm]));
    m.shelfGuides=selected?combineOpeningGuides(m,selected,plan):plan.guides.map(guide => savedCoordinates.get(guide.id)?.length
      ? { ...guide, holePositions_mm: savedCoordinates.get(guide.id) } : guide);
    apply();
  };
  el("remove-scope").onclick=()=>{
    if(!savedScheme()||!window.confirm("Удалить выбранную схему фасадов? Уже заданная присадка останется."))return;
    if(selected){delete m.openingFacadeSchemes[selected.index];if(!Object.keys(m.openingFacadeSchemes).length)delete m.openingFacadeSchemes;}
    else delete m.facadeScheme;
    save();renderFacadeEditor(host,m,state,save,apply,settings,options);host.querySelector("details").open=true;
  };
  el("facade-scope").onchange=e=>{
    const next=e.target.value==="all"?null:Number(e.target.value);options.onScopeChange?.(next);
    renderFacadeEditor(host,m,state,save,apply,settings,{...options,openingIndex:next});host.querySelector("details").open=true;
  };
  summary();sources();render();
}
