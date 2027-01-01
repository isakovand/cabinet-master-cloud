import { calculateShelfDrilling, hangerOpeningIndices } from "../domain/drilling.js";
import { partitionLayout, sectionLayout } from "../domain/section-shelves.js";
import { modulePadHeight, hasOpenBottom, hasBottomPanel, rearRailCount, REAR_BASE_RAIL_MM, BASE_SIDE_EXTENSION_MM, moduleThickness } from "../domain/cabinet-base.js";
import {
  CHEBURASHKA_DIRECTION_LEFT,
  CHEBURASHKA_DIRECTION_RIGHT,
  DETAIL_GROUP_VERTICAL,
  LEG_HEIGHT_MM,
  MODULE_TYPE_CABINET,
  MODULE_TYPE_CHEBURASHKA,
  MODULE_TYPE_INDUCTION,
  MODULE_TYPE_RAIL_HEIGHTS_MM,
  MODULE_TYPE_SINK
} from "../config.js";
import { positiveInteger, round1 } from "../utils.js";
import { buildModuleLegGeometry, buildModulePreviewOffsets } from "./module-svg.js";

export const PDF_MM_TO_PT = 72 / 25.4;
export const LABEL_FORMATS = Object.freeze({
  "100x100": Object.freeze({ widthMm: 100, heightMm: 100, pxPerMm: 12 }),
  "50x30": Object.freeze({ widthMm: 50, heightMm: 30, pxPerMm: 14 })
});

const text = (value, x, y, maxWidth, baseSize, minSize, options = {}) => ({
  type: "text", value: String(value || "").trim(), x, y, maxWidth, baseSize, minSize,
  align: options.align || "left", weight: options.weight || 700
});
const board = (x, y, width, height) => ({ type: "board", x, y, width, height });

export function getLabelFormatConfig(format) {
  return LABEL_FORMATS[format] || LABEL_FORMATS["100x100"];
}

export function buildLabelDimensionsText(module) {
  return `${round1(module.height_mm)}*${round1(module.width_mm)}*${round1(module.depth_mm)}`;
}

export function getLabelLayoutClass(module) {
  const width = Math.max(1, module.width_mm);
  const height = Math.max(1, module.height_mm);
  if (height / width >= 1.35) return "label-tall";
  if (width / height >= 1.35) return "label-wide";
  return "label-square";
}

export function buildLabelPdfPages(modules, settings, options = {}) {
  const pages = [];
  modules.forEach((module) => {
    const combinaLocation = getLabelFormatConfig(settings.format) === LABEL_FORMATS["100x100"]
      ? options.getCombinaLocation?.(module) : null;
    for (let copyIndex = 0; copyIndex < positiveInteger(module.qty, 1); copyIndex += 1) {
      pages.push({
        ...settings,
        module,
        moduleName: module.id,
        dimensions: buildLabelDimensionsText(module),
        materialThicknessMm: options.materialThicknessMm,
        workingShelfGaps: options.getWorkingShelfGaps?.(module) || [],
        ...(combinaLocation ? { combinaLocation } : {})
      });
    }
  });
  return pages;
}

export function buildModuleShapeCommands(module, box, options = {}) {
  const moduleType = [MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION, MODULE_TYPE_CHEBURASHKA].includes(module.type)
    ? module.type : MODULE_TYPE_CABINET;
  const width = Math.max(1, module.width_mm);
  const height = Math.max(1, module.height_mm);
  // Ножки входят в габарит рисунка на этикетке ровно так же, как на превью:
  // корпус ужимается, чтобы всё поместилось в отведённую рамку.
  const padHeightMm = modulePadHeight(module);
  const legHeightMm = module.bottomModule ? LEG_HEIGHT_MM : padHeightMm;
  const scale = Math.min(box.width / width, box.height / (height + legHeightMm));
  const shapeWidth = Math.min(box.width, Math.max(5, width * scale));
  const legHeight = legHeightMm * scale;
  const blockHeight = Math.min(box.height, Math.max(5, height * scale) + legHeight);
  const shapeHeight = Math.max(1, blockHeight - legHeight);
  const x = box.x + (box.width - shapeWidth) / 2;
  const y = box.y + (box.height - blockHeight) / 2;
  const thickness = Math.min(
    Math.max(0.55, Number(moduleThickness(module, options.materialThicknessMm) || 0) * scale),
    Math.max(0.55, shapeWidth / 3), Math.max(0.55, shapeHeight / 3)
  );
  const rawEarWidth = moduleType === MODULE_TYPE_CHEBURASHKA ? Math.max(0, module.cheburashkaEar_mm) * scale : 0;
  const earWidth = Math.min(rawEarWidth, Math.max(0, shapeWidth - thickness * 3));
  const leftEar = moduleType === MODULE_TYPE_CHEBURASHKA && module.cheburashkaDirection === CHEBURASHKA_DIRECTION_LEFT;
  const rightEar = moduleType === MODULE_TYPE_CHEBURASHKA && module.cheburashkaDirection === CHEBURASHKA_DIRECTION_RIGHT;
  const leftX = leftEar ? x + thickness + earWidth : x;
  const rightX = rightEar ? x + shapeWidth - thickness * 2 - earWidth : x + shapeWidth - thickness;
  const leftFull = moduleType !== MODULE_TYPE_CHEBURASHKA || rightEar;
  const rightFull = moduleType !== MODULE_TYPE_CHEBURASHKA || leftEar;
  const innerX = x + thickness;
  const innerY = y + thickness;
  const innerWidth = Math.max(0, shapeWidth - thickness * 2);
  const innerHeight = Math.max(0, hasOpenBottom(module)||hasBottomPanel(module) ? shapeHeight - thickness*2 - (hasOpenBottom(module)?BASE_SIDE_EXTENSION_MM*scale:0) : shapeHeight - thickness);
  const commands = [
    board(leftX, leftFull ? y : y + thickness, thickness, leftFull ? shapeHeight : innerHeight),
    board(rightX, rightFull ? y : y + thickness, thickness, rightFull ? shapeHeight : innerHeight),
    board(innerX, y, innerWidth, thickness),
    ...(rearRailCount(module)>=1?[board(innerX,y+shapeHeight-REAR_BASE_RAIL_MM*scale,innerWidth,REAR_BASE_RAIL_MM*scale)]:hasBottomPanel(module)?[board(innerX, y + shapeHeight - thickness, innerWidth, thickness)]:[]),
    ...(rearRailCount(module)===2?[board(innerX,innerY,innerWidth,REAR_BASE_RAIL_MM*scale)]:[])
  ];
  if ([MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(moduleType)) {
    commands.push(board(innerX, innerY, innerWidth, Math.min(innerHeight, Math.max(thickness, (MODULE_TYPE_RAIL_HEIGHTS_MM[moduleType] || 0) * scale))));
  }
  if (moduleType === MODULE_TYPE_CABINET) {
    buildModulePreviewOffsets(module, innerY, innerHeight, thickness, options.workingShelfGaps || [])
      .forEach((top) => commands.push(board(innerX, top, innerWidth, thickness)));
    const parts = partitionLayout(module, innerX, innerWidth, thickness, Number(options.materialThicknessMm) || 16.5);
    parts.partitions.forEach((position) => commands.push(board(position, innerY, thickness, innerHeight)));
    for (const section of sectionLayout(module, Number(options.materialThicknessMm) || 16.5)) {
      if (!section.error) section.marks.forEach((mark) => commands.push(board(parts.sections[section.index], y + (mark - 5) * scale - thickness, parts.widths[section.index], thickness)));
    }
  }
  if(hangerOpeningIndices(module).length){
    const rods=calculateShelfDrilling(module,{materialThickness_mm:Number(options.materialThicknessMm)||16.5,backPanelEnabled:false}).points.filter(p=>p.kind==="hanger"&&!p.invalid);
    for(const rod of rods)commands.push({type:"fill",color:"#555",x:innerX,y:y+rod.y*scale-Math.max(.3,10*scale),width:innerWidth,height:Math.max(.6,20*scale)});
  }
  if (module.bottomModule && legHeight > 0) {
    buildModuleLegGeometry(module, { x, top: y + shapeHeight, scaledWidth: shapeWidth, scale, legHeight })
      .forEach((piece) => commands.push(board(piece.x, piece.y, piece.width, piece.height)));
  }
  if(padHeightMm) commands.push(board(x,y+shapeHeight,thickness,legHeight),board(x+shapeWidth-thickness,y+shapeHeight,thickness,legHeight));
  return commands;
}

// A label uses solid dark fill rather than a colour-only highlight so that
// cabinet locations remain unambiguous when printed on monochrome stock.
export function buildCombinaLocationCommands(group, selectedId, box) {
  const width = Number(group?.width), height = Number(group?.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return [];
  const cells = (group.columns || []).flatMap(col => col.cells || [])
    .filter(cell => !cell.empty && !cell.module?.empty);
  if (!cells.some(cell => cell.module?.id === selectedId)) return [];
  const pad = 0.4;
  const scale = Math.min((box.width - 2 * pad) / width, (box.height - 2 * pad) / height);
  const originX = box.x + (box.width - width * scale) / 2;
  const originY = box.y + (box.height - height * scale) / 2;
  const commands = [];
  for (const cell of cells) {
    const x = Number(cell.x), y = Number(cell.y), w = Number(cell.width), h = Number(cell.height);
    if (![x,y,w,h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 || x+w > width+0.1 || y+h > height+0.1) continue;
    const rectangle = { x: originX+x*scale, y: originY+y*scale, width:w*scale, height:h*scale };
    if (cell.module?.id === selectedId) commands.push({type:"fill",color:"#171717",...rectangle});
    commands.push({type:"stroke",color:"#171717",lineWidth:0.35,...rectangle});
  }
  return commands.some(c => c.type === "fill") ? commands : [];
}

export function buildLabelCanvasModel(settings) {
  const config = getLabelFormatConfig(settings.format);
  const commands = [
    { type: "fill", color: "white", x: 0, y: 0, width: config.widthMm, height: config.heightMm }
  ];
  if (settings.format === "50x30") {
    commands.push(
      text(settings.companyName, 25, 2.8, 44, 3.1, 1.8, { align: "center", weight: 500 }),
      text(settings.projectName, 25, 7.5, 44, 7.4, 4, { align: "center", weight: 900 }),
      text(settings.moduleName, 25, 16.2, 44, 4.4, 2.7, { align: "center", weight: 900 }),
      text(settings.dimensions, 25, 22.1, 44, 2.8, 1.9, { align: "center", weight: 900 })
    );
    return { ...config, commands };
  }
  const shapeOptions = { materialThicknessMm: settings.materialThicknessMm, workingShelfGaps: settings.workingShelfGaps };
  const location = buildCombinaLocationCommands(settings.combinaLocation, settings.module?.id, {x:54,y:32,width:40,height:46});
  if (location.length) {
    commands.push(
      text(settings.companyName, 50, 4.5, 90, 5.4, 3.4, { align: "center", weight: 500 }),
      text(settings.companyDescription, 50, 11, 90, 3.6, 2.3, { align: "center", weight: 500 }),
      text(settings.projectName, 50, 16, 90, 13.5, 6, { align: "center", weight: 900 }),
      ...buildModuleShapeCommands(settings.module, { x: 6, y: 32, width: 40, height: 46 }, shapeOptions),
      ...location,
      text(settings.moduleName, 50, 80, 90, 8, 4.8, { align: "center", weight: 900 }),
      text(settings.dimensions, 50, 90, 90, 4.7, 3, { align: "center", weight: 900 })
    );
    return { ...config, commands };
  }
  const layout = getLabelLayoutClass(settings.module);
  if (layout === "label-tall") {
    commands.push(
      ...buildModuleShapeCommands(settings.module, { x: 7.5, y: 7.5, width: 22, height: 84 }, shapeOptions),
      text(settings.companyName, 62, 8, 58, 7.2, 3.8, { align: "center", weight: 500 }),
      text(settings.companyDescription, 62, 15.5, 58, 4.6, 2.6, { align: "center", weight: 500 }),
      text(settings.projectName, 62, 32, 58, 18, 8, { align: "center", weight: 900 }),
      text(settings.moduleName, 62, 51, 58, 10, 5.2, { align: "center", weight: 900 }),
      text(settings.dimensions, 62, 64, 58, 4.7, 3, { align: "center", weight: 900 })
    );
  } else if (layout === "label-wide") {
    commands.push(
      text(settings.companyName, 50, 6.5, 82, 7.2, 3.8, { align: "center", weight: 500 }),
      text(settings.companyDescription, 50, 14, 82, 4.6, 2.6, { align: "center", weight: 500 }),
      ...buildModuleShapeCommands(settings.module, { x: 23, y: 24.5, width: 54, height: 25 }, shapeOptions),
      text(settings.projectName, 50, 55, 78, 18, 8, { align: "center", weight: 900 }),
      text(settings.moduleName, 50, 74, 78, 10, 5.2, { align: "center", weight: 900 }),
      text(settings.dimensions, 50, 87, 78, 4.7, 3, { align: "center", weight: 900 })
    );
  } else {
    commands.push(
      text(settings.companyName, 67, 9, 48, 7.2, 3.8, { align: "center", weight: 500 }),
      text(settings.companyDescription, 67, 16.5, 48, 4.6, 2.6, { align: "center", weight: 500 }),
      ...buildModuleShapeCommands(settings.module, { x: 7.5, y: 41, width: 30, height: 42 }, shapeOptions),
      text(settings.projectName, 67, 42, 48, 18, 8, { align: "center", weight: 900 }),
      text(settings.moduleName, 67, 61, 48, 10, 5.2, { align: "center", weight: 900 }),
      text(settings.dimensions, 67, 74, 48, 4.7, 3, { align: "center", weight: 900 })
    );
  }
  return { ...config, commands };
}

export function buildNestingPlacementModuleName(placement) {
  const copies = positiveInteger(placement.moduleCopyCount, 1);
  const copy = Math.min(copies, positiveInteger(placement.moduleCopyIndex, 1));
  return `${placement.moduleId}${copies > 1 ? `-${copy}` : ""}`;
}

export function getNestingPartLabelCategory(placement) {
  if (String(placement.detailId || "").startsWith("custom:")) return "C";
  if (placement.partName === "Полка") return "S";
  if (placement.partGroup === DETAIL_GROUP_VERTICAL) return "V";
  return "H";
}

export function buildNestingPartLabelPages(plan, projectName) {
  return [...(plan?.sheets || [])].sort((a, b) => a.sheetNo - b.sheetNo).flatMap((sheet) => {
    const positions = new Map();
    return [...sheet.placements]
      .sort((a, b) => a.column - b.column || a.y_mm - b.y_mm || a.x_mm - b.x_mm)
      .map((placement) => {
        const columnPosition = (positions.get(placement.column) || 0) + 1;
        positions.set(placement.column, columnPosition);
        return {
          sheetNo: sheet.sheetNo, columnNo: placement.column + 1, columnPosition,
          projectName: String(projectName || "").trim() || "Untitled",
          moduleName: buildNestingPlacementModuleName(placement),
          category: getNestingPartLabelCategory(placement),
          dimensions: `${round1(placement.height_mm)}*${round1(placement.width_mm)}`
        };
      });
  });
}

export function buildNestingLabelCanvasModel(label) {
  const config = LABEL_FORMATS["50x30"];
  return { ...config, commands: [
    { type: "fill", color: "white", x: 0, y: 0, width: config.widthMm, height: config.heightMm },
    { type: "stroke", color: "#050505", lineWidth: 0.45, x: 5.2, y: 9.1, width: 11.5, height: 11.5 },
    text(label.category, 10.95, 10.25, 9.2, 8.3, 7, { align: "center", weight: 900 }),
    text(label.projectName, 24, 3.6, 23.5, 4.2, 2.5, { weight: 500 }),
    text(label.moduleName, 24, 10.1, 23.5, 6.5, 3.8, { weight: 900 }),
    text(label.dimensions, 24, 20.2, 23.5, 4.6, 2.8, { weight: 500 })
  ] };
}
