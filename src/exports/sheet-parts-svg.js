import { SHELF_HOLE_DIAMETER_MM } from "../config.js";
import { drillLocalX } from "../domain/drilling.js";
import { round1 } from "../utils.js";

const escapeXml = (value) => String(value)
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#039;");

const SHEET_STYLE = `
    .part-sheet { fill: none; stroke: #2C241B; stroke-width: 0.01; }
    .part-contour { fill: none; stroke: #E40135; stroke-width: 0.01; }
    .part-drill { fill: none; stroke: #111; stroke-width: 0.01; }`;

/** Одна деталь: контур и её собственные отверстия в общей группе. */
function renderPartGroup(placement, index) {
  const detailId = escapeXml(placement.detailId || "");
  const contour = `<rect class="part-contour" x="${round1(placement.x_mm)}" y="${round1(placement.y_mm)}" width="${round1(placement.width_mm)}" height="${round1(placement.height_mm)}" />`;
  const points = (placement.drillPoints || []).map((point) =>
    `<circle class="part-drill" cx="${round1(placement.x_mm + drillLocalX(placement, point.x))}" cy="${round1(placement.y_mm + point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" />`
  ).join("");
  const shapes = (placement.drillShapes || []).map((shape) => shape.type === "roundedRect"
    ? `<rect class="part-drill" x="${round1(placement.x_mm + shape.x)}" y="${round1(placement.y_mm + shape.y)}" width="${round1(shape.width)}" height="${round1(shape.height)}" rx="${round1(shape.radius)}" ry="${round1(shape.radius)}" />`
    : ""
  ).join("");
  return `<g class="part" id="part-${index + 1}" data-detail-id="${detailId}" data-module-id="${escapeXml(placement.moduleId || "")}" data-part-name="${escapeXml(placement.partName || "")}">${contour}${points}${shapes}</g>`;
}

export function renderSheetPartsSvg(sheet, options = {}) {
  const declaration = options.xmlDeclaration === false ? "" : `<?xml version="1.0" encoding="UTF-8"?>\n`;
  const nestedPosition = options.nested ? ` x="${round1(options.x || 0)}" y="${round1(options.y || 0)}"` : "";
  const physicalUnit = options.nested ? "" : "mm";
  const boundary = `<rect class="part-sheet" x="0" y="0" width="${sheet.width_mm}" height="${sheet.length_mm}" />`;
  const parts = sheet.placements.map((placement, index) => renderPartGroup(placement, index)).join("");
  return `${declaration}<svg xmlns="http://www.w3.org/2000/svg"${nestedPosition} width="${sheet.width_mm}${physicalUnit}" height="${sheet.length_mm}${physicalUnit}" viewBox="0 0 ${sheet.width_mm} ${sheet.length_mm}">
  <style>${SHEET_STYLE}
  </style>
  <g id="sheet">${boundary}</g>
  <g id="parts">${parts}</g>
</svg>`;
}
