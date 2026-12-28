import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { calculateBaseDetails } from "../src/domain/details.js";
import { normalizeProject } from "../src/domain/project.js";
import { buildShelfWorkspaceViewModel } from "../src/ui/features/shelf-workspace.js";

const modules = ["cabinet", "sink", "induction", "cheburashka"].map((type, index) => ({
  id: `m${index + 1}`, type, width_mm: 600, height_mm: 780, depth_mm: 580,
  qty: 1, shelves_count: index + 1, shelfGuides: Array.from({ length: index }, (_, guide) => ({ id: `g${guide}` }))
}));

test("prisadka lists every module in one horizontal workspace and selects the requested module", () => {
  const model = buildShelfWorkspaceViewModel({ modules, activeModuleId: "m3", getTypeLabel: (type) => type });
  assert.equal(model.modules.length, 4);
  assert.equal(model.activeModule.id, "m3");
  assert.equal(model.modules.find((module) => module.id === "m3").active, true);
  assert.deepEqual(model.modules.map((module) => module.shelvesCount), [1, 2, 3, 4]);
});

test("shelves in every module type survive normalization and affect calculated details", () => {
  const project = normalizeProject({ materialThickness_mm: 16, modules });
  assert.deepEqual(project.modules.map((module) => module.shelves_count), [1, 2, 3, 4]);
  const shelfItems = calculateBaseDetails(project).items.filter((item) => item.partName === "Полка");
  assert.deepEqual(shelfItems.map((item) => [item.moduleId, item.qty]), [["m1", 1], ["m2", 2], ["m3", 3], ["m4", 4]]);
});

test("prisadka module rail supports horizontal touch scrolling without trapping vertical page scrolling", async () => {
  const css = await readFile(new URL("../assets/css/components.css", import.meta.url), "utf8");
  const rule = css.match(/\.shelf-module-list\s*\{([^}]+)\}/)?.[1] || "";
  assert.match(rule, /overflow-x:\s*auto/);
  assert.match(rule, /touch-action:\s*pan-x pan-y/);
  assert.match(css, /body\.is-shelf-page/);
});
