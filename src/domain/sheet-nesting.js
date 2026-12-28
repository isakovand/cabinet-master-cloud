import { clampNumber, round1 } from "../utils.js";

/** Квадратный лист для выгрузки всех деталей одним файлом. */
export const SINGLE_SHEET_SIZE_MM = 5770;

function comparePieces(left, right) {
  if (left.cutLength_mm !== right.cutLength_mm) return right.cutLength_mm - left.cutLength_mm;
  if (left.stripWidth_mm !== right.stripWidth_mm) return right.stripWidth_mm - left.stripWidth_mm;
  const partName = String(left.partName || "").localeCompare(String(right.partName || ""), "ru");
  return partName || String(left.moduleId || "").localeCompare(String(right.moduleId || ""), "ru");
}

/**
 * Раскладывает все детали построчно на квадратные листы фиксированного размера.
 * Материал и глубина не разделяют листы: детали идут подряд, новый лист
 * добавляется только когда текущий заполнен.
 */
export function planSheetNesting(pieces, settings = {}) {
  const sheetSize = Math.max(1, clampNumber(settings.sheetSize_mm, SINGLE_SHEET_SIZE_MM));
  const tool = Math.max(0.1, clampNumber(settings.toolDiameter_mm, 5));
  const sorted = [...(pieces || [])].sort(comparePieces);
  const sheets = [];
  const warnings = [];
  let sheet = null;
  let rowY = 0;
  let rowHeight = 0;
  let cursorX = 0;

  const makeSheet = () => {
    sheet = { sheetNo: sheets.length + 1, width_mm: sheetSize, length_mm: sheetSize, toolDiameter_mm: tool, placements: [] };
    sheets.push(sheet);
    rowY = 0;
    rowHeight = 0;
    cursorX = 0;
    return sheet;
  };

  sorted.forEach((piece) => {
    const width = round1(Math.max(0, clampNumber(piece.stripWidth_mm, 0)));
    const height = round1(Math.max(0, clampNumber(piece.cutLength_mm, 0)));
    if (width <= 0 || height <= 0) return;
    if (width > sheetSize || height > sheetSize) {
      warnings.push(`${piece.moduleId || piece.detailId}: деталь ${height}×${width} мм не помещается на лист ${sheetSize}×${sheetSize} мм.`);
      return;
    }
    if (!sheet) makeSheet();
    const gapX = sheet.placements.length && cursorX > 0 ? tool : 0;
    if (cursorX + gapX + width > sheetSize + 0.001) {
      rowY = rowHeight ? round1(rowY + rowHeight + tool) : rowY;
      rowHeight = 0;
      cursorX = 0;
    }
    if (rowY + height > sheetSize + 0.001) makeSheet();
    const x = cursorX > 0 ? round1(cursorX + tool) : 0;
    sheet.placements.push({ ...piece, x_mm: x, y_mm: round1(rowY), width_mm: width, height_mm: height });
    cursorX = round1(x + width);
    rowHeight = Math.max(rowHeight, height);
  });

  sheets.forEach((item) => {
    const area = item.placements.reduce((sum, placement) => sum + placement.width_mm * placement.height_mm, 0);
    item.utilizationPercent = round1(area / Math.max(1, item.width_mm * item.length_mm) * 100);
  });

  return { sheets: sheets.filter((item) => item.placements.length), warnings, sheetSize_mm: sheetSize, toolDiameter_mm: tool };
}
