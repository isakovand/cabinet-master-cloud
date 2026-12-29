import {
  DRAWER_TYPE_BLUM_TANDEM,
  DRAWER_TYPE_REAR_300,
  MODULE_TYPE_CABINET,
  MODULE_TYPE_INDUCTION,
  MODULE_TYPE_SINK
} from "../../config.js";
import { countDrawers, drawerQuantity, drawerSlideLengths } from "../../domain/project.js";
import { positiveInteger } from "../../utils.js";
import { drawerSideLabel } from "../../domain/drawer-sets.js";
import { escapeHtml } from "../html.js";

const DRAWER_MODULE_TYPES = new Set([MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION]);

export function supportsDrawerWorkspace(module) {
  return DRAWER_MODULE_TYPES.has(module?.type);
}

const drawerPlural = new Intl.PluralRules("ru");
export function drawerNoun(count) {
  return { one: "ящик", few: "ящика", many: "ящиков" }[drawerPlural.select(count)] || "ящиков";
}

function typeOptions(slideSystem, customSystem) {
  const grass = customSystem ?? (slideSystem === "grass");
  const common = [["low", "Низкий"], ["high", "Высокий"], [DRAWER_TYPE_REAR_300, "300 мм"], [DRAWER_TYPE_BLUM_TANDEM, "Blum Tandem"]];
  return grass ? [["low", "Низкий"], ["medium", "Средний"], ...common.slice(1)] : common;
}

export function buildDrawerWorkspaceViewModel({
  modules = [], guidePlan, thickness = 17,
  activeModuleId = "",
  slideSystem = "dtc",
  slideLabel = "DTC",
  customSystem = null,
  drawerSet = [], gapScopes = [], setError = "", sections = [], drawerSection = null, sectionError = "",
  thumbnail, getTypeLabel = (type) => String(type || ""),
  calculateParts
} = {}) {
  const supported = modules.filter(supportsDrawerWorkspace);
  const active = modules.find((module) => String(module.id) === String(activeModuleId)) || supported[0] || null;
  const visibleModules=modules.filter(module=>supportsDrawerWorkspace(module)||module===active);
  const options = typeOptions(slideSystem, customSystem);
  const activeSupported=supportsDrawerWorkspace(active);
  const activeCount = activeSupported ? countDrawers(active) : 0;
  const cards = visibleModules.map((module) => ({
    ...(thumbnail ? { preview: thumbnail(module) } : {}),
    id: String(module.id),
    typeLabel: getTypeLabel(module.type),
    dimensions: `${module.width_mm} × ${module.height_mm} × ${module.depth_mm} мм`,
    drawersCount: supportsDrawerWorkspace(module)?countDrawers(module):0,
    copies: positiveInteger(module.qty),
    active: module === active
  }));
  return {
    empty: visibleModules.length === 0,
    activeModuleId: active?.id || "",
    slideLabel,
    totalDrawers: cards.reduce((sum, card) => sum + card.drawersCount * card.copies, 0),
    modules: cards,
    activeModule: active ? {
      id: String(active.id),
      typeLabel: getTypeLabel(active.type),
      dimensions: `${active.width_mm} × ${active.height_mm} × ${active.depth_mm} мм`,
      copies: positiveInteger(active.qty),
      guidePlan, setError, gapScopes, sections, drawerSection, sectionError,
      unsupported:!activeSupported,
      drawers: (activeSupported ? active.drawers || [] : []).map((drawer, index) => ({
        ...drawer,
        index,
        number: index + 1,
        thickness,
        slot: guidePlan?.slots?.length===active.drawers.length && activeCount===active.drawers.length ? guidePlan.slots[index] : null,
        set: drawerSet[index] || {},
        typeOptions: options,
        slideLengths: drawerSlideLengths(drawer.type === DRAWER_TYPE_BLUM_TANDEM ? "dtc" : slideSystem),
        calculated: calculateParts?.(active.width_mm, drawer, slideSystem) || {}
      }))
    } : null
  };
}

function renderCalculation(drawer) {
  const value = drawer.calculated || {};
  const qty = drawerQuantity(drawer);
  if (value.isBlumTandem) {
    return `<span>Дно ${value.bottomWidth}×${value.bottomDepth} · ${qty} шт.</span>`
      + `<span>Перед/зад ${value.frontBackWidth}×${value.frontBackHeight} · ${qty * 2} шт.</span>`
      + `<span>Боковины ${value.sideWidth}×${value.sideHeight} · ${qty * 2} шт.</span>`;
  }
  return `<span>Дно ${value.bottomWidth}×${value.bottomDepth} · ${qty} шт.</span><span>Спинка ${value.rearWidth}×${value.rearHeight} · ${qty} шт.</span>`;
}

function renderDrawerRow(drawer, total) {
  const options = drawer.typeOptions.map(([value, label]) => `<option value="${value}" ${drawer.type === value ? "selected" : ""}>${escapeHtml(label)}</option>`).join("");
  const slot=drawer.slot;
  const parts=drawer.calculated;
  const boxHeight=parts.isBlumTandem ? parts.sideHeight : parts.rearHeight+drawer.thickness;
  const {facade,suggestion}=drawer.set;
  const tooTall=drawer.set.tooTall || (slot && boxHeight>slot.available);
  const size=value=>String(value).replace(".",",");
  return `
    <article class="drawer-workspace-row" data-drawer-index="${drawer.index}">
      <div class="drawer-workspace-row-head">
        <strong>Ящик ${drawer.number}${facade ? `<span class="drawer-set-line"> · фасад ${size(facade.height)} мм · борт ${escapeHtml(drawerSideLabel(drawer))}</span>` : ""}</strong>
        <div class="drawer-workspace-row-actions">
          <button class="button button-light" data-drawer-move="-1" data-drawer-index="${drawer.index}" type="button" aria-label="Переместить ящик выше" ${drawer.index === 0 ? "disabled" : ""}>↑</button>
          <button class="button button-light" data-drawer-move="1" data-drawer-index="${drawer.index}" type="button" aria-label="Переместить ящик ниже" ${drawer.index === total - 1 ? "disabled" : ""}>↓</button>
          <button class="button button-light" data-drawer-duplicate data-drawer-index="${drawer.index}" type="button">Копировать</button>
          <button class="button button-light drawer-delete" data-drawer-delete data-drawer-index="${drawer.index}" type="button">Удалить</button>
        </div>
      </div>
      ${slot ? `<div class="guide-position">Ось от низа ${slot.axis} мм · ${slot.estimated ? "Доступно примерно" : "До верхней границы по оси"} ${slot.available} мм
      ${slot.floorGap!=null && !parts.isBlumTandem ? `<div>Зазор между днищами — ${String(slot.floorGap).replace(".",",")} мм</div>` : ""}
      ${slot.pushClearanceLow && !parts.isBlumTandem ? '<strong class="facade-error">Для Push-to-open нужно 58 мм от дна корпуса до оси.</strong>' : ""}
      ${tooTall ? `<strong class="facade-error">Ящик не помещается по высоте.</strong> ${suggestion ? `<button type="button" class="button button-light" data-drawer-fit data-drawer-index="${drawer.index}">Поставить борт: ${escapeHtml(drawerSideLabel(suggestion))}</button>` : "Увеличьте фасад или расстояние между осями."}` : ""}</div>` : ""}
      ${facade ? `<label class="drawer-set-link"><input type="checkbox" data-drawer-link data-drawer-index="${drawer.index}" ${facade.linked ? "checked" : ""}> Ось и ящик следуют за фасадом</label>` : ""}
      <div class="drawer-workspace-fields">
        ${facade?.linked ? `<label class="field"><span>Высота фасада, мм</span><input data-drawer-facade data-drawer-index="${drawer.index}" type="number" min="0.1" step="0.1" value="${facade.height}" /></label>` : ""}
        <label class="field"><span>Глубина, мм</span><select data-drawer-field="depth_mm" data-drawer-index="${drawer.index}">${drawer.slideLengths.map((depth) => `<option value="${depth}" ${drawer.depth_mm === depth ? "selected" : ""}>${depth}</option>`).join("")}</select></label>
        <label class="field"><span>Высота борта</span><select data-drawer-field="type" data-drawer-index="${drawer.index}">${options}</select></label>
        ${drawer.type === DRAWER_TYPE_BLUM_TANDEM ? `<label class="field"><span>Высота ящика, мм</span><input data-drawer-field="height_mm" data-drawer-index="${drawer.index}" type="number" min="30" step="0.1" value="${drawer.height_mm}" /></label>` : `<label class="field"><span>Спинка, мм</span><input data-drawer-field="rearHeight_mm" data-drawer-index="${drawer.index}" type="number" min="0.1" step="0.1" placeholder="${drawer.calculated.rearHeight ?? ""}" value="${drawer.rearHeight_mm ?? ""}" title="Оставьте пустым для стандартной высоты" /></label>`}
        <label class="field"><span>Количество</span><div class="stepper drawer-qty-stepper"><button class="stepper-button" data-drawer-step="-1" data-drawer-index="${drawer.index}" type="button">−</button><input data-drawer-field="qty" data-drawer-index="${drawer.index}" type="number" min="1" step="1" value="${drawer.qty}" /><button class="stepper-button" data-drawer-step="1" data-drawer-index="${drawer.index}" type="button">+</button></div></label>
      </div>
      <div class="drawer-workspace-calculation">${renderCalculation(drawer)}</div>
    </article>`;
}

export function renderDrawerWorkspaceFeature({ moduleListHost, editorHost, model, callbacks = {} }) {
  if (!moduleListHost || !editorHost) return;
  moduleListHost.innerHTML = model.empty
    ? `<div class="empty">В проекте пока нет модулей для ящиков.</div>`
    : model.modules.map((module) => `
      <button class="drawer-module-item${module.active ? " is-active" : ""}" data-drawer-module-id="${escapeHtml(module.id)}" type="button">
        <span><strong>${escapeHtml(module.id)}</strong><small>${escapeHtml(module.typeLabel)}</small></span>
        <span><b>${module.drawersCount}</b><small>${drawerNoun(module.drawersCount)}</small></span>
        ${module.preview ? `<span class="workspace-module-preview">${module.preview}</span>` : ""}
        <small class="workspace-module-dimensions">${escapeHtml(module.dimensions)}${module.copies > 1 ? ` · ×${module.copies}` : ""}</small>
      </button>`).join("");

  const module = model.activeModule;
  if (!module) {
    editorHost.innerHTML = `<div class="empty drawer-workspace-empty">Добавьте шкаф, мойку или индукцию, чтобы настроить ящики.</div>`;
  } else if(module.unsupported) {
    editorHost.innerHTML=`<div class="drawer-workspace-module-head"><div><h2>${escapeHtml(module.id)} · ${escapeHtml(module.typeLabel)}</h2><p>${escapeHtml(module.dimensions)}</p></div></div><div class="empty drawer-workspace-empty">У этого типа модуля ящики не предусмотрены. Выберите другой модуль только при необходимости.</div>`;
  } else {
    editorHost.innerHTML = `
      <div class="drawer-workspace-module-head">
        <div><h2>${escapeHtml(module.id)} · ${escapeHtml(module.typeLabel)}</h2><p>${escapeHtml(module.dimensions)}${module.copies > 1 ? ` · ${module.copies} экземпляра` : ""}</p></div>
        <div class="drawer-import-actions"><button class="button button-light" type="button" data-import-guides ${module.guidePlan?.slots ? "" : "disabled"}>Взять из присадки${module.guidePlan?.slots ? " · "+module.guidePlan.slots.length : ""}</button>
        <button class="button button-light" data-drawer-add type="button">Добавить ящик</button>
        <button class="button button-primary" data-drawer-set type="button">Ящики с фасадами</button></div>
      </div>
      ${module.sections.length ? `<label class="field drawer-section-field"><span>Часть модуля для ящиков</span><select data-drawer-section>${module.drawerSection === null ? '<option value="">Выберите часть</option>' : ""}${module.sections.map((section) => `<option value="${section.index}"${section.index === module.drawerSection ? " selected" : ""}>Часть ${section.index + 1} · ${String(section.width).replace(".", ",")} мм</option>`).join("")}</select></label>` : ""}
      ${module.sectionError ? `<p class="facade-error" role="status">${escapeHtml(module.sectionError)} До этого экспорт на ЧПУ остановлен.</p>` : ""}
      ${module.setError ? `<p class="facade-error" role="status">Ящики не пересчитаны вместе с фасадами. ${escapeHtml(module.setError)}</p>` : ""}
      ${module.gapScopes.map((scope) => `<fieldset class="drawer-gaps"><legend>Зазоры${scope.openingIndex === null ? "" : ` · проём ${scope.openingIndex + 1}`}, мм</legend>
        ${[["top", "Над верхним"], ["gap", "Между"], ["bottom", "Под нижним"]].filter(([key]) => key !== "gap" || scope.count > 1).map(([key, label]) => `<label class="field"><span>${label}</span><input type="number" min="0" step="0.1" data-drawer-gap="${key}" data-gap-scope="${scope.openingIndex ?? "all"}" value="${scope.gaps[key] ?? ""}" ${scope.gaps[key] === null ? 'placeholder="разные"' : ""}></label>`).join("")}</fieldset>`).join("")}
      <div class="drawer-workspace-readonly" aria-label="Параметры модуля только для чтения">${module.guidePlan?.error || (module.drawers.some(drawer=>drawer.set.facade?.linked) ? "Измените зазор или высоту фасада, и ось, присадка и борт пересчитаются. Борт или глубина, выбранные вручную, сохранятся. Проверьте монтажные зазоры." : "") || "Одна карточка на каждую ось, сверху вниз. Присадка не изменится. Высоты ориентировочные, проверьте монтажные зазоры."}</div>
      <div class="drawer-workspace-list">${module.drawers.length ? module.drawers.map((drawer) => renderDrawerRow(drawer, module.drawers.length)).join("") : `<div class="empty">В этом модуле ящиков пока нет. Нажмите «Ящики с фасадами», чтобы сразу получить фасады, присадку и ящики.</div>`}</div>`;
  }

  moduleListHost.querySelectorAll("[data-drawer-module-id]").forEach((button) => button.addEventListener("click", () => callbacks.onSelectModule?.(button.dataset.drawerModuleId)));
  editorHost.querySelector("[data-import-guides]")?.addEventListener("click",()=>callbacks.onImportGuides?.());
  editorHost.querySelector("[data-drawer-section]")?.addEventListener("change", (event) => { if (event.currentTarget.value !== "") callbacks.onSection?.(Number(event.currentTarget.value)); });
  editorHost.querySelector("[data-drawer-add]")?.addEventListener("click", () => callbacks.onAdd?.());
  editorHost.querySelector("[data-drawer-set]")?.addEventListener("click", () => callbacks.onDrawerSet?.());
  editorHost.querySelectorAll("[data-drawer-fit]").forEach((button) => button.addEventListener("click", () => callbacks.onFit?.(Number(button.dataset.drawerIndex))));
  editorHost.querySelectorAll("[data-drawer-link]").forEach((input) => input.addEventListener("change", () => callbacks.onLink?.(Number(input.dataset.drawerIndex), input.checked)));
  editorHost.querySelectorAll("[data-drawer-facade]").forEach((input) => input.addEventListener("change", () => callbacks.onFacadeHeight?.(Number(input.dataset.drawerIndex), input.valueAsNumber)));
  editorHost.querySelectorAll("[data-drawer-gap]").forEach((input) => input.addEventListener("change", () => callbacks.onGap?.(input.dataset.gapScope === "all" ? null : Number(input.dataset.gapScope), input.dataset.drawerGap, input.valueAsNumber)));
  editorHost.querySelectorAll("[data-drawer-delete]").forEach((button) => button.addEventListener("click", () => callbacks.onDelete?.(Number(button.dataset.drawerIndex))));
  editorHost.querySelectorAll("[data-drawer-duplicate]").forEach((button) => button.addEventListener("click", () => callbacks.onDuplicate?.(Number(button.dataset.drawerIndex))));
  editorHost.querySelectorAll("[data-drawer-move]").forEach((button) => button.addEventListener("click", () => callbacks.onMove?.(Number(button.dataset.drawerIndex), Number(button.dataset.drawerMove))));
  editorHost.querySelectorAll("[data-drawer-step]").forEach((button) => button.addEventListener("click", () => callbacks.onStep?.(Number(button.dataset.drawerIndex), Number(button.dataset.drawerStep))));
  editorHost.querySelectorAll("[data-drawer-field]").forEach((input) => {
    const commit = () => callbacks.onCommit?.(Number(input.dataset.drawerIndex), input.dataset.drawerField, input.value);
    input.addEventListener("change", commit);
    if (input.tagName === "INPUT") input.addEventListener("blur", commit);
  });
}
