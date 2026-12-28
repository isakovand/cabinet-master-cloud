import { clampNumber, positiveInteger, round1 } from "../utils.js";

const GROUPING_MODES = new Set(["off", "pairs", "auto"]);

function comparePieces(left, right) {
  if (left.cutLength_mm !== right.cutLength_mm) return right.cutLength_mm - left.cutLength_mm;
  const partName = String(left.partName || "").localeCompare(String(right.partName || ""), "ru");
  return partName || String(left.moduleId || "").localeCompare(String(right.moduleId || ""), "ru");
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
}

/** Strict manufacturing signature: only identical parts may share an outer contour. */
export function getCompoundCompatibilityKey(piece, tolerance_mm = 0.01) {
  const precision = Math.max(0.001, clampNumber(tolerance_mm, 0.01));
  const dimension = (value) => Math.round(clampNumber(value, 0) / precision);
  return JSON.stringify(stableValue({
    material: String(piece.material || ""),
    thickness_mm: dimension(piece.thickness_mm),
    stripWidth_mm: dimension(piece.stripWidth_mm),
    cutLength_mm: dimension(piece.cutLength_mm),
    detailId: String(piece.detailId || ""),
    partName: String(piece.partName || ""),
    partGroup: String(piece.partGroup || ""),
    orientation: String(piece.orientation || ""),
    grainDirection: String(piece.grainDirection || ""),
    edgeBanding: piece.edgeBanding || null,
    drillPoints: piece.drillPoints || [],
    drillShapes: piece.drillShapes || []
  }));
}

/** Loose pairing signature: only material/thickness must match — used by "pairs" mode, which no
 * longer requires the exact same physical detail, just a matching size on one axis. */
function materialThicknessKey(piece, tolerance_mm = 0.01) {
  const precision = Math.max(0.001, clampNumber(tolerance_mm, 0.01));
  const dimension = (value) => Math.round(clampNumber(value, 0) / precision);
  return `${String(piece.material || "")}|${dimension(piece.thickness_mm)}`;
}

/**
 * "pairs" mode candidates: groups of exactly 2 compatible pieces (never more — larger stacks
 * risk shifting during the cut). Unlike "auto" compounds, members do not need to be copies of
 * the same detail — only material/thickness plus ONE of stripWidth_mm/cutLength_mm must match;
 * the other dimension is free and simply sums. A "stacked" pair shares stripWidth_mm (lengths
 * sum, stacked along the sheet length axis). A "sideBySide" pair shares cutLength_mm (widths
 * sum, placed side by side). Unpaired pieces fall through as ordinary singles.
 */
export function buildSizePairCandidates(pieces, geometry) {
  const tool = geometry.tool;
  const precision = 0.01;
  const dimensionKey = (value) => Math.round(clampNumber(value, 0) / precision);
  const buckets = new Map();
  pieces.forEach((piece, sourceIndex) => {
    const key = materialThicknessKey(piece);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push({ ...piece, _sourceIndex: sourceIndex });
  });
  let sequence = 1;
  const candidates = [];
  Array.from(buckets.entries()).sort(([left], [right]) => left.localeCompare(right)).forEach(([, bucketMembers]) => {
    const remaining = [...bucketMembers].sort(comparePieces);
    const take = (index) => remaining.splice(index, 1)[0];
    while (remaining.length) {
      const a = take(0);
      let bestVertical = null;
      let bestRow = null;
      remaining.forEach((candidate, index) => {
        if (dimensionKey(candidate.stripWidth_mm) === dimensionKey(a.stripWidth_mm)) {
          const combinedLength = round1(a.cutLength_mm + candidate.cutLength_mm + tool);
          if (combinedLength <= geometry.availableLength + 0.001 && (!bestVertical || combinedLength > bestVertical.combined)) {
            bestVertical = { index, combined: combinedLength };
          }
        }
        if (dimensionKey(candidate.cutLength_mm) === dimensionKey(a.cutLength_mm)) {
          const combinedWidth = round1(a.stripWidth_mm + candidate.stripWidth_mm + tool);
          if (combinedWidth <= geometry.availableWidth + 0.001 && (!bestRow || combinedWidth > bestRow.combined)) {
            bestRow = { index, combined: combinedWidth };
          }
        }
      });
      if (bestVertical) {
        const b = take(bestVertical.index);
        candidates.push({
          ...a,
          cutLength_mm: round1(a.cutLength_mm + b.cutLength_mm + tool),
          _sourceCount: 2,
          _compound: { id: `pair-${sequence++}`, mode: "pairs", orientation: "stacked", members: [a, b] }
        });
      } else if (bestRow) {
        const b = take(bestRow.index);
        candidates.push({
          ...a,
          stripWidth_mm: round1(a.stripWidth_mm + b.stripWidth_mm + tool),
          _sourceCount: 2,
          _compound: { id: `pair-${sequence++}`, mode: "pairs", orientation: "sideBySide", members: [a, b] }
        });
      } else {
        candidates.push({ ...a, _sourceCount: 1 });
      }
    }
  });
  return candidates;
}

export function buildCompoundCandidates(pieces, settings, geometry) {
  const mode = GROUPING_MODES.has(settings?.groupingMode) ? settings.groupingMode : "off";
  if (mode === "off") return pieces.map((piece) => ({ ...piece }));
  if (mode === "pairs") return buildSizePairCandidates(pieces, geometry);
  const tool = geometry.tool;
  const availableLength = geometry.availableLength;
  const configuredMax = mode === "pairs" ? 2 : Math.max(2, Math.min(12, positiveInteger(settings?.maxGroupMembers, 4)));
  const compatible = new Map();
  pieces.forEach((piece, sourceIndex) => {
    const key = getCompoundCompatibilityKey(piece);
    if (!compatible.has(key)) compatible.set(key, []);
    compatible.get(key).push({ ...piece, _sourceIndex: sourceIndex });
  });
  let sequence = 1;
  const candidates = [];
  Array.from(compatible.entries()).sort(([left], [right]) => left.localeCompare(right)).forEach(([, members]) => {
    members.sort((left, right) => left._sourceIndex - right._sourceIndex);
    const memberLength = Math.max(0, clampNumber(members[0]?.cutLength_mm, 0));
    const fitMax = Math.floor((availableLength + tool + 0.001) / Math.max(0.1, memberLength + tool));
    const groupMax = Math.min(configuredMax, fitMax);
    while (members.length) {
      const count = groupMax >= 2 && members.length >= 2 ? Math.min(groupMax, members.length) : 1;
      const selected = members.splice(0, count);
      if (count === 1) {
        candidates.push({ ...selected[0], _sourceCount: 1 });
        continue;
      }
      const first = selected[0];
      candidates.push({
        ...first,
        cutLength_mm: round1(selected.reduce((sum, member) => sum + member.cutLength_mm, 0) + tool * (count - 1)),
        _sourceCount: count,
        _compound: { id: `compound-${sequence++}`, mode, members: selected }
      });
    }
  });
  return candidates;
}

/**
 * Деталь считается мелкой, если её глубина не больше трети самой глубокой детали
 * материала. Такие детали (спинки ящиков, планки мойки/индукции) не образуют
 * собственных колонок — они укладываются свободно в остатки уже занятых листов.
 */
const SMALL_PART_DEPTH_RATIO = 3;

/** Сколько колонок такой глубины помещается по ширине листа. */
function columnsForDepth(depth, availableWidth, groupSpacing) {
  return Math.floor((availableWidth + groupSpacing) / Math.max(0.1, depth + groupSpacing));
}

/**
 * Вычитание занятой области из списка свободных прямоугольников (схема MaxRects):
 * каждый пересечённый прямоугольник заменяется на обрезки сверху/снизу/слева/справа,
 * затем выбрасываются те, что целиком содержатся в другом.
 */
function subtractFreeRect(free, used) {
  const next = [];
  free.forEach((rect) => {
    const disjoint = used.x >= rect.x + rect.w - 0.001 || used.x + used.w <= rect.x + 0.001
      || used.y >= rect.y + rect.h - 0.001 || used.y + used.h <= rect.y + 0.001;
    if (disjoint) { next.push(rect); return; }
    if (used.y > rect.y) next.push({ x: rect.x, y: rect.y, w: rect.w, h: used.y - rect.y });
    if (used.y + used.h < rect.y + rect.h) next.push({ x: rect.x, y: used.y + used.h, w: rect.w, h: rect.y + rect.h - used.y - used.h });
    if (used.x > rect.x) next.push({ x: rect.x, y: rect.y, w: used.x - rect.x, h: rect.h });
    if (used.x + used.w < rect.x + rect.w) next.push({ x: used.x + used.w, y: rect.y, w: rect.x + rect.w - used.x - used.w, h: rect.h });
  });
  return next
    .filter((rect) => rect.w > 1 && rect.h > 1)
    .filter((rect, index, all) => !all.some((other, otherIndex) => otherIndex !== index
      && rect.x >= other.x - 0.001 && rect.y >= other.y - 0.001
      && rect.x + rect.w <= other.x + other.w + 0.001 && rect.y + rect.h <= other.y + other.h + 0.001
      && (rect.w < other.w || rect.h < other.h || index > otherIndex)));
}

/** Деталь со сверловкой поворачивать нельзя: координаты отверстий привязаны к неповёрнутой детали. */
function canRotatePiece(piece) {
  return !piece._compound && !(piece.drillPoints || []).length && !(piece.drillShapes || []).length;
}

/** Best-short-side-fit: самый «тесный» из свободных прямоугольников. */
function findFreeSpot(free, piece, allowRotate) {
  const orientations = [{ w: piece.stripWidth_mm, h: piece.cutLength_mm, rotated: false }];
  if (allowRotate && canRotatePiece(piece)) orientations.push({ w: piece.cutLength_mm, h: piece.stripWidth_mm, rotated: true });
  let best = null;
  free.forEach((rect) => orientations.forEach((orientation) => {
    if (orientation.w > rect.w + 0.001 || orientation.h > rect.h + 0.001) return;
    const short = Math.min(rect.w - orientation.w, rect.h - orientation.h);
    const long = Math.max(rect.w - orientation.w, rect.h - orientation.h);
    if (!best || short < best.short - 0.001 || (Math.abs(short - best.short) < 0.001 && long < best.long)) {
      best = { x: rect.x, y: rect.y, ...orientation, short, long };
    }
  }));
  return best;
}

function planCandidates(pieces, settings, geometry) {
  const { sheetWidth, sheetLength, tool, groupSpacing, marginTop, marginRight, marginBottom, marginLeft, availableWidth, availableLength } = geometry;
  const mixDepths = settings?.allowMixedDepths !== false;
  const rotateSmallParts = settings?.rotateSmallParts !== false;
  // Свободная раскладка: колонок и общего реза нет вообще, детали кладутся по
  // одной с единственным ограничением — зазором. Технически это тот же путь,
  // которым в колоночном режиме подбирается мелочь, только «мелкими» здесь
  // считаются все детали, поэтому полос не образуется ни одной.
  const freeLayout = settings?.layoutMode === "free";
  const warnings = [];
  const materialGroups = new Map();
  pieces.forEach((piece) => {
    if (!materialGroups.has(piece.material)) materialGroups.set(piece.material, []);
    materialGroups.get(piece.material).push({ ...piece });
  });

  // Полоса (depthGroup) — набор глубин, дающих одинаковое число колонок по ширине
  // листа. Именно это, а не «допуск глубины в мм», определяет, ложатся ли детали
  // на один лист: 575, 500 и 450 при полезной ширине 1160 все дают 2 колонки, то
  // есть делят лист по центральному резу. Допуск в мм не знал про ширину листа,
  // поэтому на малых значениях не давал ничего, а на больших затягивал мелочь
  // в колонку по самой глубокой детали и терял её ширину целиком.
  const depthGroups = [];
  const smallParts = new Map();
  materialGroups.forEach((materialPieces, material) => {
    const sorted = [...materialPieces].sort((a, b) => b.stripWidth_mm - a.stripWidth_mm);
    const deepest = clampNumber(sorted[0]?.stripWidth_mm, 0);
    const smallLimit = freeLayout ? Infinity : (mixDepths ? deepest / SMALL_PART_DEPTH_RATIO : 0);
    sorted.forEach((piece) => {
      if (piece.stripWidth_mm <= smallLimit) {
        if (!smallParts.has(material)) smallParts.set(material, []);
        smallParts.get(material).push(piece);
        return;
      }
      const columns = columnsForDepth(piece.stripWidth_mm, availableWidth, groupSpacing);
      const group = depthGroups.find((candidate) => candidate.material === material
        && (mixDepths ? candidate.columns === columns : candidate.maxDepth_mm === piece.stripWidth_mm));
      if (group) {
        group.pieces.push(piece);
        group.minDepth_mm = Math.min(group.minDepth_mm, piece.stripWidth_mm);
      } else {
        depthGroups.push({ material, columns, maxDepth_mm: piece.stripWidth_mm, minDepth_mm: piece.stripWidth_mm, pieces: [piece] });
      }
    });
  });

  const groups = [];
  const sheetsByMaterial = new Map();
  let globalSheetNo = 1;

  const occupy = (sheet, x, y, width, height) => {
    sheet.freeRects = subtractFreeRect(sheet.freeRects, {
      x: x - groupSpacing, y: y - groupSpacing, w: width + 2 * groupSpacing, h: height + 2 * groupSpacing
    });
  };

  const registerSheet = (sheet, material) => {
    if (!sheetsByMaterial.has(material)) sheetsByMaterial.set(material, []);
    sheetsByMaterial.get(material).push(sheet);
    return sheet;
  };

  const baseSheet = (material, depth, minDepth, columnCount) => ({
    sheetNo: globalSheetNo++, groupSheetNo: 0, material, depth_mm: depth, minDepth_mm: minDepth,
    width_mm: sheetWidth, length_mm: sheetLength, marginTop_mm: marginTop, marginRight_mm: marginRight,
    marginBottom_mm: marginBottom, marginLeft_mm: marginLeft, toolDiameter_mm: tool, groupSpacing_mm: groupSpacing,
    columnCount, placements: [], columnUsed_mm: Array(columnCount).fill(0), columnPieces: Array(columnCount).fill(0),
    freeRects: [{ x: marginLeft, y: marginTop, w: availableWidth, h: availableLength }]
  });

  depthGroups.forEach((depthGroup) => {
    const depth = round1(depthGroup.maxDepth_mm);
    const minDepth = round1(depthGroup.minDepth_mm);
    const columnCount = depthGroup.columns;
    const group = { key: `${depthGroup.material}|${minDepth}-${depth}`, material: depthGroup.material, depth_mm: depth, minDepth_mm: minDepth, sheets: [], piecesCount: 0 };
    groups.push(group);
    if (depth <= 0 || columnCount < 1) {
      warnings.push(`${depth} мм: глубина не помещается на лист шириной ${sheetWidth} мм.`);
      return;
    }
    const makeSheet = () => {
      const sheet = baseSheet(group.material, depth, minDepth, columnCount);
      sheet.groupSheetNo = group.sheets.length + 1;
      group.sheets.push(sheet);
      return registerSheet(sheet, group.material);
    };
    const place = (sheet, piece, column, startOverride) => {
      const gap = sheet.columnPieces[column] ? groupSpacing : 0;
      const start = startOverride == null ? sheet.columnUsed_mm[column] + gap : startOverride;
      const columnX = marginLeft + column * (depth + groupSpacing);
      // Каждая пара колонок делит один рез: чётная прижимается вправо, нечётная влево.
      // Для одноколоночного листа делить нечего — деталь остаётся у левого края.
      const flushRight = sheet.columnCount > 1 && column % 2 === 0;
      const x = round1(columnX + (flushRight ? depth - piece.stripWidth_mm : 0));
      const y = round1(marginTop + start);
      sheet.placements.push({ ...piece, column, x_mm: x, y_mm: y, width_mm: piece.stripWidth_mm, height_mm: piece.cutLength_mm });
      sheet.columnUsed_mm[column] = round1(start + piece.cutLength_mm);
      sheet.columnPieces[column] += 1;
      occupy(sheet, x, y, piece.stripWidth_mm, piece.cutLength_mm);
    };
    const bySize = new Map();
    depthGroup.pieces.forEach((piece) => {
      const key = `${round1(piece.stripWidth_mm)}|${round1(piece.cutLength_mm)}`;
      if (!bySize.has(key)) bySize.set(key, []);
      bySize.get(key).push(piece);
    });
    const rows = [];
    const leftovers = [];
    Array.from(bySize.values()).sort((a, b) => b[0].cutLength_mm - a[0].cutLength_mm).forEach((same) => {
      while (columnCount > 1 && same.length >= columnCount) rows.push(same.splice(0, columnCount));
      leftovers.push(...same);
    });
    // Ряд ложится на самый заполненный лист, где он ещё помещается (best-fit),
    // а не только на последний созданный. Прежний проход шёл строго вперёд:
    // пара высоких боковин занимала лист на 1480 из 2430 мм, назад алгоритм не
    // возвращался, и оставшиеся 950 мм — ровно ряд полок 903 — не мог занять
    // уже никто. Требование «все колонки вровень» тоже снято: ряд начинается от
    // самой длинной колонки, а ступенька под ним остаётся свободным местом,
    // которое подберёт укладка мелочи.
    rows.forEach((row) => {
      const rowLength = row[0].cutLength_mm;
      if (rowLength > availableLength) {
        warnings.push(`${row[0].moduleId}: деталь ${rowLength} мм длиннее полезной длины листа ${availableLength} мм.`);
        return;
      }
      let candidate = null;
      group.sheets.forEach((sheet) => {
        const start = Math.max(...sheet.columnUsed_mm) + (sheet.placements.length ? groupSpacing : 0);
        if (start + rowLength <= availableLength + 0.001 && (!candidate || start > candidate.start)) candidate = { sheet, start };
      });
      if (!candidate) candidate = { sheet: makeSheet(), start: 0 };
      row.forEach((piece, column) => place(candidate.sheet, piece, column, candidate.start));
    });
    leftovers.sort(comparePieces).forEach((piece) => {
      if (piece.cutLength_mm > availableLength) { warnings.push(`${piece.moduleId}: деталь ${piece.cutLength_mm} мм длиннее полезной длины листа ${availableLength} мм.`); return; }
      let candidate = null;
      group.sheets.forEach((sheet) => sheet.columnUsed_mm.forEach((used, column) => {
        const next = used + (sheet.columnPieces[column] ? groupSpacing : 0) + piece.cutLength_mm;
        if (next <= availableLength + 0.001 && (!candidate || next < candidate.next)) candidate = { sheet, column, next };
      }));
      if (!candidate) candidate = { sheet: makeSheet(), column: 0, next: piece.cutLength_mm };
      place(candidate.sheet, piece, candidate.column);
    });
  });

  // Мелочь: сначала в остатки уже занятых листов того же материала (боковые полосы
  // рядом с неглубокими деталями и хвост листа), и только потом — на свои листы.
  smallParts.forEach((materialSmall, material) => {
    const queue = [...materialSmall].sort((a, b) => (b.stripWidth_mm * b.cutLength_mm) - (a.stripWidth_mm * a.cutLength_mm) || comparePieces(a, b));
    const placeFree = (sheet, piece) => {
      const spot = findFreeSpot(sheet.freeRects, piece, rotateSmallParts);
      if (!spot) return false;
      sheet.placements.push({
        ...piece, column: -1, x_mm: round1(spot.x), y_mm: round1(spot.y),
        width_mm: round1(spot.w), height_mm: round1(spot.h), rotated: spot.rotated
      });
      occupy(sheet, spot.x, spot.y, spot.w, spot.h);
      return true;
    };
    const leftovers = [];
    queue.forEach((piece) => {
      if (piece.cutLength_mm > availableLength && piece.stripWidth_mm > availableLength) {
        warnings.push(`${piece.moduleId}: деталь ${piece.cutLength_mm} мм длиннее полезной длины листа ${availableLength} мм.`);
        return;
      }
      if (!(sheetsByMaterial.get(material) || []).some((sheet) => placeFree(sheet, piece))) leftovers.push(piece);
    });
    if (!leftovers.length) return;
    // Лист свободной укладки: колонок нет, полезная ширина — вся доступная.
    const depth = round1(Math.max(...leftovers.map((piece) => piece.stripWidth_mm)));
    const minDepth = round1(Math.min(...leftovers.map((piece) => piece.stripWidth_mm)));
    const group = { key: `${material}|${minDepth}-${depth}|free`, material, depth_mm: depth, minDepth_mm: minDepth, sheets: [], piecesCount: 0 };
    groups.push(group);
    while (leftovers.length) {
      const sheet = baseSheet(material, round1(availableWidth), minDepth, 1);
      sheet.freeLayout = true;
      sheet.groupSheetNo = group.sheets.length + 1;
      group.sheets.push(sheet);
      registerSheet(sheet, material);
      const before = leftovers.length;
      // Очередь отсортирована по убыванию площади — идём по ней вперёд, чтобы
      // лист набирался с самых крупных деталей: обратный порядок сначала
      // рассыпал по листу мелочь, и крупному потом уже не хватало места.
      for (let index = 0; index < leftovers.length; index += 1) {
        if (placeFree(sheet, leftovers[index])) { leftovers.splice(index, 1); index -= 1; }
      }
      if (leftovers.length === before) {
        warnings.push(`Не удалось разместить ${leftovers.length} деталей на листе ${sheetWidth}×${sheetLength} мм.`);
        break;
      }
    }
  });

  groups.forEach((group) => {
    group.sheets = group.sheets.filter((sheet) => sheet.placements.length);
    group.sheets.forEach((sheet, index) => {
      sheet.groupSheetNo = index + 1;
      delete sheet.freeRects;
    });
    group.piecesCount = group.sheets.reduce((sum, sheet) =>
      sum + sheet.placements.reduce((count, placement) => count + positiveInteger(placement._sourceCount, 1), 0), 0);
  });
  return { groups: groups.filter((group) => group.sheets.length), warnings };
}

function cleanPlacement(placement) {
  const { _sourceIndex, _sourceCount, _compound, ...clean } = placement;
  return clean;
}

function expandCompoundPlacements(groups, tool) {
  groups.forEach((group) => group.sheets.forEach((sheet) => {
    const expanded = [];
    const compoundGroups = [];
    sheet.placements.forEach((placement) => {
      if (!placement._compound) {
        expanded.push(cleanPlacement(placement));
        return;
      }
      const sideBySide = placement._compound.orientation === "sideBySide";
      let offset = 0;
      const memberPlacements = placement._compound.members.map((member, memberIndex) => {
        const x_mm = sideBySide ? round1(placement.x_mm + offset) : placement.x_mm;
        const y_mm = sideBySide ? placement.y_mm : round1(placement.y_mm + offset);
        const result = cleanPlacement({ ...member, column: placement.column, x_mm, y_mm, width_mm: member.stripWidth_mm, height_mm: member.cutLength_mm, compoundGroupId: placement._compound.id, compoundMemberIndex: memberIndex + 1, compoundMemberCount: placement._compound.members.length });
        offset += (sideBySide ? member.stripWidth_mm : member.cutLength_mm) + tool;
        expanded.push(result);
        return result;
      });
      const separators = sideBySide
        ? memberPlacements.slice(0, -1).map((member) => ({
            orientation: "vertical",
            x_mm: round1(member.x_mm + member.width_mm + tool / 2),
            y1_mm: round1(Math.max(0, placement.y_mm)),
            y2_mm: round1(Math.min(sheet.length_mm, placement.y_mm + placement.height_mm))
          }))
        : memberPlacements.slice(0, -1).map((member) => ({
            orientation: "horizontal",
            x1_mm: round1(Math.max(0, placement.x_mm)),
            x2_mm: round1(Math.min(sheet.width_mm, placement.x_mm + placement.width_mm)),
            y_mm: round1(member.y_mm + member.height_mm + tool / 2)
          }));
      compoundGroups.push({ id: placement._compound.id, mode: placement._compound.mode, orientation: placement._compound.orientation || "stacked", material: placement.material, column: placement.column, x_mm: placement.x_mm, y_mm: placement.y_mm, width_mm: placement.width_mm, height_mm: placement.height_mm, memberCount: memberPlacements.length, members: memberPlacements, separators });
    });
    sheet.placements = expanded;
    sheet.compoundGroups = compoundGroups;
  }));
}

export function planNesting(pieces, settings) {
  const sheetWidth = Math.max(0, clampNumber(settings?.sheetWidth_mm, 0));
  const sheetLength = Math.max(0, clampNumber(settings?.sheetLength_mm, 0));
  const tool = Math.max(0.1, clampNumber(settings?.toolDiameter_mm, 5));
  // Зазор между СОСЕДНИМИ деталями/группами на листе — отдельно от диаметра инструмента,
  // который остаётся привязан только к отступам ВНУТРИ одной пары/компаунда и к внешнему
  // контуру. По умолчанию (если не задан явно) равен диаметру инструмента — прежнее поведение.
  const groupSpacing = Math.max(0, clampNumber(settings?.groupSpacing_mm, tool));
  const marginTop = Math.max(0, clampNumber(settings?.marginTop_mm, 0));
  const marginRight = Math.max(0, clampNumber(settings?.marginRight_mm, 0));
  const marginBottom = Math.max(0, clampNumber(settings?.marginBottom_mm, 0));
  const marginLeft = Math.max(0, clampNumber(settings?.marginLeft_mm, 0));
  const geometry = { sheetWidth, sheetLength, tool, groupSpacing, marginTop, marginRight, marginBottom, marginLeft, availableWidth: Math.max(0, sheetWidth - marginLeft - marginRight), availableLength: Math.max(0, sheetLength - marginTop - marginBottom) };
  const mode = GROUPING_MODES.has(settings?.groupingMode) ? settings.groupingMode : "off";
  const candidates = buildCompoundCandidates(pieces, { ...settings, groupingMode: mode }, geometry);
  const { groups, warnings } = planCandidates(candidates, settings, geometry);
  if (mode !== "off") expandCompoundPlacements(groups, tool);
  const sheets = groups.flatMap((group) => group.sheets);
  sheets.forEach((sheet) => {
    const area = sheet.placements.reduce((sum, placement) => sum + placement.width_mm * placement.height_mm, 0);
    sheet.utilizationPercent = round1(area / Math.max(1, sheet.width_mm * sheet.length_mm) * 100);
  });
  groups.sort((a, b) => b.depth_mm - a.depth_mm);
  return { groups, sheets, warnings, settings: { ...settings, groupingMode: mode } };
}
