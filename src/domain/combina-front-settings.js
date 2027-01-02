import { round1 } from "../utils.js";

// Правила фасадов составного шкафа. Хранятся в combina.fronts каждого корпуса
// группы, как и закрывные планки, поэтому переживают разбивку и копирование проекта.
export const FRONT_GAP_MM = 3;
export const FRONT_THICKNESSES_MM = Object.freeze([16, 17, 18, 19, 22]);
export const FRONT_LEAF_MAX_MM = 600;
export const FRONT_KINDS = Object.freeze(["doors", "drawers", "mixed", "joined"]);
export const FRONT_LEAVES_MAX = 4;
export const HINGES_MAX = 6;
// Присадка 4 мм от края плюс радиус чашки 17,5: наложение 15 мм при планке 0 мм.
export const HINGE_CUP_MM = 21.5;

const gap = (value, fallback = FRONT_GAP_MM) => Number.isFinite(value) && value >= 0 && value <= 50 ? round1(value) : fallback;
const thickness = (value, fallback) => Number.isFinite(value) && value > 0 && value <= 60 ? round1(value) : fallback;
const name = (value, fallback) => String(value ?? "").trim().slice(0, 60) || fallback;

/** Настройки листа фасадов: пустые поля не записываются. */
export function sanitizeFrontSheet(value) {
  const text = (key, limit) => { const clean = String(value?.[key] ?? "").trim().slice(0, limit); return clean ? { [key]: clean } : {}; };
  // Детали, снятые с листа. Новые детали попадают на лист сами.
  const skip = [...new Set(Array.isArray(value?.skip) ? value.skip : [])].filter(id => typeof id === "string" && id.startsWith("auto:") && id.length <= 160).slice(0, 1000);
  return { ...text("title", 80), ...text("note", 160), ...text("contact", 200), ...(value?.unit === "mm" ? { unit: "mm" } : {}), ...(value?.grain === false ? { grain: false } : {}), ...(skip.length ? { skip } : {}) };
}

/** null — мастер фасадов для этого изделия ещё не запускали. */
export function sanitizeFrontSettings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { outer, inner } = value;
  return {
    gap_mm: gap(value.gap_mm), side_mm: gap(value.side_mm), top_mm: gap(value.top_mm), bottom_mm: gap(value.bottom_mm),
    // Центр чашки петли от края двери.
    cup_mm: Number.isFinite(value.cup_mm) && value.cup_mm >= 19 && value.cup_mm <= 30 ? round1(value.cup_mm) : HINGE_CUP_MM,
    ...(Object.keys(sanitizeFrontSheet(value.sheet)).length ? { sheet: sanitizeFrontSheet(value.sheet) } : {}),
    outer: { name: name(outer?.name, "Фасад"), thickness_mm: thickness(outer?.thickness_mm, 18), cut: outer?.cut === true },
    // body — тот же лист, что и корпус; outer — как внешние фасады; own — свой материал.
    inner: { mode: ["outer", "own"].includes(inner?.mode) ? inner.mode : "body", name: name(inner?.name, "Фасад внутренний"),
      thickness_mm: thickness(inner?.thickness_mm, 16), cut: inner?.cut === true }
  };
}

/** null — петли расставляются сами. Отрицательная метка идёт от низа двери. */
export function sanitizeHinges(value) {
  const marks = Array.isArray(value?.marks_mm) ? value.marks_mm.filter(mark => Number.isFinite(mark) && mark !== 0).slice(0, HINGES_MAX).map(round1) : [];
  if (marks.length) return { marks_mm: marks };
  return Number.isInteger(value?.count) && value.count >= 2 && value.count <= HINGES_MAX ? { count: value.count } : null;
}

/** Чем закрыт корпус. Высоты ящичных фасадов живут в facadeScheme, здесь только створки. */
export function sanitizeModuleFront(value) {
  if (!FRONT_KINDS.includes(value?.kind)) return null;
  return {
    kind: value.kind,
    // Без doors число створок выбирается по ширине.
    ...(Number.isInteger(value.doors) && value.doors >= 1 && value.doors <= FRONT_LEAVES_MAX ? { doors: value.doors } : {}),
    ...(value.hinge === "right" ? { hinge: "right" } : {}),
    // Общая дверь: одинаковая метка у всех корпусов, которые она закрывает.
    ...(value.kind === "doors" && /^[a-z0-9-]{1,40}$/i.test(value.share ?? "") ? { share: value.share } : {}),
    ...(["doors", "mixed"].includes(value.kind) && sanitizeHinges(value.hinges) ? { hinges: sanitizeHinges(value.hinges) } : {})
  };
}
