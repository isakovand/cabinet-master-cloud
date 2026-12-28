import { SHELF_HOLE_DIAMETER_MM } from "../config.js";
import { drillLocalX } from "../domain/drilling.js";
import { buildNestingPlacementModuleName, getNestingPartLabelCategory } from "../renderers/labels.js";

// DXF 2000, millimetres. INFO and SHEET are references, never toolpaths.
const layerColors = {
  "0": 7, CUT_OUTER: 1, CUT_INNER: 30, DRILL_SHELF: 5, DRILL_GUIDE: 3,
  POCKET_TANDEM: 6, INFO: 8, SHEET: 7
};

// Counterclockwise. A bulge belongs to the vertex starting an arc.
// For a capsule, omit zero-length straights between adjacent quarter arcs.
function corners(x, y, w, h, r) {
  if (!(w > 0 && h > 0 && r >= 0 && 2 * r <= Math.min(w, h))) {
    throw new Error("Проверьте размеры контура.");
  }
  const right = x + w, top = y + h;
  if (!r) return [[x,y], [right,y], [right,top], [x,top]];
  const arc = Math.tan(Math.PI / 8);
  return [
    [x+r,y], [right-r,y,arc], [right,y+r], [right,top-r,arc],
    [right-r,top], [x+r,top,arc], [x,top-r], [x,y+r,arc]
  ].filter((_, i) => i % 2 || (i % 4 === 0 ? w : h) > 2*r);
}

export function renderNestingDxf(sheet) {
  const out = [];
  let handle = 256;
  const id = () => (handle++).toString(16).toUpperCase();
  function emit(...values) {
    for (const value of values) {
      if (typeof value === "number" && !Number.isFinite(value)) throw new Error("Проверьте координаты деталей.");
      out.push(typeof value === "number" ? Number(value.toFixed(12)) : value);
    }
  }
  function entity(type, layer, subclass) {
    emit(0,type, 5,id(), 100,"AcDbEntity", 8,layer, 100,subclass);
  }
  function rect(layer, x, y, w, h, radius = 0) {
    const vertices = corners(x, y, w, h, radius);

    entity("LWPOLYLINE", layer, "AcDbPolyline");
    emit(90,vertices.length, 70,1);
    for (const [x,y,bulge] of vertices) {
      emit(10,x, 20,y);
      if (bulge) emit(42,bulge);
    }
  }
  const { width_mm: width, length_mm: length } = sheet;
  emit(0,"SECTION", 2,"HEADER", 9,"$ACADVER", 1,"AC1015", 9,"$INSUNITS", 70,4,
    9,"$MEASUREMENT", 70,1, 9,"$EXTMIN", 10,0, 20,0, 30,0,
    9,"$EXTMAX", 10,width, 20,length, 30,0, 0,"ENDSEC");
  emit(0,"SECTION", 2,"TABLES", 0,"TABLE", 2,"LAYER", 5,id(), 100,"AcDbSymbolTable", 70,Object.keys(layerColors).length);
  for (const [layer,color] of Object.entries(layerColors)) {
    emit(0,"LAYER", 5,id(), 100,"AcDbSymbolTableRecord", 100,"AcDbLayerTableRecord",
      2,layer, 70,0, 62,color, 6,"CONTINUOUS");
  }
  emit(0,"ENDTAB", 0,"ENDSEC", 0,"SECTION", 2,"ENTITIES");
  rect("SHEET", 0, 0, width, length);
  const holes = new Map();
  for (const part of sheet.placements) {
    // Nesting uses a top-left origin. Machined pieces are never rotated by the planner.
    const { x_mm: x, y_mm: y, width_mm: w, height_mm: h, drillPoints = [], drillShapes = [] } = part;
    const bottom = length - y - h;
    const name = buildNestingPlacementModuleName(part).replace(/^m(?=\d)/, "M");
    if (part.rotated && (drillPoints.length || drillShapes.length)) {
      throw new Error(name + " — отключите поворот деталей с присадкой.");
    }
    rect("CUT_OUTER", x, bottom, w, h);
    for (const point of drillPoints) {
      const radius = SHELF_HOLE_DIAMETER_MM / 2;
      const dx = drillLocalX(part, point.x);
      if (dx < radius || dx > w-radius || point.y < radius || point.y > h-radius) {
        throw new Error(name + " — отверстие выходит за край детали.");
      }
      const cx = x + dx, cy = length - y - point.y;
      const layer = point.kind === "guide" ? "DRILL_GUIDE" : "DRILL_SHELF";
      const key = cx.toFixed(5) + "," + cy.toFixed(5);
      if (holes.has(key)) {
        if (holes.get(key) !== layer) throw new Error(name + " — отверстия полки и направляющей совпадают.");
        continue;
      }
      holes.set(key, layer);
      entity("CIRCLE", layer, "AcDbCircle");
      emit(10,cx, 20,cy, 30,0, 40,radius);
    }
    for (const shape of drillShapes) {
      if (shape.type !== "roundedRect") throw new Error(name + " — неизвестная форма обработки.");
      const layer = part.blumTandemSide ? "POCKET_TANDEM" : "CUT_INNER";
      rect(layer, x + shape.x, length - y - shape.y - shape.height, shape.width, shape.height, shape.radius);
    }
    const label = name.replace(/[^A-Za-z0-9_-]/g, "_") + getNestingPartLabelCategory(part);
    const size = Math.min(20, h/3, w/(label.length+2));
    entity("TEXT", "INFO", "AcDbText");
    emit(10,x+w/2, 20,bottom+h/2, 30,0, 40,size, 1,label, 72,1,
      11,x+w/2, 21,bottom+h/2, 31,0, 100,"AcDbText", 73,2);
  }
  emit(0,"ENDSEC", 0,"EOF");
  return out.join("\r\n") + "\r\n";
}
