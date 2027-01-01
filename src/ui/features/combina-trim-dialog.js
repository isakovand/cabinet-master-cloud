import { combinaClearance, combinaOuterDimensions, sanitizeCombinaTrim } from "../../domain/combina.js";
import { boardFrontThickness } from "../../domain/combina-fronts.js";
import { round1 } from "../../utils.js";
import { TRIM_PLACES, applyTrimField, describePlace, renderTrimPlace, trimSide } from "./trim-fields.js";

const mm = value => String(round1(value)).replace(".", ",");
const OTHER = { left: ["right", "справа"], right: ["left", "слева"] };

/** Линия вдоль выбранной стороны: видно, что меняется, даже если детали там ещё нет. */
function markPlace(svg, group, place) {
  const scale = Number(svg?.dataset.mmScale);
  if (!scale) return;
  const w = group.width * scale, h = group.height * scale;
  const path = svg.ownerDocument.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", { top: `M0 0H${w}`, bottom: `M0 ${h}H${w}`, left: `M0 0V${h}`, right: `M${w} 0V${h}` }[place]);
  for (const [name, value] of [["stroke", "#16806f"], ["stroke-width", 16], ["stroke-opacity", .45], ["stroke-linecap", "round"], ["fill", "none"], ["data-ct-mark", place]]) path.setAttribute(name, value);
  svg.append(path);
}

/** Ближайшая к нажатию сторона изделия. */
function placeAt(svg, group, event) {
  const scale = Number(svg.dataset.mmScale), matrix = svg.getScreenCTM?.();
  if (!scale || !matrix) return null;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  const x = point.x / scale, y = point.y / scale;
  return [["left", x], ["right", group.width - x], ["top", y], ["bottom", group.height - y]].reduce((a, b) => b[1] < a[1] ? b : a)[0];
}

/** Закрывные детали по сторонам изделия. onApply получает настройку или null, если закрывать нечем. */
export function openCombinaTrim({ documentRef = document, group, renderDrawing, onApply, onEditBreakdown } = {}) {
  documentRef.querySelector(".combina-trim-dialog")?.remove();
  const thickness = boardFrontThickness(group), opening = group.dimensionMode === "opening", previousFocus = documentRef.activeElement, clearance = combinaClearance(group);
  const trim = sanitizeCombinaTrim(group.trim) ?? sanitizeCombinaTrim({ enabled: true, left: { type: "none" }, right: { type: "none" }, top: false, mode: group.differentHeights ? "stepped" : "straight" });
  let place = TRIM_PLACES.map(([key]) => key).find(key => describePlace(trim, key) !== "Нет") ?? "top";
  const dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog drawer-set-dialog combina-fronts-dialog combina-trim-dialog";
  dialog.setAttribute("aria-labelledby", "combina-trim-title");
  dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="combina-trim-title">Закрывные детали</h2><p data-ct-size></p></div><button class="vc-close" type="button" data-ct-close aria-label="Закрыть">×</button></header>
    <div class="drawer-set-body"><div class="drawer-set-controls">${opening
    ? '<p class="vc-hint">Размер изделия задан по проёму. Если поменять закрывные детали, изменится размер корпусов, поэтому они настраиваются в «Разбивке».</p><button type="button" class="button button-primary" data-ct-breakdown>Открыть «Разбивку»</button>'
    : `<div class="trim-places" role="group" aria-label="Сторона изделия">${TRIM_PLACES.map(([key, label]) => `<button type="button" data-ct-place="${key}"><b>${label}</b><small></small></button>`).join("")}</div><div class="trim-place" data-ct-fields></div>`}</div>
      <div class="drawer-set-preview" data-ct-preview></div></div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-ct-close>Отмена</button>${opening ? "" : '<button type="submit" class="button button-primary">Сохранить</button>'}</footer></form>`;
  const q = selector => dialog.querySelector(selector), close = () => dialog.close();
  const result = () => TRIM_PLACES.some(([key]) => describePlace(trim, key) !== "Нет") ? sanitizeCombinaTrim(trim) : null;
  function fields() {
    const other = OTHER[place];
    q("[data-ct-fields]").innerHTML = renderTrimPlace(trim, place, thickness, { clearance, choices: true })
      + (other ? `<button type="button" class="button button-light" data-ct-copy>Сделать ${other[1]} так же</button>` : "");
  }
  function update() {
    const next = { ...group, trim: opening ? group.trim : result() }, outer = combinaOuterDimensions(next);
    q("[data-ct-size]").textContent = `${group.name} · снаружи ${mm(outer.width)} × ${mm(outer.height)} × ${mm(outer.depth)} мм`;
    q("[data-ct-preview]").innerHTML = renderDrawing(next);
    if (opening) return;
    markPlace(q("[data-ct-preview] svg"), group, place);
    dialog.querySelectorAll("[data-ct-place]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.ctPlace === place));
      button.querySelector("small").textContent = describePlace(trim, button.dataset.ctPlace);
    });
    const copy = q("[data-ct-copy]");
    if (copy) copy.disabled = JSON.stringify(trimSide(trim, place)) === JSON.stringify(trimSide(trim, OTHER[place][0]));
  }
  const show = next => { if (next && next !== place) { place = next; fields(); update(); } };
  const onField = event => {
    const el = event.target;
    if ((el.type === "number") !== (event.type === "input")) return;
    const again = applyTrimField(trim, el, thickness);
    if (again === null) return;
    if (again) {
      const key = el.dataset.trimType ? `[data-trim-type="${place}"]:checked` : `[data-trim-thickness="${place}"]`;
      fields(); q(key)?.focus({ preventScroll: true });
    }
    update();
  };
  dialog.addEventListener("input", onField);
  dialog.addEventListener("change", onField);
  dialog.addEventListener("click", event => {
    const button = event.target.closest("[data-ct-place]"), svg = event.target.closest("[data-ct-preview] svg");
    if (event.target.closest("[data-ct-close]")) close();
    else if (event.target.closest("[data-ct-breakdown]")) { close(); onEditBreakdown?.(); }
    else if (button) show(button.dataset.ctPlace);
    else if (event.target.closest("[data-ct-copy]")) { trim[OTHER[place][0]] = { ...trimSide(trim, place) }; update(); }
    else if (svg && !opening) show(placeAt(svg, group, event));
  });
  dialog.addEventListener("close", () => { dialog.remove(); previousFocus?.focus?.(); });
  q("form").addEventListener("submit", event => { event.preventDefault(); if (opening) return; onApply(result()); close(); });
  documentRef.body.append(dialog);
  if (!opening) fields();
  update();
  dialog.showModal();
  return dialog;
}
