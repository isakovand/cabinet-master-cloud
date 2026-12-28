import test from "node:test";
import assert from "node:assert/strict";
import { selectWorkspaceModule } from "../src/domain/workspace-selection.js";
import { buildDrawerWorkspaceViewModel, renderDrawerWorkspaceFeature } from "../src/ui/features/drawer-workspace.js";

const modules=[{id:"m1",type:"cabinet"},{id:"m2",type:"cabinet"},{id:"corner",type:"cheburashka"}];
test("legacy selection follows last visible workspace and remains shared through navigation",()=>{
  const state={modules,activePage:"shelves",shelfActiveModuleId:"m2",drawerActiveModuleId:"m1"};
  assert.equal(selectWorkspaceModule(state),"m2");
  state.activePage="drawers";
  assert.equal(selectWorkspaceModule(state),"m2");
  assert.equal(selectWorkspaceModule(state,"m1"),"m1");
  state.activePage="shelves";
  assert.equal(selectWorkspaceModule(state),"m1");
  assert.equal(state.drawerActiveModuleId,state.shelfActiveModuleId);
});
test("drawer side selection is preferred on legacy drawer project and falls back when removed",()=>{
  const state={modules,activePage:"drawers",shelfActiveModuleId:"m2",drawerActiveModuleId:"corner"};
  assert.equal(selectWorkspaceModule(state),"corner");
  state.modules=modules.slice(0,2);
  assert.equal(selectWorkspaceModule(state),"m1");
  state.modules=[];
  assert.equal(selectWorkspaceModule(state),"");
  assert.equal(state.shelfActiveModuleId,"");
});
test("unsupported selected cabinet stays visible in drawers without editable controls",()=>{
  const model=buildDrawerWorkspaceViewModel({modules,activeModuleId:"corner"});
  assert.equal(model.activeModuleId,"corner");
  assert.equal(model.activeModule.unsupported,true);
  const moduleListHost={querySelectorAll:()=>[]};
  const editorHost={querySelectorAll:()=>[],querySelector:()=>null};
  renderDrawerWorkspaceFeature({moduleListHost,editorHost,model});
  assert.match(editorHost.innerHTML,/corner/);
  assert.match(editorHost.innerHTML,/ящики не предусмотрены/);
  assert.doesNotMatch(editorHost.innerHTML,/data-drawer-add/);
});
