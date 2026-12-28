import { SHELF_HOLE_DIAMETER_MM } from "../config.js";
import { round1 } from "../utils.js";
import { calculateShelfDrilling } from "../domain/drilling.js";

const escapeXml = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#039;");

export function buildShelfSideSvg(module, project) {
  const { width, height, points } = calculateShelfDrilling(module, project);
  const circles = points.map((point) =>
    `<circle cx="${round1(point.x)}" cy="${round1(point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" fill="none" stroke="#000" stroke-width="1" />`
  ).join("\n    ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
  <title>${escapeXml(`${module.id} боковина`)}</title>
  <g id="CUT"><rect x="0" y="0" width="${width}" height="${height}" fill="none" stroke="#000" stroke-width="1" /></g>
  <g id="DRILL">
    ${circles}
  </g>
</svg>`;
}
