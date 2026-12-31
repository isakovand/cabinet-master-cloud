import { sanitizeFrontSheet } from "../../domain/combina-front-settings.js";
import { buildFrontsSheet, renderFrontsSheetHtml } from "../../exports/fronts-sheet.js";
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
    <div class="fronts-sheet-body">
      <div class="fronts-sheet-pages" data-fs-pages tabindex="0" aria-label="Просмотр листа"></div>
      <div class="fronts-sheet-fields">
        <label class="vc-field"><span>Заголовок</span><input type="text" maxlength="80" data-fs="title" placeholder="${escapeHtml(group.name)}" value="${escapeHtml(draft.title ?? "")}"></label>
        <label class="vc-field"><span>Отделка</span><input type="text" maxlength="160" data-fs="note" placeholder="Например: шпон дуба, лак 35%" value="${escapeHtml(draft.note ?? "")}"></label>
        <label class="vc-field"><span>Мастерская и контакты</span><textarea rows="2" maxlength="200" data-fs="contact">${escapeHtml(draft.contact ?? "")}</textarea></label>
        <label class="vc-field"><span>Размеры</span><select data-fs="unit"><option value="cm">Сантиметры</option><option value="mm"${draft.unit === "mm" ? " selected" : ""}>Миллиметры</option></select></label>
        <label class="vc-check"><input type="checkbox" data-fs="grain"${draft.grain === false ? "" : " checked"}> Текстура по высоте</label>
      </div>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-fs-close>Закрыть</button><button type="submit" class="button button-primary">Печать или PDF</button></footer>
  </form>`;
  const q = selector => dialog.querySelector(selector);
  const render = () => {
    const sheet = buildFrontsSheet({ ...group, fronts: { ...group.fronts, sheet: sanitizeFrontSheet(draft) } }, project, settings);
    pages = sheet.pages;
    const count = sheet.items.reduce((sum, item) => sum + item.qty, 0), hinges = sheet.hingeRows.reduce((sum, row) => sum + row.qty, 0);
    q("[data-fs-info]").textContent = `${group.name} · деталей: ${count}${hinges ? ` · петель: ${hinges}` : ""} · листов A3: ${pages.length}`;
    q("[data-fs-pages]").innerHTML = pages.length ? pages.join("") : "<p>В изделии нет фасадов.</p>";
    q('[type="submit"]').disabled = !pages.length;
  };
  const save = () => { const next = sanitizeFrontSheet(draft); if (JSON.stringify(next) !== JSON.stringify(sanitizeFrontSheet(saved))) onSave?.(next); };
  const close = () => { if (dialog.open) dialog.close(); else dialog.remove(); };
  dialog.addEventListener("click", event => { if (event.target === dialog || event.target.closest("[data-fs-close]")) close(); });
  dialog.addEventListener("input", event => {
    const key = event.target.dataset?.fs;
    if (!key) return;
    draft[key] = key === "grain" ? event.target.checked : event.target.value;
    clearTimeout(timer); timer = setTimeout(render, 150);
  });
  dialog.addEventListener("close", () => { clearTimeout(timer); save(); dialog.remove(); previousFocus?.focus?.(); });
  q("form").addEventListener("submit", event => {
    event.preventDefault();
    clearTimeout(timer); render();
    if (pages.length) onPrint?.(renderFrontsSheetHtml(pages, `Лист фасадов — ${sanitizeFrontSheet(draft).title ?? group.name}`));
  });
  documentRef.body.append(dialog);
  render();
  dialog.showModal();
  return dialog;
}
