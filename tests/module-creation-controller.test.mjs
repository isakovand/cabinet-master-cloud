import assert from "node:assert/strict";
import test from "node:test";
import { calculateBaseDetails } from "../src/domain/details.js";
import { bindModuleCreationController } from "../src/ui/controllers/module-creation-controller.js";
import { createEventElement } from "./helpers/dom-harness.mjs";

function createElements() {
  const interiorFields = [{ hidden: false }, { hidden: false }];
  const shelfFields = [{ hidden: false }];
  const cheburashkaFields = [{ hidden: true }, { hidden: true }];
  const card = { scrollIntoViewCalls: [], scrollIntoView(options) { this.scrollIntoViewCalls.push(options); } };
  return {
    addModule: createEventElement(), addModuleTop: createEventElement(), addModuleFab: createEventElement(),
    moduleModalClose: createEventElement(), moduleModalCancel: createEventElement(),
    moduleModalAdvanced: { open: true },
    moduleModalForm: createEventElement(), modalType: createEventElement({ value: "cabinet" }),
    modalId: createEventElement(), modalWidth: createEventElement(), modalHeight: createEventElement(),
    modalDepth: createEventElement(), modalQty: createEventElement(), modalShelves: createEventElement(),
    modalPartitions: createEventElement(), modalCheburashkaDirection: createEventElement(),
    modalCheburashkaEar: createEventElement(),
    moduleModal: {
      hidden: true,
      querySelectorAll(selector) {
        if (selector === "[data-modal-interior-field]") return interiorFields;
        if (selector === "[data-modal-shelves-field]") return shelfFields;
        return cheburashkaFields;
      }
    },
    modulesList: { querySelectorAll: () => [card] },
    card,
    interiorFields,
    shelfFields,
    cheburashkaFields
  };
}

const helpers = {
  cabinetType: "cabinet", cheburashkaType: "cheburashka", cheburashkaRight: "right",
  defaultCheburashkaEarMm: 50,
  normalizeModuleType: (value) => value || "cabinet",
  moduleSupportsInterior: (type) => type === "cabinet",
  moduleSupportsShelves: () => true,
  createNextModuleId: (modules) => `m${modules.length + 1}`,
  createDefaultModule: () => ({ width_mm: 600, height_mm: 780, depth_mm: 580, shelves_count: 2, partitions_count: 0 }),
  sanitizeModule: (module) => ({
    ...module,
    width_mm: Number(module.width_mm), height_mm: Number(module.height_mm), depth_mm: Number(module.depth_mm),
    qty: Number(module.qty), shelves_count: Number(module.shelves_count), partitions_count: Number(module.partitions_count)
  })
};

test("real add-module click and submit events create repeatable persisted state", () => {
  const elements = createElements();
  const state = { modules: [] };
  let renders = 0;
  bindModuleCreationController({
    elements, state, helpers,
    render: () => { renders += 1; },
    nextFrame: (callback) => callback()
  });

  elements.addModuleTop.dispatch("click");
  assert.equal(elements.moduleModal.hidden, false);
  assert.equal(elements.modalId.value, "m1");
  assert.equal(elements.modalWidth.value, 600);
  const firstSubmit = elements.moduleModalForm.dispatch("submit");
  assert.equal(firstSubmit.defaultPrevented, true);
  assert.equal(elements.moduleModal.hidden, true);
  assert.deepEqual(state.modules.map((module) => module.id), ["m1"]);

  elements.addModule.dispatch("click");
  assert.equal(elements.modalId.value, "m2");
  elements.modalWidth.value = "700";
  elements.moduleModalForm.dispatch("submit");
  assert.deepEqual(state.modules.map((module) => [module.id, module.width_mm]), [["m2", 700], ["m1", 600]]);
  assert.equal(renders, 2);
  assert.equal(elements.card.scrollIntoViewCalls.length, 2);
});

test("UI click path creates a sink with top rails and without a roof", () => {
  const elements = createElements();
  const state = { modules: [] };
  bindModuleCreationController({ elements, state, helpers, render: () => {}, nextFrame: (callback) => callback() });

  elements.addModuleTop.dispatch("click");
  elements.modalType.value = "sink";
  elements.moduleModalForm.dispatch("submit");

  const details = calculateBaseDetails({ materialThickness_mm: 16.5, modules: state.modules }).items;
  const bottom = details.find((item) => item.partName === "Дно");
  const rail = details.find((item) => item.partName === "Планка верхняя");
  assert.equal(state.modules[0].type, "sink");
  assert.equal(details.some((item) => item.partName === "Крыша"), false);
  assert.deepEqual([rail.width_mm, rail.height_mm, rail.qty], [bottom.width_mm, 120, 2]);
});

test("UI click path creates induction with three 50 mm rails and without a roof", () => {
  const elements = createElements();
  const state = { modules: [] };
  bindModuleCreationController({ elements, state, helpers, render: () => {}, nextFrame: (callback) => callback() });

  elements.addModuleTop.dispatch("click");
  elements.modalType.value = "induction";
  elements.moduleModalForm.dispatch("submit");

  const details = calculateBaseDetails({ materialThickness_mm: 16.5, modules: state.modules }).items;
  const bottom = details.find((item) => item.partName === "Дно");
  const rail = details.find((item) => item.partName === "Планка верхняя");
  assert.equal(state.modules[0].type, "induction");
  assert.equal(details.some((item) => item.partName === "Крыша"), false);
  assert.deepEqual([rail.width_mm, rail.height_mm, rail.qty], [bottom.width_mm, 50, 3]);
});

test("плавающая кнопка открывает то же окно, а «Отмена» закрывает его без изменений", () => {
  const elements = createElements();
  const state = { modules: [] };
  bindModuleCreationController({ elements, state, helpers, render: () => {}, nextFrame: (fn) => fn() });

  // Кнопка в шапке на телефоне уезжает вверх вместе со страницей, поэтому у
  // окна появилась вторая точка входа — она обязана вести себя так же.
  elements.addModuleFab.dispatch("click");
  assert.equal(elements.moduleModal.hidden, false);
  assert.equal(elements.modalId.value, "m1", "поля заполняются так же, как из шапки");

  elements.moduleModalCancel.dispatch("click");
  assert.equal(elements.moduleModal.hidden, true);
  assert.deepEqual(state.modules, [], "отмена не создаёт модуль");
});

test("окно открывается с короткой формой, а для чебурашки раскрывает «Дополнительно»", () => {
  const elements = createElements();
  const state = { modules: [] };
  bindModuleCreationController({ elements, state, helpers, render: () => {}, nextFrame: (fn) => fn() });

  elements.moduleModalAdvanced.open = true;
  elements.addModule.dispatch("click");
  assert.equal(elements.moduleModalAdvanced.open, false, "каждое открытие начинается с габаритов и полок");

  // Направление и размер ушек лежат в «Дополнительно» — выбрав чебурашку,
  // пользователь обязан их увидеть.
  elements.modalType.value = "cheburashka";
  elements.modalType.dispatch("change");
  assert.equal(elements.moduleModalAdvanced.open, true);
});

test("новый шкаф не наследует полки первого модуля",()=>{
  const elements=createElements();
  const state={modules:[{id:"old",width_mm:600,height_mm:720,depth_mm:580,shelves_count:4}]};
  bindModuleCreationController({elements,state,helpers,render:()=>{},nextFrame:fn=>fn()});
  elements.addModule.dispatch("click");
  assert.equal(Number(elements.modalShelves.value),0);
  elements.moduleModalForm.dispatch("submit");
  assert.equal(state.modules[0].shelves_count,0);
  assert.equal(state.modules[1].shelves_count,4);
});

test("selecting Комбина in the real add-module selector opens the combined editor without inserting a dummy module",()=>{
  const elements=createElements();const state={modules:[]};
  let opens=0;
  bindModuleCreationController({elements,state,helpers:{...helpers,openCombina:()=>{opens++}},render:()=>{},nextFrame:fn=>fn()});
  elements.addModule.dispatch("click");
  elements.modalType.value="combina";
  elements.modalType.dispatch("change");
  assert.equal(elements.moduleModal.hidden,true);
  assert.equal(opens,1);
  assert.deepEqual(state.modules,[]);
});
