import { round1 } from "../utils.js";

export const BACK_KERF = 3;
export const BACK_TRIM = 10;

export function backSheet(raw) {
  const side = (n, fallback) => Number.isFinite(n) && round1(n) > 2 * BACK_TRIM ? round1(n) : fallback;
  return { length: side(raw?.length, 2440), width: side(raw?.width, 1220) };
}

// All coordinates refer to the trimmed stock. Each split is a through-cut on
// one rectangular blank. The blade goes on the waste side, never inside a part.
function split(blank, axis, size, sheet) {
  if (blank[axis] === size) return blank;
  const offset = axis === "w" ? "x" : "y";
  const rest = round1(blank[axis] - size - BACK_KERF);
  const kept = { ...blank, [axis]: size };
  const offcut = rest > 0 ? { ...blank, [axis]: rest,
    [offset]: round1(blank[offset] + size + BACK_KERF) } : null;
  sheet.steps.push({ blank, axis, size, kept, offcut });
  if (offcut) sheet.free.push(offcut);
  return kept;
}

const area = r => r.w * r.h;
const fits = (r, w, h) => w <= r.w && h <= r.h;
const better = (a, b) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
};

// Compare short-side fit, area fit and repeated sizes, with both first cuts.
// Prefer fewer sheets, then fewer passes, then a large reusable offcut.
function pack(parts, stock, mode, direction) {
  const sheets = [];
  for (const part of parts) {
    let choice;
    const consider = (sheet, blank, index, w, h) => {
      if (!fits(blank, w, h)) return;
      const dx = round1(blank.w - w), dy = round1(blank.h - h);
      const waste = area(blank) - w * h;
      const count = Math.floor((blank.w + BACK_KERF) / (w + BACK_KERF))
        * Math.floor((blank.h + BACK_KERF) / (h + BACK_KERF));
      const score = [Number(dx > 0) + Number(dy > 0),
        mode === 0 ? Math.min(dx, dy) : mode === 1 ? waste : -Math.min(count, part.frequency),
        waste, direction === 0 ? dx : dy];
      if (!choice || better(score, choice.score)) choice = { sheet, blank, index, w, h, score };
    };
    const visit = sheet => sheet.free.forEach((blank, index) => {
      consider(sheet, blank, index, part.w, part.h);
      if (part.w !== part.h) consider(sheet, blank, index, part.h, part.w);
    });
    for (const sheet of sheets) visit(sheet);
    if (!choice) {
      const sheet = { free: [stock], steps: [], pieces: [] };
      sheets.push(sheet);
      visit(sheet);
    }
    const { sheet, index, blank, w, h } = choice;
    sheet.free.splice(index, 1);
    const vertical = direction === 0 || (direction === 2 &&
      (blank.w - w - BACK_KERF) * blank.h >= (blank.h - h - BACK_KERF) * blank.w);
    const first = vertical ? split(blank, "w", w, sheet) : split(blank, "h", h, sheet);
    const piece = vertical ? split(first, "h", h, sheet) : split(first, "w", w, sheet);
    sheet.pieces.push({ ...piece, id: part.id, group: part.group, moduleId: part.moduleId });
  }
  const score = [sheets.length, sheets.reduce((n, sheet) => n + sheet.steps.length, 0),
    -sheets.reduce((total, sheet) => total + sheet.free.reduce((a, r) => a + area(r) ** 2, 0), 0)];
  return { sheets, score };
}

export function planBackCut(rows, settings) {
  const sheet = backSheet(settings);
  const stock = { x: 0, y: 0, w: round1(sheet.length - 2 * BACK_TRIM), h: round1(sheet.width - 2 * BACK_TRIM) };
  const groups = new Map(), rejected = [], parts = [];
  for (const row of rows) {
    const w = round1(row.width_mm), h = round1(row.height_mm);
    if (!(w > 0 && h > 0) || !(fits(stock, w, h) || fits(stock, h, w))) {
      rejected.push(row);
      continue;
    }
    const key = Math.min(w, h) + "x" + Math.max(w, h);
    if (!groups.has(key)) groups.set(key, { number: groups.size + 1, w, h, qty: 0, modules: [] });
    const group = groups.get(key);
    group.qty += row.qty;
    group.modules.push({ id: row.moduleId, qty: row.qty });
    for (let i = 0; i < row.qty; i++) {
      parts.push({ w, h, moduleId: row.moduleId, id: parts.length + 1, group: group.number });
    }
  }
  const sizes = [...groups.values()];
  for (const part of parts) part.frequency = sizes[part.group - 1].qty;
  let best;
  const orders = [area, r => Math.max(r.w, r.h), r => r.frequency, r => Math.min(r.w, r.h),
    r => r.w, r => r.h];
  const seen = new Set();
  for (const rank of orders) {
    const ordered = [...parts].sort((a, b) => rank(b) - rank(a) || area(b) - area(a) || a.group - b.group);
    const key = ordered.map(p => p.id).join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    for (const mode of [0, 1, 2]) for (const direction of [0, 1, 2]) {
      const result = pack(ordered, stock, mode, direction);
      if (!best || better(result.score, best.score)) best = result;
    }
  }
  const utilization = parts.length ? round1(100 * parts.reduce((a, p) => a + area(p), 0)
    / (best.sheets.length * sheet.length * sheet.width)) : 0;
  return { sheet, stock, sizes, rejected, sheets: best.sheets, count: parts.length, utilization };
}
