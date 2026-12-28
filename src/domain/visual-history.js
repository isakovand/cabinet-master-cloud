// History is an optional, bounded companion to the saved project. The active
// snapshot is stored once, in the project itself, not again in the history.
export const VISUAL_HISTORY_VERSION = 1;
export const VISUAL_HISTORY_MAX_BYTES = 384 * 1024;
const MAX_OPERATIONS = 32;
const MAX_CHECKPOINTS = 8;
const MAX_PROJECT_WITH_HISTORY_BYTES = 1536 * 1024;
const textEncoder = new TextEncoder();
const bytes = value => textEncoder.encode(JSON.stringify(value)).length;
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const cleanLabel = (value, fallback = "") => String(value ?? "").trim().slice(0, 100) || fallback;
const validId = value => typeof value === "string" && /^[a-z0-9:_-]{1,80}$/i.test(value);

// Normalize ordering for comparison only. The actual cloned data is never
// altered. Project snapshots are JSON documents, not arbitrary JS objects.
function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (isObject(value)) return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value);
}
function copySnapshot(value) {
  if (!isObject(value) || !Array.isArray(value.modules) || !value.modules.every(isObject)
    || ["__proto__", "constructor", "prototype", "visualHistory"].some(k => Object.hasOwn(value, k))) return null;
  try { return JSON.parse(JSON.stringify(value)); }
  catch { return null; }
}
function signature(value) {
  const str = canonical(value);
  // An inexpensive reload guard, not a security hash.
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return str.length + ":" + (h >>> 0).toString(36);
}
function sameSnapshot(a, b) { return canonical(a) === canonical(b); }
const validTime = value => typeof value === "string" && Number.isFinite(Date.parse(value));

export function createVisualHistory(initialSnapshot, persistedHistory) {
  let current = copySnapshot(initialSnapshot);
  if (!current) throw new TypeError("Invalid initial project history snapshot");
  let list = [];
  let currentId = "";
  let undoIds = [];
  let redoIds = [];
  let sequence = 0;
  const find = id => list.find(entry => entry.id === id);
  const freshId = () => {
    let id;
    do { id = "vh:" + Date.now().toString(36) + ":" + (++sequence).toString(36); } while (find(id));
    return id;
  };
  const make = (snapshot, label, kind = "operation") => ({
    id: freshId(), label: cleanLabel(label, "Изменение проекта"), kind,
    time: new Date().toISOString(), snapshot
  });
  const appendCurrent = (label) => {
    const entry = make(current, label);
    list.push(entry);
    currentId = entry.id;
  };

  function safeStack(ids) {
    if (!Array.isArray(ids)) return [];
    const seen = new Set([currentId]), retained = [];
    // Closest step is at the end of the stack. If an adjacent entry was
    // pruned, do not silently skip it when the user presses undo or redo.
    for (let i = ids.length - 1; i >= Math.max(0, ids.length - MAX_OPERATIONS); i--) {
      const id = ids[i], entry = find(id);
      if (!entry || entry.kind !== "operation" || seen.has(id)) break;
      retained.unshift(id);
      seen.add(id);
    }
    return retained;
  }
  if (isObject(persistedHistory) && persistedHistory.version === VISUAL_HISTORY_VERSION
      && Array.isArray(persistedHistory.entries)) {
    const sameCurrent = persistedHistory.currentFingerprint === signature(current);
    const seen = new Set();
    for (const entry of persistedHistory.entries.slice(-MAX_OPERATIONS - MAX_CHECKPOINTS - 8)) {
      if (!isObject(entry) || !validId(entry.id) || seen.has(entry.id)
          || !["operation", "checkpoint"].includes(entry.kind) || !validTime(entry.time)) continue;
      const active = entry.id === persistedHistory.currentId;
      // A stale active entry has no trustworthy snapshot; never overwrite the
      // actual current project with the persisted timeline.
      const snapshot = active ? (sameCurrent && entry.kind === "operation" ? current : null) : copySnapshot(entry.snapshot);
      if (!snapshot) continue;
      seen.add(entry.id);
      list.push({id:entry.id, kind:entry.kind, time:entry.time, label:cleanLabel(entry.label, "Изменение проекта"), snapshot});
    }
    if (sameCurrent && find(persistedHistory.currentId)?.kind === "operation") {
      currentId = persistedHistory.currentId;
      undoIds = safeStack(persistedHistory.undo);
      redoIds = safeStack(persistedHistory.redo).filter(id => !undoIds.includes(id));
    }
  }
  if (!currentId) appendCurrent(list.length ? "Состояние при открытии" : "Начальное состояние");

  function encoded() {
    return {
      version:VISUAL_HISTORY_VERSION,
      currentId,
      currentFingerprint:signature(current),
      entries:list.map(({snapshot,...entry}) => entry.id === currentId ? entry : {...entry,snapshot}),
      undo:[...undoIds], redo:[...redoIds]
    };
  }
  function trim() {
    const remove = entry => {
      list = list.filter(item => item.id !== entry.id);
      undoIds = safeStack(undoIds);
      redoIds = safeStack(redoIds);
    };
    while (list.filter(e=>e.kind === "checkpoint").length > MAX_CHECKPOINTS) {
      remove(list.find(e=>e.kind === "checkpoint"));
    }
    while (list.filter(e=>e.kind === "operation").length > MAX_OPERATIONS) {
      remove(list.find(e=>e.kind === "operation" && e.id !== currentId));
    }
    // Keep substantial headroom for the existing project's cloud storage
    // limit. The active snapshot itself never contributes to history size.
    const budget = Math.max(1024, Math.min(VISUAL_HISTORY_MAX_BYTES, MAX_PROJECT_WITH_HISTORY_BYTES - bytes(current)));
    while (bytes(encoded()) > budget) {
      // Prefer to retain explicit named versions over automatic steps.
      const oldest = list.find(e=>e.kind === "operation" && e.id !== currentId)
        || list.find(e=>e.kind === "checkpoint");
      if (!oldest) break;
      remove(oldest);
    }
  }
  trim();

  function record(nextSnapshot, label = "Изменение проекта") {
    const snapshot = copySnapshot(nextSnapshot);
    if (!snapshot || sameSnapshot(snapshot, current)) return false;
    undoIds.push(currentId);
    redoIds = [];
    current = snapshot;
    appendCurrent(label);
    trim();
    return true;
  }
  function travel(from, to) {
    if (!from.length) return null;
    const entry = find(from.pop());
    if (!entry) return null;
    to.push(currentId);
    currentId = entry.id;
    current = entry.snapshot;
    trim();
    return copySnapshot(current);
  }

  return {
    record,
    undo: () => travel(undoIds, redoIds),
    redo: () => travel(redoIds, undoIds),
    canUndo: () => undoIds.length > 0,
    canRedo: () => redoIds.length > 0,
    checkpoint(name) {
      const label = cleanLabel(name);
      if (!label) return null;
      const entry = make(current,label,"checkpoint");
      list.push(entry);
      trim();
      return find(entry.id) ? entry.id : null;
    },
    restore(entryId) {
      const entry = find(entryId);
      if (!entry) return null;
      const snapshot = copySnapshot(entry.snapshot);
      record(snapshot, "Восстановлено: " + entry.label);
      return snapshot;
    },
    serialize: () => JSON.parse(JSON.stringify(encoded())),
    entries: () => [...list].reverse().map(({snapshot,...entry}) => ({...entry,current:entry.id === currentId}))
  };
}
