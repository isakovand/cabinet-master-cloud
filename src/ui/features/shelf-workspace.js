import { escapeHtml } from "../html.js";
import { countSectionShelves } from "../../domain/section-shelves.js";

export function buildShelfWorkspaceViewModel({ modules = [], activeModuleId = "", thumbnail, getTypeLabel = (type) => String(type || "") } = {}) {
  const active = modules.find((module) => String(module.id) === String(activeModuleId)) || modules[0] || null;
  return {
    empty: modules.length === 0,
    activeModuleId: active?.id || "",
    modules: modules.map((module) => ({
      ...(thumbnail ? { preview: thumbnail(module) } : {}),
      id: String(module.id),
      typeLabel: getTypeLabel(module.type),
      dimensions: `${module.width_mm} × ${module.height_mm} × ${module.depth_mm} мм`,
      shelvesCount: Math.max(0, Number(module.shelves_count) || 0) + countSectionShelves(module),
      guidesCount: Array.isArray(module.shelfGuides) ? module.shelfGuides.length : 0,
      active: module === active
    })),
    activeModule: active ? {
      id: String(active.id),
      typeLabel: getTypeLabel(active.type),
      dimensions: `${active.width_mm} × ${active.height_mm} × ${active.depth_mm} мм`,
      shelvesCount: Math.max(0, Number(active.shelves_count) || 0)
    } : null
  };
}

export function renderShelfWorkspaceFeature({ moduleListHost, editorHost, model, callbacks = {} }) {
  if (!moduleListHost || !editorHost) return {};
  moduleListHost.innerHTML = model.empty
    ? `<div class="empty">В проекте пока нет модулей.</div>`
    : model.modules.map((module) => `
      <button class="drawer-module-item shelf-module-item${module.active ? " is-active" : ""}" data-shelf-module-id="${escapeHtml(module.id)}" type="button">
        <span><strong>${escapeHtml(module.id)}</strong><small>${escapeHtml(module.typeLabel)}</small></span>
        <span><b>${module.shelvesCount}</b><small>полок</small></span>
        ${module.preview ? `<span class="workspace-module-preview">${module.preview}</span>` : ""}
        <small class="workspace-module-dimensions">${escapeHtml(module.dimensions)}<span>Направляющих: ${module.guidesCount}</span></small>
      </button>`).join("");

  const module = model.activeModule;
  if (!module) {
    editorHost.innerHTML = `<div class="empty shelf-workspace-empty">Добавьте модуль, чтобы настроить полки и направляющие.</div>`;
    return {};
  }

  editorHost.innerHTML = `
    <div class="shelf-workspace-module-head">
      <div><h2>${escapeHtml(module.id)} · ${escapeHtml(module.typeLabel)}</h2><p>${escapeHtml(module.dimensions)}</p></div>
      <label class="field shelf-workspace-count"><span>Количество полок</span><div class="stepper"><button class="stepper-button" data-shelf-count-step="-1" type="button">−</button><input data-shelf-count type="number" min="0" step="1" value="${module.shelvesCount}" /><button class="stepper-button" data-shelf-count-step="1" type="button">+</button></div></label>
    </div>
    <div class="drawer-workspace-readonly">Габариты корпуса изменяются на основной странице. Настройки ниже сразу используются в проекте и расчётах.</div>
    <div data-section-shelves-host></div>
    <div data-facade-host></div>
    <div data-shelf-editor-host></div>
    <div data-guide-editor-host></div>`;

  moduleListHost.querySelectorAll("[data-shelf-module-id]").forEach((button) => button.addEventListener("click", () => callbacks.onSelectModule?.(button.dataset.shelfModuleId)));
  editorHost.querySelectorAll("[data-shelf-count-step]").forEach((button) => button.addEventListener("click", () => callbacks.onCountStep?.(Number(button.dataset.shelfCountStep))));
  const countInput = editorHost.querySelector("[data-shelf-count]");
  const commit = () => callbacks.onCountCommit?.(countInput?.value);
  countInput?.addEventListener("change", commit);
  countInput?.addEventListener("blur", commit);

  return {
    sectionHost: editorHost.querySelector("[data-section-shelves-host]"),
    facadeHost: editorHost.querySelector("[data-facade-host]"),
    shelfHost: editorHost.querySelector("[data-shelf-editor-host]"),
    guideHost: editorHost.querySelector("[data-guide-editor-host]")
  };
}
