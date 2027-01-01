import { COVER_SHEETS, coverSettings, sanitizeCover, validCoverSize } from "../../domain/cover-cut.js";
import { buildCoverSheets, coverPrintProblem, renderCoverHtml } from "../../exports/cover-sheet.js";
import { sheetNumber } from "../../exports/fronts-sheet.js";
import { escapeHtml } from "../html.js";

const mm = value => sheetNumber(value, "mm");
const TABS = [["parts", "Детали на А4"], ["layout", "Раскладка на листе"]];

/** Чертежи закрывных деталей и раскладка на листе. Настройки сохраняются в изделии при закрытии. */
export function openCoverSheet({ documentRef = document, group, project, settings, onPrint, onSave } = {}) {
  documentRef.querySelector(".cover-sheet-dialog")?.remove();
  const draft = coverSettings(group.cover), before = JSON.stringify(sanitizeCover(group.cover)), previousFocus = documentRef.activeElement;
  draft.grain = { ...draft.grain };
  let tab = "parts", built = null, own = !COVER_SHEETS.some(([l, w]) => l === draft.length_mm && w === draft.width_mm);
  let onlyDoors = false;
  const build = () => { built = buildCoverSheets(group, project, settings, onlyDoors ? { ...draft, fronts: true } : draft); };
  build();
  // Без планок и щитов раскладывать можно только фасады.
  if (!built.cover.length) { onlyDoors = true; tab = "layout"; build(); }
  const number = (key, label) => `<label class="vc-field"><span>${label}</span><input type="number" inputmode="decimal" min="0" step="0.1" value="${draft[key]}" data-cv-size="${key}"></label>`;
  const dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog drawer-set-dialog fronts-sheet-dialog cover-sheet-dialog";
  dialog.setAttribute("aria-labelledby", "cover-sheet-title");
  dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="cover-sheet-title">Закрывные детали</h2><p data-cv-info></p></div><button class="vc-close" type="button" data-cv-close aria-label="Закрыть">×</button></header>
    <div class="vc-toggle" role="group" aria-label="Что показать" data-cv-tabs>${TABS.map(([key, label]) => `<button type="button" data-cv-tab="${key}"${key === "parts" && onlyDoors ? " disabled" : ""}>${label}</button>`).join("")}</div>
    <p class="vc-errors fronts-sheet-warning" data-cv-warning role="status" hidden></p>
    <div class="fronts-sheet-body">
      <div class="cover-view"><div class="fronts-sheet-pages" data-cv-pages tabindex="0" aria-label="Просмотр страниц. Нажмите, чтобы увеличить"></div><p class="vc-hint" data-cv-swipe></p></div>
      <div class="fronts-sheet-fields">
        <div data-cv-layout-fields class="fronts-sheet-fields">
          <label class="vc-field"><span>Формат листа, мм</span><select data-cv-format>${COVER_SHEETS.map(([l, w]) => `<option value="${l}x${w}"${!own && l === draft.length_mm && w === draft.width_mm ? " selected" : ""}>${l} × ${w}</option>`).join("")}<option value="own"${own ? " selected" : ""}>Свой размер</option></select></label>
          <div class="vc-dimensions cb-pair" data-cv-own>${number("length_mm", "Длина, вдоль текстуры")}${number("width_mm", "Ширина")}</div>
          <div class="vc-dimensions cb-pair">${number("kerf_mm", "Пропил, мм")}${number("edge_mm", "Отступ, мм")}</div>
          <label class="vc-check"><input type="checkbox" data-cv-flag="rotate"${draft.rotate ? " checked" : ""}> Разрешить поворот деталей</label>
          <p class="vc-hint" data-cv-rotate-hint></p>
          ${built.hasDoors && !onlyDoors ? `<label class="vc-check"><input type="checkbox" data-cv-flag="fronts"${draft.fronts ? " checked" : ""}> Вместе с дверями и фасадами</label>` : ""}
        </div>
        <fieldset class="fronts-sheet-pick"><legend>Направление текстуры</legend><div class="fronts-sheet-all"><button type="button" class="button button-light" data-cv-all="long">Все вдоль</button><button type="button" class="button button-light" data-cv-all="any">Все без направления</button></div><div data-cv-grains></div></fieldset>
      </div>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-cv-close>Закрыть</button><button type="submit" class="button button-primary">Печать или PDF</button></footer></form>`;
  const q = selector => dialog.querySelector(selector), close = () => { if (dialog.open) dialog.close(); else dialog.remove(); };
  const shown = () => tab === "parts" ? built.cover : built.cut;
  function renderGrains() {
    q("[data-cv-grains]").innerHTML = shown().map((item, index) => {
      const long = item.w >= item.h ? "x" : "y", now = item.grain === null ? "any" : item.grain === long ? "long" : "short";
      return `<label class="cover-grain"><span><b>${item.code} · ${mm(item.w)} × ${mm(item.h)}</b> · ${item.qty} шт.<br><small>${escapeHtml(item.name)}</small></span><select data-cv-grain="${index}">${[["long", "Вдоль длинной стороны"], ["short", "Вдоль короткой стороны"], ["any", "Без направления"]].map(([value, label]) => `<option value="${value}"${value === now ? " selected" : ""}>${label}</option>`).join("")}</select></label>`;
    }).join("");
  }
  // На чертеже планка лежит, поэтому ось рисунка переводится обратно в ширину или высоту детали.
  function setGrain(item, way) {
    const long = item.w >= item.h ? "x" : "y", axis = way === "long" ? long : long === "x" ? "y" : "x";
    for (const id of item.ids) draft.grain[id] = way === "any" ? "any" : (axis === "x") === item.lying ? "h" : "w";
  }
  function render() {
    build();
    const pages = built[tab], sheets = built.plans.reduce((sum, plan) => sum + plan.sheets.length, 0), problem = coverPrintProblem(built, tab);
    dialog.querySelectorAll("[data-cv-tab]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.cvTab === tab)));
    q("[data-cv-layout-fields]").hidden = tab !== "layout";
    q("[data-cv-own]").hidden = !own;
    q("[data-cv-rotate-hint]").textContent = draft.rotate ? "Детали ложатся как плотнее, направление текстуры не учитывается." : "Текстура деталей идёт вдоль длины листа. Детали без направления можно повернуть.";
    q("[data-cv-info]").textContent = tab === "parts" ? `${group.name} · деталей: ${built.cover.reduce((sum, item) => sum + item.qty, 0)} · страниц А4: ${pages.length}`
      : `${group.name} · деталей: ${built.plans.reduce((sum, plan) => sum + plan.count, 0)} · листов ${mm(draft.length_mm)} × ${mm(draft.width_mm)}: ${sheets}`;
    const warning = q("[data-cv-warning]");
    warning.hidden = !problem;
    warning.textContent = problem;
    q("[data-cv-pages]").dataset.cvPages = tab;
    q("[data-cv-pages]").innerHTML = pages.join("") || "<p>Раскладывать нечего.</p>";
    q("[data-cv-swipe]").textContent = pages.length > 1 ? `Листов: ${pages.length}, листайте вбок. Нажмите на лист, чтобы увеличить.` : pages.length ? "Нажмите на лист, чтобы увеличить." : "";
    q('[type="submit"]').disabled = !pages.length || !!problem;
  }
  dialog.addEventListener("click", event => {
    const next = event.target.closest("[data-cv-tab]")?.dataset.cvTab;
    const all = event.target.closest("[data-cv-all]")?.dataset.cvAll, page = event.target.closest("[data-cv-pages] > svg");
    if (all) { for (const item of shown()) setGrain(item, all); render(); renderGrains(); }
    else if (page) {
      // Увеличенный лист остаётся под тем же местом, на которое нажали.
      const view = q("[data-cv-pages]"), before = page.getBoundingClientRect(), x = (event.clientX - before.left) / before.width, y = (event.clientY - before.top) / before.height;
      view.classList.toggle("is-zoomed");
      const after = page.getBoundingClientRect(), box = view.getBoundingClientRect();
      view.scrollLeft += after.left + after.width * x - box.left - box.width / 2; view.scrollTop += after.top + after.height * y - box.top - box.height / 2;
    } else if (next) { tab = next; q("[data-cv-pages]").classList.remove("is-zoomed"); q("[data-cv-pages]").scrollTo?.(0, 0); render(); renderGrains(); }
    else if (event.target === dialog || event.target.closest("[data-cv-close]")) close();
  });
  dialog.addEventListener("change", event => {
    const el = event.target, { cvFlag, cvSize, cvGrain } = el.dataset;
    if (el.hasAttribute("data-cv-format")) {
      own = el.value === "own";
      if (!own) [draft.length_mm, draft.width_mm] = el.value.split("x").map(Number);
      for (const key of ["length_mm", "width_mm"]) q(`[data-cv-size="${key}"]`).value = draft[key];
    } else if (cvFlag) draft[cvFlag] = el.checked;
    else if (cvSize) { if (validCoverSize(cvSize, el.valueAsNumber)) draft[cvSize] = el.valueAsNumber; else el.value = draft[cvSize]; }
    else if (cvGrain !== undefined) setGrain(shown()[cvGrain], el.value);
    else return;
    render();
    if (cvFlag === "fronts" || cvGrain !== undefined) { renderGrains(); if (cvGrain !== undefined) q(`[data-cv-grain="${cvGrain}"]`)?.focus({ preventScroll: true }); }
  });
  dialog.addEventListener("close", () => { const next = sanitizeCover(draft); if (JSON.stringify(next) !== before) onSave?.(next); dialog.remove(); previousFocus?.focus?.(); });
  q("form").addEventListener("submit", event => {
    event.preventDefault(); render();
    if (built[tab].length && !coverPrintProblem(built, tab)) onPrint?.(renderCoverHtml(built[tab], { title: `${TABS.find(([key]) => key === tab)[1]} — ${group.name}`, landscape: tab === "layout" }));
  });
  documentRef.body.append(dialog);
  render(); renderGrains();
  dialog.showModal();
  return dialog;
}
