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
  return boardSvg(`${module.id} боковина`, calculateShelfDrilling(module, project));
}

/** Одна сторона детали (см. drillingFaces), если смотреть прямо на неё. */
export function buildDrillingFaceSvg(module, face) {
  return boardSvg(`${module.id} ${face.title}`, { ...face, points: face.points.map((point) => ({ ...point, x: faceX(face, point.x) })) });
}

export const faceX = (face, x) => face.mirrored ? face.width - x : x;

/** Та же сторона для печати: отметки от верха детали и жирная передняя кромка. */
export function renderDrillingFacePreview(face) {
  const size = Math.max(face.width * 1.9, face.height) / 100;
  const front = faceX(face, 0);
  const rows = [...new Set(face.points.map((point) => point.y))].sort((a, b) => a - b);
  let previous = -Infinity;
  const labels = rows.map((y) => {
    previous = Math.max(y, previous + size * 3);
    return `<path d="M${face.width} ${y}L${round1(face.width + size * 2)} ${round1(previous)}" fill="none" stroke="#8a8f92" stroke-width="${round1(size * .15)}"/><text x="${round1(face.width + size * 2.5)}" y="${round1(previous + size)}" font-size="${round1(size * 2.8)}">${y}</text>`;
  }).join("");
  return `<svg viewBox="${-size} ${-size} ${round1(face.width + size * 14)} ${round1(Math.max(face.height, previous + size) + size * 2)}" role="img" aria-label="${escapeXml(face.title)}">
    <rect width="${face.width}" height="${face.height}" fill="none" stroke="#2c241b" stroke-width="${round1(size * .25)}"/>
    <path d="M${front} 0V${face.height}" stroke="#2c241b" stroke-width="${round1(size)}"/>
    ${face.points.map((point) => `<circle cx="${round1(faceX(face, point.x))}" cy="${point.y}" r="${round1(Math.max(SHELF_HOLE_DIAMETER_MM / 2, size * .6))}" fill="none" stroke="${point.invalid ? "#c24141" : "#111"}" stroke-width="${round1(size * .25)}"/>`).join("")}
    ${labels}
  </svg>`;
}

function boardSvg(title, { width, height, points }) {
  const circles = points.map((point) =>
    `<circle cx="${round1(point.x)}" cy="${round1(point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" fill="none" stroke="#000" stroke-width="1" />`
  ).join("\n    ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
  <title>${escapeXml(title)}</title>
  <g id="CUT"><rect x="0" y="0" width="${width}" height="${height}" fill="none" stroke="#000" stroke-width="1" /></g>
  <g id="DRILL">
    ${circles}
  </g>
</svg>`;
}
