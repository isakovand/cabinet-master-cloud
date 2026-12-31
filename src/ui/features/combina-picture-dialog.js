import { COMBINA_PICTURES, combinaPictureName } from "../../exports/combina-picture.js";
import { escapeHtml } from "../html.js";

const svgUrl = svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Выбор вида изделия и сохранение картинки PNG. draw(kind) отдаёт готовый SVG с размерами. */
export function openCombinaPicture({ documentRef = document, group, initial = "front", draw, toPng, save, share = null, onError }) {
  documentRef.querySelector(".combina-picture-dialog")?.remove();
  const ready = kind => !!group.fronts || !["fronts", "both"].includes(kind);
  let kind = ready(initial) ? initial : "front", busy = false;
  const previousFocus = documentRef.activeElement, dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog combina-picture-dialog";
  dialog.setAttribute("aria-labelledby", "combina-picture-title");
  dialog.innerHTML = `<div class="visual-create-form"><header class="visual-create-head"><div><h2 id="combina-picture-title">Картинка изделия</h2><p>${escapeHtml(group.name)}</p></div><button class="vc-close" type="button" data-cp="close" aria-label="Закрыть">×</button></header>
    <div class="combina-picture-body"><div class="combina-picture-kinds" role="group" aria-label="Вид на картинке">${COMBINA_PICTURES.map(([value, label]) => `<button type="button" class="button button-light" data-cp-kind="${value}"${ready(value) ? "" : " disabled"}>${label}</button>`).join("")}</div>
      ${group.fronts ? "" : '<p class="vc-hint">Виды с фасадами появятся, когда вы настроите фасады изделия кнопкой «Двери и фасады».</p>'}
      <img data-cp-image alt=""></div>
    <footer class="visual-create-footer">${share ? '<button type="button" class="button button-light" data-cp="share">Поделиться</button>' : ""}<button type="button" class="button button-primary" data-cp="save">Сохранить PNG</button></footer></div>`;
  const image = dialog.querySelector("[data-cp-image]");
  const render = () => {
    dialog.querySelectorAll("[data-cp-kind]").forEach(b => { const on = b.dataset.cpKind === kind; b.setAttribute("aria-pressed", String(on)); b.classList.toggle("is-selected", on); });
    image.src = svgUrl(draw(kind).svg);
    image.alt = COMBINA_PICTURES.find(([value]) => value === kind)[1];
  };
  dialog.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button || button.disabled || busy) return;
    if (button.dataset.cpKind) { kind = button.dataset.cpKind; render(); return; }
    if (button.dataset.cp === "close") { dialog.close(); return; }
    busy = true; button.disabled = true;
    try {
      const blob = await toPng(draw(kind)), name = combinaPictureName(group, kind);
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
