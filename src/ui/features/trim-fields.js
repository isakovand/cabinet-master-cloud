import { TRIM_SIDE_DEFAULTS, TRIM_SIDE_TYPES } from "../../domain/combina.js";
import { TRIM_THICKNESSES } from "../../config.js";
import { escapeHtml } from "../html.js";

/** Ножки ниже этого цоколем не закрывают. */
const PLINTH_MIN_MM = 30;
export const TRIM_PLACES = Object.freeze([["top", "Сверху"], ["left", "Слева"], ["right", "Справа"], ["bottom", "Снизу"]]);
const QUESTIONS = { top: "Что закрывает верх", bottom: "Что закрывает низ", left: "Что закрывает бок", right: "Что закрывает бок" };
const TOP_TYPES = [["strip", "Планка на уголке"], ["panel", "Крыша целиком"], ["none", "Ничего"]];
const BOTTOM_TYPES = [["plinth", "Цоколь, закрывает ножки"], ["strip", "Планка на уголке"], ["panel", "Дно целиком"], ["none", "Ничего"]];
const input = (label, value, attrs, min = 0.1) => `<label class="field"><span>${label}</span><input type="number" inputmode="decimal" min="${min}" max="300" step="0.1" value="${escapeHtml(value)}" ${attrs}/></label>`;

export const defaultTrimSide = (type, thickness = TRIM_SIDE_DEFAULTS.thickness_mm) => ({
  type,
  ...(type === "ear" ? { size_mm: TRIM_SIDE_DEFAULTS.ear_mm } : type === "return" ? { size_mm: TRIM_SIDE_DEFAULTS.return_mm } : {}),
  ...(type === "return" || type === "panel" ? { thickness_mm: thickness } : {}),
  ...(type === "panel" ? { over_mm: TRIM_SIDE_DEFAULTS.over_mm } : {})
});
const option = (value, label, on) => `<option value="${value}"${on ? " selected" : ""}>${label}</option>`;
function thicknessFields(side, value) {
  const own = !TRIM_THICKNESSES.includes(value);
  return `<label class="field"><span>Толщина</span><select data-trim-thickness="${side}">${TRIM_THICKNESSES.map(t => option(t, `${String(t).replace(".", ",")} мм`, t === value)).join("")}${option("", "Своя", own)}</select></label>
      ${own ? input("Своя толщина, мм", value, `data-trim-size="${side}:thickness_mm"`) : ""}`;
}
/** До раздельных боков обе планки были планками на уголке одной ширины. */
export const trimSide = (trim, side) => trim[side] ?? { type: "ear", size_mm: trim.side_mm };
const trimPlace = (trim, place) => place === "top" ? trim.top === false ? { type: "none" } : trim.top || { type: "strip" }
  : place === "bottom" ? trim.bottom || { type: "none" } : trimSide(trim, place);

/** Что можно поставить: под ножками планки не бывает, а без ножек не нужен цоколь. Уже выбранное остаётся в списке. */
function placeTypes(place, now, clearance) {
  if (place === "top") return TOP_TYPES;
  if (place !== "bottom") return TRIM_SIDE_TYPES;
  return BOTTOM_TYPES.filter(([type]) => type === "none" || type === now || clearance === undefined || (type === "plinth") === (clearance >= PLINTH_MIN_MM));
}

/** Поля одного места. choices — крупные кнопки вместо списка. */
export function renderTrimPlace(trim, place, facadeThickness = TRIM_SIDE_DEFAULTS.thickness_mm, { clearance, choices = false } = {}) {
  const item = trimPlace(trim, place), types = placeTypes(place, item.type, clearance), flat = place === "top" || place === "bottom";
  const panel = item.type === "panel", size = (key, label, value, min) => input(label, value, `data-trim-size="${place}:${key}"`, min);
  return (choices ? `<div class="trim-choices" role="radiogroup" aria-label="${QUESTIONS[place]}">${types.map(([type, name]) => `<label><input type="radio" name="trim-${place}" value="${type}" data-trim-type="${place}"${type === item.type ? " checked" : ""}><span>${name}</span></label>`).join("")}</div>`
    : `<label class="field"><span>${QUESTIONS[place]}</span><select data-trim-type="${place}">${types.map(([type, name]) => option(type, name, type === item.type)).join("")}</select></label>`)
    + (item.type === "ear" ? size("size_mm", "Ширина планки, мм", item.size_mm) : "")
    + (item.type === "return" ? size("size_mm", "Глубина планки, мм", item.size_mm) : "")
    + (item.type === "strip" ? place === "top" ? input("Высота планки, мм", trim.top_mm, "data-trim-top-size") : size("size_mm", "Высота планки, мм", item.size_mm) : "")
    + (panel ? size("over_mm", flat ? "Выступ вперёд за корпус, мм" : "Глубже корпуса на, мм", item.over_mm ?? facadeThickness, 0) : "")
    + (panel || item.type === "return" ? thicknessFields(place, item.thickness_mm) : "")
    + (panel && flat ? `<label class="field is-wide"><span>По ширине</span><select data-trim-inside="${place}">${option("over", "Накрывает боковые детали", !item.inside)}${option("inside", "Между боковыми деталями", item.inside === true)}</select></label>` : "")
    + (item.type === "plinth" ? size("back_mm", "Утопить от лица фасадов, мм", item.back_mm ?? 0, 0) + `<p class="vc-hint">${clearance === 0 ? "У изделия нет ножек, закрывать пока нечего." : "Высота берётся по ножкам, цоколь стоит между боковыми деталями."}</p>` : "")
    + (["ear", "strip"].includes(item.type) ? '<p class="vc-hint">Планка на уголке стоит вровень с фасадами.</p>' : "")
    + (place === "bottom" && ["strip", "panel"].includes(item.type) ? '<p class="vc-hint">Деталь стоит под корпусами и добавляется к общей высоте.</p>' : "");
}

/** Все места сразу, для «Разбивки» и мастера фасадов. */
export function renderTrimFields(trim, facadeThickness, { clearance } = {}) {
  return `<div class="trim-sides">${TRIM_PLACES.map(([place, label]) => `<fieldset class="trim-side"><legend>${label}</legend>${renderTrimPlace(trim, place, facadeThickness, { clearance })}</fieldset>`).join("")}</div>`;
}

/** true — изменился состав полей, их нужно перерисовать; false — только размер; null — не наше поле. */
export function applyTrimField(trim, el, thickness) {
  const number = () => el.value === "" ? "" : Number(el.value);
  for (const side of ["left", "right"]) if (!trim[side]) trim[side] = trimSide(trim, side);
  if (el.dataset.trimType) {
    const place = el.dataset.trimType, type = el.value;
    if (place === "left" || place === "right") { trim[place] = defaultTrimSide(type, thickness); return true; }
    delete trim[place];
    if (type === "panel") trim[place] = { type, thickness_mm: thickness ?? TRIM_SIDE_DEFAULTS.thickness_mm };
    else if (place === "bottom" && type !== "none") trim.bottom = { type, ...(type === "strip" ? { size_mm: TRIM_SIDE_DEFAULTS.ear_mm } : {}) };
    else if (place === "top" && type === "none") trim.top = false;
    if (!(Number(trim.top_mm) > 0)) trim.top_mm = 30;
    return true;
  }
  if (el.dataset.trimThickness) { trim[el.dataset.trimThickness].thickness_mm = number(); return true; }
  if (el.dataset.trimInside) { const item = trim[el.dataset.trimInside]; if (el.value === "inside") item.inside = true; else delete item.inside; return false; }
  if (el.dataset.trimSize) { const [place, key] = el.dataset.trimSize.split(":"); trim[place][key] = number(); return false; }
  if (el.hasAttribute("data-trim-top-size")) { trim.top_mm = number(); return false; }
  return null;
}

const mm = value => String(Math.round(value * 10) / 10).replace(".", ",");
/** Что стоит на месте, в двух словах. */
export function describePlace(trim, place) {
  const item = trim ? trimPlace(trim, place) : { type: "none" };
  const size = item.type === "strip" && place === "top" ? trim.top_mm : item.type === "panel" ? item.thickness_mm : item.size_mm;
  const name = { ear: "Планка", strip: "Планка", return: "В глубину", panel: { top: "Крыша", bottom: "Дно" }[place] ?? "Стенка", plinth: "Цоколь", none: "Нет" }[item.type];
  return size > 0 ? `${name} ${mm(size)}` : name;
}
