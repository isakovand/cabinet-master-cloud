import { DETAIL_GROUP_DRAWER, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_OTHER, DETAIL_GROUP_VERTICAL } from "../../config.js";
import { displayMaterial } from "../../utils.js";
import { escapeHtml } from "../html.js";

const normalizeGroup = (value) => [DETAIL_GROUP_VERTICAL, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER].includes(value) ? value : DETAIL_GROUP_OTHER;

/**
 * Полки в распиле выделяются своим цветом. Формально они горизонтальные детали
 * и раньше сливались с дном и крышей, а на полосе их обычно больше всего и
 * отмеряют их отдельно. Признак — имя детали, как и везде в проекте
 * (getNestingPartCategory, getNestingPieceFilterKey).
 *
 * Цвет берётся только на отрисовке: подпись полосы (signature) намеренно не
 * трогаем — по ней хранятся отметки чек-листа, и её изменение обнулило бы
 * отмеченное у всех, кто уже начал распил.
 */
const SHELF_PART_NAME = "Полка";
export const cutChipGroup = (cut) => (cut?.partName === SHELF_PART_NAME ? "shelf" : normalizeGroup(cut?.partGroup));
export const stripFilterKey = (cut) => {
  if (String(cut?.detailId || "").startsWith("custom:")) return "custom";
  if (cut?.partName === SHELF_PART_NAME) return "shelves";
  if (String(cut?.partName || "").toLowerCase().includes("перегород")) return "partitions";
  if (cutChipGroup(cut) === "drawer") return String(cut?.partName || "").startsWith("Дно ящика") ? "drawerBottoms" : "drawerRears";
  return cutChipGroup(cut) === "vertical" ? "vertical" : "horizontal";
};
const normalizeStripFilters = (filters = {}) => ({
  vertical: filters.vertical !== false,
  horizontal: filters.horizontal !== false,
  custom: filters.custom !== false,
  shelves: filters.shelves !== false,
  partitions: filters.partitions !== false,
  drawerBottoms: filters.drawerBottoms !== false,
  drawerRears: filters.drawerRears !== false
});
const checklistKey = (group) => `strip:${group.signature}`;
const cutKey = (group, index) => `cut:${group.signature}:${index}`;
const cloneChecklist = (value = {}) => ({ strips: { ...(value.strips || {}) }, cuts: { ...(value.cuts || {}) } });

export function groupStripLayouts(layouts = []) {
  const groups = [];
  layouts.forEach((layout) => {
    const canonicalCuts = layout.cuts
      .map((cut) => ({ cutLength_mm: cut.cutLength_mm, group: cutChipGroup(cut) }))
      .sort((left, right) => left.cutLength_mm - right.cutLength_mm || left.group.localeCompare(right.group));
    const signature = JSON.stringify({
      material: layout.material,
      stripWidth_mm: layout.stripWidth_mm,
      usableLength_mm: layout.usableLength_mm,
      cuts: canonicalCuts,
      leftover_mm: layout.leftover_mm
    });
    const existing = groups.find((group) => group.signature === signature);
    if (existing) {
      existing.count += 1;
      existing.endStripNo = layout.stripNo;
    } else groups.push({ signature, count: 1, startStripNo: layout.stripNo, endStripNo: layout.stripNo, layout });
  });
  return groups;
}

export function groupLayoutsByStripWidth(layouts = []) {
  const map = new Map();
  layouts.forEach((layout) => {
    const key = `${layout.material}|${layout.stripWidth_mm}|${layout.usableLength_mm}`;
    if (!map.has(key)) map.set(key, { key, material: layout.material, stripWidth_mm: layout.stripWidth_mm, usableLength_mm: layout.usableLength_mm, layouts: [] });
    map.get(key).layouts.push(layout);
  });
  return Array.from(map.values()).sort((left, right) => left.material === right.material
    ? right.stripWidth_mm - left.stripWidth_mm
    : left.material.localeCompare(right.material, "ru"));
}

export function isCutInactive(checklist, group, index) {
  return Boolean(checklist?.cuts?.[cutKey(group, index)]);
}

export function areAllCutsInactive(checklist, group) {
  return group.layout.cuts.length > 0 && group.layout.cuts.every((_, index) => isCutInactive(checklist, group, index));
}

export function isStripInactive(checklist, group) {
  return Boolean(checklist?.strips?.[checklistKey(group)]) || areAllCutsInactive(checklist, group);
}

export function setStripInactive(checklist, group, inactive) {
  const next = cloneChecklist(checklist);
  const key = checklistKey(group);
  if (inactive) next.strips[key] = true;
  else {
    delete next.strips[key];
    group.layout.cuts.forEach((_, index) => delete next.cuts[cutKey(group, index)]);
  }
  return next;
}

export function toggleCutInactive(checklist, group, index) {
  const next = cloneChecklist(checklist);
  delete next.strips[checklistKey(group)];
  const key = cutKey(group, index);
  if (next.cuts[key]) delete next.cuts[key];
  else next.cuts[key] = true;
  if (areAllCutsInactive(next, group)) next.strips[checklistKey(group)] = true;
  return next;
}

const sectionTitle = (section) => `${section.stripWidth_mm} мм · ${displayMaterial(section.material)}`;
const mapTitle = (group, showWidth = true) => {
  const stripLabel = group.count > 1 ? `${group.startStripNo}–${group.endStripNo}` : `${group.startStripNo}`;
  return `${stripLabel}. ${showWidth ? `${group.layout.stripWidth_mm} мм · ` : ""}заготовка ${group.layout.usableLength_mm} · детали ${group.layout.cuts.length} шт.`;
};
const groupModel = (group, checklist = null, filters = null) => ({
  group,
  title: mapTitle(group, false),
  count: group.count,
  inactive: checklist ? isStripInactive(checklist, group) : false,
  cuts: group.layout.cuts.map((cut, index) => ({
    index,
    length: cut.cutLength_mm,
    group: cutChipGroup(cut),
    title: `${cut.moduleId} · ${cut.partName}`,
    inactive: checklist ? isCutInactive(checklist, group, index) : false,
    visible: !filters || filters[stripFilterKey(cut)] !== false
  })).filter((cut) => cut.visible),
  leftover_mm: group.layout.leftover_mm
});

export function buildStripMapsViewModel(layouts = [], rawFilters = null) {
  const filters = rawFilters ? normalizeStripFilters(rawFilters) : null;
  return {
    empty: layouts.length === 0,
    sections: groupLayoutsByStripWidth(layouts).map((section) => ({
      title: sectionTitle(section),
      stripsCount: section.layouts.length,
      groups: groupStripLayouts(section.layouts).map((group) => groupModel(group, null, filters)).filter((group) => group.cuts.length)
    }))
  };
}

export function buildCutPageViewModel(layouts = [], checklist = {}, activeKey = "", rawFilters = null) {
  const filters = rawFilters ? normalizeStripFilters(rawFilters) : null;
  const sections = groupLayoutsByStripWidth(layouts);
  const hasVisibleCuts = (section) => section.layouts.some((layout) => !filters || layout.cuts.some((cut) => filters[stripFilterKey(cut)] !== false));
  const resolvedKey = sections.some((section) => section.key === activeKey && hasVisibleCuts(section))
    ? activeKey
    : (sections.find((section) => hasVisibleCuts(section) && groupStripLayouts(section.layouts).some((group) => !isStripInactive(checklist, group)))
      || sections.find(hasVisibleCuts)
      || sections[0])?.key || "";
  const tabs = sections.map((section) => {
    const groups = groupStripLayouts(section.layouts);
    const visibleGroups = groups.filter((group) => !filters || group.layout.cuts.some((cut) => filters[stripFilterKey(cut)] !== false));
    const activeCount = visibleGroups.reduce((sum, group) => sum + (isStripInactive(checklist, group) ? 0 : group.count), 0);
    const totalCount = visibleGroups.reduce((sum, group) => sum + group.count, 0);
    return { key: section.key, label: `${section.stripWidth_mm} мм`, activeCount, totalCount, active: section.key === resolvedKey, done: activeCount === 0 };
  });
  const activeSection = sections.find((section) => section.key === resolvedKey);
  return {
    empty: layouts.length === 0,
    activeKey: resolvedKey,
    tabs,
    section: activeSection ? {
      title: sectionTitle(activeSection),
      stripsCount: activeSection.layouts.length,
      groups: groupStripLayouts(activeSection.layouts)
        .sort((left, right) => Number(isStripInactive(checklist, left)) - Number(isStripInactive(checklist, right)) || left.startStripNo - right.startStripNo)
        .map((group) => groupModel(group, checklist, filters))
        .filter((group) => group.cuts.length)
    } : null
  };
}

export const renderStripLegendHtml = () => `<div class="strip-legend"><span><i class="legend-swatch part-vertical"></i>Вертикаль</span><span><i class="legend-swatch part-horizontal"></i>Горизонталь</span><span><i class="legend-swatch part-shelf"></i>Полки</span><span><i class="legend-swatch part-drawer"></i>Ящики</span><span><i class="legend-swatch part-rest"></i>Остаток</span></div>`;

export function renderStripMapRowHtml(model) {
  const cuts = model.cuts.map((cut) => `<span class="chip chip-${cut.group}" title="${escapeHtml(cut.title)}">${cut.length}</span>`).join(`<span class="chip-separator">|</span>`);
  return `<div class="strip-map-header">${escapeHtml(model.title)}</div><div class="chips">${cuts}<span class="chip-separator">|</span><span class="chip chip-rest">${model.leftover_mm}</span>${model.count > 1 ? `<span class="chip-copy">×${model.count}</span>` : ""}</div>`;
}

export function renderStripMapsFeature({ host, model }) {
  if (!host) return;
  host.innerHTML = model.empty ? `<div class="empty">Карты полос появятся после расчета.</div>` : renderStripLegendHtml();
  model.sections.forEach((sectionModel) => {
    const section = host.ownerDocument.createElement("section");
    section.className = "strip-width-section";
    section.innerHTML = `<div class="strip-width-head"><h3>${escapeHtml(sectionModel.title)}</h3><span>${sectionModel.stripsCount} полос</span></div>`;
    sectionModel.groups.forEach((group) => {
      const row = host.ownerDocument.createElement("div");
      row.className = "strip-map-row";
      row.innerHTML = renderStripMapRowHtml(group);
      section.appendChild(row);
    });
    host.appendChild(section);
  });
}

export function renderCutGroupHtml(model) {
  const cuts = model.cuts.map((cut) => `<button class="chip chip-${cut.group} cut-chip${cut.inactive ? " is-inactive" : ""}" data-cut-index="${cut.index}" title="${escapeHtml(cut.title)}" type="button">${cut.length}</button>`).join(`<span class="chip-separator">|</span>`);
  const copy = model.count > 1 ? `<div class="cut-copy-count">×${model.count}</div>` : `<div class="cut-copy-count cut-copy-count-empty" aria-hidden="true"></div>`;
  return `<label class="cut-strip-check"><input type="checkbox" aria-label="Полоса готова" ${model.inactive ? "checked" : ""} /><span></span></label>${copy}<div class="cut-strip-main"><div class="chips">${cuts}<span class="chip-separator">|</span><span class="chip chip-rest">${model.leftover_mm}</span></div></div>`;
}

/**
 * Готовность полосы после отметки отдельных размеров. Дублирует то, к чему
 * придёт `toggleCutInactive` + `isStripInactive`, но считается на месте, до
 * перерисовки: от этого зависит, поменяет ли строка место в списке и нужна ли
 * подтверждающая пауза. Расхождение с редьюсером ломало бы анимацию, поэтому
 * совпадение закреплено тестом.
 */
export function nextStripInactive(cuts, inactiveIndices) {
  return cuts.length > 0 && cuts.every((cut) => inactiveIndices.has(cut.index));
}

/**
 * Пауза между отметкой полосы и пересортировкой списка, мс. Отмеченные полосы
 * уезжают в конец списка (см. сортировку в buildCutPageViewModel), и без паузы
 * строка исчезала из-под курсора мгновенно: было непонятно, засчитался ли клик,
 * а следующий клик попадал уже в соседнюю полосу.
 */
const CUT_COMMIT_DELAY_MS = 420;

/**
 * Отложить перерисовку на время подтверждающей анимации. Задержка нужна ровно
 * тогда, когда строка меняет своё место в списке; при `prefers-reduced-motion`
 * и вне браузера (тесты) изменение применяется сразу.
 */
function commitCutChange(row, willReorder, apply) {
  const view = row.ownerDocument?.defaultView;
  const schedule = typeof view?.setTimeout === "function" ? view.setTimeout.bind(view) : null;
  const reduceMotion = view?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
  if (!willReorder || !schedule || reduceMotion) {
    apply();
    return;
  }
  row.classList.add("is-pending");
  schedule(apply, CUT_COMMIT_DELAY_MS);
}

export function renderCutPageFeature({ host, model, onSelectSection, onSetStrip, onToggleCut }) {
  if (!host) return;
  host.innerHTML = model.empty ? `<div class="empty">Распил появится после расчета деталей.</div>` : renderStripLegendHtml();
  if (model.empty) return;
  const tabs = host.ownerDocument.createElement("div");
  tabs.className = "cut-width-tabs";
  tabs.setAttribute("role", "tablist");
  model.tabs.forEach((tab) => {
    const button = host.ownerDocument.createElement("button");
    button.className = `cut-width-tab${tab.active ? " is-active" : ""}${tab.done ? " is-done" : ""}`;
    button.type = "button";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", tab.active ? "true" : "false");
    button.innerHTML = `<span>${escapeHtml(tab.label)}</span><small>${tab.activeCount}/${tab.totalCount}</small>`;
    button.addEventListener("click", () => onSelectSection?.(tab.key));
    tabs.appendChild(button);
  });
  host.appendChild(tabs);
  if (!model.section) return;
  const section = host.ownerDocument.createElement("section");
  section.className = "strip-width-section cut-width-section";
  section.innerHTML = `<div class="strip-width-head"><h2>${escapeHtml(model.section.title)}</h2><span>${model.section.stripsCount} полос</span></div>`;
  model.section.groups.forEach((groupModel) => {
    const row = host.ownerDocument.createElement("section");
    row.className = `strip-map-row cut-strip-row${groupModel.inactive ? " is-strip-inactive" : ""}`;
    row.innerHTML = renderCutGroupHtml(groupModel);

    // Состояние строки ведётся локально, чтобы показать результат клика сразу,
    // а перерисовку всего списка отдать анимации.
    const inactiveCuts = new Set(groupModel.cuts.filter((cut) => cut.inactive).map((cut) => cut.index));
    let rowInactive = groupModel.inactive;
    const allCutsInactive = () => nextStripInactive(groupModel.cuts, inactiveCuts);

    row.querySelector(".cut-strip-check input")?.addEventListener("change", (event) => {
      const inactive = event.currentTarget.checked;
      row.classList.toggle("is-strip-inactive", inactive);
      commitCutChange(row, inactive !== rowInactive, () => onSetStrip?.(groupModel.group, inactive));
      rowInactive = inactive;
    });

    row.querySelectorAll("[data-cut-index]").forEach((button) => button.addEventListener("click", (event) => {
      const index = Number(event.currentTarget.dataset.cutIndex);
      if (inactiveCuts.has(index)) inactiveCuts.delete(index);
      else inactiveCuts.add(index);
      event.currentTarget.classList.toggle("is-inactive", inactiveCuts.has(index));
      // Полоса меняет место в списке только когда меняется её готовность
      // целиком; отдельные размеры отмечаются без задержки.
      const inactive = allCutsInactive();
      row.classList.toggle("is-strip-inactive", inactive);
      commitCutChange(row, inactive !== rowInactive, () => onToggleCut?.(groupModel.group, index));
      rowInactive = inactive;
    }));

    section.appendChild(row);
  });
  host.appendChild(section);
}
