// «Ящики с фасадами»: facades, guide axes and drawers are built in one step and
// stay connected through drawer.facadeLink.guide (the id of the guide a facade owns).
import { moduleThickness } from "./cabinet-base.js";
import { DRAWER_SLIDE_BLUM_TANDEM, DRAWER_TYPE_BLUM_TANDEM, DRAWER_TYPE_REAR_300 } from "../config.js";
import { round1 } from "../utils.js";
import { calculateDrawerParts } from "./details.js";
import { calculateShelfDrilling, hangerOpeningIndices, shelfOpeningsFromMarks } from "./drilling.js";
import { drawerSectionIndex, drawerSectionProblem, drawerSpace, sectionLayout, sectionShelfProblems } from "./section-shelves.js";
import { drawerFloorOffset, drawerGuideSlots } from "./drawer-guides.js";
import {
  FACADE_GAP_MM, clashingGuideIds, combineOpeningGuides, copyFacades, copyOpeningFacades, distributeFacades, facadeAxisRule,
  facadeBottomThickness, facadeFrameHeight, planFacades, planOpeningFacades, presetFacades, renameModuleGuides
} from "./facades.js";
import {
  backDepthAllowance, defaultDrawerSlideLength, drawerQuantity, drawerSlideBaseSystem, moduleSupportsDrawers
} from "./project.js";
import { guidePatternMode } from "./slide-hole-patterns.js";

export const DRAWER_SET_MAX = 5;
const LOW_FRONT_MM = 140;
const TANDEM_MIN_MM = 30, TANDEM_MAX_MM = 150;
const SIDE_LABELS = { low: "низкий", medium: "средний", high: "высокий", [DRAWER_TYPE_REAR_300]: "300 мм" };

const clone = value => JSON.parse(JSON.stringify(value));
const guideY = (module, guide) => round1(guide.edge === "bottom" ? module.height_mm - guide.axisOffset_mm : guide.axisOffset_mm);
const topDown = module => [...(module.shelfGuides || [])].sort((a, b) => guideY(module, a) - guideY(module, b));
const mm = value => String(round1(value)).replace(".", ",");

export function drawerSideLabel(drawer) {
  return drawer.type === DRAWER_TYPE_BLUM_TANDEM ? `${mm(drawer.height_mm)} мм` : SIDE_LABELS[drawer.type] || String(drawer.type);
}

export function drawerSetOpenings(module, project) {
  return shelfOpeningsFromMarks(module, project.materialThickness_mm, calculateShelfDrilling(module, project).marksTop);
}

function frame(module, project, openingIndex, inset) {
  const t = moduleThickness(module, project);
  const opening = Number.isInteger(openingIndex) ? drawerSetOpenings(module, project)[openingIndex] : null;
  return { t, bottom: opening ? t : facadeBottomThickness(module, t), height: facadeFrameHeight(module, { inset }, t, opening) };
}

/** Reveals above the top front, between fronts and below the lowest one. gap is null when rows differ. */
export function schemeGaps(scheme) {
  const between = scheme.rows.slice(0, -1).map(row => row.gap);
  return { top: scheme.top, gap: between.every(gap => gap === between[0]) ? between[0] ?? scheme.rows[0].gap ?? FACADE_GAP_MM : null, bottom: scheme.bottom };
}

/** Sets only the given reveals. Fronts give up or take the height, so one of them has to be free. */
export function setSchemeGaps(scheme, { top, gap, bottom } = {}) {
  const { top: currentTop } = scheme;
  // The typed reveals must stay exact, so the free fronts absorb the remainder.
  for (const key of ["referenceEdge", "autoGap", "equalFreeHeights"]) delete scheme[key];
  scheme.top = scheme.autoGapTarget = Number.isFinite(top) ? round1(top) : currentTop;
  if (Number.isFinite(bottom)) scheme.bottom = round1(bottom);
  if (Number.isFinite(gap)) scheme.rows.forEach(row => { row.gap = round1(gap); });
  if (scheme.rows.every(row => row.locked)) scheme.rows.reduce((best, row) => row.height > best.height ? row : best).locked = false;
  return scheme;
}

/** The reveals last used in this project for the same kind of fronts, else the usual ones. */
export function defaultDrawerSetGaps(project, inset) {
  for (const module of [...(project.modules || [])].reverse()) {
    if (!(module.drawers || []).some(drawer => drawer.facadeLink)) continue;
    const scheme = [module.facadeScheme, ...Object.values(module.openingFacadeSchemes || {})]
      .find(item => item?.rows?.length > 1 && (item.inset === true) === inset);
    const gaps = scheme && schemeGaps(scheme);
    if (gaps && Object.values(gaps).every(Number.isFinite)) return gaps;
  }
  return { top: 4, gap: FACADE_GAP_MM, bottom: inset ? 2 : 0 };
}

/** Scheme for the wizard. Unlocked rows share whatever height is left. */
export function drawerSetScheme(module, project, { openingIndex = null, count = 3, picture = "equal", inset = openingIndex !== null, offsets = null, gaps = null } = {}) {
  const { t, bottom, height } = frame(module, project, openingIndex, inset);
  const scheme = presetFacades(height, Array(count).fill(1), { inset, thickness: t, bottomThickness: bottom });
  setSchemeGaps(scheme, { top: 4, ...gaps });
  scheme.rows.forEach(row => { row.locked = false; });
  distributeFacades(scheme, height, t, bottom);
  if (picture === "low-top" && count > 1) {
    const total = scheme.rows.reduce((sum, row) => sum + row.height, 0);
    const low = Math.round(Math.max(LOW_FRONT_MM, total / (2 * count - 1)));
    if (low < total / count) Object.assign(scheme.rows[0], { height: low, locked: true });
  }
  if (offsets) scheme.rows.forEach((row, index) => { row.offset = index === count - 1 ? offsets.last : offsets.next; });
  return distributeFacades(scheme, height, t, bottom);
}

/** Fixes one front. If nothing else is free, a neighbour takes up the difference. */
export function setFrontHeight(scheme, index, value) {
  const rows = scheme.rows;
  if (!rows[index]) return scheme;
  Object.assign(rows[index], { height: round1(value), locked: true });
  if (rows.length > 1 && rows.every(row => row.locked)) rows[index + 1 < rows.length ? index + 1 : index - 1].locked = false;
  return scheme;
}

export function fitDrawerSetScheme(module, project, openingIndex, scheme) {
  const { t, bottom, height } = frame(module, project, openingIndex, scheme.inset === true);
  return distributeFacades(scheme, height, t, bottom);
}

function planScheme(module, project, settings, openingIndex, scheme) {
  const system = project.drawerSlideSystem, t = moduleThickness(module, project);
  if (openingIndex !== null) {
    return planOpeningFacades(module, scheme, drawerSetOpenings(module, project)[openingIndex], system, settings, t);
  }
  return planFacades(module, fitDrawerSetScheme(module, project, null, scheme), system, settings, t);
}

function planProblem(plan, scheme) {
  if (scheme.rows.some(row => !row.locked && !(row.height > 0))) return "Фасады не помещаются по высоте. Уменьшите заданные высоты или количество.";
  if (plan.error) return plan.error;
  return plan.ready || !plan.guides.length ? "" : "Ось направляющей выходит за границу фасада. Увеличьте высоту фасада или измените отступ оси.";
}

function boxHeight(module, project, settings, drawer) {
  const parts = calculateDrawerParts(drawerSpace(module, project.materialThickness_mm).width, drawer, project.drawerSlideSystem, settings);
  if (parts.isBlumTandem) return parts.sideHeight;
  const side = settings?.[drawer.type === "low" ? "lowSideMm" : drawer.type === "medium" ? "mediumSideMm" : "highSideMm"];
  return round1(Math.max(parts.rearHeight + project.materialThickness_mm, Number.isFinite(side) ? side : 0));
}

// A box taller than its own front would hit the front above when it slides out.
function boxLimit(module, project, settings, slot, front) {
  if (!front) return slot.available;
  const floor = module.height_mm - slot.axis + drawerFloorOffset(project.drawerSlideSystem, settings);
  return round1(Math.min(slot.available, floor - front.top));
}

function tallestSide(module, project, settings, limit, tandem) {
  if (tandem) return limit < TANDEM_MIN_MM ? null : { type: DRAWER_TYPE_BLUM_TANDEM, height_mm: Math.floor(Math.min(TANDEM_MAX_MM, limit)) };
  const system = String(project.drawerSlideSystem);
  const types = system.startsWith("custom:") || drawerSlideBaseSystem(system) === "grass" ? ["high", "medium", "low"] : ["high", "low"];
  const fitting = types.map(type => ({ type, box: boxHeight(module, project, settings, { type, depth_mm: 500 }) }))
    .filter(item => item.box <= limit).sort((a, b) => b.box - a.box)[0];
  return fitting ? { type: fitting.type } : null;
}

function noSideMessage(module, project, settings, limit, index, tandem) {
  const need = tandem ? TANDEM_MIN_MM : boxHeight(module, project, settings, { type: "low", depth_mm: 500 });
  return `Ящик ${index + 1}: для самого низкого борта не хватает ${mm(need - limit)} мм высоты.`;
}

function slideDepth(module, project) {
  const depth = module.depth_mm - backDepthAllowance(project, module);
  // The Grass pattern needs 3 mm behind the slide.
  return defaultDrawerSlideLength(module.type, guidePatternMode(module.shelfGuidePattern) === "manual" ? depth : depth - 2.95,
    drawerSlideBaseSystem(project.drawerSlideSystem));
}

/** Section shelves standing in the same part as the drawers. */
const drawerShelves = (module, project) => sectionLayout(module, project.materialThickness_mm)[drawerSectionIndex(module)]?.marks || [];

function setKey(module, project) {
  const text = JSON.stringify([
    module.type, module.height_mm, round1(module.depth_mm - backDepthAllowance(project, module)), moduleThickness(module, project),
    project.drawerSlideSystem, facadeBottomThickness(module, moduleThickness(module, project)),
    drawerSetOpenings(module, project).map(opening => [opening.start, opening.end]),
    copyFacades(module.facadeScheme), copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count),
    // Added only when present, so the keys of ordinary cabinets stay valid.
    ...(drawerShelves(module, project).length ? [drawerShelves(module, project)] : [])
  ]);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}

/** What the finished set would replace in this module. */
export function drawerSetReplaces(module, project, openingIndex = null) {
  const opening = openingIndex === null ? null : drawerSetOpenings(module, project)[openingIndex];
  const inside = y => !opening || (y >= opening.start && y <= opening.end);
  const sorted = topDown(module), aligned = isAligned(module);
  return {
    guides: sorted.filter(guide => inside(guideY(module, guide))).length,
    drawers: aligned ? sorted.filter(guide => inside(guideY(module, guide))).length
      : (module.drawers || []).reduce((sum, drawer) => sum + drawerQuantity(drawer), 0),
    otherSchemes: opening ? !!module.facadeScheme : Object.keys(module.openingFacadeSchemes || {}).length > 0
  };
}

const isAligned = module => (module.drawers || []).length === (module.shelfGuides || []).length
  && module.drawers.every(drawer => drawerQuantity(drawer) === 1);

/** Returns a complete replacement module, or a readable error. Never edits its input. */
export function buildDrawerSet(module, project, settings, { openingIndex = null, scheme, idPrefix = "set" } = {}) {
  if (!moduleSupportsDrawers(module)) return { error: "Для этого типа модуля ящики не предусмотрены." };
  if (drawerSectionProblem({ ...module, drawers: [{}] })) return { error: "В модуле есть перегородка. Выберите часть, в которой стоят ящики." };
  const { bottomWidth } = calculateDrawerParts(drawerSpace(module, project.materialThickness_mm).width, { type: project.drawerSlideSystem === DRAWER_SLIDE_BLUM_TANDEM ? DRAWER_TYPE_BLUM_TANDEM : "low", depth_mm: 500, height_mm: 150 }, project.drawerSlideSystem, settings);
  if (!(bottomWidth > 0)) return { error: "Эта часть слишком узкая для ящика." };
  module = clone(module);
  repairOpeningLinks(module, project, settings);
  const next = clone(module);
  const opening = openingIndex === null ? null : drawerSetOpenings(module, project)[openingIndex];
  if (openingIndex !== null && !opening) return { error: "Выбранного проёма больше нет." };
  if (hangerOpeningIndices(module).some(index => openingIndex === null || index === openingIndex))
    return { error: "Здесь установлена штанга. Уберите её или выберите другой проём." };
  const draft = copyFacades(scheme);
  const plan = planScheme(module, project, settings, openingIndex, draft);
  const problem = planProblem(plan, draft);
  if (problem) return { error: problem, plan: plan.error ? null : plan };
  const fail = error => ({ error, plan });
  const depth = slideDepth(module, project);
  if (depth === null) return fail("Глубины корпуса не хватает для самой короткой направляющей.");

  const kept = new Map(isAligned(module) ? topDown(module).map((guide, index) => [guideY(module, guide), module.drawers[index]]) : []);
  let renamed = new Map();
  if (opening) {
    delete next.facadeScheme;
    next.openingFacadeSchemes = { ...copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count), [openingIndex]: draft };
    // Only position decides what is replaced: names may be out of date. Leaving the old
    // axes out also drops hole positions typed for the slides being replaced.
    const outside = (module.shelfGuidesEnabled ? module.shelfGuides || [] : [])
      .filter(guide => guideY(module, guide) < opening.start || guideY(module, guide) > opening.end);
    renamed = clashingGuideIds(outside, plan.guides);
    next.shelfGuides = combineOpeningGuides({ ...module, shelfGuides: outside }, opening, plan);
  } else {
    delete next.openingFacadeSchemes;
    next.facadeScheme = draft;
    next.shelfGuides = plan.guides;
  }
  next.shelfGuidesEnabled = true;

  const tandem = project.drawerSlideSystem === DRAWER_SLIDE_BLUM_TANDEM;
  const fronts = plan.fronts.filter(front => front.guide);
  const created = new Map(plan.guides.map((guide, index) => [guide.id, fronts[index]]));
  const drawers = [];
  for (const guide of topDown(next)) {
    if (created.has(guide.id)) drawers.push({ id: `drawer-${idPrefix}-${drawers.length + 1}`, depth_mm: depth, height_mm: TANDEM_MAX_MM,
      type: tandem ? DRAWER_TYPE_BLUM_TANDEM : "low", qty: 1, facadeLink: { guide: guide.id } });
    else if (kept.has(guideY(next, guide))) {
      const drawer = clone(kept.get(guideY(next, guide)));
      // Its whole-cabinet scheme is gone, or its axis no longer belongs to a known facade.
      if (module.facadeScheme || renamed.has(drawer.facadeLink?.guide)) delete drawer.facadeLink;
      drawers.push(drawer);
    }
    else return fail("В других проёмах ящики не совпадают с присадкой. Сначала нажмите «Взять из присадки» или соберите набор там.");
  }
  // Same ids may survive a rebuild of a neighbouring opening.
  // Existing drawers keep theirs, because excluded details refer to them.
  const isNew = drawer => created.has(drawer.facadeLink?.guide);
  const used = new Set(drawers.filter(drawer => !isNew(drawer)).map(drawer => drawer.id));
  drawers.forEach((drawer, index) => {
    if (isNew(drawer)) {
      while (used.has(drawer.id)) drawer.id += "-x";
      used.add(drawer.id);
    }
    drawer.order = index + 1;
  });
  next.drawers = drawers;
  const { slots, error } = drawerGuideSlots(next, project, settings);
  if (error) return fail(error);
  if (slots.length !== drawers.length) return fail("Две направляющие оказались на одной высоте. Проверьте присадку.");
  for (const [index, drawer] of drawers.entries()) {
    const front = created.get(drawer.facadeLink?.guide);
    if (!front) continue;
    const limit = boxLimit(next, project, settings, slots[index], front);
    const side = tallestSide(next, project, settings, limit, tandem);
    if (!side) return fail(noSideMessage(next, project, settings, limit, index, tandem));
    Object.assign(drawer, side);
  }
  next.drawerSetKey = setKey(next, project);
  return { module: next, plan, drawers: drawers.filter(drawer => created.has(drawer.facadeLink?.guide)) };
}

function linkedFronts(module, project, settings) {
  const scopes = module.facadeScheme ? [[null, module.facadeScheme]]
    : Object.entries(module.openingFacadeSchemes || {}).map(([index, scheme]) => [Number(index), scheme]);
  const fronts = new Map(), errors = [];
  for (const [openingIndex, source] of scopes) {
    const scheme = copyFacades(source);
    if (!scheme) continue;
    const plan = planScheme(module, project, settings, openingIndex, scheme);
    const problem = planProblem(plan, scheme);
    if (problem) { errors.push(problem); continue; }
    const rows = plan.fronts.map((front, row) => ({ ...front, row })).filter(front => front.guide);
    plan.guides.forEach((guide, index) => fronts.set(guide.id, { ...rows[index], openingIndex, scheme, guideCount: plan.guides.length }));
  }
  return { fronts, error: errors[0] || "" };
}

// Projects saved before openings were renumbered together with their axes: a facade
// whose axis is exactly where a linked axis stands is the facade of that drawer.
function repairOpeningLinks(module, project, settings) {
  if (module.facadeScheme || !(module.drawers || []).some(drawer => drawer.facadeLink)) return;
  const { fronts, error } = linkedFronts(module, project, settings);
  if (error) return;
  const byAxis = new Map([...fronts].map(([id, front]) => [front.axis, id])), names = new Map();
  for (const drawer of module.drawers) {
    if (!drawer.facadeLink) continue;
    const id = drawer.facadeLink.guide, guide = module.shelfGuides.find(item => item.id === id);
    const actual = guide && byAxis.get(round1(module.height_mm - guideY(module, guide)));
    if (!actual) return;
    if (actual !== id) names.set(id, actual);
  }
  const ids = module.shelfGuides.map(guide => names.get(guide.id) || guide.id);
  if (new Set(ids).size === ids.length) renameModuleGuides(module, names);
}

const guideScope = id => String(id).replace(/-\d+$/, "");

/** Moves linked axes and drawers after a facade, cabinet or material change. */
export function relinkDrawerSet(module, project, settings, { force = false } = {}) {
  const linked = (module.drawers || []).filter(drawer => drawer.facadeLink);
  if (!linked.length) return { changed: false };
  const custom = String(project.drawerSlideSystem).startsWith("custom:");
  if (custom && !settings) return { changed: false }; // The account library has not loaded yet.
  if (!force && module.drawerSetKey === setKey(module, project)) return { changed: false };
  if (!module.facadeScheme && !Object.keys(module.openingFacadeSchemes || {}).length) {
    linked.forEach(drawer => { delete drawer.facadeLink; });
    delete module.drawerSetKey;
    return { changed: true };
  }
  const fail = error => ({ changed: false, error });
  if (!module.shelfGuidesEnabled) return fail("Направляющие выключены в разделе «Присадка».");
  if (!isAligned(module)) return fail("Количество ящиков и осей не совпадает.");
  const next = clone(module);
  repairOpeningLinks(next, project, settings);
  const { fronts, error: planError } = linkedFronts(next, project, settings);
  if (planError) return fail(planError);
  const before = topDown(next).map(guide => guide.id);
  for (const drawer of next.drawers) {
    if (!drawer.facadeLink) continue;
    const id = drawer.facadeLink.guide;
    const front = fronts.get(id), guide = next.shelfGuides.find(item => item.id === id);
    if (!front || !guide || front.guideCount !== next.shelfGuides.filter(item => guideScope(item.id) === guideScope(id)).length)
      return fail("Количество фасадов изменилось. Соберите набор заново кнопкой «Ящики с фасадами».");
    Object.assign(guide, { edge: "bottom", axisOffset_mm: front.axis });
    if (front.openingIndex === null) next.facadeScheme = front.scheme;
    else next.openingFacadeSchemes[front.openingIndex] = front.scheme;
  }
  if (topDown(next).some((guide, index) => guide.id !== before[index])) return fail("Оси направляющих поменялись местами. Проверьте несвязанные ящики.");
  const depth = slideDepth(next, project);
  if (depth === null) return fail("Глубины корпуса не хватает для самой короткой направляющей.");
  const tandem = project.drawerSlideSystem === DRAWER_SLIDE_BLUM_TANDEM;
  next.drawers.forEach(drawer => { if (drawer.facadeLink && drawer.facadeLink.depth !== false) drawer.depth_mm = depth; });
  const { slots, error } = drawerGuideSlots(next, project, settings);
  if (error) return fail(error);
  if (slots.length !== next.drawers.length) return fail("Две направляющие оказались на одной высоте.");
  for (const [index, drawer] of next.drawers.entries()) {
    if (!drawer.facadeLink || drawer.facadeLink.side === false) continue;
    const limit = boxLimit(next, project, settings, slots[index], fronts.get(drawer.facadeLink.guide));
    const side = tallestSide(next, project, settings, limit, tandem);
    if (!side) return fail(noSideMessage(next, project, settings, limit, index, tandem));
    Object.assign(drawer, side);
  }
  next.drawerSetKey = setKey(next, project);
  applyDrawerSet(module, next);
  return { changed: true };
}

export function applyDrawerSet(module, next) {
  for (const key of ["facadeScheme", "openingFacadeSchemes", "shelfGuides", "shelfGuidesEnabled", "drawers", "drawerSetKey", "drawerSection"]) {
    if (next[key] === undefined) delete module[key];
    else module[key] = next[key];
  }
}

/** Per-drawer facade, link state and the side that would fit. */
export function describeDrawerSet(module, project, settings, slots) {
  const drawers = module.drawers || [];
  if (!isAligned(module) || !module.shelfGuidesEnabled) return drawers.map(() => ({}));
  const guides = topDown(module), { fronts } = linkedFronts(module, project, settings);
  return drawers.map((drawer, index) => {
    const front = fronts.get(guides[index].id);
    const slot = slots?.length === drawers.length ? slots[index] : null;
    const linked = !!drawer.facadeLink && drawer.facadeLink.guide === guides[index].id;
    const info = { ...(front ? { facade: { height: front.height, linked } } : {}) };
    if (slot) {
      const limit = boxLimit(module, project, settings, slot, linked ? front : null);
      if (boxHeight(module, project, settings, drawer) > limit) {
        info.tooTall = true;
        info.suggestion = tallestSide(module, project, settings, limit, drawer.type === DRAWER_TYPE_BLUM_TANDEM);
      }
    }
    return info;
  });
}

export function changeLinkedFacadeHeight(module, project, settings, drawerIndex, height) {
  if (!Number.isFinite(height) || height <= 0) return "Введите высоту фасада больше нуля.";
  const link = module.drawers?.[drawerIndex]?.facadeLink;
  const draft = clone(module);
  const front = link && linkedFronts(draft, project, settings).fronts.get(link.guide);
  if (!front) return "Фасад этого ящика не найден.";
  if (front.height === round1(height)) return true;
  setFrontHeight(front.scheme, front.row, height);
  if (front.openingIndex === null) draft.facadeScheme = front.scheme;
  else draft.openingFacadeSchemes[front.openingIndex] = front.scheme;
  const result = relinkDrawerSet(draft, project, settings, { force: true });
  if (result.error) return result.error;
  applyDrawerSet(module, draft);
  return true;
}

/** Facade schemes that own linked drawers, with their current reveals. */
export function linkedGapScopes(module, project) {
  const linked = new Set((module.drawers || []).filter(drawer => drawer.facadeLink).map(drawer => guideScope(drawer.facadeLink.guide)));
  if (module.facadeScheme) return linked.has("facade") ? [{ openingIndex: null, count: module.facadeScheme.rows.length,
    gaps: schemeGaps(fitDrawerSetScheme(module, project, null, copyFacades(module.facadeScheme))) }] : [];
  return Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count))
    .filter(([index]) => linked.has(`facade-opening-${index}`))
    .map(([index, scheme]) => ({ openingIndex: Number(index), count: scheme.rows.length,
      gaps: schemeGaps(fitDrawerSetScheme(module, project, Number(index), scheme)) }));
}

export function changeLinkedGaps(module, project, settings, openingIndex, gaps) {
  if (Object.values(gaps).some(value => !Number.isFinite(value) || value < 0)) return "Введите зазор: ноль или больше.";
  const draft = clone(module);
  const scheme = openingIndex === null ? draft.facadeScheme : draft.openingFacadeSchemes?.[openingIndex];
  if (!scheme) return "Схема фасадов не найдена.";
  setSchemeGaps(fitDrawerSetScheme(draft, project, openingIndex, scheme), gaps);
  const result = relinkDrawerSet(draft, project, settings, { force: true });
  if (result.error) return result.error;
  applyDrawerSet(module, draft);
  return true;
}

export function setDrawerFacadeLink(module, project, settings, drawerIndex, enabled) {
  const draft = clone(module), drawer = draft.drawers?.[drawerIndex];
  if (!drawer) return "Ящик не найден.";
  delete drawer.facadeLink;
  if (enabled) {
    if (!isAligned(draft)) return "Количество ящиков и осей не совпадает.";
    drawer.facadeLink = { guide: topDown(draft)[drawerIndex].id };
    const result = relinkDrawerSet(draft, project, settings, { force: true });
    if (result.error) return result.error;
  }
  applyDrawerSet(module, draft);
  return true;
}

/** Axes edited by hand win: those drawers leave the set and keep the manual axis. */
export function releaseMovedDrawers(module, project, settings) {
  if (!(module.drawers || []).some(drawer => drawer.facadeLink)) return;
  const { fronts, error } = linkedFronts(module, project, settings);
  if (error) return;
  for (const drawer of module.drawers) {
    if (!drawer.facadeLink) continue;
    const guide = (module.shelfGuides || []).find(item => item.id === drawer.facadeLink.guide), front = fronts.get(drawer.facadeLink.guide);
    if (!guide || !front || guideY(module, guide) !== round1(module.height_mm - front.axis)) delete drawer.facadeLink;
  }
}

/** Removes the drawer with its axis. The front stays as a plain front without a slide. */
export function removeLinkedDrawer(module, project, settings, drawerIndex) {
  const link = module.drawers?.[drawerIndex]?.facadeLink;
  const front = link && linkedFronts(module, project, settings).fronts.get(link.guide);
  module.drawers.splice(drawerIndex, 1);
  if (!front) return;
  const scheme = front.openingIndex === null ? module.facadeScheme : module.openingFacadeSchemes[front.openingIndex];
  scheme.rows[front.row].guide = false;
  const scope = guideScope(link.guide), removed = Number(link.guide.slice(scope.length + 1));
  const rename = id => {
    const number = guideScope(id) === scope ? Number(String(id).slice(scope.length + 1)) : 0;
    return number > removed ? `${scope}-${number - 1}` : id;
  };
  module.shelfGuides = module.shelfGuides.filter(guide => guide.id !== link.guide).map(guide => ({ ...guide, id: rename(guide.id) }));
  module.drawers.forEach(drawer => { if (drawer.facadeLink) drawer.facadeLink = { ...drawer.facadeLink, guide: rename(drawer.facadeLink.guide) }; });
}

export function needsAxisOffset(project, settings) {
  return !facadeAxisRule(project.drawerSlideSystem, settings);
}

/** Wrong part sizes: these block every cutting file, not only the drilling layer. */
export function drawerSectionProblems(module, project, settings) {
  const missing = drawerSectionProblem(module);
  if (missing) return [missing];
  if (drawerSectionIndex(module) === null) return [];
  const { width } = drawerSpace(module, project.materialThickness_mm);
  return (module.drawers || []).some(drawer => !(calculateDrawerParts(width, drawer, project.drawerSlideSystem, settings).bottomWidth > 0))
    ? [`Часть ${drawerSectionIndex(module) + 1} слишком узкая для ящика.`] : [];
}

/** Why this module's stored holes must not reach a CNC file, or "" when they are current. */
export function drillingExportProblems(module, project, settings) {
  const drilling = calculateShelfDrilling(module, project);
  const problems = [drilling.guidePatternError, drilling.hangerError, ...drawerSectionProblems(module, project, settings), ...sectionShelfProblems(module, project)];
  if (module.drawers?.length && drawerShelves(module, project).length) problems.push(drawerGuideSlots(module, project, settings).error);
  if ((module.drawers || []).some(drawer => drawer.facadeLink) && module.drawerSetKey !== setKey(module, project)) {
    // A failed recalculation leaves the previous axes in place.
    if (String(project.drawerSlideSystem).startsWith("custom:") && !settings) {
      problems.push("Настройки направляющих ещё не загружены, поэтому присадку ящиков нельзя пересчитать.");
    } else {
      const { error } = relinkDrawerSet(clone(module), project, settings);
      problems.push(error ? `Ящики не пересчитаны вместе с фасадами, в присадке остались прежние отверстия. ${error}`
        : "Присадка ящиков изменилась после расчёта раскладки. Обновите страницу и повторите экспорт.");
    }
  } else if (module.shelfGuidesEnabled && module.shelfGuides?.length) {
    for (const [index, scheme] of Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count))) {
      const { error } = planScheme(module, project, settings, Number(index), scheme);
      if (error) problems.push(`Проём ${Number(index) + 1}: ${error}`);
    }
  }
  return problems.filter(Boolean);
}
