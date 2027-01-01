// Закрывные детали на листах А4 и раскладка этих деталей на листе материала.
import { combinaFrontParts } from "../domain/combina-fronts.js";
import { coverSettings, planCoverCut } from "../domain/cover-cut.js";
import { escapeHtml } from "../ui/html.js";
import { cutText, drawItem, frontSheetItems, layoutItems, line, scheme, sheetNumber, text, textWidth } from "./fronts-sheet.js";

const W = 210, H = 297, M = 8, HEAD = 56, BLUE = "#1583b8";
const AREA = { x: M + 4, y: M + HEAD + 4, w: W - 2 * M - 8, h: H - 2 * M - HEAD - 12 };
const f = value => Math.round(value * 100) / 100;
const mm = value => sheetNumber(value, "mm");
const svg = (w, h, label, body) => `<svg class="fronts-sheet" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escapeHtml(label)}" font-family="Arial, sans-serif" stroke-linecap="round"><rect width="${w}" height="${h}" fill="#fff"/><g stroke="none" fill="none">${body.join("")}</g></svg>`;
const frame = (w, h) => `<rect x="${M}" y="${M}" width="${w - 2 * M}" height="${h - 2 * M}" fill="none" stroke="#111" stroke-width=".5"/>`;

/** Позиции с теми же номерами, что на листе фасадов. cover — планки, стенки и щиты. */
export function coverItems(group, project, slideSettings, value = group.cover) {
  const { grain, fronts } = coverSettings(value), innerInBody = (group.fronts?.inner.mode ?? "body") === "body";
  const all = frontSheetItems(combinaFrontParts(group, project, slideSettings), [], grain), cover = all.filter(item => item.plank);
  const doors = all.filter(item => !item.plank && !(innerInBody && item.scope === "inner"));
  return { cover, cut: fronts ? [...doors, ...cover] : cover, hasDoors: doors.length > 0 };
}

const textureText = item => item.grain === null ? "без текстуры" : (item.grain === "x") === (item.w >= item.h) ? "текстура вдоль" : "текстура поперёк";

/** Книжные страницы А4: каждая деталь в масштабе с размерами. */
function partPages(group, project, items) {
  const sheets = [...new Set(items.map(item => item.material))].flatMap(material => {
    const own = items.filter(item => item.material === material).map(item => ({ ...item, texture: textureText(item) })), { scale, pages } = layoutItems(own, "mm", AREA);
    return pages.map(placed => ({ material, scale, placed }));
  });
  const projectName = String(project.projectName || "").trim();
  return sheets.map(({ material, scale, placed }, index) => svg(W, H, `Закрывные детали ${index + 1}`, [frame(W, H), line(M, M + HEAD, W - M, M + HEAD),
    scheme(group, items, W - M - 70, M + 3, 66, HEAD - 6),
    text(M + 4, M + 10, cutText(group.name, 30), { anchor: "start", size: 6.5, weight: 700 }),
    ...(projectName ? [text(M + 4, M + 17, cutText(projectName, 48), { anchor: "start", size: 4 })] : []),
    text(M + 4, M + 27, "Закрывные детали", { anchor: "start", size: 4.6, weight: 700 }), text(M + 4, M + 34, cutText(material, 46), { anchor: "start", size: 4.4 }),
    text(M + 4, M + 43, `Размеры в миллиметрах · масштаб 1:${scale}`, { anchor: "start", size: 3.4 }), text(M + 4, M + 49, `Лист ${index + 1} из ${sheets.length}`, { anchor: "start", size: 3.4 }),
    ...placed.map(entry => drawItem(entry, scale, { unit: "mm", grain: true, plankGrain: true, cup: 0, area: AREA })),
    text(M + 4, H - M - 2.5, "Размеры готовых деталей, кромка не вычтена.", { anchor: "start", size: 2.8, fill: "#555" })]));
}

/** Альбомные страницы А4: один лист материала на странице. */
function cutPages(group, project, plans, settings) {
  const w = H, h = W, top = 33, k = Math.min((w - 2 * M - 16) / settings.length_mm, (h - top - M - 19) / settings.width_mm);
  const sw = settings.length_mm * k, sh = settings.width_mm * k, ox = (w - sw) / 2, oy = top;
  return plans.flatMap(({ material, sheets, utilization }) => sheets.map((pieces, index) => {
    const edge = settings.edge_mm * k, out = [frame(w, h), text(M + 4, M + 9, cutText([project.projectName, group.name].filter(Boolean).join(" · "), 62), { anchor: "start", size: 5.5, weight: 700 }),
      text(M + 4, M + 17, cutText(material, 70), { anchor: "start", size: 4.4 }),
      text(w - M - 4, M + 9, `Лист ${index + 1} из ${sheets.length}`, { anchor: "end", size: 5, weight: 700 }),
      text(w - M - 4, M + 17, `${mm(settings.length_mm)} × ${mm(settings.width_mm)} мм · заполнение ${mm(utilization)}%`, { anchor: "end", size: 4 }),
      `<rect data-cut-sheet="true" x="${f(ox)}" y="${f(oy)}" width="${f(sw)}" height="${f(sh)}" fill="#eceae4" stroke="#111" stroke-width=".4"/>`,
      ...(edge ? [`<rect x="${f(ox + edge)}" y="${f(oy + edge)}" width="${f(sw - 2 * edge)}" height="${f(sh - 2 * edge)}" fill="none" stroke="#999" stroke-width=".15" stroke-dasharray="1.5 1"/>`] : [])];
    for (const { item, x, y, w: a, h: b, grain } of pieces) {
      const px = ox + x * k, py = oy + y * k, pw = a * k, ph = b * k, cx = px + pw / 2, cy = py + ph / 2;
      out.push(`<rect data-cut-piece="${item.code}" x="${f(px)}" y="${f(py)}" width="${f(pw)}" height="${f(ph)}" fill="#fff" stroke="#111" stroke-width=".25"/>`);
      const value = `${item.code} · ${mm(a)} × ${mm(b)}`, turn = ph > pw, length = turn ? ph : pw, across = turn ? pw : ph;
      const size = Math.min(3.6, across * .7, length * .94 / (textWidth(value, 1)));
      if (size >= 1.1) out.push(text(turn ? cx + size * .35 : cx, turn ? cy : cy + size * .35, value, { size: f(size), weight: 700, turn }));
      if (grain && Math.min(pw, ph) > 12) for (const i of [0, 1, 2]) out.push(grain === "x" ? line(px + 2, py + 2 + i * 1.1, px + 8, py + 2 + i * 1.1, { color: BLUE, width: .25 }) : line(px + 2 + i * 1.1, py + 2, px + 2 + i * 1.1, py + 8, { color: BLUE, width: .25 }));
    }
    const below = oy + sh + 6;
    out.push(line(ox, below, ox + 16, below, { color: BLUE, width: .4 }), line(ox + 13.5, below - 1.2, ox + 16, below, { color: BLUE, width: .4 }), line(ox + 13.5, below + 1.2, ox + 16, below, { color: BLUE, width: .4 }),
      text(ox + 19, below + 1.2, `Текстура листа. ${settings.rotate ? "Поворот деталей разрешён." : "Детали лежат текстурой вдоль листа."}`, { anchor: "start", size: 3.2, fill: BLUE }),
      text(M + 4, h - M - 2.5, `Пропил ${mm(settings.kerf_mm)} мм, отступ от края ${mm(settings.edge_mm)} мм. Размеры готовых деталей, кромка не вычтена.`, { anchor: "start", size: 2.8, fill: "#555" }));
    return svg(w, h, `Раскладка ${material}, лист ${index + 1}`, out);
  }));
}

export function buildCoverSheets(group, project, slideSettings, value = group.cover) {
  const settings = coverSettings(value), items = coverItems(group, project, slideSettings, value), plans = planCoverCut(items.cut, settings);
  return { ...items, settings, plans, parts: partPages(group, project, items.cover), layout: cutPages(group, project, plans, settings) };
}

/** A partial layout is useful for preview but not a complete production document. */
export function coverPrintProblem(built, tab) {
  if (tab !== "layout") return "";
  const rejected = built.plans.flatMap(plan => plan.rejected);
  return rejected.length ? `Не помещаются на лист: ${rejected.map(({ item, turn }) => `${item.code} · ${item.qty} шт.${turn ? " (поместится с поворотом)" : ""}`).join(", ")}. Измените формат листа или направление текстуры, чтобы напечатать полную раскладку.` : "";
}

export function renderCoverHtml(pages, { title, landscape = false }) {
  const [w, h] = landscape ? [297, 209.5] : [210, 296.5];
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:0}*{box-sizing:border-box}html,body{margin:0}section{width:${w}mm;height:${h}mm;overflow:hidden;break-after:page}section:last-child{break-after:auto}svg{display:block;width:100%;height:100%}</style></head><body>${pages.map(page => `<section>${page}</section>`).join("")}</body></html>`;
}
