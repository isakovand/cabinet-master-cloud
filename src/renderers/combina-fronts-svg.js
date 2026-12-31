import { combinaHinges, combinaPlateParts, innerSets, planCombinaFronts } from "../domain/combina-fronts.js";
import { escapeHtml } from "../ui/html.js";
import { round1 } from "../utils.js";
import { boardPaint } from "./module-appearance.js";
import { combinaTrimGeometry, trimOutline } from "./combina-svg.js";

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
/** Планки, стенки и щиты уже своих подписей: бока и верх подписаны снаружи, щиты поверх. */
function plateLabel(part, scale) {
  const { kind, x, y, w, h } = part.at, size = `${number(part.width_mm)} × ${number(part.height_mm)}`;
  const flat = kind === "top" || kind === "board-h", length = (flat ? w : h) * scale;
  // В узком месте остаётся только размер; если и он не помещается, деталь есть в таблице.
  const text = [`${part.name.replace(/ (горизонтальный|вертикальный|левая|правая|верхняя|у ступени)$/, "")} ${size}`, size].find(t => t.length * PLATE_FONT * .56 <= length * .96);
  if (!text) return "";
  const cx = kind === "left" ? x * scale - 12 : kind === "right" ? (x + w) * scale + 13 : (x + w / 2) * scale;
  const cy = kind === "top" ? y * scale - 11 : (y + h / 2) * scale;
  return `<text data-plate="${kind}" x="${px(cx)}" y="${px(cy)}" font-size="${PLATE_FONT}" font-weight="600" text-anchor="middle" dominant-baseline="middle" fill="#242a27" stroke="#fffefa" stroke-width="3" paint-order="stroke" pointer-events="none"${flat ? "" : ` transform="rotate(-90 ${px(cx)} ${px(cy)})"`}>${text}</text>`;
}

/** Изделие с закрытыми фасадами: створки, ящики, планки и внутренние ящики пунктиром. */
export function renderCombinaFrontsSvg(group, { thickness = 17, geometry = null, project = null, interactive = false, selectedId = "", problemIds = new Set() } = {}) {
  const plan = planCombinaFronts(group), W = Number(group.width), H = Number(group.height);
  if (!(W > 0 && H > 0)) return "";
  const trim = combinaTrimGeometry(group), scale = Math.min(700 / (trim?.width || W), 670 / (trim?.height || H));
  const s = value => px(value * scale), out = [];
  const box = (x, y, w, h, attrs) => `<rect x="${s(x)}" y="${s(y)}" width="${s(Math.max(0, w))}" height="${s(Math.max(0, h))}" ${attrs}/>`;
  const cells = group.columns.flatMap(column => column.cells);
  for (const cell of cells) {
    const body = cell.bodyHeight ?? cell.height;
    if (cell.module.board) { out.push(box(cell.x, cell.y, cell.width, cell.height, `data-part="board" fill="${boardPaint(cell.module.board).edge}" stroke="${boardPaint(cell.module.board).ink}" stroke-width=".7"`)); continue; }
    if (cell.module.empty) { out.push(box(cell.x, cell.y, cell.width, body, 'fill="none" stroke="#a3a7aa" stroke-dasharray="4 4"')); continue; }
    out.push(box(cell.x, cell.y, cell.width, body, 'fill="#ecebe4" stroke="#8b918b"'));
    if (cell.base_mm) out.push(box(cell.x, cell.y + body, cell.width, cell.base_mm, 'fill="#cfd2cd" stroke="none"'));
  }
  if (trim) for (const plank of trim.entries) out.push(`<path data-trim="${plank.kind}" d="${trimOutline(plank)}" transform="scale(${scale})" fill="#d9ddde" stroke="#4a5050" stroke-width=".8" vector-effect="non-scaling-stroke"/>`);
  for (const front of plan?.fronts || []) {
    const drawer = front.kind === "drawer";
    out.push(box(front.x, front.y, front.w, front.h, `data-front="${front.kind}" fill="${drawer ? "#e4eee3" : "#fffefa"}" stroke="#38694e" stroke-width="1.3"`));
    if (front.kind === "door") {
      const edge = front.hinge === "right" ? front.x + front.w : front.x, far = front.hinge === "right" ? front.x : front.x + front.w;
      out.push(`<path data-hinge="${front.hinge}" d="M${s(far)} ${s(front.y)}L${s(edge)} ${s(front.y + front.h / 2)}L${s(far)} ${s(front.y + front.h)}" fill="none" stroke="#9db3a3" stroke-width=".9" stroke-dasharray="6 4"/>`);
    } else if (drawer) out.push(`<path d="M${s(front.x + front.w * .38)} ${s(front.y) + 6}H${s(front.x + front.w * .62)}" stroke="#38694e" stroke-width="2" stroke-linecap="round"/>`);
  }
  if (project) for (const [front, hinge] of combinaHinges(group, project, plan).hinges) {
    const inset = Math.min(plan.settings.cup_mm, front.w / 2), x = hinge.side === "right" ? front.x + front.w - inset : front.x + inset;
    hinge.marks.forEach((mark, index) => out.push(`<circle data-hinge-cup="${hinge.side}" cx="${s(x)}" cy="${s(front.y + mark)}" r="${px(Math.max(3.2, 17.5 * scale))}" fill="${hinge.bad[index] ? "#f6d5d0" : "#fffefa"}" stroke="${hinge.bad[index] ? "#c0392b" : "#16806f"}" stroke-width="1.5"/>`));
  }
  // За дверями ящики не видны, поэтому только контур.
  if (geometry) for (const cell of cells) {
    if (cell.module.empty || !innerSets(cell.module).length) continue;
    let shape; try { shape = geometry(cell.module)?.facadePlan; } catch { shape = null; }
    for (const front of shape && !shape.error ? shape.fronts : [])
      out.push(box(cell.x + (front.left ?? shape.left), cell.y + front.top, front.width ?? shape.width, front.height, 'data-front="inner" fill="none" stroke="#b0713a" stroke-width="1.1" stroke-dasharray="3 3"'));
  }
  for (const front of plan?.fronts || []) out.push(sizeLabel(front, scale));
  for (const cell of cells) {
    if (cell.module.empty) continue;
    const id = cell.module.id, active = id === selectedId, bad = problemIds.has(id);
    if (!interactive && !bad) continue;
    out.push(box(cell.x, cell.y, cell.width, cell.bodyHeight ?? cell.height, `${interactive ? `data-front-cell="${escapeHtml(id)}" tabindex="0" role="button" aria-pressed="${active}" aria-label="Корпус ${escapeHtml(id)}"` : ""} fill="${bad ? "#c0392b" : active ? "#16806f" : "transparent"}" fill-opacity="${bad ? .14 : active ? .09 : 0}" stroke="${bad ? "#c0392b" : active ? "#16806f" : "none"}" stroke-width="2.4"`));
  }
  for (const part of combinaPlateParts(group, { materialThickness_mm: thickness })) out.push(plateLabel(part, scale));
  const pad = 8, room = side => pad + (trim?.[side] ? PLATE_PAD - pad : 0), left = s(trim?.left || 0), right = s(trim?.right || 0), top = s(trim?.top || 0);
  return `<svg class="combina-elevation combina-fronts-svg" viewBox="${px(-room("left") - left)} ${px(-room("top") - top)} ${px(s(W) + left + right + room("left") + room("right"))} ${px(s(H) + top + room("top") + pad)}" role="img" aria-label="${escapeHtml(group.name || "Комбина")} с фасадами">${out.join("")}</svg>`;
}
