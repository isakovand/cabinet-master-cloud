import { round1 } from "../utils.js";

// All coordinates are measured on the physical side panel, never from the
// floor of a combination or from its feet/closing strips.
export function drillingAxes(drilling) {
  if (!drilling || !(drilling.height > 0)) return { shelves: [], guides: [], hangers: [] };
  const inside = y => Number.isFinite(y) && y >= 0 && y <= drilling.height;
  const shelves = (drilling.marksTop || []).filter(inside)
    .map(y => ({ y: round1(y), size: round1(y), invalid: (drilling.points || []).some(p => p.kind !== "guide" && p.invalid && p.shelfIndex === (drilling.marksTop || []).indexOf(y)) }));
  const axes = new Map();
  for (const point of drilling.points || []) {
    if (point.kind !== "guide" || !inside(point.y)) continue;
    const y = round1(point.y);
    axes.set(y, { y, size: round1(drilling.height - point.y),
      invalid: Boolean(axes.get(y)?.invalid || point.invalid) });
  }
  const hangers=(drilling.points||[]).filter(p=>p.kind==="hanger"&&inside(p.y)).map(p=>({y:round1(p.y),size:round1(p.y),invalid:p.invalid,hanger:true}));
  return { shelves, hangers, guides: [...axes.values()].sort((a,b) => a.y-b.y) };
}

// Place each family in its own lane. Move crowded text, not the drilling
// datum: the short leader still touches the exact center/axis.
export function renderDrillingAnnotations(drilling, box, scale) {
  const { shelves, guides, hangers } = drillingAxes(drilling);
  const upper=[...shelves,...hangers];
  if (!(box.width > 0 && box.height > 0 && scale > 0)) return "";
  const result = [];
  // Narrow cabinets still have the entire width for a single datum row.
  // Reserve opposing half-width lanes only where actual rows are close.
  const opposingRows=upper.some(s=>guides.some(g=>Math.abs(s.y-g.y)*scale<24));
  const lane = (items, kind) => {
    if (!items.length) return;
    const left = kind === "shelf";
    const labels = items.map(mark => left ? `${mark.hanger?"Ш ":""}↓ ${mark.size}` : `Н ${mark.size} ↑`);
    const longest = Math.max(...labels.map(label => label.length));
    const laneW = box.width * (opposingRows?.48:.86);
    const f = Math.min(14, laneW/(longest*.54+1.5), box.height/(items.length*1.24+1));
    const step = f*1.24, margin = f*.64;
    if (!(f>0)) return;
    const start = box.y + margin, end = box.y + box.height - margin;
    const sorted = items.map((mark,i) => ({...mark,label:labels[i],target:box.y+mark.y*scale})).sort((a,b)=>a.y-b.y);
    const positions = [];
    for (const [i,mark] of sorted.entries()) positions.push(Math.max(start, Math.min(end,mark.target+(left?f*.55:0)), i?positions[i-1]+step:start));
    for(let i=positions.length-1;i>=0;i--) positions[i]=Math.min(positions[i], i===positions.length-1?end:positions[i+1]-step);
    const edge = left ? box.x : box.x+box.width;
    const dir = left ? 1 : -1;
    const x1 = edge + dir*f*.30, x2 = edge+dir*f*.9, tx = edge+dir*f*1.05;
    sorted.forEach((mark,i) => {
      const color=mark.invalid?"#a41e20":"#182326";
      const y=round1(mark.target), ty=round1(positions[i]);
      result.push(`<g data-drill-kind="${mark.hanger?"hanger":kind}" data-drill-from="${left?"top":"bottom"}" data-drill-mm="${mark.size}" data-drill-axis-top="${mark.y}">`+
        `<path d="M${round1(edge)} ${y}H${round1(x1)}L${round1(x2)} ${ty}" fill="none" stroke="${color}" stroke-width=".8"/>`+
        `<circle cx="${round1(x1)}" cy="${y}" r="1.15" fill="${color}"/>`+
        `<text x="${round1(tx)}" y="${ty}" text-anchor="${left?"start":"end"}" dominant-baseline="middle" font-size="${round1(f)}" font-weight="700" fill="${color}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke fill">${mark.label}</text></g>`);
    });
  };
  lane(upper,"shelf");
  lane(guides,"guide");
  return result.join("");
}
