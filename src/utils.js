// Keep legacy material keys in saved strip layouts and checklists.
export function displayMaterial(value) {
  return String(value ?? "").replace(/^(?:ЛДСП|ХДФ)(?=\s|$)/iu, "Толщина");
}

export function clampNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function round1(value) {
  return Math.round(value * 10) / 10;
}

/** Смещение пальца, после которого касание считается прокруткой, а не нажатием. */
export const TAP_MOVE_TOLERANCE_PX = 10;

/**
 * Было ли касание нажатием, а не прокруткой.
 *
 * На телефоне палец часто начинает скролл прямо на кнопке «+»: `touchend` всё
 * равно приходит на эту кнопку, и обработчик молча добавлял полку, перегородку
 * или копию модуля. Браузерный `click` в такой ситуации не срабатывает вовсе —
 * своя обработка касаний обязана вести себя так же. Два признака прокрутки:
 * палец уехал дальше допуска, либо за время касания страница (или любой
 * прокручиваемый контейнер) прокручивалась — последнее ловит и инерцию, когда
 * пальцем гасят разогнавшийся список.
 */
export function isTapGesture({ start, end, scrolledDuringTouch }) {
  if (!start || !end || scrolledDuringTouch) return false;
  return Math.abs(end.x - start.x) <= TAP_MOVE_TOLERANCE_PX
    && Math.abs(end.y - start.y) <= TAP_MOVE_TOLERANCE_PX;
}

let lastScrollAt = 0;
let scrollWatchBound = false;

/** Одна общая подписка на прокрутку: capture ловит любой контейнер, не только окно. */
function watchScrolling() {
  if (scrollWatchBound || typeof document === "undefined") return;
  scrollWatchBound = true;
  document.addEventListener("scroll", () => { lastScrollAt = Date.now(); }, { capture: true, passive: true });
}

export function bindTap(button, handler) {
  watchScrolling();
  let touchHandled = false;
  let start = null;
  let startedAt = 0;

  const point = (event) => {
    const touch = event.changedTouches?.[0];
    return touch ? { x: touch.clientX, y: touch.clientY } : null;
  };

  button.addEventListener("touchstart", (event) => {
    start = point(event);
    startedAt = Date.now();
  }, { passive: true });

  button.addEventListener("touchcancel", () => { start = null; }, { passive: true });

  button.addEventListener(
    "touchend",
    (event) => {
      const from = start;
      start = null;
      // Отклонённое касание намеренно НЕ гасится preventDefault: если браузер
      // всё же признает его нажатием, сработает обычный click ниже.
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

  button.addEventListener("click", (event) => {
    if (touchHandled) {
      event.preventDefault();
      return;
    }
    handler();
  });
}

export function bindStandaloneSteppers() {
  document.querySelectorAll("[data-input-step]").forEach((button) => {
    bindTap(button, () => {
      const input = button.parentElement?.querySelector("input[type='number']");
      if (!input || input.disabled) return;
      const minimum = input.min === "" ? -Infinity : clampNumber(input.min, -Infinity);
      const maximum = input.max === "" ? Infinity : clampNumber(input.max, Infinity);
      const nextValue = Math.min(
        maximum,
        Math.max(minimum, Math.round(clampNumber(input.value, Math.max(0, minimum)) + clampNumber(button.dataset.inputStep, 0)))
      );
      input.value = String(nextValue);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  });
}

export function bindMobileDimensionSelection() {
  document.addEventListener("pointerup", (event) => {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
    const input = event.target.closest?.("input[data-dimension-input]");
    if (!input || input.disabled) return;
    window.setTimeout(() => input.select(), 0);
  });
}

export function positiveOrFallback(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function nonNegativeInteger(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : fallback;
}

export function positiveInteger(value, fallback = 1) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(1, Math.round(parsed)) : fallback;
}
