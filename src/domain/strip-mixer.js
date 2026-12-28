import { clampNumber, round1 } from "../utils.js";

const EPSILON_MM = 0.01;

function numeric(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function stripSectionKey(material, stripWidth_mm, usableLength_mm) {
  return [String(material || ""), round1(stripWidth_mm), round1(usableLength_mm)].join("|");
}

function normalizeSettings(settings = {}) {
  const length_mm = round1(Math.max(0, clampNumber(settings.length_mm, 0)));
  const trimEdge_mm = round1(Math.max(0, clampNumber(settings.trimEdge_mm, 0)));
  const kerf_mm = round1(Math.max(0, clampNumber(settings.kerf_mm, 0)));
  return { length_mm, trimEdge_mm, kerf_mm, usableLength_mm: round1(Math.max(0, length_mm - trimEdge_mm * 2)) };
}

export function sanitizeStripManualLayout(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Number(value.version) !== 1) return null;
  const sourceSettings = value.settings;
  if (!sourceSettings || typeof sourceSettings !== "object" || Array.isArray(sourceSettings)) return null;
  const settings = normalizeSettings(sourceSettings);
  const seen = new Set();
  const stripIds = new Set();
  const sections = Array.isArray(value.sections) ? value.sections.map((section) => {
    if (!section || typeof section !== "object" || Array.isArray(section)) return null;
    const material = String(section.material || "");
    const stripWidth_mm = round1(Math.max(0, numeric(section.stripWidth_mm)));
    const usableLength_mm = round1(Math.max(0, numeric(section.usableLength_mm, settings.usableLength_mm)));
    const strips = Array.isArray(section.strips) ? section.strips.map((strip, stripIndex) => {
      if (!strip || typeof strip !== "object" || Array.isArray(strip)) return null;
      const pieceInstanceIds = Array.isArray(strip.pieceInstanceIds)
        ? strip.pieceInstanceIds.map(String).filter((id) => {
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        })
        : [];
      let id = String(strip.id || `mixer:${stripIndex + 1}`);
      if (stripIds.has(id)) id = `${id}:${stripIndex + 1}`;
      stripIds.add(id);
      return {
        id,
        pieceInstanceIds
      };
    }).filter(Boolean) : [];
    const bufferPieceInstanceIds = Array.isArray(section.bufferPieceInstanceIds)
      ? section.bufferPieceInstanceIds.map(String).filter((id) => {
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      })
      : [];
    return {
      key: String(section.key || stripSectionKey(material, stripWidth_mm, usableLength_mm)),
      material,
      stripWidth_mm,
      usableLength_mm,
      strips,
      bufferPieceInstanceIds
    };
  }).filter(Boolean) : [];
  return { version: 1, settings, sections };
}

function pieceId(piece, index = 0) {
  return String(piece?.pieceInstanceId || `${String(piece?.detailId || "piece")}:${index + 1}`);
}

function clone(value) {
  return typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}

function sectionSort(left, right) {
  return left.material === right.material
    ? right.stripWidth_mm - left.stripWidth_mm
    : left.material.localeCompare(right.material, "ru");
}

function recalculateStrip(strip, kerf_mm) {
  let usedLength_mm = 0;
  strip.cuts = strip.cuts.map((cut, index) => {
    const cutLength_mm = round1(Math.max(0, numeric(cut.cutLength_mm)));
    const start_mm = round1(usedLength_mm + (index ? kerf_mm : 0));
    const end_mm = round1(start_mm + cutLength_mm);
    usedLength_mm = end_mm;
    return { ...cut, cutLength_mm, start_mm, end_mm };
  });
  const usableLength_mm = round1(Math.max(0, numeric(strip.usableLength_mm)));
  return {
    ...strip,
    usedLength_mm: round1(usedLength_mm),
    leftover_mm: round1(usableLength_mm - usedLength_mm),
    overflow_mm: round1(Math.max(0, usedLength_mm - usableLength_mm))
  };
}

function recalculateDraft(draft) {
  const next = clone(draft);
  const kerf_mm = next.settings.kerf_mm;
  next.sections = next.sections.map((section) => ({
    ...section,
    strips: section.strips.map((strip) => recalculateStrip(strip, kerf_mm))
  }));
  return next;
}

function findSection(draft, sectionKey) {
  return draft.sections.find((section) => section.key === sectionKey) || null;
}

function findStrip(section, stripId) {
  return section?.strips.find((strip) => strip.id === stripId) || null;
}

function findPieceLocation(draft, sectionKey, pieceInstanceId) {
  const section = findSection(draft, sectionKey);
  if (!section) return null;
  for (const strip of section.strips) {
    const index = strip.cuts.findIndex((cut) => cut.pieceInstanceId === pieceInstanceId);
    if (index >= 0) return { section, strip, index };
  }
  return null;
}

function removeFromBuffer(buffers, sectionKey, pieceInstanceId) {
  const buffer = buffers[sectionKey] || [];
  const index = buffer.indexOf(pieceInstanceId);
  if (index < 0) return false;
  buffer.splice(index, 1);
  buffers[sectionKey] = buffer;
  return true;
}

export function buildStripMixerDraft(layouts = [], stripPieces = [], settings = {}, manualLayout = null) {
  const normalizedSettings = normalizeSettings(settings);
  const pieceCatalog = stripPieces.map((piece, index) => ({ ...piece, pieceInstanceId: pieceId(piece, index) }));
  const catalogById = new Map(pieceCatalog.map((piece) => [piece.pieceInstanceId, piece]));
  const sections = new Map();
  layouts.forEach((layout, layoutIndex) => {
    const material = String(layout.material || "");
    const stripWidth_mm = round1(layout.stripWidth_mm);
    const usableLength_mm = round1(layout.usableLength_mm ?? normalizedSettings.usableLength_mm);
    const key = stripSectionKey(material, stripWidth_mm, usableLength_mm);
    if (!sections.has(key)) sections.set(key, {
      key, material, stripWidth_mm, usableLength_mm, strips: []
    });
    const section = sections.get(key);
    const cuts = (layout.cuts || []).map((cut, cutIndex) => {
      const id = pieceId(cut, cutIndex);
      const catalogPiece = catalogById.get(id);
      return { ...(catalogPiece || cut), ...cut, pieceInstanceId: id };
    });
    const strip = recalculateStrip({
      id: String(layout.id || `mixer:${key}:${layoutIndex + 1}`),
      material,
      stripWidth_mm,
      usableLength_mm,
      cuts
    }, normalizedSettings.kerf_mm);
    section.strips.push(strip);
  });
  pieceCatalog.forEach((piece) => {
    const material = String(piece.material || "");
    const stripWidth_mm = round1(piece.stripWidth_mm);
    const key = stripSectionKey(material, stripWidth_mm, normalizedSettings.usableLength_mm);
    if (!sections.has(key)) sections.set(key, {
      key,
      material,
      stripWidth_mm,
      usableLength_mm: normalizedSettings.usableLength_mm,
      strips: []
    });
  });
  const sortedSections = Array.from(sections.values()).sort(sectionSort);
  const savedBuffers = new Map((manualLayout?.sections || []).map((section) => [
    String(section.key || stripSectionKey(section.material, section.stripWidth_mm, section.usableLength_mm)),
    Array.isArray(section.bufferPieceInstanceIds) ? section.bufferPieceInstanceIds.map(String) : []
  ]));
  const draft = {
    version: 1,
    settings: normalizedSettings,
    pieceCatalog,
    sections: sortedSections,
    buffers: Object.fromEntries(sortedSections.map((section) => [section.key, savedBuffers.get(section.key) || []]))
  };
  return recalculateDraft(draft);
}

export function cloneStripMixerDraft(draft) {
  return clone(draft);
}

export function movePieceToBuffer(draft, sectionKey, pieceInstanceId) {
  const next = clone(draft);
  const location = findPieceLocation(next, sectionKey, pieceInstanceId);
  if (!location) return next;
  const [piece] = location.strip.cuts.splice(location.index, 1);
  const buffer = next.buffers[sectionKey] || [];
  if (!buffer.includes(piece.pieceInstanceId)) buffer.push(piece.pieceInstanceId);
  next.buffers[sectionKey] = buffer;
  return recalculateDraft(next);
}

export function insertPieceFromBuffer(draft, sectionKey, pieceInstanceId, stripId, position = Infinity) {
  const next = clone(draft);
  const section = findSection(next, sectionKey);
  const strip = findStrip(section, stripId);
  const catalogPiece = next.pieceCatalog.find((piece) => piece.pieceInstanceId === pieceInstanceId);
  if (!section || !strip || !catalogPiece || !removeFromBuffer(next.buffers, sectionKey, pieceInstanceId)) return next;
  const index = Math.max(0, Math.min(Number.isFinite(Number(position)) ? Number(position) : strip.cuts.length, strip.cuts.length));
  strip.cuts.splice(index, 0, clone(catalogPiece));
  return recalculateDraft(next);
}

export function movePiece(draft, sectionKey, pieceInstanceId, targetStripId, position = Infinity) {
  const next = clone(draft);
  const location = findPieceLocation(next, sectionKey, pieceInstanceId);
  const target = findStrip(findSection(next, sectionKey), targetStripId);
  if (!location || !target) return next;
  const [piece] = location.strip.cuts.splice(location.index, 1);
  let index = Number.isFinite(Number(position)) ? Number(position) : target.cuts.length;
  if (location.strip === target && location.index < index) index -= 1;
  index = Math.max(0, Math.min(index, target.cuts.length));
  target.cuts.splice(index, 0, piece);
  return recalculateDraft(next);
}

export function swapPieces(draft, sectionKey, firstPieceInstanceId, secondPieceInstanceId) {
  if (!firstPieceInstanceId || firstPieceInstanceId === secondPieceInstanceId) return clone(draft);
  const next = clone(draft);
  const first = findPieceLocation(next, sectionKey, firstPieceInstanceId);
  const second = findPieceLocation(next, sectionKey, secondPieceInstanceId);
  if (!first || !second) return next;
  const firstPiece = first.strip.cuts[first.index];
  first.strip.cuts[first.index] = second.strip.cuts[second.index];
  second.strip.cuts[second.index] = firstPiece;
  return recalculateDraft(next);
}

export function createMixerStrip(draft, sectionKey) {
  const next = clone(draft);
  const section = findSection(next, sectionKey);
  if (!section) return next;
  section.strips.push(recalculateStrip({
    id: `mixer:${sectionKey}:new:${Date.now().toString(36)}:${section.strips.length + 1}`,
    material: section.material,
    stripWidth_mm: section.stripWidth_mm,
    usableLength_mm: section.usableLength_mm,
    cuts: []
  }, next.settings.kerf_mm));
  return next;
}

export function deleteMixerStrip(draft, sectionKey, stripId) {
  const next = clone(draft);
  const section = findSection(next, sectionKey);
  const strip = findStrip(section, stripId);
  if (!section || !strip || strip.cuts.length) return next;
  section.strips = section.strips.filter((item) => item.id !== stripId);
  return next;
}

function currentInventory(draft) {
  return new Map(draft.pieceCatalog.map((piece) => [piece.pieceInstanceId, piece]));
}

export function validateStripMixerDraft(draft) {
  const errors = [];
  const seen = new Set();
  const inventory = currentInventory(draft);
  let bufferedCount = 0;
  draft.sections.forEach((section) => {
    const expectedKey = stripSectionKey(section.material, section.stripWidth_mm, section.usableLength_mm);
    if (expectedKey !== section.key) errors.push(`Секция ${section.key} имеет неверные параметры.`);
    section.strips.forEach((strip) => {
      if (!strip.cuts.length) errors.push(`Полоса ${strip.id} пустая.`);
      if (strip.overflow_mm > EPSILON_MM) errors.push(`Полоса ${strip.id} переполнена на ${strip.overflow_mm} мм.`);
      strip.cuts.forEach((cut) => {
        const id = String(cut.pieceInstanceId || "");
        if (!inventory.has(id)) errors.push(`Деталь ${id || "без идентификатора"} отсутствует в текущем проекте.`);
        if (cut.material !== section.material || round1(cut.stripWidth_mm) !== round1(section.stripWidth_mm)) {
          errors.push(`Деталь ${id || "без идентификатора"} находится в несовместимой секции.`);
        }
        if (seen.has(id)) errors.push(`Деталь ${id} указана больше одного раза.`);
        seen.add(id);
      });
    });
    const buffer = draft.buffers[section.key] || [];
    bufferedCount += buffer.length;
    buffer.forEach((id) => {
      if (!inventory.has(id)) errors.push(`В буфере находится неизвестная деталь ${id}.`);
      if (seen.has(id)) errors.push(`Деталь ${id} одновременно находится в полосе и буфере.`);
      seen.add(id);
    });
  });
  inventory.forEach((_, id) => { if (!seen.has(id)) errors.push(`Деталь ${id} потеряна.`); });
  if (bufferedCount) errors.push(`В буфере осталось деталей: ${bufferedCount}.`);
  return { valid: errors.length === 0, errors, bufferedCount };
}

export function toStripManualLayout(draft) {
  const validation = validateStripMixerDraft(draft);
  return {
    layout: {
      version: 1,
      settings: { ...draft.settings },
      sections: draft.sections.map((section) => ({
        key: section.key,
        material: section.material,
        stripWidth_mm: section.stripWidth_mm,
        usableLength_mm: section.usableLength_mm,
        strips: section.strips.map((strip) => ({ id: strip.id, pieceInstanceIds: strip.cuts.map((cut) => cut.pieceInstanceId) })),
        bufferPieceInstanceIds: [...(draft.buffers[section.key] || [])]
      }))
    },
    validation
  };
}

function sourceSettingsMatch(manual, settings) {
  const current = normalizeSettings(settings);
  const saved = manual?.settings || {};
  return ["length_mm", "trimEdge_mm", "kerf_mm"].every((key) => Math.abs(numeric(saved[key], NaN) - current[key]) <= EPSILON_MM);
}

export function applyStripManualLayout(stripPieces = [], settings = {}, manual = null) {
  const normalizedSettings = normalizeSettings(settings);
  if (!manual || manual.version !== 1 || !sourceSettingsMatch(manual, normalizedSettings)) {
    return { valid: false, applicable: false, layouts: [], requirements: [], errors: ["Ручная компоновка устарела: изменились параметры полосы."] };
  }
  const catalog = new Map(stripPieces.map((piece, index) => [pieceId(piece, index), { ...piece, pieceInstanceId: pieceId(piece, index) }]));
  const seen = new Set();
  const layouts = [];
  const errors = [];
  const structuralErrors = [];
  let bufferedCount = 0;
  const addStructuralError = (message) => {
    errors.push(message);
    structuralErrors.push(message);
  };
  const sections = (manual.sections || []).map((section) => ({ ...section })).sort(sectionSort);
  sections.forEach((section) => {
    const sectionKey = stripSectionKey(section.material, section.stripWidth_mm, normalizedSettings.usableLength_mm);
    if (section.key !== sectionKey) addStructuralError(`Секция ${section.key || ""} имеет устаревшие параметры.`);
    (section.strips || []).forEach((savedStrip, stripIndex) => {
      const cuts = [];
      (savedStrip.pieceInstanceIds || []).forEach((id) => {
        const key = String(id);
        const piece = catalog.get(key);
        if (!piece) { addStructuralError(`Деталь ${key} больше не существует.`); return; }
        if (piece.material !== section.material || round1(piece.stripWidth_mm) !== round1(section.stripWidth_mm)) {
          addStructuralError(`Деталь ${key} нельзя разместить в секции ${section.key}.`);
          return;
        }
        if (seen.has(key)) { addStructuralError(`Деталь ${key} указана больше одного раза.`); return; }
        seen.add(key);
        cuts.push({
          ...piece,
          pieceInstanceId: key,
          layoutIdentityKey: String(round1(piece.cutLength_mm))
        });
      });
      if (!cuts.length) errors.push(`Полоса ${savedStrip.id || stripIndex + 1} пустая.`);
      const strip = recalculateStrip({
        id: String(savedStrip.id || `mixer:${sectionKey}:${stripIndex + 1}`),
        material: section.material,
        stripWidth_mm: round1(section.stripWidth_mm),
        usableLength_mm: normalizedSettings.usableLength_mm,
        cuts
      }, normalizedSettings.kerf_mm);
      if (strip.overflow_mm > EPSILON_MM) errors.push(`Полоса ${savedStrip.id || stripIndex + 1} переполнена.`);
      layouts.push({ ...strip, stripNo: stripIndex + 1 });
    });
    (section.bufferPieceInstanceIds || []).forEach((id) => {
      const key = String(id);
      const piece = catalog.get(key);
      if (!piece) { addStructuralError(`Деталь ${key} из буфера больше не существует.`); return; }
      if (piece.material !== section.material || round1(piece.stripWidth_mm) !== round1(section.stripWidth_mm)) {
        addStructuralError(`Деталь ${key} нельзя хранить в буфере секции ${section.key}.`);
        return;
      }
      if (seen.has(key)) { addStructuralError(`Деталь ${key} указана больше одного раза.`); return; }
      seen.add(key);
      bufferedCount += 1;
    });
  });
  catalog.forEach((_, id) => { if (!seen.has(id)) addStructuralError(`Деталь ${id} потеряна.`); });
  if (bufferedCount) errors.push(`В буфере осталось деталей: ${bufferedCount}.`);
  const requirements = [];
  const grouped = new Map();
  layouts.forEach((layout) => {
    const key = `${layout.material}|${layout.stripWidth_mm}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(layout);
  });
  grouped.forEach((group, key) => {
    const [material, widthRaw] = key.split("|");
    const used = group.reduce((sum, layout) => sum + layout.usedLength_mm, 0);
    requirements.push({
      material,
      stripWidth_mm: clampNumber(widthRaw),
      stripsCount: group.length,
      piecesCount: group.reduce((sum, layout) => sum + layout.cuts.length, 0),
      usableLength_mm: normalizedSettings.usableLength_mm,
      totalWaste_mm: round1(Math.max(0, group.length * normalizedSettings.usableLength_mm - used))
    });
  });
  requirements.sort(sectionSort);
  return { valid: errors.length === 0, applicable: structuralErrors.length === 0, layouts, requirements, errors, bufferedCount };
}
