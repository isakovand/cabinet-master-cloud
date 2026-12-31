import { hasOpenBottom, hasBottomPanel, moduleLowerClearance, rearRailCount, REAR_BASE_RAIL_MM } from "../domain/cabinet-base.js";
import { renderAdjustableLegFront } from "./adjustable-leg.js";
import { escapeHtml } from "../ui/html.js";
import { round1 } from "../utils.js";
import { renderDrillingAnnotations } from "./drilling-annotations.js";
import { drawerSectionIndex, partitionLayout, sectionLayout } from "../domain/section-shelves.js";
import { renderFrontAnnotations } from "./front-annotations.js";
import { LEG_CENTER_MIN_WIDTH_MM } from "../config.js";
import { boardPaint } from "./module-appearance.js";
import { TRIM_SIDE_DEFAULTS, combinaSetback, combinaTrimEdges } from "../domain/combina.js";

// Shared visual trim geometry: these are display-only face rectangles,
// not physical modules or parts. Coordinates are in millimeters from the
// nominal upper-left, with the floor at y=group.height.
export function combinaTrimGeometry(group) {
  if (!group?.trim?.enabled) return null;
  const width=Number(group.width), height=Number(group.height);
  const {left:leftSide,right:rightSide,top,stepped,corner_mm}=combinaTrimEdges(group.trim);
  const left=leftSide.width, right=rightSide.width, side=Math.max(left,right)||TRIM_SIDE_DEFAULTS.ear_mm;
  const columns=group.skyline || group.columns || [];
  const entries=[];
  const add=(kind,x,y,w,h,corners=[])=>{
    if(w>0 && h>0) entries.push({kind,x,y,w,h,corners});
  };
  const level=col=>stepped?Math.max(0,height-(Number(col?.height)||height)):0;
  const first=level(columns[0]), last=level(columns.at(-1));
  add("left",-left,first-top,left,height-first+top,["bl","tl"]);
  add("right",width,last-top,right,height-last+top,["br","tr"]);
  if (!stepped || !columns.length) {
    add("top",0,-top,width,top,[]);
  } else {
    // Where an upper column ends, the short riser lies against the
    // taller edge on the empty side of the neighboring column.
    for(let i=1;i<columns.length;i++){
      const before=columns[i-1], after=columns[i], a=level(before), b=level(after);
      if(a===b) continue;
      const w=Math.min(side,a<b?after.width:before.width);
      const x=a<b?after.x:after.x-w;
      add("riser",x,Math.min(a,b)-top,w,Math.abs(a-b),a<b?["tr"]:["tl"]);
    }
    for(const [i,col] of columns.entries()){
      const isFirst=i===0,isLast=i===columns.length-1;
      const corners=[...(!isFirst&&level(columns[i-1])>level(col)?["tl"]:[]),
        ...(!isLast&&level(columns[i+1])>level(col)?["tr"]:[])];
      add("top",col.x,level(col)-top,col.width,top,corners);
    }
  }
  return {left,right,top,corner:corner_mm||0,sides:{left:leftSide,right:rightSide},width:round1(width+left+right),height:round1(height+top),entries};
}

// Round only the specified outward corners, not the cabinet/trim seams.
export function trimOutline(rect) {
  const {x,y,w,h,corners}=rect, X=x+w,Y=y+h;
  const r=c=>corners.includes(c)?Math.min(3,w/2,h/2):0;
  const tl=r("tl"),tr=r("tr"),br=r("br"),bl=r("bl");
  return `M${x+tl} ${y}H${X-tr}Q${X} ${y} ${X} ${y+tr}V${Y-br}Q${X} ${Y} ${X-br} ${Y}H${x+bl}Q${x} ${Y} ${x} ${Y-bl}V${y+tl}Q${x} ${y} ${x+tl} ${y}Z`;
}

export function renderCombinaSvg(group, { thickness = 17, selectedId = "", compact = false, geometry, interactive = false, drillingSheet = false, visualEditor = null, selection = null } = {}) {
  const W=Number(group.width), H=Number(group.height);
  if (!(W>0 && H>0)) return "";
  const trim=compact?null:combinaTrimGeometry(group);
  const scale=Math.min(700/(trim?.width||W),670/(trim?.height||H)), width=round1(W*scale), height=round1(H*scale);
  const pad=compact?4:26, bottom=compact?4:(trim?57:43);
  const sidePad=(trim?.left||0)*scale, rightPad=(trim?.right||0)*scale, topPad=(trim?.top||0)*scale;
  const tops = group.skyline || group.columns, varied = tops.some(col => Number.isFinite(col.height) && Math.abs(col.height-H)>.05);
  const rect=(x,y,w,h,extra="")=>`<rect x="${round1(x)}" y="${round1(y)}" width="${round1(Math.max(0,w))}" height="${round1(Math.max(0,h))}" ${extra}/>`;
  const lines=[], drillLabels=[];
  const dimInk=drillingSheet?"#a3a7aa":"#263435", sizeInk=drillingSheet?"#a3a7aa":"#253236", dimLine=drillingSheet?"#b8bbbd":"#4a5050";
  for (const col of group.columns) for (const cell of col.cells) {
    const m=cell.module, x=cell.x*scale, y=cell.y*scale, w=cell.width*scale, slotH=cell.height*scale;
    const bodyHeight=cell.bodyHeight ?? m.height_mm ?? cell.height;
    const h=bodyHeight*scale;
    const base=Number(cell.base_mm ?? m.combina?.base_mm ?? 0);
    const support=()=>{
      if (![100,7,3].includes(base)) return;
      const a=Math.min(hasOpenBottom(m)&&base!==100?thickness:36,cell.width/3)*scale, offset=Math.min(60,cell.width/3)*scale;
      const xs=hasOpenBottom(m)&&base!==100?[thickness*scale/2,w-thickness*scale/2]:(cell.width>=LEG_CENTER_MIN_WIDTH_MM?[offset,w/2,w-offset]:[offset,w-offset]);
      for(const at of xs) {
        if(base===100)lines.push(renderAdjustableLegFront(x+at,y+slotH,base*scale,Math.min(55,cell.width/3)*scale));
        else lines.push(rect(x+at-a/2,y+slotH-base*scale,a,base*scale,
          `data-part="foot" fill="#303536" stroke="#303536" stroke-width=".5"`));
      }
    };
    if(m.board){
      const setback=combinaSetback(group,m);
      lines.push(rect(x,y,w,slotH,`data-part="board"${setback?` data-setback="${setback}"`:""} fill="${drillingSheet?"#eceeee":m.id===selectedId?"#9fc7b4":boardPaint(m.board).edge}" stroke="${drillingSheet?"#a3a7aa":boardPaint(m.board).ink}" stroke-width=".7"`));
      continue;
    }
    if(m.empty){
      if(m.id===selectedId)lines.push(rect(x,y,w,slotH,'data-selected-opening="true" fill="#deebe6" stroke="#16806f" stroke-width="2" stroke-dasharray="4 2"'));
      support();
      if(!compact && w>36 && slotH>18) lines.push(`<text x="${round1(x+w/2)}" y="${round1(y+slotH/2)}" text-anchor="middle" font-size="11" fill="${drillingSheet?"#a3a7aa":"#798386"}">Проём</text>`);
      if(drillingSheet && !compact && w>36 && slotH>32) lines.push(`<text data-opening-size="true" x="${round1(x+w/2)}" y="${round1(y+slotH/2+14)}" text-anchor="middle" font-size="${Math.min(12,w/9)}" fill="${sizeInk}">${cell.width} × ${bodyHeight}</text>`);
      continue;
    }
    const active=m.id===selectedId, t=Math.max(1,Math.min(thickness*scale,w/2,h/2));
    const light=active?"#deebe6":"#fff";
    const board='fill="#d2d2d2" stroke="#3d4547" stroke-width=".7"';
    lines.push(`<g ${interactive?`data-combina-module="${escapeHtml(m.id)}" tabindex="0" role="button" aria-label="Открыть ${escapeHtml(m.id)}"`:""}>`);
    lines.push(rect(x,y,w,h,`fill="${light}" stroke="${!compact&&!hasBottomPanel(m)?"none":"#333"}" stroke-width="1"`));
    support();
    if(!compact) {
      // Each cell has its own pair of side panels and roof and bottom.
      // Adjacent cells intentionally keep both panels at shared seams.
      lines.push(rect(x,y,t,h,board),rect(x+w-t,y,t,h,board),rect(x+t,y,w-2*t,t,board));
      if(rearRailCount(m)>=1)lines.push(rect(x+t,y+h-REAR_BASE_RAIL_MM*scale,w-2*t,REAR_BASE_RAIL_MM*scale,'data-part="rear-base-rail" fill="#e4e7e7" stroke="#687176" stroke-width=".7"'));
      else if(hasBottomPanel(m)) lines.push(rect(x+t,y+h-t,w-2*t,t,board));
      if(rearRailCount(m)===2)lines.push(rect(x+t,y+t,w-2*t,REAR_BASE_RAIL_MM*scale,'data-part="rear-top-rail" fill="#e4e7e7" stroke="#687176" stroke-width=".7"'));
      let g;
      if(geometry) try{g=geometry(m)}catch{}
      for (const at of g?.shelves||[]) lines.push(rect(x+t,y+at*scale-t,w-2*t,t,board));
      const parts=partitionLayout(m,x+t,w-2*t,t,thickness), sections=sectionLayout(m,thickness), drawerSection=drawerSectionIndex(m);
      for (const at of parts.partitions) lines.push(rect(at,y+t,t,h-t-moduleLowerClearance(m,thickness)*scale,board));
      for (const section of sections) {
        const guides=drillingSheet&&section.index===drawerSection?(g?.drilling?.points||[]).filter(p=>p.kind==="guide"):[];
        if(section.error||!(section.marks.length||guides.length))continue;
        const left=parts.sections[section.index], partWidth=parts.widths[section.index];
        for (const mark of section.marks) lines.push(rect(left,y+(mark-5)*scale-t,partWidth,t,'data-part="section-shelf" fill="#d2d2d2" stroke="#3d4547" stroke-width=".7"'));
        // Same datum as the side panel: from its top end to the hole centre.
        if(drillingSheet) drillLabels.push(renderDrillingAnnotations({height:bodyHeight,marksTop:section.marks,points:guides},{x:left,y,width:partWidth,height:h},scale));
      }
      for(const drawer of g?.drawers||[]) {
        const bh=drawer.height*scale;
        lines.push(rect((drawerSection===null?x+t:parts.sections[drawerSection])+1,y+drawer.bottom*scale-bh,(drawerSection===null?w-2*t:parts.widths[drawerSection])-2,bh,'fill="#e7e8e7" stroke="#465154" stroke-width=".8"'));
      }
      for(const p of g?.drilling?.points||[])if(p.kind==="hanger"&&!p.invalid)lines.push(`<line data-part="hanger-rod" pointer-events="none" x1="${round1(x+t)}" y1="${round1(y+p.y*scale)}" x2="${round1(x+w-t)}" y2="${round1(y+p.y*scale)}" stroke="#626a6c" stroke-width="${Math.max(1.5,20*scale)}" stroke-linecap="round"/>`);
      if(drillingSheet) drillLabels.push(renderDrillingAnnotations(drawerSection===null?g?.drilling:g?.drilling&&{...g.drilling,points:g.drilling.points.filter(p=>p.kind!=="guide")},{x,y,width:w,height:h},scale));
      if(visualEditor){
        const selected=m.id===selectedId;
        if(selected&&["shelves","facades"].includes(visualEditor.tab)) {
          for(const [index,opening] of (g?.shelfOpenings||[]).entries()){
            const a=opening[0]*scale, b=opening[1]*scale;
            if(b<=a)continue;
            const isOpen=visualEditor.openingIndex===index;
            lines.push(rect(x+t,y+a,w-2*t,b-a,`data-visual-opening="${index}" data-visual-module="${escapeHtml(m.id)}" tabindex="0" role="button" aria-label="Выбрать проём ${index+1} в ${escapeHtml(m.id)}" fill="${isOpen?"#e9f5dc":"transparent"}" fill-opacity="${isOpen?".22":"1"}" stroke="${isOpen?"#659342":"none"}" stroke-dasharray="4 3"`));
          }
        }
        if(selected&&visualEditor.tab==="shelves"&&visualEditor.sectionIndex!=null&&sections[visualEditor.sectionIndex])
          lines.push(rect(parts.sections[visualEditor.sectionIndex],y+t,parts.widths[visualEditor.sectionIndex],h-t-moduleLowerClearance(m,thickness)*scale,'data-selected-section="true" pointer-events="none" fill="#e9f5dc" fill-opacity=".35" stroke="#659342" stroke-dasharray="4 3"'));
        for(const [index,at] of (g?.shelves||[]).entries()){
          const sy=round1(y+(at-thickness/2)*scale);
          const isSelected=selected&&visualEditor.shelfIndex===index&&visualEditor.tab==="shelves";
          lines.push(`<g data-visual-shelf="${index}" data-visual-module="${escapeHtml(m.id)}" tabindex="0" role="button" aria-label="${escapeHtml(m.id)} · Полка ${index+1}"><rect x="${round1(x+t)}" y="${round1(sy-8)}" width="${round1(Math.max(0,w-2*t))}" height="16" fill="transparent" pointer-events="all"/><path d="M${round1(x+t)} ${sy}H${round1(x+w-t)}" stroke="${isSelected?"#38694e":"transparent"}" stroke-width="${isSelected?5:1}" vector-effect="non-scaling-stroke"/><path d="M${round1(x+t)} ${sy}H${round1(x+w-t)}" stroke="transparent" stroke-width="16" vector-effect="non-scaling-stroke" pointer-events="stroke"/></g>`);
        }
      }
      const annotations=renderFrontAnnotations(g,(px,py)=>[x+px*scale,y+py*scale],{scale,overview:true,muted:drillingSheet,fontSize:Math.min(10,Math.max(7,w*.075))});
      lines.push(visualEditor?`<g pointer-events="none">${annotations}</g>`:annotations);
      if(w>33&&h>19) lines.push(`<text x="${round1(x+w/2)}" y="${round1(y+Math.min(h*.45,15))}" text-anchor="middle" font-size="${w<60?8:10}" font-weight="600" fill="#253236" paint-order="stroke" stroke="#fff" stroke-width="3">${escapeHtml(m.id)}</text>`);
      if(w>39&&h>29) {
        const depth=m.depth_mm!==group.defaultDepth && group.defaultDepth!=null ? ` × ${m.depth_mm}` : "";
        const label=`${cell.width} × ${bodyHeight}${depth}`;
        const font=Math.min(14,w/(label.length*.6+1),h*.3);
        lines.push(`<text data-cabinet-size="true" x="${round1(x+w/2)}" y="${round1(y+Math.min(h*.82,15+font+3))}" text-anchor="middle" font-size="${round1(font)}" font-weight="700" fill="${sizeInk}" paint-order="stroke" stroke="#fff" stroke-width="2">${label}</text>`);
        const setback=combinaSetback(group,m), note=`от лица ${setback} мм`;
        if(setback&&h>58) lines.push(`<text data-setback="${setback}" x="${round1(x+w/2)}" y="${round1(y+15+font+17)}" text-anchor="middle" font-size="${round1(Math.min(11,w/(note.length*.6+1)))}" fill="${sizeInk}" paint-order="stroke" stroke="#fff" stroke-width="2">${note}</text>`);
      }
    }
    if(active) lines.push(rect(x+1,y+1,Math.max(0,w-2),Math.max(0,h-2),'fill="none" stroke="#16806f" stroke-width="2.2"'+(visualEditor?' pointer-events="none"':"")));
    lines.push("</g>");
  }
  if(trim) {
    lines.push(`<g data-combina-trim="true" pointer-events="none" transform="scale(${scale})" fill="#d9ddde" stroke="#4a5050" stroke-linejoin="round">`);
    for(const plank of trim.entries) lines.push(`<path data-trim="${plank.kind}" d="${trimOutline(plank)}" vector-effect="non-scaling-stroke" stroke-width=".8"/>`);
    lines.push("</g>");
  }
  if(!compact) {
    for(const col of tops) {
      const x=col.x*scale,w=col.width*scale;
      if(varied && Number.isFinite(col.height)){
        const top=(H-col.height)*scale;
        lines.push(`<text x="${round1(x+w/2)}" y="${round1(top-6-topPad)}" data-column-height="${col.height}" text-anchor="middle" font-size="11" font-weight="700" fill="${dimInk}" paint-order="stroke" stroke="#fff" stroke-width="3">${col.height} мм</text>`);
      }
    }
    for(const [ci,col] of (group.baseline || group.columns).entries()) {
      const x=col.x*scale,w=col.width*scale;
      lines.push(`<path d="M${x} ${height+3}v17 M${x+w} ${height+3}v17 M${x} ${height+12}H${x+w}" fill="none" stroke="${dimLine}" stroke-width=".7"/>`);
      lines.push(`<text x="${x+w/2}" y="${height+10}" text-anchor="middle" font-size="${visualEditor?18:11}"${visualEditor?` data-visual-dim="column" data-visual-column="${ci}" tabindex="0" role="button" aria-label="Изменить ширину ${group.free?"нижнего блока":"колонки"} ${ci+1}"`:""} font-weight="700" fill="${visualEditor?"#38694e":dimInk}" paint-order="stroke" stroke="#fff" stroke-width="3">${col.width}</text>`);
    }
    lines.push(`<path d="M0 ${height+25}v12 M${width} ${height+25}v12 M0 ${height+31}H${width} M${-20-sidePad} 0h16 M${-20-sidePad} ${height}h16 M${-14-sidePad} 0V${height}" fill="none" stroke="${dimLine}" stroke-width=".7"/><text x="${width/2}" y="${height+28}" text-anchor="middle" font-size="${visualEditor?20:12}"${visualEditor?' data-visual-dim="width" tabindex="0" role="button" aria-label="Изменить общую ширину"':""} font-weight="700" fill="${visualEditor?"#38694e":dimInk}" paint-order="stroke" stroke="#fff" stroke-width="3">${W} мм</text><text transform="translate(${-17-sidePad} ${height/2}) rotate(-90)" text-anchor="middle" font-size="${visualEditor?20:12}"${visualEditor?' data-visual-dim="height" tabindex="0" role="button" aria-label="Изменить высоту от пола"':""} font-weight="700" fill="${visualEditor?"#38694e":dimInk}" paint-order="stroke" stroke="#fff" stroke-width="3">${H} мм</text>`);
  }
  if(trim) lines.push(`<text x="${width/2}" y="${height+46}" text-anchor="middle" font-size="10" data-trim-dimensions="true" fill="${dimInk}">С планками: ${trim.width} × ${trim.height} мм</text>`);
  lines.push(...drillLabels);
  // Block editor: every block, including an opening, is a toggle over the drawing.
  if(selection) for(const cell of group.columns.flatMap(col=>col.cells).sort((a,b)=>Number(!!a.module.board)-Number(!!b.module.board))) {
    const on=selection.has(cell.module.id);
    if(cell.module.board) {
      // A board is thinner than a finger: its touch area extends to both sides.
      const x=cell.x*scale,y=cell.y*scale,w=cell.width*scale,h=cell.height*scale,px=Math.max(0,22-w)/2,py=Math.max(0,22-h)/2;
      lines.push(`<g data-block="${escapeHtml(cell.module.id)}" tabindex="0" role="button" aria-pressed="${on}" aria-label="Щит, ${cell.width} × ${cell.height} мм">`
        +rect(x-px,y-py,w+2*px,h+2*py,'fill="transparent" stroke="none" pointer-events="all"')+(on?rect(x-2.5,y-2.5,w+5,h+5,'fill="none" stroke="#16806f" stroke-width="2.5" pointer-events="none"'):"")+"</g>");
      continue;
    }
    const x=cell.x*scale,y=cell.y*scale,w=cell.width*scale,h=cell.height*scale,r=Math.min(13,w/4,h/4);
    lines.push(`<g data-block="${escapeHtml(cell.module.id)}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${cell.module.empty?"Проём":escapeHtml(cell.module.id)}, ${cell.width} × ${cell.height} мм">`
      +rect(x+1.5,y+1.5,w-3,h-3,`fill="${on?"#16806f":"transparent"}" fill-opacity="${on?.14:0}" stroke="${on?"#16806f":"none"}" stroke-width="4" pointer-events="all"`)
      +(on?`<circle cx="${round1(x+w-r-7)}" cy="${round1(y+h-r-7)}" r="${round1(r)}" fill="#16806f"/><path d="M${round1(x+w-r*1.5-7)} ${round1(y+h-r-7)}l${round1(r*.38)} ${round1(r*.38)}l${round1(r*.65)} ${round1(-r*.75)}" fill="none" stroke="#fff" stroke-width="2.5"/>`:"")+"</g>");
  }
  return `<svg class="${compact?"combina-mini":"combina-elevation"}" viewBox="${-pad-sidePad} ${-pad-topPad} ${width+2*pad+sidePad+rightPad} ${height+pad+bottom+topPad}" role="img" aria-label="${escapeHtml(group.name||"Комбина")} · ${W} × ${H} мм${trim?` · с планками ${trim.width} × ${trim.height} мм`:""}">${lines.join("")}</svg>`;
}
