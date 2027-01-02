import { combinaHinges, combinaPlateParts, innerSets, planCombinaFronts } from "../domain/combina-fronts.js";
import { escapeHtml } from "../ui/html.js";
import { round1 } from "../utils.js";
import { boardPaint } from "./module-appearance.js";
import { trimOutline } from "./combina-svg.js";
import { boardCell } from "../domain/combina.js";
import { combinaExtent, combinaTrimGeometry } from "../domain/combina-trim.js";
import { hasBottomPanel, moduleLowerClearance, rearRailCount, REAR_BASE_RAIL_MM, moduleThickness } from "../domain/cabinet-base.js";
import { drawerSectionIndex, partitionLayout, sectionLayout } from "../domain/section-shelves.js";

const number = value => String(round1(value)).replace(".", ",");
const px = value => Math.round(value * 100) / 100;

/** Размер помещается вдоль или поперёк фасада; в совсем узкий не пишется. */
function sizeLabel(front, scale) {
  const text = `${number(front.w)} × ${number(front.h)}`, w = front.w * scale, h = front.h * scale;
  const x = px((front.x + front.w / 2) * scale), y = px((front.y + front.h / 2) * scale);
  const length = text.length * 0.56, flat = Math.min(22, w * 0.92 / length, h * 0.7), upright = Math.min(22, h * 0.92 / length, w * 0.6);
  const turn = flat < 14 && upright > flat, font = turn ? upright : flat;
  if (font < 5) return "";
  return `<text class="cf-size" x="${x}" y="${y}" font-size="${px(font)}" font-weight="700" text-anchor="middle" dominant-baseline="middle" fill="#242a27" stroke="#fffefa" stroke-width="3" paint-order="stroke"${turn ? ` transform="rotate(-90 ${x} ${y})"` : ""}>${text}</text>`;
}

const PLATE_FONT = 17, PLATE_PAD = 30;
/** Планки, стенки и щиты уже своих подписей: размеры боков и верха стоят снаружи, щиты поверх. */
function plateLabel(part, scale, groupHeight) {
  const { kind, x, y, w, h } = part.at, text = `${number(part.width_mm)} × ${number(part.height_mm)}`;
  const flat = kind === "top" || kind === "bottom" || kind === "board-h", length = (flat ? w : h) * scale;
  // Названия есть в таблице, на схеме только размер. В совсем узком месте нет и его.
  if (text.length * PLATE_FONT * .56 > length * .96) return "";
  const cx = kind === "left" ? x * scale - 12 : kind === "right" ? (x + w) * scale + 13 : (x + w / 2) * scale;
  const cy = kind === "top" ? y * scale - 11 : kind === "bottom" && y >= groupHeight - .05 ? (y + h) * scale + 13 : (y + h / 2) * scale;
  return `<text data-plate="${kind}" x="${px(cx)}" y="${px(cy)}" font-size="${PLATE_FONT}" font-weight="600" text-anchor="middle" dominant-baseline="middle" fill="#242a27" stroke="#fffefa" stroke-width="3" paint-order="stroke" pointer-events="none"${flat ? "" : ` transform="rotate(-90 ${px(cx)} ${px(cy)})"`}>${text}</text>`;
}

/** Внутренности корпуса в мм от его левого верхнего угла: полки отдельно, за фасадом их рисуют пунктиром. */
function cabinetInside(module, width, height, shape, t) {
  const inner = width - 2 * t, floor = height - moduleLowerClearance(module, t), rails = rearRailCount(module);
  const parts = partitionLayout(module, t, inner, t), section = drawerSectionIndex(module);
  const shelves = (shape?.shelves || []).map(at => ({ x: t, y: at - t, w: inner, h: t }));
  for (const item of sectionLayout(module, t)) if (!item.error) for (const mark of item.marks) shelves.push({ x: parts.sections[item.index], y: mark - 5 - t, w: parts.widths[item.index], h: t });
  const partitions = parts.partitions.map(x => ({ x, y: t, w: t, h: floor - t }));
  const panels = [{ x: 0, y: 0, w: t, h: height }, { x: width - t, y: 0, w: t, h: height }, { x: t, y: 0, w: inner, h: t },
    ...(hasBottomPanel(module) ? [{ x: t, y: height - t, w: inner, h: t }] : []),
    ...(rails >= 1 ? [{ x: t, y: height - REAR_BASE_RAIL_MM, w: inner, h: REAR_BASE_RAIL_MM }] : []), ...(rails === 2 ? [{ x: t, y: t, w: inner, h: REAR_BASE_RAIL_MM }] : [])];
  const drawers = (shape?.drawers || []).map(drawer => ({ x: section === null ? t : parts.sections[section], y: drawer.bottom - drawer.height, w: section === null ? inner : parts.widths[section], h: drawer.height }));
  const rods = (shape?.drilling?.points || []).filter(point => point.kind === "hanger" && !point.invalid).map(point => ({ x: t, y: point.y, w: inner }));
  return { shelves, partitions, panels, drawers, rods };
}

/** Изделие с закрытыми фасадами: створки, ящики, планки и внутренние ящики пунктиром. */
export function renderCombinaFrontsSvg(group, { thickness = 17, geometry = null, project = null, interactive = false, selectedId = "", selectedIds = null, problemIds = new Set() } = {}) {
  const plan = planCombinaFronts(group, project?.materialThickness_mm ?? thickness), W = Number(group.width), H = Number(group.height);
  if (!(W > 0 && H > 0)) return "";
  const trim = combinaTrimGeometry(group), extent = combinaExtent(group), scale = Math.min(700 / extent.width, 670 / extent.height);
  const s = value => px(value * scale), out = [];
  const box = (x, y, w, h, attrs) => `<rect x="${s(x)}" y="${s(y)}" width="${s(Math.max(0, w))}" height="${s(Math.max(0, h))}" ${attrs}/>`;
  const cells = group.columns.flatMap(column => column.cells).map(boardCell), hidden = [];
  const shapeOf = module => { try { return geometry?.(module) ?? null; } catch { return null; } };
  for (const cell of cells) {
    const body = cell.bodyHeight ?? cell.height;
    if (cell.module.board) { out.push(box(cell.x, cell.y, cell.width, cell.height, `data-part="board" fill="${boardPaint(cell.module.board).edge}" stroke="${boardPaint(cell.module.board).ink}" stroke-width=".7"`)); continue; }
    if (cell.module.empty) { out.push(box(cell.x, cell.y, cell.width, body, 'fill="none" stroke="#a3a7aa" stroke-dasharray="4 4"')); continue; }
    out.push(box(cell.x, cell.y, cell.width, body, 'fill="#f6f5f0" stroke="#8b918b"'));
    const inside = cabinetInside(cell.module, cell.width, body, shapeOf(cell.module), moduleThickness(cell.module, thickness)), put = ({ x, y, w, h }, attrs) => box(cell.x + x, cell.y + y, w, h, attrs);
    for (const panel of [...inside.panels, ...inside.partitions]) out.push(put(panel, 'fill="#d2d2d2" stroke="#3d4547" stroke-width=".6"'));
    for (const shelf of inside.shelves) out.push(put(shelf, 'data-part="shelf" fill="#d2d2d2" stroke="#3d4547" stroke-width=".7"'));
    for (const drawer of inside.drawers) out.push(put(drawer, 'data-part="drawer" fill="#e7e8e7" stroke="#465154" stroke-width=".8"'));
    for (const rod of inside.rods) out.push(`<path data-part="hanger-rod" d="M${s(cell.x + rod.x)} ${s(cell.y + rod.y)}H${s(cell.x + rod.x + rod.w)}" stroke="#626a6c" stroke-width="${px(Math.max(1.5, 20 * scale))}"/>`);
    for (const shelf of inside.shelves) hidden.push({ x1: cell.x + shelf.x, x2: cell.x + shelf.x + shelf.w, y1: cell.y + shelf.y + shelf.h / 2, y2: cell.y + shelf.y + shelf.h / 2 });
    for (const wall of inside.partitions) hidden.push({ x1: cell.x + wall.x + wall.w / 2, x2: cell.x + wall.x + wall.w / 2, y1: cell.y + wall.y, y2: cell.y + wall.y + wall.h });
    if (cell.base_mm) out.push(box(cell.x, cell.y + body, cell.width, cell.base_mm, 'fill="#cfd2cd" stroke="none"'));
  }
  if (trim) for (const plank of trim.entries) out.push(`<path data-trim="${plank.kind}" d="${trimOutline(plank)}" transform="scale(${scale})" fill="#d9ddde" stroke="#4a5050" stroke-width=".8" vector-effect="non-scaling-stroke"/>`);
  for (const front of plan?.fronts || []) {
    const drawer = front.kind === "drawer";
    out.push(box(front.x, front.y, front.w, front.h, `data-front="${front.kind}" fill="${drawer ? "#e4eee3" : "#fffefa"}" stroke="#38694e" stroke-width="1.3"`));
    if (front.kind === "door") {
      // ГОСТ 21.201: линии идут от углов со стороны петель и сходятся на стороне ручки.
      const hung = front.hinge === "right" ? front.x + front.w : front.x, free = front.hinge === "right" ? front.x : front.x + front.w;
      out.push(`<path data-hinge="${front.hinge}" d="M${s(hung)} ${s(front.y)}L${s(free)} ${s(front.y + front.h / 2)}L${s(hung)} ${s(front.y + front.h)}" fill="none" stroke="#9db3a3" stroke-width=".9" stroke-dasharray="6 4"/>`);
    } else if (drawer) out.push(`<path d="M${s(front.x + front.w * .38)} ${s(front.y) + 6}H${s(front.x + front.w * .62)}" stroke="#38694e" stroke-width="2" stroke-linecap="round"/>`);
  }
  // Полки и перегородки за фасадом: бледный пунктир только там, где их закрывает сам фасад.
  for (const front of plan?.fronts || []) for (const { x1, x2, y1, y2 } of hidden) {
    const a = Math.max(x1, front.x), b = Math.min(x2, front.x + front.w), c = Math.max(y1, front.y), d = Math.min(y2, front.y + front.h);
    if (b < a || d < c || (b - a < 1 && d - c < 1)) continue;
    out.push(`<path data-part="hidden-shelf" d="M${s(a)} ${s(c)}L${s(b)} ${s(d)}" fill="none" stroke="#bcc3bd" stroke-width="1.1" stroke-dasharray="5 4"/>`);
  }
  if (project) for (const [front, hinge] of combinaHinges(group, project, plan).hinges) {
    const inset = Math.min(plan.settings.cup_mm, front.w / 2), x = hinge.side === "right" ? front.x + front.w - inset : front.x + inset;
    hinge.marks.forEach((mark, index) => out.push(`<circle data-hinge-cup="${hinge.side}" cx="${s(x)}" cy="${s(front.y + mark)}" r="${px(Math.max(3.2, 17.5 * scale))}" fill="${hinge.bad[index] ? "#f6d5d0" : "#fffefa"}" stroke="${hinge.bad[index] ? "#c0392b" : "#16806f"}" stroke-width="1.5"/>`));
  }
  // За дверями ящики не видны, поэтому только контур.
  if (geometry) for (const cell of cells) {
    if (cell.module.empty || !innerSets(cell.module).length) continue;
    const shape = shapeOf(cell.module)?.facadePlan;
    for (const front of shape && !shape.error ? shape.fronts : [])
      out.push(box(cell.x + (front.left ?? shape.left), cell.y + front.top, front.width ?? shape.width, front.height, 'data-front="inner" fill="none" stroke="#b0713a" stroke-width="1.1" stroke-dasharray="3 3"'));
  }
  for (const front of plan?.fronts || []) out.push(sizeLabel(front, scale));
  for (const cell of cells) {
    if (cell.module.empty) continue;
    const id = cell.module.id, active = selectedIds ? selectedIds.has(id) : id === selectedId, bad = problemIds.has(id);
    if (!interactive && !bad) continue;
    out.push(box(cell.x, cell.y, cell.width, cell.bodyHeight ?? cell.height, `${interactive ? `data-front-cell="${escapeHtml(id)}" tabindex="0" role="button" aria-pressed="${active}" aria-label="Корпус ${escapeHtml(id)}"` : ""} fill="${bad ? "#c0392b" : active ? "#16806f" : "transparent"}" fill-opacity="${bad ? .14 : active ? .09 : 0}" stroke="${bad ? "#c0392b" : active ? "#16806f" : "none"}" stroke-width="2.4"`));
  }
  for (const part of combinaPlateParts(group, { materialThickness_mm: thickness })) out.push(plateLabel(part, scale, H));
  const pad = 8, room = side => pad + (trim?.[side] ? PLATE_PAD - pad : 0), left = s(extent.left), right = s(extent.right), top = s(extent.top);
  return `<svg class="combina-elevation combina-fronts-svg" data-mm-scale="${scale}" viewBox="${px(-room("left") - left)} ${px(-room("top") - top)} ${px(s(W) + left + right + room("left") + room("right"))} ${px(s(H) + top + s(extent.bottom) + room("top") + room("bottom"))}" role="img" aria-label="${escapeHtml(group.name || "Комбина")} с фасадами">${out.join("")}</svg>`;
}
