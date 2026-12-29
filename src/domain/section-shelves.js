import { moduleInteriorHeight, moduleLowerClearance } from "./cabinet-base.js";
import { calculateShelfDrilling, hangerOpeningIndices } from "./drilling.js";
import { DEFAULT_SHELF_HOLE_EDGE_MM, MODULE_TYPE_CABINET, SHELF_HOLE_DIAMETER_MM, SHELF_HOLE_VERTICAL_OFFSET_MM } from "../config.js";
import { clampNumber, nonNegativeInteger, round1 } from "../utils.js";

// Полки в частях модуля. Вертикальные перегородки делят корпус на одинаковые
// в свету части; у каждой части может быть свой набор полок:
//   module.sectionShelves = { "1": { count: 3, marks_mm?: [...], modes?: [1|3, ...] } }
// Ключ — номер части слева с нуля. Без marks_mm полки стоят поровну и сами
// пересчитываются при смене высоты. Метка — та же, что у обычных полок: от
// верхнего торца боковины до центра отверстия, 5 мм ниже полки.
const MARK_BELOW_SHELF_MM = 5;
export const MAX_SECTION_SHELVES = 100;

export function sectionCount(module) {
  const partitions = module?.type === MODULE_TYPE_CABINET ? nonNegativeInteger(module.partitions_count, 0) : 0;
  return partitions ? partitions + 1 : 0;
}

/** Чистая копия настроек; пустой результат в проект не записывается. */
export function copySectionShelves(module) {
  const result = {};
  const source = module?.sectionShelves;
  if (!source || typeof source !== "object") return result;
  for (let index = 0; index < sectionCount(module); index += 1) {
    const raw = source[index];
    const custom = Array.isArray(raw?.marks_mm) && raw.marks_mm.length && raw.marks_mm.every((mark) => Number.isFinite(Number(mark)))
      ? raw.marks_mm.slice(0, MAX_SECTION_SHELVES).map((mark) => round1(Number(mark))) : null;
    const count = custom ? custom.length : Math.min(MAX_SECTION_SHELVES, nonNegativeInteger(raw?.count, 0));
    if (!count) continue;
    const modes = Array.from({ length: count }, (_, i) => raw.modes?.[i] === 1 ? 1 : 3);
    result[index] = { count, ...(custom ? { marks_mm: custom } : {}), ...(modes.includes(1) ? { modes } : {}) };
  }
  return result;
}

export const hasSectionShelves = (module) => Object.keys(copySectionShelves(module)).length > 0;
export const countSectionShelves = (module) =>
  Object.values(copySectionShelves(module)).reduce((sum, section) => sum + section.count, 0);

/** Левые грани перегородок и ширина части в свету. Подходит и для мм, и для пикселей. */
export function partitionLayout(count, innerX, innerWidth, thickness) {
  const partitions = Math.max(0, Math.round(Number(count) || 0));
  const width = (innerWidth - partitions * thickness) / (partitions + 1);
  return {
    width,
    partitions: Array.from({ length: partitions }, (_, i) =>
      innerX + innerWidth * ((i + 1) / (partitions + 1)) - thickness * ((partitions - i) / (partitions + 1))),
    sections: Array.from({ length: partitions + 1 }, (_, i) => innerX + i * (width + thickness))
  };
}

function equalMarks(module, thickness, count) {
  const gap = (moduleInteriorHeight(module, thickness) - count * thickness) / (count + 1);
  return Array.from({ length: count }, (_, i) => round1(thickness + (i + 1) * (gap + thickness) + MARK_BELOW_SHELF_MM));
}

/** Все части модуля слева направо, включая пустые. Модуль без перегородок — пустой список. */
export function sectionLayout(module, materialThickness_mm) {
  const count = sectionCount(module);
  if (!count) return [];
  const t = Math.max(0, clampNumber(materialThickness_mm, 0));
  const { width, sections } = partitionLayout(count - 1, t, Number(module.width_mm) - 2 * t, t);
  const settings = copySectionShelves(module);
  const lower = Number(module.height_mm) - moduleLowerClearance(module, t);
  return sections.map((x, index) => {
    const setting = settings[index];
    const marks = !setting ? [] : setting.marks_mm ?? equalMarks(module, t, setting.count);
    const fits = marks.every((mark, i) => {
      const underside = mark - MARK_BELOW_SHELF_MM;
      const ceiling = i ? marks[i - 1] - MARK_BELOW_SHELF_MM : t;
      return underside - t >= ceiling - .05 && underside <= lower + .05;
    });
    return {
      index, x, width: round1(width), marks,
      modes: marks.map((_, i) => setting.modes?.[i] === 1 ? 1 : 3),
      custom: Boolean(setting?.marks_mm),
      error: !marks.length ? "" : width <= 0 ? "часть слишком узкая для полки" : fits ? "" : "полки не помещаются по высоте"
    };
  });
}

export function setSectionShelfCount(module, index, count) {
  const next = copySectionShelves(module);
  const modes = next[index]?.modes;
  next[index] = { count, ...(modes ? { modes: Array.from({ length: count }, (_, i) => modes[i] ?? modes.at(-1)) } : {}) };
  store(module, next);
}

export function setSectionShelfMode(module, index, mode) {
  const next = copySectionShelves(module);
  if (!next[index]) return;
  next[index].modes = Array.from({ length: next[index].count }, () => mode === 1 ? 1 : 3);
  store(module, next);
}

/** Сдвигает одну полку, остальные остаются на месте. false — не помещается. */
export function moveSectionShelf(module, project, index, shelfIndex, mark) {
  const section = sectionLayout(module, project.materialThickness_mm)[index];
  if (!section || !(shelfIndex in section.marks) || !Number.isFinite(mark)) return false;
  const marks = [...section.marks];
  marks[shelfIndex] = round1(mark);
  const draft = { ...module, sectionShelves: { ...copySectionShelves(module) } };
  draft.sectionShelves[index] = { ...draft.sectionShelves[index], marks_mm: marks };
  if (sectionLayout(draft, project.materialThickness_mm)[index].error) return false;
  store(module, draft.sectionShelves);
  return true;
}

export function equalizeSectionShelves(module, index) {
  const next = copySectionShelves(module);
  if (next[index]) delete next[index].marks_mm;
  store(module, next);
}

/**
 * Полка на всю ширину не может пройти сквозь перегородку. Переносит такие полки
 * в каждую часть на ту же высоту. false — к проёмам привязаны штанги или фасады.
 */
export function splitCommonShelves(module, project) {
  const count = nonNegativeInteger(module?.shelves_count, 0);
  if (!count || !sectionCount(module) || hangerOpeningIndices(module).length || Object.keys(module.openingFacadeSchemes || {}).length) return false;
  const marks = calculateShelfDrilling(module, project).marksTop;
  const modes = marks.map((_, i) => module.shelfHoleModes?.[i] === 1 ? 1 : 3);
  store(module, Object.fromEntries(Array.from({ length: sectionCount(module) }, (_, i) => [i, { count, marks_mm: marks, modes }])));
  Object.assign(module, { shelves_count: 0, shelfGaps_mm: [], shelfGapLocks: [], shelfHoleModes: [] });
  return true;
}

function store(module, value) {
  module.sectionShelves = value;
  const clean = copySectionShelves(module);
  if (Object.keys(clean).length) module.sectionShelves = clean;
  else delete module.sectionShelves;
}

/** Отверстия полок части. offsetY — насколько верх детали ниже верха боковины. */
function sectionPoints(section, board, offsetY = 0) {
  const radius = SHELF_HOLE_DIAMETER_MM / 2;
  return (section?.marks || []).flatMap((mark, shelfIndex) => {
    const rows = section.modes[shelfIndex] === 1 ? [0] : [-SHELF_HOLE_VERTICAL_OFFSET_MM, 0, SHELF_HOLE_VERTICAL_OFFSET_MM];
    return rows.flatMap((dy) => [board.edgeFront, board.width - board.edgeBack].map((x) => {
      const point = { sectionIndex: section.index, shelfIndex, x: round1(x), y: round1(mark + dy - offsetY) };
      point.invalid = point.x < radius || point.x > board.width - radius || point.y < radius || point.y > board.height - radius;
      return point;
    }));
  });
}

/**
 * Стороны деталей с полной присадкой: боковины (общие полки, направляющие и
 * полки крайней части) и обе стороны каждой перегородки. X — от передней
 * кромки; mirrored — если смотреть на эту сторону, передняя кромка справа.
 */
export function drillingFaces(module, project) {
  const base = calculateShelfDrilling(module, project);
  const t = Math.max(0, clampNumber(project?.materialThickness_mm, 0));
  const sections = sectionLayout(module, t);
  const edges = { edgeFront: round1(Math.max(0, clampNumber(module.shelfHoleEdgeFront_mm, DEFAULT_SHELF_HOLE_EDGE_MM))), edgeBack: round1(Math.max(0, clampNumber(module.shelfHoleEdgeBack_mm, DEFAULT_SHELF_HOLE_EDGE_MM))) };
  const side = { ...edges, width: base.width, height: base.height };
  const partition = { ...edges, width: base.width, height: round1(moduleInteriorHeight(module, t)) };
  const face = (key, title, board, points, mirrored, partitionIndex) =>
    ({ key, title, width: board.width, height: board.height, points, mirrored, ...(partitionIndex ? { partitionIndex } : {}) });
  const single = sections.length === 2;
  return [
    face("left", "Левая боковина", side, [...base.points, ...sectionPoints(sections[0], side)], false),
    ...sections.slice(1).flatMap((section, i) => {
      const name = single ? "Перегородка" : `Перегородка ${i + 1}`;
      return [
        face(`partition${i + 1}-left`, `${name}, сторона части ${i + 1}`, partition, sectionPoints(sections[i], partition, t), true, i + 1),
        face(`partition${i + 1}-right`, `${name}, сторона части ${i + 2}`, partition, sectionPoints(section, partition, t), false, i + 1)
      ];
    }),
    face("right", "Правая боковина", side, [...base.points, ...sectionPoints(sections.at(-1), side)], true)
  ];
}

const pointsKey = (points) => points.map((point) => `${point.x}:${point.y}`).sort().join("|");

/**
 * Лист обрабатывают с одной стороны, поэтому в раскрой идёт одна сторона
 * перегородки. note говорит, что делать со второй.
 */
export function partitionMachining(module, project, partitionIndex) {
  const [left, right] = drillingFaces(module, project).filter((face) => face.partitionIndex === partitionIndex);
  if (!left) return { points: [], mirrored: false, note: "" };
  const face = right.points.length ? right : left;
  const other = face === right ? left : right;
  const name = left.title.split(",")[0];
  const note = !other.points.length ? ""
    : pointsKey(left.points) === pointsKey(right.points)
      ? `${module.id}: ${name}, отверстия с двух сторон совпадают. В файл ЧПУ они попадают один раз: сверлите насквозь или переверните деталь.`
      : `${module.id}: ${name}, присадка разная с двух сторон. В файле ЧПУ только сторона части ${partitionIndex + 1}, вторую сторону сверлите по «SVG присадки» или присадочному листу.`;
  return { points: face.points, mirrored: face.mirrored, note };
}

/** Почему полки частей нельзя отправлять в работу. */
export function sectionShelfProblems(module, project) {
  if (!hasSectionShelves(module)) return [];
  const sections = sectionLayout(module, project.materialThickness_mm);
  const problems = sections.filter((section) => section.error).map((section) => `Часть ${section.index + 1}: ${section.error}.`);
  if (nonNegativeInteger(module.shelves_count, 0)) {
    problems.push("Заданы и полки на всю ширину, и полки в частях. Общие полки проходят сквозь перегородку, уберите их.");
  }
  if (!problems.length && drillingFaces(module, project).some((face) => face.points.some((point) => point.sectionIndex !== undefined && point.invalid))) {
    problems.push("Отверстия полок в частях выходят за край детали.");
  }
  return problems;
}
