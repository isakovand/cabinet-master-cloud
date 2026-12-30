export function bindWorkspaceNavigationController({ elements, state, save, refresh, updateVisibility, scrollToTop, scrollToStripMaps, beforeOpenCut, beforePrintBacks }) {
  const open = (page) => {
    state.activePage = page;
    save();
    refresh();
    scrollToTop();
  };
  const close = () => {
    state.activePage = "main";
    save();
    updateVisibility();
    (scrollToStripMaps || scrollToTop)();
  };
  const closeDrawers = () => {
    state.activePage = "main";
    save();
    updateVisibility();
    scrollToTop();
  };

  elements.drawerWorkspaceToggle?.addEventListener("click", () => open("drawers"));
  elements.drawerPageBack?.addEventListener("click", closeDrawers);
  elements.shelfWorkspaceToggle?.addEventListener("click", () => open("shelves"));
  elements.shelfPageBack?.addEventListener("click", closeDrawers);

  elements.stripChecklistToggle?.addEventListener("click", () => {
    if (beforeOpenCut?.() === false) return;
    open("cut");
  });
  elements.cutPageBack?.addEventListener("click", close);
  elements.backCutToggle?.addEventListener("click", () => open("backs"));
  elements.backCutBack?.addEventListener("click", close);
  elements.backCutPrint?.addEventListener("click", () => {
    if (beforePrintBacks?.() !== false) window.print();
  });
  elements.nestingToggle?.addEventListener("click", () => open("nesting"));
  elements.nestingPageBack?.addEventListener("click", close);

  return { open, close, closeDrawers };
}
