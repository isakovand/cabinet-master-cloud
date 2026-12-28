import { round1 } from "../utils.js";

// Visual proportions from the reference adjustable cabinet plinth foot.
// Diameters are illustrative, not mounting dimensions or drilling inputs.
export const ADJUSTABLE_LEG_PROFILE = Object.freeze([
  {part:"plate",from:.82,to:1,diameter:55,fill:"#85898d"},
  {part:"post",from:.32,to:.82,diameter:31,fill:"#989ca0"},
  {part:"thread",from:.18,to:.32,diameter:25,fill:"#7c8185"},
  {part:"heel",from:0,to:.18,diameter:48,fill:"#82878b"}
]);

export function renderAdjustableLegFront(cx,floor,height,maxDiameter) {
  const k=Math.min(1,maxDiameter/(55*height/100))*height/100;
  const shapes=ADJUSTABLE_LEG_PROFILE.map(({part,from,to,diameter,fill})=>{
    const width=diameter*k, y=floor-to*height, h=(to-from)*height;
    const lines=part==="thread"?[.25,.5,.75].map(t=>`<path d="M${round1(cx-width*.43)} ${round1(y+h*t)}H${round1(cx+width*.43)}" stroke="#b6bbbe" stroke-width=".35"/>`).join(""):"";
    return `<rect data-leg-piece="${part}" x="${round1(cx-width/2)}" y="${round1(y)}" width="${round1(width)}" height="${round1(h)}" fill="${fill}" stroke="#4c5155" stroke-width=".35"/>${lines}`;
  });
  return `<g data-part="leg" data-floor-y="${round1(floor)}" data-leg-height="${round1(height)}">${shapes.join("")}</g>`;
}

export function renderAdjustableLegIso({x,y,floor,height,maxDiameter,projectPoint}) {
  const k=Math.min(1,maxDiameter/(55*height/100))*height/100;
  const point=(r,angle,z)=>projectPoint(x+r*Math.cos(angle),y+r*Math.sin(angle),z).map(round1).join(",");
  const n=24, angle0=Math.atan(.45), angles=Array.from({length:n+1},(_,i)=>angle0-i*2*Math.PI/n);
  const ring=(r,z,anglesToUse=angles)=>anglesToUse.map(theta=>point(r,theta,z));
  const parts=[...ADJUSTABLE_LEG_PROFILE].reverse().map(({part,from,to,diameter,fill})=>{
    const r=diameter*k/2, z0=floor+from*height,z1=floor+to*height;
    const front=angles.slice(0,n/2+1);
    const side=[...ring(r,z0,front),...ring(r,z1,[...front].reverse())].join(" ");
    const top=ring(r,z1).join(" ");
    const highlight=ring(r,z1,front).join(" ");
    const threads=part==="thread"?[.25,.5,.75].map(t=>`<polyline points="${ring(r+.25,z0+(z1-z0)*t,front).join(" ")}" fill="none" stroke="#585e62" stroke-width=".45" vector-effect="non-scaling-stroke"/>`).join(""):"";
    return `<g data-leg-piece="${part}"><polygon points="${side}" fill="${fill}" stroke="#4c5155" vector-effect="non-scaling-stroke"/><polygon points="${top}" fill="#aeb3b6" stroke="#4c5155" vector-effect="non-scaling-stroke"/><polyline points="${highlight}" fill="none" stroke="#b6bbbe" stroke-width=".5" vector-effect="non-scaling-stroke"/>${threads}</g>`;
  });
  return `<g data-part="leg" data-leg-height="${height}">${parts.join("")}</g>`;
}
