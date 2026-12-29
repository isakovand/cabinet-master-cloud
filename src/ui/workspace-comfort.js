// Мелкие удобства интерфейса, не связанные с расчётами: клавиатура на
// компьютере и плавающая кнопка «Модуль» при прокрутке длинного проекта.

const DIALOG_CLOSE_BUTTONS = [
  ["#module-modal", "#module-modal-close"],
  ["#label-modal", "#label-modal-close"],
  ["#pdf-modal", "#pdf-modal-close"]
];
const TEXT_FIELD = "input, select, textarea, [contenteditable=true]";
const OPEN_OVERLAY = ".modal-backdrop:not([hidden]), dialog[open], [data-visual-history-host]:not([hidden])";

export function historyShortcut(event) {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) return null;
  // Физическая клавиша, чтобы сочетание работало и в русской раскладке.
  if (event.code === "KeyZ") return event.shiftKey ? "redo" : "undo";
  if (event.code === "KeyY" && !event.shiftKey) return "redo";
  return null;
}

export function bindKeyboardShortcuts({ documentRef = document } = {}) {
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
    // В поле ввода Ctrl+Z отменяет набранный текст, а не правку проекта.
    if (!page || page.hidden || event.target?.closest?.(TEXT_FIELD) || documentRef.querySelector(OPEN_OVERLAY)) return;
    event.preventDefault();
    const button = page.querySelector(`[data-visual-action="${action}"]`);
    if (button && !button.disabled) button.click();
  });
}

// Плавающая кнопка дублирует «Добавить модуль», поэтому нужна только тогда,
// когда основная кнопка ушла с экрана.
export function bindFloatingAddButton({ documentRef = document, Observer = globalThis.IntersectionObserver } = {}) {
  const main = documentRef.querySelector("#add-module");
  const fab = documentRef.querySelector("#add-module-fab");
  if (!main || !fab || !Observer) return;
  new Observer(([entry]) => fab.classList.toggle("is-redundant", entry.isIntersecting)).observe(main);
}
