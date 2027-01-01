import { moduleThickness } from "./cabinet-base.js";
import { MODULE_TYPE_CABINET } from "../config.js";
import { clampNumber, nonNegativeInteger, round1 } from "../utils.js";

// Части модуля между вертикальными перегородками: сколько их, какой ширины и в
// какой из них стоят ящики.
export function sectionCount(module) {
  const partitions = module?.type === MODULE_TYPE_CABINET ? nonNegativeInteger(module.partitions_count, 0) : 0;
  return partitions ? partitions + 1 : 0;
}

/**
 * Заданные ширины частей в свету: [300, null] — левая 300 мм, правая получает
 * остаток. Хотя бы одна часть всегда без размера, поэтому при смене ширины
 * модуля сумма остаётся верной. Пустой список — все части одинаковые.
 */
export function copySectionWidths(module) {
  const count = sectionCount(module);
  if (!count || !Array.isArray(module.sectionWidths_mm)) return [];
  const widths = Array.from({ length: count }, (_, i) => {
    const value = Number(module.sectionWidths_mm[i]);
    return Number.isFinite(value) && value > 0 ? round1(value) : null;
  });
  if (!widths.includes(null)) widths[count - 1] = null;
  return widths.some((width) => width !== null) ? widths : [];
}

/** Ширина каждой части в свету; null, если заданные размеры не оставляют места остальным. */
export function clearWidths(module, materialThickness_mm) {
  const thickness = moduleThickness(module, materialThickness_mm);
  const fixed = copySectionWidths(module);
  if (!fixed.length) return null;
  const free = Number(module.width_mm) - (fixed.length + 1) * thickness - fixed.reduce((sum, width) => sum + (width ?? 0), 0);
  const share = free / fixed.filter((width) => width === null).length;
  return share > 0 ? fixed.map((width) => width ?? share) : [];
}

/** false — размер не помещается. Если заданы все части, освобождает последнюю из остальных. */
export function setSectionWidth(module, project, index, width) {
  const count = sectionCount(module);
  if (!(index >= 0 && index < count) || !(width > 0)) return false;
  const widths = Array.from({ length: count }, (_, i) => copySectionWidths(module)[i] ?? null);
  widths[index] = round1(width);
  if (!widths.includes(null)) widths[index === count - 1 ? count - 2 : count - 1] = null;
  if (!clearWidths({ ...module, sectionWidths_mm: widths }, Number(project.materialThickness_mm)).length) return false;
  module.sectionWidths_mm = widths;
  return true;
}

/**
 * Левые грани перегородок и частей в области рисунка (мм или пиксели).
 * materialThickness_mm — настоящая толщина: в пикселях плита бывает утолщена.
 */
export function partitionLayout(module, innerX, innerWidth, thickness, materialThickness_mm = thickness) {
  const partitions = Math.max(0, sectionCount(module) - 1);
  const space = innerWidth - partitions * thickness;
  const real = clearWidths(module, materialThickness_mm);
  if (real?.length) {
    const total = real.reduce((sum, width) => sum + width, 0);
    const widths = real.map((width) => width / total * space);
    const sections = [];
    widths.reduce((x, width) => { sections.push(x); return x + width + thickness; }, innerX);
    return { widths, sections, partitions: sections.slice(1).map((x) => x - thickness) };
  }
  const width = space / (partitions + 1);
  return {
    widths: Array.from({ length: partitions + 1 }, () => width),
    partitions: Array.from({ length: partitions }, (_, i) =>
      innerX + innerWidth * ((i + 1) / (partitions + 1)) - thickness * ((partitions - i) / (partitions + 1))),
    sections: Array.from({ length: partitions + 1 }, (_, i) => innerX + i * (width + thickness))
  };
}

/** Части слева направо: левая грань от края модуля и ширина в свету, мм. */
export function moduleSections(module, materialThickness_mm) {
  const count = sectionCount(module);
  if (!count) return [];
  const t = Math.max(0, clampNumber(moduleThickness(module, materialThickness_mm), 0));
  const { widths, sections } = partitionLayout(module, t, Number(module.width_mm) - 2 * t, t);
  return sections.map((x, index) => ({ index, x, width: round1(widths[index]) }));
}

/** Часть, в которой стоят ящики и их направляющие; null — не выбрана или модуль без перегородок. */
export function drawerSectionIndex(module) {
  const index = module?.drawerSection;
  return Number.isInteger(index) && index >= 0 && index < sectionCount(module) ? index : null;
}

/** Часть для нового набора: самая широкая, по возможности без своих полок. */
export function defaultDrawerSection(module, materialThickness_mm) {
  const chosen = drawerSectionIndex(module);
  if (chosen !== null) return chosen;
  const sections = moduleSections(module, materialThickness_mm);
  const free = sections.filter(({ index }) => !module.sectionShelves?.[index]);
  return (free.length ? free : sections).reduce((best, section) => !best || section.width > best.width ? section : best, null)?.index ?? null;
}

/** Часть вместе с двумя плитами по бокам: рамка вкладных фасадов. */
function drawerFrame(module, materialThickness_mm) {
  const section = moduleSections(module, materialThickness_mm)[drawerSectionIndex(module)];
  if (!section) return { x: 0, width: Number(module.width_mm) };
  const t = Number(moduleThickness(module, materialThickness_mm));
  return { x: section.x - t, width: round1(section.width + 2 * t) };
}

/**
 * Корпус, который «видит» ящик. Формулы ящиков рассчитаны от наружной ширины
 * шкафа из плиты проекта, поэтому при своей толщине корпуса проём в свету
 * обкладывается плитами проекта. materialThickness_mm — всегда толщина проекта.
 */
export function drawerSpace(module, materialThickness_mm) {
  const space = drawerFrame(module, materialThickness_mm), extra = round1(moduleThickness(module, materialThickness_mm) - Number(materialThickness_mm));
  return extra ? { x: round1(space.x + extra), width: round1(space.width - 2 * extra) } : space;
}

/** Полоса корпуса, которую закрывают фасады ящиков. Накладные делят перегородку пополам. */
export function facadeSpace(module, scheme, materialThickness_mm) {
  const index = drawerSectionIndex(module);
  if (index === null || !scheme.rows.some((row) => row.guide !== false)) return { x: 0, width: Number(module.width_mm) };
  if (scheme.inset === true) return drawerFrame(module, materialThickness_mm);
  const t = Number(moduleThickness(module, materialThickness_mm)), { x, width } = moduleSections(module, t)[index];
  const left = index ? x - t / 2 : 0;
  const right = index === sectionCount(module) - 1 ? Number(module.width_mm) : x + width + t / 2;
  return { x: round1(left), width: round1(right - left) };
}

const hasGuides = (module) => Boolean(module.shelfGuidesEnabled && module.shelfGuides?.length);

/** Без части ящики считались бы на всю ширину и прошли бы сквозь перегородку. */
export function drawerSectionProblem(module) {
  if (!sectionCount(module) || drawerSectionIndex(module) !== null) return "";
  if (module.drawers?.length) return "Ящики пересекают перегородку. На странице «Ящики» выберите часть модуля, в которой они стоят.";
  return hasGuides(module) ? "Направляющие стоят в модуле с перегородкой. На странице «Ящики» выберите для них часть модуля." : "";
}

/** Направляющие одной части: боковины и перегородки сверлятся по-разному. */
export const hasSectionGuides = (module) => drawerSectionIndex(module) !== null && hasGuides(module);
