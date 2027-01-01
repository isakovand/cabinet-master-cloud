import { moduleThickness } from "../../domain/cabinet-base.js";
import {
  DRAWER_SET_MAX, buildDrawerSet, defaultDrawerSetGaps, drawerSetOpenings, drawerSetReplaces, drawerSetScheme,
  drawerSideLabel, fitDrawerSetScheme, needsAxisOffset, schemeGaps, setFrontHeight, setSchemeGaps
} from "../../domain/drawer-sets.js";
import { copySectionShelves } from "../../domain/section-shelves.js";
import { defaultDrawerSection, moduleSections, partitionLayout } from "../../domain/sections.js";
import { copyFacades } from "../../domain/facades.js";
import { round1 } from "../../utils.js";
import { escapeHtml } from "../html.js";
import { drawerNoun } from "./drawer-workspace.js";

const PICTURES = [["equal", "Равные", [1, 1, 1]], ["low-top", "Верхний низкий", [1, 2, 2]], ["own", "Свои высоты", [3, 1, 2]]];
const GAP_FIELDS = [["top", "Над верхним"], ["gap", "Между"], ["bottom", "Под нижним"]];
const number = value => String(round1(value)).replace(".", ",");
const axisWord = count => ({ one: "ось", few: "оси" })[new Intl.PluralRules("ru").select(count)] || "осей";

function pictureIcon(weights) {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let y = 3;
  return `<svg viewBox="0 0 48 52" aria-hidden="true" focusable="false">${weights.map(weight => {
    const h = 46 * weight / total, top = y;
    y += h;
    return `<rect x="4" y="${top + 1}" width="40" height="${h - 2}" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M19 ${top + h / 2}h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`;
  }).join("")}</svg>`;
}

function previewSvg(module, project, plan, drawers, openings) {
  const scale = 300 / Math.max(module.height_mm, module.width_mm * 1.1), t = moduleThickness(module, project) * scale;
  const w = module.width_mm * scale, h = module.height_mm * scale;
  const middle = (plan.left + plan.width / 2) * scale;
  const partitions = partitionLayout(module, t, w - 2 * t, t, project.materialThickness_mm).partitions.map(x => `<rect x="${x}" y="${t}" width="${t}" height="${h - 2 * t}" class="ds-board"/>`).join("");
  const shelves = openings.slice(0, -1).map(opening => `<rect x="${t}" y="${opening.end * scale}" width="${w - 2 * t}" height="${t}" class="ds-board"/>`).join("");
  const fronts = plan.fronts.map((front, index) => {
    const y = front.top * scale, fh = front.height * scale, side = drawers?.[index];
    const big = fh > 34;
    return `<rect x="${plan.left * scale}" y="${y}" width="${plan.width * scale}" height="${fh}" rx="1.5" class="ds-front"/>
      ${fh > 11 ? `<text x="${middle}" y="${y + fh / 2 - (big && side ? 7 : 0)}" class="ds-size">${number(front.height)}</text>` : ""}
      ${big && side ? `<text x="${middle}" y="${y + fh / 2 + 9}" class="ds-side">борт ${escapeHtml(drawerSideLabel(side))}</text>` : ""}`;
  }).join("");
  const edges = plan.fronts.map(front => [front.top, round1(front.top + front.height)]);
  const reveals = edges.slice(1).map(([top], index) => [edges[index][1], top]).filter(([from, to]) => (to - from) * scale > 10)
    .map(([from, to]) => `<text x="${middle}" y="${(from + to) / 2 * scale}" class="ds-gap">${number(to - from)}</text>`).join("");
  return `<svg viewBox="-2 -2 ${w + 4} ${h + 4}" role="img" aria-label="Схема фасадов: ${plan.fronts.map(front => number(front.height)).join(", ")} мм"><rect width="${w}" height="${h}" class="ds-body"/>${partitions}${shelves}${fronts}${reveals}</svg>`;
}

export function openDrawerSetWizard({ documentRef = document, module, project, settings, openingIndex = null, onApply } = {}) {
  documentRef.querySelector(".drawer-set-dialog")?.remove();
  const openings = drawerSetOpenings(module, project);
  const sections = moduleSections(module, project.materialThickness_mm);
  // A draft only: the module changes when the finished set is applied.
  if (sections.length) module = { ...module, drawerSection: defaultDrawerSection(module, project.materialThickness_mm) };
  const savedScheme = scope => copyFacades(scope === null ? module.facadeScheme : module.openingFacadeSchemes?.[scope]);
  const largest = openings.reduce((best, opening) => opening.clearance > best.clearance ? opening : best, openings[0]);
  const askOffset = needsAxisOffset(project, settings);
  const state = { scope: null, count: 3, picture: "equal", inset: false, scheme: null, gaps: null, next: null, last: null };
  const previousFocus = documentRef.activeElement;
  let result = null;

  const readOffsets = () => askOffset ? { next: state.next, last: state.last ?? state.next } : null;
  function rebuild() {
    state.scheme = drawerSetScheme(module, project, { openingIndex: state.scope, count: state.count,
      picture: state.picture === "own" ? "equal" : state.picture, inset: state.inset, offsets: readOffsets(), gaps: state.gaps });
  }
  function countLimit() {
    if (askOffset && !(state.next > 0)) return DRAWER_SET_MAX;
    for (let count = DRAWER_SET_MAX; count > 0; count -= 1) {
      const scheme = drawerSetScheme(module, project, { openingIndex: state.scope, count, inset: state.inset, offsets: readOffsets(), gaps: state.gaps });
      if (buildDrawerSet(module, project, settings, { openingIndex: state.scope, scheme }).module) return count;
    }
    return 0;
  }
  function chooseScope(scope) {
    state.scope = scope;
    const saved = savedScheme(scope);
    if (saved && saved.rows.length <= DRAWER_SET_MAX) {
      // Open an existing set as it is, so that one height can be corrected.
      Object.assign(state, { scheme: saved, count: saved.rows.length, picture: "own", inset: saved.inset === true });
      state.gaps = schemeGaps(fitDrawerSetScheme(module, project, scope, saved));
      saved.rows.forEach(row => { row.guide = true; });
      if (askOffset) Object.assign(state, { last: saved.rows.at(-1).offset, next: saved.rows[0].offset });
    } else {
      state.inset = scope !== null;
      state.gaps = defaultDrawerSetGaps(project, state.inset);
      if (state.picture === "own") state.picture = "equal";
      state.count = Math.max(1, Math.min(3, countLimit()));
      rebuild();
    }
  }

  const dialog = documentRef.createElement("dialog");
  dialog.className = "visual-create-dialog drawer-set-dialog";
  dialog.setAttribute("aria-labelledby", "drawer-set-title");
  dialog.innerHTML = `<form class="visual-create-form" novalidate>
    <header class="visual-create-head"><div><h2 id="drawer-set-title">Ящики с фасадами</h2><p>${escapeHtml(module.id)} · ${number(module.width_mm)} × ${number(module.height_mm)} × ${number(module.depth_mm)} мм</p></div>
      <button class="vc-close" type="button" data-ds-close aria-label="Закрыть">×</button></header>
    <div class="drawer-set-body">
      <div class="drawer-set-controls">
        ${sections.length ? `<label class="vc-field"><span>В какой части модуля</span><select data-ds-section>${sections.map(section => `<option value="${section.index}"${section.index === module.drawerSection ? " selected" : ""}>Часть ${section.index + 1} · ${number(section.width)} мм${copySectionShelves(module)[section.index] ? " · есть полки" : ""}</option>`).join("")}</select></label>` : ""}
        ${openings.length > 1 ? `<label class="vc-field"><span>Где сделать ящики</span><select data-ds-scope><option value="all">Весь корпус</option>${openings.map(opening => `<option value="${opening.index}">Проём ${opening.index + 1} сверху · ${number(opening.clearance)} мм</option>`).join("")}</select></label>` : ""}
        <div class="vc-field"><span id="ds-count-label">Сколько ящиков</span><div class="ds-counts" role="group" aria-labelledby="ds-count-label">${Array.from({ length: DRAWER_SET_MAX }, (_, i) => `<button type="button" data-ds-count="${i + 1}">${i + 1}</button>`).join("")}</div></div>
        <div class="vc-field"><span id="ds-picture-label">Как разделить фасады</span><div class="ds-pictures" role="group" aria-labelledby="ds-picture-label">${PICTURES.map(([key, label, weights]) => `<button type="button" data-ds-picture="${key}">${pictureIcon(weights)}<span>${label}</span></button>`).join("")}</div></div>
        <div class="ds-heights" data-ds-heights></div>
        ${askOffset ? `<div class="ds-offsets"><label class="vc-field"><span>Ось от низа фасада, мм</span><input type="number" min="0.1" step="0.1" data-ds-offset="next"></label><label class="vc-field"><span>У нижнего фасада, мм</span><input type="number" min="0.1" step="0.1" data-ds-offset="last"></label><p class="vc-hint">Для этой системы возьмите отступы из чертежа направляющей.</p></div>` : ""}
        <div class="vc-field"><span id="ds-gap-label">Зазоры, мм</span><div class="ds-gaps" role="group" aria-labelledby="ds-gap-label">${GAP_FIELDS.map(([key, label]) => `<label class="vc-field"><span>${label}</span><input type="number" min="0" step="0.1" data-ds-gap="${key}"></label>`).join("")}</div></div>
        <label class="vc-check"><input type="checkbox" data-ds-inset> Вкладные фасады, внутри корпуса</label>
      </div>
      <div class="drawer-set-preview" data-ds-preview></div>
      <div class="drawer-set-result" role="status"><p class="vc-errors" data-ds-error hidden></p><p class="vc-hint" data-ds-note></p></div>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-ds-close>Отмена</button><button type="submit" class="button button-primary" data-vc-submit>Готово</button></footer>
  </form>`;
  const q = selector => dialog.querySelector(selector);

  function renderHeights() {
    q("[data-ds-heights]").hidden = state.picture !== "own";
    if (state.picture !== "own") return;
    q("[data-ds-heights]").innerHTML = state.scheme.rows.map((row, index) => `<label class="vc-field"><span>Фасад ${index + 1}${index === 0 ? " · верхний" : ""}<small data-ds-auto="${index}"></small></span><input type="number" min="0.1" step="0.1" data-ds-height="${index}"></label>`).join("");
    dialog.querySelectorAll("[data-ds-height]").forEach(input => {
      input.addEventListener("input", () => {
        if (!(input.valueAsNumber > 0)) return;
        setFrontHeight(state.scheme, Number(input.dataset.dsHeight), input.valueAsNumber);
        update();
      });
      input.addEventListener("blur", update);
    });
  }
  function update() {
    fitDrawerSetScheme(module, project, state.scope, state.scheme);
    const most = countLimit();
    dialog.querySelectorAll("[data-ds-count]").forEach(button => {
      button.setAttribute("aria-pressed", String(Number(button.dataset.dsCount) === state.count));
      button.classList.toggle("is-too-many", Number(button.dataset.dsCount) > most);
    });
    dialog.querySelectorAll("[data-ds-picture]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.dsPicture === state.picture));
      button.disabled = state.count === 1 && button.dataset.dsPicture === "low-top";
    });
    dialog.querySelectorAll("[data-ds-height]").forEach(input => {
      const row = state.scheme.rows[Number(input.dataset.dsHeight)];
      if (input !== documentRef.activeElement) input.value = row.height;
      dialog.querySelector(`[data-ds-auto="${input.dataset.dsHeight}"]`).textContent = row.locked ? "" : " · авто";
    });
    q("[data-ds-inset]").checked = state.inset;
    dialog.querySelectorAll("[data-ds-gap]").forEach(input => {
      const value = state.gaps[input.dataset.dsGap];
      if (input !== documentRef.activeElement) input.value = value ?? "";
      input.placeholder = value === null ? "разные" : "";
      if (input.dataset.dsGap === "gap") input.closest("label").hidden = state.count === 1;
    });
    if (askOffset && !(state.next > 0)) result = { error: "Укажите отступ оси из чертежа направляющей.", plan: null };
    else result = buildDrawerSet(module, project, settings, { openingIndex: state.scope, scheme: state.scheme, idPrefix: Date.now().toString(36) });
    if (result.plan) q("[data-ds-preview]").innerHTML = previewSvg(module, project, result.plan, result.drawers, openings);
    else if (result.error && !askOffset) q("[data-ds-preview]").innerHTML = "";
    q("[data-ds-error]").hidden = !result.error;
    q("[data-ds-error]").textContent = [result.error, most && state.count > most ? `Здесь помещается не больше: ${most}.` : ""].filter(Boolean).join(" ");
    q("[data-vc-submit]").disabled = !!result.error;
    const old = drawerSetReplaces(module, project, state.scope), notes = [];
    if (result.module) notes.push(`Создадим ${state.count} ${drawerNoun(state.count)}: фасады, присадку и короба глубиной ${result.drawers[0].depth_mm} мм.`);
    if (old.drawers || old.guides) notes.push(`Заменим то, что есть сейчас: ${old.drawers} ${drawerNoun(old.drawers)}, ${old.guides} ${axisWord(old.guides)}.`);
    if (old.otherSchemes) notes.push(state.scope === null ? "Схемы фасадов отдельных проёмов будут удалены." : "Схема фасадов всего корпуса будет удалена.");
    q("[data-ds-note]").textContent = notes.join(" ");
  }
  const refresh = () => { renderHeights(); update(); };
  const close = () => { if (dialog.open) dialog.close(); else dialog.remove(); };

  q("[data-ds-section]")?.addEventListener("change", event => {
    module = { ...module, drawerSection: Number(event.target.value) };
    update();
  });
  if (q("[data-ds-scope]")) q("[data-ds-scope]").addEventListener("change", event => {
    chooseScope(event.target.value === "all" ? null : Number(event.target.value));
    refresh();
  });
  dialog.querySelectorAll("[data-ds-count]").forEach(button => button.addEventListener("click", () => {
    state.count = Number(button.dataset.dsCount);
    if (state.count === 1 && state.picture === "low-top") state.picture = "equal";
    rebuild(); refresh();
  }));
  dialog.querySelectorAll("[data-ds-picture]").forEach(button => button.addEventListener("click", () => {
    const own = button.dataset.dsPicture === "own";
    state.picture = button.dataset.dsPicture;
    if (!own) rebuild(); // «Свои высоты» starts from what is already on the picture.
    refresh();
  }));
  q("[data-ds-inset]").addEventListener("change", event => { state.inset = event.target.checked; state.gaps = defaultDrawerSetGaps(project, state.inset); rebuild(); refresh(); });
  dialog.querySelectorAll("[data-ds-gap]").forEach(input => {
    input.addEventListener("input", () => {
      if (!(input.valueAsNumber >= 0)) return;
      const change = { [input.dataset.dsGap]: input.valueAsNumber };
      Object.assign(state.gaps, change);
      if (state.picture === "own") setSchemeGaps(state.scheme, change);
      else rebuild();
      update();
    });
    input.addEventListener("blur", update);
  });
  dialog.querySelectorAll("[data-ds-offset]").forEach(input => {
    input.addEventListener("input", () => {
      state[input.dataset.dsOffset] = input.valueAsNumber > 0 ? input.valueAsNumber : null;
      const offsets = readOffsets();
      state.scheme.rows.forEach((row, index, rows) => { row.offset = index === rows.length - 1 ? offsets.last : offsets.next; });
      update();
    });
  });
  dialog.querySelectorAll("[data-ds-close]").forEach(button => button.addEventListener("click", close));
  dialog.addEventListener("close", () => { dialog.remove(); previousFocus?.focus?.(); });
  dialog.addEventListener("click", event => { if (event.target === dialog) close(); });
  q("form").addEventListener("submit", event => {
    event.preventDefault();
    if (!result?.module) return;
    onApply?.(result.module, state.count);
    close();
  });

  const preferred = Number.isInteger(openingIndex) && openings[openingIndex] ? openingIndex
    : module.facadeScheme || openings.length < 2 ? null : largest.index;
  chooseScope(preferred);
  if (q("[data-ds-scope]")) q("[data-ds-scope]").value = preferred === null ? "all" : String(preferred);
  if (askOffset) for (const key of ["next", "last"]) q(`[data-ds-offset="${key}"]`).value = state[key] ?? "";
  documentRef.body.append(dialog);
  refresh();
  dialog.showModal();
  q(`[data-ds-count="${state.count}"]`)?.focus({ preventScroll: true });
  return dialog;
}
