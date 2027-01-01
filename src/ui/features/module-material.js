import { MODULE_THICKNESS_LIMITS, isFrontMaterial, moduleMaterial, ownModuleThickness } from "../../domain/cabinet-base.js";
import { round1 } from "../../utils.js";
import { escapeHtml } from "../html.js";

const mm = value => String(round1(value)).replace(".", ",");

/** Материал одного модуля. onApply получает { boardMaterial, boardThickness_mm } и возвращает true или текст ошибки. */
export function openModuleMaterial({ documentRef = document, module, project, onApply } = {}) {
  documentRef.querySelector(".module-material-dialog")?.remove();
  let front = isFrontMaterial(module), own = ownModuleThickness(module), typed = own === null ? "" : String(own);
  const previousFocus = documentRef.activeElement, [min, max] = MODULE_THICKNESS_LIMITS;
  const usual = isFront => moduleMaterial({ combina: module.combina, ...(isFront ? { boardMaterial: "front" } : {}) }, project);
  const dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog module-material-dialog";
  dialog.setAttribute("aria-labelledby", "module-material-title");
  dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="module-material-title">Материал · ${escapeHtml(module.id)}</h2><p>Для вставки в нишу или её облицовки</p></div><button class="vc-close" type="button" data-mm-close aria-label="Закрыть">×</button></header>
    <div class="module-material-body">
      <div class="module-material-choice" role="group" aria-label="Из чего сделан модуль">
        <button type="button" data-mm-front="false"><span>Как корпус</span><small>${mm(usual(false).thickness_mm)} мм, по проекту</small></button>
        <button type="button" data-mm-front="true"><span>Как фасады и закрывные детали</span><small>${escapeHtml(usual(true).label)}</small></button></div>
      <label class="vc-field"><span>Своя толщина, мм</span><input type="number" inputmode="decimal" min="${min}" max="${max}" step="0.1" data-mm-thickness value="${escapeHtml(typed)}"></label>
      <p class="vc-hint" data-mm-hint></p>
      <p class="vc-errors" data-mm-error role="status" hidden></p></div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-mm-close>Отмена</button><button type="submit" class="button button-primary">Применить</button></footer></form>`;
  const q = selector => dialog.querySelector(selector), input = q("[data-mm-thickness]"), close = () => dialog.close();
  const fail = text => { q("[data-mm-error]").textContent = text; q("[data-mm-error]").hidden = !text; };
  function refresh() {
    dialog.querySelectorAll("[data-mm-front]").forEach(button => button.setAttribute("aria-pressed", String((button.dataset.mmFront === "true") === front)));
    input.placeholder = `${mm(usual(front).thickness_mm)}, как выбрано выше`;
    const withFronts = usual(true).withFronts;
    q("[data-mm-hint]").textContent = (!front ? "Детали идут в общий раскрой. При своей толщине они лягут на отдельные листы."
      : !module.combina ? "У отдельного шкафа детали остаются в общем раскрое, но отдельным материалом."
        : withFronts ? "Детали уходят из общего раскроя. Они будут на листе фасадов и в раскладке закрывных деталей."
          : "Раскрой фасадов у этого изделия включён, поэтому детали попадут туда вместе с фасадами.")
      + " Ящики и задняя стенка не меняются. Для П-образной облицовки уберите у модуля дно и заднюю стенку.";
    fail("");
  }
  dialog.addEventListener("click", event => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.hasAttribute("data-mm-close")) close();
    else if (target.dataset.mmFront) { front = target.dataset.mmFront === "true"; refresh(); }
  });
  dialog.querySelector("form").addEventListener("submit", event => {
    event.preventDefault();
    const value = input.valueAsNumber;
    if (input.validity?.badInput || (Number.isFinite(value) && !(value >= min && value <= max))) return fail(`Толщина от ${min} до ${max} мм.`);
    const result = onApply({ ...(front ? { boardMaterial: "front" } : {}), ...(Number.isFinite(value) ? { boardThickness_mm: round1(value) } : {}) });
    if (result === true) close(); else fail(result || "Проверьте толщину.");
  });
  dialog.addEventListener("close", () => { dialog.remove(); if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); });
  documentRef.body.append(dialog);
  refresh();
  dialog.showModal();
  return dialog;
}
