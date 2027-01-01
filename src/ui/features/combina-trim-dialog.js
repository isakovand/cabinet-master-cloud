import { combinaOuterDimensions, sanitizeCombinaTrim } from "../../domain/combina.js";
import { boardFrontThickness } from "../../domain/combina-fronts.js";
import { round1 } from "../../utils.js";
import { applyTrimField, defaultTrimSide, renderTrimFields } from "./trim-fields.js";

const mm = value => String(round1(value)).replace(".", ",");

/** Закрывные планки отдельно от мастера фасадов. onApply получает планки или null. */
export function openCombinaTrim({ documentRef = document, group, renderDrawing, onApply, onEditBreakdown } = {}) {
  documentRef.querySelector(".combina-trim-dialog")?.remove();
  const thickness = boardFrontThickness(group), opening = group.dimensionMode === "opening", previousFocus = documentRef.activeElement;
  const initial = () => sanitizeCombinaTrim({ enabled: true, left: defaultTrimSide("ear"), right: defaultTrimSide("ear"), top: false, mode: group.differentHeights ? "stepped" : "straight" });
  let trim = sanitizeCombinaTrim(group.trim);
  const dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog drawer-set-dialog combina-fronts-dialog combina-trim-dialog";
  dialog.setAttribute("aria-labelledby", "combina-trim-title");
  dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="combina-trim-title">Закрывные планки</h2><p data-ct-size></p></div><button class="vc-close" type="button" data-ct-close aria-label="Закрыть">×</button></header>
    <div class="drawer-set-body"><div class="drawer-set-controls" data-ct-fields></div><div class="drawer-set-preview" data-ct-preview></div></div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-ct-close>Отмена</button>${opening ? "" : '<button type="submit" class="button button-primary">Сохранить планки</button>'}</footer></form>`;
  const q = selector => dialog.querySelector(selector), close = () => dialog.close();
  function fields() {
    q("[data-ct-fields]").innerHTML = opening
      ? '<p class="vc-hint">Размер изделия задан по проёму. Если поменять планки, изменится ширина корпусов, поэтому бока и верх настраиваются в «Разбивке».</p><button type="button" class="button button-primary" data-ct-breakdown>Открыть «Разбивку»</button>'
      : `<label class="vc-check"><input type="checkbox" data-ct-on${trim ? " checked" : ""}> Закрывные планки</label>${trim ? renderTrimFields(trim, thickness) : ""}`;
  }
  function preview() {
    const next = { ...group, trim: sanitizeCombinaTrim(trim) }, outer = combinaOuterDimensions(next);
    q("[data-ct-size]").textContent = `${group.name} · снаружи ${mm(outer.width)} × ${mm(outer.height)} мм`;
    q("[data-ct-preview]").innerHTML = renderDrawing(next);
  }
  const onField = event => {
    const el = event.target, number = el.type === "number";
    if (number !== (event.type === "input")) return;
    if (el.hasAttribute("data-ct-on")) { trim = el.checked ? initial() : null; fields(); }
    else if (trim) { const again = applyTrimField(trim, el, thickness); if (again === null) return; if (again) fields(); }
    preview();
  };
  dialog.addEventListener("input", onField);
  dialog.addEventListener("change", onField);
  dialog.addEventListener("click", event => {
    if (event.target.closest("[data-ct-close]")) close();
    else if (event.target.closest("[data-ct-breakdown]")) { close(); onEditBreakdown?.(); }
  });
  dialog.addEventListener("close", () => { dialog.remove(); previousFocus?.focus?.(); });
  q("form").addEventListener("submit", event => { event.preventDefault(); if (opening) return; onApply(sanitizeCombinaTrim(trim)); close(); });
  documentRef.body.append(dialog);
  fields(); preview();
  dialog.showModal();
  return dialog;
}
