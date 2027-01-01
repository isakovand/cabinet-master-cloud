import { addBoard, isFloorBlock, mergeBlocks, removeBoard, layoutHeight, layoutWidth, resizeBlock, resizeLayoutHeight, resizeLayoutWidth, selectionRect, splitBlocks } from "../../domain/block-layout.js";
import { blockBodyHeight, blockSlotHeight, blocksFromCombina, COMBINA_BLOCKS_MAX, validateBlocks } from "../../domain/combina-blocks.js";
import { BOARD_OVER_MAX_MM, COMBINA_BASE_HEIGHTS, collectCombinas, combinaDepth, combinaOuterDimensions, combinaTrimEdges, splitDimension } from "../../domain/combina.js";
import { boardFrontThickness } from "../../domain/combina-fronts.js";
import { renderCombinaSvg } from "../../renderers/combina-svg.js";
import { BOARD_COLORS } from "../../renderers/module-appearance.js";
import { TRIM_THICKNESSES } from "../../config.js";
import { escapeHtml } from "../html.js";
import { round1 } from "../../utils.js";

const PARTS_MAX = 6;
const mm = value => String(round1(value)).replace(".", ",");
const blockWord = n => n % 10 === 1 && n % 100 !== 11 ? "блок" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "блока" : "блоков";

/** Размеры частей: введённые стоят, остальные делят остаток поровну. */
export function splitSizes(total, count, fixed = []) {
  const typed = Array.from({ length: count }, (_, i) => fixed[i] ?? null), free = typed.filter(v => v === null).length;
  const rest = splitDimension(round1(total - typed.reduce((sum, v) => sum + (v ?? 0), 0)), free);
  return typed.map(v => v ?? rest.shift());
}

function previewGroup(group, blocks) {
  const items = blocks.map((b, i) => {
    const base = isFloorBlock(b) ? b.base : "legacy";
    return { ...group.modules.find(m => m.id === b.id), id: b.key, empty: b.empty, ...(b.board ? { board: b.board } : {}), width_mm: b.w, height_mm: blockBodyHeight(b), depth_mm: b.depth,
      shelves_count: 0, openBottomRearRail: base === "pads",
      combina: { id: "blocks", name: group.name, column: 0, row: i, baseMode: base, base_mm: COMBINA_BASE_HEIGHTS[base], defaultDepth_mm: group.defaultDepth,
        ...(base === "pads" ? { extension_mm: 93 } : {}), block: { x_mm: b.x, y_mm: b.y }, depthAlign: b.empty && !b.board ? undefined : b.align } };
  });
  // Проёмы идут вместе с корпусами: до сохранения у них свои временные номера.
  return collectCombinas(items)[0];
}

export function openCombinaBlocks({ documentRef = document, group, thickness, selectedId = null, bodyThickness = thickness, nextId, renderIsometric, onSave } = {}) {
  documentRef.querySelector(".combina-blocks-dialog")?.remove();
  let blocks = blocksFromCombina(group), selected = new Set(blocks.some(b => b.key === selectedId) ? [selectedId] : []);
  let split = null, board = null, message = "", freshIds = [], view = "front";
  const undo = [], previousFocus = documentRef.activeElement;
  const dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog combina-blocks-dialog";
  dialog.setAttribute("aria-labelledby", "combina-blocks-title");
  dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="combina-blocks-title">Блоки изделия</h2><p data-cb-size></p></div>
      <button class="button button-light" type="button" data-cb="undo" aria-label="Отменить последнее действие">↶</button>
      <button class="vc-close" type="button" data-cb="close" aria-label="Закрыть">×</button></header>
    <div class="combina-blocks-body"><div class="combina-blocks-drawing"><div class="vc-toggle" role="group" aria-label="Вид"><button type="button" data-cb-view="front">Спереди</button><button type="button" data-cb-view="3d">3D</button></div>
        <div class="combina-blocks-preview" data-cb-preview></div></div>
      <div class="combina-blocks-panel"><div data-cb-panel></div><p class="vc-errors" data-cb-error role="status" hidden></p></div></div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-cb="close">Отмена</button><button type="submit" class="button button-primary">Сохранить блоки</button></footer>
  </form>`;
  const q = selector => dialog.querySelector(selector);
  const chosen = () => blocks.filter(b => selected.has(b.key));
  const button = (action, label, { primary = false, disabled = false } = {}) =>
    `<button type="button" class="button ${primary ? "button-primary" : "button-light"}" data-cb="${action}"${disabled ? " disabled" : ""}>${label}</button>`;
  const field = (key, label, value) => `<label class="vc-field"><span>${label}</span><input type="number" inputmode="decimal" min="0.1" step="0.1" value="${escapeHtml(value)}" data-cb-field="${key}"></label>`;
  const newBlock = made => {
    const id = nextId([...freshIds, ...blocks.map(b => b.key), ...made.map(b => b.key)]);
    return { key: id, id };
  };

  const frontThickness = boardFrontThickness(group);
  const totalDepth = () => Math.max(...blocks.filter(b => !b.empty).map(b => b.depth));
  function boardResult() {
    if (!board) return null;
    const used = new Set(blocks.map(b => b.board?.id));
    let n = 1; while (used.has(`p${n}`)) n += 1;
    const valid = board.thickness > 0 && board.depth > 0;
    const next = valid ? addBoard(blocks, selected, board.side, { ...board, id: `p${n}`, key: `board:p${n}` }) : null;
    return { result: next && { blocks: next, keys: [`board:p${n}`] }, errors: next ? validateBlocks(next, thickness) : [valid ? "Здесь щит не помещается." : "Введите толщину и глубину щита."] };
  }
  const boardHint = (b, size) => b.material === "body" ? Math.abs(size - bodyThickness) < 0.05 ? "Попадёт в раскрой вместе с корпусом." : `Попадёт в раскрой отдельным материалом: ЛДСП ${mm(size)} мм.`
    : group.fronts?.outer.cut ? "Попадёт в раскрой вместе с фасадами." : "Попадёт в список фасадов и планок. В раскрой пойдёт, если включить его для материала фасадов.";
  const choice = (attr, value, label, on, disabled = false) => `<button type="button" ${attr}="${value}" aria-pressed="${on}"${disabled ? " disabled" : ""}>${label}</button>`;

  /** Разбивка до «Применить» только показывается на схеме. */
  function splitResult() {
    if (!split) return null;
    const rect = selectionRect(blocks, selected), sizes = splitSizes(split.axis === "x" ? rect.w : rect.h, split.count, split.fixed);
    const result = sizes.every(s => s > 0) ? splitBlocks(blocks, selected, split.axis, sizes, newBlock) : null;
    return { sizes, result, errors: result ? validateBlocks(result.blocks, thickness) : ["Размеры частей не сходятся с общим размером. Оставьте одно поле пустым."] };
  }
  function change(next, keys = selected) {
    if (!next) { message = "Так не получится: соседнему блоку не хватает места."; return render(); }
    const errors = validateBlocks(next, thickness);
    if (errors.length) { message = errors.join(" "); return render(); }
    undo.push({ blocks, selected });
    freshIds = [...new Set([...freshIds, ...next.map(b => b.key)])];
    blocks = next; selected = new Set(keys); split = null; board = null; message = "";
    render();
  }

  function panel() {
    const items = chosen(), rect = selectionRect(blocks, selected);
    if (board) {
      const flat = board.side === "top" || board.side === "bottom";
      return `<h3>Щит ${mm(flat ? rect.w : rect.h)} мм</h3>
        <div class="vc-field"><span id="cb-side">С какой стороны выбранных блоков</span><div class="ds-counts cf-four" role="group" aria-labelledby="cb-side">${[["top", "Сверху"], ["bottom", "Снизу"], ["left", "Слева"], ["right", "Справа"]].map(([v, l]) => choice("data-cb-side", v, l, board.side === v, v === "bottom" && isFloorBlock(rect))).join("")}</div></div>
        <div class="vc-dimensions cb-pair">${field("board-thickness", "Толщина, мм", board.thickness)}${field("board-depth", "Глубина, мм", board.depth)}</div>
        ${flat ? overFields(board) : ""}
        ${boardFields(board)}
        <div class="cb-actions">${button("board-cancel", "Назад")}${button("board-apply", "Поставить", { primary: true })}</div>
        <p class="vc-hint">Общий размер изделия не меняется: толщину отдают выбранные блоки. ${boardHint(board, board.thickness)}</p>`;
    }
    if (items.length === 1 && items[0].board) {
      const b = items[0], flat = b.board.dir === "h";
      return `<h3>Щит ${flat ? "горизонтальный" : "вертикальный"} · ${mm(flat ? b.w : b.h)} мм</h3>
        <div class="vc-dimensions cb-pair">${field(flat ? "slot-height" : "width", "Толщина, мм", flat ? b.h : b.w)}${field("depth", "Глубина, мм", b.depth)}</div>
        ${flat ? overFields(b.board) : ""}
        ${boardFields({ ...b.board, align: b.align, depth: b.depth, thickness: flat ? b.h : b.w })}
        <p class="vc-hint">${boardHint(b.board, flat ? b.h : b.w)}</p>
        <div class="cb-actions">${button("board-remove", "Убрать щит")}${button("clear", "Снять выбор")}</div>`;
    }
    if (split) {
      const { sizes } = splitResult(), wide = split.axis === "x";
      return `<h3>Разбить ${mm(wide ? rect.w : rect.h)} мм</h3>
        <div class="vc-toggle" role="group" aria-label="Как разбить"><button type="button" data-cb-axis="x" aria-pressed="${wide}">По ширине</button><button type="button" data-cb-axis="y" aria-pressed="${!wide}">По высоте</button></div>
        <div class="ds-counts cb-counts" role="group" aria-label="Количество частей">${Array.from({ length: PARTS_MAX - 1 }, (_, i) => `<button type="button" data-cb-count="${i + 2}" aria-pressed="${split.count === i + 2}">${i + 2}</button>`).join("")}</div>
        <div class="cb-sizes">${sizes.map((_, i) => `<label class="vc-field"><span>${wide ? "Слева" : "Снизу"} ${i + 1}<small data-cb-auto="${i}"></small></span><input type="number" inputmode="decimal" min="0.1" step="0.1" data-cb-part="${i}"></label>`).join("")}</div>
        <div class="cb-actions">${button("split-cancel", "Назад")}${button("split-apply", "Применить", { primary: true })}</div>
        <p class="vc-hint">Введённый размер стоит, остальные делят остаток. Очистите поле, чтобы вернуть «авто».${!wide && rect.y < 0.05 ? " Нижняя часть считается от пола, с основанием." : ""}</p>`;
    }
    if (!items.length) return `<h3>Нажмите на блок</h3><p class="vc-hint">Отметьте один или несколько соседних блоков, чтобы объединить их или разбить заново.</p>
      <div class="vc-dimensions cb-pair">${field("total-width", "Ширина изделия, мм", layoutWidth(blocks))}${field("total-height", "Высота от пола, мм", layoutHeight(blocks))}</div>`;
    const one = items.length === 1 ? items[0] : null;
    const title = one ? `${one.empty ? "Проём" : escapeHtml(one.id)} · ${mm(one.w)} × ${mm(blockBodyHeight(one))} мм`
      : `Выбрано ${items.length} ${blockWord(items.length)}${rect ? ` · ${mm(rect.w)} × ${mm(rect.h)} мм` : ""}`;
    return `<h3>${title}</h3>
      ${rect ? "" : '<p class="vc-hint">Вместе эти блоки не дают прямоугольник. Добавьте соседний или снимите лишний.</p>'}
      <div class="cb-actions">${button("merge", "Объединить", { disabled: !rect || !!one })}${button("split", "Разбить на…", { primary: true, disabled: !rect })}</div>
      <div class="cb-actions">${button("board", "+ Щит", { disabled: !rect })}</div>
      ${one ? `<div class="vc-dimensions cb-pair">${field("width", "Ширина, мм", one.w)}${field("height", "Высота корпуса, мм", blockBodyHeight(one))}</div>
        <label class="vc-check"><input type="checkbox" data-cb-empty${one.empty ? " checked" : ""}> Проём, без корпуса</label>
        <p class="vc-hint">Чтобы объединить, нажмите ещё и на соседний блок.</p>` : ""}
      ${depthFields(items)}
      <div class="cb-actions">${button("clear", "Снять выбор")}</div>`;
  }
  const usualThickness = material => material === "body" ? bodyThickness : frontThickness;
  function colorField(b) {
    const now = b.color || "", own = !BOARD_COLORS.some(([key]) => key === now);
    return `<div class="vc-field"><span id="cb-color">Цвет</span><div class="cb-colors" role="group" aria-labelledby="cb-color">${BOARD_COLORS.map(([key, name, paint = key]) =>
      `<button type="button" data-cb-color="${key}" aria-pressed="${key === now}" aria-label="${name}" title="${name}" style="--swatch:${paint}"></button>`).join("")}<label class="cb-own-color${own ? " is-on" : ""}"><input type="color" data-cb-own-color value="${escapeHtml(own ? now : BOARD_COLORS[0][2])}"><span>Свой</span></label></div></div>`;
  }
  function boardFields(b) {
    return `<div class="ds-counts cf-four" role="group" aria-label="Толщина щита, мм">${TRIM_THICKNESSES.map(t => choice("data-cb-thickness", t, mm(t), Math.abs(b.thickness - t) < 0.05)).join("")}${choice("data-cb-thickness", "own", "Своя", !TRIM_THICKNESSES.some(t => Math.abs(b.thickness - t) < 0.05))}</div>
      ${colorField(b)}
      <div class="vc-field"><span id="cb-material">Материал</span><div class="vc-toggle" role="group" aria-labelledby="cb-material">${choice("data-cb-material", "front", "Как фасады", b.material !== "body")}${choice("data-cb-material", "body", "Как корпус", b.material === "body")}</div></div>
      ${b.depth !== totalDepth() ? `<div class="vc-field"><span id="cb-board-align">Выровнять</span><div class="vc-toggle" role="group" aria-labelledby="cb-board-align">${choice("data-cb-align", "front", "По лицу", b.align !== "back")}${choice("data-cb-align", "back", "По задней", b.align === "back")}</div></div>` : ""}
      ${b.depth > totalDepth() ? `<p class="vc-hint">Щит глубже корпусов на ${mm(b.depth - totalDepth())} мм и выступает ${b.align === "back" ? "вперёд" : "назад, к стене"}.</p>` : ""}
      ${b.align === "back" && b.depth !== totalDepth() ? "" : `<label class="vc-check"><input type="checkbox" data-cb-flush${b.flush ? " checked" : ""}> Вровень с фасадами, +${mm(frontThickness)} мм к глубине</label>`}`;
  }
  const sideTrim = combinaTrimEdges(group.trim);
  /** Выступ щита за корпуса по ширине: накрывает боковые планки, нижняя и верхняя части которых разной глубины. */
  function overFields(b) {
    const left = b.over_left_mm ?? 0, right = b.over_right_mm ?? 0, number = (key, label, value) =>
      `<label class="vc-field"><span>${label}</span><input type="number" inputmode="decimal" min="0" max="${BOARD_OVER_MAX_MM}" step="0.1" value="${escapeHtml(value)}" data-cb-field="${key}"></label>`;
    const wanted = sideTrim.left.width || sideTrim.right.width, covers = Math.abs(left - sideTrim.left.width) < 0.05 && Math.abs(right - sideTrim.right.width) < 0.05;
    const short = [["слева", left, sideTrim.left.width], ["справа", right, sideTrim.right.width]].filter(([, over, need]) => over > 0 && over < need - 0.05);
    return `<div class="vc-dimensions cb-pair">${number("over_left_mm", "Выступ слева, мм", left)}${number("over_right_mm", "Выступ справа, мм", right)}</div>
      ${wanted && !covers ? button("board-cover", `Накрыть боковые планки: ${mm(sideTrim.left.width)} и ${mm(sideTrim.right.width)} мм`) : ""}
      ${short.map(([side, , need]) => `<p class="vc-hint">Чтобы накрыть планку ${side}, нужно ${mm(need)} мм.</p>`).join("")}
      ${wanted && (left || right) ? '<p class="vc-hint">У края изделия щит делит боковую планку на верхнюю и нижнюю. Каждая берёт глубину своих корпусов.</p>' : ""}`;
  }
  /** Правит новую планку до установки или уже выбранную. */
  function editBoard(patch) {
    if (board) { board = { ...board, ...patch }; message = ""; return render(); }
    const clean = value => Object.fromEntries(Object.entries(value).filter(([, v]) => v));
    const [item] = chosen(), { align = item.align, depth = item.depth, thickness: size, ...rest } = patch;
    const next = blocks.map(b => b === item ? { ...b, align, depth, board: clean({ ...b.board, ...rest }) } : b);
    change(size ? resizeBlock(next, item.key, item.board.dir === "h" ? "y" : "x", size) : next);
  }

  /** Глубина и выравнивание меняются сразу у всех выбранных корпусов. */
  function depthFields(items) {
    const cabinets = items.filter(b => !b.empty);
    if (!cabinets.length) return "";
    const depths = new Set(cabinets.map(b => b.depth)), aligns = new Set(cabinets.map(b => b.align)), total = Math.max(...blocks.filter(b => !b.empty).map(b => b.depth));
    const align = (value, label) => `<button type="button" data-cb-align="${value}" aria-pressed="${aligns.size === 1 && aligns.has(value)}">${label}</button>`;
    const setback = round1(total - cabinets[0].depth);
    const hint = cabinets.every(b => b.depth === total) ? `Это самая большая глубина в изделии, ${mm(total)} мм. Выравнивание видно у более мелких корпусов.`
      : depths.size === 1 && aligns.size === 1 ? aligns.has("back") ? `Задние стенки в одной плоскости, лицо утоплено на ${mm(setback)} мм.` : `Лица в одной плоскости, до задней плоскости ${mm(setback)} мм.` : "";
    return `<div class="cb-depth"><label class="vc-field"><span>Глубина, мм</span><input type="number" inputmode="decimal" min="0.1" step="0.1" value="${depths.size === 1 ? cabinets[0].depth : ""}" placeholder="разная" data-cb-field="depth"></label>
      <div class="vc-field"><span id="cb-align">Выровнять</span><div class="vc-toggle" role="group" aria-labelledby="cb-align">${align("front", "По лицу")}${align("back", "По задней")}</div></div></div>
      ${hint ? `<p class="vc-hint">${hint}</p>` : ""}`;
  }
  const editCabinets = patch => change(blocks.map(b => selected.has(b.key) && !b.empty ? { ...b, ...patch } : b));

  /** Обновляет схему и подсказки, не трогая поле, в котором печатают. */
  function refresh() {
    const pending = splitResult() ?? boardResult(), shown = pending?.result?.blocks ?? blocks, errors = pending ? pending.errors : validateBlocks(blocks, thickness);
    const preview = previewGroup(group, shown);
    q("[data-cb-size]").textContent = `${group.name} · ${mm(layoutWidth(shown))} × ${mm(layoutHeight(shown))} × ${mm(combinaDepth(preview))} мм${round1(preview.width) < combinaOuterDimensions(preview).width ? ` · со щитом ${mm(combinaOuterDimensions(preview).width)} мм` : ""}`;
    const selection = new Set(pending?.result?.keys ?? selected);
    q("[data-cb-preview]").innerHTML = view === "3d" && renderIsometric ? renderIsometric(preview, selection) : renderCombinaSvg(preview, { thickness, selection });
    dialog.querySelectorAll("[data-cb-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.cbView === view)));
    pending?.sizes?.forEach((size, i) => {
      const input = q(`[data-cb-part="${i}"]`), auto = split.fixed[i] == null;
      q(`[data-cb-auto="${i}"]`).textContent = auto ? " · авто" : "";
      if (input !== documentRef.activeElement) input.value = size > 0 ? size : "";
    });
    const text = message || errors.join(" "), error = q("[data-cb-error]");
    error.textContent = text; error.hidden = !text;
    const apply = q('[data-cb="split-apply"], [data-cb="board-apply"]');
    if (apply) apply.disabled = errors.length > 0;
    q('[data-cb="undo"]').disabled = !undo.length;
    q('[type="submit"]').disabled = !!split || !!board || errors.length > 0 || !undo.length;
  }
  function render() { q("[data-cb-panel]").innerHTML = panel(); refresh(); }

  const toggle = key => {
    if (split || board) return;
    selected.has(key) ? selected.delete(key) : selected.add(key);
    selected = new Set(selected); message = "";
    render();
    q(`[data-block="${globalThis.CSS?.escape ? CSS.escape(key) : key}"]`)?.focus?.({ preventScroll: true });
  };
  const actions = {
    close: () => dialog.close(),
    undo() { const last = undo.pop(); if (last) { ({ blocks, selected } = last); split = null; board = null; message = ""; render(); } },
    clear() { selected = new Set(); message = ""; render(); },
    merge() { const result = mergeBlocks(blocks, selected); if (result) change(result.blocks, [result.key]); },
    split() {
      const rect = selectionRect(blocks, selected);
      if (blocks.length >= COMBINA_BLOCKS_MAX) { message = `Не больше ${COMBINA_BLOCKS_MAX} блоков.`; return refresh(); }
      const several = selected.size > 1 && chosen().every(b => Math.abs(b.w - rect.w) < 0.05);
      split = { axis: several ? "y" : "x", count: 2, fixed: [] }; message = ""; render();
    },
    board() {
      const rect = selectionRect(blocks, selected);
      board = { side: isFloorBlock(rect) ? "top" : "bottom", thickness: frontThickness, depth: totalDepth(), material: "front", align: "front", flush: !!group.fronts,
        // Щиты в изделии обычно из одного материала, поэтому цвет берётся у предыдущего.
        color: blocks.filter(b => b.board).at(-1)?.board.color ?? "" };
      message = ""; render();
    },
    "board-cancel"() { board = null; message = ""; render(); },
    "board-cover"() { editBoard({ over_left_mm: sideTrim.left.width, over_right_mm: sideTrim.right.width }); },
    "board-apply"() { const { result } = boardResult(); if (result) change(result.blocks, result.keys); },
    "board-remove"() { const next = removeBoard(blocks, chosen()[0].key); if (next) change(next, []); else { message = "Щит не убрать: рядом с ним нет ровного края. Объедините его с соседними блоками."; refresh(); } },
    "split-cancel"() { split = null; render(); },
    "split-apply"() { const { result } = splitResult(); if (result) change(result.blocks, result.keys); }
  };
  dialog.addEventListener("click", event => {
    const block = event.target.closest("[data-block]");
    if (block) return toggle(block.dataset.block);
    const solid = event.target.closest("[data-combina-module]");
    if (solid) return toggle(solid.dataset.combinaModule);
    const target = event.target.closest("button");
    if (!target || target.disabled) return;
    if (target.dataset.cbView) { view = target.dataset.cbView; refresh(); }
    else if (target.dataset.cbSide) editBoard({ side: target.dataset.cbSide });
    else if (target.dataset.cbMaterial) {
      // Своя толщина остаётся, обычная меняется вместе с материалом.
      const { cbMaterial: material } = target.dataset, item = chosen()[0], now = board ?? { material: item.board.material, thickness: item.board.dir === "h" ? item.h : item.w };
      const usual = Math.abs(now.thickness - usualThickness(now.material)) < 0.05;
      editBoard({ material, ...(usual ? { thickness: usualThickness(material) } : {}) });
    }
    else if (target.dataset.cbColor !== undefined) editBoard({ color: target.dataset.cbColor });
    else if (target.dataset.cbThickness === "own") {
      const input = q('[data-cb-field="board-thickness"]') ?? q(`[data-cb-field="${chosen()[0].board.dir === "h" ? "slot-height" : "width"}"]`);
      input.focus(); input.select();
    }
    else if (target.dataset.cbThickness) editBoard({ thickness: Number(target.dataset.cbThickness) });
    else if (target.dataset.cbAlign && (board || chosen()[0]?.board)) editBoard({ align: target.dataset.cbAlign });
    else if (target.dataset.cbAlign) editCabinets({ align: target.dataset.cbAlign });
    else if (target.dataset.cbAxis) { split = { ...split, axis: target.dataset.cbAxis, fixed: [] }; render(); }
    else if (target.dataset.cbCount) { split = { ...split, count: Number(target.dataset.cbCount), fixed: [] }; render(); }
    else actions[target.dataset.cb]?.();
  });
  dialog.addEventListener("keydown", event => {
    const block = event.target.closest("[data-block], [data-combina-module]");
    if (block && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); toggle(block.dataset.block ?? block.dataset.combinaModule); }
  });
  dialog.addEventListener("input", event => {
    const part = event.target.dataset.cbPart;
    if (part === undefined) return;
    const value = event.target.valueAsNumber;
    split.fixed[part] = Number.isFinite(value) ? round1(value) : null;
    refresh();
  });
  dialog.addEventListener("change", event => {
    const key = event.target.dataset.cbField, [one] = chosen();
    if (event.target.hasAttribute("data-cb-empty")) return change(blocks.map(b => b === one ? { ...b, empty: event.target.checked } : b));
    if (event.target.hasAttribute("data-cb-own-color")) return editBoard({ color: event.target.value });
    if (event.target.hasAttribute("data-cb-flush")) return editBoard({ flush: event.target.checked });
    if (!key) return;
    const value = round1(event.target.valueAsNumber);
    if (key.startsWith("over_")) {
      if (!(value >= 0 && value <= BOARD_OVER_MAX_MM)) { message = `Выступ щита от 0 до ${BOARD_OVER_MAX_MM} мм.`; return render(); }
      return editBoard({ [key]: value });
    }
    if (!(value > 0 && value <= 100000)) { message = "Введите размер больше нуля."; return render(); }
    if (key === "board-thickness") return editBoard({ thickness: value });
    if (key === "board-depth" || (key === "depth" && one?.board)) return editBoard({ depth: value });
    if (key === "slot-height") return change(resizeBlock(blocks, one.key, "y", value));
    if (key === "depth") return editCabinets({ depth: value });
    change(key === "width" ? resizeBlock(blocks, one.key, "x", value) : key === "height" ? resizeBlock(blocks, one.key, "y", blockSlotHeight(one, value))
      : key === "total-width" ? resizeLayoutWidth(blocks, value) : resizeLayoutHeight(blocks, value));
  });
  dialog.addEventListener("close", () => { dialog.remove(); if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); });
  dialog.querySelector("form").addEventListener("submit", event => {
    event.preventDefault();
    if (split || board || !undo.length || validateBlocks(blocks, thickness).length) return;
    const saved = onSave(blocks);
    if (saved === true) dialog.close();
    else if (typeof saved === "string") { message = saved; refresh(); }
  });
  documentRef.body.append(dialog);
  render();
  dialog.showModal();
  return dialog;
}
