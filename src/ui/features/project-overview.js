import { displayMaterial } from "../../utils.js";
import { escapeHtml } from "../html.js";

export function renderProjectSummaryRowHtml(row) {
  return `
      <div class="project-summary-module">
        <strong>${escapeHtml(row.id)}</strong>
        <span>${escapeHtml(row.typeLabel)}</span>
      </div>
      <div class="project-summary-size">Ш ${row.width_mm} × В ${row.height_mm} × Г ${row.depth_mm} мм</div>
      <strong class="project-summary-qty">${row.qty} шт</strong>
    `;
}

export function renderProjectLegsHtml(model) {
  return model.legsTotal > 0
    ? `<div class="project-summary-legs"><span>Ножки 100 мм</span><strong>${model.legsTotal} шт</strong></div>`
    : "";
}

export function renderProjectSummary({ host, model, onOpenModule, documentRef = host?.ownerDocument }) {
  if (!host) return;
  host.innerHTML = "";
  if (model.empty) {
    host.innerHTML = `<div class="empty">Добавьте модуль, и здесь появится сводка проекта.</div>`;
    return;
  }
  model.rows.forEach((rowModel) => {
    const row = documentRef.createElement("div");
    row.className = "project-summary-row";
    row.tabIndex = 0;
    row.dataset.summaryModuleId = rowModel.id;
    row.setAttribute("role", "button");
    row.setAttribute("aria-label", `Перейти к модулю ${rowModel.id}`);
    row.innerHTML = renderProjectSummaryRowHtml(rowModel);
    const openModule = () => onOpenModule?.(rowModel.id);
    row.addEventListener("click", openModule);
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openModule();
      }
    });
    host.appendChild(row);
  });
  const legs = renderProjectLegsHtml(model);
  if (legs) host.insertAdjacentHTML("beforeend", legs);
}

export function renderWarnings({ host, model, documentRef = host?.ownerDocument }) {
  if (!host) return;
  host.innerHTML = "";
  if (model.empty) {
    host.innerHTML = `<div class="empty">Предупреждений нет.</div>`;
    return;
  }
  model.items.forEach((warning) => {
    const item = documentRef.createElement("div");
    item.className = "warning-item";
    item.textContent = warning;
    host.appendChild(item);
  });
}

export function renderStripSummaryRowHtml(row) {
  return `
      <div class="strip-summary-head">
        <span>${row.stripWidth_mm} мм</span>
        <span>${row.stripsCount} полос</span>
      </div>
      <div class="strip-summary-meta">
        ${escapeHtml(displayMaterial(row.material))} · деталей ${row.piecesCount} шт. · полезная длина ${row.usableLength_mm} мм · отход ${row.totalWaste_mm} мм
      </div>
    `;
}

export function renderStripSummary({ host, model, documentRef = host?.ownerDocument }) {
  if (!host) return;
  host.innerHTML = "";
  if (model.empty) {
    host.innerHTML = `<div class="empty">Полосы появятся после расчета деталей.</div>`;
    return;
  }
  model.rows.forEach((rowModel) => {
    const row = documentRef.createElement("div");
    row.className = "strip-summary-row";
    row.innerHTML = renderStripSummaryRowHtml(rowModel);
    host.appendChild(row);
  });
}

export function renderStripComparisonHtml(model) {
  return model.modes.map((item) => `
          <button class="strip-comparison-item ${item.active ? "is-active" : ""}" data-comparison-mode="${item.mode}" type="button">
            <strong>${escapeHtml(item.label)}</strong>
            <span>${item.stripsCount} полос · отход ${item.waste_mm} мм · ${item.cutsCount} резов</span>
          </button>
        `).join("");
}

export function renderStripComparison({ host, model, onSelectMode }) {
  if (!host) return;
  host.innerHTML = model.empty ? "" : renderStripComparisonHtml(model);
  host.querySelectorAll("[data-comparison-mode]").forEach((button) => {
    button.addEventListener("click", () => onSelectMode?.(button.dataset.comparisonMode));
  });
}
