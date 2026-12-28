import {
  buildStripMixerDraft,
  cloneStripMixerDraft,
  createMixerStrip,
  deleteMixerStrip,
  insertPieceFromBuffer,
  movePiece,
  movePieceToBuffer,
  swapPieces,
  toStripManualLayout,
  validateStripMixerDraft
} from "../../domain/strip-mixer.js";
import { buildStripMixerViewModel, renderStripMixerFeature } from "../features/strip-mixer.js";

function snapshot(value) {
  return JSON.stringify(value);
}

export function createStripMixerController({
  elements,
  state,
  calculateDetails,
  save,
  refresh,
  updateVisibility,
  browserIo,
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
    tabs: elements.stripMixerTabs,
    content: elements.stripMixerContent,
    buffer: elements.stripMixerBuffer,
    status: elements.stripMixerStatus,
    actionbar: elements.stripMixerActionbar
  };

  function currentValidation() {
    return draft ? validateStripMixerDraft(draft) : { valid: true, errors: [], bufferedCount: 0 };
  }

  function isDirty() {
    return Boolean(draft && snapshot(draft) !== initialSnapshot);
  }

  function selectPiece(pieceId, source = "strip") {
    selectedPieceId = String(pieceId || "");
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
        onPiece(pieceId, stripId, position) {
          if (!selectedPieceId) {
            selectPiece(pieceId, "strip");
            return;
          }
          if (selectedPieceId === pieceId) {
            selectedPieceId = "";
            moveMode = false;
            render();
            return;
          }
          const next = selectedSource === "buffer"
            ? insertPieceFromBuffer(draft, activeSectionKey, selectedPieceId, stripId, position)
            : swapPieces(draft, activeSectionKey, selectedPieceId, pieceId);
          commit(next);
        },
        onBufferPiece(pieceId) {
          selectPiece(pieceId, "buffer");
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
        onInsert(stripId, position) {
          if (!selectedPieceId) return;
          const next = selectedSource === "buffer"
            ? insertPieceFromBuffer(draft, activeSectionKey, selectedPieceId, stripId, position)
            : movePiece(draft, activeSectionKey, selectedPieceId, stripId, position);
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
    if (elements.stripMixerUndo) elements.stripMixerUndo.disabled = !model.canUndo;
    if (elements.stripMixerRedo) elements.stripMixerRedo.disabled = !model.canRedo;
    if (elements.stripMixerSave) {
      elements.stripMixerSave.disabled = false;
      elements.stripMixerSave.title = validation.valid ? "Сохранить ручную компоновку" : "Сохранить компоновку с предупреждением об ошибках";
    }
  }

  function open() {
    const details = calculateDetails();
    const savedManualLayout = details.stripManualLayoutStatus.applicable ? state.stripManualLayout : null;
    draft = buildStripMixerDraft(details.stripPlanning.layouts, details.stripPieces, state.strip, savedManualLayout);
    initialSnapshot = snapshot(draft);
    activeSectionKey = draft.sections[0]?.key || "";
    selectedPieceId = "";
    selectedSource = "strip";
    moveMode = false;
    undoStack = [];
    redoStack = [];
    state.activePage = "mixer";
    updateVisibility();
    render();
    scrollToTop?.();
  }

  function close() {
    if (isDirty() && !browserIo.confirm("Выйти без сохранения ручной компоновки?")) return;
    draft = null;
    state.activePage = "main";
    updateVisibility();
    scrollToStripMaps?.();
  }

  function saveDraft() {
    if (!draft) return;
    const result = toStripManualLayout(draft);
    if (!result.validation.valid && !browserIo.confirm(`В компоновке есть ошибки:\n\n${result.validation.errors.slice(0, 5).join("\n")}\n\nСохранить всё равно?`)) return;
    state.stripManualLayout = result.layout;
    state.cutChecklist = { strips: {}, cuts: {} };
    draft = null;
    state.activePage = "main";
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

  elements.stripMixerToggle?.addEventListener("click", open);
  elements.stripMixerBack?.addEventListener("click", close);
  elements.stripMixerSave?.addEventListener("click", saveDraft);
  elements.stripMixerUndo?.addEventListener("click", undo);
  elements.stripMixerRedo?.addEventListener("click", redo);

  return { open, close, save: saveDraft, render };
}
