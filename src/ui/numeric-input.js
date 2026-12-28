// Числовые поля: цифровая клавиатура на телефоне и выделение всего значения
// при входе в поле, чтобы новое число сразу заменяло старое. Обработчик один на
// документ, потому что редакторы постоянно пересоздают свои поля.
const NUMERIC_FIELD = 'input[type="number"]';

export function numericInputMode({ min = "", step = "" } = {}) {
  // На цифровой клавиатуре iPhone нет минуса, поэтому поля с отрицательными
  // значениями оставляем с клавиатурой по умолчанию.
  if (min !== "" && Number(min) < 0) return null;
  return step !== "" && step !== "any" && Number.isInteger(Number(step)) ? "numeric" : "decimal";
}

export function bindNumericInputs({ documentRef = document, defer = (callback) => setTimeout(callback, 0) } = {}) {
  let selectOnClick = null;
  const field = (event) => {
    const input = event.target?.closest?.(NUMERIC_FIELD);
    return input && !input.disabled && !input.readOnly ? input : null;
  };
  const prepare = (input) => {
    if (input.hasAttribute("inputmode")) return;
    const mode = numericInputMode(input);
    if (mode) input.setAttribute("inputmode", mode);
  };
  const select = (input) => defer(() => {
    if (documentRef.activeElement === input) input.select();
  });

  // Режим клавиатуры нужен до фокуса: позже её уже могли показать.
  const onPointerDown = (event) => {
    const input = field(event);
    selectOnClick = null;
    if (!input) return;
    prepare(input);
    // Пальцем выделяем при каждом касании. Мышью — только при входе в поле,
    // чтобы вторым щелчком можно было поставить курсор и поправить одну цифру.
    if (event.pointerType !== "mouse" || documentRef.activeElement !== input) selectOnClick = input;
  };
  const onFocus = (event) => {
    const input = field(event);
    if (!input) return;
    prepare(input);
    select(input);
  };
  const onClick = (event) => {
    const input = field(event);
    // Щелчок после фокуса снимает выделение, поэтому возвращаем его.
    if (input && input === selectOnClick) select(input);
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
