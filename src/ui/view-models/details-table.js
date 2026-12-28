import {
  DETAIL_GROUP_DRAWER,
  DETAIL_GROUP_HORIZONTAL,
  DETAIL_GROUP_LABELS,
  DETAIL_GROUP_OTHER,
  DETAIL_GROUP_VERTICAL
} from "../../config.js";

const normalizeGroup = (value) => [DETAIL_GROUP_VERTICAL, DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER, DETAIL_GROUP_OTHER].includes(value)
  ? value
  : DETAIL_GROUP_OTHER;
const isBackPanel = (item) => item?.source === "generated" && item?.partName === "Задняя стенка";
const filterKey = (item) => item?.source === "custom"
  ? "custom"
  : item?.partGroup === DETAIL_GROUP_DRAWER
    ? "drawer"
    : item?.partGroup === DETAIL_GROUP_VERTICAL ? "vertical" : "horizontal";

export function buildDetailsTableViewModel(items = [], options = {}) {
  const excluded = new Set((options.excludedDetailIds || []).map(String));
  const enabled = { vertical: true, horizontal: true, drawer: true, custom: true, ...(options.detailGroupEnabled || {}) };
  const overrides = options.detailOverrides || {};
  const usableLength = Math.max(0, Number(options.usableLength_mm) || 0);
  const toRow = (item) => {
    const backPanel = isBackPanel(item);
    const group = normalizeGroup(item.partGroup);
    const groupEnabled = backPanel || enabled[filterKey(item)] !== false;
    const cutLength = [DETAIL_GROUP_HORIZONTAL, DETAIL_GROUP_DRAWER].includes(group) ? item.width_mm : item.height_mm;
    const overridden = item.source === "generated" && Boolean(overrides[item.id]);
    return {
      id: String(item.id),
      moduleId: String(item.moduleId),
      partName: String(item.partName),
      width_mm: item.width_mm,
      height_mm: item.height_mm,
      qty: item.qty,
      group,
      groupLabel: DETAIL_GROUP_LABELS[group] || DETAIL_GROUP_LABELS[DETAIL_GROUP_OTHER],
      groupClass: `part-${group}`,
      groupEnabled,
      checked: !excluded.has(String(item.id)),
      included: !excluded.has(String(item.id)) && groupEnabled,
      source: item.source,
      overridden,
      backPanel,
      validation: !backPanel && cutLength > usableLength ? `Размер реза превышает ${usableLength} мм` : ""
    };
  };
  const rows = items.map(toRow);
  const regularRows = rows.filter((row) => !row.backPanel);
  const backPanelRows = rows.filter((row) => row.backPanel);
  return {
    empty: regularRows.length === 0,
    regularRows,
    backPanelRows,
    backPanelsQty: backPanelRows.reduce((sum, row) => sum + row.qty, 0)
  };
}
