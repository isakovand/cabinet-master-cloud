import { DRAWER_TYPE_BLUM_TANDEM, DRAWER_TYPE_REAR_300 } from "../../config.js";
import { drawerSlideLengths } from "../../domain/project.js";
import { countDrawers, drawerQuantity } from "../../domain/project.js";
import { canEditBottomPanel, hasBottomPanel, rearRailCount, moduleSupportHeight } from "../../domain/cabinet-base.js";
import { escapeHtml } from "../html.js";

export function buildModuleCardTitle(module, typeLabel) {
  const qty = Math.max(1, Math.trunc(Number(module.qty) || 1));
  return `${module.id}${qty > 1 ? ` ×${qty}` : ""} · ${typeLabel}`;
}

export function createModuleCardFeature({ template, module, selected, title, previewSvg, interiorEnabled, shelvesEnabled = interiorEnabled, cheburashka }) {
  const fragment = template.content.cloneNode(true);
  const card = fragment.querySelector(".module-card");
  const refs = {
    fragment,
    card,
    title: fragment.querySelector(".module-title"),
    previewBox: fragment.querySelector(".module-preview-box"),
    removeButton: fragment.querySelector(".module-remove"),
    doorsButton: fragment.querySelector(".module-doors"),
    materialButton: fragment.querySelector(".module-material"),
    copyButton: fragment.querySelector(".module-copy"),
    saveTemplateButton: fragment.querySelector(".module-save-template"),
    selectInput: fragment.querySelector(".module-select-input"),
    bottomInput: fragment.querySelector(".module-bottom-input"),
    shelfEditorHost: fragment.querySelector(".shelf-editor-host"),
    guideEditorHost: fragment.querySelector(".guide-editor-host"),
    drawerEditorHost: fragment.querySelector(".drawer-editor-host")
  };
  refs.selectInput.checked = selected;
  updateModuleCardFeature(refs, { module, title, previewSvg, interiorEnabled, shelvesEnabled, cheburashka });
  return refs;
}

export function updateModuleCardFeature(refs, { module, title, previewSvg, interiorEnabled, shelvesEnabled = interiorEnabled, cheburashka }) {
  refs.card.dataset.moduleId = module.id;
  refs.title.textContent = title;
  refs.previewBox.innerHTML = previewSvg;
  refs.card.querySelectorAll("[data-interior-field]").forEach((field) => { field.hidden = !interiorEnabled; });
  refs.card.querySelectorAll("[data-shelves-field]").forEach((field) => { field.hidden = !shelvesEnabled; });
  refs.card.querySelectorAll("[data-cheburashka-field]").forEach((field) => { field.hidden = !cheburashka; });
  // Поле, в котором сейчас курсор, не трогаем. Присваивание value сбрасывает
  // каретку в конец, а на телефоне ещё и дёргает фокус с клавиатурой: нажал «+»
  // у полок, стоя в поле размера, — и ввод сбился. Модель для этого поля всё
  // равно содержит последнее зафиксированное значение (commit идёт по blur или
  // Enter), так что переписывать его нечем. Совпадающие значения тоже
  // пропускаем — лишняя запись в DOM дёргает прокрутку.
  if (refs.bottomInput) refs.bottomInput.checked = Boolean(module.bottomModule);
  const baseHeight=refs.card.querySelector?.("[data-module-base-height]");
  if(baseHeight)baseHeight.textContent=`Высота от пола: ${Math.round((module.height_mm+(module.combina?(module.combina.base_mm||0):moduleSupportHeight(module)))*10)/10} мм`;
  const focused = refs.card.ownerDocument?.activeElement;
  refs.card.querySelectorAll("[data-field]").forEach((input) => {
    const field = input.dataset.field;
    if (field==="rearRailCount") {
      input.disabled=!!hasBottomPanel(module);
      const label=input.closest("label");
      if(label)label.hidden=input.disabled;
    }
    if (!field || input === focused) return;
    if (field==="bottomPanelMode") {
      input.disabled=!canEditBottomPanel(module);
      input.title=input.disabled?"Подпятник: дно отсутствует.":"";
      const hint=input.closest?.("label")?.querySelector?.("[data-bottom-hint]");
      if(hint){hint.textContent=input.disabled?"Подпятник: дно отсутствует.":module.bottomModule&&!hasBottomPanel(module)?"Предусмотрите отдельное крепление ножек.":"";hint.hidden=!hint.textContent;}
    }
    const next = field==="backPanelMode" ? (module.backPanelEnabled===true?"on":module.backPanelEnabled===false?"off":"inherit")
      : field==="bottomPanelMode" ? (!hasBottomPanel(module)?"off":"on") : field==="rearRailCount"?rearRailCount(module):module[field];
    if (String(input.value) !== String(next)) input.value = next;
  });
}

export function bindModuleCardFeature(refs, callbacks, bindTap) {
  refs.card.querySelectorAll("[data-field]").forEach((input) => {
    const commit = (event) => callbacks.onFieldCommit?.(event.currentTarget.dataset.field, event.currentTarget.value);
    if (input.tagName === "SELECT") input.addEventListener("change", commit);
    else {
      input.addEventListener("change", commit);
      input.addEventListener("blur", commit);
      input.addEventListener("keydown", (event) => { if (event.key === "Enter") commit(event); });
    }
  });
  refs.selectInput.addEventListener("change", () => callbacks.onSelect?.(refs.selectInput.checked));
  refs.bottomInput?.addEventListener("change", () => callbacks.onBottomToggle?.(refs.bottomInput.checked));
  refs.doorsButton?.addEventListener("click", () => callbacks.onDoors?.());
  refs.materialButton?.addEventListener("click", () => callbacks.onMaterial?.());
  refs.copyButton.addEventListener("click", () => callbacks.onCopy?.());
  refs.saveTemplateButton.addEventListener("click", () => callbacks.onSaveTemplate?.());
  refs.removeButton.addEventListener("click", () => callbacks.onRemove?.());
  refs.card.querySelectorAll("[data-step-field]").forEach((button) => bindTap(button, () => callbacks.onStep?.(button.dataset.stepField, button.dataset.step)));
}

export function buildDrawerEditorViewModel(module, slideSystem, calculateParts, slideLabel = null, customSystem = null) {
  const grass = customSystem ?? (slideSystem === "grass");
  const commonOptions = [["low", "Низкий"], ["high", "Высокий"], [DRAWER_TYPE_REAR_300, "300 мм"], [DRAWER_TYPE_BLUM_TANDEM, "Blum Tandem"]];
  const typeOptions = grass
    ? [["low", "Низкий"], ["medium", "Средний"], ["high", "Высокий"], [DRAWER_TYPE_REAR_300, "300 мм"], [DRAWER_TYPE_BLUM_TANDEM, "Blum Tandem"]]
    : commonOptions;
  return {
    slideSystem,
    slideLabel: slideLabel || (grass ? "Grass" : "DTC"),
    drawers: module.drawers.map((drawer, index) => ({ ...drawer, qty: drawerQuantity(drawer), index, calculated: calculateParts(module.width_mm, drawer, slideSystem), typeOptions }))
  };
}

export function renderDrawerEditorHtml(model, open) {
  const rows = model.drawers.map((drawer) => `
    <div class="drawer-row" data-drawer-index="${drawer.index}">
      <div class="drawer-row-head"><strong>Ящик ${drawer.order ?? drawer.index + 1}</strong><button class="button button-light drawer-delete" data-drawer-index="${drawer.index}" type="button">Удалить</button></div>
      <div class="drawer-fields">
        <label class="field"><span>Глубина, мм</span><select data-drawer-index="${drawer.index}" data-drawer-field="depth_mm">${drawerSlideLengths(drawer.type === DRAWER_TYPE_BLUM_TANDEM ? "dtc" : model.slideSystem).map((depth) => `<option value="${depth}" ${drawer.depth_mm === depth ? "selected" : ""}>${depth}</option>`).join("")}</select></label>
        <label class="field"><span>Высота борта</span><select data-drawer-index="${drawer.index}" data-drawer-field="type">${drawer.typeOptions.map(([value, label]) => `<option value="${value}" ${drawer.type === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
        ${drawer.type === DRAWER_TYPE_BLUM_TANDEM ? `<label class="field"><span>Высота ящика, мм</span><input data-drawer-index="${drawer.index}" data-drawer-field="height_mm" type="number" min="30" step="0.1" value="${drawer.height_mm}" /></label>` : `<label class="field"><span>Спинка, мм</span><input data-drawer-field="rearHeight_mm" data-drawer-index="${drawer.index}" type="number" min="0.1" step="0.1" placeholder="${drawer.calculated.rearHeight ?? ""}" value="${drawer.rearHeight_mm ?? ""}" title="Оставьте пустым для стандартной высоты" /></label>`}
        <label class="field"><span>Количество</span><div class="stepper drawer-qty-stepper"><button class="stepper-button drawer-qty-step" data-drawer-index="${drawer.index}" data-step="-1" type="button">−</button><input data-drawer-index="${drawer.index}" data-drawer-field="qty" type="number" min="1" step="1" value="${drawer.qty}" /><button class="stepper-button drawer-qty-step" data-drawer-index="${drawer.index}" data-step="1" type="button">+</button></div></label>
      </div>
      <div class="drawer-calculation">${drawer.calculated.isBlumTandem
    ? `<span>Дно: ${drawer.calculated.bottomWidth}×${drawer.calculated.bottomDepth} мм · ${drawer.qty} шт.</span><span>Перед и задник: ${drawer.calculated.frontBackWidth}×${drawer.calculated.frontBackHeight} мм · ${drawer.qty * 2} шт.</span><span>Боковины: ${drawer.calculated.sideWidth}×${drawer.calculated.sideHeight} мм · ${drawer.qty * 2} шт.</span>`
    : `<span>Дно: ${drawer.calculated.bottomWidth}×${drawer.calculated.bottomDepth} мм · ${drawer.qty} шт.</span><span>Спинка: ${drawer.calculated.rearWidth}×${drawer.calculated.rearHeight} мм · ${drawer.qty} шт.</span>`}</div>
    </div>`).join("");
  return `<details ${open ? "open" : ""}><summary><div class="drawer-editor-head"><div><div class="drawer-editor-title">Редактор ящиков</div><div class="drawer-editor-note">Направляющие: ${model.slideLabel}</div></div><span>${countDrawers(model)} шт.</span></div></summary><div class="drawer-editor-body"><button class="button button-primary drawer-add" type="button">Добавить ящик</button><div class="drawer-list">${rows || `<div class="empty">Ящики ещё не добавлены.</div>`}</div></div></details>`;
}

export function renderDrawerEditorFeature({ host, model, forceOpen = false, callbacks }) {
  if (!host) return;
  const open = host.querySelector("details")?.open ?? false;
  host.innerHTML = "";
  const wrapper = host.ownerDocument.createElement("section");
  wrapper.className = "drawer-editor";
  wrapper.innerHTML = renderDrawerEditorHtml(model, open || forceOpen);
  wrapper.querySelector(".drawer-add")?.addEventListener("click", () => callbacks.onAdd?.());
  wrapper.querySelectorAll(".drawer-delete").forEach((button) => button.addEventListener("click", (event) => callbacks.onDelete?.(Number(event.currentTarget.dataset.drawerIndex))));
  wrapper.querySelectorAll("[data-drawer-field]").forEach((input) => {
    const commit = (event) => callbacks.onCommit?.(Number(event.currentTarget.dataset.drawerIndex), event.currentTarget.dataset.drawerField, event.currentTarget.value);
    input.addEventListener("change", commit);
    if (input.tagName === "INPUT") input.addEventListener("blur", commit);
  });
  wrapper.querySelectorAll(".drawer-qty-step").forEach((button) => button.addEventListener("click", (event) => callbacks.onStep?.(Number(event.currentTarget.dataset.drawerIndex), Number(event.currentTarget.dataset.step))));
  host.appendChild(wrapper);
}

export function renderGuideEditorHtml(model, open) {
  const auto = model.guidePattern === "grass-40";
  const modeField = model.allowGrassPattern || auto ? `<label class="field"><span>Отверстия направляющих</span><select class="shelf-guide-pattern">
    <option value="manual" ${auto ? "" : "selected"}>Вручную</option><option value="grass-40" ${auto ? "selected" : ""}>Grass One / Scala · по длине</option></select></label>` : "";
  const error = model.guidePatternError ? `<p class="facade-error" role="alert">${escapeHtml(model.guidePatternError)}</p>` : "";
  const modeNote = auto
    ? '<p class="facade-note">Ящики и оси сопоставляются сверху вниз. Для каждой оси берётся длина её ящика. До 400 мм: три точки из схемы 40 кг. 450–600 мм: четыре общие точки для 40 и 70 кг. Пустое поле ручных координат возвращает автоматику.</p>'
    : "";
  const guides = model.guides.map((guide) => `<div class="shelf-guide-row" data-guide-index="${guide.index}"><div class="shelf-guide-row-head"><strong>Направляющая ${guide.order ?? guide.index + 1}</strong><button class="button button-light shelf-guide-delete" data-guide-index="${guide.index}" type="button">Удалить</button></div><div class="shelf-guide-grid"><div class="field"><span>Отсчёт оси</span><div class="shelf-guide-edge-modes"><label><input class="shelf-guide-field" data-guide-index="${guide.index}" data-guide-field="edge" name="guide-edge-${escapeHtml(model.moduleId)}-${guide.index}" type="radio" value="top" ${guide.edge === "top" ? "checked" : ""} />От верха</label><label><input class="shelf-guide-field" data-guide-index="${guide.index}" data-guide-field="edge" name="guide-edge-${escapeHtml(model.moduleId)}-${guide.index}" type="radio" value="bottom" ${guide.edge === "bottom" ? "checked" : ""} />От низа</label></div></div><label class="field"><span>До центра отверстий, мм</span><input class="shelf-guide-field" data-guide-index="${guide.index}" data-guide-field="axisOffset_mm" data-dimension-input type="number" min="0" step="0.1" value="${guide.axisOffset_mm}" /></label></div>${guide.pattern ? `<p class="facade-note">${guide.pattern.length} мм · от переднего края: ${guide.pattern.positions.join(" / ")} мм</p>` : ""}${auto ? `<label class="field"><span>Свои координаты от передней кромки, мм</span><input class="shelf-guide-field shelf-guide-row-offsets" data-guide-index="${guide.index}" data-guide-field="holePositions_mm" type="text" placeholder="Авто" value="${escapeHtml((guide.holePositions_mm || []).join(" "))}" /></label>` : ""}</div>`).join("");
  const sources = model.guideSources.map((source) => `<option value="${escapeHtml(source.id)}">${escapeHtml(source.label)}</option>`).join("");
  return `<details ${open ? "open" : ""}><summary><div class="guide-editor-head"><div><div class="guide-editor-title">Редактор направляющих</div><div class="guide-editor-note">Направляющие: ${escapeHtml(model.slideLabel)}</div></div><span>${model.guides.length} шт.</span></div></summary>
  <div class="guide-editor-body"><label class="checkbox"><input class="shelf-guides-toggle" type="checkbox" ${model.guidesEnabled ? "checked" : ""} /><span>Добавить отверстия направляющих</span></label>
  <div class="shelf-guides-panel" ${model.guidesEnabled ? "" : "hidden"}>${modeField}${modeNote}${error}<label class="field shelf-guide-common-holes" ${auto ? "hidden" : ""}><span>Позиции отверстий всех направляющих, мм · база от переднего края 37 мм</span><input class="shelf-guide-common-offsets" type="text" value="${escapeHtml(model.guideOffsets)}" /></label><p class="facade-note" ${auto ? "hidden" : ""}>По глубине отсчёт идёт от переднего края боковины. Значения 0, 32 и 320 дают центры на 37, 69 и 357 мм. По высоте измеряйте до центра отверстий от выбранного края боковины.</p><div class="shelf-guide-copy"><select class="shelf-guide-source"><option value="">Копировать из модуля…</option>${sources}</select><button class="button button-light shelf-guide-copy-button" type="button" ${sources ? "" : "disabled"}>Копировать</button><button class="button button-primary shelf-guide-add" type="button">Добавить направляющую</button></div><div class="shelf-guide-list">${guides || `<div class="empty">Направляющие ещё не добавлены.</div>`}</div>${model.invalidGuideHoleCount ? `<div class="shelf-guide-warning">${model.invalidGuideHoleCount} отверстий выходят за пределы боковины.</div>` : ""}</div></div></details>`;
}

export function renderGuideEditorFeature({ host, model, forceOpen = false, callbacks }) {
  if (!host) return;
  const open = host.querySelector("details")?.open ?? false;
  host.innerHTML = "";
  const wrapper = host.ownerDocument.createElement("section");
  wrapper.className = "guide-editor";
  wrapper.innerHTML = renderGuideEditorHtml(model, open || forceOpen);
  wrapper.querySelector(".shelf-guide-add")?.addEventListener("click", () => callbacks.onGuideAdd?.());
  wrapper.querySelector(".shelf-guide-copy-button")?.addEventListener("click", () => callbacks.onGuideCopy?.(wrapper.querySelector(".shelf-guide-source")?.value || ""));
  wrapper.querySelector(".shelf-guides-toggle")?.addEventListener("change", (event) => callbacks.onGuidesToggle?.(event.currentTarget.checked));
  wrapper.querySelectorAll(".shelf-guide-delete").forEach((button) => button.addEventListener("click", (event) => callbacks.onGuideDelete?.(Number(event.currentTarget.dataset.guideIndex))));
  wrapper.querySelectorAll(".shelf-guide-field").forEach((input) => { const commit = (event) => callbacks.onGuideChange?.(Number(event.currentTarget.dataset.guideIndex), event.currentTarget.dataset.guideField, event.currentTarget.value); input.addEventListener("change", commit); if (input.type === "number") input.addEventListener("blur", commit); });
  wrapper.querySelector(".shelf-guide-pattern")?.addEventListener("change", (event) => callbacks.onGuidePattern?.(event.currentTarget.value));
  const offsets = wrapper.querySelector(".shelf-guide-common-offsets");
  const commitOffsets = (event) => callbacks.onGuideOffsets?.(event.currentTarget.value);
  offsets?.addEventListener("change", commitOffsets); offsets?.addEventListener("blur", commitOffsets);
  host.appendChild(wrapper);
}

export function renderShelfEditorHtml(model, open) {
  const gaps = model.gaps.map((gap) => `<div class="gap-row"><div class="gap-badge">${escapeHtml(gap.letter)}</div><div class="gap-meta"><div class="gap-name">${escapeHtml(gap.label)}</div><div class="gap-hint">${gap.locked ? "Фиксированный" : "Авто из остатка"}</div></div><input class="shelf-gap-input" data-gap-index="${gap.index}" data-dimension-input type="number" min="0" step="0.1" value="${gap.value}" ${gap.locked ? "" : "disabled"} /><label class="gap-lock"><input class="shelf-gap-lock" data-gap-index="${gap.index}" type="checkbox" ${gap.locked ? "checked" : ""} />фикс</label></div>`).join("");
  const shelfModes = model.shelves.map((shelf) => `<div class="shelf-hole-row"><div><strong>Полка ${shelf.index + 1}</strong><span>Метка ${shelf.markTop} мм от верха</span></div><div class="shelf-hole-modes"><label><input type="radio" name="shelf-hole-mode-${escapeHtml(model.moduleId)}-${shelf.index}" data-shelf-hole-index="${shelf.index}" value="1" ${shelf.mode === 1 ? "checked" : ""} />1 отверстие</label><label><input type="radio" name="shelf-hole-mode-${escapeHtml(model.moduleId)}-${shelf.index}" data-shelf-hole-index="${shelf.index}" value="3" ${shelf.mode !== 1 ? "checked" : ""} />3 отверстия</label></div><button class="button button-light shelf-remove" data-shelf-remove="${shelf.index}" type="button" aria-label="Убрать полку ${shelf.index + 1}, не смещая остальные">Убрать</button></div>`).join("");
  const drills = model.shelves.map((shelf) => `<tr><td>${shelf.index + 1}</td><td>${shelf.markTop}</td><td>${shelf.markBottom}</td><td>${shelf.mode === 1 ? "1" : "3"}</td></tr>`).join("");
  return `<details ${open ? "open" : ""}><summary><div class="shelf-editor-head"><div><div class="shelf-editor-title">Редактор полок</div><div class="shelf-editor-note">Фиксируйте нужные зазоры, остальные поделятся поровну.</div></div><div class="shelf-editor-status">Авто-зазор: ${model.autoGapMm} мм</div></div></summary>
  <div class="shelf-editor-grid"><div><div class="shelf-step-title">Шаг 1. Отступы отверстий</div><div class="shelf-offset-grid"><label class="field"><span>Спереди, мм</span><input class="shelf-hole-offset" data-shelf-hole-edge="shelfHoleEdgeFront_mm" data-dimension-input type="number" min="0" step="0.1" value="${model.frontOffset}" /></label><label class="field"><span>Сзади, мм</span><input class="shelf-hole-offset" data-shelf-hole-edge="shelfHoleEdgeBack_mm" data-dimension-input type="number" min="0" step="0.1" value="${model.backOffset}" /></label></div>
  <div class="shelf-step-head"><div><div class="shelf-step-title">Шаг 2. Зазоры</div><span>Остаток: ${model.remainingMm} мм</span></div></div><div class="shelf-gap-actions"><button class="button button-light shelf-equalize" type="button">Сбросить в равные</button><button class="button button-light shelf-fix-all" type="button">Зафиксировать все</button><button class="button button-light shelf-unfix-all" type="button">Снять фиксации</button></div><div class="gaps-grid">${gaps}</div>
  <div class="shelf-step-title shelf-step-spaced">Штанги для одежды</div><div class="hanger-options">${(model.hangers||[]).map(o=>`<label class="hanger-option"><input type="checkbox" data-shelf-hanger="${o.index}" ${o.checked?"checked":""} ${!o.checked&&!o.fits?"disabled":""}><span>Штанга · проём ${o.index+1}<small>${o.clearance} мм${o.fits?" · 100 мм от верха":" · недостаточная высота"}</small></span></label><button type="button" class="button button-light" data-opening-facades="${o.index}">Фасады проёма ${o.index+1}</button>`).join("")}</div><div class="shelf-step-title shelf-step-spaced">Шаг 3. Отверстия полок</div>${model.shelves.length ? '<p class="shelf-remove-note">«Убрать» удаляет полку и её присадку, сохраняя высоты остальных.</p>' : ""}<div class="shelf-hole-list">${shelfModes || `<div class="empty">В модуле нет полок.</div>`}</div>
  <div class="shelf-step-title shelf-step-spaced">Шаг 4. Выгрузка</div><button class="button button-primary shelf-download-svg" type="button">Скачать боковину SVG</button></div><div class="shelf-side-preview"><div class="shelf-side-preview-head">Боковина · живая схема полок${model.sectionShelves ? ". Присадка по частям здесь не показана, она в «SVG присадки» и PDF" : ""}</div><div class="shelf-side-preview-box">${model.previewSvg}</div></div></div>
  <div class="drill-table"><table><thead><tr><th>Полка</th><th>Метка от верха, мм</th><th>Метка от низа, мм</th><th>Отверстия</th></tr></thead><tbody>${drills}</tbody></table></div></details>`;
}

export function renderShelfEditorFeature({ host, model, forceOpen = false, callbacks }) {
  if (!host) return;
  const open = host.querySelector("details")?.open ?? false;
  host.innerHTML = "";
  const wrapper = host.ownerDocument.createElement("section");
  wrapper.className = "shelf-editor";
  wrapper.innerHTML = renderShelfEditorHtml(model, open || forceOpen);
  const click = (selector, callback) => wrapper.querySelector(selector)?.addEventListener("click", callback);
  click(".shelf-equalize", () => callbacks.onEqualize?.());
  click(".shelf-fix-all", () => callbacks.onFixAll?.());
  click(".shelf-unfix-all", () => callbacks.onUnfixAll?.());
  click(".shelf-download-svg", () => callbacks.onDownload?.());
  click(".shelf-side-preview-box", () => callbacks.onPreview?.());
  wrapper.querySelectorAll(".shelf-hole-offset").forEach((input) => { const commit = (event) => callbacks.onHoleOffset?.(event.currentTarget.dataset.shelfHoleEdge, event.currentTarget.value); input.addEventListener("change", commit); input.addEventListener("blur", commit); });
  wrapper.querySelectorAll("[data-opening-facades]").forEach(b=>b.addEventListener("click",()=>callbacks.onFacadeOpening?.(Number(b.dataset.openingFacades))));
  wrapper.querySelectorAll("[data-shelf-hanger]").forEach(input=>input.addEventListener("change",()=>callbacks.onHanger?.(Number(input.dataset.shelfHanger),input.checked)));
  wrapper.querySelectorAll("[data-shelf-remove]").forEach((button) => button.addEventListener("click", () => callbacks.onShelfRemove?.(Number(button.dataset.shelfRemove))));
  wrapper.querySelectorAll("[data-shelf-hole-index]").forEach((input) => input.addEventListener("change", (event) => callbacks.onShelfMode?.(Number(event.currentTarget.dataset.shelfHoleIndex), Number(event.currentTarget.value))));
  wrapper.querySelectorAll(".shelf-gap-input").forEach((input) => { const commit = (event) => callbacks.onGapChange?.(Number(event.currentTarget.dataset.gapIndex), event.currentTarget.value); input.addEventListener("change", commit); input.addEventListener("blur", commit); input.addEventListener("keydown", (event) => { if (event.key === "Enter") commit(event); }); });
  wrapper.querySelectorAll(".shelf-gap-lock").forEach((input) => input.addEventListener("change", (event) => callbacks.onGapLock?.(Number(event.currentTarget.dataset.gapIndex), event.currentTarget.checked)));
  host.appendChild(wrapper);
}
