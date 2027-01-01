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
  const main = [...chosen].sort((a, b) => Number(!!a.empty) - Number(!!b.empty) || Number(!!a.board) - Number(!!b.board) || a.x - b.x || top(b) - top(a))[0];
  const merged = { ...main, ...rect, base: floorBase(chosen), board: undefined };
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
    made.push({ ...source, ...place, board: undefined, base: isFloorBlock(place) ? base : undefined });
    at = round1(at + size);
  }
  return { blocks: [...blocks.filter(b => !keys.has(b.key)), ...made], keys: made.map(b => b.key) };
}

/** Планка не меняет толщину: стык, упёршийся в неё, сдвигает её целиком. */
const isRigid = (block, axis) => !!block.board && (block.board.dir === "v") === (axis === "x");

/** Сдвигает края блоков вместе со всеми, кто к ним примыкает. seeds: [[блок, "start" | "end"]]. */
function moveEdges(blocks, seeds, axis, delta) {
  const across = axis === "x", start = b => across ? b.x : b.y, end = b => across ? right(b) : top(b), touch = across ? crossY : crossX;
  const moved = { start: new Set(), end: new Set() }, queue = [...seeds], fixed = seeds.length === 1 ? seeds[0][0] : null;
  while (queue.length) {
    const [block, side] = queue.pop(), other = side === "end" ? "start" : "end";
    if (moved[side].has(block)) continue;
    moved[side].add(block);
    const line = side === "end" ? end(block) : start(block);
    for (const b of blocks) if (b !== block && touch(b, block) && same(side === "end" ? start(b) : end(b), line)) queue.push([b, other]);
    // Толщину самой выбранной планки меняют намеренно.
    if (block !== fixed && isRigid(block, axis)) queue.push([block, other]);
  }
  // Внешний край изделия стоит: undefined, если планка упёрлась в него, null, если нет места.
  const outer = across ? layoutWidth(blocks) : 0, seeded = new Set(seeds.map(([b]) => b));
  if (blocks.some(b => !seeded.has(b) && ((moved.start.has(b) && same(start(b), 0)) || (across && moved.end.has(b) && same(end(b), outer))))) return undefined;
  const next = blocks.map(b => {
    const from = moved.start.has(b) ? delta : 0, size = (moved.end.has(b) ? delta : 0) - from;
    if (!from && !size) return b;
    return across ? { ...b, x: round1(b.x + from), w: round1(b.w + size) } : { ...b, y: round1(b.y + from), h: round1(b.h + size) };
  });
  return next.some(b => !(b.w > 0 && b.h > 0)) || blocksOverlap(next) ? null : next;
}

/**
 * Меняет ширину ("x") или высоту ("y") блока, сдвигая его стык: соседи по этому
 * стыку отдают или получают разницу, остальные уровни стоят на месте.
 */
export function resizeBlock(blocks, key, axis, size) {
  const across = axis === "x", block = blocks.find(b => b.key === key);
  if (!block) return null;
  const delta = round1(size - (across ? block.w : block.h));
  if (!delta) return blocks;
  const touch = across ? crossY : crossX, start = b => across ? b.x : b.y, end = b => across ? right(b) : top(b);
  const after = blocks.some(b => b !== block && same(start(b), end(block)) && touch(b, block));
  const before = blocks.some(b => b !== block && same(end(b), start(block)) && touch(b, block));
  if (after) {
    const next = moveEdges(blocks, [[block, "end"]], axis, delta);
    if (next !== undefined || !before) return next ?? null;
  }
  if (before) return moveEdges(blocks, [[block, "start"]], axis, -delta) ?? null;
  // Соседа нет: по ширине меняется всё изделие, по высоте только сам блок.
  return across ? resizeLayoutWidth(blocks, round1(layoutWidth(blocks) + delta)) : blocks.map(b => b === block ? { ...b, h: round1(b.h + delta) } : b);
}

/** Общая ширина: стыки сдвигаются пропорционально, толщина вертикальных планок не меняется. */
export function resizeLayoutWidth(blocks, width) {
  const total = layoutWidth(blocks), rigid = [];
  for (const b of blocks.filter(b => isRigid(b, "x")).sort((a, b) => a.x - b.x)) {
    const last = rigid.at(-1);
    if (last && b.x < last[1] + EPS) last[1] = Math.max(last[1], right(b)); else rigid.push([b.x, right(b)]);
  }
  const rigidTo = x => rigid.reduce((sum, [from, to]) => sum + Math.max(0, Math.min(x, to) - from), 0);
  const scale = (width - rigidTo(total)) / (total - rigidTo(total));
  if (!(width > 0 && total > 0 && scale > 0)) return null;
  const at = x => same(x, total) ? round1(width) : round1((x - rigidTo(x)) * scale + rigidTo(x));
  return blocks.map(b => ({ ...b, x: at(b.x), w: isRigid(b, "x") ? b.w : round1(at(right(b)) - at(b.x)) }));
}

/** Общая высота: разницу берут верхние блоки, нижние не двигаются. */
export function resizeLayoutHeight(blocks, height) {
  const roof = blocks.filter(b => !blocksAbove(blocks, b).length), delta = round1(height - layoutHeight(blocks));
  if (!delta) return blocks;
  if (!roof.some(b => isRigid(b, "y"))) {
    const next = blocks.map(b => roof.includes(b) ? { ...b, h: round1(b.h + delta) } : b);
    return next.some(b => !(b.h > 0)) || blocksOverlap(next) ? null : next;
  }
  // Верхняя планка едет вместе с краем, растут корпуса под ней.
  return moveEdges(blocks, roof.flatMap(b => isRigid(b, "y") ? [[b, "end"], [b, "start"]] : [[b, "end"]]), "y", delta) ?? null;
}

export const BOARD_SIDES = Object.freeze(["top", "bottom", "left", "right"]);

/**
 * Ставит планку вдоль стороны выбранных блоков на всю её длину. Общий размер не
 * меняется: толщину отдают сами выбранные блоки.
 */
export function addBoard(blocks, keys, side, board) {
  const rect = selectionRect(blocks, keys), t = round1(board.thickness);
  if (!rect || !BOARD_SIDES.includes(side) || !(t > 0)) return null;
  const flat = side === "top" || side === "bottom", near = side === "bottom" || side === "left";
  // Под нижними корпусами стоят ножки, планке там не на чем лежать.
  if (side === "bottom" && isFloorBlock(rect)) return null;
  const place = flat ? { x: rect.x, y: near ? rect.y : round1(rect.y + rect.h - t), w: rect.w, h: t }
    : { x: near ? rect.x : round1(rect.x + rect.w - t), y: rect.y, w: t, h: rect.h };
  const atSide = b => side === "top" ? same(top(b), top(rect)) : side === "bottom" ? same(b.y, rect.y) : side === "left" ? same(b.x, rect.x) : same(right(b), right(rect));
  const next = blocks.map(b => !keys.has(b.key) || !atSide(b) ? b
    : flat ? { ...b, y: near ? round1(b.y + t) : b.y, h: round1(b.h - t) } : { ...b, x: near ? round1(b.x + t) : b.x, w: round1(b.w - t) });
  if (next.some(b => !(b.w > 0 && b.h > 0)) || next.some((b, i) => b !== blocks[i] && b.board)) return null;
  return [...next, { key: board.key, id: board.key, empty: true, ...place, depth: board.depth, align: board.align, base: isFloorBlock(place) ? "body" : undefined,
    board: { id: board.id, dir: flat ? "h" : "v", material: board.material, ...(board.flush ? { flush: true } : {}), ...(board.color ? { color: board.color } : {}),
      ...(flat && board.over_left_mm > 0 ? { over_left_mm: board.over_left_mm } : {}), ...(flat && board.over_right_mm > 0 ? { over_right_mm: board.over_right_mm } : {}) } }];
}

/** Убирает планку: место возвращается корпусам с одной из её сторон. */
export function removeBoard(blocks, key) {
  const board = blocks.find(b => b.key === key && b.board);
  if (!board) return null;
  const rest = blocks.filter(b => b !== board), flat = board.board.dir === "h";
  const sides = flat ? [[b => same(b.y, top(board)) && crossX(b, board), b => ({ ...b, y: board.y, h: round1(b.h + board.h) })], [b => same(top(b), board.y) && crossX(b, board), b => ({ ...b, h: round1(b.h + board.h) })]]
    : [[b => same(b.x, right(board)) && crossY(b, board), b => ({ ...b, x: board.x, w: round1(b.w + board.w) })], [b => same(right(b), board.x) && crossY(b, board), b => ({ ...b, w: round1(b.w + board.w) })]];
  const area = list => list.reduce((sum, b) => sum + b.w * b.h, 0), wanted = area(blocks);
  for (const [touches, grow] of sides) {
    if (rest.some(b => touches(b) && b.board)) continue;
    const next = rest.map(b => touches(b) ? grow(b) : b);
    if (!blocksOverlap(next) && Math.abs(area(next) - wanted) < 1) return next;
  }
  return null;
}
