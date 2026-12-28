import assert from "node:assert/strict";
import test from "node:test";
import { TAP_MOVE_TOLERANCE_PX, isTapGesture } from "../src/utils.js";

const at = (x, y) => ({ x, y });

test("касание со сместившимся пальцем не считается нажатием", () => {
  // Палец начал прокрутку прямо на кнопке «+»: touchend всё равно приходит на
  // кнопку, но добавлять полку или копию модуля по нему нельзя.
  assert.equal(isTapGesture({ start: at(100, 200), end: at(100, 260), scrolledDuringTouch: false }), false);
  assert.equal(isTapGesture({ start: at(100, 200), end: at(160, 200), scrolledDuringTouch: false }), false);
  assert.equal(isTapGesture({ start: at(100, 200), end: at(100, 200 - 60), scrolledDuringTouch: false }), false);
});

test("прокрутка во время касания отменяет нажатие даже без смещения пальца", () => {
  // Пальцем гасят инерцию разогнавшегося списка: палец стоит на месте, но
  // страница ещё едет — это остановка прокрутки, а не нажатие.
  assert.equal(isTapGesture({ start: at(100, 200), end: at(100, 200), scrolledDuringTouch: true }), false);
});

test("короткое касание на месте остаётся нажатием", () => {
  assert.equal(isTapGesture({ start: at(100, 200), end: at(100, 200), scrolledDuringTouch: false }), true);
  const edge = TAP_MOVE_TOLERANCE_PX;
  assert.equal(isTapGesture({ start: at(100, 200), end: at(100 + edge, 200 + edge), scrolledDuringTouch: false }), true, "допуск включительно");
  assert.equal(isTapGesture({ start: at(100, 200), end: at(100 + edge + 1, 200), scrolledDuringTouch: false }), false, "на пиксель дальше — уже прокрутка");
});

test("касание без координат не срабатывает", () => {
  assert.equal(isTapGesture({ start: null, end: at(100, 200), scrolledDuringTouch: false }), false);
  assert.equal(isTapGesture({ start: at(100, 200), end: null, scrolledDuringTouch: false }), false);
});
