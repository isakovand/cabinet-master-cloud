import { DETAIL_GROUP_HORIZONTAL } from "../../config.js";
import { clampNumber, nonNegativeInteger, round1 } from "../../utils.js";

export function bindCustomDetailController({ elements, state, helpers, save, refresh }) {
  elements.customDetailForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const width = round1(Math.max(0, clampNumber(elements.customDetailWidth?.value, 0)));
    const height = round1(Math.max(0, clampNumber(elements.customDetailHeight?.value, 0)));
    const qty = Math.max(1, nonNegativeInteger(elements.customDetailQty?.value, 1));
    if (width <= 0 || height <= 0) {
      helpers.setInputError(elements.customDetailWidth, width <= 0 ? "Укажите ширину" : "");
      helpers.setInputError(elements.customDetailHeight, height <= 0 ? "Укажите высоту" : "");
      return;
    }
    const usableLength = Math.max(0, state.strip.length_mm - state.strip.trimEdge_mm * 2);
    const cutLength = elements.customDetailGroup.value === DETAIL_GROUP_HORIZONTAL ? width : height;
    if (cutLength > usableLength) {
      const target = elements.customDetailGroup.value === DETAIL_GROUP_HORIZONTAL
        ? elements.customDetailWidth : elements.customDetailHeight;
      helpers.setInputError(target, `Превышает полезную длину ${usableLength} мм`);
      return;
    }
    helpers.setInputError(elements.customDetailWidth, "");
    helpers.setInputError(elements.customDetailHeight, "");
    state.customDetails = Array.isArray(state.customDetails) ? state.customDetails : [];
    state.customDetails.push(helpers.sanitizeCustomDetail({
      id: helpers.createCustomDetailId(),
      moduleId: "ручная",
      partName: elements.customDetailName?.value || "Одиночная деталь",
      partGroup: elements.customDetailGroup?.value || DETAIL_GROUP_HORIZONTAL,
      width_mm: width,
      height_mm: height,
      qty,
      material: helpers.materialLabel("ЛДСП", state.materialThickness_mm)
    }, state.customDetails.length));
    elements.customDetailForm.reset();
    if (elements.customDetailGroup) elements.customDetailGroup.value = DETAIL_GROUP_HORIZONTAL;
    save();
    refresh();
  });
}
