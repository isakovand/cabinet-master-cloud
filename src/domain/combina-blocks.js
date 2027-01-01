// Правка изделия блоками: раскладка → корпуса и проёмы комбины. Пока раскладка
// сводится к колонкам, она и хранится колонками, без координат блоков.
import { BASE_SIDE_EXTENSION_MM, moduleInteriorHeight } from "./cabinet-base.js";
import { COMBINA_BASE_HEIGHTS, combinaBaseMode, combinaDepthAlign, sanitizeCombinaMeta } from "./combina.js";
import { blocksOverlap, isFloorBlock, layoutColumns, layoutSections } from "./block-layout.js";
import { round1 } from "../utils.js";

export const COMBINA_BLOCKS_MAX = 100;
const SECTIONS_MAX = 24;
const baseOf = block => isFloorBlock(block) ? combinaBaseMode(block.base) : null;
const baseHeight = block => isFloorBlock(block) ? COMBINA_BASE_HEIGHTS[baseOf(block)] : 0;
const extensionOf = block => baseOf(block) === "pads" ? BASE_SIDE_EXTENSION_MM : 0;
export const blockBodyHeight = block => round1(block.h - baseHeight(block));
export const blockSlotHeight = (block, body) => round1(body + baseHeight(block));

export function blocksFromCombina(group) {
  return group.columns.flatMap(column => column.cells.map(cell => {
    const { module } = cell, y = round1(group.height - cell.y - cell.height);
    return { key: module.id, id: module.id, empty: module.empty === true, x: cell.x, y, w: cell.width, h: cell.height,
      depth: module.depth_mm, align: combinaDepthAlign(module), ...(module.board ? { board: module.board } : {}), base: isFloorBlock({ y }) ? combinaBaseMode(module.combina?.baseMode) : undefined };
  }));
}

export function validateBlocks(blocks, thickness = 17) {
  const min = 2 * (Number(thickness) || 17), errors = [];
  if (new Set(blocks.filter(b => b.board).map(b => b.board.id)).size !== blocks.filter(b => b.board).length) errors.push("Номера щитов повторяются.");
  if (!blocks.some(b => !b.empty)) errors.push("В изделии должен оставаться хотя бы один корпус.");
  if (blocks.length > COMBINA_BLOCKS_MAX) errors.push(`В изделии может быть не больше ${COMBINA_BLOCKS_MAX} блоков.`);
  const sections = layoutSections(blocks);
  if (sections.length > SECTIONS_MAX || sections.some(s => s.blocks.length > SECTIONS_MAX)) errors.push(`Слишком много блоков: не больше ${SECTIONS_MAX} в одной части изделия.`);
  if (blocks.some(b => ![b.x, b.y, b.w, b.h, b.depth].every(Number.isFinite) || b.depth <= 0 || b.w > 100000 || b.h > 100000)) errors.push("Проверьте размеры блоков.");
  else if (blocksOverlap(blocks)) errors.push("Блоки пересекаются.");
  // Выступ щита идёт мимо корпусов и других щитов; над проёмом он помещается.
  for (const { key, x, y, w, h, board } of blocks) {
    const left = board?.over_left_mm || 0, right = board?.over_right_mm || 0;
    if (!left && !right) continue;
    const hit = blocks.find(b => b.key !== key && (!b.empty || b.board) && b.y < y + h - 0.05 && b.y + b.h > y + 0.05 && b.x - (b.board?.over_left_mm || 0) < x + w + right - 0.05 && b.x + b.w + (b.board?.over_right_mm || 0) > x - left + 0.05);
    if (hit) errors.push(`Выступ щита упирается в ${hit.board ? "другой щит" : hit.id}.`);
  }
  for (const block of blocks) {
    const w = block.w, h = round1(blockBodyHeight(block) - extensionOf(block));
    if (block.empty ? w > 0 && h > 0 : w > min && h > min) continue;
    errors.push(`${block.board ? "Щит" : block.empty ? "Проём" : block.id}: ${w} × ${h} мм слишком мало, ${block.empty ? "размер должен быть больше нуля" : `нужно больше ${min} мм`}.`);
  }
  return errors;
}

/** Корпуса, проёмы и удалённые корпуса после правки. previous — корпуса группы. */
export function modulesFromBlocks(blocks, { group, makeModule, thickness }) {
  const errors = validateBlocks(blocks, thickness);
  if (errors.length) throw new Error(errors.join("\n"));
  // Планка живёт только в раскладке блоков: старая «Разбивка» её не умеет.
  const columns = blocks.some(b => b.board) ? null : layoutColumns(blocks), sections = columns ?? layoutSections(blocks);
  const source = group.modules[0].combina, previous = new Map(group.modules.map(m => [m.id, m]));
  // Доли колонок имеют смысл, только если сами колонки остались прежними.
  const keepShares = columns && !group.free && columns.length === group.columns.length
    && columns.every((c, i) => Math.abs(c.width - group.columns[i].width) < 0.05);
  const heights = sections.map(s => Math.max(...s.blocks.map(b => b.y + b.h)));
  const common = { id: group.id, name: group.name, defaultDepth_mm: group.defaultDepth, trim: source.trim, fronts: source.fronts, cover: source.cover,
    dimensionMode: columns ? source.dimensionMode : source.dimensionMode && "cabinet",
    differentHeights: source.differentHeights === true || heights.some(h => Math.abs(h - heights[0]) > 0.05) };
  const modules = [], voids = [], used = new Set();
  sections.forEach((section, column) => {
    const ordered = [...section.blocks].sort((a, b) => (b.y + b.h) - (a.y + a.h) || a.x - b.x);
    const mode = baseOf(ordered.filter(b => isFloorBlock(b) && !b.board).sort((a, b) => a.x - b.x)[0] ?? {}) ?? "legacy";
    ordered.forEach((block, row) => {
      const former = previous.get(block.id), baseMode = baseOf(block) ?? mode, base_mm = baseHeight(block), extension_mm = extensionOf(block);
      const size = { width_mm: round1(block.w), height_mm: blockBodyHeight(block), depth_mm: round1(block.depth) };
      const combina = sanitizeCombinaMeta({ ...common, column, row, baseMode, base_mm, extension_mm, depthAlign: block.empty && !block.board ? undefined : block.align,
        ...(keepShares ? { widthLocked: group.columns[column].widthLocked, widthShare: group.columns[column].widthShare } : {}),
        ...(columns ? {} : { block: { x_mm: block.x, y_mm: block.y } }) });
      if (block.empty) { voids.push({ id: `void:${group.id}:${column}:${row}`, empty: true, ...size, ...(block.board ? { board: block.board } : {}), combina }); return; }
      const module = former ? structuredClone(former) : makeModule(block, modules);
      Object.assign(module, size, { qty: 1, bottomModule: base_mm === 100 || (baseMode === "legacy" && former?.bottomModule === true),
        openBottomRearRail: extension_mm > 0, combina });
      if (former && Math.abs(moduleInteriorHeight(former, thickness) - moduleInteriorHeight(module, thickness)) > 0.05) {
        module.shelfGaps_mm = [];
        module.shelfGapLocks = [];
      }
      modules.push(module);
      used.add(module.id);
    });
  });
  return { modules, voids, removed: group.modules.filter(m => !used.has(m.id)) };
}
