import { escapeHtml } from "../html.js";
import { copySectionShelves, copySectionWidths, sectionLayout, MAX_SECTION_SHELVES } from "../../domain/section-shelves.js";

const shelves = (count) => {
  const last = count % 10, tens = count % 100;
  return `${count} ${last === 1 && tens !== 11 ? "полка" : last > 1 && last < 5 && (tens < 12 || tens > 14) ? "полки" : "полок"}`;
};

export function sectionShelvesSummary(module) {
  return Object.entries(copySectionShelves(module)).map(([index, section]) => `часть ${Number(index) + 1}: ${shelves(section.count)}`).join(", ");
}

/** Редкая настройка: без перегородки блока нет, с перегородкой это одна свёрнутая строка. */
export function sectionShelvesHtml(module, project, { open = false, index = 0 } = {}) {
  const sections = sectionLayout(module, project.materialThickness_mm);
  if (!sections.length) return "";
  const current = sections[index] || sections[0];
  const common = Number(module.shelves_count) || 0;
  const hasAny = sections.some((section) => section.marks.length);
  const conflict = common ? `<p class="section-shelves-note">В модуле ${shelves(common)} на всю ширину, они проходят сквозь перегородку.${hasAny ? " Уберите их, чтобы присадка частей была верной." : ""}</p>
      ${hasAny ? "" : '<button type="button" class="button button-light" data-section-split>Перенести полки в каждую часть</button>'}` : "";
  const widthsText = copySectionWidths(module).length ? `ширина ${sections.map((section) => section.width).join(" / ")} мм` : "";
  const editor = `
      <div class="section-shelves-parts" role="group" aria-label="Часть модуля">${sections.map((section) =>
        `<button type="button" class="button button-light${section === current ? " is-selected" : ""}" data-section-index="${section.index}" aria-pressed="${section === current}">Часть ${section.index + 1}${section.marks.length ? ` · ${section.marks.length}` : ""}</button>`).join("")}</div>
      <label class="field"><span>Ширина части ${current.index + 1} в свету, мм</span><input data-section-width type="number" inputmode="decimal" min="0.1" step="0.1" value="${current.width}"></label>
      <p class="section-shelves-note">${current.fixedWidth ? "Размер задан." : "Размер считается из остатка."} Части слева направо, без толщины перегородок. ${widthsText ? "" : "Сейчас все одинаковые."}</p>
      ${widthsText ? '<button type="button" class="button button-light" data-section-equal-widths>Сделать части одинаковыми</button>' : ""}
      ${common && !hasAny ? "" : `<label class="field"><span>Полок в части ${current.index + 1}</span><div class="stepper"><button class="stepper-button" data-section-step="-1" type="button" aria-label="Меньше полок">−</button><input data-section-count type="number" inputmode="numeric" min="0" max="${MAX_SECTION_SHELVES}" step="1" value="${current.marks.length}"><button class="stepper-button" data-section-step="1" type="button" aria-label="Больше полок">+</button></div></label>`}
      ${current.error ? `<p class="section-shelves-error" role="alert">${escapeHtml(current.error[0].toUpperCase() + current.error.slice(1))}.</p>` : ""}
      ${current.marks.length ? `<div class="section-shelves-marks">${current.marks.map((mark, i) =>
        `<label class="field"><span>Полка ${i + 1}, мм</span><input data-section-mark="${i}" type="number" inputmode="decimal" step="0.1" min="0" value="${mark}"></label>`).join("")}</div>
      <p class="section-shelves-note">Размер от верхнего торца боковины до центра отверстия.</p>
      <label class="field"><span>Отверстия под полку</span><select data-section-mode><option value="3"${current.modes.includes(3) ? " selected" : ""}>По 3 отверстия</option><option value="1"${current.modes.includes(3) ? "" : " selected"}>По 1 отверстию</option></select></label>
      <div class="section-shelves-actions">${current.custom ? '<button type="button" class="button button-light" data-section-equal>Расставить поровну</button>' : ""}<button type="button" class="button button-light" data-section-download>SVG присадки</button></div>` : ""}`;
  return `<details class="section-shelves"${open ? " open" : ""}><summary><span>Полки в частях</span><small>${escapeHtml([sectionShelvesSummary(module), widthsText].filter(Boolean).join(" · ") || "нет")}</small></summary><div class="section-shelves-body">${conflict}${editor}</div></details>`;
}

export function renderSectionShelvesFeature({ host, module, project, ui, callbacks = {} }) {
  if (!host) return;
  host.innerHTML = sectionShelvesHtml(module, project, ui);
  const details = host.querySelector("details");
  if (!details) return;
  // toggle приходит и при первой отрисовке открытого блока.
  details.addEventListener("toggle", () => { if (details.open !== ui.open) callbacks.onToggle?.(details.open); });
  const index = sectionLayout(module, project.materialThickness_mm)[ui.index] ? ui.index : 0;
  const count = host.querySelector("[data-section-count]");
  const on = (selector, event, handler) => host.querySelectorAll(selector).forEach((element) => element.addEventListener(event, () => handler(element)));
  on("[data-section-index]", "click", (button) => callbacks.onSelect?.(Number(button.dataset.sectionIndex)));
  on("[data-section-step]", "click", (button) => callbacks.onCount?.(index, Number(count.value) + Number(button.dataset.sectionStep)));
  on("[data-section-count]", "change", (input) => callbacks.onCount?.(index, input.value === "" ? NaN : Number(input.value)));
  on("[data-section-mark]", "change", (input) => callbacks.onMark?.(index, Number(input.dataset.sectionMark), input.value === "" ? NaN : Number(input.value)));
  on("[data-section-mode]", "change", (select) => callbacks.onMode?.(index, Number(select.value)));
  on("[data-section-width]", "change", (input) => callbacks.onWidth?.(index, input.value === "" ? NaN : Number(input.value)));
  on("[data-section-equal-widths]", "click", () => callbacks.onEqualWidths?.());
  on("[data-section-equal]", "click", () => callbacks.onEqual?.(index));
  on("[data-section-split]", "click", () => callbacks.onSplit?.());
  on("[data-section-download]", "click", () => callbacks.onDownload?.());
}
