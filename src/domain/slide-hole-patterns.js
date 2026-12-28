import { DRAWER_SLIDE_BLUM_TANDEM, DRAWER_TYPE_BLUM_TANDEM } from "../config.js";
import { drawerQuantity, drawerSlideBaseSystem } from "./project.js";
import { round1 } from "../utils.js";

// GRASS Nova Pro One Single Set 40 kg, drawing 121830, p. 2.
// Scala S16/S19, p. 31: 450–600 mm use the same four marked holes for 40 and 70 kg.
// For 650 mm there is no corresponding 40 kg row, so it is not an automatic option.
// https://mediacenter.grass.eu/Produktkataloge/Nova_Pro_Scala/EN/31/
// x values are absolute from the front cabinet edge (KV).
// https://www.grass.eu/fileadmin/user_upload/grass.eu/Downloads/Nova_Pro_One/MA_121830_Nova_Pro_One_Single_Set.pdf#page=2
const GRASS_40_KG = new Map([
  [270, [37, 69, 197, 229]],
  [300, [37, 69, 261, 293]],
  [350, [37, 69, 261, 293]],
  [400, [37, 69, 261, 293]],
  [450, [37, 69, 325, 357]],
  [500, [37, 69, 325, 357]],
  [550, [37, 69, 325, 357]],
  [600, [37, 69, 325, 357]]
]);
export const GRASS_40_PATTERN = "grass-40";
export const guidePatternMode = value => value === GRASS_40_PATTERN ? value : "manual";

export function parseGuideHoleOverride(value) {
  const values = Array.isArray(value) ? value : String(value ?? "").trim().split(/[;,\s]+/).filter(Boolean);
  if (!values.length) return [];
  if (values.some(entry => !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(entry)) || !Number.isFinite(Number(entry)))) return null;
  return [...new Set(values.map(entry => round1(Number(entry))))].sort((a, b) => a - b);
}

export function slideHolePattern(mode, lengthMm) {
  const positions = mode === GRASS_40_PATTERN && GRASS_40_KG.get(lengthMm);
  if (!positions) return null;
  // Shop setting (not a GRASS load rating): retain two front fixings and
  // the farthest rear fixing on the shorter rails.
  return lengthMm <= 400 ? [positions[0], positions[1], positions[3]] : [...positions];
}

export function planGuideHolePattern({ mode, guides, drawers, slideSystem, width, height }) {
  const failure = error => ({ error, rows: [] });
  if (slideSystem === DRAWER_SLIDE_BLUM_TANDEM || drawerSlideBaseSystem(slideSystem) !== "grass") {
    return failure("Этот шаблон присадки предназначен для Grass. Выберите направляющие Grass или ручную присадку.");
  }
  const count = drawers.reduce((total, drawer) => total + drawerQuantity(drawer), 0);
  if (!count || count !== guides.length) {
    return failure(`В авто-присадке нужна одна ось на ящик: ящиков ${count}, осей ${guides.length}.`);
  }
  const sorted = guides.map((guide, index) => ({
    index, override: parseGuideHoleOverride(guide.holePositions_mm), y: round1(guide.edge === "bottom" ? height - guide.axisOffset_mm : guide.axisOffset_mm)
  })).sort((a, b) => a.y - b.y);
  if (new Set(sorted.map(row => row.y)).size !== sorted.length) {
    return failure("Две направляющие на одной высоте. Задайте отдельную ось для каждого ящика.");
  }
  const rows = [];
  for (const drawer of drawers) {
    if (drawer.type === DRAWER_TYPE_BLUM_TANDEM) {
      return failure("В модуле есть ящик Blum Tandem. Для разных систем в одном модуле используйте ручную присадку.");
    }
    const length = Number(drawer.depth_mm);
    const positions = slideHolePattern(mode, length);
    if (!positions) return failure("Для выбранной длины нет заводской схемы. Выберите стандартную длину или ручную присадку.");
    if (length + 3 > width) return failure(`Для направляющей ${length} мм нужно не менее ${length + 3} мм рабочей глубины корпуса.`);
    for (let i = 0; i < drawerQuantity(drawer); i++) {
      const axis = sorted[rows.length];
      if (!axis.override) return failure("Проверьте ручные координаты отверстий направляющей.");
      rows.push({ index: axis.index, y: axis.y, length, positions: axis.override.length ? axis.override : positions });
    }
  }
  return { rows, error: "" };
}
