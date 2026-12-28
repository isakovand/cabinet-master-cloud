import { displayMaterial } from "../../utils.js";
import { escapeHtml } from "../html.js";
import { cutChipGroup } from "./strip-maps.js";

function sectionLabel(section) {
  return `${displayMaterial(section.material)} · ${section.stripWidth_mm} мм`;
}

function cutTitle(cut) {
  return `${cut.moduleId || ""} · ${cut.partName || "Деталь"}`.trim();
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

export function buildStripMixerViewModel(draft, activeSectionKey = "", selectedPieceId = "", moveMode = false, validation = null) {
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

export function renderStripMixerCut(cut, strip, moveMode) {
  const group = cutChipGroup(cut);
  const button = `<button class="chip chip-${group} strip-mixer-piece${cut.selected ? " is-selected" : ""}" data-mixer-piece-id="${escapeHtml(cut.pieceInstanceId)}" data-mixer-strip-id="${escapeHtml(strip.id)}" data-mixer-piece-position="${cut.index}" type="button" title="${escapeHtml(cut.title)}" aria-label="${escapeHtml(cut.title)}, ${cut.cutLength_mm} мм">${cut.cutLength_mm}</button>`;
  if (!moveMode) return button;
  return `<div class="strip-mixer-piece-slot"><button class="strip-mixer-insert" data-mixer-insert data-mixer-strip-id="${escapeHtml(strip.id)}" data-mixer-position="${cut.index}" type="button" aria-label="Вставить перед деталью ${escapeHtml(cut.partName || "")}">＋</button>${button}</div>`;
}

export function bindStripMixerInsertActions(content, onInsert) {
  const buttons = content?.querySelectorAll?.("[data-mixer-insert]") || [];
  buttons.forEach((button) => {
    button.addEventListener?.("click", (event) => {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      onInsert?.(button.dataset.mixerStripId, Number(button.dataset.mixerPosition));
    });
  });
}

export function renderStripMixerFeature({ hosts, model, callbacks = {} }) {
  const { tabs, content, buffer, status, actionbar } = hosts || {};
  if (!tabs || !content || !buffer) return;
  tabs.innerHTML = model.sections.map((section) => `<button class="strip-mixer-tab${section.key === model.activeSectionKey ? " is-active" : ""}" data-mixer-section="${escapeHtml(section.key)}" role="tab" aria-selected="${section.key === model.activeSectionKey}">${escapeHtml(section.label)}<small>${section.stripsCount ?? 0} полос</small></button>`).join("");
  const section = model.activeSection;
  if (!section) {
    content.innerHTML = `<div class="empty">Полосы для миксера пока не рассчитаны.</div>`;
  } else {
    const validationMessage = model.validation?.errors?.length
      ? `<div class="strip-mixer-validation"><strong>Схема требует внимания</strong><ul>${model.validation.errors.slice(0, 4).map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul></div>`
      : "";
    const strips = section.strips.map((strip) => `
      <article class="strip-mixer-strip${strip.overflow_mm > 0.01 ? " is-overflow" : ""}" data-mixer-strip-id="${escapeHtml(strip.id)}">
        <div class="strip-mixer-cuts">${strip.cuts.map((cut) => renderStripMixerCut(cut, strip, model.moveMode)).join("") || `<span class="strip-mixer-empty">Пустая полоса</span>`}${strip.overflow_mm <= 0.01 ? `<span class="strip-mixer-leftover-inline">Остаток ${strip.leftover_mm} мм</span>` : ""}${model.moveMode ? `<button class="strip-mixer-insert strip-mixer-insert-end" data-mixer-insert data-mixer-strip-id="${escapeHtml(strip.id)}" data-mixer-position="${strip.cuts.length}" type="button" aria-label="Вставить в конец полосы">＋</button>` : ""}</div>
        ${strip.overflow_mm > 0.01 ? `<div class="strip-mixer-overflow">Длина превышает полосу на ${strip.overflow_mm} мм</div>` : ""}
      </article>`).join("");
    content.innerHTML = `${validationMessage}<div class="strip-mixer-section-head"><div><h2>${escapeHtml(section.label)}</h2><p>${section.strips.length} отдельных полос · пропил ${model.settings?.kerf_mm ?? ""} мм</p></div><button class="button button-light" data-mixer-new-strip type="button">Новая полоса</button></div><div class="strip-mixer-strips">${strips}</div>`;
  }
  bindStripMixerInsertActions(content, callbacks.onInsert);
  const bufferPieces = (section?.buffer || []).map((id) => model.draftPieceById?.[id]).filter(Boolean);
  buffer.innerHTML = `<div class="strip-mixer-buffer-head"><div><strong>Буфер</strong><span>${model.bufferedCount} деталей</span></div><button class="button button-light" data-mixer-toggle-buffer type="button">${buffer.classList.contains("is-open") ? "Свернуть" : "Открыть"}</button></div><div class="strip-mixer-buffer-body">${bufferPieces.length ? bufferPieces.map((piece) => `<button class="chip chip-${cutChipGroup(piece)} strip-mixer-buffer-piece${model.selectedPieceId === piece.pieceInstanceId ? " is-selected" : ""}" data-mixer-buffer-piece="${escapeHtml(piece.pieceInstanceId)}" type="button" title="${escapeHtml(cutTitle(piece))}" aria-label="${escapeHtml(cutTitle(piece))}, ${piece.cutLength_mm} мм">${piece.cutLength_mm}</button>`).join("") : `<span class="strip-mixer-buffer-empty">Буфер текущей секции пуст.</span>`}</div>`;
  if (status) status.innerHTML = model.selectedPieceId
    ? `<strong>Деталь выбрана.</strong> Нажмите другую деталь для обмена местами или «＋» для переноса.`
    : "Нажмите на деталь, чтобы выбрать её.";
  if (actionbar) {
    actionbar.hidden = !model.selectedPieceId;
    actionbar.innerHTML = model.selectedPieceId ? `<span>Деталь выбрана</span>${model.selectedSource === "strip" ? `<button class="button button-light" data-mixer-buffer-action type="button">В буфер</button>` : ""}<button class="button button-light" data-mixer-clear-selection type="button">Отмена</button>` : "";
  }
  tabs.onclick = (event) => { const button = event.target.closest?.("[data-mixer-section]"); if (button) callbacks.onSection?.(button.dataset.mixerSection); };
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
