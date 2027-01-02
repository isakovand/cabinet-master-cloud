import { hasBottomPanel, hasOpenBottom, moduleThickness } from "../domain/cabinet-base.js";
import { boardCell, combinaSetback } from "../domain/combina.js";
import { boardFrontThickness, planCombinaFronts } from "../domain/combina-fronts.js";
import { combinaExtent, combinaTrimGeometry, plankReach } from "../domain/combina-trim.js";
import { sectionLayout } from "../domain/section-shelves.js";
import { escapeHtml } from "../ui/html.js";
import { round1 } from "../utils.js";
import { renderAdjustableLegFront } from "./adjustable-leg.js";
import { boardPaint } from "./module-appearance.js";

const mm = value => String(round1(value)).replace(".", ",");

/**
 * Вид сбоку в том же масштабе, что и вид спереди. Глубина идёт от лица (0) к стене:
 * справа лицо слева, слева наоборот. Ближние к зрителю детали закрывают дальние.
 */
export function renderCombinaSideSvg(group, { thickness: projectThickness = 17, geometry = null, from = "right" } = {}) {
  const W = Number(group?.width), H = Number(group?.height), depth = Number(group?.depth);
  if (!(W > 0 && H > 0 && depth > 0)) return "";
  const extent = combinaExtent(group), scale = Math.min(700 / extent.width, 670 / extent.height), right = from !== "left";
  const face = boardFrontThickness(group), trim = combinaTrimGeometry(group), cells = group.columns.flatMap(column => column.cells).map(boardCell);
  const solids = [], order = (x, w) => right ? x + w : -x;
  const near = cell => right ? cell.x + cell.width > W - 0.05 : cell.x < 0.05;
  const add = (x, w, z1, z2, y, h, attrs, inside = null) => { if (z2 > z1 && h > 0) solids.push({ at: order(x, w), z1, z2, y, h, attrs, inside }); };
  for (const cell of cells) {
    const { module } = cell, setback = combinaSetback(group, module), far = setback + Number(module.depth_mm), body = cell.bodyHeight ?? cell.height;
    if (module.board) {
      const paint = boardPaint(module.board);
      add(cell.x, cell.width, setback - (module.board.flush && !setback ? face : 0), far, cell.y, cell.height, `data-side="board" fill="${paint.edge}" stroke="${paint.ink}"`);
    } else if (!module.empty) add(cell.x, cell.width, setback, far, cell.y, body, `data-side="cabinet" fill="${near(cell) ? "#fff" : "#eceeee"}" stroke="#3d4547"`, { cell, setback, far, body });
  }
  const owners = new Map(cells.map(cell => [cell.module.id, cell.module]));
  for (const front of planCombinaFronts(group, projectThickness)?.fronts || []) {
    const setback = combinaSetback(group, owners.get(front.moduleId));
    add(front.x, front.w, setback - face, setback, front.y, front.h, 'data-side="front" fill="#e4eee3" stroke="#38694e"');
  }
  for (const plank of trim?.entries || []) {
    const [z1, z2] = plankReach(group, trim, plank, face);
    add(plank.x, plank.w, z1, z2, plank.y, plank.h, `data-side="${plank.kind}" fill="#d9ddde" stroke="#4a5050"`);
  }
  solids.sort((a, b) => a.at - b.at);

  const zMin = Math.min(0, ...solids.map(s => s.z1)), zMax = Math.max(depth, ...solids.map(s => s.z2));
  const px = z => round1((right ? z - zMin : zMax - z) * scale), py = y => round1(y * scale), out = [];
  const rect = (z1, z2, y, h, attrs) => `<rect x="${Math.min(px(z1), px(z2))}" y="${py(y)}" width="${round1((z2 - z1) * scale)}" height="${round1(h * scale)}" ${attrs}/>`;
  const label = (x, y, value, font, turn = false) => `<text x="${round1(x)}" y="${round1(y)}" font-size="${round1(font)}" font-weight="700" text-anchor="middle" fill="#263435" stroke="#fff" stroke-width="3" paint-order="stroke"${turn ? ` transform="rotate(-90 ${round1(x)} ${round1(y)})"` : ""}>${value}</text>`;
  const hidden = [], texts = [];
  // A taller or deeper inner cabinet can be visible around a shorter outer
  // cabinet. Use its actual exposed intervals, not simply x at the exterior.
  const blockers = solid => solids.filter(other => other.inside && other.at > solid.at + .05 && other.y < solid.y + solid.h - .05 && other.y + other.h > solid.y + .05);
  const visibleAt = (solid, y, closer) => {
    let spans = [[solid.z1, solid.z2]];
    for (const other of closer) {
      if (y < other.y - .05 || y > other.y + other.h + .05) continue;
      spans = spans.flatMap(([a, b]) => other.z2 <= a + .05 || other.z1 >= b - .05 ? [[a, b]]
        : [[a, Math.max(a, other.z1)], [Math.min(b, other.z2), b]].filter(([l, r]) => r - l > .05));
    }
    return spans;
  };
  const visibleBands = (solid, closer) => {
    const bottom = solid.y + solid.h;
    const edges = [...new Set([solid.y, bottom, ...closer.flatMap(other => [Math.max(solid.y, other.y), Math.min(bottom, other.y + other.h)])])].sort((a, b) => a - b);
    return edges.slice(0, -1).flatMap((y, i) => {
      const h = edges[i + 1] - y;
      return visibleAt(solid, y + h / 2, closer).map(([a, b]) => ({ y, h, a, b }));
    });
  };
  for (const solid of solids) {
    out.push(rect(solid.z1, solid.z2, solid.y, solid.h, `${solid.attrs} stroke-width=".8"`));
    if (!solid.inside) continue;
    const { cell, setback, far, body } = solid.inside, { module } = cell, thickness = moduleThickness(module, projectThickness), base = Number(cell.base_mm) || 0, deep = far - setback;
    if (base) {
      const a = Math.min(hasOpenBottom(module) && base !== 100 ? thickness : 36, deep / 3);
      for (const z of [setback + Math.min(40, deep / 3), far - Math.min(80, deep / 3)]) out.push(base === 100
        ? renderAdjustableLegFront(px(z), py(cell.y + body + base), base * scale, Math.min(55, deep / 3) * scale)
        : rect(z - a / 2, z + a / 2, cell.y + body, base, 'fill="#303536" stroke="none"'));
    }
    const closer = blockers(solid), bands = visibleBands(solid, closer);
    if (!bands.length) continue;
    let shape = null;
    try { shape = geometry?.(module) ?? null; } catch { /* корпус с ошибкой рисуется без полок */ }
    let shelves = shape?.shelves || [];
    // Крыша и дно под боковиной: обе кромки, иначе под закрывной стенкой не видно, где кончается корпус.
    const panels = [...(shape && "roof" in shape && !shape.roof ? [] : [["roof", cell.y]]), ...(hasBottomPanel(module) ? [["bottom", cell.y + body - thickness]] : [])];
    for (const [part, top] of panels) for (const [y, inside] of [[top, top + 0.1], [top + thickness, top + thickness - 0.1]])
      for (const [a, b] of visibleAt(solid, inside, closer)) hidden.push(`<path data-part="hidden-${part}" d="M${px(a)} ${py(y)}H${px(b)}" fill="none" stroke="#8cc4e6" stroke-width="1.1" stroke-dasharray="5 4"/>`);
    const sections = sectionLayout(module, thickness), section = right ? sections.at(-1) : sections[0];
    if (section && !section.error) shelves = [...shelves, ...section.marks.map(mark => mark - 5)];
    for (const at of shelves) {
      const y = cell.y + at - thickness / 2;
      for (const [a, b] of visibleAt(solid, y, closer)) hidden.push(`<path data-part="hidden-shelf" d="M${px(a)} ${py(y)}H${px(b)}" fill="none" stroke="#bcc3bd" stroke-width="1.1" stroke-dasharray="5 4"/>`);
    }
    const text = `${mm(deep)} × ${mm(body)}`;
    const best = bands.map(b => ({ ...b, font: Math.min(14, (b.b - b.a) * scale * 0.9 / (text.length * 0.6), b.h * scale * 0.3) }))
      .reduce((a, b) => b.font > a.font ? b : a);
    if (best.font > 5) texts.push(label((px(best.a) + px(best.b)) / 2, py(best.y) + best.font + 7, text, best.font));
  }
  out.push(...hidden, ...texts);
  // Высота снаружи слева, глубина корпусов и общая глубина снизу.
  const width = round1((zMax - zMin) * scale), floor = py(H + extent.bottom), top = py(-extent.top), line = "#4a5050", a = Math.min(px(0), px(depth)), b = Math.max(px(0), px(depth));
  const across = (x1, x2, y, value) => `<path d="M${x1} ${y - 6}v12 M${x2} ${y - 6}v12 M${x1} ${y}H${x2}" fill="none" stroke="${line}" stroke-width=".7"/>${label((x1 + x2) / 2, y - 3, value, 12)}`;
  out.push(`<path d="M-20 ${top}h16 M-20 ${floor}h16 M-14 ${top}V${floor}" fill="none" stroke="${line}" stroke-width=".7"/>`, label(-17, (floor + top) / 2, `${mm(H + extent.top + extent.bottom)} мм`, 12, true));
  const full = round1(zMax - zMin), wider = Math.abs(full - depth) > 0.05;
  out.push(across(a, b, floor + 16, mm(depth)));
  if (wider) out.push(across(0, width, floor + 36, `${mm(full)} мм`));
  return `<svg class="combina-elevation combina-side" data-mm-scale="${scale}" viewBox="-30 ${round1(top - 26)} ${round1(Math.max(width, 60) + 44)} ${round1(floor - top + 26 + (wider ? 46 : 28))}" role="img" aria-label="${escapeHtml(group.name || "Комбина")} · вид ${right ? "справа" : "слева"}">${out.join("")}</svg>`;
}
