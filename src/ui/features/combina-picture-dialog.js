import { COMBINA_PICTURES, PICTURE_LAYOUTS, combinaPictureName, needsFronts, pictureSet } from "../../exports/combina-picture.js";
import { escapeHtml } from "../html.js";

const svgUrl = svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Какие виды поставить на картинку и сохранение PNG. draw(kinds, side, layout) отдаёт готовый SVG с размерами. */
export function openCombinaPicture({ documentRef = document, group, initial = "front", draw, toPng, save, share = null, onError }) {
  documentRef.querySelector(".combina-picture-dialog")?.remove();
  const ready = kind => !!group.fronts || !needsFronts(kind), set = pictureSet(group);
  const sorted = list => COMBINA_PICTURES.map(([value]) => value).filter(value => list.includes(value));
  let kinds = [ready(initial) ? initial : initial === "3d-fronts" ? "3d" : "front"], side = "right", layout = "auto", busy = false;
  const previousFocus = documentRef.activeElement, dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog combina-picture-dialog";
  dialog.setAttribute("aria-labelledby", "combina-picture-title");
  dialog.innerHTML = `<div class="visual-create-form"><header class="visual-create-head"><div><h2 id="combina-picture-title">Картинка изделия</h2><p>${escapeHtml(group.name)}</p></div><button class="vc-close" type="button" data-cp="close" aria-label="Закрыть">×</button></header>
    <div class="combina-picture-body"><button type="button" class="button button-primary" data-cp-set>Набор чертежей: ${set.length} вида</button>
      <p class="vc-hint">Или отметьте нужные виды, они встанут на одну картинку.</p>
      <div class="combina-picture-kinds" role="group" aria-label="Виды на картинке">${COMBINA_PICTURES.map(([value, label]) => `<button type="button" class="button button-light" data-cp-kind="${value}"${ready(value) ? "" : " disabled"}>${label}</button>`).join("")}</div>
      ${group.fronts ? "" : '<p class="vc-hint">Виды с фасадами появятся, когда вы настроите фасады изделия кнопкой «Двери и фасады».</p>'}
      <div class="vc-toggle" role="group" aria-label="С какой стороны" data-cp-sides><button type="button" data-cp-side="right">Сбоку: справа</button><button type="button" data-cp-side="left">Сбоку: слева</button></div>
      <div class="vc-field" data-cp-layouts><span id="cp-layout">Как расположить виды</span><div class="ds-counts cf-four" role="group" aria-labelledby="cp-layout">${PICTURE_LAYOUTS.map(([value, label]) => `<button type="button" data-cp-layout="${value}">${label}</button>`).join("")}</div></div>
      <img data-cp-image alt=""></div>
    <footer class="visual-create-footer">${share ? '<button type="button" class="button button-light" data-cp="share">Поделиться</button>' : ""}<button type="button" class="button button-primary" data-cp="save">Сохранить PNG</button></footer></div>`;
  const image = dialog.querySelector("[data-cp-image]");
  const render = () => {
    dialog.querySelectorAll("[data-cp-kind]").forEach(b => { const on = kinds.includes(b.dataset.cpKind); b.setAttribute("aria-pressed", String(on)); b.classList.toggle("is-selected", on); });
    dialog.querySelector("[data-cp-sides]").hidden = !kinds.includes("side");
    dialog.querySelectorAll("[data-cp-side]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.cpSide === side)));
    dialog.querySelector("[data-cp-layouts]").hidden = kinds.length < 2;
    dialog.querySelectorAll("[data-cp-layout]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.cpLayout === layout)));
    image.src = svgUrl(draw(kinds, side, layout).svg);
    image.alt = COMBINA_PICTURES.filter(([value]) => kinds.includes(value)).map(([, label]) => label).join(", ");
  };
  dialog.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button || button.disabled || busy) return;
    if (button.hasAttribute("data-cp-set")) { kinds = set; render(); return; }
    if (button.dataset.cpSide) { side = button.dataset.cpSide; render(); return; }
    if (button.dataset.cpLayout) { layout = button.dataset.cpLayout; render(); return; }
    if (button.dataset.cpKind) {
      const kind = button.dataset.cpKind, rest = kinds.filter(value => value !== kind);
      // Хотя бы один вид остаётся всегда.
      if (rest.length) kinds = rest.length < kinds.length ? rest : sorted([...kinds, kind]);
      else if (!kinds.includes(kind)) kinds = [kind];
      render(); return;
    }
    if (button.dataset.cp === "close") { dialog.close(); return; }
    busy = true; button.disabled = true;
    try {
      const blob = await toPng(draw(kinds, side, layout)), name = combinaPictureName(group, kinds);
      await (button.dataset.cp === "share" ? share : save)(blob, name);
    } catch (error) {
      // Закрытое окно «Поделиться» не ошибка.
      if (error?.name !== "AbortError") onError?.("Не удалось подготовить картинку. Попробуйте ещё раз.");
    } finally { busy = false; button.disabled = false; }
  });
  dialog.addEventListener("close", () => { dialog.remove(); if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); });
  documentRef.body.append(dialog);
  render();
  dialog.showModal();
  return dialog;
}
