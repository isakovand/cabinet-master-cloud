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
function placeView({ svg, box: [minX, minY, w, h] }, scale, x, y) {
  const width = round1(w * scale), height = round1(h * scale);
  return { width, height, bottom: y + height, markup: `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${minX} ${minY} ${w} ${h}">${svg.slice(svg.indexOf(">") + 1)}` };
}
const readBox = svg => svg.match(/^<svg\b[^>]*\bviewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);

/** Самостоятельный SVG на белом фоне: название, размеры и один или несколько видов. */
export function buildCombinaPicture({ title, subtitle, views }) {
  const top = PAD + 92 + (views.length > 1 ? 40 : 0), placed = [];
  let x = PAD;
  // Поля у видов разные, а изделие одно: общий масштаб и общая линия верха (y = 0 на обоих чертежах).
  const drawn = views.map(view => ({ ...view, box: readBox(view.svg) })).filter(view => view.box);
  const scale = Math.min(...drawn.map(({ box: [, , w, h] }) => Math.min(VIEW_HEIGHT / h, VIEW_MAX_WIDTH / w))), above = Math.max(...drawn.map(({ box }) => -box[1]));
  for (const view of drawn) {
    const item = placeView(view, scale, x, round1(top + (above + view.box[1]) * scale));
    placed.push({ ...item, x, caption: view.caption });
    x += item.width + GAP;
  }
  if (!placed.length) return null;
  const size = Math.max(16, Math.min(36, (Math.max(700, x) - 2 * PAD) / (String(title).length * 0.62)));
  const width = Math.ceil(Math.max(700, x - GAP + PAD)), height = Math.ceil(top + Math.max(...placed.map(v => v.bottom - top)) + PAD);
  const shift = placed.length === 1 ? round1((width - placed[0].width) / 2 - PAD) : 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial, Helvetica, sans-serif"><rect width="${width}" height="${height}" fill="#fff"/>`
    + `<text x="${PAD}" y="${PAD + 32}" font-size="${round1(size)}" font-weight="700" fill="#242a27">${escapeHtml(title)}</text><text x="${PAD}" y="${PAD + 68}" font-size="24" fill="#5b625d">${escapeHtml(subtitle)}</text>`
    + placed.map(v => (views.length > 1 ? `<text x="${round1(v.x + v.width / 2)}" y="${top - 14}" text-anchor="middle" font-size="26" font-weight="700" fill="#242a27">${escapeHtml(v.caption)}</text>` : "") + `<g transform="translate(${shift} 0)">${v.markup}</g>`).join("") + "</svg>";
  const pixels = PNG_SIDE / Math.max(width, height);
  return { svg, width, height, pngWidth: Math.round(width * pixels), pngHeight: Math.round(height * pixels) };
}
