(() => {
  // src/ui/mobile-input.js
  var editableSelector = 'input:not([type]),input[type="text"],input[type="number"],input[type="search"],input[type="tel"],input[type="email"],input[type="url"],input[type="password"],textarea,[contenteditable="true"]';
  function mobileInputViewport(layoutHeight, visualHeight, offsetTop = 0) {
    const height = Math.max(1, Number(visualHeight) || Number(layoutHeight) || 1);
    const top = Math.max(0, Number(offsetTop) || 0);
    return { height, top, bottom: top + height, keyboardInset: Math.max(0, (Number(layoutHeight) || height) - (top + height)) };
  }
  function focusScrollDelta(rect, viewport, margin = 12) {
    const top = viewport.top + margin, bottom = viewport.bottom - margin;
    if (rect.top >= top && rect.bottom <= bottom) return 0;
    const middle = (top + bottom) / 2;
    return Math.round((rect.top + rect.bottom) / 2 - middle);
  }
  function bindMobileInputVisibility({ windowRef = window, documentRef = document } = {}) {
    const root = documentRef.documentElement, media = windowRef.matchMedia("(max-width: 760px), (max-width: 1024px) and (pointer: coarse)");
    const visual = windowRef.visualViewport;
    let active = null, frame2 = 0, settle = 0, blurTimer = 0, lastHeight = 0, lastTop = 0, baselineHeight = 0, keyboardOpened = false;
    const isEditable = (node) => node?.matches?.(editableSelector) && !node.disabled && !node.readOnly && node.isConnected;
    const viewport = () => mobileInputViewport(root.clientHeight, visual?.height || windowRef.innerHeight, visual?.offsetTop || 0);
    function updateViewport(v) {
      root.style.setProperty("--mobile-input-height", `${v.height}px`);
      root.style.setProperty("--mobile-input-top", `${v.top}px`);
      root.style.setProperty("--mobile-input-inset", `${v.keyboardInset}px`);
      lastHeight = v.height;
      lastTop = v.top;
    }
    function clear() {
      active = null;
      lastHeight = 0;
      lastTop = 0;
      baselineHeight = 0;
      keyboardOpened = false;
      root.classList.remove("is-mobile-input-active");
      for (const key of ["--mobile-input-height", "--mobile-input-top", "--mobile-input-inset"]) root.style.removeProperty(key);
      if (frame2) windowRef.cancelAnimationFrame(frame2);
      frame2 = 0;
      windowRef.clearTimeout(settle);
      windowRef.clearTimeout(blurTimer);
    }
    function keepVisible() {
      frame2 = 0;
      if (!media.matches || !isEditable(active) || documentRef.activeElement !== active) {
        clear();
        return;
      }
      const v = viewport();
      updateViewport(v);
      const rect = active.getBoundingClientRect(), gap2 = focusScrollDelta(rect, v);
      const centerX = rect.left + rect.width / 2, centerY = rect.top + rect.height / 2;
      const hit = documentRef.elementFromPoint(centerX, centerY);
      const obscured = hit && hit !== active && !active.contains(hit);
      if (gap2 || obscured) {
        active.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        const after = active.getBoundingClientRect(), rest = focusScrollDelta(after, v);
        if (rest && !active.closest("dialog,.modal-panel,.cloud-modal-backdrop,.visual-history-panel")) windowRef.scrollBy({ top: rest, behavior: "instant" });
      }
    }
    function schedule() {
      if (frame2) windowRef.cancelAnimationFrame(frame2);
      frame2 = windowRef.requestAnimationFrame(keepVisible);
    }
    function activate(node) {
      if (!media.matches || !isEditable(node)) return;
      windowRef.clearTimeout(blurTimer);
      windowRef.clearTimeout(settle);
      const v = viewport();
      if (!active) {
        baselineHeight = v.height;
        keyboardOpened = v.keyboardInset > 100;
      }
      active = node;
      updateViewport(v);
      root.classList.add("is-mobile-input-active");
      schedule();
      settle = windowRef.setTimeout(schedule, 280);
    }
    function release() {
      windowRef.clearTimeout(blurTimer);
      blurTimer = windowRef.setTimeout(() => {
        const node = documentRef.activeElement;
        if (media.matches && isEditable(node)) activate(node);
        else clear();
      }, 100);
    }
    function resize() {
      if (!active) return;
      if (!media.matches || !isEditable(active)) {
        clear();
        return;
      }
      const next = viewport();
      if (next.keyboardInset > 100 || baselineHeight - next.height > 100) keyboardOpened = true;
      if (keyboardOpened && next.keyboardInset < 70 && next.height >= baselineHeight - 50) {
        clear();
        return;
      }
      if (Math.abs(next.height - lastHeight) > 1 || Math.abs(next.top - lastTop) > 1) {
        updateViewport(next);
        schedule();
      }
    }
    documentRef.addEventListener("focusin", (e) => {
      if (isEditable(e.target)) activate(e.target);
    });
    documentRef.addEventListener("focusout", () => {
      if (active) release();
    });
    documentRef.addEventListener("pointerdown", (e) => {
      if (!active && documentRef.activeElement === e.target && isEditable(e.target)) activate(e.target);
    }, { passive: true });
    documentRef.addEventListener("change", () => {
      if (active) windowRef.setTimeout(() => {
        if (active && (!active.isConnected || documentRef.activeElement !== active)) release();
      }, 0);
    }, true);
    visual?.addEventListener("resize", resize, { passive: true });
    visual?.addEventListener("scroll", resize, { passive: true });
    windowRef.addEventListener("resize", resize, { passive: true });
    media.addEventListener?.("change", () => {
      if (!media.matches) clear();
      else if (isEditable(documentRef.activeElement)) activate(documentRef.activeElement);
    });
    if (isEditable(documentRef.activeElement)) activate(documentRef.activeElement);
  }

  // src/ui/numeric-input.js
  var NUMERIC_FIELD = 'input[type="number"]';
  function numericInputMode({ min = "", step = "" } = {}) {
    if (min !== "" && Number(min) < 0) return null;
    return step !== "" && step !== "any" && Number.isInteger(Number(step)) ? "numeric" : "decimal";
  }
  function bindNumericInputs({ documentRef = document, defer = (callback) => setTimeout(callback, 0) } = {}) {
    let selectOnClick = null;
    const field2 = (event) => {
      const input2 = event.target?.closest?.(NUMERIC_FIELD);
      return input2 && !input2.disabled && !input2.readOnly ? input2 : null;
    };
    const prepare = (input2) => {
      if (input2.hasAttribute("inputmode")) return;
      const mode = numericInputMode(input2);
      if (mode) input2.setAttribute("inputmode", mode);
    };
    const select = (input2) => defer(() => {
      if (documentRef.activeElement === input2) input2.select();
    });
    const onPointerDown = (event) => {
      const input2 = field2(event);
      selectOnClick = null;
      if (!input2) return;
      prepare(input2);
      if (event.pointerType !== "mouse" || documentRef.activeElement !== input2) selectOnClick = input2;
    };
    const onFocus = (event) => {
      const input2 = field2(event);
      if (!input2) return;
      prepare(input2);
      select(input2);
    };
    const onClick = (event) => {
      const input2 = field2(event);
      if (input2 && input2 === selectOnClick) select(input2);
      selectOnClick = null;
    };
    documentRef.addEventListener("pointerdown", onPointerDown, true);
    documentRef.addEventListener("focusin", onFocus);
    documentRef.addEventListener("click", onClick);
    return () => {
      documentRef.removeEventListener("pointerdown", onPointerDown, true);
      documentRef.removeEventListener("focusin", onFocus);
      documentRef.removeEventListener("click", onClick);
    };
  }

  // src/ui/workspace-comfort.js
  var DIALOG_CLOSE_BUTTONS = [
    ["#module-modal", "#module-modal-close"],
    ["#label-modal", "#label-modal-close"],
    ["#pdf-modal", "#pdf-modal-close"]
  ];
  var TEXT_FIELD = "input, select, textarea, [contenteditable=true]";
  var OPEN_OVERLAY = ".modal-backdrop:not([hidden]), dialog[open], [data-visual-history-host]:not([hidden])";
  function historyShortcut(event) {
    if (event.altKey || !(event.ctrlKey || event.metaKey)) return null;
    if (event.code === "KeyZ") return event.shiftKey ? "redo" : "undo";
    if (event.code === "KeyY" && !event.shiftKey) return "redo";
    return null;
  }
  function bindKeyboardShortcuts({ documentRef = document } = {}) {
    documentRef.addEventListener("keydown", (event) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        const open = DIALOG_CLOSE_BUTTONS.find(([modal]) => documentRef.querySelector(modal)?.hidden === false);
        if (open) documentRef.querySelector(open[1])?.click();
        return;
      }
      const action = historyShortcut(event);
      if (!action) return;
      const page = documentRef.querySelector("#visual-page");
      if (!page || page.hidden || event.target?.closest?.(TEXT_FIELD) || documentRef.querySelector(OPEN_OVERLAY)) return;
      event.preventDefault();
      const button2 = page.querySelector(`[data-visual-action="${action}"]`);
      if (button2 && !button2.disabled) button2.click();
    });
  }
  function bindFloatingAddButton({ documentRef = document, Observer = globalThis.IntersectionObserver } = {}) {
    const main = documentRef.querySelector("#add-module");
    const fab = documentRef.querySelector("#add-module-fab");
    if (!main || !fab || !Observer) return;
    new Observer(([entry]) => fab.classList.toggle("is-redundant", entry.isIntersecting)).observe(main);
  }

  // src/domain/visual-history.js
  var VISUAL_HISTORY_VERSION = 1;
  var VISUAL_HISTORY_MAX_BYTES = 384 * 1024;
  var MAX_OPERATIONS = 32;
  var MAX_CHECKPOINTS = 8;
  var MAX_PROJECT_WITH_HISTORY_BYTES = 1536 * 1024;
  var textEncoder = new TextEncoder();
  var bytes = (value) => textEncoder.encode(JSON.stringify(value)).length;
  var isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  var cleanLabel = (value, fallback = "") => String(value ?? "").trim().slice(0, 100) || fallback;
  var validId = (value) => typeof value === "string" && /^[a-z0-9:_-]{1,80}$/i.test(value);
  function canonical(value) {
    if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
    if (isObject(value)) return "{" + Object.keys(value).sort().map((k) => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
    return JSON.stringify(value);
  }
  function copySnapshot(value) {
    if (!isObject(value) || !Array.isArray(value.modules) || !value.modules.every(isObject) || ["__proto__", "constructor", "prototype", "visualHistory"].some((k) => Object.hasOwn(value, k))) return null;
    try {
      return JSON.parse(JSON.stringify(value));
    } catch {
      return null;
    }
  }
  function signature(value) {
    const str = canonical(value);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return str.length + ":" + (h >>> 0).toString(36);
  }
  function sameSnapshot(a, b) {
    return canonical(a) === canonical(b);
  }
  var validTime = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));
  function createVisualHistory(initialSnapshot, persistedHistory) {
    let current = copySnapshot(initialSnapshot);
    if (!current) throw new TypeError("Invalid initial project history snapshot");
    let list = [];
    let currentId = "";
    let undoIds = [];
    let redoIds = [];
    let sequence2 = 0;
    const find = (id) => list.find((entry) => entry.id === id);
    const freshId = () => {
      let id;
      do {
        id = "vh:" + Date.now().toString(36) + ":" + (++sequence2).toString(36);
      } while (find(id));
      return id;
    };
    const make = (snapshot2, label, kind = "operation") => ({
      id: freshId(),
      label: cleanLabel(label, "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u0430"),
      kind,
      time: (/* @__PURE__ */ new Date()).toISOString(),
      snapshot: snapshot2
    });
    const appendCurrent = (label) => {
      const entry = make(current, label);
      list.push(entry);
      currentId = entry.id;
    };
    function safeStack(ids) {
      if (!Array.isArray(ids)) return [];
      const seen = /* @__PURE__ */ new Set([currentId]), retained = [];
      for (let i = ids.length - 1; i >= Math.max(0, ids.length - MAX_OPERATIONS); i--) {
        const id = ids[i], entry = find(id);
        if (!entry || entry.kind !== "operation" || seen.has(id)) break;
        retained.unshift(id);
        seen.add(id);
      }
      return retained;
    }
    if (isObject(persistedHistory) && persistedHistory.version === VISUAL_HISTORY_VERSION && Array.isArray(persistedHistory.entries)) {
      const sameCurrent = persistedHistory.currentFingerprint === signature(current);
      const seen = /* @__PURE__ */ new Set();
      for (const entry of persistedHistory.entries.slice(-MAX_OPERATIONS - MAX_CHECKPOINTS - 8)) {
        if (!isObject(entry) || !validId(entry.id) || seen.has(entry.id) || !["operation", "checkpoint"].includes(entry.kind) || !validTime(entry.time)) continue;
        const active = entry.id === persistedHistory.currentId;
        const snapshot2 = active ? sameCurrent && entry.kind === "operation" ? current : null : copySnapshot(entry.snapshot);
        if (!snapshot2) continue;
        seen.add(entry.id);
        list.push({ id: entry.id, kind: entry.kind, time: entry.time, label: cleanLabel(entry.label, "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u0430"), snapshot: snapshot2 });
      }
      if (sameCurrent && find(persistedHistory.currentId)?.kind === "operation") {
        currentId = persistedHistory.currentId;
        undoIds = safeStack(persistedHistory.undo);
        redoIds = safeStack(persistedHistory.redo).filter((id) => !undoIds.includes(id));
      }
    }
    if (!currentId) appendCurrent(list.length ? "\u0421\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u043F\u0440\u0438 \u043E\u0442\u043A\u0440\u044B\u0442\u0438\u0438" : "\u041D\u0430\u0447\u0430\u043B\u044C\u043D\u043E\u0435 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435");
    function encoded() {
      return {
        version: VISUAL_HISTORY_VERSION,
        currentId,
        currentFingerprint: signature(current),
        entries: list.map(({ snapshot: snapshot2, ...entry }) => entry.id === currentId ? entry : { ...entry, snapshot: snapshot2 }),
        undo: [...undoIds],
        redo: [...redoIds]
      };
    }
    function trim() {
      const remove = (entry) => {
        list = list.filter((item2) => item2.id !== entry.id);
        undoIds = safeStack(undoIds);
        redoIds = safeStack(redoIds);
      };
      while (list.filter((e) => e.kind === "checkpoint").length > MAX_CHECKPOINTS) {
        remove(list.find((e) => e.kind === "checkpoint"));
      }
      while (list.filter((e) => e.kind === "operation").length > MAX_OPERATIONS) {
        remove(list.find((e) => e.kind === "operation" && e.id !== currentId));
      }
      const budget = Math.max(1024, Math.min(VISUAL_HISTORY_MAX_BYTES, MAX_PROJECT_WITH_HISTORY_BYTES - bytes(current)));
      while (bytes(encoded()) > budget) {
        const oldest = list.find((e) => e.kind === "operation" && e.id !== currentId) || list.find((e) => e.kind === "checkpoint");
        if (!oldest) break;
        remove(oldest);
      }
    }
    trim();
    function record(nextSnapshot, label = "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u0430") {
      const snapshot2 = copySnapshot(nextSnapshot);
      if (!snapshot2 || sameSnapshot(snapshot2, current)) return false;
      undoIds.push(currentId);
      redoIds = [];
      current = snapshot2;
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
      checkpoint(name2) {
        const label = cleanLabel(name2);
        if (!label) return null;
        const entry = make(current, label, "checkpoint");
        list.push(entry);
        trim();
        return find(entry.id) ? entry.id : null;
      },
      restore(entryId) {
        const entry = find(entryId);
        if (!entry) return null;
        const snapshot2 = copySnapshot(entry.snapshot);
        record(snapshot2, "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043E: " + entry.label);
        return snapshot2;
      },
      serialize: () => JSON.parse(JSON.stringify(encoded())),
      entries: () => [...list].reverse().map(({ snapshot: snapshot2, ...entry }) => ({ ...entry, current: entry.id === currentId }))
    };
  }

  // src/domain/cabinet-base.js
  var REAR_BASE_RAIL_MM = 100;
  var BASE_SIDE_EXTENSION_MM = 93;
  var PAD_HEIGHT_MM = 7;
  function correctPadModule(module) {
    const meta = module?.combina;
    if (meta?.baseMode !== "pads" || meta.base_mm !== 3 || meta.extension_mm !== 97) return module;
    const height = Number(module.height_mm);
    if (!Number.isFinite(height) || height <= 4) return module;
    return { ...module, height_mm: Math.round((height - 4) * 10) / 10, combina: { ...meta, base_mm: PAD_HEIGHT_MM, extension_mm: BASE_SIDE_EXTENSION_MM } };
  }
  var hasOpenBottom = (module) => module?.openBottomRearRail === true || module?.combina?.extension_mm === BASE_SIDE_EXTENSION_MM;
  var canEditBottomPanel = (module) => !hasOpenBottom(module);
  var hasBottomPanel = (module) => canEditBottomPanel(module) && module?.bottomPanelEnabled !== false;
  function setModuleBottomPanel(module, value) {
    if (!module || !canEditBottomPanel(module) || !["on", "off"].includes(value)) return false;
    if (value === "off") module.bottomPanelEnabled = false;
    else delete module.bottomPanelEnabled;
    return true;
  }
  function rearRailCount(module) {
    if (hasBottomPanel(module)) return 0;
    return [0, 1, 2].includes(module?.rearRailCount) ? module.rearRailCount : hasOpenBottom(module) ? 1 : 0;
  }
  var moduleLowerClearance = (module, t) => hasOpenBottom(module) ? BASE_SIDE_EXTENSION_MM + t : hasBottomPanel(module) ? t : 0;
  var moduleInteriorHeight = (module, t) => Math.max(0, Number(module?.height_mm || 0) - t - moduleLowerClearance(module, t));
  var standaloneBaseMode = (module) => hasOpenBottom(module) ? "pads" : module?.bottomModule ? "legs" : "body";
  function modulePadHeight(module) {
    if (module?.bottomModule) return 0;
    if ([3, 7].includes(module?.combina?.base_mm)) return module.combina.base_mm;
    return !module?.combina && hasOpenBottom(module) ? PAD_HEIGHT_MM : 0;
  }
  var moduleSupportHeight = (module) => module?.bottomModule ? 100 : modulePadHeight(module);
  function setStandaloneBase(module, mode, thickness2 = 17) {
    if (!module || module.combina || !["legs", "pads", "body"].includes(mode)) return false;
    const previous = standaloneBaseMode(module);
    if (previous === mode) return true;
    const height = Number(module.height_mm);
    const nominal = height - (previous === "pads" ? BASE_SIDE_EXTENSION_MM : 0);
    if (!Number.isFinite(nominal) || nominal <= 2 * thickness2) return false;
    const interior = moduleInteriorHeight(module, thickness2);
    module.height_mm = Math.round((nominal + (mode === "pads" ? BASE_SIDE_EXTENSION_MM : 0)) * 10) / 10;
    module.bottomModule = mode === "legs";
    if (mode === "pads") module.openBottomRearRail = true;
    else delete module.openBottomRearRail;
    if (Math.abs(moduleInteriorHeight(module, thickness2) - interior) > 0.05) {
      module.shelfGaps_mm = [];
      module.shelfGapLocks = [];
    }
    return true;
  }

  // src/config.js
  var STORAGE_KEY = "cabphp-state-v2";
  var STORAGE_BACKUP_KEY = "cabphp-state-v2:legacy-backup";
  var PROJECT_FILE_TYPE = "cabphp-project";
  var PROJECT_FILE_VERSION = 2;
  var APP_VERSION = "2.0.0";
  var STRIP_LAYOUT_MODE_EFFICIENT = "efficient";
  var STRIP_LAYOUT_MODE_GROUPED = "grouped";
  var STRIP_LAYOUT_MODE_STRICT = "strict";
  var LEG_HEIGHT_MM = 100;
  var LEG_CENTER_MIN_WIDTH_MM = 700;
  var NESTING_LAYOUT_COLUMNS = "columns";
  var NESTING_GROUPING_OFF = "off";
  var DEFAULTS = {
    projectName: "\u041D\u043E\u0432\u044B\u0439 \u0448\u043A\u0430\u0444",
    materialThickness_mm: 16.5,
    backPanelThickness_mm: 5,
    backPanelInset_mm: 2,
    backPanelEnabled: true,
    drawerSlideSystem: "grass",
    label: {
      companyName: "COMPANY NAME",
      companyDescription: "COMPANY DESCRIPTION",
      format: "100x100"
    },
    strip: {
      length_mm: 2440,
      trimEdge_mm: 10,
      kerf_mm: 4,
      layoutMode: STRIP_LAYOUT_MODE_GROUPED,
      filters: {
        vertical: true,
        horizontal: true,
        custom: true,
        shelves: true,
        partitions: true,
        drawerBottoms: true,
        drawerRears: true
      }
    },
    nesting: {
      sheetWidth_mm: 1220,
      sheetLength_mm: 2440,
      toolDiameter_mm: 5,
      groupSpacing_mm: 5,
      marginTop_mm: 30,
      marginRight_mm: 30,
      marginBottom_mm: 30,
      marginLeft_mm: 30,
      layoutMode: NESTING_LAYOUT_COLUMNS,
      allowMixedDepths: true,
      depthTolerance_mm: 15,
      rotateSmallParts: true,
      groupingMode: NESTING_GROUPING_OFF,
      maxGroupMembers: 4,
      exportLayers: {
        sheetBoundary: true,
        externalContours: true,
        separationLines: true,
        individualContours: false,
        drilling: true,
        labels: false
      },
      filters: {
        vertical: true,
        horizontal: true,
        custom: true,
        shelves: true,
        partitions: true,
        drawerBottoms: true,
        drawerRears: true
      }
    }
  };
  var DETAIL_GROUP_VERTICAL = "vertical";
  var DETAIL_GROUP_HORIZONTAL = "horizontal";
  var DETAIL_GROUP_OTHER = "other";
  var DETAIL_GROUP_DRAWER = "drawer";
  var DETAIL_GROUP_LABELS = {
    [DETAIL_GROUP_VERTICAL]: "\u0412\u0435\u0440\u0442\u0438\u043A\u0430\u043B\u044C",
    [DETAIL_GROUP_HORIZONTAL]: "\u0413\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430\u043B\u044C",
    [DETAIL_GROUP_DRAWER]: "\u042F\u0449\u0438\u043A\u0438",
    [DETAIL_GROUP_OTHER]: "\u0414\u0440\u0443\u0433\u043E\u0435"
  };
  var MODULE_TYPE_CABINET = "cabinet";
  var MODULE_TYPE_SINK = "sink";
  var MODULE_TYPE_INDUCTION = "induction";
  var MODULE_TYPE_CHEBURASHKA = "cheburashka";
  var MODULE_TYPE_LABELS = {
    [MODULE_TYPE_CABINET]: "\u0428\u043A\u0430\u0444",
    [MODULE_TYPE_SINK]: "\u041C\u043E\u0439\u043A\u0430",
    [MODULE_TYPE_INDUCTION]: "\u0418\u043D\u0434\u0443\u043A\u0446\u0438\u044F",
    [MODULE_TYPE_CHEBURASHKA]: "\u0427\u0435\u0431\u0443\u0440\u0430\u0448\u043A\u0430"
  };
  var MODULE_TYPE_RAIL_HEIGHTS_MM = {
    [MODULE_TYPE_SINK]: 120,
    [MODULE_TYPE_INDUCTION]: 50
  };
  var CHEBURASHKA_DIRECTION_LEFT = "left";
  var CHEBURASHKA_DIRECTION_RIGHT = "right";
  var DEFAULT_CHEBURASHKA_EAR_MM = 50;
  var DRAWER_SLIDE_DTC = "dtc";
  var DRAWER_SLIDE_LENGTHS_MM = Object.freeze([300, 350, 400, 450, 500, 550, 600]);
  var DRAWER_SLIDE_GRASS = "grass";
  var DRAWER_SLIDE_BLUM_TANDEM = "blum_tandem";
  var DRAWER_TYPE_REAR_300 = "rear300";
  var DRAWER_TYPE_BLUM_TANDEM = "blum_tandem";
  var DEFAULT_SHELF_HOLE_EDGE_MM = 37;
  var SHELF_HOLE_VERTICAL_OFFSET_MM = 32;
  var SHELF_HOLE_DIAMETER_MM = 5;
  var DEFAULT_MODULE_DIMENSIONS_MM = {
    width: 600,
    height: 780,
    depth: 580
  };

  // src/utils.js
  function displayMaterial(value) {
    return String(value ?? "").replace(/^(?:ЛДСП|ХДФ)(?=\s|$)/iu, "\u0422\u043E\u043B\u0449\u0438\u043D\u0430");
  }
  function clampNumber(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  function round1(value) {
    return Math.round(value * 10) / 10;
  }
  var TAP_MOVE_TOLERANCE_PX = 10;
  function isTapGesture({ start, end, scrolledDuringTouch }) {
    if (!start || !end || scrolledDuringTouch) return false;
    return Math.abs(end.x - start.x) <= TAP_MOVE_TOLERANCE_PX && Math.abs(end.y - start.y) <= TAP_MOVE_TOLERANCE_PX;
  }
  var lastScrollAt = 0;
  var scrollWatchBound = false;
  function watchScrolling() {
    if (scrollWatchBound || typeof document === "undefined") return;
    scrollWatchBound = true;
    document.addEventListener("scroll", () => {
      lastScrollAt = Date.now();
    }, { capture: true, passive: true });
  }
  function bindTap(button2, handler) {
    watchScrolling();
    let touchHandled = false;
    let start = null;
    let startedAt = 0;
    const point = (event) => {
      const touch = event.changedTouches?.[0];
      return touch ? { x: touch.clientX, y: touch.clientY } : null;
    };
    button2.addEventListener("touchstart", (event) => {
      start = point(event);
      startedAt = Date.now();
    }, { passive: true });
    button2.addEventListener("touchcancel", () => {
      start = null;
    }, { passive: true });
    button2.addEventListener(
      "touchend",
      (event) => {
        const from = start;
        start = null;
        if (!isTapGesture({ start: from, end: point(event), scrolledDuringTouch: lastScrollAt >= startedAt })) return;
        event.preventDefault();
        touchHandled = true;
        handler();
        window.setTimeout(() => {
          touchHandled = false;
        }, 300);
      },
      { passive: false }
    );
    button2.addEventListener("click", (event) => {
      if (touchHandled) {
        event.preventDefault();
        return;
      }
      handler();
    });
  }
  function bindStandaloneSteppers() {
    document.querySelectorAll("[data-input-step]").forEach((button2) => {
      bindTap(button2, () => {
        const input2 = button2.parentElement?.querySelector("input[type='number']");
        if (!input2 || input2.disabled) return;
        const minimum = input2.min === "" ? -Infinity : clampNumber(input2.min, -Infinity);
        const maximum = input2.max === "" ? Infinity : clampNumber(input2.max, Infinity);
        const nextValue = Math.min(
          maximum,
          Math.max(minimum, Math.round(clampNumber(input2.value, Math.max(0, minimum)) + clampNumber(button2.dataset.inputStep, 0)))
        );
        input2.value = String(nextValue);
        input2.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
  }
  function positiveOrFallback(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }
  function nonNegativeInteger(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : fallback;
  }
  function positiveInteger(value, fallback = 1) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(1, Math.round(parsed)) : fallback;
  }

  // src/domain/sections.js
  function sectionCount(module) {
    const partitions = module?.type === MODULE_TYPE_CABINET ? nonNegativeInteger(module.partitions_count, 0) : 0;
    return partitions ? partitions + 1 : 0;
  }
  function copySectionWidths(module) {
    const count2 = sectionCount(module);
    if (!count2 || !Array.isArray(module.sectionWidths_mm)) return [];
    const widths = Array.from({ length: count2 }, (_, i) => {
      const value = Number(module.sectionWidths_mm[i]);
      return Number.isFinite(value) && value > 0 ? round1(value) : null;
    });
    if (!widths.includes(null)) widths[count2 - 1] = null;
    return widths.some((width) => width !== null) ? widths : [];
  }
  function clearWidths(module, thickness2) {
    const fixed = copySectionWidths(module);
    if (!fixed.length) return null;
    const free = Number(module.width_mm) - (fixed.length + 1) * thickness2 - fixed.reduce((sum, width) => sum + (width ?? 0), 0);
    const share = free / fixed.filter((width) => width === null).length;
    return share > 0 ? fixed.map((width) => width ?? share) : [];
  }
  function setSectionWidth(module, project, index, width) {
    const count2 = sectionCount(module);
    if (!(index >= 0 && index < count2) || !(width > 0)) return false;
    const widths = Array.from({ length: count2 }, (_, i) => copySectionWidths(module)[i] ?? null);
    widths[index] = round1(width);
    if (!widths.includes(null)) widths[index === count2 - 1 ? count2 - 2 : count2 - 1] = null;
    if (!clearWidths({ ...module, sectionWidths_mm: widths }, Number(project.materialThickness_mm)).length) return false;
    module.sectionWidths_mm = widths;
    return true;
  }
  function partitionLayout(module, innerX, innerWidth, thickness2, materialThickness_mm = thickness2) {
    const partitions = Math.max(0, sectionCount(module) - 1);
    const space = innerWidth - partitions * thickness2;
    const real = clearWidths(module, materialThickness_mm);
    if (real?.length) {
      const total = real.reduce((sum, width2) => sum + width2, 0);
      const widths = real.map((width2) => width2 / total * space);
      const sections = [];
      widths.reduce((x, width2) => {
        sections.push(x);
        return x + width2 + thickness2;
      }, innerX);
      return { widths, sections, partitions: sections.slice(1).map((x) => x - thickness2) };
    }
    const width = space / (partitions + 1);
    return {
      widths: Array.from({ length: partitions + 1 }, () => width),
      partitions: Array.from({ length: partitions }, (_, i) => innerX + innerWidth * ((i + 1) / (partitions + 1)) - thickness2 * ((partitions - i) / (partitions + 1))),
      sections: Array.from({ length: partitions + 1 }, (_, i) => innerX + i * (width + thickness2))
    };
  }
  function moduleSections(module, materialThickness_mm) {
    const count2 = sectionCount(module);
    if (!count2) return [];
    const t = Math.max(0, clampNumber(materialThickness_mm, 0));
    const { widths, sections } = partitionLayout(module, t, Number(module.width_mm) - 2 * t, t);
    return sections.map((x, index) => ({ index, x, width: round1(widths[index]) }));
  }
  function drawerSectionIndex(module) {
    const index = module?.drawerSection;
    return Number.isInteger(index) && index >= 0 && index < sectionCount(module) ? index : null;
  }
  function defaultDrawerSection(module, materialThickness_mm) {
    const chosen = drawerSectionIndex(module);
    if (chosen !== null) return chosen;
    const sections = moduleSections(module, materialThickness_mm);
    const free = sections.filter(({ index }) => !module.sectionShelves?.[index]);
    return (free.length ? free : sections).reduce((best, section) => !best || section.width > best.width ? section : best, null)?.index ?? null;
  }
  function drawerSpace(module, materialThickness_mm) {
    const section = moduleSections(module, materialThickness_mm)[drawerSectionIndex(module)];
    if (!section) return { x: 0, width: Number(module.width_mm) };
    const t = Number(materialThickness_mm);
    return { x: section.x - t, width: round1(section.width + 2 * t) };
  }
  function facadeSpace(module, scheme2, materialThickness_mm) {
    const index = drawerSectionIndex(module);
    if (index === null || !scheme2.rows.some((row) => row.guide !== false)) return { x: 0, width: Number(module.width_mm) };
    if (scheme2.inset === true) return drawerSpace(module, materialThickness_mm);
    const t = Number(materialThickness_mm), { x, width } = moduleSections(module, t)[index];
    const left = index ? x - t / 2 : 0;
    const right = index === sectionCount(module) - 1 ? Number(module.width_mm) : x + width + t / 2;
    return { x: round1(left), width: round1(right - left) };
  }
  var hasGuides = (module) => Boolean(module.shelfGuidesEnabled && module.shelfGuides?.length);
  function drawerSectionProblem(module) {
    if (!sectionCount(module) || drawerSectionIndex(module) !== null) return "";
    if (module.drawers?.length) return "\u042F\u0449\u0438\u043A\u0438 \u043F\u0435\u0440\u0435\u0441\u0435\u043A\u0430\u044E\u0442 \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0443. \u041D\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435 \xAB\u042F\u0449\u0438\u043A\u0438\xBB \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0447\u0430\u0441\u0442\u044C \u043C\u043E\u0434\u0443\u043B\u044F, \u0432 \u043A\u043E\u0442\u043E\u0440\u043E\u0439 \u043E\u043D\u0438 \u0441\u0442\u043E\u044F\u0442.";
    return hasGuides(module) ? "\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \u0441\u0442\u043E\u044F\u0442 \u0432 \u043C\u043E\u0434\u0443\u043B\u0435 \u0441 \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u043E\u0439. \u041D\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435 \xAB\u042F\u0449\u0438\u043A\u0438\xBB \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u043B\u044F \u043D\u0438\u0445 \u0447\u0430\u0441\u0442\u044C \u043C\u043E\u0434\u0443\u043B\u044F." : "";
  }
  var hasSectionGuides = (module) => drawerSectionIndex(module) !== null && hasGuides(module);

  // src/domain/facades.js
  function copyFacades(value) {
    if (!Array.isArray(value?.rows) || !value.rows.length) return null;
    const { top, bottom, left, right } = value;
    const rows = value.rows.map((r) => ({
      height: r?.height,
      locked: r?.locked !== false,
      gap: r?.gap,
      offset: r?.offset ?? null,
      guide: r?.guide !== false
    }));
    return {
      top,
      bottom,
      left,
      right,
      rows,
      ...value.inset === true ? { inset: true } : {},
      ...value.referenceEdge === "top" || value.referenceEdge === "bottom" ? { referenceEdge: value.referenceEdge } : {},
      ...value.autoGap === false ? { autoGap: false } : {},
      ...value.equalFreeHeights === true ? { equalFreeHeights: true } : {},
      ...Number.isFinite(value.autoGapTarget) && value.autoGapTarget >= 0 ? { autoGapTarget: value.autoGapTarget } : {}
    };
  }
  function facadeTemplates(value) {
    return (Array.isArray(value) ? value : []).map((item2) => ({
      name: String(item2?.name || "").trim(),
      scheme: copyFacades(item2?.scheme)
    })).filter((item2) => item2.name && item2.scheme);
  }
  var facadeBottomThickness = (module, t) => hasBottomPanel(module) || hasOpenBottom(module) ? t : 0;
  function facadeInsets(scheme2, thickness2 = DEFAULTS.materialThickness_mm, bottomThickness = thickness2) {
    const t = scheme2.inset === true ? Math.max(0, Number(thickness2) || 0) : 0;
    return Object.fromEntries(["top", "bottom", "left", "right"].map((key) => [key, Number.isFinite(scheme2[key]) ? round1(scheme2[key] + (key === "bottom" && scheme2.inset === true ? bottomThickness : t)) : null]));
  }
  var DEFAULT_TOP_GAP_MM = 4;
  var validDimension = (n) => Number.isFinite(n) && n >= 0;
  function facadeAutoEdge(scheme2) {
    return scheme2.autoGap === false ? null : scheme2.referenceEdge === "top" ? "bottom" : "top";
  }
  function remainingFacadeGap(scheme2, height, edge, thickness2 = DEFAULTS.materialThickness_mm, bottomThickness = thickness2) {
    const opposite = edge === "top" ? "bottom" : "top";
    if (!validDimension(height) || !validDimension(scheme2[opposite])) return null;
    let available = height - scheme2[opposite] - (scheme2.inset === true ? thickness2 + bottomThickness : 0);
    for (const [i, row] of scheme2.rows.entries()) {
      if (!validDimension(row.height) || i < scheme2.rows.length - 1 && !validDimension(row.gap)) return null;
      available -= row.height + (i < scheme2.rows.length - 1 ? row.gap : 0);
    }
    return round1(available);
  }
  function distributeFacades(scheme2, height, thickness2 = DEFAULTS.materialThickness_mm, bottomThickness = thickness2) {
    const free = scheme2.rows.filter((row) => !row.locked);
    const auto = facadeAutoEdge(scheme2);
    const manualEdges = ["top", "bottom"].filter((edge) => edge !== auto);
    if (free.length && manualEdges.every((edge) => validDimension(scheme2[edge])) && scheme2.rows.every((row, i) => (!row.locked || validDimension(row.height)) && (i === scheme2.rows.length - 1 || validDimension(row.gap)))) {
      let available = height - manualEdges.reduce((sum, edge) => sum + scheme2[edge], 0) - (scheme2.inset === true ? thickness2 + bottomThickness : 0);
      scheme2.rows.forEach((row, i) => {
        if (row.locked) available -= row.height;
        if (i < scheme2.rows.length - 1) available -= row.gap;
      });
      const target = auto ? validDimension(scheme2.autoGapTarget) ? scheme2.autoGapTarget : validDimension(scheme2[auto]) ? scheme2[auto] : DEFAULT_TOP_GAP_MM : 0;
      const reserve = Math.min(target, Math.max(0, available - free.length * 0.1));
      const units = Math.max(0, Math.round((available - reserve) * 10));
      free.forEach((row, i) => {
        row.height = (Math.floor(units / free.length) + Number(!scheme2.equalFreeHeights && i < units % free.length)) / 10;
      });
    }
    if (auto) scheme2[auto] = remainingFacadeGap(scheme2, height, auto, thickness2, bottomThickness);
    return scheme2;
  }
  function batchFacades(scheme2, height, { count: count2, gap: gap2, frontHeight = null, topGap = gap2, bottomGap = gap2, thickness: thickness2 = DEFAULTS.materialThickness_mm, bottomThickness = thickness2 } = {}) {
    if (!Number.isInteger(count2) || count2 < 1 || count2 > 50 || ![gap2, topGap, bottomGap].every(validDimension) || frontHeight !== null && (!validDimension(frontHeight) || frontHeight === 0)) return null;
    const result = {
      ...copyFacades(scheme2),
      top: topGap,
      bottom: bottomGap,
      equalFreeHeights: true,
      autoGapTarget: scheme2.referenceEdge === "top" ? bottomGap : topGap,
      rows: Array.from({ length: count2 }, () => ({ height: frontHeight ?? 0, locked: frontHeight !== null, gap: gap2, guide: true, offset: null }))
    };
    return distributeFacades(result, height, thickness2, bottomThickness);
  }
  var FACADE_GAP_MM = 3;
  function presetFacades(height, weights, { inset = false, thickness: thickness2 = DEFAULTS.materialThickness_mm, bottomThickness = thickness2 } = {}) {
    const top = 4, bottom = inset ? 2 : 0, left = inset ? 2 : 0, right = inset ? 2 : 0;
    const available = height - top - bottom - (inset ? thickness2 + bottomThickness : 0) - (weights.length - 1) * FACADE_GAP_MM;
    const total = weights.reduce((a, b) => a + b, 0);
    const largest = Math.max(...weights);
    return distributeFacades({
      top,
      bottom,
      left,
      right,
      ...inset ? { inset: true } : {},
      rows: weights.map((weight) => ({
        height: round1(available * weight / total),
        locked: weight < largest,
        gap: FACADE_GAP_MM,
        guide: true,
        offset: null
      }))
    }, height, thickness2, bottomThickness);
  }
  function facadeAxisRule(system, settings) {
    if (system?.startsWith("custom:") && Number.isFinite(settings?.firstGuideOffsetMm) && Number.isFinite(settings?.nextGuideOffsetMm))
      return { name: settings.builtin === "grass" ? "Grass" : settings.builtin === "dtc" ? "DTC" : "\u0421\u0432\u043E\u044F \u0441\u0438\u0441\u0442\u0435\u043C\u0430", first: settings.firstGuideOffsetMm, next: settings.nextGuideOffsetMm };
    if (system === "grass") return { name: "Grass", first: 75, next: 58 };
    if (system === "dtc") return { name: "DTC", first: 55, next: 38 };
    return null;
  }
  function planFacades(m, scheme2, system, settings, thickness2 = DEFAULTS.materialThickness_mm, { opening = false } = {}) {
    const rule = facadeAxisRule(system, settings);
    const { rows } = scheme2;
    const bottomThickness = facadeBottomThickness(m, thickness2);
    const auto = facadeAutoEdge(scheme2);
    const remainder = auto ? remainingFacadeGap(scheme2, m.height_mm, auto, thickness2, bottomThickness) : null;
    if (auto && remainder === null) return { error: "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u044B \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u0438 \u043D\u0435\u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u0437\u0430\u0437\u043E\u0440\u044B." };
    if (auto && remainder < 0) return { error: `\u041F\u0440\u0435\u0432\u044B\u0448\u0435\u043D\u0438\u0435 \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435 \u043D\u0430 ${-remainder} \u043C\u043C.` };
    const resolved = auto ? { ...scheme2, [auto]: remainder } : scheme2;
    const { top, bottom, left, right } = facadeInsets(resolved, thickness2, bottomThickness);
    const valid = validDimension;
    const space = facadeSpace(m, scheme2, thickness2);
    const width = round1(space.width - left - right);
    if (![resolved.top, resolved.bottom, resolved.left, resolved.right, top, bottom, left, right].every(valid) || width <= 0)
      return { error: "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0448\u0438\u0440\u0438\u043D\u0443 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u0438 \u0437\u0430\u0437\u043E\u0440\u044B \u0441\u0432\u0435\u0440\u0445\u0443 \u0438 \u0441\u043D\u0438\u0437\u0443." };
    let cursor = top;
    const fronts = [];
    for (const [index, r] of rows.entries()) {
      const gap2 = index === rows.length - 1 ? 0 : r.gap;
      if (!valid(r.height) || !r.height || !valid(gap2))
        return { error: "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u044B \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u0438 \u043D\u0435\u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u0437\u0430\u0437\u043E\u0440\u044B." };
      const end = round1(cursor + r.height);
      const base = round1(m.height_mm - end);
      const offset = rule ? index === rows.length - 1 && scheme2.inset !== true && !opening && base < rule.first ? rule.first - base : rule.next : r.offset;
      const axis = r.guide && valid(offset) && offset > 0 && offset < r.height ? round1(base + offset) : null;
      fronts.push({ top: cursor, height: r.height, axis, guide: r.guide });
      cursor = round1(end + gap2);
    }
    const rest = round1(m.height_mm - bottom - cursor);
    if (rest) return { error: rest > 0 ? `\u041E\u0441\u0442\u0430\u043B\u043E\u0441\u044C \u0440\u0430\u0441\u043F\u0440\u0435\u0434\u0435\u043B\u0438\u0442\u044C ${rest} \u043C\u043C.` : `\u041F\u0440\u0435\u0432\u044B\u0448\u0435\u043D\u0438\u0435 \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435 \u043D\u0430 ${-rest} \u043C\u043C.` };
    const selected = fronts.filter((row) => row.guide);
    const guides = selected.map((row, i) => ({
      id: `facade-${i + 1}`,
      edge: "bottom",
      axisOffset_mm: row.axis,
      order: selected.length - i
    }));
    return { width, left: round1(space.x + left), top, bottom, right, fronts, guides, ready: !!guides.length && selected.every((row) => row.axis !== null) };
  }
  function copyOpeningFacades(value, shelfCount = 100) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).flatMap(([key, raw]) => {
      const i = Number(key), scheme2 = copyFacades(raw);
      return Number.isInteger(i) && i >= 0 && i <= shelfCount && scheme2 ? [[String(i), scheme2]] : [];
    }));
  }
  function facadeFrameHeight(m, scheme2, t, opening) {
    return opening ? round1(opening.clearance + (scheme2.inset === true ? 2 * t : 0)) : m.height_mm;
  }
  function planOpeningFacades(m, scheme2, opening, system, settings, t) {
    if (!opening || !(opening.clearance > 0)) return { error: "\u0412 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u043C \u043F\u0440\u043E\u0451\u043C\u0435 \u043D\u0435\u0442 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u0439 \u0432\u044B\u0441\u043E\u0442\u044B." };
    const frameHeight = facadeFrameHeight(m, scheme2, t, opening);
    const local = { ...m, height_mm: frameHeight, bottomPanelEnabled: true, openBottomRearRail: false };
    delete local.combina;
    const plan = planFacades(local, distributeFacades(scheme2, frameHeight, t, t), system, settings, t, { opening: true });
    if (plan.error) return plan;
    const origin = opening.start - (scheme2.inset === true ? t : 0);
    const toAbsoluteAxis = (axis) => axis == null ? null : round1(m.height_mm - (origin + frameHeight - axis));
    const fronts = plan.fronts.map((f2) => ({ ...f2, top: round1(origin + f2.top), axis: toAbsoluteAxis(f2.axis), left: plan.left, width: plan.width, openingIndex: opening.index }));
    const guides = plan.guides.map((g, i) => ({ ...g, id: `facade-opening-${opening.index}-${i + 1}`, axisOffset_mm: toAbsoluteAxis(g.axisOffset_mm) }));
    return { ...plan, top: round1(origin + plan.top), fronts, guides };
  }
  function clashingGuideIds(retained, added) {
    const wanted = new Set(added.map((g) => g.id)), taken = /* @__PURE__ */ new Set([...wanted, ...retained.map((g) => g.id)]), names = /* @__PURE__ */ new Map();
    for (const { id } of retained) {
      if (!wanted.has(id)) continue;
      let n = 1;
      while (taken.has(`guide-kept-${n}`)) n += 1;
      names.set(id, `guide-kept-${n}`);
      taken.add(`guide-kept-${n}`);
    }
    return names;
  }
  var renameGuides = (guides, names) => guides.map((g) => names.has(g.id) ? { ...g, id: names.get(g.id) } : g);
  function renameModuleGuides(module, names) {
    if (!names.size) return;
    if (Array.isArray(module.shelfGuides)) module.shelfGuides = renameGuides(module.shelfGuides, names);
    if (Array.isArray(module.drawers)) module.drawers = module.drawers.map((d) => names.has(d.facadeLink?.guide) ? { ...d, facadeLink: { ...d.facadeLink, guide: names.get(d.facadeLink.guide) } } : d);
  }
  function renumberOpeningFacades(module, moveIndex) {
    if (module.openingFacadeSchemes) module.openingFacadeSchemes = Object.fromEntries(Object.entries(module.openingFacadeSchemes).map(([i, s]) => [moveIndex(Number(i)), s]));
    const names = /* @__PURE__ */ new Map();
    for (const { id } of module.shelfGuides || []) {
      const match = /^facade-opening-(\d+)-(\d+)$/.exec(id);
      if (match && moveIndex(Number(match[1])) !== Number(match[1])) names.set(id, `facade-opening-${moveIndex(Number(match[1]))}-${match[2]}`);
    }
    renameModuleGuides(module, names);
  }
  function combineOpeningGuides(module, opening, plan) {
    const old = Array.isArray(module.shelfGuides) ? module.shelfGuides : [];
    const retained = old.filter((g) => {
      const y2 = g.edge === "bottom" ? module.height_mm - g.axisOffset_mm : g.axisOffset_mm;
      return y2 < opening.start || y2 > opening.end;
    });
    const replaced = old.filter((g) => !retained.includes(g));
    const offsets = new Map(replaced.map((g) => [g.id, g.holePositions_mm]));
    const renamed = renameGuides(retained, clashingGuideIds(retained, plan.guides));
    const inserted = plan.guides.map((g) => offsets.get(g.id)?.length ? { ...g, holePositions_mm: offsets.get(g.id) } : g);
    const y = (g) => g.edge === "bottom" ? module.height_mm - g.axisOffset_mm : g.axisOffset_mm;
    return [...renamed, ...inserted].sort((a, b) => y(a) - y(b)).map((g, i, list) => ({ ...g, order: list.length - i }));
  }

  // src/domain/project.js
  var MODULE_TYPES = /* @__PURE__ */ new Set([
    MODULE_TYPE_CABINET,
    MODULE_TYPE_SINK,
    MODULE_TYPE_INDUCTION,
    MODULE_TYPE_CHEBURASHKA
  ]);
  function normalizeModuleType(value) {
    return MODULE_TYPES.has(value) ? value : MODULE_TYPE_CABINET;
  }
  function moduleHasBack(project, module) {
    return typeof module?.backPanelEnabled === "boolean" ? module.backPanelEnabled : Boolean(project?.backPanelEnabled);
  }
  function backDepthAllowance(project, module) {
    return moduleHasBack(project, module) ? round1(Math.max(0, clampNumber(project.backDepthAllowance_mm, DEFAULTS.backPanelThickness_mm))) : 0;
  }
  function drawerSlideLengths(system) {
    return system === "grass" || drawerSlideBaseSystem(system) === "grass" ? [270, ...DRAWER_SLIDE_LENGTHS_MM] : DRAWER_SLIDE_LENGTHS_MM;
  }
  function defaultDrawerSlideLength(moduleType, workingDepthMm, system) {
    return drawerSlideLengths(system).findLast(
      (length) => length < workingDepthMm && (moduleType !== MODULE_TYPE_INDUCTION || length <= 500)
    ) ?? null;
  }
  function moduleSupportsDrawers(module) {
    const type = normalizeModuleType(typeof module === "string" ? module : module?.type);
    return [MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(type);
  }
  function moduleSupportsShelves(module) {
    const type = normalizeModuleType(typeof module === "string" ? module : module?.type);
    return MODULE_TYPES.has(type);
  }
  function normalizeDrawerSlideSystem(value) {
    if (typeof value === "string" && /^custom:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?::(?:dtc|grass))?$/i.test(value)) {
      return value;
    }
    return value === "grass" ? "grass" : value === DRAWER_SLIDE_BLUM_TANDEM ? DRAWER_SLIDE_BLUM_TANDEM : "dtc";
  }
  function drawerSlideBaseSystem(value) {
    const system = normalizeDrawerSlideSystem(value);
    return system === "grass" || system.endsWith(":grass") ? "grass" : "dtc";
  }
  function drawerQuantity(drawer) {
    return positiveInteger(drawer?.qty ?? drawer?.count, 1);
  }
  function countDrawers(module) {
    return (module.drawers || []).reduce((sum, drawer) => sum + drawerQuantity(drawer), 0);
  }
  function copyFacadeLink(link) {
    return link && typeof link.guide === "string" && link.guide ? { facadeLink: {
      guide: link.guide,
      ...link.side === false ? { side: false } : {},
      ...link.depth === false ? { depth: false } : {}
    } } : {};
  }
  function normalizeDrawer(drawer, index = 0, slideSystem = DEFAULTS.drawerSlideSystem) {
    const system = drawerSlideBaseSystem(slideSystem);
    const allowedTypes = String(slideSystem).startsWith("custom:") || system === "grass" ? ["low", "medium", "high", DRAWER_TYPE_REAR_300, DRAWER_TYPE_BLUM_TANDEM] : ["low", "high", DRAWER_TYPE_REAR_300, DRAWER_TYPE_BLUM_TANDEM];
    return {
      id: String(drawer?.id || `drawer-${index + 1}`),
      ...Number.isFinite(drawer?.rearHeight_mm) && drawer.rearHeight_mm > 0 ? { rearHeight_mm: round1(drawer.rearHeight_mm) } : {},
      depth_mm: round1(Math.max(1, clampNumber(drawer?.depth_mm ?? drawer?.depth, 550))),
      height_mm: round1(Math.max(1, clampNumber(drawer?.height_mm, 150))),
      type: allowedTypes.includes(drawer?.type) ? drawer.type : "low",
      qty: drawerQuantity(drawer),
      order: positiveInteger(drawer?.order, index + 1),
      ...copyFacadeLink(drawer?.facadeLink)
    };
  }
  function normalizeModule(module, index = 0, slideSystem = DEFAULTS.drawerSlideSystem) {
    module = correctPadModule(module);
    const type = normalizeModuleType(module?.type);
    const supportsInterior = type === MODULE_TYPE_CABINET;
    const supportsShelves = moduleSupportsShelves(type);
    const supportsDrawers = moduleSupportsDrawers(type);
    return {
      ...module,
      id: String(module?.id || `m${index + 1}`),
      type,
      width_mm: round1(Math.max(0, clampNumber(module?.width_mm, 600))),
      height_mm: round1(Math.max(0, clampNumber(module?.height_mm, 780))),
      depth_mm: round1(Math.max(0, clampNumber(module?.depth_mm, 580))),
      qty: positiveInteger(module?.qty, 1),
      shelves_count: supportsShelves ? nonNegativeInteger(module?.shelves_count, 0) : 0,
      partitions_count: supportsInterior ? nonNegativeInteger(module?.partitions_count, 0) : 0,
      cheburashkaDirection: module?.cheburashkaDirection === "left" ? "left" : "right",
      cheburashkaEar_mm: round1(Math.max(0, clampNumber(module?.cheburashkaEar_mm, 50))),
      drawers: supportsDrawers && Array.isArray(module?.drawers) ? module.drawers.map((drawer, drawerIndex) => normalizeDrawer(drawer, drawerIndex, slideSystem)) : []
    };
  }
  function createDefaultProject() {
    return {
      projectName: DEFAULTS.projectName,
      materialThickness_mm: DEFAULTS.materialThickness_mm,
      backPanelThickness_mm: DEFAULTS.backPanelThickness_mm,
      backPanelInset_mm: DEFAULTS.backPanelInset_mm,
      backPanelEnabled: DEFAULTS.backPanelEnabled,
      drawerSlideSystem: DEFAULTS.drawerSlideSystem,
      strip: { ...DEFAULTS.strip },
      nesting: { ...DEFAULTS.nesting, filters: { ...DEFAULTS.nesting.filters } },
      modules: [],
      customDetails: []
    };
  }
  function normalizeProject(value) {
    const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const slideSystem = normalizeDrawerSlideSystem(source.drawerSlideSystem);
    return {
      ...createDefaultProject(),
      ...source,
      projectName: String(source.projectName || DEFAULTS.projectName),
      materialThickness_mm: round1(Math.max(0, clampNumber(source.materialThickness_mm, DEFAULTS.materialThickness_mm))),
      backPanelThickness_mm: round1(Math.max(0, clampNumber(source.backPanelThickness_mm, DEFAULTS.backPanelThickness_mm))),
      backPanelInset_mm: round1(Math.max(0, clampNumber(source.backPanelInset_mm, DEFAULTS.backPanelInset_mm))),
      backPanelEnabled: source.backPanelEnabled !== false,
      drawerSlideSystem: slideSystem,
      modules: Array.isArray(source.modules) ? source.modules.map((module, index) => normalizeModule(module, index, slideSystem)) : [],
      customDetails: Array.isArray(source.customDetails) ? source.customDetails.map((detail) => ({ ...detail })) : []
    };
  }

  // src/domain/slide-hole-patterns.js
  var GRASS_40_KG = /* @__PURE__ */ new Map([
    [270, [37, 69, 197, 229]],
    [300, [37, 69, 261, 293]],
    [350, [37, 69, 261, 293]],
    [400, [37, 69, 261, 293]],
    [450, [37, 69, 325, 357]],
    [500, [37, 69, 325, 357]],
    [550, [37, 69, 325, 357]],
    [600, [37, 69, 325, 357]]
  ]);
  var GRASS_40_PATTERN = "grass-40";
  var guidePatternMode = (value) => value === GRASS_40_PATTERN ? value : "manual";
  function parseGuideHoleOverride(value) {
    const values = Array.isArray(value) ? value : String(value ?? "").trim().split(/[;,\s]+/).filter(Boolean);
    if (!values.length) return [];
    if (values.some((entry) => !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(entry)) || !Number.isFinite(Number(entry)))) return null;
    return [...new Set(values.map((entry) => round1(Number(entry))))].sort((a, b) => a - b);
  }
  function slideHolePattern(mode, lengthMm) {
    const positions = mode === GRASS_40_PATTERN && GRASS_40_KG.get(lengthMm);
    if (!positions) return null;
    return lengthMm <= 400 ? [positions[0], positions[1], positions[3]] : [...positions];
  }
  function planGuideHolePattern({ mode, guides, drawers, slideSystem, width, height }) {
    const failure = (error) => ({ error, rows: [] });
    if (slideSystem === DRAWER_SLIDE_BLUM_TANDEM || drawerSlideBaseSystem(slideSystem) !== "grass") {
      return failure("\u042D\u0442\u043E\u0442 \u0448\u0430\u0431\u043B\u043E\u043D \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438 \u043F\u0440\u0435\u0434\u043D\u0430\u0437\u043D\u0430\u0447\u0435\u043D \u0434\u043B\u044F Grass. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 Grass \u0438\u043B\u0438 \u0440\u0443\u0447\u043D\u0443\u044E \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443.");
    }
    const count2 = drawers.reduce((total, drawer) => total + drawerQuantity(drawer), 0);
    if (!count2 || count2 !== guides.length) {
      return failure(`\u0412 \u0430\u0432\u0442\u043E-\u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0435 \u043D\u0443\u0436\u043D\u0430 \u043E\u0434\u043D\u0430 \u043E\u0441\u044C \u043D\u0430 \u044F\u0449\u0438\u043A: \u044F\u0449\u0438\u043A\u043E\u0432 ${count2}, \u043E\u0441\u0435\u0439 ${guides.length}.`);
    }
    const sorted = guides.map((guide, index) => ({
      index,
      override: parseGuideHoleOverride(guide.holePositions_mm),
      y: round1(guide.edge === "bottom" ? height - guide.axisOffset_mm : guide.axisOffset_mm)
    })).sort((a, b) => a.y - b.y);
    if (new Set(sorted.map((row) => row.y)).size !== sorted.length) {
      return failure("\u0414\u0432\u0435 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \u043D\u0430 \u043E\u0434\u043D\u043E\u0439 \u0432\u044B\u0441\u043E\u0442\u0435. \u0417\u0430\u0434\u0430\u0439\u0442\u0435 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u0443\u044E \u043E\u0441\u044C \u0434\u043B\u044F \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u044F\u0449\u0438\u043A\u0430.");
    }
    const rows = [];
    for (const drawer of drawers) {
      if (drawer.type === DRAWER_TYPE_BLUM_TANDEM) {
        return failure("\u0412 \u043C\u043E\u0434\u0443\u043B\u0435 \u0435\u0441\u0442\u044C \u044F\u0449\u0438\u043A Blum Tandem. \u0414\u043B\u044F \u0440\u0430\u0437\u043D\u044B\u0445 \u0441\u0438\u0441\u0442\u0435\u043C \u0432 \u043E\u0434\u043D\u043E\u043C \u043C\u043E\u0434\u0443\u043B\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 \u0440\u0443\u0447\u043D\u0443\u044E \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443.");
      }
      const length = Number(drawer.depth_mm);
      const positions = slideHolePattern(mode, length);
      if (!positions) return failure("\u0414\u043B\u044F \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0439 \u0434\u043B\u0438\u043D\u044B \u043D\u0435\u0442 \u0437\u0430\u0432\u043E\u0434\u0441\u043A\u043E\u0439 \u0441\u0445\u0435\u043C\u044B. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u0442\u0430\u043D\u0434\u0430\u0440\u0442\u043D\u0443\u044E \u0434\u043B\u0438\u043D\u0443 \u0438\u043B\u0438 \u0440\u0443\u0447\u043D\u0443\u044E \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443.");
      if (length + 3 > width) return failure(`\u0414\u043B\u044F \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439 ${length} \u043C\u043C \u043D\u0443\u0436\u043D\u043E \u043D\u0435 \u043C\u0435\u043D\u0435\u0435 ${length + 3} \u043C\u043C \u0440\u0430\u0431\u043E\u0447\u0435\u0439 \u0433\u043B\u0443\u0431\u0438\u043D\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u0430.`);
      for (let i = 0; i < drawerQuantity(drawer); i++) {
        const axis = sorted[rows.length];
        if (!axis.override) return failure("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0440\u0443\u0447\u043D\u044B\u0435 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442\u044B \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0439 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439.");
        rows.push({ index: axis.index, y: axis.y, length, positions: axis.override.length ? axis.override : positions });
      }
    }
    return { rows, error: "" };
  }

  // src/domain/drilling.js
  function sanitizeGuideHoleOffsets(value) {
    const source = Array.isArray(value) ? value : String(value ?? "").split(/[;,\s]+/).filter(Boolean);
    const offsets = source.map((item2) => round1(clampNumber(item2, NaN))).filter((item2) => Number.isFinite(item2) && item2 >= 0);
    return offsets.length ? Array.from(new Set(offsets)).sort((a, b) => a - b) : [0, 32, 320];
  }
  function normalizedGuides(module) {
    return Array.isArray(module?.shelfGuides) ? module.shelfGuides.map((guide, index) => ({
      id: String(guide?.id || `guide-${index + 1}`),
      edge: guide?.edge === "bottom" ? "bottom" : "top",
      holePositions_mm: guide?.holePositions_mm,
      axisOffset_mm: round1(Math.max(0, clampNumber(guide?.axisOffset_mm, 100)))
    })) : [];
  }
  function calculateShelfGaps(module, materialThickness_mm) {
    const shelfCount = nonNegativeInteger(module?.shelves_count, 0);
    if (!shelfCount) return { gaps: [], locks: [], autoGapMm: 0, remainingMm: 0, workingGaps: [] };
    const totalGapMm = Math.max(0, moduleInteriorHeight(module, materialThickness_mm) - shelfCount * materialThickness_mm);
    const equalGap = round1(totalGapMm / (shelfCount + 1));
    const gaps = Array.isArray(module?.shelfGaps_mm) && module.shelfGaps_mm.length === shelfCount + 1 ? module.shelfGaps_mm.map((gap2) => round1(Math.max(0, clampNumber(gap2, 0)))) : Array.from({ length: shelfCount + 1 }, () => equalGap);
    const locks = Array.isArray(module?.shelfGapLocks) && module.shelfGapLocks.length === shelfCount + 1 ? module.shelfGapLocks.map(Boolean) : Array.from({ length: shelfCount + 1 }, () => false);
    const fixedSum = gaps.reduce((sum, gap2, index) => locks[index] ? sum + gap2 : sum, 0);
    const unlockedCount = locks.filter((locked) => !locked).length;
    const remainingMm = totalGapMm - fixedSum;
    const autoGapMm = unlockedCount ? round1(Math.max(0, remainingMm) / unlockedCount) : 0;
    return {
      gaps,
      locks,
      autoGapMm,
      remainingMm: round1(remainingMm),
      workingGaps: gaps.map((gap2, index) => locks[index] ? round1(gap2) : autoGapMm)
    };
  }
  var HANGER_OFFSET_MM = 100;
  function hangerOpeningIndices(module, count2 = nonNegativeInteger(module?.shelves_count, 0)) {
    return [...new Set((Array.isArray(module?.hangerOpenings) ? module.hangerOpenings : []).filter((i) => Number.isInteger(i) && i >= 0 && i <= count2))].sort((a, b) => a - b);
  }
  function setHangerOpenings(module, indices) {
    const value = hangerOpeningIndices({ ...module, hangerOpenings: indices });
    if (value.length) module.hangerOpenings = value;
    else delete module.hangerOpenings;
  }
  function shelfOpeningsFromMarks(module, thickness2, marks) {
    return Array.from({ length: marks.length + 1 }, (_, i) => {
      const start = i === 0 ? MODULE_TYPE_RAIL_HEIGHTS_MM[module.type] || thickness2 : marks[i - 1] - 5;
      const end = i === marks.length ? module.height_mm - moduleLowerClearance(module, thickness2) : marks[i] - 5 - thickness2;
      return { index: i, start: round1(start), end: round1(end), clearance: round1(end - start) };
    });
  }
  function canFitHanger(opening) {
    return !!opening && opening.clearance >= HANGER_OFFSET_MM + SHELF_HOLE_DIAMETER_MM / 2;
  }
  function removeShelfKeepingPositions(module, materialThickness_mm, index) {
    const count2 = nonNegativeInteger(module?.shelves_count, 0);
    if (!Number.isInteger(index) || index < 0 || index >= count2) return false;
    if (module.openingFacadeSchemes?.[index] || module.openingFacadeSchemes?.[index + 1]) return false;
    const thickness2 = Math.max(0, clampNumber(materialThickness_mm, 0));
    const { workingGaps } = calculateShelfGaps(module, thickness2);
    const modes = Array.from({ length: count2 }, (_, i) => module.shelfHoleModes?.[i] === 1 ? 1 : 3);
    modes.splice(index, 1);
    const rods = hangerOpeningIndices(module).map((i) => i > index ? i - 1 : i);
    module.shelves_count = count2 - 1;
    setHangerOpenings(module, rods);
    renumberOpeningFacades(module, (i) => i > index ? i - 1 : i);
    module.shelfHoleModes = modes;
    if (!module.shelves_count) {
      module.shelfGaps_mm = [];
      module.shelfGapLocks = [];
      return true;
    }
    workingGaps.splice(index, 2, round1(workingGaps[index] + thickness2 + workingGaps[index + 1]));
    module.shelfGaps_mm = workingGaps;
    module.shelfGapLocks = workingGaps.map((_, i) => i < workingGaps.length - 1);
    module.shelfGaps_mm = calculateShelfGaps(module, thickness2).workingGaps;
    return true;
  }
  function buildShelfMarks(materialThickness_mm, gaps, shelfCount) {
    if (shelfCount <= 0) return [];
    const marks = [];
    let hole = materialThickness_mm + gaps[0] + materialThickness_mm + 5;
    marks.push(round1(hole));
    for (let index = 1; index < shelfCount; index += 1) {
      hole += gaps[index] + materialThickness_mm;
      marks.push(round1(hole));
    }
    return marks;
  }
  function calculateShelfDrilling(module, project) {
    const materialThickness = Math.max(0, clampNumber(project?.materialThickness_mm, 0));
    const backThickness = backDepthAllowance(project, module);
    const width = Math.max(0, clampNumber(module?.depth_mm, 0) - backThickness);
    const height = Math.max(0, clampNumber(module?.height_mm, 0));
    const shelfCount = nonNegativeInteger(module?.shelves_count, 0);
    const { workingGaps } = calculateShelfGaps(module, materialThickness);
    const marksTop = buildShelfMarks(materialThickness, workingGaps, shelfCount);
    const edgeFront = round1(Math.max(0, clampNumber(module?.shelfHoleEdgeFront_mm, DEFAULT_SHELF_HOLE_EDGE_MM)));
    const edgeBack = round1(Math.max(0, clampNumber(module?.shelfHoleEdgeBack_mm, DEFAULT_SHELF_HOLE_EDGE_MM)));
    const modes = Array.from({ length: shelfCount }, (_, index) => module?.shelfHoleModes?.[index] === 1 ? 1 : 3);
    const points = [];
    marksTop.forEach((mark, shelfIndex) => {
      const ys = modes[shelfIndex] === 1 ? [mark] : [mark - SHELF_HOLE_VERTICAL_OFFSET_MM, mark, mark + SHELF_HOLE_VERTICAL_OFFSET_MM];
      ys.forEach((y) => {
        points.push({ shelfIndex, x: edgeFront, y });
        points.push({ shelfIndex, x: width - edgeBack, y });
      });
    });
    const openings = shelfOpeningsFromMarks(module, materialThickness, marksTop);
    const hangerErrors = [];
    const hangerIndices = hangerOpeningIndices(module);
    for (const openingIndex of hangerIndices) {
      const opening = openings[openingIndex];
      if (!canFitHanger(opening) || width < SHELF_HOLE_DIAMETER_MM) {
        hangerErrors.push(`\u041F\u0440\u043E\u0451\u043C ${openingIndex + 1}: \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043C\u0435\u0441\u0442\u0430 \u0434\u043B\u044F \u0448\u0442\u0430\u043D\u0433\u0438 \u043D\u0430 100 \u043C\u043C \u043D\u0438\u0436\u0435 \u0432\u0435\u0440\u0445\u0430.`);
        continue;
      }
      points.push({ kind: "hanger", openingIndex, x: round1(width / 2), y: round1(opening.start + HANGER_OFFSET_MM) });
    }
    const guides = normalizedGuides(module);
    const offsets = sanitizeGuideHoleOffsets(module?.shelfGuideHoleOffsets_mm ?? module?.shelfGuides?.[0]?.holeOffsets_mm);
    const mode = guidePatternMode(module?.shelfGuidePattern);
    const autoPlan = module?.shelfGuidesEnabled && mode !== "manual" ? planGuideHolePattern({ mode, guides, drawers: module.drawers || [], slideSystem: project?.drawerSlideSystem, width, height }) : null;
    if (autoPlan) {
      autoPlan.rows.forEach(({ index, positions, y }) => positions.forEach((x) => points.push({ guideIndex: index, kind: "guide", x, y })));
    } else if (module?.shelfGuidesEnabled) {
      guides.forEach((guide, guideIndex) => {
        const y = guide.edge === "bottom" ? height - guide.axisOffset_mm : guide.axisOffset_mm;
        offsets.forEach((offset) => points.push({ guideIndex, kind: "guide", x: DEFAULT_SHELF_HOLE_EDGE_MM + offset, y }));
      });
    }
    const radius = SHELF_HOLE_DIAMETER_MM / 2;
    points.forEach((point) => {
      point.invalid = point.x < radius || point.x > width - radius || point.y < radius || point.y > height - radius;
    });
    const guidePatternError = autoPlan && (autoPlan.error || (points.some((point) => point.kind === "guide" && point.invalid) ? "\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445 \u0432\u044B\u0445\u043E\u0434\u044F\u0442 \u0437\u0430 \u043F\u0440\u0435\u0434\u0435\u043B\u044B \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u0443 \u043E\u0441\u0435\u0439." : ""));
    return { width, height, marksTop, points, ...hangerErrors.length ? { hangerError: hangerErrors.join(" ") } : {}, ...autoPlan ? { guidePatternError, guidePatternRows: autoPlan.rows } : {} };
  }
  function calculateBottomDrillShapes(module, item2) {
    const depth = item2.height_mm;
    const length = item2.width_mm;
    const type = normalizeModuleType(module?.type);
    if (type === MODULE_TYPE_INDUCTION) {
      const edgeClearance = 70;
      const legClearance = module.width_mm > 700 ? 90 : 0;
      const slotHeight = 30;
      const intervals = legClearance ? [[edgeClearance, length / 2 - legClearance / 2], [length / 2 + legClearance / 2, length - edgeClearance]] : [[edgeClearance, length - edgeClearance]];
      return intervals.flatMap(([start, end]) => {
        const available = end - start;
        if (available < slotHeight) return [];
        const count2 = Math.max(1, Math.floor((available + 25) / (slotHeight + 25)));
        const gap2 = count2 > 1 ? Math.min(30, (available - count2 * slotHeight) / (count2 - 1)) : 0;
        const occupied = count2 * slotHeight + Math.max(0, count2 - 1) * gap2;
        const first = start + (available - occupied) / 2;
        return Array.from({ length: count2 }, (_, index) => ({ type: "roundedRect", x: round1(depth - 107), y: round1(first + index * (slotHeight + gap2)), width: 65, height: slotHeight, radius: 15 }));
      });
    }
    if (type === MODULE_TYPE_SINK) {
      return [30, length - 130].map((y) => ({ type: "roundedRect", x: round1(depth - 100), y: round1(y), width: 70, height: 100, radius: 12.7 }));
    }
    return [];
  }
  var MIRRORED_SIDE_PART_NAME = "\u041F\u0440\u0430\u0432\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430";
  function isMirroredSidePart(piece) {
    return piece?.partName === MIRRORED_SIDE_PART_NAME || piece?.mirrored === true;
  }
  function drillLocalX(placement, x) {
    return isMirroredSidePart(placement) ? placement.width_mm - x : x;
  }

  // src/domain/section-shelves.js
  var MARK_BELOW_SHELF_MM = 5;
  var MAX_SECTION_SHELVES = 100;
  function copySectionShelves(module) {
    const result = {};
    const source = module?.sectionShelves;
    if (!source || typeof source !== "object") return result;
    for (let index = 0; index < sectionCount(module); index += 1) {
      const raw = source[index];
      const custom = Array.isArray(raw?.marks_mm) && raw.marks_mm.length && raw.marks_mm.every((mark) => Number.isFinite(Number(mark))) ? raw.marks_mm.slice(0, MAX_SECTION_SHELVES).map((mark) => round1(Number(mark))) : null;
      const count2 = custom ? custom.length : Math.min(MAX_SECTION_SHELVES, nonNegativeInteger(raw?.count, 0));
      if (!count2) continue;
      const modes = Array.from({ length: count2 }, (_, i) => raw.modes?.[i] === 1 ? 1 : 3);
      result[index] = { count: count2, ...custom ? { marks_mm: custom } : {}, ...modes.includes(1) ? { modes } : {} };
    }
    return result;
  }
  var hasSectionShelves = (module) => Object.keys(copySectionShelves(module)).length > 0;
  var hasSectionDrilling = (module) => hasSectionShelves(module) || hasSectionGuides(module);
  var countSectionShelves = (module) => Object.values(copySectionShelves(module)).reduce((sum, section) => sum + section.count, 0);
  function equalMarks(module, thickness2, count2) {
    const gap2 = (moduleInteriorHeight(module, thickness2) - count2 * thickness2) / (count2 + 1);
    return Array.from({ length: count2 }, (_, i) => round1(thickness2 + (i + 1) * (gap2 + thickness2) + MARK_BELOW_SHELF_MM));
  }
  function sectionLayout(module, materialThickness_mm) {
    const count2 = sectionCount(module);
    if (!count2) return [];
    const t = Math.max(0, clampNumber(materialThickness_mm, 0));
    const { widths, sections } = partitionLayout(module, t, Number(module.width_mm) - 2 * t, t);
    const fixed = copySectionWidths(module), badWidths = clearWidths(module, t)?.length === 0;
    const settings = copySectionShelves(module);
    const lower = Number(module.height_mm) - moduleLowerClearance(module, t);
    return sections.map((x, index) => {
      const setting = settings[index];
      const marks = !setting ? [] : setting.marks_mm ?? equalMarks(module, t, setting.count);
      const fits2 = marks.every((mark, i) => {
        const underside = mark - MARK_BELOW_SHELF_MM;
        const ceiling = i ? marks[i - 1] - MARK_BELOW_SHELF_MM : t;
        return underside - t >= ceiling - 0.05 && underside <= lower + 0.05;
      });
      return {
        index,
        x,
        width: round1(widths[index]),
        fixedWidth: fixed[index] != null,
        marks,
        modes: marks.map((_, i) => setting.modes?.[i] === 1 ? 1 : 3),
        custom: Boolean(setting?.marks_mm),
        error: badWidths ? "\u0437\u0430\u0434\u0430\u043D\u043D\u0430\u044F \u0448\u0438\u0440\u0438\u043D\u0430 \u0447\u0430\u0441\u0442\u0435\u0439 \u0431\u043E\u043B\u044C\u0448\u0435 \u0448\u0438\u0440\u0438\u043D\u044B \u043C\u043E\u0434\u0443\u043B\u044F" : !marks.length ? "" : widths[index] <= 0 ? "\u0447\u0430\u0441\u0442\u044C \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0443\u0437\u043A\u0430\u044F \u0434\u043B\u044F \u043F\u043E\u043B\u043A\u0438" : fits2 ? "" : "\u043F\u043E\u043B\u043A\u0438 \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u044E\u0442\u0441\u044F \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435"
      };
    });
  }
  function setSectionShelfCount(module, index, count2) {
    const next = copySectionShelves(module);
    const modes = next[index]?.modes;
    next[index] = { count: count2, ...modes ? { modes: Array.from({ length: count2 }, (_, i) => modes[i] ?? modes.at(-1)) } : {} };
    store(module, next);
  }
  function setSectionShelfMode(module, index, mode) {
    const next = copySectionShelves(module);
    if (!next[index]) return;
    next[index].modes = Array.from({ length: next[index].count }, () => mode === 1 ? 1 : 3);
    store(module, next);
  }
  function moveSectionShelf(module, project, index, shelfIndex, mark) {
    const section = sectionLayout(module, project.materialThickness_mm)[index];
    if (!section || !(shelfIndex in section.marks) || !Number.isFinite(mark)) return false;
    const marks = [...section.marks];
    marks[shelfIndex] = round1(mark);
    const draft = { ...module, sectionShelves: { ...copySectionShelves(module) } };
    draft.sectionShelves[index] = { ...draft.sectionShelves[index], marks_mm: marks };
    if (sectionLayout(draft, project.materialThickness_mm)[index].error) return false;
    store(module, draft.sectionShelves);
    return true;
  }
  function equalizeSectionShelves(module, index) {
    const next = copySectionShelves(module);
    if (next[index]) delete next[index].marks_mm;
    store(module, next);
  }
  function splitCommonShelves(module, project) {
    const count2 = nonNegativeInteger(module?.shelves_count, 0);
    if (!count2 || !sectionCount(module) || hangerOpeningIndices(module).length || Object.keys(module.openingFacadeSchemes || {}).length) return false;
    const marks = calculateShelfDrilling(module, project).marksTop;
    const modes = marks.map((_, i) => module.shelfHoleModes?.[i] === 1 ? 1 : 3);
    store(module, Object.fromEntries(Array.from({ length: sectionCount(module) }, (_, i) => [i, { count: count2, marks_mm: marks, modes }])));
    Object.assign(module, { shelves_count: 0, shelfGaps_mm: [], shelfGapLocks: [], shelfHoleModes: [] });
    return true;
  }
  function store(module, value) {
    module.sectionShelves = value;
    const clean = copySectionShelves(module);
    if (Object.keys(clean).length) module.sectionShelves = clean;
    else delete module.sectionShelves;
  }
  function sectionPoints(section, board2, offsetY = 0) {
    const radius = SHELF_HOLE_DIAMETER_MM / 2;
    return (section?.marks || []).flatMap((mark, shelfIndex) => {
      const rows = section.modes[shelfIndex] === 1 ? [0] : [-SHELF_HOLE_VERTICAL_OFFSET_MM, 0, SHELF_HOLE_VERTICAL_OFFSET_MM];
      return rows.flatMap((dy) => [board2.edgeFront, board2.width - board2.edgeBack].map((x) => {
        const point = { sectionIndex: section.index, shelfIndex, x: round1(x), y: round1(mark + dy - offsetY) };
        point.invalid = point.x < radius || point.x > board2.width - radius || point.y < radius || point.y > board2.height - radius;
        return point;
      }));
    });
  }
  function drillingFaces(module, project) {
    const base = calculateShelfDrilling(module, project);
    const t = Math.max(0, clampNumber(project?.materialThickness_mm, 0));
    const sections = sectionLayout(module, t);
    const edges = { edgeFront: round1(Math.max(0, clampNumber(module.shelfHoleEdgeFront_mm, DEFAULT_SHELF_HOLE_EDGE_MM))), edgeBack: round1(Math.max(0, clampNumber(module.shelfHoleEdgeBack_mm, DEFAULT_SHELF_HOLE_EDGE_MM))) };
    const side = { ...edges, width: base.width, height: base.height };
    const partition = { ...edges, width: base.width, height: round1(moduleInteriorHeight(module, t)) };
    const drawerSection = drawerSectionIndex(module);
    const common = drawerSection === null ? base.points : base.points.filter((point) => point.kind !== "guide");
    const guides = (index, board2, offsetY = 0) => index !== drawerSection ? [] : base.points.filter((point) => point.kind === "guide").map((point) => {
      const y = round1(point.y - offsetY), radius = SHELF_HOLE_DIAMETER_MM / 2;
      return { ...point, y, invalid: point.invalid || y < radius || y > board2.height - radius };
    });
    const face = (key, title, board2, points, mirrored, partitionIndex) => ({ key, title, width: board2.width, height: board2.height, points, mirrored, ...partitionIndex ? { partitionIndex } : {} });
    const single = sections.length === 2;
    return [
      face("left", "\u041B\u0435\u0432\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430", side, [...common, ...guides(0, side), ...sectionPoints(sections[0], side)], false),
      ...sections.slice(1).flatMap((section, i) => {
        const name2 = single ? "\u041F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0430" : `\u041F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0430 ${i + 1}`;
        return [
          face(`partition${i + 1}-left`, `${name2}, \u0441\u0442\u043E\u0440\u043E\u043D\u0430 \u0447\u0430\u0441\u0442\u0438 ${i + 1}`, partition, [...guides(i, partition, t), ...sectionPoints(sections[i], partition, t)], true, i + 1),
          face(`partition${i + 1}-right`, `${name2}, \u0441\u0442\u043E\u0440\u043E\u043D\u0430 \u0447\u0430\u0441\u0442\u0438 ${i + 2}`, partition, [...guides(i + 1, partition, t), ...sectionPoints(section, partition, t)], false, i + 1)
        ];
      }),
      face("right", "\u041F\u0440\u0430\u0432\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430", side, [...common, ...guides(sections.length - 1, side), ...sectionPoints(sections.at(-1), side)], true)
    ];
  }
  var pointsKey = (points) => points.map((point) => `${point.x}:${point.y}`).sort().join("|");
  function partitionMachining(module, project, partitionIndex) {
    const [left, right] = drillingFaces(module, project).filter((face2) => face2.partitionIndex === partitionIndex);
    if (!left) return { points: [], mirrored: false, note: "" };
    const face = right.points.length ? right : left;
    const other = face === right ? left : right;
    const name2 = left.title.split(",")[0];
    const note = !other.points.length ? "" : pointsKey(left.points) === pointsKey(right.points) ? `${module.id}: ${name2}, \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u0441 \u0434\u0432\u0443\u0445 \u0441\u0442\u043E\u0440\u043E\u043D \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u044E\u0442. \u0412 \u0444\u0430\u0439\u043B \u0427\u041F\u0423 \u043E\u043D\u0438 \u043F\u043E\u043F\u0430\u0434\u0430\u044E\u0442 \u043E\u0434\u0438\u043D \u0440\u0430\u0437: \u0441\u0432\u0435\u0440\u043B\u0438\u0442\u0435 \u043D\u0430\u0441\u043A\u0432\u043E\u0437\u044C \u0438\u043B\u0438 \u043F\u0435\u0440\u0435\u0432\u0435\u0440\u043D\u0438\u0442\u0435 \u0434\u0435\u0442\u0430\u043B\u044C.` : `${module.id}: ${name2}, \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u0440\u0430\u0437\u043D\u0430\u044F \u0441 \u0434\u0432\u0443\u0445 \u0441\u0442\u043E\u0440\u043E\u043D. \u0412 \u0444\u0430\u0439\u043B\u0435 \u0427\u041F\u0423 \u0442\u043E\u043B\u044C\u043A\u043E \u0441\u0442\u043E\u0440\u043E\u043D\u0430 \u0447\u0430\u0441\u0442\u0438 ${partitionIndex + 1}, \u0432\u0442\u043E\u0440\u0443\u044E \u0441\u0442\u043E\u0440\u043E\u043D\u0443 \u0441\u0432\u0435\u0440\u043B\u0438\u0442\u0435 \u043F\u043E \xABSVG \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438\xBB \u0438\u043B\u0438 \u043F\u0440\u0438\u0441\u0430\u0434\u043E\u0447\u043D\u043E\u043C\u0443 \u043B\u0438\u0441\u0442\u0443.`;
    return { points: face.points, mirrored: face.mirrored, note };
  }
  function sectionShelfProblems(module, project) {
    const sections = sectionLayout(module, project.materialThickness_mm);
    const widthError = clearWidths(module, Number(project.materialThickness_mm))?.length === 0;
    if (widthError) return ["\u0417\u0430\u0434\u0430\u043D\u043D\u0430\u044F \u0448\u0438\u0440\u0438\u043D\u0430 \u0447\u0430\u0441\u0442\u0435\u0439 \u0431\u043E\u043B\u044C\u0448\u0435 \u0448\u0438\u0440\u0438\u043D\u044B \u043C\u043E\u0434\u0443\u043B\u044F. \u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u0435\u0451 \u0432 \xAB\u041F\u043E\u043B\u043A\u0430\u0445 \u0432 \u0447\u0430\u0441\u0442\u044F\u0445\xBB."];
    if (!hasSectionDrilling(module)) return [];
    const problems = sections.filter((section) => section.error).map((section) => `\u0427\u0430\u0441\u0442\u044C ${section.index + 1}: ${section.error}.`);
    if (hasSectionShelves(module) && nonNegativeInteger(module.shelves_count, 0)) {
      problems.push("\u0417\u0430\u0434\u0430\u043D\u044B \u0438 \u043F\u043E\u043B\u043A\u0438 \u043D\u0430 \u0432\u0441\u044E \u0448\u0438\u0440\u0438\u043D\u0443, \u0438 \u043F\u043E\u043B\u043A\u0438 \u0432 \u0447\u0430\u0441\u0442\u044F\u0445. \u041E\u0431\u0449\u0438\u0435 \u043F\u043E\u043B\u043A\u0438 \u043F\u0440\u043E\u0445\u043E\u0434\u044F\u0442 \u0441\u043A\u0432\u043E\u0437\u044C \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0443, \u0443\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0445.");
    }
    if (!problems.length && drillingFaces(module, project).some((face) => face.points.some((point) => (point.sectionIndex !== void 0 || point.kind === "guide") && point.invalid))) {
      problems.push("\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u0432 \u0447\u0430\u0441\u0442\u044F\u0445 \u043C\u043E\u0434\u0443\u043B\u044F \u0432\u044B\u0445\u043E\u0434\u044F\u0442 \u0437\u0430 \u043A\u0440\u0430\u0439 \u0434\u0435\u0442\u0430\u043B\u0438.");
    }
    return problems;
  }

  // src/ui/html.js
  function escapeHtml(value) {
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  }

  // src/ui/features/section-shelves.js
  var shelves = (count2) => {
    const last = count2 % 10, tens = count2 % 100;
    return `${count2} ${last === 1 && tens !== 11 ? "\u043F\u043E\u043B\u043A\u0430" : last > 1 && last < 5 && (tens < 12 || tens > 14) ? "\u043F\u043E\u043B\u043A\u0438" : "\u043F\u043E\u043B\u043E\u043A"}`;
  };
  function sectionShelvesSummary(module) {
    return Object.entries(copySectionShelves(module)).map(([index, section]) => `\u0447\u0430\u0441\u0442\u044C ${Number(index) + 1}: ${shelves(section.count)}`).join(", ");
  }
  function sectionShelvesHtml(module, project, { open = false, index = 0 } = {}) {
    const sections = sectionLayout(module, project.materialThickness_mm);
    if (!sections.length) return "";
    const current = sections[index] || sections[0];
    const common = Number(module.shelves_count) || 0;
    const hasAny = sections.some((section) => section.marks.length);
    const conflict = common ? `<p class="section-shelves-note">\u0412 \u043C\u043E\u0434\u0443\u043B\u0435 ${shelves(common)} \u043D\u0430 \u0432\u0441\u044E \u0448\u0438\u0440\u0438\u043D\u0443, \u043E\u043D\u0438 \u043F\u0440\u043E\u0445\u043E\u0434\u044F\u0442 \u0441\u043A\u0432\u043E\u0437\u044C \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0443.${hasAny ? " \u0423\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0445, \u0447\u0442\u043E\u0431\u044B \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u0447\u0430\u0441\u0442\u0435\u0439 \u0431\u044B\u043B\u0430 \u0432\u0435\u0440\u043D\u043E\u0439." : ""}</p>
      ${hasAny ? "" : '<button type="button" class="button button-light" data-section-split>\u041F\u0435\u0440\u0435\u043D\u0435\u0441\u0442\u0438 \u043F\u043E\u043B\u043A\u0438 \u0432 \u043A\u0430\u0436\u0434\u0443\u044E \u0447\u0430\u0441\u0442\u044C</button>'}` : "";
    const widthsText = copySectionWidths(module).length ? `\u0448\u0438\u0440\u0438\u043D\u0430 ${sections.map((section) => section.width).join(" / ")} \u043C\u043C` : "";
    const editor = `
      <div class="section-shelves-parts" role="group" aria-label="\u0427\u0430\u0441\u0442\u044C \u043C\u043E\u0434\u0443\u043B\u044F">${sections.map((section) => `<button type="button" class="button button-light${section === current ? " is-selected" : ""}" data-section-index="${section.index}" aria-pressed="${section === current}">\u0427\u0430\u0441\u0442\u044C ${section.index + 1}${section.marks.length ? ` \xB7 ${section.marks.length}` : ""}</button>`).join("")}</div>
      <label class="field"><span>\u0428\u0438\u0440\u0438\u043D\u0430 \u0447\u0430\u0441\u0442\u0438 ${current.index + 1} \u0432 \u0441\u0432\u0435\u0442\u0443, \u043C\u043C</span><input data-section-width type="number" inputmode="decimal" min="0.1" step="0.1" value="${current.width}"></label>
      <p class="section-shelves-note">${current.fixedWidth ? "\u0420\u0430\u0437\u043C\u0435\u0440 \u0437\u0430\u0434\u0430\u043D." : "\u0420\u0430\u0437\u043C\u0435\u0440 \u0441\u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F \u0438\u0437 \u043E\u0441\u0442\u0430\u0442\u043A\u0430."} \u0427\u0430\u0441\u0442\u0438 \u0441\u043B\u0435\u0432\u0430 \u043D\u0430\u043F\u0440\u0430\u0432\u043E, \u0431\u0435\u0437 \u0442\u043E\u043B\u0449\u0438\u043D\u044B \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043E\u043A. ${widthsText ? "" : "\u0421\u0435\u0439\u0447\u0430\u0441 \u0432\u0441\u0435 \u043E\u0434\u0438\u043D\u0430\u043A\u043E\u0432\u044B\u0435."}</p>
      ${widthsText ? '<button type="button" class="button button-light" data-section-equal-widths>\u0421\u0434\u0435\u043B\u0430\u0442\u044C \u0447\u0430\u0441\u0442\u0438 \u043E\u0434\u0438\u043D\u0430\u043A\u043E\u0432\u044B\u043C\u0438</button>' : ""}
      ${common && !hasAny ? "" : `<label class="field"><span>\u041F\u043E\u043B\u043E\u043A \u0432 \u0447\u0430\u0441\u0442\u0438 ${current.index + 1}</span><div class="stepper"><button class="stepper-button" data-section-step="-1" type="button" aria-label="\u041C\u0435\u043D\u044C\u0448\u0435 \u043F\u043E\u043B\u043E\u043A">\u2212</button><input data-section-count type="number" inputmode="numeric" min="0" max="${MAX_SECTION_SHELVES}" step="1" value="${current.marks.length}"><button class="stepper-button" data-section-step="1" type="button" aria-label="\u0411\u043E\u043B\u044C\u0448\u0435 \u043F\u043E\u043B\u043E\u043A">+</button></div></label>`}
      ${current.error ? `<p class="section-shelves-error" role="alert">${escapeHtml(current.error[0].toUpperCase() + current.error.slice(1))}.</p>` : ""}
      ${current.marks.length ? `<div class="section-shelves-marks">${current.marks.map((mark, i) => `<label class="field"><span>\u041F\u043E\u043B\u043A\u0430 ${i + 1}, \u043C\u043C</span><input data-section-mark="${i}" type="number" inputmode="decimal" step="0.1" min="0" value="${mark}"></label>`).join("")}</div>
      <p class="section-shelves-note">\u0420\u0430\u0437\u043C\u0435\u0440 \u043E\u0442 \u0432\u0435\u0440\u0445\u043D\u0435\u0433\u043E \u0442\u043E\u0440\u0446\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B \u0434\u043E \u0446\u0435\u043D\u0442\u0440\u0430 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F.</p>
      <label class="field"><span>\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043F\u043E\u0434 \u043F\u043E\u043B\u043A\u0443</span><select data-section-mode><option value="3"${current.modes.includes(3) ? " selected" : ""}>\u041F\u043E 3 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F</option><option value="1"${current.modes.includes(3) ? "" : " selected"}>\u041F\u043E 1 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044E</option></select></label>
      <div class="section-shelves-actions">${current.custom ? '<button type="button" class="button button-light" data-section-equal>\u0420\u0430\u0441\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043F\u043E\u0440\u043E\u0432\u043D\u0443</button>' : ""}<button type="button" class="button button-light" data-section-download>SVG \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438</button></div>` : ""}`;
    return `<details class="section-shelves"${open ? " open" : ""}><summary><span>\u041F\u043E\u043B\u043A\u0438 \u0432 \u0447\u0430\u0441\u0442\u044F\u0445</span><small>${escapeHtml([sectionShelvesSummary(module), widthsText].filter(Boolean).join(" \xB7 ") || "\u043D\u0435\u0442")}</small></summary><div class="section-shelves-body">${conflict}${editor}</div></details>`;
  }
  function renderSectionShelvesFeature({ host, module, project, ui, callbacks = {} }) {
    if (!host) return;
    host.innerHTML = sectionShelvesHtml(module, project, ui);
    const details = host.querySelector("details");
    if (!details) return;
    details.addEventListener("toggle", () => {
      if (details.open !== ui.open) callbacks.onToggle?.(details.open);
    });
    const index = sectionLayout(module, project.materialThickness_mm)[ui.index] ? ui.index : 0;
    const count2 = host.querySelector("[data-section-count]");
    const on = (selector, event, handler) => host.querySelectorAll(selector).forEach((element) => element.addEventListener(event, () => handler(element)));
    on("[data-section-index]", "click", (button2) => callbacks.onSelect?.(Number(button2.dataset.sectionIndex)));
    on("[data-section-step]", "click", (button2) => callbacks.onCount?.(index, Number(count2.value) + Number(button2.dataset.sectionStep)));
    on("[data-section-count]", "change", (input2) => callbacks.onCount?.(index, input2.value === "" ? NaN : Number(input2.value)));
    on("[data-section-mark]", "change", (input2) => callbacks.onMark?.(index, Number(input2.dataset.sectionMark), input2.value === "" ? NaN : Number(input2.value)));
    on("[data-section-mode]", "change", (select) => callbacks.onMode?.(index, Number(select.value)));
    on("[data-section-width]", "change", (input2) => callbacks.onWidth?.(index, input2.value === "" ? NaN : Number(input2.value)));
    on("[data-section-equal-widths]", "click", () => callbacks.onEqualWidths?.());
    on("[data-section-equal]", "click", () => callbacks.onEqual?.(index));
    on("[data-section-split]", "click", () => callbacks.onSplit?.());
    on("[data-section-download]", "click", () => callbacks.onDownload?.());
  }

  // src/domain/visual-shelves.js
  function replaceMarks(module, project, marks, modes) {
    const t = Number(project.materialThickness_mm);
    const h = Number(module.height_mm);
    if (!(t > 0 && h > 0) || marks.some((v) => !Number.isFinite(v))) return false;
    const lower = h - moduleLowerClearance(module, t);
    const gaps = marks.length ? [round1(marks[0] - 2 * t - 5), ...marks.slice(1).map((mark, i) => round1(mark - marks[i] - t)), round1(lower - (marks.at(-1) - 5))] : [];
    const roof = MODULE_TYPE_RAIL_HEIGHTS_MM[module.type] || t;
    if (gaps.some((v) => v < 0) || marks.length && marks[0] < roof + t + 5 - 0.05) return false;
    module.shelves_count = marks.length;
    module.shelfHoleModes = [...modes];
    module.shelfGapLocks = gaps.map((_, i) => i < gaps.length - 1);
    module.shelfGaps_mm = gaps;
    return true;
  }
  function moveVisualShelf(module, project, index, mark) {
    const { marksTop } = calculateShelfDrilling(module, project);
    if (!Number.isInteger(index) || index < 0 || index >= marksTop.length || mark === "" || !Number.isFinite(Number(mark))) return false;
    const modes = marksTop.map((_, i) => module.shelfHoleModes?.[i] === 1 ? 1 : 3);
    marksTop[index] = round1(Number(mark));
    return replaceMarks(module, project, marksTop, modes);
  }
  function visualShelfOpenings(module, project) {
    return shelfOpeningsFromMarks(module, Number(project.materialThickness_mm), calculateShelfDrilling(module, project).marksTop);
  }
  function insertVisualShelf(module, project, openingIndex, mark) {
    const { marksTop } = calculateShelfDrilling(module, project), t = Number(project.materialThickness_mm);
    const opening = visualShelfOpenings(module, project)[openingIndex];
    if (module.openingFacadeSchemes?.[openingIndex]) return false;
    if (!opening || opening.clearance < t || !Number.isInteger(openingIndex) || marksTop.length >= 100) return false;
    const proposed = mark === void 0 ? round1((opening.start + opening.end + t) / 2 + 5) : Number(mark);
    if (!Number.isFinite(proposed)) return false;
    const modes = marksTop.map((_, i) => module.shelfHoleModes?.[i] === 1 ? 1 : 3);
    const rods = hangerOpeningIndices(module);
    if (rods.includes(openingIndex) && !canFitHanger({ clearance: proposed - 5 - t - opening.start })) return false;
    marksTop.splice(openingIndex, 0, round1(proposed));
    modes.splice(openingIndex, 0, 3);
    if (!replaceMarks(module, project, marksTop, modes)) return false;
    setHangerOpenings(module, rods.map((i) => i > openingIndex ? i + 1 : i));
    renumberOpeningFacades(module, (i) => i > openingIndex ? i + 1 : i);
    return true;
  }

  // src/ui/features/visual-history.js
  function displayTime(value) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date) : "";
  }
  function renderVisualHistoryHtml(history) {
    const rows = history.entries().map((entry) => {
      const time = escapeHtml(displayTime(entry.time)), label = escapeHtml(entry.label), id = escapeHtml(entry.id);
      return '<article class="visual-history-entry' + (entry.current ? " is-current" : "") + (entry.kind === "checkpoint" ? " is-checkpoint" : "") + '"' + (entry.current ? ' aria-current="true"' : "") + '><span class="visual-history-time">' + time + (entry.current ? " \xB7 \u0421\u0435\u0439\u0447\u0430\u0441" : entry.kind === "checkpoint" ? " \xB7 \u041A\u043E\u043D\u0442\u0440\u043E\u043B\u044C\u043D\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F" : "") + '</span><strong class="visual-history-label">' + label + "</strong>" + (entry.current ? "" : '<button class="button button-light visual-history-restore" type="button" data-history-restore="' + id + '" aria-label="\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C: ' + label + '">\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C</button>') + "</article>";
    }).join("");
    return '<section class="visual-history-panel" aria-label="\u0418\u0441\u0442\u043E\u0440\u0438\u044F \u043F\u0440\u043E\u0435\u043A\u0442\u0430"><header class="visual-history-heading"><div><h2>\u0418\u0441\u0442\u043E\u0440\u0438\u044F \u043F\u0440\u043E\u0435\u043A\u0442\u0430</h2><p>\u0412\u043E\u0437\u0432\u0440\u0430\u0442 \u043A \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u044F\u043C \u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u043C \u0432\u0435\u0440\u0441\u0438\u044F\u043C. \u041D\u043E\u0432\u044B\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u044B \u0432 \u0438\u0441\u0442\u043E\u0440\u0438\u0438 \u043F\u043E\u0441\u043B\u0435 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F.</p></div><button class="icon-button" type="button" data-history-close aria-label="\u0417\u0430\u043A\u0440\u044B\u0442\u044C \u0438\u0441\u0442\u043E\u0440\u0438\u044E">\xD7</button></header><form class="visual-history-form" data-history-checkpoint><label class="field"><span>\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043A\u043E\u043D\u0442\u0440\u043E\u043B\u044C\u043D\u043E\u0439 \u0432\u0435\u0440\u0441\u0438\u0438</span><input name="checkpointName" type="text" maxlength="100" placeholder="\u041F\u0435\u0440\u0435\u0434 \u043D\u0430\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u0435\u043C" required /></label><button class="button button-primary" type="submit">\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432\u0435\u0440\u0441\u0438\u044E</button><span class="visual-history-note" data-history-status role="status"></span></form><h3>\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F</h3><div class="visual-history-list">' + (rows || '<p class="empty">\u041F\u043E\u043A\u0430 \u043D\u0435\u0442 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0445 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439.</p>') + '</div><p class="visual-history-note">\u0418\u0441\u0442\u043E\u0440\u0438\u044F \u0445\u0440\u0430\u043D\u0438\u0442 \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u044F \u0438 \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u043D\u043E\u0435 \u0447\u0438\u0441\u043B\u043E \u0432\u0435\u0440\u0441\u0438\u0439.</p><button class="button button-light" type="button" data-history-close>\u0412\u0435\u0440\u043D\u0443\u0442\u044C\u0441\u044F \u043A \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440\u0443</button></section>';
  }
  function renderVisualHistory({ host, history, onRestore, onCheckpoint, onClose }) {
    if (!host || !history) return;
    host.innerHTML = renderVisualHistoryHtml(history);
    host.querySelectorAll("[data-history-close]").forEach((button2) => button2.addEventListener("click", () => onClose?.()));
    host.querySelectorAll("[data-history-restore]").forEach((button2) => button2.addEventListener("click", () => onRestore?.(button2.getAttribute("data-history-restore"))));
    host.querySelector("[data-history-checkpoint]")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.currentTarget, input2 = form.elements.namedItem("checkpointName"), name2 = input2?.value.trim();
      if (!name2) {
        input2?.focus();
        return;
      }
      const result = onCheckpoint?.(name2);
      if (result === false || result === null) {
        const status = form.querySelector("[data-history-status]");
        if (status) status.textContent = "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432\u0435\u0440\u0441\u0438\u044E. \u0412\u043E\u0437\u043C\u043E\u0436\u043D\u043E, \u043F\u0440\u043E\u0435\u043A\u0442 \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043E\u043B\u044C\u0448\u043E\u0439.";
      } else if (input2) input2.value = "";
    });
  }

  // src/domain/combina-front-settings.js
  var FRONT_GAP_MM = 3;
  var FRONT_THICKNESSES_MM = Object.freeze([16, 17, 18, 19, 22]);
  var FRONT_LEAF_MAX_MM = 600;
  var FRONT_KINDS = Object.freeze(["doors", "drawers", "mixed", "joined"]);
  var FRONT_LEAVES_MAX = 4;
  var HINGES_MAX = 6;
  var HINGE_CUP_MM = 21.5;
  var gap = (value, fallback = FRONT_GAP_MM) => Number.isFinite(value) && value >= 0 && value <= 50 ? round1(value) : fallback;
  var thickness = (value, fallback) => Number.isFinite(value) && value > 0 && value <= 60 ? round1(value) : fallback;
  var name = (value, fallback) => String(value ?? "").trim().slice(0, 60) || fallback;
  function sanitizeFrontSheet(value) {
    const text3 = (key, limit) => {
      const clean = String(value?.[key] ?? "").trim().slice(0, limit);
      return clean ? { [key]: clean } : {};
    };
    return { ...text3("title", 80), ...text3("note", 160), ...text3("contact", 200), ...value?.unit === "mm" ? { unit: "mm" } : {}, ...value?.grain === false ? { grain: false } : {} };
  }
  function sanitizeFrontSettings(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const { outer, inner } = value;
    return {
      gap_mm: gap(value.gap_mm),
      side_mm: gap(value.side_mm),
      top_mm: gap(value.top_mm),
      bottom_mm: gap(value.bottom_mm),
      // Центр чашки петли от края двери.
      cup_mm: Number.isFinite(value.cup_mm) && value.cup_mm >= 19 && value.cup_mm <= 30 ? round1(value.cup_mm) : HINGE_CUP_MM,
      ...Object.keys(sanitizeFrontSheet(value.sheet)).length ? { sheet: sanitizeFrontSheet(value.sheet) } : {},
      outer: { name: name(outer?.name, "\u0424\u0430\u0441\u0430\u0434"), thickness_mm: thickness(outer?.thickness_mm, 18), cut: outer?.cut === true },
      // body — тот же лист, что и корпус; outer — как внешние фасады; own — свой материал.
      inner: {
        mode: ["outer", "own"].includes(inner?.mode) ? inner.mode : "body",
        name: name(inner?.name, "\u0424\u0430\u0441\u0430\u0434 \u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0439"),
        thickness_mm: thickness(inner?.thickness_mm, 16),
        cut: inner?.cut === true
      }
    };
  }
  function sanitizeHinges(value) {
    const marks = Array.isArray(value?.marks_mm) ? value.marks_mm.filter((mark) => Number.isFinite(mark) && mark !== 0).slice(0, HINGES_MAX).map(round1) : [];
    if (marks.length) return { marks_mm: marks };
    return Number.isInteger(value?.count) && value.count >= 2 && value.count <= HINGES_MAX ? { count: value.count } : null;
  }
  function sanitizeModuleFront(value) {
    if (!FRONT_KINDS.includes(value?.kind)) return null;
    return {
      kind: value.kind,
      // Без doors число створок выбирается по ширине.
      ...Number.isInteger(value.doors) && value.doors >= 1 && value.doors <= FRONT_LEAVES_MAX ? { doors: value.doors } : {},
      ...value.hinge === "right" ? { hinge: "right" } : {},
      ...["doors", "mixed"].includes(value.kind) && sanitizeHinges(value.hinges) ? { hinges: sanitizeHinges(value.hinges) } : {}
    };
  }

  // src/domain/combina.js
  var LIMIT = 24;
  var COMBINA_BASE_HEIGHTS = Object.freeze({ legs: 100, pads: PAD_HEIGHT_MM, body: 0, pads7: 7, pads3old: 3, legacy: 0 });
  var combinaBaseMode = (value) => Object.hasOwn(COMBINA_BASE_HEIGHTS, value) ? value : "legacy";
  var combinaColumnBase = (draft, col) => combinaBaseMode(col.baseMode ?? draft.baseMode);
  function combinaFloorModuleBase(group, moduleId) {
    if (!group || !moduleId) return null;
    const index = group.columns.findIndex((col) => {
      const bottom = col.cells.at(-1)?.module;
      return bottom && !bottom.empty && bottom.id === moduleId;
    });
    return index < 0 ? null : { index, mode: combinaBaseMode(group.columns[index].baseMode) };
  }
  var COMBINA_BASE_OPTIONS = Object.freeze([
    ["legs", "\u041D\u043E\u0436\u043A\u0438 \xB7 100 \u043C\u043C"],
    ["pads", "\u041F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A \xB7 7 \u043C\u043C (+93 \u043C\u043C, \u0431\u0435\u0437 \u0434\u043D\u0430)"],
    ["body", "\u041F\u0440\u043E\u0441\u0442\u043E \u043A\u043E\u0440\u043F\u0443\u0441"]
  ]);
  function combinaBaseOptions(mode) {
    const legacy = { pads3old: "\u041F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A \xB7 3 \u043C\u043C (\u0441\u0442\u0430\u0440\u044B\u0439)", pads7: "\u041F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A \xB7 7 \u043C\u043C (\u0441\u0442\u0430\u0440\u044B\u0439)", legacy: "\u0411\u0435\u0437 \u0443\u0447\u0451\u0442\u0430 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u044F (\u0441\u0442\u0430\u0440\u044B\u0439)" };
    return [...COMBINA_BASE_OPTIONS, ...Object.hasOwn(legacy, mode) ? [[mode, legacy[mode]]] : []];
  }
  var combinaBodyExtension = (draft, col) => draft.heightModel === "body" && combinaColumnBase(draft, col) === "pads" ? BASE_SIDE_EXTENSION_MM : 0;
  function combinaColumnOuterHeight(draft, col) {
    return round1(combinaColumnHeight(col) + (draft.heightModel === "body" ? COMBINA_BASE_HEIGHTS[combinaColumnBase(draft, col)] + combinaBodyExtension(draft, col) : 0));
  }
  function combinaDraftOuterHeight(draft) {
    return Math.max(0, ...draft.columns.map((col) => combinaColumnOuterHeight(draft, col)));
  }
  function combinaColumnHeight(col) {
    return round1((col.rows || []).reduce((sum, h) => sum + Number(h), 0));
  }
  function setCombinaColumnHeight(col, height) {
    if (!col.rows?.length || !Number.isFinite(Number(height))) return;
    const last = col.rows.length - 1;
    col.rows[last] = round1(Number(height) - col.rows.slice(0, last).reduce((sum, h) => sum + Number(h), 0));
  }
  function combinaRowDepth(draft, col, row) {
    const v = col.rowDepths?.[row];
    return v === void 0 || v === null || v === "" ? Number(draft.depth) : Number(v);
  }
  function combinaRowOptions(module) {
    return {
      ...typeof module?.backPanelEnabled === "boolean" ? { backPanelEnabled: module.backPanelEnabled } : {},
      ...module?.bottomPanelEnabled === false ? { bottomPanelEnabled: false } : {},
      ...[0, 1, 2].includes(module?.rearRailCount) ? { rearRailCount: module.rearRailCount } : {},
      ...module?.bottomModule === true ? { legacyBottomModule: true } : {},
      ...module?.type ? { type: module.type } : {}
    };
  }
  function combinaRowPreviewOptions(draft, col, row) {
    const options = col.rowOptions?.[row] ?? {};
    const base = combinaColumnBase(draft, col), isBottom = draft.bottomUp ? row === 0 : row === col.rows.length - 1;
    return {
      ...options,
      bottomModule: isBottom && base === "legs" || base === "legacy" && options.legacyBottomModule === true,
      openBottomRearRail: isBottom && combinaBodyExtension(draft, col) > 0
    };
  }
  function setCombinaRowOption(col, row, key, value) {
    col.rowOptions = col.rows.map((_, i) => ({ ...col.rowOptions?.[i] }));
    const entry = col.rowOptions[row];
    if (value === void 0 || value === null) delete entry[key];
    else entry[key] = value;
  }
  function combinaDraftDepth(draft) {
    return Math.max(0, ...draft.columns.flatMap((col) => col.rows.map((_, j) => col.emptyRows?.[j] ? 0 : combinaRowDepth(draft, col, j))));
  }
  function combinaDraftHeight(draft) {
    return draft.differentHeights ? Math.max(0, ...draft.columns.map(combinaColumnHeight)) : Number(draft.height);
  }
  var TRIM_SIDE_TYPES = Object.freeze([
    ["ear", "\u0423\u0448\u043A\u043E"],
    ["return", "\u041F\u043B\u0430\u043D\u043A\u0430 \u0432 \u0433\u043B\u0443\u0431\u0438\u043D\u0443"],
    ["panel", "\u041F\u043E\u043B\u043D\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430"],
    ["none", "\u041D\u0438\u0447\u0435\u0433\u043E"]
  ]);
  var TRIM_SIDE_DEFAULTS = Object.freeze({ ear_mm: 30, return_mm: 70, thickness_mm: 18 });
  var trimSize = (v, fallback) => v !== null && v !== "" && Number.isFinite(Number(v)) && Number(v) > 0 ? round1(Math.min(300, Number(v))) : fallback;
  function sanitizeTrimSide(value) {
    if (!value || !TRIM_SIDE_TYPES.some(([type]) => type === value.type)) return null;
    return {
      type: value.type,
      ...value.type === "ear" || value.type === "return" ? { size_mm: trimSize(value.size_mm, value.type === "ear" ? TRIM_SIDE_DEFAULTS.ear_mm : TRIM_SIDE_DEFAULTS.return_mm) } : {},
      ...value.type === "return" || value.type === "panel" ? { thickness_mm: trimSize(value.thickness_mm, TRIM_SIDE_DEFAULTS.thickness_mm) } : {}
    };
  }
  function sanitizeCombinaTrim(value) {
    if (value?.enabled !== true) return null;
    const left = sanitizeTrimSide(value.left), right = sanitizeTrimSide(value.right);
    return {
      enabled: true,
      side_mm: trimSize(value.side_mm, 30),
      top_mm: trimSize(value.top_mm, 30),
      mode: value.mode === "stepped" ? "stepped" : "straight",
      ...left ? { left } : {},
      ...right ? { right } : {},
      ...value.top === false ? { top: false } : {}
    };
  }
  function combinaTrimEdges(value) {
    const trim = sanitizeCombinaTrim(value);
    if (!trim) return { left: { type: "none", width: 0 }, right: { type: "none", width: 0 }, top: 0, stepped: false };
    const side = (saved) => {
      const item2 = saved ?? { type: "ear", size_mm: trim.side_mm };
      return { ...item2, width: item2.type === "none" ? 0 : item2.type === "ear" ? item2.size_mm : item2.thickness_mm };
    };
    return { left: side(trim.left), right: side(trim.right), top: trim.top === false ? 0 : trim.top_mm, stepped: trim.mode === "stepped" };
  }
  function combinaOuterDimensions(group) {
    const { left, right, top } = combinaTrimEdges(group?.trim);
    return { width: round1(group.width + left.width + right.width), height: round1(group.height + top), depth: group.depth };
  }
  function combinaInputDimensions(draft) {
    const envelope = combinaOuterDimensions({ width: Number(draft.width), height: combinaDraftOuterHeight(draft), depth: Number(draft.depth), trim: draft.trim });
    return draft.dimensionMode === "opening" ? envelope : { width: Number(draft.width), height: combinaDraftHeight(draft), depth: Number(draft.depth) };
  }
  function combinaWidthWeight(value) {
    const raw = String(value ?? "").trim().replace(",", ".");
    if (!raw) return 1;
    const fraction = raw.match(/^([0-9]+(?:\.[0-9]+)?)\s*\/\s*([0-9]+(?:\.[0-9]+)?)$/);
    const n = fraction ? Number(fraction[1]) / Number(fraction[2]) : /^\d+(?:\.\d+)?%$/.test(raw) ? Number(raw.slice(0, -1)) / 100 : /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 && n <= 1e5 ? n : NaN;
  }
  function distributeCombinaWidths(draft) {
    const free = draft.columns.filter((c) => !c.widthLocked);
    const fixed = draft.columns.filter((c) => c.widthLocked).reduce((s, c) => s + Number(c.width), 0);
    if (!free.length) return;
    const remainder = round1(Number(draft.width) - fixed);
    const weights = free.map((c) => combinaWidthWeight(c.widthShare) || 1);
    const widths = resizeDimension(weights, remainder);
    free.forEach((c, i) => {
      c.width = widths[i] ?? 0;
    });
  }
  function setCombinaInputWidth(draft, value) {
    const { left, right } = combinaTrimEdges(draft.dimensionMode === "opening" ? draft.trim : null);
    draft.width = value === "" ? "" : round1(Number(value) - left.width - right.width);
    distributeCombinaWidths(draft);
  }
  function setCombinaInputHeight(draft, value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    if (draft.dimensionMode === "opening") {
      const delta = round1(n - combinaInputDimensions(draft).height);
      if (draft.differentHeights) draft.columns.forEach((c) => setCombinaColumnHeight(c, round1(combinaColumnHeight(c) + delta)));
      else {
        draft.height = round1(Number(draft.height) + delta);
        draft.columns.forEach((c) => setCombinaColumnHeight(c, draft.height));
      }
    } else {
      draft.height = n;
      draft.columns.forEach((c) => setCombinaColumnHeight(c, n));
    }
  }
  function sanitizeCombinaMeta(value) {
    if (!value || typeof value.id !== "string" || !value.id || value.id.length > 100) return null;
    if (!Number.isInteger(value.column) || value.column < 0 || value.column >= LIMIT || !Number.isInteger(value.row) || value.row < 0 || value.row >= LIMIT) return null;
    const corrected = value.baseMode === "pads" && value.base_mm === 3 && value.extension_mm === 97;
    const baseMode = value.baseMode === "pads" && !value.extension_mm && value.base_mm === 7 ? "pads7" : value.baseMode === "pads" && !value.extension_mm && value.base_mm === 3 ? "pads3old" : combinaBaseMode(value.baseMode);
    const base_mm = corrected ? PAD_HEIGHT_MM : value.base_mm === COMBINA_BASE_HEIGHTS[baseMode] && baseMode !== "legacy" ? value.base_mm : 0;
    return {
      id: value.id,
      name: String(value.name || "\u041A\u043E\u043C\u0431\u0438\u043D\u0430").slice(0, 80),
      column: value.column,
      row: value.row,
      ...baseMode !== "legacy" ? { baseMode, base_mm } : {},
      ...(value.extension_mm === BASE_SIDE_EXTENSION_MM || corrected) && baseMode === "pads" && base_mm === PAD_HEIGHT_MM ? { extension_mm: BASE_SIDE_EXTENSION_MM } : {},
      ...value.dimensionMode === "opening" || value.dimensionMode === "cabinet" ? { dimensionMode: value.dimensionMode } : {},
      ...typeof value.widthLocked === "boolean" ? { widthLocked: value.widthLocked } : {},
      ...typeof value.widthShare === "string" && value.widthShare.length <= 24 && Number.isFinite(combinaWidthWeight(value.widthShare)) ? { widthShare: value.widthShare } : {},
      ...value.differentHeights === true ? { differentHeights: true } : {},
      ...Number.isFinite(value.defaultDepth_mm) && value.defaultDepth_mm > 0 && value.defaultDepth_mm <= 1e5 ? { defaultDepth_mm: round1(value.defaultDepth_mm) } : {},
      ...sanitizeCombinaTrim(value.trim) ? { trim: sanitizeCombinaTrim(value.trim) } : {},
      ...sanitizeFrontSettings(value.fronts) ? { fronts: sanitizeFrontSettings(value.fronts) } : {}
    };
  }
  function renameCombina(project, id, value) {
    const name2 = String(value ?? "").trim().slice(0, 80);
    if (!name2 || !id || !(project.modules || []).some((m) => m.combina?.id === id)) return false;
    let changed = false;
    for (const m of [...project.modules, ...project.combinaVoids || []]) {
      if (m.combina?.id === id && m.combina.name !== name2) {
        m.combina = { ...m.combina, name: name2 };
        changed = true;
      }
    }
    return changed;
  }
  function planModuleDeletion(project, ids = [], groupIds = []) {
    const requested = new Set(ids), groups2 = new Set(groupIds);
    const removed = (project.modules || []).filter((m) => requested.has(m.id) || groups2.has(m.combina?.id));
    const removedIds = new Set(removed.map((m) => m.id));
    const modules = (project.modules || []).filter((m) => !removedIds.has(m.id));
    const survivingGroups = new Set(modules.filter((m) => m.combina).map((m) => m.combina.id));
    const removedGroups = new Set(removed.filter((m) => m.combina && !survivingGroups.has(m.combina.id)).map((m) => m.combina.id));
    const openings = sanitizeCombinaVoids(removed.filter((m) => m.combina && survivingGroups.has(m.combina.id)).map((m) => {
      const corrected = correctPadModule(m), meta = sanitizeCombinaMeta(corrected.combina);
      return { ...corrected, height_mm: round1(corrected.height_mm + (meta?.base_mm || 0)), combina: { ...meta, baseMode: meta?.base_mm ? "body" : meta?.baseMode, base_mm: 0, extension_mm: void 0 } };
    }));
    const voids = sanitizeCombinaVoids([...(project.combinaVoids || []).filter((v) => !removedGroups.has(v.combina?.id)), ...openings]);
    const customDetails = (project.customDetails || []).filter((d) => !removedIds.has(d.moduleId));
    const deletedCustomIds = new Set((project.customDetails || []).filter((d) => removedIds.has(d.moduleId)).map((d) => d.id));
    const owners = [...project.modules || []].sort((a, b) => String(b.id).length - String(a.id).length);
    const isDeletedDetail = (id) => deletedCustomIds.has(id) || removedIds.has(owners.find((m) => id.startsWith(`auto:${m.id}:`))?.id);
    const detailOverrides = Object.fromEntries(Object.entries(project.detailOverrides || {}).filter(([id]) => !isDeletedDetail(id)));
    const excludedDetailIds = (project.excludedDetailIds || []).filter((id) => !isDeletedDetail(id));
    return { removed, removedGroups, openings, modules, voids, customDetails, detailOverrides, excludedDetailIds, removedCustomCount: (project.customDetails || []).length - customDetails.length };
  }
  function sanitizeCombinaVoids(value) {
    const seen = /* @__PURE__ */ new Set();
    return (Array.isArray(value) ? value : []).flatMap((raw) => {
      const v = correctPadModule(raw);
      const meta = sanitizeCombinaMeta(v?.combina);
      const dimensions = [v?.width_mm, v?.height_mm, v?.depth_mm].map(Number);
      if (!meta || dimensions.some((n) => !Number.isFinite(n) || n <= 0 || n > 1e5)) return [];
      const key = `${meta.id}:${meta.column}:${meta.row}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ id: `void:${key}`, empty: true, width_mm: round1(dimensions[0]), height_mm: round1(dimensions[1]), depth_mm: round1(dimensions[2]), combina: meta }];
    });
  }
  function splitDimension(total, count2) {
    const ticks = Math.round(Number(total) * 10);
    if (!Number.isFinite(ticks) || count2 < 1) return [];
    return Array.from({ length: count2 }, (_, i) => (Math.round(ticks * (i + 1) / count2) - Math.round(ticks * i / count2)) / 10);
  }
  function resizeDimension(values, total) {
    const sum = values.reduce((s, x) => s + Number(x), 0);
    if (!(sum > 0) || !Number.isFinite(total)) return splitDimension(total, values.length);
    let prev = 0, next = 0;
    return values.map((value) => {
      next += Number(value);
      const end = round1(next / sum * total);
      const result = round1(end - prev);
      prev = end;
      return result;
    });
  }
  function validateCombina(draft, thickness2 = 17) {
    const errors = [];
    const number3 = (value) => Number(value);
    const valid = (value) => value !== "" && Number.isFinite(number3(value)) && number3(value) > 0 && number3(value) <= 1e5;
    const width = number3(draft.width), height = combinaDraftHeight(draft), depth = number3(draft.depth);
    const min = 2 * Math.max(0, Number(thickness2) || 17);
    if (![draft.width, height, draft.depth].every(valid)) errors.push("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u0433\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u0438\u0437\u0434\u0435\u043B\u0438\u044F.");
    if (!Array.isArray(draft.columns) || !draft.columns.length || draft.columns.length > LIMIT) return ["\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043E\u0442 1 \u0434\u043E 24 \u043A\u043E\u043B\u043E\u043D\u043E\u043A."];
    if (Math.abs(draft.columns.reduce((s, col) => s + number3(col.width), 0) - width) > 0.05) errors.push("\u0421\u0443\u043C\u043C\u0430 \u0448\u0438\u0440\u0438\u043D \u043A\u043E\u043B\u043E\u043D\u043E\u043A \u0434\u043E\u043B\u0436\u043D\u0430 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0442\u044C \u0441 \u043E\u0431\u0449\u0435\u0439 \u0448\u0438\u0440\u0438\u043D\u043E\u0439. \u0421\u043D\u0438\u043C\u0438\u0442\u0435 \u0444\u0438\u043A\u0441\u0430\u0446\u0438\u044E \u043E\u0434\u043D\u043E\u0439 \u0438\u0437 \u043A\u043E\u043B\u043E\u043D\u043E\u043A \u0438\u043B\u0438 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \u0448\u0438\u0440\u0438\u043D\u0443.");
    if (draft.columns.some((c) => c.widthLocked) && draft.columns.some((c) => !c.widthLocked && number3(c.width) <= 0)) errors.push("\u0424\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u043A\u043E\u043B\u043E\u043D\u043A\u0438 \u0437\u0430\u043D\u044F\u043B\u0438 \u0432\u0441\u0451 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E\u0435 \u043C\u0435\u0441\u0442\u043E. \u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u0438\u0445 \u0448\u0438\u0440\u0438\u043D\u0443.");
    for (const [i, col] of draft.columns.entries()) {
      if (!col.widthLocked && !Number.isFinite(combinaWidthWeight(col.widthShare))) errors.push(`\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${i + 1}: \u0432\u0432\u0435\u0434\u0438\u0442\u0435 \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u0443\u044E \u0434\u043E\u043B\u044E, \u043D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 1/4.`);
      if (!valid(col.width) || col.rows?.some((_, j) => !col.emptyRows?.[j]) && number3(col.width) <= min) errors.push(`\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${i + 1}: \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u0430\u044F \u0448\u0438\u0440\u0438\u043D\u0430 \u0434\u043B\u044F \u0434\u0432\u0443\u0445 \u0431\u043E\u043A\u043E\u0432\u0438\u043D.`);
      if (!Array.isArray(col.rows) || !col.rows.length || col.rows.length > LIMIT) {
        errors.push(`\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${i + 1}: \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0448\u043A\u0430\u0444\u044B.`);
        continue;
      }
      if (!draft.differentHeights && Math.abs(col.rows.reduce((s, row) => s + number3(row), 0) - height) > 0.05) errors.push(`\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${i + 1}: \u0441\u0443\u043C\u043C\u0430 \u0432\u044B\u0441\u043E\u0442 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C ${height} \u043C\u043C.`);
      const bottom = draft.bottomUp ? 0 : col.rows.length - 1;
      if (col.rows.some((_, j) => !col.emptyRows?.[j] && !valid(combinaRowDepth(draft, col, j)))) errors.push(`\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${i + 1}: \u0433\u043B\u0443\u0431\u0438\u043D\u0430 \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u0448\u043A\u0430\u0444\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0443\u043B\u044F.`);
      if (col.rows.some((row, j) => !valid(row) || number3(row) <= (col.emptyRows?.[j] ? 0 : min) + (j === bottom && draft.heightModel !== "body" ? COMBINA_BASE_HEIGHTS[combinaColumnBase(draft, col)] : 0))) errors.push(`\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${i + 1}: \u043A\u0430\u0436\u0434\u044B\u0439 \u0448\u043A\u0430\u0444 \u0434\u043E\u043B\u0436\u0435\u043D \u0432\u043C\u0435\u0449\u0430\u0442\u044C \u0434\u043D\u043E \u0438 \u043A\u0440\u044B\u0448\u043A\u0443.`);
    }
    if (!draft.columns.some((col) => col.rows?.some((_, j) => !col.emptyRows?.[j]))) errors.push("\u0412 \u043A\u043E\u043C\u0431\u0438\u043D\u0435 \u0434\u043E\u043B\u0436\u0435\u043D \u043E\u0441\u0442\u0430\u0432\u0430\u0442\u044C\u0441\u044F \u0445\u043E\u0442\u044F \u0431\u044B \u043E\u0434\u0438\u043D \u0448\u043A\u0430\u0444.");
    if (draft.columns.reduce((s, col) => s + (col.rows?.length || 0), 0) > 100) errors.push("\u0412 \u043F\u0440\u043E\u0442\u043E\u0442\u0438\u043F\u0435 \u043D\u0435 \u0431\u043E\u043B\u0435\u0435 100 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432 \u0432 \u043E\u0434\u043D\u043E\u043C \u0438\u0437\u0434\u0435\u043B\u0438\u0438.");
    const trimSizes = draft.trim?.enabled ? [
      ...draft.trim.left && draft.trim.right ? [] : [draft.trim.side_mm],
      ...draft.trim.top === false ? [] : [draft.trim.top_mm],
      ...[draft.trim.left, draft.trim.right].flatMap((side) => [side?.size_mm, side?.thickness_mm].filter((v) => v !== void 0))
    ] : [];
    if (!trimSizes.every((v) => valid(v) && Number(v) <= 300)) errors.push("\u0420\u0430\u0437\u043C\u0435\u0440\u044B \u0437\u0430\u043A\u0440\u044B\u0432\u043D\u044B\u0445 \u043F\u043B\u0430\u043D\u043E\u043A \u0434\u043E\u043B\u0436\u043D\u044B \u0431\u044B\u0442\u044C \u043E\u0442 0,1 \u0434\u043E 300 \u043C\u043C.");
    if (Number.isFinite(depth) && depth <= 0) errors.push("\u0413\u043B\u0443\u0431\u0438\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0443\u043B\u044F.");
    return errors;
  }
  function collectCombinas(modules, voids = []) {
    const groups2 = /* @__PURE__ */ new Map();
    const physical = /* @__PURE__ */ new Set();
    for (const raw of modules || []) {
      const module = correctPadModule(raw);
      const meta = sanitizeCombinaMeta(module.combina);
      if (!meta) continue;
      const key = `${meta.id}:${meta.column}:${meta.row}`;
      physical.add(key);
      if (!groups2.has(meta.id)) groups2.set(meta.id, { id: meta.id, name: meta.name, modules: [], voids: [] });
      groups2.get(meta.id).modules.push(module);
    }
    for (const v of sanitizeCombinaVoids(voids)) {
      const meta = v.combina, key = `${meta.id}:${meta.column}:${meta.row}`;
      if (!groups2.has(meta.id) || physical.has(key)) continue;
      groups2.get(meta.id).voids.push(v);
    }
    return [...groups2.values()].map((group) => {
      const map = /* @__PURE__ */ new Map();
      for (const module of [...group.modules, ...group.voids]) {
        const { column } = module.combina;
        if (!map.has(column)) map.set(column, []);
        map.get(column).push(module);
      }
      let x = 0;
      const columns = [...map.entries()].sort(([a], [b]) => a - b).map(([, modules2]) => {
        const sorted = [...modules2].sort((a, b) => a.combina.row - b.combina.row);
        const width = Math.max(...sorted.map((m) => m.width_mm));
        let y = 0;
        const cells = sorted.map((module, row) => {
          const base_mm = Number(sanitizeCombinaMeta(module.combina)?.base_mm) || 0;
          const height2 = round1(module.height_mm + base_mm);
          const cell = { module, x, y, width: module.width_mm, height: height2, ...base_mm ? { bodyHeight: module.height_mm, base_mm } : {} };
          y = round1(y + height2);
          return cell;
        });
        const col = { x, width, height: y, cells, baseMode: sanitizeCombinaMeta(sorted.at(-1)?.combina)?.baseMode || "legacy", ...typeof sorted[0]?.combina?.widthLocked === "boolean" ? { widthLocked: sorted[0].combina.widthLocked } : {}, ...typeof sorted[0]?.combina?.widthShare === "string" ? { widthShare: sorted[0].combina.widthShare } : {} };
        x = round1(x + width);
        return col;
      });
      const height = Math.max(...columns.map((c) => c.height));
      for (const col of columns) for (const cell of col.cells) cell.y = round1(cell.y + height - col.height);
      const meta = group.modules[0].combina;
      const depth = Math.max(...group.modules.map((m) => m.depth_mm));
      return {
        ...group,
        columns,
        width: x,
        height,
        depth,
        defaultDepth: meta.defaultDepth_mm ?? depth,
        baseMode: columns[0].baseMode,
        ...meta.dimensionMode ? { dimensionMode: meta.dimensionMode } : {},
        differentHeights: meta.differentHeights === true || columns.some((c) => c.height !== height),
        ...sanitizeCombinaTrim(meta.trim) ? { trim: sanitizeCombinaTrim(meta.trim) } : {},
        ...sanitizeFrontSettings(meta.fronts) ? { fronts: sanitizeFrontSettings(meta.fronts) } : {}
      };
    });
  }
  function draftFromCombina(group, { bottomUp = false } = {}) {
    if (!group) {
      const draft2 = {
        name: "\u041A\u043E\u043C\u0431\u0438\u043D\u0430",
        width: 1600,
        height: 2800,
        depth: 580,
        columns: [{ width: 400, rows: [1400, 1400] }, { width: 800, rows: [1e3, 1800] }, { width: 400, rows: [1500, 1300] }]
      };
      if (bottomUp) {
        draft2.bottomUp = true;
        draft2.heightModel = "body";
        draft2.baseMode = "legs";
        draft2.dimensionMode = "cabinet";
        draft2.differentHeights = false;
        draft2.columns.forEach((c, i) => {
          c.rows.reverse();
          c.widthLocked = false;
          c.widthShare = i === 1 ? "1/2" : "1/4";
        });
      }
      return draft2;
    }
    const draft = {
      name: group.name,
      width: group.width,
      height: group.height,
      depth: group.defaultDepth ?? group.depth,
      columns: group.columns.map((col) => {
        const cells = bottomUp ? [...col.cells].reverse() : col.cells;
        const defaultDepth = group.defaultDepth ?? group.depth;
        const rowDepths = cells.map((c) => !c.module.empty && c.module.depth_mm !== defaultDepth ? c.module.depth_mm : null);
        return { width: col.width, ...typeof col.widthLocked === "boolean" ? { widthLocked: col.widthLocked } : {}, ...typeof col.widthShare === "string" ? { widthShare: col.widthShare } : {}, ...rowDepths.some((v) => v !== null) ? { rowDepths } : {}, rows: cells.map((c) => bottomUp ? round1(c.module.height_mm - (c.module.combina?.extension_mm || 0)) : c.height), ...cells.some((c) => c.module.empty) ? { emptyRows: cells.map((c) => c.module.empty === true) } : {}, ...bottomUp ? { baseMode: col.baseMode, rowIds: cells.map((c) => c.module.empty ? null : c.module.id), rowOptions: cells.map((c) => c.module.empty ? {} : combinaRowOptions(c.module)) } : {} };
      })
    };
    if (bottomUp) {
      draft.dimensionMode = group.dimensionMode || "cabinet";
      const equal = splitDimension(group.width, draft.columns.length);
      const wasEqual = draft.columns.every((c, i) => Math.abs(c.width - equal[i]) < 0.05);
      const gcd = (a, b) => b ? gcd(b, a % b) : a;
      draft.columns.forEach((c) => {
        if (c.widthLocked === void 0) {
          c.widthLocked = false;
          if (!wasEqual && c.widthShare === void 0) {
            const n = Math.round(c.width * 10), d = Math.round(group.width * 10), g = gcd(n, d) || 1;
            c.widthShare = `${n / g}/${d / g}`;
          }
        }
      });
      draft.bottomUp = true;
      draft.heightModel = "body";
      draft.baseMode = group.baseMode || "legacy";
      draft.height = Math.max(...draft.columns.map(combinaColumnHeight));
      draft.differentHeights = group.modules[0]?.combina?.differentHeights === true || draft.columns.some((c) => combinaColumnHeight(c) !== draft.height);
      if (group.trim) draft.trim = structuredClone(group.trim);
    }
    if (group.fronts) draft.fronts = structuredClone(group.fronts);
    return draft;
  }
  function modulesFromCombina(draft, { id, previous = [], makeModule, thickness: thickness2 }) {
    const errors = validateCombina(draft, thickness2);
    if (errors.length) throw new Error(errors.join("\n"));
    const old = new Map(previous.map((m) => [`${m.combina.column}:${m.combina.row}`, m]));
    const modules = [], voids = [];
    for (const [column, col] of draft.columns.entries()) {
      for (const [row, height] of col.rows.entries()) {
        const key = `${column}:${row}`;
        const storedRow = draft.bottomUp ? col.rows.length - 1 - row : row;
        const isBottom = draft.bottomUp ? row === 0 : row === col.rows.length - 1;
        const oldKey = col.rowIds ? [...old].find(([, m]) => m.id === col.rowIds[row])?.[0] : key;
        const former = old.get(oldKey);
        const width = round1(Number(col.width)), slotHeight = round1(Number(height)), depth = round1(col.emptyRows?.[row] ? Number(draft.depth) : combinaRowDepth(draft, col, row));
        const selectedBaseMode = combinaColumnBase(draft, col);
        const baseMode = selectedBaseMode === "pads" && draft.heightModel !== "body" ? "pads7" : selectedBaseMode;
        const base_mm = isBottom ? COMBINA_BASE_HEIGHTS[baseMode] : 0;
        const extension_mm = isBottom ? combinaBodyExtension(draft, col) : 0;
        const h = round1(draft.heightModel === "body" ? slotHeight + extension_mm : slotHeight - base_mm);
        const meta = {
          id,
          name: String(draft.name || "\u041A\u043E\u043C\u0431\u0438\u043D\u0430").slice(0, 80),
          column,
          row: storedRow,
          ...draft.dimensionMode ? { dimensionMode: draft.dimensionMode } : {},
          ...typeof col.widthLocked === "boolean" ? { widthLocked: col.widthLocked } : {},
          ...typeof col.widthShare === "string" && col.widthShare.trim() ? { widthShare: col.widthShare.trim() } : {},
          defaultDepth_mm: round1(Number(draft.depth)),
          ...baseMode !== "legacy" ? { baseMode, base_mm } : {},
          ...extension_mm ? { extension_mm } : {},
          ...draft.differentHeights ? { differentHeights: true } : {},
          ...sanitizeCombinaTrim(draft.trim) ? { trim: sanitizeCombinaTrim(draft.trim) } : {},
          ...sanitizeFrontSettings(draft.fronts) ? { fronts: sanitizeFrontSettings(draft.fronts) } : {}
        };
        if (col.emptyRows?.[row]) {
          voids.push({ id: `void:${id}:${column}:${storedRow}`, empty: true, width_mm: width, height_mm: h, depth_mm: depth, combina: meta });
          continue;
        }
        const module = former ? structuredClone(former) : makeModule(modules, column, row);
        Object.assign(module, {
          width_mm: width,
          height_mm: h,
          depth_mm: depth,
          qty: 1,
          ...draft.bottomUp ? { bottomModule: base_mm === 100 || baseMode === "legacy" && !!former?.bottomModule, openBottomRearRail: extension_mm === BASE_SIDE_EXTENSION_MM } : {},
          combina: meta
        });
        if (col.rowOptions?.[row]) {
          const options = col.rowOptions[row];
          for (const key2 of ["backPanelEnabled", "bottomPanelEnabled", "rearRailCount"]) delete module[key2];
          if (typeof options.backPanelEnabled === "boolean") module.backPanelEnabled = options.backPanelEnabled;
          if (options.bottomPanelEnabled === false) module.bottomPanelEnabled = false;
          if ([0, 1, 2].includes(options.rearRailCount)) module.rearRailCount = options.rearRailCount;
        }
        if (former && former.height_mm !== h && Math.abs(moduleInteriorHeight(former, thickness2 ?? 17) - moduleInteriorHeight(module, thickness2 ?? 17)) > 0.05) {
          module.shelfGaps_mm = [];
          module.shelfGapLocks = [];
        }
        modules.push(module);
        old.delete(oldKey);
      }
    }
    return { modules, voids, removed: [...old.values()] };
  }

  // src/domain/visual-create.js
  var VISUAL_CREATE_PRESETS = Object.freeze([
    { id: "one", label: "\u041E\u0434\u0438\u043D \u0448\u043A\u0430\u0444", shares: ["1"], rows: [[1]] },
    { id: "two", label: "2 \u043A\u043E\u043B\u043E\u043D\u043A\u0438", shares: ["1/2", "1/2"], rows: [[1], [1]] },
    {
      id: "three",
      label: "3 \u043A\u043E\u043B\u043E\u043D\u043A\u0438",
      shares: ["1/4", "1/2", "1/4"],
      rows: [[1400, 1400], [1800, 1e3], [1300, 1500]]
    },
    {
      id: "loft",
      label: "\u0421 \u0430\u043D\u0442\u0440\u0435\u0441\u043E\u043B\u044C\u044E",
      shares: ["1/4", "1/2", "1/4"],
      rows: [[3, 1], [3, 1], [3, 1]]
    },
    {
      id: "tv",
      label: "\u0422\u0412-\u0437\u043E\u043D\u0430",
      shares: ["1/4", "1/2", "1/4"],
      rows: [[1], [1, 2, 1], [1]],
      openings: [[], [false, true, false], []]
    },
    { id: "custom", label: "\u0421\u0432\u043E\u044F \u0441\u0445\u0435\u043C\u0430", shares: ["1"], rows: [[1]] }
  ]);
  var VISUAL_CREATE_DEFAULTS = Object.freeze({
    name: "\u041D\u043E\u0432\u043E\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u0435",
    width: 1600,
    height: 2800,
    depth: 580,
    dimensionMode: "cabinet",
    preset: "three",
    baseMode: "legs",
    trimEnabled: false,
    trimSide: 30,
    trimTop: 30
  });
  var presetFor = (id) => VISUAL_CREATE_PRESETS.find((preset) => preset.id === id) || VISUAL_CREATE_PRESETS[2];
  var measure = (value) => Number.isFinite(Number(value)) && String(value).trim() !== "" ? round1(Number(value)) : 0;
  function buildVisualCreateDraft(options = {}) {
    const input2 = { ...VISUAL_CREATE_DEFAULTS, ...options };
    const preset = presetFor(input2.preset);
    const baseMode = ["legs", "pads", "body"].includes(input2.baseMode) ? input2.baseMode : "legs";
    const dimensionMode = input2.dimensionMode === "opening" ? "opening" : "cabinet";
    const shares = Array.isArray(input2.shares) && input2.shares.length === preset.shares.length ? input2.shares.map((s) => String(s ?? "").slice(0, 24)) : preset.shares;
    const draft = {
      name: String(input2.name ?? "").trim().slice(0, 80),
      depth: measure(input2.depth),
      width: 0,
      height: 0,
      columns: preset.rows.map((_, index) => ({
        width: 0,
        widthLocked: false,
        widthShare: shares[index],
        rows: [0],
        baseMode
      })),
      bottomUp: true,
      heightModel: "body",
      baseMode,
      dimensionMode,
      differentHeights: false
    };
    if (input2.trimEnabled) draft.trim = {
      enabled: true,
      side_mm: measure(input2.trimSide),
      top_mm: measure(input2.trimTop),
      mode: "straight"
    };
    const zeroEnvelope = combinaOuterDimensions({
      width: 0,
      height: combinaDraftOuterHeight(draft),
      depth: draft.depth,
      trim: sanitizeCombinaTrim(draft.trim)
    });
    const subtract = dimensionMode === "opening";
    draft.width = round1(measure(input2.width) - (subtract ? zeroEnvelope.width : 0));
    draft.height = round1(measure(input2.height) - (subtract ? zeroEnvelope.height : 0));
    draft.columns.forEach((column, index) => {
      column.rows = resizeDimension(preset.rows[index], draft.height);
      if (preset.openings?.[index]?.some(Boolean)) column.emptyRows = preset.openings[index].slice();
    });
    distributeCombinaWidths(draft);
    return draft;
  }
  function describeVisualCreate(options = {}, thickness2 = 17) {
    const draft = buildVisualCreateDraft(options);
    const errors = validateCombina(draft, thickness2);
    const input2 = { ...VISUAL_CREATE_DEFAULTS, ...options };
    if (["width", "height", "depth"].some((key) => measure(input2[key]) <= 0 || measure(input2[key]) > 1e5)) {
      if (!errors.includes("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0435 \u0433\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u0438\u0437\u0434\u0435\u043B\u0438\u044F.")) errors.unshift("\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u0438\u0437\u0434\u0435\u043B\u0438\u044F \u0434\u043E\u043B\u0436\u043D\u044B \u0431\u044B\u0442\u044C \u043E\u0442 0,1 \u0434\u043E 100000 \u043C\u043C.");
    }
    if (!draft.name) errors.unshift("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u044F.");
    const openingCount = draft.columns.reduce((sum, col) => sum + col.rows.filter((_, index) => col.emptyRows?.[index]).length, 0);
    const moduleCount = draft.columns.reduce((sum, col) => sum + col.rows.length, 0) - openingCount;
    const outer = combinaOuterDimensions({
      width: draft.width,
      height: combinaDraftOuterHeight(draft),
      depth: draft.depth,
      trim: draft.trim
    });
    return { draft, errors, outer, moduleCount, openingCount };
  }
  function visualPresetShares(id) {
    return presetFor(id).shares.slice();
  }
  function visualProportions(draft) {
    const weights = draft.columns.map((col) => combinaWidthWeight(col.widthShare) || 1);
    const total = weights.reduce((sum, value) => sum + value, 0);
    return weights.map((value) => value / total * 100);
  }

  // src/ui/features/visual-create.js
  function presetIcon(preset) {
    const outline = "stroke='currentColor' stroke-width='1.3' stroke-linejoin='round'";
    const weights = preset.shares.map((share) => share === "1/4" ? 1 : share === "1/2" ? 2 : 1);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const lines = [];
    let x = 12;
    preset.rows.forEach((rows, column) => {
      const width = 52 * weights[column] / total;
      const heightTotal = rows.reduce((sum, row) => sum + row, 0);
      let y = 51;
      rows.forEach((height, row) => {
        const h = 44 * height / heightTotal;
        y -= h;
        if (preset.openings?.[column]?.[row]) {
          lines.push(`<rect x="${x + 0.8}" y="${y + 0.8}" width="${width - 1.6}" height="${h - 1.6}" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="2 2"/>`);
          lines.push(`<text x="${x + width / 2}" y="${y + h / 2 + 2.7}" text-anchor="middle" font-size="7" fill="currentColor">TV</text>`);
        } else {
          lines.push(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${width - 1}" height="${h - 1}" ${outline} fill="var(--vc-board,#fffefa)"/>`);
        }
      });
      x += width;
    });
    if (preset.id === "custom") lines.push("<path d='M38 23v12M32 29h12' stroke='currentColor' stroke-width='2' stroke-linecap='round'/>");
    return `<svg viewBox="0 0 76 58" aria-hidden="true" focusable="false">${lines.join("")}</svg>`;
  }
  var field = (key, label, initial, max = 1e5) => `<label class="vc-field"><span data-vc-label="${key}">${label}</span><input name="${key}" type="number" inputmode="decimal" min="0.1" max="${max}" step="0.1" value="${escapeHtml(initial)}"/></label>`;
  var choice = (key, value, title, active) => `<button type="button" data-vc-choice="${key}" data-value="${value}" aria-pressed="${value === active}">${title}</button>`;
  function renderVisualCreateMarkup(options = VISUAL_CREATE_DEFAULTS) {
    return `<form class="visual-create-form" novalidate>
    <header class="visual-create-head">
      <div><h2 id="visual-create-title">\u041D\u043E\u0432\u043E\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u0435</h2><p>\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u0438 \u0431\u044B\u0441\u0442\u0440\u044B\u0439 \u0432\u044B\u0431\u043E\u0440 \u0441\u0445\u0435\u043C\u044B</p></div>
      <button class="vc-close" type="button" data-vc-close aria-label="\u0417\u0430\u043A\u0440\u044B\u0442\u044C">\xD7</button>
    </header>
    <div class="visual-create-body">
      <section class="vc-fields">
        <label class="vc-field"><span>\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435</span><input name="name" type="text" maxlength="80" value="${escapeHtml(options.name)}" autocomplete="off"/></label>
        <div class="vc-caption">\u041E\u0442 \u0447\u0435\u0433\u043E \u0441\u0447\u0438\u0442\u0430\u0435\u043C?</div>
        <div class="vc-toggle" role="group" aria-label="\u0422\u0438\u043F \u0433\u0430\u0431\u0430\u0440\u0438\u0442\u043E\u0432">
          ${choice("dimensionMode", "cabinet", "\u0413\u0430\u0431\u0430\u0440\u0438\u0442 \u0448\u043A\u0430\u0444\u0430", options.dimensionMode)}
          ${choice("dimensionMode", "opening", "\u0413\u0430\u0431\u0430\u0440\u0438\u0442 \u043F\u0440\u043E\u0451\u043C\u0430", options.dimensionMode)}
        </div>
        <div class="vc-dimensions">
          ${field("width", "\u0428\u0438\u0440\u0438\u043D\u0430, \u043C\u043C", options.width)}
          ${field("height", "\u0412\u044B\u0441\u043E\u0442\u0430, \u043C\u043C", options.height)}
          ${field("depth", "\u0413\u043B\u0443\u0431\u0438\u043D\u0430, \u043C\u043C", options.depth)}
        </div>
        <p class="vc-hint" data-vc-mode-note></p>
      </section>
      <section class="vc-presets">
        <h3>\u0411\u044B\u0441\u0442\u0440\u0430\u044F \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0430</h3>
        <div class="vc-preset-grid" role="group" aria-label="\u0421\u0445\u0435\u043C\u0430 \u0438\u0437\u0434\u0435\u043B\u0438\u044F">
          ${VISUAL_CREATE_PRESETS.map((preset) => `<button type="button" class="vc-preset" data-vc-choice="preset" data-value="${preset.id}" aria-pressed="${preset.id === options.preset}">${presetIcon(preset)}<span>${escapeHtml(preset.label)}</span></button>`).join("")}
        </div>
        <p class="vc-hint" data-vc-preset-note></p>
        <div class="vc-caption">\u041F\u0440\u043E\u043F\u043E\u0440\u0446\u0438\u0438 \u043A\u043E\u043B\u043E\u043D\u043E\u043A</div>
        <div class="vc-width-bar" data-vc-width-bar aria-hidden="true"></div>
        <div class="vc-shares" data-vc-shares></div>
        <p class="vc-hint">\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \u0434\u043E\u043B\u0438, \u0435\u0441\u043B\u0438 \u043A\u043E\u043B\u043E\u043D\u043A\u0438 \u0434\u043E\u043B\u0436\u043D\u044B \u0431\u044B\u0442\u044C \u0434\u0440\u0443\u0433\u043E\u0439 \u0448\u0438\u0440\u0438\u043D\u044B.</p>
      </section>
      <section class="vc-base-fields">
        <div class="vc-caption">\u041E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435</div>
        <div class="vc-toggle vc-base" role="group" aria-label="\u041E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u044F">
          ${choice("baseMode", "legs", "\u041D\u043E\u0436\u043A\u0438 100", options.baseMode)}
          ${choice("baseMode", "pads", "\u041F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A", options.baseMode)}
          ${choice("baseMode", "body", "\u041A\u043E\u0440\u043F\u0443\u0441", options.baseMode)}
        </div>
        <small class="vc-hint" data-vc-base-note></small>
        <details class="vc-advanced">
          <summary>\u0417\u0430\u043A\u0440\u044B\u0432\u043D\u044B\u0435 \u043F\u043B\u0430\u043D\u043A\u0438</summary>
          <label class="vc-check"><input name="trimEnabled" type="checkbox" ${options.trimEnabled ? "checked" : ""}/> \u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0437\u0430\u043A\u0440\u044B\u0432\u043D\u044B\u0435 \u043F\u043B\u0430\u043D\u043A\u0438</label>
          <div class="vc-dimensions vc-trim-fields" data-vc-trim-fields ${options.trimEnabled ? "" : "hidden"}>
            ${field("trimSide", "\u0411\u043E\u043A\u043E\u0432\u044B\u0435, \u043C\u043C", options.trimSide, 300)}
            ${field("trimTop", "\u0412\u0435\u0440\u0445\u043D\u044F\u044F, \u043C\u043C", options.trimTop, 300)}
          </div>
          <p class="vc-hint">\u0422\u043E\u043B\u044C\u043A\u043E \u0432\u0438\u0437\u0443\u0430\u043B\u044C\u043D\u044B\u0439 \u043A\u043E\u043D\u0442\u0443\u0440; \u043F\u043B\u0430\u043D\u043A\u0438 \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0430\u044E\u0442\u0441\u044F \u0432 \u0440\u0430\u0441\u043A\u0440\u043E\u0439.</p>
        </details>
      </section>
      <section class="vc-summary" aria-label="\u0418\u0442\u043E\u0433\u043E\u0432\u044B\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B">
        <div><span>\u0418\u0442\u043E\u0433\u043E\u0432\u044B\u0439 \u0440\u0430\u0437\u043C\u0435\u0440</span><strong data-vc-outer></strong><small data-vc-count></small></div>
        <div class="vc-body-dims" data-vc-body-dims></div>
      </section>
      <p class="vc-errors" data-vc-errors aria-live="polite" hidden></p>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-vc-close>\u041E\u0442\u043C\u0435\u043D\u0430</button><button type="submit" class="button button-primary" data-vc-submit>\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0438 \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440</button></footer>
  </form>`;
  }
  function openVisualCreate({ documentRef = document, thickness: thickness2 = 17, onCreate } = {}) {
    const current = documentRef.querySelector(".visual-create-dialog");
    if (current) return { dialog: current, close: () => current.close() };
    const options = { ...VISUAL_CREATE_DEFAULTS };
    let shares = visualPresetShares(options.preset), pending = false;
    const previousFocus = documentRef.activeElement;
    const dialog = documentRef.createElement("dialog");
    dialog.className = "visual-create-dialog";
    dialog.setAttribute("aria-labelledby", "visual-create-title");
    dialog.innerHTML = renderVisualCreateMarkup(options);
    documentRef.body.append(dialog);
    const form = dialog.querySelector("form"), submit = form.querySelector("[data-vc-submit]");
    const error = form.querySelector("[data-vc-errors]");
    function showErrors(messages) {
      error.textContent = messages.join(" ");
      error.hidden = !messages.length;
    }
    function renderShares() {
      form.querySelector("[data-vc-shares]").innerHTML = shares.map(
        (share, i) => `<label class="vc-field"><span>\u041A\u043E\u043B. ${i + 1}</span><input type="text" maxlength="24" value="${escapeHtml(share)}" data-vc-share="${i}" aria-label="\u0414\u043E\u043B\u044F \u043A\u043E\u043B\u043E\u043D\u043A\u0438 ${i + 1}" /></label>`
      ).join("");
    }
    function read() {
      for (const key of ["name", "width", "height", "depth", "trimSide", "trimTop"]) options[key] = form.elements.namedItem(key).value;
      options.trimEnabled = form.elements.namedItem("trimEnabled").checked;
      shares = Array.from(form.querySelectorAll("[data-vc-share]"), (input2) => input2.value);
      return describeVisualCreate({ ...options, shares }, thickness2);
    }
    function update() {
      const { draft, errors, outer, moduleCount, openingCount } = read();
      form.querySelectorAll("[data-vc-choice]").forEach((button2) => button2.setAttribute("aria-pressed", String(options[button2.dataset.vcChoice] === button2.dataset.value)));
      form.querySelector("[data-vc-mode-note]").textContent = options.dimensionMode === "opening" ? "\u0412\u043A\u043B\u044E\u0447\u0430\u0435\u0442 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435 \u0438 \u0437\u0430\u043A\u0440\u044B\u0432\u043D\u044B\u0435 \u043F\u043B\u0430\u043D\u043A\u0438: \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432 \u0431\u0443\u0434\u0443\u0442 \u043C\u0435\u043D\u044C\u0448\u0435." : "\u041E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435 \u0438 \u043F\u043B\u0430\u043D\u043A\u0438 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u044E\u0442\u0441\u044F \u043A \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u044B\u043C \u0433\u0430\u0431\u0430\u0440\u0438\u0442\u0430\u043C \u0448\u043A\u0430\u0444\u043E\u0432.";
      form.querySelector("[data-vc-base-note]").textContent = options.baseMode === "pads" ? "93 \u043C\u043C \u0443\u0434\u043B\u0438\u043D\u0435\u043D\u0438\u044F \u043A\u043E\u0440\u043F\u0443\u0441\u0430 + 7 \u043C\u043C \u043F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A; \u043D\u0438\u0436\u043D\u0438\u0439 \u0448\u043A\u0430\u0444 \u0431\u0435\u0437 \u0434\u043D\u0430." : options.baseMode === "legs" ? "\u041D\u043E\u0436\u043A\u0438 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u044E\u0442 100 \u043C\u043C \u043A \u0432\u044B\u0441\u043E\u0442\u0435 \u043A\u043E\u0440\u043F\u0443\u0441\u0430." : "\u0411\u0435\u0437 \u0434\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0439 \u0432\u044B\u0441\u043E\u0442\u044B \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u044F.";
      form.querySelector("[data-vc-trim-fields]").hidden = !options.trimEnabled;
      form.querySelector("[data-vc-preset-note]").textContent = options.preset === "custom" ? "\u041D\u0430\u0447\u043D\u0438\u0442\u0435 \u0441 \u043E\u0434\u043D\u043E\u0433\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u0430, \u0437\u0430\u0442\u0435\u043C \u0440\u0430\u0437\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u0435 \u043D\u0430 \u043A\u043E\u043B\u043E\u043D\u043A\u0438 \u0438 \u043F\u0440\u043E\u0451\u043C\u044B \u043D\u0430 \u0447\u0435\u0440\u0442\u0435\u0436\u0435." : "\u0428\u043A\u0430\u0444\u044B \u0437\u0434\u0435\u0441\u044C \u0441\u0430\u043C\u043E\u0441\u0442\u043E\u044F\u0442\u0435\u043B\u044C\u043D\u044B\u0435; \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0443 \u043C\u043E\u0436\u043D\u043E \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043D\u0430 \u0447\u0435\u0440\u0442\u0435\u0436\u0435.";
      const percents = visualProportions(draft);
      form.querySelector("[data-vc-width-bar]").innerHTML = draft.columns.map(
        (col, i) => `<span style="flex-basis:${percents[i]}%"><b>${col.width > 0 ? escapeHtml(col.width) : "\u2014"}</b><small>${escapeHtml(col.widthShare || "\u2014")}</small></span>`
      ).join("");
      const canCreate = !errors.length;
      form.querySelector("[data-vc-outer]").textContent = canCreate ? `${outer.width} \xD7 ${outer.height} \xD7 ${outer.depth} \u043C\u043C` : "\u2014";
      form.querySelector("[data-vc-body-dims]").textContent = canCreate ? `\u041A\u043E\u0440\u043F\u0443\u0441\u0430 \u0431\u0435\u0437 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u044F: ${draft.width} \xD7 ${draft.height} \u043C\u043C` : "";
      form.querySelector("[data-vc-count]").textContent = `\u041A\u043E\u043B\u043E\u043D\u043E\u043A: ${draft.columns.length} \xB7 \u041A\u043E\u0440\u043F\u0443\u0441\u043E\u0432: ${moduleCount}${openingCount ? ` \xB7 \u041F\u0440\u043E\u0451\u043C\u043E\u0432: ${openingCount}` : ""}`;
      submit.disabled = pending || !canCreate || typeof onCreate !== "function";
      showErrors(errors);
      return { draft, errors };
    }
    const close = () => {
      if (!pending) dialog.close();
    };
    form.querySelectorAll("[data-vc-close]").forEach((button2) => button2.addEventListener("click", close));
    dialog.addEventListener("cancel", (event) => {
      if (pending) event.preventDefault();
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    });
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    form.addEventListener("click", (event) => {
      const button2 = event.target.closest("[data-vc-choice]");
      if (!button2 || pending) return;
      const key = button2.dataset.vcChoice;
      if (key === "preset" && options.preset !== button2.dataset.value) {
        shares = visualPresetShares(button2.dataset.value);
        renderShares();
      }
      options[key] = button2.dataset.value;
      update();
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (pending) return;
      const { draft, errors } = update();
      if (errors.length || typeof onCreate !== "function") return;
      pending = true;
      submit.disabled = true;
      try {
        const created = await onCreate(draft);
        pending = false;
        if (created !== false) dialog.close();
        else {
          update();
          showErrors(["\u0418\u0437\u0434\u0435\u043B\u0438\u0435 \u043D\u0435 \u0441\u043E\u0437\u0434\u0430\u043D\u043E. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B."]);
        }
      } catch (exception) {
        pending = false;
        update();
        showErrors([exception?.message || "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0437\u0434\u0430\u0442\u044C \u0438\u0437\u0434\u0435\u043B\u0438\u0435."]);
      }
    });
    renderShares();
    update();
    dialog.showModal();
    return { dialog, close };
  }

  // src/renderers/adjustable-leg.js
  var ADJUSTABLE_LEG_PROFILE = Object.freeze([
    { part: "plate", from: 0.82, to: 1, diameter: 55, fill: "#85898d" },
    { part: "post", from: 0.32, to: 0.82, diameter: 31, fill: "#989ca0" },
    { part: "thread", from: 0.18, to: 0.32, diameter: 25, fill: "#7c8185" },
    { part: "heel", from: 0, to: 0.18, diameter: 48, fill: "#82878b" }
  ]);
  function renderAdjustableLegFront(cx, floor, height, maxDiameter) {
    const k = Math.min(1, maxDiameter / (55 * height / 100)) * height / 100;
    const shapes = ADJUSTABLE_LEG_PROFILE.map(({ part, from, to, diameter, fill }) => {
      const width = diameter * k, y = floor - to * height, h = (to - from) * height;
      const lines = part === "thread" ? [0.25, 0.5, 0.75].map((t) => `<path d="M${round1(cx - width * 0.43)} ${round1(y + h * t)}H${round1(cx + width * 0.43)}" stroke="#b6bbbe" stroke-width=".35"/>`).join("") : "";
      return `<rect data-leg-piece="${part}" x="${round1(cx - width / 2)}" y="${round1(y)}" width="${round1(width)}" height="${round1(h)}" fill="${fill}" stroke="#4c5155" stroke-width=".35"/>${lines}`;
    });
    return `<g data-part="leg" data-floor-y="${round1(floor)}" data-leg-height="${round1(height)}">${shapes.join("")}</g>`;
  }
  function renderAdjustableLegIso({ x, y, floor, height, maxDiameter, projectPoint }) {
    const k = Math.min(1, maxDiameter / (55 * height / 100)) * height / 100;
    const point = (r, angle, z) => projectPoint(x + r * Math.cos(angle), y + r * Math.sin(angle), z).map(round1).join(",");
    const n = 24, angle0 = Math.atan(0.45), angles = Array.from({ length: n + 1 }, (_, i) => angle0 - i * 2 * Math.PI / n);
    const ring = (r, z, anglesToUse = angles) => anglesToUse.map((theta) => point(r, theta, z));
    const parts = [...ADJUSTABLE_LEG_PROFILE].reverse().map(({ part, from, to, diameter, fill }) => {
      const r = diameter * k / 2, z0 = floor + from * height, z1 = floor + to * height;
      const front = angles.slice(0, n / 2 + 1);
      const side = [...ring(r, z0, front), ...ring(r, z1, [...front].reverse())].join(" ");
      const top = ring(r, z1).join(" ");
      const highlight = ring(r, z1, front).join(" ");
      const threads = part === "thread" ? [0.25, 0.5, 0.75].map((t) => `<polyline points="${ring(r + 0.25, z0 + (z1 - z0) * t, front).join(" ")}" fill="none" stroke="#585e62" stroke-width=".45" vector-effect="non-scaling-stroke"/>`).join("") : "";
      return `<g data-leg-piece="${part}"><polygon points="${side}" fill="${fill}" stroke="#4c5155" vector-effect="non-scaling-stroke"/><polygon points="${top}" fill="#aeb3b6" stroke="#4c5155" vector-effect="non-scaling-stroke"/><polyline points="${highlight}" fill="none" stroke="#b6bbbe" stroke-width=".5" vector-effect="non-scaling-stroke"/>${threads}</g>`;
    });
    return `<g data-part="leg" data-leg-height="${height}">${parts.join("")}</g>`;
  }

  // src/renderers/drilling-annotations.js
  function drillingAxes(drilling) {
    if (!drilling || !(drilling.height > 0)) return { shelves: [], guides: [], hangers: [] };
    const inside = (y) => Number.isFinite(y) && y >= 0 && y <= drilling.height;
    const shelves2 = (drilling.marksTop || []).filter(inside).map((y) => ({ y: round1(y), size: round1(y), invalid: (drilling.points || []).some((p) => p.kind !== "guide" && p.invalid && p.shelfIndex === (drilling.marksTop || []).indexOf(y)) }));
    const axes = /* @__PURE__ */ new Map();
    for (const point of drilling.points || []) {
      if (point.kind !== "guide" || !inside(point.y)) continue;
      const y = round1(point.y);
      axes.set(y, {
        y,
        size: round1(drilling.height - point.y),
        invalid: Boolean(axes.get(y)?.invalid || point.invalid)
      });
    }
    const hangers = (drilling.points || []).filter((p) => p.kind === "hanger" && inside(p.y)).map((p) => ({ y: round1(p.y), size: round1(p.y), invalid: p.invalid, hanger: true }));
    return { shelves: shelves2, hangers, guides: [...axes.values()].sort((a, b) => a.y - b.y) };
  }
  function renderDrillingAnnotations(drilling, box2, scale) {
    const { shelves: shelves2, guides, hangers } = drillingAxes(drilling);
    const upper = [...shelves2, ...hangers];
    if (!(box2.width > 0 && box2.height > 0 && scale > 0)) return "";
    const result = [];
    const opposingRows = upper.some((s) => guides.some((g) => Math.abs(s.y - g.y) * scale < 24));
    const lane = (items, kind) => {
      if (!items.length) return;
      const left = kind === "shelf";
      const labels = items.map((mark) => left ? `${mark.hanger ? "\u0428 " : ""}\u2193 ${mark.size}` : `\u041D ${mark.size} \u2191`);
      const longest = Math.max(...labels.map((label) => label.length));
      const laneW = box2.width * (opposingRows ? 0.48 : 0.86);
      const f2 = Math.min(14, laneW / (longest * 0.54 + 1.5), box2.height / (items.length * 1.24 + 1));
      const step = f2 * 1.24, margin = f2 * 0.64;
      if (!(f2 > 0)) return;
      const start = box2.y + margin, end = box2.y + box2.height - margin;
      const sorted = items.map((mark, i) => ({ ...mark, label: labels[i], target: box2.y + mark.y * scale })).sort((a, b) => a.y - b.y);
      const positions = [];
      for (const [i, mark] of sorted.entries()) positions.push(Math.max(start, Math.min(end, mark.target + (left ? f2 * 0.55 : 0)), i ? positions[i - 1] + step : start));
      for (let i = positions.length - 1; i >= 0; i--) positions[i] = Math.min(positions[i], i === positions.length - 1 ? end : positions[i + 1] - step);
      const edge = left ? box2.x : box2.x + box2.width;
      const dir = left ? 1 : -1;
      const x1 = edge + dir * f2 * 0.3, x2 = edge + dir * f2 * 0.9, tx = edge + dir * f2 * 1.05;
      sorted.forEach((mark, i) => {
        const color2 = mark.invalid ? "#a41e20" : "#182326";
        const y = round1(mark.target), ty = round1(positions[i]);
        result.push(`<g data-drill-kind="${mark.hanger ? "hanger" : kind}" data-drill-from="${left ? "top" : "bottom"}" data-drill-mm="${mark.size}" data-drill-axis-top="${mark.y}"><path d="M${round1(edge)} ${y}H${round1(x1)}L${round1(x2)} ${ty}" fill="none" stroke="${color2}" stroke-width=".8"/><circle cx="${round1(x1)}" cy="${y}" r="1.15" fill="${color2}"/><text x="${round1(tx)}" y="${ty}" text-anchor="${left ? "start" : "end"}" dominant-baseline="middle" font-size="${round1(f2)}" font-weight="700" fill="${color2}" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke fill">${mark.label}</text></g>`);
      });
    };
    lane(upper, "shelf");
    lane(guides, "guide");
    return result.join("");
  }

  // src/renderers/front-annotations.js
  function renderFrontAnnotations(g, projectPoint, { fontSize, scale = 1, overview = false, muted = false } = {}) {
    if (!g || !(g.w > 0 && g.h > 0)) return "";
    const { w, t, shelves: shelves2, shelfOpenings, facadePlan } = g;
    const point = (x, y) => projectPoint(x, y).map(round1);
    const line2 = (x, y) => point(x, y).join(" ");
    const lines = [];
    if (facadePlan && !facadePlan.error) {
      for (const [i, f2] of facadePlan.fronts.entries()) {
        const a = f2.left ?? facadePlan.left, width = f2.width ?? facadePlan.width, b = a + width;
        const end = f2.top + f2.height;
        lines.push(`<polygon data-facade-outline="${i + 1}" points="${[[a, f2.top], [b, f2.top], [b, end], [a, end]].map((p) => point(...p).join(",")).join(" ")}" fill="none" stroke="${muted ? "#c4c7c8" : "#436f68"}" stroke-width="1.25" stroke-dasharray="5 3" vector-effect="non-scaling-stroke" pointer-events="none"><title>\u0424\u0430\u0441\u0430\u0434 ${i + 1}: ${width} \xD7 ${f2.height} \u043C\u043C</title></polygon>`);
      }
    }
    if (shelves2?.length && shelfOpenings?.length) {
      const inside = Math.max(0, w - 2 * t);
      const x = t + inside * (muted ? 0.5 : 0.22);
      const F = fontSize ?? Math.min(Math.max(w, g.h) * 0.052, w * 0.105) * scale;
      const tick2 = Math.min(inside * 0.04, 12 / scale);
      for (const [i, [a, b]] of shelfOpenings.entries()) {
        const gap2 = round1(b - a);
        if (!(gap2 >= 0)) continue;
        const f2 = Math.max(F * 0.44, Math.min(F, gap2 * scale * 0.63 || F * 0.44));
        const [tx, ty] = point(x + (muted ? 0 : tick2 * 2), (a + b) / 2);
        lines.push(`<g data-shelf-gap="${gap2}" pointer-events="none"><title>\u041F\u0440\u043E\u0441\u0432\u0435\u0442 ${i + 1}: ${gap2} \u043C\u043C</title>${muted ? "" : `<path d="M${line2(x, a)}L${line2(x, b)} M${line2(x - tick2, a)}L${line2(x + tick2, a)} M${line2(x - tick2, b)}L${line2(x + tick2, b)}" stroke="${overview ? "#9a9da0" : "#526c68"}" stroke-width="${overview ? ".55" : ".8"}" vector-effect="non-scaling-stroke" fill="none"/>`}<text x="${tx}" y="${ty}" dominant-baseline="middle" text-anchor="${muted ? "middle" : "start"}" font-size="${round1(f2)}" font-weight="${overview ? 400 : 600}" fill="${muted ? "#a3a7aa" : overview ? "#777c80" : "#253b39"}" stroke="#fff" stroke-width="${round1(f2 * (overview ? 0.09 : 0.17))}" stroke-linejoin="round" paint-order="stroke fill">${gap2}</text></g>`);
      }
    }
    return lines.join("");
  }

  // src/renderers/combina-svg.js
  function combinaTrimGeometry(group) {
    if (!group?.trim?.enabled) return null;
    const width = Number(group.width), height = Number(group.height);
    const { left: leftSide, right: rightSide, top, stepped } = combinaTrimEdges(group.trim);
    const left = leftSide.width, right = rightSide.width, side = Math.max(left, right) || TRIM_SIDE_DEFAULTS.ear_mm;
    const columns = group.columns || [];
    const entries = [];
    const add = (kind, x, y, w, h, corners2 = []) => {
      if (w > 0 && h > 0) entries.push({ kind, x, y, w, h, corners: corners2 });
    };
    const level = (col) => stepped ? Math.max(0, height - (Number(col?.height) || height)) : 0;
    const first = level(columns[0]), last = level(columns.at(-1));
    add("left", -left, first - top, left, height - first + top, ["bl", "tl"]);
    add("right", width, last - top, right, height - last + top, ["br", "tr"]);
    if (!stepped || !columns.length) {
      add("top", 0, -top, width, top, []);
    } else {
      for (let i = 1; i < columns.length; i++) {
        const before = columns[i - 1], after = columns[i], a = level(before), b = level(after);
        if (a === b) continue;
        const w = Math.min(side, a < b ? after.width : before.width);
        const x = a < b ? after.x : after.x - w;
        add("riser", x, Math.min(a, b) - top, w, Math.abs(a - b), a < b ? ["tr"] : ["tl"]);
      }
      for (const [i, col] of columns.entries()) {
        const isFirst = i === 0, isLast = i === columns.length - 1;
        const corners2 = [
          ...!isFirst && level(columns[i - 1]) > level(col) ? ["tl"] : [],
          ...!isLast && level(columns[i + 1]) > level(col) ? ["tr"] : []
        ];
        add("top", col.x, level(col) - top, col.width, top, corners2);
      }
    }
    return { left, right, top, sides: { left: leftSide, right: rightSide }, width: round1(width + left + right), height: round1(height + top), entries };
  }
  function trimOutline(rect) {
    const { x, y, w, h, corners: corners2 } = rect, X = x + w, Y = y + h;
    const r = (c) => corners2.includes(c) ? Math.min(3, w / 2, h / 2) : 0;
    const tl = r("tl"), tr = r("tr"), br = r("br"), bl = r("bl");
    return `M${x + tl} ${y}H${X - tr}Q${X} ${y} ${X} ${y + tr}V${Y - br}Q${X} ${Y} ${X - br} ${Y}H${x + bl}Q${x} ${Y} ${x} ${Y - bl}V${y + tl}Q${x} ${y} ${x + tl} ${y}Z`;
  }
  function renderCombinaSvg(group, { thickness: thickness2 = 17, selectedId = "", compact = false, geometry, interactive = false, drillingSheet = false, visualEditor = null } = {}) {
    const W2 = Number(group.width), H2 = Number(group.height);
    if (!(W2 > 0 && H2 > 0)) return "";
    const trim = compact ? null : combinaTrimGeometry(group);
    const scale = Math.min(700 / (trim?.width || W2), 670 / (trim?.height || H2)), width = round1(W2 * scale), height = round1(H2 * scale);
    const pad = compact ? 4 : 26, bottom = compact ? 4 : trim ? 57 : 43;
    const sidePad = (trim?.left || 0) * scale, rightPad = (trim?.right || 0) * scale, topPad = (trim?.top || 0) * scale;
    const varied = group.columns.some((col) => Number.isFinite(col.height) && Math.abs(col.height - H2) > 0.05);
    const rect = (x, y, w, h, extra = "") => `<rect x="${round1(x)}" y="${round1(y)}" width="${round1(Math.max(0, w))}" height="${round1(Math.max(0, h))}" ${extra}/>`;
    const lines = [], drillLabels = [];
    const dimInk = drillingSheet ? "#a3a7aa" : "#263435", sizeInk = drillingSheet ? "#a3a7aa" : "#253236", dimLine = drillingSheet ? "#b8bbbd" : "#4a5050";
    for (const col of group.columns) for (const cell of col.cells) {
      const m = cell.module, x = cell.x * scale, y = cell.y * scale, w = cell.width * scale, slotH = cell.height * scale;
      const bodyHeight = cell.bodyHeight ?? m.height_mm ?? cell.height;
      const h = bodyHeight * scale;
      const base = Number(cell.base_mm ?? m.combina?.base_mm ?? 0);
      const support = () => {
        if (![100, 7, 3].includes(base)) return;
        const a = Math.min(hasOpenBottom(m) && base !== 100 ? thickness2 : 36, cell.width / 3) * scale, offset = Math.min(60, cell.width / 3) * scale;
        const xs = hasOpenBottom(m) && base !== 100 ? [thickness2 * scale / 2, w - thickness2 * scale / 2] : cell.width >= LEG_CENTER_MIN_WIDTH_MM ? [offset, w / 2, w - offset] : [offset, w - offset];
        for (const at of xs) {
          if (base === 100) lines.push(renderAdjustableLegFront(x + at, y + slotH, base * scale, Math.min(55, cell.width / 3) * scale));
          else lines.push(rect(
            x + at - a / 2,
            y + slotH - base * scale,
            a,
            base * scale,
            `data-part="foot" fill="#303536" stroke="#303536" stroke-width=".5"`
          ));
        }
      };
      if (m.empty) {
        if (m.id === selectedId) lines.push(rect(x, y, w, slotH, 'data-selected-opening="true" fill="#deebe6" stroke="#16806f" stroke-width="2" stroke-dasharray="4 2"'));
        support();
        if (!compact && w > 36 && slotH > 18) lines.push(`<text x="${round1(x + w / 2)}" y="${round1(y + slotH / 2)}" text-anchor="middle" font-size="11" fill="${drillingSheet ? "#a3a7aa" : "#798386"}">\u041F\u0440\u043E\u0451\u043C</text>`);
        if (drillingSheet && !compact && w > 36 && slotH > 32) lines.push(`<text data-opening-size="true" x="${round1(x + w / 2)}" y="${round1(y + slotH / 2 + 14)}" text-anchor="middle" font-size="${Math.min(12, w / 9)}" fill="${sizeInk}">${cell.width} \xD7 ${bodyHeight}</text>`);
        continue;
      }
      const active = m.id === selectedId, t = Math.max(1, Math.min(thickness2 * scale, w / 2, h / 2));
      const light = active ? "#deebe6" : "#fff";
      const board2 = 'fill="#d2d2d2" stroke="#3d4547" stroke-width=".7"';
      lines.push(`<g ${interactive ? `data-combina-module="${escapeHtml(m.id)}" tabindex="0" role="button" aria-label="\u041E\u0442\u043A\u0440\u044B\u0442\u044C ${escapeHtml(m.id)}"` : ""}>`);
      lines.push(rect(x, y, w, h, `fill="${light}" stroke="${!compact && !hasBottomPanel(m) ? "none" : "#333"}" stroke-width="1"`));
      support();
      if (!compact) {
        lines.push(rect(x, y, t, h, board2), rect(x + w - t, y, t, h, board2), rect(x + t, y, w - 2 * t, t, board2));
        if (rearRailCount(m) >= 1) lines.push(rect(x + t, y + h - REAR_BASE_RAIL_MM * scale, w - 2 * t, REAR_BASE_RAIL_MM * scale, 'data-part="rear-base-rail" fill="#e4e7e7" stroke="#687176" stroke-width=".7"'));
        else if (hasBottomPanel(m)) lines.push(rect(x + t, y + h - t, w - 2 * t, t, board2));
        if (rearRailCount(m) === 2) lines.push(rect(x + t, y + t, w - 2 * t, REAR_BASE_RAIL_MM * scale, 'data-part="rear-top-rail" fill="#e4e7e7" stroke="#687176" stroke-width=".7"'));
        let g;
        if (geometry) try {
          g = geometry(m);
        } catch {
        }
        for (const at of g?.shelves || []) lines.push(rect(x + t, y + at * scale - t, w - 2 * t, t, board2));
        const parts = partitionLayout(m, x + t, w - 2 * t, t, thickness2), sections = sectionLayout(m, thickness2), drawerSection = drawerSectionIndex(m);
        for (const at of parts.partitions) lines.push(rect(at, y + t, t, h - t - moduleLowerClearance(m, thickness2) * scale, board2));
        for (const section of sections) {
          const guides = drillingSheet && section.index === drawerSection ? (g?.drilling?.points || []).filter((p) => p.kind === "guide") : [];
          if (section.error || !(section.marks.length || guides.length)) continue;
          const left = parts.sections[section.index], partWidth = parts.widths[section.index];
          for (const mark of section.marks) lines.push(rect(left, y + (mark - 5) * scale - t, partWidth, t, 'data-part="section-shelf" fill="#d2d2d2" stroke="#3d4547" stroke-width=".7"'));
          if (drillingSheet) drillLabels.push(renderDrillingAnnotations({ height: bodyHeight, marksTop: section.marks, points: guides }, { x: left, y, width: partWidth, height: h }, scale));
        }
        for (const drawer of g?.drawers || []) {
          const bh = drawer.height * scale;
          lines.push(rect((drawerSection === null ? x + t : parts.sections[drawerSection]) + 1, y + drawer.bottom * scale - bh, (drawerSection === null ? w - 2 * t : parts.widths[drawerSection]) - 2, bh, 'fill="#e7e8e7" stroke="#465154" stroke-width=".8"'));
        }
        for (const p of g?.drilling?.points || []) if (p.kind === "hanger" && !p.invalid) lines.push(`<line data-part="hanger-rod" pointer-events="none" x1="${round1(x + t)}" y1="${round1(y + p.y * scale)}" x2="${round1(x + w - t)}" y2="${round1(y + p.y * scale)}" stroke="#626a6c" stroke-width="${Math.max(1.5, 20 * scale)}" stroke-linecap="round"/>`);
        if (drillingSheet) drillLabels.push(renderDrillingAnnotations(drawerSection === null ? g?.drilling : g?.drilling && { ...g.drilling, points: g.drilling.points.filter((p) => p.kind !== "guide") }, { x, y, width: w, height: h }, scale));
        if (visualEditor) {
          const selected = m.id === selectedId;
          if (selected && ["shelves", "facades"].includes(visualEditor.tab)) {
            for (const [index, opening] of (g?.shelfOpenings || []).entries()) {
              const a = opening[0] * scale, b = opening[1] * scale;
              if (b <= a) continue;
              const isOpen = visualEditor.openingIndex === index;
              lines.push(rect(x + t, y + a, w - 2 * t, b - a, `data-visual-opening="${index}" data-visual-module="${escapeHtml(m.id)}" tabindex="0" role="button" aria-label="\u0412\u044B\u0431\u0440\u0430\u0442\u044C \u043F\u0440\u043E\u0451\u043C ${index + 1} \u0432 ${escapeHtml(m.id)}" fill="${isOpen ? "#e9f5dc" : "transparent"}" fill-opacity="${isOpen ? ".22" : "1"}" stroke="${isOpen ? "#659342" : "none"}" stroke-dasharray="4 3"`));
            }
          }
          if (selected && visualEditor.tab === "shelves" && visualEditor.sectionIndex != null && sections[visualEditor.sectionIndex])
            lines.push(rect(parts.sections[visualEditor.sectionIndex], y + t, parts.widths[visualEditor.sectionIndex], h - t - moduleLowerClearance(m, thickness2) * scale, 'data-selected-section="true" pointer-events="none" fill="#e9f5dc" fill-opacity=".35" stroke="#659342" stroke-dasharray="4 3"'));
          for (const [index, at] of (g?.shelves || []).entries()) {
            const sy = round1(y + (at - thickness2 / 2) * scale);
            const isSelected = selected && visualEditor.shelfIndex === index && visualEditor.tab === "shelves";
            lines.push(`<g data-visual-shelf="${index}" data-visual-module="${escapeHtml(m.id)}" tabindex="0" role="button" aria-label="${escapeHtml(m.id)} \xB7 \u041F\u043E\u043B\u043A\u0430 ${index + 1}"><rect x="${round1(x + t)}" y="${round1(sy - 8)}" width="${round1(Math.max(0, w - 2 * t))}" height="16" fill="transparent" pointer-events="all"/><path d="M${round1(x + t)} ${sy}H${round1(x + w - t)}" stroke="${isSelected ? "#38694e" : "transparent"}" stroke-width="${isSelected ? 5 : 1}" vector-effect="non-scaling-stroke"/><path d="M${round1(x + t)} ${sy}H${round1(x + w - t)}" stroke="transparent" stroke-width="16" vector-effect="non-scaling-stroke" pointer-events="stroke"/></g>`);
          }
        }
        const annotations = renderFrontAnnotations(g, (px2, py) => [x + px2 * scale, y + py * scale], { scale, overview: true, muted: drillingSheet, fontSize: Math.min(10, Math.max(7, w * 0.075)) });
        lines.push(visualEditor ? `<g pointer-events="none">${annotations}</g>` : annotations);
        if (w > 33 && h > 19) lines.push(`<text x="${round1(x + w / 2)}" y="${round1(y + Math.min(h * 0.45, 15))}" text-anchor="middle" font-size="${w < 60 ? 8 : 10}" font-weight="600" fill="#253236" paint-order="stroke" stroke="#fff" stroke-width="3">${escapeHtml(m.id)}</text>`);
        if (w > 39 && h > 29) {
          const depth = m.depth_mm !== group.defaultDepth && group.defaultDepth != null ? ` \xD7 ${m.depth_mm}` : "";
          const label = `${cell.width} \xD7 ${bodyHeight}${depth}`;
          const font = Math.min(14, w / (label.length * 0.6 + 1), h * 0.3);
          lines.push(`<text data-cabinet-size="true" x="${round1(x + w / 2)}" y="${round1(y + Math.min(h * 0.82, 15 + font + 3))}" text-anchor="middle" font-size="${round1(font)}" font-weight="700" fill="${sizeInk}" paint-order="stroke" stroke="#fff" stroke-width="2">${label}</text>`);
        }
      }
      if (active) lines.push(rect(x + 1, y + 1, Math.max(0, w - 2), Math.max(0, h - 2), 'fill="none" stroke="#16806f" stroke-width="2.2"' + (visualEditor ? ' pointer-events="none"' : "")));
      lines.push("</g>");
    }
    if (trim) {
      lines.push(`<g data-combina-trim="true" pointer-events="none" transform="scale(${scale})" fill="#d9ddde" stroke="#4a5050" stroke-linejoin="round">`);
      for (const plank of trim.entries) lines.push(`<path data-trim="${plank.kind}" d="${trimOutline(plank)}" vector-effect="non-scaling-stroke" stroke-width=".8"/>`);
      lines.push("</g>");
    }
    if (!compact) {
      for (const [ci, col] of group.columns.entries()) {
        const x = col.x * scale, w = col.width * scale;
        if (varied && Number.isFinite(col.height)) {
          const top = (H2 - col.height) * scale;
          lines.push(`<text x="${round1(x + w / 2)}" y="${round1(top - 6 - topPad)}" data-column-height="${col.height}" text-anchor="middle" font-size="11" font-weight="700" fill="${dimInk}" paint-order="stroke" stroke="#fff" stroke-width="3">${col.height} \u043C\u043C</text>`);
        }
        lines.push(`<path d="M${x} ${height + 3}v17 M${x + w} ${height + 3}v17 M${x} ${height + 12}H${x + w}" fill="none" stroke="${dimLine}" stroke-width=".7"/>`);
        lines.push(`<text x="${x + w / 2}" y="${height + 10}" text-anchor="middle" font-size="${visualEditor ? 18 : 11}"${visualEditor ? ` data-visual-dim="column" data-visual-column="${ci}" tabindex="0" role="button" aria-label="\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0448\u0438\u0440\u0438\u043D\u0443 \u043A\u043E\u043B\u043E\u043D\u043A\u0438 ${ci + 1}"` : ""} font-weight="700" fill="${visualEditor ? "#38694e" : dimInk}" paint-order="stroke" stroke="#fff" stroke-width="3">${col.width}</text>`);
      }
      lines.push(`<path d="M0 ${height + 25}v12 M${width} ${height + 25}v12 M0 ${height + 31}H${width} M${-20 - sidePad} 0h16 M${-20 - sidePad} ${height}h16 M${-14 - sidePad} 0V${height}" fill="none" stroke="${dimLine}" stroke-width=".7"/><text x="${width / 2}" y="${height + 28}" text-anchor="middle" font-size="${visualEditor ? 20 : 12}"${visualEditor ? ' data-visual-dim="width" tabindex="0" role="button" aria-label="\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u043E\u0431\u0449\u0443\u044E \u0448\u0438\u0440\u0438\u043D\u0443"' : ""} font-weight="700" fill="${visualEditor ? "#38694e" : dimInk}" paint-order="stroke" stroke="#fff" stroke-width="3">${W2} \u043C\u043C</text><text transform="translate(${-17 - sidePad} ${height / 2}) rotate(-90)" text-anchor="middle" font-size="${visualEditor ? 20 : 12}"${visualEditor ? ' data-visual-dim="height" tabindex="0" role="button" aria-label="\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0432\u044B\u0441\u043E\u0442\u0443 \u043E\u0442 \u043F\u043E\u043B\u0430"' : ""} font-weight="700" fill="${visualEditor ? "#38694e" : dimInk}" paint-order="stroke" stroke="#fff" stroke-width="3">${H2} \u043C\u043C</text>`);
    }
    if (trim) lines.push(`<text x="${width / 2}" y="${height + 46}" text-anchor="middle" font-size="10" data-trim-dimensions="true" fill="${dimInk}">\u0421 \u043F\u043B\u0430\u043D\u043A\u0430\u043C\u0438: ${trim.width} \xD7 ${trim.height} \u043C\u043C</text>`);
    lines.push(...drillLabels);
    return `<svg class="${compact ? "combina-mini" : "combina-elevation"}" viewBox="${-pad - sidePad} ${-pad - topPad} ${width + 2 * pad + sidePad + rightPad} ${height + pad + bottom + topPad}" role="img" aria-label="${escapeHtml(group.name || "\u041A\u043E\u043C\u0431\u0438\u043D\u0430")} \xB7 ${W2} \xD7 ${H2} \u043C\u043C${trim ? ` \xB7 \u0441 \u043F\u043B\u0430\u043D\u043A\u0430\u043C\u0438 ${trim.width} \xD7 ${trim.height} \u043C\u043C` : ""}">${lines.join("")}</svg>`;
  }

  // src/renderers/module-appearance.js
  var palettes = [
    ["gray", "\u0421\u0435\u0440\u044B\u0439", "#b4b6b8", "#69717a", "#ced3d8", "#eff1f3"],
    ["graphite", "\u0413\u0440\u0430\u0444\u0438\u0442", "#646970", "#39404a", "#acb1bb", "#e2e5eb"],
    ["ivory", "\u0421\u043B\u043E\u043D\u043E\u0432\u0430\u044F \u043A\u043E\u0441\u0442\u044C", "#e3dac6", "#9b8058", "#e6dac5", "#faf4e9"]
  ];
  function moduleAppearance(value) {
    const style = value?.style === "matte" ? "matte" : "drawing";
    const palette2 = palettes.some(([key]) => key === value?.palette) ? value.palette : "gray";
    return { style, palette: palette2 };
  }
  var sequence = 0;
  function modulePaint(value) {
    const { style, palette: palette2 } = moduleAppearance(value);
    const matte = style === "matte";
    const [, , base, edge, side, top] = palettes.find(([name2]) => name2 === palette2);
    if (!matte) return {
      ink: "#242d34",
      edge,
      side,
      top,
      paper: "#fff",
      back: top,
      rear: side,
      defs: ""
    };
    const prefix = "cm-mat-" + ++sequence + "-";
    const defs = [];
    const tone = (amount) => {
      const target = amount > 0 ? 255 : 0;
      return "rgb(" + base.slice(1).match(/../g).map((hex) => {
        const n = parseInt(hex, 16);
        return Math.round(n + (target - n) * Math.abs(amount));
      }).join(",") + ")";
    };
    function gradient(name2, stops, x = 1, y = 0) {
      const id = prefix + name2;
      defs.push(`<linearGradient id="${id}" x2="${x}" y2="${y}">${stops.map(([at, v]) => `<stop offset="${at}" stop-color="${tone(v)}"/>`).join("")}</linearGradient>`);
      return "url(#" + id + ")";
    }
    const front = gradient("front", [[0, 0.35], [1, 0.08]], 0.7, 1);
    return {
      ink: "#242b31",
      outline: tone(-0.56),
      paper: front,
      edge: front,
      side: gradient("side", [[0, -0.14], [1, -0.29]]),
      inner: gradient("inner", [[0, -0.08], [0.84, -0.28], [1, -0.51]]),
      top: gradient("top", [[0, 0.34], [1, 0.12]], 0.5, 1),
      back: gradient("back", [[0, -0.57], [0.44, -0.26], [1, -0.16]], 0, 1),
      rear: gradient("rear", [[0, -0.42], [1, -0.1]], 0, 1),
      floor: gradient("floor", [[0, -0.49], [0.48, -0.06], [1, 0.21]], -0.08, 1),
      defs: "<defs>" + defs.join("") + "</defs>"
    };
  }

  // src/domain/drawer-guides.js
  function drawerFloorOffset(system, settings) {
    if (system?.startsWith("custom:") && Number.isFinite(settings?.floorOffsetMm)) return settings.floorOffsetMm;
    if (system === "grass") return 42.5;
    const rule = facadeAxisRule(system);
    return rule ? rule.next - 10 : 0;
  }
  function guideAxes(points) {
    return [...new Map(points.filter((p) => p.kind === "guide").map((p) => [p.guideIndex, round1(p.y)])).values()].sort((a, b) => a - b);
  }
  function drawerGuideSlots(module, project, settings) {
    const { points, marksTop, height, guidePatternError } = calculateShelfDrilling(module, project);
    if (guidePatternError) return { error: guidePatternError };
    const holes = points.filter((p) => p.kind === "guide");
    if (!holes.length) return { error: "\u0412 \u0440\u0430\u0437\u0434\u0435\u043B\u0435 \xAB\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430\xBB \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \u0438 \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u0438\u0445 \u0434\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u043C\u043E\u0434\u0443\u043B\u044F." };
    if (holes.some((p) => p.invalid)) return { error: "\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445 \u0432\u044B\u0445\u043E\u0434\u044F\u0442 \u0437\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0443. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443." };
    const axes = guideAxes(holes);
    const t = project.materialThickness_mm;
    const rule = facadeAxisRule(project.drawerSlideSystem, settings);
    const sectionMarks = sectionLayout(module, t)[drawerSectionIndex(module)]?.marks || [];
    const shelves2 = [...marksTop, ...sectionMarks].sort((a, b) => a - b).map((y) => round1(y - 5));
    let limit = MODULE_TYPE_RAIL_HEIGHTS_MM[module.type] || t;
    const slots = [];
    for (const y of axes) {
      const base = round1(y + drawerFloorOffset(project.drawerSlideSystem, settings));
      for (const shelf of shelves2) {
        if (shelf <= y) limit = Math.max(limit, shelf);
        else if (base > shelf - t) return { error: "\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0430\u044F \u043F\u0435\u0440\u0435\u0441\u0435\u043A\u0430\u0435\u0442\u0441\u044F \u0441 \u043F\u043E\u043B\u043A\u043E\u0439. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443." };
      }
      if (base <= limit || y < limit || base > height - t)
        return { error: "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0440\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u044F \u043C\u0435\u0436\u0434\u0443 \u043E\u0441\u044F\u043C\u0438, \u043F\u043E\u043B\u043A\u0430\u043C\u0438 \u0438 \u043A\u0440\u0430\u044F\u043C\u0438 \u043A\u043E\u0440\u043F\u0443\u0441\u0430." };
      const floorGap = (project.drawerSlideSystem === "grass" || Number.isFinite(settings?.floorOffsetMm)) && y === axes.at(-1) && !shelves2.some((s) => s > y) ? round1(height - t - base) : null;
      const pushClearanceLow = (project.drawerSlideSystem === "grass" || settings?.builtin === "grass") && floorGap != null && round1(height - t - y) < 58;
      slots.push({ floorGap, pushClearanceLow, axis: round1(height - y), available: round1(base - limit), estimated: !!rule });
      limit = base;
    }
    return { slots };
  }

  // src/domain/details.js
  function countModuleLegs(module) {
    if (!module?.bottomModule) return 0;
    const acrossFront = clampNumber(module.width_mm, 0) >= LEG_CENTER_MIN_WIDTH_MM ? 3 : 2;
    return acrossFront * 2 * positiveInteger(module.qty, 1);
  }
  function calculateDrawerParts(cabinetWidth, drawer, slideSystem = "dtc", customSettings = null) {
    if (drawer.type === DRAWER_TYPE_BLUM_TANDEM) {
      const height = Math.max(0, clampNumber(drawer.height_mm, 150));
      return {
        isBlumTandem: true,
        bottomWidth: round1(cabinetWidth - 63),
        bottomDepth: round1(drawer.depth_mm - 10),
        frontBackWidth: round1(cabinetWidth - 75),
        frontBackHeight: round1(height - 29),
        sideWidth: round1(drawer.depth_mm - 10),
        sideHeight: round1(height)
      };
    }
    const customRearHeight = drawer.rearHeight_mm ?? (drawer.type === DRAWER_TYPE_REAR_300 ? 300 : null);
    if (customSettings) {
      const value = (key, fallback) => Number.isFinite(Number(customSettings[key])) ? Number(customSettings[key]) : fallback;
      return {
        bottomWidth: round1(cabinetWidth - value("bottomWidthReductionMm", 52)),
        bottomDepth: round1(drawer.depth_mm - value("bottomDepthReductionMm", 29)),
        rearWidth: round1(cabinetWidth - value("rearWidthReductionMm", 73)),
        rearHeight: customRearHeight ?? (drawer.type === "high" ? value("highRearHeightMm", 148) : drawer.type === "medium" ? value("mediumRearHeightMm", 105) : value("lowRearHeightMm", 63))
      };
    }
    const system = drawerSlideBaseSystem(slideSystem);
    if (system === "grass") {
      return {
        bottomWidth: round1(cabinetWidth - 91),
        bottomDepth: round1(drawer.depth_mm - 19),
        rearWidth: round1(cabinetWidth - 91),
        rearHeight: customRearHeight ?? (drawer.type === "high" ? 185 : drawer.type === "medium" ? 116 : 84)
      };
    }
    return {
      bottomWidth: round1(cabinetWidth - 52),
      bottomDepth: round1(drawer.depth_mm - 29),
      rearWidth: round1(cabinetWidth - 73),
      rearHeight: customRearHeight ?? (drawer.type === "high" ? 148 : 63)
    };
  }
  function item(moduleId, partName, partGroup, width_mm, height_mm, qty, material, id = null, metadata = {}) {
    return {
      id: id || `auto:${moduleId}:${partName}`,
      source: "generated",
      moduleId,
      partName,
      partGroup,
      width_mm: round1(Math.max(0, width_mm)),
      height_mm: round1(Math.max(0, height_mm)),
      qty: positiveInteger(qty, 1),
      material,
      ...metadata
    };
  }
  function calculateBaseDetails(rawProject, options = {}) {
    const project = normalizeProject(rawProject);
    const material = `\u041B\u0414\u0421\u041F ${round1(project.materialThickness_mm)} \u043C\u043C`;
    const backMaterial = `\u0425\u0414\u0424 ${round1(project.backPanelThickness_mm)} \u043C\u043C`;
    const items = [];
    const warnings = [];
    project.modules.forEach((module, moduleIndex) => {
      const qty = positiveInteger(module.qty, 1);
      const innerWidth = Math.max(0, module.width_mm - project.materialThickness_mm * 2);
      const innerHeight = moduleInteriorHeight(module, project.materialThickness_mm);
      const workingDepth2 = Math.max(0, module.depth_mm - backDepthAllowance(project, module));
      const railModule = [MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(module.type);
      const cabinet = module.type === MODULE_TYPE_CABINET;
      const cheburashka = module.type === MODULE_TYPE_CHEBURASHKA;
      const horizontalWidth = cheburashka ? Math.max(0, module.width_mm - project.materialThickness_mm + module.cheburashkaEar_mm) : innerWidth;
      const leftHeight = cheburashka && module.cheburashkaDirection === "left" ? innerHeight : module.height_mm;
      const rightHeight = cheburashka && module.cheburashkaDirection !== "left" ? innerHeight : module.height_mm;
      items.push(item(module.id, "\u041B\u0435\u0432\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430", DETAIL_GROUP_VERTICAL, workingDepth2, leftHeight, qty, material));
      items.push(item(module.id, "\u041F\u0440\u0430\u0432\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430", DETAIL_GROUP_VERTICAL, workingDepth2, rightHeight, qty, material));
      if (hasBottomPanel(module)) items.push(item(module.id, "\u0414\u043D\u043E", DETAIL_GROUP_HORIZONTAL, horizontalWidth, workingDepth2, qty, material));
      const rearRails = rearRailCount(module);
      if (rearRails >= 1) items.push(item(module.id, "\u041F\u043B\u0430\u043D\u043A\u0430 \u043D\u0438\u0436\u043D\u044F\u044F \u0437\u0430\u0434\u043D\u044F\u044F", DETAIL_GROUP_HORIZONTAL, innerWidth, REAR_BASE_RAIL_MM, qty, material));
      if (rearRails === 2) items.push(item(module.id, "\u041F\u043B\u0430\u043D\u043A\u0430 \u0432\u0435\u0440\u0445\u043D\u044F\u044F \u0437\u0430\u0434\u043D\u044F\u044F", DETAIL_GROUP_HORIZONTAL, innerWidth, REAR_BASE_RAIL_MM, qty, material));
      if (rearRails && (module.height_mm < rearRails * REAR_BASE_RAIL_MM + project.materialThickness_mm || workingDepth2 < project.materialThickness_mm)) {
        warnings.push(`${module.id}: \u0437\u0430\u0434\u043D\u0438\u0435 \u043F\u043B\u0430\u043D\u043A\u0438 100 \u043C\u043C \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u044E\u0442\u0441\u044F \u0432 \u043A\u043E\u0440\u043F\u0443\u0441. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u0443 \u0438 \u0433\u043B\u0443\u0431\u0438\u043D\u0443.`);
      }
      if (!railModule) items.push(item(module.id, "\u041A\u0440\u044B\u0448\u0430", DETAIL_GROUP_HORIZONTAL, horizontalWidth, workingDepth2, qty, material));
      if (railModule) {
        const railQty = module.type === MODULE_TYPE_SINK ? 2 : 3;
        items.push(item(
          module.id,
          "\u041F\u043B\u0430\u043D\u043A\u0430 \u0432\u0435\u0440\u0445\u043D\u044F\u044F",
          DETAIL_GROUP_HORIZONTAL,
          horizontalWidth,
          MODULE_TYPE_RAIL_HEIGHTS_MM[module.type],
          qty * railQty,
          material
        ));
      }
      if (moduleSupportsShelves(module) && module.shelves_count > 0) {
        items.push(item(module.id, "\u041F\u043E\u043B\u043A\u0430", DETAIL_GROUP_HORIZONTAL, innerWidth, Math.max(0, workingDepth2 - 5), module.shelves_count * qty, material));
      }
      const sectionShelves = countSectionShelves(module);
      if (sectionShelves) {
        const byWidth = /* @__PURE__ */ new Map();
        for (const { width, marks } of sectionLayout(module, project.materialThickness_mm)) {
          if (marks.length) byWidth.set(width, (byWidth.get(width) || 0) + marks.length);
        }
        const customWidths = copySectionWidths(module).length > 0;
        byWidth.forEach((count2, width) => items.push(item(
          module.id,
          "\u041F\u043E\u043B\u043A\u0430",
          DETAIL_GROUP_HORIZONTAL,
          width,
          Math.max(0, workingDepth2 - 5),
          count2 * qty,
          material,
          `auto:${module.id}:\u041F\u043E\u043B\u043A\u0430:sections${customWidths ? `:${width}` : ""}`
        )));
      }
      if (cabinet && module.partitions_count > 0) {
        if (hasSectionDrilling(module) && module.partitions_count > 1) {
          for (let index = 1; index <= module.partitions_count; index += 1) {
            items.push(item(module.id, `\u0412\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u044F\u044F \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0430 ${index}`, DETAIL_GROUP_VERTICAL, workingDepth2, innerHeight, qty, material, null, { partitionIndex: index }));
          }
        } else {
          items.push(item(module.id, "\u0412\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u044F\u044F \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0430", DETAIL_GROUP_VERTICAL, workingDepth2, innerHeight, module.partitions_count * qty, material, null, hasSectionDrilling(module) ? { partitionIndex: 1 } : {}));
        }
      }
      if (moduleSupportsDrawers(module)) {
        module.drawers.forEach((rawDrawer, drawerIndex) => {
          const drawer = normalizeDrawer(rawDrawer, drawerIndex, project.drawerSlideSystem);
          const calculated = calculateDrawerParts(drawerSpace(module, project.materialThickness_mm).width, drawer, project.drawerSlideSystem, options.drawerSlideSettings);
          const drawerQty = drawer.qty * qty;
          if (calculated.isBlumTandem) {
            items.push(item(module.id, `\u0414\u043D\u043E \u044F\u0449\u0438\u043A\u0430 ${drawerIndex + 1}`, DETAIL_GROUP_DRAWER, calculated.bottomWidth, calculated.bottomDepth, drawerQty, material, `auto:${module.id}:drawer:${drawer.id}:bottom`));
            items.push(item(module.id, `\u041F\u0435\u0440\u0435\u0434 \u0438 \u0437\u0430\u0434\u043D\u0438\u043A \u044F\u0449\u0438\u043A\u0430 ${drawerIndex + 1}`, DETAIL_GROUP_DRAWER, calculated.frontBackWidth, calculated.frontBackHeight, drawerQty * 2, material, `auto:${module.id}:drawer:${drawer.id}:front-back`));
            items.push(item(module.id, `\u0411\u043E\u043A\u043E\u0432\u0438\u043D\u0430 \u044F\u0449\u0438\u043A\u0430 ${drawerIndex + 1}`, DETAIL_GROUP_DRAWER, calculated.sideWidth, calculated.sideHeight, drawerQty * 2, material, `auto:${module.id}:drawer:${drawer.id}:side`, { blumTandemSide: true }));
            return;
          }
          const rearPartName = drawer.type === DRAWER_TYPE_REAR_300 ? `\u0421\u043F\u0438\u043D\u043A\u0430 \u044F\u0449\u0438\u043A\u0430 ${drawerIndex + 1}` : `\u0417\u0430\u0434\u043D\u044F\u044F \u0434\u0435\u0442\u0430\u043B\u044C \u044F\u0449\u0438\u043A\u0430 ${drawerIndex + 1}`;
          items.push(item(module.id, `\u0414\u043D\u043E \u044F\u0449\u0438\u043A\u0430 ${drawerIndex + 1}`, DETAIL_GROUP_DRAWER, calculated.bottomWidth, calculated.bottomDepth, drawerQty, material, `auto:${module.id}:drawer:${drawer.id}:bottom`));
          items.push(item(module.id, rearPartName, DETAIL_GROUP_DRAWER, calculated.rearWidth, calculated.rearHeight, drawerQty, material, `auto:${module.id}:drawer:${drawer.id}:rear`));
        });
      }
      if (moduleHasBack(project, module)) {
        items.push(item(module.id, "\u0417\u0430\u0434\u043D\u044F\u044F \u0441\u0442\u0435\u043D\u043A\u0430", DETAIL_GROUP_OTHER, module.width_mm - project.backPanelInset_mm, module.height_mm - project.backPanelInset_mm, qty, backMaterial, null, { moduleIndex }));
        warnings.push(`${module.id}: \u0433\u043B\u0443\u0431\u0438\u043D\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0443\u043C\u0435\u043D\u044C\u0448\u0435\u043D\u0430 \u043D\u0430 ${backDepthAllowance(project, module)} \u043C\u043C \u0438\u0437-\u0437\u0430 \u0437\u0430\u0434\u043D\u0435\u0439 \u0441\u0442\u0435\u043D\u043A\u0438.`);
      }
    });
    return { items, warnings };
  }

  // src/renderers/module-isometric.js
  var previewClearance = 10;
  function placeDrawers(drawers, openings, clearance, depth = Infinity) {
    let next = 0;
    const placed = [];
    for (const [start, end] of openings) {
      const first = next;
      let free = end - start;
      while (next < drawers.length && drawers[next].height <= free && drawers[next].parts.bottomDepth <= depth) {
        free -= drawers[next++].height;
      }
      if (next === first) continue;
      const lowerGap = Math.min(clearance, free);
      const gap2 = (free - lowerGap) / (next - first);
      let cursor = start;
      for (let i = first; i < next; i++) {
        cursor += gap2 + drawers[i].height;
        placed.push({ ...drawers[i], bottom: cursor });
      }
    }
    return placed;
  }
  function moduleGeometry(raw, project, drawerSlideSettings) {
    const m = normalizeModule(raw, 0, project.drawerSlideSystem);
    const t = project.materialThickness_mm;
    const { width_mm: w, height_mm: h } = m;
    const { items } = calculateBaseDetails({ ...project, modules: [{ ...m, qty: 1 }], customDetails: [] }, { drawerSlideSettings });
    const part = (name2) => items.find((item2) => item2.partName === name2);
    const bottom = part("\u0414\u043D\u043E");
    const rearBaseRail = part("\u041F\u043B\u0430\u043D\u043A\u0430 \u043D\u0438\u0436\u043D\u044F\u044F \u0437\u0430\u0434\u043D\u044F\u044F");
    const rearTopRail = part("\u041F\u043B\u0430\u043D\u043A\u0430 \u0432\u0435\u0440\u0445\u043D\u044F\u044F \u0437\u0430\u0434\u043D\u044F\u044F");
    const roof = part("\u041A\u0440\u044B\u0448\u0430");
    const d = bottom?.height_mm ?? part("\u041B\u0435\u0432\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430")?.width_mm ?? 0;
    const rail = part("\u041F\u043B\u0430\u043D\u043A\u0430 \u0432\u0435\u0440\u0445\u043D\u044F\u044F");
    const shelf = part("\u041F\u043E\u043B\u043A\u0430");
    const drilling = calculateShelfDrilling(m, project);
    const shelves2 = drilling.marksTop.map((mark) => round1(mark - 5));
    const openings = [];
    let start = rail?.height_mm ?? t;
    for (const offset2 of shelves2) {
      openings.push([start, offset2 - t]);
      start = offset2;
    }
    openings.push([start, h - moduleLowerClearance(m, t)]);
    const space = drawerSpace(m, t), section = sectionLayout(m, t)[drawerSectionIndex(m)];
    const drawerOpenings = section?.marks.length && !section.error && !shelves2.length ? shelfOpeningsFromMarks(m, t, section.marks).map((o) => [o.start, o.end]) : openings;
    const drawers = [];
    let total = 0;
    for (const drawer of m.drawers) {
      const parts = calculateDrawerParts(space.width, drawer, project.drawerSlideSystem, drawerSlideSettings);
      const customSide = drawerSlideSettings?.[drawer.type === "low" ? "lowSideMm" : drawer.type === "medium" ? "mediumSideMm" : "highSideMm"];
      const sideHeight = !parts.isBlumTandem && Number.isFinite(customSide) ? customSide : !parts.isBlumTandem && (drawer.type === DRAWER_TYPE_REAR_300 || drawer.rearHeight_mm) ? calculateDrawerParts(space.width, { ...drawer, rearHeight_mm: void 0, type: drawer.type === DRAWER_TYPE_REAR_300 ? "high" : drawer.type }, project.drawerSlideSystem, drawerSlideSettings).rearHeight + t : parts.isBlumTandem ? parts.sideHeight : parts.rearHeight + t;
      const height = parts.isBlumTandem ? sideHeight : Math.max(sideHeight, parts.rearHeight + t);
      total += drawer.qty;
      const count2 = Math.min(drawer.qty, Math.floor(h / Math.max(1, height)), 500);
      for (let i = 0; i < count2; i++) drawers.push({ parts, height, sideHeight });
    }
    const rule = facadeAxisRule(project.drawerSlideSystem, drawerSlideSettings);
    const axes = guideAxes(drilling.points);
    const offset = drawerFloorOffset(project.drawerSlideSystem, drawerSlideSettings);
    const grass = project.drawerSlideSystem === "grass";
    const clearance = rule && (grass || Number.isFinite(drawerSlideSettings?.floorOffsetMm)) && !drawers.at(-1)?.parts.isBlumTandem ? Math.max(0, rule.first - offset - t) : previewClearance;
    const scheme2 = copyFacades(m.facadeScheme);
    const scoped = copyOpeningFacades(m.openingFacadeSchemes, m.shelves_count);
    const scopedPlans = Object.entries(scoped).map(([i, s]) => {
      const o = openings[Number(i)];
      return o ? planOpeningFacades(m, s, { index: Number(i), start: o[0], end: o[1], clearance: round1(o[1] - o[0]) }, project.drawerSlideSystem, drawerSlideSettings, t) : null;
    }).filter((p) => p && !p.error);
    const facadePlan = Object.keys(scoped).length ? { fronts: scopedPlans.flatMap((p) => p.fronts).sort((a, b) => a.top - b.top) } : scheme2 && planFacades(m, distributeFacades(scheme2, h, t, facadeBottomThickness(m, t)), project.drawerSlideSystem, drawerSlideSettings, t);
    const fronts = facadePlan?.fronts?.filter((front) => front.guide);
    function fit(bottoms, keepValid = false) {
      if (bottoms?.length !== total || drawers.length !== total) return null;
      let previous = 0;
      const placed2 = [];
      for (const [i, drawer] of drawers.entries()) {
        const bottom2 = round1(bottoms[i]);
        const top = round1(bottom2 - drawer.height);
        if (top < previous || drawer.parts.bottomDepth > d || !drawerOpenings.some(([a, b]) => top >= a && bottom2 <= b)) {
          if (keepValid) continue;
          return null;
        }
        placed2.push({ ...drawer, bottom: bottom2 });
        previous = bottom2;
      }
      return placed2;
    }
    const useAxes = rule && drawers.every((d2) => !d2.parts.isBlumTandem);
    const fromAxis = (y) => round1(y + offset);
    const guided = useAxes && axes.length && total;
    let placed = guided ? fit(axes.map(fromAxis), true) : null;
    let warning = placed && placed.length < total ? "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u044B \u044F\u0449\u0438\u043A\u043E\u0432 \u0438 \u043E\u0441\u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445." : "";
    if (guided && axes.length !== total) warning = "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u044F\u0449\u0438\u043A\u043E\u0432 \u0438 \u043E\u0441\u0435\u0439 \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442. \u041F\u043E\u043A\u0430\u0437\u0430\u043D\u0430 \u043F\u0440\u0438\u043C\u0435\u0440\u043D\u0430\u044F \u0441\u0445\u0435\u043C\u0430.";
    placed ??= (!guided ? fit(fronts?.map((front) => {
      const end = front.top + front.height;
      if (useAxes && front.axis != null) return fromAxis(h - front.axis);
      return Math.min(end, h - t) - previewClearance;
    })) : null) ?? placeDrawers(drawers, drawerOpenings, clearance, d);
    return {
      m,
      w,
      h,
      t,
      d,
      bottom,
      roof,
      rearBaseRail,
      ...rearTopRail ? { rearTopRail } : {},
      rail,
      shelf,
      shelves: shelves2,
      shelfOpenings: openings,
      facadePlan,
      drilling,
      drawers: placed,
      space,
      drawerSection: section?.index ?? null,
      warning,
      missing: total - placed.length,
      back: part("\u0417\u0430\u0434\u043D\u044F\u044F \u0441\u0442\u0435\u043D\u043A\u0430"),
      legs: countModuleLegs({ ...m, qty: 1 })
    };
  }
  function renderModuleIsometric(raw, project, settings, detailed = false, { overview = false, showDepth = false } = {}) {
    const g = moduleGeometry(raw, project, settings);
    const { m, w, h, t, d, bottom, rail, shelves: shelves2, drawers, legs } = g;
    const paint = modulePaint(project.moduleAppearance);
    const { ink, edge, paper, side, top } = paint;
    const ear = m.type === MODULE_TYPE_CHEBURASHKA ? m.cheburashkaEar_mm : 0;
    const left = m.type === MODULE_TYPE_CHEBURASHKA && m.cheburashkaDirection === "left";
    const right = m.type === MODULE_TYPE_CHEBURASHKA && !left;
    const x0 = left ? -ear : t;
    const padHeight = modulePadHeight(m);
    const leg = legs ? LEG_HEIGHT_MM : padHeight;
    const depthShift = 0.45;
    const frontSlope = 0.15;
    const depthSlope = 0.24;
    const projectPoint = (x, y, z) => [round1(x + depthShift * y), round1(frontSlope * x - depthSlope * y - z)];
    const point = (xyz) => projectPoint(...xyz).join(",");
    const lines = [paint.defs];
    function face(points, fill, stroke = paint.outline ?? ink) {
      lines.push(`<polygon points="${points.map(point).join(" ")}" fill="${fill}" stroke="${stroke}" vector-effect="non-scaling-stroke"/>`);
    }
    function box2(name2, x, y, z, a, b, c, front = paper, cap = top) {
      if (!(a > 0 && b > 0 && c > 0)) return;
      const X = x + a, Y = y + b, Z = z + c;
      lines.push(`<g data-part="${name2}">`);
      face([[x, y, z], [X, y, z], [X, y, Z], [x, y, Z]], front);
      const inner = name2 === "left" || name2 === "drawer-side" && x < g.space.x + g.space.width / 2;
      face([[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]], name2 === "foot" ? "#303536" : inner ? paint.inner ?? side : side);
      const floor = ["shelf", "section-shelf", "bottom", "drawer-bottom"].includes(name2);
      face([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], floor ? paint.floor ?? cap : cap);
      lines.push("</g>");
    }
    face([[0, 0, -leg - 10], [w + 40, 0, -leg - 10], [w + 40, d, -leg - 10], [0, d, -leg - 10]], paint.defs ? "#e5e5e5" : "#e7efec", "none");
    if (legs) {
      const ix = Math.min(60, w / 3), iy = Math.min(40, d / 3), rear = Math.min(80, d / 3);
      const xs = legs === 6 ? [ix, w / 2, w - ix] : [ix, w - ix];
      for (const y of [d - rear, iy]) for (const x of xs) lines.push(renderAdjustableLegIso({ x, y, floor: -leg, height: leg, maxDiameter: Math.min(55, w / 3, d / 3), projectPoint }));
    }
    if (padHeight && !legs) {
      const a = Math.min(hasOpenBottom(m) ? t : 36, w / 3, d / 3), insetX = Math.min(60, w / 3), insetY = Math.min(40, d / 3);
      const xs = hasOpenBottom(m) ? [t / 2, w - t / 2] : w >= 700 ? [insetX, w / 2, w - insetX] : [insetX, w - insetX];
      for (const y of [d - insetY, insetY]) for (const x of xs) box2("foot", x - a / 2, y - a / 2, -padHeight, a, a, padHeight, "#303536", "#414748");
    }
    if (g.back) {
      const dx = (w - g.back.width_mm) / 2, dz = (h - g.back.height_mm) / 2;
      face([[dx, d, dz], [w - dx, d, dz], [w - dx, d, h - dz], [dx, d, h - dz]], paint.back);
    }
    if (left && bottom) box2("bottom", x0, 0, 0, bottom.width_mm, d, t, edge);
    box2("left", 0, 0, left ? moduleLowerClearance(m, t) : 0, t, d, left ? h - t - moduleLowerClearance(m, t) : h, paper, edge);
    if (!left && bottom) box2("bottom", x0, 0, 0, bottom.width_mm, d, t, edge);
    if (g.rearBaseRail) box2("rear-base-rail", t, Math.max(0, d - t), 0, g.rearBaseRail.width_mm, t, g.rearBaseRail.height_mm, paper, edge);
    if (g.rearTopRail) box2("rear-top-rail", t, Math.max(0, d - t), Math.max(0, h - t - g.rearTopRail.height_mm), g.rearTopRail.width_mm, t, g.rearTopRail.height_mm, paper, edge);
    if (rail) {
      box2("rail", t, d - t, h - rail.height_mm, rail.width_mm, t, rail.height_mm, paper, edge);
      for (const hole of bottom ? calculateBottomDrillShapes(m, bottom) : []) {
        const x = t + hole.y, y = hole.x, X = x + hole.height, Y = y + hole.width;
        face([[x, y, t], [X, y, t], [X, Y, t], [x, Y, t]], "#729c95", "none");
      }
    }
    if (detailed) for (const p of drillingFaces(m, project)[0].points) {
      const [cx, cy] = projectPoint(t, p.x, h - p.y);
      lines.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="${p.invalid ? "#ba3434" : ink}"/>`);
    }
    const layers = shelves2.map((offset) => ({ offset, draw: () => box2("shelf", t, 0, h - offset, g.shelf.width_mm, g.shelf.height_mm, t, edge, paper) }));
    for (const rod of g.drilling.points.filter((p) => p.kind === "hanger" && !p.invalid)) {
      layers.push({ offset: rod.y, draw: () => {
        const [x, y] = projectPoint(t, rod.x, h - rod.y), [X, Y] = projectPoint(w - t, rod.x, h - rod.y);
        lines.push(`<g data-part="hanger-rod"><line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="#545b5e" stroke-width="20" stroke-linecap="round"/><line x1="${x}" y1="${y - 3}" x2="${X}" y2="${Y - 3}" stroke="#a4abad" stroke-width="5" stroke-linecap="round"/></g>`);
      } });
    }
    const { x: ox, width: cw } = g.space;
    const drawerLayers = g.drawerSection === null ? layers : [];
    drawers.forEach(({ parts: p, bottom: offset, sideHeight }) => {
      drawerLayers.push({ offset, draw: () => {
        const a = p.bottomWidth, b = p.bottomDepth, x = ox + (cw - a) / 2, y = 0, z = h - offset;
        const rear = p.rearWidth ?? p.frontBackWidth;
        const wall = p.isBlumTandem ? t : Math.max(2, Math.min(14, (cw - 2 * t - a) / 2));
        const sx = p.isBlumTandem ? ox + (cw - rear) / 2 - wall : x - wall;
        const inside = cw - 2 * (sx - ox + wall);
        box2("drawer-side", sx, y, z, wall, b, sideHeight, paper, edge);
        box2("drawer-bottom", sx + wall, y, z + (p.isBlumTandem ? 12 : 0), inside, b, t, edge);
        box2("drawer-back", ox + (cw - rear) / 2, y + b - t, z + (p.isBlumTandem ? 29 : t), rear, t, p.rearHeight ?? p.frontBackHeight, paint.rear, edge);
        box2("drawer-side", 2 * ox + cw - sx - wall, y, z, wall, b, sideHeight, paper, edge);
      } });
    });
    layers.sort((a, b) => b.offset - a.offset).forEach((layer) => layer.draw());
    const parts = partitionLayout(m, t, w - 2 * t, t), sections = sectionLayout(m, t);
    for (let i = 0; i <= parts.partitions.length; i++) {
      const section = sections[i];
      const own = i === g.drawerSection ? drawerLayers : [];
      if (section && !section.error) for (const mark of section.marks) own.push({ offset: mark - 5, draw: () => box2("section-shelf", section.x, 0, h - (mark - 5), section.width, Math.max(0, d - 5), t, edge, paper) });
      own.sort((a, b) => b.offset - a.offset).forEach((layer) => layer.draw());
      if (i < parts.partitions.length) {
        const lower = moduleLowerClearance(m, t);
        box2("partition", parts.partitions[i], 0, lower, t, d, h - t - lower, edge, paper);
      }
    }
    if (right) box2("right", w - t, 0, moduleLowerClearance(m, t), t, d, h - t - moduleLowerClearance(m, t), paper, edge);
    if (rail) box2("rail", t, 0, h - rail.height_mm, rail.width_mm, t, rail.height_mm, paper, edge);
    else if (g.roof) box2("roof", x0, 0, h - t, g.roof.width_mm, d, t, edge);
    if (!right) box2("right", w - t, 0, 0, t, d, h, paper, edge);
    const size = Math.max(100, w + depthShift * d, h + depthSlope * d + frontSlope * w + leg);
    lines.push(renderFrontAnnotations(g, (x, y) => projectPoint(x, 0, h - y), { overview, fontSize: Math.min(size * (overview ? 0.033 : 0.047), w * (overview ? 0.075 : 0.1)) }));
    if (overview) {
      const label = `${w} \xD7 ${h}${showDepth ? ` \xD7 ${m.depth_mm}` : ""}`;
      const font = Math.min(size * 0.046, w / (label.length * 0.61 + 1), h * 0.16);
      const [x, y] = projectPoint(w / 2, 0, h - Math.max(t + font * 0.8, h * 0.075));
      lines.push(`<text data-cabinet-size="true" x="${x}" y="${y}" font-size="${round1(font)}" font-weight="700" text-anchor="middle" dominant-baseline="middle" fill="#253236" stroke="#fff" stroke-width="${round1(font * 0.13)}" paint-order="stroke fill" pointer-events="none">${label}</text>`);
    }
    const margin = detailed ? size * 0.15 : size * 0.045;
    const shift = left ? ear : 0;
    if (detailed) {
      const dim2 = (a, b, dx, dy, value) => {
        const [x, y] = projectPoint(...a), [X, Y] = projectPoint(...b);
        const angle = Math.atan2(Y - y, X - x) * 180 / Math.PI;
        lines.push(`<path d="M${x} ${y}l${dx} ${dy}L${X + dx} ${Y + dy}L${X} ${Y}" fill="none" stroke="#648681" vector-effect="non-scaling-stroke"/>`);
        for (const [u, v] of [[x + dx, y + dy], [X + dx, Y + dy]]) lines.push(`<circle cx="${u}" cy="${v}" r="${size * 5e-3}" fill="#f17e4f"/>`);
        lines.push(`<text transform="translate(${(x + X) / 2 + dx} ${(y + Y) / 2 + dy}) rotate(${angle})" y="${-size * 9e-3}" text-anchor="middle" fill="${ink}" font-size="${size * 0.041}" font-weight="600">${value}</text>`);
      };
      const off = size * 0.084;
      if (rail && rail.height_mm > size * 0.075) dim2([w, 0, h - rail.height_mm], [w, 0, h], -off, 0, rail.height_mm);
      dim2([0, 0, 0], [w, 0, 0], 0, leg + off, w);
      dim2([w, 0, 0], [w, d, 0], 0, leg + off, m.depth_mm);
      dim2([0, 0, 0], [0, 0, h], -off - shift, 0, h);
    }
    const pad = size * 0.04;
    const bounds = [-shift - margin, -h - depthSlope * d - pad, w + depthShift * d + shift + margin + pad + (right ? ear : 0), h + depthSlope * d + frontSlope * w + leg + margin + pad];
    const note = [g.warning, g.missing ? "\u041D\u0435 \u043F\u043E\u043C\u0435\u0441\u0442\u0438\u043B\u043E\u0441\u044C \u044F\u0449\u0438\u043A\u043E\u0432 \u043D\u0430 \u0441\u0445\u0435\u043C\u0435: " + g.missing : ""].filter(Boolean).join(" ");
    const warning = note ? `<span class="iso-warning">${note}</span>` : "";
    return `<svg class="module-iso" role="img" aria-label="${escapeHtml(m.id)} \xB7 ${w} \xD7 ${h} \xD7 ${m.depth_mm} \u043C\u043C" viewBox="${bounds.join(" ")}" stroke-linejoin="round" stroke-width="${paint.defs ? detailed ? 0.85 : 0.6 : detailed ? 1.4 : 0.95}">${lines.join("")}</svg>${warning}`;
  }

  // src/renderers/combina-isometric.js
  var FRONT_SLOPE = 0.15;
  var DEPTH_SHIFT = 0.45;
  var DEPTH_SLOPE = 0.24;
  function combinaModuleTranslation(groupHeight, cell) {
    return [round1(cell.x), round1(FRONT_SLOPE * cell.x + cell.y + (cell.bodyHeight ?? cell.module?.height_mm ?? cell.height) - groupHeight)];
  }
  function readModuleDrawing(module, project, settings, defaultDepth) {
    const source = renderModuleIsometric(module, project, settings, false, { overview: true, showDepth: defaultDepth != null && module.depth_mm !== defaultDepth });
    const start = source.indexOf(">");
    const end = source.lastIndexOf("</svg>");
    if (start < 0 || end < start) return null;
    const header = source.slice(0, start);
    const bounds = header.match(/\bviewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number);
    if (!bounds || bounds.length !== 4 || bounds.some((n) => !Number.isFinite(n))) return null;
    const stroke = header.match(/\bstroke-width="([^"]+)"/)?.[1] || ".95";
    const body = source.slice(start + 1, end).replace(/^(\s*(?:<defs>[\s\S]*?<\/defs>)?\s*)<polygon\b[^>]*stroke="none"[^>]*\/>/, "$1");
    return { body, bounds, stroke };
  }
  function frontPolygon(w, h) {
    return `0,0 ${w},${round1(FRONT_SLOPE * w)} ${w},${round1(FRONT_SLOPE * w - h)} 0,${-h}`;
  }
  function renderCombinaIsometric(group, {
    project,
    settings,
    selectedId = "",
    interactive = false
  } = {}) {
    const width = Number(group?.width);
    const height = Number(group?.height);
    const depth = Math.max(0, Number(group?.depth) || 0);
    if (!(width > 0 && height > 0) || !project) return "";
    let xMin = 0, yMin = -height - DEPTH_SLOPE * depth;
    let xMax = width + DEPTH_SHIFT * depth, yMax = FRONT_SLOPE * width;
    const lines = [];
    const cells = (group.columns || []).flatMap((col) => col.cells || []).filter((cell) => cell?.module);
    cells.sort((a, b) => a.x - b.x || b.y - a.y);
    for (const cell of cells) {
      const module = cell.module;
      const w = Number(cell.width), h = Number(cell.bodyHeight ?? module.height_mm ?? cell.height);
      if (!(w > 0 && h > 0)) continue;
      if (module.empty) {
        const base = Number(cell.base_mm) || 0, d = Number(module.depth_mm) || depth;
        if (![3, 7, 100].includes(base)) continue;
        const a = Math.min(36, w / 3, d / 3), ix = Math.min(60, w / 3), iy = Math.min(40, d / 3);
        const xs = w >= 700 ? [ix, w / 2, w - ix] : [ix, w - ix];
        const projectPoint = (x, y, z) => [round1(cell.x + x + DEPTH_SHIFT * y), round1(FRONT_SLOPE * (cell.x + x) - DEPTH_SLOPE * y - z)];
        const point = (x, y, z) => projectPoint(x, y, z).join(",");
        const face = (coords) => coords.map((c) => point(...c)).join(" ");
        const fill = "#303536", part = "foot";
        for (const y of [d - iy, iy]) for (const x of xs) {
          if (base === 100) {
            lines.push(renderAdjustableLegIso({ x, y, floor: 0, height: base, maxDiameter: Math.min(55, w / 3, d / 3), projectPoint }));
            continue;
          }
          const l = x - a / 2, r = x + a / 2, Y = y + a;
          lines.push(`<g data-part="${part}" stroke="#303536" stroke-width=".8"><polygon points="${face([[l, y, 0], [r, y, 0], [r, y, base], [l, y, base]])}" fill="${fill}"/><polygon points="${face([[r, y, 0], [r, Y, 0], [r, Y, base], [r, y, base]])}" fill="${fill}"/><polygon points="${face([[l, y, base], [r, y, base], [r, Y, base], [l, Y, base]])}" fill="${fill}"/></g>`);
        }
        continue;
      }
      let drawing;
      try {
        drawing = readModuleDrawing(module, project, settings, group.defaultDepth);
      } catch {
        continue;
      }
      if (!drawing) continue;
      const [tx, ty] = combinaModuleTranslation(height, cell);
      const [bx, by, bw, bh] = drawing.bounds;
      xMin = Math.min(xMin, tx + bx);
      yMin = Math.min(yMin, ty + by);
      xMax = Math.max(xMax, tx + bx + bw);
      yMax = Math.max(yMax, ty + by + bh);
      const active = module.id === selectedId;
      const attrs = interactive ? ` data-combina-module="${escapeHtml(module.id)}" tabindex="0" role="button" aria-label="\u041E\u0442\u043A\u0440\u044B\u0442\u044C ${escapeHtml(module.id)}"` : "";
      const points = frontPolygon(w, h);
      const hit = interactive ? `<polygon points="${points}" fill="transparent" stroke="none"/>` : "";
      const highlight = active ? `<polygon points="${points}" fill="none" stroke="#16806f" stroke-width="2" vector-effect="non-scaling-stroke"/>` : "";
      lines.push(`<g${attrs} transform="translate(${tx} ${ty})" stroke-linejoin="round" stroke-width="${drawing.stroke}">${hit}${drawing.body}${highlight}</g>`);
    }
    const trim = combinaTrimGeometry(group);
    if (trim) {
      const t = Math.max(0, Number(project.materialThickness_mm) || 17);
      const paint = modulePaint(project.moduleAppearance);
      const point = (x, y, z = 0) => [round1(x + DEPTH_SHIFT * z), round1(FRONT_SLOPE * x + y - height - DEPTH_SLOPE * z)];
      const pts = (coords) => coords.map((a) => point(...a).join(",")).join(" ");
      lines.push(`<g data-combina-trim="true" pointer-events="none" stroke="${paint.outline || paint.ink}" stroke-linejoin="round" stroke-width=".8">${paint.defs}`);
      const behind = [];
      const reach = (kind) => {
        const spec = trim.sides[kind];
        return spec?.type === "panel" ? depth : spec?.type === "return" ? Math.min(depth, spec.size_mm) : t;
      };
      for (const plank of trim.entries) {
        const { x, y, w, h } = plank, X = x + w, Y = y + h, t2 = reach(plank.kind);
        for (const a of [[x, y, 0], [X, y, 0], [X, Y, 0], [x, Y, 0], [x, y, t2], [X, y, t2], [X, Y, t2], [x, Y, t2]]) {
          const [u, v] = point(...a);
          xMin = Math.min(xMin, u);
          xMax = Math.max(xMax, u);
          yMin = Math.min(yMin, v);
          yMax = Math.max(yMax, v);
        }
        const target = plank.kind === "left" && trim.sides.left.type !== "ear" ? behind : lines;
        target.push(`<g data-trim="${plank.kind}"><polygon points="${pts([[x, y, 0], [X, y, 0], [X, y, t2], [x, y, t2]])}" fill="${paint.top}" vector-effect="non-scaling-stroke"/><polygon points="${pts([[X, y, 0], [X, Y, 0], [X, Y, t2], [X, y, t2]])}" fill="${paint.side}" vector-effect="non-scaling-stroke"/><path d="${trimOutline(plank)}" transform="matrix(1 ${FRONT_SLOPE} 0 1 0 ${-height})" fill="${paint.edge}" vector-effect="non-scaling-stroke"/></g>`);
      }
      lines.push("</g>");
      if (behind.length) lines.unshift(`<g data-combina-trim="behind" pointer-events="none" stroke="${paint.outline || paint.ink}" stroke-linejoin="round" stroke-width=".8">${behind.join("")}</g>`);
    }
    const margin = Math.max(12, Math.max(width, height, depth) * 0.014);
    const bounds = [xMin - margin, yMin - margin, xMax - xMin + 2 * margin, yMax - yMin + 2 * margin].map(round1);
    return `<svg class="combina-elevation combina-isometric" viewBox="${bounds.join(" ")}" role="img" aria-label="${escapeHtml(group.name || "\u041A\u043E\u043C\u0431\u0438\u043D\u0430")} \xB7 3D \xB7 ${width} \xD7 ${height} \u043C\u043C${trim ? ` \xB7 \u0441 \u043F\u043B\u0430\u043D\u043A\u0430\u043C\u0438 ${trim.width} \xD7 ${trim.height} \u043C\u043C` : ""}">${lines.join("")}</svg>`;
  }

  // src/ui/features/visual-workspace.js
  var VISUAL_TABS = [["body", "\u041A\u043E\u0440\u043F\u0443\u0441"], ["shelves", "\u041F\u043E\u043B\u043A\u0438"], ["drawers", "\u042F\u0449\u0438\u043A\u0438"], ["facades", "\u0424\u0430\u0441\u0430\u0434\u044B"], ["guides", "\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430"]];
  var esc = escapeHtml;
  var button = (text3, attrs = "", active = false, primary = false) => `<button type="button" class="button ${primary ? "button-primary" : "button-light"}${active ? " is-selected" : ""}" ${attrs}>${esc(text3)}</button>`;
  var numberField = (label, key, value) => `<label class="field"><span>${esc(label)}</span><input type="number" inputmode="decimal" step="0.1" min="${["shelfCount", "partitions_count"].includes(key) ? 0 : 0.1}" data-visual-field="${key}" value="${esc(value)}"></label>`;
  var option = (v, l, selected) => `<option value="${v}"${selected ? " selected" : ""}>${l}</option>`;
  var dims = (m) => `${m.width_mm} \xD7 ${m.height_mm} \xD7 ${m.depth_mm} \u043C\u043C`;
  function standaloneVisualGroup(module) {
    if (!module) return null;
    const base = moduleSupportHeight(module);
    const height = round1(module.height_mm + base);
    return { id: "standalone:" + module.id, name: module.id, width: module.width_mm, height, depth: module.depth_mm, defaultDepth: module.depth_mm, modules: [module], columns: [{ x: 0, width: module.width_mm, height, cells: [{ module, x: 0, y: 0, width: module.width_mm, height, bodyHeight: module.height_mm, base_mm: base }] }] };
  }
  function visualWorkspaceDrawing(group, module, project, ui, geometry, settings) {
    if (!group) return "";
    if (ui.view === "3d") return renderCombinaIsometric(group, { project, settings, selectedId: module?.id, interactive: true });
    return renderCombinaSvg(group, { thickness: project.materialThickness_mm, selectedId: module?.id, interactive: true, geometry, visualEditor: ui });
  }
  function tree(groups2, standalone, module) {
    const item2 = (m, label) => button(label, `data-visual-select="${esc(m.id)}" aria-pressed="${m.id === module?.id}"`, m.id === module?.id);
    return groups2.map((g) => `<details class="visual-tree-group" ${g.modules.some((m) => m.id === module?.id) ? "open" : ""}><summary><strong>${esc(g.name)}</strong><small>${g.width} \xD7 ${g.height} \u043C\u043C \xB7 ${g.modules.length} \u043A\u043E\u0440\u043F.</small></summary>${g.columns.map((col, i) => `<div class="visual-tree-column"><small>\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${i + 1}</small>${col.cells.filter((c) => !c.module.empty).map((c) => item2(c.module, `\u041A${i + 1} \xB7 ${c.module.id} \xB7 ${c.module.height_mm} \u043C\u043C`)).join("")}</div>`).join("")}</details>`).join("") + (standalone.length ? `<details class="visual-tree-group" ${standalone.some((m) => m.id === module?.id) ? "open" : ""}><summary><strong>\u041E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0435 \u0448\u043A\u0430\u0444\u044B</strong><small>${standalone.length} \u043A\u043E\u0440\u043F.</small></summary>${standalone.map((m) => item2(m, `${m.id} \xB7 ${m.width_mm} \xD7 ${m.height_mm}`)).join("")}</details>` : "");
  }
  function bodyPanel(m, group, project) {
    const combo = Boolean(m.combina), hasBottom = hasBottomPanel(m), base = combo ? combinaFloorModuleBase(group, m.id) : { mode: standaloneBaseMode(m) };
    return `<div class="visual-panel-fields">
   ${numberField("\u0428\u0438\u0440\u0438\u043D\u0430, \u043C\u043C", "width_mm", m.width_mm)}${numberField("\u0412\u044B\u0441\u043E\u0442\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430, \u043C\u043C", "height_mm", m.height_mm)}${numberField("\u0413\u043B\u0443\u0431\u0438\u043D\u0430, \u043C\u043C", "depth_mm", m.depth_mm)}
   ${combo ? "" : numberField("\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E", "qty", m.qty || 1)}
   <label class="field"><span>\u0417\u0430\u0434\u043D\u044F\u044F \u0441\u0442\u0435\u043D\u043A\u0430</span><select data-visual-construction="back">${option("inherit", "\u041F\u043E \u043F\u0440\u043E\u0435\u043A\u0442\u0443", typeof m.backPanelEnabled !== "boolean")}${option("on", "\u0415\u0441\u0442\u044C", m.backPanelEnabled === true)}${option("off", "\u0411\u0435\u0437 \u0437\u0430\u0434\u043D\u0438\u043A\u0430", m.backPanelEnabled === false)}</select></label>
   <section class="visual-foundation"><h3>${base ? "\u0414\u043D\u043E \u0438 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435" : "\u0414\u043D\u043E \u0438 \u043F\u043B\u0430\u043D\u043A\u0438"}</h3><label class="field"><span>\u0414\u043D\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u0430</span><select data-visual-construction="bottom" ${!canEditBottomPanel(m) ? "disabled" : ""}>${option("on", "\u0415\u0441\u0442\u044C", hasBottom)}${option("off", "\u0411\u0435\u0437 \u0434\u043D\u0430", !hasBottom)}</select>${!canEditBottomPanel(m) ? "<small>\u041F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A: \u0434\u043D\u043E \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442.</small>" : m.bottomModule && !hasBottom ? "<small>\u041F\u0440\u0435\u0434\u0443\u0441\u043C\u043E\u0442\u0440\u0438\u0442\u0435 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E\u0435 \u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \u043D\u043E\u0436\u0435\u043A.</small>" : ""}</label>
   ${base ? `<label class="field visual-base-field"><span>\u0422\u0438\u043F \u043E\u043F\u043E\u0440\u044B</span><select data-visual-construction="base">${combinaBaseOptions(base.mode).map(([v, l]) => option(v, l, v === base.mode)).join("")}</select><small>\u0412\u044B\u0441\u043E\u0442\u0430 \u043E\u0442 \u043F\u043E\u043B\u0430: ${round1(m.height_mm + (combo ? m.combina.base_mm || 0 : moduleSupportHeight(m)))} \u043C\u043C</small></label>` : ""}
   ${!hasBottom ? `<label class="field"><span>\u0417\u0430\u0434\u043D\u0438\u0435 \u043F\u043B\u0430\u043D\u043A\u0438 100 \u043C\u043C</span><select data-visual-construction="rails">${[0, 1, 2].map((v) => option(v, String(v), rearRailCount(m) === v)).join("")}</select></label>` : ""}
   </section>
   ${m.type === "cabinet" ? numberField("\u041F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0438", "partitions_count", m.partitions_count || 0) : ""}</div>
   <div class="visual-panel-actions">${combo ? button("\u0420\u0430\u0437\u0434\u0435\u043B\u0438\u0442\u044C \u0448\u043A\u0430\u0444 \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435", 'data-visual-action="split-row"') + button("\u0420\u0430\u0437\u0434\u0435\u043B\u0438\u0442\u044C \u043A\u043E\u043B\u043E\u043D\u043A\u0443", 'data-visual-action="split-column"') + button("\u0420\u0430\u0437\u0431\u0438\u0432\u043A\u0430 \u0438 \u043F\u0440\u043E\u0451\u043C\u044B", 'data-visual-action="breakdown"') + button("\u0424\u0430\u0441\u0430\u0434\u044B \u0438\u0437\u0434\u0435\u043B\u0438\u044F", 'data-visual-action="combina-fronts"') : ""}${button("\u0412\u0441\u0435 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u043A\u043E\u0440\u043F\u0443\u0441\u0430", 'data-visual-action="classic-body"')}</div>`;
  }
  function shelfPanel(m, project, ui) {
    const marks = calculateShelfDrilling(m, project).marksTop, openings = visualShelfOpenings(m, project);
    const index = Number.isInteger(ui.shelfIndex) && ui.shelfIndex >= 0 && ui.shelfIndex < marks.length ? ui.shelfIndex : null;
    const gap2 = Number.isInteger(ui.openingIndex) ? openings[ui.openingIndex] : null;
    const rodOption = (o) => {
      const checked = hangerOpeningIndices(m).includes(o.index);
      return `<label class="hanger-option"><input type="checkbox" data-visual-hanger="${o.index}" ${checked ? "checked" : ""} ${!checked && !canFitHanger(o) ? "disabled" : ""}><span>\u0428\u0442\u0430\u043D\u0433\u0430 \xB7 \u043F\u0440\u043E\u0451\u043C ${o.index + 1}<small>${o.clearance} \u043C\u043C${canFitHanger(o) ? " \xB7 100 \u043C\u043C \u043E\u0442 \u0432\u0435\u0440\u0445\u0430" : " \xB7 \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u0430\u044F \u0432\u044B\u0441\u043E\u0442\u0430"}</small></span></label>`;
    };
    const field2 = index !== null ? `<div class="visual-shelf-title"><h3>\u041F\u043E\u043B\u043A\u0430 ${index + 1}</h3><span class="visual-tag">\u0412\u044B\u0431\u0440\u0430\u043D\u0430 \u043D\u0430 \u0441\u0445\u0435\u043C\u0435</span></div><div class="visual-two-fields">${numberField("\u041C\u0435\u0442\u043A\u0430 \u043E\u0442 \u0432\u0435\u0440\u0445\u0430, \u043C\u043C", "markTop", marks[index])}${numberField("\u041C\u0435\u0442\u043A\u0430 \u043E\u0442 \u043D\u0438\u0437\u0430, \u043C\u043C", "markBottom", round1(m.height_mm - marks[index]))}</div>
 <p class="visual-subhead">\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043F\u043E\u043B\u043A\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u0435\u043B\u0435\u0439</p><div class="visual-two-fields">${button("1 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0435", 'data-visual-mode="1"', m.shelfHoleModes?.[index] === 1)}${button("3 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F", 'data-visual-mode="3"', m.shelfHoleModes?.[index] !== 1)}</div>${button("\u0423\u0431\u0440\u0430\u0442\u044C \u043F\u043E\u043B\u043A\u0443 \u0431\u0435\u0437 \u0441\u043C\u0435\u0449\u0435\u043D\u0438\u044F", 'data-visual-action="remove-shelf"')}` : gap2 ? `<div class="visual-shelf-title"><h3>\u041F\u0440\u043E\u0451\u043C ${gap2.index + 1}</h3><span class="visual-tag">${gap2.clearance} \u043C\u043C</span></div>${rodOption(gap2)}${["cabinet", "sink", "induction"].includes(m.type) ? button("\u042F\u0449\u0438\u043A\u0438 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438", 'data-visual-action="drawer-set"', false, true) : ""}${button("\u0424\u0430\u0441\u0430\u0434\u044B \u044D\u0442\u043E\u0433\u043E \u043F\u0440\u043E\u0451\u043C\u0430", 'data-visual-action="opening-facades"')}<p>\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u043E\u043B\u043A\u0443 \u043C\u043E\u0436\u043D\u043E \u043F\u043E\u0441\u0435\u0440\u0435\u0434\u0438\u043D\u0435 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0441\u0442\u0440\u0430\u043D\u0441\u0442\u0432\u0430.</p>` : `<p>\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u0443\u044E \u043F\u043E\u043B\u043A\u0443 \u0438\u043B\u0438 \u043F\u0440\u043E\u0451\u043C \u043D\u0430 \u0441\u0445\u0435\u043C\u0435.</p>`;
    return `<div class="visual-shelf-panel"><div class="visual-panel-actions">${numberField("\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u043E\u043A", "shelfCount", m.shelves_count || 0)}${button("\u0420\u0430\u0437\u0431\u0438\u0442\u044C \u043F\u043E\u0440\u043E\u0432\u043D\u0443", 'data-visual-action="equal-shelves"')}</div>${field2}
 <div class="visual-shelf-add"><label class="field"><span>\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043F\u043E\u043B\u043A\u0443 \u0432 \u043F\u0440\u043E\u0451\u043C</span><select data-visual-gap>${openings.map((o) => option(o.index, `\u041F\u0440\u043E\u0451\u043C ${o.index + 1} \xB7 ${o.clearance} \u043C\u043C`, o.index === (gap2?.index ?? Math.min((index ?? -1) + 1, openings.length - 1)))).join("")}</select></label>${button("+ \u041F\u043E\u043B\u043A\u0430 \u0432 \u043F\u0440\u043E\u0451\u043C", 'data-visual-action="insert-shelf"', false, true)}</div>
 ${gap2 ? "" : `<h3>\u0428\u0442\u0430\u043D\u0433\u0438 \u0432 \u043F\u0440\u043E\u0451\u043C\u0430\u0445</h3><div class="hanger-options">${openings.map(rodOption).join("")}</div>`}<h3>\u0412\u0441\u0435 \u043F\u043E\u043B\u043A\u0438 \u043A\u043E\u0440\u043F\u0443\u0441\u0430</h3><div class="visual-shelf-list">${marks.map((mark, i) => button(`\u041F\u043E\u043B\u043A\u0430 ${i + 1} \xB7 ${mark} \u043C\u043C \u043E\u0442 \u0432\u0435\u0440\u0445\u0430`, `data-visual-shelf-list="${i}"`, i === index)).join("") || '<p class="empty">\u0412 \u043A\u043E\u0440\u043F\u0443\u0441\u0435 \u043D\u0435\u0442 \u043F\u043E\u043B\u043E\u043A.</p>'}</div>
 ${button("\u0422\u043E\u0447\u043D\u044B\u0435 \u0437\u0430\u0437\u043E\u0440\u044B \u0438 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u043F\u043E\u043B\u043E\u043A", 'data-visual-action="advanced-shelves"')}<div data-section-shelves-host></div></div>`;
  }
  function renderVisualWorkspace({ host, project, groups: groups2, module, group, ui, history, geometry, settings, callbacks }) {
    if (!host) return;
    const standalone = project.modules.filter((m) => !m.combina);
    const groupName = group?.name || "\u041D\u0435\u0442 \u0438\u0437\u0434\u0435\u043B\u0438\u0439";
    const choose = project.modules.map((m) => option(esc(m.id), esc((m.combina?.name ? m.combina.name + " \xB7 " : "") + m.id + " \xB7 " + dims(m)), m.id === module?.id)).join("");
    let panel = "";
    if (module) panel = ui.tab === "body" ? bodyPanel(module, group, project) : ui.tab === "shelves" && !ui.advanced ? shelfPanel(module, project, ui) : "<div data-visual-embedded></div>";
    host.innerHTML = `<header class="visual-workspace-toolbar"><div><h1>\u0412\u0438\u0437\u0443\u0430\u043B\u044C\u043D\u044B\u0439 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440</h1><p>${esc(project.projectName)}</p></div><div class="visual-toolbar-actions">${button("\u21B6 \u041E\u0442\u043C\u0435\u043D\u0430", `data-visual-action="undo" ${history.canUndo() ? "" : "disabled"}`)}${button("\u21B7 \u041F\u043E\u0432\u0442\u043E\u0440", `data-visual-action="redo" ${history.canRedo() ? "" : "disabled"}`)}${button("\u0418\u0441\u0442\u043E\u0440\u0438\u044F", 'data-visual-action="history"')}${button("\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B", 'data-visual-action="dimensions"', false)}${button("PDF", 'data-visual-action="pdf"')}${button("\u041E\u0431\u044B\u0447\u043D\u044B\u0439 \u0440\u0435\u0436\u0438\u043C", 'data-visual-action="classic"')}</div></header>
 <div class="visual-workspace-grid">
 <aside class="visual-sidebar"><div class="visual-sidebar-head"><h2>\u0418\u0437\u0434\u0435\u043B\u0438\u044F</h2>${button("+", 'data-visual-action="create" aria-label="\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0438\u0437\u0434\u0435\u043B\u0438\u0435"', false, true)}</div><label class="field visual-mobile-select"><span>\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0439 \u043A\u043E\u0440\u043F\u0443\u0441</span><select data-visual-module-list ${module ? "" : "disabled"}>${choose || "<option>\u041D\u0435\u0442 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432</option>"}</select></label><div class="visual-tree"><label class="field"><span>\u041F\u043E\u0438\u0441\u043A \u043A\u043E\u0440\u043F\u0443\u0441\u0430</span><input data-visual-search placeholder="\u041D\u043E\u043C\u0435\u0440 \u0438\u043B\u0438 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435"></label>${tree(groups2, standalone, module)}</div>${button("+ \u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0438\u0437\u0434\u0435\u043B\u0438\u0435", 'data-visual-action="create"', false, true)}</aside>
 <section class="visual-canvas-card"><div class="visual-canvas-head"><div><h2>${esc(groupName)}</h2><small>${group ? `${group.width} \xD7 ${group.height} \xD7 ${group.depth} \u043C\u043C \xB7 \u043E\u0442 \u043F\u043E\u043B\u0430` : "\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u0435"}</small></div><div class="visual-view-tabs">${button("\u0421\u043F\u0435\u0440\u0435\u0434\u0438", 'data-visual-view="front"', ui.view !== "3d")}${button("3D", 'data-visual-view="3d"', ui.view === "3d")}</div><div class="visual-mobile-history">${button("\u21B6", `data-visual-action="undo" aria-label="\u041E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0435 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435" ${history.canUndo() ? "" : "disabled"}`)}${button("\u21B7", `data-visual-action="redo" aria-label="\u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u044C \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0435" ${history.canRedo() ? "" : "disabled"}`)}${button("\u22EF", 'data-visual-action="history" aria-label="\u0418\u0441\u0442\u043E\u0440\u0438\u044F \u043F\u0440\u043E\u0435\u043A\u0442\u0430"')}</div></div>
 <div class="visual-drawing" data-visual-drawing>${group ? visualWorkspaceDrawing(group, module, project, ui, geometry, settings) : '<div class="empty">\u041D\u0430\u0447\u043D\u0438\u0442\u0435 \u0441 \u0432\u044B\u0431\u043E\u0440\u0430 \u0440\u0430\u0437\u043C\u0435\u0440\u043E\u0432 \u0438 \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0438 \u0438\u0437\u0434\u0435\u043B\u0438\u044F.</div>'}</div>
 ${group ? `<div class="visual-dim-chips">${button(`\u0428 ${group.width}`, 'data-visual-dim="width"')}${button(`\u0412 ${group.height}`, 'data-visual-dim="height"')}${group.columns.length > 1 ? group.columns.map((c, i) => button(`\u041A${i + 1} \xB7 ${c.width}`, `data-visual-dim="column" data-visual-column="${i}"`)).join("") : ""}</div><p class="visual-drawing-note">\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u043A\u043E\u0440\u043F\u0443\u0441, \u043F\u043E\u043B\u043A\u0443, \u043F\u0440\u043E\u0451\u043C \u0438\u043B\u0438 \u0440\u0430\u0437\u043C\u0435\u0440. \u0422\u043E\u0447\u043D\u044B\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u0432 \u043C\u043C.</p><div class="visual-delete-actions"><button type="button" class="button button-light button-delete" data-visual-action="delete-picker">\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043C\u043E\u0434\u0443\u043B\u0438\u2026</button>${module?.combina ? '<button type="button" class="button button-light button-delete" data-visual-action="delete-group">\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u043E\u043C\u0431\u0438\u043D\u0443</button>' : ""}</div>` : ""}</section>
 <section class="visual-inspector">${module ? `<div class="visual-inspector-head"><h2>${module.combina ? `\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${module.combina.column + 1} \xB7 ` : ""}${esc(module.id)}</h2><p>${esc(dims(module))}</p></div><nav class="visual-inspector-tabs" aria-label="\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u043A\u043E\u0440\u043F\u0443\u0441\u0430">${VISUAL_TABS.map(([v, l]) => button(l, `data-visual-tab="${v}" aria-pressed="${ui.tab === v}"`, ui.tab === v)).join("")}</nav><div class="visual-settings" data-visual-settings>${panel}</div>` : '<div class="empty">\u0421\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u0435 \u0438\u043B\u0438 \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044E\u0449\u0438\u0439 \u043A\u043E\u0440\u043F\u0443\u0441.</div>'}</section></div><div data-visual-history-host hidden></div>`;
    const listen = (sel, event, fn) => host.querySelectorAll(sel).forEach((e) => e.addEventListener(event, fn));
    listen("[data-visual-action]", "click", (e) => callbacks.action(e.currentTarget.dataset.visualAction, host));
    listen("[data-visual-select]", "click", (e) => callbacks.select(e.currentTarget.dataset.visualSelect));
    listen("[data-visual-module-list]", "change", (e) => callbacks.select(e.currentTarget.value));
    listen("[data-visual-tab]", "click", (e) => callbacks.tab(e.currentTarget.dataset.visualTab));
    listen("[data-visual-view]", "click", (e) => callbacks.view(e.currentTarget.dataset.visualView));
    listen("[data-visual-field]", "change", (e) => callbacks.field(e.currentTarget.dataset.visualField, e.currentTarget.value));
    listen("[data-visual-construction]", "change", (e) => callbacks.construction(e.currentTarget.dataset.visualConstruction, e.currentTarget.value));
    listen("[data-visual-shelf-list]", "click", (e) => callbacks.shelf(module.id, Number(e.currentTarget.dataset.visualShelfList)));
    listen("[data-visual-hanger]", "change", (e) => callbacks.hanger?.(Number(e.currentTarget.dataset.visualHanger), e.currentTarget.checked));
    listen("[data-visual-mode]", "click", (e) => callbacks.mode(Number(e.currentTarget.dataset.visualMode)));
    const interact = (target) => {
      const d = target.closest("[data-visual-dim]");
      if (d) {
        callbacks.dimension(d.dataset.visualDim, d.dataset.visualColumn == null ? void 0 : Number(d.dataset.visualColumn));
        return;
      }
      const shelf = target.closest("[data-visual-shelf]");
      if (shelf) {
        callbacks.shelf(shelf.dataset.visualModule, Number(shelf.dataset.visualShelf));
        return;
      }
      const gap2 = target.closest("[data-visual-opening]");
      if (gap2) {
        callbacks.opening(gap2.dataset.visualModule, Number(gap2.dataset.visualOpening));
        return;
      }
      const cabinet = target.closest("[data-combina-module]");
      if (cabinet) callbacks.select(cabinet.dataset.combinaModule);
    };
    host.querySelector("[data-visual-drawing]")?.addEventListener("click", (e) => interact(e.target));
    host.querySelector("[data-visual-drawing]")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        interact(e.target);
      }
    });
    listen(".visual-dim-chips [data-visual-dim]", "click", (e) => interact(e.currentTarget));
    listen("[data-visual-search]", "input", (e) => {
      const query = e.currentTarget.value.trim().toLowerCase();
      host.querySelectorAll(".visual-tree-group").forEach((g) => {
        const matches = g.textContent.toLowerCase().includes(query);
        g.hidden = !matches;
        if (query && matches) g.open = true;
        g.querySelectorAll("[data-visual-select]").forEach((b) => b.hidden = !!query && !b.textContent.toLowerCase().includes(query) && !g.querySelector("summary").textContent.toLowerCase().includes(query));
      });
    });
    return { sectionHost: host.querySelector("[data-section-shelves-host]"), embedded: host.querySelector("[data-visual-embedded]"), historyHost: host.querySelector("[data-visual-history-host]") };
  }
  function openVisualDimension(documentRef, { label, value, submit }) {
    const dialog = documentRef.createElement("div");
    dialog.className = "modal-backdrop visual-number-modal";
    dialog.innerHTML = `<section class="modal-panel" role="dialog" aria-modal="true" aria-label="${esc(label)}"><header class="modal-head"><h2>${esc(label)}</h2><button type="button" class="icon-button" data-visual-close aria-label="\u0417\u0430\u043A\u0440\u044B\u0442\u044C">\xD7</button></header><form><label class="field"><span>\u0420\u0430\u0437\u043C\u0435\u0440, \u043C\u043C</span><input required type="number" inputmode="decimal" min="0.1" step="0.1" value="${esc(value)}"></label><p role="status" data-visual-error></p><div class="modal-form-actions">${button("\u041E\u0442\u043C\u0435\u043D\u0430", "data-visual-close")}<button type="submit" class="button button-primary">\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C</button></div></form></section>`;
    documentRef.body.appendChild(dialog);
    dialog.querySelectorAll("[data-visual-close]").forEach((b) => b.onclick = () => dialog.remove());
    dialog.addEventListener("keydown", (e) => {
      if (e.key === "Escape") dialog.remove();
    });
    const input2 = dialog.querySelector("input");
    input2.focus();
    input2.select();
    dialog.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const value2 = input2.valueAsNumber;
      if (!Number.isFinite(value2) || value2 <= 0) return;
      const result = submit(round1(value2));
      if (result === true) dialog.remove();
      else dialog.querySelector("[data-visual-error]").textContent = typeof result === "string" ? result : "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0440\u0430\u0437\u043C\u0435\u0440.";
    };
    return dialog;
  }

  // src/domain/workspace-selection.js
  function selectWorkspaceModule(state2, preferredId) {
    const modules = state2.modules || [];
    const ids = new Set(modules.map((m) => m.id));
    const legacy = state2.activePage === "drawers" ? [state2.drawerActiveModuleId, state2.shelfActiveModuleId] : [state2.shelfActiveModuleId, state2.drawerActiveModuleId];
    const id = [preferredId, ...legacy, modules[0]?.id].find((value) => ids.has(value)) || "";
    state2.drawerActiveModuleId = id;
    state2.shelfActiveModuleId = id;
    return id;
  }

  // src/domain/drawer-sets.js
  var DRAWER_SET_MAX = 5;
  var LOW_FRONT_MM = 140;
  var TANDEM_MIN_MM = 30;
  var TANDEM_MAX_MM = 150;
  var SIDE_LABELS = { low: "\u043D\u0438\u0437\u043A\u0438\u0439", medium: "\u0441\u0440\u0435\u0434\u043D\u0438\u0439", high: "\u0432\u044B\u0441\u043E\u043A\u0438\u0439", [DRAWER_TYPE_REAR_300]: "300 \u043C\u043C" };
  var clone = (value) => JSON.parse(JSON.stringify(value));
  var guideY = (module, guide) => round1(guide.edge === "bottom" ? module.height_mm - guide.axisOffset_mm : guide.axisOffset_mm);
  var topDown = (module) => [...module.shelfGuides || []].sort((a, b) => guideY(module, a) - guideY(module, b));
  var mm = (value) => String(round1(value)).replace(".", ",");
  function drawerSideLabel(drawer) {
    return drawer.type === DRAWER_TYPE_BLUM_TANDEM ? `${mm(drawer.height_mm)} \u043C\u043C` : SIDE_LABELS[drawer.type] || String(drawer.type);
  }
  function drawerSetOpenings(module, project) {
    return shelfOpeningsFromMarks(module, project.materialThickness_mm, calculateShelfDrilling(module, project).marksTop);
  }
  function frame(module, project, openingIndex, inset) {
    const t = project.materialThickness_mm;
    const opening = Number.isInteger(openingIndex) ? drawerSetOpenings(module, project)[openingIndex] : null;
    return { t, bottom: opening ? t : facadeBottomThickness(module, t), height: facadeFrameHeight(module, { inset }, t, opening) };
  }
  function schemeGaps(scheme2) {
    const between = scheme2.rows.slice(0, -1).map((row) => row.gap);
    return { top: scheme2.top, gap: between.every((gap2) => gap2 === between[0]) ? between[0] ?? scheme2.rows[0].gap ?? FACADE_GAP_MM : null, bottom: scheme2.bottom };
  }
  function setSchemeGaps(scheme2, { top, gap: gap2, bottom } = {}) {
    const { top: currentTop } = scheme2;
    for (const key of ["referenceEdge", "autoGap", "equalFreeHeights"]) delete scheme2[key];
    scheme2.top = scheme2.autoGapTarget = Number.isFinite(top) ? round1(top) : currentTop;
    if (Number.isFinite(bottom)) scheme2.bottom = round1(bottom);
    if (Number.isFinite(gap2)) scheme2.rows.forEach((row) => {
      row.gap = round1(gap2);
    });
    if (scheme2.rows.every((row) => row.locked)) scheme2.rows.reduce((best, row) => row.height > best.height ? row : best).locked = false;
    return scheme2;
  }
  function defaultDrawerSetGaps(project, inset) {
    for (const module of [...project.modules || []].reverse()) {
      if (!(module.drawers || []).some((drawer) => drawer.facadeLink)) continue;
      const scheme2 = [module.facadeScheme, ...Object.values(module.openingFacadeSchemes || {})].find((item2) => item2?.rows?.length > 1 && item2.inset === true === inset);
      const gaps = scheme2 && schemeGaps(scheme2);
      if (gaps && Object.values(gaps).every(Number.isFinite)) return gaps;
    }
    return { top: 4, gap: FACADE_GAP_MM, bottom: inset ? 2 : 0 };
  }
  function drawerSetScheme(module, project, { openingIndex = null, count: count2 = 3, picture = "equal", inset = openingIndex !== null, offsets = null, gaps = null } = {}) {
    const { t, bottom, height } = frame(module, project, openingIndex, inset);
    const scheme2 = presetFacades(height, Array(count2).fill(1), { inset, thickness: t, bottomThickness: bottom });
    setSchemeGaps(scheme2, { top: 4, ...gaps });
    scheme2.rows.forEach((row) => {
      row.locked = false;
    });
    distributeFacades(scheme2, height, t, bottom);
    if (picture === "low-top" && count2 > 1) {
      const total = scheme2.rows.reduce((sum, row) => sum + row.height, 0);
      const low = Math.round(Math.max(LOW_FRONT_MM, total / (2 * count2 - 1)));
      if (low < total / count2) Object.assign(scheme2.rows[0], { height: low, locked: true });
    }
    if (offsets) scheme2.rows.forEach((row, index) => {
      row.offset = index === count2 - 1 ? offsets.last : offsets.next;
    });
    return distributeFacades(scheme2, height, t, bottom);
  }
  function setFrontHeight(scheme2, index, value) {
    const rows = scheme2.rows;
    if (!rows[index]) return scheme2;
    Object.assign(rows[index], { height: round1(value), locked: true });
    if (rows.length > 1 && rows.every((row) => row.locked)) rows[index + 1 < rows.length ? index + 1 : index - 1].locked = false;
    return scheme2;
  }
  function fitDrawerSetScheme(module, project, openingIndex, scheme2) {
    const { t, bottom, height } = frame(module, project, openingIndex, scheme2.inset === true);
    return distributeFacades(scheme2, height, t, bottom);
  }
  function planScheme(module, project, settings, openingIndex, scheme2) {
    const system = project.drawerSlideSystem, t = project.materialThickness_mm;
    if (openingIndex !== null) {
      return planOpeningFacades(module, scheme2, drawerSetOpenings(module, project)[openingIndex], system, settings, t);
    }
    return planFacades(module, fitDrawerSetScheme(module, project, null, scheme2), system, settings, t);
  }
  function planProblem(plan, scheme2) {
    if (scheme2.rows.some((row) => !row.locked && !(row.height > 0))) return "\u0424\u0430\u0441\u0430\u0434\u044B \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u044E\u0442\u0441\u044F \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435. \u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u0437\u0430\u0434\u0430\u043D\u043D\u044B\u0435 \u0432\u044B\u0441\u043E\u0442\u044B \u0438\u043B\u0438 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E.";
    if (plan.error) return plan.error;
    return plan.ready || !plan.guides.length ? "" : "\u041E\u0441\u044C \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439 \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u0433\u0440\u0430\u043D\u0438\u0446\u0443 \u0444\u0430\u0441\u0430\u0434\u0430. \u0423\u0432\u0435\u043B\u0438\u0447\u044C\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u0443 \u0444\u0430\u0441\u0430\u0434\u0430 \u0438\u043B\u0438 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \u043E\u0442\u0441\u0442\u0443\u043F \u043E\u0441\u0438.";
  }
  function boxHeight(module, project, settings, drawer) {
    const parts = calculateDrawerParts(drawerSpace(module, project.materialThickness_mm).width, drawer, project.drawerSlideSystem, settings);
    if (parts.isBlumTandem) return parts.sideHeight;
    const side = settings?.[drawer.type === "low" ? "lowSideMm" : drawer.type === "medium" ? "mediumSideMm" : "highSideMm"];
    return round1(Math.max(parts.rearHeight + project.materialThickness_mm, Number.isFinite(side) ? side : 0));
  }
  function boxLimit(module, project, settings, slot, front) {
    if (!front) return slot.available;
    const floor = module.height_mm - slot.axis + drawerFloorOffset(project.drawerSlideSystem, settings);
    return round1(Math.min(slot.available, floor - front.top));
  }
  function tallestSide(module, project, settings, limit, tandem) {
    if (tandem) return limit < TANDEM_MIN_MM ? null : { type: DRAWER_TYPE_BLUM_TANDEM, height_mm: Math.floor(Math.min(TANDEM_MAX_MM, limit)) };
    const system = String(project.drawerSlideSystem);
    const types = system.startsWith("custom:") || drawerSlideBaseSystem(system) === "grass" ? ["high", "medium", "low"] : ["high", "low"];
    const fitting = types.map((type) => ({ type, box: boxHeight(module, project, settings, { type, depth_mm: 500 }) })).filter((item2) => item2.box <= limit).sort((a, b) => b.box - a.box)[0];
    return fitting ? { type: fitting.type } : null;
  }
  function noSideMessage(module, project, settings, limit, index, tandem) {
    const need = tandem ? TANDEM_MIN_MM : boxHeight(module, project, settings, { type: "low", depth_mm: 500 });
    return `\u042F\u0449\u0438\u043A ${index + 1}: \u0434\u043B\u044F \u0441\u0430\u043C\u043E\u0433\u043E \u043D\u0438\u0437\u043A\u043E\u0433\u043E \u0431\u043E\u0440\u0442\u0430 \u043D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 ${mm(need - limit)} \u043C\u043C \u0432\u044B\u0441\u043E\u0442\u044B.`;
  }
  function slideDepth(module, project) {
    const depth = module.depth_mm - backDepthAllowance(project, module);
    return defaultDrawerSlideLength(
      module.type,
      guidePatternMode(module.shelfGuidePattern) === "manual" ? depth : depth - 2.95,
      drawerSlideBaseSystem(project.drawerSlideSystem)
    );
  }
  var drawerShelves = (module, project) => sectionLayout(module, project.materialThickness_mm)[drawerSectionIndex(module)]?.marks || [];
  function setKey(module, project) {
    const text3 = JSON.stringify([
      module.type,
      module.height_mm,
      round1(module.depth_mm - backDepthAllowance(project, module)),
      project.materialThickness_mm,
      project.drawerSlideSystem,
      facadeBottomThickness(module, project.materialThickness_mm),
      drawerSetOpenings(module, project).map((opening) => [opening.start, opening.end]),
      copyFacades(module.facadeScheme),
      copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count),
      // Added only when present, so the keys of ordinary cabinets stay valid.
      ...drawerShelves(module, project).length ? [drawerShelves(module, project)] : []
    ]);
    let hash = 2166136261;
    for (let i = 0; i < text3.length; i += 1) hash = Math.imul(hash ^ text3.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(36);
  }
  function drawerSetReplaces(module, project, openingIndex = null) {
    const opening = openingIndex === null ? null : drawerSetOpenings(module, project)[openingIndex];
    const inside = (y) => !opening || y >= opening.start && y <= opening.end;
    const sorted = topDown(module), aligned = isAligned(module);
    return {
      guides: sorted.filter((guide) => inside(guideY(module, guide))).length,
      drawers: aligned ? sorted.filter((guide) => inside(guideY(module, guide))).length : (module.drawers || []).reduce((sum, drawer) => sum + drawerQuantity(drawer), 0),
      otherSchemes: opening ? !!module.facadeScheme : Object.keys(module.openingFacadeSchemes || {}).length > 0
    };
  }
  var isAligned = (module) => (module.drawers || []).length === (module.shelfGuides || []).length && module.drawers.every((drawer) => drawerQuantity(drawer) === 1);
  function buildDrawerSet(module, project, settings, { openingIndex = null, scheme: scheme2, idPrefix = "set" } = {}) {
    if (!moduleSupportsDrawers(module)) return { error: "\u0414\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0442\u0438\u043F\u0430 \u043C\u043E\u0434\u0443\u043B\u044F \u044F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0440\u0435\u0434\u0443\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u044B." };
    if (drawerSectionProblem({ ...module, drawers: [{}] })) return { error: "\u0412 \u043C\u043E\u0434\u0443\u043B\u0435 \u0435\u0441\u0442\u044C \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0430. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0447\u0430\u0441\u0442\u044C, \u0432 \u043A\u043E\u0442\u043E\u0440\u043E\u0439 \u0441\u0442\u043E\u044F\u0442 \u044F\u0449\u0438\u043A\u0438." };
    const { bottomWidth } = calculateDrawerParts(drawerSpace(module, project.materialThickness_mm).width, { type: project.drawerSlideSystem === DRAWER_SLIDE_BLUM_TANDEM ? DRAWER_TYPE_BLUM_TANDEM : "low", depth_mm: 500, height_mm: 150 }, project.drawerSlideSystem, settings);
    if (!(bottomWidth > 0)) return { error: "\u042D\u0442\u0430 \u0447\u0430\u0441\u0442\u044C \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0443\u0437\u043A\u0430\u044F \u0434\u043B\u044F \u044F\u0449\u0438\u043A\u0430." };
    module = clone(module);
    repairOpeningLinks(module, project, settings);
    const next = clone(module);
    const opening = openingIndex === null ? null : drawerSetOpenings(module, project)[openingIndex];
    if (openingIndex !== null && !opening) return { error: "\u0412\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0451\u043C\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435\u0442." };
    if (hangerOpeningIndices(module).some((index) => openingIndex === null || index === openingIndex))
      return { error: "\u0417\u0434\u0435\u0441\u044C \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430 \u0448\u0442\u0430\u043D\u0433\u0430. \u0423\u0431\u0435\u0440\u0438\u0442\u0435 \u0435\u0451 \u0438\u043B\u0438 \u0432\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u043E\u0439 \u043F\u0440\u043E\u0451\u043C." };
    const draft = copyFacades(scheme2);
    const plan = planScheme(module, project, settings, openingIndex, draft);
    const problem = planProblem(plan, draft);
    if (problem) return { error: problem, plan: plan.error ? null : plan };
    const fail = (error2) => ({ error: error2, plan });
    const depth = slideDepth(module, project);
    if (depth === null) return fail("\u0413\u043B\u0443\u0431\u0438\u043D\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u043D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u0434\u043B\u044F \u0441\u0430\u043C\u043E\u0439 \u043A\u043E\u0440\u043E\u0442\u043A\u043E\u0439 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439.");
    const kept = new Map(isAligned(module) ? topDown(module).map((guide, index) => [guideY(module, guide), module.drawers[index]]) : []);
    let renamed = /* @__PURE__ */ new Map();
    if (opening) {
      delete next.facadeScheme;
      next.openingFacadeSchemes = { ...copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count), [openingIndex]: draft };
      const outside = (module.shelfGuidesEnabled ? module.shelfGuides || [] : []).filter((guide) => guideY(module, guide) < opening.start || guideY(module, guide) > opening.end);
      renamed = clashingGuideIds(outside, plan.guides);
      next.shelfGuides = combineOpeningGuides({ ...module, shelfGuides: outside }, opening, plan);
    } else {
      delete next.openingFacadeSchemes;
      next.facadeScheme = draft;
      next.shelfGuides = plan.guides;
    }
    next.shelfGuidesEnabled = true;
    const tandem = project.drawerSlideSystem === DRAWER_SLIDE_BLUM_TANDEM;
    const fronts = plan.fronts.filter((front) => front.guide);
    const created = new Map(plan.guides.map((guide, index) => [guide.id, fronts[index]]));
    const drawers = [];
    for (const guide of topDown(next)) {
      if (created.has(guide.id)) drawers.push({
        id: `drawer-${idPrefix}-${drawers.length + 1}`,
        depth_mm: depth,
        height_mm: TANDEM_MAX_MM,
        type: tandem ? DRAWER_TYPE_BLUM_TANDEM : "low",
        qty: 1,
        facadeLink: { guide: guide.id }
      });
      else if (kept.has(guideY(next, guide))) {
        const drawer = clone(kept.get(guideY(next, guide)));
        if (module.facadeScheme || renamed.has(drawer.facadeLink?.guide)) delete drawer.facadeLink;
        drawers.push(drawer);
      } else return fail("\u0412 \u0434\u0440\u0443\u0433\u0438\u0445 \u043F\u0440\u043E\u0451\u043C\u0430\u0445 \u044F\u0449\u0438\u043A\u0438 \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u044E\u0442 \u0441 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u043E\u0439. \u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u043D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u0412\u0437\u044F\u0442\u044C \u0438\u0437 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438\xBB \u0438\u043B\u0438 \u0441\u043E\u0431\u0435\u0440\u0438\u0442\u0435 \u043D\u0430\u0431\u043E\u0440 \u0442\u0430\u043C.");
    }
    const isNew = (drawer) => created.has(drawer.facadeLink?.guide);
    const used = new Set(drawers.filter((drawer) => !isNew(drawer)).map((drawer) => drawer.id));
    drawers.forEach((drawer, index) => {
      if (isNew(drawer)) {
        while (used.has(drawer.id)) drawer.id += "-x";
        used.add(drawer.id);
      }
      drawer.order = index + 1;
    });
    next.drawers = drawers;
    const { slots, error } = drawerGuideSlots(next, project, settings);
    if (error) return fail(error);
    if (slots.length !== drawers.length) return fail("\u0414\u0432\u0435 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \u043E\u043A\u0430\u0437\u0430\u043B\u0438\u0441\u044C \u043D\u0430 \u043E\u0434\u043D\u043E\u0439 \u0432\u044B\u0441\u043E\u0442\u0435. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443.");
    for (const [index, drawer] of drawers.entries()) {
      const front = created.get(drawer.facadeLink?.guide);
      if (!front) continue;
      const limit = boxLimit(next, project, settings, slots[index], front);
      const side = tallestSide(next, project, settings, limit, tandem);
      if (!side) return fail(noSideMessage(next, project, settings, limit, index, tandem));
      Object.assign(drawer, side);
    }
    next.drawerSetKey = setKey(next, project);
    return { module: next, plan, drawers: drawers.filter((drawer) => created.has(drawer.facadeLink?.guide)) };
  }
  function linkedFronts(module, project, settings) {
    const scopes = module.facadeScheme ? [[null, module.facadeScheme]] : Object.entries(module.openingFacadeSchemes || {}).map(([index, scheme2]) => [Number(index), scheme2]);
    const fronts = /* @__PURE__ */ new Map(), errors = [];
    for (const [openingIndex, source] of scopes) {
      const scheme2 = copyFacades(source);
      if (!scheme2) continue;
      const plan = planScheme(module, project, settings, openingIndex, scheme2);
      const problem = planProblem(plan, scheme2);
      if (problem) {
        errors.push(problem);
        continue;
      }
      const rows = plan.fronts.map((front, row) => ({ ...front, row })).filter((front) => front.guide);
      plan.guides.forEach((guide, index) => fronts.set(guide.id, { ...rows[index], openingIndex, scheme: scheme2, guideCount: plan.guides.length }));
    }
    return { fronts, error: errors[0] || "" };
  }
  function repairOpeningLinks(module, project, settings) {
    if (module.facadeScheme || !(module.drawers || []).some((drawer) => drawer.facadeLink)) return;
    const { fronts, error } = linkedFronts(module, project, settings);
    if (error) return;
    const byAxis = new Map([...fronts].map(([id, front]) => [front.axis, id])), names = /* @__PURE__ */ new Map();
    for (const drawer of module.drawers) {
      if (!drawer.facadeLink) continue;
      const id = drawer.facadeLink.guide, guide = module.shelfGuides.find((item2) => item2.id === id);
      const actual = guide && byAxis.get(round1(module.height_mm - guideY(module, guide)));
      if (!actual) return;
      if (actual !== id) names.set(id, actual);
    }
    const ids = module.shelfGuides.map((guide) => names.get(guide.id) || guide.id);
    if (new Set(ids).size === ids.length) renameModuleGuides(module, names);
  }
  var guideScope = (id) => String(id).replace(/-\d+$/, "");
  function relinkDrawerSet(module, project, settings, { force = false } = {}) {
    const linked = (module.drawers || []).filter((drawer) => drawer.facadeLink);
    if (!linked.length) return { changed: false };
    const custom = String(project.drawerSlideSystem).startsWith("custom:");
    if (custom && !settings) return { changed: false };
    if (!force && module.drawerSetKey === setKey(module, project)) return { changed: false };
    if (!module.facadeScheme && !Object.keys(module.openingFacadeSchemes || {}).length) {
      linked.forEach((drawer) => {
        delete drawer.facadeLink;
      });
      delete module.drawerSetKey;
      return { changed: true };
    }
    const fail = (error2) => ({ changed: false, error: error2 });
    if (!module.shelfGuidesEnabled) return fail("\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u0432 \u0440\u0430\u0437\u0434\u0435\u043B\u0435 \xAB\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430\xBB.");
    if (!isAligned(module)) return fail("\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u044F\u0449\u0438\u043A\u043E\u0432 \u0438 \u043E\u0441\u0435\u0439 \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442.");
    const next = clone(module);
    repairOpeningLinks(next, project, settings);
    const { fronts, error: planError } = linkedFronts(next, project, settings);
    if (planError) return fail(planError);
    const before = topDown(next).map((guide) => guide.id);
    for (const drawer of next.drawers) {
      if (!drawer.facadeLink) continue;
      const id = drawer.facadeLink.guide;
      const front = fronts.get(id), guide = next.shelfGuides.find((item2) => item2.id === id);
      if (!front || !guide || front.guideCount !== next.shelfGuides.filter((item2) => guideScope(item2.id) === guideScope(id)).length)
        return fail("\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u043E\u0441\u044C. \u0421\u043E\u0431\u0435\u0440\u0438\u0442\u0435 \u043D\u0430\u0431\u043E\u0440 \u0437\u0430\u043D\u043E\u0432\u043E \u043A\u043D\u043E\u043F\u043A\u043E\u0439 \xAB\u042F\u0449\u0438\u043A\u0438 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438\xBB.");
      Object.assign(guide, { edge: "bottom", axisOffset_mm: front.axis });
      if (front.openingIndex === null) next.facadeScheme = front.scheme;
      else next.openingFacadeSchemes[front.openingIndex] = front.scheme;
    }
    if (topDown(next).some((guide, index) => guide.id !== before[index])) return fail("\u041E\u0441\u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445 \u043F\u043E\u043C\u0435\u043D\u044F\u043B\u0438\u0441\u044C \u043C\u0435\u0441\u0442\u0430\u043C\u0438. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043D\u0435\u0441\u0432\u044F\u0437\u0430\u043D\u043D\u044B\u0435 \u044F\u0449\u0438\u043A\u0438.");
    const depth = slideDepth(next, project);
    if (depth === null) return fail("\u0413\u043B\u0443\u0431\u0438\u043D\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u043D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u0434\u043B\u044F \u0441\u0430\u043C\u043E\u0439 \u043A\u043E\u0440\u043E\u0442\u043A\u043E\u0439 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439.");
    const tandem = project.drawerSlideSystem === DRAWER_SLIDE_BLUM_TANDEM;
    next.drawers.forEach((drawer) => {
      if (drawer.facadeLink && drawer.facadeLink.depth !== false) drawer.depth_mm = depth;
    });
    const { slots, error } = drawerGuideSlots(next, project, settings);
    if (error) return fail(error);
    if (slots.length !== next.drawers.length) return fail("\u0414\u0432\u0435 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \u043E\u043A\u0430\u0437\u0430\u043B\u0438\u0441\u044C \u043D\u0430 \u043E\u0434\u043D\u043E\u0439 \u0432\u044B\u0441\u043E\u0442\u0435.");
    for (const [index, drawer] of next.drawers.entries()) {
      if (!drawer.facadeLink || drawer.facadeLink.side === false) continue;
      const limit = boxLimit(next, project, settings, slots[index], fronts.get(drawer.facadeLink.guide));
      const side = tallestSide(next, project, settings, limit, tandem);
      if (!side) return fail(noSideMessage(next, project, settings, limit, index, tandem));
      Object.assign(drawer, side);
    }
    next.drawerSetKey = setKey(next, project);
    applyDrawerSet(module, next);
    return { changed: true };
  }
  function applyDrawerSet(module, next) {
    for (const key of ["facadeScheme", "openingFacadeSchemes", "shelfGuides", "shelfGuidesEnabled", "drawers", "drawerSetKey", "drawerSection"]) {
      if (next[key] === void 0) delete module[key];
      else module[key] = next[key];
    }
  }
  function describeDrawerSet(module, project, settings, slots) {
    const drawers = module.drawers || [];
    if (!isAligned(module) || !module.shelfGuidesEnabled) return drawers.map(() => ({}));
    const guides = topDown(module), { fronts } = linkedFronts(module, project, settings);
    return drawers.map((drawer, index) => {
      const front = fronts.get(guides[index].id);
      const slot = slots?.length === drawers.length ? slots[index] : null;
      const linked = !!drawer.facadeLink && drawer.facadeLink.guide === guides[index].id;
      const info = { ...front ? { facade: { height: front.height, linked } } : {} };
      if (slot) {
        const limit = boxLimit(module, project, settings, slot, linked ? front : null);
        if (boxHeight(module, project, settings, drawer) > limit) {
          info.tooTall = true;
          info.suggestion = tallestSide(module, project, settings, limit, drawer.type === DRAWER_TYPE_BLUM_TANDEM);
        }
      }
      return info;
    });
  }
  function changeLinkedFacadeHeight(module, project, settings, drawerIndex, height) {
    if (!Number.isFinite(height) || height <= 0) return "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u0443 \u0444\u0430\u0441\u0430\u0434\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0443\u043B\u044F.";
    const link = module.drawers?.[drawerIndex]?.facadeLink;
    const draft = clone(module);
    const front = link && linkedFronts(draft, project, settings).fronts.get(link.guide);
    if (!front) return "\u0424\u0430\u0441\u0430\u0434 \u044D\u0442\u043E\u0433\u043E \u044F\u0449\u0438\u043A\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D.";
    if (front.height === round1(height)) return true;
    setFrontHeight(front.scheme, front.row, height);
    if (front.openingIndex === null) draft.facadeScheme = front.scheme;
    else draft.openingFacadeSchemes[front.openingIndex] = front.scheme;
    const result = relinkDrawerSet(draft, project, settings, { force: true });
    if (result.error) return result.error;
    applyDrawerSet(module, draft);
    return true;
  }
  function linkedGapScopes(module, project) {
    const linked = new Set((module.drawers || []).filter((drawer) => drawer.facadeLink).map((drawer) => guideScope(drawer.facadeLink.guide)));
    if (module.facadeScheme) return linked.has("facade") ? [{
      openingIndex: null,
      count: module.facadeScheme.rows.length,
      gaps: schemeGaps(fitDrawerSetScheme(module, project, null, copyFacades(module.facadeScheme)))
    }] : [];
    return Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count)).filter(([index]) => linked.has(`facade-opening-${index}`)).map(([index, scheme2]) => ({
      openingIndex: Number(index),
      count: scheme2.rows.length,
      gaps: schemeGaps(fitDrawerSetScheme(module, project, Number(index), scheme2))
    }));
  }
  function changeLinkedGaps(module, project, settings, openingIndex, gaps) {
    if (Object.values(gaps).some((value) => !Number.isFinite(value) || value < 0)) return "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0437\u0430\u0437\u043E\u0440: \u043D\u043E\u043B\u044C \u0438\u043B\u0438 \u0431\u043E\u043B\u044C\u0448\u0435.";
    const draft = clone(module);
    const scheme2 = openingIndex === null ? draft.facadeScheme : draft.openingFacadeSchemes?.[openingIndex];
    if (!scheme2) return "\u0421\u0445\u0435\u043C\u0430 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430.";
    setSchemeGaps(fitDrawerSetScheme(draft, project, openingIndex, scheme2), gaps);
    const result = relinkDrawerSet(draft, project, settings, { force: true });
    if (result.error) return result.error;
    applyDrawerSet(module, draft);
    return true;
  }
  function setDrawerFacadeLink(module, project, settings, drawerIndex, enabled) {
    const draft = clone(module), drawer = draft.drawers?.[drawerIndex];
    if (!drawer) return "\u042F\u0449\u0438\u043A \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D.";
    delete drawer.facadeLink;
    if (enabled) {
      if (!isAligned(draft)) return "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u044F\u0449\u0438\u043A\u043E\u0432 \u0438 \u043E\u0441\u0435\u0439 \u043D\u0435 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u0435\u0442.";
      drawer.facadeLink = { guide: topDown(draft)[drawerIndex].id };
      const result = relinkDrawerSet(draft, project, settings, { force: true });
      if (result.error) return result.error;
    }
    applyDrawerSet(module, draft);
    return true;
  }
  function releaseMovedDrawers(module, project, settings) {
    if (!(module.drawers || []).some((drawer) => drawer.facadeLink)) return;
    const { fronts, error } = linkedFronts(module, project, settings);
    if (error) return;
    for (const drawer of module.drawers) {
      if (!drawer.facadeLink) continue;
      const guide = (module.shelfGuides || []).find((item2) => item2.id === drawer.facadeLink.guide), front = fronts.get(drawer.facadeLink.guide);
      if (!guide || !front || guideY(module, guide) !== round1(module.height_mm - front.axis)) delete drawer.facadeLink;
    }
  }
  function removeLinkedDrawer(module, project, settings, drawerIndex) {
    const link = module.drawers?.[drawerIndex]?.facadeLink;
    const front = link && linkedFronts(module, project, settings).fronts.get(link.guide);
    module.drawers.splice(drawerIndex, 1);
    if (!front) return;
    const scheme2 = front.openingIndex === null ? module.facadeScheme : module.openingFacadeSchemes[front.openingIndex];
    scheme2.rows[front.row].guide = false;
    const scope = guideScope(link.guide), removed = Number(link.guide.slice(scope.length + 1));
    const rename = (id) => {
      const number3 = guideScope(id) === scope ? Number(String(id).slice(scope.length + 1)) : 0;
      return number3 > removed ? `${scope}-${number3 - 1}` : id;
    };
    module.shelfGuides = module.shelfGuides.filter((guide) => guide.id !== link.guide).map((guide) => ({ ...guide, id: rename(guide.id) }));
    module.drawers.forEach((drawer) => {
      if (drawer.facadeLink) drawer.facadeLink = { ...drawer.facadeLink, guide: rename(drawer.facadeLink.guide) };
    });
  }
  function needsAxisOffset(project, settings) {
    return !facadeAxisRule(project.drawerSlideSystem, settings);
  }
  function drawerSectionProblems(module, project, settings) {
    const missing = drawerSectionProblem(module);
    if (missing) return [missing];
    if (drawerSectionIndex(module) === null) return [];
    const { width } = drawerSpace(module, project.materialThickness_mm);
    return (module.drawers || []).some((drawer) => !(calculateDrawerParts(width, drawer, project.drawerSlideSystem, settings).bottomWidth > 0)) ? [`\u0427\u0430\u0441\u0442\u044C ${drawerSectionIndex(module) + 1} \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0443\u0437\u043A\u0430\u044F \u0434\u043B\u044F \u044F\u0449\u0438\u043A\u0430.`] : [];
  }
  function drillingExportProblems(module, project, settings) {
    const drilling = calculateShelfDrilling(module, project);
    const problems = [drilling.guidePatternError, drilling.hangerError, ...drawerSectionProblems(module, project, settings), ...sectionShelfProblems(module, project)];
    if (module.drawers?.length && drawerShelves(module, project).length) problems.push(drawerGuideSlots(module, project, settings).error);
    if ((module.drawers || []).some((drawer) => drawer.facadeLink) && module.drawerSetKey !== setKey(module, project)) {
      if (String(project.drawerSlideSystem).startsWith("custom:") && !settings) {
        problems.push("\u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445 \u0435\u0449\u0451 \u043D\u0435 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D\u044B, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443 \u044F\u0449\u0438\u043A\u043E\u0432 \u043D\u0435\u043B\u044C\u0437\u044F \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u0430\u0442\u044C.");
      } else {
        const { error } = relinkDrawerSet(clone(module), project, settings);
        problems.push(error ? `\u042F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u0430\u043D\u044B \u0432\u043C\u0435\u0441\u0442\u0435 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438, \u0432 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0435 \u043E\u0441\u0442\u0430\u043B\u0438\u0441\u044C \u043F\u0440\u0435\u0436\u043D\u0438\u0435 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F. ${error}` : "\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u044F\u0449\u0438\u043A\u043E\u0432 \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0430\u0441\u044C \u043F\u043E\u0441\u043B\u0435 \u0440\u0430\u0441\u0447\u0451\u0442\u0430 \u0440\u0430\u0441\u043A\u043B\u0430\u0434\u043A\u0438. \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 \u0438 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u044D\u043A\u0441\u043F\u043E\u0440\u0442.");
      }
    } else if (module.shelfGuidesEnabled && module.shelfGuides?.length) {
      for (const [index, scheme2] of Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count))) {
        const { error } = planScheme(module, project, settings, Number(index), scheme2);
        if (error) problems.push(`\u041F\u0440\u043E\u0451\u043C ${Number(index) + 1}: ${error}`);
      }
    }
    return problems.filter(Boolean);
  }

  // src/domain/hinges.js
  var HINGE_EDGE_MM = 100;
  var HINGE_STEP_MM = 50;
  var FINE_STEP_MM = 10;
  var EDGE_MIN_MM = 50;
  var SPACING_MIN_MM = 50;
  var HINGE_CLEARANCE_MM = 35;
  var GUIDE_HALF_MM = 23;
  var FRONT_DENSITY = 750;
  var BY_HEIGHT = [[900, 2], [1600, 3], [2e3, 4], [2800, 5]];
  var BY_WEIGHT = [[6, 2], [12, 3], [17, 4], [22, 5]];
  var WIDE_DOOR_MM = 600;
  var EPS = 0.05;
  var doorWeight = (width, height, thickness2) => width * height * thickness2 * FRONT_DENSITY / 1e9;
  function hingeCount(width, height, thickness2) {
    const pick = (table, value) => table.find(([limit]) => value <= limit + 1e-9)?.[1] ?? HINGES_MAX;
    const count2 = Math.max(pick(BY_HEIGHT, height), pick(BY_WEIGHT, doorWeight(width, height, thickness2)));
    return Math.min(HINGES_MAX, count2 + (width > WIDE_DOOR_MM ? 1 : 0));
  }
  function hingeMeasure(mark, height) {
    const top = { from: "top", offset: round1(mark) }, bottom = { from: "bottom", offset: round1(height - mark) };
    if (Math.abs(mark - height / 2) <= HINGE_STEP_MM / 2 + EPS) {
      for (const side of [top, bottom]) if (side.offset % FINE_STEP_MM === 0) return side;
    }
    return mark <= height / 2 + EPS ? top : bottom;
  }
  var signedMark = (mark, height) => {
    const { from, offset } = hingeMeasure(mark, height);
    return from === "top" ? offset : -offset;
  };
  var markOf = (signed, height) => round1(signed < 0 ? height + signed : signed);
  var blockedAt = (mark, obstacles) => obstacles.find((item2) => mark > item2.start - HINGE_CLEARANCE_MM + EPS && mark < item2.end + HINGE_CLEARANCE_MM - EPS) ?? null;
  function candidates(height, step, from, to) {
    const found = [];
    for (let offset = step; offset <= height / 2 + HINGE_STEP_MM / 2 + EPS; offset += step) found.push(offset, height - offset);
    return [...new Set(found.map(round1))].filter((mark) => mark >= from - EPS && mark <= to + EPS);
  }
  var nearest = (marks, ideal) => marks.reduce((best, mark) => {
    const gain = best === null ? 1 : Math.abs(best - ideal) - Math.abs(mark - ideal);
    return gain > EPS ? mark : best;
  }, null);
  function placeHinges(height, count2, obstacles = []) {
    if (height < 2 * EDGE_MIN_MM + SPACING_MIN_MM) return [round1(height / 2)];
    const edge = height >= 3 * HINGE_EDGE_MM ? HINGE_EDGE_MM : EDGE_MIN_MM;
    const n = Math.max(2, Math.min(count2, Math.floor((height - 2 * EDGE_MIN_MM) / SPACING_MIN_MM) + 1));
    const find = (ideal, from, to) => {
      for (const step of [HINGE_STEP_MM, FINE_STEP_MM]) {
        const free = candidates(height, step, from, to).filter((mark) => !blockedAt(mark, obstacles));
        const best = nearest(free, ideal);
        if (best !== null) return best;
      }
      return nearest(candidates(height, HINGE_STEP_MM, from, to), ideal) ?? round1(Math.min(to, Math.max(from, ideal)));
    };
    const half = height / 2, apart = SPACING_MIN_MM / 2;
    const top = find(edge + 1, EDGE_MIN_MM, half - apart), bottom = find(height - edge - 1, half + apart, height - EDGE_MIN_MM);
    const marks = [top];
    for (let i = 1; i < n - 1; i += 1)
      marks.push(find(edge + (height - 2 * edge) * i / (n - 1), marks.at(-1) + SPACING_MIN_MM, bottom - SPACING_MIN_MM * (n - 1 - i)));
    return [...marks, bottom];
  }
  function wallObstacles(module, project, sectionIndex = null) {
    const t = Number(project.materialThickness_mm), height = Number(module.height_mm);
    const board2 = (mark, kind = "\u043F\u043E\u043B\u043A\u0443") => ({ start: round1(mark - 5 - t), end: round1(mark - 5), kind });
    const drilling = calculateShelfDrilling(module, project);
    const lower = moduleLowerClearance(module, t), low = round1(height - lower);
    const section = sectionIndex === null ? null : sectionLayout(module, t)[sectionIndex];
    const guides = module.shelfGuidesEnabled && (drawerSectionIndex(module) === null || drawerSectionIndex(module) === sectionIndex) ? module.shelfGuides || [] : [];
    return [
      { start: 0, end: MODULE_TYPE_RAIL_HEIGHTS_MM[module.type] || t, kind: "\u043A\u0440\u044B\u0448\u0443 \u043A\u043E\u0440\u043F\u0443\u0441\u0430" },
      ...drilling.marksTop.map((mark) => board2(mark)),
      ...(section?.marks || []).map((mark) => board2(mark)),
      { start: low, end: round1(low + (lower ? t : 0)), kind: "\u0434\u043D\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u0430" },
      ...guides.map((guide) => {
        const axis = guide.edge === "bottom" ? height - Number(guide.axisOffset_mm) : Number(guide.axisOffset_mm);
        return { start: round1(axis - GUIDE_HALF_MM), end: round1(axis + GUIDE_HALF_MM), kind: "\u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0443\u044E \u044F\u0449\u0438\u043A\u0430" };
      }).filter((item2) => Number.isFinite(item2.start))
    ];
  }
  function hingeWall(front, cell, t) {
    const right = front.hinge === "right", edge = right ? front.x + front.w : front.x;
    const sections = sectionCount(cell.module) ? moduleSections(cell.module, t) : [];
    if (!right && front.leaf === 0) return { section: sections.length ? 0 : null, overlay: cell.x + t - edge };
    if (right && front.leaf === front.leaves - 1) return { section: sections.length ? sections.length - 1 : null, overlay: edge - (cell.x + cell.width - t) };
    const options = sections.map((item2) => ({ section: item2.index, overlay: right ? edge - (cell.x + item2.x + item2.width) : cell.x + item2.x - edge }));
    return options.find((item2) => item2.overlay > -EPS && item2.overlay <= t + EPS) ?? null;
  }
  var hingeName = (hinge) => `\u041F\u0435\u0442\u043B\u044F Blum CLIP top ${hinge.wide ? "155\xB0" : "110\xB0"}, ${hinge.half ? "\u043F\u043E\u043B\u0443\u043D\u0430\u043A\u043B\u0430\u0434\u043D\u0430\u044F" : "\u043D\u0430\u043A\u043B\u0430\u0434\u043D\u0430\u044F"}`;
  function planHinges(plan, group, project, insets = /* @__PURE__ */ new Set()) {
    const t = Number(project.materialThickness_mm), thickness2 = plan.settings.outer.thickness_mm;
    const cells = new Map(group.columns.flatMap((column) => column.cells).map((cell) => [cell.module.id, cell]));
    const hinges = /* @__PURE__ */ new Map(), notes = [];
    for (const front of plan.fronts) {
      if (front.kind !== "door" || !(front.w > 0 && front.h > 0)) continue;
      const covered = front.modules.map((id) => cells.get(id)).filter(Boolean), owner = cells.get(front.moduleId);
      const note = (text3) => notes.push({ moduleId: front.moduleId, text: text3 });
      const wall = hingeWall(front, owner, t);
      if (!wall && sectionCount(owner.module)) note(`\u0434\u0432\u0435\u0440\u044C ${front.leaf + 1} \u043D\u0435 \u043F\u043E\u043F\u0430\u0434\u0430\u0435\u0442 \u043F\u0435\u0442\u043B\u044F\u043C\u0438 \u043D\u0430 \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0443, \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0448\u0438\u0440\u0438\u043D\u0443 \u0447\u0430\u0441\u0442\u0435\u0439.`);
      const obstacles = covered.flatMap((cell) => {
        const at = hingeWall(front, cell, t);
        return wallObstacles(cell.module, project, at?.section ?? null).map((item2) => ({ ...item2, start: round1(cell.y + item2.start - front.y), end: round1(cell.y + item2.end - front.y) }));
      });
      const manual = front.hinges?.marks_mm, autoCount = hingeCount(front.w, front.h, thickness2);
      const marks = manual ? manual.map((value) => markOf(value, front.h)).sort((a, b) => a - b) : placeHinges(front.h, front.hinges?.count ?? autoCount, obstacles);
      const problems = marks.map((mark, index) => mark < HINGE_CLEARANCE_MM - 10 || mark > front.h - HINGE_CLEARANCE_MM + 10 ? "\u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u043A \u0441\u0430\u043C\u043E\u043C\u0443 \u043A\u0440\u0430\u044E \u0434\u0432\u0435\u0440\u0438 \u0438\u043B\u0438 \u0437\u0430 \u043D\u0435\u0433\u043E" : index && mark - marks[index - 1] < SPACING_MIN_MM - EPS ? "\u0441\u0442\u043E\u0438\u0442 \u0432\u043F\u043B\u043E\u0442\u043D\u0443\u044E \u043A \u0441\u043E\u0441\u0435\u0434\u043D\u0435\u0439" : blockedAt(mark, obstacles) ? `\u043F\u043E\u043F\u0430\u0434\u0430\u0435\u0442 \u043D\u0430 ${blockedAt(mark, obstacles).kind}` : "");
      problems.forEach((text3, index) => {
        if (!text3) return;
        const { from, offset } = hingeMeasure(marks[index], front.h);
        note(`\u043F\u0435\u0442\u043B\u044F ${String(offset).replace(".", ",")} \u043C\u043C \u043E\u0442 ${from === "top" ? "\u0432\u0435\u0440\u0445\u0430" : "\u043D\u0438\u0437\u0430"} \u0434\u0432\u0435\u0440\u0438 ${text3}. ${manual ? "\u041F\u0435\u0440\u0435\u0434\u0432\u0438\u043D\u044C\u0442\u0435 \u0435\u0451 \u0438\u043B\u0438 \u0432\u0435\u0440\u043D\u0438\u0442\u0435 \u0430\u0432\u0442\u043E\u0440\u0430\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0443." : "\u041F\u043E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u0435\u0451 \u0432\u0440\u0443\u0447\u043D\u0443\u044E \u0438\u043B\u0438 \u043F\u0435\u0440\u0435\u0434\u0432\u0438\u043D\u044C\u0442\u0435 \u043F\u043E\u043B\u043A\u0443."}`);
      });
      if (marks.length < 2) note("\u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435 \u0434\u0432\u0435\u0440\u0438 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u0442\u043E\u043B\u044C\u043A\u043E \u043E\u0434\u043D\u0430 \u043F\u0435\u0442\u043B\u044F, \u0442\u0430\u043A\u043E\u0439 \u0444\u0430\u0441\u0430\u0434 \u043B\u0443\u0447\u0448\u0435 \u0441\u0434\u0435\u043B\u0430\u0442\u044C \u043E\u0442\u043A\u0438\u0434\u043D\u044B\u043C \u0438\u043B\u0438 \u0433\u043B\u0443\u0445\u0438\u043C.");
      if (marks.length < autoCount && marks.length > 1) note(`\u0434\u043B\u044F \u044D\u0442\u043E\u0439 \u0434\u0432\u0435\u0440\u0438 (\u043E\u043A\u043E\u043B\u043E ${Math.round(doorWeight(front.w, front.h, thickness2))} \u043A\u0433) \u043D\u0443\u0436\u043D\u043E \u043F\u0435\u0442\u0435\u043B\u044C: ${autoCount}.`);
      if (marks.length > 1 && marks.at(-1) - marks[0] < front.w - EPS) note("\u0434\u0432\u0435\u0440\u044C \u0448\u0438\u0440\u0435, \u0447\u0435\u043C \u0440\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u043C\u0435\u0436\u0434\u0443 \u043A\u0440\u0430\u0439\u043D\u0438\u043C\u0438 \u043F\u0435\u0442\u043B\u044F\u043C\u0438, \u043E\u043D\u0430 \u043C\u043E\u0436\u0435\u0442 \u043F\u0440\u043E\u0432\u0438\u0441\u0430\u0442\u044C.");
      hinges.set(front, {
        side: front.hinge,
        marks,
        signed: marks.map((mark) => signedMark(mark, front.h)),
        bad: problems.map(Boolean),
        manual: Boolean(manual),
        autoCount,
        half: Boolean(wall) && wall.overlay < t * 0.65,
        wide: front.modules.some((id) => insets.has(id))
      });
    }
    return { hinges, notes };
  }
  function summarizeHinges(hinges) {
    const rows = /* @__PURE__ */ new Map();
    for (const hinge of hinges.values()) rows.set(hingeName(hinge), (rows.get(hingeName(hinge)) || 0) + hinge.marks.length);
    return [...rows].map(([name2, qty]) => ({ name: name2, qty }));
  }

  // src/domain/combina-fronts.js
  var INNER_GAPS = Object.freeze({ top: 30, gap: 30, bottom: 4 });
  var MIXED_DRAWER_MM = 200;
  var DOOR_MIN_MM = 50;
  var EPS2 = 1e-6;
  var clone2 = (value) => JSON.parse(JSON.stringify(value));
  var floor01 = (value) => Math.floor(value * 10 + EPS2) / 10;
  var clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
  function frontAxis(from, to, ga, gb, g) {
    const centre = (at) => at + clamp(ga - g / 2 + (g / 2 - gb - (ga - g / 2)) * (at - from) / (to - from), g / 2);
    return {
      start: (at) => Math.abs(at - from) < EPS2 ? from + ga : centre(at) + g / 2,
      end: (at) => Math.abs(at - to) < EPS2 ? to - gb : centre(at) - g / 2
    };
  }
  var isDrawerScheme = (scheme2) => !!scheme2 && scheme2.inset !== true && scheme2.rows.some((row) => row.guide !== false);
  function moduleFront(module) {
    const front = sanitizeModuleFront(module.front), scheme2 = copyFacades(module.facadeScheme);
    if (isDrawerScheme(scheme2)) return { ...front, kind: scheme2.rows[0].guide === false && scheme2.rows.length > 1 ? "mixed" : "drawers" };
    return front && !["drawers", "mixed"].includes(front.kind) ? front : null;
  }
  function innerSets(module) {
    const own = copyFacades(module.facadeScheme);
    const all = [...own ? [[null, own]] : [], ...Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count)).map(([i, s]) => [Number(i), s])];
    return all.filter(([, scheme2]) => scheme2.inset === true).map(([openingIndex, scheme2]) => ({ openingIndex, scheme: scheme2, count: scheme2.rows.filter((row) => row.guide !== false).length }));
  }
  var overlayOpenings = (module) => Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count)).filter(([, scheme2]) => scheme2.inset !== true);
  var autoLeaves = (width) => width > FRONT_LEAF_MAX_MM ? 2 : 1;
  function columnFrame(group, column, settings, edges) {
    const cells = column.cells, last = cells.at(-1);
    const bottom = round1(last.y + (last.bodyHeight ?? last.height) - (last.module.combina?.extension_mm || 0));
    const underTrim = edges.top > 0 && (edges.stepped || Math.abs(column.height - group.height) < 0.05);
    return { bottom, underTrim, axis: frontAxis(cells[0].y, bottom, underTrim ? settings.top_mm : 0, settings.bottom_mm, settings.gap_mm) };
  }
  function fitRows(rows, available, gap2) {
    const next = rows.map((row) => ({ height: row.height, locked: row.locked !== false, gap: gap2, offset: row.offset ?? null, guide: row.guide !== false }));
    if (next.every((row) => row.locked)) next.reduce((best, row) => row.height > best.height ? row : best).locked = false;
    const free = next.filter((row) => !row.locked);
    const rest = available - gap2 * (next.length - 1) - next.reduce((sum, row) => sum + (row.locked ? row.height : 0), 0);
    free.forEach((row) => {
      row.height = floor01(rest / free.length);
    });
    return next;
  }
  function planCombinaFronts(group) {
    const settings = sanitizeFrontSettings(group?.fronts);
    if (!settings) return null;
    const edges = combinaTrimEdges(group.trim), g = settings.gap_mm;
    const gaps = { left: edges.left.width ? settings.side_mm : 0, right: edges.right.width ? settings.side_mm : 0 };
    const across = frontAxis(0, group.width, gaps.left, gaps.right, g);
    const fronts = [], problems = [], notes = [], schemes = /* @__PURE__ */ new Map();
    group.columns.forEach((column, columnIndex) => {
      const { bottom, axis } = columnFrame(group, column, settings, edges);
      const floorOf = (index) => index === column.cells.length - 1 ? bottom : column.cells[index + 1].y;
      column.cells.forEach((cell, index) => {
        const module = cell.module, front = module.empty ? null : moduleFront(module);
        if (!front) return;
        const x1 = across.start(cell.x), x2 = across.end(round1(cell.x + cell.width));
        const add = (kind, y2, h, extra = {}) => fronts.push({ moduleId: module.id, column: columnIndex, kind, x: extra.x ?? x1, y: y2, w: extra.w ?? floor01(x2 - x1), h, ...extra });
        const addDoors = (y2, h, modules) => {
          const leaves = front.doors ?? autoLeaves(cell.width), step = cell.width / leaves;
          for (let leaf = 0; leaf < leaves; leaf += 1) {
            const from = leaf ? across.start(cell.x + step * leaf) : x1, to = leaf === leaves - 1 ? x2 : across.end(cell.x + step * (leaf + 1));
            const hinge = leaves === 1 ? front.hinge || "left" : leaf < leaves / 2 ? "left" : "right";
            add("door", y2, h, { x: from, w: floor01(to - from), leaf, leaves, hinge, modules, ...front.hinges ? { hinges: front.hinges } : {} });
          }
          const leafWidth = Math.min(...fronts.slice(-leaves).map((leaf) => leaf.w));
          if (!(leafWidth > 0 && h > 0)) problems.push({ moduleId: module.id, text: "\u0434\u0432\u0435\u0440\u044C \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F. \u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u0437\u0430\u0437\u043E\u0440\u044B \u0438\u043B\u0438 \u0447\u0438\u0441\u043B\u043E \u0441\u0442\u0432\u043E\u0440\u043E\u043A." });
          else if (Math.min(leafWidth, h) < DOOR_MIN_MM) problems.push({ moduleId: module.id, text: `\u0434\u0432\u0435\u0440\u044C \u043F\u043E\u043B\u0443\u0447\u0430\u0435\u0442\u0441\u044F ${leafWidth} \xD7 ${h} \u043C\u043C, \u043F\u0435\u0442\u043B\u044E \u043D\u0430 \u043D\u0435\u0451 \u043D\u0435 \u043F\u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C. \u041D\u0443\u0436\u043D\u043E \u0445\u043E\u0442\u044F \u0431\u044B ${DOOR_MIN_MM} \u043C\u043C.` });
          if (step > FRONT_LEAF_MAX_MM) notes.push({ moduleId: module.id, text: `\u0434\u0432\u0435\u0440\u044C \u0448\u0438\u0440\u0435 ${FRONT_LEAF_MAX_MM} \u043C\u043C, \u043F\u0435\u0442\u043B\u044F\u043C \u0431\u0443\u0434\u0435\u0442 \u0442\u044F\u0436\u0435\u043B\u043E. \u041B\u0443\u0447\u0448\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 \u0441\u0442\u0432\u043E\u0440\u043E\u043A.` });
          if (leaves > 2 && !sectionCount(module)) notes.push({ moduleId: module.id, text: "\u0441\u0440\u0435\u0434\u043D\u0438\u043C \u0434\u0432\u0435\u0440\u044F\u043C \u043D\u0435 \u043A \u0447\u0435\u043C\u0443 \u043A\u0440\u0435\u043F\u0438\u0442\u044C\u0441\u044F, \u043D\u0443\u0436\u043D\u0430 \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0430." });
        };
        const top = round1(axis.start(cell.y) - cell.y);
        if (front.kind === "joined") {
          let above = index - 1;
          while (above >= 0 && !column.cells[above].module.empty && moduleFront(column.cells[above].module)?.kind === "joined") above -= 1;
          const owner = column.cells[above]?.module;
          if (!owner || owner.empty || moduleFront(owner)?.kind !== "doors") problems.push({ moduleId: module.id, text: "\u0441\u0432\u0435\u0440\u0445\u0443 \u043D\u0435\u0442 \u0434\u0432\u0435\u0440\u0438, \u043A\u043E\u0442\u043E\u0440\u0430\u044F \u0437\u0430\u043A\u0440\u044B\u043B\u0430 \u0431\u044B \u044D\u0442\u043E\u0442 \u043A\u043E\u0440\u043F\u0443\u0441." });
          return;
        }
        if (front.kind === "doors") {
          let last = index;
          while (column.cells[last + 1] && !column.cells[last + 1].module.empty && moduleFront(column.cells[last + 1].module)?.kind === "joined") last += 1;
          const y2 = cell.y + top;
          addDoors(y2, floor01(axis.end(floorOf(last)) - y2), column.cells.slice(index, last + 1).map((item2) => item2.module.id));
          return;
        }
        const height = module.height_mm, scheme2 = copyFacades(module.facadeScheme);
        const under = Math.max(0, round1(cell.y + height - axis.end(floorOf(index))));
        const left = Math.max(0, round1(x1 - cell.x)), width = floor01(x2 - x1);
        const rows = fitRows(scheme2.rows, round1(height - under - top), g);
        const next = { top, bottom: under, left, right: Math.max(0, round1(cell.width - left - width)), rows };
        next.top = round1(height - under - rows.reduce((sum, row) => sum + row.height, 0) - g * (rows.length - 1));
        schemes.set(module.id, next);
        if (rows.some((row) => !(row.height > 0))) problems.push({ moduleId: module.id, text: "\u0444\u0430\u0441\u0430\u0434\u044B \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u044E\u0442\u0441\u044F \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435. \u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u0437\u0430\u0434\u0430\u043D\u043D\u044B\u0435 \u0432\u044B\u0441\u043E\u0442\u044B \u0438\u043B\u0438 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E." });
        if (sectionCount(module)) problems.push({ moduleId: module.id, text: "\u0432 \u043A\u043E\u0440\u043F\u0443\u0441\u0435 \u0435\u0441\u0442\u044C \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0430, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u044F\u0449\u0438\u0447\u043D\u044B\u0439 \u0444\u0430\u0441\u0430\u0434 \u043D\u0430 \u0432\u0441\u044E \u0448\u0438\u0440\u0438\u043D\u0443 \u043D\u0435 \u043F\u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C. \u0417\u0430\u043A\u0440\u043E\u0439\u0442\u0435 \u043A\u043E\u0440\u043F\u0443\u0441 \u0434\u0432\u0435\u0440\u044F\u043C\u0438, \u0430 \u044F\u0449\u0438\u043A\u0438 \u0441\u0434\u0435\u043B\u0430\u0439\u0442\u0435 \u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u043C\u0438." });
        let y = cell.y + next.top, number3 = 0;
        for (const row of rows) {
          if (row.guide) add("drawer", y, row.height, { x: cell.x + left, w: width, number: number3 += 1 });
          else if (row === rows[0] && front.kind === "mixed") addDoors(y, row.height, [module.id]);
          else add("panel", y, row.height, { x: cell.x + left, w: width });
          y += row.height + g;
        }
      });
    });
    return { fronts: fronts.map((front) => ({ ...front, x: Math.round(front.x * 100) / 100, y: Math.round(front.y * 100) / 100 })), problems, notes, schemes, settings, edges, gaps };
  }
  function syncCombinaFronts(project) {
    if (!(project.modules || []).some((module) => module.combina?.fronts)) return;
    const byId = new Map(project.modules.map((module) => [module.id, module]));
    for (const group of collectCombinas(project.modules, project.combinaVoids)) {
      const plan = planCombinaFronts(group);
      plan?.schemes.forEach((scheme2, id) => {
        const next = copyFacades(scheme2), module = byId.get(id);
        if (module && JSON.stringify(copyFacades(module.facadeScheme)) !== JSON.stringify(next)) module.facadeScheme = next;
      });
    }
  }
  function combinaFrontProblems(project, slideSettings) {
    if (!(project.modules || []).some((module) => module.combina?.fronts)) return [];
    const found = /* @__PURE__ */ new Map();
    const add = (moduleId, text3) => found.set(`${moduleId}: ${text3}`, { moduleId, text: text3 });
    for (const group of collectCombinas(project.modules, project.combinaVoids)) {
      const plan = planCombinaFronts(group);
      if (!plan) continue;
      plan.problems.forEach((problem) => add(problem.moduleId, problem.text));
      for (const { id } of group.modules) {
        const module = project.modules.find((item2) => item2.id === id);
        const { error } = relinkDrawerSet(clone2(module), project, slideSettings);
        if (error) add(id, `\u044F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u0430\u043D\u044B \u0432\u043C\u0435\u0441\u0442\u0435 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438. ${error}`);
      }
    }
    return [...found.values()];
  }
  var isManagedFront = (module) => !!sanitizeFrontSettings(module.combina?.fronts) && isDrawerScheme(copyFacades(module.facadeScheme));
  function draftCombinaFronts(group) {
    const saved = sanitizeFrontSettings(group.fronts), cells = {};
    for (const module of group.modules) {
      const front = moduleFront(module), legacy = overlayOpenings(module).length > 0;
      const scheme2 = isDrawerScheme(copyFacades(module.facadeScheme)) ? copyFacades(module.facadeScheme) : null;
      cells[module.id] = {
        kind: front?.kind ?? (saved || legacy ? null : "doors"),
        ...front?.doors ? { doors: front.doors } : {},
        hinge: front?.hinge || "left",
        ...front?.hinges ? { hinges: front.hinges } : {},
        rows: scheme2 ? scheme2.rows.map(({ height, locked, guide, offset }) => ({ height, locked, guide, offset })) : null,
        inner: null,
        legacy
      };
    }
    const trim = sanitizeCombinaTrim(group.trim) ?? (saved || group.dimensionMode === "opening" ? null : { enabled: true, side_mm: 30, top_mm: 30, mode: group.differentHeights ? "stepped" : "straight", left: { type: "ear", size_mm: 30 }, right: { type: "ear", size_mm: 30 }, top: false });
    return { settings: saved ?? sanitizeFrontSettings({}), trim, cells };
  }
  function drawerRows(kind, count2) {
    const drawers = Array.from({ length: count2 }, () => ({ height: kind === "mixed" ? MIXED_DRAWER_MM : 0, locked: kind === "mixed", guide: true, offset: null }));
    return kind === "mixed" ? [{ height: 0, locked: false, guide: false, offset: null }, ...drawers] : drawers;
  }
  var scopeOf = (guide) => String(guide).replace(/-\d+$/, "");
  function removeSchemes(module, wanted) {
    const scopes = /* @__PURE__ */ new Set();
    const own = copyFacades(module.facadeScheme);
    if (own && wanted(own)) {
      delete module.facadeScheme;
      scopes.add("facade");
    }
    for (const [index, scheme2] of Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count))) {
      if (!wanted(scheme2)) continue;
      delete module.openingFacadeSchemes[index];
      scopes.add(`facade-opening-${index}`);
    }
    if (module.openingFacadeSchemes && !Object.keys(module.openingFacadeSchemes).length) delete module.openingFacadeSchemes;
    const removed = new Set((module.drawers || []).map((drawer) => drawer.facadeLink?.guide).filter((id) => id && scopes.has(scopeOf(id))));
    if (!removed.size) return;
    module.drawers = module.drawers.filter((drawer) => !removed.has(drawer.facadeLink?.guide));
    module.shelfGuides = (module.shelfGuides || []).filter((guide) => !removed.has(guide.id));
    if (!module.shelfGuides.length) module.shelfGuidesEnabled = false;
    if (!module.drawers.some((drawer) => drawer.facadeLink)) delete module.drawerSetKey;
  }
  var withOffsets = (rows, offsets) => offsets ? rows.map((row, index) => row.guide === false || row.offset > 0 && !offsets.edited ? row : { ...row, offset: index === rows.length - 1 ? offsets.last : offsets.next }) : rows;
  function buildCombinaFronts(project, groupId, draft, slideSettings, { offsets = null, idPrefix = "front" } = {}) {
    const settings = sanitizeFrontSettings(draft.settings), trim = sanitizeCombinaTrim(draft.trim), errors = [];
    const restamp = (module) => {
      const next = clone2(module);
      next.combina = { ...next.combina, fronts: settings };
      if (trim) next.combina.trim = trim;
      else delete next.combina.trim;
      return next;
    };
    const inGroup = (module) => module.combina?.id === groupId;
    const modules = (project.modules || []).map((module) => inGroup(module) ? restamp(module) : module);
    const voids = (project.combinaVoids || []).map((item2) => inGroup(item2) ? restamp(item2) : item2);
    const before = new Map((project.modules || []).filter(inGroup).map((module) => [module.id, module]));
    const usesDrawers = (kind) => kind === "drawers" || kind === "mixed";
    for (const module of modules.filter(inGroup)) {
      const cell = draft.cells[module.id];
      if (!cell) continue;
      const front = sanitizeModuleFront(cell);
      if (front) module.front = front;
      else delete module.front;
      if (usesDrawers(cell.kind)) {
        if (!moduleSupportsDrawers(module)) {
          errors.push({ moduleId: module.id, text: "\u0434\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0442\u0438\u043F\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u044F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0440\u0435\u0434\u0443\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u044B." });
          removeSchemes(module, (scheme2) => scheme2.inset !== true);
          delete module.front;
          continue;
        }
        const rows = withOffsets(cell.rows?.length ? cell.rows : drawerRows(cell.kind, 3), offsets);
        module.facadeScheme = { top: 0, bottom: 0, left: 0, right: 0, rows: rows.map((row) => ({ ...row, gap: settings.gap_mm })) };
      } else {
        removeSchemes(module, (scheme2) => scheme2.inset !== true && (cell.kind || scheme2.rows.some((row) => row.guide !== false) && !cell.legacy));
      }
    }
    const read = () => collectCombinas(modules, voids).find((group2) => group2.id === groupId);
    const plan = planCombinaFronts(read());
    errors.push(...plan.problems);
    const nextProject = { ...project, modules, combinaVoids: voids };
    const replace = (next) => {
      modules[modules.findIndex((module) => module.id === next.id)] = next;
    };
    for (const id of before.keys()) {
      const cell = draft.cells[id], module = modules.find((item2) => item2.id === id), fail = (text3) => errors.push({ moduleId: id, text: text3 });
      if (!cell || errors.some((error) => error.moduleId === id)) continue;
      const scheme2 = plan.schemes.get(id);
      if (scheme2) {
        const old = before.get(id), same = isDrawerScheme(copyFacades(old.facadeScheme)) && old.facadeScheme.rows.length === scheme2.rows.length && old.facadeScheme.rows.every((row, index) => row.guide !== false === scheme2.rows[index].guide) && (old.drawers || []).filter((drawer) => drawer.facadeLink).length === scheme2.rows.filter((row) => row.guide).length;
        if (same) {
          const next = { ...clone2(module), facadeScheme: scheme2 };
          const { error } = relinkDrawerSet(next, nextProject, slideSettings, { force: true });
          if (error) fail(error);
          else replace(next);
        } else {
          const result2 = buildDrawerSet({ ...module, facadeScheme: void 0 }, nextProject, slideSettings, { scheme: scheme2, idPrefix });
          if (result2.error) fail(result2.error);
          else replace(result2.module);
        }
        continue;
      }
      if (!cell.inner) continue;
      removeSchemes(module, (item2) => item2.inset === true);
      if (!cell.inner.count) continue;
      if (!moduleSupportsDrawers(module)) {
        fail("\u0434\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0442\u0438\u043F\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u044F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0440\u0435\u0434\u0443\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u044B.");
        continue;
      }
      if (sectionCount(module)) module.drawerSection = defaultDrawerSection(module, project.materialThickness_mm);
      const openingIndex = drawerSetOpenings(module, nextProject).length > 1 ? cell.inner.openingIndex ?? largestOpening(module, nextProject) : null;
      const inside = drawerSetScheme(module, nextProject, { openingIndex, count: cell.inner.count, inset: true, offsets, gaps: cell.inner.gaps || INNER_GAPS });
      const result = buildDrawerSet(module, nextProject, slideSettings, { openingIndex, scheme: inside, idPrefix: `${idPrefix}-in` });
      if (result.error) fail(`\u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0435 \u044F\u0449\u0438\u043A\u0438. ${result.error}`);
      else replace(result.module);
    }
    const group = read();
    return { modules, voids, group, plan: planCombinaFronts(group), errors };
  }
  function largestOpening(module, project) {
    return drawerSetOpenings(module, project).reduce((best, opening) => !best || opening.clearance > best.clearance ? opening : best, null)?.index ?? null;
  }
  function combinaHinges(group, project, plan = planCombinaFronts(group)) {
    if (!plan) return { hinges: /* @__PURE__ */ new Map(), notes: [], rows: [] };
    const result = planHinges(plan, group, project, new Set(group.modules.filter((module) => innerSets(module).length).map((module) => module.id)));
    return { ...result, rows: summarizeHinges(result.hinges) };
  }
  function frontMaterials(settings, project) {
    const label = (item2) => `${item2.name} ${round1(item2.thickness_mm)} \u043C\u043C`;
    const outer = { label: label(settings.outer), thickness_mm: settings.outer.thickness_mm, cut: settings.outer.cut };
    const body = { label: `\u041B\u0414\u0421\u041F ${round1(project.materialThickness_mm)} \u043C\u043C`, thickness_mm: project.materialThickness_mm, cut: true };
    const inner = settings.inner.mode === "body" ? body : settings.inner.mode === "outer" ? outer : { label: label(settings.inner), thickness_mm: settings.inner.thickness_mm, cut: settings.inner.cut };
    return { outer, inner };
  }
  function innerFronts(module, project, slideSettings) {
    const t = project.materialThickness_mm, system = project.drawerSlideSystem;
    return innerSets(module).flatMap(({ openingIndex, scheme: scheme2 }) => {
      const plan = openingIndex === null ? planFacades(module, distributeFacades(scheme2, module.height_mm, t, facadeBottomThickness(module, t)), system, slideSettings, t) : planOpeningFacades(module, scheme2, drawerSetOpenings(module, project)[openingIndex], system, slideSettings, t);
      return plan.error ? [] : plan.fronts.map((front, index) => ({ width: plan.width, height: front.height, key: `${openingIndex ?? "all"}:${index + 1}` }));
    });
  }
  var SIDE_NAMES = { left: "\u043B\u0435\u0432\u0430\u044F", right: "\u043F\u0440\u0430\u0432\u0430\u044F" };
  var PLANK_NAMES = { ear: "\u0423\u0448\u043A\u043E", return: "\u041F\u043B\u0430\u043D\u043A\u0430 \u0432 \u0433\u043B\u0443\u0431\u0438\u043D\u0443", panel: "\u0411\u043E\u043A\u043E\u0432\u0438\u043D\u0430" };
  function combinaFrontParts(group, project, slideSettings) {
    const plan = planCombinaFronts(group);
    if (!plan) return [];
    const { outer, inner } = frontMaterials(plan.settings, project), { hinges } = combinaHinges(group, project, plan), parts = [];
    const push = (id, moduleId, name2, width_mm, height_mm, material, scope, extra = {}) => parts.push({ id, moduleId, name: name2, width_mm: round1(width_mm), height_mm: round1(height_mm), qty: 1, material: material.label, cut: material.cut, scope, ...extra });
    const order = /* @__PURE__ */ new Map();
    for (const front of plan.fronts) {
      const number3 = (order.get(front.moduleId) || 0) + 1;
      order.set(front.moduleId, number3);
      const name2 = front.kind === "door" ? front.leaves > 2 ? `\u0414\u0432\u0435\u0440\u044C ${front.leaf + 1}` : `\u0414\u0432\u0435\u0440\u044C, \u043F\u0435\u0442\u043B\u0438 ${front.hinge === "right" ? "\u0441\u043F\u0440\u0430\u0432\u0430" : "\u0441\u043B\u0435\u0432\u0430"}` : front.kind === "drawer" ? `\u0424\u0430\u0441\u0430\u0434 \u044F\u0449\u0438\u043A\u0430 ${front.number}` : "\u0424\u0430\u0441\u0430\u0434 \u0433\u043B\u0443\u0445\u043E\u0439";
      push(`auto:${front.moduleId}:front:${number3}`, front.moduleId, name2, front.w, front.h, outer, "outer", { front, ...hinges.has(front) ? { hinge: hinges.get(front) } : {} });
    }
    for (const module of group.modules) innerFronts(module, project, slideSettings).forEach((front, index) => push(`auto:${module.id}:front-inner:${front.key}`, module.id, `\u0412\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0439 \u0444\u0430\u0441\u0430\u0434 \u044F\u0449\u0438\u043A\u0430 ${index + 1}`, front.width, front.height, inner, "inner"));
    const trim = sanitizeCombinaTrim(group.trim);
    if (trim) {
      const stepped = trim.mode === "stepped", firstCell = (column) => column.cells.find((cell) => !cell.module.empty)?.module.id ?? group.modules[0].id;
      for (const side of ["left", "right"]) {
        const spec = plan.edges[side], column = side === "left" ? group.columns[0] : group.columns.at(-1);
        if (!spec.width) continue;
        const width = spec.type === "ear" ? spec.width : spec.type === "return" ? spec.size_mm : group.depth + outer.thickness_mm;
        push(
          `auto:${firstCell(column)}:front-trim:${side}`,
          firstCell(column),
          `${PLANK_NAMES[spec.type]} ${spec.type === "ear" ? { left: "\u043B\u0435\u0432\u043E\u0435", right: "\u043F\u0440\u0430\u0432\u043E\u0435" }[side] : SIDE_NAMES[side]}`,
          width,
          (stepped ? column.height : group.height) + plan.edges.top,
          outer,
          "trim"
        );
      }
      if (plan.edges.top) (stepped ? group.columns : [{ width: group.width, cells: group.columns[0].cells }]).forEach((column, index) => push(`auto:${firstCell(column)}:front-trim:top${stepped ? index + 1 : ""}`, firstCell(column), "\u041A\u0430\u0440\u043D\u0438\u0437, \u0432\u0435\u0440\u0445\u043D\u044F\u044F \u043F\u043B\u0430\u043D\u043A\u0430", column.width, plan.edges.top, outer, "trim"));
    }
    return parts;
  }
  function summarizeFrontParts(parts) {
    const rows = /* @__PURE__ */ new Map();
    for (const part of parts) {
      const name2 = part.name.replace(/ \d+$/, ""), key = [part.material, name2, part.width_mm, part.height_mm].join("|");
      const row = rows.get(key) ?? { name: name2, width_mm: part.width_mm, height_mm: part.height_mm, qty: 0, material: part.material, scope: part.scope, modules: [] };
      row.qty += part.qty;
      if (!row.modules.includes(part.moduleId)) row.modules.push(part.moduleId);
      rows.set(key, row);
    }
    return [...rows.values()];
  }
  function frontCutParts(project, slideSettings) {
    if (!(project.modules || []).some((module) => module.combina?.fronts)) return [];
    return collectCombinas(project.modules, project.combinaVoids).flatMap((group) => combinaFrontParts(group, project, slideSettings)).filter((part) => part.cut);
  }
  function combinaFrontNotes(group, project) {
    const plan = planCombinaFronts(group);
    if (!plan) return [];
    const { inner } = frontMaterials(plan.settings, project), notes = [...plan.notes, ...combinaHinges(group, project, plan).notes];
    for (const module of group.modules) {
      if (!innerSets(module).length) continue;
      const front = moduleFront(module), depth = module.depth_mm - backDepthAllowance(project, module);
      if (front && ["doors", "joined"].includes(front.kind)) notes.push({ moduleId: module.id, text: "\u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u043C \u044F\u0449\u0438\u043A\u0430\u043C \u043D\u0443\u0436\u043D\u044B \u043F\u0435\u0442\u043B\u0438 \u0431\u0435\u0437 \u0437\u0430\u0445\u043E\u0434\u0430 \u0434\u0432\u0435\u0440\u0438 \u0432 \u043F\u0440\u043E\u0451\u043C (155\xB0) \u0438\u043B\u0438 \u0444\u0430\u043B\u044C\u0448\u043F\u0430\u043D\u0435\u043B\u044C \u0443 \u043F\u0435\u0442\u0435\u043B\u044C." });
      if ((module.drawers || []).some((drawer) => drawer.facadeLink && drawer.depth_mm + inner.thickness_mm > depth))
        notes.push({ moduleId: module.id, text: `\u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0430\u044F \u0438 \u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0439 \u0444\u0430\u0441\u0430\u0434 ${inner.thickness_mm} \u043C\u043C \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u044E\u0442\u0441\u044F \u0432 \u0433\u043B\u0443\u0431\u0438\u043D\u0443 ${round1(depth)} \u043C\u043C.` });
    }
    return notes;
  }

  // src/renderers/combina-fronts-svg.js
  var number = (value) => String(round1(value)).replace(".", ",");
  var px = (value) => Math.round(value * 100) / 100;
  function sizeLabel(front, scale) {
    const text3 = `${number(front.w)} \xD7 ${number(front.h)}`, w = front.w * scale, h = front.h * scale;
    const x = px((front.x + front.w / 2) * scale), y = px((front.y + front.h / 2) * scale);
    const length = text3.length * 0.56, flat = Math.min(22, w * 0.92 / length, h * 0.7), upright = Math.min(22, h * 0.92 / length, w * 0.6);
    const turn = flat < 14 && upright > flat, font = turn ? upright : flat;
    if (font < 5) return "";
    return `<text class="cf-size" x="${x}" y="${y}" font-size="${px(font)}" font-weight="700" text-anchor="middle" dominant-baseline="middle" fill="#242a27" stroke="#fffefa" stroke-width="3" paint-order="stroke"${turn ? ` transform="rotate(-90 ${x} ${y})"` : ""}>${text3}</text>`;
  }
  function renderCombinaFrontsSvg(group, { thickness: thickness2 = 17, geometry = null, project = null, interactive = false, selectedId = "", problemIds = /* @__PURE__ */ new Set() } = {}) {
    const plan = planCombinaFronts(group), W2 = Number(group.width), H2 = Number(group.height);
    if (!(W2 > 0 && H2 > 0)) return "";
    const trim = combinaTrimGeometry(group), scale = Math.min(700 / (trim?.width || W2), 670 / (trim?.height || H2));
    const s = (value) => px(value * scale), out = [];
    const box2 = (x, y, w, h, attrs) => `<rect x="${s(x)}" y="${s(y)}" width="${s(Math.max(0, w))}" height="${s(Math.max(0, h))}" ${attrs}/>`;
    const cells = group.columns.flatMap((column) => column.cells);
    for (const cell of cells) {
      const body = cell.bodyHeight ?? cell.height;
      if (cell.module.empty) {
        out.push(box2(cell.x, cell.y, cell.width, body, 'fill="none" stroke="#a3a7aa" stroke-dasharray="4 4"'));
        continue;
      }
      out.push(box2(cell.x, cell.y, cell.width, body, 'fill="#ecebe4" stroke="#8b918b"'));
      if (cell.base_mm) out.push(box2(cell.x, cell.y + body, cell.width, cell.base_mm, 'fill="#cfd2cd" stroke="none"'));
    }
    if (trim) for (const plank of trim.entries) out.push(`<path data-trim="${plank.kind}" d="${trimOutline(plank)}" transform="scale(${scale})" fill="#d9ddde" stroke="#4a5050" stroke-width=".8" vector-effect="non-scaling-stroke"/>`);
    for (const front of plan?.fronts || []) {
      const drawer = front.kind === "drawer";
      out.push(box2(front.x, front.y, front.w, front.h, `data-front="${front.kind}" fill="${drawer ? "#e4eee3" : "#fffefa"}" stroke="#38694e" stroke-width="1.3"`));
      if (front.kind === "door") {
        const edge = front.hinge === "right" ? front.x + front.w : front.x, far = front.hinge === "right" ? front.x : front.x + front.w;
        out.push(`<path data-hinge="${front.hinge}" d="M${s(far)} ${s(front.y)}L${s(edge)} ${s(front.y + front.h / 2)}L${s(far)} ${s(front.y + front.h)}" fill="none" stroke="#9db3a3" stroke-width=".9" stroke-dasharray="6 4"/>`);
      } else if (drawer) out.push(`<path d="M${s(front.x + front.w * 0.38)} ${s(front.y) + 6}H${s(front.x + front.w * 0.62)}" stroke="#38694e" stroke-width="2" stroke-linecap="round"/>`);
    }
    if (project) for (const [front, hinge] of combinaHinges(group, project, plan).hinges) {
      const inset = Math.min(plan.settings.cup_mm, front.w / 2), x = hinge.side === "right" ? front.x + front.w - inset : front.x + inset;
      hinge.marks.forEach((mark, index) => out.push(`<circle data-hinge-cup="${hinge.side}" cx="${s(x)}" cy="${s(front.y + mark)}" r="${px(Math.max(3.2, 17.5 * scale))}" fill="${hinge.bad[index] ? "#f6d5d0" : "#fffefa"}" stroke="${hinge.bad[index] ? "#c0392b" : "#16806f"}" stroke-width="1.5"/>`));
    }
    if (geometry) for (const cell of cells) {
      if (cell.module.empty || !innerSets(cell.module).length) continue;
      let shape;
      try {
        shape = geometry(cell.module)?.facadePlan;
      } catch {
        shape = null;
      }
      for (const front of shape && !shape.error ? shape.fronts : [])
        out.push(box2(cell.x + (front.left ?? shape.left), cell.y + front.top, front.width ?? shape.width, front.height, 'data-front="inner" fill="none" stroke="#b0713a" stroke-width="1.1" stroke-dasharray="3 3"'));
    }
    for (const front of plan?.fronts || []) out.push(sizeLabel(front, scale));
    for (const cell of cells) {
      if (cell.module.empty) continue;
      const id = cell.module.id, active = id === selectedId, bad = problemIds.has(id);
      if (!interactive && !bad) continue;
      out.push(box2(cell.x, cell.y, cell.width, cell.bodyHeight ?? cell.height, `${interactive ? `data-front-cell="${escapeHtml(id)}" tabindex="0" role="button" aria-pressed="${active}" aria-label="\u041A\u043E\u0440\u043F\u0443\u0441 ${escapeHtml(id)}"` : ""} fill="${bad ? "#c0392b" : active ? "#16806f" : "transparent"}" fill-opacity="${bad ? 0.14 : active ? 0.09 : 0}" stroke="${bad ? "#c0392b" : active ? "#16806f" : "none"}" stroke-width="2.4"`));
    }
    const pad = 8, left = s(trim?.left || 0), right = s(trim?.right || 0), top = s(trim?.top || 0);
    return `<svg class="combina-elevation combina-fronts-svg" viewBox="${px(-pad - left)} ${px(-pad - top)} ${px(s(W2) + left + right + 2 * pad)} ${px(s(H2) + top + 2 * pad)}" role="img" aria-label="${escapeHtml(group.name || "\u041A\u043E\u043C\u0431\u0438\u043D\u0430")} \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438">${out.join("")}</svg>`;
  }

  // src/ui/features/trim-fields.js
  var SIDES = [["left", "\u0421\u043B\u0435\u0432\u0430"], ["right", "\u0421\u043F\u0440\u0430\u0432\u0430"]];
  var input = (label, value, attrs) => `<label class="field"><span>${label}</span><input type="number" min="0.1" max="300" step="0.1" value="${escapeHtml(value)}" ${attrs}/></label>`;
  var defaultTrimSide = (type, thickness2 = TRIM_SIDE_DEFAULTS.thickness_mm) => ({
    type,
    ...type === "ear" ? { size_mm: TRIM_SIDE_DEFAULTS.ear_mm } : type === "return" ? { size_mm: TRIM_SIDE_DEFAULTS.return_mm } : {},
    ...type === "return" || type === "panel" ? { thickness_mm: thickness2 } : {}
  });
  var trimSide = (trim, side) => trim[side] ?? { type: "ear", size_mm: trim.side_mm };
  function renderTrimFields(trim) {
    return `<div class="trim-sides">${SIDES.map(([side, label]) => {
      const item2 = trimSide(trim, side);
      return `<fieldset class="trim-side"><legend>${label}</legend>
      <label class="field"><span>\u0427\u0442\u043E \u0437\u0430\u043A\u0440\u044B\u0432\u0430\u0435\u0442 \u0431\u043E\u043A</span><select data-trim-type="${side}">${TRIM_SIDE_TYPES.map(([type, name2]) => `<option value="${type}"${type === item2.type ? " selected" : ""}>${name2}</option>`).join("")}</select></label>
      ${item2.type === "ear" ? input("\u0428\u0438\u0440\u0438\u043D\u0430 \u0443\u0448\u043A\u0430, \u043C\u043C", item2.size_mm, `data-trim-size="${side}:size_mm"`) : ""}
      ${item2.type === "return" ? input("\u0413\u043B\u0443\u0431\u0438\u043D\u0430 \u043F\u043B\u0430\u043D\u043A\u0438, \u043C\u043C", item2.size_mm, `data-trim-size="${side}:size_mm"`) : ""}
      ${item2.type === "return" || item2.type === "panel" ? input("\u0422\u043E\u043B\u0449\u0438\u043D\u0430, \u043C\u043C", item2.thickness_mm, `data-trim-size="${side}:thickness_mm"`) : ""}</fieldset>`;
    }).join("")}</div>
  <label class="checkbox"><input type="checkbox" data-trim-top ${trim.top === false ? "" : "checked"}/> \u041A\u0430\u0440\u043D\u0438\u0437 \u0438\u043B\u0438 \u043F\u043B\u0430\u043D\u043A\u0430 \u0441\u0432\u0435\u0440\u0445\u0443</label>
  ${trim.top === false ? "" : input("\u0412\u044B\u0441\u043E\u0442\u0430 \u0441\u0432\u0435\u0440\u0445\u0443, \u043C\u043C", trim.top_mm, "data-trim-top-size")}`;
  }
  function applyTrimField(trim, el, thickness2) {
    for (const side of ["left", "right"]) if (!trim[side]) trim[side] = trimSide(trim, side);
    if (el.dataset.trimType) {
      trim[el.dataset.trimType] = defaultTrimSide(el.value, thickness2);
      return true;
    }
    if (el.dataset.trimSize) {
      const [side, key] = el.dataset.trimSize.split(":");
      trim[side][key] = el.value === "" ? "" : Number(el.value);
      return false;
    }
    if (el.hasAttribute("data-trim-top")) {
      if (el.checked) {
        delete trim.top;
        if (!(Number(trim.top_mm) > 0)) trim.top_mm = 30;
      } else trim.top = false;
      return true;
    }
    if (el.hasAttribute("data-trim-top-size")) {
      trim.top_mm = el.value === "" ? "" : Number(el.value);
      return false;
    }
    return null;
  }

  // src/ui/features/combina-fronts-wizard.js
  var KINDS = [[null, "\u0411\u0435\u0437 \u0444\u0430\u0441\u0430\u0434\u0430"], ["doors", "\u0414\u0432\u0435\u0440\u0438"], ["drawers", "\u042F\u0449\u0438\u043A\u0438"], ["mixed", "\u0414\u0432\u0435\u0440\u044C \u0438 \u044F\u0449\u0438\u043A\u0438"], ["joined", "\u0414\u0432\u0435\u0440\u044C \u0441\u0432\u0435\u0440\u0445\u0443"]];
  var DRAWERS_MAX = 5;
  var mm2 = (value) => String(round1(value)).replace(".", ",");
  var issues = (items, className) => items.length ? `<ul class="${className}">${items.map((item2) => `<li><b>${escapeHtml(item2.moduleId)}:</b> ${escapeHtml(item2.text)}</li>`).join("")}</ul>` : "";
  var unique = (items) => [...new Map(items.map((item2) => [`${item2.moduleId}|${item2.text}`, item2])).values()];
  function renderFrontPartsTable({ rows, problems = [], notes = [], hinges = [] }, { pdf = false } = {}) {
    if (!rows.length && !problems.length) return "";
    const body = rows.map((row) => `<tr><td>${escapeHtml(row.name)}</td><td>${mm2(row.width_mm)} \xD7 ${mm2(row.height_mm)}</td><td>${row.qty}</td><td>${escapeHtml(row.material)}</td><td>${escapeHtml(row.modules.join(", "))}</td></tr>`).join("");
    const table = `<table class="${pdf ? "pdf-table" : "front-parts-table"}"><thead><tr><th>\u0414\u0435\u0442\u0430\u043B\u044C</th><th>\u0428\u0438\u0440\u0438\u043D\u0430 \xD7 \u0432\u044B\u0441\u043E\u0442\u0430, \u043C\u043C</th><th>\u0428\u0442.</th><th>\u041C\u0430\u0442\u0435\u0440\u0438\u0430\u043B</th><th>\u041A\u043E\u0440\u043F\u0443\u0441</th></tr></thead><tbody>${body}</tbody></table>`;
    const hingeList = hinges.length ? `<p class="${pdf ? "pdf-footer-note" : "combina-note"}">${hinges.map((row) => `${escapeHtml(row.name)}: ${row.qty} \u0448\u0442.`).join("<br>")}</p>` : "";
    const list = hingeList + issues(unique(problems), "front-issues is-error") + issues(unique(notes), "front-issues");
    if (pdf) return `${table}${list}<p class="pdf-footer-note">\u0420\u0430\u0437\u043C\u0435\u0440\u044B \u0433\u043E\u0442\u043E\u0432\u044B\u0445 \u0434\u0435\u0442\u0430\u043B\u0435\u0439, \u043A\u0440\u043E\u043C\u043A\u0430 \u043D\u0435 \u0432\u044B\u0447\u0442\u0435\u043D\u0430.</p>`;
    const count2 = rows.reduce((sum, row) => sum + row.qty, 0);
    return `<details class="front-parts"${problems.length ? " open" : ""}><summary>\u0424\u0430\u0441\u0430\u0434\u044B \u0438 \u043F\u043B\u0430\u043D\u043A\u0438 \xB7 ${count2} \u0448\u0442.</summary><div class="front-parts-scroll">${table}</div>${list}<p class="combina-note">\u0420\u0430\u0437\u043C\u0435\u0440\u044B \u0433\u043E\u0442\u043E\u0432\u044B\u0445 \u0434\u0435\u0442\u0430\u043B\u0435\u0439, \u043A\u0440\u043E\u043C\u043A\u0430 \u043D\u0435 \u0432\u044B\u0447\u0442\u0435\u043D\u0430.</p></details>`;
  }
  function openCombinaFrontsWizard({ documentRef = document, group, project, settings, onApply, onEditBreakdown } = {}) {
    documentRef.querySelector(".combina-fronts-dialog")?.remove();
    const draft = draftCombinaFronts(group), opening = group.dimensionMode === "opening";
    const cells = group.columns.flatMap((column, columnIndex) => [...column.cells].reverse().filter((cell) => !cell.module.empty).map((cell) => ({ ...cell, columnIndex, level: column.cells.length - column.cells.indexOf(cell) })));
    const askOffset = needsAxisOffset(project, settings), offsets = { next: null, last: null };
    const savedOffset = group.modules.flatMap((module) => [module.facadeScheme, ...Object.values(module.openingFacadeSchemes || {})]).map((scheme2) => scheme2?.rows?.filter((row) => row.offset > 0)).find((rows) => rows?.length);
    if (savedOffset) Object.assign(offsets, { next: savedOffset[0].offset, last: savedOffset.at(-1).offset });
    const idPrefix = Date.now().toString(36), previousFocus = documentRef.activeElement;
    let selected = cells[0]?.module.id, result = null, shownHinges = null;
    const thicknessField = (scope, value) => {
      const own = !FRONT_THICKNESSES_MM.includes(value);
      return `<label class="vc-field"><span>\u0422\u043E\u043B\u0449\u0438\u043D\u0430, \u043C\u043C</span><select data-cf-thickness="${scope}">${FRONT_THICKNESSES_MM.map((t) => `<option value="${t}"${t === value ? " selected" : ""}>${t}</option>`).join("")}<option value="own"${own ? " selected" : ""}>\u0414\u0440\u0443\u0433\u0430\u044F</option></select></label>
      ${own ? `<label class="vc-field"><span>\u0421\u0432\u043E\u044F \u0442\u043E\u043B\u0449\u0438\u043D\u0430, \u043C\u043C</span><input type="number" min="1" max="60" step="0.1" value="${escapeHtml(value)}" data-cf-own-thickness="${scope}"></label>` : ""}`;
    };
    const press = (attr, value, label, active, disabled = false) => `<button type="button" ${attr}="${value}" aria-pressed="${active}"${disabled ? " disabled" : ""}>${label}</button>`;
    const dialog = documentRef.createElement("dialog");
    dialog.className = "visual-create-dialog drawer-set-dialog combina-fronts-dialog";
    dialog.setAttribute("aria-labelledby", "combina-fronts-title");
    dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="combina-fronts-title">\u0424\u0430\u0441\u0430\u0434\u044B \u0438\u0437\u0434\u0435\u043B\u0438\u044F</h2><p>${escapeHtml(group.name)} \xB7 ${mm2(group.width)} \xD7 ${mm2(group.height)} \u043C\u043C</p></div>
      <button class="vc-close" type="button" data-cf-close aria-label="\u0417\u0430\u043A\u0440\u044B\u0442\u044C">\xD7</button></header>
    <div class="drawer-set-body">
      <div class="drawer-set-controls">
        <div data-cf-cell></div>
        <details class="vc-advanced"><summary>\u0411\u043E\u043A\u0430 \u0438 \u043A\u0430\u0440\u043D\u0438\u0437</summary><div data-cf-trim></div></details>
        <details class="vc-advanced"><summary>\u041C\u0430\u0442\u0435\u0440\u0438\u0430\u043B \u0438 \u0442\u043E\u043B\u0449\u0438\u043D\u0430 \xB7 <span data-cf-material-title></span></summary><div data-cf-material></div></details>
        <details class="vc-advanced"><summary>\u0417\u0430\u0437\u043E\u0440\u044B \xB7 <span data-cf-gap-title></span></summary><div class="ds-offsets">
          ${[["gap_mm", "\u041C\u0435\u0436\u0434\u0443 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438"], ["side_mm", "\u041E\u0442 \u0431\u043E\u043A\u043E\u0432\u044B\u0445 \u043F\u043B\u0430\u043D\u043E\u043A"], ["top_mm", "\u041E\u0442 \u043A\u0430\u0440\u043D\u0438\u0437\u0430"], ["bottom_mm", "\u0421\u043D\u0438\u0437\u0443"]].map(([key, label]) => `<label class="vc-field"><span>${label}</span><input type="number" min="0" max="50" step="0.1" value="${draft.settings[key]}" data-cf-gap="${key}"></label>`).join("")}
          <p class="vc-hint">\u0413\u0434\u0435 \u043F\u043B\u0430\u043D\u043A\u0438 \u0438\u043B\u0438 \u043A\u0430\u0440\u043D\u0438\u0437\u0430 \u043D\u0435\u0442, \u0444\u0430\u0441\u0430\u0434 \u0438\u0434\u0451\u0442 \u0432\u0440\u043E\u0432\u0435\u043D\u044C \u0441 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u043C.</p></div></details>
      </div>
      <div class="drawer-set-preview" data-cf-preview></div>
      <div class="drawer-set-result" role="status"><div class="vc-errors" data-cf-error hidden></div><div data-cf-note></div></div>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-cf-close>\u041E\u0442\u043C\u0435\u043D\u0430</button><button type="submit" class="button button-primary" data-vc-submit>\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0444\u0430\u0441\u0430\u0434\u044B</button></footer>
  </form>`;
    const q = (selector) => dialog.querySelector(selector);
    const current = () => cells.find((cell) => cell.module.id === selected);
    function renderCell() {
      const cell = current(), { module } = cell, item2 = draft.cells[selected], index = cells.indexOf(cell);
      const drawersOk = moduleSupportsDrawers(module), drawers = item2.kind === "drawers" || item2.kind === "mixed";
      const count2 = drawers ? item2.rows.filter((row) => row.guide).length : 0;
      const leaves = item2.doors ?? autoLeaves(cell.width);
      const above = cells.find((other) => other.columnIndex === cell.columnIndex && other.level === cell.level + 1);
      const existing = innerSets(module).reduce((sum, set) => sum + set.count, 0), innerCount = item2.inner?.count ?? existing;
      const openings = drawerSetOpenings(module, project), scope = item2.inner?.openingIndex ?? innerSets(module)[0]?.openingIndex ?? largestOpening(module, project);
      q("[data-cf-cell]").innerHTML = `<div class="cf-cell">
      <div class="cf-cell-head"><button type="button" class="button button-light" data-cf-step="-1" aria-label="\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0438\u0439 \u043A\u043E\u0440\u043F\u0443\u0441"${index ? "" : " disabled"}>\u2039</button>
        <div><strong>\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${cell.columnIndex + 1} \xB7 \u043A\u043E\u0440\u043F\u0443\u0441 ${cell.level}</strong><small>${escapeHtml(selected)} \xB7 ${mm2(cell.width)} \xD7 ${mm2(module.height_mm)} \u043C\u043C</small></div>
        <button type="button" class="button button-light" data-cf-step="1" aria-label="\u0421\u043B\u0435\u0434\u0443\u044E\u0449\u0438\u0439 \u043A\u043E\u0440\u043F\u0443\u0441"${index < cells.length - 1 ? "" : " disabled"}>\u203A</button></div>
      <div class="vc-field"><span id="cf-kind">\u0427\u0435\u043C \u0437\u0430\u043A\u0440\u044B\u0442\u044C \u0441\u043D\u0430\u0440\u0443\u0436\u0438</span><div class="ds-counts cf-kinds" role="group" aria-labelledby="cf-kind">${KINDS.filter(([kind]) => kind !== "joined" || above).map(([kind, label]) => press("data-cf-kind", kind ?? "", label, item2.kind === kind, !drawersOk && (kind === "drawers" || kind === "mixed"))).join("")}</div></div>
      ${item2.kind === "joined" ? '<p class="vc-hint">\u042D\u0442\u043E\u0442 \u043A\u043E\u0440\u043F\u0443\u0441 \u0437\u0430\u043A\u0440\u043E\u0435\u0442 \u0434\u0432\u0435\u0440\u044C \u043A\u043E\u0440\u043F\u0443\u0441\u0430, \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u0441\u0442\u043E\u0438\u0442 \u0432\u044B\u0448\u0435.</p>' : ""}
      ${item2.kind === "doors" || item2.kind === "mixed" ? `<div class="vc-field"><span id="cf-leaves">\u0421\u0442\u0432\u043E\u0440\u043E\u043A${item2.doors ? "" : " \xB7 \u043F\u043E \u0448\u0438\u0440\u0438\u043D\u0435"}</span><div class="ds-counts cf-four" role="group" aria-labelledby="cf-leaves">${Array.from({ length: FRONT_LEAVES_MAX }, (_, i) => press("data-cf-leaves", i + 1, i + 1, leaves === i + 1)).join("")}</div></div>` : ""}
      ${(item2.kind === "doors" || item2.kind === "mixed") && leaves === 1 ? `<div class="vc-field"><span id="cf-hinge">\u041F\u0435\u0442\u043B\u0438</span><div class="vc-toggle" role="group" aria-labelledby="cf-hinge">${press("data-cf-hinge", "left", "\u0421\u043B\u0435\u0432\u0430", item2.hinge !== "right")}${press("data-cf-hinge", "right", "\u0421\u043F\u0440\u0430\u0432\u0430", item2.hinge === "right")}</div></div>` : ""}
      ${item2.kind === "doors" || item2.kind === "mixed" ? `<div class="vc-field"><span id="cf-hinges">\u041F\u0435\u0442\u0435\u043B\u044C Blum \u043D\u0430 \u0434\u0432\u0435\u0440\u044C<small data-cf-hinge-mode></small></span><div class="ds-counts cf-six" role="group" aria-labelledby="cf-hinges">${press("data-cf-hinges", "auto", "\u0410\u0432\u0442\u043E", !item2.hinges)}${Array.from({ length: HINGES_MAX - 1 }, (_, i) => press("data-cf-hinges", i + 2, i + 2, (item2.hinges?.count ?? item2.hinges?.marks_mm?.length) === i + 2)).join("")}</div></div>
        <div class="ds-heights" data-cf-hinge-marks></div>` : ""}
      ${drawers ? `<div class="vc-field"><span id="cf-drawers">\u0421\u043A\u043E\u043B\u044C\u043A\u043E \u044F\u0449\u0438\u043A\u043E\u0432</span><div class="ds-counts" role="group" aria-labelledby="cf-drawers">${Array.from({ length: DRAWERS_MAX }, (_, i) => press("data-cf-drawers", i + 1, i + 1, count2 === i + 1)).join("")}</div></div>
        <div class="ds-heights">${item2.rows.map((row, i) => `<label class="vc-field"><span>${row.guide ? `\u0424\u0430\u0441\u0430\u0434 \u044F\u0449\u0438\u043A\u0430 ${item2.rows.slice(0, i + 1).filter((r) => r.guide).length}` : i ? "\u0413\u043B\u0443\u0445\u043E\u0439 \u0444\u0430\u0441\u0430\u0434" : "\u0414\u0432\u0435\u0440\u044C"}<small data-cf-auto="${i}"></small></span><input type="number" min="0.1" step="0.1" data-cf-height="${i}"></label>`).join("")}</div>` : ""}
      ${!drawers && drawersOk ? `<div class="vc-field"><span id="cf-inner">\u0412\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0435 \u044F\u0449\u0438\u043A\u0438 \u0437\u0430 \u0434\u0432\u0435\u0440\u044C\u044E</span><div class="ds-counts cf-six" role="group" aria-labelledby="cf-inner">${Array.from({ length: DRAWERS_MAX + 1 }, (_, i) => press("data-cf-inner", i, i || "\u041D\u0435\u0442", innerCount === i)).join("")}</div></div>
        ${innerCount && openings.length > 1 ? `<label class="vc-field"><span>\u0412 \u043A\u0430\u043A\u043E\u043C \u043F\u0440\u043E\u0451\u043C\u0435</span><select data-cf-opening>${openings.map((o) => `<option value="${o.index}"${o.index === scope ? " selected" : ""}>\u041F\u0440\u043E\u0451\u043C ${o.index + 1} \u0441\u0432\u0435\u0440\u0445\u0443 \xB7 ${mm2(o.clearance)} \u043C\u043C</option>`).join("")}</select></label>` : ""}
        ${item2.inner?.count ? `<div class="ds-gaps">${[["top", "\u041D\u0430\u0434 \u0432\u0435\u0440\u0445\u043D\u0438\u043C"], ["gap", "\u041C\u0435\u0436\u0434\u0443"], ["bottom", "\u041F\u043E\u0434 \u043D\u0438\u0436\u043D\u0438\u043C"]].map(([key, label]) => `<label class="vc-field"><span>${label}</span><input type="number" min="0" step="0.1" value="${item2.inner.gaps[key]}" data-cf-inner-gap="${key}"></label>`).join("")}</div>` : ""}` : ""}
      ${askOffset && (drawers || item2.inner?.count) ? `<div class="ds-offsets"><label class="vc-field"><span>\u041E\u0441\u044C \u043E\u0442 \u043D\u0438\u0437\u0430 \u0444\u0430\u0441\u0430\u0434\u0430, \u043C\u043C</span><input type="number" min="0.1" step="0.1" value="${offsets.next ?? ""}" data-cf-offset="next"></label><label class="vc-field"><span>\u0423 \u043D\u0438\u0436\u043D\u0435\u0433\u043E \u0444\u0430\u0441\u0430\u0434\u0430, \u043C\u043C</span><input type="number" min="0.1" step="0.1" value="${offsets.last ?? ""}" data-cf-offset="last"></label><p class="vc-hint">\u0414\u043B\u044F \u044D\u0442\u043E\u0439 \u0441\u0438\u0441\u0442\u0435\u043C\u044B \u0432\u043E\u0437\u044C\u043C\u0438\u0442\u0435 \u043E\u0442\u0441\u0442\u0443\u043F\u044B \u0438\u0437 \u0447\u0435\u0440\u0442\u0435\u0436\u0430 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439.</p></div>` : ""}
    </div>`;
    }
    function renderTrim() {
      q("[data-cf-trim]").innerHTML = opening ? `<p class="vc-hint">\u0420\u0430\u0437\u043C\u0435\u0440 \u0438\u0437\u0434\u0435\u043B\u0438\u044F \u0437\u0430\u0434\u0430\u043D \u043F\u043E \u043F\u0440\u043E\u0451\u043C\u0443. \u0415\u0441\u043B\u0438 \u043F\u043E\u043C\u0435\u043D\u044F\u0442\u044C \u043F\u043B\u0430\u043D\u043A\u0438, \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0441\u044F \u0448\u0438\u0440\u0438\u043D\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u0431\u043E\u043A\u0430 \u0438 \u043A\u0430\u0440\u043D\u0438\u0437 \u043D\u0430\u0441\u0442\u0440\u0430\u0438\u0432\u0430\u044E\u0442\u0441\u044F \u0432 \xAB\u0420\u0430\u0437\u0431\u0438\u0432\u043A\u0435\xBB.</p><button type="button" class="button button-light" data-cf-breakdown>\u041E\u0442\u043A\u0440\u044B\u0442\u044C \xAB\u0420\u0430\u0437\u0431\u0438\u0432\u043A\u0443\xBB</button>` : `<label class="vc-check"><input type="checkbox" data-cf-trim-on ${draft.trim ? "checked" : ""}> \u0417\u0430\u043A\u0440\u044B\u0432\u043D\u044B\u0435 \u043F\u043B\u0430\u043D\u043A\u0438</label>${draft.trim ? renderTrimFields(draft.trim) : ""}`;
    }
    function renderMaterial() {
      const { outer, inner } = draft.settings;
      const cut = (scope, checked) => `<label class="vc-check"><input type="checkbox" data-cf-cut="${scope}" ${checked ? "checked" : ""}> \u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u0432 \u0440\u0430\u0441\u043A\u0440\u043E\u0439 \u0438 \u043D\u0435\u0441\u0442\u0438\u043D\u0433</label>`;
      q("[data-cf-material]").innerHTML = `<fieldset class="trim-side"><legend>\u0412\u043D\u0435\u0448\u043D\u0438\u0435 \u0444\u0430\u0441\u0430\u0434\u044B \u0438 \u043F\u043B\u0430\u043D\u043A\u0438</legend>
        <label class="vc-field"><span>\u041C\u0430\u0442\u0435\u0440\u0438\u0430\u043B</span><input type="text" maxlength="60" value="${escapeHtml(outer.name)}" data-cf-name="outer"></label>${thicknessField("outer", outer.thickness_mm)}
        <label class="vc-field"><span>\u0426\u0435\u043D\u0442\u0440 \u0447\u0430\u0448\u043A\u0438 \u043F\u0435\u0442\u043B\u0438 \u043E\u0442 \u043A\u0440\u0430\u044F, \u043C\u043C</span><input type="number" min="19" max="30" step="0.5" value="${draft.settings.cup_mm}" data-cf-cup></label>${cut("outer", outer.cut)}</fieldset>
      <fieldset class="trim-side"><legend>\u0412\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0435 \u0444\u0430\u0441\u0430\u0434\u044B \u044F\u0449\u0438\u043A\u043E\u0432</legend>
        <label class="vc-field"><span>\u041C\u0430\u0442\u0435\u0440\u0438\u0430\u043B</span><select data-cf-inner-mode>${[["body", `\u041A\u0430\u043A \u043A\u043E\u0440\u043F\u0443\u0441 \xB7 \u041B\u0414\u0421\u041F ${mm2(project.materialThickness_mm)} \u043C\u043C`], ["outer", "\u041A\u0430\u043A \u0432\u043D\u0435\u0448\u043D\u0438\u0435 \u0444\u0430\u0441\u0430\u0434\u044B"], ["own", "\u041E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439"]].map(([mode, label]) => `<option value="${mode}"${mode === inner.mode ? " selected" : ""}>${label}</option>`).join("")}</select></label>
        ${inner.mode === "own" ? `<label class="vc-field"><span>\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435</span><input type="text" maxlength="60" value="${escapeHtml(inner.name)}" data-cf-name="inner"></label>${thicknessField("inner", inner.thickness_mm)}${cut("inner", inner.cut)}` : inner.mode === "body" ? '<p class="vc-hint">\u041F\u043E\u043F\u0430\u0434\u0443\u0442 \u0432 \u0440\u0430\u0441\u043A\u0440\u043E\u0439 \u0432\u043C\u0435\u0441\u0442\u0435 \u0441 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u043C.</p>' : ""}</fieldset>`;
    }
    function update() {
      const { settings: rules } = draft;
      q("[data-cf-material-title]").textContent = `${mm2(rules.outer.thickness_mm)} \u043C\u043C`;
      q("[data-cf-gap-title]").textContent = `${mm2(rules.gap_mm)} \u043C\u043C`;
      const wantsOffsets = askOffset && Object.values(draft.cells).some((cell) => cell.kind === "drawers" || cell.kind === "mixed" || cell.inner?.count);
      result = buildCombinaFronts(project, group.id, draft, settings, {
        idPrefix,
        offsets: wantsOffsets && offsets.next > 0 ? { next: offsets.next, last: offsets.last ?? offsets.next, edited: offsets.edited } : null
      });
      const errors = wantsOffsets && !(offsets.next > 0) ? [{ moduleId: selected, text: "\u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u043E\u0442\u0441\u0442\u0443\u043F \u043E\u0441\u0438 \u0438\u0437 \u0447\u0435\u0440\u0442\u0435\u0436\u0430 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439." }] : unique(result.errors);
      result.blocked = errors.length > 0;
      q("[data-cf-preview]").innerHTML = renderCombinaFrontsSvg(result.group, {
        thickness: project.materialThickness_mm,
        project,
        interactive: true,
        selectedId: selected,
        problemIds: new Set(errors.map((error) => error.moduleId)),
        geometry: (module) => moduleGeometry(module, project, settings)
      });
      const rows = result.plan.schemes.get(selected)?.rows;
      dialog.querySelectorAll("[data-cf-height]").forEach((input2) => {
        const row = rows?.[Number(input2.dataset.cfHeight)];
        if (row && input2 !== documentRef.activeElement) input2.value = row.height;
        if (row) q(`[data-cf-auto="${input2.dataset.cfHeight}"]`).textContent = row.locked ? "" : " \xB7 \u0430\u0432\u0442\u043E";
      });
      const hinges = combinaHinges(result.group, project, result.plan);
      renderHinges(hinges);
      q("[data-cf-error]").hidden = !errors.length;
      q("[data-cf-error]").innerHTML = issues(errors, "front-issues");
      const parts = summarizeFrontParts(combinaFrontParts(result.group, project, settings));
      q("[data-cf-note]").innerHTML = issues(unique([...replacements(), ...combinaFrontNotes(result.group, project)]), "front-issues") + renderFrontPartsTable({ rows: parts, hinges: hinges.rows });
      q("[data-vc-submit]").disabled = result.blocked;
    }
    function renderHinges({ hinges }) {
      const host = q("[data-cf-hinge-marks]");
      if (!host) return;
      const leaves = [...hinges].filter(([front2]) => front2.moduleId === selected), [first] = leaves;
      q("[data-cf-hinge-mode]").textContent = !first ? "" : first[1].manual ? " \xB7 \u0432\u0440\u0443\u0447\u043D\u0443\u044E" : draft.cells[selected].hinges ? "" : ` \xB7 ${first[1].marks.length} \u0448\u0442.`;
      if (!first) {
        host.innerHTML = "";
        return;
      }
      const [front, hinge] = first, differs = leaves.some(([, other]) => other.signed.join() !== hinge.signed.join());
      if (host.contains(documentRef.activeElement)) return;
      shownHinges = { signed: hinge.signed, height: front.h };
      host.innerHTML = `${hinge.marks.map((mark, index) => {
        const { from, offset } = hingeMeasure(mark, front.h);
        return `<label class="vc-field"><span>\u041F\u0435\u0442\u043B\u044F ${index + 1}<small> \xB7 \u043E\u0442 ${from === "top" ? "\u0432\u0435\u0440\u0445\u0430" : "\u043D\u0438\u0437\u0430"}, \u043C\u043C</small></span><input type="number" min="1" step="10" value="${offset}" data-cf-hinge-mark="${index}" data-from="${from}"${hinge.bad[index] ? ' aria-invalid="true"' : ""}></label>`;
      }).join("")}
      ${differs ? '<p class="vc-hint">\u0423 \u0441\u0442\u0432\u043E\u0440\u043E\u043A \u0440\u0430\u0437\u043D\u044B\u0435 \u043F\u043E\u043B\u043A\u0438, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u043F\u0435\u0442\u043B\u0438 \u0441\u0442\u043E\u044F\u0442 \u043F\u043E-\u0440\u0430\u0437\u043D\u043E\u043C\u0443. \u041F\u043E\u043A\u0430\u0437\u0430\u043D\u0430 \u043F\u0435\u0440\u0432\u0430\u044F \u0441\u0442\u0432\u043E\u0440\u043A\u0430, \u0440\u0443\u0447\u043D\u043E\u0439 \u0440\u0430\u0437\u043C\u0435\u0440 \u043F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u0441\u044F \u043A\u043E \u0432\u0441\u0435\u043C.</p>' : ""}`;
    }
    function replacements() {
      return cells.flatMap(({ module }) => {
        const before = module.drawers || [], after = new Set((result.modules.find((item2) => item2.id === module.id)?.drawers || []).map((drawer) => drawer.id));
        const lost = before.filter((drawer) => !after.has(drawer.id)).length;
        return lost ? [{ moduleId: module.id, text: `\u043F\u0440\u0435\u0436\u043D\u0438\u0435 \u044F\u0449\u0438\u043A\u0438 \u0431\u0443\u0434\u0443\u0442 \u0437\u0430\u043C\u0435\u043D\u0435\u043D\u044B \u0438\u043B\u0438 \u0443\u0434\u0430\u043B\u0435\u043D\u044B: ${lost}.` }] : [];
      });
    }
    function setThickness(scope, value) {
      const before = draft.settings[scope].thickness_mm;
      draft.settings[scope].thickness_mm = value;
      if (scope !== "outer" || opening || !draft.trim) return;
      for (const side of ["left", "right"]) if (draft.trim[side]?.thickness_mm === before) draft.trim[side].thickness_mm = value;
      renderTrim();
    }
    const refresh = () => {
      renderCell();
      update();
    };
    const select = (id) => {
      selected = id;
      refresh();
    };
    const close = () => {
      if (dialog.open) dialog.close();
      else dialog.remove();
    };
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        close();
        return;
      }
      const target = event.target.closest("button,[data-front-cell]");
      if (!target) return;
      const data = target.dataset, item2 = draft.cells[selected];
      if (target.hasAttribute("data-cf-close")) close();
      else if (target.hasAttribute("data-cf-breakdown")) {
        close();
        onEditBreakdown?.();
      } else if (data.frontCell) select(data.frontCell);
      else if (data.cfStep) select(cells[cells.indexOf(current()) + Number(data.cfStep)].module.id);
      else if (data.cfKind !== void 0) {
        const kind = data.cfKind || null;
        if (kind === item2.kind) return;
        item2.kind = kind;
        if (kind === "drawers" || kind === "mixed") {
          item2.rows = drawerRows(kind, item2.rows?.filter((row) => row.guide).length || (kind === "mixed" ? 2 : 3));
          item2.inner = null;
        }
        refresh();
      } else if (data.cfLeaves) {
        item2.doors = Number(data.cfLeaves);
        refresh();
      } else if (data.cfHinge) {
        item2.hinge = data.cfHinge;
        refresh();
      } else if (data.cfHinges) {
        if (data.cfHinges === "auto") delete item2.hinges;
        else item2.hinges = { count: Number(data.cfHinges) };
        refresh();
      } else if (data.cfDrawers) {
        item2.rows = drawerRows(item2.kind, Number(data.cfDrawers));
        refresh();
      } else if (data.cfInner !== void 0) {
        item2.inner = { count: Number(data.cfInner), gaps: item2.inner?.gaps ?? { ...INNER_GAPS }, openingIndex: item2.inner?.openingIndex ?? null };
        refresh();
      }
    });
    dialog.addEventListener("keydown", (event) => {
      const cell = event.target.closest?.("[data-front-cell]");
      if (cell && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        select(cell.dataset.frontCell);
      }
    });
    const onField = (event) => {
      const el = event.target, data = el.dataset, value = el.valueAsNumber, item2 = draft.cells[selected], rules = draft.settings;
      const typing = event.type === "input" && (el.type === "number" || el.type === "text");
      const choosing = event.type === "change" && !(el.type === "number" || el.type === "text");
      if (!typing && !choosing) return;
      if (el.hasAttribute("data-cf-trim-on")) {
        draft.trim = el.checked ? sanitizeCombinaTrim({ enabled: true, left: { type: "ear" }, right: { type: "ear" }, top: false, mode: group.differentHeights ? "stepped" : "straight" }) : null;
        renderTrim();
      } else if (el.closest("[data-cf-trim]")) {
        const again = draft.trim && applyTrimField(draft.trim, el, rules.outer.thickness_mm);
        if (again) renderTrim();
      } else if (data.cfHeight !== void 0) {
        if (!(value > 0)) return;
        (result.plan.schemes.get(selected)?.rows || []).forEach((row, i) => {
          if (item2.rows[i]) item2.rows[i].height = row.height;
        });
        setFrontHeight(item2, Number(data.cfHeight), value);
      } else if (data.cfHingeMark !== void 0) {
        if (!(value > 0 && value < shownHinges.height)) return;
        const marks = [...shownHinges.signed];
        marks[Number(data.cfHingeMark)] = data.from === "top" ? round1(value) : -round1(value);
        shownHinges.signed = marks;
        item2.hinges = { marks_mm: marks };
        dialog.querySelectorAll("[data-cf-hinges]").forEach((button2) => button2.setAttribute("aria-pressed", String(Number(button2.dataset.cfHinges) === marks.length)));
      } else if (data.cfOffset) {
        offsets[data.cfOffset] = value > 0 ? value : null;
        offsets.edited = true;
      } else if (data.cfOpening !== void 0) {
        item2.inner = { count: item2.inner?.count ?? innerSets(current().module).reduce((sum, set) => sum + set.count, 0), gaps: item2.inner?.gaps ?? { ...INNER_GAPS }, openingIndex: Number(el.value) };
        renderCell();
      } else if (data.cfInnerGap) {
        if (!(value >= 0)) return;
        item2.inner.gaps[data.cfInnerGap] = value;
      } else if (data.cfGap) {
        if (!(value >= 0 && value <= 50)) return;
        rules[data.cfGap] = round1(value);
      } else if (data.cfCup !== void 0) {
        if (!(value >= 19 && value <= 30)) return;
        rules.cup_mm = round1(value);
      } else if (data.cfName) rules[data.cfName].name = el.value;
      else if (data.cfThickness) {
        setThickness(data.cfThickness, el.value === "own" ? 20 : Number(el.value));
        renderMaterial();
      } else if (data.cfOwnThickness) {
        if (!(value > 0 && value <= 60)) return;
        setThickness(data.cfOwnThickness, value);
      } else if (data.cfInnerMode !== void 0) {
        rules.inner.mode = el.value;
        renderMaterial();
      } else if (data.cfCut) rules[data.cfCut].cut = el.checked;
      else return;
      update();
    };
    dialog.addEventListener("input", onField);
    dialog.addEventListener("change", onField);
    dialog.addEventListener("focusout", (event) => {
      if (event.target.dataset?.cfHeight !== void 0 || event.target.dataset?.cfHingeMark !== void 0) setTimeout(() => {
        if (dialog.isConnected) update();
      });
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      previousFocus?.focus?.();
    });
    q("form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!result || result.blocked) return;
      onApply?.(result);
      close();
    });
    renderTrim();
    renderMaterial();
    documentRef.body.append(dialog);
    refresh();
    dialog.showModal();
    q('[data-cf-kind][aria-pressed="true"]')?.focus({ preventScroll: true });
    return dialog;
  }

  // src/exports/fronts-sheet.js
  var W = 420;
  var H = 297;
  var M = 8;
  var HEAD = 58;
  var GAP = 8;
  var AREA = { x: M + 5, y: M + HEAD + 5, w: W - 2 * M - 10, h: H - 2 * M - HEAD - 14 };
  var SCALES = [5, 10, 15, 20, 25, 30, 40];
  var DIM = 6.5;
  var TEXT = 3.4;
  var BLUE = "#1583b8";
  var f = (value) => Math.round(value * 100) / 100;
  var sheetNumber = (value, unit) => String(Math.round((unit === "mm" ? value : value / 10) * 100) / 100).replace(".", ",");
  function frontSheetItems(parts) {
    const items = /* @__PURE__ */ new Map(), counts = { \u0424: 0, \u041F: 0 };
    for (const part of parts) {
      const marks = part.hinge?.marks ?? [], plank = part.scope === "trim";
      const name2 = part.name.replace(/ \d+$/, "").replace(/, петли .*/, "");
      const key = [part.material, name2, part.width_mm, part.height_mm, part.hinge?.side, ...marks].join("|");
      let item2 = items.get(key);
      if (!item2) {
        const letter = plank ? "\u041F" : "\u0424";
        item2 = {
          code: `${letter}${counts[letter] += 1}`,
          name: name2,
          plank,
          material: part.material,
          // Планки на листе лежат: так они не занимают целую страницу.
          w: plank ? Math.max(part.width_mm, part.height_mm) : part.width_mm,
          h: plank ? Math.min(part.width_mm, part.height_mm) : part.height_mm,
          side: part.hinge?.side ?? null,
          marks,
          bad: part.hinge?.bad ?? [],
          qty: 0,
          modules: [],
          fronts: []
        };
        items.set(key, item2);
      }
      item2.qty += part.qty;
      if (!item2.modules.includes(part.moduleId)) item2.modules.push(part.moduleId);
      if (part.front) item2.fronts.push(part.front);
    }
    return [...items.values()];
  }
  function hingeLevels(item2) {
    const levels = { top: 0, bottom: 0 };
    const measures = item2.marks.map((mark) => ({ mark, ...hingeMeasure(mark, item2.h) }));
    for (const from of ["top", "bottom"]) measures.filter((m) => m.from === from).sort((a, b) => a.offset - b.offset).forEach((m) => {
      m.level = levels[from] += 1;
    });
    return { measures, depth: Math.max(levels.top, levels.bottom) * DIM };
  }
  var textWidth = (text3, size) => String(text3).length * size * 0.56;
  var captionLines = (item2) => [`${item2.code} \xB7 ${item2.qty} \u0448\u0442.`, item2.name, item2.modules.length > 4 ? `${item2.modules.slice(0, 4).join(", ")}\u2026` : item2.modules.join(", ")];
  function box(item2, scale) {
    const w = item2.w / scale, h = item2.h / scale, left = item2.side === "left" ? hingeLevels(item2).depth : 0, right = item2.side === "right" ? hingeLevels(item2).depth : 0;
    const before = item2.side === "right" ? DIM + 2 : left + 2, after = item2.side === "right" ? right + 2 : DIM + 2;
    const caption = Math.max(...captionLines(item2).map((line2, index) => textWidth(line2, index ? 2.6 : TEXT)));
    const inner = before + w + after, width = Math.max(inner, caption + 2);
    return { item: item2, w, h, x0: before + (width - inner) / 2, width, height: h + 22 };
  }
  function pack(items, scale) {
    const boxes = items.map((item2) => box(item2, scale)).sort((a, b) => Number(a.item.plank) - Number(b.item.plank) || b.height - a.height);
    if (boxes.some((b) => b.width > AREA.w || b.height > AREA.h)) return null;
    const pages = [];
    let page = null, shelf = null, column = null;
    for (const b of boxes) {
      if (column && b.width <= column.width + 4 && column.used + GAP / 2 + b.height <= shelf.height && column.x + b.width <= AREA.w) {
        page.push({ ...b, x: column.x, y: shelf.y + column.used + GAP / 2 });
        column.used += GAP / 2 + b.height;
        column.width = Math.max(column.width, b.width);
        continue;
      }
      let x = column ? column.x + column.width + GAP : 0;
      if (!shelf || x + b.width > AREA.w || b.height > shelf.height) {
        const y = shelf ? shelf.y + shelf.height + GAP : 0;
        if (!page || y + b.height > AREA.h) {
          pages.push(page = []);
          shelf = { y: 0, height: b.height };
        } else shelf = { y, height: b.height };
        x = 0;
      }
      page.push({ ...b, x, y: shelf.y });
      column = { x, width: b.width, used: b.height };
    }
    return pages;
  }
  function layout(items) {
    let best = null;
    for (const scale of SCALES) {
      const pages = pack(items, scale);
      if (!pages) continue;
      if (pages.length === 1) return best && scale > 25 ? best : { scale, pages };
      if (scale <= 20 && (!best || pages.length < best.pages.length)) best = { scale, pages };
      if (scale >= 25 && best) return best;
    }
    return best ?? { scale: 0, pages: [] };
  }
  var line = (x1, y1, x2, y2, { width = 0.2, color: color2 = "#111" } = {}) => `<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="${color2}" stroke-width="${width}"/>`;
  var text = (x, y, value, { size = TEXT, anchor = "middle", weight = 400, fill = "#111", turn = false } = {}) => `<text x="${f(x)}" y="${f(y)}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" fill="${fill}"${turn ? ` transform="rotate(-90 ${f(x)} ${f(y)})"` : ""}>${escapeHtml(value)}</text>`;
  var tick = (x, y) => line(x - 0.9, y + 0.9, x + 0.9, y - 0.9, { width: 0.35 });
  function dimV(x, y1, y2, value, fromX) {
    return line(fromX, y1, x - Math.sign(fromX - x) * 1.2, y1) + line(fromX, y2, x - Math.sign(fromX - x) * 1.2, y2) + line(x, y1, x, y2) + tick(x, y1) + tick(x, y2) + (textWidth(value, TEXT) + 0.6 > y2 - y1 ? text(x + Math.sign(x - fromX) * 1.2, (y1 + y2) / 2 + 1.2, value, { anchor: x > fromX ? "start" : "end" }) : text(x - 1, (y1 + y2) / 2, value, { turn: true }));
  }
  function drawItem({ item: item2, w, h, x0, x, y }, scale, options) {
    const left = AREA.x + x + x0, top = AREA.y + y + 1, right = left + w, bottom = top + h, out = [];
    const n = (value) => sheetNumber(value, options.unit), toRight = item2.side === "right";
    out.push(`<rect data-sheet-front="${item2.code}" x="${f(left)}" y="${f(top)}" width="${f(w)}" height="${f(h)}" fill="#fff" stroke="#111" stroke-width=".35"/>`);
    const edge = toRight ? right : left, cup = Math.min(options.cup / scale, w / 2), cx = toRight ? right - cup : left + cup;
    for (const { mark, from, offset, level } of hingeLevels(item2).measures) {
      const cy = top + mark / scale, at = edge + (toRight ? 1 : -1) * level * DIM;
      out.push(`<circle data-sheet-hinge="${item2.side}" cx="${f(cx)}" cy="${f(cy)}" r="${f(Math.max(0.9, 17.5 / scale))}" fill="none" stroke="${item2.bad[item2.marks.indexOf(mark)] ? "#c0392b" : "#111"}" stroke-width=".3"/>`);
      out.push(dimV(at, from === "top" ? top : cy, from === "top" ? cy : bottom, n(offset), edge));
    }
    out.push(dimV(toRight ? left - DIM : right + DIM, top, bottom, n(item2.h), toRight ? left : right));
    const dimY = bottom + 5.5;
    out.push(line(left, bottom, left, dimY + 1.2), line(right, bottom, right, dimY + 1.2), line(left, dimY, right, dimY), tick(left, dimY), tick(right, dimY));
    const label = n(item2.w), fits2 = textWidth(label, TEXT) < w - 1;
    out.push(fits2 ? text((left + right) / 2, dimY - 1, label) : text(right + 1.8, dimY + 1.2, label, { anchor: "start" }));
    captionLines(item2).forEach((value, index) => out.push(text((left + right) / 2, dimY + 5 + index * 3.6 + (index ? 0.4 : 0), value, index ? { size: 2.6, fill: "#555" } : { weight: 700, size: TEXT })));
    if (options.grain && !item2.plank && w > 8 && h > 10) {
      const mx = (left + right) / 2, my = top + h / 2;
      for (let i = -1.5; i <= 1.5; i += 1) out.push(line(mx + i * 1.3, my - 2.4, mx + i * 1.3, my + 2.4, { width: 0.3, color: BLUE }));
      if (w > 21 && h > 16) out.push(text(mx, my + 5.4, "\u0442\u0435\u043A\u0441\u0442\u0443\u0440\u0430 \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435", { size: 2, fill: BLUE }));
    }
    return out.join("");
  }
  function scheme(group, items, x, y, w, h) {
    const k = Math.min(w / group.width, h / group.height), dx = x + (w - group.width * k) / 2, out = [];
    out.push(`<rect x="${f(dx)}" y="${f(y)}" width="${f(group.width * k)}" height="${f(group.height * k)}" fill="#f3f3f0" stroke="#999" stroke-width=".2"/>`);
    for (const item2 of items) for (const front of item2.fronts) {
      const fw = front.w * k, fh = front.h * k, size = Math.min(3, fw * 0.4, fh * 0.75);
      out.push(`<rect x="${f(dx + front.x * k)}" y="${f(y + front.y * k)}" width="${f(fw)}" height="${f(fh)}" fill="#fff" stroke="#111" stroke-width=".25"/>`);
      out.push(text(dx + (front.x + front.w / 2) * k, y + (front.y + front.h / 2) * k + size * 0.35, item2.code, { size: f(size), weight: 700 }));
    }
    return out.join("");
  }
  var cutText = (value, limit) => value.length > limit ? `${value.slice(0, limit - 1)}\u2026` : value;
  function buildFrontsSheet(group, project, slideSettings, options = {}) {
    const plan = planCombinaFronts(group);
    if (!plan) return { pages: [], items: [] };
    const saved = { ...plan.settings.sheet, ...options }, sheet = sanitizeFrontSheet(saved), unit = sheet.unit ?? "cm", grain = sheet.grain !== false;
    const parts = combinaFrontParts(group, project, slideSettings), items = frontSheetItems(parts);
    const hingeRows = summarizeHinges(new Map(parts.filter((part) => part.hinge).map((part) => [part.id, part.hinge])));
    const sheets = [...new Set(items.map((item2) => item2.material))].flatMap((material) => {
      const own = items.filter((item2) => item2.material === material), { scale, pages: pages2 } = layout(own);
      return pages2.map((placed) => ({ material, scale, placed, own }));
    });
    const title = sheet.title ?? group.name, projectName = String(project.projectName || "").trim();
    const pages = sheets.map(({ material, scale, placed, own }, index) => {
      const out = [`<rect x="${M}" y="${M}" width="${W - 2 * M}" height="${H - 2 * M}" fill="none" stroke="#111" stroke-width=".5"/>`, line(M, M + HEAD, W - M, M + HEAD)];
      out.push(scheme(group, items, M + 4, M + 4, 92, HEAD - 8));
      out.push(text(210, M + 13, cutText(title, 40), { size: 8, weight: 700 }));
      if (projectName && projectName !== title) out.push(text(210, M + 21, cutText(projectName, 60), { size: 4.6 }));
      out.push(`<rect x="112" y="${M + 25}" width="196" height="${sheet.note ? 18 : 11}" fill="none" stroke="#111" stroke-width=".3"/>`, text(210, M + 32.5, cutText(material, 60), { size: 5.4, weight: 700 }));
      if (sheet.note) out.push(text(210, M + 39.5, cutText(sheet.note, 90), { size: 4 }));
      const doors = own.some((item2) => item2.marks.length);
      if (doors) out.push(
        text(210, M + 49, `\u0412\u0438\u0434 \u0441 \u043B\u0438\u0446\u0430. \u0427\u0430\u0448\u043A\u0438 \xD835 \u0441\u0432\u0435\u0440\u043B\u044F\u0442 \u0441 \u043E\u0431\u0440\u0430\u0442\u043D\u043E\u0439 \u0441\u0442\u043E\u0440\u043E\u043D\u044B, \u0446\u0435\u043D\u0442\u0440 ${sheetNumber(plan.settings.cup_mm, unit)} ${unit === "mm" ? "\u043C\u043C" : "\u0441\u043C"} \u043E\u0442 \u043A\u0440\u0430\u044F.`, { size: 3.2 }),
        text(210, M + 54, hingeRows.map((row) => `${row.name}: ${row.qty} \u0448\u0442.`).join("; "), { size: Math.min(3.2, 196 / (hingeRows.map((row) => `${row.name}: ${row.qty} \u0448\u0442.`).join("; ").length * 0.56)) })
      );
      const info = [...sheet.contact ? sheet.contact.split(/\r?\n/).slice(0, 4).map((value) => cutText(value, 46)) : [], `\u0420\u0430\u0437\u043C\u0435\u0440\u044B \u0432 ${unit === "mm" ? "\u043C\u0438\u043B\u043B\u0438\u043C\u0435\u0442\u0440\u0430\u0445" : "\u0441\u0430\u043D\u0442\u0438\u043C\u0435\u0442\u0440\u0430\u0445"}`, `\u041C\u0430\u0441\u0448\u0442\u0430\u0431 1:${scale}`, `\u041B\u0438\u0441\u0442 ${index + 1} \u0438\u0437 ${sheets.length}`];
      info.forEach((value, row) => out.push(text(W - M - 4, M + 8 + row * 5.6, value, { anchor: "end", size: 3.6 })));
      placed.forEach((entry) => out.push(drawItem(entry, scale, { unit, grain, cup: plan.settings.cup_mm })));
      out.push(text(M + 4, H - M - 2.5, "\u0420\u0430\u0437\u043C\u0435\u0440\u044B \u0433\u043E\u0442\u043E\u0432\u044B\u0445 \u0434\u0435\u0442\u0430\u043B\u0435\u0439, \u043A\u0440\u043E\u043C\u043A\u0430 \u043D\u0435 \u0432\u044B\u0447\u0442\u0435\u043D\u0430.", { anchor: "start", size: 2.8, fill: "#555" }));
      return `<svg class="fronts-sheet" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="\u041B\u0438\u0441\u0442 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 ${index + 1}" font-family="Arial, sans-serif" stroke-linecap="round"><rect width="${W}" height="${H}" fill="#fff"/><g stroke="none" fill="none">${out.join("")}</g></svg>`;
    });
    return { pages, items, hingeRows };
  }
  function renderFrontsSheetHtml(pages, title = "\u041B\u0438\u0441\u0442 \u0444\u0430\u0441\u0430\u0434\u043E\u0432") {
    return `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>@page{size:A3 landscape;margin:0}*{box-sizing:border-box}html,body{margin:0}section{width:420mm;height:296.5mm;overflow:hidden;break-after:page}section:last-child{break-after:auto}svg{display:block;width:100%;height:100%}</style></head><body>${pages.map((page) => `<section>${page}</section>`).join("")}</body></html>`;
  }

  // src/ui/features/fronts-sheet-dialog.js
  function openFrontsSheet({ documentRef = document, group, project, settings, onPrint, onSave } = {}) {
    documentRef.querySelector(".fronts-sheet-dialog")?.remove();
    const saved = group.fronts.sheet ?? {}, draft = { ...saved }, previousFocus = documentRef.activeElement;
    let pages = [], timer = null;
    const dialog = documentRef.createElement("dialog");
    dialog.className = "visual-create-dialog drawer-set-dialog fronts-sheet-dialog";
    dialog.setAttribute("aria-labelledby", "fronts-sheet-title");
    dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="fronts-sheet-title">\u041B\u0438\u0441\u0442 \u0444\u0430\u0441\u0430\u0434\u043E\u0432</h2><p data-fs-info></p></div><button class="vc-close" type="button" data-fs-close aria-label="\u0417\u0430\u043A\u0440\u044B\u0442\u044C">\xD7</button></header>
    <div class="fronts-sheet-body">
      <div class="fronts-sheet-pages" data-fs-pages tabindex="0" aria-label="\u041F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \u043B\u0438\u0441\u0442\u0430"></div>
      <div class="fronts-sheet-fields">
        <label class="vc-field"><span>\u0417\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A</span><input type="text" maxlength="80" data-fs="title" placeholder="${escapeHtml(group.name)}" value="${escapeHtml(draft.title ?? "")}"></label>
        <label class="vc-field"><span>\u041E\u0442\u0434\u0435\u043B\u043A\u0430</span><input type="text" maxlength="160" data-fs="note" placeholder="\u041D\u0430\u043F\u0440\u0438\u043C\u0435\u0440: \u0448\u043F\u043E\u043D \u0434\u0443\u0431\u0430, \u043B\u0430\u043A 35%" value="${escapeHtml(draft.note ?? "")}"></label>
        <label class="vc-field"><span>\u041C\u0430\u0441\u0442\u0435\u0440\u0441\u043A\u0430\u044F \u0438 \u043A\u043E\u043D\u0442\u0430\u043A\u0442\u044B</span><textarea rows="2" maxlength="200" data-fs="contact">${escapeHtml(draft.contact ?? "")}</textarea></label>
        <label class="vc-field"><span>\u0420\u0430\u0437\u043C\u0435\u0440\u044B</span><select data-fs="unit"><option value="cm">\u0421\u0430\u043D\u0442\u0438\u043C\u0435\u0442\u0440\u044B</option><option value="mm"${draft.unit === "mm" ? " selected" : ""}>\u041C\u0438\u043B\u043B\u0438\u043C\u0435\u0442\u0440\u044B</option></select></label>
        <label class="vc-check"><input type="checkbox" data-fs="grain"${draft.grain === false ? "" : " checked"}> \u0422\u0435\u043A\u0441\u0442\u0443\u0440\u0430 \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435</label>
      </div>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-fs-close>\u0417\u0430\u043A\u0440\u044B\u0442\u044C</button><button type="submit" class="button button-primary">\u041F\u0435\u0447\u0430\u0442\u044C \u0438\u043B\u0438 PDF</button></footer>
  </form>`;
    const q = (selector) => dialog.querySelector(selector);
    const render = () => {
      const sheet = buildFrontsSheet({ ...group, fronts: { ...group.fronts, sheet: sanitizeFrontSheet(draft) } }, project, settings);
      pages = sheet.pages;
      const count2 = sheet.items.reduce((sum, item2) => sum + item2.qty, 0), hinges = sheet.hingeRows.reduce((sum, row) => sum + row.qty, 0);
      q("[data-fs-info]").textContent = `${group.name} \xB7 \u0434\u0435\u0442\u0430\u043B\u0435\u0439: ${count2}${hinges ? ` \xB7 \u043F\u0435\u0442\u0435\u043B\u044C: ${hinges}` : ""} \xB7 \u043B\u0438\u0441\u0442\u043E\u0432 A3: ${pages.length}`;
      q("[data-fs-pages]").innerHTML = pages.length ? pages.join("") : "<p>\u0412 \u0438\u0437\u0434\u0435\u043B\u0438\u0438 \u043D\u0435\u0442 \u0444\u0430\u0441\u0430\u0434\u043E\u0432.</p>";
      q('[type="submit"]').disabled = !pages.length;
    };
    const save = () => {
      const next = sanitizeFrontSheet(draft);
      if (JSON.stringify(next) !== JSON.stringify(sanitizeFrontSheet(saved))) onSave?.(next);
    };
    const close = () => {
      if (dialog.open) dialog.close();
      else dialog.remove();
    };
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog || event.target.closest("[data-fs-close]")) close();
    });
    dialog.addEventListener("input", (event) => {
      const key = event.target.dataset?.fs;
      if (!key) return;
      draft[key] = key === "grain" ? event.target.checked : event.target.value;
      clearTimeout(timer);
      timer = setTimeout(render, 150);
    });
    dialog.addEventListener("close", () => {
      clearTimeout(timer);
      save();
      dialog.remove();
      previousFocus?.focus?.();
    });
    q("form").addEventListener("submit", (event) => {
      event.preventDefault();
      clearTimeout(timer);
      render();
      if (pages.length) onPrint?.(renderFrontsSheetHtml(pages, `\u041B\u0438\u0441\u0442 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u2014 ${sanitizeFrontSheet(draft).title ?? group.name}`));
    });
    documentRef.body.append(dialog);
    render();
    dialog.showModal();
    return dialog;
  }

  // src/ui/features/combina-editor.js
  var numberField2 = (label, value, attrs) => `<label class="field"><span>${label}</span><input type="number" min="0.1" step="0.1" value="${escapeHtml(value)}" ${attrs}/></label>`;
  function renderBaseChoice(draft, col, i) {
    const mode = combinaColumnBase(draft, col);
    return `<label class="field combina-slot-base"><span>\u0422\u0438\u043F \u043E\u043F\u043E\u0440\u044B</span><select data-combo-base="${i}">${combinaBaseOptions(mode).map(([v, label]) => `<option value="${v}" ${v === mode ? "selected" : ""}>${label}</option>`).join("")}</select><small data-combo-outer-height="${i}">\u041A\u043E\u043B\u043E\u043D\u043A\u0430 \u0441 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435\u043C: ${combinaColumnOuterHeight(draft, col)} \u043C\u043C</small></label>`;
  }
  function renderRowConstruction(draft, col, i, j) {
    const opts = combinaRowPreviewOptions(draft, col, j), key = `${i}:${j}`;
    const fixedBottom = !canEditBottomPanel(opts);
    const back = opts.backPanelEnabled === true ? "on" : opts.backPanelEnabled === false ? "off" : "inherit";
    const option2 = (value, label, selected) => `<option value="${value}" ${value === selected ? "selected" : ""}>${label}</option>`;
    return `<div class="combina-row-construction">
    <label class="field"><span>\u0417\u0430\u0434\u043D\u044F\u044F \u0441\u0442\u0435\u043D\u043A\u0430</span><select data-combo-back="${key}">${[["inherit", "\u041F\u043E \u043F\u0440\u043E\u0435\u043A\u0442\u0443"], ["on", "\u0415\u0441\u0442\u044C"], ["off", "\u0411\u0435\u0437 \u0437\u0430\u0434\u043D\u0438\u043A\u0430"]].map(([v, l]) => option2(v, l, back)).join("")}</select></label>
    <label class="field"><span>\u0414\u043D\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u0430</span><select data-combo-bottom="${key}" ${fixedBottom ? "disabled" : ""}>${[["on", "\u0415\u0441\u0442\u044C"], ["off", "\u0411\u0435\u0437 \u0434\u043D\u0430"]].map(([v, l]) => option2(v, l, hasBottomPanel(opts) ? "on" : "off")).join("")}</select>${fixedBottom ? "<small>\u041F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A: \u0434\u043D\u043E \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442.</small>" : opts.bottomModule && !hasBottomPanel(opts) ? "<small>\u041F\u0440\u0435\u0434\u0443\u0441\u043C\u043E\u0442\u0440\u0438\u0442\u0435 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E\u0435 \u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \u043D\u043E\u0436\u0435\u043A.</small>" : ""}</label>
    ${j === 0 ? renderBaseChoice(draft, col, i) : ""}
    ${hasBottomPanel(opts) ? "" : `<label class="field combina-row-rails"><span>\u0417\u0430\u0434\u043D\u0438\u0435 \u043F\u043B\u0430\u043D\u043A\u0438 \xB7 100 \u043C\u043C</span><select data-combo-rails="${key}">${[["0", "\u0411\u0435\u0437 \u043F\u043B\u0430\u043D\u043E\u043A"], ["1", "\u041E\u0434\u043D\u0430 \u043D\u0438\u0436\u043D\u044F\u044F"], ["2", "\u0414\u0432\u0435: \u043D\u0438\u0436\u043D\u044F\u044F \u0438 \u0432\u0435\u0440\u0445\u043D\u044F\u044F"]].map(([v, l]) => option2(v, l, String(rearRailCount(opts)))).join("")}</select></label>`}
  </div>`;
  }
  function renderCombinaEditorFields(draft, selectedColumn = 0, selectedRow = 0, settingsOpen = true) {
    const dims2 = combinaInputDimensions(draft), opening = draft.dimensionMode === "opening";
    return `<nav class="combina-column-tabs" aria-label="\u041A\u043E\u043B\u043E\u043D\u043A\u0438 \u0441\u043B\u0435\u0432\u0430 \u043D\u0430\u043F\u0440\u0430\u0432\u043E">${draft.columns.map((c, i) => `<button type="button" class="combina-column-tab" data-combo-select-column="${i}" aria-pressed="${i === selectedColumn}"><strong>\u041A\u043E\u043B. ${i + 1}</strong><span data-combo-tab-width="${i}">${escapeHtml(c.width)} \u043C\u043C</span></button>`).join("")}</nav>
  <details class="combina-general-settings" ${settingsOpen ? "open" : ""}><summary>\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u0438 \u043F\u043B\u0430\u043D\u043A\u0438 <strong data-combo-summary>${dims2.width} \xD7 ${dims2.height} \u043C\u043C</strong></summary>
  <div class="combina-dimensions">
    <label class="field"><span>\u0417\u0430\u0434\u0430\u0442\u044C \u0433\u0430\u0431\u0430\u0440\u0438\u0442\u044B</span><select data-combo-dimension-mode><option value="cabinet" ${!opening ? "selected" : ""}>\u0428\u043A\u0430\u0444</option><option value="opening" ${opening ? "selected" : ""}>\u041F\u0440\u043E\u0451\u043C</option></select></label>
    <label class="field"><span>\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435</span><input type="text" maxlength="80" data-combo-name value="${escapeHtml(draft.name)}"/></label>
    ${numberField2(opening ? "\u0428\u0438\u0440\u0438\u043D\u0430 \u043F\u0440\u043E\u0451\u043C\u0430, \u043C\u043C" : "\u0428\u0438\u0440\u0438\u043D\u0430 \u0448\u043A\u0430\u0444\u043E\u0432, \u043C\u043C", dims2.width, 'data-combo-total="width"')}
    ${numberField2(opening ? "\u0412\u044B\u0441\u043E\u0442\u0430 \u043F\u0440\u043E\u0451\u043C\u0430 \u043E\u0442 \u043F\u043E\u043B\u0430, \u043C\u043C" : "\u0412\u044B\u0441\u043E\u0442\u0430 \u0448\u043A\u0430\u0444\u043E\u0432 \u0431\u0435\u0437 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u044F, \u043C\u043C", dims2.height, 'data-combo-total="height"' + (draft.differentHeights && !opening ? " readonly" : ""))}
    ${numberField2("\u041E\u0431\u0449\u0430\u044F \u0433\u043B\u0443\u0431\u0438\u043D\u0430 \u043F\u043E \u0443\u043C\u043E\u043B\u0447\u0430\u043D\u0438\u044E, \u043C\u043C", draft.depth, 'data-combo-total="depth"')}
  </div><small class="combina-dimension-note">${opening ? "\u0418\u0437 \u043F\u0440\u043E\u0451\u043C\u0430 \u0432\u044B\u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F \u0431\u043E\u043A\u043E\u0432\u044B\u0435 \u0438 \u0432\u0435\u0440\u0445\u043D\u044F\u044F \u043F\u043B\u0430\u043D\u043A\u0438, \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435 \u0442\u0430\u043A\u0436\u0435 \u0443\u0447\u0438\u0442\u044B\u0432\u0430\u0435\u0442\u0441\u044F \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435." : "\u041F\u043B\u0430\u043D\u043A\u0438 \u0438 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u0431\u0430\u0432\u043B\u044F\u044E\u0442\u0441\u044F \u043A \u0433\u0430\u0431\u0430\u0440\u0438\u0442\u0430\u043C \u0448\u043A\u0430\u0444\u043E\u0432."}</small><div class="combina-overall-height"><strong>\u041E\u0431\u0449\u0430\u044F \u0432\u044B\u0441\u043E\u0442\u0430 \u043E\u0442 \u043F\u043E\u043B\u0430: <span data-combo-overall-height>${combinaDraftOuterHeight(draft)}</span> \u043C\u043C</strong></div><div class="combina-base-controls">

    <label class="checkbox"><input type="checkbox" data-combo-different ${draft.differentHeights ? "checked" : ""}/> \u0420\u0430\u0437\u043D\u044B\u0435 \u0432\u044B\u0441\u043E\u0442\u044B</label>
  </div><section class="combina-trim-controls">
    <label class="checkbox"><input type="checkbox" data-combo-trim ${draft.trim?.enabled ? "checked" : ""}/> \u0417\u0430\u043A\u0440\u044B\u0432\u043D\u044B\u0435 \u043F\u043B\u0430\u043D\u043A\u0438</label>
    ${draft.trim?.enabled ? `<div data-combo-trim-fields>${renderTrimFields(draft.trim)}
      ${draft.differentHeights ? `<label class="field"><span>\u0412\u0435\u0440\u0445\u043D\u0438\u0439 \u043A\u043E\u043D\u0442\u0443\u0440</span><select data-combo-trim-mode><option value="straight" ${draft.trim.mode !== "stepped" ? "selected" : ""}>\u041E\u0434\u043D\u0430 \u043B\u0438\u043D\u0438\u044F</option><option value="stepped" ${draft.trim.mode === "stepped" ? "selected" : ""}>\u041F\u043E \u0441\u0442\u0443\u043F\u0435\u043D\u044F\u043C</option></select></label>` : ""}
      </div><small>\u0412\u0435\u0440\u0445\u043D\u044F\u044F \u043F\u043B\u0430\u043D\u043A\u0430 \u043F\u043E \u0448\u0438\u0440\u0438\u043D\u0435 \u0448\u043A\u0430\u0444\u043E\u0432, \u0431\u043E\u043A\u043E\u0432\u044B\u0435 \u043E\u0442 \u043F\u043E\u043B\u0430 \u0434\u043E \u0435\u0451 \u0432\u0435\u0440\u0445\u043D\u0435\u0433\u043E \u043A\u0440\u0430\u044F. \u0420\u0430\u0437\u043C\u0435\u0440\u044B \u043F\u043B\u0430\u043D\u043E\u043A \u043F\u043E\u043F\u0430\u0434\u0430\u044E\u0442 \u0432 \u0441\u043F\u0438\u0441\u043E\u043A \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u0438\u0437\u0434\u0435\u043B\u0438\u044F.</small>` : ""}
  </section></details>
  <div class="combina-actions combina-column-actions"><button class="button button-primary" type="button" data-combo-action="add-column">+ \u041A\u043E\u043B\u043E\u043D\u043A\u0430</button><button class="button button-light" type="button" data-combo-action="equal-columns">\u0420\u0430\u0432\u043D\u044B\u0435 \u0448\u0438\u0440\u0438\u043D\u044B</button></div>
  <div class="combina-editor-columns">
  ${draft.columns.map((col, i) => `<section class="combina-column ${i === selectedColumn ? "is-selected" : ""}" data-combo-col="${i}">
    <div class="combina-column-heading"><strong>\u041A\u043E\u043B\u043E\u043D\u043A\u0430 ${i + 1}</strong>${draft.columns.length > 1 ? `<button class="button button-light" type="button" data-combo-action="remove-column" data-index="${i}" aria-label="\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u043E\u043B\u043E\u043D\u043A\u0443 ${i + 1}">\u2212 \u041A\u043E\u043B\u043E\u043D\u043A\u0430</button>` : ""}</div>
    <div class="combina-width-control">${numberField2(`\u0428\u0438\u0440\u0438\u043D\u0430 \u043A\u043E\u043B\u043E\u043D\u043A\u0438 ${i + 1}, \u043C\u043C`, col.width, `data-combo-width="${i}"`)}
    <label class="checkbox"><input type="checkbox" data-combo-width-lock="${i}" ${col.widthLocked ? "checked" : ""}/> \u0424\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0448\u0438\u0440\u0438\u043D\u0443</label><label class="field"><span>\u0414\u043E\u043B\u044F \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u0439 \u0448\u0438\u0440\u0438\u043D\u044B</span><input type="text" maxlength="24" data-combo-share="${i}" value="${escapeHtml(col.widthShare ?? "")}" placeholder="1 \u0438\u043B\u0438 1/4" title="\u041D\u0430\u043F\u0440\u0438\u043C\u0435\u0440 1/4, 1/2, 1/4"/></label><small data-combo-width-status="${i}">${col.widthLocked ? "\u0424\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u0430\u044F" : "\u0410\u0432\u0442\u043E \xB7 \u043E\u0442 \u043E\u0441\u0442\u0430\u0442\u043A\u0430"}</small></div>
    ${draft.differentHeights ? numberField2("\u0412\u044B\u0441\u043E\u0442\u0430 \u0448\u043A\u0430\u0444\u043E\u0432 \u0432 \u043A\u043E\u043B\u043E\u043D\u043A\u0435", combinaColumnHeight(col), `data-combo-column-height="${i}"`) : ""}
    <nav class="combina-row-tabs" aria-label="\u0428\u043A\u0430\u0444\u044B \u0441\u043D\u0438\u0437\u0443 \u0432\u0432\u0435\u0440\u0445">${col.rows.map((h, j) => `<button type="button" class="combina-column-tab" data-combo-select-row="${i}:${j}" aria-pressed="${i === selectedColumn && j === selectedRow}"><strong>${col.emptyRows?.[j] ? "\u041F\u0440\u043E\u0451\u043C" : "\u0428\u043A\u0430\u0444"} ${j + 1}</strong><span data-combo-row-tab="${i}:${j}">${h} \u043C\u043C</span></button>`).join("")}</nav>
    <div class="combina-row-list">${col.rows.map((h, j) => `<div class="combina-slot ${i === selectedColumn && j === selectedRow ? "is-selected" : ""}" data-combo-slot="${i}:${j}">
      <div class="combina-slot-context">
        <div class="combina-slot-title"><strong>\u041A\u043E\u043B. ${i + 1} \xB7 ${col.emptyRows?.[j] ? "\u041F\u0440\u043E\u0451\u043C" : "\u0428\u043A\u0430\u0444"} ${j + 1}</strong><span>${j === 0 ? "\u041D\u0438\u0436\u043D\u0438\u0439" : "\u0423\u0440\u043E\u0432\u0435\u043D\u044C " + (j + 1)}${!col.emptyRows?.[j] && col.rowIds?.[j] ? ` \xB7 ${escapeHtml(col.rowIds[j])}` : ""}</span></div>
        ${i === selectedColumn && j === selectedRow ? `<div class="combina-slot-locator"><small>\u0412 \u0438\u0437\u0434\u0435\u043B\u0438\u0438</small><span data-combo-locator></span></div>` : ""}
      </div>
      ${`<button class="combina-slot-remove" type="button" aria-label="\u0423\u0434\u0430\u043B\u0438\u0442\u044C ${col.emptyRows?.[j] ? "\u043F\u0440\u043E\u0451\u043C" : "\u0448\u043A\u0430\u0444"} ${j + 1}" title="\u0423\u0434\u0430\u043B\u0438\u0442\u044C" data-combo-action="remove-row" data-index="${i}" data-row="${j}" ${col.rows.length === 1 && draft.columns.length === 1 ? "disabled" : ""}>\xD7</button>`}
      ${numberField2("\u0412\u044B\u0441\u043E\u0442\u0430, \u043C\u043C", h, `data-combo-height="${i}:${j}"`)}
      ${!col.emptyRows?.[j] ? numberField2("\u0421\u0432\u043E\u044F \u0433\u043B\u0443\u0431\u0438\u043D\u0430, \u043C\u043C", col.rowDepths?.[j] ?? "", `data-combo-depth="${i}:${j}" placeholder="${escapeHtml(draft.depth)}" title="\u041F\u0443\u0441\u0442\u043E\u0435 \u043F\u043E\u043B\u0435: \u043E\u0431\u0449\u0430\u044F \u0433\u043B\u0443\u0431\u0438\u043D\u0430"`) : ""}
      ${j === 0 ? `<small data-combo-body="${i}">${col.emptyRows?.[0] ? "\u041F\u0440\u043E\u0451\u043C" : "\u041A\u043E\u0440\u043F\u0443\u0441"}: ${round1(Number(h) + (draft.heightModel === "body" ? combinaBodyExtension(draft, col) : -COMBINA_BASE_HEIGHTS[combinaColumnBase(draft, col)]))} \u043C\u043C</small>` : ""}
      <label class="checkbox"><input type="checkbox" data-combo-empty="${i}:${j}" ${col.emptyRows?.[j] ? "checked" : ""}/> \u041F\u0440\u043E\u0451\u043C \xB7 \u0431\u0435\u0437 \u043A\u043E\u0440\u043F\u0443\u0441\u0430</label>
      ${!col.emptyRows?.[j] ? renderRowConstruction(draft, col, i, j) : j === 0 ? renderBaseChoice(draft, col, i) : ""}
      ${!col.emptyRows?.[j] ? `<div class="combina-cell-tools"><button type="button" class="button button-light combina-back-columns" data-combo-action="back-columns">\u041A \u043A\u043E\u043B\u043E\u043D\u043A\u0430\u043C</button><button type="button" class="button button-light" data-combo-open="main" title="\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0443 \u0438 \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u043A\u043E\u0440\u043F\u0443\u0441" data-index="${i}" data-row="${j}">\u041A\u043E\u0440\u043F\u0443\u0441</button><button type="button" class="button button-light" data-combo-open="shelves" title="\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0443 \u0438 \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443" data-index="${i}" data-row="${j}">\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430</button><button type="button" class="button button-light" data-combo-open="drawers" title="\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0443 \u0438 \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u044F\u0449\u0438\u043A\u0438" data-index="${i}" data-row="${j}">\u042F\u0449\u0438\u043A\u0438</button></div>` : ""}
      </div>`).join("")}</div>
    <div class="combina-actions combina-add-actions"><button class="button button-light" type="button" data-combo-action="add-row" data-index="${i}">+ \u0428\u043A\u0430\u0444</button><button class="button button-light" type="button" data-combo-action="add-opening" data-index="${i}">+ \u041F\u0440\u043E\u0451\u043C</button>
    <button class="button button-light" type="button" data-combo-action="equal-rows" data-index="${i}">\u041F\u043E\u0440\u043E\u0432\u043D\u0443</button></div>

  </section>`).join("")}</div>`;
  }
  function draftPreviewGroup(draft) {
    const modules = draft.columns.flatMap((col, i) => col.rows.map((h, j) => {
      const baseMode = combinaColumnBase(draft, col), empty = col.emptyRows?.[j] === true, base_mm = j === 0 ? COMBINA_BASE_HEIGHTS[baseMode] : 0;
      return {
        ...combinaRowPreviewOptions(draft, col, j),
        id: `${i + 1}.${j + 1}`,
        width_mm: Math.max(0.1, Number(col.width) || 0),
        height_mm: Math.max(0, (draft.heightModel === "body" ? Number(h) + (j === 0 ? combinaBodyExtension(draft, col) : 0) : Number(h) - base_mm) || 0),
        depth_mm: (empty ? Number(draft.depth) : combinaRowDepth(draft, col, j)) || 0,
        empty,
        combina: {
          id: "preview",
          name: draft.name,
          column: i,
          row: col.rows.length - 1 - j,
          defaultDepth_mm: Number(draft.depth),
          ...baseMode !== "legacy" ? { baseMode, base_mm } : {},
          ...j === 0 && combinaBodyExtension(draft, col) ? { extension_mm: combinaBodyExtension(draft, col) } : {},
          ...draft.differentHeights ? { differentHeights: true } : {},
          ...sanitizeCombinaTrim(draft.trim) ? { trim: sanitizeCombinaTrim(draft.trim) } : {}
        }
      };
    }));
    return collectCombinas(modules.filter((m) => !m.empty), modules.filter((m) => m.empty))[0];
  }
  function draftSelectedId(draft, i, j) {
    return draft.columns[i]?.emptyRows?.[j] ? `void:preview:${i}:${draft.columns[i].rows.length - 1 - j}` : `${i + 1}.${j + 1}`;
  }
  function openCombinaEditor({ documentRef, group, thickness: thickness2, onSave }) {
    const draft = draftFromCombina(group, { bottomUp: true });
    const modal = documentRef.createElement("div");
    modal.className = "modal-backdrop combina-modal";
    modal.innerHTML = `<section class="modal-panel combina-modal-panel" role="dialog" aria-modal="true" aria-labelledby="combina-title">
    <header class="modal-head"><div><h2 id="combina-title">${group ? "\u0420\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \xAB\u041A\u043E\u043C\u0431\u0438\u043D\u0430\xBB" : "\u041D\u043E\u0432\u0430\u044F \u043A\u043E\u043C\u0431\u0438\u043D\u0430"}</h2><p>\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043A\u043E\u043B\u043E\u043D\u043A\u0443 \u0438\u043B\u0438 \u043D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0448\u043A\u0430\u0444 \u043D\u0430 \u0441\u0445\u0435\u043C\u0435.</p></div><button class="button button-light combina-gabarit-button" type="button" data-combo-global>\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B</button><button class="icon-button" type="button" data-combo-close aria-label="\u0417\u0430\u043A\u0440\u044B\u0442\u044C">\xD7</button></header>
    <form class="combina-editor-form"><div class="combina-editor-preview" data-combo-preview></div><div class="combina-editor-fields" data-combo-fields></div>
      <p class="combina-status" data-combo-status aria-live="polite"></p>
      <div class="modal-form-actions"><button class="button button-light" type="button" data-combo-close>\u041E\u0442\u043C\u0435\u043D\u0430</button><button class="button button-primary" type="submit">${group ? "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0446\u0438\u044E" : "\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u043A\u043E\u0440\u043F\u0443\u0441\u0430"}</button></div></form></section>`;
    documentRef.body.appendChild(modal);
    const fields = modal.querySelector("[data-combo-fields]"), form = modal.querySelector("form");
    const status = modal.querySelector("[data-combo-status]"), submit = form.querySelector('[type="submit"]');
    let selectedColumn = 0, selectedRow = 0;
    let settingsOpen = false;
    const close = () => modal.remove();
    const select = (i, j = 0, focusModule = false) => {
      if (!draft.columns[i]) return;
      selectedColumn = i;
      selectedRow = Math.max(0, Math.min(j, draft.columns[i].rows.length - 1));
      render();
      const tab = fields.querySelector(`[data-combo-select-column="${i}"]`);
      const rail = tab?.parentElement;
      if (rail && tab) {
        if (tab.offsetLeft < rail.scrollLeft) rail.scrollLeft = tab.offsetLeft;
        else if (tab.offsetLeft + tab.offsetWidth > rail.scrollLeft + rail.clientWidth) rail.scrollLeft = tab.offsetLeft + tab.offsetWidth - rail.clientWidth;
      }
      if (focusModule && documentRef.defaultView?.matchMedia("(max-width:760px)").matches)
        fields.querySelector(".combina-slot.is-selected")?.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    const preserveOpening = (fn) => {
      const dims2 = combinaInputDimensions(draft);
      fn();
      if (draft.dimensionMode === "opening") {
        const after = combinaInputDimensions(draft);
        if (after.width !== dims2.width) setCombinaInputWidth(draft, dims2.width);
        if (after.height !== dims2.height) setCombinaInputHeight(draft, dims2.height);
      }
    };
    const update = () => {
      const errors = validateCombina(draft, thickness2);
      const dims2 = combinaInputDimensions(draft);
      for (const key of ["width", "height"]) {
        const total = fields.querySelector(`[data-combo-total="${key}"]`);
        if (total && total !== documentRef.activeElement) total.value = dims2[key];
      }
      const summary = fields.querySelector("[data-combo-summary]");
      if (summary) summary.textContent = `${dims2.width} \xD7 ${dims2.height} \u043C\u043C`;
      draft.columns.forEach((col, i) => {
        const input2 = fields.querySelector(`[data-combo-width="${i}"]`);
        if (input2 && input2 !== documentRef.activeElement) input2.value = col.width;
        const check = fields.querySelector(`[data-combo-width-lock="${i}"]`);
        if (check) check.checked = !!col.widthLocked;
        const hint = fields.querySelector(`[data-combo-width-status="${i}"]`);
        if (hint) hint.textContent = col.widthLocked ? "\u0424\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u0430\u044F" : "\u0410\u0432\u0442\u043E \xB7 \u043E\u0442 \u043E\u0441\u0442\u0430\u0442\u043A\u0430";
        const tab = fields.querySelector(`[data-combo-tab-width="${i}"]`);
        if (tab) tab.textContent = `${col.width} \u043C\u043C`;
        col.rows.forEach((h, j) => {
          const el = fields.querySelector(`[data-combo-row-tab="${i}:${j}"]`);
          if (el) el.textContent = `${h} \u043C\u043C`;
        });
      });
      if (draft.differentHeights) {
        fields.querySelectorAll("[data-combo-column-height]").forEach((input2) => {
          if (input2 !== documentRef.activeElement) input2.value = combinaColumnHeight(draft.columns[Number(input2.dataset.comboColumnHeight)]);
        });
      }
      fields.querySelectorAll("[data-combo-body]").forEach((hint) => {
        const col = draft.columns[Number(hint.dataset.comboBody)];
        hint.textContent = `${col.emptyRows?.[0] ? "\u041F\u0440\u043E\u0451\u043C" : "\u041A\u043E\u0440\u043F\u0443\u0441"}: ${round1(Number(col.rows[0]) + (draft.heightModel === "body" ? combinaBodyExtension(draft, col) : -COMBINA_BASE_HEIGHTS[combinaColumnBase(draft, col)]))} \u043C\u043C`;
      });
      fields.querySelectorAll("[data-combo-depth]").forEach((input2) => {
        input2.placeholder = draft.depth;
      });
      const overall = fields.querySelector("[data-combo-overall-height]");
      if (overall) overall.textContent = combinaDraftOuterHeight(draft);
      fields.querySelectorAll("[data-combo-outer-height]").forEach((hint) => {
        hint.textContent = `\u0421 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435\u043C: ${combinaColumnOuterHeight(draft, draft.columns[Number(hint.dataset.comboOuterHeight)])} \u043C\u043C`;
      });
      submit.disabled = !!errors.length;
      const outer = combinaOuterDimensions({ width: Number(draft.width) || 0, height: combinaDraftOuterHeight(draft), depth: combinaDraftDepth(draft), trim: draft.trim });
      status.textContent = errors.length ? errors.join(" ") : `${draft.columns.length} \u043A\u043E\u043B. \xB7 ${draft.columns.reduce((a, c) => a + c.rows.filter((_, j) => !c.emptyRows?.[j]).length, 0)} \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432 \xB7 \u043F\u0440\u043E\u0451\u043C\u043E\u0432: ${draft.columns.reduce((a, c) => a + c.rows.filter((_, j) => c.emptyRows?.[j]).length, 0)} \xB7 \u0428\u043A\u0430\u0444\u044B: ${draft.width} \xD7 ${combinaDraftHeight(draft)} \xD7 ${combinaDraftDepth(draft)} \u043C\u043C. \u041E\u0431\u0449\u0430\u044F \u0432\u044B\u0441\u043E\u0442\u0430 \u043E\u0442 \u043F\u043E\u043B\u0430: ${combinaDraftOuterHeight(draft)} \u043C\u043C.${draft.trim?.enabled ? ` \u0421 \u043F\u043B\u0430\u043D\u043A\u0430\u043C\u0438: ${outer.width} \xD7 ${outer.height} \u043C\u043C.` : ""}`;
      status.classList.toggle("is-error", !!errors.length);
      const previewGroup = draftPreviewGroup(draft);
      const selectedId = draftSelectedId(draft, selectedColumn, selectedRow);
      modal.querySelector("[data-combo-preview]").innerHTML = previewGroup ? renderCombinaSvg(previewGroup, { thickness: thickness2, interactive: true, selectedId }) : "";
      const locator = fields.querySelector("[data-combo-locator]");
      if (locator) locator.innerHTML = previewGroup ? renderCombinaSvg(previewGroup, { thickness: thickness2, compact: true, selectedId }) : "";
      fields.querySelectorAll("[data-combo-open]").forEach((b) => b.disabled = !!errors.length);
    };
    const render = () => {
      const details = fields.querySelector(".combina-general-settings");
      if (details) settingsOpen = details.open;
      selectedColumn = Math.min(selectedColumn, draft.columns.length - 1);
      selectedRow = Math.min(selectedRow, draft.columns[selectedColumn].rows.length - 1);
      const oldScroll = fields.querySelector(".combina-column-tabs")?.scrollLeft ?? 0;
      fields.innerHTML = renderCombinaEditorFields(draft, selectedColumn, selectedRow, settingsOpen);
      const rail = fields.querySelector(".combina-column-tabs");
      rail.scrollLeft = oldScroll;
      const active = rail.querySelector("[aria-pressed=true]");
      if (active) {
        if (active.offsetLeft < rail.scrollLeft) rail.scrollLeft = active.offsetLeft;
        else if (active.offsetLeft + active.offsetWidth > rail.scrollLeft + rail.clientWidth) rail.scrollLeft = active.offsetLeft + active.offsetWidth - rail.clientWidth;
      }
      update();
    };
    const preview = modal.querySelector("[data-combo-preview]");
    const selectCell = (e) => {
      const target = e.target.closest("[data-combina-module]");
      if (!target) return;
      const [i, j] = target.dataset.combinaModule.split(".").map((n) => Number(n) - 1);
      select(i, j, true);
    };
    preview.addEventListener("click", selectCell);
    preview.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        selectCell(e);
      }
    });
    modal.querySelectorAll("[data-combo-close]").forEach((b) => b.addEventListener("click", close));
    modal.querySelector("[data-combo-global]").addEventListener("click", () => {
      const details = fields.querySelector(".combina-general-settings");
      if (details) {
        details.open = true;
        details.scrollIntoView({ block: "start", behavior: "smooth" });
      }
    });
    modal.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
    fields.addEventListener("input", (event) => {
      const el = event.target;
      if (el.type === "checkbox" || el.tagName === "SELECT") return;
      if (el.hasAttribute("data-combo-name")) draft.name = el.value;
      else if (el.hasAttribute("data-combo-width")) {
        const col = draft.columns[Number(el.dataset.comboWidth)];
        col.width = el.value;
        col.widthLocked = true;
        distributeCombinaWidths(draft);
      } else if (el.hasAttribute("data-combo-share")) {
        const col = draft.columns[Number(el.dataset.comboShare)];
        col.widthShare = el.value;
        col.widthLocked = false;
        distributeCombinaWidths(draft);
      } else if (el.hasAttribute("data-combo-height")) {
        const [i, j] = el.dataset.comboHeight.split(":").map(Number);
        draft.columns[i].rows[j] = el.value;
      } else if (el.hasAttribute("data-combo-depth")) {
        const [i, j] = el.dataset.comboDepth.split(":").map(Number);
        const col = draft.columns[i];
        col.rowDepths = col.rows.map((_, k) => k === j ? el.value === "" ? null : el.value : col.rowDepths?.[k] ?? null);
      } else if (el.hasAttribute("data-combo-total")) {
        const key = el.dataset.comboTotal;
        if (key === "width") setCombinaInputWidth(draft, el.value);
        else if (key === "height") {
          return;
        } else draft[key] = el.value;
      } else if (el.closest("[data-combo-trim-fields]") && draft.trim) preserveOpening(() => applyTrimField(draft.trim, el, draft.fronts?.outer.thickness_mm));
      update();
    });
    fields.addEventListener("change", (event) => {
      for (const [attribute, key2] of [["comboBack", "backPanelEnabled"], ["comboBottom", "bottomPanelEnabled"], ["comboRails", "rearRailCount"]]) {
        if (event.target.dataset[attribute] === void 0) continue;
        const [i, j] = event.target.dataset[attribute].split(":").map(Number);
        const col = draft.columns[i], value = event.target.value;
        setCombinaRowOption(col, j, key2, key2 === "rearRailCount" ? Number(value) : value === "off" ? false : value === "on" && key2 === "backPanelEnabled" ? true : null);
        render();
        return;
      }
      if (event.target.hasAttribute("data-combo-dimension-mode")) {
        draft.dimensionMode = event.target.value;
        render();
        return;
      }
      if (event.target.hasAttribute("data-combo-width-lock")) {
        draft.columns[Number(event.target.dataset.comboWidthLock)].widthLocked = event.target.checked;
        distributeCombinaWidths(draft);
        render();
        return;
      }
      if (event.target.closest("[data-combo-trim-fields]") && !event.target.hasAttribute("data-combo-trim-mode")) {
        if (event.target.type === "number") return;
        preserveOpening(() => applyTrimField(draft.trim, event.target, draft.fronts?.outer.thickness_mm));
        render();
        return;
      }
      if (event.target.hasAttribute("data-combo-trim")) {
        preserveOpening(() => {
          if (event.target.checked) draft.trim = { enabled: true, side_mm: 30, top_mm: 30, mode: draft.differentHeights ? "stepped" : "straight" };
          else delete draft.trim;
        });
        render();
        return;
      }
      if (event.target.hasAttribute("data-combo-trim-mode")) {
        draft.trim.mode = event.target.value;
        update();
        return;
      }
      if (event.target.hasAttribute("data-combo-base")) {
        draft.columns[Number(event.target.dataset.comboBase)].baseMode = event.target.value;
        render();
        return;
      }
      if (event.target.hasAttribute("data-combo-different")) {
        draft.differentHeights = event.target.checked;
        if (!draft.differentHeights) {
          draft.height = Math.max(...draft.columns.map(combinaColumnHeight));
          draft.columns.forEach((col) => setCombinaColumnHeight(col, draft.height));
        }
        render();
        return;
      }
      if (event.target.hasAttribute("data-combo-column-height")) {
        const col = draft.columns[Number(event.target.dataset.comboColumnHeight)];
        setCombinaColumnHeight(col, Number(event.target.value));
        render();
        return;
      }
      if (event.target.hasAttribute("data-combo-empty")) {
        const [i, j] = event.target.dataset.comboEmpty.split(":").map(Number);
        const col = draft.columns[i];
        col.emptyRows = col.rows.map((_, k) => k === j ? event.target.checked : !!col.emptyRows?.[k]);
        render();
        return;
      }
      if (event.target.hasAttribute("data-combo-height")) {
        if (!draft.differentHeights) {
          const [i, j] = event.target.dataset.comboHeight.split(":").map(Number);
          const col = draft.columns[i];
          if (j === col.rows.length - 1) {
            draft.height = combinaColumnHeight(col);
            draft.columns.forEach((c, k) => {
              if (k !== i) setCombinaColumnHeight(c, draft.height);
            });
          } else setCombinaColumnHeight(col, Number(draft.height));
          fields.querySelectorAll("[data-combo-height]").forEach((input2) => {
            const [ci, rj] = input2.dataset.comboHeight.split(":").map(Number);
            if (input2 !== documentRef.activeElement) input2.value = draft.columns[ci].rows[rj];
          });
          update();
          return;
        }
        update();
        return;
      }
      const key = event.target.dataset.comboTotal;
      const val = Number(event.target.value);
      if (!(val > 0) || !Number.isFinite(val)) return;
      if (key === "width") setCombinaInputWidth(draft, val);
      else if (key === "height") {
        setCombinaInputHeight(draft, val);
        fields.querySelectorAll("[data-combo-height]").forEach((input2) => {
          const [i, j] = input2.dataset.comboHeight.split(":").map(Number);
          input2.value = draft.columns[i].rows[j];
        });
      } else return;
      update();
    });
    form.addEventListener("click", (event) => {
      const rowTab = event.target.closest("[data-combo-select-row]");
      if (rowTab) {
        const [i2, j] = rowTab.dataset.comboSelectRow.split(":").map(Number);
        select(i2, j, true);
        return;
      }
      const tab = event.target.closest("[data-combo-select-column]");
      if (tab) {
        select(Number(tab.dataset.comboSelectColumn));
        return;
      }
      const open = event.target.closest("[data-combo-open]");
      if (open) {
        if (validateCombina(draft, thickness2).length) return;
        if (onSave(draft, { column: Number(open.dataset.index), row: Number(open.dataset.row), page: open.dataset.comboOpen }) !== false) close();
        return;
      }
      const button2 = event.target.closest("[data-combo-action]");
      if (!button2) return;
      const action = button2.dataset.comboAction, i = Number(button2.dataset.index);
      if (action === "back-columns") {
        fields.querySelector(".combina-column-tabs")?.scrollIntoView({ block: "start", behavior: "smooth" });
        return;
      }
      if (action === "add-column" && draft.columns.length < 24) {
        draft.columns.push({ width: 0, widthLocked: false, rows: [combinaDraftHeight(draft)], baseMode: "legs", rowIds: [null] });
        distributeCombinaWidths(draft);
        selectedColumn = draft.columns.length - 1;
        selectedRow = 0;
      } else if (action === "remove-column" && draft.columns.length > 1) {
        draft.columns.splice(i, 1);
        distributeCombinaWidths(draft);
        selectedColumn = Math.min(i, draft.columns.length - 1);
        selectedRow = 0;
      } else if (action === "equal-columns") {
        draft.columns.forEach((c) => {
          c.widthLocked = false;
          delete c.widthShare;
        });
        distributeCombinaWidths(draft);
      } else if (draft.columns[i]) {
        const rows = draft.columns[i].rows;
        if ((action === "add-row" || action === "add-opening") && rows.length < 24) {
          const parts = splitDimension(Number(rows.at(-1)), 2);
          if (parts.length) {
            const col = draft.columns[i];
            const last = !!col.emptyRows?.[rows.length - 1];
            col.emptyRows = rows.map((_, k) => !!col.emptyRows?.[k]);
            col.emptyRows.splice(rows.length - 1, 1, last, action === "add-opening");
            rows.splice(rows.length - 1, 1, ...parts);
            if (col.rowIds) col.rowIds.push(null);
            if (col.rowDepths) col.rowDepths.push(null);
            if (col.rowOptions) col.rowOptions.push({});
            selectedColumn = i;
            selectedRow = rows.length - 1;
          }
        }
        if (action === "remove-row" && rows.length === 1 && draft.columns.length > 1) {
          draft.columns.splice(i, 1);
          distributeCombinaWidths(draft);
          selectedColumn = Math.min(i, draft.columns.length - 1);
          selectedRow = 0;
        }
        if (action === "remove-row" && rows.length > 1) {
          selectedColumn = i;
          const col = draft.columns[i], j = Number(button2.dataset.row);
          if (Number.isInteger(j) && j >= 0 && j < rows.length) {
            const [h] = rows.splice(j, 1);
            col.emptyRows?.splice(j, 1);
            col.rowIds?.splice(j, 1);
            col.rowDepths?.splice(j, 1);
            col.rowOptions?.splice(j, 1);
            const neighbor = Math.max(0, j - 1);
            rows[neighbor] = round1(Number(rows[neighbor]) + Number(h));
            selectedRow = neighbor;
          }
        }
        if (action === "equal-rows") draft.columns[i].rows = splitDimension(draft.differentHeights ? combinaColumnHeight(draft.columns[i]) : Number(draft.height), rows.length);
      }
      render();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const errors = validateCombina(draft, thickness2);
      if (errors.length) {
        update();
        return;
      }
      if (onSave(draft) !== false) close();
    });
    render();
    return modal;
  }
  function renderCombinaOverviews({ host, groups: groups2, thickness: thickness2, geometry, viewMode, renderIsometric, renderFronts, renderFrontTable, onFronts, onFrontsSheet, onViewChange, onEdit, onOpen, onDissolve, onRename, onDelete }) {
    if (!host) return;
    host.innerHTML = groups2.map((group) => `<article class="combina-overview">
    <div class="combina-overview-head"><div class="combina-overview-title"><h3>${escapeHtml(group.name)}</h3><small>${group.width} \xD7 ${group.height} \xD7 ${group.depth} \u043C\u043C${group.trim?.enabled ? ` \xB7 \u0441 \u043F\u043B\u0430\u043D\u043A\u0430\u043C\u0438 ${combinaOuterDimensions(group).width} \xD7 ${combinaOuterDimensions(group).height}` : ""} \xB7 ${group.modules.length} \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432${group.voids?.length ? ` \xB7 \u043F\u0440\u043E\u0451\u043C\u043E\u0432: ${group.voids.length}` : ""}</small></div>
    <div class="combina-actions"><button type="button" class="button button-light" data-combo-rename aria-expanded="false">\u041F\u0435\u0440\u0435\u0438\u043C\u0435\u043D\u043E\u0432\u0430\u0442\u044C</button><button type="button" class="button button-light" data-combo-edit="${escapeHtml(group.id)}">\u0420\u0430\u0437\u0431\u0438\u0432\u043A\u0430</button><button type="button" class="button ${group.fronts ? "button-light" : "button-primary"}" data-combo-fronts="${escapeHtml(group.id)}">\u0424\u0430\u0441\u0430\u0434\u044B</button>${group.fronts ? `<button type="button" class="button button-light" data-combo-fronts-sheet="${escapeHtml(group.id)}">\u041B\u0438\u0441\u0442 \u0444\u0430\u0441\u0430\u0434\u043E\u0432</button>` : ""}<button type="button" class="button button-light" data-combo-dissolve="${escapeHtml(group.id)}">\u0420\u0430\u0437\u044A\u0435\u0434\u0438\u043D\u0438\u0442\u044C</button><button type="button" class="button button-light button-delete" data-combo-delete="${escapeHtml(group.id)}">\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u043E\u043C\u0431\u0438\u043D\u0443</button></div></div>
    <form class="combina-rename-form" data-combo-rename-form="${escapeHtml(group.id)}" hidden>
      <label class="field"><span>\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u044F</span><input name="name" type="text" maxlength="80" required value="${escapeHtml(group.name)}"/></label>
      <div class="combina-actions"><button type="submit" class="button button-primary">\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435</button><button type="button" class="button button-light" data-combo-rename-cancel>\u041E\u0442\u043C\u0435\u043D\u0430</button></div>
    </form>
    <div class="combina-view-switch" aria-label="\u0412\u0438\u0434 \u0441\u043E\u0441\u0442\u0430\u0432\u043D\u043E\u0433\u043E \u0438\u0437\u0434\u0435\u043B\u0438\u044F"><button type="button" class="button button-light" data-combo-view="${escapeHtml(group.id)}" data-mode="front" aria-pressed="${!["3d", "fronts"].includes(viewMode?.(group))}">\u0421\u043F\u0435\u0440\u0435\u0434\u0438</button><button type="button" class="button button-light" data-combo-view="${escapeHtml(group.id)}" data-mode="3d" aria-pressed="${viewMode?.(group) === "3d"}">3D</button>${group.fronts && renderFronts ? `<button type="button" class="button button-light" data-combo-view="${escapeHtml(group.id)}" data-mode="fronts" aria-pressed="${viewMode?.(group) === "fronts"}">\u0421 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438</button>` : ""}</div>
    <div class="combina-overview-drawing">${viewMode?.(group) === "3d" && renderIsometric ? renderIsometric(group) : viewMode?.(group) === "fronts" && group.fronts && renderFronts ? renderFronts(group) : renderCombinaSvg(group, { thickness: thickness2, geometry, interactive: true })}</div>
    ${renderFrontTable?.(group) || ""}
    <div class="combina-quick-panel" hidden><strong data-combo-quick-label></strong><div class="combina-quick-actions"><button type="button" class="button button-light" data-combo-quick="main">\u041A\u043E\u0440\u043F\u0443\u0441</button><button type="button" class="button button-light" data-combo-quick="shelves">\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430</button><button type="button" class="button button-light" data-combo-quick="drawers">\u042F\u0449\u0438\u043A\u0438</button></div></div>
    <div class="combina-module-links">${group.columns.flatMap((col) => col.cells).filter((c) => !c.module.empty).map((c) => `<button class="button button-light" data-combina-module="${escapeHtml(c.module.id)}" type="button">${escapeHtml(c.module.id)} \xB7 ${c.module.width_mm}\xD7${c.module.height_mm}${c.module.depth_mm !== group.defaultDepth ? `\xD7${c.module.depth_mm}` : ""}${c.base_mm ? ` + ${c.base_mm}` : ""}</button>`).join("")}</div>
    <p class="combina-note">\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u043A\u043E\u0440\u043F\u0443\u0441, \u0447\u0442\u043E\u0431\u044B \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0435\u0433\u043E \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438, \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443 \u0438\u043B\u0438 \u044F\u0449\u0438\u043A\u0438. ${group.columns.every((c) => c.baseMode === "legacy") ? "\u041D\u043E\u0436\u043A\u0438 \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u0432 \u0433\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u0441\u0445\u0435\u043C\u044B." : "\u0412\u044B\u0441\u043E\u0442\u0430 \u0438\u0437\u043C\u0435\u0440\u044F\u0435\u0442\u0441\u044F \u043E\u0442 \u043F\u043E\u043B\u0430, \u0432\u043A\u043B\u044E\u0447\u0430\u044F \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435."}</p>
  </article>`).join("");
    host.querySelectorAll("[data-combina-module]").forEach((el) => {
      const open = () => {
        const id = el.dataset.combinaModule;
        if (!host.ownerDocument.defaultView?.matchMedia("(max-width: 760px)").matches) {
          onOpen(id);
          return;
        }
        const overview = el.closest(".combina-overview");
        const panel = overview?.querySelector(".combina-quick-panel");
        if (!panel) {
          onOpen(id);
          return;
        }
        const module = groups2.flatMap((g) => g.modules).find((m) => m.id === id);
        if (!module) return;
        overview.querySelectorAll(".combina-module-selected").forEach((n) => n.classList.remove("combina-module-selected"));
        overview.querySelectorAll("[data-combina-module]").forEach((n) => {
          if (n.dataset.combinaModule === id) n.classList.add("combina-module-selected");
        });
        panel.hidden = false;
        panel.dataset.moduleId = id;
        panel.querySelector("[data-combo-quick-label]").textContent = `${id} \xB7 ${module.width_mm} \xD7 ${module.height_mm} \xD7 ${module.depth_mm} \u043C\u043C`;
        panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
      };
      el.addEventListener("click", open);
      if (el.tagName.toLowerCase() === "g") el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      });
    });
    host.querySelectorAll("[data-combo-quick]").forEach((b) => b.addEventListener("click", () => onOpen(b.closest(".combina-quick-panel").dataset.moduleId, b.dataset.comboQuick)));
    host.querySelectorAll("[data-combo-fronts-sheet]").forEach((b) => b.addEventListener("click", () => onFrontsSheet?.(b.dataset.comboFrontsSheet)));
    host.querySelectorAll("[data-combo-view]").forEach((b) => b.addEventListener("click", () => onViewChange?.(b.dataset.comboView, b.dataset.mode)));
    host.querySelectorAll("[data-combo-rename-form]").forEach((form) => {
      const toggle = form.closest(".combina-overview").querySelector("[data-combo-rename]");
      const input2 = form.elements.namedItem("name");
      const close = () => {
        form.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        form.reset();
        input2.setCustomValidity("");
        toggle.focus();
      };
      toggle.addEventListener("click", () => {
        if (!form.hidden) {
          close();
          return;
        }
        form.hidden = false;
        toggle.setAttribute("aria-expanded", "true");
        input2.focus();
        input2.select();
      });
      form.querySelector("[data-combo-rename-cancel]").addEventListener("click", close);
      input2.addEventListener("input", () => input2.setCustomValidity(""));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const name2 = input2.value.trim();
        if (!name2) {
          input2.setCustomValidity("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u044F.");
          input2.reportValidity();
          return;
        }
        if (!onRename?.(form.dataset.comboRenameForm, name2)) close();
      });
    });
    host.querySelectorAll("[data-combo-fronts]").forEach((b) => b.addEventListener("click", () => onFronts?.(b.dataset.comboFronts)));
    host.querySelectorAll("[data-combo-edit]").forEach((b) => b.addEventListener("click", () => onEdit(b.dataset.comboEdit)));
    host.querySelectorAll("[data-combo-delete]").forEach((b) => b.addEventListener("click", () => onDelete?.(b.dataset.comboDelete)));
    host.querySelectorAll("[data-combo-dissolve]").forEach((b) => b.addEventListener("click", () => onDissolve(b.dataset.comboDissolve)));
  }

  // src/ui/features/drawer-workspace.js
  var DRAWER_MODULE_TYPES = /* @__PURE__ */ new Set([MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION]);
  function supportsDrawerWorkspace(module) {
    return DRAWER_MODULE_TYPES.has(module?.type);
  }
  var drawerPlural = new Intl.PluralRules("ru");
  function drawerNoun(count2) {
    return { one: "\u044F\u0449\u0438\u043A", few: "\u044F\u0449\u0438\u043A\u0430", many: "\u044F\u0449\u0438\u043A\u043E\u0432" }[drawerPlural.select(count2)] || "\u044F\u0449\u0438\u043A\u043E\u0432";
  }
  function typeOptions(slideSystem, customSystem) {
    const grass = customSystem ?? slideSystem === "grass";
    const common = [["low", "\u041D\u0438\u0437\u043A\u0438\u0439"], ["high", "\u0412\u044B\u0441\u043E\u043A\u0438\u0439"], [DRAWER_TYPE_REAR_300, "300 \u043C\u043C"], [DRAWER_TYPE_BLUM_TANDEM, "Blum Tandem"]];
    return grass ? [["low", "\u041D\u0438\u0437\u043A\u0438\u0439"], ["medium", "\u0421\u0440\u0435\u0434\u043D\u0438\u0439"], ...common.slice(1)] : common;
  }
  function buildDrawerWorkspaceViewModel({
    modules = [],
    guidePlan,
    thickness: thickness2 = 17,
    activeModuleId = "",
    slideSystem = "dtc",
    slideLabel = "DTC",
    customSystem = null,
    drawerSet = [],
    gapScopes = [],
    setError = "",
    sections = [],
    drawerSection = null,
    sectionError = "",
    thumbnail,
    getTypeLabel = (type) => String(type || ""),
    calculateParts
  } = {}) {
    const supported = modules.filter(supportsDrawerWorkspace);
    const active = modules.find((module) => String(module.id) === String(activeModuleId)) || supported[0] || null;
    const visibleModules = modules.filter((module) => supportsDrawerWorkspace(module) || module === active);
    const options = typeOptions(slideSystem, customSystem);
    const activeSupported = supportsDrawerWorkspace(active);
    const activeCount = activeSupported ? countDrawers(active) : 0;
    const cards = visibleModules.map((module) => ({
      ...thumbnail ? { preview: thumbnail(module) } : {},
      id: String(module.id),
      typeLabel: getTypeLabel(module.type),
      dimensions: `${module.width_mm} \xD7 ${module.height_mm} \xD7 ${module.depth_mm} \u043C\u043C`,
      drawersCount: supportsDrawerWorkspace(module) ? countDrawers(module) : 0,
      copies: positiveInteger(module.qty),
      active: module === active
    }));
    return {
      empty: visibleModules.length === 0,
      activeModuleId: active?.id || "",
      slideLabel,
      totalDrawers: cards.reduce((sum, card) => sum + card.drawersCount * card.copies, 0),
      modules: cards,
      activeModule: active ? {
        id: String(active.id),
        typeLabel: getTypeLabel(active.type),
        dimensions: `${active.width_mm} \xD7 ${active.height_mm} \xD7 ${active.depth_mm} \u043C\u043C`,
        copies: positiveInteger(active.qty),
        guidePlan,
        setError,
        gapScopes,
        sections,
        drawerSection,
        sectionError,
        unsupported: !activeSupported,
        drawers: (activeSupported ? active.drawers || [] : []).map((drawer, index) => ({
          ...drawer,
          index,
          number: index + 1,
          thickness: thickness2,
          slot: guidePlan?.slots?.length === active.drawers.length && activeCount === active.drawers.length ? guidePlan.slots[index] : null,
          set: drawerSet[index] || {},
          typeOptions: options,
          slideLengths: drawerSlideLengths(drawer.type === DRAWER_TYPE_BLUM_TANDEM ? "dtc" : slideSystem),
          calculated: calculateParts?.(active.width_mm, drawer, slideSystem) || {}
        }))
      } : null
    };
  }
  function renderCalculation(drawer) {
    const value = drawer.calculated || {};
    const qty = drawerQuantity(drawer);
    if (value.isBlumTandem) {
      return `<span>\u0414\u043D\u043E ${value.bottomWidth}\xD7${value.bottomDepth} \xB7 ${qty} \u0448\u0442.</span><span>\u041F\u0435\u0440\u0435\u0434/\u0437\u0430\u0434 ${value.frontBackWidth}\xD7${value.frontBackHeight} \xB7 ${qty * 2} \u0448\u0442.</span><span>\u0411\u043E\u043A\u043E\u0432\u0438\u043D\u044B ${value.sideWidth}\xD7${value.sideHeight} \xB7 ${qty * 2} \u0448\u0442.</span>`;
    }
    return `<span>\u0414\u043D\u043E ${value.bottomWidth}\xD7${value.bottomDepth} \xB7 ${qty} \u0448\u0442.</span><span>\u0421\u043F\u0438\u043D\u043A\u0430 ${value.rearWidth}\xD7${value.rearHeight} \xB7 ${qty} \u0448\u0442.</span>`;
  }
  function renderDrawerRow(drawer, total) {
    const options = drawer.typeOptions.map(([value, label]) => `<option value="${value}" ${drawer.type === value ? "selected" : ""}>${escapeHtml(label)}</option>`).join("");
    const slot = drawer.slot;
    const parts = drawer.calculated;
    const boxHeight2 = parts.isBlumTandem ? parts.sideHeight : parts.rearHeight + drawer.thickness;
    const { facade, suggestion } = drawer.set;
    const tooTall = drawer.set.tooTall || slot && boxHeight2 > slot.available;
    const size = (value) => String(value).replace(".", ",");
    return `
    <article class="drawer-workspace-row" data-drawer-index="${drawer.index}">
      <div class="drawer-workspace-row-head">
        <strong>\u042F\u0449\u0438\u043A ${drawer.number}${facade ? `<span class="drawer-set-line"> \xB7 \u0444\u0430\u0441\u0430\u0434 ${size(facade.height)} \u043C\u043C \xB7 \u0431\u043E\u0440\u0442 ${escapeHtml(drawerSideLabel(drawer))}</span>` : ""}</strong>
        <div class="drawer-workspace-row-actions">
          <button class="button button-light" data-drawer-move="-1" data-drawer-index="${drawer.index}" type="button" aria-label="\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u044F\u0449\u0438\u043A \u0432\u044B\u0448\u0435" ${drawer.index === 0 ? "disabled" : ""}>\u2191</button>
          <button class="button button-light" data-drawer-move="1" data-drawer-index="${drawer.index}" type="button" aria-label="\u041F\u0435\u0440\u0435\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u044F\u0449\u0438\u043A \u043D\u0438\u0436\u0435" ${drawer.index === total - 1 ? "disabled" : ""}>\u2193</button>
          <button class="button button-light" data-drawer-duplicate data-drawer-index="${drawer.index}" type="button">\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C</button>
          <button class="button button-light drawer-delete" data-drawer-delete data-drawer-index="${drawer.index}" type="button">\u0423\u0434\u0430\u043B\u0438\u0442\u044C</button>
        </div>
      </div>
      ${slot ? `<div class="guide-position">\u041E\u0441\u044C \u043E\u0442 \u043D\u0438\u0437\u0430 ${slot.axis} \u043C\u043C \xB7 ${slot.estimated ? "\u0414\u043E\u0441\u0442\u0443\u043F\u043D\u043E \u043F\u0440\u0438\u043C\u0435\u0440\u043D\u043E" : "\u0414\u043E \u0432\u0435\u0440\u0445\u043D\u0435\u0439 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u043F\u043E \u043E\u0441\u0438"} ${slot.available} \u043C\u043C
      ${slot.floorGap != null && !parts.isBlumTandem ? `<div>\u0417\u0430\u0437\u043E\u0440 \u043C\u0435\u0436\u0434\u0443 \u0434\u043D\u0438\u0449\u0430\u043C\u0438 \u2014 ${String(slot.floorGap).replace(".", ",")} \u043C\u043C</div>` : ""}
      ${slot.pushClearanceLow && !parts.isBlumTandem ? '<strong class="facade-error">\u0414\u043B\u044F Push-to-open \u043D\u0443\u0436\u043D\u043E 58 \u043C\u043C \u043E\u0442 \u0434\u043D\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0434\u043E \u043E\u0441\u0438.</strong>' : ""}
      ${tooTall ? `<strong class="facade-error">\u042F\u0449\u0438\u043A \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u043F\u043E \u0432\u044B\u0441\u043E\u0442\u0435.</strong> ${suggestion ? `<button type="button" class="button button-light" data-drawer-fit data-drawer-index="${drawer.index}">\u041F\u043E\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u0431\u043E\u0440\u0442: ${escapeHtml(drawerSideLabel(suggestion))}</button>` : "\u0423\u0432\u0435\u043B\u0438\u0447\u044C\u0442\u0435 \u0444\u0430\u0441\u0430\u0434 \u0438\u043B\u0438 \u0440\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u043C\u0435\u0436\u0434\u0443 \u043E\u0441\u044F\u043C\u0438."}` : ""}</div>` : ""}
      ${facade ? `<label class="drawer-set-link"><input type="checkbox" data-drawer-link data-drawer-index="${drawer.index}" ${facade.linked ? "checked" : ""}> \u041E\u0441\u044C \u0438 \u044F\u0449\u0438\u043A \u0441\u043B\u0435\u0434\u0443\u044E\u0442 \u0437\u0430 \u0444\u0430\u0441\u0430\u0434\u043E\u043C</label>` : ""}
      <div class="drawer-workspace-fields">
        ${facade?.linked ? `<label class="field"><span>\u0412\u044B\u0441\u043E\u0442\u0430 \u0444\u0430\u0441\u0430\u0434\u0430, \u043C\u043C</span><input data-drawer-facade data-drawer-index="${drawer.index}" type="number" min="0.1" step="0.1" value="${facade.height}" /></label>` : ""}
        <label class="field"><span>\u0413\u043B\u0443\u0431\u0438\u043D\u0430, \u043C\u043C</span><select data-drawer-field="depth_mm" data-drawer-index="${drawer.index}">${drawer.slideLengths.map((depth) => `<option value="${depth}" ${drawer.depth_mm === depth ? "selected" : ""}>${depth}</option>`).join("")}</select></label>
        <label class="field"><span>\u0412\u044B\u0441\u043E\u0442\u0430 \u0431\u043E\u0440\u0442\u0430</span><select data-drawer-field="type" data-drawer-index="${drawer.index}">${options}</select></label>
        ${drawer.type === DRAWER_TYPE_BLUM_TANDEM ? `<label class="field"><span>\u0412\u044B\u0441\u043E\u0442\u0430 \u044F\u0449\u0438\u043A\u0430, \u043C\u043C</span><input data-drawer-field="height_mm" data-drawer-index="${drawer.index}" type="number" min="30" step="0.1" value="${drawer.height_mm}" /></label>` : `<label class="field"><span>\u0421\u043F\u0438\u043D\u043A\u0430, \u043C\u043C</span><input data-drawer-field="rearHeight_mm" data-drawer-index="${drawer.index}" type="number" min="0.1" step="0.1" placeholder="${drawer.calculated.rearHeight ?? ""}" value="${drawer.rearHeight_mm ?? ""}" title="\u041E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u043F\u0443\u0441\u0442\u044B\u043C \u0434\u043B\u044F \u0441\u0442\u0430\u043D\u0434\u0430\u0440\u0442\u043D\u043E\u0439 \u0432\u044B\u0441\u043E\u0442\u044B" /></label>`}
        <label class="field"><span>\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E</span><div class="stepper drawer-qty-stepper"><button class="stepper-button" data-drawer-step="-1" data-drawer-index="${drawer.index}" type="button">\u2212</button><input data-drawer-field="qty" data-drawer-index="${drawer.index}" type="number" min="1" step="1" value="${drawer.qty}" /><button class="stepper-button" data-drawer-step="1" data-drawer-index="${drawer.index}" type="button">+</button></div></label>
      </div>
      <div class="drawer-workspace-calculation">${renderCalculation(drawer)}</div>
    </article>`;
  }
  function renderDrawerWorkspaceFeature({ moduleListHost, editorHost, model, callbacks = {} }) {
    if (!moduleListHost || !editorHost) return;
    moduleListHost.innerHTML = model.empty ? `<div class="empty">\u0412 \u043F\u0440\u043E\u0435\u043A\u0442\u0435 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442 \u043C\u043E\u0434\u0443\u043B\u0435\u0439 \u0434\u043B\u044F \u044F\u0449\u0438\u043A\u043E\u0432.</div>` : model.modules.map((module2) => `
      <button class="drawer-module-item${module2.active ? " is-active" : ""}" data-drawer-module-id="${escapeHtml(module2.id)}" type="button">
        <span><strong>${escapeHtml(module2.id)}</strong><small>${escapeHtml(module2.typeLabel)}</small></span>
        <span><b>${module2.drawersCount}</b><small>${drawerNoun(module2.drawersCount)}</small></span>
        ${module2.preview ? `<span class="workspace-module-preview">${module2.preview}</span>` : ""}
        <small class="workspace-module-dimensions">${escapeHtml(module2.dimensions)}${module2.copies > 1 ? ` \xB7 \xD7${module2.copies}` : ""}</small>
      </button>`).join("");
    const module = model.activeModule;
    if (!module) {
      editorHost.innerHTML = `<div class="empty drawer-workspace-empty">\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0448\u043A\u0430\u0444, \u043C\u043E\u0439\u043A\u0443 \u0438\u043B\u0438 \u0438\u043D\u0434\u0443\u043A\u0446\u0438\u044E, \u0447\u0442\u043E\u0431\u044B \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u044F\u0449\u0438\u043A\u0438.</div>`;
    } else if (module.unsupported) {
      editorHost.innerHTML = `<div class="drawer-workspace-module-head"><div><h2>${escapeHtml(module.id)} \xB7 ${escapeHtml(module.typeLabel)}</h2><p>${escapeHtml(module.dimensions)}</p></div></div><div class="empty drawer-workspace-empty">\u0423 \u044D\u0442\u043E\u0433\u043E \u0442\u0438\u043F\u0430 \u043C\u043E\u0434\u0443\u043B\u044F \u044F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0440\u0435\u0434\u0443\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u044B. \u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u043E\u0439 \u043C\u043E\u0434\u0443\u043B\u044C \u0442\u043E\u043B\u044C\u043A\u043E \u043F\u0440\u0438 \u043D\u0435\u043E\u0431\u0445\u043E\u0434\u0438\u043C\u043E\u0441\u0442\u0438.</div>`;
    } else {
      editorHost.innerHTML = `
      <div class="drawer-workspace-module-head">
        <div><h2>${escapeHtml(module.id)} \xB7 ${escapeHtml(module.typeLabel)}</h2><p>${escapeHtml(module.dimensions)}${module.copies > 1 ? ` \xB7 ${module.copies} \u044D\u043A\u0437\u0435\u043C\u043F\u043B\u044F\u0440\u0430` : ""}</p></div>
        <div class="drawer-import-actions"><button class="button button-light" type="button" data-import-guides ${module.guidePlan?.slots ? "" : "disabled"}>\u0412\u0437\u044F\u0442\u044C \u0438\u0437 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438${module.guidePlan?.slots ? " \xB7 " + module.guidePlan.slots.length : ""}</button>
        <button class="button button-light" data-drawer-add type="button">\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u044F\u0449\u0438\u043A</button>
        <button class="button button-primary" data-drawer-set type="button">\u042F\u0449\u0438\u043A\u0438 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438</button></div>
      </div>
      ${module.sections.length ? `<label class="field drawer-section-field"><span>\u0427\u0430\u0441\u0442\u044C \u043C\u043E\u0434\u0443\u043B\u044F \u0434\u043B\u044F \u044F\u0449\u0438\u043A\u043E\u0432</span><select data-drawer-section>${module.drawerSection === null ? '<option value="">\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0447\u0430\u0441\u0442\u044C</option>' : ""}${module.sections.map((section) => `<option value="${section.index}"${section.index === module.drawerSection ? " selected" : ""}>\u0427\u0430\u0441\u0442\u044C ${section.index + 1} \xB7 ${String(section.width).replace(".", ",")} \u043C\u043C</option>`).join("")}</select></label>` : ""}
      ${module.sectionError ? `<p class="facade-error" role="status">${escapeHtml(module.sectionError)} \u0414\u043E \u044D\u0442\u043E\u0433\u043E \u044D\u043A\u0441\u043F\u043E\u0440\u0442 \u043D\u0430 \u0427\u041F\u0423 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D.</p>` : ""}
      ${module.setError ? `<p class="facade-error" role="status">\u042F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u0430\u043D\u044B \u0432\u043C\u0435\u0441\u0442\u0435 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438. ${escapeHtml(module.setError)}</p>` : ""}
      ${module.gapScopes.map((scope) => `<fieldset class="drawer-gaps"><legend>\u0417\u0430\u0437\u043E\u0440\u044B${scope.openingIndex === null ? "" : ` \xB7 \u043F\u0440\u043E\u0451\u043C ${scope.openingIndex + 1}`}, \u043C\u043C</legend>
        ${[["top", "\u041D\u0430\u0434 \u0432\u0435\u0440\u0445\u043D\u0438\u043C"], ["gap", "\u041C\u0435\u0436\u0434\u0443"], ["bottom", "\u041F\u043E\u0434 \u043D\u0438\u0436\u043D\u0438\u043C"]].filter(([key]) => key !== "gap" || scope.count > 1).map(([key, label]) => `<label class="field"><span>${label}</span><input type="number" min="0" step="0.1" data-drawer-gap="${key}" data-gap-scope="${scope.openingIndex ?? "all"}" value="${scope.gaps[key] ?? ""}" ${scope.gaps[key] === null ? 'placeholder="\u0440\u0430\u0437\u043D\u044B\u0435"' : ""}></label>`).join("")}</fieldset>`).join("")}
      <div class="drawer-workspace-readonly" aria-label="\u041F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u043C\u043E\u0434\u0443\u043B\u044F \u0442\u043E\u043B\u044C\u043A\u043E \u0434\u043B\u044F \u0447\u0442\u0435\u043D\u0438\u044F">${module.guidePlan?.error || (module.drawers.some((drawer) => drawer.set.facade?.linked) ? "\u0418\u0437\u043C\u0435\u043D\u0438\u0442\u0435 \u0437\u0430\u0437\u043E\u0440 \u0438\u043B\u0438 \u0432\u044B\u0441\u043E\u0442\u0443 \u0444\u0430\u0441\u0430\u0434\u0430, \u0438 \u043E\u0441\u044C, \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u0438 \u0431\u043E\u0440\u0442 \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F. \u0411\u043E\u0440\u0442 \u0438\u043B\u0438 \u0433\u043B\u0443\u0431\u0438\u043D\u0430, \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0435 \u0432\u0440\u0443\u0447\u043D\u0443\u044E, \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u0442\u0441\u044F. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043C\u043E\u043D\u0442\u0430\u0436\u043D\u044B\u0435 \u0437\u0430\u0437\u043E\u0440\u044B." : "") || "\u041E\u0434\u043D\u0430 \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0430 \u043D\u0430 \u043A\u0430\u0436\u0434\u0443\u044E \u043E\u0441\u044C, \u0441\u0432\u0435\u0440\u0445\u0443 \u0432\u043D\u0438\u0437. \u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0441\u044F. \u0412\u044B\u0441\u043E\u0442\u044B \u043E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u043E\u0432\u043E\u0447\u043D\u044B\u0435, \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043C\u043E\u043D\u0442\u0430\u0436\u043D\u044B\u0435 \u0437\u0430\u0437\u043E\u0440\u044B."}</div>
      <div class="drawer-workspace-list">${module.drawers.length ? module.drawers.map((drawer) => renderDrawerRow(drawer, module.drawers.length)).join("") : `<div class="empty">\u0412 \u044D\u0442\u043E\u043C \u043C\u043E\u0434\u0443\u043B\u0435 \u044F\u0449\u0438\u043A\u043E\u0432 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442. \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u042F\u0449\u0438\u043A\u0438 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438\xBB, \u0447\u0442\u043E\u0431\u044B \u0441\u0440\u0430\u0437\u0443 \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u0444\u0430\u0441\u0430\u0434\u044B, \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443 \u0438 \u044F\u0449\u0438\u043A\u0438.</div>`}</div>`;
    }
    moduleListHost.querySelectorAll("[data-drawer-module-id]").forEach((button2) => button2.addEventListener("click", () => callbacks.onSelectModule?.(button2.dataset.drawerModuleId)));
    editorHost.querySelector("[data-import-guides]")?.addEventListener("click", () => callbacks.onImportGuides?.());
    editorHost.querySelector("[data-drawer-section]")?.addEventListener("change", (event) => {
      if (event.currentTarget.value !== "") callbacks.onSection?.(Number(event.currentTarget.value));
    });
    editorHost.querySelector("[data-drawer-add]")?.addEventListener("click", () => callbacks.onAdd?.());
    editorHost.querySelector("[data-drawer-set]")?.addEventListener("click", () => callbacks.onDrawerSet?.());
    editorHost.querySelectorAll("[data-drawer-fit]").forEach((button2) => button2.addEventListener("click", () => callbacks.onFit?.(Number(button2.dataset.drawerIndex))));
    editorHost.querySelectorAll("[data-drawer-link]").forEach((input2) => input2.addEventListener("change", () => callbacks.onLink?.(Number(input2.dataset.drawerIndex), input2.checked)));
    editorHost.querySelectorAll("[data-drawer-facade]").forEach((input2) => input2.addEventListener("change", () => callbacks.onFacadeHeight?.(Number(input2.dataset.drawerIndex), input2.valueAsNumber)));
    editorHost.querySelectorAll("[data-drawer-gap]").forEach((input2) => input2.addEventListener("change", () => callbacks.onGap?.(input2.dataset.gapScope === "all" ? null : Number(input2.dataset.gapScope), input2.dataset.drawerGap, input2.valueAsNumber)));
    editorHost.querySelectorAll("[data-drawer-delete]").forEach((button2) => button2.addEventListener("click", () => callbacks.onDelete?.(Number(button2.dataset.drawerIndex))));
    editorHost.querySelectorAll("[data-drawer-duplicate]").forEach((button2) => button2.addEventListener("click", () => callbacks.onDuplicate?.(Number(button2.dataset.drawerIndex))));
    editorHost.querySelectorAll("[data-drawer-move]").forEach((button2) => button2.addEventListener("click", () => callbacks.onMove?.(Number(button2.dataset.drawerIndex), Number(button2.dataset.drawerMove))));
    editorHost.querySelectorAll("[data-drawer-step]").forEach((button2) => button2.addEventListener("click", () => callbacks.onStep?.(Number(button2.dataset.drawerIndex), Number(button2.dataset.drawerStep))));
    editorHost.querySelectorAll("[data-drawer-field]").forEach((input2) => {
      const commit = () => callbacks.onCommit?.(Number(input2.dataset.drawerIndex), input2.dataset.drawerField, input2.value);
      input2.addEventListener("change", commit);
      if (input2.tagName === "INPUT") input2.addEventListener("blur", commit);
    });
  }

  // src/ui/features/drawer-set-wizard.js
  var PICTURES = [["equal", "\u0420\u0430\u0432\u043D\u044B\u0435", [1, 1, 1]], ["low-top", "\u0412\u0435\u0440\u0445\u043D\u0438\u0439 \u043D\u0438\u0437\u043A\u0438\u0439", [1, 2, 2]], ["own", "\u0421\u0432\u043E\u0438 \u0432\u044B\u0441\u043E\u0442\u044B", [3, 1, 2]]];
  var GAP_FIELDS = [["top", "\u041D\u0430\u0434 \u0432\u0435\u0440\u0445\u043D\u0438\u043C"], ["gap", "\u041C\u0435\u0436\u0434\u0443"], ["bottom", "\u041F\u043E\u0434 \u043D\u0438\u0436\u043D\u0438\u043C"]];
  var number2 = (value) => String(round1(value)).replace(".", ",");
  var axisWord = (count2) => ({ one: "\u043E\u0441\u044C", few: "\u043E\u0441\u0438" })[new Intl.PluralRules("ru").select(count2)] || "\u043E\u0441\u0435\u0439";
  function pictureIcon(weights) {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let y = 3;
    return `<svg viewBox="0 0 48 52" aria-hidden="true" focusable="false">${weights.map((weight) => {
      const h = 46 * weight / total, top = y;
      y += h;
      return `<rect x="4" y="${top + 1}" width="40" height="${h - 2}" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M19 ${top + h / 2}h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`;
    }).join("")}</svg>`;
  }
  function previewSvg(module, project, plan, drawers, openings) {
    const scale = 300 / Math.max(module.height_mm, module.width_mm * 1.1), t = project.materialThickness_mm * scale;
    const w = module.width_mm * scale, h = module.height_mm * scale;
    const middle = (plan.left + plan.width / 2) * scale;
    const partitions = partitionLayout(module, t, w - 2 * t, t, project.materialThickness_mm).partitions.map((x) => `<rect x="${x}" y="${t}" width="${t}" height="${h - 2 * t}" class="ds-board"/>`).join("");
    const shelves2 = openings.slice(0, -1).map((opening) => `<rect x="${t}" y="${opening.end * scale}" width="${w - 2 * t}" height="${t}" class="ds-board"/>`).join("");
    const fronts = plan.fronts.map((front, index) => {
      const y = front.top * scale, fh = front.height * scale, side = drawers?.[index];
      const big = fh > 34;
      return `<rect x="${plan.left * scale}" y="${y}" width="${plan.width * scale}" height="${fh}" rx="1.5" class="ds-front"/>
      ${fh > 11 ? `<text x="${middle}" y="${y + fh / 2 - (big && side ? 7 : 0)}" class="ds-size">${number2(front.height)}</text>` : ""}
      ${big && side ? `<text x="${middle}" y="${y + fh / 2 + 9}" class="ds-side">\u0431\u043E\u0440\u0442 ${escapeHtml(drawerSideLabel(side))}</text>` : ""}`;
    }).join("");
    const edges = plan.fronts.map((front) => [front.top, round1(front.top + front.height)]);
    const reveals = edges.slice(1).map(([top], index) => [edges[index][1], top]).filter(([from, to]) => (to - from) * scale > 10).map(([from, to]) => `<text x="${middle}" y="${(from + to) / 2 * scale}" class="ds-gap">${number2(to - from)}</text>`).join("");
    return `<svg viewBox="-2 -2 ${w + 4} ${h + 4}" role="img" aria-label="\u0421\u0445\u0435\u043C\u0430 \u0444\u0430\u0441\u0430\u0434\u043E\u0432: ${plan.fronts.map((front) => number2(front.height)).join(", ")} \u043C\u043C"><rect width="${w}" height="${h}" class="ds-body"/>${partitions}${shelves2}${fronts}${reveals}</svg>`;
  }
  function openDrawerSetWizard({ documentRef = document, module, project, settings, openingIndex = null, onApply } = {}) {
    documentRef.querySelector(".drawer-set-dialog")?.remove();
    const openings = drawerSetOpenings(module, project);
    const sections = moduleSections(module, project.materialThickness_mm);
    if (sections.length) module = { ...module, drawerSection: defaultDrawerSection(module, project.materialThickness_mm) };
    const savedScheme = (scope) => copyFacades(scope === null ? module.facadeScheme : module.openingFacadeSchemes?.[scope]);
    const largest = openings.reduce((best, opening) => opening.clearance > best.clearance ? opening : best, openings[0]);
    const askOffset = needsAxisOffset(project, settings);
    const state2 = { scope: null, count: 3, picture: "equal", inset: false, scheme: null, gaps: null, next: null, last: null };
    const previousFocus = documentRef.activeElement;
    let result = null;
    const readOffsets = () => askOffset ? { next: state2.next, last: state2.last ?? state2.next } : null;
    function rebuild() {
      state2.scheme = drawerSetScheme(module, project, {
        openingIndex: state2.scope,
        count: state2.count,
        picture: state2.picture === "own" ? "equal" : state2.picture,
        inset: state2.inset,
        offsets: readOffsets(),
        gaps: state2.gaps
      });
    }
    function countLimit() {
      if (askOffset && !(state2.next > 0)) return DRAWER_SET_MAX;
      for (let count2 = DRAWER_SET_MAX; count2 > 0; count2 -= 1) {
        const scheme2 = drawerSetScheme(module, project, { openingIndex: state2.scope, count: count2, inset: state2.inset, offsets: readOffsets(), gaps: state2.gaps });
        if (buildDrawerSet(module, project, settings, { openingIndex: state2.scope, scheme: scheme2 }).module) return count2;
      }
      return 0;
    }
    function chooseScope(scope) {
      state2.scope = scope;
      const saved = savedScheme(scope);
      if (saved && saved.rows.length <= DRAWER_SET_MAX) {
        Object.assign(state2, { scheme: saved, count: saved.rows.length, picture: "own", inset: saved.inset === true });
        state2.gaps = schemeGaps(fitDrawerSetScheme(module, project, scope, saved));
        saved.rows.forEach((row) => {
          row.guide = true;
        });
        if (askOffset) Object.assign(state2, { last: saved.rows.at(-1).offset, next: saved.rows[0].offset });
      } else {
        state2.inset = scope !== null;
        state2.gaps = defaultDrawerSetGaps(project, state2.inset);
        if (state2.picture === "own") state2.picture = "equal";
        state2.count = Math.max(1, Math.min(3, countLimit()));
        rebuild();
      }
    }
    const dialog = documentRef.createElement("dialog");
    dialog.className = "visual-create-dialog drawer-set-dialog";
    dialog.setAttribute("aria-labelledby", "drawer-set-title");
    dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="drawer-set-title">\u042F\u0449\u0438\u043A\u0438 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438</h2><p>${escapeHtml(module.id)} \xB7 ${number2(module.width_mm)} \xD7 ${number2(module.height_mm)} \xD7 ${number2(module.depth_mm)} \u043C\u043C</p></div>
      <button class="vc-close" type="button" data-ds-close aria-label="\u0417\u0430\u043A\u0440\u044B\u0442\u044C">\xD7</button></header>
    <div class="drawer-set-body">
      <div class="drawer-set-controls">
        ${sections.length ? `<label class="vc-field"><span>\u0412 \u043A\u0430\u043A\u043E\u0439 \u0447\u0430\u0441\u0442\u0438 \u043C\u043E\u0434\u0443\u043B\u044F</span><select data-ds-section>${sections.map((section) => `<option value="${section.index}"${section.index === module.drawerSection ? " selected" : ""}>\u0427\u0430\u0441\u0442\u044C ${section.index + 1} \xB7 ${number2(section.width)} \u043C\u043C${copySectionShelves(module)[section.index] ? " \xB7 \u0435\u0441\u0442\u044C \u043F\u043E\u043B\u043A\u0438" : ""}</option>`).join("")}</select></label>` : ""}
        ${openings.length > 1 ? `<label class="vc-field"><span>\u0413\u0434\u0435 \u0441\u0434\u0435\u043B\u0430\u0442\u044C \u044F\u0449\u0438\u043A\u0438</span><select data-ds-scope><option value="all">\u0412\u0435\u0441\u044C \u043A\u043E\u0440\u043F\u0443\u0441</option>${openings.map((opening) => `<option value="${opening.index}">\u041F\u0440\u043E\u0451\u043C ${opening.index + 1} \u0441\u0432\u0435\u0440\u0445\u0443 \xB7 ${number2(opening.clearance)} \u043C\u043C</option>`).join("")}</select></label>` : ""}
        <div class="vc-field"><span id="ds-count-label">\u0421\u043A\u043E\u043B\u044C\u043A\u043E \u044F\u0449\u0438\u043A\u043E\u0432</span><div class="ds-counts" role="group" aria-labelledby="ds-count-label">${Array.from({ length: DRAWER_SET_MAX }, (_, i) => `<button type="button" data-ds-count="${i + 1}">${i + 1}</button>`).join("")}</div></div>
        <div class="vc-field"><span id="ds-picture-label">\u041A\u0430\u043A \u0440\u0430\u0437\u0434\u0435\u043B\u0438\u0442\u044C \u0444\u0430\u0441\u0430\u0434\u044B</span><div class="ds-pictures" role="group" aria-labelledby="ds-picture-label">${PICTURES.map(([key, label, weights]) => `<button type="button" data-ds-picture="${key}">${pictureIcon(weights)}<span>${label}</span></button>`).join("")}</div></div>
        <div class="ds-heights" data-ds-heights></div>
        ${askOffset ? `<div class="ds-offsets"><label class="vc-field"><span>\u041E\u0441\u044C \u043E\u0442 \u043D\u0438\u0437\u0430 \u0444\u0430\u0441\u0430\u0434\u0430, \u043C\u043C</span><input type="number" min="0.1" step="0.1" data-ds-offset="next"></label><label class="vc-field"><span>\u0423 \u043D\u0438\u0436\u043D\u0435\u0433\u043E \u0444\u0430\u0441\u0430\u0434\u0430, \u043C\u043C</span><input type="number" min="0.1" step="0.1" data-ds-offset="last"></label><p class="vc-hint">\u0414\u043B\u044F \u044D\u0442\u043E\u0439 \u0441\u0438\u0441\u0442\u0435\u043C\u044B \u0432\u043E\u0437\u044C\u043C\u0438\u0442\u0435 \u043E\u0442\u0441\u0442\u0443\u043F\u044B \u0438\u0437 \u0447\u0435\u0440\u0442\u0435\u0436\u0430 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439.</p></div>` : ""}
        <div class="vc-field"><span id="ds-gap-label">\u0417\u0430\u0437\u043E\u0440\u044B, \u043C\u043C</span><div class="ds-gaps" role="group" aria-labelledby="ds-gap-label">${GAP_FIELDS.map(([key, label]) => `<label class="vc-field"><span>${label}</span><input type="number" min="0" step="0.1" data-ds-gap="${key}"></label>`).join("")}</div></div>
        <label class="vc-check"><input type="checkbox" data-ds-inset> \u0412\u043A\u043B\u0430\u0434\u043D\u044B\u0435 \u0444\u0430\u0441\u0430\u0434\u044B, \u0432\u043D\u0443\u0442\u0440\u0438 \u043A\u043E\u0440\u043F\u0443\u0441\u0430</label>
      </div>
      <div class="drawer-set-preview" data-ds-preview></div>
      <div class="drawer-set-result" role="status"><p class="vc-errors" data-ds-error hidden></p><p class="vc-hint" data-ds-note></p></div>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-ds-close>\u041E\u0442\u043C\u0435\u043D\u0430</button><button type="submit" class="button button-primary" data-vc-submit>\u0413\u043E\u0442\u043E\u0432\u043E</button></footer>
  </form>`;
    const q = (selector) => dialog.querySelector(selector);
    function renderHeights() {
      q("[data-ds-heights]").hidden = state2.picture !== "own";
      if (state2.picture !== "own") return;
      q("[data-ds-heights]").innerHTML = state2.scheme.rows.map((row, index) => `<label class="vc-field"><span>\u0424\u0430\u0441\u0430\u0434 ${index + 1}${index === 0 ? " \xB7 \u0432\u0435\u0440\u0445\u043D\u0438\u0439" : ""}<small data-ds-auto="${index}"></small></span><input type="number" min="0.1" step="0.1" data-ds-height="${index}"></label>`).join("");
      dialog.querySelectorAll("[data-ds-height]").forEach((input2) => {
        input2.addEventListener("input", () => {
          if (!(input2.valueAsNumber > 0)) return;
          setFrontHeight(state2.scheme, Number(input2.dataset.dsHeight), input2.valueAsNumber);
          update();
        });
        input2.addEventListener("blur", update);
      });
    }
    function update() {
      fitDrawerSetScheme(module, project, state2.scope, state2.scheme);
      const most = countLimit();
      dialog.querySelectorAll("[data-ds-count]").forEach((button2) => {
        button2.setAttribute("aria-pressed", String(Number(button2.dataset.dsCount) === state2.count));
        button2.classList.toggle("is-too-many", Number(button2.dataset.dsCount) > most);
      });
      dialog.querySelectorAll("[data-ds-picture]").forEach((button2) => {
        button2.setAttribute("aria-pressed", String(button2.dataset.dsPicture === state2.picture));
        button2.disabled = state2.count === 1 && button2.dataset.dsPicture === "low-top";
      });
      dialog.querySelectorAll("[data-ds-height]").forEach((input2) => {
        const row = state2.scheme.rows[Number(input2.dataset.dsHeight)];
        if (input2 !== documentRef.activeElement) input2.value = row.height;
        dialog.querySelector(`[data-ds-auto="${input2.dataset.dsHeight}"]`).textContent = row.locked ? "" : " \xB7 \u0430\u0432\u0442\u043E";
      });
      q("[data-ds-inset]").checked = state2.inset;
      dialog.querySelectorAll("[data-ds-gap]").forEach((input2) => {
        const value = state2.gaps[input2.dataset.dsGap];
        if (input2 !== documentRef.activeElement) input2.value = value ?? "";
        input2.placeholder = value === null ? "\u0440\u0430\u0437\u043D\u044B\u0435" : "";
        if (input2.dataset.dsGap === "gap") input2.closest("label").hidden = state2.count === 1;
      });
      if (askOffset && !(state2.next > 0)) result = { error: "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043E\u0442\u0441\u0442\u0443\u043F \u043E\u0441\u0438 \u0438\u0437 \u0447\u0435\u0440\u0442\u0435\u0436\u0430 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439.", plan: null };
      else result = buildDrawerSet(module, project, settings, { openingIndex: state2.scope, scheme: state2.scheme, idPrefix: Date.now().toString(36) });
      if (result.plan) q("[data-ds-preview]").innerHTML = previewSvg(module, project, result.plan, result.drawers, openings);
      else if (result.error && !askOffset) q("[data-ds-preview]").innerHTML = "";
      q("[data-ds-error]").hidden = !result.error;
      q("[data-ds-error]").textContent = [result.error, most && state2.count > most ? `\u0417\u0434\u0435\u0441\u044C \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u043D\u0435 \u0431\u043E\u043B\u044C\u0448\u0435: ${most}.` : ""].filter(Boolean).join(" ");
      q("[data-vc-submit]").disabled = !!result.error;
      const old = drawerSetReplaces(module, project, state2.scope), notes = [];
      if (result.module) notes.push(`\u0421\u043E\u0437\u0434\u0430\u0434\u0438\u043C ${state2.count} ${drawerNoun(state2.count)}: \u0444\u0430\u0441\u0430\u0434\u044B, \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443 \u0438 \u043A\u043E\u0440\u043E\u0431\u0430 \u0433\u043B\u0443\u0431\u0438\u043D\u043E\u0439 ${result.drawers[0].depth_mm} \u043C\u043C.`);
      if (old.drawers || old.guides) notes.push(`\u0417\u0430\u043C\u0435\u043D\u0438\u043C \u0442\u043E, \u0447\u0442\u043E \u0435\u0441\u0442\u044C \u0441\u0435\u0439\u0447\u0430\u0441: ${old.drawers} ${drawerNoun(old.drawers)}, ${old.guides} ${axisWord(old.guides)}.`);
      if (old.otherSchemes) notes.push(state2.scope === null ? "\u0421\u0445\u0435\u043C\u044B \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0445 \u043F\u0440\u043E\u0451\u043C\u043E\u0432 \u0431\u0443\u0434\u0443\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u044B." : "\u0421\u0445\u0435\u043C\u0430 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u0432\u0441\u0435\u0433\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0431\u0443\u0434\u0435\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u0430.");
      q("[data-ds-note]").textContent = notes.join(" ");
    }
    const refresh = () => {
      renderHeights();
      update();
    };
    const close = () => {
      if (dialog.open) dialog.close();
      else dialog.remove();
    };
    q("[data-ds-section]")?.addEventListener("change", (event) => {
      module = { ...module, drawerSection: Number(event.target.value) };
      update();
    });
    if (q("[data-ds-scope]")) q("[data-ds-scope]").addEventListener("change", (event) => {
      chooseScope(event.target.value === "all" ? null : Number(event.target.value));
      refresh();
    });
    dialog.querySelectorAll("[data-ds-count]").forEach((button2) => button2.addEventListener("click", () => {
      state2.count = Number(button2.dataset.dsCount);
      if (state2.count === 1 && state2.picture === "low-top") state2.picture = "equal";
      rebuild();
      refresh();
    }));
    dialog.querySelectorAll("[data-ds-picture]").forEach((button2) => button2.addEventListener("click", () => {
      const own = button2.dataset.dsPicture === "own";
      state2.picture = button2.dataset.dsPicture;
      if (!own) rebuild();
      refresh();
    }));
    q("[data-ds-inset]").addEventListener("change", (event) => {
      state2.inset = event.target.checked;
      state2.gaps = defaultDrawerSetGaps(project, state2.inset);
      rebuild();
      refresh();
    });
    dialog.querySelectorAll("[data-ds-gap]").forEach((input2) => {
      input2.addEventListener("input", () => {
        if (!(input2.valueAsNumber >= 0)) return;
        const change = { [input2.dataset.dsGap]: input2.valueAsNumber };
        Object.assign(state2.gaps, change);
        if (state2.picture === "own") setSchemeGaps(state2.scheme, change);
        else rebuild();
        update();
      });
      input2.addEventListener("blur", update);
    });
    dialog.querySelectorAll("[data-ds-offset]").forEach((input2) => {
      input2.addEventListener("input", () => {
        state2[input2.dataset.dsOffset] = input2.valueAsNumber > 0 ? input2.valueAsNumber : null;
        const offsets = readOffsets();
        state2.scheme.rows.forEach((row, index, rows) => {
          row.offset = index === rows.length - 1 ? offsets.last : offsets.next;
        });
        update();
      });
    });
    dialog.querySelectorAll("[data-ds-close]").forEach((button2) => button2.addEventListener("click", close));
    dialog.addEventListener("close", () => {
      dialog.remove();
      previousFocus?.focus?.();
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) close();
    });
    q("form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!result?.module) return;
      onApply?.(result.module, state2.count);
      close();
    });
    const preferred = Number.isInteger(openingIndex) && openings[openingIndex] ? openingIndex : module.facadeScheme || openings.length < 2 ? null : largest.index;
    chooseScope(preferred);
    if (q("[data-ds-scope]")) q("[data-ds-scope]").value = preferred === null ? "all" : String(preferred);
    if (askOffset) for (const key of ["next", "last"]) q(`[data-ds-offset="${key}"]`).value = state2[key] ?? "";
    documentRef.body.append(dialog);
    refresh();
    dialog.showModal();
    q(`[data-ds-count="${state2.count}"]`)?.focus({ preventScroll: true });
    return dialog;
  }

  // src/ui/features/facade-editor.js
  var presets = [
    ["\u041E\u0434\u0438\u043D \u0444\u0430\u0441\u0430\u0434", [1]],
    ["\u0414\u0432\u0430 \u0440\u0430\u0432\u043D\u044B\u0445", [1, 1]],
    ["\u0422\u0440\u0438 \u0440\u0430\u0432\u043D\u044B\u0445", [1, 1, 1]],
    ["\u041D\u0438\u0437\u043A\u0438\u0439 \u0441\u0432\u0435\u0440\u0445\u0443, \u0434\u0432\u0430 \u0432\u044B\u0441\u043E\u043A\u0438\u0445", [1, 2, 2]],
    ["\u0427\u0435\u0442\u044B\u0440\u0435 \u0440\u0430\u0432\u043D\u044B\u0445", [1, 1, 1, 1]]
  ];
  function renderFacadeEditor(host, m, state2, save, apply, settings, options = {}) {
    if (!host) return;
    const n = countDrawers(m);
    const rule = facadeAxisRule(state2.drawerSlideSystem, settings);
    const thickness2 = state2.materialThickness_mm;
    const openings = shelfOpeningsFromMarks(m, thickness2, calculateShelfDrilling(m, state2).marksTop);
    const selected = Number.isInteger(options.openingIndex) ? openings[options.openingIndex] : null;
    const bottomThickness = selected ? thickness2 : facadeBottomThickness(m, thickness2);
    const savedScheme = () => selected ? m.openingFacadeSchemes?.[selected.index] : m.facadeScheme;
    const workingHeight = (scheme2) => facadeFrameHeight(m, scheme2, thickness2, selected);
    const newPreset = (weights, inset = !!selected) => presetFacades(workingHeight({ inset }), weights, { inset, thickness: thickness2, bottomThickness });
    let draft = copyFacades(savedScheme()) || newPreset(Array(Math.min(n || 2, 50)).fill(1));
    const planDraft = () => selected ? planOpeningFacades(m, draft, selected, state2.drawerSlideSystem, settings, thickness2) : planFacades(m, draft, state2.drawerSlideSystem, settings, thickness2);
    const saveDraft = () => {
      if (selected) {
        if (m.facadeScheme && !window.confirm("\u0421\u0445\u0435\u043C\u0430 \u0432\u0441\u0435\u0433\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0431\u0443\u0434\u0435\u0442 \u0437\u0430\u043C\u0435\u043D\u0435\u043D\u0430 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0445 \u043F\u0440\u043E\u0451\u043C\u043E\u0432. \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C?")) return false;
        delete m.facadeScheme;
        m.openingFacadeSchemes = { ...copyOpeningFacades(m.openingFacadeSchemes, m.shelves_count), [selected.index]: copyFacades(draft) };
      } else {
        if (Object.keys(m.openingFacadeSchemes || {}).length && !window.confirm("\u0421\u0445\u0435\u043C\u044B \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0445 \u043F\u0440\u043E\u0451\u043C\u043E\u0432 \u0431\u0443\u0434\u0443\u0442 \u0437\u0430\u043C\u0435\u043D\u0435\u043D\u044B \u0441\u0445\u0435\u043C\u043E\u0439 \u0432\u0441\u0435\u0433\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u0430. \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C?")) return false;
        delete m.openingFacadeSchemes;
        m.facadeScheme = copyFacades(draft);
      }
      return true;
    };
    const originals = state2.modules.filter((item2) => item2 !== m && item2.facadeScheme);
    const templates = state2.facadeTemplates;
    const library = globalThis.__CABINET_FACADE_LIBRARY__;
    let shared = [];
    let pending = false;
    let revision = 0;
    const input2 = (label, key, value, readonly = false) => `<label class="field"><span>${label}</span><input data-facade="${key}" type="number" min="0" step="0.1" inputmode="decimal" ${readonly ? 'readonly aria-readonly="true"' : ""} value="${Number.isFinite(value) ? value : ""}"></label>`;
    const option2 = (key, name2) => `<option value="${key}">${escapeHtml(name2)}</option>`;
    host.innerHTML = `<details class="facades"><summary>\u0421\u0445\u0435\u043C\u0430 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 <small></small></summary>
    <div class="facade-body">
      <label class="field"><span>\u041E\u0431\u043B\u0430\u0441\u0442\u044C \u0444\u0430\u0441\u0430\u0434\u043E\u0432</span><select data-facade-scope><option value="all" ${!selected ? "selected" : ""}>\u0412\u0435\u0441\u044C \u043A\u043E\u0440\u043F\u0443\u0441</option>${openings.map((o) => `<option value="${o.index}" ${selected?.index === o.index ? "selected" : ""}>\u041F\u0440\u043E\u0451\u043C ${o.index + 1} \xB7 ${o.clearance} \u043C\u043C${m.openingFacadeSchemes?.[o.index] ? " \xB7 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D" : ""}</option>`).join("")}</select></label>
      <label class="field"><span>\u0428\u0430\u0431\u043B\u043E\u043D \u0438\u043B\u0438 \u043C\u043E\u0434\u0443\u043B\u044C</span><select data-source></select></label>
      <label class="checkbox"><input data-inset type="checkbox" /> \u0412\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0439 \u0444\u0430\u0441\u0430\u0434</label>
      <label class="field"><span>\u0428\u0438\u0440\u0438\u043D\u0430 \u0444\u0430\u0441\u0430\u0434\u043E\u0432, \u043C\u043C</span><input type="number" min="0" step="0.1" inputmode="decimal" data-width></label>
      <div class="facade-gap-options">
        <label class="field"><span>\u041E\u0442\u0441\u0447\u0451\u0442 \u043E\u0442</span><select data-reference><option value="bottom">\u041D\u0438\u0437\u0430</option><option value="top">\u0412\u0435\u0440\u0445\u0430</option></select></label>
        <label class="checkbox"><input data-auto-gap type="checkbox" /> \u0410\u0432\u0442\u043E \u0437\u0430\u0437\u043E\u0440</label>
      </div>
      <section class="facade-batch">
        <div class="facade-batch-head"><strong>\u041F\u0430\u043A\u0435\u0442 \u043E\u0434\u0438\u043D\u0430\u043A\u043E\u0432\u044B\u0445 \u0444\u0430\u0441\u0430\u0434\u043E\u0432</strong><small data-opening-height></small></div>
        <div class="facade-batch-fields">
          <label class="field"><span>\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E</span><input type="number" min="1" max="50" step="1" inputmode="numeric" data-batch-count value="${Math.min(selected ? draft.rows.length : n || draft.rows.length, 50)}"></label>
          <label class="field"><span>\u041C\u0435\u0436\u0434\u0443 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438, \u043C\u043C</span><input type="number" min="0" step="0.1" inputmode="decimal" data-batch-gap value="${FACADE_GAP_MM}"></label>
          <label class="field"><span>\u0417\u0430\u0437\u043E\u0440 \u0441\u0432\u0435\u0440\u0445\u0443, \u043C\u043C</span><input type="number" min="0" step="0.1" inputmode="decimal" data-batch-top value="${FACADE_GAP_MM}"></label>
          <label class="field"><span>\u0417\u0430\u0437\u043E\u0440 \u0441\u043D\u0438\u0437\u0443, \u043C\u043C</span><input type="number" min="0" step="0.1" inputmode="decimal" data-batch-bottom value="${FACADE_GAP_MM}"></label>
          <label class="field"><span>\u0412\u044B\u0441\u043E\u0442\u0430 \u0444\u0430\u0441\u0430\u0434\u0430, \u043C\u043C</span><input type="number" min="0.1" step="0.1" inputmode="decimal" data-batch-height placeholder="\u0410\u0432\u0442\u043E"></label>
        </div>
        <button type="button" class="button button-light" data-batch-create>\u0421\u043E\u0437\u0434\u0430\u0442\u044C \u0444\u0430\u0441\u0430\u0434\u044B</button>
        <small class="facade-note">\u0412\u044B\u0441\u043E\u0442\u0430 \u043F\u0443\u0441\u0442\u0430\u044F \u2192 \u0440\u0430\u0432\u043D\u044B\u0435 \u0444\u0430\u0441\u0430\u0434\u044B \u043F\u043E \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u043C\u0443 \u043C\u0435\u0441\u0442\u0443. \u0417\u0430\u043C\u0435\u043D\u044F\u0435\u0442 \u0447\u0435\u0440\u043D\u043E\u0432\u0438\u043A \u0441\u0445\u0435\u043C\u044B.</small>
        <div role="status" data-batch-status></div>
      </section>
      <div class="facade-actions"><button type="button" data-add>+ \u0424\u0430\u0441\u0430\u0434</button><button type="button" data-lock-all>\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0432\u0441\u0435</button><button type="button" data-unlock-all>\u0421\u043D\u044F\u0442\u044C \u0444\u0438\u043A\u0441\u0430\u0446\u0438\u0438</button></div>
      <div class="facade-note" data-gap-note></div>
      <div class="facade-content"><div data-rows></div><div data-diagram></div></div>
      <div data-validation role="status"></div>
      <div class="facade-note" data-axis-note></div>
      <div class="facade-actions"><button type="button" data-remove-scope>\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0441\u0445\u0435\u043C\u0443</button><button type="button" data-save>\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0441\u0445\u0435\u043C\u0443</button><button type="button" data-apply>\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C \u043A \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0435</button></div>
      <div class="facade-actions"><input data-name placeholder="\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0448\u0430\u0431\u043B\u043E\u043D\u0430" aria-label="\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0448\u0430\u0431\u043B\u043E\u043D\u0430" maxlength="80"><button type="button" data-template>\u0412 \u0448\u0430\u0431\u043B\u043E\u043D\u044B \u043F\u0440\u043E\u0435\u043A\u0442\u0430</button>
        ${library ? '<button type="button" data-library>\u0412 \u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0443 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430</button>' : ""}</div>
      <div role="status" data-message></div>
    </div></details>`;
    const el = (key) => host.querySelector(`[data-${key}]`);
    const message = (text3) => {
      el("message").textContent = text3;
    };
    const summary = () => {
      const current = savedScheme();
      host.querySelector("summary small").textContent = current ? ` \xB7 ${current.rows.length} \u0448\u0442.` : "";
      el("remove-scope").disabled = !current;
      if (selected) {
        const opt = el("facade-scope").querySelector(`option[value="${selected.index}"]`);
        if (opt) opt.textContent = `\u041F\u0440\u043E\u0451\u043C ${selected.index + 1} \xB7 ${selected.clearance} \u043C\u043C${current ? " \xB7 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D" : ""}`;
      }
    };
    function sources() {
      el("source").innerHTML = option2("", "\u0412\u044B\u0431\u0440\u0430\u0442\u044C\u2026") + (savedScheme() ? option2("current", "\u0421\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u0430\u044F \u0441\u0445\u0435\u043C\u0430") : "") + '<optgroup label="\u0413\u043E\u0442\u043E\u0432\u044B\u0435">' + presets.map(([name2], i) => option2("p" + i, name2)).join("") + "</optgroup>" + (shared.length ? '<optgroup label="\u0411\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0430 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430">' + shared.map((item2, i) => option2("a" + i, item2.name)).join("") + "</optgroup>" : "") + (templates.length ? '<optgroup label="\u0428\u0430\u0431\u043B\u043E\u043D\u044B \u043F\u0440\u043E\u0435\u043A\u0442\u0430">' + templates.map((item2, i) => option2("t" + i, item2.name)).join("") + "</optgroup>" : "") + (originals.length ? '<optgroup label="\u0418\u0437 \u0434\u0440\u0443\u0433\u0438\u0445 \u043C\u043E\u0434\u0443\u043B\u0435\u0439">' + originals.map((item2, i) => option2("m" + i, item2.id)).join("") + "</optgroup>" : "");
    }
    function update() {
      distributeFacades(draft, workingHeight(draft), thickness2, bottomThickness);
      const auto = facadeAutoEdge(draft);
      for (const edge of ["top", "bottom"]) {
        const gapField = host.querySelector(`[data-facade="${edge}"]`);
        if (gapField && (auto === edge || document.activeElement !== gapField)) gapField.value = Number.isFinite(draft[edge]) ? draft[edge] : "";
      }
      el("reference").value = draft.referenceEdge === "top" ? "top" : "bottom";
      el("auto-gap").checked = auto !== null;
      el("opening-height").textContent = selected ? `\u041F\u0440\u043E\u0451\u043C ${selected.index + 1}: ${selected.clearance} \u043C\u043C` : `${draft.inset ? "\u0412\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u044F\u044F \u0432\u044B\u0441\u043E\u0442\u0430" : "\u0412\u044B\u0441\u043E\u0442\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430"}: ${round1(m.height_mm - (draft.inset ? thickness2 + bottomThickness : 0))} \u043C\u043C`;
      el("gap-note").textContent = (auto === null ? "\u0412\u0435\u0440\u0445\u043D\u0438\u0439 \u0438 \u043D\u0438\u0436\u043D\u0438\u0439 \u0437\u0430\u0437\u043E\u0440\u044B \u0437\u0430\u0434\u0430\u044E\u0442\u0441\u044F \u0432\u0440\u0443\u0447\u043D\u0443\u044E." : `${auto === "top" ? "\u0412\u0435\u0440\u0445\u043D\u0438\u0439" : "\u041D\u0438\u0436\u043D\u0438\u0439"} \u0437\u0430\u0437\u043E\u0440 \u0440\u0430\u0441\u0441\u0447\u0438\u0442\u044B\u0432\u0430\u0435\u0442\u0441\u044F \u0438\u0437 \u043E\u0441\u0442\u0430\u0442\u043A\u0430; \u043F\u0440\u043E\u0442\u0438\u0432\u043E\u043F\u043E\u043B\u043E\u0436\u043D\u044B\u0439 \u0437\u0430\u0434\u0430\u0451\u0442\u0441\u044F \u0432\u0440\u0443\u0447\u043D\u0443\u044E.`) + " \u0421\u0432\u043E\u0431\u043E\u0434\u043D\u044B\u0435 \u0444\u0430\u0441\u0430\u0434\u044B \u0434\u0435\u043B\u044F\u0442 \u043E\u0441\u0442\u0430\u0442\u043E\u043A \u043F\u043E\u0440\u043E\u0432\u043D\u0443. \u0427\u0442\u043E\u0431\u044B \u0432\u0432\u0435\u0441\u0442\u0438 \u0432\u044B\u0441\u043E\u0442\u0443, \u0432\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \xAB\u0424\u0438\u043A\u0441\xBB.";
      el("inset").checked = draft.inset === true;
      el("axis-note").textContent = "\u0412\u0441\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u0432 \u043C\u043C. \u0424\u0430\u0441\u0430\u0434\u044B \u0438\u0434\u0443\u0442 \u0441\u0432\u0435\u0440\u0445\u0443 \u0432\u043D\u0438\u0437. " + (selected ? "\u0417\u0430\u0437\u043E\u0440\u044B \u043E\u0442 \u0433\u0440\u0430\u043D\u0438\u0446 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0451\u043C\u0430. \u041E\u0441\u0438 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438 \u043E\u0442 \u043D\u0438\u0437\u0430 \u0432\u0441\u0435\u0433\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u0430. " : "") + (draft.inset ? "\u0412\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0439 \u0444\u0430\u0441\u0430\u0434: \u0437\u0430\u0437\u043E\u0440\u044B \u0438\u0437\u043C\u0435\u0440\u044F\u044E\u0442\u0441\u044F \u043E\u0442 \u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0445 \u043A\u0440\u0430\u0451\u0432 \u043A\u043E\u0440\u043F\u0443\u0441\u0430. " + (rule ? `${rule.name} \xB7 \u041A\u0430\u0436\u0434\u0430\u044F \u043E\u0441\u044C (\u0432\u043A\u043B\u044E\u0447\u0430\u044F \u043D\u0438\u0436\u043D\u044E\u044E) \u2014 ${rule.next} \u043C\u043C \u043E\u0442 \u043D\u0438\u0436\u043D\u0435\u0439 \u043A\u0440\u043E\u043C\u043A\u0438 \u0441\u0432\u043E\u0435\u0433\u043E \u0444\u0430\u0441\u0430\u0434\u0430.` : "\u041E\u0442\u0441\u0442\u0443\u043F \u043E\u0441\u0438 \u0438\u0437\u043C\u0435\u0440\u044F\u0435\u0442\u0441\u044F \u043E\u0442 \u043D\u0438\u0436\u043D\u0435\u0439 \u043A\u0440\u043E\u043C\u043A\u0438 \u0441\u0432\u043E\u0435\u0433\u043E \u0444\u0430\u0441\u0430\u0434\u0430.") : rule ? `${rule.name} \xB7 \u041D\u0438\u0436\u043D\u044F\u044F \u043E\u0441\u044C \u2014 ${rule.first} \u043C\u043C \u043E\u0442 \u043D\u0438\u0437\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430. \u041E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435 \u2014 ${rule.next} \u043C\u043C \u0432\u044B\u0448\u0435 \u043D\u0438\u0436\u043D\u0435\u0439 \u043A\u0440\u043E\u043C\u043A\u0438 \u0441\u0432\u043E\u0435\u0433\u043E \u0444\u0430\u0441\u0430\u0434\u0430 \u0441 \u0443\u0447\u0451\u0442\u043E\u043C \u0437\u0430\u0437\u043E\u0440\u043E\u0432.` : "\u041E\u0442\u0441\u0442\u0443\u043F \u043E\u0441\u0438 \u0438\u0437\u043C\u0435\u0440\u044F\u0435\u0442\u0441\u044F \u0432\u0432\u0435\u0440\u0445 \u043E\u0442 \u043D\u0438\u0436\u043D\u0435\u0439 \u043A\u0440\u043E\u043C\u043A\u0438 \u043A\u0430\u0436\u0434\u043E\u0433\u043E \u0444\u0430\u0441\u0430\u0434\u0430. \u0421\u0432\u0435\u0440\u044C\u0442\u0435 \u0435\u0433\u043E \u0441 \u0447\u0435\u0440\u0442\u0435\u0436\u043E\u043C \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439.");
      draft.rows.forEach((row, i) => {
        const height2 = host.querySelector('[data-facade="' + i + '.height"]');
        height2.disabled = !row.locked;
        if (!row.locked) height2.value = row.height;
      });
      const plan = planDraft();
      if (library) el("library").disabled = pending || !!plan.error;
      if (document.activeElement !== el("width")) {
        const edges = facadeInsets(draft, thickness2, bottomThickness);
        el("width").value = round1(facadeSpace(m, draft, thickness2).width - edges.left - edges.right);
      }
      const status = el("validation");
      el("save").disabled = el("template").disabled = !!plan.error;
      el("apply").disabled = true;
      el("diagram").innerHTML = "";
      message("");
      status.classList.toggle("facade-error", !!plan.error);
      if (plan.error) {
        status.textContent = draft.rows.some((row) => !row.locked && row.height === 0) ? "\u0414\u043B\u044F \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u044B\u0445 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u043D\u0435 \u043E\u0441\u0442\u0430\u043B\u043E\u0441\u044C \u0432\u044B\u0441\u043E\u0442\u044B. \u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u0438\u043B\u0438 \u0437\u0430\u0437\u043E\u0440\u044B." : plan.error;
        return;
      }
      const scale = 260 / Math.max(m.height_mm, m.width_mm);
      const width = m.width_mm * scale, height = m.height_mm * scale;
      const shelves2 = selected || draft.inset ? calculateShelfDrilling(m, state2).marksTop.map((mark, i) => {
        const y = (mark - 5 - thickness2) * scale;
        return `<rect data-facade-shelf="${i + 1}" x="${thickness2 * scale}" y="${y}" width="${Math.max(0, width - 2 * thickness2 * scale)}" height="${thickness2 * scale}" fill="#737b80" fill-opacity=".15" stroke="#616b72" stroke-width=".8" stroke-dasharray="3 2"/>`;
      }).join("") : "";
      const shapes = plan.fronts.map((f2, i) => {
        const y = f2.top * scale, h = f2.height * scale;
        const axis = (m.height_mm - f2.axis) * scale;
        return `<rect x="${plan.left * scale}" y="${y}" width="${plan.width * scale}" height="${h}" fill="#e5f4ed" stroke="#3b847e" stroke-width="1"/>
        ${f2.axis !== null ? `<path d="M0 ${axis}H${width}" stroke="#b25023" stroke-dasharray="4 3"/>` : ""}
        ${h > 20 && plan.width * scale > 65 ? `<text x="${(plan.left + plan.width / 2) * scale}" y="${y + h / 2}" fill="#163d34" font-size="12" text-anchor="middle" dominant-baseline="middle">${i + 1} \xB7 ${f2.height}</text>` : ""}`;
      }).join("");
      el("diagram").innerHTML = `<svg role="img" aria-label="\u0424\u0430\u0441\u0430\u0434\u044B \u0438 \u043E\u0441\u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445" viewBox="-2 -2 ${width + 4} ${height + 4}">${draft.inset ? `<rect width="${width}" height="${height}" fill="#e4e4e4" stroke="#6c7476"/><rect x="${thickness2 * scale}" y="${thickness2 * scale}" width="${Math.max(0, width - 2 * thickness2 * scale)}" height="${Math.max(0, height - (thickness2 + bottomThickness) * scale)}" fill="#fff"/>` : ""}${selected ? `<rect x="0" y="${selected.start * scale}" width="${width}" height="${selected.clearance * scale}" fill="none" stroke="#8aac91" stroke-dasharray="3 2"/>` : ""}${shapes}${shelves2}</svg>${shelves2 ? '<div class="facade-note">\u041F\u0443\u043D\u043A\u0442\u0438\u0440 \u2014 \u043F\u043E\u043B\u043A\u0438 \u0432\u043D\u0443\u0442\u0440\u0438 \u043A\u043E\u0440\u043F\u0443\u0441\u0430</div>' : ""}`;
      const notes = [`\u0428\u0438\u0440\u0438\u043D\u0430 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 ${plan.width} \u043C\u043C`];
      if (plan.ready) {
        notes.push("\u041E\u0441\u0438 \u043E\u0442 \u043D\u0438\u0437\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0441\u0432\u0435\u0440\u0445\u0443 \u0432\u043D\u0438\u0437 \u2014 " + plan.guides.map((g) => g.axisOffset_mm).join(" / ") + " \u043C\u043C");
        const { points, guidePatternError } = calculateShelfDrilling({ ...m, shelfGuidesEnabled: true, shelfGuides: selected ? combineOpeningGuides(m, selected, plan) : plan.guides }, state2);
        if (guidePatternError) notes.push(guidePatternError);
        const invalid = points.some((p) => p.kind === "guide" && p.invalid);
        if (invalid) notes.push("\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u0432\u044B\u0445\u043E\u0434\u044F\u0442 \u0437\u0430 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B");
        el("apply").disabled = invalid;
      } else if (plan.guides.length) notes.push(rule ? "\u041E\u0441\u044C \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u0433\u0440\u0430\u043D\u0438\u0446\u0443 \u0444\u0430\u0441\u0430\u0434\u0430. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u044B \u0438 \u0437\u0430\u0437\u043E\u0440\u044B" : "\u0414\u043B\u044F \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438 \u0443\u043A\u0430\u0436\u0438\u0442\u0435 \u043E\u0442\u0441\u0442\u0443\u043F \u043A\u0430\u0436\u0434\u043E\u0439 \u043E\u0441\u0438 \u0432\u043D\u0443\u0442\u0440\u0438 \u0444\u0430\u0441\u0430\u0434\u0430");
      if (!selected && n && plan.guides.length !== n) notes.push(`\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E. \u042F\u0449\u0438\u043A\u043E\u0432 ${n}, \u043E\u0441\u0435\u0439 ${plan.guides.length}`);
      status.textContent = notes.join(". ");
    }
    function render() {
      const auto = facadeAutoEdge(draft);
      el("rows").innerHTML = draft.rows.map((r, i) => `<div class="facade-row">
      <div class="facade-actions"><strong>\u0424\u0430\u0441\u0430\u0434 ${i + 1}</strong>
      <label><input type="checkbox" data-locked="${i}" ${r.locked ? "checked" : ""}> \u0424\u0438\u043A\u0441</label>
      <label><input type="checkbox" data-guide="${i}" ${r.guide ? "checked" : ""}> \u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0430\u044F</label>
      <button type="button" data-remove="${i}" aria-label="\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0444\u0430\u0441\u0430\u0434 ${i + 1}" ${draft.rows.length === 1 ? "disabled" : ""}>\xD7</button></div>
      <div class="facade-sizes">
      ${i === 0 ? input2("\u0417\u0430\u0437\u043E\u0440 \u0441\u0432\u0435\u0440\u0445\u0443" + (auto === "top" ? " \xB7 \u0430\u0432\u0442\u043E" : ""), "top", draft.top, auto === "top") : ""}
      ${input2("\u0412\u044B\u0441\u043E\u0442\u0430", i + ".height", r.height)}
      ${i < draft.rows.length - 1 ? input2("\u0417\u0430\u0437\u043E\u0440 \u043D\u0438\u0436\u0435", i + ".gap", r.gap) : input2("\u0417\u0430\u0437\u043E\u0440 \u0441\u043D\u0438\u0437\u0443" + (auto === "bottom" ? " \xB7 \u0430\u0432\u0442\u043E" : ""), "bottom", draft.bottom, auto === "bottom")}
      ${r.guide && !rule ? input2("\u041E\u0442\u0441\u0442\u0443\u043F \u043E\u0441\u0438", i + ".offset", r.offset) : ""}</div></div>`).join("");
      update();
    }
    el("source").onchange = (event) => {
      const key = event.target.value;
      if (!key) return;
      const index = Number(key.slice(1));
      if (key[0] === "p") {
        const old = draft;
        draft = newPreset(presets[index][1], old.inset === true);
        if (old.referenceEdge) draft.referenceEdge = old.referenceEdge;
        if (old.autoGap === false) draft.autoGap = false;
      } else if (key === "current") draft = copyFacades(savedScheme());
      else if (key[0] === "m") draft = copyFacades(originals[index].facadeScheme);
      else {
        const item2 = (key[0] === "a" ? shared : templates)[index];
        draft = copyFacades(item2.scheme);
        el("name").value = item2.name;
      }
      render();
      event.target.value = "";
    };
    el("inset").onchange = (event) => {
      if (event.target.checked) {
        draft.inset = true;
        for (const key of ["top", "bottom", "left", "right"]) if (draft[key] === 0) draft[key] = 2;
      } else delete draft.inset;
      render();
    };
    host.oninput = (event) => {
      if (event.target === el("width")) {
        const width = event.target.valueAsNumber;
        const remain = round1(facadeSpace(m, draft, thickness2).width - width - (draft.inset ? 2 * thickness2 : 0));
        draft.left = Number.isFinite(width) ? round1(remain / 2) : null;
        draft.right = Number.isFinite(width) ? round1(remain - draft.left) : null;
        update();
        return;
      }
      const field2 = event.target.dataset.facade;
      if (!field2 || field2 === facadeAutoEdge(draft)) return;
      const [key, prop] = field2.split(".");
      const value = event.target.value === "" ? null : round1(event.target.valueAsNumber);
      if (prop) draft.rows[key][prop] = value;
      else draft[key] = value;
      update();
    };
    el("reference").onchange = (event) => {
      draft.referenceEdge = event.target.value;
      render();
    };
    el("auto-gap").onchange = (event) => {
      if (event.target.checked) delete draft.autoGap;
      else draft.autoGap = false;
      render();
    };
    el("batch-create").onclick = () => {
      const count2 = el("batch-count").valueAsNumber, gap2 = el("batch-gap").valueAsNumber;
      const frontHeight = el("batch-height").value === "" ? null : el("batch-height").valueAsNumber;
      const topGap = el("batch-top").valueAsNumber, bottomGap = el("batch-bottom").valueAsNumber;
      const next = batchFacades(draft, workingHeight(draft), { count: count2, gap: gap2, frontHeight, topGap, bottomGap, thickness: thickness2, bottomThickness });
      if (!next) {
        el("batch-status").textContent = "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043E\u0442 1 \u0434\u043E 50, \u043D\u0435\u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u0439 \u0437\u0430\u0437\u043E\u0440 \u0438 \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u0443\u044E \u0432\u044B\u0441\u043E\u0442\u0443 (\u0438\u043B\u0438 \u043E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u0443 \u043F\u0443\u0441\u0442\u043E\u0439).";
        return;
      }
      draft = next;
      render();
      const plan = planDraft();
      el("batch-status").textContent = plan.error ? plan.error : `\u0421\u043E\u0437\u0434\u0430\u043D\u043E: ${count2} \xD7 ${draft.rows[0].height} \u043C\u043C. ${facadeAutoEdge(draft) === "top" ? "\u0412\u0435\u0440\u0445\u043D\u0438\u0439" : facadeAutoEdge(draft) === "bottom" ? "\u041D\u0438\u0436\u043D\u0438\u0439" : "\u041A\u0440\u0430\u0439\u043D\u0438\u0435"} \u0437\u0430\u0437\u043E\u0440${facadeAutoEdge(draft) === null ? "\u044B" : ""}: ${facadeAutoEdge(draft) === null ? `${draft.top} / ${draft.bottom}` : draft[facadeAutoEdge(draft)]} \u043C\u043C.`;
    };
    const resetAutoTarget = () => {
      const edge = facadeAutoEdge(draft);
      if (edge) draft[edge] = draft.autoGapTarget ?? 4;
    };
    el("rows").onchange = (event) => {
      const locked = event.target.dataset.locked;
      if (locked !== void 0) {
        if (!event.target.checked && draft.rows.every((row) => row.locked)) resetAutoTarget();
        draft.rows[locked].locked = event.target.checked;
        update();
        return;
      }
      const i = event.target.dataset.guide;
      if (i === void 0) return;
      draft.rows[i].guide = event.target.checked;
      render();
    };
    el("rows").onclick = (event) => {
      const i = event.target.dataset.remove;
      if (i === void 0) return;
      draft.rows.splice(Number(i), 1);
      render();
    };
    el("add").onclick = () => {
      if (draft.rows.every((row) => row.locked)) resetAutoTarget();
      draft.rows.push({ height: 0, locked: false, gap: FACADE_GAP_MM, guide: true, offset: null });
      render();
    };
    function lockAll(locked) {
      if (!locked && draft.rows.every((row) => row.locked)) resetAutoTarget();
      draft.rows.forEach((row) => {
        row.locked = locked;
      });
      render();
    }
    el("lock-all").onclick = () => lockAll(true);
    el("unlock-all").onclick = () => lockAll(false);
    if (library) {
      host.querySelector("details").ontoggle = async (event) => {
        if (!event.target.open) return;
        const request = ++revision;
        try {
          const result = await library.list();
          if (request !== revision) return;
          shared = result;
          sources();
        } catch {
          message("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0443. \u0417\u0430\u043A\u0440\u043E\u0439\u0442\u0435 \u0438 \u0441\u043D\u043E\u0432\u0430 \u043E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u0441\u0445\u0435\u043C\u0443.");
        }
      };
      el("library").onclick = async () => {
        const name2 = el("name").value.trim();
        if (!name2) return message("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0448\u0430\u0431\u043B\u043E\u043D\u0430.");
        if (pending) return;
        pending = true;
        el("library").disabled = true;
        try {
          const record = await library.add(name2, copyFacades(draft));
          revision++;
          shared = [...shared.filter((item2) => item2.id !== record.id), record];
          sources();
          message("\u0428\u0430\u0431\u043B\u043E\u043D \u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D \u0432\u043E \u0432\u0441\u0435\u0445 \u043F\u0440\u043E\u0435\u043A\u0442\u0430\u0445 \u0432\u0430\u0448\u0435\u0433\u043E \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430.");
        } catch (error) {
          message(error.message || "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D \u0432 \u0431\u0438\u0431\u043B\u0438\u043E\u0442\u0435\u043A\u0435.");
        } finally {
          pending = false;
          el("library").disabled = el("save").disabled;
        }
      };
    }
    el("template").onclick = () => {
      const name2 = el("name").value.trim();
      if (!name2) return message("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0448\u0430\u0431\u043B\u043E\u043D\u0430.");
      const existing = templates.find((item2) => item2.name === name2);
      if (existing) {
        if (!window.confirm(`\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D \u043F\u0440\u043E\u0435\u043A\u0442\u0430 \xAB${name2}\xBB?`)) return;
        existing.scheme = copyFacades(draft);
      } else templates.push({ name: name2, scheme: copyFacades(draft) });
      sources();
      message(save() ? "\u0428\u0430\u0431\u043B\u043E\u043D \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D \u0432 \u043F\u0440\u043E\u0435\u043A\u0442\u0435." : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D.");
    };
    el("save").onclick = () => {
      if (!saveDraft()) return;
      const linked = m.drawers?.some((drawer) => drawer.facadeLink);
      summary();
      sources();
      message(save() ? linked && !relinkDrawerSet(m, state2, settings).error ? "\u0421\u0445\u0435\u043C\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430. \u0421\u0432\u044F\u0437\u0430\u043D\u043D\u044B\u0435 \u043E\u0441\u0438 \u0438 \u044F\u0449\u0438\u043A\u0438 \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u0430\u043D\u044B." : "\u0421\u0445\u0435\u043C\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430. \u0414\u043B\u044F \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0439 \u043D\u0430\u0436\u043C\u0438\u0442\u0435 \xAB\u041F\u0440\u0438\u043C\u0435\u043D\u0438\u0442\u044C \u043A \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0435\xBB." : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0441\u0445\u0435\u043C\u0443.");
    };
    el("apply").onclick = () => {
      const plan = planDraft();
      if (!plan.ready || el("apply").disabled) return;
      const axes = plan.guides.map((g) => g.axisOffset_mm).join(" / ");
      if (!window.confirm(`\u041C\u043E\u0434\u0443\u043B\u044C ${m.id}. \u041E\u0441\u0438 \u043E\u0442 \u043D\u0438\u0437\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0441\u0432\u0435\u0440\u0445\u0443 \u0432\u043D\u0438\u0437 \u2014 ${axes} \u043C\u043C. ${selected ? "\u0417\u0430\u043C\u0435\u043D\u0438\u0442\u044C \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \u0442\u043E\u043B\u044C\u043A\u043E \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0451\u043C\u0430?" : "\u0417\u0430\u043C\u0435\u043D\u0438\u0442\u044C \u0442\u0435\u043A\u0443\u0449\u0438\u0435 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 (" + m.shelfGuides.length + ")?"}`)) return;
      if (!saveDraft()) return;
      m.shelfGuidesEnabled = true;
      const savedCoordinates = new Map(m.shelfGuides.map((guide) => [guide.id, guide.holePositions_mm]));
      m.shelfGuides = selected ? combineOpeningGuides(m, selected, plan) : plan.guides.map((guide) => savedCoordinates.get(guide.id)?.length ? { ...guide, holePositions_mm: savedCoordinates.get(guide.id) } : guide);
      apply();
    };
    el("remove-scope").onclick = () => {
      if (!savedScheme() || !window.confirm("\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u0443\u044E \u0441\u0445\u0435\u043C\u0443 \u0444\u0430\u0441\u0430\u0434\u043E\u0432? \u0423\u0436\u0435 \u0437\u0430\u0434\u0430\u043D\u043D\u0430\u044F \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u043E\u0441\u0442\u0430\u043D\u0435\u0442\u0441\u044F.")) return;
      if (selected) {
        delete m.openingFacadeSchemes[selected.index];
        if (!Object.keys(m.openingFacadeSchemes).length) delete m.openingFacadeSchemes;
      } else delete m.facadeScheme;
      save();
      renderFacadeEditor(host, m, state2, save, apply, settings, options);
      host.querySelector("details").open = true;
    };
    el("facade-scope").onchange = (e) => {
      const next = e.target.value === "all" ? null : Number(e.target.value);
      options.onScopeChange?.(next);
      renderFacadeEditor(host, m, state2, save, apply, settings, { ...options, openingIndex: next });
      host.querySelector("details").open = true;
    };
    summary();
    sources();
    render();
  }

  // src/domain/back-cut.js
  var BACK_KERF = 3;
  var BACK_TRIM = 10;
  function backSheet(raw) {
    const side = (n, fallback) => Number.isFinite(n) && round1(n) > 2 * BACK_TRIM ? round1(n) : fallback;
    return { length: side(raw?.length, 2440), width: side(raw?.width, 1220) };
  }
  function split(blank, axis, size, sheet) {
    if (blank[axis] === size) return blank;
    const offset = axis === "w" ? "x" : "y";
    const rest = round1(blank[axis] - size - BACK_KERF);
    const kept = { ...blank, [axis]: size };
    const offcut = rest > 0 ? {
      ...blank,
      [axis]: rest,
      [offset]: round1(blank[offset] + size + BACK_KERF)
    } : null;
    sheet.steps.push({ blank, axis, size, kept, offcut });
    if (offcut) sheet.free.push(offcut);
    return kept;
  }
  var area = (r) => r.w * r.h;
  var fits = (r, w, h) => w <= r.w && h <= r.h;
  var better = (a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
    return false;
  };
  function pack2(parts, stock, mode, direction) {
    const sheets = [];
    for (const part of parts) {
      let choice2;
      const consider = (sheet2, blank2, index2, w2, h2) => {
        if (!fits(blank2, w2, h2)) return;
        const dx = round1(blank2.w - w2), dy = round1(blank2.h - h2);
        const waste = area(blank2) - w2 * h2;
        const count2 = Math.floor((blank2.w + BACK_KERF) / (w2 + BACK_KERF)) * Math.floor((blank2.h + BACK_KERF) / (h2 + BACK_KERF));
        const score2 = [
          Number(dx > 0) + Number(dy > 0),
          mode === 0 ? Math.min(dx, dy) : mode === 1 ? waste : -Math.min(count2, part.frequency),
          waste,
          direction === 0 ? dx : dy
        ];
        if (!choice2 || better(score2, choice2.score)) choice2 = { sheet: sheet2, blank: blank2, index: index2, w: w2, h: h2, score: score2 };
      };
      const visit = (sheet2) => sheet2.free.forEach((blank2, index2) => {
        consider(sheet2, blank2, index2, part.w, part.h);
        if (part.w !== part.h) consider(sheet2, blank2, index2, part.h, part.w);
      });
      for (const sheet2 of sheets) visit(sheet2);
      if (!choice2) {
        const sheet2 = { free: [stock], steps: [], pieces: [] };
        sheets.push(sheet2);
        visit(sheet2);
      }
      const { sheet, index, blank, w, h } = choice2;
      sheet.free.splice(index, 1);
      const vertical = direction === 0 || direction === 2 && (blank.w - w - BACK_KERF) * blank.h >= (blank.h - h - BACK_KERF) * blank.w;
      const first = vertical ? split(blank, "w", w, sheet) : split(blank, "h", h, sheet);
      const piece = vertical ? split(first, "h", h, sheet) : split(first, "w", w, sheet);
      sheet.pieces.push({ ...piece, id: part.id, group: part.group, moduleId: part.moduleId });
    }
    const score = [
      sheets.length,
      sheets.reduce((n, sheet) => n + sheet.steps.length, 0),
      -sheets.reduce((total, sheet) => total + sheet.free.reduce((a, r) => a + area(r) ** 2, 0), 0)
    ];
    return { sheets, score };
  }
  function planBackCut(rows, settings) {
    const sheet = backSheet(settings);
    const stock = { x: 0, y: 0, w: round1(sheet.length - 2 * BACK_TRIM), h: round1(sheet.width - 2 * BACK_TRIM) };
    const groups2 = /* @__PURE__ */ new Map(), rejected = [], parts = [];
    for (const row of rows) {
      const w = round1(row.width_mm), h = round1(row.height_mm);
      if (!(w > 0 && h > 0) || !(fits(stock, w, h) || fits(stock, h, w))) {
        rejected.push(row);
        continue;
      }
      const key = Math.min(w, h) + "x" + Math.max(w, h);
      if (!groups2.has(key)) groups2.set(key, { number: groups2.size + 1, w, h, qty: 0, modules: [] });
      const group = groups2.get(key);
      group.qty += row.qty;
      group.modules.push({ id: row.moduleId, qty: row.qty });
      for (let i = 0; i < row.qty; i++) {
        parts.push({ w, h, moduleId: row.moduleId, id: parts.length + 1, group: group.number });
      }
    }
    const sizes = [...groups2.values()];
    for (const part of parts) part.frequency = sizes[part.group - 1].qty;
    let best;
    const orders = [
      area,
      (r) => Math.max(r.w, r.h),
      (r) => r.frequency,
      (r) => Math.min(r.w, r.h),
      (r) => r.w,
      (r) => r.h
    ];
    const seen = /* @__PURE__ */ new Set();
    for (const rank of orders) {
      const ordered = [...parts].sort((a, b) => rank(b) - rank(a) || area(b) - area(a) || a.group - b.group);
      const key = ordered.map((p) => p.id).join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      for (const mode of [0, 1, 2]) for (const direction of [0, 1, 2]) {
        const result = pack2(ordered, stock, mode, direction);
        if (!best || better(result.score, best.score)) best = result;
      }
    }
    const utilization = parts.length ? round1(100 * parts.reduce((a, p) => a + area(p), 0) / (best.sheets.length * sheet.length * sheet.width)) : 0;
    return { sheet, stock, sizes, rejected, sheets: best.sheets, count: parts.length, utilization };
  }

  // src/ui/features/back-cut.js
  var dim = (r) => `${r.w} \xD7 ${r.h}`;
  var palette = ["#cde5d1", "#cedff4", "#f8dfb9", "#e5d9ef", "#bde5e6", "#f3d4ce"];
  var color = (n) => palette[(n - 1) % palette.length];
  var position = (r) => [r.x, r.y, r.w, r.h].join("/");
  var partLabel = (p) => `${escapeHtml(p.moduleId)} \xB7 ${dim(p)} \u043C\u043C`;
  function diagram(sheet, stock, number3) {
    const parts = sheet.pieces.map((p) => {
      const short = Math.min(p.w, p.h);
      const font = Math.min(stock.w / 31, short / 3.7, p.w / Math.max(4, (String(p.id).length + 4 + String(p.moduleId).length) * 0.78));
      const small = font < stock.w / 60;
      const title = `\u2116${p.id}${small ? "" : " \xB7 " + escapeHtml(p.moduleId)}`;
      const size = small ? Math.min(stock.w / 36, short / (String(p.id).length + 1)) : font;
      return `<g data-bc-piece="${p.id}">
      <title>${partLabel(p)}</title>
      <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${color(p.group)}" stroke="#426650" stroke-width="2"/>
      <text x="${p.x + p.w / 2}" y="${p.y + p.h / 2 + (small ? 0.32 : -0.2) * size}" font-size="${size}" font-weight="700">${title}</text>
      ${small ? "" : `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2 + 0.88 * size}" font-size="${Math.min(size * 0.83, p.w / 8)}">${dim(p)}</text>`}
    </g>`;
    }).join("");
    return `<svg class="bc-diagram" viewBox="0 0 ${stock.w} ${stock.h}" role="img" aria-label="\u0421\u0445\u0435\u043C\u0430 \u043B\u0438\u0441\u0442\u0430 ${number3}, \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u043F\u043E\u0441\u043B\u0435 \u0442\u043E\u0440\u0446\u043E\u0432\u043A\u0438" text-anchor="middle" fill="#1b392e">
    <defs><pattern id="bc-rest-${number3}" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M0 32L32 0" stroke="#d5d2c9" stroke-width="3"/></pattern></defs>
    <rect width="100%" height="100%" fill="url(#bc-rest-${number3})"/>${parts}
  </svg>`;
  }
  function stepsHtml(sheet) {
    const byPosition = new Map(sheet.pieces.map((p) => [position(p), p]));
    const result = (r) => {
      if (!r) return "";
      const p = byPosition.get(position(r));
      return p ? ` \xB7 <b>\u2116${p.id} ${escapeHtml(p.moduleId)}</b>` : "";
    };
    return sheet.steps.map(({ blank, axis, size, kept, offcut }, i) => `<li><span>${i + 1}</span><div>${dim(blank)} \xB7 ${axis === "w" ? "\u0441\u043B\u0435\u0432\u0430" : "\u0441\u0432\u0435\u0440\u0445\u0443"} <b>${size} \u043C\u043C</b>${result(kept)}
    ${offcut ? `<small>\u041E\u0441\u0442\u0430\u0451\u0442\u0441\u044F ${dim(offcut)}${result(offcut)}</small>` : ""}</div></li>`).join("");
  }
  function sheetHtml(sheet, index, plan, state2) {
    return `<article class="panel bc-sheet">
    <div class="bc-print-meta">${escapeHtml(state2.projectName)} \xB7 \u0417\u0430\u0434\u043D\u0438\u043A\u0438 \xB7 ${plan.sheet.length} \xD7 ${plan.sheet.width} \u043C\u043C \xB7 \u0442\u043E\u043B\u0449\u0438\u043D\u0430 ${Number(state2.backPanelThickness_mm)} \u043C\u043C \xB7 \u043E\u0442\u0441\u0442\u0443\u043F ${BACK_TRIM} \u043C\u043C \xB7 \u043F\u0440\u043E\u043F\u0438\u043B ${BACK_KERF} \u043C\u043C</div>
    <h2>\u041B\u0438\u0441\u0442 ${index + 1} <small>${sheet.pieces.length} \u0448\u0442. \xB7 \u0440\u0435\u0437\u043E\u0432 \u043F\u043E\u0441\u043B\u0435 \u0442\u043E\u0440\u0446\u043E\u0432\u043A\u0438 ${sheet.steps.length}</small></h2>
    <div class="bc-grid"><div>
      ${diagram(sheet, plan.stock, index + 1)}
      <div class="bc-parts" aria-label="\u041E\u0442\u043C\u0435\u0442\u0438\u0442\u044C \u0433\u043E\u0442\u043E\u0432\u044B\u0435 \u0437\u0430\u0434\u043D\u0438\u043A\u0438">${sheet.pieces.map((p) => `<button type="button" data-bc-done="${p.id}" aria-pressed="false" style="--bc-tone:${color(p.group)}"><b>\u2116${p.id}</b> ${partLabel(p)}</button>`).join("")}</div>
      ${sheet.free.length ? `<p class="bc-rest">\u041E\u0441\u0442\u0430\u0442\u043A\u0438, \u043C\u043C \xB7 ${sheet.free.map(dim).join(" / ")}</p>` : ""}
    </div>
    <div class="bc-guide"><h3>\u041F\u043E\u0440\u044F\u0434\u043E\u043A \u0440\u0435\u0437\u043E\u0432</h3>
      <p>\u0421\u043D\u0438\u043C\u0438\u0442\u0435 \u043F\u043E ${BACK_TRIM} \u043C\u043C \u0441 \u0447\u0435\u0442\u044B\u0440\u0451\u0445 \u0441\u0442\u043E\u0440\u043E\u043D \u0434\u043E ${dim(plan.stock)} \u043C\u043C. \u0420\u0430\u0437\u043C\u0435\u0440\u044B \u043E\u0442\u0441\u0447\u0438\u0442\u044B\u0432\u0430\u0439\u0442\u0435 \u043E\u0442 \u043A\u0440\u0430\u044F \u0442\u0435\u043A\u0443\u0449\u0435\u0439 \u0437\u0430\u0433\u043E\u0442\u043E\u0432\u043A\u0438. \u041F\u0440\u043E\u043F\u0438\u043B ${BACK_KERF} \u043C\u043C \u0443\u0436\u0435 \u0443\u0447\u0442\u0451\u043D.</p>
      ${sheet.steps.length ? `<ol>${stepsHtml(sheet)}</ol>` : "<p>\u041F\u043E\u0441\u043B\u0435 \u0442\u043E\u0440\u0446\u043E\u0432\u043A\u0438 \u0434\u0435\u0442\u0430\u043B\u044C \u0433\u043E\u0442\u043E\u0432\u0430.</p>"}
    </div></div>
  </article>`;
  }
  function renderBackCut(elements2, state2, rows, save) {
    const host = elements2.backCutContent;
    const modules = rows.map((row) => state2.modules[row.moduleIndex]);
    const checked = (i) => !modules[i]?.backCutExcluded;
    const selected = () => rows.filter((_, i) => checked(i));
    const settings = state2.backSheet;
    const input2 = (key, text3) => `<label class="field"><span>${text3}, \u043C\u043C</span>
    <input type="number" min="20.1" step="0.1" required inputmode="decimal" data-bc-side="${key}" value="${settings[key]}"/></label>`;
    host.innerHTML = `<div class="panel bc-tools">
    <div class="bc-config">${input2("length", "\u0414\u043B\u0438\u043D\u0430 \u043B\u0438\u0441\u0442\u0430")}${input2("width", "\u0428\u0438\u0440\u0438\u043D\u0430 \u043B\u0438\u0441\u0442\u0430")}
      <div class="bc-info"><strong>\u0422\u043E\u043B\u0449\u0438\u043D\u0430 \u0437\u0430\u0434\u043D\u0438\u043A\u0430 ${Number(state2.backPanelThickness_mm)} \u043C\u043C</strong>
        <span>\u041E\u0442\u0441\u0442\u0443\u043F ${BACK_TRIM} \u043C\u043C \u0441 \u043A\u0430\u0436\u0434\u043E\u0439 \u0441\u0442\u043E\u0440\u043E\u043D\u044B \xB7 \u041F\u0440\u043E\u043F\u0438\u043B ${BACK_KERF} \u043C\u043C</span></div></div>
    ${rows.length ? `<details class="bc-filter"><summary>\u0424\u0438\u043B\u044C\u0442\u0440 \u043C\u043E\u0434\u0443\u043B\u0435\u0439 <span data-bc-selected></span></summary>
      <div class="bc-table"><div class="bc-row"><label><input type="checkbox" data-bc-all/> \u0412\u0441\u0435</label><span>\u0428 \xD7 \u0412, \u043C\u043C</span><span>\u0428\u0442.</span></div>
      ${rows.map((r, i) => `<label class="bc-row"><span><input type="checkbox" data-bc-row="${i}" ${checked(i) ? "checked" : ""}/> ${escapeHtml(r.moduleId)}</span><span>${r.width_mm} \xD7 ${r.height_mm}</span><span>${r.qty}</span></label>`).join("")}</div></details>` : ""}
    </div><div data-bc-result></div>`;
    const results = host.querySelector("[data-bc-result]");
    const draw = () => {
      const list = selected();
      const all = host.querySelector("[data-bc-all]");
      if (all) {
        all.checked = list.length === rows.length;
        all.indeterminate = list.length > 0 && list.length < rows.length;
        host.querySelector("[data-bc-selected]").textContent = `\xB7 \u0432\u044B\u0431\u0440\u0430\u043D\u043E ${list.length} \u0438\u0437 ${rows.length}`;
      }
      const plan = planBackCut(list, settings);
      elements2.backCutPrint.disabled = !plan.count || !!plan.rejected.length;
      const empty = !state2.backPanelEnabled ? "\u0412\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u0437\u0430\u0434\u043D\u044E\u044E \u0441\u0442\u0435\u043D\u043A\u0443 \u0432 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u0430\u0445 \u043F\u0440\u043E\u0435\u043A\u0442\u0430 \u0438\u043B\u0438 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E\u0433\u043E \u043C\u043E\u0434\u0443\u043B\u044F." : !rows.length ? "\u0412 \u0434\u0435\u0442\u0430\u043B\u0438\u0440\u043E\u0432\u043A\u0435 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442 \u0437\u0430\u0434\u043D\u0438\u043A\u043E\u0432." : "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u043C\u043E\u0434\u0443\u043B\u0438 \u0432 \u0442\u0430\u0431\u043B\u0438\u0446\u0435 \u0432\u044B\u0448\u0435.";
      const warnings = plan.rejected.map((r) => `<div class="bc-error" role="alert">${escapeHtml(r.moduleId)} \xB7 ${r.width_mm} \xD7 ${r.height_mm} \u043C\u043C \xB7 ${r.qty} \u0448\u0442. \u2014 ${r.width_mm > 0 && r.height_mm > 0 ? `\u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u043D\u0430 \u043F\u043E\u043B\u0435 ${dim(plan.stock)} \u043C\u043C` : "\u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B"}. \u0414\u0435\u0442\u0430\u043B\u044C \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u0430 \u0432 \u043A\u0430\u0440\u0442\u0443.</div>`).join("");
      results.innerHTML = warnings + (!list.length ? `<p class="empty">${empty}</p>` : !plan.count ? "" : `
      <div class="bc-summary" aria-live="polite"><strong>\u041B\u0438\u0441\u0442\u043E\u0432 ${plan.sheets.length}</strong><span>\u0417\u0430\u0434\u043D\u0438\u043A\u043E\u0432 ${plan.count}</span><span>\u0417\u0430\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u0435 ${plan.utilization}%</span><span data-bc-progress>\u0413\u043E\u0442\u043E\u0432\u043E 0 \u0438\u0437 ${plan.count}</span></div>
      <details class="bc-sizes"><summary>\u0420\u0430\u0437\u043C\u0435\u0440\u044B \xB7 ${plan.sizes.length}</summary>
        ${plan.sizes.map((s) => `<div><i style="background:${color(s.number)}"></i><strong>${dim(s)} \u043C\u043C \xB7 ${s.qty} \u0448\u0442.</strong> ${s.modules.map((m) => escapeHtml(m.id) + (m.qty > 1 ? " \xD7 " + m.qty : "")).join(", ")}</div>`).join("")}
      </details>
      ${plan.sheets.map((sheet, i) => sheetHtml(sheet, i, plan, state2)).join("")}`);
    };
    host.onchange = (event) => {
      const target = event.target;
      if (target.matches("[data-bc-side]")) {
        if (!target.checkValidity()) {
          target.reportValidity();
          target.value = settings[target.dataset.bcSide];
          return;
        }
        settings[target.dataset.bcSide] = target.valueAsNumber;
      } else if (target.matches("[data-bc-all], [data-bc-row]")) {
        const all = target.hasAttribute("data-bc-all");
        host.querySelectorAll("[data-bc-row]").forEach((input3, i) => {
          if (all) input3.checked = target.checked;
          modules[i].backCutExcluded = !input3.checked;
        });
      } else return;
      save();
      draw();
    };
    host.onclick = (event) => {
      const source = event.target.closest("[data-bc-done], [data-bc-piece]");
      if (!source) return;
      const id = source.dataset.bcDone || source.dataset.bcPiece;
      const button2 = host.querySelector(`[data-bc-done="${id}"]`);
      const done = button2.getAttribute("aria-pressed") !== "true";
      button2.setAttribute("aria-pressed", String(done));
      host.querySelector(`[data-bc-piece="${id}"]`).classList.toggle("bc-done", done);
      const total = host.querySelectorAll("[data-bc-done]").length;
      const count2 = host.querySelectorAll('[data-bc-done][aria-pressed="true"]').length;
      host.querySelector("[data-bc-progress]").textContent = `\u0413\u043E\u0442\u043E\u0432\u043E ${count2} \u0438\u0437 ${total}`;
    };
    draw();
  }

  // src/domain/strip-mixer.js
  var EPSILON_MM = 0.01;
  function numeric(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  function stripSectionKey(material, stripWidth_mm, usableLength_mm) {
    return [String(material || ""), round1(stripWidth_mm), round1(usableLength_mm)].join("|");
  }
  function normalizeSettings(settings = {}) {
    const length_mm = round1(Math.max(0, clampNumber(settings.length_mm, 0)));
    const trimEdge_mm = round1(Math.max(0, clampNumber(settings.trimEdge_mm, 0)));
    const kerf_mm = round1(Math.max(0, clampNumber(settings.kerf_mm, 0)));
    return { length_mm, trimEdge_mm, kerf_mm, usableLength_mm: round1(Math.max(0, length_mm - trimEdge_mm * 2)) };
  }
  function sanitizeStripManualLayout(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) || Number(value.version) !== 1) return null;
    const sourceSettings = value.settings;
    if (!sourceSettings || typeof sourceSettings !== "object" || Array.isArray(sourceSettings)) return null;
    const settings = normalizeSettings(sourceSettings);
    const seen = /* @__PURE__ */ new Set();
    const stripIds = /* @__PURE__ */ new Set();
    const sections = Array.isArray(value.sections) ? value.sections.map((section) => {
      if (!section || typeof section !== "object" || Array.isArray(section)) return null;
      const material = String(section.material || "");
      const stripWidth_mm = round1(Math.max(0, numeric(section.stripWidth_mm)));
      const usableLength_mm = round1(Math.max(0, numeric(section.usableLength_mm, settings.usableLength_mm)));
      const strips = Array.isArray(section.strips) ? section.strips.map((strip, stripIndex) => {
        if (!strip || typeof strip !== "object" || Array.isArray(strip)) return null;
        const pieceInstanceIds = Array.isArray(strip.pieceInstanceIds) ? strip.pieceInstanceIds.map(String).filter((id2) => {
          if (!id2 || seen.has(id2)) return false;
          seen.add(id2);
          return true;
        }) : [];
        let id = String(strip.id || `mixer:${stripIndex + 1}`);
        if (stripIds.has(id)) id = `${id}:${stripIndex + 1}`;
        stripIds.add(id);
        return {
          id,
          pieceInstanceIds
        };
      }).filter(Boolean) : [];
      const bufferPieceInstanceIds = Array.isArray(section.bufferPieceInstanceIds) ? section.bufferPieceInstanceIds.map(String).filter((id) => {
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      }) : [];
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
  function clone3(value) {
    return typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
  }
  function sectionSort(left, right) {
    return left.material === right.material ? right.stripWidth_mm - left.stripWidth_mm : left.material.localeCompare(right.material, "ru");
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
    const next = clone3(draft);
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
  function buildStripMixerDraft(layouts = [], stripPieces = [], settings = {}, manualLayout = null) {
    const normalizedSettings = normalizeSettings(settings);
    const pieceCatalog = stripPieces.map((piece, index) => ({ ...piece, pieceInstanceId: pieceId(piece, index) }));
    const catalogById = new Map(pieceCatalog.map((piece) => [piece.pieceInstanceId, piece]));
    const sections = /* @__PURE__ */ new Map();
    layouts.forEach((layout2, layoutIndex) => {
      const material = String(layout2.material || "");
      const stripWidth_mm = round1(layout2.stripWidth_mm);
      const usableLength_mm = round1(layout2.usableLength_mm ?? normalizedSettings.usableLength_mm);
      const key = stripSectionKey(material, stripWidth_mm, usableLength_mm);
      if (!sections.has(key)) sections.set(key, {
        key,
        material,
        stripWidth_mm,
        usableLength_mm,
        strips: []
      });
      const section = sections.get(key);
      const cuts = (layout2.cuts || []).map((cut, cutIndex) => {
        const id = pieceId(cut, cutIndex);
        const catalogPiece = catalogById.get(id);
        return { ...catalogPiece || cut, ...cut, pieceInstanceId: id };
      });
      const strip = recalculateStrip({
        id: String(layout2.id || `mixer:${key}:${layoutIndex + 1}`),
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
  function cloneStripMixerDraft(draft) {
    return clone3(draft);
  }
  function movePieceToBuffer(draft, sectionKey, pieceInstanceId) {
    const next = clone3(draft);
    const location = findPieceLocation(next, sectionKey, pieceInstanceId);
    if (!location) return next;
    const [piece] = location.strip.cuts.splice(location.index, 1);
    const buffer = next.buffers[sectionKey] || [];
    if (!buffer.includes(piece.pieceInstanceId)) buffer.push(piece.pieceInstanceId);
    next.buffers[sectionKey] = buffer;
    return recalculateDraft(next);
  }
  function insertPieceFromBuffer(draft, sectionKey, pieceInstanceId, stripId, position2 = Infinity) {
    const next = clone3(draft);
    const section = findSection(next, sectionKey);
    const strip = findStrip(section, stripId);
    const catalogPiece = next.pieceCatalog.find((piece) => piece.pieceInstanceId === pieceInstanceId);
    if (!section || !strip || !catalogPiece || !removeFromBuffer(next.buffers, sectionKey, pieceInstanceId)) return next;
    const index = Math.max(0, Math.min(Number.isFinite(Number(position2)) ? Number(position2) : strip.cuts.length, strip.cuts.length));
    strip.cuts.splice(index, 0, clone3(catalogPiece));
    return recalculateDraft(next);
  }
  function movePiece(draft, sectionKey, pieceInstanceId, targetStripId, position2 = Infinity) {
    const next = clone3(draft);
    const location = findPieceLocation(next, sectionKey, pieceInstanceId);
    const target = findStrip(findSection(next, sectionKey), targetStripId);
    if (!location || !target) return next;
    const [piece] = location.strip.cuts.splice(location.index, 1);
    let index = Number.isFinite(Number(position2)) ? Number(position2) : target.cuts.length;
    if (location.strip === target && location.index < index) index -= 1;
    index = Math.max(0, Math.min(index, target.cuts.length));
    target.cuts.splice(index, 0, piece);
    return recalculateDraft(next);
  }
  function swapPieces(draft, sectionKey, firstPieceInstanceId, secondPieceInstanceId) {
    if (!firstPieceInstanceId || firstPieceInstanceId === secondPieceInstanceId) return clone3(draft);
    const next = clone3(draft);
    const first = findPieceLocation(next, sectionKey, firstPieceInstanceId);
    const second = findPieceLocation(next, sectionKey, secondPieceInstanceId);
    if (!first || !second) return next;
    const firstPiece = first.strip.cuts[first.index];
    first.strip.cuts[first.index] = second.strip.cuts[second.index];
    second.strip.cuts[second.index] = firstPiece;
    return recalculateDraft(next);
  }
  function createMixerStrip(draft, sectionKey) {
    const next = clone3(draft);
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
  function deleteMixerStrip(draft, sectionKey, stripId) {
    const next = clone3(draft);
    const section = findSection(next, sectionKey);
    const strip = findStrip(section, stripId);
    if (!section || !strip || strip.cuts.length) return next;
    section.strips = section.strips.filter((item2) => item2.id !== stripId);
    return next;
  }
  function currentInventory(draft) {
    return new Map(draft.pieceCatalog.map((piece) => [piece.pieceInstanceId, piece]));
  }
  function validateStripMixerDraft(draft) {
    const errors = [];
    const seen = /* @__PURE__ */ new Set();
    const inventory = currentInventory(draft);
    let bufferedCount = 0;
    draft.sections.forEach((section) => {
      const expectedKey = stripSectionKey(section.material, section.stripWidth_mm, section.usableLength_mm);
      if (expectedKey !== section.key) errors.push(`\u0421\u0435\u043A\u0446\u0438\u044F ${section.key} \u0438\u043C\u0435\u0435\u0442 \u043D\u0435\u0432\u0435\u0440\u043D\u044B\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B.`);
      section.strips.forEach((strip) => {
        if (!strip.cuts.length) errors.push(`\u041F\u043E\u043B\u043E\u0441\u0430 ${strip.id} \u043F\u0443\u0441\u0442\u0430\u044F.`);
        if (strip.overflow_mm > EPSILON_MM) errors.push(`\u041F\u043E\u043B\u043E\u0441\u0430 ${strip.id} \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u0430 \u043D\u0430 ${strip.overflow_mm} \u043C\u043C.`);
        strip.cuts.forEach((cut) => {
          const id = String(cut.pieceInstanceId || "");
          if (!inventory.has(id)) errors.push(`\u0414\u0435\u0442\u0430\u043B\u044C ${id || "\u0431\u0435\u0437 \u0438\u0434\u0435\u043D\u0442\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u0430"} \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442 \u0432 \u0442\u0435\u043A\u0443\u0449\u0435\u043C \u043F\u0440\u043E\u0435\u043A\u0442\u0435.`);
          if (cut.material !== section.material || round1(cut.stripWidth_mm) !== round1(section.stripWidth_mm)) {
            errors.push(`\u0414\u0435\u0442\u0430\u043B\u044C ${id || "\u0431\u0435\u0437 \u0438\u0434\u0435\u043D\u0442\u0438\u0444\u0438\u043A\u0430\u0442\u043E\u0440\u0430"} \u043D\u0430\u0445\u043E\u0434\u0438\u0442\u0441\u044F \u0432 \u043D\u0435\u0441\u043E\u0432\u043C\u0435\u0441\u0442\u0438\u043C\u043E\u0439 \u0441\u0435\u043A\u0446\u0438\u0438.`);
          }
          if (seen.has(id)) errors.push(`\u0414\u0435\u0442\u0430\u043B\u044C ${id} \u0443\u043A\u0430\u0437\u0430\u043D\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043E\u0434\u043D\u043E\u0433\u043E \u0440\u0430\u0437\u0430.`);
          seen.add(id);
        });
      });
      const buffer = draft.buffers[section.key] || [];
      bufferedCount += buffer.length;
      buffer.forEach((id) => {
        if (!inventory.has(id)) errors.push(`\u0412 \u0431\u0443\u0444\u0435\u0440\u0435 \u043D\u0430\u0445\u043E\u0434\u0438\u0442\u0441\u044F \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u0434\u0435\u0442\u0430\u043B\u044C ${id}.`);
        if (seen.has(id)) errors.push(`\u0414\u0435\u0442\u0430\u043B\u044C ${id} \u043E\u0434\u043D\u043E\u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E \u043D\u0430\u0445\u043E\u0434\u0438\u0442\u0441\u044F \u0432 \u043F\u043E\u043B\u043E\u0441\u0435 \u0438 \u0431\u0443\u0444\u0435\u0440\u0435.`);
        seen.add(id);
      });
    });
    inventory.forEach((_, id) => {
      if (!seen.has(id)) errors.push(`\u0414\u0435\u0442\u0430\u043B\u044C ${id} \u043F\u043E\u0442\u0435\u0440\u044F\u043D\u0430.`);
    });
    if (bufferedCount) errors.push(`\u0412 \u0431\u0443\u0444\u0435\u0440\u0435 \u043E\u0441\u0442\u0430\u043B\u043E\u0441\u044C \u0434\u0435\u0442\u0430\u043B\u0435\u0439: ${bufferedCount}.`);
    return { valid: errors.length === 0, errors, bufferedCount };
  }
  function toStripManualLayout(draft) {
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
          bufferPieceInstanceIds: [...draft.buffers[section.key] || []]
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
  function applyStripManualLayout(stripPieces = [], settings = {}, manual = null) {
    const normalizedSettings = normalizeSettings(settings);
    if (!manual || manual.version !== 1 || !sourceSettingsMatch(manual, normalizedSettings)) {
      return { valid: false, applicable: false, layouts: [], requirements: [], errors: ["\u0420\u0443\u0447\u043D\u0430\u044F \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0430 \u0443\u0441\u0442\u0430\u0440\u0435\u043B\u0430: \u0438\u0437\u043C\u0435\u043D\u0438\u043B\u0438\u0441\u044C \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u043F\u043E\u043B\u043E\u0441\u044B."] };
    }
    const catalog = new Map(stripPieces.map((piece, index) => [pieceId(piece, index), { ...piece, pieceInstanceId: pieceId(piece, index) }]));
    const seen = /* @__PURE__ */ new Set();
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
      if (section.key !== sectionKey) addStructuralError(`\u0421\u0435\u043A\u0446\u0438\u044F ${section.key || ""} \u0438\u043C\u0435\u0435\u0442 \u0443\u0441\u0442\u0430\u0440\u0435\u0432\u0448\u0438\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B.`);
      (section.strips || []).forEach((savedStrip, stripIndex) => {
        const cuts = [];
        (savedStrip.pieceInstanceIds || []).forEach((id) => {
          const key = String(id);
          const piece = catalog.get(key);
          if (!piece) {
            addStructuralError(`\u0414\u0435\u0442\u0430\u043B\u044C ${key} \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442.`);
            return;
          }
          if (piece.material !== section.material || round1(piece.stripWidth_mm) !== round1(section.stripWidth_mm)) {
            addStructuralError(`\u0414\u0435\u0442\u0430\u043B\u044C ${key} \u043D\u0435\u043B\u044C\u0437\u044F \u0440\u0430\u0437\u043C\u0435\u0441\u0442\u0438\u0442\u044C \u0432 \u0441\u0435\u043A\u0446\u0438\u0438 ${section.key}.`);
            return;
          }
          if (seen.has(key)) {
            addStructuralError(`\u0414\u0435\u0442\u0430\u043B\u044C ${key} \u0443\u043A\u0430\u0437\u0430\u043D\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043E\u0434\u043D\u043E\u0433\u043E \u0440\u0430\u0437\u0430.`);
            return;
          }
          seen.add(key);
          cuts.push({
            ...piece,
            pieceInstanceId: key,
            layoutIdentityKey: String(round1(piece.cutLength_mm))
          });
        });
        if (!cuts.length) errors.push(`\u041F\u043E\u043B\u043E\u0441\u0430 ${savedStrip.id || stripIndex + 1} \u043F\u0443\u0441\u0442\u0430\u044F.`);
        const strip = recalculateStrip({
          id: String(savedStrip.id || `mixer:${sectionKey}:${stripIndex + 1}`),
          material: section.material,
          stripWidth_mm: round1(section.stripWidth_mm),
          usableLength_mm: normalizedSettings.usableLength_mm,
          cuts
        }, normalizedSettings.kerf_mm);
        if (strip.overflow_mm > EPSILON_MM) errors.push(`\u041F\u043E\u043B\u043E\u0441\u0430 ${savedStrip.id || stripIndex + 1} \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u0430.`);
        layouts.push({ ...strip, stripNo: stripIndex + 1 });
      });
      (section.bufferPieceInstanceIds || []).forEach((id) => {
        const key = String(id);
        const piece = catalog.get(key);
        if (!piece) {
          addStructuralError(`\u0414\u0435\u0442\u0430\u043B\u044C ${key} \u0438\u0437 \u0431\u0443\u0444\u0435\u0440\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442.`);
          return;
        }
        if (piece.material !== section.material || round1(piece.stripWidth_mm) !== round1(section.stripWidth_mm)) {
          addStructuralError(`\u0414\u0435\u0442\u0430\u043B\u044C ${key} \u043D\u0435\u043B\u044C\u0437\u044F \u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432 \u0431\u0443\u0444\u0435\u0440\u0435 \u0441\u0435\u043A\u0446\u0438\u0438 ${section.key}.`);
          return;
        }
        if (seen.has(key)) {
          addStructuralError(`\u0414\u0435\u0442\u0430\u043B\u044C ${key} \u0443\u043A\u0430\u0437\u0430\u043D\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043E\u0434\u043D\u043E\u0433\u043E \u0440\u0430\u0437\u0430.`);
          return;
        }
        seen.add(key);
        bufferedCount += 1;
      });
    });
    catalog.forEach((_, id) => {
      if (!seen.has(id)) addStructuralError(`\u0414\u0435\u0442\u0430\u043B\u044C ${id} \u043F\u043E\u0442\u0435\u0440\u044F\u043D\u0430.`);
    });
    if (bufferedCount) errors.push(`\u0412 \u0431\u0443\u0444\u0435\u0440\u0435 \u043E\u0441\u0442\u0430\u043B\u043E\u0441\u044C \u0434\u0435\u0442\u0430\u043B\u0435\u0439: ${bufferedCount}.`);
    const requirements = [];
    const grouped = /* @__PURE__ */ new Map();
    layouts.forEach((layout2) => {
      const key = `${layout2.material}|${layout2.stripWidth_mm}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(layout2);
    });
    grouped.forEach((group, key) => {
      const [material, widthRaw] = key.split("|");
      const used = group.reduce((sum, layout2) => sum + layout2.usedLength_mm, 0);
      requirements.push({
        material,
        stripWidth_mm: clampNumber(widthRaw),
        stripsCount: group.length,
        piecesCount: group.reduce((sum, layout2) => sum + layout2.cuts.length, 0),
        usableLength_mm: normalizedSettings.usableLength_mm,
        totalWaste_mm: round1(Math.max(0, group.length * normalizedSettings.usableLength_mm - used))
      });
    });
    requirements.sort(sectionSort);
    return { valid: errors.length === 0, applicable: structuralErrors.length === 0, layouts, requirements, errors, bufferedCount };
  }

  // src/domain/strips.js
  function normalizeStripLayoutMode(value) {
    return [STRIP_LAYOUT_MODE_EFFICIENT, STRIP_LAYOUT_MODE_GROUPED, STRIP_LAYOUT_MODE_STRICT].includes(value) ? value : STRIP_LAYOUT_MODE_GROUPED;
  }
  function identityKey(piece) {
    return String(round1(piece.cutLength_mm));
  }
  function compareByLength(left, right) {
    if (left.cutLength_mm !== right.cutLength_mm) return right.cutLength_mm - left.cutLength_mm;
    const name2 = String(left.partName || "").localeCompare(String(right.partName || ""), "ru");
    return name2 || String(left.moduleId || "").localeCompare(String(right.moduleId || ""), "ru");
  }
  function orderPieces(pieces, mode) {
    const prepared = pieces.map((piece) => ({ ...piece, layoutIdentityKey: identityKey(piece) }));
    if (mode === STRIP_LAYOUT_MODE_EFFICIENT) return prepared.sort(compareByLength);
    const groups2 = /* @__PURE__ */ new Map();
    prepared.forEach((piece) => {
      if (!groups2.has(piece.layoutIdentityKey)) groups2.set(piece.layoutIdentityKey, { cutLength_mm: piece.cutLength_mm, pieces: [] });
      groups2.get(piece.layoutIdentityKey).pieces.push(piece);
    });
    return Array.from(groups2.entries()).sort(([leftKey, left], [rightKey, right]) => {
      if (mode === STRIP_LAYOUT_MODE_STRICT && left.pieces.length !== right.pieces.length) return right.pieces.length - left.pieces.length;
      if (left.cutLength_mm !== right.cutLength_mm) return right.cutLength_mm - left.cutLength_mm;
      if (left.pieces.length !== right.pieces.length) return right.pieces.length - left.pieces.length;
      return leftKey.localeCompare(rightKey, "ru");
    }).flatMap(([, group]) => group.pieces.sort(compareByLength));
  }
  function findBin(bins, piece, usableLength, mode, kerf) {
    let best = null;
    bins.forEach((bin, index) => {
      const next = bin.usedLength_mm + (bin.cuts.length ? kerf : 0) + piece.cutLength_mm;
      if (next > usableLength + 1e-3) return;
      const candidate = {
        bin,
        index,
        sameCount: bin.cuts.filter((cut) => cut.layoutIdentityKey === piece.layoutIdentityKey).length,
        sameAtEnd: bin.cuts.at(-1)?.layoutIdentityKey === piece.layoutIdentityKey ? 1 : 0,
        leftover: usableLength - next
      };
      if (!best) {
        best = candidate;
        return;
      }
      if (mode !== STRIP_LAYOUT_MODE_EFFICIENT) {
        const same = candidate.sameCount > 0 ? 1 : 0;
        const bestSame = best.sameCount > 0 ? 1 : 0;
        if (same !== bestSame) {
          if (same > bestSame) best = candidate;
          return;
        }
        if (mode === STRIP_LAYOUT_MODE_STRICT && candidate.sameAtEnd !== best.sameAtEnd) {
          if (candidate.sameAtEnd > best.sameAtEnd) best = candidate;
          return;
        }
        if (candidate.sameCount !== best.sameCount) {
          if (candidate.sameCount > best.sameCount) best = candidate;
          return;
        }
      }
      if (candidate.leftover !== best.leftover) {
        if (candidate.leftover < best.leftover) best = candidate;
        return;
      }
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
  var LONG_CUT_MM = 1150;
  var isLongCut = (piece) => piece.cutLength_mm > LONG_CUT_MM;
  function packPieces(ordered, usableLength, mode, kerf, separateFirst = 0) {
    const bins = [];
    ordered.forEach((piece, index) => {
      let bin = index < separateFirst ? null : findBin(bins, piece, usableLength, mode, kerf);
      if (!bin) {
        bin = { usedLength_mm: 0, cuts: [] };
        bins.push(bin);
      }
      append(bin, piece, kerf);
    });
    return bins;
  }
  function planGroup(pieces, usableLength, mode, kerf) {
    const ordered = orderPieces(pieces, mode);
    const original = packPieces(ordered, usableLength, mode, kerf);
    const occupied = original.filter((bin) => bin.cuts.some(isLongCut)).length;
    if (occupied === original.length) return original;
    const long = ordered.filter(isLongCut);
    if (occupied === long.length) return original;
    const short = ordered.filter((piece) => !isLongCut(piece));
    const separate = Math.min(long.length, original.length);
    const candidate = packPieces([...long.sort(compareByLength), ...short], usableLength, mode, kerf, separate);
    if (candidate.length <= original.length) return candidate;
    if (mode !== STRIP_LAYOUT_MODE_EFFICIENT) {
      const compact = packPieces([...long, ...short.sort(compareByLength)], usableLength, STRIP_LAYOUT_MODE_EFFICIENT, kerf, separate);
      if (compact.length <= original.length) return compact;
    }
    const targets = original.filter((bin) => !bin.cuts.some(isLongCut));
    for (const bin of original) {
      if (!targets.length) break;
      const extra = bin.cuts.filter(isLongCut).slice(1);
      const moved = /* @__PURE__ */ new Set();
      for (const cut of extra) {
        const target = findBin(targets, cut, usableLength, mode, kerf);
        if (!target) continue;
        append(target, cut, kerf);
        targets.splice(targets.indexOf(target), 1);
        moved.add(cut);
      }
      if (moved.size) {
        const remaining = bin.cuts.filter((item2) => !moved.has(item2));
        bin.cuts = [];
        bin.usedLength_mm = 0;
        remaining.forEach((item2) => append(bin, item2, kerf));
      }
    }
    return original;
  }
  function planStrips(pieces, settings, requestedMode = settings?.layoutMode) {
    const length = Math.max(0, clampNumber(settings?.length_mm, 0));
    const trim = Math.max(0, clampNumber(settings?.trimEdge_mm, 0));
    const kerf = Math.max(0, clampNumber(settings?.kerf_mm, 0));
    const usableLength = Math.max(0, length - trim * 2);
    const mode = normalizeStripLayoutMode(requestedMode);
    const groups2 = /* @__PURE__ */ new Map();
    pieces.forEach((piece) => {
      const key = `${piece.material}|${piece.stripWidth_mm}`;
      if (!groups2.has(key)) groups2.set(key, []);
      groups2.get(key).push(piece);
    });
    const requirements = [];
    const layouts = [];
    groups2.forEach((groupPieces, key) => {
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

  // src/domain/extended-details.js
  var GROUPS = /* @__PURE__ */ new Set([DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_VERTICAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER]);
  var normalizeGroup = (value, fallback = DETAIL_GROUP_OTHER) => GROUPS.has(value) ? value : fallback;
  var isBack = (item2) => item2.source === "generated" && item2.partName === "\u0417\u0430\u0434\u043D\u044F\u044F \u0441\u0442\u0435\u043D\u043A\u0430";
  var workingDepth = (module, project) => Math.max(0, module.depth_mm - backDepthAllowance(project, module));
  function normalizeCustomDetail(detail, index, project) {
    const partName = String(detail?.partName || `\u041E\u0434\u0438\u043D\u043E\u0447\u043D\u0430\u044F \u0434\u0435\u0442\u0430\u043B\u044C ${index + 1}`).trim() || `\u041E\u0434\u0438\u043D\u043E\u0447\u043D\u0430\u044F \u0434\u0435\u0442\u0430\u043B\u044C ${index + 1}`;
    return {
      id: String(detail?.id || `custom:${index + 1}`),
      source: "custom",
      moduleId: String(detail?.moduleId || "\u0440\u0443\u0447\u043D\u0430\u044F").trim() || "\u0440\u0443\u0447\u043D\u0430\u044F",
      partName,
      width_mm: round1(Math.max(0, clampNumber(detail?.width_mm, 0))),
      height_mm: round1(Math.max(0, clampNumber(detail?.height_mm, 0))),
      qty: positiveInteger(detail?.qty, 1),
      material: String(detail?.material || `\u041B\u0414\u0421\u041F ${round1(project.materialThickness_mm ?? DEFAULTS.materialThickness_mm)} \u043C\u043C`),
      partGroup: normalizeGroup(detail?.partGroup, DETAIL_GROUP_HORIZONTAL)
    };
  }
  function applyOverride(item2, overrides) {
    const value = overrides?.[String(item2.id)];
    if (!value) return item2;
    return {
      ...item2,
      width_mm: round1(Math.max(0.1, clampNumber(value.width_mm, 0.1))),
      height_mm: round1(Math.max(0.1, clampNumber(value.height_mm, 0.1))),
      qty: positiveInteger(value.qty, 1)
    };
  }
  function detailFilterKey(item2) {
    if (item2.source === "custom") return "custom";
    if (item2.partGroup === DETAIL_GROUP_DRAWER) return "drawer";
    if (item2.partGroup === DETAIL_GROUP_VERTICAL) return "vertical";
    return "horizontal";
  }
  function groupEnabled(item2, filters) {
    if (isBack(item2)) return true;
    return filters?.[detailFilterKey(item2)] !== false;
  }
  function addPieces(collection, piece) {
    const qty = positiveInteger(piece.qty, 1);
    const copyCount = positiveInteger(piece.moduleCopyCount, 1);
    for (let index = 0; index < qty; index += 1) {
      collection.push({
        pieceInstanceId: `${String(piece.detailId)}:${index + 1}`,
        detailId: String(piece.detailId),
        material: piece.material,
        stripWidth_mm: round1(piece.stripWidth_mm),
        cutLength_mm: round1(piece.cutLength_mm),
        ...piece.blumTandemSide ? { blumTandemSide: true } : {},
        ...piece.mirrored ? { mirrored: true } : {},
        partName: piece.partName,
        moduleId: piece.moduleId,
        moduleWidth_mm: round1(Math.max(0, clampNumber(piece.moduleWidth_mm, 0))),
        moduleCopyCount: copyCount,
        moduleCopyIndex: copyCount > 1 ? index % copyCount + 1 : 1,
        partGroup: normalizeGroup(piece.partGroup),
        drillPoints: Array.isArray(piece.drillPoints) ? piece.drillPoints.map((point) => ({ x: round1(point.x), y: round1(point.y), ...["guide", "hanger"].includes(point.kind) ? { kind: point.kind } : {} })) : [],
        drillShapes: Array.isArray(piece.drillShapes) ? piece.drillShapes.map((shape) => ({ ...shape })) : []
      });
    }
  }
  function summarizeDetails(items) {
    const groups2 = /* @__PURE__ */ new Map();
    items.forEach((item2) => {
      const key = [item2.material, item2.width_mm, item2.height_mm].join("|");
      if (groups2.has(key)) groups2.get(key).qty += item2.qty;
      else groups2.set(key, { material: item2.material, width_mm: item2.width_mm, height_mm: item2.height_mm, qty: item2.qty });
    });
    return Array.from(groups2.values()).sort((a, b) => a.material === b.material ? a.height_mm === b.height_mm ? b.width_mm - a.width_mm : b.height_mm - a.height_mm : a.material.localeCompare(b.material, "ru"));
  }
  function calculateExtendedDetails(project, options = {}) {
    const base = calculateBaseDetails(project, options);
    const modules = Array.isArray(project.modules) ? project.modules : [];
    const moduleById = new Map(modules.map((module) => [String(module.id), module]));
    const customDetails = Array.isArray(project.customDetails) ? project.customDetails.map((detail, index) => normalizeCustomDetail(detail, index, project)) : [];
    customDetails.forEach((item2) => {
      if (item2.width_mm <= 0 || item2.height_mm <= 0) base.warnings.push(`${item2.moduleId}: ${item2.partName} \u0438\u043C\u0435\u0435\u0442 \u043D\u0443\u043B\u0435\u0432\u043E\u0439 \u0440\u0430\u0437\u043C\u0435\u0440.`);
    });
    const frontItems = frontCutParts(project, options.drawerSlideSettings).map((part) => ({
      id: part.id,
      source: "generated",
      moduleId: part.moduleId,
      partName: part.name,
      partGroup: part.scope === "inner" ? DETAIL_GROUP_DRAWER : DETAIL_GROUP_VERTICAL,
      width_mm: part.width_mm,
      height_mm: part.height_mm,
      qty: part.qty,
      material: part.material
    }));
    const allItems = [
      ...frontItems.map((item2) => applyOverride(item2, project.detailOverrides)),
      ...base.items.map((item2) => applyOverride(item2, project.detailOverrides)),
      ...customDetails
    ].sort((a, b) => Number(isBack(a)) - Number(isBack(b)));
    const validIds = new Set(allItems.map((item2) => String(item2.id)));
    const validExcludedDetailIds = Array.isArray(project.excludedDetailIds) ? project.excludedDetailIds.map(String).filter((id) => validIds.has(id)) : [];
    const excluded = new Set(validExcludedDetailIds);
    const activeItems = allItems.filter((item2) => (isBack(item2) || !excluded.has(String(item2.id))) && groupEnabled(item2, project.detailGroupEnabled));
    const stripPieces = [];
    const nestingPieces = [];
    activeItems.filter((item2) => !isBack(item2) && item2.width_mm > 0 && item2.height_mm > 0).forEach((item2) => {
      const horizontal = [DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER].includes(item2.partGroup);
      const module = moduleById.get(String(item2.moduleId));
      const drilledSide = module && item2.source === "generated" && ["\u041B\u0435\u0432\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430", "\u041F\u0440\u0430\u0432\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430"].includes(item2.partName) && (module.shelves_count > 0 || hangerOpeningIndices(module).length || module.shelfGuidesEnabled && module.shelfGuides?.length || hasSectionDrilling(module));
      const partition = module && item2.source === "generated" && item2.partitionIndex ? partitionMachining(module, project, item2.partitionIndex) : null;
      if (partition?.note) base.warnings.push(partition.note);
      const drillPoints = partition ? partition.points : !drilledSide ? [] : hasSectionDrilling(module) ? drillingFaces(module, project).find((face) => face.title === item2.partName).points : calculateShelfDrilling(module, project).points;
      const drillShapes = module && item2.partName === "\u0414\u043D\u043E" ? calculateBottomDrillShapes(module, item2) : [];
      if (item2.blumTandemSide) {
        drillShapes.push({
          type: "roundedRect",
          x: round1(Math.max(0, item2.height_mm - 29)),
          y: -3,
          width: 17.1,
          height: round1(item2.width_mm + 6),
          radius: 0
        });
      }
      const piece = {
        detailId: item2.id,
        moduleId: item2.moduleId,
        material: item2.material,
        stripWidth_mm: horizontal ? item2.height_mm : item2.width_mm,
        cutLength_mm: horizontal ? item2.width_mm : item2.height_mm,
        blumTandemSide: item2.blumTandemSide,
        mirrored: partition?.mirrored,
        partName: item2.partName,
        partGroup: item2.partGroup,
        moduleWidth_mm: module?.width_mm || 0,
        moduleCopyCount: module && item2.source === "generated" ? positiveInteger(module.qty, 1) : 1,
        drillPoints,
        drillShapes,
        qty: item2.qty
      };
      addPieces(nestingPieces, piece);
      addPieces(stripPieces, {
        ...piece,
        stripWidth_mm: item2.partName === "\u041F\u043E\u043B\u043A\u0430" && module ? round1(workingDepth(module, project)) : piece.stripWidth_mm
      });
    });
    const automaticStripPlanning = planStrips(stripPieces, project.strip);
    const manualStripPlanning = applyStripManualLayout(stripPieces, project.strip, project.stripManualLayout);
    const stripPlanning = project.stripManualLayout && manualStripPlanning.applicable ? { ...automaticStripPlanning, ...manualStripPlanning, mode: "manual" } : automaticStripPlanning;
    const stripManualLayoutStatus = project.stripManualLayout ? { valid: manualStripPlanning.valid, applicable: manualStripPlanning.applicable, errors: manualStripPlanning.errors } : { valid: true, applicable: true, errors: [] };
    if (!stripManualLayoutStatus.valid) {
      base.warnings.push(stripManualLayoutStatus.applicable ? "\u0420\u0443\u0447\u043D\u0430\u044F \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0430 \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u0442 \u043E\u0448\u0438\u0431\u043A\u0438. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u0435 \u043F\u043E\u043B\u043E\u0441 \u0438 \u0434\u0435\u0442\u0430\u043B\u0438 \u0432 \u0431\u0443\u0444\u0435\u0440\u0435 \u043F\u0435\u0440\u0435\u0434 \u0440\u0430\u0441\u043F\u0438\u043B\u043E\u043C." : "\u0420\u0443\u0447\u043D\u0430\u044F \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0430 \u0431\u043E\u043B\u044C\u0448\u0435 \u043D\u0435 \u0441\u043E\u043E\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0443\u0435\u0442 \u043F\u0440\u043E\u0435\u043A\u0442\u0443 \u0438 \u0432\u0440\u0435\u043C\u0435\u043D\u043D\u043E \u043D\u0435 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \xAB\u041C\u0438\u043A\u0441\u0435\u0440\xBB \u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0435 \u043D\u043E\u0432\u0443\u044E \u0441\u0445\u0435\u043C\u0443.");
    }
    return {
      items: activeItems,
      allItems,
      summary: summarizeDetails(activeItems),
      warnings: base.warnings,
      stripPieces,
      nestingPieces,
      stripPlanning,
      stripManualLayoutStatus,
      normalizedCustomDetails: customDetails,
      validExcludedDetailIds
    };
  }

  // src/exports/cut-notes.js
  function buildCutNotes(projectName, details) {
    const stripWidths = new Map(details.stripPieces.map((piece) => [piece.detailId, piece.stripWidth_mm]));
    const shelves2 = details.items.filter((item2) => item2.partName === "\u041F\u043E\u043B\u043A\u0430" && stripWidths.has(item2.id));
    const total = shelves2.reduce((sum, item2) => sum + item2.qty, 0);
    const operations = [];
    const rows = shelves2.map((item2) => {
      const blank = stripWidths.get(item2.id);
      const cut = `${item2.moduleId} \xB7 ${item2.qty} \u0448\u0442. \xB7 ${item2.width_mm} \xD7 ${blank} \u043C\u043C`;
      if (blank !== item2.height_mm) {
        const verb = blank > item2.height_mm ? "\u0414\u043E\u043F\u0438\u043B\u0438\u0442\u044C \u043F\u043E \u0433\u043B\u0443\u0431\u0438\u043D\u0435" : "\u041F\u043E\u0434\u043E\u0431\u0440\u0430\u0442\u044C \u0431\u043E\u043B\u0435\u0435 \u0448\u0438\u0440\u043E\u043A\u0443\u044E \u0437\u0430\u0433\u043E\u0442\u043E\u0432\u043A\u0443";
        operations.push({ qty: item2.qty, text: `${cut} \u2192 ${item2.width_mm} \xD7 ${item2.height_mm} \u043C\u043C \xB7 ${verb}` });
      }
      return cut;
    });
    const toChange = operations.reduce((sum, item2) => sum + item2.qty, 0);
    return [
      projectName,
      "\u041F\u0420\u0418\u041C\u0415\u0427\u0410\u041D\u0418\u042F \u041A \u0420\u0410\u0421\u041F\u0418\u041B\u0423",
      "",
      `\u041F\u043E\u043B\u043E\u043A \u043A \u0440\u0430\u0441\u043F\u0438\u043B\u0443 \u2014 ${total} \u0448\u0442.`,
      ...rows,
      "",
      `\u041F\u043E\u043B\u043E\u043A, \u043A\u043E\u0442\u043E\u0440\u044B\u043C \u043D\u0443\u0436\u043D\u043E \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0440\u0430\u0437\u043C\u0435\u0440 \u2014 ${toChange} \u0448\u0442.`,
      ...operations.map((item2) => item2.text),
      ""
    ].join("\r\n");
  }

  // src/domain/nesting.js
  var GROUPING_MODES = /* @__PURE__ */ new Set(["off", "pairs", "auto"]);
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
  function getCompoundCompatibilityKey(piece, tolerance_mm = 0.01) {
    const precision = Math.max(1e-3, clampNumber(tolerance_mm, 0.01));
    const dimension2 = (value) => Math.round(clampNumber(value, 0) / precision);
    return JSON.stringify(stableValue({
      material: String(piece.material || ""),
      thickness_mm: dimension2(piece.thickness_mm),
      stripWidth_mm: dimension2(piece.stripWidth_mm),
      cutLength_mm: dimension2(piece.cutLength_mm),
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
  function materialThicknessKey(piece, tolerance_mm = 0.01) {
    const precision = Math.max(1e-3, clampNumber(tolerance_mm, 0.01));
    const dimension2 = (value) => Math.round(clampNumber(value, 0) / precision);
    return `${String(piece.material || "")}|${dimension2(piece.thickness_mm)}`;
  }
  function buildSizePairCandidates(pieces, geometry) {
    const tool = geometry.tool;
    const precision = 0.01;
    const dimensionKey = (value) => Math.round(clampNumber(value, 0) / precision);
    const buckets = /* @__PURE__ */ new Map();
    pieces.forEach((piece, sourceIndex) => {
      const key = materialThicknessKey(piece);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ ...piece, _sourceIndex: sourceIndex });
    });
    let sequence2 = 1;
    const candidates2 = [];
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
            if (combinedLength <= geometry.availableLength + 1e-3 && (!bestVertical || combinedLength > bestVertical.combined)) {
              bestVertical = { index, combined: combinedLength };
            }
          }
          if (dimensionKey(candidate.cutLength_mm) === dimensionKey(a.cutLength_mm)) {
            const combinedWidth = round1(a.stripWidth_mm + candidate.stripWidth_mm + tool);
            if (combinedWidth <= geometry.availableWidth + 1e-3 && (!bestRow || combinedWidth > bestRow.combined)) {
              bestRow = { index, combined: combinedWidth };
            }
          }
        });
        if (bestVertical) {
          const b = take(bestVertical.index);
          candidates2.push({
            ...a,
            cutLength_mm: round1(a.cutLength_mm + b.cutLength_mm + tool),
            _sourceCount: 2,
            _compound: { id: `pair-${sequence2++}`, mode: "pairs", orientation: "stacked", members: [a, b] }
          });
        } else if (bestRow) {
          const b = take(bestRow.index);
          candidates2.push({
            ...a,
            stripWidth_mm: round1(a.stripWidth_mm + b.stripWidth_mm + tool),
            _sourceCount: 2,
            _compound: { id: `pair-${sequence2++}`, mode: "pairs", orientation: "sideBySide", members: [a, b] }
          });
        } else {
          candidates2.push({ ...a, _sourceCount: 1 });
        }
      }
    });
    return candidates2;
  }
  function buildCompoundCandidates(pieces, settings, geometry) {
    const mode = GROUPING_MODES.has(settings?.groupingMode) ? settings.groupingMode : "off";
    if (mode === "off") return pieces.map((piece) => ({ ...piece }));
    if (mode === "pairs") return buildSizePairCandidates(pieces, geometry);
    const tool = geometry.tool;
    const availableLength = geometry.availableLength;
    const configuredMax = mode === "pairs" ? 2 : Math.max(2, Math.min(12, positiveInteger(settings?.maxGroupMembers, 4)));
    const compatible = /* @__PURE__ */ new Map();
    pieces.forEach((piece, sourceIndex) => {
      const key = getCompoundCompatibilityKey(piece);
      if (!compatible.has(key)) compatible.set(key, []);
      compatible.get(key).push({ ...piece, _sourceIndex: sourceIndex });
    });
    let sequence2 = 1;
    const candidates2 = [];
    Array.from(compatible.entries()).sort(([left], [right]) => left.localeCompare(right)).forEach(([, members]) => {
      members.sort((left, right) => left._sourceIndex - right._sourceIndex);
      const memberLength = Math.max(0, clampNumber(members[0]?.cutLength_mm, 0));
      const fitMax = Math.floor((availableLength + tool + 1e-3) / Math.max(0.1, memberLength + tool));
      const groupMax = Math.min(configuredMax, fitMax);
      while (members.length) {
        const count2 = groupMax >= 2 && members.length >= 2 ? Math.min(groupMax, members.length) : 1;
        const selected = members.splice(0, count2);
        if (count2 === 1) {
          candidates2.push({ ...selected[0], _sourceCount: 1 });
          continue;
        }
        const first = selected[0];
        candidates2.push({
          ...first,
          cutLength_mm: round1(selected.reduce((sum, member) => sum + member.cutLength_mm, 0) + tool * (count2 - 1)),
          _sourceCount: count2,
          _compound: { id: `compound-${sequence2++}`, mode, members: selected }
        });
      }
    });
    return candidates2;
  }
  var SMALL_PART_DEPTH_RATIO = 3;
  function columnsForDepth(depth, availableWidth, groupSpacing) {
    return Math.floor((availableWidth + groupSpacing) / Math.max(0.1, depth + groupSpacing));
  }
  function subtractFreeRect(free, used) {
    const next = [];
    free.forEach((rect) => {
      const disjoint = used.x >= rect.x + rect.w - 1e-3 || used.x + used.w <= rect.x + 1e-3 || used.y >= rect.y + rect.h - 1e-3 || used.y + used.h <= rect.y + 1e-3;
      if (disjoint) {
        next.push(rect);
        return;
      }
      if (used.y > rect.y) next.push({ x: rect.x, y: rect.y, w: rect.w, h: used.y - rect.y });
      if (used.y + used.h < rect.y + rect.h) next.push({ x: rect.x, y: used.y + used.h, w: rect.w, h: rect.y + rect.h - used.y - used.h });
      if (used.x > rect.x) next.push({ x: rect.x, y: rect.y, w: used.x - rect.x, h: rect.h });
      if (used.x + used.w < rect.x + rect.w) next.push({ x: used.x + used.w, y: rect.y, w: rect.x + rect.w - used.x - used.w, h: rect.h });
    });
    return next.filter((rect) => rect.w > 1 && rect.h > 1).filter((rect, index, all) => !all.some((other, otherIndex) => otherIndex !== index && rect.x >= other.x - 1e-3 && rect.y >= other.y - 1e-3 && rect.x + rect.w <= other.x + other.w + 1e-3 && rect.y + rect.h <= other.y + other.h + 1e-3 && (rect.w < other.w || rect.h < other.h || index > otherIndex)));
  }
  function canRotatePiece(piece) {
    return !piece._compound && !(piece.drillPoints || []).length && !(piece.drillShapes || []).length;
  }
  function findFreeSpot(free, piece, allowRotate) {
    const orientations = [{ w: piece.stripWidth_mm, h: piece.cutLength_mm, rotated: false }];
    if (allowRotate && canRotatePiece(piece)) orientations.push({ w: piece.cutLength_mm, h: piece.stripWidth_mm, rotated: true });
    let best = null;
    free.forEach((rect) => orientations.forEach((orientation) => {
      if (orientation.w > rect.w + 1e-3 || orientation.h > rect.h + 1e-3) return;
      const short = Math.min(rect.w - orientation.w, rect.h - orientation.h);
      const long = Math.max(rect.w - orientation.w, rect.h - orientation.h);
      if (!best || short < best.short - 1e-3 || Math.abs(short - best.short) < 1e-3 && long < best.long) {
        best = { x: rect.x, y: rect.y, ...orientation, short, long };
      }
    }));
    return best;
  }
  function planCandidates(pieces, settings, geometry) {
    const { sheetWidth, sheetLength, tool, groupSpacing, marginTop, marginRight, marginBottom, marginLeft, availableWidth, availableLength } = geometry;
    const mixDepths = settings?.allowMixedDepths !== false;
    const rotateSmallParts = settings?.rotateSmallParts !== false;
    const freeLayout = settings?.layoutMode === "free";
    const warnings = [];
    const materialGroups = /* @__PURE__ */ new Map();
    pieces.forEach((piece) => {
      if (!materialGroups.has(piece.material)) materialGroups.set(piece.material, []);
      materialGroups.get(piece.material).push({ ...piece });
    });
    const depthGroups = [];
    const smallParts = /* @__PURE__ */ new Map();
    materialGroups.forEach((materialPieces, material) => {
      const sorted = [...materialPieces].sort((a, b) => b.stripWidth_mm - a.stripWidth_mm);
      const deepest = clampNumber(sorted[0]?.stripWidth_mm, 0);
      const smallLimit = freeLayout ? Infinity : mixDepths ? deepest / SMALL_PART_DEPTH_RATIO : 0;
      sorted.forEach((piece) => {
        if (piece.stripWidth_mm <= smallLimit) {
          if (!smallParts.has(material)) smallParts.set(material, []);
          smallParts.get(material).push(piece);
          return;
        }
        const columns = columnsForDepth(piece.stripWidth_mm, availableWidth, groupSpacing);
        const group = depthGroups.find((candidate) => candidate.material === material && (mixDepths ? candidate.columns === columns : candidate.maxDepth_mm === piece.stripWidth_mm));
        if (group) {
          group.pieces.push(piece);
          group.minDepth_mm = Math.min(group.minDepth_mm, piece.stripWidth_mm);
        } else {
          depthGroups.push({ material, columns, maxDepth_mm: piece.stripWidth_mm, minDepth_mm: piece.stripWidth_mm, pieces: [piece] });
        }
      });
    });
    const groups2 = [];
    const sheetsByMaterial = /* @__PURE__ */ new Map();
    let globalSheetNo = 1;
    const occupy = (sheet, x, y, width, height) => {
      sheet.freeRects = subtractFreeRect(sheet.freeRects, {
        x: x - groupSpacing,
        y: y - groupSpacing,
        w: width + 2 * groupSpacing,
        h: height + 2 * groupSpacing
      });
    };
    const registerSheet = (sheet, material) => {
      if (!sheetsByMaterial.has(material)) sheetsByMaterial.set(material, []);
      sheetsByMaterial.get(material).push(sheet);
      return sheet;
    };
    const baseSheet = (material, depth, minDepth, columnCount) => ({
      sheetNo: globalSheetNo++,
      groupSheetNo: 0,
      material,
      depth_mm: depth,
      minDepth_mm: minDepth,
      width_mm: sheetWidth,
      length_mm: sheetLength,
      marginTop_mm: marginTop,
      marginRight_mm: marginRight,
      marginBottom_mm: marginBottom,
      marginLeft_mm: marginLeft,
      toolDiameter_mm: tool,
      groupSpacing_mm: groupSpacing,
      columnCount,
      placements: [],
      columnUsed_mm: Array(columnCount).fill(0),
      columnPieces: Array(columnCount).fill(0),
      freeRects: [{ x: marginLeft, y: marginTop, w: availableWidth, h: availableLength }]
    });
    depthGroups.forEach((depthGroup) => {
      const depth = round1(depthGroup.maxDepth_mm);
      const minDepth = round1(depthGroup.minDepth_mm);
      const columnCount = depthGroup.columns;
      const group = { key: `${depthGroup.material}|${minDepth}-${depth}`, material: depthGroup.material, depth_mm: depth, minDepth_mm: minDepth, sheets: [], piecesCount: 0 };
      groups2.push(group);
      if (depth <= 0 || columnCount < 1) {
        warnings.push(`${depth} \u043C\u043C: \u0433\u043B\u0443\u0431\u0438\u043D\u0430 \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u043D\u0430 \u043B\u0438\u0441\u0442 \u0448\u0438\u0440\u0438\u043D\u043E\u0439 ${sheetWidth} \u043C\u043C.`);
        return;
      }
      const makeSheet = () => {
        const sheet = baseSheet(group.material, depth, minDepth, columnCount);
        sheet.groupSheetNo = group.sheets.length + 1;
        group.sheets.push(sheet);
        return registerSheet(sheet, group.material);
      };
      const place = (sheet, piece, column, startOverride) => {
        const gap2 = sheet.columnPieces[column] ? groupSpacing : 0;
        const start = startOverride == null ? sheet.columnUsed_mm[column] + gap2 : startOverride;
        const columnX = marginLeft + column * (depth + groupSpacing);
        const flushRight = sheet.columnCount > 1 && column % 2 === 0;
        const x = round1(columnX + (flushRight ? depth - piece.stripWidth_mm : 0));
        const y = round1(marginTop + start);
        sheet.placements.push({ ...piece, column, x_mm: x, y_mm: y, width_mm: piece.stripWidth_mm, height_mm: piece.cutLength_mm });
        sheet.columnUsed_mm[column] = round1(start + piece.cutLength_mm);
        sheet.columnPieces[column] += 1;
        occupy(sheet, x, y, piece.stripWidth_mm, piece.cutLength_mm);
      };
      const bySize = /* @__PURE__ */ new Map();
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
      rows.forEach((row) => {
        const rowLength = row[0].cutLength_mm;
        if (rowLength > availableLength) {
          warnings.push(`${row[0].moduleId}: \u0434\u0435\u0442\u0430\u043B\u044C ${rowLength} \u043C\u043C \u0434\u043B\u0438\u043D\u043D\u0435\u0435 \u043F\u043E\u043B\u0435\u0437\u043D\u043E\u0439 \u0434\u043B\u0438\u043D\u044B \u043B\u0438\u0441\u0442\u0430 ${availableLength} \u043C\u043C.`);
          return;
        }
        let candidate = null;
        group.sheets.forEach((sheet) => {
          const start = Math.max(...sheet.columnUsed_mm) + (sheet.placements.length ? groupSpacing : 0);
          if (start + rowLength <= availableLength + 1e-3 && (!candidate || start > candidate.start)) candidate = { sheet, start };
        });
        if (!candidate) candidate = { sheet: makeSheet(), start: 0 };
        row.forEach((piece, column) => place(candidate.sheet, piece, column, candidate.start));
      });
      leftovers.sort(comparePieces).forEach((piece) => {
        if (piece.cutLength_mm > availableLength) {
          warnings.push(`${piece.moduleId}: \u0434\u0435\u0442\u0430\u043B\u044C ${piece.cutLength_mm} \u043C\u043C \u0434\u043B\u0438\u043D\u043D\u0435\u0435 \u043F\u043E\u043B\u0435\u0437\u043D\u043E\u0439 \u0434\u043B\u0438\u043D\u044B \u043B\u0438\u0441\u0442\u0430 ${availableLength} \u043C\u043C.`);
          return;
        }
        let candidate = null;
        group.sheets.forEach((sheet) => sheet.columnUsed_mm.forEach((used, column) => {
          const next = used + (sheet.columnPieces[column] ? groupSpacing : 0) + piece.cutLength_mm;
          if (next <= availableLength + 1e-3 && (!candidate || next < candidate.next)) candidate = { sheet, column, next };
        }));
        if (!candidate) candidate = { sheet: makeSheet(), column: 0, next: piece.cutLength_mm };
        place(candidate.sheet, piece, candidate.column);
      });
    });
    smallParts.forEach((materialSmall, material) => {
      const queue = [...materialSmall].sort((a, b) => b.stripWidth_mm * b.cutLength_mm - a.stripWidth_mm * a.cutLength_mm || comparePieces(a, b));
      const placeFree = (sheet, piece) => {
        const spot = findFreeSpot(sheet.freeRects, piece, rotateSmallParts);
        if (!spot) return false;
        sheet.placements.push({
          ...piece,
          column: -1,
          x_mm: round1(spot.x),
          y_mm: round1(spot.y),
          width_mm: round1(spot.w),
          height_mm: round1(spot.h),
          rotated: spot.rotated
        });
        occupy(sheet, spot.x, spot.y, spot.w, spot.h);
        return true;
      };
      const leftovers = [];
      queue.forEach((piece) => {
        if (piece.cutLength_mm > availableLength && piece.stripWidth_mm > availableLength) {
          warnings.push(`${piece.moduleId}: \u0434\u0435\u0442\u0430\u043B\u044C ${piece.cutLength_mm} \u043C\u043C \u0434\u043B\u0438\u043D\u043D\u0435\u0435 \u043F\u043E\u043B\u0435\u0437\u043D\u043E\u0439 \u0434\u043B\u0438\u043D\u044B \u043B\u0438\u0441\u0442\u0430 ${availableLength} \u043C\u043C.`);
          return;
        }
        if (!(sheetsByMaterial.get(material) || []).some((sheet) => placeFree(sheet, piece))) leftovers.push(piece);
      });
      if (!leftovers.length) return;
      const depth = round1(Math.max(...leftovers.map((piece) => piece.stripWidth_mm)));
      const minDepth = round1(Math.min(...leftovers.map((piece) => piece.stripWidth_mm)));
      const group = { key: `${material}|${minDepth}-${depth}|free`, material, depth_mm: depth, minDepth_mm: minDepth, sheets: [], piecesCount: 0 };
      groups2.push(group);
      while (leftovers.length) {
        const sheet = baseSheet(material, round1(availableWidth), minDepth, 1);
        sheet.freeLayout = true;
        sheet.groupSheetNo = group.sheets.length + 1;
        group.sheets.push(sheet);
        registerSheet(sheet, material);
        const before = leftovers.length;
        for (let index = 0; index < leftovers.length; index += 1) {
          if (placeFree(sheet, leftovers[index])) {
            leftovers.splice(index, 1);
            index -= 1;
          }
        }
        if (leftovers.length === before) {
          warnings.push(`\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0440\u0430\u0437\u043C\u0435\u0441\u0442\u0438\u0442\u044C ${leftovers.length} \u0434\u0435\u0442\u0430\u043B\u0435\u0439 \u043D\u0430 \u043B\u0438\u0441\u0442\u0435 ${sheetWidth}\xD7${sheetLength} \u043C\u043C.`);
          break;
        }
      }
    });
    groups2.forEach((group) => {
      group.sheets = group.sheets.filter((sheet) => sheet.placements.length);
      group.sheets.forEach((sheet, index) => {
        sheet.groupSheetNo = index + 1;
        delete sheet.freeRects;
      });
      group.piecesCount = group.sheets.reduce((sum, sheet) => sum + sheet.placements.reduce((count2, placement) => count2 + positiveInteger(placement._sourceCount, 1), 0), 0);
    });
    return { groups: groups2.filter((group) => group.sheets.length), warnings };
  }
  function cleanPlacement(placement) {
    const { _sourceIndex, _sourceCount, _compound, ...clean } = placement;
    return clean;
  }
  function expandCompoundPlacements(groups2, tool) {
    groups2.forEach((group) => group.sheets.forEach((sheet) => {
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
        const separators = sideBySide ? memberPlacements.slice(0, -1).map((member) => ({
          orientation: "vertical",
          x_mm: round1(member.x_mm + member.width_mm + tool / 2),
          y1_mm: round1(Math.max(0, placement.y_mm)),
          y2_mm: round1(Math.min(sheet.length_mm, placement.y_mm + placement.height_mm))
        })) : memberPlacements.slice(0, -1).map((member) => ({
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
  function planNesting(pieces, settings) {
    const sheetWidth = Math.max(0, clampNumber(settings?.sheetWidth_mm, 0));
    const sheetLength = Math.max(0, clampNumber(settings?.sheetLength_mm, 0));
    const tool = Math.max(0.1, clampNumber(settings?.toolDiameter_mm, 5));
    const groupSpacing = Math.max(0, clampNumber(settings?.groupSpacing_mm, tool));
    const marginTop = Math.max(0, clampNumber(settings?.marginTop_mm, 0));
    const marginRight = Math.max(0, clampNumber(settings?.marginRight_mm, 0));
    const marginBottom = Math.max(0, clampNumber(settings?.marginBottom_mm, 0));
    const marginLeft = Math.max(0, clampNumber(settings?.marginLeft_mm, 0));
    const geometry = { sheetWidth, sheetLength, tool, groupSpacing, marginTop, marginRight, marginBottom, marginLeft, availableWidth: Math.max(0, sheetWidth - marginLeft - marginRight), availableLength: Math.max(0, sheetLength - marginTop - marginBottom) };
    const mode = GROUPING_MODES.has(settings?.groupingMode) ? settings.groupingMode : "off";
    const candidates2 = buildCompoundCandidates(pieces, { ...settings, groupingMode: mode }, geometry);
    const { groups: groups2, warnings } = planCandidates(candidates2, settings, geometry);
    if (mode !== "off") expandCompoundPlacements(groups2, tool);
    const sheets = groups2.flatMap((group) => group.sheets);
    sheets.forEach((sheet) => {
      const area2 = sheet.placements.reduce((sum, placement) => sum + placement.width_mm * placement.height_mm, 0);
      sheet.utilizationPercent = round1(area2 / Math.max(1, sheet.width_mm * sheet.length_mm) * 100);
    });
    groups2.sort((a, b) => b.depth_mm - a.depth_mm);
    return { groups: groups2, sheets, warnings, settings: { ...settings, groupingMode: mode } };
  }

  // src/domain/sheet-nesting.js
  var SINGLE_SHEET_SIZE_MM = 5770;
  function comparePieces2(left, right) {
    if (left.cutLength_mm !== right.cutLength_mm) return right.cutLength_mm - left.cutLength_mm;
    if (left.stripWidth_mm !== right.stripWidth_mm) return right.stripWidth_mm - left.stripWidth_mm;
    const partName = String(left.partName || "").localeCompare(String(right.partName || ""), "ru");
    return partName || String(left.moduleId || "").localeCompare(String(right.moduleId || ""), "ru");
  }
  function planSheetNesting(pieces, settings = {}) {
    const sheetSize = Math.max(1, clampNumber(settings.sheetSize_mm, SINGLE_SHEET_SIZE_MM));
    const tool = Math.max(0.1, clampNumber(settings.toolDiameter_mm, 5));
    const sorted = [...pieces || []].sort(comparePieces2);
    const sheets = [];
    const warnings = [];
    let sheet = null;
    let rowY = 0;
    let rowHeight = 0;
    let cursorX = 0;
    const makeSheet = () => {
      sheet = { sheetNo: sheets.length + 1, width_mm: sheetSize, length_mm: sheetSize, toolDiameter_mm: tool, placements: [] };
      sheets.push(sheet);
      rowY = 0;
      rowHeight = 0;
      cursorX = 0;
      return sheet;
    };
    sorted.forEach((piece) => {
      const width = round1(Math.max(0, clampNumber(piece.stripWidth_mm, 0)));
      const height = round1(Math.max(0, clampNumber(piece.cutLength_mm, 0)));
      if (width <= 0 || height <= 0) return;
      if (width > sheetSize || height > sheetSize) {
        warnings.push(`${piece.moduleId || piece.detailId}: \u0434\u0435\u0442\u0430\u043B\u044C ${height}\xD7${width} \u043C\u043C \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F \u043D\u0430 \u043B\u0438\u0441\u0442 ${sheetSize}\xD7${sheetSize} \u043C\u043C.`);
        return;
      }
      if (!sheet) makeSheet();
      const gapX = sheet.placements.length && cursorX > 0 ? tool : 0;
      if (cursorX + gapX + width > sheetSize + 1e-3) {
        rowY = rowHeight ? round1(rowY + rowHeight + tool) : rowY;
        rowHeight = 0;
        cursorX = 0;
      }
      if (rowY + height > sheetSize + 1e-3) makeSheet();
      const x = cursorX > 0 ? round1(cursorX + tool) : 0;
      sheet.placements.push({ ...piece, x_mm: x, y_mm: round1(rowY), width_mm: width, height_mm: height });
      cursorX = round1(x + width);
      rowHeight = Math.max(rowHeight, height);
    });
    sheets.forEach((item2) => {
      const area2 = item2.placements.reduce((sum, placement) => sum + placement.width_mm * placement.height_mm, 0);
      item2.utilizationPercent = round1(area2 / Math.max(1, item2.width_mm * item2.length_mm) * 100);
    });
    return { sheets: sheets.filter((item2) => item2.placements.length), warnings, sheetSize_mm: sheetSize, toolDiameter_mm: tool };
  }

  // src/domain/nesting-settings.js
  function sanitizeNestingSettings(value) {
    const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const filters = source.filters && typeof source.filters === "object" ? source.filters : {};
    const exportLayers = source.exportLayers && typeof source.exportLayers === "object" ? source.exportLayers : {};
    const groupingMode = ["off", "pairs", "auto"].includes(source.groupingMode) ? source.groupingMode : DEFAULTS.nesting.groupingMode;
    const layoutMode = ["columns", "free"].includes(source.layoutMode) ? source.layoutMode : DEFAULTS.nesting.layoutMode;
    const toolDiameter_mm = round1(Math.max(0.1, clampNumber(source.toolDiameter_mm, DEFAULTS.nesting.toolDiameter_mm)));
    return {
      sheetWidth_mm: round1(positiveOrFallback(source.sheetWidth_mm, DEFAULTS.nesting.sheetWidth_mm)),
      sheetLength_mm: round1(positiveOrFallback(source.sheetLength_mm, DEFAULTS.nesting.sheetLength_mm)),
      toolDiameter_mm,
      // Безопасное расстояние между соседними деталями/группами на листе (не между деталями
      // внутри одной пары — там зазор всегда равен диаметру инструмента). По умолчанию равно
      // диаметру инструмента — так старые проекты без этого поля ведут себя как раньше.
      groupSpacing_mm: round1(Math.max(0, clampNumber(source.groupSpacing_mm, toolDiameter_mm))),
      marginTop_mm: round1(Math.max(0, clampNumber(source.marginTop_mm, DEFAULTS.nesting.marginTop_mm))),
      marginRight_mm: round1(Math.max(0, clampNumber(source.marginRight_mm, DEFAULTS.nesting.marginRight_mm))),
      marginBottom_mm: round1(Math.max(0, clampNumber(source.marginBottom_mm, DEFAULTS.nesting.marginBottom_mm))),
      marginLeft_mm: round1(Math.max(0, clampNumber(source.marginLeft_mm, DEFAULTS.nesting.marginLeft_mm))),
      layoutMode,
      allowMixedDepths: source.allowMixedDepths == null ? DEFAULTS.nesting.allowMixedDepths : Boolean(source.allowMixedDepths),
      // Мелкие детали (спинки ящиков, планки мойки/индукции) укладываются в остатки
      // листа свободно; поворот на 90° нужен, чтобы они попадали в поперечные обрезки
      // в хвосте листа. Направления текстуры в модели детали нет, поэтому поворот
      // запрещён только для деталей со сверловкой — её координаты привязаны к неповёрнутой детали.
      rotateSmallParts: source.rotateSmallParts == null ? DEFAULTS.nesting.rotateSmallParts : Boolean(source.rotateSmallParts),
      depthTolerance_mm: round1(Math.max(0, clampNumber(source.depthTolerance_mm, DEFAULTS.nesting.depthTolerance_mm))),
      groupingMode,
      maxGroupMembers: Math.max(2, Math.min(12, positiveInteger(source.maxGroupMembers, DEFAULTS.nesting.maxGroupMembers))),
      exportLayers: {
        sheetBoundary: exportLayers.sheetBoundary !== false,
        externalContours: exportLayers.externalContours !== false,
        separationLines: exportLayers.separationLines !== false,
        individualContours: exportLayers.individualContours === true,
        drilling: exportLayers.drilling !== false,
        labels: exportLayers.labels === true
      },
      filters: {
        vertical: filters.vertical !== false,
        horizontal: filters.horizontal !== false,
        custom: filters.custom !== false,
        shelves: filters.shelves !== false,
        partitions: filters.partitions !== false,
        drawerBottoms: filters.drawerBottoms == null ? filters.drawers !== false : filters.drawerBottoms !== false,
        drawerRears: filters.drawerRears == null ? filters.drawers !== false : filters.drawerRears !== false
      }
    };
  }

  // src/data/project-document.js
  var ProjectDocumentError = class extends Error {
    constructor(message, code) {
      super(message);
      this.name = "ProjectDocumentError";
      this.code = code;
    }
  };
  function assertObject(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new ProjectDocumentError("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0444\u0430\u0439\u043B \u043F\u0440\u043E\u0435\u043A\u0442\u0430.", "INVALID_DOCUMENT");
    }
    return value;
  }
  function createProjectDocument(data, options = {}) {
    return {
      type: PROJECT_FILE_TYPE,
      version: PROJECT_FILE_VERSION,
      appVersion: options.appVersion || APP_VERSION,
      exportedAt: options.exportedAt || (/* @__PURE__ */ new Date()).toISOString(),
      data: structuredCloneSafe(assertObject(data))
    };
  }
  function migrateV1ToV2(document2) {
    const source = assertObject(document2);
    if (source.type === PROJECT_FILE_TYPE && Number(source.version) === 1) {
      return createProjectDocument(assertObject(source.state), {
        appVersion: String(source.app || "CabPhp legacy"),
        exportedAt: source.exportedAt
      });
    }
    if (!source.type && !source.version) {
      return createProjectDocument(source, { appVersion: "CabPhp legacy" });
    }
    throw new ProjectDocumentError("\u041D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F \u043F\u0440\u043E\u0435\u043A\u0442\u0430.", "UNSUPPORTED_VERSION");
  }
  function readProjectDocument(value) {
    const source = assertObject(value);
    if (source.type === PROJECT_FILE_TYPE) {
      const version = Number(source.version);
      if (version > PROJECT_FILE_VERSION) {
        throw new ProjectDocumentError(
          `\u041F\u0440\u043E\u0435\u043A\u0442 \u0441\u043E\u0437\u0434\u0430\u043D \u0432 \u0431\u043E\u043B\u0435\u0435 \u043D\u043E\u0432\u043E\u0439 \u0432\u0435\u0440\u0441\u0438\u0438 (${version}).`,
          "FUTURE_VERSION"
        );
      }
      if (version === PROJECT_FILE_VERSION) {
        return { document: source, data: structuredCloneSafe(assertObject(source.data)), migrated: false };
      }
      const document3 = migrateV1ToV2(source);
      return { document: document3, data: structuredCloneSafe(document3.data), migrated: true };
    }
    const document2 = migrateV1ToV2(source);
    return { document: document2, data: structuredCloneSafe(document2.data), migrated: true };
  }
  function serializeProjectDocument(data, options = {}) {
    return JSON.stringify(createProjectDocument(data, options), null, options.pretty === false ? 0 : 2);
  }
  function deserializeProjectDocument(text3) {
    let parsed;
    try {
      parsed = JSON.parse(String(text3));
    } catch {
      throw new ProjectDocumentError("\u0424\u0430\u0439\u043B \u043F\u0440\u043E\u0435\u043A\u0442\u0430 \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u0442 \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 JSON.", "INVALID_JSON");
    }
    return readProjectDocument(parsed);
  }
  function parseProjectImportText(text3) {
    const source = String(text3 ?? "").trim();
    const fenced = source.match(/^```(?:json|text|txt|php)?[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/i);
    let value;
    try {
      value = JSON.parse(fenced ? fenced[1].trim() : source);
    } catch {
      throw new ProjectDocumentError("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u043F\u0440\u043E\u0435\u043A\u0442. \u041D\u0443\u0436\u0435\u043D \u043F\u043E\u043B\u043D\u044B\u0439 \u0442\u0435\u043A\u0441\u0442 JSON, \u0430 \u043D\u0435 \u043A\u043E\u0434 PHP \u0438\u043B\u0438 \u0430\u0440\u0445\u0438\u0432 ZIP.", "INVALID_JSON");
    }
    const { data } = readProjectDocument(value);
    if (!Array.isArray(data.modules) || data.modules.some((module) => !module || typeof module !== "object" || Array.isArray(module))) {
      throw new ProjectDocumentError("\u0412 \u0444\u0430\u0439\u043B\u0435 \u043D\u0435\u0442 \u0441\u043F\u0438\u0441\u043A\u0430 \u043C\u043E\u0434\u0443\u043B\u0435\u0439 Cabinet Master. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u0430.", "INVALID_DOCUMENT");
    }
    return value;
  }
  async function readProjectImportFile(file) {
    if (file.size > 10 * 1024 * 1024) {
      throw new ProjectDocumentError("\u0424\u0430\u0439\u043B \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043E\u043B\u044C\u0448\u043E\u0439 \u0434\u043B\u044F \u0438\u043C\u043F\u043E\u0440\u0442\u0430 \u043F\u0440\u043E\u0435\u043A\u0442\u0430.", "PAYLOAD_TOO_LARGE");
    }
    const bytes2 = new Uint8Array(await file.arrayBuffer());
    const encoding = bytes2[0] === 255 && bytes2[1] === 254 ? "utf-16le" : bytes2[0] === 254 && bytes2[1] === 255 ? "utf-16be" : "utf-8";
    let text3;
    try {
      text3 = new TextDecoder(encoding, { fatal: true }).decode(bytes2);
    } catch {
      throw new ProjectDocumentError("\u0424\u0430\u0439\u043B \u043D\u0435 \u044F\u0432\u043B\u044F\u0435\u0442\u0441\u044F \u0442\u0435\u043A\u0441\u0442\u043E\u0432\u044B\u043C \u043F\u0440\u043E\u0435\u043A\u0442\u043E\u043C JSON. \u0415\u0441\u043B\u0438 \u044D\u0442\u043E ZIP, \u0441\u043D\u0430\u0447\u0430\u043B\u0430 \u0440\u0430\u0441\u043F\u0430\u043A\u0443\u0439\u0442\u0435 \u0435\u0433\u043E.", "INVALID_JSON");
    }
    return parseProjectImportText(text3);
  }
  function structuredCloneSafe(value) {
    return JSON.parse(JSON.stringify(value));
  }

  // src/data/browser-storage.js
  function loadStoredProject(options = {}) {
    const storage = options.storage || window.localStorage;
    const key = options.key || STORAGE_KEY;
    const backupKey = options.backupKey || STORAGE_BACKUP_KEY;
    const raw = storage.getItem(key);
    if (!raw) return { found: false, data: null, migrated: false };
    const result = deserializeProjectDocument(raw);
    if (result.migrated) {
      if (storage.getItem(backupKey) == null) storage.setItem(backupKey, raw);
      storage.setItem(key, JSON.stringify(result.document));
    }
    return { found: true, data: result.data, migrated: result.migrated };
  }
  function saveStoredProject(data, options = {}) {
    const storage = options.storage || window.localStorage;
    const key = options.key || STORAGE_KEY;
    const serialized = serializeProjectDocument(data, { pretty: false });
    storage.setItem(key, serialized);
    return serialized;
  }
  function clearStoredProject(options = {}) {
    const storage = options.storage || window.localStorage;
    storage.removeItem(options.key || STORAGE_KEY);
  }

  // src/data/project-store.js
  function isProjectStore(value) {
    return Boolean(
      value && typeof value.load === "function" && typeof value.save === "function" && typeof value.clear === "function"
    );
  }
  function createProjectStore(options = {}) {
    const hostStore = options.hostStore ?? (typeof globalThis !== "undefined" ? globalThis.__CABINET_PROJECT_STORE__ : null);
    if (isProjectStore(hostStore)) return hostStore;
    return {
      load(storageOptions = {}) {
        return loadStoredProject(storageOptions);
      },
      save(data, storageOptions = {}) {
        return saveStoredProject(data, storageOptions);
      },
      clear(storageOptions = {}) {
        return clearStoredProject(storageOptions);
      }
    };
  }

  // src/data/editor-import.js
  async function importIntoEditor(document2, { store: store2, confirm, replace, alert }) {
    if (typeof store2.importProject === "function") {
      const result = await store2.importProject(document2, (name2) => confirm(`\u041F\u0440\u043E\u0435\u043A\u0442 \xAB${name2}\xBB \u0443\u0436\u0435 \u0431\u044B\u043B \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D. \u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0435\u0449\u0451 \u0440\u0430\u0437 \u043A\u0430\u043A \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u043F\u0440\u043E\u0435\u043A\u0442?`));
      if (!result) return false;
      alert(`\u041F\u0440\u043E\u0435\u043A\u0442 \xAB${result.name}\xBB \u0441\u043E\u0437\u0434\u0430\u043D \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E. \u0422\u0435\u043A\u0443\u0449\u0438\u0439 \u043F\u0440\u043E\u0435\u043A\u0442 \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0451\u043D. \u041E\u0442\u043A\u0440\u044B\u0442\u044C \u043D\u043E\u0432\u044B\u0439 \u043F\u0440\u043E\u0435\u043A\u0442 \u043C\u043E\u0436\u043D\u043E \u043F\u043E \u0441\u0441\u044B\u043B\u043A\u0435 \u0432 \u0432\u0435\u0440\u0445\u043D\u0435\u0439 \u043F\u0430\u043D\u0435\u043B\u0438 \u0438\u043B\u0438 \u0432 \u0441\u043F\u0438\u0441\u043A\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u043E\u0432.`);
      return true;
    }
    if (!confirm("\u0417\u0430\u043C\u0435\u043D\u0438\u0442\u044C \u043E\u0442\u043A\u0440\u044B\u0442\u044B\u0439 \u043F\u0440\u043E\u0435\u043A\u0442 \u0438\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u043C?")) return false;
    replace(document2);
    return true;
  }

  // src/ui/elements.js
  var SELECTORS = {
    moduleStyle: "#module-style",
    modulePalette: "#module-palette",
    appearancePreview: "#appearance-preview",
    backCutToggle: "#back-cut-toggle",
    backCutPage: "#back-cut-page",
    backCutBack: "#back-cut-back",
    backCutPrint: "#back-cut-print",
    backCutContent: "#back-cut-content",
    batchDialog: "#batch-dialog",
    addBatch: "#add-batch",
    addBatchTop: "#add-batch-top",
    projectName: "#project-name",
    companyName: "#company-name",
    companyDescription: "#company-description",
    materialThickness: "#material-thickness",
    backPanelThickness: "#back-panel-thickness",
    backPanelInset: "#back-panel-inset",
    backPanelEnabled: "#back-panel-enabled",
    drawerSlideSystem: "#drawer-slide-system",
    drawerPageSlideSystem: "#drawer-page-slide-system",
    stripLength: "#strip-length",
    stripTrimEdge: "#strip-trim-edge",
    stripKerf: "#strip-kerf",
    nestingSheetWidth: "#nesting-sheet-width",
    nestingSheetLength: "#nesting-sheet-length",
    nestingToolDiameter: "#nesting-tool-diameter",
    nestingGroupSpacing: "#nesting-group-spacing",
    nestingMarginTop: "#nesting-margin-top",
    nestingMarginRight: "#nesting-margin-right",
    nestingMarginBottom: "#nesting-margin-bottom",
    nestingMarginLeft: "#nesting-margin-left",
    nestingLayoutMode: "#nesting-layout-mode",
    nestingAllowMixedDepths: "#nesting-allow-mixed-depths",
    nestingRotateSmallParts: "#nesting-rotate-small-parts",
    nestingFilters: "#nesting-filters",
    nestingFilterAll: "#nesting-filter-all",
    nestingGroupingMode: "#nesting-grouping-mode",
    nestingMaxGroupMembers: "#nesting-max-group-members",
    nestingLayerExternal: "#nesting-layer-external",
    nestingLayerSeparation: "#nesting-layer-separation",
    nestingLayerIndividual: "#nesting-layer-individual",
    nestingLayerDrilling: "#nesting-layer-drilling",
    nestingLayerLabels: "#nesting-layer-labels",
    nestingLayerSheet: "#nesting-layer-sheet",
    stripLayoutMode: "#strip-layout-mode",
    cutStripLayoutMode: "#cut-strip-layout-mode",
    mainApp: "#main-app",
    modulesList: "#modules-list",
    combinaOverviews: "#combina-overviews",
    bulkSelectedCount: "#bulk-selected-count",
    bulkField: "#bulk-field",
    bulkValue: "#bulk-value",
    bulkApply: "#bulk-apply",
    bulkClear: "#bulk-clear",
    bulkDelete: "#bulk-delete",
    moduleTemplateSelect: "#module-template-select",
    addFromTemplate: "#add-from-template",
    deleteTemplate: "#delete-template",
    addModule: "#add-module",
    addModuleTop: "#add-module-top",
    addModuleFab: "#add-module-fab",
    moduleModalCancel: "#module-modal-cancel",
    moduleModalAdvanced: "#module-modal-advanced",
    exportPdf: "#export-pdf",
    pdfModal: "#pdf-modal",
    pdfModalForm: "#pdf-modal-form",
    pdfModalClose: "#pdf-modal-close",
    pdfValidation: "#pdf-validation",
    labelPdf: "#label-pdf",
    saveProjectFile: "#save-project-file",
    openProjectFile: "#open-project-file",
    projectFileInput: "#project-file-input",
    resetProject: "#reset-project",
    moduleModal: "#module-modal",
    moduleModalForm: "#module-modal-form",
    moduleModalClose: "#module-modal-close",
    modalId: "#modal-id",
    modalType: "#modal-type",
    modalWidth: "#modal-width",
    modalHeight: "#modal-height",
    modalDepth: "#modal-depth",
    modalQty: "#modal-qty",
    modalShelves: "#modal-shelves",
    modalPartitions: "#modal-partitions",
    modalCheburashkaDirection: "#modal-cheburashka-direction",
    modalCheburashkaEar: "#modal-cheburashka-ear",
    labelModal: "#label-modal",
    labelModalForm: "#label-modal-form",
    labelModalClose: "#label-modal-close",
    labelCompanyName: "#label-company-name",
    labelCompanyDescription: "#label-company-description",
    labelProjectName: "#label-project-name",
    labelFormat: "#label-format",
    customDetailForm: "#custom-detail-form",
    customDetailName: "#custom-detail-name",
    customDetailGroup: "#custom-detail-group",
    customDetailWidth: "#custom-detail-width",
    customDetailHeight: "#custom-detail-height",
    customDetailQty: "#custom-detail-qty",
    detailGroupFilters: "#detail-group-filters",
    stripFilters: "#strip-filters",
    cutStripFilters: "#cut-strip-filters",
    backPanelsSection: "#back-panels-section",
    drawerWorkspaceToggle: "#drawer-workspace-toggle",
    drawerPage: "#drawer-page",
    drawerPageBack: "#drawer-page-back",
    drawerModuleList: "#drawer-module-list",
    drawerWorkspaceEditor: "#drawer-workspace-editor",
    drawerWorkspaceSummary: "#drawer-workspace-summary",
    shelfWorkspaceToggle: "#shelf-workspace-toggle",
    shelfPage: "#shelf-page",
    shelfPageBack: "#shelf-page-back",
    shelfModuleList: "#shelf-module-list",
    shelfWorkspaceEditor: "#shelf-workspace-editor",
    stripChecklistToggle: "#strip-checklist-toggle",
    stripMixerToggle: "#strip-mixer-toggle",
    stripMixerReset: "#strip-mixer-reset",
    cutPage: "#cut-page",
    cutPageBack: "#cut-page-back",
    cutPageContent: "#cut-page-content",
    nestingToggle: "#nesting-toggle",
    nestingPage: "#nesting-page",
    nestingPageBack: "#nesting-page-back",
    stripMixerPage: "#strip-mixer-page",
    stripMixerBack: "#strip-mixer-back",
    stripMixerUndo: "#strip-mixer-undo",
    stripMixerRedo: "#strip-mixer-redo",
    stripMixerSave: "#strip-mixer-save",
    stripMixerStatus: "#strip-mixer-status",
    stripMixerTabs: "#strip-mixer-tabs",
    stripMixerContent: "#strip-mixer-content",
    stripMixerBuffer: "#strip-mixer-buffer",
    stripMixerActionbar: "#strip-mixer-actionbar",
    detailsBody: "#details-body",
    warningsList: "#warnings-list",
    summaryGrid: "#summary-grid",
    stripSummary: "#strip-summary",
    stripComparison: "#strip-comparison",
    stripMaps: "#strip-maps",
    nestingSummary: "#nesting-summary",
    nestingLayouts: "#nesting-layouts",
    downloadNestingSvg: "#download-nesting-svg",
    downloadNestingSvgNoLines: "#download-nesting-svg-no-lines",
    downloadSheetPartsSvg: "#download-sheet-parts-svg",
    moduleCardTemplate: "#module-card-template"
  };
  function collectElements(root = document) {
    return Object.fromEntries(Object.entries(SELECTORS).map(([name2, selector]) => [name2, root.querySelector(selector)]));
  }
  function missingRequiredElements(elements2) {
    return ["projectName", "modulesList", "addModule", "addModuleTop", "moduleCardTemplate"].filter((name2) => !elements2[name2]);
  }

  // src/ui/bootstrap.js
  function onDocumentReady(callback, root = document) {
    if (root.readyState === "loading") {
      root.addEventListener("DOMContentLoaded", callback, { once: true });
    } else {
      callback();
    }
  }

  // src/ui/view-models/project-overview.js
  var STRIP_MODES = [
    [STRIP_LAYOUT_MODE_GROUPED, "\u0413\u0440\u0443\u043F\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C"],
    [STRIP_LAYOUT_MODE_STRICT, "\u041C\u0430\u043A\u0441\u0438\u043C\u0430\u043B\u044C\u043D\u043E"],
    [STRIP_LAYOUT_MODE_EFFICIENT, "\u042D\u043A\u043E\u043D\u043E\u043C\u043D\u044B\u0439"]
  ];
  function buildProjectSummaryViewModel(modules = []) {
    return {
      empty: modules.length === 0,
      rows: modules.map((module) => ({
        id: String(module.id),
        typeLabel: MODULE_TYPE_LABELS[module.type] || MODULE_TYPE_LABELS[MODULE_TYPE_CABINET],
        width_mm: module.width_mm,
        height_mm: module.height_mm,
        depth_mm: module.depth_mm,
        qty: positiveInteger(module.qty, 1),
        legs: countModuleLegs(module)
      })),
      // Ножки — покупная фурнитура: в деталировку и раскрой они не идут, но их
      // надо заказать, поэтому итог показывается в сводке.
      legsTotal: modules.reduce((sum, module) => sum + countModuleLegs(module), 0)
    };
  }
  function buildWarningsViewModel(warnings = []) {
    return {
      empty: warnings.length === 0,
      items: warnings.map((warning) => String(warning))
    };
  }
  function buildStripSummaryViewModel(requirements = []) {
    return {
      empty: requirements.length === 0,
      rows: requirements.map((item2) => ({
        stripWidth_mm: item2.stripWidth_mm,
        stripsCount: item2.stripsCount,
        material: String(item2.material),
        piecesCount: item2.piecesCount,
        usableLength_mm: item2.usableLength_mm,
        totalWaste_mm: item2.totalWaste_mm
      }))
    };
  }
  function buildStripComparisonViewModel(pieces = [], stripSettings = {}) {
    return {
      empty: pieces.length === 0,
      modes: pieces.length ? STRIP_MODES.map(([mode, label]) => {
        const planning = planStrips(pieces, stripSettings, mode);
        return {
          mode,
          label,
          active: stripSettings.layoutMode === mode,
          stripsCount: planning.layouts.length,
          waste_mm: round1(planning.requirements.reduce((sum, item2) => sum + item2.totalWaste_mm, 0)),
          cutsCount: planning.layouts.reduce((sum, layout2) => sum + layout2.cuts.length, 0)
        };
      }) : []
    };
  }

  // src/ui/features/project-overview.js
  function renderProjectSummaryRowHtml(row) {
    return `
      <div class="project-summary-module">
        <strong>${escapeHtml(row.id)}</strong>
        <span>${escapeHtml(row.typeLabel)}</span>
      </div>
      <div class="project-summary-size">\u0428 ${row.width_mm} \xD7 \u0412 ${row.height_mm} \xD7 \u0413 ${row.depth_mm} \u043C\u043C</div>
      <strong class="project-summary-qty">${row.qty} \u0448\u0442</strong>
    `;
  }
  function renderProjectLegsHtml(model) {
    return model.legsTotal > 0 ? `<div class="project-summary-legs"><span>\u041D\u043E\u0436\u043A\u0438 100 \u043C\u043C</span><strong>${model.legsTotal} \u0448\u0442</strong></div>` : "";
  }
  function renderProjectSummary({ host, model, onOpenModule, documentRef = host?.ownerDocument }) {
    if (!host) return;
    host.innerHTML = "";
    if (model.empty) {
      host.innerHTML = `<div class="empty">\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043C\u043E\u0434\u0443\u043B\u044C, \u0438 \u0437\u0434\u0435\u0441\u044C \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F \u0441\u0432\u043E\u0434\u043A\u0430 \u043F\u0440\u043E\u0435\u043A\u0442\u0430.</div>`;
      return;
    }
    model.rows.forEach((rowModel) => {
      const row = documentRef.createElement("div");
      row.className = "project-summary-row";
      row.tabIndex = 0;
      row.dataset.summaryModuleId = rowModel.id;
      row.setAttribute("role", "button");
      row.setAttribute("aria-label", `\u041F\u0435\u0440\u0435\u0439\u0442\u0438 \u043A \u043C\u043E\u0434\u0443\u043B\u044E ${rowModel.id}`);
      row.innerHTML = renderProjectSummaryRowHtml(rowModel);
      const openModule = () => onOpenModule?.(rowModel.id);
      row.addEventListener("click", openModule);
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openModule();
        }
      });
      host.appendChild(row);
    });
    const legs = renderProjectLegsHtml(model);
    if (legs) host.insertAdjacentHTML("beforeend", legs);
  }
  function renderWarnings({ host, model, documentRef = host?.ownerDocument }) {
    if (!host) return;
    host.innerHTML = "";
    if (model.empty) {
      host.innerHTML = `<div class="empty">\u041F\u0440\u0435\u0434\u0443\u043F\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u0439 \u043D\u0435\u0442.</div>`;
      return;
    }
    model.items.forEach((warning) => {
      const item2 = documentRef.createElement("div");
      item2.className = "warning-item";
      item2.textContent = warning;
      host.appendChild(item2);
    });
  }
  function renderStripSummaryRowHtml(row) {
    return `
      <div class="strip-summary-head">
        <span>${row.stripWidth_mm} \u043C\u043C</span>
        <span>${row.stripsCount} \u043F\u043E\u043B\u043E\u0441</span>
      </div>
      <div class="strip-summary-meta">
        ${escapeHtml(displayMaterial(row.material))} \xB7 \u0434\u0435\u0442\u0430\u043B\u0435\u0439 ${row.piecesCount} \u0448\u0442. \xB7 \u043F\u043E\u043B\u0435\u0437\u043D\u0430\u044F \u0434\u043B\u0438\u043D\u0430 ${row.usableLength_mm} \u043C\u043C \xB7 \u043E\u0442\u0445\u043E\u0434 ${row.totalWaste_mm} \u043C\u043C
      </div>
    `;
  }
  function renderStripSummary({ host, model, documentRef = host?.ownerDocument }) {
    if (!host) return;
    host.innerHTML = "";
    if (model.empty) {
      host.innerHTML = `<div class="empty">\u041F\u043E\u043B\u043E\u0441\u044B \u043F\u043E\u044F\u0432\u044F\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u0440\u0430\u0441\u0447\u0435\u0442\u0430 \u0434\u0435\u0442\u0430\u043B\u0435\u0439.</div>`;
      return;
    }
    model.rows.forEach((rowModel) => {
      const row = documentRef.createElement("div");
      row.className = "strip-summary-row";
      row.innerHTML = renderStripSummaryRowHtml(rowModel);
      host.appendChild(row);
    });
  }
  function renderStripComparisonHtml(model) {
    return model.modes.map((item2) => `
          <button class="strip-comparison-item ${item2.active ? "is-active" : ""}" data-comparison-mode="${item2.mode}" type="button">
            <strong>${escapeHtml(item2.label)}</strong>
            <span>${item2.stripsCount} \u043F\u043E\u043B\u043E\u0441 \xB7 \u043E\u0442\u0445\u043E\u0434 ${item2.waste_mm} \u043C\u043C \xB7 ${item2.cutsCount} \u0440\u0435\u0437\u043E\u0432</span>
          </button>
        `).join("");
  }
  function renderStripComparison({ host, model, onSelectMode }) {
    if (!host) return;
    host.innerHTML = model.empty ? "" : renderStripComparisonHtml(model);
    host.querySelectorAll("[data-comparison-mode]").forEach((button2) => {
      button2.addEventListener("click", () => onSelectMode?.(button2.dataset.comparisonMode));
    });
  }

  // src/ui/features/nesting.js
  function getNestingPieceFilterKey(piece) {
    if (String(piece.detailId).startsWith("custom:")) return "custom";
    if (piece.partGroup === DETAIL_GROUP_DRAWER) {
      return String(piece.partName).startsWith("\u0414\u043D\u043E \u044F\u0449\u0438\u043A\u0430") ? "drawerBottoms" : "drawerRears";
    }
    if (piece.partName === "\u041F\u043E\u043B\u043A\u0430") return "shelves";
    if (String(piece.partName).toLowerCase().includes("\u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434")) return "partitions";
    if (piece.partGroup === DETAIL_GROUP_VERTICAL) return "vertical";
    if (piece.partGroup === DETAIL_GROUP_HORIZONTAL) return "horizontal";
    return "custom";
  }
  function buildNestingViewModel(plan) {
    const sheets = plan?.sheets || [];
    const groups2 = (plan?.groups || []).filter((group) => group.sheets.length).map((group) => ({
      title: group.minDepth_mm === group.depth_mm ? `\u0413\u043B\u0443\u0431\u0438\u043D\u0430 ${group.depth_mm} \u043C\u043C` : `\u0413\u043B\u0443\u0431\u0438\u043D\u044B ${group.minDepth_mm}\u2013${group.depth_mm} \u043C\u043C`,
      material: String(group.material),
      piecesCount: group.piecesCount,
      sheetsCount: group.sheets.length,
      sheets: group.sheets.map((sheet) => ({
        sheet,
        title: `\u041B\u0438\u0441\u0442 ${sheet.sheetNo}`,
        size: `${sheet.width_mm} \xD7 ${sheet.length_mm} \u043C\u043C`,
        stats: `${sheet.placements.length} \u0434\u0435\u0442\u0430\u043B\u0435\u0439 \xB7 ${sheet.utilizationPercent}%`,
        previewTitle: `${sheet.minDepth_mm === sheet.depth_mm ? `\u0413\u043B\u0443\u0431\u0438\u043D\u0430 ${sheet.depth_mm} \u043C\u043C` : `\u0413\u043B\u0443\u0431\u0438\u043D\u044B ${sheet.minDepth_mm}\u2013${sheet.depth_mm} \u043C\u043C`} \xB7 \u043B\u0438\u0441\u0442 ${sheet.sheetNo}`
      }))
    }));
    const totalPieces = sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0);
    const averageUse = sheets.length ? round1(sheets.reduce((sum, sheet) => sum + sheet.utilizationPercent, 0) / sheets.length) : 0;
    return {
      empty: sheets.length === 0,
      sheetsCount: sheets.length,
      totalPieces,
      averageUse,
      toolDiameter_mm: plan?.settings?.toolDiameter_mm || 0,
      warnings: (plan?.warnings || []).map(String),
      groups: groups2
    };
  }
  var renderNestingLegendHtml = () => `<div class="strip-legend nesting-legend"><span><i class="legend-swatch part-vertical"></i>\u0412\u0435\u0440\u0442\u0438\u043A\u0430\u043B\u0438</span><span><i class="legend-swatch part-horizontal"></i>\u0413\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430\u043B\u0438</span><span><i class="legend-swatch part-shelf"></i>\u041F\u043E\u043B\u043A\u0438</span><span><i class="legend-swatch part-drawer"></i>\u042F\u0449\u0438\u043A\u0438</span><span><i class="legend-face"></i>\u041B\u0438\u0446\u0435\u0432\u0430\u044F \u043A\u0440\u043E\u043C\u043A\u0430</span></div>`;
  function renderNestingSummaryHtml(model) {
    return model.empty ? `<div class="empty">\u041D\u0435\u0441\u0442\u0438\u043D\u0433 \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u0440\u0430\u0441\u0447\u0435\u0442\u0430 \u0434\u0435\u0442\u0430\u043B\u0435\u0439.</div>` : `<strong>${model.sheetsCount} \u043B\u0438\u0441\u0442\u043E\u0432</strong><span>${model.totalPieces} \u0434\u0435\u0442\u0430\u043B\u0435\u0439 \xB7 \u0441\u0440\u0435\u0434\u043D\u0435\u0435 \u0437\u0430\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u0435 ${model.averageUse}% \xB7 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442 ${model.toolDiameter_mm} \u043C\u043C</span>${renderNestingLegendHtml()}`;
  }
  function renderNestingGroupHeaderHtml(group) {
    return `
      <div class="nesting-depth-head">
        <div><h3>${escapeHtml(group.title)}</h3><span>${escapeHtml(displayMaterial(group.material))}</span></div>
        <strong>${group.piecesCount} \u0434\u0435\u0442\u0430\u043B\u0435\u0439 \xB7 ${group.sheetsCount} \u043B\u0438\u0441\u0442\u043E\u0432</strong>
      </div>
      <div class="nesting-sheet-grid"></div>
    `;
  }
  function renderNestingSheetHtml(sheetModel, svgMarkup) {
    return `
        <div class="nesting-sheet-head">
          <div><strong>${escapeHtml(sheetModel.title)}</strong><span>${escapeHtml(sheetModel.size)}</span></div>
          <div>
            <span>${escapeHtml(sheetModel.stats)}</span>
            <button class="button button-light" data-sheet-labels type="button">\u042D\u0442\u0438\u043A\u0435\u0442\u043A\u0438 \u0434\u0435\u0442\u0430\u043B\u0435\u0439</button>
            <button class="button button-light" data-sheet-dxf type="button" title="\u0412\u0441\u0435 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0438 \u043B\u0438\u0441\u0442\u0430 \u043F\u043E \u0441\u043B\u043E\u044F\u043C, 1:1 \u0432 \u043C\u043C. \u0411\u0435\u0437 \u043A\u043E\u043C\u043F\u0435\u043D\u0441\u0430\u0446\u0438\u0438 \u0444\u0440\u0435\u0437\u044B">DXF \u0434\u043B\u044F Aspire</button>
            <button class="button button-light" data-sheet-svg type="button">SVG</button>
          </div>
        </div>
        <div class="nesting-svg-wrap" role="button" tabindex="0" title="\u0423\u0432\u0435\u043B\u0438\u0447\u0438\u0442\u044C \u043B\u0438\u0441\u0442">${svgMarkup}</div>
      `;
  }
  function renderNestingFeature({
    summaryHost,
    layoutsHost,
    downloadButton,
    downloadNoLinesButton,
    downloadSheetPartsButton,
    model,
    modules,
    renderSvg,
    onDownloadLabels,
    onDownloadSvg,
    onDownloadDxf,
    onOpenPreview,
    documentRef = layoutsHost?.ownerDocument
  }) {
    if (!layoutsHost) return;
    layoutsHost.innerHTML = "";
    if (downloadButton) downloadButton.disabled = model.empty;
    if (downloadNoLinesButton) downloadNoLinesButton.disabled = model.empty;
    if (downloadSheetPartsButton) downloadSheetPartsButton.disabled = model.empty;
    if (summaryHost) summaryHost.innerHTML = renderNestingSummaryHtml(model);
    if (model.warnings.length) {
      const warning = documentRef.createElement("div");
      warning.className = "nesting-warnings";
      warning.innerHTML = `<strong>\u041D\u0435 \u0440\u0430\u0437\u043C\u0435\u0449\u0435\u043D\u043E:</strong>${model.warnings.map((item2) => `<span>${escapeHtml(item2)}</span>`).join("")}`;
      layoutsHost.appendChild(warning);
    }
    model.groups.forEach((groupModel2) => {
      const section = documentRef.createElement("section");
      section.className = "nesting-depth-group";
      section.innerHTML = renderNestingGroupHeaderHtml(groupModel2);
      const grid = section.querySelector(".nesting-sheet-grid");
      groupModel2.sheets.forEach((sheetModel) => {
        const card = documentRef.createElement("article");
        card.className = "nesting-sheet-card";
        const svgMarkup = renderSvg(sheetModel.sheet, { showLabels: true, xmlDeclaration: false, modules });
        card.innerHTML = renderNestingSheetHtml(sheetModel, svgMarkup);
        card.querySelector("[data-sheet-labels]")?.addEventListener("click", () => onDownloadLabels?.(sheetModel.sheet));
        card.querySelector("[data-sheet-dxf]")?.addEventListener("click", () => onDownloadDxf?.(sheetModel.sheet));
        card.querySelector("[data-sheet-svg]")?.addEventListener("click", () => onDownloadSvg?.(sheetModel.sheet));
        const preview = card.querySelector(".nesting-svg-wrap");
        const openPreview = () => onOpenPreview?.(sheetModel.previewTitle, svgMarkup);
        preview?.addEventListener("click", openPreview);
        preview?.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openPreview();
          }
        });
        grid?.appendChild(card);
      });
      layoutsHost.appendChild(section);
    });
  }

  // src/ui/view-models/details-table.js
  var normalizeGroup2 = (value) => [DETAIL_GROUP_VERTICAL, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER].includes(value) ? value : DETAIL_GROUP_OTHER;
  var isBackPanel = (item2) => item2?.source === "generated" && item2?.partName === "\u0417\u0430\u0434\u043D\u044F\u044F \u0441\u0442\u0435\u043D\u043A\u0430";
  var filterKey = (item2) => item2?.source === "custom" ? "custom" : item2?.partGroup === DETAIL_GROUP_DRAWER ? "drawer" : item2?.partGroup === DETAIL_GROUP_VERTICAL ? "vertical" : "horizontal";
  function buildDetailsTableViewModel(items = [], options = {}) {
    const excluded = new Set((options.excludedDetailIds || []).map(String));
    const enabled = { vertical: true, horizontal: true, drawer: true, custom: true, ...options.detailGroupEnabled || {} };
    const overrides = options.detailOverrides || {};
    const usableLength = Math.max(0, Number(options.usableLength_mm) || 0);
    const toRow = (item2) => {
      const backPanel = isBackPanel(item2);
      const group = normalizeGroup2(item2.partGroup);
      const groupEnabled2 = backPanel || enabled[filterKey(item2)] !== false;
      const cutLength = [DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER].includes(group) ? item2.width_mm : item2.height_mm;
      const overridden = item2.source === "generated" && Boolean(overrides[item2.id]);
      return {
        id: String(item2.id),
        moduleId: String(item2.moduleId),
        partName: String(item2.partName),
        width_mm: item2.width_mm,
        height_mm: item2.height_mm,
        qty: item2.qty,
        group,
        groupLabel: DETAIL_GROUP_LABELS[group] || DETAIL_GROUP_LABELS[DETAIL_GROUP_OTHER],
        groupClass: `part-${group}`,
        groupEnabled: groupEnabled2,
        checked: !excluded.has(String(item2.id)),
        included: !excluded.has(String(item2.id)) && groupEnabled2,
        source: item2.source,
        overridden,
        backPanel,
        validation: !backPanel && cutLength > usableLength ? `\u0420\u0430\u0437\u043C\u0435\u0440 \u0440\u0435\u0437\u0430 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 ${usableLength} \u043C\u043C` : ""
      };
    };
    const rows = items.map(toRow);
    const regularRows = rows.filter((row) => !row.backPanel);
    const backPanelRows = rows.filter((row) => row.backPanel);
    return {
      empty: regularRows.length === 0,
      regularRows,
      backPanelRows,
      backPanelsQty: backPanelRows.reduce((sum, row) => sum + row.qty, 0)
    };
  }

  // src/ui/features/details-table.js
  function renderDetailEditorsHtml(row) {
    return `
      <div class="detail-size-editor">
        <input data-detail-id="${escapeHtml(row.id)}" data-detail-field="width_mm" data-dimension-input type="number" min="0.1" step="0.1" value="${row.width_mm}" aria-label="\u0428\u0438\u0440\u0438\u043D\u0430 \u0434\u0435\u0442\u0430\u043B\u0438 ${escapeHtml(row.partName)}" />
        <span>\xD7</span>
        <input data-detail-id="${escapeHtml(row.id)}" data-detail-field="height_mm" data-dimension-input type="number" min="0.1" step="0.1" value="${row.height_mm}" aria-label="\u0412\u044B\u0441\u043E\u0442\u0430 \u0434\u0435\u0442\u0430\u043B\u0438 ${escapeHtml(row.partName)}" />
      </div>
      ${row.validation ? `<div class="field-error detail-validation">${escapeHtml(row.validation)}</div>` : ""}
    `;
  }
  function renderDetailRowHtml(row) {
    const action = row.source === "custom" ? `<button class="table-action-button" data-remove-custom-detail="${escapeHtml(row.id)}" type="button">\u0423\u0434\u0430\u043B\u0438\u0442\u044C</button>` : row.overridden ? `<button class="table-action-button detail-reset-button" data-reset-detail="${escapeHtml(row.id)}" type="button">\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C</button>` : "";
    return `
      <td data-label="\u0420\u0430\u0441\u0447\u0435\u0442"><label class="detail-include"><input data-detail-toggle="${escapeHtml(row.id)}" type="checkbox" ${row.checked ? "checked" : ""} ${row.groupEnabled ? "" : "disabled"} /><span>\u0420\u0430\u0441\u0447\u0435\u0442</span></label></td>
      <td data-label="\u041C\u043E\u0434\u0443\u043B\u044C">${escapeHtml(row.moduleId)}</td>
      <td data-label="\u0414\u0435\u0442\u0430\u043B\u044C"><div class="detail-name-cell"><span>${escapeHtml(row.partName)}</span><span class="detail-group-badge ${row.groupClass}">${escapeHtml(row.groupLabel)}</span>${row.overridden ? `<span class="detail-override-badge">\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u043E \u0432\u0440\u0443\u0447\u043D\u0443\u044E</span>` : ""}</div></td>
      <td data-label="\u0420\u0430\u0437\u043C\u0435\u0440">${renderDetailEditorsHtml(row)}</td>
      <td data-label="\u041A\u043E\u043B-\u0432\u043E"><div class="stepper stepper-compact"><button class="stepper-button" data-detail-step="-1" type="button" aria-label="\u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u044C \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E">\u2212</button><input data-detail-id="${escapeHtml(row.id)}" data-detail-field="qty" type="number" min="1" step="1" value="${row.qty}" aria-label="\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0434\u0435\u0442\u0430\u043B\u0435\u0439 ${escapeHtml(row.partName)}" /><button class="stepper-button" data-detail-step="1" type="button" aria-label="\u0423\u0432\u0435\u043B\u0438\u0447\u0438\u0442\u044C \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E">+</button></div></td>
      <td data-label="\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u044F">${action}</td>
    `;
  }
  function renderBackPanelsHtml(model) {
    if (!model.backPanelRows.length) return "";
    return `<details><summary>\u0417\u0430\u0434\u043D\u0438\u0435 \u0441\u0442\u0435\u043D\u043A\u0438 \xB7 ${model.backPanelsQty} \u0448\u0442.</summary><div class="back-panel-list">${model.backPanelRows.map((row) => `
    <div class="back-panel-row"><strong>${escapeHtml(row.moduleId)}</strong><div class="detail-name-cell"><span>${escapeHtml(row.partName)}</span>${row.overridden ? `<span class="detail-override-badge">\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u043E \u0432\u0440\u0443\u0447\u043D\u0443\u044E</span>` : ""}</div><div>${renderDetailEditorsHtml(row)}</div><div class="stepper stepper-compact"><button class="stepper-button" data-detail-step="-1" type="button" aria-label="\u0423\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u044C \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E">\u2212</button><input data-detail-id="${escapeHtml(row.id)}" data-detail-field="qty" type="number" min="1" step="1" value="${row.qty}" aria-label="\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0437\u0430\u0434\u043D\u0438\u0445 \u0441\u0442\u0435\u043D\u043E\u043A" /><button class="stepper-button" data-detail-step="1" type="button" aria-label="\u0423\u0432\u0435\u043B\u0438\u0447\u0438\u0442\u044C \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E">+</button></div>${row.overridden ? `<button class="table-action-button detail-reset-button" data-reset-detail="${escapeHtml(row.id)}" type="button">\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u044F</button>` : ""}</div>
  `).join("")}</div></details>`;
  }
  function renderDetailsTable({ bodyHost, backPanelsHost, model, onToggle, onRemove, onCommit, onStep, onReset, bindTap: bindTap2 }) {
    if (!bodyHost || !backPanelsHost) return;
    bodyHost.innerHTML = "";
    backPanelsHost.innerHTML = renderBackPanelsHtml(model);
    if (model.empty) bodyHost.innerHTML = `<tr><td colspan="6">\u041D\u0435\u0442 \u0434\u0430\u043D\u043D\u044B\u0445 \u0434\u043B\u044F \u0434\u0435\u0442\u0430\u043B\u0438\u0440\u043E\u0432\u043A\u0438.</td></tr>`;
    model.regularRows.forEach((rowModel) => {
      const row = bodyHost.ownerDocument.createElement("tr");
      row.className = rowModel.included ? "" : "detail-row-excluded";
      row.innerHTML = renderDetailRowHtml(rowModel);
      bodyHost.appendChild(row);
    });
    bodyHost.querySelectorAll("[data-detail-toggle]").forEach((input2) => input2.addEventListener("change", (event) => onToggle?.(event.currentTarget.dataset.detailToggle, event.currentTarget.checked)));
    bodyHost.querySelectorAll("[data-remove-custom-detail]").forEach((button2) => button2.addEventListener("click", (event) => onRemove?.(event.currentTarget.dataset.removeCustomDetail)));
    const roots = [bodyHost, backPanelsHost];
    roots.flatMap((root) => Array.from(root.querySelectorAll("[data-detail-field]"))).forEach((input2) => {
      const commit = (event) => onCommit?.(event.currentTarget.dataset.detailId, event.currentTarget.dataset.detailField, event.currentTarget.value);
      input2.addEventListener("change", commit);
      input2.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit(event);
        }
      });
    });
    roots.flatMap((root) => Array.from(root.querySelectorAll("[data-detail-step]"))).forEach((button2) => bindTap2(button2, () => {
      const input2 = button2.parentElement?.querySelector("[data-detail-field='qty']");
      if (input2) onStep?.(input2.dataset.detailId, input2.value, button2.dataset.detailStep);
    }));
    roots.flatMap((root) => Array.from(root.querySelectorAll("[data-reset-detail]"))).forEach((button2) => button2.addEventListener("click", () => onReset?.(button2.dataset.resetDetail)));
  }

  // src/ui/features/strip-maps.js
  var normalizeGroup3 = (value) => [DETAIL_GROUP_VERTICAL, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER].includes(value) ? value : DETAIL_GROUP_OTHER;
  var SHELF_PART_NAME = "\u041F\u043E\u043B\u043A\u0430";
  var cutChipGroup = (cut) => cut?.partName === SHELF_PART_NAME ? "shelf" : normalizeGroup3(cut?.partGroup);
  var stripFilterKey = (cut) => {
    if (String(cut?.detailId || "").startsWith("custom:")) return "custom";
    if (cut?.partName === SHELF_PART_NAME) return "shelves";
    if (String(cut?.partName || "").toLowerCase().includes("\u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434")) return "partitions";
    if (cutChipGroup(cut) === "drawer") return String(cut?.partName || "").startsWith("\u0414\u043D\u043E \u044F\u0449\u0438\u043A\u0430") ? "drawerBottoms" : "drawerRears";
    return cutChipGroup(cut) === "vertical" ? "vertical" : "horizontal";
  };
  var normalizeStripFilters = (filters = {}) => ({
    vertical: filters.vertical !== false,
    horizontal: filters.horizontal !== false,
    custom: filters.custom !== false,
    shelves: filters.shelves !== false,
    partitions: filters.partitions !== false,
    drawerBottoms: filters.drawerBottoms !== false,
    drawerRears: filters.drawerRears !== false
  });
  var checklistKey = (group) => `strip:${group.signature}`;
  var cutKey = (group, index) => `cut:${group.signature}:${index}`;
  var cloneChecklist = (value = {}) => ({ strips: { ...value.strips || {} }, cuts: { ...value.cuts || {} } });
  function groupStripLayouts(layouts = []) {
    const groups2 = [];
    layouts.forEach((layout2) => {
      const canonicalCuts = layout2.cuts.map((cut) => ({ cutLength_mm: cut.cutLength_mm, group: cutChipGroup(cut) })).sort((left, right) => left.cutLength_mm - right.cutLength_mm || left.group.localeCompare(right.group));
      const signature2 = JSON.stringify({
        material: layout2.material,
        stripWidth_mm: layout2.stripWidth_mm,
        usableLength_mm: layout2.usableLength_mm,
        cuts: canonicalCuts,
        leftover_mm: layout2.leftover_mm
      });
      const existing = groups2.find((group) => group.signature === signature2);
      if (existing) {
        existing.count += 1;
        existing.endStripNo = layout2.stripNo;
      } else groups2.push({ signature: signature2, count: 1, startStripNo: layout2.stripNo, endStripNo: layout2.stripNo, layout: layout2 });
    });
    return groups2;
  }
  function groupLayoutsByStripWidth(layouts = []) {
    const map = /* @__PURE__ */ new Map();
    layouts.forEach((layout2) => {
      const key = `${layout2.material}|${layout2.stripWidth_mm}|${layout2.usableLength_mm}`;
      if (!map.has(key)) map.set(key, { key, material: layout2.material, stripWidth_mm: layout2.stripWidth_mm, usableLength_mm: layout2.usableLength_mm, layouts: [] });
      map.get(key).layouts.push(layout2);
    });
    return Array.from(map.values()).sort((left, right) => left.material === right.material ? right.stripWidth_mm - left.stripWidth_mm : left.material.localeCompare(right.material, "ru"));
  }
  function isCutInactive(checklist, group, index) {
    return Boolean(checklist?.cuts?.[cutKey(group, index)]);
  }
  function areAllCutsInactive(checklist, group) {
    return group.layout.cuts.length > 0 && group.layout.cuts.every((_, index) => isCutInactive(checklist, group, index));
  }
  function isStripInactive(checklist, group) {
    return Boolean(checklist?.strips?.[checklistKey(group)]) || areAllCutsInactive(checklist, group);
  }
  function setStripInactive(checklist, group, inactive) {
    const next = cloneChecklist(checklist);
    const key = checklistKey(group);
    if (inactive) next.strips[key] = true;
    else {
      delete next.strips[key];
      group.layout.cuts.forEach((_, index) => delete next.cuts[cutKey(group, index)]);
    }
    return next;
  }
  function toggleCutInactive(checklist, group, index) {
    const next = cloneChecklist(checklist);
    delete next.strips[checklistKey(group)];
    const key = cutKey(group, index);
    if (next.cuts[key]) delete next.cuts[key];
    else next.cuts[key] = true;
    if (areAllCutsInactive(next, group)) next.strips[checklistKey(group)] = true;
    return next;
  }
  var sectionTitle = (section) => `${section.stripWidth_mm} \u043C\u043C \xB7 ${displayMaterial(section.material)}`;
  var mapTitle = (group, showWidth = true) => {
    const stripLabel = group.count > 1 ? `${group.startStripNo}\u2013${group.endStripNo}` : `${group.startStripNo}`;
    return `${stripLabel}. ${showWidth ? `${group.layout.stripWidth_mm} \u043C\u043C \xB7 ` : ""}\u0437\u0430\u0433\u043E\u0442\u043E\u0432\u043A\u0430 ${group.layout.usableLength_mm} \xB7 \u0434\u0435\u0442\u0430\u043B\u0438 ${group.layout.cuts.length} \u0448\u0442.`;
  };
  var groupModel = (group, checklist = null, filters = null) => ({
    group,
    title: mapTitle(group, false),
    count: group.count,
    inactive: checklist ? isStripInactive(checklist, group) : false,
    cuts: group.layout.cuts.map((cut, index) => ({
      index,
      length: cut.cutLength_mm,
      group: cutChipGroup(cut),
      title: `${cut.moduleId} \xB7 ${cut.partName}`,
      inactive: checklist ? isCutInactive(checklist, group, index) : false,
      visible: !filters || filters[stripFilterKey(cut)] !== false
    })).filter((cut) => cut.visible),
    leftover_mm: group.layout.leftover_mm
  });
  function buildStripMapsViewModel(layouts = [], rawFilters = null) {
    const filters = rawFilters ? normalizeStripFilters(rawFilters) : null;
    return {
      empty: layouts.length === 0,
      sections: groupLayoutsByStripWidth(layouts).map((section) => ({
        title: sectionTitle(section),
        stripsCount: section.layouts.length,
        groups: groupStripLayouts(section.layouts).map((group) => groupModel(group, null, filters)).filter((group) => group.cuts.length)
      }))
    };
  }
  function buildCutPageViewModel(layouts = [], checklist = {}, activeKey = "", rawFilters = null) {
    const filters = rawFilters ? normalizeStripFilters(rawFilters) : null;
    const sections = groupLayoutsByStripWidth(layouts);
    const hasVisibleCuts = (section) => section.layouts.some((layout2) => !filters || layout2.cuts.some((cut) => filters[stripFilterKey(cut)] !== false));
    const resolvedKey = sections.some((section) => section.key === activeKey && hasVisibleCuts(section)) ? activeKey : (sections.find((section) => hasVisibleCuts(section) && groupStripLayouts(section.layouts).some((group) => !isStripInactive(checklist, group))) || sections.find(hasVisibleCuts) || sections[0])?.key || "";
    const tabs = sections.map((section) => {
      const groups2 = groupStripLayouts(section.layouts);
      const visibleGroups = groups2.filter((group) => !filters || group.layout.cuts.some((cut) => filters[stripFilterKey(cut)] !== false));
      const activeCount = visibleGroups.reduce((sum, group) => sum + (isStripInactive(checklist, group) ? 0 : group.count), 0);
      const totalCount = visibleGroups.reduce((sum, group) => sum + group.count, 0);
      return { key: section.key, label: `${section.stripWidth_mm} \u043C\u043C`, activeCount, totalCount, active: section.key === resolvedKey, done: activeCount === 0 };
    });
    const activeSection = sections.find((section) => section.key === resolvedKey);
    return {
      empty: layouts.length === 0,
      activeKey: resolvedKey,
      tabs,
      section: activeSection ? {
        title: sectionTitle(activeSection),
        stripsCount: activeSection.layouts.length,
        groups: groupStripLayouts(activeSection.layouts).sort((left, right) => Number(isStripInactive(checklist, left)) - Number(isStripInactive(checklist, right)) || left.startStripNo - right.startStripNo).map((group) => groupModel(group, checklist, filters)).filter((group) => group.cuts.length)
      } : null
    };
  }
  var renderStripLegendHtml = () => `<div class="strip-legend"><span><i class="legend-swatch part-vertical"></i>\u0412\u0435\u0440\u0442\u0438\u043A\u0430\u043B\u044C</span><span><i class="legend-swatch part-horizontal"></i>\u0413\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430\u043B\u044C</span><span><i class="legend-swatch part-shelf"></i>\u041F\u043E\u043B\u043A\u0438</span><span><i class="legend-swatch part-drawer"></i>\u042F\u0449\u0438\u043A\u0438</span><span><i class="legend-swatch part-rest"></i>\u041E\u0441\u0442\u0430\u0442\u043E\u043A</span></div>`;
  function renderStripMapRowHtml(model) {
    const cuts = model.cuts.map((cut) => `<span class="chip chip-${cut.group}" title="${escapeHtml(cut.title)}">${cut.length}</span>`).join(`<span class="chip-separator">|</span>`);
    return `<div class="strip-map-header">${escapeHtml(model.title)}</div><div class="chips">${cuts}<span class="chip-separator">|</span><span class="chip chip-rest">${model.leftover_mm}</span>${model.count > 1 ? `<span class="chip-copy">\xD7${model.count}</span>` : ""}</div>`;
  }
  function renderStripMapsFeature({ host, model }) {
    if (!host) return;
    host.innerHTML = model.empty ? `<div class="empty">\u041A\u0430\u0440\u0442\u044B \u043F\u043E\u043B\u043E\u0441 \u043F\u043E\u044F\u0432\u044F\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u0440\u0430\u0441\u0447\u0435\u0442\u0430.</div>` : renderStripLegendHtml();
    model.sections.forEach((sectionModel) => {
      const section = host.ownerDocument.createElement("section");
      section.className = "strip-width-section";
      section.innerHTML = `<div class="strip-width-head"><h3>${escapeHtml(sectionModel.title)}</h3><span>${sectionModel.stripsCount} \u043F\u043E\u043B\u043E\u0441</span></div>`;
      sectionModel.groups.forEach((group) => {
        const row = host.ownerDocument.createElement("div");
        row.className = "strip-map-row";
        row.innerHTML = renderStripMapRowHtml(group);
        section.appendChild(row);
      });
      host.appendChild(section);
    });
  }
  function renderCutGroupHtml(model) {
    const cuts = model.cuts.map((cut) => `<button class="chip chip-${cut.group} cut-chip${cut.inactive ? " is-inactive" : ""}" data-cut-index="${cut.index}" title="${escapeHtml(cut.title)}" type="button">${cut.length}</button>`).join(`<span class="chip-separator">|</span>`);
    const copy = model.count > 1 ? `<div class="cut-copy-count">\xD7${model.count}</div>` : `<div class="cut-copy-count cut-copy-count-empty" aria-hidden="true"></div>`;
    return `<label class="cut-strip-check"><input type="checkbox" aria-label="\u041F\u043E\u043B\u043E\u0441\u0430 \u0433\u043E\u0442\u043E\u0432\u0430" ${model.inactive ? "checked" : ""} /><span></span></label>${copy}<div class="cut-strip-main"><div class="chips">${cuts}<span class="chip-separator">|</span><span class="chip chip-rest">${model.leftover_mm}</span></div></div>`;
  }
  function nextStripInactive(cuts, inactiveIndices) {
    return cuts.length > 0 && cuts.every((cut) => inactiveIndices.has(cut.index));
  }
  var CUT_COMMIT_DELAY_MS = 420;
  function commitCutChange(row, willReorder, apply) {
    const view = row.ownerDocument?.defaultView;
    const schedule = typeof view?.setTimeout === "function" ? view.setTimeout.bind(view) : null;
    const reduceMotion = view?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
    if (!willReorder || !schedule || reduceMotion) {
      apply();
      return;
    }
    row.classList.add("is-pending");
    schedule(apply, CUT_COMMIT_DELAY_MS);
  }
  function renderCutPageFeature({ host, model, onSelectSection, onSetStrip, onToggleCut }) {
    if (!host) return;
    host.innerHTML = model.empty ? `<div class="empty">\u0420\u0430\u0441\u043F\u0438\u043B \u043F\u043E\u044F\u0432\u0438\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u0440\u0430\u0441\u0447\u0435\u0442\u0430 \u0434\u0435\u0442\u0430\u043B\u0435\u0439.</div>` : renderStripLegendHtml();
    if (model.empty) return;
    const tabs = host.ownerDocument.createElement("div");
    tabs.className = "cut-width-tabs";
    tabs.setAttribute("role", "tablist");
    model.tabs.forEach((tab) => {
      const button2 = host.ownerDocument.createElement("button");
      button2.className = `cut-width-tab${tab.active ? " is-active" : ""}${tab.done ? " is-done" : ""}`;
      button2.type = "button";
      button2.setAttribute("role", "tab");
      button2.setAttribute("aria-selected", tab.active ? "true" : "false");
      button2.innerHTML = `<span>${escapeHtml(tab.label)}</span><small>${tab.activeCount}/${tab.totalCount}</small>`;
      button2.addEventListener("click", () => onSelectSection?.(tab.key));
      tabs.appendChild(button2);
    });
    host.appendChild(tabs);
    if (!model.section) return;
    const section = host.ownerDocument.createElement("section");
    section.className = "strip-width-section cut-width-section";
    section.innerHTML = `<div class="strip-width-head"><h2>${escapeHtml(model.section.title)}</h2><span>${model.section.stripsCount} \u043F\u043E\u043B\u043E\u0441</span></div>`;
    model.section.groups.forEach((groupModel2) => {
      const row = host.ownerDocument.createElement("section");
      row.className = `strip-map-row cut-strip-row${groupModel2.inactive ? " is-strip-inactive" : ""}`;
      row.innerHTML = renderCutGroupHtml(groupModel2);
      const inactiveCuts = new Set(groupModel2.cuts.filter((cut) => cut.inactive).map((cut) => cut.index));
      let rowInactive = groupModel2.inactive;
      const allCutsInactive = () => nextStripInactive(groupModel2.cuts, inactiveCuts);
      row.querySelector(".cut-strip-check input")?.addEventListener("change", (event) => {
        const inactive = event.currentTarget.checked;
        row.classList.toggle("is-strip-inactive", inactive);
        commitCutChange(row, inactive !== rowInactive, () => onSetStrip?.(groupModel2.group, inactive));
        rowInactive = inactive;
      });
      row.querySelectorAll("[data-cut-index]").forEach((button2) => button2.addEventListener("click", (event) => {
        const index = Number(event.currentTarget.dataset.cutIndex);
        if (inactiveCuts.has(index)) inactiveCuts.delete(index);
        else inactiveCuts.add(index);
        event.currentTarget.classList.toggle("is-inactive", inactiveCuts.has(index));
        const inactive = allCutsInactive();
        row.classList.toggle("is-strip-inactive", inactive);
        commitCutChange(row, inactive !== rowInactive, () => onToggleCut?.(groupModel2.group, index));
        rowInactive = inactive;
      }));
      section.appendChild(row);
    });
    host.appendChild(section);
  }

  // src/ui/features/preview-lightbox.js
  function renderPreviewLightboxHtml() {
    return `
      <div class="preview-lightbox-panel" role="dialog" aria-modal="true" aria-labelledby="preview-lightbox-title">
        <div class="preview-lightbox-head">
          <div id="preview-lightbox-title" class="preview-lightbox-title">\u0423\u0432\u0435\u043B\u0438\u0447\u0435\u043D\u043D\u043E\u0435 \u043F\u0440\u0435\u0432\u044C\u044E</div>
          <button type="button" class="button button-light preview-lightbox-print" hidden>\u041F\u0435\u0447\u0430\u0442\u044C</button>
          <button type="button" class="button button-light preview-lightbox-close">\u0417\u0430\u043A\u0440\u044B\u0442\u044C</button>
        </div>
        <div class="preview-lightbox-body"></div>
      </div>
    `;
  }
  function createPreviewLightbox({ documentRef, beforePrint }) {
    let lightbox = documentRef.querySelector("#preview-lightbox");
    if (!lightbox) {
      lightbox = documentRef.createElement("div");
      lightbox.id = "preview-lightbox";
      lightbox.className = "preview-lightbox";
      lightbox.hidden = true;
      lightbox.innerHTML = renderPreviewLightboxHtml();
      const close = () => {
        lightbox.hidden = true;
      };
      lightbox.addEventListener("click", (event) => {
        if (event.target === lightbox) close();
      });
      lightbox.querySelector(".preview-lightbox-print")?.addEventListener("click", () => {
        if (beforePrint?.() !== false) documentRef.defaultView.print();
      });
      lightbox.querySelector(".preview-lightbox-close")?.addEventListener("click", close);
      documentRef.addEventListener("keydown", (event) => {
        if (event.key === "Escape") close();
      });
      documentRef.body.appendChild(lightbox);
    }
    return {
      element: lightbox,
      open(title, markup, { printable = false } = {}) {
        lightbox.querySelector(".preview-lightbox-print").hidden = !printable;
        const titleNode = lightbox.querySelector("#preview-lightbox-title");
        const bodyNode = lightbox.querySelector(".preview-lightbox-body");
        if (titleNode) titleNode.textContent = String(title);
        if (bodyNode) bodyNode.innerHTML = String(markup);
        lightbox.hidden = false;
      },
      close() {
        lightbox.hidden = true;
      }
    };
  }

  // src/ui/features/shelf-workspace.js
  function buildShelfWorkspaceViewModel({ modules = [], activeModuleId = "", thumbnail, getTypeLabel = (type) => String(type || "") } = {}) {
    const active = modules.find((module) => String(module.id) === String(activeModuleId)) || modules[0] || null;
    return {
      empty: modules.length === 0,
      activeModuleId: active?.id || "",
      modules: modules.map((module) => ({
        ...thumbnail ? { preview: thumbnail(module) } : {},
        id: String(module.id),
        typeLabel: getTypeLabel(module.type),
        dimensions: `${module.width_mm} \xD7 ${module.height_mm} \xD7 ${module.depth_mm} \u043C\u043C`,
        shelvesCount: Math.max(0, Number(module.shelves_count) || 0) + countSectionShelves(module),
        guidesCount: Array.isArray(module.shelfGuides) ? module.shelfGuides.length : 0,
        active: module === active
      })),
      activeModule: active ? {
        id: String(active.id),
        typeLabel: getTypeLabel(active.type),
        dimensions: `${active.width_mm} \xD7 ${active.height_mm} \xD7 ${active.depth_mm} \u043C\u043C`,
        shelvesCount: Math.max(0, Number(active.shelves_count) || 0)
      } : null
    };
  }
  function renderShelfWorkspaceFeature({ moduleListHost, editorHost, model, callbacks = {} }) {
    if (!moduleListHost || !editorHost) return {};
    moduleListHost.innerHTML = model.empty ? `<div class="empty">\u0412 \u043F\u0440\u043E\u0435\u043A\u0442\u0435 \u043F\u043E\u043A\u0430 \u043D\u0435\u0442 \u043C\u043E\u0434\u0443\u043B\u0435\u0439.</div>` : model.modules.map((module2) => `
      <button class="drawer-module-item shelf-module-item${module2.active ? " is-active" : ""}" data-shelf-module-id="${escapeHtml(module2.id)}" type="button">
        <span><strong>${escapeHtml(module2.id)}</strong><small>${escapeHtml(module2.typeLabel)}</small></span>
        <span><b>${module2.shelvesCount}</b><small>\u043F\u043E\u043B\u043E\u043A</small></span>
        ${module2.preview ? `<span class="workspace-module-preview">${module2.preview}</span>` : ""}
        <small class="workspace-module-dimensions">${escapeHtml(module2.dimensions)}<span>\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445: ${module2.guidesCount}</span></small>
      </button>`).join("");
    const module = model.activeModule;
    if (!module) {
      editorHost.innerHTML = `<div class="empty shelf-workspace-empty">\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043C\u043E\u0434\u0443\u043B\u044C, \u0447\u0442\u043E\u0431\u044B \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C \u043F\u043E\u043B\u043A\u0438 \u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435.</div>`;
      return {};
    }
    editorHost.innerHTML = `
    <div class="shelf-workspace-module-head">
      <div><h2>${escapeHtml(module.id)} \xB7 ${escapeHtml(module.typeLabel)}</h2><p>${escapeHtml(module.dimensions)}</p></div>
      <label class="field shelf-workspace-count"><span>\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u043E\u043A</span><div class="stepper"><button class="stepper-button" data-shelf-count-step="-1" type="button">\u2212</button><input data-shelf-count type="number" min="0" step="1" value="${module.shelvesCount}" /><button class="stepper-button" data-shelf-count-step="1" type="button">+</button></div></label>
    </div>
    <div class="drawer-workspace-readonly">\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0438\u0437\u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F \u043D\u0430 \u043E\u0441\u043D\u043E\u0432\u043D\u043E\u0439 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435. \u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u043D\u0438\u0436\u0435 \u0441\u0440\u0430\u0437\u0443 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u044E\u0442\u0441\u044F \u0432 \u043F\u0440\u043E\u0435\u043A\u0442\u0435 \u0438 \u0440\u0430\u0441\u0447\u0451\u0442\u0430\u0445.</div>
    <div data-section-shelves-host></div>
    <div data-facade-host></div>
    <div data-shelf-editor-host></div>
    <div data-guide-editor-host></div>`;
    moduleListHost.querySelectorAll("[data-shelf-module-id]").forEach((button2) => button2.addEventListener("click", () => callbacks.onSelectModule?.(button2.dataset.shelfModuleId)));
    editorHost.querySelectorAll("[data-shelf-count-step]").forEach((button2) => button2.addEventListener("click", () => callbacks.onCountStep?.(Number(button2.dataset.shelfCountStep))));
    const countInput = editorHost.querySelector("[data-shelf-count]");
    const commit = () => callbacks.onCountCommit?.(countInput?.value);
    countInput?.addEventListener("change", commit);
    countInput?.addEventListener("blur", commit);
    return {
      sectionHost: editorHost.querySelector("[data-section-shelves-host]"),
      facadeHost: editorHost.querySelector("[data-facade-host]"),
      shelfHost: editorHost.querySelector("[data-shelf-editor-host]"),
      guideHost: editorHost.querySelector("[data-guide-editor-host]")
    };
  }

  // src/ui/controllers/render-controller.js
  function createRenderController({ save, syncProjectFields, renderModules: renderModules2, refreshCalculatedViews: refreshCalculatedViews2 }) {
    return function render() {
      save();
      syncProjectFields();
      renderModules2();
      refreshCalculatedViews2();
    };
  }

  // src/domain/module-batch.js
  function splitRow(line2) {
    if (line2.includes("	")) return line2.split("	").map((cell) => cell.trim());
    if (line2.includes(";")) return line2.split(";").map((cell) => cell.trim());
    return line2.trim().split(/\s*[xх×]\s*|\s+/i);
  }
  function typeKey(value) {
    return Object.keys(MODULE_TYPE_LABELS).find((key) => [key, MODULE_TYPE_LABELS[key].toLowerCase()].includes(value.toLowerCase()));
  }
  function rowCells(line2) {
    const cells = splitRow(line2);
    if (cells.length >= 2 && cells.length < 6 && typeKey(cells.at(-1))) {
      const type = cells.pop();
      cells[5] = type;
    }
    return cells;
  }
  function dimension(value) {
    const text3 = String(value).trim().replace(",", ".");
    return /^\d+(\.\d)?$/.test(text3) ? Number(text3) : NaN;
  }
  function count(value) {
    return /^\d+$/.test(String(value)) ? Number(value) : NaN;
  }
  function parseModuleBatch(text3, defaults, project) {
    const rows = [];
    const used = new Set(project.modules.map((item2) => String(item2.id).toLowerCase()));
    const thickness2 = project.materialThickness_mm;
    const back = backDepthAllowance(project);
    let next = 1;
    let quantity = 0;
    let errorCount = 0;
    for (const [index, line2] of text3.split(/\r\n?|\n/).entries()) {
      if (!line2.trim()) continue;
      const cells = rowCells(line2);
      if (!rows.length && /^(ш|ширина)([ ,]+мм)?$/i.test(cells[0])) continue;
      const [w, h, d, s, q, t] = cells;
      const width = dimension(w);
      const height = dimension(h || defaults.height);
      const depth = dimension(d || defaults.depth);
      const shelves2 = count(s || defaults.shelves);
      const qty = count(q || 1);
      const type = t ? typeKey(t) : MODULE_TYPE_CABINET;
      let error = "";
      if (cells.length > 6) error = "\u041B\u0438\u0448\u043D\u0438\u0435 \u0441\u0442\u043E\u043B\u0431\u0446\u044B. \u041E\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044F \u043D\u0435 \u0431\u043E\u043B\u0435\u0435 \u0448\u0435\u0441\u0442\u0438.";
      else if (!type) error = "\u0422\u0438\u043F \u2014 \u0448\u043A\u0430\u0444, \u043C\u043E\u0439\u043A\u0430, \u0438\u043D\u0434\u0443\u043A\u0446\u0438\u044F \u0438\u043B\u0438 \u0447\u0435\u0431\u0443\u0440\u0430\u0448\u043A\u0430.";
      else if (!(width > thickness2 * 2 && Number.isFinite(width))) error = "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0448\u0438\u0440\u0438\u043D\u0443 \u0441 \u0443\u0447\u0451\u0442\u043E\u043C \u0434\u0432\u0443\u0445 \u0431\u043E\u043A\u043E\u0432\u0438\u043D.";
      else if (!(height > thickness2 * 2 && Number.isFinite(height))) error = "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u0443 \u0441 \u0443\u0447\u0451\u0442\u043E\u043C \u0442\u043E\u043B\u0449\u0438\u043D\u044B \u043C\u0430\u0442\u0435\u0440\u0438\u0430\u043B\u0430.";
      else if (!(depth > back && Number.isFinite(depth))) error = "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0433\u043B\u0443\u0431\u0438\u043D\u0443 \u0441 \u0443\u0447\u0451\u0442\u043E\u043C \u0437\u0430\u0434\u043D\u0435\u0439 \u0441\u0442\u0435\u043D\u043A\u0438.";
      else if (!Number.isSafeInteger(shelves2) || shelves2 < 0 || (shelves2 + 2) * thickness2 >= height) error = "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u043E\u043A \u0438 \u0432\u044B\u0441\u043E\u0442\u0443.";
      else if (!Number.isSafeInteger(qty) || qty < 1) error = "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C \u0446\u0435\u043B\u044B\u043C \u0447\u0438\u0441\u043B\u043E\u043C \u043E\u0442 1.";
      else if (qty * (shelves2 + 6) > 5e3) error = "\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u043C\u043D\u043E\u0433\u043E \u0434\u0435\u0442\u0430\u043B\u0435\u0439 \u0432 \u0441\u0442\u0440\u043E\u043A\u0435. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0438 \u043F\u043E\u043B\u043A\u0438.";
      if (error) {
        rows.push({ line: index + 1, error });
        errorCount++;
        continue;
      }
      while (used.has("m" + next)) next++;
      rows.push({ line: index + 1, module: {
        id: "m" + next++,
        type,
        width_mm: width,
        height_mm: height,
        depth_mm: depth,
        shelves_count: shelves2,
        qty,
        partitions_count: 0
      } });
      quantity += qty;
    }
    return { rows, quantity, errorCount };
  }
  function setBatchRowType(text3, line2, type) {
    const lines = text3.split(/\r\n?|\n/);
    const cells = rowCells(lines[line2 - 1]).slice(0, 5);
    while (cells.length && !cells.at(-1)) cells.pop();
    if (type !== MODULE_TYPE_CABINET) cells.push(MODULE_TYPE_LABELS[type]);
    lines[line2 - 1] = cells.join(cells.includes("") ? ";" : " ");
    return lines.join("\n");
  }

  // src/ui/controllers/module-batch.js
  function bindModuleBatch({ elements: elements2, state: state2, referenceModule, insertModules, sanitizeModule: sanitizeModule2 }) {
    const dialog = elements2.batchDialog;
    if (!dialog) return;
    const form = dialog.querySelector("form");
    const { height, depth, shelves: shelves2, rows } = form.elements;
    const preview = dialog.querySelector("#batch-preview");
    const summary = dialog.querySelector("#batch-summary");
    const submit = dialog.querySelector("#batch-submit");
    function update() {
      const batch = parseModuleBatch(rows.value, {
        height: height.value,
        depth: depth.value,
        shelves: shelves2.value
      }, state2);
      submit.disabled = !batch.quantity || batch.errorCount > 0;
      submit.textContent = submit.disabled ? "\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C" : `\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \xB7 ${batch.quantity} \u0448\u0442.`;
      summary.textContent = batch.errorCount ? `\u0418\u0441\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u0441\u0442\u0440\u043E\u043A\u0438 \u0441 \u043E\u0448\u0438\u0431\u043A\u0430\u043C\u0438 (${batch.errorCount})` : batch.rows.length ? `\u041F\u0440\u0435\u0434\u043F\u0440\u043E\u0441\u043C\u043E\u0442\u0440 \xB7 ${batch.rows.length} \u043F\u043E\u0437. \xB7 ${batch.quantity} \u0448\u0442.` : "";
      summary.classList.toggle("batch-error", batch.errorCount > 0);
      preview.innerHTML = batch.rows.map(({ module, line: line2, error }) => {
        if (error) return `<div class="batch-entry batch-error">\u0421\u0442\u0440\u043E\u043A\u0430 ${line2}. ${error}</div>`;
        const options = Object.entries(MODULE_TYPE_LABELS).map(([key, label]) => `<option value="${key}" ${key === module.type ? "selected" : ""}>${label}</option>`).join("");
        return `<div class="batch-entry">
        <div><strong>${module.id} \xB7 ${module.width_mm} \xD7 ${module.height_mm} \xD7 ${module.depth_mm}</strong>
          <small>\u041F\u043E\u043B\u043E\u043A \u2014 ${module.shelves_count} \xB7 ${module.qty} \u0448\u0442.</small></div>
        <select data-line="${line2}" aria-label="\u0422\u0438\u043F \u043C\u043E\u0434\u0443\u043B\u044F ${module.id}">${options}</select>
      </div>`;
      }).join("");
      return batch;
    }
    function open() {
      const reference = referenceModule();
      height.value = reference.height_mm;
      depth.value = reference.depth_mm;
      shelves2.value = 0;
      rows.value = "";
      dialog.querySelector("details").open = false;
      update();
      dialog.showModal();
      dialog.querySelector(".batch-body").scrollTop = 0;
    }
    elements2.addBatch.addEventListener("click", open);
    elements2.addBatchTop.addEventListener("click", open);
    dialog.querySelectorAll("[data-batch-cancel]").forEach((button2) => button2.addEventListener("click", () => dialog.close()));
    form.addEventListener("input", (event) => {
      if (!preview.contains(event.target)) update();
    });
    preview.addEventListener("change", (event) => {
      const select = event.target;
      rows.value = setBatchRowType(rows.value, Number(select.dataset.line), select.value);
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!dialog.open) return;
      const batch = update();
      if (submit.disabled) return;
      const modules = batch.rows.map(({ module }, index) => sanitizeModule2(module, index));
      dialog.close();
      insertModules(modules);
    });
  }

  // src/ui/controllers/module-creation-controller.js
  function bindModuleCreationController({ elements: elements2, state: state2, helpers, render, nextFrame }) {
    const updateTypeFields = () => {
      const type = helpers.normalizeModuleType(elements2.modalType?.value);
      const interiorEnabled = helpers.moduleSupportsInterior(type);
      const shelvesEnabled = helpers.moduleSupportsShelves?.(type) ?? interiorEnabled;
      elements2.moduleModal?.querySelectorAll("[data-modal-shelves-field]").forEach((field2) => {
        field2.hidden = !shelvesEnabled;
      });
      elements2.moduleModal?.querySelectorAll("[data-modal-interior-field]").forEach((field2) => {
        field2.hidden = !interiorEnabled;
      });
      elements2.moduleModal?.querySelectorAll("[data-modal-cheburashka-field]").forEach((field2) => {
        field2.hidden = type !== helpers.cheburashkaType;
      });
      if (!interiorEnabled) {
        elements2.modalPartitions.value = 0;
      }
      if (!shelvesEnabled) elements2.modalShelves.value = 0;
      if (type === helpers.cheburashkaType && elements2.moduleModalAdvanced) elements2.moduleModalAdvanced.open = true;
    };
    const referenceModule = () => state2.modules.length ? helpers.sanitizeModule(state2.modules[0], 0) : helpers.createDefaultModule(0, null);
    const open = () => {
      const reference = referenceModule();
      elements2.modalId.value = helpers.createNextModuleId(state2.modules);
      elements2.modalType.value = helpers.cabinetType;
      elements2.modalWidth.value = reference.width_mm;
      elements2.modalHeight.value = reference.height_mm;
      elements2.modalDepth.value = reference.depth_mm;
      elements2.modalQty.value = 1;
      elements2.modalShelves.value = 0;
      elements2.modalPartitions.value = reference.partitions_count;
      elements2.modalCheburashkaDirection.value = helpers.cheburashkaRight;
      elements2.modalCheburashkaEar.value = helpers.defaultCheburashkaEarMm;
      updateTypeFields();
      if (elements2.moduleModalAdvanced) elements2.moduleModalAdvanced.open = false;
      elements2.moduleModal.hidden = false;
    };
    const close = () => {
      elements2.moduleModal.hidden = true;
    };
    function insertModules(modules) {
      state2.modules = [...modules, ...state2.modules];
      render();
      nextFrame(() => {
        elements2.modulesList.querySelectorAll(".module-card")[0]?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      });
    }
    bindModuleBatch({ elements: elements2, state: state2, referenceModule, insertModules, sanitizeModule: helpers.sanitizeModule });
    elements2.addModule.addEventListener("click", open);
    elements2.addModuleTop.addEventListener("click", open);
    elements2.addModuleFab?.addEventListener("click", open);
    elements2.moduleModalClose?.addEventListener("click", close);
    elements2.moduleModalCancel?.addEventListener("click", close);
    const chooseCombina = () => {
      if (elements2.modalType?.value !== "combina" || !helpers.openCombina) return false;
      close();
      helpers.openCombina();
      return true;
    };
    elements2.modalType?.addEventListener("change", () => {
      if (!chooseCombina()) updateTypeFields();
    });
    elements2.moduleModalForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      if (chooseCombina()) return;
      const nextModule = helpers.sanitizeModule({
        id: elements2.modalId.value || helpers.createNextModuleId(state2.modules),
        type: elements2.modalType.value,
        width_mm: elements2.modalWidth.value,
        height_mm: elements2.modalHeight.value,
        depth_mm: elements2.modalDepth.value,
        qty: elements2.modalQty.value,
        shelves_count: elements2.modalShelves.value,
        partitions_count: elements2.modalPartitions.value,
        cheburashkaDirection: elements2.modalCheburashkaDirection.value,
        cheburashkaEar_mm: elements2.modalCheburashkaEar.value,
        shelfGaps_mm: [],
        shelfGapLocks: []
      }, 0);
      nextModule.id = elements2.modalId.value || helpers.createNextModuleId(state2.modules);
      close();
      insertModules([nextModule]);
    });
    return { open, close, updateTypeFields };
  }

  // src/ui/controllers/workspace-navigation-controller.js
  function bindWorkspaceNavigationController({ elements: elements2, state: state2, save, refresh, updateVisibility, scrollToTop, scrollToStripMaps, beforeOpenCut, beforePrintBacks }) {
    const open = (page) => {
      state2.activePage = page;
      save();
      refresh();
      scrollToTop();
    };
    const close = () => {
      state2.activePage = "main";
      save();
      updateVisibility();
      (scrollToStripMaps || scrollToTop)();
    };
    const closeDrawers = () => {
      state2.activePage = "main";
      save();
      updateVisibility();
      scrollToTop();
    };
    elements2.drawerWorkspaceToggle?.addEventListener("click", () => open("drawers"));
    elements2.drawerPageBack?.addEventListener("click", closeDrawers);
    elements2.shelfWorkspaceToggle?.addEventListener("click", () => open("shelves"));
    elements2.shelfPageBack?.addEventListener("click", closeDrawers);
    elements2.stripChecklistToggle?.addEventListener("click", () => {
      if (beforeOpenCut?.() === false) return;
      open("cut");
    });
    elements2.cutPageBack?.addEventListener("click", close);
    elements2.backCutToggle?.addEventListener("click", () => open("backs"));
    elements2.backCutBack?.addEventListener("click", close);
    elements2.backCutPrint?.addEventListener("click", () => {
      if (beforePrintBacks?.() !== false) window.print();
    });
    elements2.nestingToggle?.addEventListener("click", () => open("nesting"));
    elements2.nestingPageBack?.addEventListener("click", close);
    return { open, close, closeDrawers };
  }

  // src/ui/features/strip-mixer.js
  function sectionLabel(section) {
    return `${displayMaterial(section.material)} \xB7 ${section.stripWidth_mm} \u043C\u043C`;
  }
  function cutTitle(cut) {
    return `${cut.moduleId || ""} \xB7 ${cut.partName || "\u0414\u0435\u0442\u0430\u043B\u044C"}`.trim();
  }
  function sectionViewModel(section, draft, selectedPieceId, moveMode) {
    const buffer = draft.buffers[section.key] || [];
    return {
      ...section,
      label: sectionLabel(section),
      buffer,
      strips: section.strips.map((strip, stripIndex) => ({
        ...strip,
        number: stripIndex + 1,
        cuts: strip.cuts.map((cut, index) => ({
          ...cut,
          index,
          selected: cut.pieceInstanceId === selectedPieceId,
          title: cutTitle(cut),
          canReceive: moveMode && cut.pieceInstanceId !== selectedPieceId
        }))
      })),
      stripsCount: section.strips.length
    };
  }
  function buildStripMixerViewModel(draft, activeSectionKey = "", selectedPieceId = "", moveMode = false, validation = null) {
    const sections = draft.sections.map((section) => ({ ...section, label: sectionLabel(section) }));
    const resolvedKey = sections.some((section) => section.key === activeSectionKey) ? activeSectionKey : sections[0]?.key || "";
    const activeSection = draft.sections.find((section) => section.key === resolvedKey);
    const bufferedCount = Object.values(draft.buffers).reduce((sum, buffer) => sum + buffer.length, 0);
    const draftPieceById = Object.fromEntries(draft.pieceCatalog.map((piece) => [piece.pieceInstanceId, piece]));
    return {
      sections,
      activeSection: activeSection ? sectionViewModel(activeSection, draft, selectedPieceId, moveMode) : null,
      activeSectionKey: resolvedKey,
      selectedPieceId,
      selectedSource: "strip",
      moveMode,
      bufferedCount,
      draftPieceById,
      settings: draft.settings,
      validation,
      canUndo: false,
      canRedo: false
    };
  }
  function renderStripMixerCut(cut, strip, moveMode) {
    const group = cutChipGroup(cut);
    const button2 = `<button class="chip chip-${group} strip-mixer-piece${cut.selected ? " is-selected" : ""}" data-mixer-piece-id="${escapeHtml(cut.pieceInstanceId)}" data-mixer-strip-id="${escapeHtml(strip.id)}" data-mixer-piece-position="${cut.index}" type="button" title="${escapeHtml(cut.title)}" aria-label="${escapeHtml(cut.title)}, ${cut.cutLength_mm} \u043C\u043C">${cut.cutLength_mm}</button>`;
    if (!moveMode) return button2;
    return `<div class="strip-mixer-piece-slot"><button class="strip-mixer-insert" data-mixer-insert data-mixer-strip-id="${escapeHtml(strip.id)}" data-mixer-position="${cut.index}" type="button" aria-label="\u0412\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u043F\u0435\u0440\u0435\u0434 \u0434\u0435\u0442\u0430\u043B\u044C\u044E ${escapeHtml(cut.partName || "")}">\uFF0B</button>${button2}</div>`;
  }
  function bindStripMixerInsertActions(content, onInsert) {
    const buttons = content?.querySelectorAll?.("[data-mixer-insert]") || [];
    buttons.forEach((button2) => {
      button2.addEventListener?.("click", (event) => {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        onInsert?.(button2.dataset.mixerStripId, Number(button2.dataset.mixerPosition));
      });
    });
  }
  function renderStripMixerFeature({ hosts, model, callbacks = {} }) {
    const { tabs, content, buffer, status, actionbar } = hosts || {};
    if (!tabs || !content || !buffer) return;
    tabs.innerHTML = model.sections.map((section2) => `<button class="strip-mixer-tab${section2.key === model.activeSectionKey ? " is-active" : ""}" data-mixer-section="${escapeHtml(section2.key)}" role="tab" aria-selected="${section2.key === model.activeSectionKey}">${escapeHtml(section2.label)}<small>${section2.stripsCount ?? 0} \u043F\u043E\u043B\u043E\u0441</small></button>`).join("");
    const section = model.activeSection;
    if (!section) {
      content.innerHTML = `<div class="empty">\u041F\u043E\u043B\u043E\u0441\u044B \u0434\u043B\u044F \u043C\u0438\u043A\u0441\u0435\u0440\u0430 \u043F\u043E\u043A\u0430 \u043D\u0435 \u0440\u0430\u0441\u0441\u0447\u0438\u0442\u0430\u043D\u044B.</div>`;
    } else {
      const validationMessage = model.validation?.errors?.length ? `<div class="strip-mixer-validation"><strong>\u0421\u0445\u0435\u043C\u0430 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u0432\u043D\u0438\u043C\u0430\u043D\u0438\u044F</strong><ul>${model.validation.errors.slice(0, 4).map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul></div>` : "";
      const strips = section.strips.map((strip) => `
      <article class="strip-mixer-strip${strip.overflow_mm > 0.01 ? " is-overflow" : ""}" data-mixer-strip-id="${escapeHtml(strip.id)}">
        <div class="strip-mixer-cuts">${strip.cuts.map((cut) => renderStripMixerCut(cut, strip, model.moveMode)).join("") || `<span class="strip-mixer-empty">\u041F\u0443\u0441\u0442\u0430\u044F \u043F\u043E\u043B\u043E\u0441\u0430</span>`}${strip.overflow_mm <= 0.01 ? `<span class="strip-mixer-leftover-inline">\u041E\u0441\u0442\u0430\u0442\u043E\u043A ${strip.leftover_mm} \u043C\u043C</span>` : ""}${model.moveMode ? `<button class="strip-mixer-insert strip-mixer-insert-end" data-mixer-insert data-mixer-strip-id="${escapeHtml(strip.id)}" data-mixer-position="${strip.cuts.length}" type="button" aria-label="\u0412\u0441\u0442\u0430\u0432\u0438\u0442\u044C \u0432 \u043A\u043E\u043D\u0435\u0446 \u043F\u043E\u043B\u043E\u0441\u044B">\uFF0B</button>` : ""}</div>
        ${strip.overflow_mm > 0.01 ? `<div class="strip-mixer-overflow">\u0414\u043B\u0438\u043D\u0430 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 \u043F\u043E\u043B\u043E\u0441\u0443 \u043D\u0430 ${strip.overflow_mm} \u043C\u043C</div>` : ""}
      </article>`).join("");
      content.innerHTML = `${validationMessage}<div class="strip-mixer-section-head"><div><h2>${escapeHtml(section.label)}</h2><p>${section.strips.length} \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0445 \u043F\u043E\u043B\u043E\u0441 \xB7 \u043F\u0440\u043E\u043F\u0438\u043B ${model.settings?.kerf_mm ?? ""} \u043C\u043C</p></div><button class="button button-light" data-mixer-new-strip type="button">\u041D\u043E\u0432\u0430\u044F \u043F\u043E\u043B\u043E\u0441\u0430</button></div><div class="strip-mixer-strips">${strips}</div>`;
    }
    bindStripMixerInsertActions(content, callbacks.onInsert);
    const bufferPieces = (section?.buffer || []).map((id) => model.draftPieceById?.[id]).filter(Boolean);
    buffer.innerHTML = `<div class="strip-mixer-buffer-head"><div><strong>\u0411\u0443\u0444\u0435\u0440</strong><span>${model.bufferedCount} \u0434\u0435\u0442\u0430\u043B\u0435\u0439</span></div><button class="button button-light" data-mixer-toggle-buffer type="button">${buffer.classList.contains("is-open") ? "\u0421\u0432\u0435\u0440\u043D\u0443\u0442\u044C" : "\u041E\u0442\u043A\u0440\u044B\u0442\u044C"}</button></div><div class="strip-mixer-buffer-body">${bufferPieces.length ? bufferPieces.map((piece) => `<button class="chip chip-${cutChipGroup(piece)} strip-mixer-buffer-piece${model.selectedPieceId === piece.pieceInstanceId ? " is-selected" : ""}" data-mixer-buffer-piece="${escapeHtml(piece.pieceInstanceId)}" type="button" title="${escapeHtml(cutTitle(piece))}" aria-label="${escapeHtml(cutTitle(piece))}, ${piece.cutLength_mm} \u043C\u043C">${piece.cutLength_mm}</button>`).join("") : `<span class="strip-mixer-buffer-empty">\u0411\u0443\u0444\u0435\u0440 \u0442\u0435\u043A\u0443\u0449\u0435\u0439 \u0441\u0435\u043A\u0446\u0438\u0438 \u043F\u0443\u0441\u0442.</span>`}</div>`;
    if (status) status.innerHTML = model.selectedPieceId ? `<strong>\u0414\u0435\u0442\u0430\u043B\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u0430.</strong> \u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u0443\u044E \u0434\u0435\u0442\u0430\u043B\u044C \u0434\u043B\u044F \u043E\u0431\u043C\u0435\u043D\u0430 \u043C\u0435\u0441\u0442\u0430\u043C\u0438 \u0438\u043B\u0438 \xAB\uFF0B\xBB \u0434\u043B\u044F \u043F\u0435\u0440\u0435\u043D\u043E\u0441\u0430.` : "\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u043D\u0430 \u0434\u0435\u0442\u0430\u043B\u044C, \u0447\u0442\u043E\u0431\u044B \u0432\u044B\u0431\u0440\u0430\u0442\u044C \u0435\u0451.";
    if (actionbar) {
      actionbar.hidden = !model.selectedPieceId;
      actionbar.innerHTML = model.selectedPieceId ? `<span>\u0414\u0435\u0442\u0430\u043B\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u0430</span>${model.selectedSource === "strip" ? `<button class="button button-light" data-mixer-buffer-action type="button">\u0412 \u0431\u0443\u0444\u0435\u0440</button>` : ""}<button class="button button-light" data-mixer-clear-selection type="button">\u041E\u0442\u043C\u0435\u043D\u0430</button>` : "";
    }
    tabs.onclick = (event) => {
      const button2 = event.target.closest?.("[data-mixer-section]");
      if (button2) callbacks.onSection?.(button2.dataset.mixerSection);
    };
    content.onclick = (event) => {
      const target = event.target?.closest ? event.target : event.target?.parentElement;
      const insert = target?.closest?.("[data-mixer-insert]");
      const piece = target?.closest?.("[data-mixer-piece-id]");
      const newStrip = event.target.closest?.("[data-mixer-new-strip]");
      const deleteStrip = event.target.closest?.("[data-mixer-delete-strip]");
      const openBuffer = event.target.closest?.("[data-mixer-open-buffer]");
      if (insert) callbacks.onInsert?.(insert.dataset.mixerStripId, Number(insert.dataset.mixerPosition));
      else if (piece) callbacks.onPiece?.(piece.dataset.mixerPieceId, piece.dataset.mixerStripId, Number(piece.dataset.mixerPiecePosition));
      else if (newStrip) callbacks.onNewStrip?.();
      else if (deleteStrip) callbacks.onDeleteStrip?.(deleteStrip.dataset.mixerStripId);
      else if (openBuffer) callbacks.onOpenBuffer?.();
    };
    buffer.onclick = (event) => {
      const piece = event.target.closest?.("[data-mixer-buffer-piece]");
      if (piece) callbacks.onBufferPiece?.(piece.dataset.mixerBufferPiece);
      if (event.target.closest?.("[data-mixer-toggle-buffer]")) buffer.classList.toggle("is-open");
    };
    if (actionbar) actionbar.onclick = (event) => {
      if (event.target.closest?.("[data-mixer-buffer-action]")) callbacks.onBuffer?.();
      else if (event.target.closest?.("[data-mixer-clear-selection]")) callbacks.onClearSelection?.();
    };
  }

  // src/ui/controllers/strip-mixer-controller.js
  function snapshot(value) {
    return JSON.stringify(value);
  }
  function createStripMixerController({
    elements: elements2,
    state: state2,
    calculateDetails: calculateDetails2,
    save,
    refresh,
    updateVisibility,
    browserIo: browserIo2,
    scrollToTop,
    scrollToStripMaps
  }) {
    let draft = null;
    let initialSnapshot = "";
    let activeSectionKey = "";
    let selectedPieceId = "";
    let selectedSource = "strip";
    let moveMode = false;
    let undoStack = [];
    let redoStack = [];
    const hosts = {
      tabs: elements2.stripMixerTabs,
      content: elements2.stripMixerContent,
      buffer: elements2.stripMixerBuffer,
      status: elements2.stripMixerStatus,
      actionbar: elements2.stripMixerActionbar
    };
    function currentValidation() {
      return draft ? validateStripMixerDraft(draft) : { valid: true, errors: [], bufferedCount: 0 };
    }
    function isDirty() {
      return Boolean(draft && snapshot(draft) !== initialSnapshot);
    }
    function selectPiece(pieceId2, source = "strip") {
      selectedPieceId = String(pieceId2 || "");
      selectedSource = source;
      moveMode = Boolean(selectedPieceId);
      render();
    }
    function commit(nextDraft) {
      if (!draft || snapshot(nextDraft) === snapshot(draft)) return;
      undoStack.push(cloneStripMixerDraft(draft));
      if (undoStack.length > 50) undoStack.shift();
      redoStack = [];
      draft = nextDraft;
      selectedPieceId = "";
      moveMode = false;
      render();
    }
    function render() {
      if (!draft) return;
      const validation = currentValidation();
      const model = buildStripMixerViewModel(draft, activeSectionKey, selectedPieceId, moveMode, validation);
      model.selectedSource = selectedSource;
      model.canUndo = undoStack.length > 0;
      model.canRedo = redoStack.length > 0;
      renderStripMixerFeature({
        hosts,
        model,
        callbacks: {
          onSection(sectionKey) {
            activeSectionKey = sectionKey;
            selectedPieceId = "";
            moveMode = false;
            render();
          },
          onPiece(pieceId2, stripId, position2) {
            if (!selectedPieceId) {
              selectPiece(pieceId2, "strip");
              return;
            }
            if (selectedPieceId === pieceId2) {
              selectedPieceId = "";
              moveMode = false;
              render();
              return;
            }
            const next = selectedSource === "buffer" ? insertPieceFromBuffer(draft, activeSectionKey, selectedPieceId, stripId, position2) : swapPieces(draft, activeSectionKey, selectedPieceId, pieceId2);
            commit(next);
          },
          onBufferPiece(pieceId2) {
            selectPiece(pieceId2, "buffer");
            moveMode = true;
            render();
          },
          onBuffer() {
            if (selectedSource !== "strip" || !selectedPieceId) return;
            commit(movePieceToBuffer(draft, activeSectionKey, selectedPieceId));
          },
          onClearSelection() {
            selectedPieceId = "";
            moveMode = false;
            render();
          },
          onOpenBuffer() {
            hosts.buffer.classList.add("is-open");
            render();
          },
          onInsert(stripId, position2) {
            if (!selectedPieceId) return;
            const next = selectedSource === "buffer" ? insertPieceFromBuffer(draft, activeSectionKey, selectedPieceId, stripId, position2) : movePiece(draft, activeSectionKey, selectedPieceId, stripId, position2);
            commit(next);
          },
          onNewStrip() {
            commit(createMixerStrip(draft, activeSectionKey));
          },
          onDeleteStrip(stripId) {
            commit(deleteMixerStrip(draft, activeSectionKey, stripId));
          }
        }
      });
      if (elements2.stripMixerUndo) elements2.stripMixerUndo.disabled = !model.canUndo;
      if (elements2.stripMixerRedo) elements2.stripMixerRedo.disabled = !model.canRedo;
      if (elements2.stripMixerSave) {
        elements2.stripMixerSave.disabled = false;
        elements2.stripMixerSave.title = validation.valid ? "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0440\u0443\u0447\u043D\u0443\u044E \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0443" : "\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0443 \u0441 \u043F\u0440\u0435\u0434\u0443\u043F\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u0435\u043C \u043E\u0431 \u043E\u0448\u0438\u0431\u043A\u0430\u0445";
      }
    }
    function open() {
      const details = calculateDetails2();
      const savedManualLayout = details.stripManualLayoutStatus.applicable ? state2.stripManualLayout : null;
      draft = buildStripMixerDraft(details.stripPlanning.layouts, details.stripPieces, state2.strip, savedManualLayout);
      initialSnapshot = snapshot(draft);
      activeSectionKey = draft.sections[0]?.key || "";
      selectedPieceId = "";
      selectedSource = "strip";
      moveMode = false;
      undoStack = [];
      redoStack = [];
      state2.activePage = "mixer";
      updateVisibility();
      render();
      scrollToTop?.();
    }
    function close() {
      if (isDirty() && !browserIo2.confirm("\u0412\u044B\u0439\u0442\u0438 \u0431\u0435\u0437 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u0440\u0443\u0447\u043D\u043E\u0439 \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0438?")) return;
      draft = null;
      state2.activePage = "main";
      updateVisibility();
      scrollToStripMaps?.();
    }
    function saveDraft() {
      if (!draft) return;
      const result = toStripManualLayout(draft);
      if (!result.validation.valid && !browserIo2.confirm(`\u0412 \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0435 \u0435\u0441\u0442\u044C \u043E\u0448\u0438\u0431\u043A\u0438:

${result.validation.errors.slice(0, 5).join("\n")}

\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u0432\u0441\u0451 \u0440\u0430\u0432\u043D\u043E?`)) return;
      state2.stripManualLayout = result.layout;
      state2.cutChecklist = { strips: {}, cuts: {} };
      draft = null;
      state2.activePage = "main";
      save();
      refresh();
      updateVisibility();
      scrollToStripMaps?.();
    }
    function undo() {
      if (!undoStack.length) return;
      redoStack.push(cloneStripMixerDraft(draft));
      draft = undoStack.pop();
      selectedPieceId = "";
      moveMode = false;
      render();
    }
    function redo() {
      if (!redoStack.length) return;
      undoStack.push(cloneStripMixerDraft(draft));
      draft = redoStack.pop();
      selectedPieceId = "";
      moveMode = false;
      render();
    }
    elements2.stripMixerToggle?.addEventListener("click", open);
    elements2.stripMixerBack?.addEventListener("click", close);
    elements2.stripMixerSave?.addEventListener("click", saveDraft);
    elements2.stripMixerUndo?.addEventListener("click", undo);
    elements2.stripMixerRedo?.addEventListener("click", redo);
    return { open, close, save: saveDraft, render };
  }

  // src/ui/controllers/custom-detail-controller.js
  function bindCustomDetailController({ elements: elements2, state: state2, helpers, save, refresh }) {
    elements2.customDetailForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const width = round1(Math.max(0, clampNumber(elements2.customDetailWidth?.value, 0)));
      const height = round1(Math.max(0, clampNumber(elements2.customDetailHeight?.value, 0)));
      const qty = Math.max(1, nonNegativeInteger(elements2.customDetailQty?.value, 1));
      if (width <= 0 || height <= 0) {
        helpers.setInputError(elements2.customDetailWidth, width <= 0 ? "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0448\u0438\u0440\u0438\u043D\u0443" : "");
        helpers.setInputError(elements2.customDetailHeight, height <= 0 ? "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0432\u044B\u0441\u043E\u0442\u0443" : "");
        return;
      }
      const usableLength = Math.max(0, state2.strip.length_mm - state2.strip.trimEdge_mm * 2);
      const cutLength = elements2.customDetailGroup.value === DETAIL_GROUP_HORIZONTAL ? width : height;
      if (cutLength > usableLength) {
        const target = elements2.customDetailGroup.value === DETAIL_GROUP_HORIZONTAL ? elements2.customDetailWidth : elements2.customDetailHeight;
        helpers.setInputError(target, `\u041F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 \u043F\u043E\u043B\u0435\u0437\u043D\u0443\u044E \u0434\u043B\u0438\u043D\u0443 ${usableLength} \u043C\u043C`);
        return;
      }
      helpers.setInputError(elements2.customDetailWidth, "");
      helpers.setInputError(elements2.customDetailHeight, "");
      state2.customDetails = Array.isArray(state2.customDetails) ? state2.customDetails : [];
      state2.customDetails.push(helpers.sanitizeCustomDetail({
        id: helpers.createCustomDetailId(),
        moduleId: "\u0440\u0443\u0447\u043D\u0430\u044F",
        partName: elements2.customDetailName?.value || "\u041E\u0434\u0438\u043D\u043E\u0447\u043D\u0430\u044F \u0434\u0435\u0442\u0430\u043B\u044C",
        partGroup: elements2.customDetailGroup?.value || DETAIL_GROUP_HORIZONTAL,
        width_mm: width,
        height_mm: height,
        qty,
        material: helpers.materialLabel("\u041B\u0414\u0421\u041F", state2.materialThickness_mm)
      }, state2.customDetails.length));
      elements2.customDetailForm.reset();
      if (elements2.customDetailGroup) elements2.customDetailGroup.value = DETAIL_GROUP_HORIZONTAL;
      save();
      refresh();
    });
  }

  // src/ui/controllers/project-fields-controller.js
  function bindCommittedNumber(input2, update) {
    const handler = (event) => update(event.currentTarget.value);
    input2.addEventListener("change", handler);
    input2.addEventListener("blur", handler);
  }
  function syncProjectFieldElements(elements2, state2, helpers) {
    const labelSettings = helpers.sanitizeLabelSettings(state2.labelSettings);
    const appearance = moduleAppearance(state2.moduleAppearance);
    elements2.moduleStyle.value = appearance.style;
    elements2.modulePalette.innerHTML = palettes.map(([key, name2]) => `<option value="${key}">${name2}</option>`).join("");
    elements2.modulePalette.value = appearance.palette;
    if (helpers.moduleThumbnail) {
      elements2.appearancePreview.innerHTML = helpers.moduleThumbnail(state2.modules[0] || { id: "\u041C1", type: "cabinet", width_mm: 600, height_mm: 720, depth_mm: 580, shelves_count: 2 });
    }
    elements2.projectName.value = state2.projectName;
    elements2.companyName.value = labelSettings.companyName;
    elements2.companyDescription.value = labelSettings.companyDescription;
    elements2.materialThickness.value = state2.materialThickness_mm;
    elements2.backPanelThickness.value = state2.backPanelThickness_mm;
    elements2.backPanelInset.value = state2.backPanelInset_mm;
    elements2.backPanelEnabled.checked = state2.backPanelEnabled;
    elements2.drawerSlideSystem.value = helpers.normalizeDrawerSlideSystem(state2.drawerSlideSystem);
    if (elements2.drawerPageSlideSystem) elements2.drawerPageSlideSystem.value = helpers.normalizeDrawerSlideSystem(state2.drawerSlideSystem);
    elements2.stripLength.value = state2.strip.length_mm;
    elements2.stripTrimEdge.value = state2.strip.trimEdge_mm;
    elements2.stripKerf.value = state2.strip.kerf_mm;
    elements2.nestingSheetWidth.value = state2.nesting.sheetWidth_mm;
    elements2.nestingSheetLength.value = state2.nesting.sheetLength_mm;
    elements2.nestingToolDiameter.value = state2.nesting.toolDiameter_mm;
    elements2.nestingGroupSpacing.value = state2.nesting.groupSpacing_mm;
    elements2.nestingMarginTop.value = state2.nesting.marginTop_mm;
    elements2.nestingMarginRight.value = state2.nesting.marginRight_mm;
    elements2.nestingMarginBottom.value = state2.nesting.marginBottom_mm;
    elements2.nestingMarginLeft.value = state2.nesting.marginLeft_mm;
    elements2.nestingLayoutMode.value = state2.nesting.layoutMode;
    const columnsLayout = state2.nesting.layoutMode !== "free";
    elements2.nestingAllowMixedDepths.checked = state2.nesting.allowMixedDepths;
    elements2.nestingAllowMixedDepths.disabled = !columnsLayout;
    elements2.nestingRotateSmallParts.checked = state2.nesting.rotateSmallParts;
    elements2.nestingRotateSmallParts.disabled = columnsLayout && !state2.nesting.allowMixedDepths;
    elements2.nestingGroupingMode.value = state2.nesting.groupingMode;
    elements2.nestingMaxGroupMembers.value = state2.nesting.maxGroupMembers;
    elements2.nestingMaxGroupMembers.disabled = state2.nesting.groupingMode !== "auto";
    elements2.nestingLayerExternal.checked = state2.nesting.exportLayers.externalContours;
    elements2.nestingLayerSeparation.checked = state2.nesting.exportLayers.separationLines;
    elements2.nestingLayerIndividual.checked = state2.nesting.exportLayers.individualContours;
    elements2.nestingLayerDrilling.checked = state2.nesting.exportLayers.drilling;
    elements2.nestingLayerLabels.checked = state2.nesting.exportLayers.labels;
    elements2.nestingLayerSheet.checked = state2.nesting.exportLayers.sheetBoundary;
    const nestingFilters = Array.from(elements2.nestingFilters.querySelectorAll("[data-nesting-filter]"));
    nestingFilters.forEach((checkbox) => {
      checkbox.checked = state2.nesting.filters[checkbox.dataset.nestingFilter] !== false;
    });
    const enabledNestingFilters = nestingFilters.filter((checkbox) => checkbox.checked).length;
    elements2.nestingFilterAll.checked = enabledNestingFilters === nestingFilters.length;
    elements2.nestingFilterAll.indeterminate = enabledNestingFilters > 0 && enabledNestingFilters < nestingFilters.length;
    if (elements2.stripLayoutMode) elements2.stripLayoutMode.value = helpers.normalizeStripLayoutMode(state2.strip.layoutMode);
    if (elements2.cutStripLayoutMode) elements2.cutStripLayoutMode.value = helpers.normalizeStripLayoutMode(state2.strip.layoutMode);
    const stripFilterState = state2.strip.filters || {};
    [elements2.stripFilters, elements2.cutStripFilters].filter(Boolean).forEach((container) => {
      const stripFilters = Array.from(container.querySelectorAll("[data-strip-filter]"));
      stripFilters.forEach((checkbox) => {
        checkbox.checked = stripFilterState[checkbox.dataset.stripFilter] !== false;
      });
      const enabledStripFilters = stripFilters.filter((checkbox) => checkbox.checked).length;
      const all = container.querySelector("[data-strip-filter-all]");
      if (all) {
        all.checked = enabledStripFilters === stripFilters.length;
        all.indeterminate = enabledStripFilters > 0 && enabledStripFilters < stripFilters.length;
      }
    });
    const detailGroups = helpers.sanitizeDetailGroupEnabled(state2.detailGroupEnabled);
    elements2.detailGroupFilters.querySelectorAll("[data-detail-group-filter]").forEach((checkbox) => {
      checkbox.checked = detailGroups[checkbox.dataset.detailGroupFilter];
    });
    helpers.setInputError(elements2.materialThickness, state2.materialThickness_mm <= 0 ? "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0442\u043E\u043B\u0449\u0438\u043D\u0443 \u043C\u0430\u0442\u0435\u0440\u0438\u0430\u043B\u0430" : "");
    helpers.setInputError(elements2.backPanelThickness, state2.backPanelEnabled && state2.backPanelThickness_mm <= 0 ? "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0442\u043E\u043B\u0449\u0438\u043D\u0443 \u0437\u0430\u0434\u043D\u0435\u0439 \u0441\u0442\u0435\u043D\u043A\u0438" : "");
    helpers.setInputError(elements2.backPanelInset, state2.backPanelInset_mm < 0 ? "\u0417\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u043D\u0435 \u043C\u043E\u0436\u0435\u0442 \u0431\u044B\u0442\u044C \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u043C" : "");
    helpers.setInputError(elements2.stripLength, state2.strip.length_mm <= state2.strip.trimEdge_mm * 2 ? "\u0422\u043E\u0440\u0446\u043E\u0432\u043A\u0430 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 \u0434\u043B\u0438\u043D\u0443 \u043F\u043E\u043B\u043E\u0441\u044B" : "");
    helpers.setInputError(elements2.nestingSheetWidth, state2.nesting.sheetWidth_mm <= state2.nesting.marginLeft_mm + state2.nesting.marginRight_mm ? "\u0411\u043E\u043A\u043E\u0432\u044B\u0435 \u043E\u0442\u0441\u0442\u0443\u043F\u044B \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u044E\u0442 \u0448\u0438\u0440\u0438\u043D\u0443 \u043B\u0438\u0441\u0442\u0430" : "");
    helpers.setInputError(elements2.nestingSheetLength, state2.nesting.sheetLength_mm <= state2.nesting.marginTop_mm + state2.nesting.marginBottom_mm ? "\u0412\u0435\u0440\u0445\u043D\u0438\u0439 \u0438 \u043D\u0438\u0436\u043D\u0438\u0439 \u043E\u0442\u0441\u0442\u0443\u043F\u044B \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u044E\u0442 \u0434\u043B\u0438\u043D\u0443 \u043B\u0438\u0441\u0442\u0430" : "");
    helpers.setInputError(elements2.nestingToolDiameter, state2.nesting.toolDiameter_mm <= 0 ? "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0434\u0438\u0430\u043C\u0435\u0442\u0440 \u0438\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u0430" : "");
  }
  function bindCoreProjectFields({ elements: elements2, state: state2, rerender: rerender2, helpers }) {
    for (const field2 of [elements2.moduleStyle, elements2.modulePalette]) {
      field2.addEventListener("change", () => {
        state2.moduleAppearance = moduleAppearance({ style: elements2.moduleStyle.value, palette: elements2.modulePalette.value });
        rerender2();
      });
    }
    elements2.projectName.addEventListener("input", (event) => {
      state2.projectName = event.currentTarget.value || DEFAULTS.projectName;
      rerender2();
    });
    elements2.companyName.addEventListener("input", (event) => {
      state2.labelSettings = helpers.sanitizeLabelSettings({ ...state2.labelSettings, companyName: event.currentTarget.value });
      rerender2();
    });
    elements2.companyDescription.addEventListener("input", (event) => {
      state2.labelSettings = helpers.sanitizeLabelSettings({ ...state2.labelSettings, companyDescription: event.currentTarget.value });
      rerender2();
    });
    bindCommittedNumber(elements2.materialThickness, (value) => {
      state2.materialThickness_mm = clampNumber(value, 0);
      state2.modules = state2.modules.map((module) => helpers.resetModuleShelfGaps(module));
      rerender2();
    });
    bindCommittedNumber(elements2.backPanelThickness, (value) => {
      state2.backPanelThickness_mm = clampNumber(value, 0);
      rerender2();
    });
    bindCommittedNumber(elements2.backPanelInset, (value) => {
      state2.backPanelInset_mm = round1(Math.max(0, clampNumber(value, DEFAULTS.backPanelInset_mm)));
      rerender2();
    });
    elements2.backPanelEnabled.addEventListener("change", (event) => {
      state2.backPanelEnabled = event.currentTarget.checked;
      rerender2();
    });
    const updateDrawerSlideSystem = (event) => {
      state2.drawerSlideSystem = helpers.normalizeDrawerSlideSystem(event.currentTarget.value);
      const isCustom = String(state2.drawerSlideSystem).startsWith("custom:");
      const baseSystem = helpers.drawerSlideBaseSystem?.(state2.drawerSlideSystem) ?? helpers.normalizeDrawerSlideSystem(state2.drawerSlideSystem);
      if (!isCustom && baseSystem === DRAWER_SLIDE_DTC || isCustom && helpers.supportsMediumDrawer?.(state2.drawerSlideSystem) === false) {
        state2.modules.forEach((module) => module.drawers?.forEach((drawer) => {
          if (drawer.type === "medium") drawer.type = "low";
        }));
      }
      rerender2();
    };
    elements2.drawerSlideSystem.addEventListener("change", updateDrawerSlideSystem);
    elements2.drawerPageSlideSystem?.addEventListener("change", updateDrawerSlideSystem);
  }
  function bindPlanningFields({ elements: elements2, state: state2, rerender: rerender2, helpers, onDownloadNesting, onDownloadNestingNoLines, onDownloadSheetParts }) {
    bindCommittedNumber(elements2.stripLength, (value) => {
      state2.strip.length_mm = clampNumber(value, 1);
      rerender2();
    });
    bindCommittedNumber(elements2.stripTrimEdge, (value) => {
      state2.strip.trimEdge_mm = clampNumber(value, 0);
      rerender2();
    });
    bindCommittedNumber(elements2.stripKerf, (value) => {
      state2.strip.kerf_mm = clampNumber(value, 0);
      rerender2();
    });
    bindCommittedNumber(elements2.nestingSheetWidth, (value) => {
      state2.nesting.sheetWidth_mm = round1(Math.max(1, clampNumber(value, DEFAULTS.nesting.sheetWidth_mm)));
      rerender2();
    });
    bindCommittedNumber(elements2.nestingSheetLength, (value) => {
      state2.nesting.sheetLength_mm = round1(Math.max(1, clampNumber(value, DEFAULTS.nesting.sheetLength_mm)));
      rerender2();
    });
    bindCommittedNumber(elements2.nestingToolDiameter, (value) => {
      const followTool = state2.nesting.groupSpacing_mm === state2.nesting.toolDiameter_mm;
      state2.nesting.toolDiameter_mm = round1(Math.max(0.1, clampNumber(value, DEFAULTS.nesting.toolDiameter_mm)));
      if (followTool) state2.nesting.groupSpacing_mm = state2.nesting.toolDiameter_mm;
      rerender2();
    });
    bindCommittedNumber(elements2.nestingGroupSpacing, (value) => {
      state2.nesting.groupSpacing_mm = round1(Math.max(0, clampNumber(value, state2.nesting.toolDiameter_mm)));
      rerender2();
    });
    for (const [input2, key] of [
      [elements2.nestingMarginTop, "marginTop_mm"],
      [elements2.nestingMarginRight, "marginRight_mm"],
      [elements2.nestingMarginBottom, "marginBottom_mm"],
      [elements2.nestingMarginLeft, "marginLeft_mm"]
    ]) {
      bindCommittedNumber(input2, (value) => {
        state2.nesting[key] = round1(Math.max(0, clampNumber(value, DEFAULTS.nesting[key])));
        rerender2();
      });
    }
    elements2.nestingLayoutMode.addEventListener("change", (event) => {
      state2.nesting.layoutMode = event.currentTarget.value === "free" ? "free" : "columns";
      rerender2();
    });
    elements2.nestingAllowMixedDepths.addEventListener("change", (event) => {
      state2.nesting.allowMixedDepths = event.currentTarget.checked;
      rerender2();
    });
    elements2.nestingRotateSmallParts.addEventListener("change", (event) => {
      state2.nesting.rotateSmallParts = event.currentTarget.checked;
      rerender2();
    });
    elements2.nestingGroupingMode.addEventListener("change", (event) => {
      state2.nesting.groupingMode = ["off", "pairs", "auto"].includes(event.currentTarget.value) ? event.currentTarget.value : "off";
      rerender2();
    });
    bindCommittedNumber(elements2.nestingMaxGroupMembers, (value) => {
      state2.nesting.maxGroupMembers = Math.max(2, Math.min(12, Math.round(clampNumber(value, DEFAULTS.nesting.maxGroupMembers))));
      rerender2();
    });
    for (const [input2, key] of [
      [elements2.nestingLayerExternal, "externalContours"],
      [elements2.nestingLayerSeparation, "separationLines"],
      [elements2.nestingLayerIndividual, "individualContours"],
      [elements2.nestingLayerDrilling, "drilling"],
      [elements2.nestingLayerLabels, "labels"],
      [elements2.nestingLayerSheet, "sheetBoundary"]
    ]) {
      input2.addEventListener("change", (event) => {
        state2.nesting.exportLayers[key] = event.currentTarget.checked;
        rerender2();
      });
    }
    elements2.nestingFilters.querySelectorAll("[data-nesting-filter]").forEach((checkbox) => {
      checkbox.addEventListener("change", (event) => {
        state2.nesting.filters[event.currentTarget.dataset.nestingFilter] = event.currentTarget.checked;
        rerender2();
      });
    });
    elements2.nestingFilterAll.addEventListener("change", (event) => {
      Object.keys(state2.nesting.filters).forEach((key) => {
        state2.nesting.filters[key] = event.currentTarget.checked;
      });
      rerender2();
    });
    elements2.downloadNestingSvg.addEventListener("click", onDownloadNesting);
    elements2.downloadNestingSvgNoLines.addEventListener("click", onDownloadNestingNoLines);
    elements2.downloadSheetPartsSvg?.addEventListener("click", () => onDownloadSheetParts?.());
    const updateStripLayoutMode = (event) => {
      state2.strip.layoutMode = helpers.normalizeStripLayoutMode(event.currentTarget.value);
      rerender2();
    };
    elements2.stripLayoutMode?.addEventListener("change", updateStripLayoutMode);
    elements2.cutStripLayoutMode?.addEventListener("change", updateStripLayoutMode);
  }

  // src/ui/features/module-editors.js
  function buildModuleCardTitle(module, typeLabel) {
    const qty = Math.max(1, Math.trunc(Number(module.qty) || 1));
    return `${module.id}${qty > 1 ? ` \xD7${qty}` : ""} \xB7 ${typeLabel}`;
  }
  function createModuleCardFeature({ template, module, selected, title, previewSvg: previewSvg2, interiorEnabled, shelvesEnabled = interiorEnabled, cheburashka }) {
    const fragment = template.content.cloneNode(true);
    const card = fragment.querySelector(".module-card");
    const refs = {
      fragment,
      card,
      title: fragment.querySelector(".module-title"),
      previewBox: fragment.querySelector(".module-preview-box"),
      removeButton: fragment.querySelector(".module-remove"),
      copyButton: fragment.querySelector(".module-copy"),
      saveTemplateButton: fragment.querySelector(".module-save-template"),
      selectInput: fragment.querySelector(".module-select-input"),
      bottomInput: fragment.querySelector(".module-bottom-input"),
      shelfEditorHost: fragment.querySelector(".shelf-editor-host"),
      guideEditorHost: fragment.querySelector(".guide-editor-host"),
      drawerEditorHost: fragment.querySelector(".drawer-editor-host")
    };
    refs.selectInput.checked = selected;
    updateModuleCardFeature(refs, { module, title, previewSvg: previewSvg2, interiorEnabled, shelvesEnabled, cheburashka });
    return refs;
  }
  function updateModuleCardFeature(refs, { module, title, previewSvg: previewSvg2, interiorEnabled, shelvesEnabled = interiorEnabled, cheburashka }) {
    refs.card.dataset.moduleId = module.id;
    refs.title.textContent = title;
    refs.previewBox.innerHTML = previewSvg2;
    refs.card.querySelectorAll("[data-interior-field]").forEach((field2) => {
      field2.hidden = !interiorEnabled;
    });
    refs.card.querySelectorAll("[data-shelves-field]").forEach((field2) => {
      field2.hidden = !shelvesEnabled;
    });
    refs.card.querySelectorAll("[data-cheburashka-field]").forEach((field2) => {
      field2.hidden = !cheburashka;
    });
    if (refs.bottomInput) refs.bottomInput.checked = Boolean(module.bottomModule);
    const baseHeight = refs.card.querySelector?.("[data-module-base-height]");
    if (baseHeight) baseHeight.textContent = `\u0412\u044B\u0441\u043E\u0442\u0430 \u043E\u0442 \u043F\u043E\u043B\u0430: ${Math.round((module.height_mm + (module.combina ? module.combina.base_mm || 0 : moduleSupportHeight(module))) * 10) / 10} \u043C\u043C`;
    const focused = refs.card.ownerDocument?.activeElement;
    refs.card.querySelectorAll("[data-field]").forEach((input2) => {
      const field2 = input2.dataset.field;
      if (field2 === "rearRailCount") {
        input2.disabled = !!hasBottomPanel(module);
        const label = input2.closest("label");
        if (label) label.hidden = input2.disabled;
      }
      if (!field2 || input2 === focused) return;
      if (field2 === "bottomPanelMode") {
        input2.disabled = !canEditBottomPanel(module);
        input2.title = input2.disabled ? "\u041F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A: \u0434\u043D\u043E \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442." : "";
        const hint = input2.closest?.("label")?.querySelector?.("[data-bottom-hint]");
        if (hint) {
          hint.textContent = input2.disabled ? "\u041F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A: \u0434\u043D\u043E \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442." : module.bottomModule && !hasBottomPanel(module) ? "\u041F\u0440\u0435\u0434\u0443\u0441\u043C\u043E\u0442\u0440\u0438\u0442\u0435 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u043E\u0435 \u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \u043D\u043E\u0436\u0435\u043A." : "";
          hint.hidden = !hint.textContent;
        }
      }
      const next = field2 === "backPanelMode" ? module.backPanelEnabled === true ? "on" : module.backPanelEnabled === false ? "off" : "inherit" : field2 === "bottomPanelMode" ? !hasBottomPanel(module) ? "off" : "on" : field2 === "rearRailCount" ? rearRailCount(module) : module[field2];
      if (String(input2.value) !== String(next)) input2.value = next;
    });
  }
  function bindModuleCardFeature(refs, callbacks, bindTap2) {
    refs.card.querySelectorAll("[data-field]").forEach((input2) => {
      const commit = (event) => callbacks.onFieldCommit?.(event.currentTarget.dataset.field, event.currentTarget.value);
      if (input2.tagName === "SELECT") input2.addEventListener("change", commit);
      else {
        input2.addEventListener("change", commit);
        input2.addEventListener("blur", commit);
        input2.addEventListener("keydown", (event) => {
          if (event.key === "Enter") commit(event);
        });
      }
    });
    refs.selectInput.addEventListener("change", () => callbacks.onSelect?.(refs.selectInput.checked));
    refs.bottomInput?.addEventListener("change", () => callbacks.onBottomToggle?.(refs.bottomInput.checked));
    refs.copyButton.addEventListener("click", () => callbacks.onCopy?.());
    refs.saveTemplateButton.addEventListener("click", () => callbacks.onSaveTemplate?.());
    refs.removeButton.addEventListener("click", () => callbacks.onRemove?.());
    refs.card.querySelectorAll("[data-step-field]").forEach((button2) => bindTap2(button2, () => callbacks.onStep?.(button2.dataset.stepField, button2.dataset.step)));
  }
  function renderGuideEditorHtml(model, open) {
    const auto = model.guidePattern === "grass-40";
    const modeField = model.allowGrassPattern || auto ? `<label class="field"><span>\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445</span><select class="shelf-guide-pattern">
    <option value="manual" ${auto ? "" : "selected"}>\u0412\u0440\u0443\u0447\u043D\u0443\u044E</option><option value="grass-40" ${auto ? "selected" : ""}>Grass One / Scala \xB7 \u043F\u043E \u0434\u043B\u0438\u043D\u0435</option></select></label>` : "";
    const error = model.guidePatternError ? `<p class="facade-error" role="alert">${escapeHtml(model.guidePatternError)}</p>` : "";
    const modeNote = auto ? '<p class="facade-note">\u042F\u0449\u0438\u043A\u0438 \u0438 \u043E\u0441\u0438 \u0441\u043E\u043F\u043E\u0441\u0442\u0430\u0432\u043B\u044F\u044E\u0442\u0441\u044F \u0441\u0432\u0435\u0440\u0445\u0443 \u0432\u043D\u0438\u0437. \u0414\u043B\u044F \u043A\u0430\u0436\u0434\u043E\u0439 \u043E\u0441\u0438 \u0431\u0435\u0440\u0451\u0442\u0441\u044F \u0434\u043B\u0438\u043D\u0430 \u0435\u0451 \u044F\u0449\u0438\u043A\u0430. \u0414\u043E 400 \u043C\u043C: \u0442\u0440\u0438 \u0442\u043E\u0447\u043A\u0438 \u0438\u0437 \u0441\u0445\u0435\u043C\u044B 40 \u043A\u0433. 450\u2013600 \u043C\u043C: \u0447\u0435\u0442\u044B\u0440\u0435 \u043E\u0431\u0449\u0438\u0435 \u0442\u043E\u0447\u043A\u0438 \u0434\u043B\u044F 40 \u0438 70 \u043A\u0433. \u041F\u0443\u0441\u0442\u043E\u0435 \u043F\u043E\u043B\u0435 \u0440\u0443\u0447\u043D\u044B\u0445 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442 \u0432\u043E\u0437\u0432\u0440\u0430\u0449\u0430\u0435\u0442 \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u043A\u0443.</p>' : "";
    const guides = model.guides.map((guide) => `<div class="shelf-guide-row" data-guide-index="${guide.index}"><div class="shelf-guide-row-head"><strong>\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0430\u044F ${guide.order ?? guide.index + 1}</strong><button class="button button-light shelf-guide-delete" data-guide-index="${guide.index}" type="button">\u0423\u0434\u0430\u043B\u0438\u0442\u044C</button></div><div class="shelf-guide-grid"><div class="field"><span>\u041E\u0442\u0441\u0447\u0451\u0442 \u043E\u0441\u0438</span><div class="shelf-guide-edge-modes"><label><input class="shelf-guide-field" data-guide-index="${guide.index}" data-guide-field="edge" name="guide-edge-${escapeHtml(model.moduleId)}-${guide.index}" type="radio" value="top" ${guide.edge === "top" ? "checked" : ""} />\u041E\u0442 \u0432\u0435\u0440\u0445\u0430</label><label><input class="shelf-guide-field" data-guide-index="${guide.index}" data-guide-field="edge" name="guide-edge-${escapeHtml(model.moduleId)}-${guide.index}" type="radio" value="bottom" ${guide.edge === "bottom" ? "checked" : ""} />\u041E\u0442 \u043D\u0438\u0437\u0430</label></div></div><label class="field"><span>\u0414\u043E \u0446\u0435\u043D\u0442\u0440\u0430 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0439, \u043C\u043C</span><input class="shelf-guide-field" data-guide-index="${guide.index}" data-guide-field="axisOffset_mm" data-dimension-input type="number" min="0" step="0.1" value="${guide.axisOffset_mm}" /></label></div>${guide.pattern ? `<p class="facade-note">${guide.pattern.length} \u043C\u043C \xB7 \u043E\u0442 \u043F\u0435\u0440\u0435\u0434\u043D\u0435\u0433\u043E \u043A\u0440\u0430\u044F: ${guide.pattern.positions.join(" / ")} \u043C\u043C</p>` : ""}${auto ? `<label class="field"><span>\u0421\u0432\u043E\u0438 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442\u044B \u043E\u0442 \u043F\u0435\u0440\u0435\u0434\u043D\u0435\u0439 \u043A\u0440\u043E\u043C\u043A\u0438, \u043C\u043C</span><input class="shelf-guide-field shelf-guide-row-offsets" data-guide-index="${guide.index}" data-guide-field="holePositions_mm" type="text" placeholder="\u0410\u0432\u0442\u043E" value="${escapeHtml((guide.holePositions_mm || []).join(" "))}" /></label>` : ""}</div>`).join("");
    const sources = model.guideSources.map((source) => `<option value="${escapeHtml(source.id)}">${escapeHtml(source.label)}</option>`).join("");
    return `<details ${open ? "open" : ""}><summary><div class="guide-editor-head"><div><div class="guide-editor-title">\u0420\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445</div><div class="guide-editor-note">\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435: ${escapeHtml(model.slideLabel)}</div></div><span>${model.guides.length} \u0448\u0442.</span></div></summary>
  <div class="guide-editor-body"><label class="checkbox"><input class="shelf-guides-toggle" type="checkbox" ${model.guidesEnabled ? "checked" : ""} /><span>\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445</span></label>
  <div class="shelf-guides-panel" ${model.guidesEnabled ? "" : "hidden"}>${modeField}${modeNote}${error}<label class="field shelf-guide-common-holes" ${auto ? "hidden" : ""}><span>\u041F\u043E\u0437\u0438\u0446\u0438\u0438 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0439 \u0432\u0441\u0435\u0445 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445, \u043C\u043C \xB7 \u0431\u0430\u0437\u0430 \u043E\u0442 \u043F\u0435\u0440\u0435\u0434\u043D\u0435\u0433\u043E \u043A\u0440\u0430\u044F 37 \u043C\u043C</span><input class="shelf-guide-common-offsets" type="text" value="${escapeHtml(model.guideOffsets)}" /></label><p class="facade-note" ${auto ? "hidden" : ""}>\u041F\u043E \u0433\u043B\u0443\u0431\u0438\u043D\u0435 \u043E\u0442\u0441\u0447\u0451\u0442 \u0438\u0434\u0451\u0442 \u043E\u0442 \u043F\u0435\u0440\u0435\u0434\u043D\u0435\u0433\u043E \u043A\u0440\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B. \u0417\u043D\u0430\u0447\u0435\u043D\u0438\u044F 0, 32 \u0438 320 \u0434\u0430\u044E\u0442 \u0446\u0435\u043D\u0442\u0440\u044B \u043D\u0430 37, 69 \u0438 357 \u043C\u043C. \u041F\u043E \u0432\u044B\u0441\u043E\u0442\u0435 \u0438\u0437\u043C\u0435\u0440\u044F\u0439\u0442\u0435 \u0434\u043E \u0446\u0435\u043D\u0442\u0440\u0430 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0439 \u043E\u0442 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0433\u043E \u043A\u0440\u0430\u044F \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B.</p><div class="shelf-guide-copy"><select class="shelf-guide-source"><option value="">\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0438\u0437 \u043C\u043E\u0434\u0443\u043B\u044F\u2026</option>${sources}</select><button class="button button-light shelf-guide-copy-button" type="button" ${sources ? "" : "disabled"}>\u041A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u0442\u044C</button><button class="button button-primary shelf-guide-add" type="button">\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0443\u044E</button></div><div class="shelf-guide-list">${guides || `<div class="empty">\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \u0435\u0449\u0451 \u043D\u0435 \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u044B.</div>`}</div>${model.invalidGuideHoleCount ? `<div class="shelf-guide-warning">${model.invalidGuideHoleCount} \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0439 \u0432\u044B\u0445\u043E\u0434\u044F\u0442 \u0437\u0430 \u043F\u0440\u0435\u0434\u0435\u043B\u044B \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B.</div>` : ""}</div></div></details>`;
  }
  function renderGuideEditorFeature({ host, model, forceOpen = false, callbacks }) {
    if (!host) return;
    const open = host.querySelector("details")?.open ?? false;
    host.innerHTML = "";
    const wrapper = host.ownerDocument.createElement("section");
    wrapper.className = "guide-editor";
    wrapper.innerHTML = renderGuideEditorHtml(model, open || forceOpen);
    wrapper.querySelector(".shelf-guide-add")?.addEventListener("click", () => callbacks.onGuideAdd?.());
    wrapper.querySelector(".shelf-guide-copy-button")?.addEventListener("click", () => callbacks.onGuideCopy?.(wrapper.querySelector(".shelf-guide-source")?.value || ""));
    wrapper.querySelector(".shelf-guides-toggle")?.addEventListener("change", (event) => callbacks.onGuidesToggle?.(event.currentTarget.checked));
    wrapper.querySelectorAll(".shelf-guide-delete").forEach((button2) => button2.addEventListener("click", (event) => callbacks.onGuideDelete?.(Number(event.currentTarget.dataset.guideIndex))));
    wrapper.querySelectorAll(".shelf-guide-field").forEach((input2) => {
      const commit = (event) => callbacks.onGuideChange?.(Number(event.currentTarget.dataset.guideIndex), event.currentTarget.dataset.guideField, event.currentTarget.value);
      input2.addEventListener("change", commit);
      if (input2.type === "number") input2.addEventListener("blur", commit);
    });
    wrapper.querySelector(".shelf-guide-pattern")?.addEventListener("change", (event) => callbacks.onGuidePattern?.(event.currentTarget.value));
    const offsets = wrapper.querySelector(".shelf-guide-common-offsets");
    const commitOffsets = (event) => callbacks.onGuideOffsets?.(event.currentTarget.value);
    offsets?.addEventListener("change", commitOffsets);
    offsets?.addEventListener("blur", commitOffsets);
    host.appendChild(wrapper);
  }
  function renderShelfEditorHtml(model, open) {
    const gaps = model.gaps.map((gap2) => `<div class="gap-row"><div class="gap-badge">${escapeHtml(gap2.letter)}</div><div class="gap-meta"><div class="gap-name">${escapeHtml(gap2.label)}</div><div class="gap-hint">${gap2.locked ? "\u0424\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0439" : "\u0410\u0432\u0442\u043E \u0438\u0437 \u043E\u0441\u0442\u0430\u0442\u043A\u0430"}</div></div><input class="shelf-gap-input" data-gap-index="${gap2.index}" data-dimension-input type="number" min="0" step="0.1" value="${gap2.value}" ${gap2.locked ? "" : "disabled"} /><label class="gap-lock"><input class="shelf-gap-lock" data-gap-index="${gap2.index}" type="checkbox" ${gap2.locked ? "checked" : ""} />\u0444\u0438\u043A\u0441</label></div>`).join("");
    const shelfModes = model.shelves.map((shelf) => `<div class="shelf-hole-row"><div><strong>\u041F\u043E\u043B\u043A\u0430 ${shelf.index + 1}</strong><span>\u041C\u0435\u0442\u043A\u0430 ${shelf.markTop} \u043C\u043C \u043E\u0442 \u0432\u0435\u0440\u0445\u0430</span></div><div class="shelf-hole-modes"><label><input type="radio" name="shelf-hole-mode-${escapeHtml(model.moduleId)}-${shelf.index}" data-shelf-hole-index="${shelf.index}" value="1" ${shelf.mode === 1 ? "checked" : ""} />1 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0435</label><label><input type="radio" name="shelf-hole-mode-${escapeHtml(model.moduleId)}-${shelf.index}" data-shelf-hole-index="${shelf.index}" value="3" ${shelf.mode !== 1 ? "checked" : ""} />3 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F</label></div><button class="button button-light shelf-remove" data-shelf-remove="${shelf.index}" type="button" aria-label="\u0423\u0431\u0440\u0430\u0442\u044C \u043F\u043E\u043B\u043A\u0443 ${shelf.index + 1}, \u043D\u0435 \u0441\u043C\u0435\u0449\u0430\u044F \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435">\u0423\u0431\u0440\u0430\u0442\u044C</button></div>`).join("");
    const drills = model.shelves.map((shelf) => `<tr><td>${shelf.index + 1}</td><td>${shelf.markTop}</td><td>${shelf.markBottom}</td><td>${shelf.mode === 1 ? "1" : "3"}</td></tr>`).join("");
    return `<details ${open ? "open" : ""}><summary><div class="shelf-editor-head"><div><div class="shelf-editor-title">\u0420\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u043F\u043E\u043B\u043E\u043A</div><div class="shelf-editor-note">\u0424\u0438\u043A\u0441\u0438\u0440\u0443\u0439\u0442\u0435 \u043D\u0443\u0436\u043D\u044B\u0435 \u0437\u0430\u0437\u043E\u0440\u044B, \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0435 \u043F\u043E\u0434\u0435\u043B\u044F\u0442\u0441\u044F \u043F\u043E\u0440\u043E\u0432\u043D\u0443.</div></div><div class="shelf-editor-status">\u0410\u0432\u0442\u043E-\u0437\u0430\u0437\u043E\u0440: ${model.autoGapMm} \u043C\u043C</div></div></summary>
  <div class="shelf-editor-grid"><div><div class="shelf-step-title">\u0428\u0430\u0433 1. \u041E\u0442\u0441\u0442\u0443\u043F\u044B \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0439</div><div class="shelf-offset-grid"><label class="field"><span>\u0421\u043F\u0435\u0440\u0435\u0434\u0438, \u043C\u043C</span><input class="shelf-hole-offset" data-shelf-hole-edge="shelfHoleEdgeFront_mm" data-dimension-input type="number" min="0" step="0.1" value="${model.frontOffset}" /></label><label class="field"><span>\u0421\u0437\u0430\u0434\u0438, \u043C\u043C</span><input class="shelf-hole-offset" data-shelf-hole-edge="shelfHoleEdgeBack_mm" data-dimension-input type="number" min="0" step="0.1" value="${model.backOffset}" /></label></div>
  <div class="shelf-step-head"><div><div class="shelf-step-title">\u0428\u0430\u0433 2. \u0417\u0430\u0437\u043E\u0440\u044B</div><span>\u041E\u0441\u0442\u0430\u0442\u043E\u043A: ${model.remainingMm} \u043C\u043C</span></div></div><div class="shelf-gap-actions"><button class="button button-light shelf-equalize" type="button">\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0432 \u0440\u0430\u0432\u043D\u044B\u0435</button><button class="button button-light shelf-fix-all" type="button">\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0432\u0441\u0435</button><button class="button button-light shelf-unfix-all" type="button">\u0421\u043D\u044F\u0442\u044C \u0444\u0438\u043A\u0441\u0430\u0446\u0438\u0438</button></div><div class="gaps-grid">${gaps}</div>
  <div class="shelf-step-title shelf-step-spaced">\u0428\u0442\u0430\u043D\u0433\u0438 \u0434\u043B\u044F \u043E\u0434\u0435\u0436\u0434\u044B</div><div class="hanger-options">${(model.hangers || []).map((o) => `<label class="hanger-option"><input type="checkbox" data-shelf-hanger="${o.index}" ${o.checked ? "checked" : ""} ${!o.checked && !o.fits ? "disabled" : ""}><span>\u0428\u0442\u0430\u043D\u0433\u0430 \xB7 \u043F\u0440\u043E\u0451\u043C ${o.index + 1}<small>${o.clearance} \u043C\u043C${o.fits ? " \xB7 100 \u043C\u043C \u043E\u0442 \u0432\u0435\u0440\u0445\u0430" : " \xB7 \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u0430\u044F \u0432\u044B\u0441\u043E\u0442\u0430"}</small></span></label><button type="button" class="button button-light" data-opening-facades="${o.index}">\u0424\u0430\u0441\u0430\u0434\u044B \u043F\u0440\u043E\u0451\u043C\u0430 ${o.index + 1}</button>`).join("")}</div><div class="shelf-step-title shelf-step-spaced">\u0428\u0430\u0433 3. \u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043F\u043E\u043B\u043E\u043A</div>${model.shelves.length ? '<p class="shelf-remove-note">\xAB\u0423\u0431\u0440\u0430\u0442\u044C\xBB \u0443\u0434\u0430\u043B\u044F\u0435\u0442 \u043F\u043E\u043B\u043A\u0443 \u0438 \u0435\u0451 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443, \u0441\u043E\u0445\u0440\u0430\u043D\u044F\u044F \u0432\u044B\u0441\u043E\u0442\u044B \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u0445.</p>' : ""}<div class="shelf-hole-list">${shelfModes || `<div class="empty">\u0412 \u043C\u043E\u0434\u0443\u043B\u0435 \u043D\u0435\u0442 \u043F\u043E\u043B\u043E\u043A.</div>`}</div>
  <div class="shelf-step-title shelf-step-spaced">\u0428\u0430\u0433 4. \u0412\u044B\u0433\u0440\u0443\u0437\u043A\u0430</div><button class="button button-primary shelf-download-svg" type="button">\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0443 SVG</button></div><div class="shelf-side-preview"><div class="shelf-side-preview-head">\u0411\u043E\u043A\u043E\u0432\u0438\u043D\u0430 \xB7 \u0436\u0438\u0432\u0430\u044F \u0441\u0445\u0435\u043C\u0430 \u043F\u043E\u043B\u043E\u043A${model.sectionShelves ? ". \u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u043F\u043E \u0447\u0430\u0441\u0442\u044F\u043C \u0437\u0434\u0435\u0441\u044C \u043D\u0435 \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u0430, \u043E\u043D\u0430 \u0432 \xABSVG \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438\xBB \u0438 PDF" : ""}</div><div class="shelf-side-preview-box">${model.previewSvg}</div></div></div>
  <div class="drill-table"><table><thead><tr><th>\u041F\u043E\u043B\u043A\u0430</th><th>\u041C\u0435\u0442\u043A\u0430 \u043E\u0442 \u0432\u0435\u0440\u0445\u0430, \u043C\u043C</th><th>\u041C\u0435\u0442\u043A\u0430 \u043E\u0442 \u043D\u0438\u0437\u0430, \u043C\u043C</th><th>\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F</th></tr></thead><tbody>${drills}</tbody></table></div></details>`;
  }
  function renderShelfEditorFeature({ host, model, forceOpen = false, callbacks }) {
    if (!host) return;
    const open = host.querySelector("details")?.open ?? false;
    host.innerHTML = "";
    const wrapper = host.ownerDocument.createElement("section");
    wrapper.className = "shelf-editor";
    wrapper.innerHTML = renderShelfEditorHtml(model, open || forceOpen);
    const click = (selector, callback) => wrapper.querySelector(selector)?.addEventListener("click", callback);
    click(".shelf-equalize", () => callbacks.onEqualize?.());
    click(".shelf-fix-all", () => callbacks.onFixAll?.());
    click(".shelf-unfix-all", () => callbacks.onUnfixAll?.());
    click(".shelf-download-svg", () => callbacks.onDownload?.());
    click(".shelf-side-preview-box", () => callbacks.onPreview?.());
    wrapper.querySelectorAll(".shelf-hole-offset").forEach((input2) => {
      const commit = (event) => callbacks.onHoleOffset?.(event.currentTarget.dataset.shelfHoleEdge, event.currentTarget.value);
      input2.addEventListener("change", commit);
      input2.addEventListener("blur", commit);
    });
    wrapper.querySelectorAll("[data-opening-facades]").forEach((b) => b.addEventListener("click", () => callbacks.onFacadeOpening?.(Number(b.dataset.openingFacades))));
    wrapper.querySelectorAll("[data-shelf-hanger]").forEach((input2) => input2.addEventListener("change", () => callbacks.onHanger?.(Number(input2.dataset.shelfHanger), input2.checked)));
    wrapper.querySelectorAll("[data-shelf-remove]").forEach((button2) => button2.addEventListener("click", () => callbacks.onShelfRemove?.(Number(button2.dataset.shelfRemove))));
    wrapper.querySelectorAll("[data-shelf-hole-index]").forEach((input2) => input2.addEventListener("change", (event) => callbacks.onShelfMode?.(Number(event.currentTarget.dataset.shelfHoleIndex), Number(event.currentTarget.value))));
    wrapper.querySelectorAll(".shelf-gap-input").forEach((input2) => {
      const commit = (event) => callbacks.onGapChange?.(Number(event.currentTarget.dataset.gapIndex), event.currentTarget.value);
      input2.addEventListener("change", commit);
      input2.addEventListener("blur", commit);
      input2.addEventListener("keydown", (event) => {
        if (event.key === "Enter") commit(event);
      });
    });
    wrapper.querySelectorAll(".shelf-gap-lock").forEach((input2) => input2.addEventListener("change", (event) => callbacks.onGapLock?.(Number(event.currentTarget.dataset.gapIndex), event.currentTarget.checked)));
    host.appendChild(wrapper);
  }

  // src/platform/browser-io.js
  function decodeBase64DataUrl(dataUrl, atobFn) {
    const base64 = String(dataUrl).split(",")[1] || "";
    const binary = atobFn(base64);
    const bytes2 = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes2[index] = binary.charCodeAt(index);
    return bytes2;
  }
  function createBrowserIo({ windowRef, documentRef }) {
    if (!windowRef || !documentRef) throw new TypeError("Browser IO requires window and document.");
    const later = windowRef.setTimeout?.bind(windowRef) || setTimeout;
    return {
      alert(message) {
        return windowRef.alert?.(message);
      },
      confirm(message) {
        return windowRef.confirm?.(message) ?? false;
      },
      prompt(message, initialValue) {
        return windowRef.prompt?.(message, initialValue) ?? null;
      },
      scrollToTop() {
        windowRef.scrollTo?.({ top: 0, behavior: "auto" });
      },
      scrollToElement(selector) {
        documentRef.querySelector?.(selector)?.scrollIntoView?.({ behavior: "auto", block: "start" });
      },
      nextFrame(callback) {
        return (windowRef.requestAnimationFrame || ((handler) => later(handler, 0))).call(windowRef, callback);
      },
      createCanvas(width, height) {
        const canvas = documentRef.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        return canvas;
      },
      dataUrlToBytes(dataUrl) {
        return decodeBase64DataUrl(dataUrl, windowRef.atob.bind(windowRef));
      },
      downloadBlob(blob, filename) {
        const url = windowRef.URL.createObjectURL(blob);
        const link = documentRef.createElement("a");
        link.href = url;
        link.download = filename;
        documentRef.body.appendChild(link);
        link.click();
        link.remove();
        later(() => windowRef.URL.revokeObjectURL(url), 1e3);
      },
      readFileAsText(file) {
        if (typeof file.text === "function") return file.text();
        return new Promise((resolve, reject) => {
          const Reader = windowRef.FileReader;
          const reader = new Reader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0444\u0430\u0439\u043B \u043F\u0440\u043E\u0435\u043A\u0442\u0430."));
          reader.readAsText(file);
        });
      },
      printHtmlDocument(html, frameId = "pdf-print-frame") {
        let printFrame = documentRef.querySelector(`#${frameId}`);
        if (!printFrame) {
          printFrame = documentRef.createElement("iframe");
          printFrame.id = frameId;
          Object.assign(printFrame.style, {
            position: "fixed",
            right: "0",
            bottom: "0",
            width: "0",
            height: "0",
            border: "0"
          });
          printFrame.setAttribute("aria-hidden", "true");
          documentRef.body.appendChild(printFrame);
        }
        const frameWindow = printFrame.contentWindow;
        const frameDocument = printFrame.contentDocument || frameWindow?.document;
        if (!frameWindow || !frameDocument) {
          windowRef.alert?.("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u0438\u0442\u044C \u043F\u0435\u0447\u0430\u0442\u043D\u044B\u0439 \u0434\u043E\u043A\u0443\u043C\u0435\u043D\u0442.");
          return false;
        }
        frameDocument.open();
        frameDocument.write(html);
        frameDocument.close();
        const runPrint = () => {
          frameWindow.focus();
          frameWindow.print();
        };
        if (frameDocument.readyState === "complete") later(runPrint, 50);
        else printFrame.onload = () => later(runPrint, 50);
        return true;
      }
    };
  }

  // src/platform/canvas-renderer.js
  function drawFittedText(ctx, command) {
    let size = command.baseSize;
    ctx.textAlign = command.align;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#050505";
    const setFont = () => {
      ctx.font = `${command.weight} ${size}px Arial, Helvetica, sans-serif`;
    };
    setFont();
    while (size > command.minSize && ctx.measureText(command.value).width > command.maxWidth) {
      size = Math.max(command.minSize, round1(size - 0.2));
      setFont();
    }
    const clipX = command.align === "center" ? command.x - command.maxWidth / 2 : command.align === "right" ? command.x - command.maxWidth : command.x;
    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, command.y - 0.2, command.maxWidth, size * 1.25);
    ctx.clip();
    ctx.fillText(command.value, command.x, command.y);
    ctx.restore();
  }
  function drawCanvasModel(ctx, model) {
    ctx.scale(model.pxPerMm, model.pxPerMm);
    for (const command of model.commands) {
      if (command.type === "fill") {
        ctx.fillStyle = command.color;
        ctx.fillRect(command.x, command.y, command.width, command.height);
      } else if (command.type === "stroke") {
        ctx.strokeStyle = command.color;
        ctx.lineWidth = command.lineWidth;
        ctx.strokeRect(command.x, command.y, command.width, command.height);
      } else if (command.type === "board") {
        ctx.fillStyle = "#fff";
        ctx.strokeStyle = "#050505";
        ctx.lineWidth = 0.45;
        ctx.fillRect(command.x, command.y, command.width, command.height);
        ctx.strokeRect(command.x, command.y, command.width, command.height);
      } else if (command.type === "text") {
        drawFittedText(ctx, command);
      }
    }
  }
  function renderCanvasModel(model, createCanvas) {
    const canvas = createCanvas(Math.round(model.widthMm * model.pxPerMm), Math.round(model.heightMm * model.pxPerMm));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available.");
    drawCanvasModel(ctx, model);
    return canvas;
  }

  // src/renderers/module-svg.js
  function buildModulePreviewOffsets(module, innerY, innerHeight, shelfThicknessPx, workingGapsMm = []) {
    if (module.shelves_count <= 0) return [];
    const totalWorkingGapMm = workingGapsMm.reduce((sum, gap2) => sum + gap2, 0);
    if (totalWorkingGapMm <= 0) {
      const totalShelfThickness = shelfThicknessPx * module.shelves_count;
      const clearGap = Math.max(0, (innerHeight - totalShelfThickness) / (module.shelves_count + 1));
      return Array.from(
        { length: module.shelves_count },
        (_, index) => innerY + clearGap * (index + 1) + shelfThicknessPx * index
      );
    }
    const totalVisualGapPx = Math.max(0, innerHeight - shelfThicknessPx * module.shelves_count);
    const gapScale = totalVisualGapPx / totalWorkingGapMm;
    let cursor = innerY + workingGapsMm[0] * gapScale;
    const offsets = [cursor];
    for (let shelfIndex = 1; shelfIndex < module.shelves_count; shelfIndex += 1) {
      cursor += shelfThicknessPx + workingGapsMm[shelfIndex] * gapScale;
      offsets.push(cursor);
    }
    return offsets;
  }
  var LEG_INSET_MM = 60;
  function buildLegCentres(module, x, scaledWidth, scale) {
    const inset = Math.min(LEG_INSET_MM * scale, scaledWidth / 2 - 2);
    const centres = [x + inset, x + scaledWidth - inset];
    if ((Number(module.width_mm) || 0) >= LEG_CENTER_MIN_WIDTH_MM) centres.splice(1, 0, x + scaledWidth / 2);
    return centres;
  }
  function buildModuleLegGeometry(module, { x, top, scaledWidth, scale, legHeight }) {
    const plateWidth = Math.min(55 * scale, scaledWidth / 3);
    const postWidth = Math.max(0.6, Math.min(31 * scale, scaledWidth / 4));
    const footWidth = Math.min(48 * scale, scaledWidth / 3.5);
    const plateHeight = Math.min(legHeight * 0.18, 18 * scale);
    const footHeight = Math.min(legHeight * 0.18, 18 * scale);
    const postHeight = Math.max(0, legHeight - plateHeight - footHeight);
    const footTop = top + legHeight - footHeight;
    return buildLegCentres(module, x, scaledWidth, scale).flatMap((centre) => [
      { centre, part: "plate", x: centre - plateWidth / 2, y: top, width: plateWidth, height: plateHeight },
      { centre, part: "post", x: centre - postWidth / 2, y: top + plateHeight, width: postWidth, height: postHeight },
      { centre, part: "foot", x: centre - footWidth / 2, y: footTop, width: footWidth, height: footHeight }
    ]);
  }

  // src/renderers/labels.js
  var PDF_MM_TO_PT = 72 / 25.4;
  var LABEL_FORMATS = Object.freeze({
    "100x100": Object.freeze({ widthMm: 100, heightMm: 100, pxPerMm: 12 }),
    "50x30": Object.freeze({ widthMm: 50, heightMm: 30, pxPerMm: 14 })
  });
  var text2 = (value, x, y, maxWidth, baseSize, minSize, options = {}) => ({
    type: "text",
    value: String(value || "").trim(),
    x,
    y,
    maxWidth,
    baseSize,
    minSize,
    align: options.align || "left",
    weight: options.weight || 700
  });
  var board = (x, y, width, height) => ({ type: "board", x, y, width, height });
  function getLabelFormatConfig(format) {
    return LABEL_FORMATS[format] || LABEL_FORMATS["100x100"];
  }
  function buildLabelDimensionsText(module) {
    return `${round1(module.height_mm)}*${round1(module.width_mm)}*${round1(module.depth_mm)}`;
  }
  function getLabelLayoutClass(module) {
    const width = Math.max(1, module.width_mm);
    const height = Math.max(1, module.height_mm);
    if (height / width >= 1.35) return "label-tall";
    if (width / height >= 1.35) return "label-wide";
    return "label-square";
  }
  function buildLabelPdfPages(modules, settings, options = {}) {
    const pages = [];
    modules.forEach((module) => {
      const combinaLocation = getLabelFormatConfig(settings.format) === LABEL_FORMATS["100x100"] ? options.getCombinaLocation?.(module) : null;
      for (let copyIndex = 0; copyIndex < positiveInteger(module.qty, 1); copyIndex += 1) {
        pages.push({
          ...settings,
          module,
          moduleName: module.id,
          dimensions: buildLabelDimensionsText(module),
          materialThicknessMm: options.materialThicknessMm,
          workingShelfGaps: options.getWorkingShelfGaps?.(module) || [],
          ...combinaLocation ? { combinaLocation } : {}
        });
      }
    });
    return pages;
  }
  function buildModuleShapeCommands(module, box2, options = {}) {
    const moduleType = [MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION, MODULE_TYPE_CHEBURASHKA].includes(module.type) ? module.type : MODULE_TYPE_CABINET;
    const width = Math.max(1, module.width_mm);
    const height = Math.max(1, module.height_mm);
    const padHeightMm = modulePadHeight(module);
    const legHeightMm = module.bottomModule ? LEG_HEIGHT_MM : padHeightMm;
    const scale = Math.min(box2.width / width, box2.height / (height + legHeightMm));
    const shapeWidth = Math.min(box2.width, Math.max(5, width * scale));
    const legHeight = legHeightMm * scale;
    const blockHeight = Math.min(box2.height, Math.max(5, height * scale) + legHeight);
    const shapeHeight = Math.max(1, blockHeight - legHeight);
    const x = box2.x + (box2.width - shapeWidth) / 2;
    const y = box2.y + (box2.height - blockHeight) / 2;
    const thickness2 = Math.min(
      Math.max(0.55, Number(options.materialThicknessMm || 0) * scale),
      Math.max(0.55, shapeWidth / 3),
      Math.max(0.55, shapeHeight / 3)
    );
    const rawEarWidth = moduleType === MODULE_TYPE_CHEBURASHKA ? Math.max(0, module.cheburashkaEar_mm) * scale : 0;
    const earWidth = Math.min(rawEarWidth, Math.max(0, shapeWidth - thickness2 * 3));
    const leftEar = moduleType === MODULE_TYPE_CHEBURASHKA && module.cheburashkaDirection === CHEBURASHKA_DIRECTION_LEFT;
    const rightEar = moduleType === MODULE_TYPE_CHEBURASHKA && module.cheburashkaDirection === CHEBURASHKA_DIRECTION_RIGHT;
    const leftX = leftEar ? x + thickness2 + earWidth : x;
    const rightX = rightEar ? x + shapeWidth - thickness2 * 2 - earWidth : x + shapeWidth - thickness2;
    const leftFull = moduleType !== MODULE_TYPE_CHEBURASHKA || rightEar;
    const rightFull = moduleType !== MODULE_TYPE_CHEBURASHKA || leftEar;
    const innerX = x + thickness2;
    const innerY = y + thickness2;
    const innerWidth = Math.max(0, shapeWidth - thickness2 * 2);
    const innerHeight = Math.max(0, hasOpenBottom(module) || hasBottomPanel(module) ? shapeHeight - thickness2 * 2 - (hasOpenBottom(module) ? BASE_SIDE_EXTENSION_MM * scale : 0) : shapeHeight - thickness2);
    const commands = [
      board(leftX, leftFull ? y : y + thickness2, thickness2, leftFull ? shapeHeight : innerHeight),
      board(rightX, rightFull ? y : y + thickness2, thickness2, rightFull ? shapeHeight : innerHeight),
      board(innerX, y, innerWidth, thickness2),
      ...rearRailCount(module) >= 1 ? [board(innerX, y + shapeHeight - REAR_BASE_RAIL_MM * scale, innerWidth, REAR_BASE_RAIL_MM * scale)] : hasBottomPanel(module) ? [board(innerX, y + shapeHeight - thickness2, innerWidth, thickness2)] : [],
      ...rearRailCount(module) === 2 ? [board(innerX, innerY, innerWidth, REAR_BASE_RAIL_MM * scale)] : []
    ];
    if ([MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(moduleType)) {
      commands.push(board(innerX, innerY, innerWidth, Math.min(innerHeight, Math.max(thickness2, (MODULE_TYPE_RAIL_HEIGHTS_MM[moduleType] || 0) * scale))));
    }
    if (moduleType === MODULE_TYPE_CABINET) {
      buildModulePreviewOffsets(module, innerY, innerHeight, thickness2, options.workingShelfGaps || []).forEach((top) => commands.push(board(innerX, top, innerWidth, thickness2)));
      const parts = partitionLayout(module, innerX, innerWidth, thickness2, Number(options.materialThicknessMm) || 16.5);
      parts.partitions.forEach((position2) => commands.push(board(position2, innerY, thickness2, innerHeight)));
      for (const section of sectionLayout(module, Number(options.materialThicknessMm) || 16.5)) {
        if (!section.error) section.marks.forEach((mark) => commands.push(board(parts.sections[section.index], y + (mark - 5) * scale - thickness2, parts.widths[section.index], thickness2)));
      }
    }
    if (hangerOpeningIndices(module).length) {
      const rods = calculateShelfDrilling(module, { materialThickness_mm: Number(options.materialThicknessMm) || 16.5, backPanelEnabled: false }).points.filter((p) => p.kind === "hanger" && !p.invalid);
      for (const rod of rods) commands.push({ type: "fill", color: "#555", x: innerX, y: y + rod.y * scale - Math.max(0.3, 10 * scale), width: innerWidth, height: Math.max(0.6, 20 * scale) });
    }
    if (module.bottomModule && legHeight > 0) {
      buildModuleLegGeometry(module, { x, top: y + shapeHeight, scaledWidth: shapeWidth, scale, legHeight }).forEach((piece) => commands.push(board(piece.x, piece.y, piece.width, piece.height)));
    }
    if (padHeightMm) commands.push(board(x, y + shapeHeight, thickness2, legHeight), board(x + shapeWidth - thickness2, y + shapeHeight, thickness2, legHeight));
    return commands;
  }
  function buildCombinaLocationCommands(group, selectedId, box2) {
    const width = Number(group?.width), height = Number(group?.height);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return [];
    const cells = (group.columns || []).flatMap((col) => col.cells || []).filter((cell) => !cell.empty && !cell.module?.empty);
    if (!cells.some((cell) => cell.module?.id === selectedId)) return [];
    const pad = 0.4;
    const scale = Math.min((box2.width - 2 * pad) / width, (box2.height - 2 * pad) / height);
    const originX = box2.x + (box2.width - width * scale) / 2;
    const originY = box2.y + (box2.height - height * scale) / 2;
    const commands = [];
    for (const cell of cells) {
      const x = Number(cell.x), y = Number(cell.y), w = Number(cell.width), h = Number(cell.height);
      if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w <= 0 || h <= 0 || x + w > width + 0.1 || y + h > height + 0.1) continue;
      const rectangle = { x: originX + x * scale, y: originY + y * scale, width: w * scale, height: h * scale };
      if (cell.module?.id === selectedId) commands.push({ type: "fill", color: "#171717", ...rectangle });
      commands.push({ type: "stroke", color: "#171717", lineWidth: 0.35, ...rectangle });
    }
    return commands.some((c) => c.type === "fill") ? commands : [];
  }
  function buildLabelCanvasModel(settings) {
    const config = getLabelFormatConfig(settings.format);
    const commands = [
      { type: "fill", color: "white", x: 0, y: 0, width: config.widthMm, height: config.heightMm }
    ];
    if (settings.format === "50x30") {
      commands.push(
        text2(settings.companyName, 25, 2.8, 44, 3.1, 1.8, { align: "center", weight: 500 }),
        text2(settings.projectName, 25, 7.5, 44, 7.4, 4, { align: "center", weight: 900 }),
        text2(settings.moduleName, 25, 16.2, 44, 4.4, 2.7, { align: "center", weight: 900 }),
        text2(settings.dimensions, 25, 22.1, 44, 2.8, 1.9, { align: "center", weight: 900 })
      );
      return { ...config, commands };
    }
    const shapeOptions = { materialThicknessMm: settings.materialThicknessMm, workingShelfGaps: settings.workingShelfGaps };
    const location = buildCombinaLocationCommands(settings.combinaLocation, settings.module?.id, { x: 54, y: 32, width: 40, height: 46 });
    if (location.length) {
      commands.push(
        text2(settings.companyName, 50, 4.5, 90, 5.4, 3.4, { align: "center", weight: 500 }),
        text2(settings.companyDescription, 50, 11, 90, 3.6, 2.3, { align: "center", weight: 500 }),
        text2(settings.projectName, 50, 16, 90, 13.5, 6, { align: "center", weight: 900 }),
        ...buildModuleShapeCommands(settings.module, { x: 6, y: 32, width: 40, height: 46 }, shapeOptions),
        ...location,
        text2(settings.moduleName, 50, 80, 90, 8, 4.8, { align: "center", weight: 900 }),
        text2(settings.dimensions, 50, 90, 90, 4.7, 3, { align: "center", weight: 900 })
      );
      return { ...config, commands };
    }
    const layout2 = getLabelLayoutClass(settings.module);
    if (layout2 === "label-tall") {
      commands.push(
        ...buildModuleShapeCommands(settings.module, { x: 7.5, y: 7.5, width: 22, height: 84 }, shapeOptions),
        text2(settings.companyName, 62, 8, 58, 7.2, 3.8, { align: "center", weight: 500 }),
        text2(settings.companyDescription, 62, 15.5, 58, 4.6, 2.6, { align: "center", weight: 500 }),
        text2(settings.projectName, 62, 32, 58, 18, 8, { align: "center", weight: 900 }),
        text2(settings.moduleName, 62, 51, 58, 10, 5.2, { align: "center", weight: 900 }),
        text2(settings.dimensions, 62, 64, 58, 4.7, 3, { align: "center", weight: 900 })
      );
    } else if (layout2 === "label-wide") {
      commands.push(
        text2(settings.companyName, 50, 6.5, 82, 7.2, 3.8, { align: "center", weight: 500 }),
        text2(settings.companyDescription, 50, 14, 82, 4.6, 2.6, { align: "center", weight: 500 }),
        ...buildModuleShapeCommands(settings.module, { x: 23, y: 24.5, width: 54, height: 25 }, shapeOptions),
        text2(settings.projectName, 50, 55, 78, 18, 8, { align: "center", weight: 900 }),
        text2(settings.moduleName, 50, 74, 78, 10, 5.2, { align: "center", weight: 900 }),
        text2(settings.dimensions, 50, 87, 78, 4.7, 3, { align: "center", weight: 900 })
      );
    } else {
      commands.push(
        text2(settings.companyName, 67, 9, 48, 7.2, 3.8, { align: "center", weight: 500 }),
        text2(settings.companyDescription, 67, 16.5, 48, 4.6, 2.6, { align: "center", weight: 500 }),
        ...buildModuleShapeCommands(settings.module, { x: 7.5, y: 41, width: 30, height: 42 }, shapeOptions),
        text2(settings.projectName, 67, 42, 48, 18, 8, { align: "center", weight: 900 }),
        text2(settings.moduleName, 67, 61, 48, 10, 5.2, { align: "center", weight: 900 }),
        text2(settings.dimensions, 67, 74, 48, 4.7, 3, { align: "center", weight: 900 })
      );
    }
    return { ...config, commands };
  }
  function buildNestingPlacementModuleName(placement) {
    const copies = positiveInteger(placement.moduleCopyCount, 1);
    const copy = Math.min(copies, positiveInteger(placement.moduleCopyIndex, 1));
    return `${placement.moduleId}${copies > 1 ? `-${copy}` : ""}`;
  }
  function getNestingPartLabelCategory(placement) {
    if (String(placement.detailId || "").startsWith("custom:")) return "C";
    if (placement.partName === "\u041F\u043E\u043B\u043A\u0430") return "S";
    if (placement.partGroup === DETAIL_GROUP_VERTICAL) return "V";
    return "H";
  }
  function buildNestingPartLabelPages(plan, projectName) {
    return [...plan?.sheets || []].sort((a, b) => a.sheetNo - b.sheetNo).flatMap((sheet) => {
      const positions = /* @__PURE__ */ new Map();
      return [...sheet.placements].sort((a, b) => a.column - b.column || a.y_mm - b.y_mm || a.x_mm - b.x_mm).map((placement) => {
        const columnPosition = (positions.get(placement.column) || 0) + 1;
        positions.set(placement.column, columnPosition);
        return {
          sheetNo: sheet.sheetNo,
          columnNo: placement.column + 1,
          columnPosition,
          projectName: String(projectName || "").trim() || "Untitled",
          moduleName: buildNestingPlacementModuleName(placement),
          category: getNestingPartLabelCategory(placement),
          dimensions: `${round1(placement.height_mm)}*${round1(placement.width_mm)}`
        };
      });
    });
  }
  function buildNestingLabelCanvasModel(label) {
    const config = LABEL_FORMATS["50x30"];
    return { ...config, commands: [
      { type: "fill", color: "white", x: 0, y: 0, width: config.widthMm, height: config.heightMm },
      { type: "stroke", color: "#050505", lineWidth: 0.45, x: 5.2, y: 9.1, width: 11.5, height: 11.5 },
      text2(label.category, 10.95, 10.25, 9.2, 8.3, 7, { align: "center", weight: 900 }),
      text2(label.projectName, 24, 3.6, 23.5, 4.2, 2.5, { weight: 500 }),
      text2(label.moduleName, 24, 10.1, 23.5, 6.5, 3.8, { weight: 900 }),
      text2(label.dimensions, 24, 20.2, 23.5, 4.6, 2.8, { weight: 500 })
    ] };
  }

  // src/exports/shelf-side-svg.js
  var escapeXml = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  function buildShelfSideSvg(module, project) {
    return boardSvg(`${module.id} \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u0430`, calculateShelfDrilling(module, project));
  }
  function buildDrillingFaceSvg(module, face) {
    return boardSvg(`${module.id} ${face.title}`, { ...face, points: face.points.map((point) => ({ ...point, x: faceX(face, point.x) })) });
  }
  var faceX = (face, x) => face.mirrored ? face.width - x : x;
  function renderDrillingFacePreview(face) {
    const size = Math.max(face.width * 1.9, face.height) / 100;
    const front = faceX(face, 0);
    const rows = [...new Set(face.points.map((point) => point.y))].sort((a, b) => a - b);
    let previous = -Infinity;
    const labels = rows.map((y) => {
      previous = Math.max(y, previous + size * 3);
      return `<path d="M${face.width} ${y}L${round1(face.width + size * 2)} ${round1(previous)}" fill="none" stroke="#8a8f92" stroke-width="${round1(size * 0.15)}"/><text x="${round1(face.width + size * 2.5)}" y="${round1(previous + size)}" font-size="${round1(size * 2.8)}">${y}</text>`;
    }).join("");
    return `<svg viewBox="${-size} ${-size} ${round1(face.width + size * 14)} ${round1(Math.max(face.height, previous + size) + size * 2)}" role="img" aria-label="${escapeXml(face.title)}">
    <rect width="${face.width}" height="${face.height}" fill="none" stroke="#2c241b" stroke-width="${round1(size * 0.25)}"/>
    <path d="M${front} 0V${face.height}" stroke="#2c241b" stroke-width="${round1(size)}"/>
    ${face.points.map((point) => `<circle cx="${round1(faceX(face, point.x))}" cy="${point.y}" r="${round1(Math.max(SHELF_HOLE_DIAMETER_MM / 2, size * 0.6))}" fill="none" stroke="${point.invalid ? "#c24141" : "#111"}" stroke-width="${round1(size * 0.25)}"/>`).join("")}
    ${labels}
  </svg>`;
  }
  function boardSvg(title, { width, height, points }) {
    const circles = points.map(
      (point) => `<circle cx="${round1(point.x)}" cy="${round1(point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" fill="none" stroke="#000" stroke-width="1" />`
    ).join("\n    ");
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
  <title>${escapeXml(title)}</title>
  <g id="CUT"><rect x="0" y="0" width="${width}" height="${height}" fill="none" stroke="#000" stroke-width="1" /></g>
  <g id="DRILL">
    ${circles}
  </g>
</svg>`;
  }

  // src/exports/nesting-dxf.js
  var layerColors = {
    "0": 7,
    CUT_OUTER: 1,
    CUT_INNER: 30,
    DRILL_SHELF: 5,
    DRILL_GUIDE: 3,
    POCKET_TANDEM: 6,
    INFO: 8,
    SHEET: 7
  };
  function corners(x, y, w, h, r) {
    if (!(w > 0 && h > 0 && r >= 0 && 2 * r <= Math.min(w, h))) {
      throw new Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u043A\u043E\u043D\u0442\u0443\u0440\u0430.");
    }
    const right = x + w, top = y + h;
    if (!r) return [[x, y], [right, y], [right, top], [x, top]];
    const arc = Math.tan(Math.PI / 8);
    return [
      [x + r, y],
      [right - r, y, arc],
      [right, y + r],
      [right, top - r, arc],
      [right - r, top],
      [x + r, top, arc],
      [x, top - r],
      [x, y + r, arc]
    ].filter((_, i) => i % 2 || (i % 4 === 0 ? w : h) > 2 * r);
  }
  function renderNestingDxf(sheet) {
    const out = [];
    let handle = 256;
    const id = () => (handle++).toString(16).toUpperCase();
    function emit(...values) {
      for (const value of values) {
        if (typeof value === "number" && !Number.isFinite(value)) throw new Error("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442\u044B \u0434\u0435\u0442\u0430\u043B\u0435\u0439.");
        out.push(typeof value === "number" ? Number(value.toFixed(12)) : value);
      }
    }
    function entity(type, layer, subclass) {
      emit(0, type, 5, id(), 100, "AcDbEntity", 8, layer, 100, subclass);
    }
    function rect(layer, x, y, w, h, radius = 0) {
      const vertices = corners(x, y, w, h, radius);
      entity("LWPOLYLINE", layer, "AcDbPolyline");
      emit(90, vertices.length, 70, 1);
      for (const [x2, y2, bulge] of vertices) {
        emit(10, x2, 20, y2);
        if (bulge) emit(42, bulge);
      }
    }
    const { width_mm: width, length_mm: length } = sheet;
    emit(
      0,
      "SECTION",
      2,
      "HEADER",
      9,
      "$ACADVER",
      1,
      "AC1015",
      9,
      "$INSUNITS",
      70,
      4,
      9,
      "$MEASUREMENT",
      70,
      1,
      9,
      "$EXTMIN",
      10,
      0,
      20,
      0,
      30,
      0,
      9,
      "$EXTMAX",
      10,
      width,
      20,
      length,
      30,
      0,
      0,
      "ENDSEC"
    );
    emit(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 5, id(), 100, "AcDbSymbolTable", 70, Object.keys(layerColors).length);
    for (const [layer, color2] of Object.entries(layerColors)) {
      emit(
        0,
        "LAYER",
        5,
        id(),
        100,
        "AcDbSymbolTableRecord",
        100,
        "AcDbLayerTableRecord",
        2,
        layer,
        70,
        0,
        62,
        color2,
        6,
        "CONTINUOUS"
      );
    }
    emit(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
    rect("SHEET", 0, 0, width, length);
    const holes = /* @__PURE__ */ new Map();
    for (const part of sheet.placements) {
      const { x_mm: x, y_mm: y, width_mm: w, height_mm: h, drillPoints = [], drillShapes = [] } = part;
      const bottom = length - y - h;
      const name2 = buildNestingPlacementModuleName(part).replace(/^m(?=\d)/, "M");
      if (part.rotated && (drillPoints.length || drillShapes.length)) {
        throw new Error(name2 + " \u2014 \u043E\u0442\u043A\u043B\u044E\u0447\u0438\u0442\u0435 \u043F\u043E\u0432\u043E\u0440\u043E\u0442 \u0434\u0435\u0442\u0430\u043B\u0435\u0439 \u0441 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u043E\u0439.");
      }
      rect("CUT_OUTER", x, bottom, w, h);
      for (const point of drillPoints) {
        const radius = SHELF_HOLE_DIAMETER_MM / 2;
        const dx = drillLocalX(part, point.x);
        if (dx < radius || dx > w - radius || point.y < radius || point.y > h - radius) {
          throw new Error(name2 + " \u2014 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0435 \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u043A\u0440\u0430\u0439 \u0434\u0435\u0442\u0430\u043B\u0438.");
        }
        const cx = x + dx, cy = length - y - point.y;
        const layer = point.kind === "guide" ? "DRILL_GUIDE" : "DRILL_SHELF";
        const key = cx.toFixed(5) + "," + cy.toFixed(5);
        if (holes.has(key)) {
          if (holes.get(key) !== layer) throw new Error(name2 + " \u2014 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043F\u043E\u043B\u043A\u0438 \u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439 \u0441\u043E\u0432\u043F\u0430\u0434\u0430\u044E\u0442.");
          continue;
        }
        holes.set(key, layer);
        entity("CIRCLE", layer, "AcDbCircle");
        emit(10, cx, 20, cy, 30, 0, 40, radius);
      }
      for (const shape of drillShapes) {
        if (shape.type !== "roundedRect") throw new Error(name2 + " \u2014 \u043D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u0430\u044F \u0444\u043E\u0440\u043C\u0430 \u043E\u0431\u0440\u0430\u0431\u043E\u0442\u043A\u0438.");
        const layer = part.blumTandemSide ? "POCKET_TANDEM" : "CUT_INNER";
        rect(layer, x + shape.x, length - y - shape.y - shape.height, shape.width, shape.height, shape.radius);
      }
      const label = name2.replace(/[^A-Za-z0-9_-]/g, "_") + getNestingPartLabelCategory(part);
      const size = Math.min(20, h / 3, w / (label.length + 2));
      entity("TEXT", "INFO", "AcDbText");
      emit(
        10,
        x + w / 2,
        20,
        bottom + h / 2,
        30,
        0,
        40,
        size,
        1,
        label,
        72,
        1,
        11,
        x + w / 2,
        21,
        bottom + h / 2,
        31,
        0,
        100,
        "AcDbText",
        73,
        2
      );
    }
    emit(0, "ENDSEC", 0, "EOF");
    return out.join("\r\n") + "\r\n";
  }

  // src/exports/nesting-svg.js
  var escapeXml2 = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  function mergeHorizontalCutSegments(segments) {
    const grouped = /* @__PURE__ */ new Map();
    segments.forEach((segment) => {
      const key = String(round1(segment.y));
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(segment);
    });
    const merged = [];
    grouped.forEach((sameY, key) => {
      sameY.sort((a, b) => a.x1 - b.x1).forEach((segment) => {
        const previous = merged.at(-1);
        if (previous && previous.y === clampNumber(key) && segment.x1 <= previous.x2 + 0.01) previous.x2 = Math.max(previous.x2, segment.x2);
        else merged.push({ ...segment, y: clampNumber(key) });
      });
    });
    return merged;
  }
  function getNestingPartCategory(placement) {
    if (String(placement.detailId || "").startsWith("custom:")) return "C";
    if (placement.partName === "\u041F\u043E\u043B\u043A\u0430") return "S";
    if (placement.partGroup === DETAIL_GROUP_VERTICAL) return "V";
    return "H";
  }
  function buildNestingPlacementLabel(placement, modules = []) {
    const dimensions = placement.rotated ? `${round1(placement.width_mm)}*${round1(placement.height_mm)}` : `${round1(placement.height_mm)}*${round1(placement.width_mm)}`;
    if (placement.partGroup === DETAIL_GROUP_DRAWER) {
      const fallback = modules.find((module) => module.id === placement.moduleId);
      const moduleWidth = round1(Math.max(0, clampNumber(placement.moduleWidth_mm, fallback?.width_mm || 0)));
      return `D-${moduleWidth} \xB7 ${dimensions}`;
    }
    const copyCount = positiveInteger(placement.moduleCopyCount, 1);
    const copyIndex = Math.min(copyCount, positiveInteger(placement.moduleCopyIndex, 1));
    const moduleName = `${placement.moduleId}${copyCount > 1 ? `-${copyIndex}` : ""}`;
    return `${getNestingPartCategory(placement)} \xB7 ${moduleName} \xB7 ${dimensions}`;
  }
  function buildPreviewLabel(placement) {
    const { width_mm: width, height_mm: height, x_mm, y_mm } = placement;
    const moduleName = buildNestingPlacementModuleName(placement).replace(/^m(?=\d)/, "M");
    const code = moduleName + getNestingPartLabelCategory(placement);
    const dimensions = placement.rotated ? `${round1(width)} \xD7 ${round1(height)}` : `${round1(height)} \xD7 ${round1(width)}`;
    const vertical = width < 240 && height > width * 1.25;
    const length = (vertical ? height : width) * 0.88;
    const breadth = (vertical ? width : height) * 0.84;
    const size = Math.min(64, length / (code.length * 0.9), breadth / 1.1);
    const subSize = Math.min(size * 0.58, length / (dimensions.length * 0.62));
    const showSize = breadth >= 85 && subSize >= 14;
    const font = showSize ? Math.min(size, (breadth - subSize) / 1.2) : size;
    const transform = `translate(${round1(x_mm + width / 2)} ${round1(y_mm + height / 2)})${vertical ? " rotate(-90)" : ""}`;
    return `<g class="nest-preview-code" transform="${transform}">
    <text y="${showSize ? -round1(subSize * 0.62) : 0}" font-size="${round1(font)}" font-weight="800">${escapeXml2(code)}</text>
    ${showSize ? `<text y="${round1(font * 0.6)}" font-size="${round1(subSize)}">${dimensions}</text>` : ""}
  </g>`;
  }
  function buildLabelSvg(placement, modules) {
    const label = buildNestingPlacementLabel(placement, modules);
    const narrow = placement.width_mm < 240;
    const availableLength = narrow ? placement.height_mm : placement.width_mm;
    const fontSize = round1(Math.max(32, Math.min(52, availableLength / Math.max(1, label.length * 0.56))));
    const centerX = round1(placement.x_mm + placement.width_mm / 2);
    const centerY = round1(placement.y_mm + placement.height_mm / 2);
    const transform = narrow ? ` transform="rotate(90 ${centerX} ${centerY})"` : "";
    return `<text class="nest-label" x="${centerX}" y="${centerY}" font-size="${fontSize}"${transform}>${escapeXml2(label)}</text>`;
  }
  function buildWorkContour(item2, attributes = "") {
    return `<rect class="nest-work-contour"${attributes} x="${item2.x_mm}" y="${item2.y_mm}" width="${item2.width_mm}" height="${item2.height_mm}" />`;
  }
  function renderLegacyNestingSvg(sheet, options = {}) {
    const showLabels = options.showLabels !== false;
    const declaration = options.xmlDeclaration === false ? "" : `<?xml version="1.0" encoding="UTF-8"?>
`;
    const nestedPosition = options.nested ? ` x="${clampNumber(options.x, 0)}" y="${clampNumber(options.y, 0)}"` : "";
    const physicalUnit = options.nested ? "" : "mm";
    const groupSpacing = sheet.groupSpacing_mm ?? sheet.toolDiameter_mm;
    const groupSpacingHalf = groupSpacing / 2;
    const usableLeft = sheet.marginLeft_mm;
    const occupiedWidth = sheet.columnCount * sheet.depth_mm + Math.max(0, sheet.columnCount - 1) * groupSpacing;
    const usableRight = Math.min(sheet.width_mm - sheet.marginRight_mm, usableLeft + occupiedWidth);
    const contourTop = Math.max(0, Math.min(...sheet.placements.map((placement) => placement.y_mm)));
    const contourBottom = Math.min(sheet.length_mm, Math.max(...sheet.placements.map((placement) => placement.y_mm + placement.height_mm)));
    const horizontalSegments = mergeHorizontalCutSegments((sheet.freeLayout ? [] : sheet.placements.filter((placement) => placement.column !== -1)).map((placement) => ({
      y: Math.min(sheet.length_mm - sheet.marginBottom_mm, placement.y_mm + placement.height_mm + groupSpacingHalf),
      x1: Math.max(usableLeft, placement.x_mm - groupSpacingHalf),
      x2: Math.min(usableRight, placement.x_mm + placement.width_mm + groupSpacingHalf)
    }))).filter((segment) => segment.y < contourBottom - 0.01).map((segment) => ({
      ...segment,
      x1: Math.max(0, segment.x1 - 10),
      x2: Math.min(sheet.width_mm, segment.x2 + 10)
    }));
    const pieceRects = sheet.placements.map((placement) => `

    ${showLabels ? buildLabelSvg(placement, options.modules || []) : ""}
  `).join("");
    const workContours = sheet.placements.map((item2) => buildWorkContour(item2)).join("");
    const drillCircles = sheet.placements.flatMap((placement) => (placement.drillPoints || []).map(
      (point) => `<circle class="nest-drill" cx="${round1(placement.x_mm + drillLocalX(placement, point.x))}" cy="${round1(placement.y_mm + point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" />`
    )).join("");
    const drillSlots = sheet.placements.flatMap((placement) => (placement.drillShapes || []).map(
      (shape) => shape.type === "roundedRect" ? `<rect class="nest-drill" x="${round1(placement.x_mm + shape.x)}" y="${round1(placement.y_mm + shape.y)}" width="${round1(shape.width)}" height="${round1(shape.height)}" rx="${round1(shape.radius)}" ry="${round1(shape.radius)}" />` : ""
    )).join("");
    const horizontalLines = horizontalSegments.map((line2) => `<line class="nest-cut" x1="${round1(line2.x1)}" y1="${round1(line2.y)}" x2="${round1(line2.x2)}" y2="${round1(line2.y)}" />`).join("");
    const verticalLines = Array.from({ length: Math.max(0, sheet.columnCount - 1) }, (_, index) => {
      const x = round1(usableLeft + (index + 1) * sheet.depth_mm + index * groupSpacing + groupSpacingHalf);
      return `<line class="nest-cut" x1="${x}" y1="${round1(Math.max(0, contourTop - 10))}" x2="${x}" y2="${round1(Math.min(sheet.length_mm, contourBottom + 10))}" />`;
    }).join("");
    return `${declaration}<svg xmlns="http://www.w3.org/2000/svg"${nestedPosition} width="${sheet.width_mm}${physicalUnit}" height="${sheet.length_mm}${physicalUnit}" viewBox="0 0 ${sheet.width_mm} ${sheet.length_mm}">
  <style>
    .nest-sheet { fill: none; stroke: #2C241B; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-work-contour { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-piece { fill: none; stroke: #4EA1FF; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-cut { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-drill { fill: none; stroke: #111; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-label { fill: #2c241b; stroke: white; stroke-width: 7; paint-order: stroke fill; font-family: Arial, sans-serif; font-weight: 800; text-anchor: middle; dominant-baseline: central; }
  </style>
  <g id="sheet"><rect class="nest-sheet" x="0" y="0" width="${sheet.width_mm}" height="${sheet.length_mm}" /></g>
  <g id="work-contour">${workContours}</g>
  <g id="pieces">${pieceRects}</g>
  <g id="DRILL">${drillCircles}${drillSlots}</g>
  <g id="cut-lines">${verticalLines}${horizontalLines}</g>
</svg>`;
  }
  var DEFAULT_NESTING_EXPORT_LAYERS = Object.freeze({
    sheetBoundary: true,
    externalContours: true,
    separationLines: true,
    individualContours: false,
    drilling: true,
    labels: false
  });
  function normalizeNestingExportLayers(value) {
    const source = value && typeof value === "object" ? value : {};
    return {
      sheetBoundary: source.sheetBoundary !== false,
      externalContours: source.externalContours !== false,
      separationLines: source.separationLines !== false,
      individualContours: source.individualContours === true,
      drilling: source.drilling !== false,
      labels: source.labels === true
    };
  }
  function withoutNestingCutLines(value) {
    return { ...normalizeNestingExportLayers(value), externalContours: false, separationLines: false, individualContours: false };
  }
  function buildDrillMarkup(placement) {
    const points = (placement.drillPoints || []).map((point) => `<circle class="nest-drill" cx="${round1(placement.x_mm + drillLocalX(placement, point.x))}" cy="${round1(placement.y_mm + point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" />`);
    const shapes = (placement.drillShapes || []).map((shape) => shape.type === "roundedRect" ? `<rect class="nest-drill" x="${round1(placement.x_mm + shape.x)}" y="${round1(placement.y_mm + shape.y)}" width="${round1(shape.width)}" height="${round1(shape.height)}" rx="${round1(shape.radius)}" ry="${round1(shape.radius)}" />` : "");
    return [...points, ...shapes].join("");
  }
  function buildIndividualRect(placement) {
    return `<rect class="nest-piece" x="${placement.x_mm}" y="${placement.y_mm}" width="${placement.width_mm}" height="${placement.height_mm}" />`;
  }
  var PREVIEW_TONES = {
    vertical: "#eef9f0",
    horizontal: "#edf4ff",
    shelf: "#fbeef6",
    drawer: "#fff0df",
    custom: "#f1eee8"
  };
  function previewTone(placement) {
    if (placement.partGroup === DETAIL_GROUP_DRAWER) return PREVIEW_TONES.drawer;
    if (String(placement.detailId || "").startsWith("custom:")) return PREVIEW_TONES.custom;
    if (placement.partName === "\u041F\u043E\u043B\u043A\u0430") return PREVIEW_TONES.shelf;
    if (placement.partGroup === DETAIL_GROUP_VERTICAL) return PREVIEW_TONES.vertical;
    return PREVIEW_TONES.horizontal;
  }
  function buildPreviewFill(placement) {
    return `<rect class="nest-tone" x="${placement.x_mm}" y="${placement.y_mm}" width="${placement.width_mm}" height="${placement.height_mm}" fill="${previewTone(placement)}" />`;
  }
  var FACE_EDGE_INSET_MM = 4;
  function buildFaceEdge(placement) {
    if (placement.partGroup === DETAIL_GROUP_DRAWER) return "";
    const farSide = isMirroredSidePart(placement);
    const inset = FACE_EDGE_INSET_MM;
    if (placement.rotated) {
      const y = farSide ? placement.y_mm + placement.height_mm - inset : placement.y_mm + inset;
      return `<line class="nest-face" x1="${round1(placement.x_mm + inset)}" y1="${round1(y)}" x2="${round1(placement.x_mm + placement.width_mm - inset)}" y2="${round1(y)}" />`;
    }
    const x = farSide ? placement.x_mm + placement.width_mm - inset : placement.x_mm + inset;
    return `<line class="nest-face" x1="${round1(x)}" y1="${round1(placement.y_mm + inset)}" x2="${round1(x)}" y2="${round1(placement.y_mm + placement.height_mm - inset)}" />`;
  }
  function renderStructuredNestingSvg(sheet, options) {
    const layers = normalizeNestingExportLayers(options.layers);
    const preview = options.preview === true;
    const previewStyle = preview ? `
    .nest-tone { stroke: none; }
    .nest-preview-code { font-family: Arial, sans-serif; fill: #191d22; stroke: white; stroke-width: 0.08em; paint-order: stroke fill; text-anchor: middle; dominant-baseline: central; }
    .nest-face { fill: none; stroke: #2c241b; stroke-width: 6; stroke-linecap: round; }` : "";
    const modules = options.modules || [];
    const declaration = options.xmlDeclaration === false ? "" : `<?xml version="1.0" encoding="UTF-8"?>
`;
    const nestedPosition = options.nested ? ` x="${clampNumber(options.x, 0)}" y="${clampNumber(options.y, 0)}"` : "";
    const physicalUnit = options.nested ? "" : "mm";
    const groupSpacing = sheet.groupSpacing_mm ?? sheet.toolDiameter_mm;
    const groupSpacingHalf = groupSpacing / 2;
    const compoundGroups = sheet.compoundGroups || [];
    const groupedIds = new Set(compoundGroups.flatMap((group) => group.members.map((member) => member.compoundGroupId)));
    const singles = sheet.placements.map((placement, index) => ({ placement, index })).filter(({ placement }) => !groupedIds.has(placement.compoundGroupId));
    const usableLeft = sheet.marginLeft_mm;
    const occupiedWidth = sheet.columnCount * sheet.depth_mm + Math.max(0, sheet.columnCount - 1) * groupSpacing;
    const usableRight = Math.min(sheet.width_mm - sheet.marginRight_mm, usableLeft + occupiedWidth);
    const contourTop = Math.max(0, Math.min(...sheet.placements.map((placement) => placement.y_mm)));
    const contourBottom = Math.min(sheet.length_mm, Math.max(...sheet.placements.map((placement) => placement.y_mm + placement.height_mm)));
    const contour = buildWorkContour;
    const pieceGroups = singles.map(({ placement, index }) => {
      const parts = [
        preview ? buildPreviewFill(placement) : "",
        layers.externalContours ? contour(placement) : "",
        layers.individualContours && !layers.externalContours ? buildIndividualRect(placement) : "",
        layers.drilling ? buildDrillMarkup(placement) : "",
        preview ? buildFaceEdge(placement) : "",
        preview ? buildPreviewLabel(placement) : layers.labels ? buildLabelSvg(placement, modules) : ""
      ].join("");
      return `<g id="piece-${index}" data-detail-id="${escapeXml2(placement.detailId || "")}">${parts}</g>`;
    }).join("");
    const compoundGroupMarkup = compoundGroups.map((group) => {
      const outer = layers.externalContours ? contour(group, ` data-compound-group="${escapeXml2(group.id)}" data-members="${group.memberCount}"`) : "";
      const members = group.members.map((member) => [
        preview ? buildPreviewFill(member) : "",
        layers.individualContours ? buildIndividualRect(member) : "",
        layers.drilling ? buildDrillMarkup(member) : "",
        preview ? buildFaceEdge(member) : "",
        preview ? buildPreviewLabel(member) : layers.labels ? buildLabelSvg(member, modules) : ""
      ].join("")).join("");
      const separators = layers.separationLines ? group.separators.map(
        (line2) => line2.orientation === "vertical" ? `<line class="nest-separation" x1="${line2.x_mm}" y1="${line2.y1_mm}" x2="${line2.x_mm}" y2="${line2.y2_mm}" />` : `<line class="nest-separation" x1="${line2.x1_mm}" y1="${line2.y_mm}" x2="${line2.x2_mm}" y2="${line2.y_mm}" />`
      ).join("") : "";
      return `<g id="${escapeXml2(group.id)}" data-compound-group="${escapeXml2(group.id)}" data-members="${group.memberCount}">${outer}${members}${separators}</g>`;
    }).join("");
    const groupsById = new Map(compoundGroups.map((group) => [group.id, group]));
    const cutBoundaryPlacements = sheet.freeLayout ? [] : sheet.placements.filter((placement) => placement.column !== -1).filter((placement) => !placement.compoundGroupId || placement.compoundMemberIndex === placement.compoundMemberCount).map((placement) => placement.compoundGroupId ? groupsById.get(placement.compoundGroupId) || placement : placement);
    const horizontalSegments = layers.separationLines ? mergeHorizontalCutSegments(cutBoundaryPlacements.map((placement) => ({
      y: Math.min(sheet.length_mm - sheet.marginBottom_mm, placement.y_mm + placement.height_mm + groupSpacingHalf),
      x1: Math.max(usableLeft, placement.x_mm - groupSpacingHalf),
      x2: Math.min(usableRight, placement.x_mm + placement.width_mm + groupSpacingHalf)
    }))).filter((segment) => segment.y < contourBottom - 0.01).map((segment) => ({
      ...segment,
      x1: Math.max(0, segment.x1 - 10),
      x2: Math.min(sheet.width_mm, segment.x2 + 10)
    })) : [];
    const horizontalLines = horizontalSegments.map((line2) => `<line class="nest-cut" x1="${round1(line2.x1)}" y1="${round1(line2.y)}" x2="${round1(line2.x2)}" y2="${round1(line2.y)}" />`).join("");
    const verticalLines = layers.separationLines ? Array.from({ length: Math.max(0, sheet.columnCount - 1) }, (_, index) => {
      const x = round1(usableLeft + (index + 1) * sheet.depth_mm + index * groupSpacing + groupSpacingHalf);
      return `<line class="nest-cut" x1="${x}" y1="${round1(Math.max(0, contourTop - 10))}" x2="${x}" y2="${round1(Math.min(sheet.length_mm, contourBottom + 10))}" />`;
    }).join("") : "";
    const metadata = escapeXml2(JSON.stringify(sheet.placements.map((placement) => ({ detailId: placement.detailId, moduleId: placement.moduleId, compoundGroupId: placement.compoundGroupId || null, memberIndex: placement.compoundMemberIndex || null }))));
    const sheetBoundary = layers.sheetBoundary ? `<rect class="nest-sheet" x="0" y="0" width="${sheet.width_mm}" height="${sheet.length_mm}" />` : "";
    return `${declaration}<svg xmlns="http://www.w3.org/2000/svg"${nestedPosition} width="${sheet.width_mm}${physicalUnit}" height="${sheet.length_mm}${physicalUnit}" viewBox="0 0 ${sheet.width_mm} ${sheet.length_mm}">
  <style>
    .nest-sheet { fill: none; stroke: #2C241B; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-work-contour { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-piece { fill: none; stroke: #4EA1FF; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-separation { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-cut { fill: none; stroke: #E40135; stroke-width: ${options.preview ? 1 : 0.01}; }
    .nest-drill { fill: none; stroke: #111; stroke-width: ${options.preview ? 1 : 0.01}; }${previewStyle}
    .nest-label { fill: #2c241b; stroke: white; stroke-width: 7; paint-order: stroke fill; font-family: Arial, sans-serif; font-weight: 800; text-anchor: middle; dominant-baseline: central; }
  </style>
  <metadata id="member-metadata">${metadata}</metadata>
  <g id="sheet">${sheetBoundary}</g>
  <g id="internal-cuts">${verticalLines}${horizontalLines}</g>
  ${pieceGroups}
  ${compoundGroupMarkup}
</svg>`;
  }
  function renderNestingSvg(sheet, options = {}) {
    if (!options.preview && !options.layers && !(sheet.compoundGroups || []).length) return renderLegacyNestingSvg(sheet, options);
    return renderStructuredNestingSvg(sheet, options);
  }
  function renderCombinedNestingSvg(plan, options = {}) {
    const gap2 = 20;
    const width = Math.max(1, ...plan.sheets.map((sheet) => sheet.width_mm));
    const height = plan.sheets.reduce((sum, sheet) => sum + sheet.length_mm, 0) + Math.max(0, plan.sheets.length - 1) * gap2;
    let offsetY = 0;
    const sheets = plan.sheets.map((sheet) => {
      const svg = renderNestingSvg(sheet, { showLabels: false, xmlDeclaration: false, nested: true, x: 0, y: offsetY, modules: options.modules, layers: options.layers });
      offsetY += sheet.length_mm + gap2;
      return svg;
    }).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
${sheets}
</svg>`;
  }

  // src/exports/sheet-parts-svg.js
  var escapeXml3 = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  var SHEET_STYLE = `
    .part-sheet { fill: none; stroke: #2C241B; stroke-width: 0.01; }
    .part-contour { fill: none; stroke: #E40135; stroke-width: 0.01; }
    .part-drill { fill: none; stroke: #111; stroke-width: 0.01; }`;
  function renderPartGroup(placement, index) {
    const detailId = escapeXml3(placement.detailId || "");
    const contour = `<rect class="part-contour" x="${round1(placement.x_mm)}" y="${round1(placement.y_mm)}" width="${round1(placement.width_mm)}" height="${round1(placement.height_mm)}" />`;
    const points = (placement.drillPoints || []).map(
      (point) => `<circle class="part-drill" cx="${round1(placement.x_mm + drillLocalX(placement, point.x))}" cy="${round1(placement.y_mm + point.y)}" r="${SHELF_HOLE_DIAMETER_MM / 2}" />`
    ).join("");
    const shapes = (placement.drillShapes || []).map(
      (shape) => shape.type === "roundedRect" ? `<rect class="part-drill" x="${round1(placement.x_mm + shape.x)}" y="${round1(placement.y_mm + shape.y)}" width="${round1(shape.width)}" height="${round1(shape.height)}" rx="${round1(shape.radius)}" ry="${round1(shape.radius)}" />` : ""
    ).join("");
    return `<g class="part" id="part-${index + 1}" data-detail-id="${detailId}" data-module-id="${escapeXml3(placement.moduleId || "")}" data-part-name="${escapeXml3(placement.partName || "")}">${contour}${points}${shapes}</g>`;
  }
  function renderSheetPartsSvg(sheet, options = {}) {
    const declaration = options.xmlDeclaration === false ? "" : `<?xml version="1.0" encoding="UTF-8"?>
`;
    const nestedPosition = options.nested ? ` x="${round1(options.x || 0)}" y="${round1(options.y || 0)}"` : "";
    const physicalUnit = options.nested ? "" : "mm";
    const boundary = `<rect class="part-sheet" x="0" y="0" width="${sheet.width_mm}" height="${sheet.length_mm}" />`;
    const parts = sheet.placements.map((placement, index) => renderPartGroup(placement, index)).join("");
    return `${declaration}<svg xmlns="http://www.w3.org/2000/svg"${nestedPosition} width="${sheet.width_mm}${physicalUnit}" height="${sheet.length_mm}${physicalUnit}" viewBox="0 0 ${sheet.width_mm} ${sheet.length_mm}">
  <style>${SHEET_STYLE}
  </style>
  <g id="sheet">${boundary}</g>
  <g id="parts">${parts}</g>
</svg>`;
  }

  // src/exports/pdf-encoder.js
  var formatPdfNumber = (value) => Number(value.toFixed(3)).toString();
  function encodeJpegPagesPdf(pages) {
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [];
    let byteLength = 0;
    const objectCount = 2 + pages.length * 3;
    const push = (chunk) => {
      const bytes2 = typeof chunk === "string" ? encoder.encode(chunk) : chunk;
      chunks.push(bytes2);
      byteLength += bytes2.length;
    };
    const writeObject = (number3, writer) => {
      offsets[number3] = byteLength;
      push(`${number3} 0 obj
`);
      writer();
      push("\nendobj\n");
    };
    const pageObject = (index) => 3 + index * 3;
    push("%PDF-1.4\n%CabPhp labels\n");
    writeObject(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
    writeObject(2, () => push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${pageObject(index)} 0 R`).join(" ")}] >>`));
    pages.forEach((page, index) => {
      const pageNo = pageObject(index);
      const contentNo = pageNo + 1;
      const imageNo = pageNo + 2;
      const width = formatPdfNumber(page.widthPt);
      const height = formatPdfNumber(page.heightPt);
      const imageName = `Im${index + 1}`;
      const content = `q
${width} 0 0 ${height} 0 0 cm
/${imageName} Do
Q
`;
      writeObject(pageNo, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /ProcSet [/PDF /ImageC] /XObject << /${imageName} ${imageNo} 0 R >> >> /Contents ${contentNo} 0 R >>`));
      writeObject(contentNo, () => push(`<< /Length ${encoder.encode(content).length} >>
stream
${content}endstream`));
      writeObject(imageNo, () => {
        push(`<< /Type /XObject /Subtype /Image /Width ${page.imageWidth} /Height ${page.imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.imageBytes.length} >>
stream
`);
        push(page.imageBytes);
        push("\nendstream");
      });
    });
    const xrefOffset = byteLength;
    push(`xref
0 ${objectCount + 1}
0000000000 65535 f 
`);
    for (let number3 = 1; number3 <= objectCount; number3 += 1) push(`${String(offsets[number3]).padStart(10, "0")} 00000 n 
`);
    push(`trailer
<< /Size ${objectCount + 1} /Root 1 0 R >>
startxref
${xrefOffset}
%%EOF`);
    return new Blob(chunks, { type: "application/pdf" });
  }

  // src/exports/project-drilling-pages.js
  function singleCabinetGroup(module) {
    const base = moduleSupportHeight(module);
    const height = round1(module.height_mm + base);
    return {
      name: module.id,
      width: module.width_mm,
      height,
      depth: module.depth_mm,
      defaultDepth: module.depth_mm,
      modules: [module],
      columns: [{ x: 0, width: module.width_mm, height, cells: [{
        module,
        x: 0,
        y: 0,
        width: module.width_mm,
        height,
        bodyHeight: module.height_mm,
        base_mm: base
      }] }]
    };
  }
  function renderProjectDrillingPages(project, { geometry, selected = true } = {}) {
    if (!selected) return "";
    const combinations = collectCombinas(project.modules, project.combinaVoids);
    const grouped = new Set(combinations.flatMap((group) => group.modules.map((m) => m.id)));
    const groups2 = [...combinations, ...project.modules.filter((m) => !grouped.has(m.id)).map(singleCabinetGroup)];
    const pages = [];
    for (const group of groups2) {
      const data = /* @__PURE__ */ new Map();
      const warnings = [];
      for (const module of group.modules) {
        if (!moduleSupportsShelves(module)) continue;
        const d = calculateShelfDrilling(module, project);
        data.set(module.id, d);
        if (d.hangerError || d.guidePatternError || d.points.some((p) => p.invalid))
          warnings.push(`${module.id}: ${d.hangerError || d.guidePatternError || "\u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u0437\u0430 \u043F\u0440\u0435\u0434\u0435\u043B\u0430\u043C\u0438 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B."}`);
        warnings.push(...[drawerSectionProblem(module), ...sectionShelfProblems(module, project)].filter(Boolean).map((problem) => `${module.id}: ${problem}`));
      }
      if (!warnings.length && !group.modules.some(hasSectionShelves) && ![...data.values()].some((d) => d.marksTop.length || d.points.some((p) => ["guide", "hanger"].includes(p.kind)))) continue;
      const drawing = renderCombinaSvg(group, {
        thickness: project.materialThickness_mm,
        drillingSheet: true,
        geometry: (m) => {
          let shape;
          try {
            shape = geometry?.(m);
          } catch {
          }
          const drilling = data.get(m.id);
          return { ...shape, ...drilling && !shape ? { shelves: drilling.marksTop.map((y) => round1(y - 5)) } : {}, drilling };
        }
      });
      pages.push(`<section class="pdf-page pdf-combina-page pdf-drilling-page"><div class="pdf-page-head" style="margin-bottom:3mm"><div><div class="pdf-kicker">\u041F\u0440\u0438\u0441\u0430\u0434\u043E\u0447\u043D\u044B\u0439 \u043B\u0438\u0441\u0442 \xB7 \u0432\u0438\u0434 \u0441\u043F\u0435\u0440\u0435\u0434\u0438</div><h1>${escapeHtml(group.name)}</h1></div></div>
      <div style="font-size:11px;line-height:1.5;margin-bottom:2mm"><strong>\u2193</strong> \u041F\u043E\u043B\u043A\u0438: \u043E\u0442 \u0432\u0435\u0440\u0445\u043D\u0435\u0433\u043E \u0442\u043E\u0440\u0446\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B \u0434\u043E \u0446\u0435\u043D\u0442\u0440\u0430 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F. <strong>\u041D \u2191</strong> \u041D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435: \u043E\u0442 \u043D\u0438\u0436\u043D\u0435\u0433\u043E \u0442\u043E\u0440\u0446\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B \u0434\u043E \u043E\u0441\u0438 (\u0431\u0435\u0437 \u043D\u043E\u0436\u0435\u043A). <strong>\u0428 \u2193</strong> \u0428\u0442\u0430\u043D\u0433\u0430: \u043E\u0442 \u0432\u0435\u0440\u0445\u043D\u0435\u0433\u043E \u0442\u043E\u0440\u0446\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B, \u043F\u043E \u0446\u0435\u043D\u0442\u0440\u0443 \u0433\u043B\u0443\u0431\u0438\u043D\u044B. \u0412\u0441\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u0432 \u043C\u043C.<br>\u0414\u043B\u044F \u043F\u043E\u043B\u043E\u043A \u0441 \u0442\u0440\u0435\u043C\u044F \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F\u043C\u0438: \u0441\u0440\u0435\u0434\u043D\u0435\u0435 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0435 \u0438 \xB1${SHELF_HOLE_VERTICAL_OFFSET_MM} \u043C\u043C. \u0413\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430\u043B\u044C\u043D\u0430\u044F \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u2014 \u043D\u0430 \u0447\u0435\u0440\u0442\u0435\u0436\u0435 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B.</div>
      ${warnings.length ? `<div class="pdf-drill-note pdf-drill-warning">${warnings.map(escapeHtml).join("<br>")}</div>` : ""}
      <div class="pdf-combina-drawing">${drawing}</div></section>`);
    }
    return pages.join("") || '<section class="pdf-page pdf-drilling-page"><h1>\u041F\u0440\u0438\u0441\u0430\u0434\u043E\u0447\u043D\u044B\u0439 \u043B\u0438\u0441\u0442</h1><p>\u0412 \u043F\u0440\u043E\u0435\u043A\u0442\u0435 \u043D\u0435\u0442 \u0437\u0430\u0434\u0430\u043D\u043D\u043E\u0439 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0438 \u043F\u043E\u043B\u043E\u043A, \u0448\u0442\u0430\u043D\u0433 \u0438\u043B\u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445.</p></section>';
  }

  // src/exports/project-pdf-html.js
  var escapeHtml2 = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  var groups = /* @__PURE__ */ new Set([DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_VERTICAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER]);
  var normalizeGroup4 = (value) => groups.has(value) ? value : DETAIL_GROUP_OTHER;
  function groupLayouts(layouts) {
    const result = [];
    layouts.forEach((layout2) => {
      const signature2 = JSON.stringify({
        material: layout2.material,
        stripWidth_mm: layout2.stripWidth_mm,
        usableLength_mm: layout2.usableLength_mm,
        cuts: layout2.cuts.map((cut) => ({ cutLength_mm: cut.cutLength_mm, partGroup: cut.partGroup })),
        leftover_mm: layout2.leftover_mm
      });
      const existing = result.find((group) => group.signature === signature2);
      if (existing) {
        existing.count += 1;
        existing.endStripNo = layout2.stripNo;
      } else {
        result.push({ signature: signature2, count: 1, startStripNo: layout2.stripNo, endStripNo: layout2.stripNo, layout: layout2 });
      }
    });
    return result;
  }
  var styles = `
      @page { size: A4; margin: 12mm; }
      * { box-sizing: border-box; }
      body { margin: 0; color: #221b14; font-family: Arial, sans-serif; }
      .pdf-page { page-break-after: always; break-after: page; }
      .pdf-page:last-child { page-break-after: auto; break-after: auto; }
      .pdf-page-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; margin-bottom: 10mm; }
      .pdf-kicker { font-size: 11px; color: #7b6f62; text-transform: uppercase; letter-spacing: .12em; margin-bottom: 2mm; }
      h1 { margin: 0; font-size: 22px; }
      h2 { margin: 0 0 4mm; font-size: 14px; }
      .pdf-side-note { font-size: 12px; color: #7b6f62; }
      .pdf-combina-drawing svg { display:block; width:100%; height:210mm; }
      .pdf-module-head { margin-bottom: 4mm; }
      .pdf-module-meta { display: flex; flex-wrap: wrap; gap: 1.5mm 5mm; margin: 0 0 5mm; font-size: 12px; }
      .pdf-module-meta span { white-space: nowrap; }
      .pdf-module-figures { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5mm; margin-bottom: 4mm; break-inside: avoid; }
      .pdf-module-figures-single { grid-template-columns: minmax(0, 100mm); }
      .pdf-module-figures figure { margin: 0; min-width: 0; padding: 3mm; border: 1px solid #d9d0c3; border-radius: 3mm; }
      .pdf-module-figures figcaption { margin-bottom: 2mm; font-weight: 700; font-size: 12px; }
      .pdf-module-figures svg { display: block; width: 100%; height: 106mm; color: #221b14; }
      .pdf-module-figures .module-iso + * { font-size: 10px; margin: 1mm 0 0; }
      .pdf-drill-note { margin: 0 0 3mm; font-size: 11px; }
      .pdf-drill-warning { color: #a41e20; }
      .pdf-dual-table { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; align-items: start; }
      .pdf-module-tables h2 { margin: 0 0 2mm; font-size: 13px; break-after: avoid; }
      .pdf-module-tables > div { margin-bottom: 4mm; }
      .pdf-table { width: 100%; border-collapse: collapse; border: 1px solid #d9d0c3; }
      .pdf-table th, .pdf-table td { border-bottom: 1px solid #eee5d7; padding: 2.5mm 3mm; text-align: left; font-size: 11px; }
      .pdf-table th { background: #f5efe5; font-weight: 700; }
      .pdf-table tr { break-inside: avoid; }
      .pdf-table tr:last-child td { border-bottom: none; }
      .pdf-module-tables .pdf-table th, .pdf-module-tables .pdf-table td { padding: 1.4mm 2mm; }
      .pdf-strip-row { border: 1px solid #d9d0c3; border-radius: 4mm; padding: 4mm; margin-bottom: 4mm; }
      .pdf-strip-title { font-size: 12px; font-weight: 700; margin-bottom: 3mm; }
      .pdf-chip-row { display: flex; gap: 2.5mm; flex-wrap: wrap; align-items: center; }
      .pdf-chip { display: inline-flex; align-items: center; justify-content: center; min-height: 10mm; padding: 0 4mm; border-radius: 4mm; font-size: 12px; font-weight: 700; }
      .pdf-chip-vertical { border: 1px solid #55b768; color: #2d9441; }
      .pdf-chip-horizontal { border: 1px solid #4b82d8; color: #1f65c8; }
      .pdf-chip-drawer { border: 1px solid #d58a35; color: #98510f; }
      .pdf-chip-other { border: 1px solid #a9a29a; color: #62584e; }
      .pdf-chip-rest { border: 1px dashed #dd5847; color: #d94131; }
      .pdf-chip-sep { font-size: 14px; color: #52463a; }
      .pdf-chip-copy { font-size: 18px; font-weight: 700; }
      .pdf-section-gap { margin-top: 8mm; }
      .pdf-footer-note { margin-top: 5mm; color: #7b6f62; font-size: 11px; }`;
  function renderProjectModulePdfPage({ module, moduleSvg, sideSvg = "", locationSvg = "", drilling, gaps = [], supportsShelves, supportsPartitions }) {
    const dimension2 = (value) => `${round1(value)} \u043C\u043C`;
    const table = (title, headings, rows) => rows.length ? `<div>
    <h2>${title}</h2><table class="pdf-table"><thead><tr>${headings.map((x) => `<th>${x}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((row) => `<tr>${row.map((x) => `<td>${escapeHtml2(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>
  </div>` : "";
    const gapTable = table("\u0417\u0430\u0437\u043E\u0440\u044B", ["\u041C\u0435\u0442\u043A\u0430", "\u0417\u043E\u043D\u0430", "\u0420\u0435\u0436\u0438\u043C", "\u0420\u0430\u0437\u043C\u0435\u0440"], gaps.map((gap2, index) => [
      String.fromCharCode(65 + index),
      index === 0 ? "\u0412\u0435\u0440\u0445\u043D\u0438\u0439" : index === gaps.length - 1 ? "\u041D\u0438\u0436\u043D\u0438\u0439" : `\u0417\u0430\u0437\u043E\u0440 ${index + 1}`,
      module.shelfGapLocks?.[index] ? "\u0444\u0438\u043A\u0441" : "\u0430\u0432\u0442\u043E",
      dimension2(gap2)
    ]));
    const shelfTable = table("\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u043F\u043E\u043B\u043E\u043A", ["\u041F\u043E\u043B\u043A\u0430", "\u041E\u0442 \u0432\u0435\u0440\u0445\u0430", "\u041E\u0442 \u043D\u0438\u0437\u0430"], (drilling?.marksTop || []).map((mark, index) => [
      index + 1,
      dimension2(mark),
      dimension2(drilling.height - mark)
    ]));
    const guideAxes2 = /* @__PURE__ */ new Map();
    for (const point of drilling?.points || []) {
      if (point.kind !== "guide") continue;
      if (!guideAxes2.has(point.guideIndex)) guideAxes2.set(point.guideIndex, { y: point.y, xs: [], invalid: false });
      const axis = guideAxes2.get(point.guideIndex);
      axis.xs.push(point.x);
      axis.invalid ||= point.invalid;
    }
    const guideTable = table("\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445", ["\u041E\u0441\u044C \u043E\u0442 \u043D\u0438\u0437\u0430", "\u0426\u0435\u043D\u0442\u0440\u044B \u043E\u0442 \u043F\u0435\u0440\u0435\u0434\u043D\u0435\u0439 \u043A\u0440\u043E\u043C\u043A\u0438, \u043C\u043C"], [...guideAxes2.values()].sort((a, b) => a.y - b.y).map((axis) => [dimension2(drilling.height - axis.y), axis.xs.sort((a, b) => a - b).map(round1).join(" \xB7 ") + (axis.invalid ? " (\u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435)" : "")]));
    const hangerTable = table("\u0428\u0442\u0430\u043D\u0433\u0438", ["\u041F\u0440\u043E\u0451\u043C", "\u041E\u0442 \u0432\u0435\u0440\u0445\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B", "\u041E\u0442 \u043F\u0435\u0440\u0435\u0434\u043D\u0435\u0439 \u043A\u0440\u043E\u043C\u043A\u0438"], (drilling?.points || []).filter((p) => p.kind === "hanger").map((p) => [p.openingIndex + 1, dimension2(p.y), dimension2(p.x)]));
    const sectionShelves = countSectionShelves(module);
    const warning = drilling?.hangerError || drilling?.guidePatternError || (drilling?.points?.some((point) => point.invalid) ? "\u041D\u0435\u043A\u043E\u0442\u043E\u0440\u044B\u0435 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u0432\u044B\u0445\u043E\u0434\u044F\u0442 \u0437\u0430 \u043F\u0440\u0435\u0434\u0435\u043B\u044B \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B." : "");
    return `<section class="pdf-page pdf-module-page">
    <div class="pdf-page-head pdf-module-head"><div><div class="pdf-kicker">${sideSvg ? "\u041C\u043E\u0434\u0443\u043B\u044C \u0438 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0430" : "\u041C\u043E\u0434\u0443\u043B\u044C"}</div><h1>${escapeHtml2(module.id)}</h1></div></div>
    <p class="pdf-module-meta"><span><strong>${round1(module.width_mm)} \xD7 ${round1(module.height_mm)} \xD7 ${round1(module.depth_mm)} \u043C\u043C</strong> (\u0428 \xD7 \u0412 \xD7 \u0413)</span>
      <span>\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E: <strong>${positiveInteger(module.qty, 1)}</strong></span>
      ${supportsShelves ? `<span>\u041F\u043E\u043B\u043A\u0438: <strong>${module.shelves_count}</strong></span>${sectionShelves ? `<span>\u041F\u043E\u043B\u043A\u0438 \u0432 \u0447\u0430\u0441\u0442\u044F\u0445: <strong>${sectionShelves}</strong></span>` : ""}` : ""}
      ${supportsPartitions ? `<span>\u041F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0438: <strong>${module.partitions_count}</strong></span>` : ""}</p>
    <div class="pdf-module-figures${sideSvg ? "" : " pdf-module-figures-single"}">
      <figure><figcaption>\u041E\u0431\u044A\u0451\u043C\u043D\u044B\u0439 \u0432\u0438\u0434</figcaption>${locationSvg ? `<div class="pdf-module-location-pair" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,32mm);align-items:center;gap:3mm;">
        <div style="min-width:0;">${moduleSvg}</div>
        <div class="pdf-module-location" style="min-width:0;text-align:center;"><div style="font-size:10px;margin-bottom:2mm;">\u0412 \u043A\u043E\u043C\u0431\u0438\u043D\u0435</div>
          <style>.pdf-module-figures .pdf-module-location svg{height:auto;max-height:65mm;width:100%;}</style>
          ${locationSvg}</div></div>` : moduleSvg}</figure>
      ${sideSvg ? `<figure><figcaption>\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B</figcaption>${sideSvg}</figure>` : ""}
    </div>
    ${hasSectionDrilling(module) ? '<p class="pdf-drill-note">\u0411\u043E\u043A\u043E\u0432\u0438\u043D\u044B \u0438 \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0438 \u0441\u0432\u0435\u0440\u043B\u044F\u0442\u0441\u044F \u043F\u043E-\u0440\u0430\u0437\u043D\u043E\u043C\u0443. \u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u043A\u0430\u0436\u0434\u043E\u0439 \u0441\u0442\u043E\u0440\u043E\u043D\u044B \u043D\u0430 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u0439 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435.</p>' : ""}
    ${warning ? `<p class="pdf-drill-note pdf-drill-warning">${escapeHtml2(warning)}</p>` : ""}
    ${sideSvg ? `<div class="pdf-module-tables">${guideTable}${hangerTable}${gapTable || shelfTable ? `<div class="pdf-dual-table">${gapTable}${shelfTable}</div>` : ""}</div>` : ""}
  </section>`;
  }
  function renderSectionShelvesPdfPage(module, project) {
    if (!hasSectionDrilling(module)) return "";
    const faces = drillingFaces(module, project).filter((face) => face.points.length);
    const problems = sectionShelfProblems(module, project);
    const rows = sectionLayout(module, project.materialThickness_mm).flatMap((section) => section.marks.map((mark, index) => `<tr>${[
      section.index + 1,
      `${section.width} \u043C\u043C`,
      index + 1,
      `${mark} \u043C\u043C`,
      `${round1(mark - project.materialThickness_mm)} \u043C\u043C`,
      section.modes[index]
    ].map((value) => `<td>${escapeHtml2(value)}</td>`).join("")}</tr>`)).join("");
    return `<section class="pdf-page pdf-module-page pdf-section-shelves-page">
    <style>.pdf-section-shelves-page .pdf-module-figures { grid-template-columns: repeat(3, minmax(0, 1fr)); break-inside: auto; } .pdf-section-shelves-page figure { break-inside: avoid; } .pdf-section-shelves-page .pdf-module-figures svg { height: 84mm; }</style>
    <div class="pdf-page-head pdf-module-head"><div><div class="pdf-kicker">\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u043F\u043E \u0447\u0430\u0441\u0442\u044F\u043C</div><h1>${escapeHtml2(module.id)}</h1></div></div>
    <p class="pdf-drill-note">\u0427\u0430\u0441\u0442\u0438 \u0441\u0447\u0438\u0442\u0430\u044E\u0442\u0441\u044F \u0441\u043B\u0435\u0432\u0430 \u043D\u0430\u043F\u0440\u0430\u0432\u043E. \u041A\u0430\u0436\u0434\u0430\u044F \u0441\u0442\u043E\u0440\u043E\u043D\u0430 \u043F\u043E\u043A\u0430\u0437\u0430\u043D\u0430 \u0442\u0430\u043A, \u043A\u0430\u043A \u0435\u0451 \u0432\u0438\u0434\u043D\u043E \u0438\u0437\u043D\u0443\u0442\u0440\u0438 \u0447\u0430\u0441\u0442\u0438. \u0416\u0438\u0440\u043D\u0430\u044F \u043B\u0438\u043D\u0438\u044F: \u043F\u0435\u0440\u0435\u0434\u043D\u044F\u044F \u043A\u0440\u043E\u043C\u043A\u0430. \u0427\u0438\u0441\u043B\u0430: \u043E\u0442 \u0432\u0435\u0440\u0445\u043D\u0435\u0433\u043E \u0442\u043E\u0440\u0446\u0430 \u044D\u0442\u043E\u0439 \u0434\u0435\u0442\u0430\u043B\u0438 \u0434\u043E \u0446\u0435\u043D\u0442\u0440\u0430 \u043E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F, \u043C\u043C.</p>
    <p class="pdf-drill-note">\u0428\u0438\u0440\u0438\u043D\u0430 \u0447\u0430\u0441\u0442\u0435\u0439 \u0432 \u0441\u0432\u0435\u0442\u0443 \u0441\u043B\u0435\u0432\u0430 \u043D\u0430\u043F\u0440\u0430\u0432\u043E: ${sectionLayout(module, project.materialThickness_mm).map((section) => section.width).join(" / ")} \u043C\u043C.</p>
    ${problems.length ? `<p class="pdf-drill-note pdf-drill-warning">${problems.map(escapeHtml2).join("<br>")}</p>` : ""}
    <div class="pdf-module-figures">${faces.map((face) => `<figure><figcaption>${escapeHtml2(face.title)}</figcaption>${renderDrillingFacePreview(face)}</figure>`).join("")}</div>
    ${rows ? `<div class="pdf-module-tables"><table class="pdf-table"><thead><tr><th>\u0427\u0430\u0441\u0442\u044C</th><th>\u0428\u0438\u0440\u0438\u043D\u0430</th><th>\u041F\u043E\u043B\u043A\u0430</th><th>\u041E\u0442 \u0432\u0435\u0440\u0445\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B</th><th>\u041E\u0442 \u0432\u0435\u0440\u0445\u0430 \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0438</th><th>\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u0439 \u0432 \u0440\u044F\u0434\u0443</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}
  </section>`;
  }
  function renderProjectPdfHtml({ project, details, settings, modulePages = "", drillingPages = "" }) {
    const detailRows = details.items.map((item2) => `
        <tr>
          <td>${escapeHtml2(item2.moduleId)}</td>
          <td>${escapeHtml2(item2.partName)}</td>
          <td>${item2.width_mm} \xD7 ${item2.height_mm}</td>
          <td>${item2.qty}</td>
          <td>${escapeHtml2(displayMaterial(item2.material))}</td>
        </tr>
      `).join("");
    const summaryRows = details.summary.map((item2) => `
        <tr>
          <td>${item2.qty}</td>
          <td>${item2.width_mm} \xD7 ${item2.height_mm}</td>
          <td>${escapeHtml2(displayMaterial(item2.material))}</td>
        </tr>
      `).join("");
    const projectRows = project.modules.map((module) => `
    <tr>
      <td>${escapeHtml2(module.id)}</td>
      <td>${escapeHtml2(MODULE_TYPE_LABELS[module.type] || MODULE_TYPE_LABELS[MODULE_TYPE_CABINET])}</td>
      <td>${module.width_mm} \xD7 ${module.height_mm} \xD7 ${module.depth_mm}</td>
      <td>${positiveInteger(module.qty, 1)}</td>
    </tr>
  `).join("");
    const stripRows = groupLayouts(details.stripPlanning.layouts).map((group) => {
      const title = group.count > 1 ? `${group.startStripNo}-${group.endStripNo}. ${group.layout.stripWidth_mm} \u043C\u043C \xB7 \u0437\u0430\u0433\u043E\u0442\u043E\u0432\u043A\u0430 ${group.layout.usableLength_mm}` : `${group.startStripNo}. ${group.layout.stripWidth_mm} \u043C\u043C \xB7 \u0437\u0430\u0433\u043E\u0442\u043E\u0432\u043A\u0430 ${group.layout.usableLength_mm}`;
      const chips = group.layout.cuts.map((cut) => `<span class="pdf-chip pdf-chip-${normalizeGroup4(cut.partGroup)}">${cut.cutLength_mm}</span>`).join('<span class="pdf-chip-sep">|</span>');
      return `
        <div class="pdf-strip-row">
          <div class="pdf-strip-title">${title}</div>
          <div class="pdf-chip-row">
            ${chips}
            <span class="pdf-chip-sep">|</span>
            <span class="pdf-chip pdf-chip-rest">${group.layout.leftover_mm}</span>
            ${group.count > 1 ? `<span class="pdf-chip-copy">\xD7${group.count}</span>` : ""}
          </div>
        </div>
      `;
    }).join("");
    const summaryPage = settings.summary ? `
    <section class="pdf-page">
      <div class="pdf-page-head"><div><div class="pdf-kicker">\u041F\u0440\u043E\u0435\u043A\u0442</div><h1>${escapeHtml2(project.projectName)}</h1></div></div>
      <h2>\u0421\u0432\u043E\u0434\u043A\u0430 \u043F\u0440\u043E\u0435\u043A\u0442\u0430</h2>
      <table class="pdf-table"><thead><tr><th>\u041C\u043E\u0434\u0443\u043B\u044C</th><th>\u0422\u0438\u043F</th><th>\u0428 \xD7 \u0412 \xD7 \u0413, \u043C\u043C</th><th>\u041A\u043E\u043B-\u0432\u043E</th></tr></thead><tbody>${projectRows}</tbody></table>
    </section>
  ` : "";
    const detailPage = settings.details ? `
    <section class="pdf-page">
      <div class="pdf-page-head"><div><div class="pdf-kicker">\u041F\u0440\u043E\u0435\u043A\u0442</div><h1>\u0414\u0435\u0442\u0430\u043B\u0438\u0440\u043E\u0432\u043A\u0430 \u0432\u0441\u0435\u0445 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432</h1></div></div>
      <h2>\u0414\u0435\u0442\u0430\u043B\u0438\u0440\u043E\u0432\u043A\u0430</h2>
      <table class="pdf-table"><thead><tr><th>\u041C\u043E\u0434\u0443\u043B\u044C</th><th>\u0414\u0435\u0442\u0430\u043B\u044C</th><th>\u0420\u0430\u0437\u043C\u0435\u0440, \u043C\u043C</th><th>\u041A\u043E\u043B-\u0432\u043E</th><th>\u041C\u0430\u0442\u0435\u0440\u0438\u0430\u043B</th></tr></thead><tbody>${detailRows}</tbody></table>
      <h2 class="pdf-section-gap">\u0421\u0432\u043E\u0434\u043A\u0430 \u0434\u0435\u0442\u0430\u043B\u0435\u0439</h2>
      <table class="pdf-table"><thead><tr><th>\u0428\u0442.</th><th>\u0420\u0430\u0437\u043C\u0435\u0440, \u043C\u043C</th><th>\u041C\u0430\u0442\u0435\u0440\u0438\u0430\u043B</th></tr></thead><tbody>${summaryRows}</tbody></table>
    </section>
  ` : "";
    const stripPage = settings.strips ? `
    <section class="pdf-page">
      <div class="pdf-page-head"><div><div class="pdf-kicker">\u041F\u0440\u043E\u0435\u043A\u0442</div><h1>\u041A\u0430\u0440\u0442\u0430 \u043F\u043E\u043B\u043E\u0441</h1></div></div>
      ${stripRows}
      <div class="pdf-footer-note">\u041A\u0430\u0440\u0442\u0430 \u043F\u043E\u043B\u043E\u0441 \u0432 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u043C \u0440\u0435\u0436\u0438\u043C\u0435 \u0440\u0430\u0441\u043A\u0440\u043E\u044F.</div>
    </section>
  ` : "";
    return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <title>${escapeHtml2(project.projectName || "CabinetBuildMaster")}</title>
    <style>${styles}
    </style>
  </head>
  <body>
    ${summaryPage}
    ${modulePages}${settings.drilling ? drillingPages : ""}
    ${detailPage}
    ${stripPage}
  </body>
</html>`;
  }

  // src/app.js
  function normalizeStripLayoutMode2(value) {
    return [STRIP_LAYOUT_MODE_EFFICIENT, STRIP_LAYOUT_MODE_GROUPED, STRIP_LAYOUT_MODE_STRICT].includes(value) ? value : STRIP_LAYOUT_MODE_GROUPED;
  }
  function normalizeActivePage(value) {
    return ["main", "visual", "drawers", "shelves", "cut", "backs", "nesting", "mixer"].includes(value) ? value : "main";
  }
  function sanitizeStripSettings(value) {
    const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const filters = source.filters && typeof source.filters === "object" ? source.filters : {};
    return {
      length_mm: round1(positiveOrFallback(source.length_mm, DEFAULTS.strip.length_mm)),
      trimEdge_mm: round1(Math.max(0, clampNumber(source.trimEdge_mm, DEFAULTS.strip.trimEdge_mm))),
      kerf_mm: round1(Math.max(0, clampNumber(source.kerf_mm, DEFAULTS.strip.kerf_mm))),
      layoutMode: normalizeStripLayoutMode2(source.layoutMode),
      filters: {
        vertical: filters.vertical !== false,
        horizontal: filters.horizontal !== false,
        custom: filters.custom !== false,
        shelves: filters.shelves !== false,
        partitions: filters.partitions !== false,
        drawerBottoms: filters.drawerBottoms == null ? filters.drawers !== false : filters.drawerBottoms !== false,
        drawerRears: filters.drawerRears == null ? filters.drawers !== false : filters.drawerRears !== false
      }
    };
  }
  function sanitizeBooleanMap(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(value).filter(([, checked]) => Boolean(checked)).map(([key, checked]) => [String(key), Boolean(checked)])
    );
  }
  function sanitizeDetailOverrides(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(value).map(([id, override]) => [
        String(id),
        {
          width_mm: round1(Math.max(0.1, clampNumber(override?.width_mm, 0.1))),
          height_mm: round1(Math.max(0.1, clampNumber(override?.height_mm, 0.1))),
          qty: positiveInteger(override?.qty, 1)
        }
      ])
    );
  }
  function sanitizeCutChecklist(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { strips: {}, cuts: {} };
    }
    return {
      strips: sanitizeBooleanMap(value.strips),
      cuts: value.cuts ? sanitizeBooleanMap(value.cuts) : sanitizeBooleanMap(value)
    };
  }
  function sanitizeLabelSettings(value) {
    const companyName = value?.companyName == null ? DEFAULTS.label.companyName : String(value.companyName).trim();
    const companyDescription = value?.companyDescription == null ? DEFAULTS.label.companyDescription : String(value.companyDescription).trim();
    return {
      companyName,
      companyDescription,
      format: value?.format === "50x30" ? "50x30" : "100x100"
    };
  }
  function normalizePartGroup(value, fallback = DETAIL_GROUP_OTHER) {
    return [DETAIL_GROUP_VERTICAL, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER].includes(value) ? value : fallback;
  }
  function isGeneratedBackPanel(item2) {
    return item2?.source === "generated" && item2?.partName === "\u0417\u0430\u0434\u043D\u044F\u044F \u0441\u0442\u0435\u043D\u043A\u0430";
  }
  function normalizeModuleType2(value) {
    if (value === "shelf_module" || value == null || value === "") {
      return MODULE_TYPE_CABINET;
    }
    return Object.prototype.hasOwnProperty.call(MODULE_TYPE_LABELS, value) ? value : MODULE_TYPE_CABINET;
  }
  function getModuleTypeLabel(type) {
    return MODULE_TYPE_LABELS[normalizeModuleType2(type)] || MODULE_TYPE_LABELS[MODULE_TYPE_CABINET];
  }
  function normalizeCheburashkaDirection(value) {
    return value === CHEBURASHKA_DIRECTION_LEFT ? CHEBURASHKA_DIRECTION_LEFT : CHEBURASHKA_DIRECTION_RIGHT;
  }
  function moduleSupportsInterior(module) {
    const type = typeof module === "string" ? module : module?.type;
    return normalizeModuleType2(type) === MODULE_TYPE_CABINET;
  }
  function moduleSupportsShelves2(module) {
    const type = normalizeModuleType2(typeof module === "string" ? module : module?.type);
    return [MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION, MODULE_TYPE_CHEBURASHKA].includes(type);
  }
  function moduleSupportsDrawers2(module) {
    const type = normalizeModuleType2(typeof module === "string" ? module : module?.type);
    return [MODULE_TYPE_CABINET, MODULE_TYPE_SINK, MODULE_TYPE_INDUCTION].includes(type);
  }
  function createCustomDetailId() {
    return `custom:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
  }
  function sanitizeShelfGuide(value, index = 0) {
    const holePositions = parseGuideHoleOverride(value?.holePositions_mm);
    return {
      ...holePositions?.length ? { holePositions_mm: holePositions } : {},
      id: String(value?.id || `guide-${index + 1}`),
      edge: value?.edge === "bottom" ? "bottom" : "top",
      axisOffset_mm: round1(Math.max(0, clampNumber(value?.axisOffset_mm, 100))),
      order: positiveInteger(value?.order, index + 1)
    };
  }
  function nextShelfGuideOrder(guides) {
    return guides.reduce((max, guide) => Math.max(max, positiveInteger(guide?.order, 0)), 0) + 1;
  }
  function createShelfGuide(index = 0, slideSystem = DEFAULTS.drawerSlideSystem, order = index + 1) {
    const firstOffset = drawerSlideFirstGuideOffset(slideSystem);
    return sanitizeShelfGuide({
      id: `guide-${Date.now().toString(36)}-${index + 1}`,
      edge: "bottom",
      axisOffset_mm: firstOffset + index * 100,
      order
    }, index);
  }
  function normalizeDrawerSlideSystem2(value) {
    if (typeof value === "string" && value.startsWith("custom:") && findCustomDrawerSlideOption(value)) {
      return value;
    }
    if (value === DRAWER_SLIDE_GRASS || value === DRAWER_SLIDE_BLUM_TANDEM) return value;
    return DRAWER_SLIDE_DTC;
  }
  function findCustomDrawerSlideOption(value) {
    if (typeof document === "undefined") return null;
    const select = document.querySelector("#drawer-slide-system");
    if (!select) return null;
    return Array.from(select.options).find(
      (option2) => option2.value === value && [DRAWER_SLIDE_DTC, DRAWER_SLIDE_GRASS].includes(option2.dataset.drawerSlideBase)
    ) || null;
  }
  function drawerSlideBaseSystem2(value) {
    const custom = findCustomDrawerSlideOption(value);
    if (custom) return custom.dataset.drawerSlideBase;
    return normalizeDrawerSlideSystem2(value) === DRAWER_SLIDE_GRASS ? DRAWER_SLIDE_GRASS : DRAWER_SLIDE_DTC;
  }
  function drawerSlideFirstGuideOffset(value) {
    const customOffset = Number(findCustomDrawerSlideOption(value)?.dataset.firstGuideOffsetMm);
    if (Number.isFinite(customOffset) && customOffset >= 0) return customOffset;
    return facadeAxisRule(drawerSlideBaseSystem2(value)).first;
  }
  function drawerSlideCalculationSettings(value) {
    const custom = findCustomDrawerSlideOption(value);
    if (!custom) return null;
    return {
      builtin: custom.dataset.builtin,
      firstGuideOffsetMm: Number(custom.dataset.firstGuideOffsetMm),
      nextGuideOffsetMm: Number(custom.dataset.nextGuideOffsetMm),
      floorOffsetMm: Number(custom.dataset.floorOffsetMm),
      lowSideMm: Number(custom.dataset.lowSideMm),
      mediumSideMm: Number(custom.dataset.mediumSideMm),
      highSideMm: Number(custom.dataset.highSideMm),
      bottomWidthReductionMm: Number(custom.dataset.bottomWidthReductionMm),
      bottomDepthReductionMm: Number(custom.dataset.bottomDepthReductionMm),
      rearWidthReductionMm: Number(custom.dataset.rearWidthReductionMm),
      lowRearHeightMm: Number(custom.dataset.lowRearHeightMm),
      mediumRearHeightMm: Number(custom.dataset.mediumRearHeightMm),
      highRearHeightMm: Number(custom.dataset.highRearHeightMm)
    };
  }
  function drawerSlideLabel(value) {
    const custom = findCustomDrawerSlideOption(value);
    if (custom) return custom.textContent?.trim() || "\u041F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C\u0441\u043A\u0438\u0439 \u0442\u0438\u043F";
    if (normalizeDrawerSlideSystem2(value) === DRAWER_SLIDE_BLUM_TANDEM) return "Blum Tandem";
    return drawerSlideBaseSystem2(value) === DRAWER_SLIDE_GRASS ? "Grass" : "DTC";
  }
  function supportsMediumDrawer(system) {
    const custom = findCustomDrawerSlideOption(system);
    return custom ? custom.dataset.hasMedium !== "false" : drawerSlideBaseSystem2(system) === DRAWER_SLIDE_GRASS;
  }
  function sanitizeDrawerType(value, slideSystem = DEFAULTS.drawerSlideSystem) {
    const allowed = supportsMediumDrawer(slideSystem) ? ["low", "medium", "high", DRAWER_TYPE_REAR_300, DRAWER_TYPE_BLUM_TANDEM] : ["low", "high", DRAWER_TYPE_REAR_300, DRAWER_TYPE_BLUM_TANDEM];
    return allowed.includes(value) ? value : "low";
  }
  function sanitizeDrawer(value, index = 0, slideSystem = DEFAULTS.drawerSlideSystem) {
    return {
      id: String(value?.id || `drawer-${index + 1}`),
      ...Number.isFinite(value?.rearHeight_mm) && value.rearHeight_mm > 0 ? { rearHeight_mm: round1(value.rearHeight_mm) } : {},
      depth_mm: round1(Math.max(1, clampNumber(value?.depth_mm ?? value?.depth, 550))),
      height_mm: round1(Math.max(1, clampNumber(value?.height_mm, 150))),
      type: sanitizeDrawerType(value?.type, slideSystem),
      qty: drawerQuantity(value),
      order: positiveInteger(value?.order, index + 1),
      ...copyFacadeLink(value?.facadeLink)
    };
  }
  function sanitizeModule(module, index) {
    module = correctPadModule(module);
    const type = normalizeModuleType2(module?.type);
    const interiorEnabled = moduleSupportsInterior(type);
    const shelvesEnabled = moduleSupportsShelves2(type);
    const shelvesCount = shelvesEnabled ? nonNegativeInteger(module?.shelves_count, index === 0 ? 2 : 1) : 0;
    const fallbackGapCount = shelvesCount + 1;
    const rawGaps = Array.isArray(module?.shelfGaps_mm) ? module.shelfGaps_mm : [];
    const rawGapLocks = Array.isArray(module?.shelfGapLocks) ? module.shelfGapLocks : [];
    const rawHoleModes = Array.isArray(module?.shelfHoleModes) ? module.shelfHoleModes : [];
    const validGaps = rawGaps.length === fallbackGapCount ? rawGaps.map((gap2) => round1(Math.max(0, clampNumber(gap2, 0)))) : [];
    const validGapLocks = rawGapLocks.length === fallbackGapCount ? rawGapLocks.map((value) => Boolean(value)) : [];
    const validHoleModes = Array.from(
      { length: shelvesCount },
      (_, shelfIndex) => rawHoleModes[shelfIndex] === 1 ? 1 : 3
    );
    const drawers = moduleSupportsDrawers2(type) && Array.isArray(module?.drawers) ? module.drawers.map((drawer, drawerIndex) => sanitizeDrawer(drawer, drawerIndex, DRAWER_SLIDE_GRASS)) : [];
    const guideHoleOffsets = sanitizeGuideHoleOffsets(
      module?.shelfGuideHoleOffsets_mm ?? module?.shelfGuides?.[0]?.holeOffsets_mm
    );
    return {
      id: String(module?.id || `m${index + 1}`),
      type,
      ...sanitizeCombinaMeta(module?.combina) ? { combina: sanitizeCombinaMeta(module.combina) } : {},
      ...module?.combina && sanitizeModuleFront(module?.front) ? { front: sanitizeModuleFront(module.front) } : {},
      width_mm: round1(Math.max(0, clampNumber(module?.width_mm, 600))),
      height_mm: round1(Math.max(0, clampNumber(module?.height_mm, 2400))),
      depth_mm: round1(Math.max(0, clampNumber(module?.depth_mm, 600))),
      qty: positiveInteger(module?.qty, 1),
      // Нижний модуль: стоит на ножках. На раскрой не влияет — ножки покупные.
      bottomModule: Boolean(module?.bottomModule),
      ...hasOpenBottom(module) ? { openBottomRearRail: true } : {},
      backCutExcluded: module?.backCutExcluded === true,
      ...typeof module?.backPanelEnabled === "boolean" ? { backPanelEnabled: module.backPanelEnabled } : {},
      ...module?.bottomPanelEnabled === false ? { bottomPanelEnabled: false } : {},
      ...[0, 1, 2].includes(module?.rearRailCount) ? { rearRailCount: module.rearRailCount } : {},
      shelves_count: shelvesCount,
      partitions_count: interiorEnabled ? nonNegativeInteger(module?.partitions_count, 0) : 0,
      ...interiorEnabled && hasSectionShelves({ ...module, type }) ? { sectionShelves: copySectionShelves({ ...module, type }) } : {},
      ...drawerSectionIndex({ ...module, type }) !== null ? { drawerSection: module.drawerSection } : {},
      ...copySectionWidths({ ...module, type }).length ? { sectionWidths_mm: copySectionWidths({ ...module, type }) } : {},
      cheburashkaDirection: normalizeCheburashkaDirection(module?.cheburashkaDirection),
      cheburashkaEar_mm: round1(
        Math.max(
          0,
          clampNumber(
            module?.cheburashkaEar_mm ?? module?.ear_mm,
            type === MODULE_TYPE_CHEBURASHKA ? DEFAULT_CHEBURASHKA_EAR_MM : 0
          )
        )
      ),
      shelfGaps_mm: shelvesEnabled ? validGaps : [],
      shelfGapLocks: shelvesEnabled ? validGapLocks : [],
      shelfHoleEdgeFront_mm: round1(Math.max(0, clampNumber(module?.shelfHoleEdgeFront_mm, DEFAULT_SHELF_HOLE_EDGE_MM))),
      shelfHoleEdgeBack_mm: round1(Math.max(0, clampNumber(module?.shelfHoleEdgeBack_mm, DEFAULT_SHELF_HOLE_EDGE_MM))),
      shelfHoleModes: shelvesEnabled ? validHoleModes : [],
      ...shelvesEnabled && hangerOpeningIndices(module, shelvesCount).length ? { hangerOpenings: hangerOpeningIndices(module, shelvesCount) } : {},
      ...module?.facadeScheme ? { facadeScheme: copyFacades(module.facadeScheme) } : {},
      ...Object.keys(copyOpeningFacades(module?.openingFacadeSchemes, shelvesCount)).length ? { openingFacadeSchemes: copyOpeningFacades(module.openingFacadeSchemes, shelvesCount) } : {},
      shelfGuidesEnabled: shelvesEnabled ? Boolean(module?.shelfGuidesEnabled) : false,
      ...shelvesEnabled && guidePatternMode(module?.shelfGuidePattern) !== "manual" ? { shelfGuidePattern: module.shelfGuidePattern } : {},
      shelfGuides: shelvesEnabled && Array.isArray(module?.shelfGuides) ? module.shelfGuides.map((guide, guideIndex) => sanitizeShelfGuide(guide, guideIndex)) : [],
      shelfGuideHoleOffsets_mm: shelvesEnabled ? guideHoleOffsets : sanitizeGuideHoleOffsets(),
      ...typeof module?.drawerSetKey === "string" && drawers.some((drawer) => drawer.facadeLink) ? { drawerSetKey: module.drawerSetKey } : {},
      drawers
    };
  }
  function sanitizeCustomDetail(detail, index = 0) {
    const fallbackMaterial = materialLabel("\u041B\u0414\u0421\u041F", DEFAULTS.materialThickness_mm);
    const partName = String(detail?.partName || `\u041E\u0434\u0438\u043D\u043E\u0447\u043D\u0430\u044F \u0434\u0435\u0442\u0430\u043B\u044C ${index + 1}`).trim();
    const moduleId = String(detail?.moduleId || "\u0440\u0443\u0447\u043D\u0430\u044F").trim();
    const partGroup = normalizePartGroup(detail?.partGroup, DETAIL_GROUP_HORIZONTAL);
    return {
      id: String(detail?.id || createCustomDetailId()),
      source: "custom",
      moduleId: moduleId || "\u0440\u0443\u0447\u043D\u0430\u044F",
      partName: partName || `\u041E\u0434\u0438\u043D\u043E\u0447\u043D\u0430\u044F \u0434\u0435\u0442\u0430\u043B\u044C ${index + 1}`,
      width_mm: round1(Math.max(0, clampNumber(detail?.width_mm, 0))),
      height_mm: round1(Math.max(0, clampNumber(detail?.height_mm, 0))),
      qty: Math.max(1, nonNegativeInteger(detail?.qty, 1)),
      material: String(detail?.material || fallbackMaterial).trim() || fallbackMaterial,
      partGroup
    };
  }
  function sanitizeDetailGroupEnabled(value) {
    return {
      horizontal: value?.horizontal !== false,
      vertical: value?.vertical !== false,
      custom: value?.custom !== false,
      drawer: value?.drawer !== false
    };
  }
  function sanitizePdfSettings(value) {
    return {
      summary: value?.summary !== false,
      details: value?.details !== false,
      modules: value?.modules !== false,
      drilling: value?.drilling !== false,
      strips: value?.strips !== false,
      labels: Boolean(value?.labels)
    };
  }
  function sanitizeModuleTemplates(value) {
    if (!Array.isArray(value)) return [];
    return value.map((template, index) => ({
      id: String(template?.id || `template-${index + 1}`),
      name: String(template?.name || `\u0428\u0430\u0431\u043B\u043E\u043D ${index + 1}`).trim() || `\u0428\u0430\u0431\u043B\u043E\u043D ${index + 1}`,
      module: withoutCombina(sanitizeModule(template?.module, index))
    }));
  }
  function createDefaultModule(index, referenceModule = null) {
    const source = sanitizeModule(
      referenceModule || {
        width_mm: DEFAULT_MODULE_DIMENSIONS_MM.width,
        height_mm: DEFAULT_MODULE_DIMENSIONS_MM.height,
        depth_mm: DEFAULT_MODULE_DIMENSIONS_MM.depth
      },
      index
    );
    return {
      id: `m${index + 1}`,
      type: MODULE_TYPE_CABINET,
      width_mm: round1(source.width_mm),
      height_mm: round1(source.height_mm),
      depth_mm: round1(source.depth_mm),
      qty: 1,
      shelves_count: 0,
      partitions_count: 0,
      cheburashkaDirection: CHEBURASHKA_DIRECTION_RIGHT,
      cheburashkaEar_mm: DEFAULT_CHEBURASHKA_EAR_MM,
      shelfGaps_mm: [],
      shelfGapLocks: [],
      shelfHoleEdgeFront_mm: DEFAULT_SHELF_HOLE_EDGE_MM,
      shelfHoleEdgeBack_mm: DEFAULT_SHELF_HOLE_EDGE_MM,
      shelfHoleModes: [],
      shelfGuidesEnabled: false,
      shelfGuides: [],
      shelfGuideHoleOffsets_mm: sanitizeGuideHoleOffsets(),
      drawers: []
    };
  }
  function createNextModuleId(modules) {
    const used = new Set(modules.map((module) => String(module.id || "")));
    let index = 1;
    while (used.has(`m${index}`)) {
      index += 1;
    }
    return `m${index}`;
  }
  function createDefaultState(includeStarterModules = false) {
    return {
      projectName: DEFAULTS.projectName,
      materialThickness_mm: DEFAULTS.materialThickness_mm,
      backPanelThickness_mm: DEFAULTS.backPanelThickness_mm,
      backDepthAllowance_mm: DEFAULTS.backPanelThickness_mm,
      backSheet: backSheet(),
      backPanelInset_mm: DEFAULTS.backPanelInset_mm,
      moduleAppearance: moduleAppearance(null),
      backPanelEnabled: DEFAULTS.backPanelEnabled,
      drawerSlideSystem: DEFAULTS.drawerSlideSystem,
      strip: sanitizeStripSettings(DEFAULTS.strip),
      nesting: sanitizeNestingSettings(DEFAULTS.nesting),
      excludedDetailIds: [],
      detailOverrides: {},
      detailGroupEnabled: sanitizeDetailGroupEnabled(),
      customDetails: [],
      facadeTemplates: [],
      combinaVoids: [],
      moduleTemplates: [],
      selectedModuleIds: [],
      pdfSettings: sanitizePdfSettings(),
      labelSettings: sanitizeLabelSettings(DEFAULTS.label),
      cutChecklist: {
        strips: {},
        cuts: {}
      },
      stripManualLayout: null,
      cutActiveWidthKey: "",
      drawerActiveModuleId: "",
      shelfActiveModuleId: "",
      activePage: "main",
      modules: includeStarterModules ? [createDefaultModule(0), createDefaultModule(1), createDefaultModule(2)] : []
    };
  }
  var storageWritesEnabled = true;
  var projectStore = createProjectStore();
  function savedBackAllowance(data) {
    return round1(Math.max(0, clampNumber(data.backDepthAllowance_mm ?? data.backPanelThickness_mm, DEFAULTS.backPanelThickness_mm)));
  }
  function loadState() {
    try {
      const stored = projectStore.load({
        key: STORAGE_KEY,
        backupKey: STORAGE_BACKUP_KEY
      });
      if (!stored.found) {
        return createDefaultState(false);
      }
      const parsed = stored.data;
      return {
        ...createDefaultState(false),
        ...parsed,
        moduleAppearance: moduleAppearance(parsed.moduleAppearance),
        strip: sanitizeStripSettings(parsed.strip),
        nesting: sanitizeNestingSettings(parsed.nesting),
        backSheet: backSheet(parsed.backSheet),
        backDepthAllowance_mm: savedBackAllowance(parsed),
        excludedDetailIds: Array.isArray(parsed.excludedDetailIds) ? parsed.excludedDetailIds.map((id) => String(id)) : [],
        detailOverrides: sanitizeDetailOverrides(parsed.detailOverrides),
        detailGroupEnabled: sanitizeDetailGroupEnabled(parsed.detailGroupEnabled),
        customDetails: Array.isArray(parsed.customDetails) ? parsed.customDetails.map((detail, index) => sanitizeCustomDetail(detail, index)) : [],
        facadeTemplates: facadeTemplates(parsed.facadeTemplates),
        combinaVoids: sanitizeCombinaVoids(parsed.combinaVoids),
        moduleTemplates: sanitizeModuleTemplates(parsed.moduleTemplates),
        selectedModuleIds: Array.isArray(parsed.selectedModuleIds) ? parsed.selectedModuleIds.map(String) : [],
        pdfSettings: sanitizePdfSettings(parsed.pdfSettings),
        backPanelInset_mm: round1(Math.max(0, clampNumber(parsed.backPanelInset_mm, DEFAULTS.backPanelInset_mm))),
        drawerSlideSystem: normalizeDrawerSlideSystem2(parsed.drawerSlideSystem),
        labelSettings: sanitizeLabelSettings(parsed.labelSettings),
        cutChecklist: sanitizeCutChecklist(parsed.cutChecklist),
        stripManualLayout: sanitizeStripManualLayout(parsed.stripManualLayout),
        cutActiveWidthKey: typeof parsed.cutActiveWidthKey === "string" ? parsed.cutActiveWidthKey : "",
        drawerActiveModuleId: typeof parsed.drawerActiveModuleId === "string" ? parsed.drawerActiveModuleId : "",
        shelfActiveModuleId: typeof parsed.shelfActiveModuleId === "string" ? parsed.shelfActiveModuleId : "",
        activePage: normalizeActivePage(parsed.activePage),
        modules: Array.isArray(parsed.modules) && parsed.modules.length ? parsed.modules.map((module, index) => sanitizeModule(module, index)) : createDefaultState(false).modules
      };
    } catch (error) {
      storageWritesEnabled = false;
      console.warn("Cabinet Master: \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0439 \u043F\u0440\u043E\u0435\u043A\u0442 \u043D\u0435 \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D; \u0437\u0430\u043F\u0438\u0441\u044C \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u0430 \u0434\u043E \u044F\u0432\u043D\u043E\u0433\u043E \u0438\u043C\u043F\u043E\u0440\u0442\u0430 \u0438\u043B\u0438 \u0441\u0431\u0440\u043E\u0441\u0430.", error);
      return createDefaultState(false);
    }
  }
  var state = loadState();
  var facadeOpeningSelections = /* @__PURE__ */ new Map();
  var visualUi = { tab: "body", view: "front", shelfIndex: null, openingIndex: null, advanced: false, historyOpen: false };
  var visualHistory = null;
  var historyPaused = false;
  var pendingHistoryLabel = "";
  function historySnapshot(data = buildPersistedState()) {
    const snapshot2 = { ...data };
    for (const key of ["visualHistory", "activePage", "selectedModuleIds", "drawerActiveModuleId", "shelfActiveModuleId", "cutActiveWidthKey", "cutChecklist", "pdfSettings", "labelSettings"]) delete snapshot2[key];
    snapshot2.modules = (data.modules || []).map((raw, i) => {
      const m = sanitizeModule(raw, i), { workingGaps, locks } = calculateShelfGaps(m, data.materialThickness_mm);
      m.shelfGaps_mm = workingGaps;
      m.shelfGapLocks = locks;
      return m;
    });
    return snapshot2;
  }
  function resetVisualHistory() {
    visualHistory = createVisualHistory(historySnapshot(), state.visualHistory);
  }
  function historyManager() {
    if (!visualHistory) resetVisualHistory();
    return visualHistory;
  }
  function restoreVisualSnapshot(snapshot2) {
    if (!snapshot2) return;
    const keep = {
      activePage: state.activePage,
      drawerActiveModuleId: state.drawerActiveModuleId,
      shelfActiveModuleId: state.shelfActiveModuleId,
      pdfSettings: state.pdfSettings,
      labelSettings: state.labelSettings,
      visualHistory: historyManager().serialize()
    };
    historyPaused = true;
    try {
      replaceState({ ...normalizeImportedProjectState(snapshot2), ...keep, cutChecklist: { strips: {}, cuts: {} } });
      visualUi.shelfIndex = null;
      visualUi.openingIndex = null;
      visualUi.advanced = false;
      selectWorkspaceModule(state);
      rerender();
    } finally {
      historyPaused = false;
    }
  }
  var elements = null;
  var latestNestingPlan = null;
  var latestNestingPieces = [];
  var browserIo = null;
  var previewLightbox = null;
  function buildPersistedState() {
    return {
      projectName: state.projectName,
      materialThickness_mm: state.materialThickness_mm,
      backPanelThickness_mm: state.backPanelThickness_mm,
      moduleAppearance: moduleAppearance(state.moduleAppearance),
      backPanelEnabled: state.backPanelEnabled,
      drawerSlideSystem: normalizeDrawerSlideSystem2(state.drawerSlideSystem),
      strip: sanitizeStripSettings(state.strip),
      nesting: sanitizeNestingSettings(state.nesting),
      backSheet: backSheet(state.backSheet),
      backDepthAllowance_mm: state.backDepthAllowance_mm,
      excludedDetailIds: Array.isArray(state.excludedDetailIds) ? Array.from(new Set(state.excludedDetailIds.map((id) => String(id)))) : [],
      detailOverrides: sanitizeDetailOverrides(state.detailOverrides),
      detailGroupEnabled: sanitizeDetailGroupEnabled(state.detailGroupEnabled),
      customDetails: Array.isArray(state.customDetails) ? state.customDetails.map((detail, index) => sanitizeCustomDetail(detail, index)) : [],
      facadeTemplates: facadeTemplates(state.facadeTemplates),
      combinaVoids: sanitizeCombinaVoids(state.combinaVoids),
      moduleTemplates: sanitizeModuleTemplates(state.moduleTemplates),
      selectedModuleIds: Array.isArray(state.selectedModuleIds) ? state.selectedModuleIds.map(String) : [],
      pdfSettings: sanitizePdfSettings(state.pdfSettings),
      backPanelInset_mm: round1(Math.max(0, clampNumber(state.backPanelInset_mm, DEFAULTS.backPanelInset_mm))),
      labelSettings: sanitizeLabelSettings(state.labelSettings),
      cutChecklist: sanitizeCutChecklist(state.cutChecklist),
      stripManualLayout: sanitizeStripManualLayout(state.stripManualLayout),
      cutActiveWidthKey: typeof state.cutActiveWidthKey === "string" ? state.cutActiveWidthKey : "",
      drawerActiveModuleId: typeof state.drawerActiveModuleId === "string" ? state.drawerActiveModuleId : "",
      shelfActiveModuleId: typeof state.shelfActiveModuleId === "string" ? state.shelfActiveModuleId : "",
      activePage: normalizeActivePage(state.activePage),
      ...state.visualHistory ? { visualHistory: state.visualHistory } : {},
      modules: state.modules.map((module) => ({
        ...module,
        shelfGaps_mm: Array.isArray(module.shelfGaps_mm) ? [...module.shelfGaps_mm] : [],
        shelfGapLocks: Array.isArray(module.shelfGapLocks) ? [...module.shelfGapLocks] : []
      }))
    };
  }
  function normalizeImportedProjectState(value) {
    const source = value?.type === PROJECT_FILE_TYPE ? readProjectDocument(value).data : value;
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      throw new Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0444\u0430\u0439\u043B \u043F\u0440\u043E\u0435\u043A\u0442\u0430.");
    }
    return {
      ...createDefaultState(false),
      projectName: String(source.projectName || DEFAULTS.projectName),
      materialThickness_mm: round1(Math.max(0, clampNumber(source.materialThickness_mm, DEFAULTS.materialThickness_mm))),
      backPanelThickness_mm: round1(Math.max(0, clampNumber(source.backPanelThickness_mm, DEFAULTS.backPanelThickness_mm))),
      moduleAppearance: moduleAppearance(source.moduleAppearance),
      backPanelEnabled: source.backPanelEnabled !== false,
      drawerSlideSystem: normalizeDrawerSlideSystem2(source.drawerSlideSystem),
      strip: sanitizeStripSettings(source.strip),
      nesting: sanitizeNestingSettings(source.nesting),
      backSheet: backSheet(source.backSheet),
      backDepthAllowance_mm: savedBackAllowance(source),
      excludedDetailIds: Array.isArray(source.excludedDetailIds) ? source.excludedDetailIds.map((id) => String(id)) : [],
      detailOverrides: sanitizeDetailOverrides(source.detailOverrides),
      detailGroupEnabled: sanitizeDetailGroupEnabled(source.detailGroupEnabled),
      customDetails: Array.isArray(source.customDetails) ? source.customDetails.map((detail, index) => sanitizeCustomDetail(detail, index)) : [],
      facadeTemplates: facadeTemplates(source.facadeTemplates),
      combinaVoids: sanitizeCombinaVoids(source.combinaVoids),
      moduleTemplates: sanitizeModuleTemplates(source.moduleTemplates),
      selectedModuleIds: [],
      pdfSettings: sanitizePdfSettings(source.pdfSettings),
      backPanelInset_mm: round1(Math.max(0, clampNumber(source.backPanelInset_mm, DEFAULTS.backPanelInset_mm))),
      labelSettings: sanitizeLabelSettings(source.labelSettings),
      cutChecklist: sanitizeCutChecklist(source.cutChecklist),
      stripManualLayout: sanitizeStripManualLayout(source.stripManualLayout),
      cutActiveWidthKey: typeof source.cutActiveWidthKey === "string" ? source.cutActiveWidthKey : "",
      drawerActiveModuleId: typeof source.drawerActiveModuleId === "string" ? source.drawerActiveModuleId : "",
      shelfActiveModuleId: typeof source.shelfActiveModuleId === "string" ? source.shelfActiveModuleId : "",
      activePage: "main",
      ...source.visualHistory && typeof source.visualHistory === "object" ? { visualHistory: source.visualHistory } : {},
      modules: Array.isArray(source.modules) ? source.modules.map((module, index) => sanitizeModule(module, index)) : []
    };
  }
  function replaceState(nextState) {
    Object.keys(state).forEach((key) => {
      delete state[key];
    });
    Object.assign(state, nextState);
  }
  function buildProjectFilePayload() {
    return createProjectDocument(buildPersistedState());
  }
  function buildProjectFileName(projectName) {
    const safeName = String(projectName || "cabphp-project").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_").slice(0, 80) || "cabphp-project";
    return `${safeName}.cabphp.json`;
  }
  function exportProjectFile() {
    saveState();
    const blob = new Blob([JSON.stringify(buildProjectFilePayload(), null, 2)], {
      type: "application/json"
    });
    browserIo.downloadBlob(blob, buildProjectFileName(state.projectName));
  }
  async function importProjectFile(file) {
    return openImportedProject(await readProjectImportFile(file));
  }
  function openImportedProject(parsed) {
    return importIntoEditor(parsed, {
      store: projectStore,
      confirm: browserIo.confirm,
      alert: browserIo.alert,
      replace: replaceImportedProject
    });
  }
  function replaceImportedProject(parsed) {
    const nextState = normalizeImportedProjectState(parsed);
    replaceState(nextState);
    resetVisualHistory();
    storageWritesEnabled = true;
    saveState();
    rerender();
    browserIo.alert(`\u041F\u0440\u043E\u0435\u043A\u0442 "${state.projectName}" \u043E\u0442\u043A\u0440\u044B\u0442.`);
  }
  function relinkDrawerSets() {
    const settings = drawerSlideCalculationSettings(state.drawerSlideSystem);
    syncCombinaFronts(state);
    for (const module of state.modules) relinkDrawerSet(module, state, settings);
  }
  function openDrawerSet(module, openingIndex = null) {
    if (!moduleSupportsDrawers2(module)) {
      browserIo.alert("\u0414\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u0442\u0438\u043F\u0430 \u043C\u043E\u0434\u0443\u043B\u044F \u044F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0440\u0435\u0434\u0443\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u044B.");
      return;
    }
    openDrawerSetWizard({
      documentRef: document,
      module,
      project: state,
      settings: drawerSlideCalculationSettings(state.drawerSlideSystem),
      openingIndex,
      onApply(next, count2) {
        const target = state.modules.find((candidate) => candidate.id === module.id);
        if (!target) return;
        applyDrawerSet(target, next);
        syncMainModuleCard(target);
        saveState(`\u042F\u0449\u0438\u043A\u0438 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438 \xB7 ${target.id} \xB7 ${count2} \u0448\u0442.`);
        refreshCalculatedViews();
      }
    });
  }
  function saveState(label) {
    relinkDrawerSets();
    if (!storageWritesEnabled) return false;
    try {
      const history = historyManager();
      const selected = state.shelfActiveModuleId || state.drawerActiveModuleId;
      if (!historyPaused) history.record(historySnapshot(), typeof label === "string" && label || pendingHistoryLabel || (state.activePage === "visual" ? ({ "drawers": "\u042F\u0449\u0438\u043A\u0438", "facades": "\u0424\u0430\u0441\u0430\u0434\u044B", "guides": "\u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430", "shelves": "\u041F\u043E\u043B\u043A\u0438", "body": "\u041A\u043E\u0440\u043F\u0443\u0441" }[visualUi.tab] || "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435") + (selected ? " \xB7 " + selected : "") : "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u0430"));
      pendingHistoryLabel = "";
      if (state.visualHistory || history.entries().length > 1) state.visualHistory = history.serialize();
      projectStore.save(buildPersistedState(), { key: STORAGE_KEY });
      return true;
    } catch (error) {
      console.warn("Cabinet Master: \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C \u043F\u0440\u043E\u0435\u043A\u0442 \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E.", error);
      return false;
    }
  }
  function materialLabel(base, thickness2) {
    return `${base} ${round1(thickness2)} \u043C\u043C`;
  }
  function isDetailIncluded(detailId) {
    return !state.excludedDetailIds?.includes(String(detailId));
  }
  function setDetailIncluded(detailId, included) {
    const normalizedId = String(detailId);
    const current = new Set(Array.isArray(state.excludedDetailIds) ? state.excludedDetailIds : []);
    if (included) {
      current.delete(normalizedId);
    } else {
      current.add(normalizedId);
    }
    state.excludedDetailIds = Array.from(current);
  }
  function updateDetailValue(item2, field2, value) {
    const normalizedValue = field2 === "qty" ? positiveInteger(value, 1) : round1(Math.max(0.1, clampNumber(value, 0.1)));
    if (item2.source === "custom") {
      const detail = (state.customDetails || []).find((candidate) => candidate.id === item2.id);
      if (detail) detail[field2] = normalizedValue;
    } else {
      state.detailOverrides = sanitizeDetailOverrides({
        ...state.detailOverrides,
        [item2.id]: {
          width_mm: field2 === "width_mm" ? normalizedValue : item2.width_mm,
          height_mm: field2 === "height_mm" ? normalizedValue : item2.height_mm,
          qty: field2 === "qty" ? normalizedValue : item2.qty
        }
      });
    }
  }
  function getWorkingDepth(module) {
    return Math.max(
      0,
      module.depth_mm - backDepthAllowance(state, module)
    );
  }
  function buildEqualShelfGaps(module) {
    if (module.shelves_count <= 0) {
      return [];
    }
    const gapCount = module.shelves_count + 1;
    if (gapCount <= 0) {
      return [];
    }
    const totalGapMm = Math.max(
      0,
      moduleInteriorHeight(module, state.materialThickness_mm) - module.shelves_count * state.materialThickness_mm
    );
    const gap2 = gapCount > 0 ? totalGapMm / gapCount : 0;
    return Array.from({ length: gapCount }, () => round1(gap2));
  }
  function resetModuleShelfGaps(module) {
    const sanitized = sanitizeModule(module, 0);
    if (!moduleSupportsShelves2(sanitized) || sanitized.shelves_count <= 0) {
      return {
        ...module,
        shelves_count: sanitized.shelves_count,
        partitions_count: sanitized.partitions_count,
        shelfGaps_mm: [],
        shelfGapLocks: []
      };
    }
    return {
      ...module,
      shelfGaps_mm: buildEqualShelfGaps(sanitized),
      shelfGapLocks: Array.from({ length: sanitized.shelves_count + 1 }, () => false)
    };
  }
  function ensureShelfGaps(module) {
    if (module.shelves_count <= 0) {
      module.shelfGaps_mm = [];
      module.shelfGapLocks = [];
      return module.shelfGaps_mm;
    }
    if (!Array.isArray(module.shelfGaps_mm) || module.shelfGaps_mm.length !== module.shelves_count + 1) {
      module.shelfGaps_mm = buildEqualShelfGaps(module);
    }
    if (!Array.isArray(module.shelfGapLocks) || module.shelfGapLocks.length !== module.shelves_count + 1) {
      module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
    }
    module.shelfGaps_mm = module.shelfGaps_mm.map((gap2) => round1(Math.max(0, clampNumber(gap2, 0))));
    module.shelfGapLocks = module.shelfGapLocks.map((value) => Boolean(value));
    return module.shelfGaps_mm;
  }
  function ensureShelfDrillingSettings(module) {
    module.shelfHoleEdgeFront_mm = round1(Math.max(0, clampNumber(module.shelfHoleEdgeFront_mm, DEFAULT_SHELF_HOLE_EDGE_MM)));
    module.shelfHoleEdgeBack_mm = round1(Math.max(0, clampNumber(module.shelfHoleEdgeBack_mm, DEFAULT_SHELF_HOLE_EDGE_MM)));
    setHangerOpenings(module, hangerOpeningIndices(module));
    module.shelfHoleModes = Array.from(
      { length: module.shelves_count },
      (_, index) => module.shelfHoleModes?.[index] === 1 ? 1 : 3
    );
    module.shelfGuidesEnabled = Boolean(module.shelfGuidesEnabled);
    module.shelfGuides = Array.isArray(module.shelfGuides) ? module.shelfGuides.map((guide, index) => sanitizeShelfGuide(guide, index)) : [];
    module.shelfGuideHoleOffsets_mm = sanitizeGuideHoleOffsets(
      module.shelfGuideHoleOffsets_mm ?? module.shelfGuides?.[0]?.holeOffsets_mm
    );
  }
  function calculateWorkingShelfGaps(module) {
    ensureShelfGaps(module);
    const totalGapMm = Math.max(
      0,
      moduleInteriorHeight(module, state.materialThickness_mm) - module.shelves_count * state.materialThickness_mm
    );
    const fixedSum = module.shelfGaps_mm.reduce(
      (sum, gap2, index) => module.shelfGapLocks[index] ? sum + gap2 : sum,
      0
    );
    const unlockedIndexes = module.shelfGapLocks.map((locked, index) => locked ? -1 : index).filter((index) => index >= 0);
    const remainingMm = totalGapMm - fixedSum;
    const autoGapMm = unlockedIndexes.length > 0 ? round1(Math.max(0, remainingMm) / unlockedIndexes.length) : 0;
    return {
      autoGapMm,
      remainingMm: round1(remainingMm),
      workingGaps: module.shelfGaps_mm.map(
        (gap2, index) => module.shelfGapLocks[index] ? round1(gap2) : autoGapMm
      )
    };
  }
  function validateProject() {
    const warnings = [];
    if (!state.modules.length) {
      warnings.push("\u0412 \u043F\u0440\u043E\u0435\u043A\u0442\u0435 \u043D\u0435\u0442 \u043D\u0438 \u043E\u0434\u043D\u043E\u0433\u043E \u043C\u043E\u0434\u0443\u043B\u044F.");
    }
    state.modules.forEach((module) => {
      if (module.width_mm <= 0) warnings.push(`${module.id}: \u0448\u0438\u0440\u0438\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0.`);
      if (module.height_mm <= 0) warnings.push(`${module.id}: \u0432\u044B\u0441\u043E\u0442\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0.`);
      if (module.depth_mm <= 0) warnings.push(`${module.id}: \u0433\u043B\u0443\u0431\u0438\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0.`);
      if (clampNumber(module.qty, 0) <= 0) warnings.push(`${module.id}: \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0.`);
      if (module.shelves_count < 0) warnings.push(`${module.id}: \u043F\u043E\u043B\u043A\u0438 \u043D\u0435 \u043C\u043E\u0433\u0443\u0442 \u0431\u044B\u0442\u044C \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u043C\u0438.`);
      if (module.partitions_count < 0) warnings.push(`${module.id}: \u043F\u0435\u0440\u0435\u0433\u043E\u0440\u043E\u0434\u043A\u0438 \u043D\u0435 \u043C\u043E\u0433\u0443\u0442 \u0431\u044B\u0442\u044C \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u043C\u0438.`);
      if (module.width_mm <= state.materialThickness_mm * 2) warnings.push(`${module.id}: \u0448\u0438\u0440\u0438\u043D\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u0430 \u0434\u043B\u044F \u0434\u0432\u0443\u0445 \u0431\u043E\u043A\u043E\u0432\u0438\u043D.`);
      if (module.height_mm <= state.materialThickness_mm * 2) warnings.push(`${module.id}: \u0432\u044B\u0441\u043E\u0442\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u0430 \u0434\u043B\u044F \u0434\u043D\u0430 \u0438 \u043A\u0440\u044B\u0448\u0438.`);
      if (getWorkingDepth(module) <= 0) warnings.push(`${module.id}: \u0440\u0430\u0431\u043E\u0447\u0430\u044F \u0433\u043B\u0443\u0431\u0438\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0.`);
      for (const [i, scheme2] of Object.entries(copyOpeningFacades(module.openingFacadeSchemes, module.shelves_count))) {
        const plan = planOpeningFacades(module, scheme2, visualShelfOpenings(module, state)[Number(i)], state.drawerSlideSystem, drawerSlideCalculationSettings(state.drawerSlideSystem), state.materialThickness_mm);
        if (plan.error) warnings.push(`${module.id}, \u043F\u0440\u043E\u0451\u043C ${Number(i) + 1}: ${plan.error}`);
      }
      if (hangerOpeningIndices(module).length) {
        const error = calculateShelfDrilling(module, state).hangerError;
        if (error) warnings.push(`${module.id}: ${error}`);
      }
      warnings.push(...drawerSectionProblems(module, state, drawerSlideCalculationSettings(state.drawerSlideSystem)).map((problem) => `${module.id}: ${problem}`));
      warnings.push(...sectionShelfProblems(module, state).map((problem) => `${module.id}: ${problem}`));
      const setError = relinkDrawerSet(module, state, drawerSlideCalculationSettings(state.drawerSlideSystem)).error;
      if (setError) warnings.push(`${module.id}: \u044F\u0449\u0438\u043A\u0438 \u043D\u0435 \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u0430\u043D\u044B \u0432\u043C\u0435\u0441\u0442\u0435 \u0441 \u0444\u0430\u0441\u0430\u0434\u0430\u043C\u0438. ${setError}`);
      if (module.drawers?.some((d) => d.depth_mm > getWorkingDepth(module))) warnings.push(`${module.id}: \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0430\u044F \u0434\u043B\u0438\u043D\u043D\u0435\u0435 \u0440\u0430\u0431\u043E\u0447\u0435\u0439 \u0433\u043B\u0443\u0431\u0438\u043D\u044B. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u044F\u0449\u0438\u043A\u0438.`);
    });
    warnings.push(...facadeProblemLines());
    const usableLength = state.strip.length_mm - state.strip.trimEdge_mm * 2;
    if (state.materialThickness_mm <= 0) warnings.push("\u0422\u043E\u043B\u0449\u0438\u043D\u0430 \u043C\u0430\u0442\u0435\u0440\u0438\u0430\u043B\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0.");
    if ((state.backPanelEnabled || state.modules.some((m) => moduleHasBack(state, m))) && state.backPanelThickness_mm <= 0) warnings.push("\u0422\u043E\u043B\u0449\u0438\u043D\u0430 \u0437\u0430\u0434\u043D\u0435\u0439 \u0441\u0442\u0435\u043D\u043A\u0438 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0.");
    if (state.backPanelInset_mm < 0) warnings.push("\u0423\u043C\u0435\u043D\u044C\u0448\u0435\u043D\u0438\u0435 \u0437\u0430\u0434\u043D\u0435\u0439 \u0441\u0442\u0435\u043D\u043A\u0438 \u043D\u0435 \u043C\u043E\u0436\u0435\u0442 \u0431\u044B\u0442\u044C \u043E\u0442\u0440\u0438\u0446\u0430\u0442\u0435\u043B\u044C\u043D\u044B\u043C.");
    if (usableLength <= 0) warnings.push("\u0422\u043E\u0440\u0446\u043E\u0432\u043A\u0430 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0443\u044E \u0434\u043B\u0438\u043D\u0443 \u043F\u043E\u043B\u043E\u0441\u044B.");
    return Array.from(new Set(warnings));
  }
  function calculateDetails() {
    const result = calculateExtendedDetails(state, { drawerSlideSettings: drawerSlideCalculationSettings(state.drawerSlideSystem) });
    state.customDetails = result.normalizedCustomDetails;
    state.excludedDetailIds = result.validExcludedDetailIds;
    return result;
  }
  function getGapLetter(index) {
    return String.fromCharCode(65 + index);
  }
  function buildMarksFromGaps(topBottomThicknessMm, shelfThicknessMm, gaps, shelfCount) {
    if (shelfCount <= 0) {
      return [];
    }
    const marks = [];
    let hole = topBottomThicknessMm + gaps[0] + topBottomThicknessMm + 5;
    marks.push(round1(hole));
    for (let index = 1; index < shelfCount; index += 1) {
      hole += gaps[index] + shelfThicknessMm;
      marks.push(round1(hole));
    }
    return marks;
  }
  function facadeProblemLines(project = state) {
    return combinaFrontProblems(project, drawerSlideCalculationSettings(state.drawerSlideSystem)).map(({ moduleId, text: text3 }) => `${moduleId}: ${text3}`);
  }
  function facadeExportStop() {
    const problems = facadeProblemLines();
    return problems.length ? `\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D, \u0432 \u0444\u0430\u0441\u0430\u0434\u0430\u0445 \u0435\u0441\u0442\u044C \u043E\u0448\u0438\u0431\u043A\u0438:
${problems.join("\n")}

\u0418\u0441\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u0438\u0445 \u043A\u043D\u043E\u043F\u043A\u043E\u0439 \xAB\u0424\u0430\u0441\u0430\u0434\u044B\xBB \u0443 \u0441\u043E\u0441\u0442\u0430\u0432\u043D\u043E\u0433\u043E \u0438\u0437\u0434\u0435\u043B\u0438\u044F \u0438\u043B\u0438 \u043E\u0442\u043C\u0435\u043D\u0438\u0442\u0435 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435, \u043F\u043E\u0441\u043B\u0435 \u043A\u043E\u0442\u043E\u0440\u043E\u0433\u043E \u043E\u043D\u0438 \u043F\u043E\u044F\u0432\u0438\u043B\u0438\u0441\u044C.` : "";
  }
  function blockInvalidFacadeExport() {
    const message = facadeExportStop();
    if (message) browserIo.alert(message);
    return Boolean(message);
  }
  function blockInvalidDrillingExport(modules = state.modules, { drilling = true } = {}) {
    if (blockInvalidFacadeExport()) return true;
    const settings = drawerSlideCalculationSettings(state.drawerSlideSystem);
    const errors = modules.flatMap((module) => (drilling ? drillingExportProblems : drawerSectionProblems)(module, state, settings).map((message) => `${module.id}: ${message}`));
    if (!errors.length) return false;
    browserIo.alert(`\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D, \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 ${drilling ? "\u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443" : "\u044F\u0449\u0438\u043A\u0438"}:
` + errors.join("\n"));
    return true;
  }
  function downloadShelfSideSvg(module) {
    if (blockInvalidDrillingExport([module])) return;
    const project = String(state.projectName || "project").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_");
    const save = (svg, name2) => browserIo.downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), `${project}_${module.id}_${name2}.svg`);
    if (!hasSectionDrilling(module)) return save(buildShelfSideSvg(module, state), "side");
    drillingFaces(module, state).filter((face) => face.points.length).forEach((face) => save(buildDrillingFaceSvg(module, face), face.key));
  }
  function renderShelfSidePreviewSvg(module) {
    const width = Math.max(1, getWorkingDepth(module));
    const height = Math.max(1, module.height_mm);
    const boardThickness = Math.max(1, state.materialThickness_mm);
    const shelfThickness = boardThickness;
    const { workingGaps: gaps } = calculateWorkingShelfGaps(module);
    const scale = Math.min(260 / width, 680 / height);
    const scaledWidth = width * scale;
    const scaledHeight = height * scale;
    const x = 4;
    const y = 4;
    const viewWidth = scaledWidth + 2 * x;
    const viewHeight = scaledHeight + 2 * y;
    const labelSize = Math.min(13, scaledWidth / 7, scaledHeight / 8);
    const boardPx = Math.max(2, boardThickness * scale);
    const shelfPx = Math.max(2, shelfThickness * scale);
    const drilling = calculateShelfDrilling(module, state);
    const boards = [
      `<rect x="${x}" y="${y}" width="${scaledWidth}" height="${boardPx}" fill="#c7ccd4" />`,
      ...hasBottomPanel(module) ? [`<rect x="${x}" y="${y + scaledHeight - boardPx}" width="${scaledWidth}" height="${boardPx}" fill="#c7ccd4" />`] : []
    ];
    const labels = [];
    let cursorMm = boardThickness + gaps[0];
    for (let index = 0; index < module.shelves_count; index += 1) {
      const shelfTop = y + cursorMm * scale;
      boards.push(
        `<rect x="${x}" y="${shelfTop}" width="${scaledWidth}" height="${shelfPx}" fill="#c7ccd4" />`
      );
      const gapCenterMm = boardThickness + gaps.slice(0, index + 1).reduce((sum, gap2) => sum + gap2, 0) + shelfThickness * index - gaps[index] / 2;
      const guideY2 = y + gapCenterMm * scale;
      labels.push(
        `<text x="${x + scaledWidth / 2}" y="${guideY2}" fill="#344253" font-size="${labelSize}" text-anchor="middle" dominant-baseline="middle">${getGapLetter(index)} = ${round1(gaps[index])}</text>`
      );
      cursorMm += shelfThickness + gaps[index + 1];
    }
    if (gaps.length > 0) {
      const bottomCenterMm = boardThickness + gaps.slice(0, gaps.length).reduce((sum, gap2) => sum + gap2, 0) + shelfThickness * module.shelves_count - gaps[gaps.length - 1] / 2;
      labels.push(
        `<text x="${x + scaledWidth / 2}" y="${y + bottomCenterMm * scale}" fill="#344253" font-size="${labelSize}" text-anchor="middle" dominant-baseline="middle">${getGapLetter(gaps.length - 1)} = ${round1(gaps[gaps.length - 1])}</text>`
      );
    }
    const holes = drilling.points.map(
      (point) => `<circle ${point.kind === "hanger" ? 'data-hanger-hole="true"' : ""} cx="${x + point.x * scale}" cy="${y + point.y * scale}" r="${Math.max(1.5, SHELF_HOLE_DIAMETER_MM * scale / 2)}" fill="none" stroke="${point.invalid ? "#c24141" : "#111"}" stroke-width="1.2" />`
    ).join("");
    for (const point of drilling.points.filter((p) => p.kind === "hanger")) labels.push(`<text data-hanger-mark="true" x="${round1(x + point.x * scale + 5)}" y="${round1(y + point.y * scale - 5)}" font-size="${Math.min(labelSize, 10)}" fill="#344253">\u0428 \u2193 ${point.y}</text>`);
    return `
    <svg class="shelf-side-diagram" viewBox="0 0 ${viewWidth} ${viewHeight}" role="img" aria-label="\u0411\u043E\u043A\u043E\u0432\u0438\u043D\u0430 ${escapeHtml(module.id)}">
      <rect x="${x}" y="${y}" width="${scaledWidth}" height="${scaledHeight}" fill="none" stroke="#2c241b" stroke-width="1.2" />
      ${boards.join("")}
      ${holes}
      ${labels.join("")}
    </svg>
  `;
  }
  function openPreviewLightbox(title, svgMarkup) {
    previewLightbox.open(title, svgMarkup);
  }
  function moduleThumbnail(module, detailed = false) {
    return renderModuleIsometric(module, state, drawerSlideCalculationSettings(state.drawerSlideSystem), detailed);
  }
  function getCombinaForModule(module) {
    return module.combina ? collectCombinas(state.modules, state.combinaVoids).find((g) => g.id === module.combina.id) : null;
  }
  function moduleThumbnailWithLocation(module) {
    const view = moduleThumbnail(module);
    if (!module.combina) return view;
    const group = getCombinaForModule(module);
    if (!group) return view;
    return `<span class="combina-preview-pair"><span class="combina-part-view">${view}</span><span class="combina-location"><small>\u0412 \u0438\u0437\u0434\u0435\u043B\u0438\u0438</small>${renderCombinaSvg(group, { thickness: state.materialThickness_mm, selectedId: module.id, compact: true })}</span></span>`;
  }
  function combinaGeometry(module) {
    return moduleGeometry(module, state, drawerSlideCalculationSettings(state.drawerSlideSystem));
  }
  function openModuleCard(id, page = "main") {
    if (!state.modules.some((m) => m.id === id)) return;
    selectWorkspaceModule(state, id);
    if (page === "drawers" || page === "shelves") {
      state.activePage = page;
      updateActivePage();
      if (page === "drawers") renderDrawerWorkspace();
      else renderShelfWorkspace();
      saveState();
      browserIo.nextFrame(() => browserIo.scrollToElement(page === "drawers" ? "#drawer-workspace-editor" : "#shelf-workspace-editor"));
      return;
    }
    state.activePage = "main";
    updateActivePage();
    const card = Array.from(elements.modulesList.querySelectorAll(".module-card")).find((c) => c.dataset.moduleId === id);
    if (!card) return;
    selectWorkspaceModule(state, id);
    saveState();
    card.classList.add("is-expanded");
    card.querySelector(".module-expand")?.setAttribute("aria-expanded", "true");
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.remove("module-card-highlight");
    browserIo.nextFrame(() => card.classList.add("module-card-highlight"));
  }
  function openCombina(groupId) {
    const group = groupId ? collectCombinas(state.modules, state.combinaVoids).find((g) => g.id === groupId) : null;
    if (groupId && !group) return;
    const id = group?.id || `combina:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    openCombinaEditor({ documentRef: document, group, thickness: state.materialThickness_mm, onSave(draft, open) {
      const previous = group ? group.modules : [];
      const compact = group ? group.columns.flatMap((col, i) => col.cells.map((c, j) => ({ ...c.module, combina: { ...c.module.combina, column: i, row: col.cells.length - 1 - j } })).filter((m) => !m.empty)) : [];
      const result = modulesFromCombina(draft, { id, previous: compact, thickness: state.materialThickness_mm, makeModule(created) {
        const module = createDefaultModule(state.modules.length + created.length);
        module.id = createNextModuleId([...state.modules, ...created]);
        return module;
      } });
      const previousIds = new Set(previous.map((m) => m.id));
      const changed = result.modules.some((m) => {
        const old = previous.find((p) => p.id === m.id);
        return old && (old.width_mm !== m.width_mm || old.height_mm !== m.height_mm || old.depth_mm !== m.depth_mm);
      });
      if (group && (changed || result.removed.length)) {
        const removal = result.removed.length ? ` \u0411\u0443\u0434\u0443\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u0430: ${result.removed.map((m) => m.id).join(", ")}.` : "";
        if (!browserIo.confirm("\u0418\u0437\u043C\u0435\u043D\u044F\u0442\u0441\u044F \u0433\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432. \u0417\u0430\u0437\u043E\u0440\u044B \u043F\u043E\u043B\u043E\u043A \u043F\u0440\u0438 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0438 \u0432\u044B\u0441\u043E\u0442\u044B \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F; \u044F\u0449\u0438\u043A\u0438, \u0444\u0430\u0441\u0430\u0434\u044B \u0438 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443 \u043D\u0443\u0436\u043D\u043E \u043F\u0435\u0440\u0435\u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C." + removal + " \u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C?")) return false;
      }
      const index = group ? state.modules.findIndex((m) => previousIds.has(m.id)) : 0;
      const rest = state.modules.filter((m) => !previousIds.has(m.id));
      rest.splice(Math.max(0, index), 0, ...result.modules);
      state.modules = rest;
      state.combinaVoids = [...(state.combinaVoids || []).filter((v) => v.combina?.id !== id), ...result.voids];
      state.cutChecklist = { strips: {}, cuts: {} };
      pendingHistoryLabel = group ? "\u0420\u0430\u0437\u0431\u0438\u0432\u043A\u0430: " + group.name : "\u0421\u043E\u0437\u0434\u0430\u043D\u043E \u0438\u0437\u0434\u0435\u043B\u0438\u0435: " + draft.name;
      rerender();
      if (open) {
        const picked = result.modules.find((m) => m.combina.column === open.column && m.combina.row === draft.columns[open.column].rows.length - 1 - open.row);
        if (picked) browserIo.nextFrame(() => state.activePage === "visual" ? visualSelect(picked.id, open.page === "drawers" ? "drawers" : open.page === "shelves" ? "guides" : "body") : openModuleCard(picked.id, open.page));
      } else if (state.activePage !== "visual") browserIo.nextFrame(() => elements.combinaOverviews?.scrollIntoView({ behavior: "smooth", block: "start" }));
      return true;
    } });
  }
  function deleteProjectModules(ids = [], groupIds = []) {
    const plan = planModuleDeletion(state, ids, groupIds);
    if (!plan.removed.length) return false;
    const names = collectCombinas(state.modules, state.combinaVoids).filter((g) => plan.removedGroups.has(g.id)).map((g) => g.name);
    const lines = [`\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u043C\u043E\u0434\u0443\u043B\u0438 (${plan.removed.length}): ${plan.removed.map((m) => m.id).join(", ")}?`];
    if (names.length) lines.push(`\u0426\u0435\u043B\u0438\u043A\u043E\u043C \u0431\u0443\u0434\u0443\u0442 \u0443\u0434\u0430\u043B\u0435\u043D\u044B \u0438\u0437\u0434\u0435\u043B\u0438\u044F: ${names.join(", ")}.`);
    if (plan.openings.length) lines.push("\u041D\u0430 \u043C\u0435\u0441\u0442\u0435 \u0443\u0434\u0430\u043B\u0451\u043D\u043D\u044B\u0445 \u0448\u043A\u0430\u0444\u043E\u0432 \u0432 \u043E\u0441\u0442\u0430\u0432\u0448\u0438\u0445\u0441\u044F \u043A\u043E\u043C\u0431\u0438\u043D\u0430\u0445 \u043F\u043E\u044F\u0432\u044F\u0442\u0441\u044F \u043F\u0440\u043E\u0451\u043C\u044B. \u0414\u0440\u0443\u0433\u0438\u0435 \u0448\u043A\u0430\u0444\u044B \u043D\u0435 \u0441\u0434\u0432\u0438\u043D\u0443\u0442\u0441\u044F.");
    if (plan.removedCustomCount) lines.push(`\u0423\u0434\u0430\u043B\u044F\u0442\u0441\u044F \u0442\u0430\u043A\u0436\u0435 \u0441\u0432\u044F\u0437\u0430\u043D\u043D\u044B\u0435 \u0440\u0443\u0447\u043D\u044B\u0435 \u0434\u0435\u0442\u0430\u043B\u0438: ${plan.removedCustomCount}.`);
    if (state.stripManualLayout) lines.push("\u0420\u0443\u0447\u043D\u0430\u044F \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0430 \u0440\u0430\u0441\u043F\u0438\u043B\u0430 \u0431\u0443\u0434\u0435\u0442 \u0441\u0431\u0440\u043E\u0448\u0435\u043D\u0430 \u0434\u043B\u044F \u043F\u0435\u0440\u0435\u0441\u0447\u0451\u0442\u0430 \u0434\u0435\u0442\u0430\u043B\u0435\u0439.");
    const known = new Set(facadeProblemLines()), broken = facadeProblemLines({ ...state, modules: plan.modules, combinaVoids: plan.voids }).filter((line2) => !known.has(line2));
    if (broken.length) lines.push(`\u0424\u0430\u0441\u0430\u0434\u044B \u043F\u0440\u0438\u0434\u0451\u0442\u0441\u044F \u043F\u043E\u043F\u0440\u0430\u0432\u0438\u0442\u044C, \u0434\u043E \u044D\u0442\u043E\u0433\u043E \u044D\u043A\u0441\u043F\u043E\u0440\u0442 \u0431\u0443\u0434\u0435\u0442 \u0437\u0430\u043A\u0440\u044B\u0442:
${broken.join("\n")}`);
    lines.push("\u0414\u0435\u0439\u0441\u0442\u0432\u0438\u0435 \u043C\u043E\u0436\u043D\u043E \u043E\u0442\u043C\u0435\u043D\u0438\u0442\u044C \u0432 \u0432\u0438\u0437\u0443\u0430\u043B\u044C\u043D\u043E\u043C \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440\u0435.");
    if (!browserIo.confirm(lines.join("\n\n"))) return false;
    historyManager();
    state.modules = plan.modules;
    state.combinaVoids = plan.voids;
    state.customDetails = plan.customDetails;
    state.detailOverrides = plan.detailOverrides;
    state.excludedDetailIds = plan.excludedDetailIds;
    state.stripManualLayout = null;
    const valid = new Set(state.modules.map((m) => m.id));
    state.selectedModuleIds = (state.selectedModuleIds || []).filter((id) => valid.has(id));
    selectWorkspaceModule(state);
    state.cutChecklist = { strips: {}, cuts: {} };
    Object.assign(visualUi, { shelfIndex: null, openingIndex: null, advanced: false });
    pendingHistoryLabel = names.length ? `\u0423\u0434\u0430\u043B\u0435\u043D\u043E \u0438\u0437\u0434\u0435\u043B\u0438\u0435: ${names.join(", ")}` : `\u0423\u0434\u0430\u043B\u0435\u043D\u044B \u043C\u043E\u0434\u0443\u043B\u0438: ${plan.removed.map((m) => m.id).join(", ")}`;
    rerender();
    return true;
  }
  function openModuleDeletionPicker(active) {
    const modal = document.createElement("div");
    modal.className = "modal-backdrop module-deletion-modal";
    const selected = new Set(state.selectedModuleIds?.length ? state.selectedModuleIds : active ? [active.id] : []);
    modal.innerHTML = `<section class="modal-panel" role="dialog" aria-modal="true" aria-label="\u0423\u0434\u0430\u043B\u0435\u043D\u0438\u0435 \u043C\u043E\u0434\u0443\u043B\u0435\u0439"><header class="modal-head"><h2>\u0423\u0434\u0430\u043B\u0435\u043D\u0438\u0435 \u043C\u043E\u0434\u0443\u043B\u0435\u0439</h2><button type="button" class="icon-button" data-delete-close aria-label="\u0417\u0430\u043A\u0440\u044B\u0442\u044C">\xD7</button></header><p>\u041E\u0442\u043C\u0435\u0442\u044C\u0442\u0435 \u0448\u043A\u0430\u0444\u044B. \u0412 \u043A\u043E\u043C\u0431\u0438\u043D\u0435 \u0438\u0445 \u043C\u0435\u0441\u0442\u0430 \u0441\u0442\u0430\u043D\u0443\u0442 \u043F\u0440\u043E\u0451\u043C\u0430\u043C\u0438; \u0435\u0441\u043B\u0438 \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u0441\u0435 \u0448\u043A\u0430\u0444\u044B, \u0443\u0434\u0430\u043B\u0438\u0442\u0441\u044F \u0432\u0441\u044F \u043A\u043E\u043C\u0431\u0438\u043D\u0430.</p><form><div class="module-deletion-list">${state.modules.map((m) => `<label><input type="checkbox" name="module" value="${escapeHtml(m.id)}" ${selected.has(m.id) ? "checked" : ""}><span><strong>${escapeHtml(m.id)}</strong> ${escapeHtml(m.combina?.name || "\u041E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u0448\u043A\u0430\u0444")}<small>${m.width_mm} \xD7 ${m.height_mm} \xD7 ${m.depth_mm} \u043C\u043C</small></span></label>`).join("")}</div><div class="modal-form-actions"><button type="button" class="button button-light" data-delete-close>\u041E\u0442\u043C\u0435\u043D\u0430</button><button type="submit" class="button button-light button-delete">\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0435</button></div></form></section>`;
    document.body.append(modal);
    const form = modal.querySelector("form"), submit = form.querySelector('[type="submit"]');
    const checked = () => [...form.querySelectorAll("input:checked")].map((e) => e.value);
    const sync = () => {
      const n = checked().length;
      submit.disabled = !n;
      submit.textContent = `\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0435 (${n})`;
    };
    sync();
    form.addEventListener("change", sync);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (deleteProjectModules(checked())) modal.remove();
    });
    modal.querySelectorAll("[data-delete-close]").forEach((b) => b.onclick = () => modal.remove());
    modal.addEventListener("keydown", (e) => {
      if (e.key === "Escape") modal.remove();
    });
    modal.querySelector("input:checked")?.focus();
  }
  var combinaViewModes = /* @__PURE__ */ new Map();
  function refreshCombinaOverviews() {
    renderCombinaOverviews({
      host: elements.combinaOverviews,
      groups: collectCombinas(state.modules, state.combinaVoids),
      thickness: state.materialThickness_mm,
      geometry: combinaGeometry,
      onEdit: openCombina,
      onFronts: openCombinaFronts,
      onFrontsSheet: openCombinaFrontsSheet,
      renderFronts: (group) => renderCombinaFrontsSvg(group, { project: state, thickness: state.materialThickness_mm, geometry: combinaGeometry }),
      renderFrontTable: (group) => group.fronts ? renderFrontPartsTable(combinaFrontSummary(group)) : "",
      onOpen: openModuleCard,
      viewMode: (group) => combinaViewModes.get(group.id) || "front",
      renderIsometric: (group) => renderCombinaIsometric(group, { project: state, settings: drawerSlideCalculationSettings(state.drawerSlideSystem), interactive: true }),
      onViewChange(id, mode) {
        combinaViewModes.set(id, ["3d", "fronts"].includes(mode) ? mode : "front");
        refreshCombinaOverviews();
      },
      onRename(id, name2) {
        if (!renameCombina(state, id, name2)) return false;
        rerender();
        return true;
      },
      onDelete(id) {
        deleteProjectModules([], [id]);
      },
      onDissolve(id) {
        if (!browserIo.confirm("\u0420\u0430\u0437\u044A\u0435\u0434\u0438\u043D\u0438\u0442\u044C \u043A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0446\u0438\u044E? \u0412\u0441\u0435 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0438 \u0438\u0445 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u043E\u0441\u0442\u0430\u043D\u0443\u0442\u0441\u044F \u0432 \u043F\u0440\u043E\u0435\u043A\u0442\u0435 \u043A\u0430\u043A \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0435 \u043C\u043E\u0434\u0443\u043B\u0438.")) return;
        state.modules.filter((m) => m.combina?.id === id).forEach(withoutCombina);
        state.combinaVoids = (state.combinaVoids || []).filter((v) => v.combina?.id !== id);
        rerender();
      }
    });
  }
  function openCombinaFronts(groupId) {
    const group = collectCombinas(state.modules, state.combinaVoids).find((g) => g.id === groupId);
    if (!group) return;
    openCombinaFrontsWizard({
      documentRef: document,
      group,
      project: state,
      settings: drawerSlideCalculationSettings(state.drawerSlideSystem),
      onEditBreakdown() {
        openCombina(groupId);
      },
      onApply(result) {
        state.modules = result.modules;
        state.combinaVoids = result.voids;
        state.cutChecklist = { strips: {}, cuts: {} };
        combinaViewModes.set(groupId, "fronts");
        pendingHistoryLabel = `\u0424\u0430\u0441\u0430\u0434\u044B: ${group.name}`;
        rerender();
      }
    });
  }
  function openCombinaFrontsSheet(groupId) {
    if (blockInvalidFacadeExport()) return;
    const group = collectCombinas(state.modules, state.combinaVoids).find((g) => g.id === groupId);
    if (!group?.fronts) return;
    openFrontsSheet({
      documentRef: document,
      group,
      project: state,
      settings: drawerSlideCalculationSettings(state.drawerSlideSystem),
      onPrint: (html) => browserIo.printHtmlDocument(html, "fronts-sheet-frame"),
      onSave(sheet) {
        for (const item2 of [...state.modules, ...state.combinaVoids || []]) if (item2.combina?.id === groupId && item2.combina.fronts) item2.combina.fronts = { ...item2.combina.fronts, sheet };
        saveState(`\u041B\u0438\u0441\u0442 \u0444\u0430\u0441\u0430\u0434\u043E\u0432: ${group.name}`);
      }
    });
  }
  function combinaFrontSummary(group) {
    return {
      rows: summarizeFrontParts(combinaFrontParts(group, state, drawerSlideCalculationSettings(state.drawerSlideSystem))),
      problems: planCombinaFronts(group)?.problems || [],
      notes: combinaFrontNotes(group, state),
      hinges: combinaHinges(group, state).rows
    };
  }
  function buildLabelPdfFilename(projectName, format) {
    const safeName = String(projectName || "labels").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_").slice(0, 80) || "labels";
    return `${safeName}-labels-${format}.pdf`;
  }
  function renderLabelCanvas(settings) {
    return renderCanvasModel(buildLabelCanvasModel(settings), browserIo.createCanvas);
  }
  function buildLabelPdfPages2(settings) {
    const modules = state.modules.map((module, index) => sanitizeModule(module, index));
    return buildLabelPdfPages(modules, settings, {
      materialThicknessMm: state.materialThickness_mm,
      getWorkingShelfGaps: (module) => calculateWorkingShelfGaps(module).workingGaps,
      getCombinaLocation: getCombinaForModule
    });
  }
  function buildLabelPdfBlob(settings) {
    const config = getLabelFormatConfig(settings.format);
    const pages = buildLabelPdfPages2(settings).map((pageSettings) => {
      const canvas = renderLabelCanvas(pageSettings);
      return {
        widthPt: config.widthMm * PDF_MM_TO_PT,
        heightPt: config.heightMm * PDF_MM_TO_PT,
        imageWidth: canvas.width,
        imageHeight: canvas.height,
        imageBytes: browserIo.dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.96))
      };
    });
    return encodeJpegPagesPdf(pages);
  }
  function buildNestingPartLabelPages2(plan) {
    return buildNestingPartLabelPages(plan, state.projectName);
  }
  function renderNestingPartLabelCanvas(label) {
    return renderCanvasModel(buildNestingLabelCanvasModel(label), browserIo.createCanvas);
  }
  function buildNestingPartLabelsPdfBlob(plan) {
    const config = getLabelFormatConfig("50x30");
    const pages = buildNestingPartLabelPages2(plan).map((label) => {
      const canvas = renderNestingPartLabelCanvas(label);
      return {
        widthPt: config.widthMm * PDF_MM_TO_PT,
        heightPt: config.heightMm * PDF_MM_TO_PT,
        imageWidth: canvas.width,
        imageHeight: canvas.height,
        imageBytes: browserIo.dataUrlToBytes(canvas.toDataURL("image/jpeg", 0.96))
      };
    });
    return encodeJpegPagesPdf(pages);
  }
  function downloadNestingSheetPartLabels(sheet) {
    if (!sheet?.placements?.length || blockInvalidFacadeExport()) return;
    const safeProject = String(state.projectName || "project").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_").slice(0, 80) || "project";
    const plan = { sheets: [sheet] };
    browserIo.downloadBlob(
      buildNestingPartLabelsPdfBlob(plan),
      `${safeProject}_sheet-${sheet.sheetNo}_parts-labels-50x30.pdf`
    );
  }
  function buildModulePdfPage(module) {
    const hasShelves = moduleSupportsShelves2(module) && module.shelves_count > 0;
    const hasGuides2 = moduleSupportsShelves2(module) && module.shelfGuidesEnabled && module.shelfGuides.length > 0;
    const drilling = hasShelves || hasGuides2 || hangerOpeningIndices(module).length ? calculateShelfDrilling(module, state) : null;
    const group = getCombinaForModule(module);
    return renderProjectModulePdfPage({
      module,
      locationSvg: group ? renderCombinaSvg(group, { thickness: state.materialThickness_mm, selectedId: module.id, compact: true }) : "",
      moduleSvg: moduleThumbnail(module),
      sideSvg: drilling ? renderShelfSidePreviewSvg(module) : "",
      drilling,
      gaps: hasShelves ? calculateWorkingShelfGaps(module).workingGaps : [],
      supportsShelves: moduleSupportsShelves2(module),
      supportsPartitions: moduleSupportsInterior(module)
    });
  }
  function combinaFrontsPdfPage(group) {
    if (!group.fronts) return "";
    return `<section class="pdf-page pdf-combina-page pdf-fronts-page"><div class="pdf-page-head"><div><div class="pdf-kicker">\u0424\u0430\u0441\u0430\u0434\u044B \u0438 \u043F\u043B\u0430\u043D\u043A\u0438</div><h1>${escapeHtml(group.name)}</h1></div></div><style>.pdf-fronts-drawing svg{display:block;width:100%;height:125mm;margin-bottom:5mm}</style><div class="pdf-fronts-drawing">${renderCombinaFrontsSvg(group, { project: state, thickness: state.materialThickness_mm, geometry: combinaGeometry })}</div>${renderFrontPartsTable(combinaFrontSummary(group), { pdf: true })}</section>`;
  }
  function buildProjectPdfHtml(options = state.pdfSettings) {
    const settings = sanitizePdfSettings(options);
    const details = calculateDetails();
    const groupPages = collectCombinas(state.modules, state.combinaVoids).map((group) => `<section class="pdf-page pdf-combina-page"><div class="pdf-page-head"><div><div class="pdf-kicker">\u0421\u043E\u0441\u0442\u0430\u0432\u043D\u043E\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u0435</div><h1>${escapeHtml(group.name)}</h1><p>${group.width} \xD7 ${group.height} \xD7 ${group.depth} \u043C\u043C${group.trim?.enabled ? ` \xB7 \u0441 \u043F\u043B\u0430\u043D\u043A\u0430\u043C\u0438 ${combinaOuterDimensions(group).width} \xD7 ${combinaOuterDimensions(group).height} \u043C\u043C` : ""}</p></div></div><div class="pdf-combina-drawing">${renderCombinaSvg(group, { thickness: state.materialThickness_mm, geometry: combinaGeometry })}</div></section>${combinaFrontsPdfPage(group)}`).join("");
    const modulePages = settings.modules ? groupPages + state.modules.map((module) => buildModulePdfPage(module) + renderSectionShelvesPdfPage(module, state)).join("") : "";
    const drillingPages = renderProjectDrillingPages(state, { geometry: combinaGeometry, selected: settings.drilling });
    return renderProjectPdfHtml({ project: state, details, settings, modulePages, drillingPages });
  }
  function getExportValidationIssues() {
    const details = calculateDetails();
    const issues2 = [...validateProject()];
    const usableLength = Math.max(0, state.strip.length_mm - state.strip.trimEdge_mm * 2);
    details.stripPieces.forEach((piece) => {
      if (piece.cutLength_mm > usableLength) {
        issues2.push(`${piece.moduleId}: ${piece.partName} (${piece.cutLength_mm} \u043C\u043C) \u0434\u043B\u0438\u043D\u043D\u0435\u0435 \u043F\u043E\u043B\u0435\u0437\u043D\u043E\u0439 \u043F\u043E\u043B\u043E\u0441\u044B ${usableLength} \u043C\u043C.`);
      }
    });
    details.allItems.forEach((item2) => {
      if (item2.width_mm <= 0 || item2.height_mm <= 0) {
        issues2.push(`${item2.moduleId}: ${item2.partName} \u0438\u043C\u0435\u0435\u0442 \u043D\u0435\u0432\u043E\u0437\u043C\u043E\u0436\u043D\u044B\u0439 \u0440\u0430\u0437\u043C\u0435\u0440 ${item2.width_mm} \xD7 ${item2.height_mm} \u043C\u043C.`);
      }
    });
    state.customDetails.forEach((item2) => {
      if (!String(item2.partName || "").trim()) issues2.push("\u0423 \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C\u0441\u043A\u043E\u0439 \u0434\u0435\u0442\u0430\u043B\u0438 \u043D\u0435 \u0437\u0430\u043F\u043E\u043B\u043D\u0435\u043D\u043E \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435.");
    });
    return Array.from(new Set(issues2));
  }
  function getExportValidationWarnings() {
    const details = calculateDetails();
    const warnings = [];
    const excludedCount = details.allItems.filter((item2) => !isGeneratedBackPanel(item2) && !isDetailIncluded(item2.id)).length;
    if (excludedCount) warnings.push(`\u0418\u0441\u043A\u043B\u044E\u0447\u0435\u043D\u043E \u0438\u0437 \u0440\u0430\u0441\u0447\u0435\u0442\u0430 \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0445 \u0434\u0435\u0442\u0430\u043B\u0435\u0439: ${excludedCount}.`);
    Object.entries(sanitizeDetailGroupEnabled(state.detailGroupEnabled)).forEach(([key, enabled]) => {
      if (!enabled) warnings.push(`\u041E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u0430 \u0433\u0440\u0443\u043F\u043F\u0430 \u0434\u0435\u0442\u0430\u043B\u0435\u0439: ${{ horizontal: "\u0433\u043E\u0440\u0438\u0437\u043E\u043D\u0442\u0430\u043B\u044C\u043D\u044B\u0435", vertical: "\u0432\u0435\u0440\u0442\u0438\u043A\u0430\u043B\u044C\u043D\u044B\u0435", custom: "\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C\u0441\u043A\u0438\u0435" }[key]}.`);
    });
    return warnings;
  }
  function openPdfModal() {
    if (!state.modules.length) {
      browserIo.alert("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043C\u043E\u0434\u0443\u043B\u044C.");
      return;
    }
    const settings = sanitizePdfSettings(state.pdfSettings);
    Object.entries(settings).forEach(([key, checked]) => {
      const input2 = elements.pdfModalForm.elements.namedItem(key);
      if (input2) input2.checked = checked;
    });
    const issues2 = getExportValidationIssues();
    const warnings = getExportValidationWarnings();
    elements.pdfValidation.hidden = issues2.length === 0 && warnings.length === 0;
    elements.pdfValidation.innerHTML = [
      issues2.length ? `<strong>\u0418\u0441\u043F\u0440\u0430\u0432\u044C\u0442\u0435 \u043F\u0435\u0440\u0435\u0434 \u044D\u043A\u0441\u043F\u043E\u0440\u0442\u043E\u043C:</strong><ul>${issues2.map((issue) => `<li>${escapeHtml(issue)}</li>`).join("")}</ul>` : "",
      warnings.length ? `<strong>\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0441\u043E\u0441\u0442\u0430\u0432:</strong><ul>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("")}</ul>` : ""
    ].join("");
    elements.pdfModalForm.querySelector('[type="submit"]').disabled = issues2.length > 0;
    elements.pdfModal.hidden = false;
  }
  function openLabelModal() {
    if (!state.modules.length) {
      browserIo.alert("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043C\u043E\u0434\u0443\u043B\u044C.");
      return;
    }
    const settings = sanitizeLabelSettings(state.labelSettings);
    elements.labelCompanyName.value = settings.companyName;
    elements.labelCompanyDescription.value = settings.companyDescription;
    elements.labelProjectName.value = state.projectName || DEFAULTS.projectName;
    elements.labelFormat.value = settings.format;
    elements.labelModal.hidden = false;
  }
  function closeLabelModal() {
    if (elements?.labelModal) {
      elements.labelModal.hidden = true;
    }
  }
  function exportLabelPdfFromForm() {
    if (!state.modules.length) {
      browserIo.alert("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0434\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u043C\u043E\u0434\u0443\u043B\u044C.");
      return;
    }
    const labelSettings = sanitizeLabelSettings({
      companyName: elements.labelCompanyName.value,
      companyDescription: elements.labelCompanyDescription.value,
      format: elements.labelFormat.value
    });
    const projectName = String(elements.labelProjectName.value || state.projectName || DEFAULTS.projectName).trim();
    state.labelSettings = labelSettings;
    state.projectName = projectName || DEFAULTS.projectName;
    saveState();
    elements.projectName.value = state.projectName;
    elements.companyName.value = labelSettings.companyName;
    elements.companyDescription.value = labelSettings.companyDescription;
    try {
      const blob = buildLabelPdfBlob({
        ...labelSettings,
        projectName: state.projectName
      });
      browserIo.downloadBlob(blob, buildLabelPdfFilename(state.projectName, labelSettings.format));
      closeLabelModal();
    } catch (error) {
      console.error(error);
      browserIo.alert("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043A\u0430\u0447\u0430\u0442\u044C PDF \u044D\u0442\u0438\u043A\u0435\u0442\u043E\u043A.");
    }
  }
  function renderSummary() {
    renderProjectSummary({
      host: elements?.summaryGrid,
      model: buildProjectSummaryViewModel(state.modules),
      onOpenModule: (moduleId) => {
        const card = Array.from(elements.modulesList.querySelectorAll(".module-card")).find((candidate) => candidate.dataset.moduleId === moduleId);
        if (!card) return;
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.classList.remove("module-card-highlight");
        browserIo.nextFrame(() => card.classList.add("module-card-highlight"));
      }
    });
  }
  function renderWarnings2(warnings) {
    const badge = document.querySelector("#warnings-count");
    if (badge) {
      badge.textContent = String(warnings.length);
      badge.hidden = warnings.length === 0 || state.modules.length === 0;
    }
    renderWarnings({
      host: elements?.warningsList,
      model: buildWarningsViewModel(warnings)
    });
  }
  function renderDetails(items) {
    const usableLength = Math.max(0, state.strip.length_mm - state.strip.trimEdge_mm * 2);
    const model = buildDetailsTableViewModel(items, {
      excludedDetailIds: state.excludedDetailIds,
      detailGroupEnabled: state.detailGroupEnabled,
      detailOverrides: state.detailOverrides,
      usableLength_mm: usableLength
    });
    const persistAndRefresh = () => {
      saveState();
      refreshCalculatedViews();
    };
    renderDetailsTable({
      bodyHost: elements?.detailsBody,
      backPanelsHost: elements?.backPanelsSection,
      model,
      bindTap,
      onToggle: (detailId, included) => {
        setDetailIncluded(detailId, included);
        persistAndRefresh();
      },
      onRemove: (detailId) => {
        state.customDetails = (state.customDetails || []).filter((detail) => detail.id !== detailId);
        setDetailIncluded(detailId, true);
        persistAndRefresh();
      },
      onCommit: (detailId, field2, value) => {
        const detail = items.find((candidate) => candidate.id === detailId);
        if (!detail) return;
        updateDetailValue(detail, field2, value);
        persistAndRefresh();
      },
      onStep: (detailId, value, step) => {
        const detail = items.find((candidate) => candidate.id === detailId);
        if (!detail) return;
        updateDetailValue(detail, "qty", clampNumber(value, 1) + clampNumber(step, 0));
        persistAndRefresh();
      },
      onReset: (detailId) => {
        delete state.detailOverrides?.[detailId];
        persistAndRefresh();
      }
    });
  }
  function renderStripSummary2(requirements) {
    renderStripSummary({
      host: elements?.stripSummary,
      model: buildStripSummaryViewModel(requirements)
    });
  }
  function renderStripComparison2(pieces) {
    renderStripComparison({
      host: elements?.stripComparison,
      model: buildStripComparisonViewModel(pieces, state.strip),
      onSelectMode: (mode) => {
        state.strip.layoutMode = normalizeStripLayoutMode2(mode);
        rerender();
      }
    });
  }
  function buildNestingFileName(sheet) {
    const project = String(state.projectName || "project").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_").slice(0, 60) || "project";
    const depth = sheet.minDepth_mm && sheet.minDepth_mm !== sheet.depth_mm ? `${round1(sheet.minDepth_mm)}-${round1(sheet.depth_mm)}` : round1(sheet.depth_mm);
    return `${project}_depth-${depth}_sheet-${sheet.sheetNo}.svg`;
  }
  function downloadNestingDxf(sheet) {
    const ids = new Set(sheet.placements.map((part) => part.moduleId));
    if (blockInvalidDrillingExport(state.modules.filter((module) => ids.has(module.id)))) return;
    try {
      const blob = new Blob([renderNestingDxf(sheet)], { type: "application/dxf" });
      browserIo.downloadBlob(blob, buildNestingFileName(sheet).replace(/\.svg$/, ".dxf"));
    } catch (error) {
      browserIo.alert("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0437\u0434\u0430\u0442\u044C DXF. " + error.message);
    }
  }
  function downloadNestingSheet(sheet) {
    if (blockInvalidDrillingExport(state.modules, { drilling: sanitizeNestingSettings(state.nesting).exportLayers.drilling })) return;
    const blob = new Blob([renderNestingSvg(sheet, { modules: state.modules, layers: sanitizeNestingSettings(state.nesting).exportLayers })], { type: "image/svg+xml;charset=utf-8" });
    browserIo.downloadBlob(blob, buildNestingFileName(sheet));
  }
  function downloadAllNestingSheets(plan, withoutCutLines = false) {
    if (!plan?.sheets?.length) return;
    const project = String(state.projectName || "project").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_").slice(0, 60) || "project";
    const configuredLayers = sanitizeNestingSettings(state.nesting).exportLayers;
    const layers = withoutCutLines ? withoutNestingCutLines(configuredLayers) : configuredLayers;
    if (blockInvalidDrillingExport(state.modules, { drilling: layers.drilling })) return;
    const blob = new Blob([renderCombinedNestingSvg(plan, { modules: state.modules, layers })], { type: "image/svg+xml;charset=utf-8" });
    browserIo.downloadBlob(blob, `${project}_nesting-all.svg`);
  }
  function downloadSheetPartsSvg() {
    if (!latestNestingPieces.length || blockInvalidDrillingExport()) return;
    const project = String(state.projectName || "project").trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "_").slice(0, 60) || "project";
    const plan = planSheetNesting(latestNestingPieces, { toolDiameter_mm: sanitizeNestingSettings(state.nesting).toolDiameter_mm });
    if (plan.sheets.length > 1) {
      plan.sheets.forEach((sheet) => {
        const blob = new Blob([renderSheetPartsSvg(sheet)], { type: "image/svg+xml;charset=utf-8" });
        browserIo.downloadBlob(blob, `${project}_all-parts_sheet-${sheet.sheetNo}.svg`);
      });
    } else if (plan.sheets.length === 1) {
      const blob = new Blob([renderSheetPartsSvg(plan.sheets[0])], { type: "image/svg+xml;charset=utf-8" });
      browserIo.downloadBlob(blob, `${project}_all-parts.svg`);
    }
    if (plan.warnings.length) browserIo.alert(plan.warnings.join("\n"));
  }
  function renderNesting(pieces) {
    if (!elements?.nestingLayouts) return;
    const filters = sanitizeNestingSettings(state.nesting).filters;
    const filteredPieces = pieces.filter((piece) => filters[getNestingPieceFilterKey(piece)] !== false);
    const plan = planNesting(filteredPieces, sanitizeNestingSettings(state.nesting));
    latestNestingPlan = plan;
    latestNestingPieces = filteredPieces;
    renderNestingFeature({
      summaryHost: elements.nestingSummary,
      layoutsHost: elements.nestingLayouts,
      downloadButton: elements.downloadNestingSvg,
      downloadNoLinesButton: elements.downloadNestingSvgNoLines,
      downloadSheetPartsButton: elements.downloadSheetPartsSvg,
      model: buildNestingViewModel(plan),
      modules: state.modules,
      renderSvg: (sheet, options) => renderNestingSvg(sheet, { ...options, preview: true, layers: { ...sanitizeNestingSettings(state.nesting).exportLayers, labels: true, individualContours: true } }),
      onDownloadLabels: downloadNestingSheetPartLabels,
      onDownloadSvg: downloadNestingSheet,
      onDownloadDxf: downloadNestingDxf,
      onOpenPreview: (title, markup) => previewLightbox.open(`${state.projectName} \xB7 ${title}`, markup, { printable: true })
    });
  }
  function ensureCutChecklist() {
    state.cutChecklist = sanitizeCutChecklist(state.cutChecklist);
    return state.cutChecklist;
  }
  function createNewDrawer(module, order) {
    const depth = defaultDrawerSlideLength(module.type, getWorkingDepth(module), drawerSlideBaseSystem2(state.drawerSlideSystem));
    if (depth === null) {
      browserIo.alert("\u0414\u043B\u044F \u044D\u0442\u043E\u0433\u043E \u043C\u043E\u0434\u0443\u043B\u044F \u043D\u0435\u0442 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0435\u0439 \u043F\u043E\u0434\u0445\u043E\u0434\u044F\u0449\u0435\u0439 \u0434\u043B\u0438\u043D\u044B.");
      return null;
    }
    const type = state.drawerSlideSystem === DRAWER_SLIDE_BLUM_TANDEM ? DRAWER_TYPE_BLUM_TANDEM : "low";
    return sanitizeDrawer({ id: `drawer-${Date.now().toString(36)}`, depth_mm: depth, type, qty: 1, order }, module.drawers.length, state.drawerSlideSystem);
  }
  function renderDrawerWorkspace({ moduleListHost = elements?.drawerModuleList, editorHost = elements?.drawerWorkspaceEditor, embedded = false } = {}) {
    if (!moduleListHost || !editorHost) return;
    const selectedId = selectWorkspaceModule(state);
    const activeModule = state.modules.find((module) => module.id === selectedId) || null;
    const slideSystem = drawerSlideBaseSystem2(state.drawerSlideSystem);
    const guidePlan = activeModule && moduleSupportsDrawers2(activeModule) && drawerGuideSlots(activeModule, state, drawerSlideCalculationSettings(state.drawerSlideSystem));
    const calculationSettings = drawerSlideCalculationSettings(state.drawerSlideSystem);
    const model = buildDrawerWorkspaceViewModel({
      drawerSet: activeModule ? describeDrawerSet(activeModule, state, calculationSettings, guidePlan?.slots) : [],
      // На общей сетке изделия зазоры задаёт мастер фасадов, а не отдельный корпус.
      gapScopes: activeModule && !isManagedFront(activeModule) ? linkedGapScopes(activeModule, state) : [],
      setError: activeModule ? relinkDrawerSet(activeModule, state, calculationSettings).error : "",
      sections: activeModule ? moduleSections(activeModule, state.materialThickness_mm) : [],
      drawerSection: drawerSectionIndex(activeModule),
      sectionError: activeModule ? drawerSectionProblem(activeModule) : "",
      guidePlan,
      thickness: state.materialThickness_mm,
      thumbnail: embedded ? void 0 : moduleThumbnailWithLocation,
      modules: embedded ? activeModule ? [activeModule] : [] : state.modules,
      activeModuleId: state.drawerActiveModuleId,
      slideSystem,
      slideLabel: drawerSlideLabel(state.drawerSlideSystem),
      customSystem: supportsMediumDrawer(state.drawerSlideSystem),
      getTypeLabel: getModuleTypeLabel,
      calculateParts: (_width, drawer, system) => calculateDrawerParts(drawerSpace(activeModule, state.materialThickness_mm).width, drawer, system, drawerSlideCalculationSettings(state.drawerSlideSystem))
    });
    if (elements.drawerWorkspaceSummary) elements.drawerWorkspaceSummary.textContent = `${model.totalDrawers} ${drawerNoun(model.totalDrawers)}`;
    const refreshWorkspace = () => {
      if (activeModule) syncMainModuleCard(activeModule);
      saveState();
      refreshCalculatedViews();
    };
    const currentModule = () => state.modules.find((module) => module.id === state.drawerActiveModuleId && moduleSupportsDrawers2(module));
    const normalizeDrawerOrder = (module) => {
      module.drawers.forEach((drawer, index) => {
        drawer.order = index + 1;
      });
    };
    renderDrawerWorkspaceFeature({
      moduleListHost,
      editorHost,
      model,
      callbacks: {
        onSelectModule(moduleId) {
          selectWorkspaceModule(state, moduleId);
          saveState();
          renderDrawerWorkspace();
          revealWorkspaceSelection();
        },
        onImportGuides() {
          const module = currentModule();
          if (!module || !guidePlan?.slots) return;
          const prototype = createNewDrawer(module, 1);
          if (!prototype) return;
          const slots = guidePlan.slots;
          if (module.drawers.length && !browserIo.confirm(`\u0417\u0430\u043C\u0435\u043D\u0438\u0442\u044C \u044F\u0449\u0438\u043A\u0438 \u043C\u043E\u0434\u0443\u043B\u044F ${module.id} (${countDrawers(module)} \u0448\u0442.) \u043F\u043E \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0435? \u0411\u0443\u0434\u0435\u0442 \u0441\u043E\u0437\u0434\u0430\u043D\u043E ${slots.length} \u0448\u0442. \u0422\u0435\u043A\u0443\u0449\u0438\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u044F\u0449\u0438\u043A\u043E\u0432 \u0431\u0443\u0434\u0443\u0442 \u0437\u0430\u043C\u0435\u043D\u0435\u043D\u044B. \u041F\u0440\u0438\u0441\u0430\u0434\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u0441\u044F.`)) return;
          module.drawers = slots.map((slot, i) => ({
            ...prototype,
            id: prototype.id + "-" + i,
            order: i + 1,
            ...prototype.type === DRAWER_TYPE_BLUM_TANDEM ? { height_mm: Math.max(30, Math.min(150, slot.available)) } : {}
          }));
          refreshWorkspace();
        },
        onSection(index) {
          const module = currentModule();
          if (!module) return;
          module.drawerSection = index;
          state.cutChecklist = { strips: {}, cuts: {} };
          refreshWorkspace();
        },
        onDrawerSet() {
          const module = currentModule();
          if (module) openDrawerSet(module, embedded ? visualUi.openingIndex : null);
        },
        onFacadeHeight(index, height) {
          const module = currentModule();
          if (!module) return;
          const changed = changeLinkedFacadeHeight(module, state, calculationSettings, index, height);
          if (changed !== true) browserIo.alert(changed);
          refreshWorkspace();
        },
        onGap(openingIndex, key, value) {
          const module = currentModule();
          if (!module) return;
          const changed = changeLinkedGaps(module, state, calculationSettings, openingIndex, { [key]: value });
          if (changed !== true) browserIo.alert(changed);
          refreshWorkspace();
        },
        onLink(index, enabled) {
          const module = currentModule();
          if (!module) return;
          const changed = setDrawerFacadeLink(module, state, calculationSettings, index, enabled);
          if (changed !== true) browserIo.alert(changed);
          refreshWorkspace();
        },
        onFit(index) {
          const module = currentModule();
          const drawer = module?.drawers?.[index];
          const suggestion = module && describeDrawerSet(module, state, calculationSettings, guidePlan?.slots)[index]?.suggestion;
          if (!drawer || !suggestion) return;
          delete drawer.rearHeight_mm;
          Object.assign(drawer, suggestion);
          if (drawer.facadeLink) delete drawer.facadeLink.side;
          refreshWorkspace();
        },
        onAdd() {
          const module = currentModule();
          if (!module) return;
          const drawer = createNewDrawer(module, module.drawers.length + 1);
          if (!drawer) return;
          const section = module.drawers.length ? null : defaultDrawerSection(module, state.materialThickness_mm);
          if (section !== null) module.drawerSection = section;
          module.drawers.push(drawer);
          refreshWorkspace();
        },
        onCommit(index, field2, value) {
          const module = currentModule();
          const drawer = module?.drawers?.[index];
          if (!drawer) return;
          if (value === String(drawer[field2] ?? "")) return;
          if (drawer.facadeLink) {
            if (field2 === "qty") delete drawer.facadeLink;
            else drawer.facadeLink[field2 === "depth_mm" ? "depth" : "side"] = false;
          }
          if (field2 === "depth_mm") drawer.depth_mm = round1(Math.max(1, clampNumber(value, 550)));
          else if (field2 === "height_mm") drawer.height_mm = round1(Math.max(30, clampNumber(value, 150)));
          else if (field2 === "rearHeight_mm") {
            if (Number.isFinite(Number(value)) && Number(value) >= 0.1) drawer.rearHeight_mm = round1(Number(value));
            else delete drawer.rearHeight_mm;
          } else if (field2 === "qty") drawer.qty = positiveInteger(value, 1);
          else {
            delete drawer.rearHeight_mm;
            drawer.type = sanitizeDrawerType(value, state.drawerSlideSystem);
          }
          refreshWorkspace();
        },
        onStep(index, step) {
          const module = currentModule();
          if (!module?.drawers?.[index]) return;
          module.drawers[index].qty = positiveInteger(module.drawers[index].qty + step, 1);
          if (module.drawers[index].qty > 1) delete module.drawers[index].facadeLink;
          refreshWorkspace();
        },
        onDelete(index) {
          const module = currentModule();
          if (!module?.drawers?.[index]) return;
          removeLinkedDrawer(module, state, calculationSettings, index);
          normalizeDrawerOrder(module);
          refreshWorkspace();
        },
        onDuplicate(index) {
          const module = currentModule();
          const source = module?.drawers?.[index];
          if (!source) return;
          module.drawers.splice(index + 1, 0, sanitizeDrawer({ ...source, facadeLink: null, id: `drawer-${Date.now().toString(36)}`, order: index + 2 }, index + 1, state.drawerSlideSystem));
          normalizeDrawerOrder(module);
          refreshWorkspace();
        },
        onMove(index, direction) {
          const module = currentModule();
          const target = index + direction;
          if (!module?.drawers?.[index] || target < 0 || target >= module.drawers.length) return;
          [module.drawers[index], module.drawers[target]] = [module.drawers[target], module.drawers[index]];
          const [first, second] = [module.drawers[index], module.drawers[target]], links = [second.facadeLink, first.facadeLink];
          [first, second].forEach((drawer, i) => {
            if (links[i]) drawer.facadeLink = { ...links[i], side: false };
            else delete drawer.facadeLink;
          });
          normalizeDrawerOrder(module);
          refreshWorkspace();
        }
      }
    });
  }
  function syncModuleSummary(module, card) {
    const edit = card.querySelector(".module-expand");
    if (edit) edit.textContent = `${module.width_mm} \xD7 ${module.height_mm} \xD7 ${module.depth_mm} \u043C\u043C \xB7 ${module.shelves_count + countSectionShelves(module)} \u043F\u043E\u043B. \xB7 ${countDrawers(module)} \u044F\u0449.`;
  }
  function syncMainModuleCard(module) {
    const card = Array.from(elements?.modulesList?.querySelectorAll?.(".module-card") || []).find((candidate) => candidate.dataset.moduleId === module.id);
    if (!card) return;
    syncModuleSummary(module, card);
    const shelvesInput = card.querySelector('[data-field="shelves_count"]');
    if (shelvesInput && shelvesInput !== card.ownerDocument?.activeElement) shelvesInput.value = module.shelves_count;
    const preview = card.querySelector(".module-preview-box");
    if (preview) preview.innerHTML = moduleThumbnailWithLocation(module);
  }
  function checkShelfCountChange(module, count2) {
    if (count2 !== module.shelves_count && Object.keys(module.openingFacadeSchemes || {}).length) {
      browserIo.alert("\u0423 \u043F\u0440\u043E\u0451\u043C\u043E\u0432 \u0435\u0441\u0442\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0435 \u0444\u0430\u0441\u0430\u0434\u044B. \u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 \u0434\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0438\u0435 \u043F\u043E\u043B\u043A\u0438 \u0432 \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u043E\u043C \u043F\u0440\u043E\u0451\u043C\u0435 \u0438\u043B\u0438 \u0443\u0434\u0430\u043B\u0438\u0442\u0435 \u0441\u0445\u0435\u043C\u0443 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u043F\u0435\u0440\u0435\u0434 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435\u043C \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u0430 \u043F\u043E\u043B\u043E\u043A.");
      return false;
    }
    return true;
  }
  function renderShelfWorkspace() {
    if (!elements?.shelfModuleList || !elements?.shelfWorkspaceEditor) return;
    const selectedId = selectWorkspaceModule(state);
    const activeModule = state.modules.find((module) => module.id === selectedId) || null;
    const model = buildShelfWorkspaceViewModel({
      thumbnail: moduleThumbnailWithLocation,
      modules: state.modules,
      activeModuleId: state.shelfActiveModuleId,
      getTypeLabel: getModuleTypeLabel
    });
    const commitCount = (value) => {
      const module = state.modules.find((candidate) => candidate.id === state.shelfActiveModuleId);
      if (!module || !moduleSupportsShelves2(module)) return;
      const count2 = nonNegativeInteger(value, 0);
      if (count2 === module.shelves_count) return;
      if (!checkShelfCountChange(module, count2)) {
        renderShelfWorkspace();
        return;
      }
      module.shelves_count = count2;
      setHangerOpenings(module, hangerOpeningIndices(module));
      module.shelfGaps_mm = buildEqualShelfGaps(module);
      module.shelfGapLocks = Array.from({ length: module.shelves_count > 0 ? module.shelves_count + 1 : 0 }, () => false);
      ensureShelfDrillingSettings(module);
      syncMainModuleCard(module);
      saveState();
      refreshCalculatedViews();
    };
    const hosts = renderShelfWorkspaceFeature({
      moduleListHost: elements.shelfModuleList,
      editorHost: elements.shelfWorkspaceEditor,
      model,
      callbacks: {
        onSelectModule(moduleId) {
          selectWorkspaceModule(state, moduleId);
          saveState();
          renderShelfWorkspace();
          revealWorkspaceSelection();
        },
        onCountCommit: commitCount,
        onCountStep(step) {
          const module = state.modules.find((candidate) => candidate.id === state.shelfActiveModuleId);
          if (module) commitCount(Math.max(0, nonNegativeInteger(module.shelves_count, 0) + step));
        }
      }
    });
    if (activeModule) {
      renderSectionShelves(activeModule, hosts.sectionHost, renderShelfWorkspace);
      renderFacadeEditor(hosts.facadeHost, activeModule, state, () => {
        const saved = saveState();
        if (saved) {
          syncMainModuleCard(activeModule);
          refreshCombinaOverviews();
          renderDrawerWorkspace();
          const item2 = Array.from(elements.shelfModuleList.querySelectorAll("[data-shelf-module-id]")).find((button2) => button2.dataset.shelfModuleId === activeModule.id);
          const preview = item2?.querySelector(".workspace-module-preview");
          if (preview) preview.innerHTML = moduleThumbnailWithLocation(activeModule);
        }
        return saved;
      }, () => {
        syncMainModuleCard(activeModule);
        saveState();
        refreshCalculatedViews();
        const editor = elements.shelfWorkspaceEditor.querySelector(".facades");
        editor.open = true;
        editor.querySelector("[data-message]").textContent = "\u041E\u0441\u0438 \u043F\u0435\u0440\u0435\u043D\u0435\u0441\u0435\u043D\u044B \u0432 \u0440\u0435\u0434\u0430\u043A\u0442\u043E\u0440 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0445.";
      }, drawerSlideCalculationSettings(state.drawerSlideSystem), { openingIndex: facadeOpeningSelections.get(activeModule.id), onScopeChange: (index) => facadeOpeningSelections.set(activeModule.id, index) });
      renderShelfEditor(activeModule, hosts.shelfHost, { forceOpen: true });
      renderGuideEditor(activeModule, hosts.guideHost, { forceOpen: true });
    }
  }
  function renderCutPage(layouts) {
    if (!elements?.cutPageContent) return;
    const model = buildCutPageViewModel(layouts, ensureCutChecklist(), state.cutActiveWidthKey, state.strip.filters);
    state.cutActiveWidthKey = model.activeKey;
    const rerenderCut = () => {
      saveState();
      renderCutPage(layouts);
    };
    renderCutPageFeature({
      host: elements.cutPageContent,
      model,
      onSelectSection: (key) => {
        state.cutActiveWidthKey = key;
        rerenderCut();
      },
      onSetStrip: (group, inactive) => {
        state.cutChecklist = setStripInactive(ensureCutChecklist(), group, inactive);
        rerenderCut();
      },
      onToggleCut: (group, cutIndex) => {
        state.cutChecklist = toggleCutInactive(ensureCutChecklist(), group, cutIndex);
        rerenderCut();
      }
    });
  }
  function revealWorkspaceSelection() {
    const page = state.activePage;
    if (page !== "drawers" && page !== "shelves") return;
    browserIo.nextFrame(() => {
      if (state.activePage !== page) return;
      const list = page === "drawers" ? elements.drawerModuleList : elements.shelfModuleList;
      const active = list?.querySelector(".is-active");
      if (!active) return;
      for (const container of [list, list.closest(".drawer-workspace-modules")].filter(Boolean)) {
        const r = active.getBoundingClientRect(), area2 = container.getBoundingClientRect();
        if (container.scrollWidth > container.clientWidth) {
          if (r.left < area2.left) container.scrollLeft += r.left - area2.left;
          else if (r.right > area2.right) container.scrollLeft += r.right - area2.right;
        }
        if (container.scrollHeight > container.clientHeight) {
          if (r.top < area2.top) container.scrollTop += r.top - area2.top;
          else if (r.bottom > area2.bottom) container.scrollTop += r.bottom - area2.bottom;
        }
      }
    });
  }
  function updateActivePage() {
    document.querySelector("#v2-demo").hidden = state.modules.length > 0;
    const emptyState = document.querySelector("#modules-empty");
    if (emptyState) emptyState.hidden = state.modules.length > 0;
    document.querySelectorAll("[data-workspace]").forEach((button2) => {
      const current = state.activePage === "mixer" ? "cut" : state.activePage;
      button2.setAttribute("aria-pressed", String(button2.dataset.workspace === current));
    });
    if (!elements?.mainApp || !elements?.drawerPage || !elements?.shelfPage || !elements?.cutPage || !elements?.nestingPage || !elements?.stripMixerPage) {
      return;
    }
    const isVisualPage = state.activePage === "visual";
    const visualPage = document.querySelector("#visual-page");
    if (visualPage) visualPage.hidden = !isVisualPage;
    document.body.classList.toggle("is-visual-page", isVisualPage);
    const isDrawerPage = state.activePage === "drawers";
    const isShelfPage = state.activePage === "shelves";
    const isCutPage = state.activePage === "cut";
    const isNestingPage = state.activePage === "nesting";
    const isMixerPage = state.activePage === "mixer";
    const isBackCut = state.activePage === "backs";
    elements.backCutPage.hidden = !isBackCut;
    document.body.classList.toggle("is-back-cut", isBackCut);
    elements.mainApp.hidden = isVisualPage || isBackCut || isDrawerPage || isShelfPage || isCutPage || isNestingPage || isMixerPage;
    elements.drawerPage.hidden = !isDrawerPage;
    elements.shelfPage.hidden = !isShelfPage;
    elements.cutPage.hidden = !isCutPage;
    elements.nestingPage.hidden = !isNestingPage;
    elements.stripMixerPage.hidden = !isMixerPage;
    document.body.classList.toggle("is-drawer-page", isDrawerPage);
    document.body.classList.toggle("is-shelf-page", isShelfPage);
    document.body.classList.toggle("is-cut-page", isCutPage);
    document.body.classList.toggle("is-nesting-page", isNestingPage);
    document.body.classList.toggle("is-strip-mixer-page", isMixerPage);
    revealWorkspaceSelection();
  }
  function renderStripMaps(layouts, manualStatus = null) {
    renderStripMapsFeature({
      host: elements?.stripMaps,
      model: buildStripMapsViewModel(layouts, state.strip.filters)
    });
    const host = elements?.stripMaps;
    const manualIsActive = Boolean(state.stripManualLayout && manualStatus?.applicable !== false);
    if (elements?.stripLayoutMode) elements.stripLayoutMode.disabled = manualIsActive;
    if (elements?.cutStripLayoutMode) elements.cutStripLayoutMode.disabled = manualIsActive;
    if (elements?.stripMixerReset) elements.stripMixerReset.hidden = !state.stripManualLayout;
    if (!host || !state.stripManualLayout) return;
    const notice = host.ownerDocument.createElement("div");
    notice.className = `strip-manual-layout-notice${manualStatus?.valid === false ? " is-warning" : ""}`;
    notice.textContent = manualStatus?.applicable === false ? "\u0420\u0443\u0447\u043D\u0430\u044F \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0430 \u0443\u0441\u0442\u0430\u0440\u0435\u043B\u0430 \u2014 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u0440\u0430\u0441\u0447\u0435\u0442." : manualStatus?.valid === false ? "\u0420\u0443\u0447\u043D\u0430\u044F \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0430 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430 \u0441 \u043E\u0448\u0438\u0431\u043A\u0430\u043C\u0438. \u041F\u0435\u0440\u0435\u0434 \u0440\u0430\u0441\u043F\u0438\u043B\u043E\u043C \u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u0438\u044F \u0438 \u0431\u0443\u0444\u0435\u0440." : "\u0418\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0441\u044F \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043D\u0430\u044F \u0440\u0443\u0447\u043D\u0430\u044F \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0430. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \xAB\u041C\u0438\u043A\u0441\u0435\u0440\xBB, \u0447\u0442\u043E\u0431\u044B \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u044C \u0435\u0435.";
    host.prepend(notice);
  }
  function refreshCalculatedViews() {
    selectWorkspaceModule(state);
    refreshCombinaOverviews();
    const projectWarnings = validateProject();
    const details = calculateDetails();
    const warnings = Array.from(/* @__PURE__ */ new Set([...projectWarnings, ...details.warnings]));
    renderWarnings2(warnings);
    renderDetails(details.allItems);
    renderSummary();
    renderStripSummary2(details.stripPlanning.requirements);
    renderStripComparison2(details.stripPieces);
    renderStripMaps(details.stripPlanning.layouts, details.stripManualLayoutStatus);
    renderDrawerWorkspace();
    renderShelfWorkspace();
    renderNesting(details.nestingPieces);
    renderCutPage(details.stripPlanning.layouts);
    if (state.activePage === "backs") {
      renderBackCut(elements, state, details.allItems.filter(isGeneratedBackPanel), saveState);
    }
    updateActivePage();
    if (state.activePage === "visual") renderVisualPage();
  }
  function currentVisualModule() {
    return state.modules.find((m) => m.id === selectWorkspaceModule(state)) || null;
  }
  function openVisualPage() {
    state.activePage = "visual";
    selectWorkspaceModule(state);
    saveState();
    updateActivePage();
    renderVisualPage();
    browserIo.scrollToTop();
  }
  function visualSelect(id, tab = visualUi.tab) {
    if (!state.modules.some((m) => m.id === id)) return;
    selectWorkspaceModule(state, id);
    Object.assign(visualUi, { tab, shelfIndex: null, openingIndex: null, advanced: false });
    saveState();
    renderVisualPage();
  }
  function visualCommit(label) {
    pendingHistoryLabel = label;
    rerender();
  }
  function visualApplyDraft(group, draft, label) {
    const id = group?.id || `combina:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const previous = group?.modules || [];
      const compact = group ? group.columns.flatMap((col, i) => col.cells.map((c, j) => ({ ...c.module, combina: { ...c.module.combina, column: i, row: col.cells.length - 1 - j } })).filter((m) => !m.empty)) : [];
      const result = modulesFromCombina(draft, { id, previous: compact, thickness: state.materialThickness_mm, makeModule(created) {
        const m = createDefaultModule(state.modules.length + created.length);
        m.id = createNextModuleId([...state.modules, ...created]);
        m.shelves_count = 0;
        m.shelfGaps_mm = [];
        m.shelfGapLocks = [];
        m.shelfHoleModes = [];
        return m;
      } });
      const affected = result.modules.filter((m) => {
        const old = previous.find((p) => p.id === m.id);
        return old && (old.height_mm !== m.height_mm || old.width_mm !== m.width_mm || old.depth_mm !== m.depth_mm) && (old.shelves_count || hasSectionShelves(old) || old.drawers?.length || old.shelfGuides?.length || old.facadeScheme);
      });
      if (group && (affected.length || result.removed.length) && !browserIo.confirm("\u0418\u0437\u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043D\u043D\u044B\u0445 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432. \u041F\u0440\u0438 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0438 \u0432\u044B\u0441\u043E\u0442\u044B \u0437\u0430\u0437\u043E\u0440\u044B \u043F\u0435\u0440\u0435\u0441\u0447\u0438\u0442\u044B\u0432\u0430\u044E\u0442\u0441\u044F; \u043F\u0435\u0440\u0435\u043F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u044F\u0449\u0438\u043A\u0438, \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443 \u0438 \u0444\u0430\u0441\u0430\u0434\u044B. \u0414\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u043E\u0442\u043C\u0435\u043D\u0430. \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C?")) return "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u043E.";
      const previousIds = new Set(previous.map((m) => m.id)), index = group ? state.modules.findIndex((m) => previousIds.has(m.id)) : 0;
      const rest = state.modules.filter((m) => !previousIds.has(m.id));
      rest.splice(Math.max(0, index), 0, ...result.modules);
      state.modules = rest;
      state.combinaVoids = [...(state.combinaVoids || []).filter((v) => v.combina?.id !== id), ...result.voids];
      if (!group || !state.modules.some((m) => m.id === state.shelfActiveModuleId)) selectWorkspaceModule(state, result.modules[0]?.id);
      state.cutChecklist = { strips: {}, cuts: {} };
      visualUi.shelfIndex = null;
      visualUi.openingIndex = null;
      visualCommit(label);
      return true;
    } catch (error) {
      return error.message || "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u0438\u0437\u0434\u0435\u043B\u0438\u044F.";
    }
  }
  function changeCombinaFloorBase(group, module, value) {
    const base = combinaFloorModuleBase(group, module?.id);
    if (!base || !["legs", "pads", "body"].includes(value)) return "\u041E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E \u0442\u043E\u043B\u044C\u043A\u043E \u043D\u0438\u0436\u043D\u0435\u043C\u0443 \u0448\u043A\u0430\u0444\u0443.";
    if (value === base.mode) return true;
    const draft = draftFromCombina(group, { bottomUp: true });
    draft.columns[base.index].baseMode = value;
    return visualApplyDraft(group, draft, `\u041E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435 \xB7 ${module.id}`);
  }
  function changeModuleBase(module, value) {
    if (module.combina) return changeCombinaFloorBase(getCombinaForModule(module), module, value);
    const previous = standaloneBaseMode(module);
    if (value === previous) return true;
    if ((previous === "pads" || value === "pads") && (module.shelves_count || module.drawers?.length || module.shelfGuides?.length || module.facadeScheme) && !browserIo.confirm("\u041F\u0440\u0438 \u0441\u043C\u0435\u043D\u0435 \u043F\u043E\u0434\u043F\u044F\u0442\u043D\u0438\u043A\u0430 \u0438\u0437\u043C\u0435\u043D\u044F\u0435\u0442\u0441\u044F \u0432\u044B\u0441\u043E\u0442\u0430 \u0431\u043E\u043A\u043E\u0432\u0438\u043D \u0438 \u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u043E \u0434\u043D\u0430. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u043B\u043A\u0438, \u044F\u0449\u0438\u043A\u0438, \u0444\u0430\u0441\u0430\u0434\u044B \u0438 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443. \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C?")) return "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u043E.";
    if (!setStandaloneBase(module, value, state.materialThickness_mm)) return "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0440\u0430\u0437\u043C\u0435\u0440\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u0430.";
    state.cutChecklist = { strips: {}, cuts: {} };
    visualCommit(`\u041E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435 \xB7 ${module.id}`);
    return true;
  }
  function visualDimensionValue(group, module, kind, index, value) {
    const t = state.materialThickness_mm;
    if (!(Number.isFinite(value) && value > 0 && value <= 1e5)) return "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0439 \u0440\u0430\u0437\u043C\u0435\u0440.";
    if (!group) {
      const key = kind === "height" ? "height_mm" : "width_mm", n = kind === "height" ? round1(value - moduleSupportHeight(module)) : value;
      return visualBodyField(module, key, n);
    }
    const draft = draftFromCombina(group, { bottomUp: true });
    if (kind === "column") {
      if (!draft.columns[index]) return "\u041A\u043E\u043B\u043E\u043D\u043A\u0430 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u0430.";
      if (draft.columns.length === 1) {
        draft.width = value;
        draft.columns[0].width = value;
      } else {
        const c = draft.columns[index];
        c.width = value;
        c.widthLocked = true;
        if (draft.columns.every((c2) => c2.widthLocked)) {
          const other = draft.columns.map((c2, i) => ({ c: c2, i })).reverse().find((v) => v.i !== index);
          if (other) {
            other.c.widthLocked = false;
            other.c.widthShare = "1";
          }
        }
        distributeCombinaWidths(draft);
      }
    } else if (kind === "width") {
      draft.width = value;
      if (draft.columns.length === 1) draft.columns[0].width = value;
      else {
        if (draft.columns.every((c) => c.widthLocked)) {
          const c = draft.columns.at(-1);
          c.widthLocked = false;
          c.widthShare = "1";
        }
        distributeCombinaWidths(draft);
      }
    } else if (kind === "height") {
      const delta = round1(value - group.height);
      draft.columns.forEach((c) => setCombinaColumnHeight(c, round1(combinaColumnHeight(c) + delta)));
      draft.height = Math.max(...draft.columns.map(combinaColumnHeight));
    }
    if (draft.columns.some((c) => c.width <= 2 * t)) return "\u0428\u0438\u0440\u0438\u043D\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u0430 \u0434\u043B\u044F \u0434\u0432\u0443\u0445 \u0431\u043E\u043A\u043E\u0432\u0438\u043D.";
    return visualApplyDraft(group, draft, `\u0418\u0437\u043C\u0435\u043D\u0451\u043D \u0440\u0430\u0437\u043C\u0435\u0440: ${group.name}`);
  }
  function visualBodyField(m, key, input2) {
    if (!m) return "\u041A\u043E\u0440\u043F\u0443\u0441 \u043D\u0435 \u0432\u044B\u0431\u0440\u0430\u043D.";
    if (input2 === "" || !Number.isFinite(Number(input2))) return "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0440\u0430\u0437\u043C\u0435\u0440.";
    const t = state.materialThickness_mm;
    const value = round1(Number(input2));
    if (["qty", "partitions_count"].includes(key)) {
      if (!Number.isInteger(value) || value < (key === "qty" ? 1 : 0) || value > 1e3) return "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0446\u0435\u043B\u043E\u0435 \u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E\u0435 \u0447\u0438\u0441\u043B\u043E.";
      if (key === "qty" && m.combina) return "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432 \u043A\u043E\u043C\u0431\u0438\u043D\u044B \u0438\u0437\u043C\u0435\u043D\u044F\u0435\u0442\u0441\u044F \u0447\u0435\u0440\u0435\u0437 \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0443.";
      if (m[key] !== value) {
        m[key] = value;
        visualCommit(`\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \xB7 ${m.id}`);
      }
      return true;
    }
    if (!["width_mm", "height_mm", "depth_mm"].includes(key) || value > 1e5 || value <= (key === "depth_mm" ? 0 : 2 * t)) return "\u0420\u0430\u0437\u043C\u0435\u0440 \u043D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u0435\u043D.";
    if (m[key] === value) return true;
    const group = getCombinaForModule(m);
    if (group) {
      if (key === "width_mm") return visualDimensionValue(group, m, "column", m.combina.column, value);
      const draft = draftFromCombina(group, { bottomUp: true }), col = draft.columns[m.combina.column], row = col?.rowIds.indexOf(m.id);
      if (!col || row < 0) return "\u041A\u043E\u0440\u043F\u0443\u0441 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u0432 \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0435.";
      if (key === "depth_mm") {
        col.rowDepths = col.rows.map((_, i) => col.rowDepths?.[i] ?? null);
        col.rowDepths[row] = value;
      } else {
        const nominal = round1(value - (m.combina.extension_mm || 0));
        const diff = round1(nominal - col.rows[row]);
        col.rows[row] = nominal;
        if (!draft.differentHeights) {
          if (row < col.rows.length - 1) col.rows[col.rows.length - 1] = round1(col.rows.at(-1) - diff);
          else {
            draft.columns.forEach((c) => {
              if (c !== col) setCombinaColumnHeight(c, round1(combinaColumnHeight(c) + diff));
            });
          }
        }
        draft.height = Math.max(...draft.columns.map(combinaColumnHeight));
      }
      return visualApplyDraft(group, draft, `\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B \xB7 ${m.id}`);
    }
    if (key === "height_mm" && (m.shelves_count || hasSectionShelves(m) || m.drawers?.length || m.shelfGuides?.length || m.facadeScheme) && !browserIo.confirm("\u0412\u044B\u0441\u043E\u0442\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0441\u044F. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u043B\u043A\u0438, \u044F\u0449\u0438\u043A\u0438, \u0444\u0430\u0441\u0430\u0434\u044B \u0438 \u043F\u0440\u0438\u0441\u0430\u0434\u043A\u0443. \u041F\u0440\u043E\u0434\u043E\u043B\u0436\u0438\u0442\u044C?")) return "\u0418\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0435 \u043E\u0442\u043C\u0435\u043D\u0435\u043D\u043E.";
    m[key] = value;
    if (key === "height_mm") {
      m.shelfGaps_mm = buildEqualShelfGaps(m);
      m.shelfGapLocks = m.shelfGaps_mm.map(() => false);
    }
    state.cutChecklist = { strips: {}, cuts: {} };
    visualCommit(`\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B \xB7 ${m.id}`);
    return true;
  }
  function visualSplit(m, kind, requested) {
    const group = getCombinaForModule(m);
    if (!group) return "\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0441\u043E\u0437\u0434\u0430\u0439\u0442\u0435 \u0441\u043E\u0441\u0442\u0430\u0432\u043D\u043E\u0435 \u0438\u0437\u0434\u0435\u043B\u0438\u0435.";
    const draft = draftFromCombina(group, { bottomUp: true }), ci = m.combina.column, col = draft.columns[ci], ri = col?.rowIds.indexOf(m.id);
    if (!col || ri < 0) return "\u041A\u043E\u0440\u043F\u0443\u0441 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D.";
    if (kind === "row") {
      const old = col.rows[ri];
      if (!(requested > 2 * state.materialThickness_mm && old - requested > 2 * state.materialThickness_mm)) return "\u041E\u0431\u0435 \u0447\u0430\u0441\u0442\u0438 \u0434\u043E\u043B\u0436\u043D\u044B \u0432\u043C\u0435\u0449\u0430\u0442\u044C \u043A\u0440\u044B\u0448\u043A\u0443 \u0438 \u0434\u043D\u043E.";
      col.rows.splice(ri, 1, requested, round1(old - requested));
      for (const [key, defaultValue, newValue] of [["rowIds", null, null], ["rowOptions", {}, {}], ["rowDepths", null, col.rowDepths?.[ri] ?? null], ["emptyRows", false, false]]) {
        const arr = Array.from({ length: col.rows.length - 1 }, (_, i) => col[key]?.[i] ?? defaultValue);
        arr.splice(ri + 1, 0, newValue);
        col[key] = arr;
      }
    } else {
      const other = round1(col.width - requested);
      if (!(requested > 2 * state.materialThickness_mm && other > 2 * state.materialThickness_mm)) return "\u041E\u0431\u0435 \u043A\u043E\u043B\u043E\u043D\u043A\u0438 \u0434\u043E\u043B\u0436\u043D\u044B \u0432\u043C\u0435\u0449\u0430\u0442\u044C \u043F\u043E \u0434\u0432\u0435 \u0431\u043E\u043A\u043E\u0432\u0438\u043D\u044B.";
      col.width = requested;
      col.widthLocked = true;
      draft.columns.splice(ci + 1, 0, { width: other, widthLocked: true, widthShare: String(other), rows: [combinaColumnHeight(col)], baseMode: col.baseMode, rowIds: [null], rowOptions: [{}] });
    }
    return visualApplyDraft(group, draft, `\u0420\u0430\u0437\u0434\u0435\u043B\u0451\u043D ${kind === "row" ? "\u043A\u043E\u0440\u043F\u0443\u0441" : "\u0441\u0442\u043E\u043B\u0431\u0435\u0446"} \xB7 ${m.id}`);
  }
  function visualShowHistory(host) {
    const box2 = host.querySelector("[data-visual-history-host]");
    if (!box2) return;
    box2.hidden = false;
    renderVisualHistory({
      host: box2,
      history: historyManager(),
      onClose() {
        visualUi.historyOpen = false;
        box2.hidden = true;
        box2.innerHTML = "";
      },
      onRestore(id) {
        if (!browserIo.confirm("\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u0435 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u043F\u0440\u043E\u0435\u043A\u0442\u0430? \u0422\u0435\u043A\u0443\u0449\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F \u043E\u0441\u0442\u0430\u043D\u0435\u0442\u0441\u044F \u0432 \u0438\u0441\u0442\u043E\u0440\u0438\u0438.")) return;
        const snapshot2 = historyManager().restore(id);
        restoreVisualSnapshot(snapshot2);
      },
      onCheckpoint(name2) {
        const id = historyManager().checkpoint(name2);
        if (!id) return false;
        saveState();
        renderVisualPage();
        return id;
      }
    });
  }
  function toggleModuleHanger(module, index, enabled) {
    const opening = visualShelfOpenings(module, state)[index];
    if (!opening) return false;
    if (enabled && (!canFitHanger(opening) || getWorkingDepth(module) < SHELF_HOLE_DIAMETER_MM)) {
      browserIo.alert("\u0414\u043B\u044F \u0448\u0442\u0430\u043D\u0433\u0438 \u043D\u0443\u0436\u0435\u043D \u0441\u0432\u043E\u0431\u043E\u0434\u043D\u044B\u0439 \u043F\u0440\u043E\u0451\u043C \u0432\u044B\u0448\u0435 100 \u043C\u043C.");
      return false;
    }
    const rods = new Set(hangerOpeningIndices(module));
    enabled ? rods.add(index) : rods.delete(index);
    setHangerOpenings(module, [...rods]);
    state.cutChecklist = { strips: {}, cuts: {} };
    visualCommit(`${enabled ? "\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0430" : "\u0423\u0434\u0430\u043B\u0435\u043D\u0430"} \u0448\u0442\u0430\u043D\u0433\u0430 \xB7 ${module.id}`);
    return true;
  }
  var sectionShelvesUi = { open: false, index: 0 };
  function renderSectionShelves(module, host, redraw) {
    const commit = (label) => {
      state.cutChecklist = { strips: {}, cuts: {} };
      visualCommit(`${label} \xB7 ${module.id}`);
    };
    renderSectionShelvesFeature({ host, module, project: state, ui: sectionShelvesUi, callbacks: {
      onToggle(open) {
        sectionShelvesUi.open = open;
        redraw();
      },
      onSelect(index) {
        sectionShelvesUi.index = index;
        redraw();
      },
      onCount(index, count2) {
        if (!Number.isInteger(count2) || count2 < 0 || count2 > MAX_SECTION_SHELVES) {
          if (count2 !== -1) browserIo.alert(`\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u043E\u043A \u043E\u0442 0 \u0434\u043E ${MAX_SECTION_SHELVES}.`);
          redraw();
          return;
        }
        if (count2 === (sectionLayout(module, state.materialThickness_mm)[index]?.marks.length || 0)) return;
        setSectionShelfCount(module, index, count2);
        commit(`\u041F\u043E\u043B\u043A\u0438 \u0447\u0430\u0441\u0442\u0438 ${index + 1}`);
      },
      onWidth(index, width) {
        if (!setSectionWidth(module, state, index, width)) {
          browserIo.alert("\u0422\u0430\u043A\u0430\u044F \u0448\u0438\u0440\u0438\u043D\u0430 \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F: \u043E\u0441\u0442\u0430\u043B\u044C\u043D\u044B\u043C \u0447\u0430\u0441\u0442\u044F\u043C \u043D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u043C\u0435\u0441\u0442\u0430.");
          redraw();
          return;
        }
        commit(`\u0428\u0438\u0440\u0438\u043D\u0430 \u0447\u0430\u0441\u0442\u0438 ${index + 1}`);
      },
      onEqualWidths() {
        delete module.sectionWidths_mm;
        commit("\u041E\u0434\u0438\u043D\u0430\u043A\u043E\u0432\u044B\u0435 \u0447\u0430\u0441\u0442\u0438");
      },
      onMark(index, shelf, mark) {
        if (!moveSectionShelf(module, state, index, shelf, mark)) {
          browserIo.alert("\u041F\u043E\u043B\u043A\u0430 \u043F\u0435\u0440\u0435\u0441\u0435\u043A\u0430\u0435\u0442 \u0441\u043E\u0441\u0435\u0434\u043D\u044E\u044E \u0434\u0435\u0442\u0430\u043B\u044C \u0438\u043B\u0438 \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0447\u0430\u0441\u0442\u0438.");
          redraw();
          return;
        }
        commit(`\u041F\u0435\u0440\u0435\u043C\u0435\u0449\u0435\u043D\u0430 \u043F\u043E\u043B\u043A\u0430 \u0447\u0430\u0441\u0442\u0438 ${index + 1}`);
      },
      onMode(index, mode) {
        setSectionShelfMode(module, index, mode);
        commit(`\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043F\u043E\u043B\u043E\u043A \u0447\u0430\u0441\u0442\u0438 ${index + 1}`);
      },
      onEqual(index) {
        equalizeSectionShelves(module, index);
        commit(`\u0420\u0430\u0432\u043D\u044B\u0435 \u0437\u0430\u0437\u043E\u0440\u044B \u0447\u0430\u0441\u0442\u0438 ${index + 1}`);
      },
      onSplit() {
        if (!splitCommonShelves(module, state)) {
          browserIo.alert("\u041A \u043F\u0440\u043E\u0451\u043C\u0430\u043C \u043E\u0431\u0449\u0438\u0445 \u043F\u043E\u043B\u043E\u043A \u043F\u0440\u0438\u0432\u044F\u0437\u0430\u043D\u044B \u0448\u0442\u0430\u043D\u0433\u0438 \u0438\u043B\u0438 \u0444\u0430\u0441\u0430\u0434\u044B. \u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0443\u0431\u0435\u0440\u0438\u0442\u0435 \u0438\u0445.");
          return;
        }
        commit("\u041F\u043E\u043B\u043A\u0438 \u043F\u0435\u0440\u0435\u043D\u0435\u0441\u0435\u043D\u044B \u0432 \u0447\u0430\u0441\u0442\u0438");
      },
      onDownload: () => downloadShelfSideSvg(module)
    } });
  }
  function renderVisualPage() {
    const host = document.querySelector("#visual-page");
    if (!host || state.activePage !== "visual") return;
    const m = currentVisualModule(), actual = m ? getCombinaForModule(m) : null;
    const group = actual || standaloneVisualGroup(m), history = historyManager();
    if (m && visualUi.shelfIndex !== null && visualUi.shelfIndex >= m.shelves_count) visualUi.shelfIndex = null;
    if (m && visualUi.openingIndex !== null && visualUi.openingIndex > m.shelves_count) visualUi.openingIndex = null;
    if (m) visualUi.sectionIndex = sectionShelvesUi.open ? sectionLayout(m, state.materialThickness_mm)[sectionShelvesUi.index] ? sectionShelvesUi.index : 0 : null;
    const callbacks = {
      select: visualSelect,
      view(v) {
        visualUi.view = v === "3d" ? "3d" : "front";
        renderVisualPage();
      },
      tab(v) {
        visualUi.tab = v;
        visualUi.advanced = false;
        renderVisualPage();
      },
      shelf(id, index) {
        selectWorkspaceModule(state, id);
        Object.assign(visualUi, { tab: "shelves", shelfIndex: index, openingIndex: null, advanced: false });
        saveState();
        renderVisualPage();
      },
      opening(id, index) {
        selectWorkspaceModule(state, id);
        Object.assign(visualUi, { tab: visualUi.tab === "facades" ? "facades" : "shelves", openingIndex: index, shelfIndex: null, advanced: false });
        saveState();
        renderVisualPage();
      },
      hanger(index, enabled) {
        if (!m) return;
        toggleModuleHanger(m, index, enabled);
        renderVisualPage();
      },
      mode(mode) {
        if (m && Number.isInteger(visualUi.shelfIndex) && visualUi.shelfIndex < m.shelves_count) {
          ensureShelfDrillingSettings(m);
          m.shelfHoleModes[visualUi.shelfIndex] = mode === 1 ? 1 : 3;
          visualCommit(`\u041E\u0442\u0432\u0435\u0440\u0441\u0442\u0438\u044F \u043F\u043E\u043B\u043A\u0438 \xB7 ${m.id}`);
        }
      },
      dimension(kind, index) {
        if (!m || !group) return;
        const v = kind === "height" ? group.height : kind === "column" ? group.columns[index]?.width : group.width;
        openVisualDimension(document, { label: kind === "height" ? "\u0412\u044B\u0441\u043E\u0442\u0430 \u043E\u0442 \u043F\u043E\u043B\u0430, \u0431\u0435\u0437 \u0432\u0435\u0440\u0445\u043D\u0435\u0439 \u043F\u043B\u0430\u043D\u043A\u0438" : kind === "column" ? `\u0428\u0438\u0440\u0438\u043D\u0430 \u043A\u043E\u043B\u043E\u043D\u043A\u0438 ${index + 1}` : "\u0428\u0438\u0440\u0438\u043D\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432, \u0431\u0435\u0437 \u043F\u043B\u0430\u043D\u043E\u043A", value: v, submit: (n) => visualDimensionValue(actual, m, kind, index, n) });
      },
      field(key, value) {
        if (!m) return;
        if (key === "shelfCount") {
          const n = Number(value);
          if (value === "" || !Number.isInteger(n) || n < 0 || n > 100) {
            browserIo.alert("\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u043E\u043A \u043E\u0442 0 \u0434\u043E 100.");
            renderVisualPage();
            return;
          }
          if (n === m.shelves_count) return;
          if (!checkShelfCountChange(m, n)) {
            renderVisualPage();
            return;
          }
          m.shelves_count = n;
          setHangerOpenings(m, hangerOpeningIndices(m));
          m.shelfGaps_mm = buildEqualShelfGaps(m);
          m.shelfGapLocks = m.shelfGaps_mm.map(() => false);
          ensureShelfDrillingSettings(m);
          visualUi.shelfIndex = null;
          visualUi.openingIndex = null;
          visualCommit(`\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043F\u043E\u043B\u043E\u043A \xB7 ${m.id}`);
          return;
        }
        if (key === "markTop" || key === "markBottom") {
          const mark = value === "" ? NaN : key === "markBottom" ? m.height_mm - Number(value) : Number(value);
          if (!moveVisualShelf(m, state, visualUi.shelfIndex, mark)) {
            browserIo.alert("\u041F\u043E\u043B\u043A\u0430 \u043F\u0435\u0440\u0435\u0441\u0435\u043A\u0430\u0435\u0442 \u0441\u043E\u0441\u0435\u0434\u043D\u044E\u044E \u0434\u0435\u0442\u0430\u043B\u044C \u0438\u043B\u0438 \u0432\u044B\u0445\u043E\u0434\u0438\u0442 \u0437\u0430 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u043A\u043E\u0440\u043F\u0443\u0441\u0430.");
            renderVisualPage();
            return;
          }
          visualCommit(`\u041F\u0435\u0440\u0435\u043C\u0435\u0449\u0435\u043D\u0430 \u043F\u043E\u043B\u043A\u0430 ${visualUi.shelfIndex + 1} \xB7 ${m.id}`);
          return;
        }
        const r = visualBodyField(m, key, value);
        if (r !== true) {
          browserIo.alert(r);
          renderVisualPage();
        }
      },
      construction(key, value) {
        if (!m) return;
        if (key === "base") {
          const r = changeModuleBase(m, value);
          if (r !== true) {
            browserIo.alert(r);
            renderVisualPage();
          }
          return;
        }
        if (key === "back") {
          if (value === "inherit") delete m.backPanelEnabled;
          else m.backPanelEnabled = value === "on";
        }
        if (key === "bottom") {
          if (!setModuleBottomPanel(m, value)) {
            renderVisualPage();
            return;
          }
          state.cutChecklist = { strips: {}, cuts: {} };
        }
        if (key === "rails" && !hasBottomPanel(m) && [0, 1, 2].includes(Number(value))) m.rearRailCount = Number(value);
        visualCommit(`\u041A\u043E\u043D\u0441\u0442\u0440\u0443\u043A\u0446\u0438\u044F \xB7 ${m.id}`);
      },
      action(action, root) {
        if (action === "classic") {
          state.activePage = "main";
          saveState();
          updateActivePage();
          browserIo.scrollToTop();
          return;
        }
        if (action === "create") {
          openVisualCreate({ documentRef: document, thickness: state.materialThickness_mm, onCreate: (draft) => {
            visualUi.tab = "body";
            const r = visualApplyDraft(null, draft, `\u0421\u043E\u0437\u0434\u0430\u043D\u043E \u0438\u0437\u0434\u0435\u043B\u0438\u0435: ${draft.name}`);
            if (r !== true) throw new Error(r);
            return true;
          } });
          return;
        }
        if (action === "undo") {
          restoreVisualSnapshot(history.undo());
          return;
        }
        if (action === "redo") {
          restoreVisualSnapshot(history.redo());
          return;
        }
        if (action === "history") {
          visualUi.historyOpen = true;
          visualShowHistory(root);
          return;
        }
        if (action === "pdf") {
          openPdfModal();
          return;
        }
        if (!m) return;
        if (action === "delete-group" && actual) {
          deleteProjectModules([], [actual.id]);
          return;
        }
        if (action === "delete-picker") {
          openModuleDeletionPicker(m);
          return;
        }
        if (action === "combina-fronts") {
          if (actual) openCombinaFronts(actual.id);
          return;
        }
        if (action === "drawer-set") {
          if (m) openDrawerSet(m, visualUi.openingIndex);
          return;
        }
        if (action === "opening-facades") {
          visualUi.tab = "facades";
          renderVisualPage();
          return;
        }
        if (action === "classic-body") {
          openModuleCard(m.id);
          return;
        }
        if (action === "dimensions" || action === "breakdown") {
          if (actual) openCombina(actual.id);
          else {
            visualUi.tab = "body";
            renderVisualPage();
          }
          return;
        }
        if (action === "split-row" || action === "split-column") {
          const kind = action === "split-row" ? "row" : "column", value = kind === "row" ? round1((m.height_mm - (m.combina?.extension_mm || 0)) / 2) : round1(m.width_mm / 2);
          openVisualDimension(document, { label: kind === "row" ? "\u0412\u044B\u0441\u043E\u0442\u0430 \u043D\u0438\u0436\u043D\u0435\u0439 \u0447\u0430\u0441\u0442\u0438 \u043A\u043E\u0440\u043F\u0443\u0441\u0430" : "\u0428\u0438\u0440\u0438\u043D\u0430 \u043B\u0435\u0432\u043E\u0439 \u0447\u0430\u0441\u0442\u0438 \u043A\u043E\u043B\u043E\u043D\u043A\u0438", value, submit: (n) => visualSplit(m, kind, n) });
          return;
        }
        if (action === "advanced-shelves") {
          visualUi.advanced = true;
          renderVisualPage();
          return;
        }
        if (action === "equal-shelves") {
          m.shelfGaps_mm = buildEqualShelfGaps(m);
          m.shelfGapLocks = m.shelfGaps_mm.map(() => false);
          visualUi.openingIndex = null;
          visualCommit(`\u0420\u0430\u0432\u043D\u044B\u0435 \u0437\u0430\u0437\u043E\u0440\u044B \xB7 ${m.id}`);
          return;
        }
        if (action === "remove-shelf" && (m.openingFacadeSchemes?.[visualUi.shelfIndex] || m.openingFacadeSchemes?.[visualUi.shelfIndex + 1])) {
          browserIo.alert("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0443\u0434\u0430\u043B\u0438\u0442\u0435 \u0441\u0445\u0435\u043C\u044B \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u0432 \u0441\u043E\u0441\u0435\u0434\u043D\u0438\u0445 \u043F\u0440\u043E\u0451\u043C\u0430\u0445.");
          return;
        }
        if (action === "remove-shelf" && removeShelfKeepingPositions(m, state.materialThickness_mm, visualUi.shelfIndex)) {
          const label = `\u0423\u0434\u0430\u043B\u0435\u043D\u0430 \u043F\u043E\u043B\u043A\u0430 ${visualUi.shelfIndex + 1} \xB7 ${m.id}`;
          visualUi.shelfIndex = null;
          visualUi.openingIndex = null;
          visualCommit(label);
          return;
        }
        if (action === "insert-shelf") {
          const index = Number(root.querySelector("[data-visual-gap]")?.value);
          if (m.openingFacadeSchemes?.[index]) {
            browserIo.alert("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0443\u0434\u0430\u043B\u0438\u0442\u0435 \u0441\u0445\u0435\u043C\u0443 \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u044D\u0442\u043E\u0433\u043E \u043F\u0440\u043E\u0451\u043C\u0430.");
            return;
          }
          if (!insertVisualShelf(m, state, index)) {
            browserIo.alert("\u0412 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u043E\u043C \u043F\u0440\u043E\u0451\u043C\u0435 \u043F\u043E\u043B\u043A\u0430 \u043D\u0435 \u043F\u043E\u043C\u0435\u0449\u0430\u0435\u0442\u0441\u044F.");
            return;
          }
          visualUi.shelfIndex = index;
          visualUi.openingIndex = null;
          visualCommit(`\u0414\u043E\u0431\u0430\u0432\u043B\u0435\u043D\u0430 \u043F\u043E\u043B\u043A\u0430 \xB7 ${m.id}`);
        }
      }
    };
    const refs = renderVisualWorkspace({ host, project: state, groups: collectCombinas(state.modules, state.combinaVoids), module: m, group, ui: visualUi, history, geometry: combinaGeometry, settings: drawerSlideCalculationSettings(state.drawerSlideSystem), callbacks });
    if (m && refs?.sectionHost) renderSectionShelves(m, refs.sectionHost, renderVisualPage);
    if (m && refs?.embedded) {
      if (visualUi.tab === "drawers") renderDrawerWorkspace({ moduleListHost: document.createElement("div"), editorHost: refs.embedded, embedded: true });
      else if (visualUi.tab === "facades") {
        renderFacadeEditor(refs.embedded, m, state, () => {
          const saved = saveState(`\u0424\u0430\u0441\u0430\u0434\u044B \xB7 ${m.id}`);
          syncMainModuleCard(m);
          refreshCombinaOverviews();
          renderDrawerWorkspace();
          renderVisualPage();
          return saved;
        }, () => {
          visualCommit(`\u0424\u0430\u0441\u0430\u0434\u044B \u0438 \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u044F\u044E\u0449\u0438\u0435 \xB7 ${m.id}`);
        }, drawerSlideCalculationSettings(state.drawerSlideSystem), { openingIndex: visualUi.openingIndex, onScopeChange: (index) => {
          visualUi.openingIndex = index;
        } });
        const details = refs.embedded.querySelector("details");
        if (details) details.open = true;
      } else if (visualUi.tab === "guides") renderGuideEditor(m, refs.embedded, { forceOpen: true });
      else if (visualUi.tab === "shelves") {
        const back = document.createElement("button");
        back.type = "button";
        back.className = "button button-light";
        back.textContent = "\u041A \u043F\u043E\u043B\u043A\u0430\u043C \u043D\u0430 \u0447\u0435\u0440\u0442\u0435\u0436\u0435";
        back.onclick = () => {
          visualUi.advanced = false;
          renderVisualPage();
        };
        refs.embedded.appendChild(back);
        const inner = document.createElement("div");
        refs.embedded.appendChild(inner);
        renderShelfEditor(m, inner, { forceOpen: true });
      }
    }
    if (visualUi.historyOpen) visualShowHistory(host);
  }
  function withoutCombina(module) {
    delete module.combina;
    delete module.front;
    return module;
  }
  function cloneModuleWithNewId(module) {
    const clone4 = withoutCombina(sanitizeModule(module, state.modules.length));
    clone4.id = createNextModuleId(state.modules);
    clone4.shelfGaps_mm = Array.isArray(module.shelfGaps_mm) ? [...module.shelfGaps_mm] : [];
    clone4.shelfGapLocks = Array.isArray(module.shelfGapLocks) ? [...module.shelfGapLocks] : [];
    clone4.shelfHoleModes = Array.isArray(module.shelfHoleModes) ? [...module.shelfHoleModes] : [];
    setHangerOpenings(clone4, hangerOpeningIndices(module));
    clone4.shelfGuides = Array.isArray(module.shelfGuides) ? module.shelfGuides.map((guide, index) => sanitizeShelfGuide(guide, index)) : [];
    return clone4;
  }
  function setInputError(input2, message = "") {
    if (!input2) return;
    input2.classList.toggle("input-invalid", Boolean(message));
    input2.setAttribute("aria-invalid", message ? "true" : "false");
    const host = input2.closest?.(".field") || input2.parentElement;
    let error = host?.querySelector(":scope > .field-error");
    if (!message) {
      error?.remove();
      return;
    }
    if (!error) {
      error = document.createElement("div");
      error.className = "field-error";
      host?.appendChild(error);
    }
    error.textContent = message;
  }
  function applyModuleFieldValidation(card, module) {
    const usableLength = Math.max(0, state.strip.length_mm - state.strip.trimEdge_mm * 2);
    const widthInput = card.querySelector('[data-field="width_mm"]');
    const heightInput = card.querySelector('[data-field="height_mm"]');
    const depthInput = card.querySelector('[data-field="depth_mm"]');
    const qtyInput = card.querySelector('[data-field="qty"]');
    setInputError(widthInput, module.width_mm <= state.materialThickness_mm * 2 ? "\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u0434\u043B\u044F \u0434\u0432\u0443\u0445 \u0431\u043E\u043A\u043E\u0432\u0438\u043D" : module.width_mm > usableLength ? `\u041F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 \u043F\u043E\u043B\u0435\u0437\u043D\u0443\u044E \u0434\u043B\u0438\u043D\u0443 ${usableLength} \u043C\u043C` : "");
    setInputError(heightInput, module.height_mm <= state.materialThickness_mm * 2 ? "\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u0434\u043B\u044F \u0434\u043D\u0430 \u0438 \u043A\u0440\u044B\u0448\u0438" : module.height_mm > usableLength ? `\u041F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 \u043F\u043E\u043B\u0435\u0437\u043D\u0443\u044E \u0434\u043B\u0438\u043D\u0443 ${usableLength} \u043C\u043C` : "");
    setInputError(depthInput, getWorkingDepth(module) <= 0 ? "\u0420\u0430\u0431\u043E\u0447\u0430\u044F \u0433\u043B\u0443\u0431\u0438\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0" : "");
    setInputError(qtyInput, module.qty < 1 ? "\u041A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0434\u043E\u043B\u0436\u043D\u043E \u0431\u044B\u0442\u044C \u0431\u043E\u043B\u044C\u0448\u0435 0" : "");
  }
  function renderModuleTools() {
    const validIds = new Set(state.modules.map((module) => module.id));
    state.selectedModuleIds = (state.selectedModuleIds || []).filter((id) => validIds.has(id));
    const count2 = state.selectedModuleIds.length;
    elements.bulkSelectedCount.textContent = `\u0412\u044B\u0431\u0440\u0430\u043D\u043E: ${count2}`;
    const bulkToolbar = document.querySelector("#bulk-toolbar");
    if (bulkToolbar) bulkToolbar.hidden = count2 === 0;
    const moduleTools = document.querySelector(".module-tools");
    if (moduleTools) moduleTools.hidden = state.moduleTemplates.length === 0;
    document.querySelector("#main-app")?.classList.toggle("has-module-selection", count2 > 0);
    elements.bulkApply.disabled = count2 === 0;
    elements.bulkClear.disabled = count2 === 0;
    elements.bulkDelete.disabled = count2 === 0;
    const selectedTemplate = elements.moduleTemplateSelect.value;
    elements.moduleTemplateSelect.innerHTML = state.moduleTemplates.length ? state.moduleTemplates.map((template) => `<option value="${escapeHtml(template.id)}">${escapeHtml(template.name)}</option>`).join("") : `<option value="">\u041D\u0435\u0442 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043D\u044B\u0445 \u0448\u0430\u0431\u043B\u043E\u043D\u043E\u0432</option>`;
    if (state.moduleTemplates.some((template) => template.id === selectedTemplate)) {
      elements.moduleTemplateSelect.value = selectedTemplate;
    }
    elements.addFromTemplate.disabled = state.moduleTemplates.length === 0;
    elements.deleteTemplate.disabled = state.moduleTemplates.length === 0;
  }
  function renderModules() {
    if (!elements) return;
    elements.modulesList.innerHTML = "";
    state.modules = state.modules.map((module, index) => sanitizeModule(module, index));
    renderModuleTools();
    state.modules.forEach((module, index) => {
      const syncInteriorFields = () => {
        if (!moduleSupportsInterior(module)) {
          module.partitions_count = 0;
        }
        if (!moduleSupportsDrawers2(module)) module.drawers = [];
      };
      const titleText = () => buildModuleCardTitle(module, getModuleTypeLabel(module.type));
      const cardModel = () => ({
        module,
        title: titleText(),
        previewSvg: moduleThumbnailWithLocation(module),
        interiorEnabled: moduleSupportsInterior(module),
        shelvesEnabled: moduleSupportsShelves2(module),
        cheburashka: normalizeModuleType2(module.type) === MODULE_TYPE_CHEBURASHKA
      });
      syncInteriorFields();
      const refs = createModuleCardFeature({
        template: elements.moduleCardTemplate,
        selected: state.selectedModuleIds.includes(module.id),
        ...cardModel()
      });
      if (module.combina) {
        for (const field2 of ["width_mm", "height_mm", "qty", "id"]) {
          const input2 = refs.card.querySelector(`[data-field="${field2}"]`);
          if (input2) {
            input2.disabled = true;
            input2.title = "\u0418\u0437\u043C\u0435\u043D\u044F\u0435\u0442\u0441\u044F \u0432 \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0435 \u043A\u043E\u043C\u0431\u0438\u043D\u0430\u0446\u0438\u0438";
          }
        }
        refs.card.querySelectorAll('[data-step-field="qty"]').forEach((b) => b.disabled = true);
        refs.removeButton.title = "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0448\u043A\u0430\u0444, \u043E\u0441\u0442\u0430\u0432\u0438\u0432 \u043F\u0440\u043E\u0451\u043C \u043D\u0430 \u0435\u0433\u043E \u043C\u0435\u0441\u0442\u0435";
        const actions = refs.card.querySelector(".module-card-actions");
        const editGroup = actions?.ownerDocument.createElement("button");
        if (editGroup) {
          editGroup.type = "button";
          editGroup.className = "button button-light";
          editGroup.textContent = "\u0420\u0430\u0437\u0431\u0438\u0432\u043A\u0430";
          editGroup.addEventListener("click", () => openCombina(module.combina.id));
          actions.append(editGroup);
        }
      }
      const base = module.combina ? combinaFloorModuleBase(getCombinaForModule(module), module.id) : { mode: standaloneBaseMode(module) };
      const oldBase = refs.bottomInput?.closest("label");
      if (oldBase) {
        refs.bottomInput.disabled = true;
        oldBase.hidden = true;
      }
      const bottomLabel = refs.card.querySelector('[data-field="bottomPanelMode"]')?.closest("label");
      if (bottomLabel) {
        const block = document.createElement("section");
        block.className = "module-foundation-block";
        const heading = document.createElement("strong");
        heading.textContent = base ? "\u0414\u043D\u043E \u0438 \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u0435" : "\u0414\u043D\u043E \u0438 \u043F\u043B\u0430\u043D\u043A\u0438";
        const railsLabel = refs.card.querySelector('[data-field="rearRailCount"]')?.closest("label");
        bottomLabel.before(block);
        block.append(heading, bottomLabel);
        if (base) {
          const label = document.createElement("label");
          label.className = "field module-combina-base";
          const title = document.createElement("span");
          title.textContent = "\u0422\u0438\u043F \u043E\u043F\u043E\u0440\u044B";
          const select = document.createElement("select");
          select.dataset.moduleCombinaBase = module.id;
          for (const [value, text3] of combinaBaseOptions(base.mode)) {
            const option2 = document.createElement("option");
            option2.value = value;
            option2.textContent = text3;
            option2.selected = value === base.mode;
            select.append(option2);
          }
          const hint = document.createElement("small");
          hint.dataset.moduleBaseHeight = "";
          hint.textContent = `\u0412\u044B\u0441\u043E\u0442\u0430 \u043E\u0442 \u043F\u043E\u043B\u0430: ${round1(module.height_mm + (module.combina ? module.combina.base_mm || 0 : moduleSupportHeight(module)))} \u043C\u043C`;
          select.addEventListener("change", () => {
            const current = state.modules.find((m) => m.id === module.id);
            const result = current ? changeModuleBase(current, select.value) : "\u041A\u043E\u0440\u043F\u0443\u0441 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D.";
            if (result !== true) {
              browserIo.alert(result);
              select.value = base.mode;
            } else browserIo.nextFrame(() => openModuleCard(module.id));
          });
          label.append(title, select, hint);
          block.append(label);
        }
        if (railsLabel) block.append(railsLabel);
      }
      refs.previewBox.addEventListener("click", () => {
        const note = countDrawers(module) ? " \xB7 \u0420\u0430\u0441\u043F\u043E\u043B\u043E\u0436\u0435\u043D\u0438\u0435 \u044F\u0449\u0438\u043A\u043E\u0432 \u0443\u0441\u043B\u043E\u0432\u043D\u043E\u0435" : "";
        openPreviewLightbox(titleText() + note, moduleThumbnail(module, true));
      });
      const edit = refs.card.querySelector(".module-expand");
      syncModuleSummary(module, refs.card);
      edit.addEventListener("click", () => {
        const expanded = refs.card.classList.toggle("is-expanded");
        edit.setAttribute("aria-expanded", String(expanded));
        if (expanded) {
          selectWorkspaceModule(state, module.id);
          saveState();
        }
      });
      const updateCardView = () => {
        syncInteriorFields();
        syncModuleSummary(module, refs.card);
        updateModuleCardFeature(refs, cardModel());
        refs.shelfEditorHost.innerHTML = "";
        refs.guideEditorHost.innerHTML = "";
        refs.drawerEditorHost.innerHTML = "";
        saveState();
        refreshCalculatedViews();
        applyModuleFieldValidation(refs.card, module);
      };
      bindModuleCardFeature(refs, {
        onFieldCommit: (field2, value) => {
          if (module.combina && ["width_mm", "height_mm", "qty", "id"].includes(field2)) return;
          let nextValue = value;
          const previousId = module.id;
          if (field2 === "backPanelMode") {
            if (value === "inherit") delete module.backPanelEnabled;
            else module.backPanelEnabled = value === "on";
            updateCardView();
            return;
          }
          if (field2 === "bottomPanelMode") {
            if (!setModuleBottomPanel(module, value)) {
              updateCardView();
              return;
            }
            state.cutChecklist = { strips: {}, cuts: {} };
            updateCardView();
            return;
          }
          if (field2 === "rearRailCount") {
            if (hasBottomPanel(module) || !["0", "1", "2"].includes(value)) return;
            module.rearRailCount = Number(value);
            updateCardView();
            return;
          }
          if (field2 === "type") {
            nextValue = normalizeModuleType2(nextValue);
            if (nextValue === MODULE_TYPE_CHEBURASHKA && module.cheburashkaEar_mm <= 0) module.cheburashkaEar_mm = DEFAULT_CHEBURASHKA_EAR_MM;
          } else if (field2 === "cheburashkaDirection") nextValue = normalizeCheburashkaDirection(nextValue);
          else if (["width_mm", "height_mm", "depth_mm", "qty", "shelves_count", "partitions_count", "cheburashkaEar_mm"].includes(field2)) {
            nextValue = clampNumber(nextValue);
            if (field2 === "qty") nextValue = positiveInteger(nextValue, 1);
            if (field2 === "cheburashkaEar_mm") nextValue = round1(Math.max(0, nextValue));
            if (field2 === "shelves_count" || field2 === "partitions_count") nextValue = Math.max(0, Math.round(nextValue));
          }
          if (field2 === "depth_mm" && module.combina && nextValue !== module.depth_mm) {
            const group = getCombinaForModule(module);
            const defaultDepth = group?.defaultDepth ?? module.depth_mm;
            state.modules.filter((m) => m.combina?.id === module.combina.id).forEach((m) => {
              m.combina.defaultDepth_mm = defaultDepth;
            });
          }
          if (field2 === "shelves_count" && nextValue === module.shelves_count) return;
          if (field2 === "shelves_count" && !checkShelfCountChange(module, nextValue)) {
            rerender();
            return;
          }
          module[field2] = nextValue;
          if (field2 === "id" && previousId !== module.id && (state.drawerActiveModuleId === previousId || state.shelfActiveModuleId === previousId)) selectWorkspaceModule(state, module.id);
          if (field2 === "id" && previousId !== module.id && state.selectedModuleIds.includes(previousId)) {
            state.selectedModuleIds = state.selectedModuleIds.map((id) => id === previousId ? module.id : id);
            refs.selectInput.checked = true;
            renderModuleTools();
          }
          if (field2 === "shelves_count") {
            setHangerOpenings(module, hangerOpeningIndices(module));
            module.shelfGaps_mm = buildEqualShelfGaps(module);
            module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
          }
          updateCardView();
        },
        onSelect: (selected) => {
          const selectedIds = new Set(state.selectedModuleIds || []);
          selected ? selectedIds.add(module.id) : selectedIds.delete(module.id);
          state.selectedModuleIds = Array.from(selectedIds);
          saveState();
          renderModuleTools();
        },
        onCopy: () => {
          const clone4 = cloneModuleWithNewId(module);
          state.modules.splice(index + 1, 0, clone4);
          rerender();
          browserIo.nextFrame(() => {
            const card = Array.from(elements.modulesList.querySelectorAll(".module-card")).find((candidate) => candidate.dataset.moduleId === clone4.id);
            card?.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        },
        onSaveTemplate: () => {
          const name2 = browserIo.prompt("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0448\u0430\u0431\u043B\u043E\u043D\u0430", `${module.id} \xB7 ${getModuleTypeLabel(module.type)}`)?.trim();
          if (!name2) return;
          const existing = state.moduleTemplates.find((t) => t.name === name2);
          if (existing) {
            if (!browserIo.confirm(`\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D \xAB${name2}\xBB \u043F\u043E \u0442\u0435\u043A\u0443\u0449\u0435\u043C\u0443 \u043C\u043E\u0434\u0443\u043B\u044E?`)) return;
            existing.module = withoutCombina(sanitizeModule(module, 0));
          } else state.moduleTemplates.push({ id: `template:${Date.now().toString(36)}`, name: name2, module: withoutCombina(sanitizeModule(module, 0)) });
          saveState();
          renderModuleTools();
        },
        onStep: (field2, stepValue) => {
          if (module.combina && field2 === "qty") return;
          if (field2 === "partitions_count" && !moduleSupportsInterior(module)) {
            updateCardView();
            return;
          }
          if (field2 === "shelves_count" && !moduleSupportsShelves2(module)) {
            updateCardView();
            return;
          }
          const step = clampNumber(stepValue, 0);
          const minimum = field2 === "qty" ? 1 : 0;
          const next = Math.max(minimum, Math.round(clampNumber(module[field2], minimum) + step));
          if (field2 === "shelves_count" && !checkShelfCountChange(module, next)) return;
          module[field2] = next;
          if (field2 === "shelves_count") {
            setHangerOpenings(module, hangerOpeningIndices(module));
            module.shelfGaps_mm = buildEqualShelfGaps(module);
            module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
            updateCardView();
            return;
          }
          updateCardView();
        },
        onBottomToggle: (value) => {
          if (module.combina) return;
          const result = changeModuleBase(module, value ? "legs" : "body");
          if (result !== true) {
            browserIo.alert(result);
            updateCardView();
          }
        },
        onRemove: () => {
          deleteProjectModules([module.id]);
        }
      }, bindTap);
      refs.shelfEditorHost.innerHTML = "";
      refs.guideEditorHost.innerHTML = "";
      refs.drawerEditorHost.innerHTML = "";
      elements.modulesList.appendChild(refs.fragment);
      applyModuleFieldValidation(refs.card, module);
    });
  }
  function renderShelfEditor(module, host, options = {}) {
    if (!host) return;
    if (!moduleSupportsShelves2(module)) {
      host.innerHTML = "";
      return;
    }
    ensureShelfGaps(module);
    ensureShelfDrillingSettings(module);
    const { autoGapMm, remainingMm, workingGaps: gaps } = calculateWorkingShelfGaps(module);
    const marksTop = buildMarksFromGaps(state.materialThickness_mm, state.materialThickness_mm, gaps, module.shelves_count);
    const marksBottom = marksTop.map((mark) => round1(module.height_mm - mark));
    const model = {
      moduleId: module.id,
      autoGapMm,
      remainingMm,
      frontOffset: module.shelfHoleEdgeFront_mm,
      backOffset: module.shelfHoleEdgeBack_mm,
      gaps: gaps.map((gap2, index) => ({
        index,
        letter: getGapLetter(index),
        label: index === 0 ? "\u0412\u0435\u0440\u0445\u043D\u0438\u0439 \u0437\u0430\u0437\u043E\u0440" : index === gaps.length - 1 ? "\u041D\u0438\u0436\u043D\u0438\u0439 \u0437\u0430\u0437\u043E\u0440" : `\u0417\u0430\u0437\u043E\u0440 ${index + 1}`,
        locked: module.shelfGapLocks[index],
        value: module.shelfGapLocks[index] ? module.shelfGaps_mm[index] : gap2
      })),
      hangers: visualShelfOpenings(module, state).map((o) => ({ ...o, checked: hangerOpeningIndices(module).includes(o.index), fits: canFitHanger(o) })),
      shelves: marksTop.map((mark, index) => ({
        index,
        markTop: mark,
        markBottom: marksBottom[index],
        mode: module.shelfHoleModes[index] === 1 ? 1 : 3
      })),
      sectionShelves: hasSectionDrilling(module),
      previewSvg: renderShelfSidePreviewSvg(module)
    };
    const rerenderShelf = ({ refresh = false, updatePreview = false } = {}) => {
      saveState();
      syncMainModuleCard(module);
      if (updatePreview) {
        const previewBox = host.closest(".module-card")?.querySelector(".module-preview-box");
        if (previewBox) previewBox.innerHTML = moduleThumbnailWithLocation(module);
      }
      if (refresh) refreshCalculatedViews();
      renderShelfEditor(module, host, { forceOpen: true });
    };
    renderShelfEditorFeature({
      host,
      model,
      forceOpen: options.forceOpen,
      callbacks: {
        onFacadeOpening: (index) => {
          if (state.activePage === "visual") {
            visualUi.openingIndex = index;
            visualUi.tab = "facades";
            renderVisualPage();
            return;
          }
          const facade = elements.shelfWorkspaceEditor?.querySelector(".facades");
          const select = facade?.querySelector("[data-facade-scope]");
          if (select) {
            facade.open = true;
            select.value = String(index);
            select.dispatchEvent(new Event("change"));
            facade.scrollIntoView({ block: "start", behavior: "smooth" });
          }
        },
        onHanger: (index, enabled) => {
          if (!toggleModuleHanger(module, index, enabled)) renderShelfEditor(module, host, { forceOpen: true });
        },
        onEqualize: () => {
          module.shelfGaps_mm = buildEqualShelfGaps(module);
          module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
          rerenderShelf({ refresh: true, updatePreview: true });
        },
        onFixAll: () => {
          module.shelfGaps_mm = [...gaps];
          module.shelfGapLocks = Array.from({ length: gaps.length }, () => true);
          rerenderShelf();
        },
        onUnfixAll: () => {
          module.shelfGapLocks = Array.from({ length: gaps.length }, () => false);
          rerenderShelf({ refresh: true });
        },
        onHoleOffset: (field2, value) => {
          module[field2] = round1(Math.max(0, clampNumber(value, DEFAULT_SHELF_HOLE_EDGE_MM)));
          rerenderShelf();
        },
        onShelfMode: (index, value) => {
          module.shelfHoleModes[index] = value === 1 ? 1 : 3;
          rerenderShelf();
        },
        onShelfRemove: (index) => {
          if (module.openingFacadeSchemes?.[index] || module.openingFacadeSchemes?.[index + 1]) {
            browserIo.alert("\u0421\u043D\u0430\u0447\u0430\u043B\u0430 \u0443\u0434\u0430\u043B\u0438\u0442\u0435 \u0441\u0445\u0435\u043C\u044B \u0444\u0430\u0441\u0430\u0434\u043E\u0432 \u0432 \u0441\u043E\u0441\u0435\u0434\u043D\u0438\u0445 \u043F\u0440\u043E\u0451\u043C\u0430\u0445.");
            return;
          }
          if (!removeShelfKeepingPositions(module, state.materialThickness_mm, index)) return;
          syncMainModuleCard(module);
          saveState();
          refreshCalculatedViews();
        },
        onDownload: () => downloadShelfSideSvg(module),
        onGapChange: (index, value) => {
          ensureShelfGaps(module);
          module.shelfGaps_mm[index] = round1(Math.max(0, clampNumber(value, 0)));
          rerenderShelf({ refresh: true, updatePreview: true });
        },
        onGapLock: (index, locked) => {
          ensureShelfGaps(module);
          module.shelfGapLocks[index] = locked;
          if (!locked) module.shelfGaps_mm[index] = calculateWorkingShelfGaps(module).autoGapMm;
          rerenderShelf({ refresh: true, updatePreview: true });
        },
        onPreview: () => openPreviewLightbox(`\u0411\u043E\u043A\u043E\u0432\u0438\u043D\u0430 ${module.id}`, renderShelfSidePreviewSvg(module))
      }
    });
  }
  function renderGuideEditor(module, host, options = {}) {
    if (!host) return;
    if (!moduleSupportsShelves2(module)) {
      host.innerHTML = "";
      return;
    }
    ensureShelfDrillingSettings(module);
    const drilling = calculateShelfDrilling(module, state);
    const model = {
      moduleId: module.id,
      slideLabel: drawerSlideLabel(state.drawerSlideSystem),
      guidesEnabled: module.shelfGuidesEnabled,
      guides: module.shelfGuides.map((guide, index) => ({ ...guide, index, pattern: drilling.guidePatternRows?.find((row) => row.index === index) })),
      guidePattern: guidePatternMode(module.shelfGuidePattern),
      allowGrassPattern: drawerSlideBaseSystem2(state.drawerSlideSystem) === DRAWER_SLIDE_GRASS,
      guidePatternError: drilling.guidePatternError,
      guideOffsets: module.shelfGuideHoleOffsets_mm.join(", "),
      guideSources: state.modules.filter((candidate) => candidate.id !== module.id && Array.isArray(candidate.shelfGuides) && candidate.shelfGuides.length).map((candidate) => ({ id: candidate.id, label: `${candidate.id} \xB7 ${candidate.width_mm}\xD7${candidate.height_mm} \xB7 ${candidate.shelfGuides.length} \u0448\u0442.` })),
      invalidGuideHoleCount: drilling.points.filter((point) => point.kind === "guide" && point.invalid).length
    };
    const rerenderGuides = () => {
      releaseMovedDrawers(module, state, drawerSlideCalculationSettings(state.drawerSlideSystem));
      syncMainModuleCard(module);
      saveState();
      refreshCalculatedViews();
      renderGuideEditor(module, host, { forceOpen: true });
    };
    renderGuideEditorFeature({
      host,
      model,
      forceOpen: options.forceOpen,
      callbacks: {
        onGuidesToggle: (enabled) => {
          module.shelfGuidesEnabled = enabled;
          if (enabled && !module.shelfGuides.length) module.shelfGuides.push(createShelfGuide(0, state.drawerSlideSystem, 1));
          rerenderGuides();
        },
        onGuideAdd: () => {
          module.shelfGuidesEnabled = true;
          const order = nextShelfGuideOrder(module.shelfGuides);
          module.shelfGuides.unshift(createShelfGuide(module.shelfGuides.length, state.drawerSlideSystem, order));
          rerenderGuides();
        },
        onGuideCopy: (sourceId) => {
          const source = state.modules.find((candidate) => candidate.id === sourceId);
          if (!source?.shelfGuides?.length) return;
          module.shelfGuides = source.shelfGuides.map((guide, index) => sanitizeShelfGuide({ ...guide, id: `guide-${Date.now().toString(36)}-${index + 1}`, order: index + 1 }, index));
          module.shelfGuideHoleOffsets_mm = sanitizeGuideHoleOffsets(source.shelfGuideHoleOffsets_mm);
          module.shelfGuidesEnabled = true;
          rerenderGuides();
        },
        onGuideDelete: (index) => {
          module.shelfGuides.splice(index, 1);
          rerenderGuides();
        },
        onGuideChange: (index, field2, value) => {
          const guide = module.shelfGuides[index];
          if (!guide) return;
          if (field2 === "edge") guide.edge = value === "bottom" ? "bottom" : "top";
          else if (field2 === "holePositions_mm") {
            const positions = parseGuideHoleOverride(value);
            if (!positions) return browserIo.alert("\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442\u044B \u0432 \u043C\u043C \u0447\u0435\u0440\u0435\u0437 \u043F\u0440\u043E\u0431\u0435\u043B. \u0414\u043B\u044F \u0434\u0440\u043E\u0431\u043D\u043E\u0439 \u0447\u0430\u0441\u0442\u0438 \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 \u0442\u043E\u0447\u043A\u0443.");
            if (positions.length) guide.holePositions_mm = positions;
            else delete guide.holePositions_mm;
          } else guide[field2] = round1(Math.max(0, clampNumber(value, 0)));
          rerenderGuides();
        },
        onGuidePattern: (value) => {
          const mode = guidePatternMode(value);
          if (mode === GRASS_40_PATTERN) module.shelfGuidePattern = mode;
          else delete module.shelfGuidePattern;
          rerenderGuides();
        },
        onGuideOffsets: (value) => {
          module.shelfGuideHoleOffsets_mm = sanitizeGuideHoleOffsets(value);
          rerenderGuides();
        }
      }
    });
  }
  var renderProject = null;
  function buildCutShareSnapshot() {
    const stop = facadeExportStop();
    if (stop) throw new Error(stop);
    const details = calculateDetails();
    return {
      version: 1,
      projectName: String(state.projectName || "\u0420\u0430\u0441\u043F\u0438\u043B"),
      layouts: details.stripPlanning.layouts.map((layout2) => ({
        stripNo: layout2.stripNo,
        material: displayMaterial(layout2.material),
        stripWidth_mm: layout2.stripWidth_mm,
        usableLength_mm: layout2.usableLength_mm,
        leftover_mm: layout2.leftover_mm,
        cuts: layout2.cuts.map((cut) => ({
          cutLength_mm: cut.cutLength_mm,
          partName: cut.partName,
          partGroup: cut.partGroup,
          moduleId: cut.moduleId,
          detailId: cut.detailId
        }))
      }))
    };
  }
  function rerender() {
    if (elements) renderProject?.();
  }
  function bindProjectActions() {
    if (!elements) return;
    elements.stripMixerReset?.addEventListener("click", () => {
      if (!state.stripManualLayout) return;
      if (!browserIo.confirm("\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u0440\u0443\u0447\u043D\u0443\u044E \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0443 \u043F\u043E\u043B\u043E\u0441 \u0438 \u0432\u0435\u0440\u043D\u0443\u0442\u044C\u0441\u044F \u043A \u0430\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u043E\u043C\u0443 \u0440\u0430\u0441\u0447\u0435\u0442\u0443?")) return;
      state.stripManualLayout = null;
      state.cutChecklist = { strips: {}, cuts: {} };
      saveState();
      refreshCalculatedViews();
    });
    elements.detailGroupFilters.querySelectorAll("[data-detail-group-filter]").forEach((checkbox) => {
      const key = checkbox.dataset.detailGroupFilter;
      checkbox.checked = sanitizeDetailGroupEnabled(state.detailGroupEnabled)[key];
      checkbox.addEventListener("change", () => {
        state.detailGroupEnabled = sanitizeDetailGroupEnabled({
          ...state.detailGroupEnabled,
          [key]: checkbox.checked
        });
        saveState();
        refreshCalculatedViews();
      });
    });
    const syncStripFilterControls = () => {
      const filters = state.strip.filters;
      document.querySelectorAll("[data-strip-filter]").forEach((checkbox) => {
        checkbox.checked = filters[checkbox.dataset.stripFilter] !== false;
      });
      document.querySelectorAll("[data-strip-filter-container]").forEach((container) => {
        const boxes = Array.from(container.querySelectorAll("[data-strip-filter]"));
        const all = container.querySelector("[data-strip-filter-all]");
        if (!all) return;
        const enabled = boxes.filter((box2) => box2.checked).length;
        all.checked = enabled === boxes.length;
        all.indeterminate = enabled > 0 && enabled < boxes.length;
      });
    };
    const stripFilterCheckboxes = Array.from(document.querySelectorAll("[data-strip-filter]"));
    stripFilterCheckboxes.forEach((checkbox) => {
      checkbox.addEventListener("change", () => {
        state.strip.filters[checkbox.dataset.stripFilter] = checkbox.checked;
        syncStripFilterControls();
        saveState();
        refreshCalculatedViews();
      });
    });
    document.querySelectorAll("[data-strip-filter-all]").forEach((checkbox) => {
      checkbox.addEventListener("change", () => {
        Object.keys(state.strip.filters).forEach((key) => {
          state.strip.filters[key] = checkbox.checked;
        });
        syncStripFilterControls();
        saveState();
        refreshCalculatedViews();
      });
    });
    elements.bulkDelete.addEventListener("click", () => deleteProjectModules(state.selectedModuleIds));
    document.querySelector("#bulk-all")?.addEventListener("click", () => {
      state.selectedModuleIds = state.modules.map((module) => module.id);
      rerender();
    });
    elements.bulkClear.addEventListener("click", () => {
      state.selectedModuleIds = [];
      rerender();
    });
    elements.bulkApply.addEventListener("click", () => {
      const selected = new Set(state.selectedModuleIds || []);
      const field2 = elements.bulkField.value;
      let value = clampNumber(elements.bulkValue.value, NaN);
      if (!Number.isFinite(value) || !selected.size) {
        setInputError(elements.bulkValue, "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435");
        return;
      }
      if (["width_mm", "height_mm", "depth_mm", "qty"].includes(field2) && state.modules.some((m) => selected.has(m.id) && m.combina)) {
        browserIo.alert("\u0413\u0430\u0431\u0430\u0440\u0438\u0442\u044B \u0438 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432 \u0432 \u043A\u043E\u043C\u0431\u0438\u043D\u0430\u0446\u0438\u0438 \u0438\u0437\u043C\u0435\u043D\u044F\u044E\u0442\u0441\u044F \u0432 \u0435\u0451 \u0440\u0430\u0437\u0431\u0438\u0432\u043A\u0435. \u0421\u043D\u0438\u043C\u0438\u0442\u0435 \u0432\u044B\u0431\u043E\u0440 \u044D\u0442\u0438\u0445 \u043A\u043E\u0440\u043F\u0443\u0441\u043E\u0432 \u0434\u043B\u044F \u043C\u0430\u0441\u0441\u043E\u0432\u043E\u0439 \u043F\u0440\u0430\u0432\u043A\u0438.");
        return;
      }
      setInputError(elements.bulkValue, "");
      if (["qty", "shelves_count", "partitions_count"].includes(field2)) value = Math.round(value);
      if (field2 === "qty") value = Math.max(1, value);
      else value = Math.max(0, value);
      if (field2 === "shelves_count" && state.modules.some((m) => selected.has(m.id) && !checkShelfCountChange(m, value))) return;
      state.modules.forEach((module) => {
        if (!selected.has(module.id)) return;
        if (module.combina && ["width_mm", "height_mm", "depth_mm", "qty"].includes(field2)) return;
        if (field2 === "partitions_count" && !moduleSupportsInterior(module)) return;
        if (field2 === "shelves_count" && !moduleSupportsShelves2(module)) return;
        module[field2] = value;
        if (field2 === "shelves_count") {
          setHangerOpenings(module, hangerOpeningIndices(module));
          module.shelfGaps_mm = buildEqualShelfGaps(module);
          module.shelfGapLocks = Array.from({ length: module.shelves_count + 1 }, () => false);
        }
      });
      rerender();
    });
    elements.addFromTemplate.addEventListener("click", () => {
      const template = state.moduleTemplates.find((item2) => item2.id === elements.moduleTemplateSelect.value);
      if (!template) return;
      state.modules.push(cloneModuleWithNewId(template.module));
      rerender();
    });
    elements.deleteTemplate.addEventListener("click", () => {
      const template = state.moduleTemplates.find((item2) => item2.id === elements.moduleTemplateSelect.value);
      if (!template || !browserIo.confirm(`\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0448\u0430\u0431\u043B\u043E\u043D \xAB${template.name}\xBB?`)) return;
      state.moduleTemplates = state.moduleTemplates.filter((item2) => item2.id !== template.id);
      saveState();
      renderModuleTools();
    });
    elements.exportPdf?.addEventListener("click", openPdfModal);
    elements.pdfModalClose?.addEventListener("click", () => {
      elements.pdfModal.hidden = true;
    });
    elements.pdfModalForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const settings = sanitizePdfSettings(Object.fromEntries(
        ["summary", "details", "modules", "drilling", "strips", "labels"].map((key) => [key, Boolean(event.currentTarget.elements.namedItem(key)?.checked)])
      ));
      const issues2 = getExportValidationIssues();
      if (issues2.length) {
        openPdfModal();
        return;
      }
      if (![settings.summary, settings.details, settings.modules, settings.drilling, settings.strips, settings.labels].some(Boolean)) {
        elements.pdfValidation.hidden = false;
        elements.pdfValidation.textContent = "\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0445\u043E\u0442\u044F \u0431\u044B \u043E\u0434\u0438\u043D \u0440\u0430\u0437\u0434\u0435\u043B.";
        return;
      }
      state.pdfSettings = settings;
      saveState();
      elements.pdfModal.hidden = true;
      if (settings.summary || settings.details || settings.modules || settings.drilling || settings.strips) {
        browserIo.printHtmlDocument(buildProjectPdfHtml(settings), "pdf-print-frame");
      }
      if (settings.labels) {
        const labelSettings = sanitizeLabelSettings(state.labelSettings);
        const blob = buildLabelPdfBlob({ ...labelSettings, projectName: state.projectName });
        browserIo.downloadBlob(blob, buildLabelPdfFilename(state.projectName, labelSettings.format));
      }
    });
    elements.labelPdf?.addEventListener("click", openLabelModal);
    elements.saveProjectFile?.addEventListener("click", exportProjectFile);
    const importDialog = document.querySelector("#project-import-text-dialog");
    const importText = document.querySelector("#project-import-text-input");
    const importError = document.querySelector("#project-import-text-error");
    const importTextButton = document.querySelector("#open-project-text");
    const importSubmit = importDialog?.querySelector('button[type="submit"]');
    const importCancel = document.querySelector("#project-import-text-cancel");
    let importBusy = false;
    if (typeof projectStore.importProject === "function") {
      const hint = importDialog?.querySelector(".project-import-body > p");
      if (hint) hint.textContent = "\u0412\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \u0432\u0435\u0441\u044C \u0442\u0435\u043A\u0441\u0442 JSON \u043F\u0440\u043E\u0435\u043A\u0442\u0430. \u0411\u0443\u0434\u0435\u0442 \u0441\u043E\u0437\u0434\u0430\u043D \u043E\u0442\u0434\u0435\u043B\u044C\u043D\u044B\u0439 \u043E\u0431\u043B\u0430\u0447\u043D\u044B\u0439 \u043F\u0440\u043E\u0435\u043A\u0442; \u043E\u0442\u043A\u0440\u044B\u0442\u044B\u0439 \u043F\u0440\u043E\u0435\u043A\u0442 \u043D\u0435 \u0438\u0437\u043C\u0435\u043D\u0438\u0442\u0441\u044F.";
      if (importSubmit) importSubmit.textContent = "\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u0442\u044C";
    }
    function setImportBusy(busy) {
      importBusy = busy;
      for (const element of [elements.openProjectFile, importTextButton, importText, importSubmit, importCancel]) {
        if (element) element.disabled = busy;
      }
    }
    elements.openProjectFile?.addEventListener("click", () => {
      if (!importBusy) elements.projectFileInput?.click();
    });
    elements.projectFileInput?.addEventListener("change", async (event) => {
      const input2 = event.currentTarget;
      const file = input2.files?.[0];
      if (!file || importBusy) {
        input2.value = "";
        return;
      }
      setImportBusy(true);
      try {
        await importProjectFile(file);
      } catch (error) {
        browserIo.alert(error instanceof Error ? error.message : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0444\u0430\u0439\u043B \u043F\u0440\u043E\u0435\u043A\u0442\u0430.");
      } finally {
        input2.value = "";
        setImportBusy(false);
      }
    });
    importTextButton?.addEventListener("click", () => {
      if (importBusy) return;
      importError.hidden = true;
      importDialog.showModal();
    });
    importCancel?.addEventListener("click", () => {
      if (!importBusy) importDialog.close();
    });
    importDialog?.addEventListener("cancel", (event) => {
      if (importBusy) event.preventDefault();
    });
    document.querySelector("#project-import-text-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (importBusy) return;
      setImportBusy(true);
      try {
        const parsed = parseProjectImportText(importText.value);
        if (!await openImportedProject(parsed)) {
          importError.textContent = "\u0418\u043C\u043F\u043E\u0440\u0442 \u043E\u0442\u043C\u0435\u043D\u0451\u043D.";
          importError.hidden = false;
          return;
        }
        importDialog.close();
        importText.value = "";
        importError.hidden = true;
      } catch (error) {
        importError.textContent = error instanceof Error ? error.message : "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u043F\u0440\u043E\u0435\u043A\u0442.";
        importError.hidden = false;
        if (!importDialog.open) importDialog.showModal();
      } finally {
        setImportBusy(false);
      }
    });
    elements.labelModalClose?.addEventListener("click", closeLabelModal);
    elements.labelModal?.addEventListener("click", (event) => {
      if (event.target === elements.labelModal) {
        closeLabelModal();
      }
    });
    elements.labelModalForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      exportLabelPdfFromForm();
    });
    elements.resetProject.addEventListener("click", () => {
      if (!browserIo.confirm("\u0421\u0431\u0440\u043E\u0441\u0438\u0442\u044C \u043F\u0440\u043E\u0435\u043A\u0442 \u0438 \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043B\u043E\u043A\u0430\u043B\u044C\u043D\u043E \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043D\u044B\u0435 \u0434\u0430\u043D\u043D\u044B\u0435?")) {
        return;
      }
      const preservedLabelSettings = sanitizeLabelSettings(state.labelSettings);
      const preservedTemplates = sanitizeModuleTemplates(state.moduleTemplates);
      const preservedPdfSettings = sanitizePdfSettings(state.pdfSettings);
      const freshState = createDefaultState(false);
      freshState.labelSettings = preservedLabelSettings;
      freshState.moduleTemplates = preservedTemplates;
      freshState.pdfSettings = preservedPdfSettings;
      Object.assign(state, freshState);
      delete state.visualHistory;
      resetVisualHistory();
      storageWritesEnabled = true;
      projectStore.clear({ key: STORAGE_KEY });
      rerender();
    });
  }
  function bindProjectControllers() {
    const menu = document.querySelector("#project-menu");
    if (menu) {
      document.addEventListener("click", (event) => {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
      }, true);
      menu.addEventListener("click", (event) => {
        if (event.target.closest("button")) menu.open = false;
      });
      menu.addEventListener("keydown", (event) => {
        if (menu.open && event.key === "Escape") {
          menu.open = false;
          menu.querySelector("summary").focus();
        }
      });
      menu.addEventListener("focusout", (event) => {
        if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
      });
    }
    const helpers = {
      normalizeDrawerSlideSystem: normalizeDrawerSlideSystem2,
      drawerSlideBaseSystem: drawerSlideBaseSystem2,
      supportsMediumDrawer,
      normalizeStripLayoutMode: normalizeStripLayoutMode2,
      resetModuleShelfGaps,
      sanitizeDetailGroupEnabled,
      sanitizeLabelSettings,
      setInputError
    };
    bindModuleCreationController({
      elements,
      state,
      render: rerender,
      nextFrame: (callback) => browserIo.nextFrame(callback),
      helpers: {
        cabinetType: MODULE_TYPE_CABINET,
        cheburashkaRight: CHEBURASHKA_DIRECTION_RIGHT,
        cheburashkaType: MODULE_TYPE_CHEBURASHKA,
        defaultCheburashkaEarMm: DEFAULT_CHEBURASHKA_EAR_MM,
        createDefaultModule,
        openCombina,
        createNextModuleId,
        moduleSupportsInterior,
        moduleSupportsShelves: moduleSupportsShelves2,
        normalizeModuleType: normalizeModuleType2,
        sanitizeModule
      }
    });
    createStripMixerController({
      elements,
      state,
      calculateDetails,
      save: saveState,
      refresh: refreshCalculatedViews,
      updateVisibility: updateActivePage,
      browserIo,
      scrollToTop: () => browserIo.scrollToTop(),
      scrollToStripMaps: () => browserIo.scrollToElement("#strip-maps-panel")
    });
    bindWorkspaceNavigationController({
      elements,
      state,
      save: saveState,
      refresh: refreshCalculatedViews,
      updateVisibility: updateActivePage,
      scrollToTop: () => browserIo.scrollToTop(),
      scrollToStripMaps: () => browserIo.scrollToElement("#strip-maps-panel"),
      beforePrintBacks: () => !blockInvalidFacadeExport(),
      beforeOpenCut: () => {
        if (blockInvalidFacadeExport()) return false;
        const status = calculateDetails().stripManualLayoutStatus;
        if (status.valid) return true;
        const issues2 = status.errors.slice(0, 5).join("\n");
        return browserIo.confirm(`\u0412 \u0440\u0443\u0447\u043D\u043E\u0439 \u043A\u043E\u043C\u043F\u043E\u043D\u043E\u0432\u043A\u0435 \u0435\u0441\u0442\u044C \u043E\u0448\u0438\u0431\u043A\u0438:

${issues2}

\u0412\u0441\u0451 \u0440\u0430\u0432\u043D\u043E \u043E\u0442\u043A\u0440\u044B\u0442\u044C \u0440\u0430\u0441\u043F\u0438\u043B?`);
      }
    });
    const workspaceButtons = {
      drawers: elements.drawerWorkspaceToggle,
      shelves: elements.shelfWorkspaceToggle,
      cut: elements.stripChecklistToggle,
      backs: elements.backCutToggle,
      nesting: elements.nestingToggle
    };
    document.querySelectorAll("[data-workspace]").forEach((button2) => {
      button2.addEventListener("click", () => {
        const page = button2.dataset.workspace;
        if (state.activePage === "mixer") {
          elements.stripMixerBack?.click();
          if (state.activePage === "mixer") return;
        }
        if (page === "visual") {
          if (state.activePage !== "visual") openVisualPage();
        } else if (page === "main") {
          state.activePage = "main";
          updateActivePage();
          browserIo.scrollToElement(".modules-panel");
        } else if (page !== state.activePage) {
          workspaceButtons[page]?.click();
        }
      });
    });
    document.querySelector("#visual-workspace-toggle")?.addEventListener("click", openVisualPage);
    document.querySelector("#cut-mixer")?.addEventListener("click", () => elements.stripMixerToggle?.click());
    document.querySelector("#v2-demo")?.addEventListener("click", () => {
      if (state.modules.length) return;
      state.modules = [
        { type: MODULE_TYPE_CABINET, width_mm: 600, shelves_count: 2 },
        { type: MODULE_TYPE_SINK, width_mm: 800, shelves_count: 0 },
        { type: MODULE_TYPE_INDUCTION, width_mm: 900, shelves_count: 0, drawers: [{ depth_mm: 500, type: "low", qty: 2 }] }
      ].map((module, index) => sanitizeModule({ height_mm: 720, depth_mm: 580, ...module }, index));
      rerender();
    });
    document.querySelector("#cut-notes")?.addEventListener("click", () => {
      if (blockInvalidFacadeExport()) return;
      const notes = buildCutNotes(state.projectName, calculateDetails());
      browserIo.downloadBlob(new Blob([notes], { type: "text/plain;charset=utf-8" }), "\u043F\u0440\u0438\u043C\u0435\u0447\u0430\u043D\u0438\u044F-\u043A-\u0440\u0430\u0441\u043F\u0438\u043B\u0443.txt");
    });
    bindCustomDetailController({
      elements,
      state,
      save: saveState,
      refresh: refreshCalculatedViews,
      helpers: { createCustomDetailId, materialLabel, sanitizeCustomDetail, setInputError }
    });
    bindCoreProjectFields({ elements, state, rerender, helpers });
    bindPlanningFields({
      elements,
      state,
      rerender,
      helpers,
      onDownloadNesting: () => downloadAllNestingSheets(latestNestingPlan),
      onDownloadNestingNoLines: () => downloadAllNestingSheets(latestNestingPlan, true),
      onDownloadSheetParts: () => downloadSheetPartsSvg()
    });
    bindProjectActions();
  }
  function init() {
    elements = collectElements(document);
    if (state.activePage === "mixer") state.activePage = "main";
    const missing = missingRequiredElements(elements);
    if (missing.length) {
      console.error(`Cabinet Master: \u0438\u043D\u0442\u0435\u0440\u0444\u0435\u0439\u0441 \u043D\u0435 \u0438\u043D\u0438\u0446\u0438\u0430\u043B\u0438\u0437\u0438\u0440\u043E\u0432\u0430\u043D; \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u044E\u0442 \u044D\u043B\u0435\u043C\u0435\u043D\u0442\u044B: ${missing.join(", ")}.`);
      return;
    }
    browserIo = createBrowserIo({ windowRef: window, documentRef: document });
    previewLightbox = createPreviewLightbox({ documentRef: document, beforePrint: () => !blockInvalidFacadeExport() });
    renderProject = createRenderController({
      save: saveState,
      syncProjectFields: () => syncProjectFieldElements(elements, state, {
        moduleThumbnail,
        normalizeDrawerSlideSystem: normalizeDrawerSlideSystem2,
        drawerSlideBaseSystem: drawerSlideBaseSystem2,
        supportsMediumDrawer,
        normalizeStripLayoutMode: normalizeStripLayoutMode2,
        sanitizeDetailGroupEnabled,
        sanitizeLabelSettings,
        setInputError
      }),
      renderModules,
      refreshCalculatedViews
    });
    bindProjectControllers();
    bindStandaloneSteppers();
    bindNumericInputs();
    bindMobileInputVisibility();
    bindFloatingAddButton();
    bindKeyboardShortcuts();
    rerender();
    if (storageWritesEnabled) projectStore.finishLoading?.(buildPersistedState());
    globalThis.__CABINET_CUT_SHARE_SNAPSHOT__ = buildCutShareSnapshot;
  }
  onDocumentReady(init);
})();
