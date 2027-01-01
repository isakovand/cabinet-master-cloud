import { modulePadHeight, hasOpenBottom, moduleLowerClearance, moduleThickness } from "../domain/cabinet-base.js";
import { renderAdjustableLegIso } from "./adjustable-leg.js";
import { drawerFloorOffset, guideAxes } from "../domain/drawer-guides.js";
import { modulePaint } from "./module-appearance.js";
import { DRAWER_TYPE_REAR_300, LEG_HEIGHT_MM, MODULE_TYPE_CHEBURASHKA } from "../config.js";
import { calculateBaseDetails, calculateDrawerParts, countModuleLegs } from "../domain/details.js";
import { calculateShelfDrilling, calculateBottomDrillShapes, shelfOpeningsFromMarks } from "../domain/drilling.js";
import { drawerSectionIndex, drawerSpace, drillingFaces, partitionLayout, sectionLayout } from "../domain/section-shelves.js";
import { copyFacades, distributeFacades, facadeBottomThickness, facadeAxisRule, planFacades, copyOpeningFacades, planOpeningFacades } from "../domain/facades.js";
import { normalizeModule } from "../domain/project.js";
import { escapeHtml } from "../ui/html.js";
import { round1 } from "../utils.js";
import { renderFrontAnnotations } from "./front-annotations.js";

// Schematic placement for systems without a known mounting dimension.
const previewClearance = 10;

// Positions are measured from the top. Keep each drawer in one opening, in list order.
function placeDrawers(drawers, openings, clearance, depth=Infinity) {
  let next = 0;
  const placed = [];
  for (const [start, end] of openings) {
    const first = next;
    let free = end - start;
    while (next < drawers.length && drawers[next].height <= free && drawers[next].parts.bottomDepth <= depth) {
      free -= drawers[next++].height;
    }
    if (next === first) continue;
    const lowerGap = Math.min(clearance, free);
    const gap = (free - lowerGap) / (next - first);
    let cursor = start;
    for (let i = first; i < next; i++) {
      cursor += gap + drawers[i].height;
      placed.push({ ...drawers[i], bottom: cursor });
    }
  }
  return placed;
}

export function moduleGeometry(raw, project, drawerSlideSettings) {
  const m = normalizeModule(raw, 0, project.drawerSlideSystem);
  // Drawers keep the board of the project, the cabinet may have its own.
  const board = Number(project.materialThickness_mm), t = moduleThickness(m, project);
  const { width_mm: w, height_mm: h } = m;
  const { items } = calculateBaseDetails({ ...project, modules: [{ ...m, qty: 1 }], customDetails: [] }, { drawerSlideSettings });
  const part = name => items.find(item => item.partName === name);
  const bottom = part("Дно");
  const rearBaseRail = part("Планка нижняя задняя");
  const rearTopRail = part("Планка верхняя задняя");
  const roof = part("Крыша");
  const d = bottom?.height_mm ?? part("Левая боковина")?.width_mm ?? 0;
  const rail = part("Планка верхняя");
  const shelf = part("Полка");
  const drilling = calculateShelfDrilling(m, project);
  // The central support hole is 5 mm below the underside of the shelf.
  const shelves = drilling.marksTop.map(mark => round1(mark - 5));
  const openings = [];
  let start = rail?.height_mm ?? t;
  for (const offset of shelves) {
    openings.push([start, offset - t]);
    start = offset;
  }
  openings.push([start, h - moduleLowerClearance(m,t)]);
  // Drawers in one part of the cabinet also stop at the shelves of that part.
  const space = drawerSpace(m, board), section = sectionLayout(m, t)[drawerSectionIndex(m)];
  const drawerOpenings = section?.marks.length && !section.error && !shelves.length
    ? shelfOpeningsFromMarks(m, t, section.marks).map(o => [o.start, o.end]) : openings;
  const drawers = [];
  let total = 0;
  for (const drawer of m.drawers) {
    const parts = calculateDrawerParts(space.width, drawer, project.drawerSlideSystem, drawerSlideSettings);
    const customSide = drawerSlideSettings?.[drawer.type==="low"?"lowSideMm":drawer.type==="medium"?"mediumSideMm":"highSideMm"];
    const sideHeight = !parts.isBlumTandem && Number.isFinite(customSide) ? customSide
      : !parts.isBlumTandem && (drawer.type === DRAWER_TYPE_REAR_300 || drawer.rearHeight_mm)
      ? calculateDrawerParts(space.width, { ...drawer, rearHeight_mm: undefined, type: drawer.type === DRAWER_TYPE_REAR_300 ? "high" : drawer.type }, project.drawerSlideSystem, drawerSlideSettings).rearHeight + board
      : parts.isBlumTandem ? parts.sideHeight : parts.rearHeight + board;
    const height = parts.isBlumTandem ? sideHeight : Math.max(sideHeight, parts.rearHeight + board);
    total += drawer.qty;
    // Never allocate an unbounded array for an invalid quantity in an imported project.
    const count = Math.min(drawer.qty, Math.floor(h / Math.max(1, height)), 500);
    for (let i = 0; i < count; i++) drawers.push({ parts, height, sideHeight });
  }
  const rule = facadeAxisRule(project.drawerSlideSystem,drawerSlideSettings);
  const axes = guideAxes(drilling.points);
  const offset = drawerFloorOffset(project.drawerSlideSystem,drawerSlideSettings);
  const grass = project.drawerSlideSystem === "grass";
  const clearance = rule && (grass || Number.isFinite(drawerSlideSettings?.floorOffsetMm)) && !drawers.at(-1)?.parts.isBlumTandem
    ? Math.max(0,rule.first-offset-t) : previewClearance;
  const scheme = copyFacades(m.facadeScheme);
  const scoped=copyOpeningFacades(m.openingFacadeSchemes,m.shelves_count);
  const scopedPlans=Object.entries(scoped).map(([i,s])=>{const o=openings[Number(i)];return o?planOpeningFacades(m,s,{index:Number(i),start:o[0],end:o[1],clearance:round1(o[1]-o[0])},project.drawerSlideSystem,drawerSlideSettings,t):null;}).filter(p=>p&&!p.error);
  const facadePlan = Object.keys(scoped).length?{fronts:scopedPlans.flatMap(p=>p.fronts).sort((a,b)=>a.top-b.top)}:scheme && planFacades(m, distributeFacades(scheme,h,t,facadeBottomThickness(m,t)), project.drawerSlideSystem,drawerSlideSettings,t);
  const fronts = facadePlan?.fronts?.filter(front => front.guide);
  // Keep each valid drilled position even when a neighbouring drawer cannot fit.
  function fit(bottoms, keepValid = false) {
    if (bottoms?.length !== total || drawers.length !== total) return null;
    let previous = 0;
    const placed = [];
    for (const [i,drawer] of drawers.entries()) {
      const bottom = round1(bottoms[i]);
      const top = round1(bottom - drawer.height);
      if (top < previous || drawer.parts.bottomDepth>d || !drawerOpenings.some(([a,b]) => top >= a && bottom <= b)) {
        if (keepValid) continue;
        return null;
      }
      placed.push({ ...drawer, bottom });
      previous = bottom;
    }
    return placed;
  }
  const useAxes = rule && drawers.every(d => !d.parts.isBlumTandem);
  const fromAxis = y => round1(y + offset);
  const guided = useAxes && axes.length && total;
  let placed = guided ? fit(axes.map(fromAxis), true) : null;
  let warning = placed && placed.length < total ? "Проверьте высоты ящиков и оси направляющих." : "";
  if (guided && axes.length !== total) warning = "Количество ящиков и осей не совпадает. Показана примерная схема.";
  placed ??= (!guided ? fit(fronts?.map(front => {
    const end = front.top + front.height;
    if (useAxes && front.axis != null) return fromAxis(h-front.axis);
    return Math.min(end,h-t)-previewClearance;
  })) : null) ?? placeDrawers(drawers, drawerOpenings, clearance,d);
  return { m, w, h, t, board, d, bottom, roof, rearBaseRail, ...(rearTopRail ? {rearTopRail}:{}), rail, shelf, shelves, shelfOpenings:openings, facadePlan, drilling, drawers: placed, space, drawerSection: section?.index ?? null,
    warning, missing: total - placed.length, back: part("Задняя стенка"), legs: countModuleLegs({ ...m, qty: 1 }) };
}

export function renderModuleIsometric(raw, project, settings, detailed = false, { overview=false, showDepth=false } = {}) {
  const g = moduleGeometry(raw, project, settings);
  const { m, w, h, t, board, d, bottom, rail, shelves, drawers, legs } = g;
  const paint = modulePaint(project.moduleAppearance);
  const { ink, edge, paper, side, top } = paint;
  const ear = m.type === MODULE_TYPE_CHEBURASHKA ? m.cheburashkaEar_mm : 0;
  const left = m.type === MODULE_TYPE_CHEBURASHKA && m.cheburashkaDirection === "left";
  const right = m.type === MODULE_TYPE_CHEBURASHKA && !left;
  const x0 = left ? -ear : t;
  const padHeight = modulePadHeight(m);
  const leg = legs ? LEG_HEIGHT_MM : padHeight;
  // Use the same projection for every cabinet, regardless of its contents.
  const depthShift = .45;
  const frontSlope = .15;
  const depthSlope = .24;
  const projectPoint = (x,y,z) => [round1(x + depthShift*y), round1(frontSlope*x - depthSlope*y - z)];
  const point = xyz => projectPoint(...xyz).join(",");
  const lines = [paint.defs];
  function face(points, fill, stroke = paint.outline ?? ink) {
    lines.push(`<polygon points="${points.map(point).join(" ")}" fill="${fill}" stroke="${stroke}" vector-effect="non-scaling-stroke"/>`);
  }
  function box(name,x,y,z,a,b,c,front=paper,cap=top) {
    if (!(a > 0 && b > 0 && c > 0)) return;
    const X=x+a,Y=y+b,Z=z+c;
    lines.push(`<g data-part="${name}">`);
    face([[x,y,z],[X,y,z],[X,y,Z],[x,y,Z]],front);
    const inner = name === "left" || (name === "drawer-side" && x < g.space.x+g.space.width/2);
    face([[X,y,z],[X,Y,z],[X,Y,Z],[X,y,Z]],name === "foot" ? "#303536" : inner ? paint.inner ?? side : side);
    const floor = ["shelf","section-shelf","bottom","drawer-bottom"].includes(name);
    face([[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]],floor ? paint.floor ?? cap : cap);
    lines.push("</g>");
  }
  face([[0,0,-leg-10],[w+40,0,-leg-10],[w+40,d,-leg-10],[0,d,-leg-10]],paint.defs ? "#e5e5e5" : "#e7efec","none");
  if (legs) {
    const ix=Math.min(60,w/3),iy=Math.min(40,d/3),rear=Math.min(80,d/3);
    const xs = legs === 6 ? [ix,w/2,w-ix] : [ix,w-ix];
    for (const y of [d-rear,iy]) for (const x of xs) lines.push(renderAdjustableLegIso({x,y,floor:-leg,height:leg,maxDiameter:Math.min(55,w/3,d/3),projectPoint}));
  }
  if (padHeight && !legs) {
    const a=Math.min(hasOpenBottom(m)?t:36,w/3,d/3), insetX=Math.min(60,w/3), insetY=Math.min(40,d/3);
    const xs=hasOpenBottom(m)?[t/2,w-t/2]:(w>=700?[insetX,w/2,w-insetX]:[insetX,w-insetX]);
    for (const y of [d-insetY,insetY]) for (const x of xs) box("foot",x-a/2,y-a/2,-padHeight,a,a,padHeight,"#303536","#414748");
  }
  if (g.back) {
    const dx=(w-g.back.width_mm)/2, dz=(h-g.back.height_mm)/2;
    face([[dx,d,dz],[w-dx,d,dz],[w-dx,d,h-dz],[dx,d,h-dz]],paint.back);
  }
  if (left && bottom) box("bottom",x0,0,0,bottom.width_mm,d,t,edge);
  box("left",0,0,left?moduleLowerClearance(m,t):0,t,d,left?h-t-moduleLowerClearance(m,t):h,paper,edge);
  if (!left && bottom) box("bottom",x0,0,0,bottom.width_mm,d,t,edge);
  if (g.rearBaseRail) box("rear-base-rail",t,Math.max(0,d-t),0,g.rearBaseRail.width_mm,t,g.rearBaseRail.height_mm,paper,edge);
  if (g.rearTopRail) box("rear-top-rail",t,Math.max(0,d-t),Math.max(0,h-t-g.rearTopRail.height_mm),g.rearTopRail.width_mm,t,g.rearTopRail.height_mm,paper,edge);
  if (rail) {
    // Show only the rear and front rails. Induction still needs three pieces in the cut list.
    box("rail",t,d-t,h-rail.height_mm,rail.width_mm,t,rail.height_mm,paper,edge);
    for (const hole of bottom ? calculateBottomDrillShapes(m,bottom) : []) {
      const x=t+hole.y, y=hole.x, X=x+hole.height, Y=y+hole.width;
      face([[x,y,t],[X,y,t],[X,Y,t],[x,Y,t]],"#729c95","none");
    }
  }
  if (detailed) for (const p of drillingFaces(m, project)[0].points) {
    const [cx,cy]=projectPoint(t,p.x,h-p.y);
    lines.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="${p.invalid?"#ba3434":ink}"/>`);
  }
  const layers = shelves.map(offset => ({ offset, draw: () =>
    box("shelf",t,0,h-offset,g.shelf.width_mm,g.shelf.height_mm,t,edge,paper) }));
  for(const rod of g.drilling.points.filter(p=>p.kind==="hanger"&&!p.invalid)){
    layers.push({offset:rod.y,draw:()=>{
      const [x,y]=projectPoint(t,rod.x,h-rod.y),[X,Y]=projectPoint(w-t,rod.x,h-rod.y);
      lines.push(`<g data-part="hanger-rod"><line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="#545b5e" stroke-width="20" stroke-linecap="round"/><line x1="${x}" y1="${y-3}" x2="${X}" y2="${Y-3}" stroke="#a4abad" stroke-width="5" stroke-linecap="round"/></g>`);
    }});
  }
  const {x:ox,width:cw}=g.space;
  // In a divided cabinet drawers are painted together with their own part.
  const drawerLayers=g.drawerSection===null?layers:[];
  drawers.forEach(({parts:p,bottom:offset,sideHeight}) => {
    drawerLayers.push({offset,draw:()=>{
      const a=p.bottomWidth,b=p.bottomDepth,x=ox+(cw-a)/2,y=0,z=h-offset;
      const rear=p.rearWidth ?? p.frontBackWidth;
      const wall=p.isBlumTandem?board:Math.max(2,Math.min(14,(cw-2*board-a)/2));
      const sx=p.isBlumTandem?ox+(cw-rear)/2-wall:x-wall;
      const inside=cw-2*(sx-ox+wall);
      // Paint the floor over the inner face of the far side, behind the near side.
      box("drawer-side",sx,y,z,wall,b,sideHeight,paper,edge);
      box("drawer-bottom",sx+wall,y,z+(p.isBlumTandem?12:0),inside,b,board,edge);
      box("drawer-back",ox+(cw-rear)/2,y+b-board,z+(p.isBlumTandem?29:board),rear,board,p.rearHeight ?? p.frontBackHeight,paint.rear,edge);
      box("drawer-side",2*ox+cw-sx-wall,y,z,wall,b,sideHeight,paper,edge);
    }});
  });
  layers.sort((a,b)=>b.offset-a.offset).forEach(layer=>layer.draw());
  // Left to right: each partition hides what stands behind it on its left.
  const parts=partitionLayout(m,t,w-2*t,t), sections=sectionLayout(m,t);
  for (let i=0;i<=parts.partitions.length;i++) {
    const section=sections[i];
    const own=i===g.drawerSection?drawerLayers:[];
    if (section && !section.error) for (const mark of section.marks) own.push({offset:mark-5,draw:()=>
      box("section-shelf",section.x,0,h-(mark-5),section.width,Math.max(0,d-5),t,edge,paper)});
    own.sort((a,b)=>b.offset-a.offset).forEach(layer=>layer.draw());
    if (i<parts.partitions.length) {
      const lower=moduleLowerClearance(m,t);
      box("partition",parts.partitions[i],0,lower,t,d,h-t-lower,edge,paper);
    }
  }
  if (right) box("right",w-t,0,moduleLowerClearance(m,t),t,d,h-t-moduleLowerClearance(m,t),paper,edge);
  if (rail) box("rail",t,0,h-rail.height_mm,rail.width_mm,t,rail.height_mm,paper,edge);
  else if(g.roof) box("roof",x0,0,h-t,g.roof.width_mm,d,t,edge);
  if (!right) box("right",w-t,0,0,t,d,h,paper,edge);
  const size=Math.max(100,w+depthShift*d,h+depthSlope*d+frontSlope*w+leg);
  lines.push(renderFrontAnnotations(g,(x,y)=>projectPoint(x,0,h-y),{overview,fontSize:Math.min(size*(overview?.033:.047),w*(overview?.075:.10))}));
  if(overview){
    const label=`${w} × ${h}${showDepth?` × ${m.depth_mm}`:""}`;
    const font=Math.min(size*.046,w/(label.length*.61+1),h*.16);
    const [x,y]=projectPoint(w/2,0,h-Math.max(t+font*.8,h*.075));
    lines.push(`<text data-cabinet-size="true" x="${x}" y="${y}" font-size="${round1(font)}" font-weight="700" text-anchor="middle" dominant-baseline="middle" fill="#253236" stroke="#fff" stroke-width="${round1(font*.13)}" paint-order="stroke fill" pointer-events="none">${label}</text>`);
  }
  const margin=detailed?size*.15:size*.045;
  const shift=left?ear:0;
  if (detailed) {
    const dim=(a,b,dx,dy,value)=>{
      const [x,y]=projectPoint(...a), [X,Y]=projectPoint(...b);
      const angle=Math.atan2(Y-y,X-x)*180/Math.PI;
      lines.push(`<path d="M${x} ${y}l${dx} ${dy}L${X+dx} ${Y+dy}L${X} ${Y}" fill="none" stroke="#648681" vector-effect="non-scaling-stroke"/>`);
      for (const [u,v] of [[x+dx,y+dy],[X+dx,Y+dy]]) lines.push(`<circle cx="${u}" cy="${v}" r="${size*.005}" fill="#f17e4f"/>`);
      lines.push(`<text transform="translate(${(x+X)/2+dx} ${(y+Y)/2+dy}) rotate(${angle})" y="${-size*.009}" text-anchor="middle" fill="${ink}" font-size="${size*.041}" font-weight="600">${value}</text>`);
    };
    const off=size*.084;
    if (rail && rail.height_mm > size*.075) dim([w,0,h-rail.height_mm],[w,0,h],-off,0,rail.height_mm);
    dim([0,0,0],[w,0,0],0,leg+off,w);
    dim([w,0,0],[w,d,0],0,leg+off,m.depth_mm);
    dim([0,0,0],[0,0,h],-off-shift,0,h);
  }
  const pad=size*.04;
  const bounds=[-shift-margin,-h-depthSlope*d-pad,w+depthShift*d+shift+margin+pad+(right?ear:0),h+depthSlope*d+frontSlope*w+leg+margin+pad];
  const note = [g.warning, g.missing ? "Не поместилось ящиков на схеме: "+g.missing : ""].filter(Boolean).join(" ");
  const warning=note ? `<span class="iso-warning">${note}</span>` : "";
  return `<svg class="module-iso" role="img" aria-label="${escapeHtml(m.id)} · ${w} × ${h} × ${m.depth_mm} мм" viewBox="${bounds.join(" ")}" stroke-linejoin="round" stroke-width="${paint.defs ? (detailed ? .85 : .6) : (detailed ? 1.4 : .95)}">${lines.join("")}</svg>${warning}`;
}
