const SELECTORS = {
  moduleStyle: "#module-style", modulePalette: "#module-palette", appearancePreview: "#appearance-preview",
  backCutToggle: "#back-cut-toggle", backCutPage: "#back-cut-page", backCutBack: "#back-cut-back",
  backCutPrint: "#back-cut-print", backCutContent: "#back-cut-content",
  batchDialog: "#batch-dialog", addBatch: "#add-batch", addBatchTop: "#add-batch-top",
  projectName: "#project-name", companyName: "#company-name", companyDescription: "#company-description",
  materialThickness: "#material-thickness", backPanelThickness: "#back-panel-thickness", backPanelInset: "#back-panel-inset",
  backPanelEnabled: "#back-panel-enabled", drawerSlideSystem: "#drawer-slide-system", drawerPageSlideSystem: "#drawer-page-slide-system",
  stripLength: "#strip-length", stripTrimEdge: "#strip-trim-edge", stripKerf: "#strip-kerf",
  nestingSheetWidth: "#nesting-sheet-width", nestingSheetLength: "#nesting-sheet-length", nestingToolDiameter: "#nesting-tool-diameter", nestingGroupSpacing: "#nesting-group-spacing",
  nestingMarginTop: "#nesting-margin-top", nestingMarginRight: "#nesting-margin-right", nestingMarginBottom: "#nesting-margin-bottom", nestingMarginLeft: "#nesting-margin-left",
  nestingLayoutMode: "#nesting-layout-mode", nestingAllowMixedDepths: "#nesting-allow-mixed-depths", nestingRotateSmallParts: "#nesting-rotate-small-parts", nestingFilters: "#nesting-filters", nestingFilterAll: "#nesting-filter-all",
  nestingGroupingMode: "#nesting-grouping-mode", nestingMaxGroupMembers: "#nesting-max-group-members",
  nestingLayerExternal: "#nesting-layer-external", nestingLayerSeparation: "#nesting-layer-separation", nestingLayerIndividual: "#nesting-layer-individual", nestingLayerDrilling: "#nesting-layer-drilling", nestingLayerLabels: "#nesting-layer-labels", nestingLayerSheet: "#nesting-layer-sheet",
  stripLayoutMode: "#strip-layout-mode", cutStripLayoutMode: "#cut-strip-layout-mode", mainApp: "#main-app",
  modulesList: "#modules-list", combinaOverviews: "#combina-overviews", bulkSelectedCount: "#bulk-selected-count", bulkField: "#bulk-field", bulkValue: "#bulk-value", bulkApply: "#bulk-apply", bulkClear: "#bulk-clear", bulkDelete: "#bulk-delete",
  moduleTemplateSelect: "#module-template-select", addFromTemplate: "#add-from-template", deleteTemplate: "#delete-template",
  addModule: "#add-module", addModuleTop: "#add-module-top", addModuleFab: "#add-module-fab", moduleModalCancel: "#module-modal-cancel", moduleModalAdvanced: "#module-modal-advanced", exportPdf: "#export-pdf",
  pdfModal: "#pdf-modal", pdfModalForm: "#pdf-modal-form", pdfModalClose: "#pdf-modal-close", pdfValidation: "#pdf-validation",
  labelPdf: "#label-pdf", saveProjectFile: "#save-project-file", openProjectFile: "#open-project-file", projectFileInput: "#project-file-input", resetProject: "#reset-project",
  moduleModal: "#module-modal", moduleModalForm: "#module-modal-form", moduleModalClose: "#module-modal-close",
  modalId: "#modal-id", modalType: "#modal-type", modalWidth: "#modal-width", modalHeight: "#modal-height", modalDepth: "#modal-depth", modalQty: "#modal-qty", modalShelves: "#modal-shelves", modalPartitions: "#modal-partitions",
  modalCheburashkaDirection: "#modal-cheburashka-direction", modalCheburashkaEar: "#modal-cheburashka-ear",
  labelModal: "#label-modal", labelModalForm: "#label-modal-form", labelModalClose: "#label-modal-close", labelCompanyName: "#label-company-name", labelCompanyDescription: "#label-company-description", labelProjectName: "#label-project-name", labelFormat: "#label-format",
  customDetailForm: "#custom-detail-form", customDetailName: "#custom-detail-name", customDetailGroup: "#custom-detail-group", customDetailWidth: "#custom-detail-width", customDetailHeight: "#custom-detail-height", customDetailQty: "#custom-detail-qty",
  detailGroupFilters: "#detail-group-filters", stripFilters: "#strip-filters", cutStripFilters: "#cut-strip-filters", backPanelsSection: "#back-panels-section",
  drawerWorkspaceToggle: "#drawer-workspace-toggle", drawerPage: "#drawer-page", drawerPageBack: "#drawer-page-back", drawerModuleList: "#drawer-module-list", drawerWorkspaceEditor: "#drawer-workspace-editor", drawerWorkspaceSummary: "#drawer-workspace-summary",
  shelfWorkspaceToggle: "#shelf-workspace-toggle", shelfPage: "#shelf-page", shelfPageBack: "#shelf-page-back", shelfModuleList: "#shelf-module-list", shelfWorkspaceEditor: "#shelf-workspace-editor",
  stripChecklistToggle: "#strip-checklist-toggle", stripMixerToggle: "#strip-mixer-toggle", stripMixerReset: "#strip-mixer-reset", cutPage: "#cut-page", cutPageBack: "#cut-page-back", cutPageContent: "#cut-page-content", nestingToggle: "#nesting-toggle", nestingPage: "#nesting-page", nestingPageBack: "#nesting-page-back", stripMixerPage: "#strip-mixer-page", stripMixerBack: "#strip-mixer-back", stripMixerUndo: "#strip-mixer-undo", stripMixerRedo: "#strip-mixer-redo", stripMixerSave: "#strip-mixer-save", stripMixerStatus: "#strip-mixer-status", stripMixerTabs: "#strip-mixer-tabs", stripMixerContent: "#strip-mixer-content", stripMixerBuffer: "#strip-mixer-buffer", stripMixerActionbar: "#strip-mixer-actionbar",
  detailsBody: "#details-body", warningsList: "#warnings-list", summaryGrid: "#summary-grid", stripSummary: "#strip-summary", stripComparison: "#strip-comparison", stripMaps: "#strip-maps",
  nestingSummary: "#nesting-summary", nestingLayouts: "#nesting-layouts", downloadNestingSvg: "#download-nesting-svg", downloadNestingSvgNoLines: "#download-nesting-svg-no-lines", downloadSheetPartsSvg: "#download-sheet-parts-svg", moduleCardTemplate: "#module-card-template"
};

export function collectElements(root = document) {
  return Object.fromEntries(Object.entries(SELECTORS).map(([name, selector]) => [name, root.querySelector(selector)]));
}

export function missingRequiredElements(elements) {
  return ["projectName", "modulesList", "addModule", "addModuleTop", "moduleCardTemplate"].filter((name) => !elements[name]);
}

export { SELECTORS };
