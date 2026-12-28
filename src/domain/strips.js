import {
  STRIP_LAYOUT_MODE_EFFICIENT,
  STRIP_LAYOUT_MODE_GROUPED,
  STRIP_LAYOUT_MODE_STRICT
} from "../config.js";
import { clampNumber, round1 } from "../utils.js";

export function normalizeStripLayoutMode(value) {
  return [STRIP_LAYOUT_MODE_EFFICIENT, STRIP_LAYOUT_MODE_GROUPED, STRIP_LAYOUT_MODE_STRICT].includes(value)
    ? value
    : STRIP_LAYOUT_MODE_GROUPED;
}

function identityKey(piece) {
  return String(round1(piece.cutLength_mm));
}

function compareByLength(left, right) {
  if (left.cutLength_mm !== right.cutLength_mm) return right.cutLength_mm - left.cutLength_mm;
  const name = String(left.partName || "").localeCompare(String(right.partName || ""), "ru");
  return name || String(left.moduleId || "").localeCompare(String(right.moduleId || ""), "ru");
}

function orderPieces(pieces, mode) {
  const prepared = pieces.map((piece) => ({ ...piece, layoutIdentityKey: identityKey(piece) }));
  if (mode === STRIP_LAYOUT_MODE_EFFICIENT) return prepared.sort(compareByLength);
  const groups = new Map();
  prepared.forEach((piece) => {
    if (!groups.has(piece.layoutIdentityKey)) groups.set(piece.layoutIdentityKey, { cutLength_mm: piece.cutLength_mm, pieces: [] });
    groups.get(piece.layoutIdentityKey).pieces.push(piece);
  });
  return Array.from(groups.entries())
    .sort(([leftKey, left], [rightKey, right]) => {
      if (mode === STRIP_LAYOUT_MODE_STRICT && left.pieces.length !== right.pieces.length) return right.pieces.length - left.pieces.length;
      if (left.cutLength_mm !== right.cutLength_mm) return right.cutLength_mm - left.cutLength_mm;
      if (left.pieces.length !== right.pieces.length) return right.pieces.length - left.pieces.length;
      return leftKey.localeCompare(rightKey, "ru");
    })
    .flatMap(([, group]) => group.pieces.sort(compareByLength));
}

function findBin(bins, piece, usableLength, mode, kerf) {
  let best = null;
  bins.forEach((bin, index) => {
    const next = bin.usedLength_mm + (bin.cuts.length ? kerf : 0) + piece.cutLength_mm;
    if (next > usableLength + 0.001) return;
    const candidate = {
      bin,
      index,
      sameCount: bin.cuts.filter((cut) => cut.layoutIdentityKey === piece.layoutIdentityKey).length,
      sameAtEnd: bin.cuts.at(-1)?.layoutIdentityKey === piece.layoutIdentityKey ? 1 : 0,
      leftover: usableLength - next
    };
    if (!best) { best = candidate; return; }
    if (mode !== STRIP_LAYOUT_MODE_EFFICIENT) {
      const same = candidate.sameCount > 0 ? 1 : 0;
      const bestSame = best.sameCount > 0 ? 1 : 0;
      if (same !== bestSame) { if (same > bestSame) best = candidate; return; }
      if (mode === STRIP_LAYOUT_MODE_STRICT && candidate.sameAtEnd !== best.sameAtEnd) {
        if (candidate.sameAtEnd > best.sameAtEnd) best = candidate;
        return;
      }
      if (candidate.sameCount !== best.sameCount) { if (candidate.sameCount > best.sameCount) best = candidate; return; }
    }
    if (candidate.leftover !== best.leftover) { if (candidate.leftover < best.leftover) best = candidate; return; }
    if (candidate.index < best.index) best = candidate;
  });
  return best?.bin || null;
}

function append(bin, piece, kerf) {
  const start_mm = bin.usedLength_mm + (bin.cuts.length ? kerf : 0);
  const end_mm = start_mm + piece.cutLength_mm;
  bin.cuts.push({
    pieceInstanceId: piece.pieceInstanceId,
    detailId: piece.detailId,
    moduleId: piece.moduleId,
    partName: piece.partName,
    partGroup: piece.partGroup,
    cutLength_mm: piece.cutLength_mm,
    layoutIdentityKey: piece.layoutIdentityKey,
    start_mm: round1(start_mm),
    end_mm: round1(end_mm)
  });
  bin.usedLength_mm = end_mm;
}

const LONG_CUT_MM = 1150;
const isLongCut = (piece) => piece.cutLength_mm > LONG_CUT_MM;

function packPieces(ordered, usableLength, mode, kerf, separateFirst = 0) {
  const bins = [];
  ordered.forEach((piece, index) => {
    let bin = index < separateFirst ? null : findBin(bins, piece, usableLength, mode, kerf);
    if (!bin) { bin = { usedLength_mm: 0, cuts: [] }; bins.push(bin); }
    append(bin, piece, kerf);
  });
  return bins;
}

function planGroup(pieces, usableLength, mode, kerf) {
  const ordered = orderPieces(pieces, mode);
  const original = packPieces(ordered, usableLength, mode, kerf);
  // Сначала пробуем разнести длинные детали по уже необходимым полосам.
  // Если занят весь доступный набор полос, улучшить распределение нельзя.
  const occupied = original.filter((bin) => bin.cuts.some(isLongCut)).length;
  if (occupied === original.length) return original;
  const long = ordered.filter(isLongCut);
  if (occupied === long.length) return original;
  const short = ordered.filter((piece) => !isLongCut(piece));
  const separate = Math.min(long.length, original.length);
  const candidate = packPieces([...long.sort(compareByLength), ...short], usableLength, mode, kerf, separate);
  if (candidate.length <= original.length) return candidate;
  // При группировке порядок по частоте иногда требует лишнюю полосу.
  if (mode !== STRIP_LAYOUT_MODE_EFFICIENT) {
    const compact = packPieces([...long, ...short.sort(compareByLength)], usableLength, STRIP_LAYOUT_MODE_EFFICIENT, kerf, separate);
    if (compact.length <= original.length) return compact;
  }
  // Если разнести все пары не получается, перенесём хотя бы те детали,
  // которые помещаются в свободные остатки полос без длинных деталей.
  const targets = original.filter((bin) => !bin.cuts.some(isLongCut));
  for (const bin of original) {
    if (!targets.length) break;
    const extra = bin.cuts.filter(isLongCut).slice(1);
    const moved = new Set();
    for (const cut of extra) {
      const target = findBin(targets, cut, usableLength, mode, kerf);
      if (!target) continue;
      append(target, cut, kerf);
      targets.splice(targets.indexOf(target), 1);
      moved.add(cut);
    }
    if (moved.size) {
      const remaining = bin.cuts.filter((item) => !moved.has(item));
      bin.cuts = [];
      bin.usedLength_mm = 0;
      remaining.forEach((item) => append(bin, item, kerf));
    }
  }
  return original;
}

export function planStrips(pieces, settings, requestedMode = settings?.layoutMode) {
  const length = Math.max(0, clampNumber(settings?.length_mm, 0));
  const trim = Math.max(0, clampNumber(settings?.trimEdge_mm, 0));
  const kerf = Math.max(0, clampNumber(settings?.kerf_mm, 0));
  const usableLength = Math.max(0, length - trim * 2);
  const mode = normalizeStripLayoutMode(requestedMode);
  const groups = new Map();
  pieces.forEach((piece) => {
    const key = `${piece.material}|${piece.stripWidth_mm}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(piece);
  });
  const requirements = [];
  const layouts = [];
  groups.forEach((groupPieces, key) => {
    const [material, widthRaw] = key.split("|");
    const stripWidth_mm = clampNumber(widthRaw);
    const bins = planGroup(groupPieces, usableLength, mode, kerf);
    const used = bins.reduce((sum, bin) => sum + bin.usedLength_mm, 0);
    requirements.push({ material, stripWidth_mm, stripsCount: bins.length, piecesCount: groupPieces.length, usableLength_mm: usableLength, totalWaste_mm: round1(Math.max(0, bins.length * usableLength - used)) });
    bins.forEach((bin, index) => layouts.push({ material, stripWidth_mm, usableLength_mm: usableLength, stripNo: index + 1, cuts: bin.cuts, leftover_mm: round1(Math.max(0, usableLength - bin.usedLength_mm)) }));
  });
  const sort = (left, right) => left.material === right.material ? right.stripWidth_mm - left.stripWidth_mm : left.material.localeCompare(right.material, "ru");
  requirements.sort(sort);
  layouts.sort((left, right) => sort(left, right) || left.stripNo - right.stripNo);
  return { requirements, layouts };
}
