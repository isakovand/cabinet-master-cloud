export function createRenderController({ save, syncProjectFields, renderModules, refreshCalculatedViews }) {
  return function render() {
    save();
    syncProjectFields();
    renderModules();
    refreshCalculatedViews();
  };
}
