// Раскладка изделия прямоугольными блоками. Координаты в мм, x слева направо,
// y от пола вверх, вместе с основанием: { key, x, y, w, h }. Блоки касаются
// друг друга, но не пересекаются; границы соседних уровней не обязаны совпадать.
import { round1 } from "../utils.js";

const EPS = 0.05;
const right = b => round1(b.x + b.w);
const top = b => round1(b.y + b.h);
const same = (a, b) => Math.abs(a - b) < EPS;
const crosses = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1) > EPS;
const crossX = (a, b) => crosses(a.x, right(a), b.x, right(b));
const crossY = (a, b) => crosses(a.y, top(a), b.y, top(b));

export const isFloorBlock = block => Math.abs(block.y) < EPS;
export const blocksAbove = (blocks, block) => blocks.filter(b => b !== block && same(b.y, top(block)) && crossX(b, block));
export const layoutWidth = blocks => Math.max(0, ...blocks.map(right));
export const layoutHeight = blocks => Math.max(0, ...blocks.map(top));
export function blocksOverlap(blocks) {
  return blocks.some((a, i) => blocks.slice(i + 1).some(b => crossX(a, b) && crossY(a, b)));
}

/** Части изделия между вертикалями, которые не пересекает ни один блок. */
export function layoutSections(blocks) {
  const sections = [];
  for (const block of [...blocks].sort((a, b) => a.x - b.x || b.y - a.y)) {
    const last = sections.at(-1);
    if (last && block.x < last.x + last.width - EPS) {
      last.blocks.push(block);
      last.width = round1(Math.max(last.x + last.width, right(block)) - last.x);
    } else sections.push({ x: block.x, width: block.w, blocks: [block] });
  }
  return sections;
}

/** Верхний контур: соседние участки одной высоты считаются одним. */
export function layoutSkyline(blocks) {
  const edges = [...new Set(blocks.flatMap(b => [b.x, right(b)]))].sort((a, b) => a - b), line = [];
  for (let i = 0; i < edges.length - 1; i += 1) {
    const x = edges[i], end = edges[i + 1];
    if (end - x < EPS) continue;
    const over = blocks.filter(b => crosses(b.x, right(b), x, end));
    const height = Math.max(0, ...over.map(top)), roof = over.filter(b => same(top(b), height)), last = line.at(-1);
    if (last && same(last.height, height)) {
      last.width = round1(end - last.x);
      roof.forEach(b => { if (!last.blocks.includes(b)) last.blocks.push(b); });
    } else line.push({ x, width: round1(end - x), height, blocks: roof });
  }
  return line;
}

/** Обычные колонки во всю высоту, если раскладка к ним сводится; иначе null. */
export function layoutColumns(blocks) {
  const columns = layoutSections(blocks);
  for (const column of columns) {
    column.blocks.sort((a, b) => b.y - a.y); // сверху вниз
    let at = 0;
    for (const block of [...column.blocks].reverse()) {
      if (!same(block.x, column.x) || !same(block.w, column.width) || !same(block.y, at)) return null;
      at = top(block);
    }
  }
  return columns;
}

/** Общий прямоугольник выбранных блоков или null, если они его не заполняют. */
export function selectionRect(blocks, keys) {
  const chosen = blocks.filter(b => keys.has(b.key));
  if (!chosen.length) return null;
  const x = Math.min(...chosen.map(b => b.x)), y = Math.min(...chosen.map(b => b.y));
  const w = round1(Math.max(...chosen.map(right)) - x), h = round1(Math.max(...chosen.map(top)) - y);
  const area = chosen.reduce((sum, b) => sum + b.w * b.h, 0);
  return Math.abs(area - w * h) <= EPS * (w + h) ? { x, y, w, h } : null;
}

const floorBase = chosen => chosen.filter(isFloorBlock).sort((a, b) => a.x - b.x)[0]?.base;

/** Один блок на месте выбранных. Настройки остаются от левого верхнего корпуса. */
export function mergeBlocks(blocks, keys) {
  const rect = selectionRect(blocks, keys), chosen = blocks.filter(b => keys.has(b.key));
  if (!rect || chosen.length < 2) return null;
  const main = [...chosen].sort((a, b) => Number(!!a.empty) - Number(!!b.empty) || a.x - b.x || top(b) - top(a))[0];
  const merged = { ...main, ...rect, base: floorBase(chosen) };
  return { blocks: [...blocks.filter(b => !keys.has(b.key)), merged], key: merged.key };
}

/**
 * Делит общий прямоугольник выбранных блоков заново: axis "x" по ширине слева
 * направо, "y" по высоте снизу вверх. Выбранные корпуса занимают новые места по
 * порядку, недостающие создаёт newBlock().
 */
export function splitBlocks(blocks, keys, axis, sizes, newBlock) {
  const rect = selectionRect(blocks, keys), chosen = blocks.filter(b => keys.has(b.key));
  const total = axis === "x" ? rect?.w : rect?.h;
  if (!rect || !sizes.length || sizes.some(s => !(s > 0)) || !same(sizes.reduce((sum, s) => sum + s, 0), total)) return null;
  const order = (a, b) => axis === "x" ? a.x - b.x || b.y - a.y : a.y - b.y || a.x - b.x;
  const cabinets = chosen.filter(b => !b.empty).sort(order), empty = !cabinets.length;
  const sources = empty ? [...chosen].sort(order) : cabinets, base = floorBase(chosen);
  const made = [];
  let at = axis === "x" ? rect.x : rect.y;
  for (const [i, size] of sizes.entries()) {
    const place = axis === "x" ? { x: at, y: rect.y, w: round1(size), h: rect.h } : { x: rect.x, y: at, w: rect.w, h: round1(size) };
    const source = sources[i] ?? { ...newBlock(made), depth: sources[0].depth, align: sources[0].align, empty };
    made.push({ ...source, ...place, base: isFloorBlock(place) ? base : undefined });
    at = round1(at + size);
  }
  return { blocks: [...blocks.filter(b => !keys.has(b.key)), ...made], keys: made.map(b => b.key) };
}

/**
 * Меняет ширину ("x") или высоту ("y") блока, сдвигая его стык: соседи по этому
 * стыку отдают или получают разницу, остальные уровни стоят на месте.
 */
export function resizeBlock(blocks, key, axis, size) {
  const across = axis === "x", block = blocks.find(b => b.key === key);
  if (!block) return null;
  const start = b => across ? b.x : b.y, end = b => across ? right(b) : top(b), touch = across ? crossY : crossX;
  const delta = round1(size - (across ? block.w : block.h));
  if (!delta) return blocks;
  const after = blocks.filter(b => same(start(b), end(block)) && touch(b, block));
  const useEnd = after.length > 0, line = useEnd ? end(block) : start(block);
  if (!useEnd && !blocks.some(b => same(end(b), line) && touch(b, block))) {
    // Соседа нет: по ширине меняется всё изделие, по высоте только сам блок.
    return across ? resizeLayoutWidth(blocks, round1(layoutWidth(blocks) + delta)) : blocks.map(b => b === block ? { ...b, h: round1(b.h + delta) } : b);
  }
  const before = new Set(), behind = new Set(), queue = [block];
  (useEnd ? before : behind).add(block);
  while (queue.length) {
    const item = queue.pop(), isBefore = before.has(item), target = isBefore ? behind : before;
    for (const other of blocks) {
      if (target.has(other) || other === item || !touch(other, item) || !same(isBefore ? start(other) : end(other), line)) continue;
      target.add(other); queue.push(other);
    }
  }
  const shift = useEnd ? delta : -delta;
  const next = blocks.map(b => before.has(b) ? across ? { ...b, w: round1(b.w + shift) } : { ...b, h: round1(b.h + shift) }
    : behind.has(b) ? across ? { ...b, x: round1(b.x + shift), w: round1(b.w - shift) } : { ...b, y: round1(b.y + shift), h: round1(b.h - shift) } : b);
  return next.some(b => !(b.w > 0 && b.h > 0)) || blocksOverlap(next) ? null : next;
}

/** Общая ширина: все стыки сдвигаются пропорционально. */
export function resizeLayoutWidth(blocks, width) {
  const total = layoutWidth(blocks);
  if (!(width > 0 && total > 0)) return null;
  const at = x => same(x, total) ? round1(width) : round1(x * width / total);
  return blocks.map(b => ({ ...b, x: at(b.x), w: round1(at(right(b)) - at(b.x)) }));
}

/** Общая высота: разницу берут верхние блоки, нижние не двигаются. */
export function resizeLayoutHeight(blocks, height) {
  const delta = round1(height - layoutHeight(blocks));
  const next = blocks.map(b => blocksAbove(blocks, b).length ? b : { ...b, h: round1(b.h + delta) });
  return next.some(b => !(b.h > 0)) || blocksOverlap(next) ? null : next;
}
