import { round1 } from "../utils.js";
import { escapeHtml } from "../ui/html.js";

export const COMBINA_PICTURES = Object.freeze([
  ["front", "Спереди"], ["fronts", "Спереди с фасадами"], ["side", "Сбоку"], ["3d", "3D без фасадов"], ["3d-fronts", "3D с фасадами"]
]);
const NAMES = { "3d": "3D", "3d-fronts": "3D-фасады", front: "2D", fronts: "2D-фасады", side: "сбоку" };
export const needsFronts = kind => kind === "fronts" || kind === "3d-fronts";
/** Обычный набор: два вида спереди, сбоку и 3D. Без настроенных фасадов остаётся три вида. */
export const pictureSet = group => group.fronts ? ["front", "fronts", "side", "3d-fronts"] : ["front", "side", "3d"];
/** Как встать видам: сами, в ряд, по два или друг под другом. */
export const PICTURE_LAYOUTS = Object.freeze([["auto", "Авто"], ["row", "В ряд"], ["grid", "2 × 2"], ["column", "Столбиком"]]);
const VIEW_HEIGHT = 1000, VIEW_MAX_WIDTH = 1500, PAD = 40, GAP = 50, CAPTION = 40, SHEET = 1.414;
// Долгая сторона PNG: читается при увеличении и помещается в память телефона.
const PNG_SIDE = 2600, SET_SIDE = 3600;

export const combinaPictureName = (group, kinds) => `${String(group.name || "Комбина").trim().replace(/[\\/:*?"<>|\s]+/g, "-") || "Комбина"}_${kinds.length > 2 ? "чертежи" : kinds.map(kind => NAMES[kind]).join("-и-")}.png`;

/**
 * Границы чертежа в мм. У видов спереди и сбоку ноль по высоте на верхе корпусов, и по нему они встают на одну линию.
 * 3D уже нарисован в миллиметрах и своей линии не имеет.
 */
function readView(view) {
  const head = view.svg.slice(0, view.svg.indexOf(">")), box = head.match(/\bviewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
  if (!box) return null;
  const own = Number(head.match(/\bdata-mm-scale="([^"]+)"/)?.[1]), unit = own || 1;
  return { ...view, box, w: box[2] / unit, h: box[3] / unit, above: own ? -box[1] / unit : null };
}
function placeView({ svg, box, w, h }, scale, x, y) {
  return `<svg x="${round1(x)}" y="${round1(y)}" width="${round1(w * scale)}" height="${round1(h * scale)}" viewBox="${box.join(" ")}">${svg.slice(svg.indexOf(">") + 1)}`;
}
/** Раскладка видов в cols столбцов: размеры рядов и столбцов в единицах чертежа. */
function arrange(views, cols, scale) {
  const rows = [];
  for (let i = 0; i < views.length; i += cols) {
    const items = views.slice(i, i + cols), above = Math.max(0, ...items.map(v => v.above ?? 0));
    rows.push({ above, items, height: Math.max(...items.map(v => v.h + (v.above === null ? 0 : above - v.above))) * scale });
  }
  const widths = Array.from({ length: Math.min(cols, views.length) }, (_, c) => Math.max(...rows.map(row => (row.items[c]?.w ?? 0) * scale)));
  return { rows, widths, width: widths.reduce((sum, v) => sum + v, 0) + GAP * (widths.length - 1), height: rows.reduce((sum, row) => sum + row.height, 0) + (CAPTION + GAP) * (rows.length - 1) };
}

/** Самостоятельный SVG на белом фоне: название, размеры и один или несколько видов. */
export function buildCombinaPicture({ title, subtitle, views, layout = "auto" }) {
  const many = views.length > 1, top = PAD + 92 + (many ? CAPTION : 0), drawn = views.map(readView).filter(Boolean);
  if (!drawn.length) return null;
  // Поля у видов разные, а изделие одно: миллиметр на всех видах одинаковый.
  const scale = Math.min(...drawn.map(({ w, h }) => Math.min(VIEW_HEIGHT / h, VIEW_MAX_WIDTH / w)));
  // Один или два вида стоят в ряд, набор занимает столько рядов, чтобы картинка была ближе к альбомному листу.
  const fixed = { row: drawn.length, grid: 2, column: 1 }[layout];
  const options = fixed ? [fixed] : drawn.length < 3 ? [drawn.length] : drawn.map((_, i) => i + 1);
  const off = plan => Math.abs(Math.log(plan.width / (plan.height + top) / SHEET));
  const plan = options.map(cols => arrange(drawn, cols, scale)).reduce((best, next) => off(next) < off(best) ? next : best), placed = [];
  let y = top;
  for (const row of plan.rows) {
    let x = PAD;
    row.items.forEach((view, c) => {
      const width = view.w * scale;
      placed.push({ caption: view.caption, center: x + plan.widths[c] / 2, y, markup: placeView(view, scale, x + (plan.widths[c] - width) / 2, y + (view.above === null ? 0 : (row.above - view.above) * scale)) });
      x += plan.widths[c] + GAP;
    });
    y += row.height + CAPTION + GAP;
  }
  const size = Math.max(16, Math.min(36, (Math.max(700, plan.width + 2 * PAD) - 2 * PAD) / (String(title).length * 0.62)));
  const width = Math.ceil(Math.max(700, plan.width + 2 * PAD)), height = Math.ceil(top + plan.height + PAD);
  const shift = round1((width - plan.width) / 2 - PAD);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Arial, Helvetica, sans-serif"><rect width="${width}" height="${height}" fill="#fff"/>`
    + `<text x="${PAD}" y="${PAD + 32}" font-size="${round1(size)}" font-weight="700" fill="#242a27">${escapeHtml(title)}</text><text x="${PAD}" y="${PAD + 68}" font-size="24" fill="#5b625d">${escapeHtml(subtitle)}</text>`
    + placed.map(v => (many ? `<text x="${round1(v.center + shift)}" y="${round1(v.y - 14)}" text-anchor="middle" font-size="26" font-weight="700" fill="#242a27">${escapeHtml(v.caption)}</text>` : "") + `<g transform="translate(${shift} 0)">${v.markup}</g>`).join("") + "</svg>";
  const pixels = (drawn.length > 2 ? SET_SIDE : PNG_SIDE) / Math.max(width, height);
  return { svg, width, height, pngWidth: Math.round(width * pixels), pngHeight: Math.round(height * pixels) };
}
