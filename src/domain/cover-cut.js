// Раскладка закрывных деталей на листе материала: формат листа, поворот и
// направление текстуры. Текстура листа всегда идёт вдоль его длины.
import { planGuillotine } from "./back-cut.js";
import { round1 } from "../utils.js";

export const COVER_SHEETS = Object.freeze([[2800, 2070], [2750, 1830], [2440, 1220], [3050, 1220]]);
export const COVER_DEFAULTS = Object.freeze({ length_mm: 2800, width_mm: 2070, kerf_mm: 4, edge_mm: 10, rotate: false, fronts: false });
const LIMITS = { length_mm: [100, 10000], width_mm: [100, 10000], kerf_mm: [0, 20], edge_mm: [0, 100] };

/** Подходит ли размер поля раскладки. */
export const validCoverSize = (key, value) => typeof value === "number" && value >= LIMITS[key][0] && value <= LIMITS[key][1];

/** Только отличия от значений по умолчанию; null, если их нет. */
export function sanitizeCover(value) {
  if (!value || typeof value !== "object") return null;
  const clean = {};
  for (const key of Object.keys(LIMITS)) if (validCoverSize(key, value[key]) && round1(value[key]) !== COVER_DEFAULTS[key]) clean[key] = round1(value[key]);
  for (const key of ["rotate", "fronts"]) if (value[key] === true) clean[key] = true;
  const grain = Object.entries(value.grain && typeof value.grain === "object" ? value.grain : {})
    .filter(([id, way]) => id.startsWith("auto:") && id.length <= 160 && ["w", "h", "any"].includes(way)).slice(0, 1000);
  if (grain.length) clean.grain = Object.fromEntries(grain);
  return Object.keys(clean).length ? clean : null;
}
export const coverSettings = value => ({ ...COVER_DEFAULTS, grain: {}, ...sanitizeCover(value) });

/** Вдоль какой стороны детали идёт текстура: w, h или any. Двери по высоте, планки и щиты вдоль длины. */
export const partGrain = (part, grains = {}) => (Object.hasOwn(grains, part.id) ? grains[part.id] : null)
  ?? (["trim", "board", "module"].includes(part.scope) && part.width_mm > part.height_mm ? "w" : "h");

/**
 * Раскладывает позиции листа по материалам. Без разрешения на поворот деталь лежит
 * текстурой вдоль листа; деталь без направления можно повернуть всегда.
 */
export function planCoverCut(items, value) {
  const { length_mm: length, width_mm: width, kerf_mm: kerf, edge_mm: edge, rotate } = coverSettings(value);
  const stock = { x: 0, y: 0, w: round1(length - 2 * edge), h: round1(width - 2 * edge) };
  return [...new Set(items.map(item => item.material))].map(material => {
    const parts = [], rejected = [];
    items.filter(item => item.material === material).forEach((item, group) => {
      const keep = !rotate && item.grain !== null, along = item.grain === "y" ? { w: item.h, h: item.w } : { w: item.w, h: item.h };
      const fits = (w, h) => w <= stock.w && h <= stock.h;
      if (!fits(along.w, along.h) && (keep || !fits(along.h, along.w))) { rejected.push({ item, turn: fits(along.h, along.w) }); return; }
      for (let i = 0; i < item.qty; i += 1) parts.push({ ...along, id: `${group}:${i}`, group, frequency: item.qty, keep, item });
    });
    const byId = new Map(parts.map(part => [part.id, part]));
    const sheets = parts.length ? planGuillotine(parts, stock, kerf).map(sheet => sheet.pieces.map(piece => {
      const { item, w } = byId.get(piece.id), turned = piece.w !== w;
      // grain — как текстура детали легла на листе.
      return { item, x: round1(piece.x + edge), y: round1(piece.y + edge), w: piece.w, h: piece.h, grain: item.grain === null ? null : turned ? "y" : "x" };
    })) : [];
    const used = parts.reduce((sum, part) => sum + part.w * part.h, 0);
    return { material, sheets, rejected, count: parts.length, utilization: sheets.length ? round1(100 * used / (sheets.length * length * width)) : 0 };
  });
}
