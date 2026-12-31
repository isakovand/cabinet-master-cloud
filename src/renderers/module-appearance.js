// Project files only contain preset keys, never CSS or SVG markup.
export const palettes = [
  ["gray", "Серый", "#b4b6b8", "#69717a", "#ced3d8", "#eff1f3"],
  ["graphite", "Графит", "#646970", "#39404a", "#acb1bb", "#e2e5eb"],
  ["ivory", "Слоновая кость", "#e3dac6", "#9b8058", "#e6dac5", "#faf4e9"]
];

export function moduleAppearance(value) {
  const style = value?.style === "matte" ? "matte" : "drawing";
  const palette = palettes.some(([key]) => key === value?.palette) ? value.palette : "gray";
  return {style, palette};
}

let sequence = 0;
export function modulePaint(value) {
  const {style,palette} = moduleAppearance(value);
  const matte = style === "matte";
  const [,,base,edge,side,top] = palettes.find(([name]) => name === palette);
  if (!matte) return {
    ink:"#242d34", edge, side, top, paper:"#fff",
    back:top, rear:side, defs:""
  };
  const prefix = "cm-mat-" + (++sequence) + "-";
  const defs = [];
  const tone = amount => {
    const target = amount > 0 ? 255 : 0;
    return "rgb(" + base.slice(1).match(/../g).map(hex => {
      const n = parseInt(hex,16);
      return Math.round(n+(target-n)*Math.abs(amount));
    }).join(",") + ")";
  };
  function gradient(name,stops,x=1,y=0) {
    const id=prefix+name;
    defs.push(`<linearGradient id="${id}" x2="${x}" y2="${y}">${stops.map(([at,v])=>
      `<stop offset="${at}" stop-color="${tone(v)}"/>`).join("")}</linearGradient>`);
    return "url(#"+id+")";
  }
  const front=gradient("front",[[0,.35],[1,.08]],.7,1);
  return {
    ink:"#242b31", outline:tone(-.56), paper:front, edge:front,
    side:gradient("side",[[0,-.14],[1,-.29]]),
    inner:gradient("inner",[[0,-.08],[.84,-.28],[1,-.51]]),
    top:gradient("top",[[0,.34],[1,.12]],.5,1),
    back:gradient("back",[[0,-.57],[.44,-.26],[1,-.16]],0,1),
    rear:gradient("rear",[[0,-.42],[1,-.1]],0,1),
    floor:gradient("floor",[[0,-.49],[.48,-.06],[1,.21]],-.08,1),
    defs:"<defs>"+defs.join("")+"</defs>"
  };
}

/** Щит между корпусами: древесный тон, чтобы не сливался с корпусами при любой их окраске. */
export const BOARD_PAINT = Object.freeze({ top: "#e3c49a", side: "#b98d5a", edge: "#c99a63", ink: "#6f4e2a" });

/** Готовые цвета щита. Первый стоит по умолчанию и в проект не пишется. */
export const BOARD_COLORS = Object.freeze([["", "Дерево", BOARD_PAINT.edge], ["#f4f2ec", "Белый"], ["#a9adb0", "Серый"], ["#4b5056", "Графит"], ["#7a5232", "Орех"]]);

const shade = (color, amount) => "#" + color.slice(1).match(/../g).map(hex => {
  const n = parseInt(hex, 16), target = amount > 0 ? 255 : 0;
  return Math.round(n + (target - n) * Math.abs(amount)).toString(16).padStart(2, "0");
}).join("");
/** Лицо щита ровно того цвета, что выбран; верх светлее, бок темнее. */
export const boardPaint = board => /^#[0-9a-f]{6}$/i.test(board?.color ?? "")
  ? { top: shade(board.color, .3), side: shade(board.color, -.2), edge: board.color, ink: shade(board.color, -.55) } : BOARD_PAINT;
