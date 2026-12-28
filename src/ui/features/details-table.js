import { escapeHtml } from "../html.js";

export function renderDetailEditorsHtml(row) {
  return `
      <div class="detail-size-editor">
        <input data-detail-id="${escapeHtml(row.id)}" data-detail-field="width_mm" data-dimension-input type="number" min="0.1" step="0.1" value="${row.width_mm}" aria-label="Ширина детали ${escapeHtml(row.partName)}" />
        <span>×</span>
        <input data-detail-id="${escapeHtml(row.id)}" data-detail-field="height_mm" data-dimension-input type="number" min="0.1" step="0.1" value="${row.height_mm}" aria-label="Высота детали ${escapeHtml(row.partName)}" />
      </div>
      ${row.validation ? `<div class="field-error detail-validation">${escapeHtml(row.validation)}</div>` : ""}
    `;
}

export function renderDetailRowHtml(row) {
  const action = row.source === "custom"
    ? `<button class="table-action-button" data-remove-custom-detail="${escapeHtml(row.id)}" type="button">Удалить</button>`
    : row.overridden ? `<button class="table-action-button detail-reset-button" data-reset-detail="${escapeHtml(row.id)}" type="button">Сбросить</button>` : "";
  return `
      <td data-label="Расчет"><label class="detail-include"><input data-detail-toggle="${escapeHtml(row.id)}" type="checkbox" ${row.checked ? "checked" : ""} ${row.groupEnabled ? "" : "disabled"} /><span>Расчет</span></label></td>
      <td data-label="Модуль">${escapeHtml(row.moduleId)}</td>
      <td data-label="Деталь"><div class="detail-name-cell"><span>${escapeHtml(row.partName)}</span><span class="detail-group-badge ${row.groupClass}">${escapeHtml(row.groupLabel)}</span>${row.overridden ? `<span class="detail-override-badge">Изменено вручную</span>` : ""}</div></td>
      <td data-label="Размер">${renderDetailEditorsHtml(row)}</td>
      <td data-label="Кол-во"><div class="stepper stepper-compact"><button class="stepper-button" data-detail-step="-1" type="button" aria-label="Уменьшить количество">−</button><input data-detail-id="${escapeHtml(row.id)}" data-detail-field="qty" type="number" min="1" step="1" value="${row.qty}" aria-label="Количество деталей ${escapeHtml(row.partName)}" /><button class="stepper-button" data-detail-step="1" type="button" aria-label="Увеличить количество">+</button></div></td>
      <td data-label="Действия">${action}</td>
    `;
}

export function renderBackPanelsHtml(model) {
  if (!model.backPanelRows.length) return "";
  return `<details><summary>Задние стенки · ${model.backPanelsQty} шт.</summary><div class="back-panel-list">${model.backPanelRows.map((row) => `
    <div class="back-panel-row"><strong>${escapeHtml(row.moduleId)}</strong><div class="detail-name-cell"><span>${escapeHtml(row.partName)}</span>${row.overridden ? `<span class="detail-override-badge">Изменено вручную</span>` : ""}</div><div>${renderDetailEditorsHtml(row)}</div><div class="stepper stepper-compact"><button class="stepper-button" data-detail-step="-1" type="button" aria-label="Уменьшить количество">−</button><input data-detail-id="${escapeHtml(row.id)}" data-detail-field="qty" type="number" min="1" step="1" value="${row.qty}" aria-label="Количество задних стенок" /><button class="stepper-button" data-detail-step="1" type="button" aria-label="Увеличить количество">+</button></div>${row.overridden ? `<button class="table-action-button detail-reset-button" data-reset-detail="${escapeHtml(row.id)}" type="button">Сбросить изменения</button>` : ""}</div>
  `).join("")}</div></details>`;
}

export function renderDetailsTable({ bodyHost, backPanelsHost, model, onToggle, onRemove, onCommit, onStep, onReset, bindTap }) {
  if (!bodyHost || !backPanelsHost) return;
  bodyHost.innerHTML = "";
  backPanelsHost.innerHTML = renderBackPanelsHtml(model);
  if (model.empty) bodyHost.innerHTML = `<tr><td colspan="6">Нет данных для деталировки.</td></tr>`;
  model.regularRows.forEach((rowModel) => {
    const row = bodyHost.ownerDocument.createElement("tr");
    row.className = rowModel.included ? "" : "detail-row-excluded";
    row.innerHTML = renderDetailRowHtml(rowModel);
    bodyHost.appendChild(row);
  });
  bodyHost.querySelectorAll("[data-detail-toggle]").forEach((input) => input.addEventListener("change", (event) => onToggle?.(event.currentTarget.dataset.detailToggle, event.currentTarget.checked)));
  bodyHost.querySelectorAll("[data-remove-custom-detail]").forEach((button) => button.addEventListener("click", (event) => onRemove?.(event.currentTarget.dataset.removeCustomDetail)));
  const roots = [bodyHost, backPanelsHost];
  roots.flatMap((root) => Array.from(root.querySelectorAll("[data-detail-field]"))).forEach((input) => {
    const commit = (event) => onCommit?.(event.currentTarget.dataset.detailId, event.currentTarget.dataset.detailField, event.currentTarget.value);
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); commit(event); } });
  });
  roots.flatMap((root) => Array.from(root.querySelectorAll("[data-detail-step]"))).forEach((button) => bindTap(button, () => {
    const input = button.parentElement?.querySelector("[data-detail-field='qty']");
    if (input) onStep?.(input.dataset.detailId, input.value, button.dataset.detailStep);
  }));
  roots.flatMap((root) => Array.from(root.querySelectorAll("[data-reset-detail]"))).forEach((button) => button.addEventListener("click", () => onReset?.(button.dataset.resetDetail)));
}
