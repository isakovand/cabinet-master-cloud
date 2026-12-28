import { DETAIL_GROUP_DRAWER, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_VERTICAL } from "../../config.js";
import { round1 } from "../../utils.js";
import { displayMaterial } from "../../utils.js";
import { escapeHtml } from "../html.js";

export function getNestingPieceFilterKey(piece) {
  if (String(piece.detailId).startsWith("custom:")) return "custom";
  if (piece.partGroup === DETAIL_GROUP_DRAWER) {
    return String(piece.partName).startsWith("Дно ящика") ? "drawerBottoms" : "drawerRears";
  }
  if (piece.partName === "Полка") return "shelves";
  if (String(piece.partName).toLowerCase().includes("перегород")) return "partitions";
  if (piece.partGroup === DETAIL_GROUP_VERTICAL) return "vertical";
  if (piece.partGroup === DETAIL_GROUP_HORIZONTAL) return "horizontal";
  return "custom";
}

export function buildNestingViewModel(plan) {
  const sheets = plan?.sheets || [];
  const groups = (plan?.groups || []).filter((group) => group.sheets.length).map((group) => ({
    title: group.minDepth_mm === group.depth_mm
      ? `Глубина ${group.depth_mm} мм`
      : `Глубины ${group.minDepth_mm}–${group.depth_mm} мм`,
    material: String(group.material),
    piecesCount: group.piecesCount,
    sheetsCount: group.sheets.length,
    sheets: group.sheets.map((sheet) => ({
      sheet,
      title: `Лист ${sheet.sheetNo}`,
      size: `${sheet.width_mm} × ${sheet.length_mm} мм`,
      stats: `${sheet.placements.length} деталей · ${sheet.utilizationPercent}%`,
      previewTitle: `${sheet.minDepth_mm === sheet.depth_mm ? `Глубина ${sheet.depth_mm} мм` : `Глубины ${sheet.minDepth_mm}–${sheet.depth_mm} мм`} · лист ${sheet.sheetNo}`
    }))
  }));
  const totalPieces = sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0);
  const averageUse = sheets.length
    ? round1(sheets.reduce((sum, sheet) => sum + sheet.utilizationPercent, 0) / sheets.length)
    : 0;
  return {
    empty: sheets.length === 0,
    sheetsCount: sheets.length,
    totalPieces,
    averageUse,
    toolDiameter_mm: plan?.settings?.toolDiameter_mm || 0,
    warnings: (plan?.warnings || []).map(String),
    groups
  };
}

/**
 * Легенда превью. Цвета совпадают с чипами в «Распиле», толстая полоса —
 * лицевая кромка: при повороте детали иначе не понять, где лицо, а где бок.
 * Всё это живёт только на экране, в выгружаемый SVG не идёт.
 */
export const renderNestingLegendHtml = () => `<div class="strip-legend nesting-legend">`
  + `<span><i class="legend-swatch part-vertical"></i>Вертикали</span>`
  + `<span><i class="legend-swatch part-horizontal"></i>Горизонтали</span>`
  + `<span><i class="legend-swatch part-shelf"></i>Полки</span>`
  + `<span><i class="legend-swatch part-drawer"></i>Ящики</span>`
  + `<span><i class="legend-face"></i>Лицевая кромка</span>`
  + `</div>`;

export function renderNestingSummaryHtml(model) {
  return model.empty
    ? `<div class="empty">Нестинг появится после расчета деталей.</div>`
    : `<strong>${model.sheetsCount} листов</strong><span>${model.totalPieces} деталей · среднее заполнение ${model.averageUse}% · инструмент ${model.toolDiameter_mm} мм</span>${renderNestingLegendHtml()}`;
}

export function renderNestingGroupHeaderHtml(group) {
  return `
      <div class="nesting-depth-head">
        <div><h3>${escapeHtml(group.title)}</h3><span>${escapeHtml(displayMaterial(group.material))}</span></div>
        <strong>${group.piecesCount} деталей · ${group.sheetsCount} листов</strong>
      </div>
      <div class="nesting-sheet-grid"></div>
    `;
}

export function renderNestingSheetHtml(sheetModel, svgMarkup) {
  return `
        <div class="nesting-sheet-head">
          <div><strong>${escapeHtml(sheetModel.title)}</strong><span>${escapeHtml(sheetModel.size)}</span></div>
          <div>
            <span>${escapeHtml(sheetModel.stats)}</span>
            <button class="button button-light" data-sheet-labels type="button">Этикетки деталей</button>
            <button class="button button-light" data-sheet-dxf type="button" title="Все операции листа по слоям, 1:1 в мм. Без компенсации фрезы">DXF для Aspire</button>
            <button class="button button-light" data-sheet-svg type="button">SVG</button>
          </div>
        </div>
        <div class="nesting-svg-wrap" role="button" tabindex="0" title="Увеличить лист">${svgMarkup}</div>
      `;
}

export function renderNestingFeature({
  summaryHost,
  layoutsHost,
  downloadButton,
  downloadNoLinesButton,
  downloadSheetPartsButton,
  model,
  modules,
  renderSvg,
  onDownloadLabels,
  onDownloadSvg,
  onDownloadDxf,
  onOpenPreview,
  documentRef = layoutsHost?.ownerDocument
}) {
  if (!layoutsHost) return;
  layoutsHost.innerHTML = "";
  if (downloadButton) downloadButton.disabled = model.empty;
  if (downloadNoLinesButton) downloadNoLinesButton.disabled = model.empty;
  if (downloadSheetPartsButton) downloadSheetPartsButton.disabled = model.empty;
  if (summaryHost) summaryHost.innerHTML = renderNestingSummaryHtml(model);

  if (model.warnings.length) {
    const warning = documentRef.createElement("div");
    warning.className = "nesting-warnings";
    warning.innerHTML = `<strong>Не размещено:</strong>${model.warnings.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}`;
    layoutsHost.appendChild(warning);
  }

  model.groups.forEach((groupModel) => {
    const section = documentRef.createElement("section");
    section.className = "nesting-depth-group";
    section.innerHTML = renderNestingGroupHeaderHtml(groupModel);
    const grid = section.querySelector(".nesting-sheet-grid");
    groupModel.sheets.forEach((sheetModel) => {
      const card = documentRef.createElement("article");
      card.className = "nesting-sheet-card";
      const svgMarkup = renderSvg(sheetModel.sheet, { showLabels: true, xmlDeclaration: false, modules });
      card.innerHTML = renderNestingSheetHtml(sheetModel, svgMarkup);
      card.querySelector("[data-sheet-labels]")?.addEventListener("click", () => onDownloadLabels?.(sheetModel.sheet));
      card.querySelector("[data-sheet-dxf]")?.addEventListener("click", () => onDownloadDxf?.(sheetModel.sheet));
      card.querySelector("[data-sheet-svg]")?.addEventListener("click", () => onDownloadSvg?.(sheetModel.sheet));
      const preview = card.querySelector(".nesting-svg-wrap");
      const openPreview = () => onOpenPreview?.(sheetModel.previewTitle, svgMarkup);
      preview?.addEventListener("click", openPreview);
      preview?.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openPreview();
        }
      });
      grid?.appendChild(card);
    });
    layoutsHost.appendChild(section);
  });
}
