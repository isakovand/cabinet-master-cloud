import { TRIM_SIDE_DEFAULTS, TRIM_SIDE_TYPES } from "../../domain/combina.js";
import { TRIM_THICKNESSES } from "../../config.js";
import { escapeHtml } from "../html.js";

const SIDES = [["left", "Слева"], ["right", "Справа"]];
const input = (label, value, attrs, min = 0.1) => `<label class="field"><span>${label}</span><input type="number" min="${min}" max="300" step="0.1" value="${escapeHtml(value)}" ${attrs}/></label>`;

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
/** До раздельных боков обе планки были ушками одной ширины. */
export const trimSide = (trim, side) => trim[side] ?? { type: "ear", size_mm: trim.side_mm };

/** Общие поля планок для «Разбивки» и мастера фасадов. */
export function renderTrimFields(trim, facadeThickness = TRIM_SIDE_DEFAULTS.thickness_mm) {
  return `<div class="trim-sides">${SIDES.map(([side, label]) => {
    const item = trimSide(trim, side);
    return `<fieldset class="trim-side"><legend>${label}</legend>
      <label class="field"><span>Что закрывает бок</span><select data-trim-type="${side}">${TRIM_SIDE_TYPES.map(([type, name]) => `<option value="${type}"${type === item.type ? " selected" : ""}>${name}</option>`).join("")}</select></label>
      ${item.type === "ear" ? input("Ширина ушка, мм", item.size_mm, `data-trim-size="${side}:size_mm"`) : ""}
      ${item.type === "return" ? input("Глубина планки, мм", item.size_mm, `data-trim-size="${side}:size_mm"`) : ""}
      ${item.type === "panel" ? input("Глубже корпуса на, мм", item.over_mm ?? facadeThickness, `data-trim-size="${side}:over_mm"`, 0) : ""}
      ${item.type === "return" || item.type === "panel" ? thicknessFields(side, item.thickness_mm) : ""}</fieldset>`;
  }).join("")}</div>
  <fieldset class="trim-side"><legend>Сверху</legend>
    <label class="field"><span>Что закрывает верх</span><select data-trim-top>${option("strip", "Планка", trim.top !== false && !trim.topCorner)}${option("corner", "Уголок", trim.top !== false && !!trim.topCorner)}${option("none", "Ничего", trim.top === false)}</select></label>
    ${trim.top === false ? "" : input(trim.topCorner ? "Высота уголка, мм" : "Высота планки, мм", trim.top_mm, "data-trim-top-size")}
    ${trim.top === false || !trim.topCorner ? "" : input("Глубина уголка, мм", trim.topCorner.depth_mm, "data-trim-corner-depth")}</fieldset>`;
}

/** true — изменился состав полей, их нужно перерисовать; false — только размер; null — не наше поле. */
export function applyTrimField(trim, el, thickness) {
  for (const side of ["left", "right"]) if (!trim[side]) trim[side] = trimSide(trim, side);
  if (el.dataset.trimType) { trim[el.dataset.trimType] = defaultTrimSide(el.value, thickness); return true; }
  if (el.dataset.trimThickness) { trim[el.dataset.trimThickness].thickness_mm = el.value === "" ? "" : Number(el.value); return true; }
  if (el.dataset.trimSize) {
    const [side, key] = el.dataset.trimSize.split(":");
    trim[side][key] = el.value === "" ? "" : Number(el.value);
    return false;
  }
  if (el.hasAttribute("data-trim-top")) {
    delete trim.top; delete trim.topCorner;
    if (el.value === "none") trim.top = false;
    else if (!(Number(trim.top_mm) > 0)) trim.top_mm = 30;
    if (el.value === "corner") trim.topCorner = { depth_mm: TRIM_SIDE_DEFAULTS.corner_mm };
    return true;
  }
  if (el.hasAttribute("data-trim-corner-depth")) { trim.topCorner.depth_mm = el.value === "" ? "" : Number(el.value); return false; }
  if (el.hasAttribute("data-trim-top-size")) { trim.top_mm = el.value === "" ? "" : Number(el.value); return false; }
  return null;
}
