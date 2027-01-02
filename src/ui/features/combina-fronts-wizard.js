import { FRONT_LEAVES_MAX, FRONT_THICKNESSES_MM, HINGES_MAX } from "../../domain/combina-front-settings.js";
import { combinaClearance, sanitizeCombinaTrim } from "../../domain/combina.js";
import {
  INNER_GAPS, alignedCell, autoLeaves, buildCombinaFronts, combinaFrontNotes, combinaHinges, combinaFrontParts, draftCombinaFronts, drawerRows, expandShared, innerSets, largestOpening, summarizeFrontParts
} from "../../domain/combina-fronts.js";
import { hingeMeasure } from "../../domain/hinges.js";
import { drawerSetOpenings, needsAxisOffset, setFrontHeight } from "../../domain/drawer-sets.js";
import { moduleSupportsDrawers } from "../../domain/project.js";
import { renderCombinaFrontsSvg } from "../../renderers/combina-fronts-svg.js";
import { moduleGeometry } from "../../renderers/module-isometric.js";
import { round1 } from "../../utils.js";
import { escapeHtml } from "../html.js";
import { plural } from "./fronts-panel.js";
import { applyTrimField, renderTrimFields } from "./trim-fields.js";

const KINDS = [[null, "Без фасада"], ["doors", "Двери"], ["drawers", "Ящики"], ["mixed", "Дверь и ящики"], ["joined", "Дверь сверху"]];
const DRAWERS_MAX = 5;
const mm = value => String(round1(value)).replace(".", ",");
const issues = (items, className) => items.length ? `<ul class="${className}">${items.map(item => `<li><b>${escapeHtml(item.moduleId)}:</b> ${escapeHtml(item.text)}</li>`).join("")}</ul>` : "";
const unique = items => [...new Map(items.map(item => [`${item.moduleId}|${item.text}`, item])).values()];

export function renderFrontPartsTable({ rows, problems = [], notes = [], hinges = [] }, { pdf = false } = {}) {
  if (!rows.length && !problems.length) return "";
  const body = rows.map(row => `<tr><td>${escapeHtml(row.name)}</td><td>${mm(row.width_mm)} × ${mm(row.height_mm)}</td><td>${row.qty}</td><td>${escapeHtml(row.material)}</td><td>${escapeHtml(row.modules.join(", "))}</td></tr>`).join("");
  const table = `<table class="${pdf ? "pdf-table" : "front-parts-table"}"><thead><tr><th>Деталь</th><th>Ширина × высота, мм</th><th>Шт.</th><th>Материал</th><th>Корпус</th></tr></thead><tbody>${body}</tbody></table>`;
  const hingeList = hinges.length ? `<p class="${pdf ? "pdf-footer-note" : "combina-note"}">${hinges.map(row => `${escapeHtml(row.name)}: ${row.qty} шт.`).join("<br>")}</p>` : "";
  const list = hingeList + issues(unique(problems), "front-issues is-error") + issues(unique(notes), "front-issues");
  if (pdf) return `${table}${list}<p class="pdf-footer-note">Размеры готовых деталей, кромка не вычтена.</p>`;
  const count = rows.reduce((sum, row) => sum + row.qty, 0);
  return `<details class="front-parts"${problems.length ? " open" : ""}><summary>${rows.every(row => ["board", "trim", "module"].includes(row.scope)) && !problems.length ? rows.some(row => row.scope === "module") ? "Закрывные детали" : "Планки и щиты" : "Фасады и планки"} · ${count} шт.</summary><div class="front-parts-scroll">${table}</div>${list}<p class="combina-note">Размеры готовых деталей, кромка не вычтена.</p></details>`;
}

export function openCombinaFrontsWizard({ documentRef = document, group, project, settings, onApply, onEditBreakdown, moduleId = "", kind = "", trimByDefault = true } = {}) {
  documentRef.querySelector(".combina-fronts-dialog")?.remove();
  const draft = draftCombinaFronts(group), opening = group.dimensionMode === "opening";
  if (!trimByDefault && !group.trim) draft.trim = null;
  const cells = group.columns.flatMap((column, columnIndex) => [...column.cells].reverse().filter(cell => !cell.module.empty)
    .map(cell => ({ ...cell, columnIndex, level: column.cells.length - column.cells.indexOf(cell) })));
  const askOffset = needsAxisOffset(project, settings), offsets = { next: null, last: null };
  const savedOffset = group.modules.flatMap(module => [module.facadeScheme, ...Object.values(module.openingFacadeSchemes || {})]).map(scheme => scheme?.rows?.filter(row => row.offset > 0)).find(rows => rows?.length);
  if (savedOffset) Object.assign(offsets, { next: savedOffset[0].offset, last: savedOffset.at(-1).offset });
  const idPrefix = Date.now().toString(36), previousFocus = documentRef.activeElement;
  let selected = (cells.find(cell => cell.module.id === moduleId) ?? cells[0])?.module.id, result = null, shownHinges = null, picking = null;
  // Выбор общей двери учитывает и пустые места, и щиты между корпусами.
  const allCells = group.columns.flatMap(column => column.cells);
  // Свой материал не теряется, пока переключают варианты.
  const thicknessField = (scope, value) => {
    const own = !FRONT_THICKNESSES_MM.includes(value);
    return `<label class="vc-field"><span>Толщина, мм</span><select data-cf-thickness="${scope}">${FRONT_THICKNESSES_MM.map(t => `<option value="${t}"${t === value ? " selected" : ""}>${t}</option>`).join("")}<option value="own"${own ? " selected" : ""}>Другая</option></select></label>
      ${own ? `<label class="vc-field"><span>Своя толщина, мм</span><input type="number" min="1" max="60" step="0.1" value="${escapeHtml(value)}" data-cf-own-thickness="${scope}"></label>` : ""}`;
  };
  const press = (attr, value, label, active, disabled = false) => `<button type="button" ${attr}="${value}" aria-pressed="${active}"${disabled ? " disabled" : ""}>${label}</button>`;

  const dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog drawer-set-dialog combina-fronts-dialog";
  dialog.setAttribute("aria-labelledby", "combina-fronts-title");
  dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="combina-fronts-title">Двери и фасады</h2><p>${escapeHtml(group.name)} · ${mm(group.width)} × ${mm(group.height)} мм</p></div>
      <button class="vc-close" type="button" data-cf-close aria-label="Закрыть">×</button></header>
    <div class="drawer-set-body">
      <div class="drawer-set-controls">
        <div data-cf-cell></div>
        <details class="vc-advanced"><summary>Закрывные детали</summary><div data-cf-trim></div></details>
        <details class="vc-advanced"><summary>Материал и толщина · <span data-cf-material-title></span></summary><div data-cf-material></div></details>
        <details class="vc-advanced"><summary>Зазоры · <span data-cf-gap-title></span></summary><div class="ds-offsets">
          ${[["gap_mm", "Между фасадами"], ["side_mm", "От боковых планок"], ["top_mm", "От верхней планки"], ["bottom_mm", "Снизу"]].map(([key, label]) => `<label class="vc-field"><span>${label}</span><input type="number" min="0" max="50" step="0.1" value="${draft.settings[key]}" data-cf-gap="${key}"></label>`).join("")}
          <p class="vc-hint">Где планки нет, фасад идёт вровень с корпусом.</p></div></details>
      </div>
      <div class="drawer-set-preview" data-cf-preview></div>
      <div class="drawer-set-result" role="status"><div class="vc-errors" data-cf-error hidden></div><div data-cf-note></div></div>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-cf-close>Отмена</button><button type="submit" class="button button-primary" data-vc-submit>Сохранить фасады</button></footer>
  </form>`;
  const q = selector => dialog.querySelector(selector);
  const current = () => cells.find(cell => cell.module.id === selected);

  // ---- общая дверь на несколько корпусов: одна метка share у всех, кого она закрывает
  const peers = item => item.share ? cells.filter(cell => draft.cells[cell.module.id].share === item.share).map(cell => cell.module.id) : [];
  const shareSpan = ids => expandShared(allCells, new Set(ids));
  const doorWidth = (cell, item) => { const ids = peers(item); return ids.length > 1 ? shareSpan(ids).box.width : cell.width; };
  /** Створки и петли были подобраны под общую ширину, отдельным дверям они не подходят. */
  const dissolve = item => peers(item).forEach(id => { for (const key of ["share", "doors", "hinges"]) delete draft.cells[id][key]; });
  /** Створки и петли у общей двери одни, поэтому правка одного корпуса касается всех. */
  function syncShare(item) {
    for (const id of peers(item)) for (const key of ["doors", "hinge", "hinges"]) {
      if (item[key] === undefined) delete draft.cells[id][key]; else draft.cells[id][key] = structuredClone(item[key]);
    }
  }
  /** Дверь, которую продолжали вниз: её нижние корпуса. */
  function joinedBelow(cell) {
    const ids = [];
    for (let next = alignedCell(cells, cell, 1); next && draft.cells[next.module.id].kind === "joined"; next = alignedCell(cells, next, 1)) ids.push(next.module.id);
    return ids;
  }
  function startPicking() {
    const ids = peers(draft.cells[selected]);
    picking = { origin: selected, before: structuredClone(draft.cells), ...shareSpan(ids.length ? ids : [selected, ...joinedBelow(current())]) };
    applyPicking();
  }
  function applyPicking() {
    draft.cells = structuredClone(picking.before);
    const item = draft.cells[picking.origin], key = `${idPrefix}-${cells.findIndex(cell => cell.module.id === picking.origin)}`;
    const { doors, hinges, share } = item;
    dissolve(item);
    if (share && picking.ids.size > 1) Object.assign(item, { ...(doors ? { doors } : {}), ...(hinges ? { hinges } : {}) });
    if (picking.ids.size > 1) {
      // Двери, у которых забрали часть корпусов, распадаются на обычные.
      for (const id of picking.ids) { dissolve(draft.cells[id]); if (id !== picking.origin) joinedBelow(cells.find(cell => cell.module.id === id)).forEach(low => { if (!picking.ids.has(low)) draft.cells[low].kind = "doors"; }); }
      joinedBelow(cells.find(cell => cell.module.id === picking.origin)).forEach(low => { if (!picking.ids.has(low)) draft.cells[low].kind = "doors"; });
      for (const id of picking.ids) { setKind(draft.cells[id], "doors"); draft.cells[id].share = key; }
      syncShare(item);
    }
    refresh();
  }
  /** Нажатие добавляет корпус вместе с теми, без которых не выйдет прямоугольник. Повторное начинает выбор сначала. */
  function pick(id) {
    Object.assign(picking, shareSpan(picking.ids.has(id) ? [picking.origin] : [...picking.ids, id]));
    applyPicking();
  }
  function stopPicking(keep) {
    if (!keep) draft.cells = picking.before;
    picking = null;
    refresh();
  }
  function renderPicking() {
    const count = picking.ids.size, { width, height } = picking.box;
    q("[data-cf-cell]").innerHTML = `<div class="cf-cell cf-picking"><div><strong>Общая дверь</strong>
      <p class="vc-hint">Нажимайте на картинке корпуса, которые она закроет. Если для ровного прямоугольника нужен ещё один корпус, он добавится сам.</p></div>
      <p role="status">${count > 1 ? `Выбрано: ${plural(count, "корпус", "корпуса", "корпусов")}, ${mm(width)} × ${mm(height)} мм` : "Выбран один корпус. Нажмите на соседний."}</p>
      ${picking.complete ? "" : '<p class="facade-error">Эти корпуса не складываются в прямоугольник.</p>'}
      <div class="cf-share-actions"><button type="button" class="button button-primary" data-cf-pick-done${count > 1 && picking.complete ? "" : " disabled"}>Готово</button>${count > 1 ? '<button type="button" class="button button-light" data-cf-pick-reset>Выбрать заново</button>' : ""}<button type="button" class="button button-light" data-cf-pick-cancel>Отмена</button></div></div>`;
  }
  function renderShare(item) {
    if (item.kind !== "doors" || cells.length < 2) return "";
    const ids = peers(item);
    return ids.length > 1 ? `<div class="cf-share"><strong>Общая дверь на ${plural(ids.length, "корпус", "корпуса", "корпусов")}</strong><small>${ids.map(escapeHtml).join(", ")}</small>
        <div class="cf-share-actions"><button type="button" class="button button-light" data-cf-pick>Изменить состав</button><button type="button" class="button button-light" data-cf-unshare>Разделить</button></div></div>`
      : '<button type="button" class="button button-light" data-cf-pick>Общая дверь на несколько корпусов</button>';
  }
  function renderCell() {
    if (picking) { renderPicking(); return; }
    const cell = current(), { module } = cell, item = draft.cells[selected], index = cells.indexOf(cell);
    const drawersOk = moduleSupportsDrawers(module), drawers = item.kind === "drawers" || item.kind === "mixed";
    const count = drawers ? item.rows.filter(row => row.guide).length : 0;
    const leaves = item.doors ?? autoLeaves(doorWidth(cell, item));
    const above = alignedCell(cells, cell, -1);
    const existing = innerSets(module).reduce((sum, set) => sum + set.count, 0), innerCount = item.inner?.count ?? existing;
    const openings = drawerSetOpenings(module, project), scope = item.inner?.openingIndex ?? innerSets(module)[0]?.openingIndex ?? largestOpening(module, project);
    q("[data-cf-cell]").innerHTML = `<div class="cf-cell">
      <div class="cf-cell-head"><button type="button" class="button button-light" data-cf-step="-1" aria-label="Предыдущий корпус"${index ? "" : " disabled"}>‹</button>
        <div><strong>${group.free ? `Блок ${index + 1} из ${cells.length}` : `Колонка ${cell.columnIndex + 1} · корпус ${cell.level}`}</strong><small>${escapeHtml(selected)} · ${mm(cell.width)} × ${mm(module.height_mm)} мм</small></div>
        <button type="button" class="button button-light" data-cf-step="1" aria-label="Следующий корпус"${index < cells.length - 1 ? "" : " disabled"}>›</button></div>
      <div class="vc-field"><span id="cf-kind">Чем закрыть снаружи</span><div class="ds-counts cf-kinds" role="group" aria-labelledby="cf-kind">${KINDS.filter(([kind]) => kind !== "joined" || item.kind === "joined" || (above && !draft.cells[above.module.id].share))
        .map(([kind, label]) => press("data-cf-kind", kind ?? "", label, item.kind === kind, !drawersOk && (kind === "drawers" || kind === "mixed"))).join("")}</div></div>
      ${item.kind === "joined" ? '<p class="vc-hint">Этот корпус закроет дверь корпуса, который стоит выше.</p>' : ""}
      ${renderShare(item)}
      ${item.kind === "doors" || item.kind === "mixed" ? `<div class="vc-field"><span id="cf-leaves">Створок${item.doors ? "" : " · по ширине"}</span><div class="ds-counts cf-four" role="group" aria-labelledby="cf-leaves">${Array.from({ length: FRONT_LEAVES_MAX }, (_, i) => press("data-cf-leaves", i + 1, i + 1, leaves === i + 1)).join("")}</div></div>` : ""}
      ${(item.kind === "doors" || item.kind === "mixed") && leaves === 1 ? `<div class="vc-field"><span id="cf-hinge">Петли</span><div class="vc-toggle" role="group" aria-labelledby="cf-hinge">${press("data-cf-hinge", "left", "Слева", item.hinge !== "right")}${press("data-cf-hinge", "right", "Справа", item.hinge === "right")}</div></div>` : ""}
      ${item.kind === "doors" || item.kind === "mixed" ? `<div class="vc-field"><span id="cf-hinges">Петель Blum на дверь<small data-cf-hinge-mode></small></span><div class="ds-counts cf-six" role="group" aria-labelledby="cf-hinges">${press("data-cf-hinges", "auto", "Авто", !item.hinges)}${Array.from({ length: HINGES_MAX - 1 }, (_, i) => press("data-cf-hinges", i + 2, i + 2, (item.hinges?.count ?? item.hinges?.marks_mm?.length) === i + 2)).join("")}</div></div>
        <div class="ds-heights" data-cf-hinge-marks></div>` : ""}
      ${drawers ? `<div class="vc-field"><span id="cf-drawers">Сколько ящиков</span><div class="ds-counts" role="group" aria-labelledby="cf-drawers">${Array.from({ length: DRAWERS_MAX }, (_, i) => press("data-cf-drawers", i + 1, i + 1, count === i + 1)).join("")}</div></div>
        <div class="ds-heights">${item.rows.map((row, i) => `<label class="vc-field"><span>${row.guide ? `Фасад ящика ${item.rows.slice(0, i + 1).filter(r => r.guide).length}` : i ? "Глухой фасад" : "Дверь"}<small data-cf-auto="${i}"></small></span><input type="number" min="0.1" step="0.1" data-cf-height="${i}"></label>`).join("")}</div>` : ""}
      ${!drawers && drawersOk ? `<div class="vc-field"><span id="cf-inner">Внутренние ящики за дверью</span><div class="ds-counts cf-six" role="group" aria-labelledby="cf-inner">${Array.from({ length: DRAWERS_MAX + 1 }, (_, i) => press("data-cf-inner", i, i || "Нет", innerCount === i)).join("")}</div></div>
        ${innerCount && openings.length > 1 ? `<label class="vc-field"><span>В каком проёме</span><select data-cf-opening>${openings.map(o => `<option value="${o.index}"${o.index === scope ? " selected" : ""}>Проём ${o.index + 1} сверху · ${mm(o.clearance)} мм</option>`).join("")}</select></label>` : ""}
        ${item.inner?.count ? `<div class="ds-gaps">${[["top", "Над верхним"], ["gap", "Между"], ["bottom", "Под нижним"]].map(([key, label]) => `<label class="vc-field"><span>${label}</span><input type="number" min="0" step="0.1" value="${item.inner.gaps[key]}" data-cf-inner-gap="${key}"></label>`).join("")}</div>` : ""}` : ""}
      ${askOffset && (drawers || item.inner?.count) ? `<div class="ds-offsets"><label class="vc-field"><span>Ось от низа фасада, мм</span><input type="number" min="0.1" step="0.1" value="${offsets.next ?? ""}" data-cf-offset="next"></label><label class="vc-field"><span>У нижнего фасада, мм</span><input type="number" min="0.1" step="0.1" value="${offsets.last ?? ""}" data-cf-offset="last"></label><p class="vc-hint">Для этой системы возьмите отступы из чертежа направляющей.</p></div>` : ""}
    </div>`;
  }
  function renderTrim() {
    q("[data-cf-trim]").innerHTML = opening
      ? `<p class="vc-hint">Размер изделия задан по проёму. Если поменять планки, изменится ширина корпусов, поэтому бока и верх настраиваются в «Разбивке».</p><button type="button" class="button button-light" data-cf-breakdown>Открыть «Разбивку»</button>`
      : `<label class="vc-check"><input type="checkbox" data-cf-trim-on ${draft.trim ? "checked" : ""}> Закрывные детали</label>${draft.trim ? renderTrimFields(draft.trim, draft.settings.outer.thickness_mm, { clearance: combinaClearance(group) }) : ""}`;
  }
  function renderMaterial() {
    const { outer, inner } = draft.settings;
    const cut = (scope, checked) => `<label class="vc-check"><input type="checkbox" data-cf-cut="${scope}" ${checked ? "checked" : ""}> Добавить в раскрой и нестинг</label>`;
    q("[data-cf-material]").innerHTML = `<fieldset class="trim-side"><legend>Внешние фасады и планки</legend>
        <label class="vc-field"><span>Материал</span><input type="text" maxlength="60" value="${escapeHtml(outer.name)}" data-cf-name="outer"></label>${thicknessField("outer", outer.thickness_mm)}
        <label class="vc-field"><span>Центр чашки петли от края, мм</span><input type="number" min="19" max="30" step="0.5" value="${draft.settings.cup_mm}" data-cf-cup></label>${cut("outer", outer.cut)}</fieldset>
      <fieldset class="trim-side"><legend>Внутренние фасады ящиков</legend>
        <label class="vc-field"><span>Материал</span><select data-cf-inner-mode>${[["body", `Как корпус · ЛДСП ${mm(project.materialThickness_mm)} мм`], ["outer", "Как внешние фасады"], ["own", "Отдельный"]].map(([mode, label]) => `<option value="${mode}"${mode === inner.mode ? " selected" : ""}>${label}</option>`).join("")}</select></label>
        ${inner.mode === "own" ? `<label class="vc-field"><span>Название</span><input type="text" maxlength="60" value="${escapeHtml(inner.name)}" data-cf-name="inner"></label>${thicknessField("inner", inner.thickness_mm)}${cut("inner", inner.cut)}`
          : inner.mode === "body" ? '<p class="vc-hint">Попадут в раскрой вместе с корпусом.</p>' : ""}</fieldset>`;
  }
  function update() {
    const { settings: rules } = draft;
    q("[data-cf-material-title]").textContent = `${mm(rules.outer.thickness_mm)} мм`;
    q("[data-cf-gap-title]").textContent = `${mm(rules.gap_mm)} мм`;
    const wantsOffsets = askOffset && Object.values(draft.cells).some(cell => cell.kind === "drawers" || cell.kind === "mixed" || cell.inner?.count);
    result = buildCombinaFronts(project, group.id, draft, settings, { idPrefix,
      offsets: wantsOffsets && offsets.next > 0 ? { next: offsets.next, last: offsets.last ?? offsets.next, edited: offsets.edited } : null });
    const errors = wantsOffsets && !(offsets.next > 0) ? [{ moduleId: selected, text: "укажите отступ оси из чертежа направляющей." }] : unique(result.errors);
    result.blocked = errors.length > 0;
    q("[data-cf-preview]").innerHTML = renderCombinaFrontsSvg(result.group, { thickness: project.materialThickness_mm, project, interactive: true, selectedId: selected, selectedIds: picking?.ids ?? null,
      problemIds: new Set(errors.map(error => error.moduleId)), geometry: module => moduleGeometry(module, project, settings) });
    const rows = result.plan.schemes.get(selected)?.rows;
    dialog.querySelectorAll("[data-cf-height]").forEach(input => {
      const row = rows?.[Number(input.dataset.cfHeight)];
      if (row && input !== documentRef.activeElement) input.value = row.height;
      if (row) q(`[data-cf-auto="${input.dataset.cfHeight}"]`).textContent = row.locked ? "" : " · авто";
    });
    const hinges = combinaHinges(result.group, project, result.plan);
    renderHinges(hinges);
    q("[data-cf-error]").hidden = !errors.length;
    q("[data-cf-error]").innerHTML = issues(errors, "front-issues");
    const parts = summarizeFrontParts(combinaFrontParts(result.group, project, settings));
    q("[data-cf-note]").innerHTML = issues(unique([...replacements(), ...combinaFrontNotes(result.group, project)]), "front-issues") + renderFrontPartsTable({ rows: parts, hinges: hinges.rows });
    q("[data-vc-submit]").disabled = result.blocked || Boolean(picking);
  }
  /** Места петель первой створки. Поле, в котором печатают, не перерисовывается. */
  function renderHinges({ hinges }) {
    const host = q("[data-cf-hinge-marks]");
    if (!host) return;
    const leaves = [...hinges].filter(([front]) => front.shared ? front.shared.includes(selected) : front.moduleId === selected), [first] = leaves;
    q("[data-cf-hinge-mode]").textContent = !first ? "" : first[1].manual ? " · вручную" : draft.cells[selected].hinges ? "" : ` · ${first[1].marks.length} шт.`;
    if (!first) { host.innerHTML = ""; return; }
    const [front, hinge] = first, differs = leaves.some(([, other]) => other.signed.join() !== hinge.signed.join());
    // Пока печатают, номера полей не меняются, даже если петли поменялись местами.
    if (host.contains(documentRef.activeElement)) return;
    shownHinges = { signed: hinge.signed, height: front.h };
    host.innerHTML = `${hinge.marks.map((mark, index) => { const { from, offset } = hingeMeasure(mark, front.h);
      return `<label class="vc-field"><span>Петля ${index + 1}<small> · от ${from === "top" ? "верха" : "низа"}, мм</small></span><input type="number" min="1" step="10" value="${offset}" data-cf-hinge-mark="${index}" data-from="${from}"${hinge.bad[index] ? ' aria-invalid="true"' : ""}></label>`; }).join("")}
      ${differs ? '<p class="vc-hint">У створок разные полки, поэтому петли стоят по-разному. Показана первая створка, ручной размер применится ко всем.</p>' : ""}`;
  }
  function setKind(item, next) {
    if (next === item.kind) return;
    if (item.share) dissolve(item);
    item.kind = next;
    if (next === "drawers" || next === "mixed") { item.rows = drawerRows(next, item.rows?.filter(row => row.guide).length || (next === "mixed" ? 2 : 3)); item.inner = null; }
  }
  /** Что исчезнет из корпусов при сохранении: ящики считаются по корпусам, а не по схемам. */
  function replacements() {
    return cells.flatMap(({ module }) => {
      const before = module.drawers || [], after = new Set((result.modules.find(item => item.id === module.id)?.drawers || []).map(drawer => drawer.id));
      const lost = before.filter(drawer => !after.has(drawer.id)).length;
      return lost ? [{ moduleId: module.id, text: `прежние ящики будут заменены или удалены: ${lost}.` }] : [];
    });
  }
  /** Планки делают из фасадного материала, поэтому их толщина идёт за ним, пока её не задали отдельно. */
  function setThickness(scope, value) {
    const before = draft.settings[scope].thickness_mm;
    draft.settings[scope].thickness_mm = value;
    if (scope !== "outer" || opening || !draft.trim) return;
    for (const side of ["left", "right", "top", "bottom"]) if (draft.trim[side]?.thickness_mm === before) draft.trim[side].thickness_mm = value;
    renderTrim();
  }
  const refresh = () => { renderCell(); update(); };
  const select = id => { selected = id; refresh(); };
  const close = () => { if (dialog.open) dialog.close(); else dialog.remove(); };

  dialog.addEventListener("click", event => {
    if (event.target === dialog) { close(); return; }
    const target = event.target.closest("button,[data-front-cell]");
    if (!target) return;
    const data = target.dataset, item = draft.cells[selected];
    if (target.hasAttribute("data-cf-close")) close();
    else if (target.hasAttribute("data-cf-breakdown")) { close(); onEditBreakdown?.(); }
    else if (data.frontCell) { if (picking) pick(data.frontCell); else select(data.frontCell); }
    else if (target.hasAttribute("data-cf-pick")) { startPicking(); q("[data-cf-preview]").scrollIntoView?.({ block: "nearest" }); }
    else if (target.hasAttribute("data-cf-pick-done")) stopPicking(true);
    else if (target.hasAttribute("data-cf-pick-cancel")) stopPicking(false);
    else if (target.hasAttribute("data-cf-pick-reset")) pick(picking.origin);
    else if (target.hasAttribute("data-cf-unshare")) { dissolve(item); refresh(); }
    else if (data.cfStep) select(cells[cells.indexOf(current()) + Number(data.cfStep)].module.id);
    else if (data.cfKind !== undefined) {
      setKind(item, data.cfKind || null);
      refresh();
    }
    else if (data.cfLeaves) { item.doors = Number(data.cfLeaves); syncShare(item); refresh(); }
    else if (data.cfHinge) { item.hinge = data.cfHinge; syncShare(item); refresh(); }
    else if (data.cfHinges) { if (data.cfHinges === "auto") delete item.hinges; else item.hinges = { count: Number(data.cfHinges) }; syncShare(item); refresh(); }
    else if (data.cfDrawers) { item.rows = drawerRows(item.kind, Number(data.cfDrawers)); refresh(); }
    else if (data.cfInner !== undefined) { item.inner = { count: Number(data.cfInner), gaps: item.inner?.gaps ?? { ...INNER_GAPS }, openingIndex: item.inner?.openingIndex ?? null }; refresh(); }
  });
  dialog.addEventListener("keydown", event => {
    const cell = event.target.closest?.("[data-front-cell]");
    if (cell && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); if (picking) pick(cell.dataset.frontCell); else select(cell.dataset.frontCell); }
  });
  const onField = event => {
    const el = event.target, data = el.dataset, value = el.valueAsNumber, item = draft.cells[selected], rules = draft.settings;
    const typing = event.type === "input" && (el.type === "number" || el.type === "text");
    const choosing = event.type === "change" && !(el.type === "number" || el.type === "text");
    if (!typing && !choosing) return;
    if (el.hasAttribute("data-cf-trim-on")) { draft.trim = el.checked ? sanitizeCombinaTrim({ enabled: true, left: { type: "ear" }, right: { type: "ear" }, top: false, mode: group.differentHeights ? "stepped" : "straight" }) : null; renderTrim(); }
    else if (el.closest("[data-cf-trim]")) {
      const again = draft.trim && applyTrimField(draft.trim, el, rules.outer.thickness_mm);
      if (again) renderTrim();
    }
    else if (data.cfHeight !== undefined) {
      if (!(value > 0)) return;
      // Остальные ряды берут посчитанные высоты, чтобы было что распределять.
      (result.plan.schemes.get(selected)?.rows || []).forEach((row, i) => { if (item.rows[i]) item.rows[i].height = row.height; });
      setFrontHeight(item, Number(data.cfHeight), value);
    }
    else if (data.cfHingeMark !== undefined) {
      if (!(value > 0 && value < shownHinges.height)) return;
      const marks = [...shownHinges.signed];
      marks[Number(data.cfHingeMark)] = data.from === "top" ? round1(value) : -round1(value);
      shownHinges.signed = marks;
      item.hinges = { marks_mm: marks };
      syncShare(item);
      dialog.querySelectorAll("[data-cf-hinges]").forEach(button => button.setAttribute("aria-pressed", String(Number(button.dataset.cfHinges) === marks.length)));
    }
    else if (data.cfOffset) { offsets[data.cfOffset] = value > 0 ? value : null; offsets.edited = true; }
    else if (data.cfOpening !== undefined) { item.inner = { count: item.inner?.count ?? innerSets(current().module).reduce((sum, set) => sum + set.count, 0), gaps: item.inner?.gaps ?? { ...INNER_GAPS }, openingIndex: Number(el.value) }; renderCell(); }
    else if (data.cfInnerGap) { if (!(value >= 0)) return; item.inner.gaps[data.cfInnerGap] = value; }
    else if (data.cfGap) { if (!(value >= 0 && value <= 50)) return; rules[data.cfGap] = round1(value); }
    else if (data.cfCup !== undefined) { if (!(value >= 19 && value <= 30)) return; rules.cup_mm = round1(value); }
    else if (data.cfName) rules[data.cfName].name = el.value;
    else if (data.cfThickness) { setThickness(data.cfThickness, el.value === "own" ? 20 : Number(el.value)); renderMaterial(); }
    else if (data.cfOwnThickness) { if (!(value > 0 && value <= 60)) return; setThickness(data.cfOwnThickness, value); }
    else if (data.cfInnerMode !== undefined) { rules.inner.mode = el.value; renderMaterial(); }
    else if (data.cfCut) rules[data.cfCut].cut = el.checked;
    else return;
    update();
  };
  dialog.addEventListener("input", onField);
  dialog.addEventListener("change", onField);
  dialog.addEventListener("focusout", event => { if (event.target.dataset?.cfHeight !== undefined || event.target.dataset?.cfHingeMark !== undefined) setTimeout(() => { if (dialog.isConnected) update(); }); });
  dialog.addEventListener("close", () => { dialog.remove(); previousFocus?.focus?.(); });
  q("form").addEventListener("submit", event => {
    event.preventDefault();
    if (!result || result.blocked || picking) return;
    onApply?.(result);
    close();
  });
  if (kind && draft.cells[selected]) setKind(draft.cells[selected], kind);
  renderTrim(); renderMaterial();
  documentRef.body.append(dialog);
  refresh();
  dialog.showModal();
  q('[data-cf-kind][aria-pressed="true"]')?.focus({ preventScroll: true });
  return dialog;
}
