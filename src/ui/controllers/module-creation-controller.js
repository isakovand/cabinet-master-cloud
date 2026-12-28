import { bindModuleBatch } from "./module-batch.js";

export function bindModuleCreationController({ elements, state, helpers, render, nextFrame }) {
  const updateTypeFields = () => {
    const type = helpers.normalizeModuleType(elements.modalType?.value);
    const interiorEnabled = helpers.moduleSupportsInterior(type);
    const shelvesEnabled = helpers.moduleSupportsShelves?.(type) ?? interiorEnabled;
    elements.moduleModal?.querySelectorAll("[data-modal-shelves-field]").forEach((field) => {
      field.hidden = !shelvesEnabled;
    });
    elements.moduleModal?.querySelectorAll("[data-modal-interior-field]").forEach((field) => {
      field.hidden = !interiorEnabled;
    });
    elements.moduleModal?.querySelectorAll("[data-modal-cheburashka-field]").forEach((field) => {
      field.hidden = type !== helpers.cheburashkaType;
    });
    if (!interiorEnabled) {
      elements.modalPartitions.value = 0;
    }
    if (!shelvesEnabled) elements.modalShelves.value = 0;
    // Поля чебурашки живут в свёрнутом «Дополнительно» — раскрываем его, иначе
    // выбранный тип требует значений, которых не видно.
    if (type === helpers.cheburashkaType && elements.moduleModalAdvanced) elements.moduleModalAdvanced.open = true;
  };

  const referenceModule = () => state.modules.length
      ? helpers.sanitizeModule(state.modules[0], 0)
      : helpers.createDefaultModule(0, null);
  const open = () => {
    const reference = referenceModule();
    elements.modalId.value = helpers.createNextModuleId(state.modules);
    elements.modalType.value = helpers.cabinetType;
    elements.modalWidth.value = reference.width_mm;
    elements.modalHeight.value = reference.height_mm;
    elements.modalDepth.value = reference.depth_mm;
    elements.modalQty.value = 1;
    elements.modalShelves.value = 0;
    elements.modalPartitions.value = reference.partitions_count;
    elements.modalCheburashkaDirection.value = helpers.cheburashkaRight;
    elements.modalCheburashkaEar.value = helpers.defaultCheburashkaEarMm;
    updateTypeFields();
    // Каждое открытие начинается с короткой формы: габариты и полки.
    if (elements.moduleModalAdvanced) elements.moduleModalAdvanced.open = false;
    elements.moduleModal.hidden = false;
  };

  const close = () => {
    elements.moduleModal.hidden = true;
  };

  function insertModules(modules) {
    state.modules = [...modules, ...state.modules];
    render();
    nextFrame(() => {
      elements.modulesList.querySelectorAll(".module-card")[0]?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    });
  }

  bindModuleBatch({ elements, state, referenceModule, insertModules, sanitizeModule: helpers.sanitizeModule });

  elements.addModule.addEventListener("click", open);
  elements.addModuleTop.addEventListener("click", open);
  elements.addModuleFab?.addEventListener("click", open);
  elements.moduleModalClose?.addEventListener("click", close);
  elements.moduleModalCancel?.addEventListener("click", close);
  const chooseCombina = () => {
    if (elements.modalType?.value !== "combina" || !helpers.openCombina) return false;
    close();
    helpers.openCombina();
    return true;
  };
  elements.modalType?.addEventListener("change", () => { if (!chooseCombina()) updateTypeFields(); });
  elements.moduleModalForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (chooseCombina()) return;
    const nextModule = helpers.sanitizeModule({
      id: elements.modalId.value || helpers.createNextModuleId(state.modules),
      type: elements.modalType.value,
      width_mm: elements.modalWidth.value,
      height_mm: elements.modalHeight.value,
      depth_mm: elements.modalDepth.value,
      qty: elements.modalQty.value,
      shelves_count: elements.modalShelves.value,
      partitions_count: elements.modalPartitions.value,
      cheburashkaDirection: elements.modalCheburashkaDirection.value,
      cheburashkaEar_mm: elements.modalCheburashkaEar.value,
      shelfGaps_mm: [],
      shelfGapLocks: []
    }, 0);
    nextModule.id = elements.modalId.value || helpers.createNextModuleId(state.modules);
    close();
    insertModules([nextModule]);
  });

  return { open, close, updateTypeFields };
}
