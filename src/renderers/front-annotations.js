import { round1 } from "../utils.js";

// Coordinates are in cabinet millimeters, from the front upper left. The
// caller supplies the elevation/isometric projection and rendered font size.
// Outlines are transparent so all internal shelves and drawers remain visible.
export function renderFrontAnnotations(g, projectPoint, { fontSize, scale=1, overview=false, muted=false } = {}) {
  if (!g || !(g.w>0 && g.h>0)) return "";
  const {w,t,shelves,shelfOpenings,facadePlan}=g;
  const point=(x,y)=>projectPoint(x,y).map(round1);
  const line=(x,y)=>point(x,y).join(" ");
  const lines=[];
  if(facadePlan && !facadePlan.error){
    for(const [i,f] of facadePlan.fronts.entries()){
      const a=f.left??facadePlan.left,width=f.width??facadePlan.width,b=a+width;
      const end=f.top+f.height;
      lines.push(`<polygon data-facade-outline="${i+1}" points="${[[a,f.top],[b,f.top],[b,end],[a,end]].map(p=>point(...p).join(",")).join(" ")}" fill="none" stroke="${muted?"#c4c7c8":"#436f68"}" stroke-width="1.25" stroke-dasharray="5 3" vector-effect="non-scaling-stroke" pointer-events="none"><title>Фасад ${i+1}: ${width} × ${f.height} мм</title></polygon>`);
    }
  }
  if(shelves?.length && shelfOpenings?.length){
    const inside=Math.max(0,w-2*t);
    const x=t+inside*(muted?.5:.22);
    const F=fontSize??Math.min(Math.max(w,g.h)*.052,w*.105)*scale;
    const tick=Math.min(inside*.04,12/scale);
    for(const [i,[a,b]] of shelfOpenings.entries()){
      const gap=round1(b-a);
      if(!(gap>=0)) continue;
      const f=Math.max(F*.44,Math.min(F,gap*scale*.63||F*.44));
      const [tx,ty]=point(x+(muted?0:tick*2),(a+b)/2);
      lines.push(`<g data-shelf-gap="${gap}" pointer-events="none"><title>Просвет ${i+1}: ${gap} мм</title>${muted?"":`<path d="M${line(x,a)}L${line(x,b)} M${line(x-tick,a)}L${line(x+tick,a)} M${line(x-tick,b)}L${line(x+tick,b)}" stroke="${overview?"#9a9da0":"#526c68"}" stroke-width="${overview?".55":".8"}" vector-effect="non-scaling-stroke" fill="none"/>`}<text x="${tx}" y="${ty}" dominant-baseline="middle" text-anchor="${muted?"middle":"start"}" font-size="${round1(f)}" font-weight="${overview?400:600}" fill="${muted?"#a3a7aa":overview?"#777c80":"#253b39"}" stroke="#fff" stroke-width="${round1(f*(overview?.09:.17))}" stroke-linejoin="round" paint-order="stroke fill">${gap}</text></g>`);
    }
  }
  return lines.join("");
}
