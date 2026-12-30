import { TRIM_SIDE_DEFAULTS, TRIM_SIDE_TYPES } from "../../domain/combina.js";
import { escapeHtml } from "../html.js";

const SIDES = [["left", "Слева"], ["right", "Справа"]];
const input = (label, value, attrs) => `<label class="field"><span>${label}</span><input type="number" min="0.1" max="300" step="0.1" value="${escapeHtml(value)}" ${attrs}/></label>`;

export const defaultTrimSide = (type, thickness = TRIM_SIDE_DEFAULTS.thickness_mm) => ({
  type,
  ...(type === "ear" ? { size_mm: TRIM_SIDE_DEFAULTS.ear_mm } : type === "return" ? { size_mm: TRIM_SIDE_DEFAULTS.return_mm } : {}),
  ...(type === "return" || type === "panel" ? { thickness_mm: thickness } : {})
});
/** До раздельных боков обе планки были ушками одной ширины. */
export const trimSide = (trim, side) => trim[side] ?? { type: "ear", size_mm: trim.side_mm };

/** Общие поля планок для «Разбивки» и мастера фасадов. */
export function renderTrimFields(trim) {
  return `<div class="trim-sides">${SIDES.map(([side, label]) => {
    const item = trimSide(trim, side);
    return `<fieldset class="trim-side"><legend>${label}</legend>
      <label class="field"><span>Что закрывает бок</span><select data-trim-type="${side}">${TRIM_SIDE_TYPES.map(([type, name]) => `<option value="${type}"${type === item.type ? " selected" : ""}>${name}</option>`).join("")}</select></label>
      ${item.type === "ear" ? input("Ширина ушка, мм", item.size_mm, `data-trim-size="${side}:size_mm"`) : ""}
      ${item.type === "return" ? input("Глубина планки, мм", item.size_mm, `data-trim-size="${side}:size_mm"`) : ""}
      ${item.type === "return" || item.type === "panel" ? input("Толщина, мм", item.thickness_mm, `data-trim-size="${side}:thickness_mm"`) : ""}</fieldset>`;
  }).join("")}</div>
  <label class="checkbox"><input type="checkbox" data-trim-top ${trim.top === false ? "" : "checked"}/> Карниз или планка сверху</label>
  ${trim.top === false ? "" : input("Высота сверху, мм", trim.top_mm, "data-trim-top-size")}`;
}

/** true — изменился состав полей, их нужно перерисовать; false — только размер; null — не наше поле. */
export function applyTrimField(trim, el, thickness) {
  for (const side of ["left", "right"]) if (!trim[side]) trim[side] = trimSide(trim, side);
  if (el.dataset.trimType) { trim[el.dataset.trimType] = defaultTrimSide(el.value, thickness); return true; }
  if (el.dataset.trimSize) {
    const [side, key] = el.dataset.trimSize.split(":");
    trim[side][key] = el.value === "" ? "" : Number(el.value);
    return false;
  }
  if (el.hasAttribute("data-trim-top")) {
    if (el.checked) { delete trim.top; if (!(Number(trim.top_mm) > 0)) trim.top_mm = 30; } else trim.top = false;
    return true;
  }
  if (el.hasAttribute("data-trim-top-size")) { trim.top_mm = el.value === "" ? "" : Number(el.value); return false; }
  return null;
}
