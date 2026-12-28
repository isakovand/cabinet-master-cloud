// Legacy projects stored two independent module IDs. Prefer the workspace
// that was visible when the user last worked, then keep both aliases equal.
export function selectWorkspaceModule(state, preferredId) {
  const modules = state.modules || [];
  const ids = new Set(modules.map(m => m.id));
  const legacy = state.activePage === "drawers"
    ? [state.drawerActiveModuleId, state.shelfActiveModuleId]
    : [state.shelfActiveModuleId, state.drawerActiveModuleId];
  const id = [preferredId, ...legacy, modules[0]?.id].find(value => ids.has(value)) || "";
  state.drawerActiveModuleId = id;
  state.shelfActiveModuleId = id;
  return id;
}
