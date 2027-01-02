// Лист фасадов: каждый фасад отдельным чертежом в масштабе, с размерами и
// петлями. Страница — SVG в миллиметрах формата A3, альбомная.
import { sanitizeFrontSheet } from "../domain/combina-front-settings.js";
import { combinaFrontParts, planCombinaFronts } from "../domain/combina-fronts.js";
import { combinaExtent } from "../domain/combina-trim.js";
import { partGrain } from "../domain/cover-cut.js";
import { hingeMeasure, summarizeHinges } from "../domain/hinges.js";
import { escapeHtml } from "../ui/html.js";

const W = 420, H = 297, M = 8, HEAD = 58, GAP = 8;
const AREA = { x: M + 5, y: M + HEAD + 5, w: W - 2 * M - 10, h: H - 2 * M - HEAD - 14 };
const SCALES = [5, 10, 15, 20, 25, 30, 40];
const DIM = 6.5, TEXT = 3.4, BLUE = "#1583b8", RED = "#c0392b";
const f = value => Math.round(value * 100) / 100;

export const sheetNumber = (value, unit) => String(Math.round((unit === "mm" ? value : value / 10) * 100) / 100).replace(".", ",");

const LETTERS = { trim: "П", board: "Щ", module: "К" };
/**
 * Одинаковые детали — один чертёж с количеством. Номера сквозные по изделию и не
 * меняются от отметок: у снятой с листа детали qty 0, а total прежний.
 */
export function frontSheetItems(parts, skip = [], grains = {}) {
  const items = new Map(), counts = { Ф: 0, П: 0, Щ: 0, К: 0 }, off = new Set(skip);
  for (const part of parts) {
    // Фасад с ошибкой петли не прячется среди таких же исправных: у него своя строка.
    const marks = part.hinge?.marks ?? [], issues = part.hinge?.issues ?? [], plank = part.scope in LETTERS;
    const name = part.name.replace(/ \d+$/, "").replace(/, петли .*/, "");
    const grain = partGrain(part, grains), lying = plank && part.height_mm > part.width_mm;
    const key = [part.scope, part.material, name, part.width_mm, part.height_mm, grain, part.hinge?.side, ...marks, ...issues].join("|");
    let item = items.get(key);
    if (!item) {
      const letter = LETTERS[part.scope] ?? "Ф";
      item = { code: `${letter}${counts[letter] += 1}`, name, plank, scope: part.scope, material: part.material,
        // Направление текстуры на чертеже: x вдоль ширины рисунка, y вдоль высоты, null без направления.
        lying, grain: grain === "any" ? null : (grain === "h") === lying ? "x" : "y",
        // Планки на листе лежат: так они не занимают целую страницу.
        w: plank ? Math.max(part.width_mm, part.height_mm) : part.width_mm, h: plank ? Math.min(part.width_mm, part.height_mm) : part.height_mm, side: part.hinge?.side ?? null, marks, bad: part.hinge?.bad ?? [], issues, qty: 0, total: 0, ids: [], owners: [], modules: [], fronts: [], places: [] };
      items.set(key, item);
    }
    item.total += part.qty; item.ids.push(part.id);
    if (!item.owners.includes(part.moduleId)) item.owners.push(part.moduleId);
    if (off.has(part.id)) continue;
    item.qty += part.qty;
    for (const id of part.modules ?? [part.moduleId]) if (!item.modules.includes(id)) item.modules.push(id);
    if (part.front) item.fronts.push(part.front);
    if (part.at) item.places.push(part.at);
  }
  return [...items.values()];
}

/** Уровни размеров петель: ближняя к краю петля — ближняя к фасаду линия. */
function hingeLevels(item) {
  const levels = { top: 0, bottom: 0 };
  const measures = item.marks.map(mark => ({ mark, ...hingeMeasure(mark, item.h) }));
  for (const from of ["top", "bottom"]) measures.filter(m => m.from === from).sort((a, b) => a.offset - b.offset).forEach(m => { m.level = levels[from] += 1; });
  return { measures, depth: Math.max(levels.top, levels.bottom) * DIM };
}
export const textWidth = (text, size) => String(text).length * size * .56;
/** «Петля 60 от верха попадает на полку» — по строке на каждую ошибочную петлю. */
export const hingeIssues = (item, unit) => item.marks.flatMap((mark, index) => {
  if (!item.issues[index]) return [];
  const { from, offset } = hingeMeasure(mark, item.h);
  return `Петля ${sheetNumber(offset, unit)} от ${from === "top" ? "верха" : "низа"} ${item.issues[index]}`;
});
const captionLines = item => [...(item.texture ? [`${item.code} · ${item.qty} шт.`, item.name, item.texture] : [`${item.code} · ${item.qty} шт.`, item.name, item.modules.length > 4 ? `${item.modules.slice(0, 4).join(", ")}…` : item.modules.join(", ")])];

function box(item, scale, unit) {
  const w = item.w / scale, h = item.h / scale, left = item.side === "left" ? hingeLevels(item).depth : 0, right = item.side === "right" ? hingeLevels(item).depth : 0;
  // Высота стоит со стороны без петель.
  const before = item.side === "right" ? DIM + 2 : left + 2, after = item.side === "right" ? right + 2 : DIM + 2;
  const caption = Math.max(...captionLines(item).map((line, index) => textWidth(line, index ? 2.6 : TEXT)));
  const issues = hingeIssues(item, unit), inner = before + w + after, width = Math.max(inner, caption + 2, ...issues.map(line => textWidth(line, 2.6) + 2));
  return { item, w, h, x0: before + (width - inner) / 2, width, height: h + 22 + issues.length * 3.6 };
}

/** Раскладка: высокие фасады сначала, низкие встают друг под другом. */
function pack(items, scale, unit, area) {
  const boxes = items.map(item => box(item, scale, unit)).sort((a, b) => Number(a.item.plank) - Number(b.item.plank) || b.height - a.height);
  if (boxes.some(b => b.width > area.w || b.height > area.h)) return null;
  const pages = [];
  let page = null, shelf = null, column = null;
  for (const b of boxes) {
    if (column && b.width <= column.width + 4 && column.used + GAP / 2 + b.height <= shelf.height && column.x + b.width <= area.w) {
      page.push({ ...b, x: column.x, y: shelf.y + column.used + GAP / 2 });
      column.used += GAP / 2 + b.height; column.width = Math.max(column.width, b.width);
      continue;
    }
    let x = column ? column.x + column.width + GAP : 0;
    if (!shelf || x + b.width > area.w || b.height > shelf.height) {
      const y = shelf ? shelf.y + shelf.height + GAP : 0;
      if (!page || y + b.height > area.h) { pages.push(page = []); shelf = { y: 0, height: b.height }; }
      else shelf = { y, height: b.height };
      x = 0;
    }
    page.push({ ...b, x, y: shelf.y });
    column = { x, width: b.width, used: b.height };
  }
  return pages;
}

export function layoutItems(items, unit, area = AREA) {
  let best = null;
  for (const scale of SCALES) {
    const pages = pack(items, scale, unit, area);
    if (!pages) continue;
    if (pages.length === 1) return best && scale > 25 ? best : { scale, pages };
    if (scale <= 20 && (!best || pages.length < best.pages.length)) best = { scale, pages };
    if (scale >= 25 && best) return best;
  }
  return best ?? { scale: 0, pages: [] };
}

export const line = (x1, y1, x2, y2, { width = .2, color = "#111" } = {}) => `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="${color}" stroke-width="${width}"/>`;
export const text = (x, y, value, { size = TEXT, anchor = "middle", weight = 400, fill = "#111", turn = false } = {}) =>
  `<text x="${f(x)}" y="${f(y)}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" fill="${fill}"${turn ? ` transform="rotate(-90 ${f(x)} ${f(y)})"` : ""}>${escapeHtml(value)}</text>`;
const tick = (x, y) => line(x - .9, y + .9, x + .9, y - .9, { width: .35 });

function dimV(x, y1, y2, value, fromX) {
  return line(fromX, y1, x - Math.sign(fromX - x) * 1.2, y1) + line(fromX, y2, x - Math.sign(fromX - x) * 1.2, y2) + line(x, y1, x, y2) + tick(x, y1) + tick(x, y2)
    // Короткий размер не помещается вдоль линии и пишется рядом с ней.
    + (textWidth(value, TEXT) + .6 > y2 - y1 ? text(x + Math.sign(x - fromX) * 1.2, (y1 + y2) / 2 + 1.2, value, { anchor: x > fromX ? "start" : "end" }) : text(x - 1, (y1 + y2) / 2, value, { turn: true }));
}

export function drawItem({ item, w, h, x0, x, y }, scale, options) {
  const area = options.area ?? AREA, left = area.x + x + x0, top = area.y + y + 1, right = left + w, bottom = top + h, out = [];
  const n = value => sheetNumber(value, options.unit), toRight = item.side === "right";
  out.push(`<rect data-sheet-front="${item.code}" x="${f(left)}" y="${f(top)}" width="${f(w)}" height="${f(h)}" fill="#fff" stroke="#111" stroke-width=".35"/>`);
  const edge = toRight ? right : left, cup = Math.min(options.cup / scale, w / 2), cx = toRight ? right - cup : left + cup;
  for (const { mark, from, offset, level } of hingeLevels(item).measures) {
    const cy = top + mark / scale, at = edge + (toRight ? 1 : -1) * level * DIM;
    out.push(`<circle data-sheet-hinge="${item.side}" cx="${f(cx)}" cy="${f(cy)}" r="${f(Math.max(.9, 17.5 / scale))}" fill="none" stroke="${item.bad[item.marks.indexOf(mark)] ? "#c0392b" : "#111"}" stroke-width=".3"/>`);
    out.push(dimV(at, from === "top" ? top : cy, from === "top" ? cy : bottom, n(offset), edge));
  }
  out.push(dimV(toRight ? left - DIM : right + DIM, top, bottom, n(item.h), toRight ? left : right));
  const dimY = bottom + 5.5;
  out.push(line(left, bottom, left, dimY + 1.2), line(right, bottom, right, dimY + 1.2), line(left, dimY, right, dimY), tick(left, dimY), tick(right, dimY));
  const label = n(item.w), fits = textWidth(label, TEXT) < w - 1;
  out.push(fits ? text((left + right) / 2, dimY - 1, label) : text(right + 1.8, dimY + 1.2, label, { anchor: "start" }));
  captionLines(item).forEach((value, index) => out.push(text((left + right) / 2, dimY + 5 + index * 3.6 + (index ? .4 : 0), value, index ? { size: 2.6, fill: "#555" } : { weight: 700, size: TEXT })));
  hingeIssues(item, options.unit).forEach((value, index) => out.push(text((left + right) / 2, dimY + 5 + (captionLines(item).length + index) * 3.6 + .4, value, { size: 2.6, weight: 700, fill: RED })));
  if (options.grain && item.grain && (!item.plank || options.plankGrain) && w > 8 && h > 10) {
    const mx = (left + right) / 2, my = top + h / 2, along = item.grain === "x";
    for (let i = -1.5; i <= 1.5; i += 1) out.push(along ? line(mx - 2.4, my + i * 1.3, mx + 2.4, my + i * 1.3, { width: .3, color: BLUE }) : line(mx + i * 1.3, my - 2.4, mx + i * 1.3, my + 2.4, { width: .3, color: BLUE }));
    if (w > 21 && h > 16) out.push(text(mx, my + 5.4, item.plank ? "текстура" : along ? "текстура по ширине" : "текстура по высоте", { size: 2, fill: BLUE }));
  }
  return out.join("");
}

/** Общий вид с номерами, чтобы найти фасад на изделии. */
export function scheme(group, items, x, y0, w, h) {
  // Планки стоят снаружи корпусов, поэтому под них и их номера остаётся место.
  const { left, top: up, bottom: below, width: across, height: tall } = combinaExtent(group), side = across > group.width ? 7 : 0, head = up ? 3 : 0, foot = below ? 3 : 0;
  const k = Math.min((w - 2 * side) / across, (h - head - foot) / tall), y = y0 + head + up * k;
  const dx = x + (w - across * k) / 2 + left * k, out = [];
  out.push(`<rect x="${f(dx)}" y="${f(y)}" width="${f(group.width * k)}" height="${f(group.height * k)}" fill="#f3f3f0" stroke="#999" stroke-width=".2"/>`);
  for (const item of items) for (const front of item.fronts) {
    const fw = front.w * k, fh = front.h * k, size = Math.min(3, fw * .4, fh * .75);
    out.push(`<rect x="${f(dx + front.x * k)}" y="${f(y + front.y * k)}" width="${f(fw)}" height="${f(fh)}" fill="#fff" stroke="#111" stroke-width=".25"/>`);
    out.push(text(dx + (front.x + front.w / 2) * k, y + (front.y + front.h / 2) * k + size * .35, item.code, { size: f(size), weight: 700 }));
  }
  for (const item of items) for (const { kind, ...at } of item.places) {
    const px = dx + at.x * k, py = y + at.y * k, pw = at.w * k, ph = at.h * k, inside = kind.startsWith("board") || kind === "riser" || kind === "module" || (kind === "bottom" && at.y < group.height - .05);
    out.push(`<rect x="${f(px)}" y="${f(py)}" width="${f(pw)}" height="${f(ph)}" fill="#c9cdc9" stroke="#111" stroke-width=".2"/>`);
    const [tx, ty, anchor] = kind === "left" ? [px - 1, py + ph / 2, "end"] : kind === "right" ? [px + pw + 1, py + ph / 2, "start"] : kind === "top" ? [px + pw / 2, py - 1.7, "middle"] : kind === "bottom" && at.y >= group.height - .05 ? [px + pw / 2, py + ph + 1.7, "middle"] : [px + pw / 2, py + ph / 2, "middle"];
    if (inside) out.push(`<rect x="${f(tx - 2.2)}" y="${f(ty - 1.3)}" width="4.4" height="2.6" fill="#fff"/>`);
    out.push(text(tx, ty + .85, item.code, { size: 2.4, weight: 700, anchor }));
  }
  return out.join("");
}

export const cutText = (value, limit) => value.length > limit ? `${value.slice(0, limit - 1)}…` : value;

/** Страницы листа. Каждый материал идёт на своих страницах. */
export function buildFrontsSheet(group, project, slideSettings, options = {}) {
  const plan = planCombinaFronts(group, project.materialThickness_mm);
  if (!plan) return { pages: [], items: [] };
  const saved = { ...plan.settings.sheet, ...options }, sheet = sanitizeFrontSheet(saved), unit = sheet.unit ?? "cm", grain = sheet.grain !== false;
  const parts = combinaFrontParts(group, project, slideSettings), items = frontSheetItems(parts, sheet.skip, group.cover?.grain), off = new Set(sheet.skip);
  const hingeRows = summarizeHinges(new Map(parts.filter(part => part.hinge && !off.has(part.id)).map(part => [part.id, part.hinge])));
  const sheets = [...new Set(items.filter(item => item.qty).map(item => item.material))].flatMap(material => {
    const own = items.filter(item => item.qty && item.material === material), { scale, pages } = layoutItems(own, unit);
    return pages.map(placed => ({ material, scale, placed, own }));
  });
  const title = sheet.title ?? group.name, projectName = String(project.projectName || "").trim();
  const pages = sheets.map(({ material, scale, placed, own }, index) => {
    const out = [`<rect x="${M}" y="${M}" width="${W - 2 * M}" height="${H - 2 * M}" fill="none" stroke="#111" stroke-width=".5"/>`, line(M, M + HEAD, W - M, M + HEAD)];
    out.push(scheme(group, items, M + 4, M + 4, 92, HEAD - 8));
    out.push(text(210, M + 13, cutText(title, 40), { size: 8, weight: 700 }));
    if (projectName && projectName !== title) out.push(text(210, M + 21, cutText(projectName, 60), { size: 4.6 }));
    out.push(`<rect x="112" y="${M + 25}" width="196" height="${sheet.note ? 18 : 11}" fill="none" stroke="#111" stroke-width=".3"/>`, text(210, M + 32.5, cutText(material, 60), { size: 5.4, weight: 700 }));
    if (sheet.note) out.push(text(210, M + 39.5, cutText(sheet.note, 90), { size: 4 }));
    const doors = own.some(item => item.marks.length);
    if (doors) out.push(text(210, M + 49, "Вид с лица. Чашки Ø35 сверлят с обратной стороны, " + `центр ${sheetNumber(plan.settings.cup_mm, unit)} ${unit === "mm" ? "мм" : "см"} от края.`, { size: 3.2 }),
      text(210, M + 54, hingeRows.map(row => `${row.name}: ${row.qty} шт.`).join("; "), { size: Math.min(3.2, 196 / (hingeRows.map(row => `${row.name}: ${row.qty} шт.`).join("; ").length * .56)) }));
    const wrong = own.filter(item => item.issues.some(Boolean)).map(item => item.code);
    if (wrong.length) out.push(text(W - M - 4, M + HEAD - 4, cutText(`Не сверлить, проверьте петли: ${wrong.join(", ")}`, 60), { anchor: "end", size: 3.8, weight: 700, fill: RED }));
    const info = [...(sheet.contact ? sheet.contact.split(/\r?\n/).slice(0, 4).map(value => cutText(value, 46)) : []), `Размеры в ${unit === "mm" ? "миллиметрах" : "сантиметрах"}`, `Масштаб 1:${scale}`, `Лист ${index + 1} из ${sheets.length}`];
    info.forEach((value, row) => out.push(text(W - M - 4, M + 8 + row * 5.6, value, { anchor: "end", size: 3.6 })));
    placed.forEach(entry => out.push(drawItem(entry, scale, { unit, grain, cup: plan.settings.cup_mm })));
    out.push(text(M + 4, H - M - 2.5, "Размеры готовых деталей, кромка не вычтена.", { anchor: "start", size: 2.8, fill: "#555" }));
    return `<svg class="fronts-sheet" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Лист фасадов ${index + 1}" font-family="Arial, sans-serif" stroke-linecap="round"><rect width="${W}" height="${H}" fill="#fff"/><g stroke="none" fill="none">${out.join("")}</g></svg>`;
  });
  return { pages, items, hingeRows };
}

export function renderFrontsSheetHtml(pages, title = "Лист фасадов") {
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>@page{size:A3 landscape;margin:0}*{box-sizing:border-box}html,body{margin:0}section{width:420mm;height:296.5mm;overflow:hidden;break-after:page}section:last-child{break-after:auto}svg{display:block;width:100%;height:100%}</style></head><body>${pages.map(page => `<section>${page}</section>`).join("")}</body></html>`;
}
