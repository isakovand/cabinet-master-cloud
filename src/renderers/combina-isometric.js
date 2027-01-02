import { renderAdjustableLegIso } from "./adjustable-leg.js";
import { boardCell, combinaSetback } from "../domain/combina.js";
import { boardFrontThickness, planCombinaFronts } from "../domain/combina-fronts.js";
import { combinaExtent, combinaTrimGeometry, plankReach } from "../domain/combina-trim.js";
import { trimOutline } from "./combina-svg.js";
import { boardPaint, modulePaint } from "./module-appearance.js";
import { renderModuleIsometric } from "./module-isometric.js";
import { escapeHtml } from "../ui/html.js";
import { round1 } from "../utils.js";

const FRONT_SLOPE = .15;
const DEPTH_SHIFT = .45;
const DEPTH_SLOPE = .24;

/** The cell elevation is top-down while the module renderer starts at its bottom. */
export function combinaModuleTranslation(groupHeight, cell) {
  return [round1(cell.x), round1(FRONT_SLOPE * cell.x + cell.y + (cell.bodyHeight ?? cell.module?.height_mm ?? cell.height) - groupHeight)];
}

function readModuleDrawing(module, project, settings, defaultDepth) {
  // A regular module already uses the correct physical geometry, depth and
  // palette. Retain its SVG contents in that local coordinate system, but do
  // not keep its viewport scaling or floating per-module ground plane.
  const source = renderModuleIsometric(module, project, settings, false, {overview:true, showDepth:defaultDepth!=null&&module.depth_mm!==defaultDepth});
  const start = source.indexOf(">");
  const end = source.lastIndexOf("</svg>");
  if (start < 0 || end < start) return null;
  const header = source.slice(0, start);
  const bounds = header.match(/\bviewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
  if (!bounds || bounds.length !== 4 || bounds.some(n => !Number.isFinite(n))) return null;
  const stroke = header.match(/\bstroke-width="([^"]+)"/)?.[1] || ".95";
  // The first standalone polygon after optional gradient defs is the ground
  // plane: the module renderer always emits it with stroke="none". Never
  // remove later polygons (for example the induction cutout).
  const body = source.slice(start + 1, end).replace(/^(\s*(?:<defs>[\s\S]*?<\/defs>)?\s*)<polygon\b[^>]*stroke="none"[^>]*\/>/, "$1");
  return { body, bounds, stroke };
}

function frontPolygon(w, h) {
  return `0,0 ${w},${round1(FRONT_SLOPE * w)} ${w},${round1(FRONT_SLOPE * w - h)} 0,${-h}`;
}

/**
 * In a free layout a wide cabinet may stand over several narrow ones, so the
 * plain sort is not enough: a cabinet to the right or above hides its neighbor.
 */
function paintOrder(cells) {
  const rightOf = (a, b) => a.x >= b.x + b.width - .05, above = (a, b) => a.y + a.height <= b.y + .05;
  const hides = (a, b) => (rightOf(a, b) && !above(b, a)) || (above(a, b) && !rightOf(b, a));
  const rest = [...cells], order = [];
  while (rest.length) {
    const next = rest.findIndex(cell => !rest.some(other => other !== cell && hides(cell, other)));
    order.push(...rest.splice(Math.max(0, next), 1));
  }
  return order;
}

/**
 * Closing strips and the moment to paint them. A strip cut by a wide board is painted around that board:
 * the piece under it goes first and the piece standing on it goes next.
 */
function placePlanks(group,trim,cells,project,measure) {
  const height=Number(group.height), paint=modulePaint(project.moduleAppearance), face=boardFrontThickness(group);
  const point=(x,y,z=0)=>[round1(x+DEPTH_SHIFT*z),round1(FRONT_SLOPE*x+y-height-DEPTH_SLOPE*z)];
  const pts=coords=>coords.map(a=>point(...a).join(",")).join(" ");
  const draw=plank=>{
    const {x,y,w,h}=plank,X=x+w,Y=y+h,[n,t]=plankReach(group,trim,plank,face);
    measure([[x,y,n],[X,y,n],[X,Y,n],[x,Y,n],[x,y,t],[X,y,t],[X,Y,t],[x,Y,t]].map(a=>point(...a)));
    const roof=trim.sides.top, hidden=plank.kind==="bottom"&&trim.sides.bottom.type==="plinth"||["left","right"].includes(plank.kind)&&roof&&!roof.inside&&!plank.piece?.index;
    return `<g data-trim="${plank.kind}">${hidden?"":`<polygon points="${pts([[x,y,n],[X,y,n],[X,y,t],[x,y,t]])}" fill="${paint.top}" vector-effect="non-scaling-stroke"/>`}<polygon points="${pts([[X,y,n],[X,Y,n],[X,Y,t],[X,y,t]])}" fill="${paint.side}" vector-effect="non-scaling-stroke"/><path d="${trimOutline(plank)}" transform="matrix(1 ${FRONT_SLOPE} 0 1 ${round1(DEPTH_SHIFT*n)} ${round1(-height-DEPTH_SLOPE*n)})" fill="${paint.edge}" vector-effect="non-scaling-stroke"/></g>`;
  };
  const wrap=(where,items)=>items.length?[`<g data-combina-trim="${where}" pointer-events="none" stroke="${paint.outline||paint.ink}" stroke-linejoin="round" stroke-width=".8">${items.join("")}</g>`]:[];
  const behind=[],front=[],before=new Map(),after=new Map();
  const boards=cells.filter(cell=>cell.module.board), add=(map,cell,item)=>map.set(cell,[...map.get(cell)||[],item]);
  // The right side is nearest to the viewer and hides the end of the top strip.
  for(const plank of [...trim.entries].sort((a,b)=>Number(a.kind==="right")-Number(b.kind==="right"))){
    const {kind,piece,y,h}=plank, out=cell=>kind==="left"?cell.x<-.05:cell.x+cell.width>group.width+.05;
    const over=piece&&boards.find(cell=>out(cell)&&Math.abs(cell.y+cell.height-y)<.05), under=piece&&boards.find(cell=>out(cell)&&Math.abs(cell.y-y-h)<.05);
    // A deep left plank stands beside the first cabinet, so the cabinet covers it.
    if(kind==="bottom"){
      const spec=trim.sides.bottom;
      // The plinth hides the legs. When it stands back, the cabinet above covers its upper part.
      if(spec.type==="plinth"){
        const cover=Math.max(0,(spec.back_mm||0)-face)*(FRONT_SLOPE*DEPTH_SHIFT+DEPTH_SLOPE);
        // The right side hides the end of the plinth, so the plinth goes right before its lowest piece.
        const side=trim.entries.findLast(entry=>entry.kind==="right"), deck=side?.piece&&boards.find(cell=>cell.x+cell.width>group.width+.05&&Math.abs(cell.y+cell.height-side.y)<.05);
        if(cover<h){const item=draw({...plank,y:round1(y+cover),h:round1(h-cover)});deck?add(before,deck,item):front.push(item);}
      }else if(spec.type==="panel"&&!spec.inside)behind.unshift(draw(plank));
      else behind.push(draw(plank));
    }
    else if(kind==="left"&&trim.sides.left.type!=="ear") under?add(after,under,draw(plank)):behind.push(draw(plank));
    else if(over)add(before,over,draw(plank));
    // A strip that stands back is painted with its own cabinets, so that a deeper neighbor to the right covers it.
    else {
      const span=plank.at===undefined?{x:plank.x,width:plank.w}:(group.skyline||group.columns)[plank.at];
      const candidates=(plank.front||kind==="top"&&trim.sides.top)&&["top","riser"].includes(kind)?cells.filter(cell=>!cell.module.empty&&cell.x<span.x+span.width-.05&&cell.x+cell.width>span.x+.05):[];
      const highest=Math.min(...candidates.map(cell=>cell.y));
      const own=candidates.findLast(cell=>kind==="riser"?cell.y<y+trim.top+h-.05&&cell.y+cell.height>y+trim.top+.05:cell.y<highest+.05);
      own?add(after,own,draw(plank)):front.push(draw(plank));
    }
  }
  for(const map of [before,after]) for(const [cell,items] of map) map.set(cell,wrap("piece",items));
  return {behind:wrap("behind",behind),front:[...wrap("true",front),paint.defs],before,after};
}

/** Render a group using exactly the same cabinet projection as the normal thumbnails. */
export function renderCombinaIsometric(group, {
  project, settings, selectedId = "", selection = null, interactive = false, fronts = false
} = {}) {
  const width = Number(group?.width);
  const height = Number(group?.height);
  const depth = Math.max(0, Number(group?.depth) || 0);
  if (!(width > 0 && height > 0) || !project) return "";

  // Include the nominal envelope even if an outer opening is empty, so
  // switching between front and 3D views keeps the same apparent scale.
  let xMin = 0, yMin = -height - DEPTH_SLOPE * depth;
  let xMax = width + DEPTH_SHIFT * depth, yMax = FRONT_SLOPE * width;
  const lines = [];
  const cells = (group.columns || []).flatMap(col => col.cells || [])
    .filter(cell => cell?.module).map(boardCell);
  // At this projection right-hand faces and tops are visible. Paint from
  // left to right, and bottom to top within a column so nearer solids cover
  // the outer depth faces of adjacent cabinets without merging their seams.
  cells.sort((a, b) => a.x - b.x || b.y - a.y);

  const order = group.free ? paintOrder(cells) : cells, trim = combinaTrimGeometry(group);
  const planks = trim ? placePlanks(group, trim, order, project, coords => {
    for (const [u, v] of coords) { xMin = Math.min(xMin, u); xMax = Math.max(xMax, u); yMin = Math.min(yMin, v); yMax = Math.max(yMax, v); }
  }) : { behind: [], front: [], before: new Map(), after: new Map() };
  // A facade stands in front of its own cabinet and is painted right after it: nearer cabinets come later and cover it.
  const facades = new Map(), frontDepth = boardFrontThickness(group);
  if (fronts) for (const front of planCombinaFronts(group, project.materialThickness_mm)?.fronts || []) {
    // Общая дверь рисуется после последнего корпуса, который стоит за ней.
    const over = cell => cell.x < front.x + front.w - .05 && cell.x + cell.width > front.x + .05 && cell.y < front.y + front.h - .05 && cell.y + cell.height > front.y + .05;
    const owner = front.shared ? order.findLast(cell => !cell.module.empty && over(cell))?.module.id ?? front.moduleId : front.moduleId;
    facades.set(owner, [...facades.get(owner) || [], front]);
  }
  const facade = (front, setback, active) => {
    const { x, y, w, h } = front, X = x + w, Y = y + h, n = setback - frontDepth, t = setback;
    if (!(w > 0 && h > 0)) return "";
    const at = (a, b, z) => [round1(a + DEPTH_SHIFT * z), round1(FRONT_SLOPE * a + b - height - DEPTH_SLOPE * z)];
    const face = (coords, fill) => `<polygon points="${coords.map(c => at(...c).join(",")).join(" ")}" fill="${fill}" vector-effect="non-scaling-stroke"/>`;
    for (const corner of [[x, y, n], [X, Y, n], [X, y, t], [x, y, t]]) {
      const [u, v] = at(...corner);
      xMin = Math.min(xMin, u); xMax = Math.max(xMax, u); yMin = Math.min(yMin, v); yMax = Math.max(yMax, v);
    }
    const drawer = front.kind === "drawer";
    return `<g data-front-3d="${front.kind}" pointer-events="none" stroke="${active ? "#16806f" : "#4f5f56"}" stroke-width="${active ? 2 : 1}" stroke-linejoin="round">${face([[x, y, n], [X, y, n], [X, y, t], [x, y, t]], "#dfe5dc")}${face([[X, y, n], [X, Y, n], [X, Y, t], [X, y, t]], "#c3ccc2")}${face([[x, y, n], [X, y, n], [X, Y, n], [x, Y, n]], drawer ? "#edf3ea" : "#fbfaf4")}</g>`;
  };
  let pending = [];
  for (const cell of order) {
    lines.push(...pending); pending = planks.after.get(cell) || [];
    const module = cell.module;
    const w = Number(cell.width), h = Number(cell.bodyHeight ?? module.height_mm ?? cell.height);
    if (!(w > 0 && h > 0)) continue;
    if (module.board) {
      const setback = combinaSetback(group, module), near = setback - (module.board.flush && !setback ? boardFrontThickness(group) : 0), far = setback + module.depth_mm;
      const at = (x, y, z) => [round1(x + DEPTH_SHIFT * z), round1(FRONT_SLOPE * x + y - height - DEPTH_SLOPE * z)];
      const face = coords => coords.map(c => at(...c).join(",")).join(" ");
      const { x, y } = cell, X = x + w, Y = y + h, paint = boardPaint(module.board), active = selection ? selection.has(module.id) : module.id === selectedId;
      for (const corner of [[x, y, near], [X, Y, near], [X, y, far], [x, y, far]]) {
        const [u, v] = at(...corner);
        xMin = Math.min(xMin, u); xMax = Math.max(xMax, u); yMin = Math.min(yMin, v); yMax = Math.max(yMax, v);
      }
      lines.push(...planks.before.get(cell) || [], `<g data-part="board"${interactive ? ` data-combina-module="${escapeHtml(module.id)}" tabindex="0" role="button" aria-label="Щит"` : ""} stroke="${active ? "#16806f" : paint.ink}" stroke-width="${active ? 3 : 1}" stroke-linejoin="round"><polygon points="${face([[x, y, near], [X, y, near], [X, y, far], [x, y, far]])}" fill="${paint.top}" vector-effect="non-scaling-stroke"/><polygon points="${face([[X, y, near], [X, Y, near], [X, Y, far], [X, y, far]])}" fill="${paint.side}" vector-effect="non-scaling-stroke"/><polygon points="${face([[x, y, near], [X, y, near], [X, Y, near], [x, Y, near]])}" fill="${paint.edge}" vector-effect="non-scaling-stroke"/></g>`);
      continue;
    }
    if(module.empty){
      const base=Number(cell.base_mm)||0,d=Number(module.depth_mm)||depth;
      if(![3,7,100].includes(base))continue;
      const a=Math.min(36,w/3,d/3),ix=Math.min(60,w/3),iy=Math.min(40,d/3);
      const xs=w>=700?[ix,w/2,w-ix]:[ix,w-ix];
      const projectPoint=(x,y,z)=>[round1(cell.x+x+DEPTH_SHIFT*y),round1(FRONT_SLOPE*(cell.x+x)-DEPTH_SLOPE*y-z)];
      const point=(x,y,z)=>projectPoint(x,y,z).join(",");
      const face=coords=>coords.map(c=>point(...c)).join(" ");
      const fill="#303536", part="foot";
      for(const y of [d-iy,iy])for(const x of xs){
        if(base===100){lines.push(renderAdjustableLegIso({x,y,floor:0,height:base,maxDiameter:Math.min(55,w/3,d/3),projectPoint}));continue;}
        const l=x-a/2,r=x+a/2,Y=y+a;
        lines.push(`<g data-part="${part}" stroke="#303536" stroke-width=".8"><polygon points="${face([[l,y,0],[r,y,0],[r,y,base],[l,y,base]])}" fill="${fill}"/><polygon points="${face([[r,y,0],[r,Y,0],[r,Y,base],[r,y,base]])}" fill="${fill}"/><polygon points="${face([[l,y,base],[r,y,base],[r,Y,base],[l,Y,base]])}" fill="${fill}"/></g>`);
      }
      continue;
    }
    let drawing;
    // Ножки за утопленным цоколем не видны, если бок закрыт стенкой.
    const noLegs = trim?.sides.bottom?.type === "plinth" && trim.sides.bottom.back_mm > 0 && trim.sides.right.type === "panel" && cell.base_mm === 100;
    try { drawing = readModuleDrawing(noLegs ? { ...module, bottomModule: false } : module, project, settings, group.defaultDepth); } catch { continue; }
    if (!drawing) continue;
    // Выравнивание по задней стенке уводит корпус вглубь по той же проекции.
    const setback = combinaSetback(group, module), place = combinaModuleTranslation(height, cell);
    const tx = round1(place[0] + DEPTH_SHIFT * setback), ty = round1(place[1] - DEPTH_SLOPE * setback);
    const [bx, by, bw, bh] = drawing.bounds;
    xMin = Math.min(xMin, tx + bx);
    yMin = Math.min(yMin, ty + by);
    xMax = Math.max(xMax, tx + bx + bw);
    yMax = Math.max(yMax, ty + by + bh);
    const active = selection ? selection.has(module.id) : module.id === selectedId;
    const attrs = interactive
      ? ` data-combina-module="${escapeHtml(module.id)}" tabindex="0" role="button" aria-label="Открыть ${escapeHtml(module.id)}"`
      : "";
    const points = frontPolygon(w, h);
    // A clear front hit region allows opening an otherwise unfilled cabinet.
    const hit = interactive ? `<polygon points="${points}" fill="transparent" stroke="none"/>` : "";
    const highlight = active ? `<polygon points="${points}" fill="none" stroke="#16806f" stroke-width="2" vector-effect="non-scaling-stroke"/>` : "";
    lines.push(`<g${attrs} transform="translate(${tx} ${ty})" stroke-linejoin="round" stroke-width="${drawing.stroke}">${hit}${drawing.body}${highlight}</g>`, ...(facades.get(module.id) || []).map(front => facade(front, setback, active)));
  }

  lines.push(...pending);
  lines.unshift(...planks.behind); lines.push(...planks.front);

  const extent = combinaExtent(group), margin = Math.max(12, Math.max(width, height, depth) * .014);
  const bounds = [xMin - margin, yMin - margin, xMax - xMin + 2 * margin, yMax - yMin + 2 * margin].map(round1);
  return `<svg class="combina-elevation combina-isometric" viewBox="${bounds.join(" ")}" role="img" aria-label="${escapeHtml(group.name || "Комбина")} · 3D · ${width} × ${height} мм${extent.left||extent.right||extent.top||extent.bottom?` · ${trim?"с планками":"со щитом"} ${extent.width} × ${extent.height} мм`:""}">${lines.join("")}</svg>`;
}
