import {
  VISUAL_CREATE_PRESETS, VISUAL_CREATE_DEFAULTS, describeVisualCreate,
  visualPresetShares, visualProportions
} from "../../domain/visual-create.js";
import { escapeHtml } from "../html.js";

function presetIcon(preset) {
  const outline = "stroke='currentColor' stroke-width='1.3' stroke-linejoin='round'";
  const weights = preset.shares.map(share => share === "1/4" ? 1 : share === "1/2" ? 2 : 1);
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
        lines.push(`<rect x="${x+.8}" y="${y+.8}" width="${width-1.6}" height="${h-1.6}" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="2 2"/>`);
        lines.push(`<text x="${x+width/2}" y="${y+h/2+2.7}" text-anchor="middle" font-size="7" fill="currentColor">TV</text>`);
      } else {
        lines.push(`<rect x="${x+.5}" y="${y+.5}" width="${width-1}" height="${h-1}" ${outline} fill="var(--vc-board,#fffefa)"/>`);
      }
    });
    x += width;
  });
  if (preset.id === "custom") lines.push("<path d='M38 23v12M32 29h12' stroke='currentColor' stroke-width='2' stroke-linecap='round'/>");
  return `<svg viewBox="0 0 76 58" aria-hidden="true" focusable="false">${lines.join("")}</svg>`;
}

const field = (key, label, initial, max = 100000) => `<label class="vc-field"><span data-vc-label="${key}">${label}</span><input name="${key}" type="number" inputmode="decimal" min="0.1" max="${max}" step="0.1" value="${escapeHtml(initial)}"/></label>`;
const choice = (key, value, title, active) => `<button type="button" data-vc-choice="${key}" data-value="${value}" aria-pressed="${value===active}">${title}</button>`;

export function renderVisualCreateMarkup(options = VISUAL_CREATE_DEFAULTS) {
  return `<form class="visual-create-form" novalidate>
    <header class="visual-create-head">
      <div><h2 id="visual-create-title">Новое изделие</h2><p>Габариты и быстрый выбор схемы</p></div>
      <button class="vc-close" type="button" data-vc-close aria-label="Закрыть">×</button>
    </header>
    <div class="visual-create-body">
      <section class="vc-fields">
        <label class="vc-field"><span>Название</span><input name="name" type="text" maxlength="80" value="${escapeHtml(options.name)}" autocomplete="off"/></label>
        <div class="vc-caption">От чего считаем?</div>
        <div class="vc-toggle" role="group" aria-label="Тип габаритов">
          ${choice("dimensionMode","cabinet","Габарит шкафа",options.dimensionMode)}
          ${choice("dimensionMode","opening","Габарит проёма",options.dimensionMode)}
        </div>
        <div class="vc-dimensions">
          ${field("width","Ширина, мм",options.width)}
          ${field("height","Высота, мм",options.height)}
          ${field("depth","Глубина, мм",options.depth)}
        </div>
        <p class="vc-hint" data-vc-mode-note></p>
      </section>
      <section class="vc-presets">
        <h3>Быстрая разбивка</h3>
        <div class="vc-preset-grid" role="group" aria-label="Схема изделия">
          ${VISUAL_CREATE_PRESETS.map(preset => `<button type="button" class="vc-preset" data-vc-choice="preset" data-value="${preset.id}" aria-pressed="${preset.id===options.preset}">${presetIcon(preset)}<span>${escapeHtml(preset.label)}</span></button>`).join("")}
        </div>
        <p class="vc-hint" data-vc-preset-note></p>
        <div class="vc-caption">Пропорции колонок</div>
        <div class="vc-width-bar" data-vc-width-bar aria-hidden="true"></div>
        <div class="vc-shares" data-vc-shares></div>
        <p class="vc-hint">Измените доли, если колонки должны быть другой ширины.</p>
      </section>
      <section class="vc-base-fields">
        <div class="vc-caption">Основание</div>
        <div class="vc-toggle vc-base" role="group" aria-label="Основание изделия">
          ${choice("baseMode","legs","Ножки 100",options.baseMode)}
          ${choice("baseMode","pads","Подпятник",options.baseMode)}
          ${choice("baseMode","body","Корпус",options.baseMode)}
        </div>
        <small class="vc-hint" data-vc-base-note></small>
        <details class="vc-advanced">
          <summary>Закрывные планки</summary>
          <label class="vc-check"><input name="trimEnabled" type="checkbox" ${options.trimEnabled?"checked":""}/> Добавить закрывные планки</label>
          <div class="vc-dimensions vc-trim-fields" data-vc-trim-fields ${options.trimEnabled?"":"hidden"}>
            ${field("trimSide","Боковые, мм",options.trimSide,300)}
            ${field("trimTop","Верхняя, мм",options.trimTop,300)}
          </div>
          <p class="vc-hint">Только визуальный контур; планки не включаются в раскрой.</p>
        </details>
      </section>
      <section class="vc-summary" aria-label="Итоговые размеры">
        <div><span>Итоговый размер</span><strong data-vc-outer></strong><small data-vc-count></small></div>
        <div class="vc-body-dims" data-vc-body-dims></div>
      </section>
      <p class="vc-errors" data-vc-errors aria-live="polite" hidden></p>
    </div>
    <footer class="visual-create-footer"><button type="button" class="button button-light" data-vc-close>Отмена</button><button type="submit" class="button button-primary" data-vc-submit>Создать и открыть редактор</button></footer>
  </form>`;
}

export function openVisualCreate({ documentRef = document, thickness = 17, onCreate } = {}) {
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
    form.querySelector("[data-vc-shares]").innerHTML = shares.map((share, i) =>
      `<label class="vc-field"><span>Кол. ${i+1}</span><input type="text" maxlength="24" value="${escapeHtml(share)}" data-vc-share="${i}" aria-label="Доля колонки ${i+1}" /></label>`
    ).join("");
  }
  function read() {
    for (const key of ["name","width","height","depth","trimSide","trimTop"]) options[key] = form.elements.namedItem(key).value;
    options.trimEnabled = form.elements.namedItem("trimEnabled").checked;
    shares = Array.from(form.querySelectorAll("[data-vc-share]"), input => input.value);
    return describeVisualCreate({ ...options, shares }, thickness);
  }
  function update() {
    const { draft, errors, outer, moduleCount, openingCount } = read();
    form.querySelectorAll("[data-vc-choice]").forEach(button =>
      button.setAttribute("aria-pressed", String(options[button.dataset.vcChoice]===button.dataset.value)));
    form.querySelector("[data-vc-mode-note]").textContent = options.dimensionMode === "opening"
      ? "Включает основание и закрывные планки: размеры корпусов будут меньше."
      : "Основание и планки добавляются к указанным габаритам шкафов.";
    form.querySelector("[data-vc-base-note]").textContent = options.baseMode === "pads"
      ? "93 мм удлинения корпуса + 7 мм подпятник; нижний шкаф без дна."
      : options.baseMode === "legs" ? "Ножки добавляют 100 мм к высоте корпуса." : "Без дополнительной высоты основания.";
    form.querySelector("[data-vc-trim-fields]").hidden = !options.trimEnabled;
    form.querySelector("[data-vc-preset-note]").textContent = options.preset === "custom"
      ? "Начните с одного корпуса, затем разберите изделие на колонки и проёмы на чертеже."
      : "Шкафы здесь самостоятельные; разбивку можно изменить на чертеже.";
    const percents = visualProportions(draft);
    form.querySelector("[data-vc-width-bar]").innerHTML = draft.columns.map((col, i) =>
      `<span style="flex-basis:${percents[i]}%"><b>${col.width > 0 ? escapeHtml(col.width) : "—"}</b><small>${escapeHtml(col.widthShare||"—")}</small></span>`
    ).join("");
    const canCreate = !errors.length;
    form.querySelector("[data-vc-outer]").textContent = canCreate ? `${outer.width} × ${outer.height} × ${outer.depth} мм` : "—";
    form.querySelector("[data-vc-body-dims]").textContent = canCreate ? `Корпуса без основания: ${draft.width} × ${draft.height} мм` : "";
    form.querySelector("[data-vc-count]").textContent = `Колонок: ${draft.columns.length} · Корпусов: ${moduleCount}${openingCount ? ` · Проёмов: ${openingCount}` : ""}`;
    submit.disabled = pending || !canCreate || typeof onCreate !== "function";
    showErrors(errors);
    return { draft, errors };
  }
  const close = () => { if (!pending) dialog.close(); };
  form.querySelectorAll("[data-vc-close]").forEach(button => button.addEventListener("click", close));
  dialog.addEventListener("cancel", event => { if (pending) event.preventDefault(); });
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  });
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  form.addEventListener("click", event => {
    const button = event.target.closest("[data-vc-choice]");
    if (!button || pending) return;
    const key = button.dataset.vcChoice;
    if (key === "preset" && options.preset !== button.dataset.value) {
      shares = visualPresetShares(button.dataset.value);
      renderShares();
    }
    options[key] = button.dataset.value;
    update();
  });
  form.addEventListener("submit", async event => {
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
      else { update(); showErrors(["Изделие не создано. Проверьте параметры."]); }
    } catch (exception) {
      pending = false; update();
      showErrors([exception?.message || "Не удалось создать изделие."]);
    }
  });
  renderShares();
  update();
  dialog.showModal();
  return { dialog, close };
}
