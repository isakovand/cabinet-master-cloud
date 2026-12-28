import { BACK_KERF, BACK_TRIM, planBackCut } from "../../domain/back-cut.js";
import { escapeHtml } from "../html.js";

const dim = r => `${r.w} × ${r.h}`;
const palette = ["#cde5d1", "#cedff4", "#f8dfb9", "#e5d9ef", "#bde5e6", "#f3d4ce"];
const color = n => palette[(n - 1) % palette.length];
const position = r => [r.x, r.y, r.w, r.h].join("/");
const partLabel = p => `${escapeHtml(p.moduleId)} · ${dim(p)} мм`;

function diagram(sheet, stock, number) {
  const parts = sheet.pieces.map(p => {
    const short = Math.min(p.w, p.h);
    const font = Math.min(stock.w / 31, short / 3.7, p.w / Math.max(4, (String(p.id).length + 4 + String(p.moduleId).length) * .78));
    const small = font < stock.w / 60;
    const title = `№${p.id}${small ? "" : " · " + escapeHtml(p.moduleId)}`;
    const size = small ? Math.min(stock.w / 36, short / (String(p.id).length + 1)) : font;
    return `<g data-bc-piece="${p.id}">
      <title>${partLabel(p)}</title>
      <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${color(p.group)}" stroke="#426650" stroke-width="2"/>
      <text x="${p.x + p.w/2}" y="${p.y + p.h/2 + (small ? .32 : -.2) * size}" font-size="${size}" font-weight="700">${title}</text>
      ${small ? "" : `<text x="${p.x + p.w/2}" y="${p.y + p.h/2 + .88 * size}" font-size="${Math.min(size * .83, p.w / 8)}">${dim(p)}</text>`}
    </g>`;
  }).join("");
  return `<svg class="bc-diagram" viewBox="0 0 ${stock.w} ${stock.h}" role="img" aria-label="Схема листа ${number}, размеры после торцовки" text-anchor="middle" fill="#1b392e">
    <defs><pattern id="bc-rest-${number}" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M0 32L32 0" stroke="#d5d2c9" stroke-width="3"/></pattern></defs>
    <rect width="100%" height="100%" fill="url(#bc-rest-${number})"/>${parts}
  </svg>`;
}

function stepsHtml(sheet) {
  const byPosition = new Map(sheet.pieces.map(p => [position(p), p]));
  const result = r => {
    if (!r) return "";
    const p = byPosition.get(position(r));
    return p ? ` · <b>№${p.id} ${escapeHtml(p.moduleId)}</b>` : "";
  };
  return sheet.steps.map(({ blank, axis, size, kept, offcut }, i) =>
    `<li><span>${i+1}</span><div>${dim(blank)} · ${axis === "w" ? "слева" : "сверху"} <b>${size} мм</b>${result(kept)}
    ${offcut ? `<small>Остаётся ${dim(offcut)}${result(offcut)}</small>` : ""}</div></li>`).join("");
}

function sheetHtml(sheet, index, plan, state) {
  return `<article class="panel bc-sheet">
    <div class="bc-print-meta">${escapeHtml(state.projectName)} · Задники · ${plan.sheet.length} × ${plan.sheet.width} мм · толщина ${Number(state.backPanelThickness_mm)} мм · отступ ${BACK_TRIM} мм · пропил ${BACK_KERF} мм</div>
    <h2>Лист ${index + 1} <small>${sheet.pieces.length} шт. · резов после торцовки ${sheet.steps.length}</small></h2>
    <div class="bc-grid"><div>
      ${diagram(sheet, plan.stock, index + 1)}
      <div class="bc-parts" aria-label="Отметить готовые задники">${sheet.pieces.map(p => `<button type="button" data-bc-done="${p.id}" aria-pressed="false" style="--bc-tone:${color(p.group)}"><b>№${p.id}</b> ${partLabel(p)}</button>`).join("")}</div>
      ${sheet.free.length ? `<p class="bc-rest">Остатки, мм · ${sheet.free.map(dim).join(" / ")}</p>` : ""}
    </div>
    <div class="bc-guide"><h3>Порядок резов</h3>
      <p>Снимите по ${BACK_TRIM} мм с четырёх сторон до ${dim(plan.stock)} мм. Размеры отсчитывайте от края текущей заготовки. Пропил ${BACK_KERF} мм уже учтён.</p>
      ${sheet.steps.length ? `<ol>${stepsHtml(sheet)}</ol>` : "<p>После торцовки деталь готова.</p>"}
    </div></div>
  </article>`;
}

export function renderBackCut(elements, state, rows, save) {
  const host = elements.backCutContent;
  const modules = rows.map(row => state.modules[row.moduleIndex]);
  const checked = i => !modules[i]?.backCutExcluded;
  const selected = () => rows.filter((_, i) => checked(i));
  const settings = state.backSheet;
  const input = (key, text) => `<label class="field"><span>${text}, мм</span>
    <input type="number" min="20.1" step="0.1" required inputmode="decimal" data-bc-side="${key}" value="${settings[key]}"/></label>`;
  host.innerHTML = `<div class="panel bc-tools">
    <div class="bc-config">${input("length", "Длина листа")}${input("width", "Ширина листа")}
      <div class="bc-info"><strong>Толщина задника ${Number(state.backPanelThickness_mm)} мм</strong>
        <span>Отступ ${BACK_TRIM} мм с каждой стороны · Пропил ${BACK_KERF} мм</span></div></div>
    ${rows.length ? `<details class="bc-filter"><summary>Фильтр модулей <span data-bc-selected></span></summary>
      <div class="bc-table"><div class="bc-row"><label><input type="checkbox" data-bc-all/> Все</label><span>Ш × В, мм</span><span>Шт.</span></div>
      ${rows.map((r, i) => `<label class="bc-row"><span><input type="checkbox" data-bc-row="${i}" ${checked(i) ? "checked" : ""}/> ${escapeHtml(r.moduleId)}</span><span>${r.width_mm} × ${r.height_mm}</span><span>${r.qty}</span></label>`).join("")}</div></details>` : ""}
    </div><div data-bc-result></div>`;
  const results = host.querySelector("[data-bc-result]");
  const draw = () => {
    const list = selected();
    const all = host.querySelector("[data-bc-all]");
    if (all) {
      all.checked = list.length === rows.length;
      all.indeterminate = list.length > 0 && list.length < rows.length;
      host.querySelector("[data-bc-selected]").textContent = `· выбрано ${list.length} из ${rows.length}`;
    }
    const plan = planBackCut(list, settings);
    elements.backCutPrint.disabled = !plan.count || !!plan.rejected.length;
    const empty = !state.backPanelEnabled ? "Включите заднюю стенку в параметрах проекта или отдельного модуля."
      : !rows.length ? "В деталировке пока нет задников."
      : "Выберите модули в таблице выше.";
    const warnings = plan.rejected.map(r => `<div class="bc-error" role="alert">${escapeHtml(r.moduleId)} · ${r.width_mm} × ${r.height_mm} мм · ${r.qty} шт. — ${r.width_mm > 0 && r.height_mm > 0 ? `не помещается на поле ${dim(plan.stock)} мм` : "проверьте размеры"}. Деталь не включена в карту.</div>`).join("");
    results.innerHTML = warnings + (!list.length ? `<p class="empty">${empty}</p>` : !plan.count ? "" : `
      <div class="bc-summary" aria-live="polite"><strong>Листов ${plan.sheets.length}</strong><span>Задников ${plan.count}</span><span>Заполнение ${plan.utilization}%</span><span data-bc-progress>Готово 0 из ${plan.count}</span></div>
      <details class="bc-sizes"><summary>Размеры · ${plan.sizes.length}</summary>
        ${plan.sizes.map(s => `<div><i style="background:${color(s.number)}"></i><strong>${dim(s)} мм · ${s.qty} шт.</strong> ${s.modules.map(m => escapeHtml(m.id) + (m.qty > 1 ? " × " + m.qty : "")).join(", ")}</div>`).join("")}
      </details>
      ${plan.sheets.map((sheet, i) => sheetHtml(sheet, i, plan, state)).join("")}`);
  };
  host.onchange = event => {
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
      host.querySelectorAll("[data-bc-row]").forEach((input, i) => {
        if (all) input.checked = target.checked;
        modules[i].backCutExcluded = !input.checked;
      });
    } else return;
    save();
    draw();
  };
  host.onclick = event => {
    const source = event.target.closest("[data-bc-done], [data-bc-piece]");
    if (!source) return;
    const id = source.dataset.bcDone || source.dataset.bcPiece;
    const button = host.querySelector(`[data-bc-done="${id}"]`);
    const done = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(done));
    host.querySelector(`[data-bc-piece="${id}"]`).classList.toggle("bc-done", done);
    const total = host.querySelectorAll("[data-bc-done]").length;
    const count = host.querySelectorAll('[data-bc-done][aria-pressed="true"]').length;
    host.querySelector("[data-bc-progress]").textContent = `Готово ${count} из ${total}`;
  };
  draw();
}
