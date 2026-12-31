export const STORAGE_KEY = "cabphp-state-v2";
export const STORAGE_BACKUP_KEY = "cabphp-state-v2:legacy-backup";
export const PROJECT_FILE_TYPE = "cabphp-project";
export const PROJECT_FILE_VERSION = 2;
export const APP_VERSION = "2.0.0";

export const STRIP_LAYOUT_MODE_EFFICIENT = "efficient";
export const STRIP_LAYOUT_MODE_GROUPED = "grouped";
export const STRIP_LAYOUT_MODE_STRICT = "strict";
/** Ножки нижнего модуля: высота и ширина, с которой добавляется третья по центру. */
export const LEG_HEIGHT_MM = 100;
export const LEG_CENTER_MIN_WIDTH_MM = 700;

export const NESTING_LAYOUT_COLUMNS = "columns";
export const NESTING_LAYOUT_FREE = "free";
export const NESTING_GROUPING_OFF = "off";
export const NESTING_GROUPING_PAIRS = "pairs";
export const NESTING_GROUPING_AUTO = "auto";

export const DEFAULTS = {
  projectName: "Новый шкаф",
  materialThickness_mm: 16.5,
  backPanelThickness_mm: 5,
  backPanelInset_mm: 2,
  backPanelEnabled: true,
  drawerSlideSystem: "grass",
  label: {
    companyName: "COMPANY NAME",
    companyDescription: "COMPANY DESCRIPTION",
    format: "100x100"
  },
  strip: {
    length_mm: 2440,
    trimEdge_mm: 10,
    kerf_mm: 4,
    layoutMode: STRIP_LAYOUT_MODE_GROUPED,
    filters: {
      vertical: true,
      horizontal: true,
      custom: true,
      shelves: true,
      partitions: true,
      drawerBottoms: true,
      drawerRears: true
    }
  },
  nesting: {
    sheetWidth_mm: 1220,
    sheetLength_mm: 2440,
    toolDiameter_mm: 5,
    groupSpacing_mm: 5,
    marginTop_mm: 30,
    marginRight_mm: 30,
    marginBottom_mm: 30,
    marginLeft_mm: 30,
    layoutMode: NESTING_LAYOUT_COLUMNS,
    allowMixedDepths: true,
    depthTolerance_mm: 15,
    rotateSmallParts: true,
    groupingMode: NESTING_GROUPING_OFF,
    maxGroupMembers: 4,
    exportLayers: {
      sheetBoundary: true,
      externalContours: true,
      separationLines: true,
      individualContours: false,
      drilling: true,
      labels: false
    },
    filters: {
      vertical: true,
      horizontal: true,
      custom: true,
      shelves: true,
      partitions: true,
      drawerBottoms: true,
      drawerRears: true
    }
  }
};

export const DETAIL_GROUP_VERTICAL = "vertical";
export const DETAIL_GROUP_HORIZONTAL = "horizontal";
export const DETAIL_GROUP_OTHER = "other";
export const DETAIL_GROUP_DRAWER = "drawer";

export const DETAIL_GROUP_LABELS = {
  [DETAIL_GROUP_VERTICAL]: "Вертикаль",
  [DETAIL_GROUP_HORIZONTAL]: "Горизонталь",
  [DETAIL_GROUP_DRAWER]: "Ящики",
  [DETAIL_GROUP_OTHER]: "Другое"
};

export const MODULE_TYPE_CABINET = "cabinet";
export const MODULE_TYPE_SINK = "sink";
export const MODULE_TYPE_INDUCTION = "induction";
export const MODULE_TYPE_CHEBURASHKA = "cheburashka";

export const MODULE_TYPE_LABELS = {
  [MODULE_TYPE_CABINET]: "Шкаф",
  [MODULE_TYPE_SINK]: "Мойка",
  [MODULE_TYPE_INDUCTION]: "Индукция",
  [MODULE_TYPE_CHEBURASHKA]: "Чебурашка"
};

export const MODULE_TYPE_RAIL_HEIGHTS_MM = {
  [MODULE_TYPE_SINK]: 120,
  [MODULE_TYPE_INDUCTION]: 50
};

export const CHEBURASHKA_DIRECTION_LEFT = "left";
export const CHEBURASHKA_DIRECTION_RIGHT = "right";
export const DEFAULT_CHEBURASHKA_EAR_MM = 50;
export const DRAWER_SLIDE_DTC = "dtc";
export const DRAWER_SLIDE_LENGTHS_MM = Object.freeze([300, 350, 400, 450, 500, 550, 600]);
export const DRAWER_SLIDE_GRASS = "grass";
export const DRAWER_SLIDE_BLUM_TANDEM = "blum_tandem";
export const DRAWER_TYPE_REAR_300 = "rear300";
export const DRAWER_TYPE_BLUM_TANDEM = "blum_tandem";
export const DEFAULT_SHELF_HOLE_EDGE_MM = 37;
export const SHELF_HOLE_VERTICAL_OFFSET_MM = 32;
export const SHELF_HOLE_DIAMETER_MM = 5;
export const DEFAULT_MODULE_DIMENSIONS_MM = {
  width: 600,
  height: 780,
  depth: 580
};

// Толщины, которые предлагаются кнопками для щитов и закрывных планок.
export const TRIM_THICKNESSES = Object.freeze([16.5, 17, 18]);
