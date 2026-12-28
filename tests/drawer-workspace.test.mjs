import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  DETAIL_GROUP_DRAWER,
  MODULE_TYPE_CABINET,
  MODULE_TYPE_CHEBURASHKA,
  MODULE_TYPE_INDUCTION,
  MODULE_TYPE_SINK
} from "../src/config.js";
import { calculateBaseDetails, calculateDrawerParts } from "../src/domain/details.js";
import { defaultDrawerSlideLength, moduleSupportsDrawers, normalizeProject } from "../src/domain/project.js";

test("длина новой направляющей строго меньше рабочей глубины", () => {
  for (const type of [MODULE_TYPE_CABINET, MODULE_TYPE_SINK]) {
    for (const [depth, expected] of [[550, 500], [450, 400], [580, 550], [500, 450], [600, 550], [650, 600], [320, 300], [300, null], [250, null]]) {
      assert.equal(defaultDrawerSlideLength(type, depth), expected);
      assert.equal(defaultDrawerSlideLength(type, depth - 5), expected);
    }
  }
});

test("под индукцию по умолчанию до 500 мм с учётом доступного места", () => {
  for (const [depth, expected] of [[650, 500], [580, 500], [545, 500], [500, 450], [450, 400], [300, null]]) {
    assert.equal(defaultDrawerSlideLength(MODULE_TYPE_INDUCTION, depth), expected);
  }
});
import { buildDrawerWorkspaceViewModel, renderDrawerWorkspaceFeature, supportsDrawerWorkspace } from "../src/ui/features/drawer-workspace.js";

function module(type, id, drawers = [{ id: `${id}-drawer`, depth_mm: 500, type: "low", qty: 1 }]) {
  return { id, type, width_mm: 600, height_mm: 780, depth_mm: 580, qty: 1, drawers };
}

test("cabinet, sink and induction modules retain drawers while cheburashka does not", () => {
  const project = normalizeProject({
    modules: [
      module(MODULE_TYPE_CABINET, "cabinet"),
      module(MODULE_TYPE_SINK, "sink"),
      module(MODULE_TYPE_INDUCTION, "induction"),
      module(MODULE_TYPE_CHEBURASHKA, "corner")
    ]
  });

  assert.equal(moduleSupportsDrawers(project.modules[0]), true);
  assert.equal(moduleSupportsDrawers(project.modules[1]), true);
  assert.equal(moduleSupportsDrawers(project.modules[2]), true);
  assert.equal(moduleSupportsDrawers(project.modules[3]), false);
  assert.deepEqual(project.modules.map((entry) => entry.drawers.length), [1, 1, 1, 0]);
});

test("sink and induction drawers contribute calculated details", () => {
  const project = normalizeProject({
    modules: [module(MODULE_TYPE_SINK, "sink"), module(MODULE_TYPE_INDUCTION, "induction")]
  });
  const drawerItems = calculateBaseDetails(project).items.filter((item) => item.partGroup === DETAIL_GROUP_DRAWER);

  assert.deepEqual(drawerItems.map((item) => item.moduleId), ["sink", "sink", "induction", "induction"]);
  assert.deepEqual(drawerItems.map((item) => item.partName), [
    "Дно ящика 1", "Задняя деталь ящика 1",
    "Дно ящика 1", "Задняя деталь ящика 1"
  ]);
});

test("drawer workspace contains only supported modules and activates the requested one", () => {
  const modules = [
    module(MODULE_TYPE_CABINET, "cabinet", []),
    module(MODULE_TYPE_SINK, "sink"),
    module(MODULE_TYPE_INDUCTION, "induction", [{ id: "a", depth_mm: 450, type: "high", qty: 2 }]),
    module(MODULE_TYPE_CHEBURASHKA, "corner")
  ];
  const model = buildDrawerWorkspaceViewModel({
    modules,
    activeModuleId: "induction",
    slideSystem: "dtc",
    slideLabel: "DTC",
    getTypeLabel: (type) => type,
    calculateParts: calculateDrawerParts
  });

  assert.deepEqual(modules.map(supportsDrawerWorkspace), [true, true, true, false]);
  assert.deepEqual(model.modules.map((entry) => entry.id), ["cabinet", "sink", "induction"]);
  assert.equal(model.activeModuleId, "induction");
  assert.equal(model.activeModule.drawers[0].calculated.rearHeight, 148);
  assert.deepEqual(model.modules.map(m => m.drawersCount), [0, 1, 2]);
  assert.equal(model.totalDrawers, 3);
});

test("две позиции дают три ящика на шкаф, копии шкафа учитываются один раз", () => {
  const cabinet = module(MODULE_TYPE_CABINET, "M1", [
    {id: "a", type: "high", depth_mm: 500, qty: 2},
    {id: "b", type: "low", depth_mm: 500, qty: 1}
  ]);
  for (const qty of [1, 2]) {
    const modules = [{...cabinet, qty}];
    const model = buildDrawerWorkspaceViewModel({modules, calculateParts: calculateDrawerParts});
    assert.equal(model.modules[0].drawersCount, 3);
    assert.equal(model.activeModule.drawers.length, 2);
    assert.equal(model.totalDrawers, 3 * qty);
    const moduleListHost = {querySelectorAll: () => []};
    const editorHost = {querySelectorAll: () => [], querySelector: () => null};
    renderDrawerWorkspaceFeature({moduleListHost, editorHost, model});
    assert.match(moduleListHost.innerHTML, /<b>3<\/b><small>ящика<\/small>/);
    assert.match(editorHost.innerHTML, /Дно 548×471 · 2 шт/);
    const parts = calculateBaseDetails({modules}).items.filter(p => p.partGroup === DETAIL_GROUP_DRAWER);
    assert.deepEqual(parts.map(p => p.qty), [2*qty, 2*qty, qty, qty]);
  }
});

test("mobile drawer module list is an explicit touch-scrollable horizontal rail", async () => {
  const css = await readFile(new URL("../assets/css/components.css", import.meta.url), "utf8");
  const mobileBlock = css.slice(css.lastIndexOf("@media (max-width: 680px)"));
  const drawerListRule = mobileBlock.match(/\.drawer-module-list\s*\{([^}]+)\}/)?.[1] || "";
  const drawerItemRule = mobileBlock.match(/\.drawer-module-item\s*\{([^}]+)\}/)?.[1] || "";
  const drawerRowRule = mobileBlock.match(/\.drawer-workspace-row\s*\{([^}]+)\}/)?.[1] || "";

  assert.match(drawerListRule, /display:\s*flex/);
  assert.match(drawerListRule, /overflow-x:\s*auto/);
  assert.match(drawerListRule, /touch-action:\s*pan-x pan-y/);
  assert.match(drawerItemRule, /flex:\s*0 0/);
  assert.match(drawerItemRule, /touch-action:\s*pan-x pan-y/);
  assert.match(mobileBlock, /\.drawer-workspace-editor\s*\{[^}]*overflow:\s*visible/);
  assert.match(drawerRowRule, /touch-action:\s*pan-y/);
});

test("workspaces use a bounded preview slot for ordinary and combined cabinets",async()=>{
  const {buildShelfWorkspaceViewModel,renderShelfWorkspaceFeature}=await import("../src/ui/features/shelf-workspace.js");
  const modules=[module(MODULE_TYPE_CABINET,"short",[]),{...module(MODULE_TYPE_CABINET,"tall",[]),height_mm:2800},{...module(MODULE_TYPE_CABINET,"combo",[]),height_mm:2500}];
  const svg='<svg class="module-iso" viewBox="0 0 100 1500"></svg>';
  const thumbnail=m=>m.id==="combo"?`<span class="combina-preview-pair"><span class="combina-part-view">${svg}</span><span class="combina-location"><small>В изделии</small><svg class="combina-mini"></svg></span></span>`:svg;
  for(const [build,render] of [[buildDrawerWorkspaceViewModel,renderDrawerWorkspaceFeature],[buildShelfWorkspaceViewModel,renderShelfWorkspaceFeature]]){
    const list={querySelectorAll:()=>[]},editor={querySelectorAll:()=>[],querySelector:()=>null};
    render({moduleListHost:list,editorHost:editor,model:build({modules,thumbnail})});
    assert.equal((list.innerHTML.match(/class="workspace-module-preview"/g)||[]).length,3);
    assert.match(list.innerHTML,/workspace-module-preview"><span class="combina-preview-pair"/);
    assert.match(list.innerHTML,/workspace-module-dimensions">600 × 2800 × 580 мм/);
  }
  const css=await readFile(new URL("../assets/css/v2.css",import.meta.url),"utf8");
  assert.match(css,/workspace-module-preview\s*\{[^}]*grid-template-rows:96px/);
  assert.match(css,/workspace-module-preview > svg\.module-iso\s*\{[^}]*height:96px/);
  assert.match(css,/\.shelf-module-list,\.drawer-module-list\s*\{\s*align-items:start/);
});
