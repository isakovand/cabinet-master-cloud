import { TRIM_SIDE_DEFAULTS, boardCell, combinaBoardReach, combinaClearance, combinaEdgeDepth, combinaSetback, combinaTrimEdges } from "./combina.js";
import { round1 } from "../utils.js";

// Face rectangles of the closing strips, shared by the drawings and the parts list. Coordinates are in millimeters from the
// nominal upper-left, with the floor at y=group.height.
export function combinaTrimGeometry(group) {
  if (!group?.trim?.enabled) return null;
  const width=Number(group.width), height=Number(group.height);
  const {left:leftSide,right:rightSide,top,bottom,roof,base,stepped}=combinaTrimEdges(group.trim);
  const left=leftSide.width, right=rightSide.width, side=Math.max(left,right)||TRIM_SIDE_DEFAULTS.ear_mm;
  const columns=group.skyline || group.columns || [];
  const entries=[];
  // at — index of the outline column that the strip belongs to.
  const add=(kind,x,y,w,h,corners=[],at)=>{
    if(w>0 && h>0) entries.push({kind,x,y,w,h,corners,...(at===undefined?{}:{at})});
  };
  const level=col=>stepped?Math.max(0,height-(Number(col?.height)||height)):0;
  const first=level(columns[0]), last=level(columns.at(-1));
  // A roof or a lower panel lies over the ends of the sides, or fits between them.
  const rise=roof&&!roof.inside?0:top, drop=base?.type==="panel"&&!base.inside?0:bottom;
  const addSide=(kind,x,y,w,h,corners)=>{
    const pieces=sidePieces(group,kind,y,round1(y+h));
    pieces.forEach((piece,i)=>{
      add(kind,x,piece.y,w,piece.h,corners.filter(c=>c[0]==="t"?i===0:i===pieces.length-1));
      if(w>0&&piece.h>0&&piece.front&&pieces.length===1&&group.trim[kind]?.type!=="panel")entries.at(-1).front=piece.front;
      if(pieces.length>1&&w>0&&piece.h>0)Object.assign(entries.at(-1),{piece:{index:i,count:pieces.length,front:piece.front,depth:piece.depth}});
    });
  };
  addSide("left",-left,first-rise,left,height-first+rise+drop,["bl","tl"]);
  addSide("right",width,last-rise,right,height-last+rise+drop,["br","tr"]);
  if (roof) {
    // Neighboring columns of one height share one roof.
    const runs=[];
    for(const [i,col] of (stepped&&columns.length?columns:[{x:0,width}]).entries()){
      const y=level(col), last=runs.at(-1);
      if(last&&Math.abs(last.y-y)<.05)last.width=round1(last.width+col.width);
      else runs.push({at:i,x:col.x,width:col.width,y});
    }
    runs.forEach((run,i)=>{
      const from=i||roof.inside?0:left, to=i<runs.length-1||roof.inside?0:right;
      add("top",round1(run.x-from),round1(run.y-top),round1(run.width+from+to),top,[],stepped?run.at:undefined);
      Object.assign(entries.at(-1),combinaEdgeDepth(group,"top",run),{count:runs.length,index:i});
    });
  } else if (!stepped || !columns.length) {
    add("top",0,-top,width,top,[]);
  } else {
    // Where an upper column ends, the short riser lies against the
    // taller edge on the empty side of the neighboring column.
    for(let i=1;i<columns.length;i++){
      const before=columns[i-1], after=columns[i], a=level(before), b=level(after);
      if(a===b) continue;
      const w=Math.min(side,a<b?after.width:before.width);
      const x=a<b?after.x:after.x-w;
      add("riser",x,Math.min(a,b)-top,w,Math.abs(a-b),a<b?["tr"]:["tl"],a<b?i-1:i);
    }
    for(const [i,col] of columns.entries()){
      const isFirst=i===0,isLast=i===columns.length-1;
      const corners=[...(!isFirst&&level(columns[i-1])>level(col)?["tl"]:[]),
        ...(!isLast&&level(columns[i+1])>level(col)?["tr"]:[])];
      add("top",col.x,level(col)-top,col.width,top,corners,i);
    }
  }
  // The top strip and the risers lie on the face of the cabinets they close, which may stand back from the deepest ones.
  for(const entry of entries)if((entry.kind==="top"&&!roof)||entry.kind==="riser"){
    const front=stripFront(group,entry,entry.at===undefined?{x:0,width}:columns[entry.at],top);
    if(front)entry.front=front;
  }
  if(base){
    const plinth=base.type==="plinth", h=plinth?combinaClearance(group):bottom, over=base.type==="panel"&&!base.inside;
    add("bottom",over?-left:0,plinth?round1(height-h):height,over?round1(width+left+right):width,h);
    if(h>0)Object.assign(entries.at(-1),combinaEdgeDepth(group,"bottom"));
  }
  return {left,right,top,bottom,sides:{left:leftSide,right:rightSide,...(roof?{top:roof}:{}),...(base?{bottom:base}:{})},width:round1(width+left+right),height:round1(height+top+bottom),entries};
}

/**
 * A board that stands out past the product cuts the side strip: one piece ends under it and the next one stands on it.
 * Every piece follows the cabinets beside it, so a shallower upper part gets a shallower panel.
 */
function sidePieces(group,kind,from,to) {
  const cells=(group.columns||[]).flatMap(col=>col.cells), outside=cell=>kind==="left"?cell.x<-.05:cell.x+cell.width>group.width+.05;
  const cuts=cells.filter(cell=>cell.module.board).map(boardCell).filter(outside).sort((a,b)=>a.y-b.y);
  const pieces=[];
  let at=from;
  for(const {y,height} of [...cuts,{y:to,height:0}]){
    if(y-at>.05)pieces.push({y:at,h:round1(y-at)});
    at=Math.max(at,round1(y+height));
  }
  const edge=cell=>kind==="left"?cell.x<.05:cell.x+cell.width>group.width-.05;
  return pieces.map(piece=>{
    const beside=cells.filter(cell=>!cell.module.empty&&edge(cell)&&cell.y<piece.y+piece.h-.05&&cell.y+cell.height>piece.y+.05).map(cell=>cell.module);
    if(!beside.length)return {...piece,front:0,depth:group.depth};
    const front=Math.min(...beside.map(module=>combinaSetback(group,module)));
    return {...piece,front,depth:round1(Math.max(...beside.map(module=>combinaSetback(group,module)+module.depth_mm))-front)};
  });
}

function stripFront(group,{kind,y,h},{x,width},top) {
  const over=(group.columns||[]).flatMap(col=>col.cells||[]).filter(cell=>cell.module&&!cell.module.empty&&cell.x<x+width-.05&&cell.x+cell.width>x+.05);
  const highest=Math.min(...over.map(cell=>cell.y));
  const beside=over.filter(cell=>kind==="riser"?cell.y<y+top+h-.05&&cell.y+cell.height>y+top+.05:cell.y<highest+.05);
  return beside.length?Math.min(...beside.map(cell=>combinaSetback(group,cell.module))):0;
}

/** Everything seen from the front: cabinets, strips and boards that stand out to the sides. */
export function combinaExtent(group) {
  const trim=combinaTrimGeometry(group), reach=combinaBoardReach(group);
  const left=Math.max(trim?.left||0,reach.left), right=Math.max(trim?.right||0,reach.right), top=trim?.top||0, bottom=trim?.bottom||0;
  return {left,right,top,bottom,width:round1(Number(group.width)+left+right),height:round1(Number(group.height)+top+bottom)};
}

/** From where to where a strip goes in depth; zero is the face of the deepest cabinets, face is the facade thickness. */
export function plankReach(group,trim,{kind,piece,front=0,depth},face) {
  const spec=trim.sides[kind], at=(piece?.front??front)+(spec?.back_mm||0), deep=piece?.depth??depth??Math.max(0,Number(group.depth)||0);
  return spec?.type==="panel"?[at-(spec.over_mm??face),at+deep]:[at-face,at+(spec?.type==="return"?Math.min(deep,spec.size_mm-face):0)];
}
