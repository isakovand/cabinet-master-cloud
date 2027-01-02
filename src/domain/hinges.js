// Калькулятор петель Blum: сколько их на двери и на какой высоте. Метка — центр
// чашки от верха двери. Петли в верхней половине отмеряются от верха, в нижней —
// от низа, как на листе фасадов, и каждая из этих мер кратна шагу.
import { MODULE_TYPE_RAIL_HEIGHTS_MM } from "../config.js";
import { round1 } from "../utils.js";
import { moduleLowerClearance, moduleThickness } from "./cabinet-base.js";
import { HINGES_MAX } from "./combina-front-settings.js";
import { calculateShelfDrilling } from "./drilling.js";
import { drawerSectionIndex, moduleSections, sectionCount } from "./sections.js";
import { sectionLayout } from "./section-shelves.js";

export const HINGE_EDGE_MM = 100;
export const HINGE_STEP_MM = 50;
const FINE_STEP_MM = 10;
const EDGE_MIN_MM = 50;
const SPACING_MIN_MM = 50;
// Половина фланца чашки и монтажной планки по высоте, с запасом.
export const HINGE_CLEARANCE_MM = 35;
const GUIDE_HALF_MM = 23;
const FRONT_DENSITY = 750; // МДФ, кг/м³
// Высота двери, мм → не больше стольких петель; масса, кг → то же.
const BY_HEIGHT = [[900, 2], [1600, 3], [2000, 4], [2800, 5]];
const BY_WEIGHT = [[6, 2], [12, 3], [17, 4], [22, 5]];
const WIDE_DOOR_MM = 600;
// Меньше этого дверь на стенку почти не заходит, и петля под неё не подберётся.
const OVERLAY_MIN_MM = 5;
const EPS = 0.05;

export const doorWeight = (width, height, thickness) => width * height * thickness * FRONT_DENSITY / 1e9;

export function hingeCount(width, height, thickness) {
  const pick = (table, value) => table.find(([limit]) => value <= limit + 1e-9)?.[1] ?? HINGES_MAX;
  const count = Math.max(pick(BY_HEIGHT, height), pick(BY_WEIGHT, doorWeight(width, height, thickness)));
  return Math.min(HINGES_MAX, count + (width > WIDE_DOOR_MM ? 1 : 0));
}

/** Мера, которую пишут на чертеже: от ближнего края двери. */
export function hingeMeasure(mark, height) {
  const top = { from: "top", offset: round1(mark) }, bottom = { from: "bottom", offset: round1(height - mark) };
  // У самой середины берётся та сторона, от которой мера круглая.
  if (Math.abs(mark - height / 2) <= HINGE_STEP_MM / 2 + EPS) for (const side of [top, bottom]) if (side.offset % FINE_STEP_MM === 0) return side;
  return mark <= height / 2 + EPS ? top : bottom;
}
/** Для проекта: отрицательная мера идёт от низа, поэтому нижние петли держатся низа двери. */
export const signedMark = (mark, height) => { const { from, offset } = hingeMeasure(mark, height); return from === "top" ? offset : -offset; };
const markOf = (signed, height) => round1(signed < 0 ? height + signed : signed);

const blockedAt = (mark, obstacles) => obstacles.find(item => mark > item.start - HINGE_CLEARANCE_MM + EPS && mark < item.end + HINGE_CLEARANCE_MM - EPS) ?? null;

function candidates(height, step, from, to) {
  const found = [];
  for (let offset = step; offset <= height / 2 + HINGE_STEP_MM / 2 + EPS; offset += step) found.push(offset, height - offset);
  return [...new Set(found.map(round1))].filter(mark => mark >= from - EPS && mark <= to + EPS);
}
const nearest = (marks, ideal) => marks.reduce((best, mark) => {
  const gain = best === null ? 1 : Math.abs(best - ideal) - Math.abs(mark - ideal);
  return gain > EPS ? mark : best;
}, null);

/**
 * Расставляет петли. obstacles — [{ start, end }] в мм от верха двери. Сначала
 * шаг 50 мм, потом 10 мм; если места нет совсем, петля остаётся на своём месте.
 */
export function placeHinges(height, count, obstacles = []) {
  if (height < 2 * EDGE_MIN_MM + SPACING_MIN_MM) return [round1(height / 2)];
  const edge = height >= 3 * HINGE_EDGE_MM ? HINGE_EDGE_MM : EDGE_MIN_MM;
  const n = Math.max(2, Math.min(count, Math.floor((height - 2 * EDGE_MIN_MM) / SPACING_MIN_MM) + 1));
  const find = (ideal, from, to) => {
    for (const step of [HINGE_STEP_MM, FINE_STEP_MM]) {
      const free = candidates(height, step, from, to).filter(mark => !blockedAt(mark, obstacles));
      const best = nearest(free, ideal);
      if (best !== null) return best;
    }
    return nearest(candidates(height, HINGE_STEP_MM, from, to), ideal) ?? round1(Math.min(to, Math.max(from, ideal)));
  };
  const half = height / 2, apart = SPACING_MIN_MM / 2;
  // При равном сдвиге крайняя петля уходит от угла, а не к нему.
  const top = find(edge + 1, EDGE_MIN_MM, half - apart), bottom = find(height - edge - 1, half + apart, height - EDGE_MIN_MM);
  const marks = [top];
  for (let i = 1; i < n - 1; i += 1)
    marks.push(find(edge + (height - 2 * edge) * i / (n - 1), marks.at(-1) + SPACING_MIN_MM, bottom - SPACING_MIN_MM * (n - 1 - i)));
  return [...marks, bottom];
}

/** Что занято на стенке, к которой крепится дверь: крыша, дно, полки и направляющие. */
export function wallObstacles(module, project, sectionIndex = null) {
  const t = Number(moduleThickness(module, project)), height = Number(module.height_mm);
  const board = (mark, kind = "полку") => ({ start: round1(mark - 5 - t), end: round1(mark - 5), kind });
  const drilling = calculateShelfDrilling(module, project);
  const lower = moduleLowerClearance(module, t), low = round1(height - lower);
  const section = sectionIndex === null ? null : sectionLayout(module, t)[sectionIndex];
  const guides = module.shelfGuidesEnabled && (drawerSectionIndex(module) === null || drawerSectionIndex(module) === sectionIndex) ? module.shelfGuides || [] : [];
  return [
    { start: 0, end: MODULE_TYPE_RAIL_HEIGHTS_MM[module.type] || t, kind: "крышу корпуса" },
    ...drilling.marksTop.map(mark => board(mark)), ...(section?.marks || []).map(mark => board(mark)),
    { start: low, end: round1(low + (lower ? t : 0)), kind: "дно корпуса" },
    ...guides.map(guide => {
      const axis = guide.edge === "bottom" ? height - Number(guide.axisOffset_mm) : Number(guide.axisOffset_mm);
      return { start: round1(axis - GUIDE_HALF_MM), end: round1(axis + GUIDE_HALF_MM), kind: "направляющую ящика" };
    }).filter(item => Number.isFinite(item.start))
  ];
}

/** Стенка у петельной кромки двери: боковина или перегородка. */
function hingeWall(front, cell, projectThickness) {
  const t = Number(moduleThickness(cell.module, projectThickness));
  const right = front.hinge === "right", edge = right ? front.x + front.w : front.x;
  const sections = sectionCount(cell.module) ? moduleSections(cell.module, t) : [];
  if (!right && front.leaf === 0) return { section: sections.length ? 0 : null, overlay: cell.x + t - edge };
  if (right && front.leaf === front.leaves - 1) return { section: sections.length ? sections.length - 1 : null, overlay: edge - (cell.x + cell.width - t) };
  // Средняя створка держится на перегородке со стороны своей части.
  const options = sections.map(item => ({ section: item.index, overlay: right ? edge - (cell.x + item.x + item.width) : cell.x + item.x - edge }));
  return options.find(item => item.overlay > -EPS && item.overlay <= t + EPS) ?? null;
}

/** Стенка любого корпуса за общей дверью: край створки может прийтись и на середину корпуса. */
export function sharedWall(front, cell, projectThickness) {
  const t = Number(moduleThickness(cell.module, projectThickness)), right = front.hinge === "right", edge = right ? front.x + front.w : front.x;
  const sections = sectionCount(cell.module) ? moduleSections(cell.module, t) : [];
  const options = sections.length ? sections.map(item => ({ section: item.index, overlay: right ? edge - (cell.x + item.x + item.width) : cell.x + item.x - edge }))
    : [{ section: null, overlay: right ? edge - (cell.x + cell.width - t) : cell.x + t - edge }];
  return options.find(item => item.overlay >= OVERLAY_MIN_MM && item.overlay <= t + EPS) ?? null;
}

export const hingeName = hinge => `Петля Blum CLIP top ${hinge.wide ? "155°" : "110°"}, ${hinge.half ? "полунакладная" : "накладная"}`;

/**
 * Петли всех дверей плана: Map «дверь → { marks, signed, auto, … }» и замечания.
 * insets — корпуса с внутренними ящиками, им нужны петли без захода в проём.
 */
export function planHinges(plan, group, project, insets = new Set()) {
  const t = Number(project.materialThickness_mm), thickness = plan.settings.outer.thickness_mm;
  const cells = new Map(group.columns.flatMap(column => column.cells).map(cell => [cell.module.id, cell]));
  const hinges = new Map(), notes = [];
  for (const front of plan.fronts) {
    if (front.kind !== "door" || !(front.w > 0 && front.h > 0)) continue;
    const covered = front.modules.map(id => cells.get(id)).filter(Boolean), owner = cells.get(front.moduleId);
    const note = text => notes.push({ moduleId: front.moduleId, text });
    const wallOf = cell => front.shared ? sharedWall(front, cell, t) : hingeWall(front, cell, t);
    const supports = covered.map(cell => ({ cell, wall: wallOf(cell) })), held = supports.filter(item => item.wall);
    const wall = front.shared ? held[0]?.wall ?? null : wallOf(owner);
    if (!wall && front.shared) note(`общей двери ${front.leaf + 1} не к чему крепиться: у её петельного края нет ни боковины, ни перегородки. Поменяйте число створок или сторону петель.`);
    else if (!wall && sectionCount(owner.module)) note(`дверь ${front.leaf + 1} не попадает петлями на перегородку, проверьте ширину частей.`);
    // Each hinge must have an actual side or partition behind it, including
    // doors spanning several cabinets. Mark unsupported holes on the same
    // manufacturing sheet as shelf collisions; a module-level note is not enough.
    const hasSupportAt = mark => supports.some(({ cell, wall }) => {
      const y = front.y + mark;
      return Boolean(wall) && y >= cell.y - EPS && y <= cell.y + (cell.bodyHeight ?? cell.height) + EPS;
    });
    // Полки корпусов, которых петельный край общей двери не касается, петлям не мешают.
    const obstacles = (front.shared ? held : supports).flatMap(({ cell, wall }) =>
      wallObstacles(cell.module, project, wall?.section ?? null).map(item => ({ ...item, start: round1(cell.y + item.start - front.y), end: round1(cell.y + item.end - front.y) })));

    const manual = front.hinges?.marks_mm, autoCount = hingeCount(front.w, front.h, thickness);
    const marks = manual ? manual.map(value => markOf(value, front.h)).sort((a, b) => a - b) : placeHinges(front.h, front.hinges?.count ?? autoCount, obstacles);
    const problems = marks.map((mark, index) => mark < HINGE_CLEARANCE_MM - 10 || mark > front.h - HINGE_CLEARANCE_MM + 10 ? "выходит к самому краю двери или за него"
      : index && mark - marks[index - 1] < SPACING_MIN_MM - EPS ? "стоит вплотную к соседней" : !hasSupportAt(mark) ? "не имеет опоры на боковину или перегородку" : blockedAt(mark, obstacles) ? `попадает на ${blockedAt(mark, obstacles).kind}` : "");
    problems.forEach((text, index) => {
      if (!text || (front.shared && !wall)) return;
      const { from, offset } = hingeMeasure(marks[index], front.h);
      note(`петля ${String(offset).replace(".", ",")} мм от ${from === "top" ? "верха" : "низа"} двери ${text}. ${text.includes("не имеет опоры") ? "Проверьте расположение перегородок и дверей." : manual ? "Передвиньте её или верните авторасстановку." : "Поставьте её вручную или передвиньте полку."}`);
    });
    if (marks.length < 2) note("по высоте двери помещается только одна петля, такой фасад лучше сделать откидным или глухим.");
    if (marks.length < autoCount && marks.length > 1) note(`для этой двери (около ${Math.round(doorWeight(front.w, front.h, thickness))} кг) нужно петель: ${autoCount}.`);
    if (marks.length > 1 && marks.at(-1) - marks[0] < front.w - EPS) note("дверь шире, чем расстояние между крайними петлями, она может провисать.");
    hinges.set(front, { side: front.hinge, marks, signed: marks.map(mark => signedMark(mark, front.h)), bad: problems.map(Boolean), issues: problems, manual: Boolean(manual), autoCount,
      half: Boolean(wall) && wall.overlay < moduleThickness((front.shared ? held[0].cell : owner).module, t) * .65, wide: front.shared ? held.some(({ cell }) => insets.has(cell.module.id)) : front.modules.some(id => insets.has(id)), supports: held.map(({ cell }) => cell.module.id) });
  }
  return { hinges, notes };
}

export function summarizeHinges(hinges) {
  const rows = new Map();
  for (const hinge of hinges.values()) rows.set(hingeName(hinge), (rows.get(hingeName(hinge)) || 0) + hinge.marks.length);
  return [...rows].map(([name, qty]) => ({ name, qty }));
}
