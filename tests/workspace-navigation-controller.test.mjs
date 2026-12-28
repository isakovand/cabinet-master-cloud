import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { bindWorkspaceNavigationController } from "../src/ui/controllers/workspace-navigation-controller.js";
import { SELECTORS } from "../src/ui/elements.js";
import { createEventElement } from "./helpers/dom-harness.mjs";

test("element registry exposes the nesting navigation button", () => {
  assert.equal(SELECTORS.nestingToggle, "#nesting-toggle");
  assert.equal(SELECTORS.drawerWorkspaceToggle, "#drawer-workspace-toggle");
  assert.equal(SELECTORS.shelfWorkspaceToggle, "#shelf-workspace-toggle");
});

test("Prisadka opens its workspace and returns to the project", () => {
  const elements = { shelfWorkspaceToggle: createEventElement(), shelfPageBack: createEventElement() };
  const state = { activePage: "main" };
  const calls = [];
  bindWorkspaceNavigationController({
    elements, state,
    save: () => calls.push(`save:${state.activePage}`),
    refresh: () => calls.push(`refresh:${state.activePage}`),
    updateVisibility: () => calls.push(`visible:${state.activePage}`),
    scrollToTop: () => calls.push("scroll-top")
  });
  elements.shelfWorkspaceToggle.dispatch("click");
  assert.equal(state.activePage, "shelves");
  assert.deepEqual(calls.splice(0), ["save:shelves", "refresh:shelves", "scroll-top"]);
  elements.shelfPageBack.dispatch("click");
  assert.equal(state.activePage, "main");
  assert.deepEqual(calls, ["save:main", "visible:main", "scroll-top"]);
});

test("Drawers opens its own workspace and returns to the project top", () => {
  const elements = {
    drawerWorkspaceToggle: createEventElement(),
    drawerPageBack: createEventElement()
  };
  const state = { activePage: "main" };
  const calls = [];
  bindWorkspaceNavigationController({
    elements,
    state,
    save: () => calls.push(`save:${state.activePage}`),
    refresh: () => calls.push(`refresh:${state.activePage}`),
    updateVisibility: () => calls.push(`visible:${state.activePage}`),
    scrollToTop: () => calls.push("scroll-top")
  });

  elements.drawerWorkspaceToggle.dispatch("click");
  assert.equal(state.activePage, "drawers");
  assert.deepEqual(calls.splice(0), ["save:drawers", "refresh:drawers", "scroll-top"]);

  elements.drawerPageBack.dispatch("click");
  assert.equal(state.activePage, "main");
  assert.deepEqual(calls, ["save:main", "visible:main", "scroll-top"]);
});

test("Raspil and Nesting user clicks switch pages and back without popups", () => {
  const elements = {
    stripChecklistToggle: createEventElement(), cutPageBack: createEventElement(),
    nestingToggle: createEventElement(), nestingPageBack: createEventElement()
  };
  const state = { activePage: "main" };
  const calls = [];
  bindWorkspaceNavigationController({
    elements, state,
    save: () => calls.push(`save:${state.activePage}`),
    refresh: () => calls.push(`refresh:${state.activePage}`),
    updateVisibility: () => calls.push(`visible:${state.activePage}`),
    scrollToTop: () => calls.push("scroll-top"),
    scrollToStripMaps: () => calls.push("scroll-strip-maps")
  });

  elements.stripChecklistToggle.dispatch("click");
  assert.equal(state.activePage, "cut");
  assert.deepEqual(calls.splice(0), ["save:cut", "refresh:cut", "scroll-top"]);
  elements.cutPageBack.dispatch("click");
  assert.equal(state.activePage, "main");
  assert.deepEqual(calls.splice(0), ["save:main", "visible:main", "scroll-strip-maps"]);

  elements.nestingToggle.dispatch("click");
  assert.equal(state.activePage, "nesting");
  assert.deepEqual(calls.splice(0), ["save:nesting", "refresh:nesting", "scroll-top"]);
  elements.nestingPageBack.dispatch("click");
  assert.equal(state.activePage, "main");
  assert.deepEqual(calls, ["save:main", "visible:main", "scroll-strip-maps"]);
});

test("bottom workspace actions remain fully scrollable in a browser viewport", async () => {
  const css = await readFile(new URL("../assets/css/base.css", import.meta.url), "utf8");
  const appShell = css.match(/\.app-shell\s*\{([^}]+)\}/)?.[1] || "";
  const padding = Number(appShell.match(/padding-bottom:\s*(\d+)px/)?.[1]);
  assert.ok(padding >= 64, "bottom action buttons need scroll clearance for browser chrome");
});

test("Raspil waits for confirmation when the manual layout has errors", () => {
  const elements = {
    stripChecklistToggle: createEventElement(), cutPageBack: createEventElement(),
    nestingToggle: createEventElement(), nestingPageBack: createEventElement()
  };
  const state = { activePage: "main" };
  let allow = false;
  bindWorkspaceNavigationController({
    elements,
    state,
    save() {},
    refresh() {},
    updateVisibility() {},
    scrollToTop() {},
    beforeOpenCut: () => allow
  });
  elements.stripChecklistToggle.dispatch("click");
  assert.equal(state.activePage, "main");
  allow = true;
  elements.stripChecklistToggle.dispatch("click");
  assert.equal(state.activePage, "cut");
});
