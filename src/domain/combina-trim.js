import { TRIM_SIDE_DEFAULTS, combinaTrimEdges } from "./combina.js";
import { round1 } from "../utils.js";

// Face rectangles of the closing strips, shared by the drawings and the parts list. Coordinates are in millimeters from the
// nominal upper-left, with the floor at y=group.height.
export function combinaTrimGeometry(group) {
  if (!group?.trim?.enabled) return null;
  const width=Number(group.width), height=Number(group.height);
  const {left:leftSide,right:rightSide,top,stepped}=combinaTrimEdges(group.trim);
  const left=leftSide.width, right=rightSide.width, side=Math.max(left,right)||TRIM_SIDE_DEFAULTS.ear_mm;
  const columns=group.skyline || group.columns || [];
  const entries=[];
  // at — index of the outline column that the strip belongs to.
  const add=(kind,x,y,w,h,corners=[],at)=>{
    if(w>0 && h>0) entries.push({kind,x,y,w,h,corners,...(at===undefined?{}:{at})});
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
      add("riser",x,Math.min(a,b)-top,w,Math.abs(a-b),a<b?["tr"]:["tl"],a<b?i-1:i);
    }
    for(const [i,col] of columns.entries()){
      const isFirst=i===0,isLast=i===columns.length-1;
      const corners=[...(!isFirst&&level(columns[i-1])>level(col)?["tl"]:[]),
        ...(!isLast&&level(columns[i+1])>level(col)?["tr"]:[])];
      add("top",col.x,level(col)-top,col.width,top,corners,i);
    }
  }
  return {left,right,top,sides:{left:leftSide,right:rightSide},width:round1(width+left+right),height:round1(height+top),entries};
}
