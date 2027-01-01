import { backDepthAllowance } from "./project.js";
import {
  DEFAULTS,
  DETAIL_GROUP_DRAWER,
  DETAIL_GROUP_HORIZONTAL,
  DETAIL_GROUP_OTHER,
  DETAIL_GROUP_VERTICAL
} from "../config.js";
import { clampNumber, positiveInteger, round1 } from "../utils.js";
import { calculateBaseDetails } from "./details.js";
import { calculateBottomDrillShapes, calculateShelfDrilling, hangerOpeningIndices } from "./drilling.js";
import { drillingFaces, hasSectionDrilling, partitionMachining } from "./section-shelves.js";
import { frontCutParts } from "./combina-fronts.js";
import { applyStripManualLayout } from "./strip-mixer.js";
import { planStrips } from "./strips.js";

const GROUPS = new Set([DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_VERTICAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER]);
const normalizeGroup = (value, fallback = DETAIL_GROUP_OTHER) => GROUPS.has(value) ? value : fallback;
const isBack = (item) => item.source === "generated" && item.partName === "Задняя стенка";
const workingDepth = (module, project) => Math.max(0, module.depth_mm - backDepthAllowance(project, module));

function normalizeCustomDetail(detail, index, project) {
  const partName = String(detail?.partName || `Одиночная деталь ${index + 1}`).trim() || `Одиночная деталь ${index + 1}`;
  return {
    id: String(detail?.id || `custom:${index + 1}`),
    source: "custom",
    moduleId: String(detail?.moduleId || "ручная").trim() || "ручная",
    partName,
    width_mm: round1(Math.max(0, clampNumber(detail?.width_mm, 0))),
    height_mm: round1(Math.max(0, clampNumber(detail?.height_mm, 0))),
    qty: positiveInteger(detail?.qty, 1),
    material: String(detail?.material || `ЛДСП ${round1(project.materialThickness_mm ?? DEFAULTS.materialThickness_mm)} мм`),
    partGroup: normalizeGroup(detail?.partGroup, DETAIL_GROUP_HORIZONTAL)
  };
}

function applyOverride(item, overrides) {
  const value = overrides?.[String(item.id)];
  if (!value) return item;
  return {
    ...item,
    width_mm: round1(Math.max(0.1, clampNumber(value.width_mm, 0.1))),
    height_mm: round1(Math.max(0.1, clampNumber(value.height_mm, 0.1))),
    qty: positiveInteger(value.qty, 1)
  };
}

function detailFilterKey(item) {
  if (item.source === "custom") return "custom";
  if (item.partGroup === DETAIL_GROUP_DRAWER) return "drawer";
  if (item.partGroup === DETAIL_GROUP_VERTICAL) return "vertical";
  return "horizontal";
}

function groupEnabled(item, filters) {
  if (isBack(item)) return true;
  return filters?.[detailFilterKey(item)] !== false;
}

function addPieces(collection, piece) {
  const qty = positiveInteger(piece.qty, 1);
  const copyCount = positiveInteger(piece.moduleCopyCount, 1);
  for (let index = 0; index < qty; index += 1) {
    collection.push({
      pieceInstanceId: `${String(piece.detailId)}:${index + 1}`,
      detailId: String(piece.detailId), material: piece.material,
      stripWidth_mm: round1(piece.stripWidth_mm), cutLength_mm: round1(piece.cutLength_mm),
      ...(piece.blumTandemSide ? { blumTandemSide: true } : {}),
      ...(piece.mirrored ? { mirrored: true } : {}),
      partName: piece.partName, moduleId: piece.moduleId,
      moduleWidth_mm: round1(Math.max(0, clampNumber(piece.moduleWidth_mm, 0))),
      moduleCopyCount: copyCount, moduleCopyIndex: copyCount > 1 ? index % copyCount + 1 : 1,
      partGroup: normalizeGroup(piece.partGroup),
      drillPoints: Array.isArray(piece.drillPoints) ? piece.drillPoints.map((point) => ({ x: round1(point.x), y: round1(point.y), ...(["guide","hanger"].includes(point.kind) ? { kind: point.kind } : {}) })) : [],
      drillShapes: Array.isArray(piece.drillShapes) ? piece.drillShapes.map((shape) => ({ ...shape })) : []
    });
  }
}

export function summarizeDetails(items) {
  const groups = new Map();
  items.forEach((item) => {
    const key = [item.material, item.width_mm, item.height_mm].join("|");
    if (groups.has(key)) groups.get(key).qty += item.qty;
    else groups.set(key, { material: item.material, width_mm: item.width_mm, height_mm: item.height_mm, qty: item.qty });
  });
  return Array.from(groups.values()).sort((a, b) => a.material === b.material
    ? (a.height_mm === b.height_mm ? b.width_mm - a.width_mm : b.height_mm - a.height_mm)
    : a.material.localeCompare(b.material, "ru"));
}

export function calculateExtendedDetails(project, options = {}) {
  const base = calculateBaseDetails(project, options);
  const modules = Array.isArray(project.modules) ? project.modules : [];
  const moduleById = new Map(modules.map((module) => [String(module.id), module]));
  const customDetails = Array.isArray(project.customDetails)
    ? project.customDetails.map((detail, index) => normalizeCustomDetail(detail, index, project))
    : [];
  customDetails.forEach((item) => {
    if (item.width_mm <= 0 || item.height_mm <= 0) base.warnings.push(`${item.moduleId}: ${item.partName} имеет нулевой размер.`);
  });
  // Внутренние фасады идут по длине полосы, как детали ящиков, остальные — вертикально.
  const frontItems = frontCutParts(project, options.drawerSlideSettings).map((part) => ({
    id: part.id, source: "generated", moduleId: part.moduleId, partName: part.name,
    partGroup: part.scope === "inner" ? DETAIL_GROUP_DRAWER : DETAIL_GROUP_VERTICAL,
    width_mm: part.width_mm, height_mm: part.height_mm, qty: part.qty, material: part.material
  }));
  const allItems = [
    ...frontItems.map((item) => applyOverride(item, project.detailOverrides)),
    ...base.items.filter((item) => !item.withFronts).map((item) => applyOverride(item, project.detailOverrides)),
    ...customDetails
  ].sort((a, b) => Number(isBack(a)) - Number(isBack(b)));
  const validIds = new Set(allItems.map((item) => String(item.id)));
  const validExcludedDetailIds = Array.isArray(project.excludedDetailIds)
    ? project.excludedDetailIds.map(String).filter((id) => validIds.has(id))
    : [];
  const excluded = new Set(validExcludedDetailIds);
  const activeItems = allItems.filter((item) => (isBack(item) || !excluded.has(String(item.id))) && groupEnabled(item, project.detailGroupEnabled));
  const stripPieces = [];
  const nestingPieces = [];

  activeItems.filter((item) => !isBack(item) && item.width_mm > 0 && item.height_mm > 0).forEach((item) => {
    const horizontal = [DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER].includes(item.partGroup);
    const module = moduleById.get(String(item.moduleId));
    const drilledSide = module && item.source === "generated" && ["Левая боковина", "Правая боковина"].includes(item.partName)
      && (module.shelves_count > 0 || hangerOpeningIndices(module).length || (module.shelfGuidesEnabled && module.shelfGuides?.length) || hasSectionDrilling(module));
    const partition = module && item.source === "generated" && item.partitionIndex ? partitionMachining(module, project, item.partitionIndex) : null;
    if (partition?.note) base.warnings.push(partition.note);
    const drillPoints = partition ? partition.points
      : !drilledSide ? []
      : hasSectionDrilling(module) ? drillingFaces(module, project).find((face) => face.title === item.partName).points
      : calculateShelfDrilling(module, project).points;
    const drillShapes = module && item.partName === "Дно" ? calculateBottomDrillShapes(module, item) : [];
    if (item.blumTandemSide) {
      // Ящик в раскрое повёрнут: X — высота боковины, Y — её длина.
      // Верхняя кромка паза находится в 29 мм от низа боковины.
      // Паз выходит на 3 мм за каждый торец детали.
      drillShapes.push({
        type: "roundedRect",
        x: round1(Math.max(0, item.height_mm - 29)), y: -3,
        width: 17.1, height: round1(item.width_mm + 6), radius: 0
      });
    }
    const piece = {
      detailId: item.id, moduleId: item.moduleId, material: item.material,
      stripWidth_mm: horizontal ? item.height_mm : item.width_mm,
      cutLength_mm: horizontal ? item.width_mm : item.height_mm,
      blumTandemSide: item.blumTandemSide,
      mirrored: partition?.mirrored,
      partName: item.partName, partGroup: item.partGroup,
      moduleWidth_mm: module?.width_mm || 0,
      moduleCopyCount: module && item.source === "generated" ? positiveInteger(module.qty, 1) : 1,
      drillPoints, drillShapes, qty: item.qty
    };
    addPieces(nestingPieces, piece);
    addPieces(stripPieces, {
      ...piece,
      stripWidth_mm: item.partName === "Полка" && module ? round1(workingDepth(module, project)) : piece.stripWidth_mm
    });
  });

  const automaticStripPlanning = planStrips(stripPieces, project.strip);
  const manualStripPlanning = applyStripManualLayout(stripPieces, project.strip, project.stripManualLayout);
  const stripPlanning = project.stripManualLayout && manualStripPlanning.applicable
    ? { ...automaticStripPlanning, ...manualStripPlanning, mode: "manual" }
    : automaticStripPlanning;
  const stripManualLayoutStatus = project.stripManualLayout
    ? { valid: manualStripPlanning.valid, applicable: manualStripPlanning.applicable, errors: manualStripPlanning.errors }
    : { valid: true, applicable: true, errors: [] };
  if (!stripManualLayoutStatus.valid) {
    base.warnings.push(stripManualLayoutStatus.applicable
      ? "Ручная компоновка содержит ошибки. Проверьте переполнение полос и детали в буфере перед распилом."
      : "Ручная компоновка больше не соответствует проекту и временно не используется. Откройте «Миксер» и сохраните новую схему.");
  }
  return {
    items: activeItems,
    allItems,
    summary: summarizeDetails(activeItems),
    warnings: base.warnings,
    stripPieces,
    nestingPieces,
    stripPlanning,
    stripManualLayoutStatus,
    normalizedCustomDetails: customDetails,
    validExcludedDetailIds
  };
}
