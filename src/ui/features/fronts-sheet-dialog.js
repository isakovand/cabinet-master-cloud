import { sanitizeFrontSheet } from "../../domain/combina-front-settings.js";
import { buildFrontsSheet, hingeIssues, renderFrontsSheetHtml, sheetNumber } from "../../exports/fronts-sheet.js";
import { escapeHtml } from "../html.js";

/** Просмотр и печать листа фасадов. Подписи сохраняются в проекте. */
export function openFrontsSheet({ documentRef = document, group, project, settings, onPrint, onSave } = {}) {
  documentRef.querySelector(".fronts-sheet-dialog")?.remove();
  const saved = group.fronts.sheet ?? {}, draft = { ...saved }, previousFocus = documentRef.activeElement;
  let pages = [], timer = null;
  const dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog drawer-set-dialog fronts-sheet-dialog";
  dialog.setAttribute("aria-labelledby", "fronts-sheet-title");
  dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="fronts-sheet-title">Лист фасадов</h2><p data-fs-info></p></div><button class="vc-close" type="button" data-fs-close aria-label="Закрыть">×</button></header>
    <p class="vc-errors fronts-sheet-warning" data-fs-warning role="status" hidden></p>
    <div class="fronts-sheet-body">
      <div class="fronts-sheet-pages" data-fs-pages tabindex="0" aria-label="Просмотр листа"></div>
      <div class="fronts-sheet-fields">
        <fieldset class="fronts-sheet-pick"><legend>Детали на листе</legend>
          <div class="fronts-sheet-all"><button type="button" class="button button-light" data-fs-all="on">Все</button><button type="button" class="button button-light" data-fs-all="hinges">Только с петлями</button><button type="button" class="button button-light" data-fs-all="off">Снять все</button></div>
          <div data-fs-items></div></fieldset>
        <label class="vc-field"><span>Заголовок</span><input type="text" maxlength="80" data-fs="title" placeholder="${escapeHtml(group.name)}" value="${escapeHtml(draft.title ?? "")}"></label>
        <label class="vc-field"><span>Отделка</span><input type="text" maxlength="160" data-fs="note" placeholder="Например: шпон дуба, лак 35%" value="${escapeHtml(draft.note ?? "")}"></label>
        <label class="vc-field"><span>Мастерская и контакты</span><textarea rows="2" maxlength="200" data-fs="contact">${escapeHtml(draft.contact ?? "")}</textarea></label>
        <label class="vc-field"><span>Размеры</span><select data-fs="unit"><option value="cm">Сантиметры</option><option value="mm"${draft.unit === "mm" ? " selected" : ""}>Миллиметры</option></select></label>
        <label class="vc-check"><input type="checkbox" data-fs="grain"${draft.grain === false ? "" : " checked"}> Показать направление текстуры</label>
      </div>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-fs-close>Закрыть</button><button type="submit" class="button button-primary">Печать или PDF</button></footer>
  </form>`;
  const q = selector => dialog.querySelector(selector);
  /** Одна строка на одинаковые детали: код тот же, что на чертеже. */
  const renderItems = items => {
    q("[data-fs-items]").innerHTML = items.map((item, index) => {
      const size = [item.w, item.h].map(value => sheetNumber(value, draft.unit === "mm" ? "mm" : "cm")).join(" × ");
      const about = [item.name, `${item.total} шт.`, ...(item.marks.length ? [`петель: ${item.marks.length * item.total}`] : []), item.material].join(" · ");
      return `<label class="fronts-sheet-item"><input type="checkbox" data-fs-item="${index}"${item.qty ? " checked" : ""}><span><b>${item.code} · ${size}</b><small>${escapeHtml(about)}</small>${[...hingeIssues(item, draft.unit === "mm" ? "mm" : "cm"), ...(item.issues.some(Boolean) ? [`Корпус ${item.owners.join(", ")}`] : [])].map(line => `<small class="is-error">${escapeHtml(line)}</small>`).join("")}</span></label>`;
    }).join("");
    items.forEach((item, index) => { q(`[data-fs-item="${index}"]`).indeterminate = item.qty > 0 && item.qty < item.total; });
  };
  let items = [];
  const pick = keep => { draft.skip = items.filter((item, index) => !keep(item, index)).flatMap(item => item.ids); render(); renderItems(items); };
  const render = () => {
    const sheet = buildFrontsSheet({ ...group, fronts: { ...group.fronts, sheet: sanitizeFrontSheet(draft) } }, project, settings);
    pages = sheet.pages; items = sheet.items;
    const count = sheet.items.reduce((sum, item) => sum + item.qty, 0), hinges = sheet.hingeRows.reduce((sum, row) => sum + row.qty, 0);
    q("[data-fs-info]").textContent = `${group.name} · деталей: ${count}${hinges ? ` · петель: ${hinges}` : ""} · листов A3: ${pages.length}`;
    const wrong = items.filter(item => item.qty && item.issues.some(Boolean)).map(item => item.code), warning = q("[data-fs-warning]");
    warning.hidden = !wrong.length;
    warning.textContent = wrong.length ? `Петли попадают на полку или стоят неверно: ${wrong.join(", ")}. Исправьте их в «Фасадах» перед печатью.` : "";
    q("[data-fs-pages]").innerHTML = pages.length ? pages.join("") : `<p>${items.length ? "Отметьте детали, которые пойдут на лист." : "В изделии нет фасадов."}</p>`;
    q('[type="submit"]').disabled = !pages.length;
  };
  const save = () => { const next = sanitizeFrontSheet(draft); if (JSON.stringify(next) !== JSON.stringify(sanitizeFrontSheet(saved))) onSave?.(next); };
  const close = () => { if (dialog.open) dialog.close(); else dialog.remove(); };
  dialog.addEventListener("click", event => {
    const all = event.target.closest("[data-fs-all]")?.dataset.fsAll;
    if (all) return pick(item => all === "on" || (all === "hinges" && item.marks.length > 0)); if (event.target === dialog || event.target.closest("[data-fs-close]")) close(); });
  dialog.addEventListener("input", event => {
    if (event.target.dataset?.fsItem !== undefined) {
      const { ids } = items[event.target.dataset.fsItem], rest = (draft.skip ?? []).filter(id => !ids.includes(id));
      draft.skip = event.target.checked ? rest : [...rest, ...ids];
      return render();
    }
    const key = event.target.dataset?.fs;
    if (!key) return;
    draft[key] = key === "grain" ? event.target.checked : event.target.value;
    clearTimeout(timer); timer = setTimeout(() => { render(); if (key === "unit") renderItems(items); }, 150);
  });
  dialog.addEventListener("close", () => { clearTimeout(timer); save(); dialog.remove(); previousFocus?.focus?.(); });
  q("form").addEventListener("submit", event => {
    event.preventDefault();
    clearTimeout(timer); render();
    if (pages.length) onPrint?.(renderFrontsSheetHtml(pages, `Лист фасадов — ${sanitizeFrontSheet(draft).title ?? group.name}`));
  });
  documentRef.body.append(dialog);
  render();
  renderItems(items);
  dialog.showModal();
  return dialog;
}
