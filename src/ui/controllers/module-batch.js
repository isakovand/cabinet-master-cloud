import { MODULE_TYPE_LABELS } from "../../config.js";
import { parseModuleBatch, setBatchRowType } from "../../domain/module-batch.js";

export function bindModuleBatch({ elements, state, referenceModule, insertModules, sanitizeModule }) {
  const dialog = elements.batchDialog;
  if (!dialog) return;
  const form = dialog.querySelector("form");
  const { height, depth, shelves, rows } = form.elements;
  const preview = dialog.querySelector("#batch-preview");
  const summary = dialog.querySelector("#batch-summary");
  const submit = dialog.querySelector("#batch-submit");

  function update() {
    const batch = parseModuleBatch(rows.value, {
      height: height.value, depth: depth.value, shelves: shelves.value
    }, state);
    submit.disabled = !batch.quantity || batch.errorCount > 0;
    submit.textContent = submit.disabled ? "Добавить" : `Добавить · ${batch.quantity} шт.`;
    summary.textContent = batch.errorCount
      ? `Исправьте строки с ошибками (${batch.errorCount})`
      : batch.rows.length ? `Предпросмотр · ${batch.rows.length} поз. · ${batch.quantity} шт.` : "";
    summary.classList.toggle("batch-error", batch.errorCount > 0);
    preview.innerHTML = batch.rows.map(({ module, line, error }) => {
      if (error) return `<div class="batch-entry batch-error">Строка ${line}. ${error}</div>`;
      const options = Object.entries(MODULE_TYPE_LABELS).map(([key, label]) =>
        `<option value="${key}" ${key === module.type ? "selected" : ""}>${label}</option>`).join("");
      return `<div class="batch-entry">
        <div><strong>${module.id} · ${module.width_mm} × ${module.height_mm} × ${module.depth_mm}</strong>
          <small>Полок — ${module.shelves_count} · ${module.qty} шт.</small></div>
        <select data-line="${line}" aria-label="Тип модуля ${module.id}">${options}</select>
      </div>`;
    }).join("");
    return batch;
  }

  function open() {
    const reference = referenceModule();
    height.value = reference.height_mm;
    depth.value = reference.depth_mm;
    shelves.value = 0;
    rows.value = "";
    dialog.querySelector("details").open = false;
    update();
    dialog.showModal();
    dialog.querySelector(".batch-body").scrollTop = 0;
  }

  elements.addBatch.addEventListener("click", open);
  elements.addBatchTop.addEventListener("click", open);
  dialog.querySelectorAll("[data-batch-cancel]").forEach((button) =>
    button.addEventListener("click", () => dialog.close()));
  form.addEventListener("input", (event) => {
    if (!preview.contains(event.target)) update();
  });
  preview.addEventListener("change", (event) => {
    const select = event.target;
    rows.value = setBatchRowType(rows.value, Number(select.dataset.line), select.value);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!dialog.open) return;
    const batch = update();
    if (submit.disabled) return;
    const modules = batch.rows.map(({ module }, index) => sanitizeModule(module, index));
    dialog.close();
    insertModules(modules);
  });
}
