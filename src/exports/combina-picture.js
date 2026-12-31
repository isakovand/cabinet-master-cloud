import { round1 } from "../utils.js";
import { escapeHtml } from "../ui/html.js";

export const COMBINA_PICTURES = Object.freeze([
  ["3d", "3D"], ["front", "2D без фасадов"], ["fronts", "2D с фасадами"], ["both", "2D без фасадов и с фасадами"]
]);
const NAMES = { "3d": "3D", front: "2D", fronts: "2D-фасады", both: "2D-с-фасадами-и-без" };
const VIEW_HEIGHT = 1000, VIEW_MAX_WIDTH = 1500, PAD = 40, GAP = 50;
// Долгая сторона PNG: читается при увеличении и помещается в память телефона.
const PNG_SIDE = 2600;

export const combinaPictureName = (group, kind) => `${String(group.name || "Комбина").trim().replace(/[\\/:*?"<>|\s]+/g, "-") || "Комбина"}_${NAMES[kind]}.png`;

/** Готовый чертёж с точным местом внутри общей картинки. */
function placeView(svg, x, y) {
  const [, box] = svg.match(/^<svg\b[^>]*\bviewBox="([^"]+)"/) || [];
  if (!box) return null;
  const [, , w, h] = box.split(/\s+/).map(Number), scale = Math.min(VIEW_HEIGHT / h, VIEW_MAX_WIDTH / w);
  const width = round1(w * scale), height = round1(h * scale), end = svg.indexOf(">");
  return { width, height, markup: `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${box}">${svg.slice(end + 1)}` };
}

/** Самостоятельный SVG на белом фоне: название, размеры и один или несколько видов. */
export function buildCombinaPicture({ title, subtitle, views }) {
  const top = PAD + 92 + (views.length > 1 ? 40 : 0), placed = [];
  let x = PAD;
  for (const view of views) {
    const item = placeView(view.svg, x, top);
    if (!item) continue;
    placed.push({ ...item, x, caption: view.caption });
    x += item.width + GAP;
  }
  if (!placed.length) return null;
  const size = Math.max(16, Math.min(36, (Math.max(700, x) - 2 * PAD) / (String(title).length * 0.62)));
  const width = Math.ceil(Math.max(700, x - GAP + PAD)), height = Math.ceil(top + Math.max(...placed.map(v => v.height)) + PAD);
  const shift = placed.length === 1 ? round1((width - placed[0].width) / 2 - PAD) : 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial, Helvetica, sans-serif"><rect width="${width}" height="${height}" fill="#fff"/>`
    + `<text x="${PAD}" y="${PAD + 32}" font-size="${round1(size)}" font-weight="700" fill="#242a27">${escapeHtml(title)}</text><text x="${PAD}" y="${PAD + 68}" font-size="24" fill="#5b625d">${escapeHtml(subtitle)}</text>`
    + placed.map(v => (views.length > 1 ? `<text x="${round1(v.x + v.width / 2)}" y="${top - 14}" text-anchor="middle" font-size="26" font-weight="700" fill="#242a27">${escapeHtml(v.caption)}</text>` : "") + `<g transform="translate(${shift} 0)">${v.markup}</g>`).join("") + "</svg>";
  const scale = PNG_SIDE / Math.max(width, height);
  return { svg, width, height, pngWidth: Math.round(width * scale), pngHeight: Math.round(height * scale) };
}
