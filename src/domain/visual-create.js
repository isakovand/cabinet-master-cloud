import {
  combinaDraftOuterHeight, combinaOuterDimensions, combinaWidthWeight,
  distributeCombinaWidths, resizeDimension, sanitizeCombinaTrim, validateCombina
} from "./combina.js";
import { round1 } from "../utils.js";

// The presets describe complete, independent carcasses (not shared boards).
// Every column's rows are listed from the floor upwards.
export const VISUAL_CREATE_PRESETS = Object.freeze([
  { id: "one", label: "Один шкаф", shares: ["1"], rows: [[1]] },
  { id: "two", label: "2 колонки", shares: ["1/2", "1/2"], rows: [[1], [1]] },
  { id: "three", label: "3 колонки", shares: ["1/4", "1/2", "1/4"],
    rows: [[1400, 1400], [1800, 1000], [1300, 1500]] },
  { id: "loft", label: "С антресолью", shares: ["1/4", "1/2", "1/4"],
    rows: [[3, 1], [3, 1], [3, 1]] },
  { id: "tv", label: "ТВ-зона", shares: ["1/4", "1/2", "1/4"],
    rows: [[1], [1, 2, 1], [1]], openings: [[], [false, true, false], []] },
  { id: "custom", label: "Своя схема", shares: ["1"], rows: [[1]] }
]);

export const VISUAL_CREATE_DEFAULTS = Object.freeze({
  name: "Новое изделие", width: 1600, height: 2800, depth: 580,
  dimensionMode: "cabinet", preset: "three", baseMode: "legs",
  trimEnabled: false, trimSide: 30, trimTop: 30
});

const presetFor = id => VISUAL_CREATE_PRESETS.find(preset => preset.id === id) || VISUAL_CREATE_PRESETS[2];
const measure = value => Number.isFinite(Number(value)) && String(value).trim() !== ""
  ? round1(Number(value)) : 0;

export function buildVisualCreateDraft(options = {}) {
  const input = { ...VISUAL_CREATE_DEFAULTS, ...options };
  const preset = presetFor(input.preset);
  const baseMode = ["legs", "pads", "body"].includes(input.baseMode) ? input.baseMode : "legs";
  const dimensionMode = input.dimensionMode === "opening" ? "opening" : "cabinet";
  const shares = Array.isArray(input.shares) && input.shares.length === preset.shares.length
    ? input.shares.map(s => String(s ?? "").slice(0, 24)) : preset.shares;
  const draft = {
    name: String(input.name ?? "").trim().slice(0, 80),
    depth: measure(input.depth), width: 0, height: 0,
    columns: preset.rows.map((_, index) => ({
      width: 0, widthLocked: false, widthShare: shares[index],
      rows: [0], baseMode
    })),
    bottomUp: true, heightModel: "body", baseMode, dimensionMode, differentHeights: false
  };
  if (input.trimEnabled) draft.trim = {
    enabled: true, side_mm: measure(input.trimSide), top_mm: measure(input.trimTop), mode: "straight"
  };
  // The zero-height draft exposes exactly the existing base allowance. In
  // opening mode both it and the visual trim consume the supplied envelope.
  const zeroEnvelope = combinaOuterDimensions({
    width: 0, height: combinaDraftOuterHeight(draft), depth: draft.depth,
    trim: sanitizeCombinaTrim(draft.trim)
  });
  const subtract = dimensionMode === "opening";
  draft.width = round1(measure(input.width) - (subtract ? zeroEnvelope.width : 0));
  draft.height = round1(measure(input.height) - (subtract ? zeroEnvelope.height : 0));
  draft.columns.forEach((column, index) => {
    column.rows = resizeDimension(preset.rows[index], draft.height);
    if (preset.openings?.[index]?.some(Boolean)) column.emptyRows = preset.openings[index].slice();
  });
  distributeCombinaWidths(draft);
  return draft;
}

export function describeVisualCreate(options = {}, thickness = 17) {
  const draft = buildVisualCreateDraft(options);
  const errors = validateCombina(draft, thickness);
  const input = { ...VISUAL_CREATE_DEFAULTS, ...options };
  if (["width", "height", "depth"].some(key => measure(input[key]) <= 0 || measure(input[key]) > 100000)) {
    if (!errors.includes("Введите положительные габариты изделия.")) errors.unshift("Габариты изделия должны быть от 0,1 до 100000 мм.");
  }
  if (!draft.name) errors.unshift("Введите название изделия.");
  const openingCount = draft.columns.reduce((sum, col) =>
    sum + col.rows.filter((_, index) => col.emptyRows?.[index]).length, 0);
  const moduleCount = draft.columns.reduce((sum, col) => sum + col.rows.length, 0) - openingCount;
  const outer = combinaOuterDimensions({
    width: draft.width, height: combinaDraftOuterHeight(draft), depth: draft.depth, trim: draft.trim
  });
  return { draft, errors, outer, moduleCount, openingCount };
}

export function visualPresetShares(id) {
  return presetFor(id).shares.slice();
}

export function visualProportions(draft) {
  const weights = draft.columns.map(col => combinaWidthWeight(col.widthShare) || 1);
  const total = weights.reduce((sum, value) => sum + value, 0);
  return weights.map(value => value / total * 100);
}
