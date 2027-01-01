import { combinaDepth, combinaOuterDimensions, sanitizeCombinaTrim } from "../../domain/combina.js";
import { isFrontMaterial } from "../../domain/cabinet-base.js";
import { TRIM_PLACES, describePlace } from "./trim-fields.js";
import { escapeHtml } from "../html.js";
import { round1 } from "../../utils.js";

const mm = value => String(round1(value)).replace(".", ",");

/** Что закрывает изделие сейчас, одной строкой. */
export function describeTrim(group) {
  const trim = sanitizeCombinaTrim(group.trim), parts = TRIM_PLACES.map(([place, label]) => [label.toLowerCase(), describePlace(trim, place)]).filter(([, text]) => text !== "Нет");
  return parts.length ? parts.map(([label, text]) => `${label} ${text.toLowerCase()} мм`.replace("цоколь мм", "цоколь")).join(", ") : "Сверху, снизу и по бокам. Пока ничего нет";
}
function describeBoards(group) {
  const count = group.boards?.length || 0;
  return count ? `Сейчас: ${count}. Размер, выступ, цвет` : "Полка или перегородка из фасадного материала";
}

/** Раздел «Фасады»: всё, что закрывает изделие снаружи, в одном месте. */
export function renderFrontsPage({ host, groups, standalone, renderDrawing, renderTable, callbacks }) {
  if (!host) return;
  const action = (name, group, title, note, primary = false) =>
    `<button type="button" class="button ${primary ? "button-primary" : "button-light"}" data-fronts-action="${name}" data-group="${escapeHtml(group.id)}"><span>${title}</span><small>${escapeHtml(note)}</small></button>`;
  host.innerHTML = groups.map(group => {
    const outer = combinaOuterDimensions(group), wider = outer.width !== group.width || outer.height !== group.height || outer.depth !== combinaDepth(group);
    return `<article class="fronts-card" data-fronts-group="${escapeHtml(group.id)}"><header><h2>${escapeHtml(group.name)}</h2><small>${mm(group.width)} × ${mm(group.height)} × ${mm(combinaDepth(group))} мм${wider ? ` · снаружи ${mm(outer.width)} × ${mm(outer.height)} × ${mm(outer.depth)} мм` : ""}</small></header>
      <div class="fronts-card-drawing">${renderDrawing(group)}</div>
      <div class="fronts-card-actions">${action("fronts", group, "Двери и фасады", group.fronts ? "Изменить. Можно нажать на корпус на схеме" : "Пока не настроены", true)}
        ${action("trim", group, "Закрывные детали", describeTrim(group))}${action("boards", group, "Щиты", describeBoards(group))}
        ${group.fronts ? action("sheet", group, "Лист фасадов", "Размеры и петли для печати") : ""}${group.fronts || group.boards || group.trim?.enabled || group.modules.some(isFrontMaterial) ? action("cover", group, "Детали на А4 и раскладка", "Чертежи, раскрой листа, текстура") : ""}${action("picture", group, "Картинка", "3D или вид спереди")}</div>
      ${renderTable(group)}</article>`;
  }).join("") + (standalone.length ? `<article class="fronts-card"><header><h2>Отдельные шкафы</h2><small>После настройки дверей шкаф станет изделием, и у него появятся планки.</small></header>
      <div style="grid-column:1/-1">${standalone.map(m => `<div class="fronts-card-row"><span><b>${escapeHtml(m.id)}</b> · ${mm(m.width_mm)} × ${mm(m.height_mm)} × ${mm(m.depth_mm)} мм</span><button type="button" class="button button-light" data-fronts-doors="${escapeHtml(m.id)}">Двери</button></div>`).join("")}</div></article>` : "")
    + (groups.length || standalone.length ? "" : '<article class="fronts-card"><header><h2>Пока нечего закрывать</h2><small>Создайте изделие, и здесь появятся его двери, планки и щиты.</small></header><div class="fronts-card-actions"><button type="button" class="button button-primary" data-fronts-create>Создать изделие</button></div></article>');
  host.querySelectorAll("[data-fronts-action]").forEach(button => button.addEventListener("click", () => callbacks[button.dataset.frontsAction](button.dataset.group)));
  host.querySelectorAll("[data-fronts-doors]").forEach(button => button.addEventListener("click", () => callbacks.doors(button.dataset.frontsDoors)));
  host.querySelector("[data-fronts-create]")?.addEventListener("click", () => callbacks.create());
  host.querySelectorAll("[data-front-cell]").forEach(cell => {
    const open = () => callbacks.fronts(cell.closest("[data-fronts-group]").dataset.frontsGroup, cell.dataset.frontCell);
    cell.addEventListener("click", open);
    cell.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); } });
  });
}
