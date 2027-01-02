// Фасады составного шкафа. Внешние фасады, распашные и ящичные, лежат в одной
// плоскости и делят одну сетку. Внутренние фасады ящиков стоят за дверями, живут
// в схемах самих корпусов (inset) и в эту сетку не входят.
import { isFrontMaterial, moduleMaterial, moduleThickness } from "./cabinet-base.js";
import { round1 } from "../utils.js";
import { FRONT_LEAF_MAX_MM, sanitizeFrontSettings, sanitizeModuleFront } from "./combina-front-settings.js";
import { boardCell, collectCombinas, combinaSetback, combinaTrimEdges, sanitizeCombinaTrim } from "./combina.js";
import { combinaTrimGeometry } from "./combina-trim.js";
import { buildDrawerSet, drawerSetOpenings, drawerSetScheme, relinkDrawerSet } from "./drawer-sets.js";
import { copyFacades, copyOpeningFacades, distributeFacades, facadeBottomThickness, planFacades, planOpeningFacades } from "./facades.js";
import { backDepthAllowance, moduleSupportsDrawers } from "./project.js";
import { DETAIL_GROUP_DRAWER } from "../config.js";
import { calculateBaseDetails } from "./details.js";
import { planHinges, sharedWall, summarizeHinges } from "./hinges.js";
import { defaultDrawerSection, sectionCount } from "./sections.js";

export const INNER_GAPS = Object.freeze({ top: 30, gap: 30, bottom: 4 });
export const MIXED_DRAWER_MM = 200;
// Уже этого в дверь не встаёт чашка петли 35 мм с отступами от края.
export const DOOR_MIN_MM = 50;
const EPS = 1e-6;
const clone = value => JSON.parse(JSON.stringify(value));
// Размер детали округляется вниз: лишние сотые уходят в зазор, а не в деталь.
const floor01 = value => Math.floor(value * 10 + EPS) / 10;
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

/**
 * Одно измерение сетки: по стыку корпусов отвечает, где заканчивается фасад до
 * стыка и начинается следующий. По краям отступы ga и gb, на стыках ровно g.
 * Стык зазора плавно смещается не больше чем на g/2, поэтому одинаковые доли
 * дают одинаковые фасады: (1000 − 3 − 3 − 3) / 2 = 495,5.
 */
export function frontAxis(from, to, ga, gb, g) {
  const centre = at => at + clamp((ga - g / 2) + ((g / 2 - gb) - (ga - g / 2)) * (at - from) / (to - from), g / 2);
  return {
    start: at => Math.abs(at - from) < EPS ? from + ga : centre(at) + g / 2,
    end: at => Math.abs(at - to) < EPS ? to - gb : centre(at) - g / 2
  };
}

const isDrawerScheme = scheme => !!scheme && scheme.inset !== true && scheme.rows.some(row => row.guide !== false);

/** Чем корпус закрыт на самом деле. Накладная схема с ящиками важнее записи о дверях. */
export function moduleFront(module) {
  const front = sanitizeModuleFront(module.front), scheme = copyFacades(module.facadeScheme);
  if (isDrawerScheme(scheme)) return { ...front, kind: scheme.rows[0].guide === false && scheme.rows.length > 1 ? "mixed" : "drawers" };
  return front && !["drawers", "mixed"].includes(front.kind) ? front : null;
}

/** Внутренние ящики корпуса: вкладные фасады на весь корпус или в отдельных проёмах. */
export function innerSets(module) {
  const own = copyFacades(module.facadeScheme);
  const all = [...(own ? [[null, own]] : []), ...Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count)).map(([i, s]) => [Number(i), s])];
  return all.filter(([, scheme]) => scheme.inset === true).map(([openingIndex, scheme]) => ({ openingIndex, scheme, count: scheme.rows.filter(row => row.guide !== false).length }));
}
const overlayOpenings = module => Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count)).filter(([, scheme]) => scheme.inset !== true);

export const autoLeaves = width => width > FRONT_LEAF_MAX_MM ? 2 : 1;

const near = (a, b) => Math.abs(a - b) < 0.05;
const cellEnd = cell => round1(cell.y + cell.height);
const overlapX = (a, b) => Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.05;
/** Корпус точно над (step −1) или под (step 1) этим и той же ширины; дверь может закрыть оба. */
export const alignedCell = (cells, cell, step) => cells.find(other => near(other.x, cell.x) && near(other.width, cell.width)
  && (step < 0 ? near(cellEnd(other), cell.y) : near(other.y, cellEnd(cell))));

const boxOf = cells => {
  const x = Math.min(...cells.map(cell => cell.x)), y = Math.min(...cells.map(cell => cell.y));
  return { x, y, width: round1(Math.max(...cells.map(cell => cell.x + cell.width)) - x), height: round1(Math.max(...cells.map(cellEnd)) - y) };
};
const overlaps = (a, b) => overlapX(a, b) && Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.05;

/**
 * Корпуса под одной общей дверью вместе с теми, без которых не получается
 * прямоугольник. complete: false — контур изделия не даёт закрыть его целиком.
 */
export function expandShared(cells, ids) {
  let chosen = cells.filter(cell => ids.has(cell.module.id));
  if (!chosen.length) return { ids: new Set(), cells: [], box: null, complete: false };
  for (;;) {
    const box = boxOf(chosen), next = cells.filter(cell => overlaps(cell, box));
    if (next.length === chosen.length) {
      const area = chosen.reduce((sum, cell) => sum + cell.width * cell.height, 0);
      return { ids: new Set(chosen.filter(cell => !cell.module.empty).map(cell => cell.module.id)), cells: chosen, box,
        complete: Math.abs(area - box.width * box.height) <= 0.05 * (box.width + box.height) };
    }
    chosen = next;
  }
}

/** Корпуса с одной меткой общей двери; корпус, оставшийся один, закрыт обычной дверью. */
const sharedCells = (cells, front) => {
  if (front?.kind !== "doors" || !front.share) return [];
  const found = cells.filter(cell => { const other = cell.module.empty ? null : moduleFront(cell.module); return other?.kind === "doors" && other.share === front.share; });
  return found.length > 1 ? found.sort((a, b) => a.y - b.y || a.x - b.x) : [];
};

/** Чем общая дверь не складывается: текст ошибки или пустая строка. */
function sharedProblem(group, members, settings, frames) {
  const ids = new Set(members.map(cell => cell.module.id)), whole = expandShared(group.columns.flatMap(column => column.cells), ids);
  const extra = [...whole.ids].filter(id => !ids.has(id));
  if (extra.length) return `общая дверь задевает корпус ${extra.join(", ")}, который в неё не входит. Добавьте его к общей двери или разделите её.`;
  if (!whole.complete) return "корпуса под общей дверью не складываются в прямоугольник. Разделите её или выберите другие корпуса.";
  const setback = combinaSetback(group, members[0].module);
  if (members.some(cell => !near(combinaSetback(group, cell.module), setback)))
    return "дверь закрывает корпуса, лица которых стоят на разной глубине. Выровняйте их одинаково или закройте по отдельности.";
  if (whole.cells.some(({ module }) => module.board && combinaSetback(group, module) - (module.board.flush && !combinaSetback(group, module) ? settings.outer.thickness_mm : 0) < setback - 0.05))
    return "щит между корпусами выступает вперёд и не даст закрыть общую дверь. Утопите щит или разделите дверь.";
  const ends = members.filter(cell => near(cellEnd(cell), whole.box.y + whole.box.height)).map(cell => frames.get(cell).end(cell));
  if (Math.max(...ends) - Math.min(...ends) > settings.gap_mm + 0.05) return "у корпусов под общей дверью низ на разной высоте. Поставьте им одинаковые опоры.";
  return "";
}

function columnFrame(group, column, settings, edges) {
  const { cells } = column, from = round1(group.height - column.height);
  const onFloor = cell => near(cellEnd(cell), group.height);
  // Фасад закрывает корпус, но не ножки и не удлинённые до пола боковины.
  const bodyEnd = cell => round1(cell.y + (cell.bodyHeight ?? cell.height) - (cell.module.combina?.extension_mm || 0));
  const bottom = Math.max(...cells.filter(onFloor).map(bodyEnd));
  const gapAbove = y => edges.top > 0 && (edges.stepped || near(y, 0)) ? settings.top_mm : 0;
  const axis = frontAxis(from, bottom, gapAbove(from), settings.bottom_mm, settings.gap_mm);
  return {
    // Верх блока либо край изделия, либо общий стык с блоками над ним.
    start: cell => cells.some(other => near(cellEnd(other), cell.y) && overlapX(other, cell)) ? axis.start(cell.y) : cell.y + gapAbove(cell.y),
    end: cell => onFloor(cell) ? bodyEnd(cell) - settings.bottom_mm : axis.end(cellEnd(cell))
  };
}

/** Высоты рядов: заданные стоят, остальные делят остаток поровну. */
function fitRows(rows, available, gap) {
  const next = rows.map(row => ({ height: row.height, locked: row.locked !== false, gap, offset: row.offset ?? null, guide: row.guide !== false }));
  if (next.every(row => row.locked)) next.reduce((best, row) => row.height > best.height ? row : best).locked = false;
  const free = next.filter(row => !row.locked);
  const rest = available - gap * (next.length - 1) - next.reduce((sum, row) => sum + (row.locked ? row.height : 0), 0);
  free.forEach(row => { row.height = floor01(rest / free.length); });
  return next;
}

/**
 * Полный расчёт внешних фасадов изделия: координаты в мм от левого верхнего угла
 * корпусов. schemes — накладные схемы, которые нужны корпусам с ящиками.
 */
export function planCombinaFronts(group, projectThickness = 17) {
  const settings = sanitizeFrontSettings(group?.fronts);
  if (!settings) return null;
  const edges = combinaTrimEdges(group.trim), g = settings.gap_mm;
  const gaps = { left: edges.left.width ? settings.side_mm : 0, right: edges.right.width ? settings.side_mm : 0 };
  const across = frontAxis(0, group.width, gaps.left, gaps.right, g);
  const fronts = [], problems = [], notes = [], schemes = new Map();
  const allCells = group.columns.flatMap(column => column.cells), frames = new Map();
  for (const column of group.columns) { const frame = columnFrame(group, column, settings, edges); column.cells.forEach(cell => frames.set(cell, frame)); }
  group.columns.forEach((column, columnIndex) => {
    const joinedCell = cell => !!cell && !cell.module.empty && moduleFront(cell.module)?.kind === "joined";
    column.cells.forEach(cell => {
      const module = cell.module, front = module.empty ? null : moduleFront(module);
      if (!front) return;
      const members = sharedCells(allCells, front), shared = members.length > 1;
      if (shared && members[0] !== cell) return;
      // Общая дверь меряется по всем своим корпусам, обычная по одному.
      const frame = frames.get(cell), span = shared ? boxOf(members) : cell;
      const x1 = across.start(span.x), x2 = across.end(round1(span.x + span.width));
      const add = (kind, y, h, extra = {}) => fronts.push({ moduleId: module.id, column: columnIndex, kind, x: extra.x ?? x1, y, w: extra.w ?? floor01(x2 - x1), h, ...extra });
      const addDoors = (y, h, modules) => {
        const leaves = front.doors ?? autoLeaves(span.width), step = span.width / leaves;
        for (let leaf = 0; leaf < leaves; leaf += 1) {
          const from = leaf ? across.start(span.x + step * leaf) : x1, to = leaf === leaves - 1 ? x2 : across.end(span.x + step * (leaf + 1));
          let hinge = leaves === 1 ? front.hinge || "left" : leaf < leaves / 2 ? "left" : "right";
          const behind = shared ? members.filter(item => overlapX(item, { x: span.x + step * leaf, width: step })) : [];
          // Проверяем реальную боковину или перегородку по геометрии створки.
          // Если исходная сторона подходит, не меняем направление открывания.
          if (shared && leaf && leaf < leaves - 1) {
            const supported = side => behind.some(item => sharedWall({ x: from, w: floor01(to - from), hinge: side }, item, projectThickness));
            const opposite = hinge === "left" ? "right" : "left";
            if (!supported(hinge) && supported(opposite)) hinge = opposite;
          }
          add("door", y, h, { x: from, w: floor01(to - from), leaf, leaves, hinge, modules: shared ? behind.map(item => item.module.id) : modules, ...(shared ? { shared: modules } : {}), ...(front.hinges ? { hinges: front.hinges } : {}) });
        }
        const leafWidth = Math.min(...fronts.slice(-leaves).map(leaf => leaf.w));
        if (!(leafWidth > 0 && h > 0)) problems.push({ moduleId: module.id, text: "дверь не помещается. Уменьшите зазоры или число створок." });
        else if (Math.min(leafWidth, h) < DOOR_MIN_MM) problems.push({ moduleId: module.id, text: `дверь получается ${leafWidth} × ${h} мм, петлю на неё не поставить. Нужно хотя бы ${DOOR_MIN_MM} мм.` });
        if (step > FRONT_LEAF_MAX_MM) notes.push({ moduleId: module.id, text: `дверь шире ${FRONT_LEAF_MAX_MM} мм, петлям будет тяжело. Лучше больше створок.` });
        if (leaves > 2 && !shared && !sectionCount(module)) notes.push({ moduleId: module.id, text: "средним дверям не к чему крепиться, нужна перегородка." });
      };
      const top = round1(frame.start(cell) - cell.y);
      if (front.kind === "joined") {
        let above = alignedCell(column.cells, cell, -1);
        while (joinedCell(above)) above = alignedCell(column.cells, above, -1);
        const owner = above?.module;
        if (owner && sharedCells(allCells, moduleFront(owner)).length) { problems.push({ moduleId: module.id, text: "сверху общая дверь на несколько корпусов. Добавьте этот корпус к ней или закройте отдельно." }); return; }
        if (!owner || owner.empty || moduleFront(owner)?.kind !== "doors") problems.push({ moduleId: module.id, text: "сверху нет двери, которая закрыла бы этот корпус." });
        return;
      }
      if (shared) {
        const problem = sharedProblem(group, members, settings, frames);
        if (problem) problems.push({ moduleId: module.id, text: problem });
        else if (allCells.some(item => item.module.empty && !item.module.board && overlaps(item, span))) notes.push({ moduleId: module.id, text: "за общей дверью есть пустое место без корпуса." });
        const low = round1(span.y + span.height);
        const y = Math.max(...members.filter(item => near(item.y, span.y)).map(item => frames.get(item).start(item)));
        const end = Math.min(...members.filter(item => near(cellEnd(item), low)).map(item => frames.get(item).end(item)));
        addDoors(y, floor01(end - y), members.map(item => item.module.id));
        return;
      }
      if (front.kind === "doors") {
        const covered = [cell];
        for (let next = alignedCell(column.cells, cell, 1); joinedCell(next); next = alignedCell(column.cells, next, 1)) covered.push(next);
        if (covered.some(item => !near(combinaSetback(group, item.module), combinaSetback(group, module))))
          problems.push({ moduleId: module.id, text: "дверь закрывает корпуса, лица которых стоят на разной глубине. Выровняйте их одинаково или закройте по отдельности." });
        const y = cell.y + top;
        addDoors(y, floor01(frame.end(covered.at(-1)) - y), covered.map(item => item.module.id));
        return;
      }
      const height = module.height_mm, scheme = copyFacades(module.facadeScheme);
      const under = Math.max(0, round1(cell.y + height - frame.end(cell)));
      const left = Math.max(0, round1(x1 - cell.x)), width = floor01(x2 - x1);
      const rows = fitRows(scheme.rows, round1(height - under - top), g);
      const next = { top, bottom: under, left, right: Math.max(0, round1(cell.width - left - width)), rows };
      next.top = round1(height - under - rows.reduce((sum, row) => sum + row.height, 0) - g * (rows.length - 1));
      schemes.set(module.id, next);
      if (rows.some(row => !(row.height > 0))) problems.push({ moduleId: module.id, text: "фасады не помещаются по высоте. Уменьшите заданные высоты или количество." });
      if (sectionCount(module)) problems.push({ moduleId: module.id, text: "в корпусе есть перегородка, поэтому ящичный фасад на всю ширину не поставить. Закройте корпус дверями, а ящики сделайте внутренними." });
      let y = cell.y + next.top, number = 0;
      for (const row of rows) {
        if (row.guide) add("drawer", y, row.height, { x: cell.x + left, w: width, number: number += 1 });
        else if (row === rows[0] && front.kind === "mixed") addDoors(y, row.height, [module.id]);
        else add("panel", y, row.height, { x: cell.x + left, w: width });
        y += row.height + g;
      }
    });
  });
  return { fronts: fronts.map(front => ({ ...front, x: Math.round(front.x * 100) / 100, y: Math.round(front.y * 100) / 100 })), problems, notes, schemes, settings, edges, gaps };
}

/** Держит накладные схемы корпусов на общей сетке после изменения размеров изделия. */
export function syncCombinaFronts(project) {
  if (!(project.modules || []).some(module => module.combina?.fronts)) return;
  const byId = new Map(project.modules.map(module => [module.id, module]));
  for (const group of collectCombinas(project.modules, project.combinaVoids)) {
    const plan = planCombinaFronts(group, project.materialThickness_mm);
    plan?.schemes.forEach((scheme, id) => {
      const next = copyFacades(scheme), module = byId.get(id);
      if (module && JSON.stringify(copyFacades(module.facadeScheme)) !== JSON.stringify(next)) module.facadeScheme = next;
    });
  }
}

/**
 * Ошибки фасадов всех изделий, где работал мастер. Пока они есть, выпускать
 * раскрой нельзя: корпус остался без двери, фасад или ящик за ним не помещается.
 * Проект не меняется.
 */
export function combinaFrontProblems(project, slideSettings) {
  if (!(project.modules || []).some(module => module.combina?.fronts)) return [];
  const found = new Map();
  const add = (moduleId, text) => found.set(`${moduleId}: ${text}`, { moduleId, text });
  for (const group of collectCombinas(project.modules, project.combinaVoids)) {
    const plan = planCombinaFronts(group, project.materialThickness_mm);
    if (!plan) continue;
    plan.problems.forEach(problem => add(problem.moduleId, problem.text));
    for (const { id } of group.modules) {
      const module = project.modules.find(item => item.id === id);
      const { error } = relinkDrawerSet(clone(module), project, slideSettings);
      if (error) add(id, `ящики не пересчитаны вместе с фасадами. ${error}`);
    }
  }
  return [...found.values()];
}

export const isManagedFront = module => !!sanitizeFrontSettings(module.combina?.fronts) && isDrawerScheme(copyFacades(module.facadeScheme));

// ---------------------------------------------------------------- черновик мастера

/** Черновик по сохранённому изделию. При первом запуске пустые корпуса закрываются дверями. */
export function draftCombinaFronts(group) {
  const saved = sanitizeFrontSettings(group.fronts), cells = {};
  for (const module of group.modules) {
    const front = moduleFront(module), legacy = overlayOpenings(module).length > 0;
    const scheme = isDrawerScheme(copyFacades(module.facadeScheme)) ? copyFacades(module.facadeScheme) : null;
    cells[module.id] = {
      kind: front?.kind ?? (saved || legacy ? null : "doors"), ...(front?.doors ? { doors: front.doors } : {}), hinge: front?.hinge || "left", ...(front?.hinges ? { hinges: front.hinges } : {}), ...(front?.share ? { share: front.share } : {}),
      rows: scheme ? scheme.rows.map(({ height, locked, guide, offset }) => ({ height, locked, guide, offset })) : null,
      inner: null, legacy
    };
  }
  const trim = sanitizeCombinaTrim(group.trim) ?? (saved || group.dimensionMode === "opening" ? null
    // Планки по бокам есть почти всегда, а карниз включают отдельно.
    : { enabled: true, side_mm: 30, top_mm: 30, mode: group.differentHeights ? "stepped" : "straight", left: { type: "ear", size_mm: 30 }, right: { type: "ear", size_mm: 30 }, top: false });
  return { settings: saved ?? sanitizeFrontSettings({}), trim, cells };
}

/** Ряды фасадов для нового набора: в смешанном корпусе первый ряд — дверь. */
export function drawerRows(kind, count) {
  const drawers = Array.from({ length: count }, () => ({ height: kind === "mixed" ? MIXED_DRAWER_MM : 0, locked: kind === "mixed", guide: true, offset: null }));
  return kind === "mixed" ? [{ height: 0, locked: false, guide: false, offset: null }, ...drawers] : drawers;
}

const scopeOf = guide => String(guide).replace(/-\d+$/, "");

/** Убирает схемы вместе с их осями и ящиками. Несвязанные ящики и оси остаются. */
function removeSchemes(module, wanted) {
  const scopes = new Set();
  const own = copyFacades(module.facadeScheme);
  if (own && wanted(own)) { delete module.facadeScheme; scopes.add("facade"); }
  for (const [index, scheme] of Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count))) {
    if (!wanted(scheme)) continue;
    delete module.openingFacadeSchemes[index];
    scopes.add(`facade-opening-${index}`);
  }
  if (module.openingFacadeSchemes && !Object.keys(module.openingFacadeSchemes).length) delete module.openingFacadeSchemes;
  const removed = new Set((module.drawers || []).map(drawer => drawer.facadeLink?.guide).filter(id => id && scopes.has(scopeOf(id))));
  if (!removed.size) return;
  module.drawers = module.drawers.filter(drawer => !removed.has(drawer.facadeLink?.guide));
  module.shelfGuides = (module.shelfGuides || []).filter(guide => !removed.has(guide.id));
  if (!module.shelfGuides.length) module.shelfGuidesEnabled = false;
  if (!module.drawers.some(drawer => drawer.facadeLink)) delete module.drawerSetKey;
}

// Сохранённые отступы осей меняются, только если их ввели заново (offsets.edited).
const withOffsets = (rows, offsets) => offsets ? rows.map((row, index) => row.guide === false || (row.offset > 0 && !offsets.edited) ? row
  : { ...row, offset: index === rows.length - 1 ? offsets.last : offsets.next }) : rows;

/**
 * Собирает готовые корпуса по черновику, не меняя проект. Ошибки привязаны к
 * корпусам; пока они есть, сохранять нельзя.
 */
export function buildCombinaFronts(project, groupId, draft, slideSettings, { offsets = null, idPrefix = "front" } = {}) {
  const settings = sanitizeFrontSettings(draft.settings), trim = sanitizeCombinaTrim(draft.trim), errors = [];
  const restamp = module => {
    const next = clone(module);
    next.combina = { ...next.combina, fronts: settings };
    if (trim) next.combina.trim = trim; else delete next.combina.trim;
    return next;
  };
  const inGroup = module => module.combina?.id === groupId;
  const modules = (project.modules || []).map(module => inGroup(module) ? restamp(module) : module);
  const voids = (project.combinaVoids || []).map(item => inGroup(item) ? restamp(item) : item);
  const before = new Map((project.modules || []).filter(inGroup).map(module => [module.id, module]));
  const usesDrawers = kind => kind === "drawers" || kind === "mixed";
  for (const module of modules.filter(inGroup)) {
    const cell = draft.cells[module.id];
    if (!cell) continue;
    const front = sanitizeModuleFront(cell);
    if (front?.share && !modules.some(other => other !== module && inGroup(other) && draft.cells[other.id]?.kind === "doors" && draft.cells[other.id].share === front.share)) delete front.share;
    if (front) module.front = front; else delete module.front;
    if (usesDrawers(cell.kind)) {
      if (!moduleSupportsDrawers(module)) { errors.push({ moduleId: module.id, text: "для этого типа корпуса ящики не предусмотрены." }); removeSchemes(module, scheme => scheme.inset !== true); delete module.front; continue; }
      const rows = withOffsets(cell.rows?.length ? cell.rows : drawerRows(cell.kind, 3), offsets);
      module.facadeScheme = { top: 0, bottom: 0, left: 0, right: 0, rows: rows.map(row => ({ ...row, gap: settings.gap_mm })) };
    } else {
      removeSchemes(module, scheme => scheme.inset !== true && (cell.kind || scheme.rows.some(row => row.guide !== false) && !cell.legacy));
    }
  }
  const read = () => collectCombinas(modules, voids).find(group => group.id === groupId);
  const plan = planCombinaFronts(read(), project.materialThickness_mm);
  errors.push(...plan.problems);
  const nextProject = { ...project, modules, combinaVoids: voids };
  const replace = next => { modules[modules.findIndex(module => module.id === next.id)] = next; };
  for (const id of before.keys()) {
    const cell = draft.cells[id], module = modules.find(item => item.id === id), fail = text => errors.push({ moduleId: id, text });
    if (!cell || errors.some(error => error.moduleId === id)) continue;
    const scheme = plan.schemes.get(id);
    if (scheme) {
      const old = before.get(id), same = isDrawerScheme(copyFacades(old.facadeScheme)) && old.facadeScheme.rows.length === scheme.rows.length
        && old.facadeScheme.rows.every((row, index) => (row.guide !== false) === scheme.rows[index].guide)
        && (old.drawers || []).filter(drawer => drawer.facadeLink).length === scheme.rows.filter(row => row.guide).length;
      if (same) {
        // Тот же набор: сохраняются выбранные вручную борта и номера ящиков.
        const next = { ...clone(module), facadeScheme: scheme };
        const { error } = relinkDrawerSet(next, nextProject, slideSettings, { force: true });
        if (error) fail(error); else replace(next);
      } else {
        const result = buildDrawerSet({ ...module, facadeScheme: undefined }, nextProject, slideSettings, { scheme, idPrefix });
        if (result.error) fail(result.error); else replace(result.module);
      }
      continue;
    }
    if (!cell.inner) continue;
    removeSchemes(module, item => item.inset === true);
    if (!cell.inner.count) continue;
    if (!moduleSupportsDrawers(module)) { fail("для этого типа корпуса ящики не предусмотрены."); continue; }
    if (sectionCount(module)) module.drawerSection = defaultDrawerSection(module, project.materialThickness_mm);
    const openingIndex = drawerSetOpenings(module, nextProject).length > 1 ? cell.inner.openingIndex ?? largestOpening(module, nextProject) : null;
    const inside = drawerSetScheme(module, nextProject, { openingIndex, count: cell.inner.count, inset: true, offsets, gaps: cell.inner.gaps || INNER_GAPS });
    const result = buildDrawerSet(module, nextProject, slideSettings, { openingIndex, scheme: inside, idPrefix: `${idPrefix}-in` });
    if (result.error) fail(`внутренние ящики. ${result.error}`); else replace(result.module);
  }
  const group = read();
  return { modules, voids, group, plan: planCombinaFronts(group, project.materialThickness_mm), errors };
}

export function largestOpening(module, project) {
  return drawerSetOpenings(module, project).reduce((best, opening) => !best || opening.clearance > best.clearance ? opening : best, null)?.index ?? null;
}

/** Петли дверей изделия: считаются на лету, поэтому идут за полками и размерами. */
export function combinaHinges(group, project, plan = planCombinaFronts(group, project.materialThickness_mm)) {
  if (!plan) return { hinges: new Map(), notes: [], rows: [] };
  const result = planHinges(plan, group, project, new Set(group.modules.filter(module => innerSets(module).length).map(module => module.id)));
  return { ...result, rows: summarizeHinges(result.hinges) };
}

// ---------------------------------------------------------------- спецификация

export function frontMaterials(settings, project) {
  const label = item => `${item.name} ${round1(item.thickness_mm)} мм`;
  const outer = { label: label(settings.outer), thickness_mm: settings.outer.thickness_mm, cut: settings.outer.cut };
  const body = { label: `ЛДСП ${round1(project.materialThickness_mm)} мм`, thickness_mm: project.materialThickness_mm, cut: true };
  const inner = settings.inner.mode === "body" ? body : settings.inner.mode === "outer" ? outer
    : { label: label(settings.inner), thickness_mm: settings.inner.thickness_mm, cut: settings.inner.cut };
  return { outer, inner };
}

function innerFronts(module, project, slideSettings) {
  const t = moduleThickness(module, project), system = project.drawerSlideSystem;
  return innerSets(module).flatMap(({ openingIndex, scheme }) => {
    const plan = openingIndex === null
      ? planFacades(module, distributeFacades(scheme, module.height_mm, t, facadeBottomThickness(module, t)), system, slideSettings, t)
      : planOpeningFacades(module, scheme, drawerSetOpenings(module, project)[openingIndex], system, slideSettings, t);
    return plan.error ? [] : plan.fronts.map((front, index) => ({ width: plan.width, height: front.height, key: `${openingIndex ?? "all"}:${index + 1}` }));
  });
}

const SIDE_NAMES = { left: "левая", right: "правая" };
const BOTTOM_NAMES = { plinth: "Цоколь", strip: "Планка на уголке нижняя", panel: "Дно закрывное" };
const PLANK_NAMES = { ear: "Планка на уголке", return: "Планка в глубину", panel: "Боковая стенка" };

/** Все детали фасадной плоскости одного изделия: размеры готовые, без учёта кромки. */
export function combinaFrontParts(group, project, slideSettings) {
  const plan = planCombinaFronts(group, project.materialThickness_mm);
  if (!plan) return [...combinaPlateParts(group, project), ...combinaModuleParts(group, project, slideSettings)];
  const { outer, inner } = frontMaterials(plan.settings, project), { hinges } = combinaHinges(group, project, plan), parts = [];
  const push = (id, moduleId, name, width_mm, height_mm, material, scope, extra = {}) =>
    parts.push({ id, moduleId, name, width_mm: round1(width_mm), height_mm: round1(height_mm), qty: 1, material: material.label, cut: material.cut, scope, ...extra });
  const order = new Map();
  for (const front of plan.fronts) {
    const number = (order.get(front.moduleId) || 0) + 1;
    order.set(front.moduleId, number);
    const name = front.kind === "door" ? front.leaves > 2 ? `Дверь ${front.leaf + 1}` : `Дверь, петли ${front.hinge === "right" ? "справа" : "слева"}`
      : front.kind === "drawer" ? `Фасад ящика ${front.number}` : "Фасад глухой";
    push(`auto:${front.moduleId}:front:${number}`, front.moduleId, name, front.w, front.h, outer, "outer", { front, ...(front.shared ? { modules: front.modules } : {}), ...(hinges.has(front) ? { hinge: hinges.get(front) } : {}) });
  }
  for (const module of group.modules) innerFronts(module, project, slideSettings).forEach((front, index) =>
    push(`auto:${module.id}:front-inner:${front.key}`, module.id, `Внутренний фасад ящика ${index + 1}`, front.width, front.height, inner, "inner"));
  return [...parts, ...combinaPlateParts(group, project), ...combinaModuleParts(group, project, slideSettings)];
}

/**
 * Корпуса из фасадного материала: вставка в нишу или её облицовка. Полный набор
 * деталей корпуса, кроме ящиков и задника. cut: false — если фасады идут в общий
 * раскрой, эти детали уже есть там вместе с присадкой.
 */
function combinaModuleParts(group, project, slideSettings) {
  return group.columns.flatMap(column => column.cells).filter(cell => !cell.module.empty && isFrontMaterial(cell.module)).flatMap(cell => {
    const { label, thickness_mm: t } = moduleMaterial(cell.module, project), h = cell.module.height_mm;
    const places = { "Левая боковина": [0, 0, t, h], "Правая боковина": [cell.width - t, 0, t, h], "Крыша": [t, 0, cell.width - 2 * t, t], "Дно": [t, h - t, cell.width - 2 * t, t] };
    return calculateBaseDetails({ ...project, modules: [cell.module], customDetails: [] }, { drawerSlideSettings: slideSettings }).items
      .filter(part => part.partGroup !== DETAIL_GROUP_DRAWER && part.material === label)
      .map(part => {
        const place = places[part.partName];
        return { id: part.id, moduleId: cell.module.id, name: part.partName, width_mm: part.width_mm, height_mm: part.height_mm, qty: part.qty, material: label, cut: false, scope: "module",
          ...(place ? { at: { kind: "module", x: cell.x + place[0], y: cell.y + place[1], w: place[2], h: place[3] } } : {}) };
      });
  });
}

/**
 * Планки, боковые стенки и щиты. Есть и без настроенных фасадов. at — место на
 * виде спереди, по нему деталь подписывают на карте фасадов.
 */
export const combinaPlateParts = (group, project) => [...combinaTrimParts(group), ...combinaBoardParts(group, project)];

function combinaTrimParts(group) {
  const geometry = combinaTrimGeometry(group);
  if (!geometry) return [];
  const { name: material, thickness_mm: thickness, cut } = (sanitizeFrontSettings(group.fronts) ?? sanitizeFrontSettings({})).outer;
  const tops = group.skyline ?? group.columns, stepped = combinaTrimEdges(group.trim).stepped;
  const firstCell = column => column.cells.find(cell => !cell.module.empty)?.module.id ?? group.modules[0].id;
  let risers = 0;
  return geometry.entries.map(({ kind, x, y, w, h, at = 0, piece, depth, count, index }) => {
    const spec = geometry.sides[kind], flat = kind === "top" || kind === "bottom", owner = firstCell(kind === "right" ? tops.at(-1) : tops[at]);
    // Стенка или планка другой толщины режется из другого листа.
    const own = ["return", "panel"].includes(spec?.type) ? spec.thickness_mm : thickness;
    const width = flat && spec?.type === "panel" ? depth + (spec.over_mm ?? thickness) : spec?.type === "return" ? spec.size_mm : spec?.type === "panel" ? (piece?.depth ?? group.depth) + (spec.over_mm ?? thickness) : w;
    const id = flat && spec?.type === "panel" ? `${kind === "top" ? "roof" : "floor"}${index ? index + 1 : ""}` : kind === "bottom" ? spec.type : kind === "top" ? `top${stepped ? at + 1 : ""}` : kind === "riser" ? `riser${risers += 1}` : piece?.index ? `${kind}${piece.index + 1}` : kind;
    const place = !piece ? "" : piece.index === 0 ? " верхняя" : piece.index === piece.count - 1 ? " нижняя" : " средняя";
    const name = flat && spec ? (kind === "bottom" ? BOTTOM_NAMES[spec.type] : count > 1 ? `Крыша ${index === 0 ? "левая" : index === count - 1 ? "правая" : "средняя"}` : "Крыша") : spec ? `${PLANK_NAMES[spec.type]} ${SIDE_NAMES[kind]}${place}` : kind === "top" ? "Планка на уголке верхняя" : "Планка на уголке у ступени";
    return { id: `auto:${owner}:front-trim:${id}`, moduleId: owner, name, width_mm: round1(width), height_mm: round1(flat && spec?.type === "panel" ? w : h), qty: 1,
      material: `${material} ${round1(own)} мм`, cut, scope: "trim", at: { kind, x, y, w, h } };
  });
}

/** Глубина планки вместе с выносом до лица фасадов. */
export const boardDepth = (group, board) => round1(board.depth_mm + (board.board.flush && !combinaSetback(group, board) ? boardFrontThickness(group) : 0));
export const boardFrontThickness = group => (sanitizeFrontSettings(group.fronts) ?? sanitizeFrontSettings({})).outer.thickness_mm;

/** Планки между корпусами. Есть и у изделия, где фасады ещё не настроены. */
export function combinaBoardParts(group, project) {
  if (!group.boards) return [];
  const { outer } = sanitizeFrontSettings(group.fronts) ?? sanitizeFrontSettings({}), cells = group.columns.flatMap(column => column.cells);
  return cells.filter(cell => cell.module.board).map(cell => {
    const { board } = cell.module, whole = boardCell(cell), flat = board.dir === "h", thickness = flat ? cell.height : cell.width, body = board.material === "body";
    const beside = other => !other.module.empty && (flat ? near(cellEnd(cell), other.y) && overlapX(other, cell)
      : near(other.x, cell.x + cell.width) && other.y < cellEnd(cell) - 0.05 && cellEnd(other) > cell.y + 0.05);
    const owner = (cells.find(beside) ?? cells.find(other => !other.module.empty)).module.id;
    return { id: `auto:${owner}:board:${board.id}`, moduleId: owner, name: flat ? "Щит горизонтальный" : "Щит вертикальный",
      width_mm: boardDepth(group, cell.module), height_mm: round1(flat ? whole.width : cell.height), qty: 1,
      material: `${body ? "ЛДСП" : outer.name} ${round1(thickness)} мм`, cut: body || outer.cut, scope: "board",
      at: { kind: flat ? "board-h" : "board-v", x: whole.x, y: cell.y, w: whole.width, h: cell.height } };
  });
}

/** Одинаковые детали одной строкой — для карточки изделия и PDF. */
export function summarizeFrontParts(parts) {
  const rows = new Map();
  for (const part of parts) {
    const name = part.name.replace(/ \d+$/, ""), key = [part.material, name, part.width_mm, part.height_mm].join("|");
    const row = rows.get(key) ?? { name, width_mm: part.width_mm, height_mm: part.height_mm, qty: 0, material: part.material, scope: part.scope, modules: [] };
    row.qty += part.qty;
    for (const id of part.modules ?? [part.moduleId]) if (!row.modules.includes(id)) row.modules.push(id);
    rows.set(key, row);
  }
  return [...rows.values()];
}

/** Детали для раскроя: только те материалы, для которых он включён. */
export function frontCutParts(project, slideSettings) {
  if (!(project.modules || []).some(module => module.combina?.fronts) && !(project.combinaVoids || []).some(item => item.board)) return [];
  return collectCombinas(project.modules, project.combinaVoids)
    .flatMap(group => combinaFrontParts(group, project, slideSettings)).filter(part => part.cut);
}

/** Замечания, которые не мешают сохранить, но важны перед сборкой. */
export function combinaFrontNotes(group, project) {
  const plan = planCombinaFronts(group, project.materialThickness_mm);
  if (!plan) return [];
  const { inner } = frontMaterials(plan.settings, project), { hinges, notes: hingeNotes } = combinaHinges(group, project, plan), notes = [...plan.notes, ...hingeNotes];
  // За общей дверью ящикам мешают только петли на боковинах их же корпуса.
  const hinged = module => { const over = [...hinges].filter(([front]) => front.shared?.includes(module.id)); return !over.length || over.some(([, hinge]) => hinge.supports.includes(module.id)); };
  for (const module of group.modules) {
    if (!innerSets(module).length) continue;
    const front = moduleFront(module), depth = module.depth_mm - backDepthAllowance(project, module);
    if (front && ["doors", "joined"].includes(front.kind) && hinged(module)) notes.push({ moduleId: module.id, text: "внутренним ящикам нужны петли без захода двери в проём (155°) или фальшпанель у петель." });
    if ((module.drawers || []).some(drawer => drawer.facadeLink && drawer.depth_mm + inner.thickness_mm > depth))
      notes.push({ moduleId: module.id, text: `направляющая и внутренний фасад ${inner.thickness_mm} мм не помещаются в глубину ${round1(depth)} мм.` });
  }
  return notes;
}
