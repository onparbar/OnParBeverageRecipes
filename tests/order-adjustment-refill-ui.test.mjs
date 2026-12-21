import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { renderFinishWeekChecklistItems, renderInlinePrepCompletion } from "../public/finish-week-view.mjs";
import { clean, toNumber } from "../public/dashboard-formatters.mjs";
import { normalizeDashboardStaffPrepPlan, normalizeWeeklyOrderTracking } from "../public/weekly-handoff-state.mjs";
import { renderWeeklyPlanLiquorRefillRows as renderWeeklyPlanLiquorRefillRowsView } from "../public/weekly-plan-view.mjs";

const source = readFileSync(new URL("../public/dashboard.js", import.meta.url), "utf8");
const generatedAt = "2026-12-21T16:41:14.981Z";
const refill = { id: "liquor-refill:vanilia:10", name: "Absolut Vanilia", tapNumbers: [10], quantity: 3 };
function prep(liquorRefills) {
  return { generatedAt, liquorRefills, liquorRefillTotalCount: liquorRefills.length, items: [{ name: "Margarita" }] };
}

function dashboard() {
  const state = { generatedAt, available: true, stateRevision: 5 };
  const context = vm.createContext({
    clean, toNumber, normalizeDashboardStaffPrepPlan, normalizeWeeklyOrderTracking, renderWeeklyPlanLiquorRefillRowsView,
    weeklyOrderTracking: normalizeWeeklyOrderTracking(state), weeklyOrderTrackingMessage: "",
    dashboardStaffPrepPlan: normalizeDashboardStaffPrepPlan({ ...state, ...prep([refill]) }),
    parAgentState: { revision: 5, recommendations: { generatedAt } },
    dashboardFinishWeekSaving: false, isEmployeeDashboard: false, orderRehearsalMode: false,
    getCurrentWeeklyPlanSnapshot: () => ({}), getCanonicalProductDisplayName: name => name,
    renderWeeklyPlan() { context.html = context.renderWeeklyPlanLiquorRefillRows([refill], { guided: true }); },
    renderDashboardOverview() { context.count = context.dashboardStaffPrepPlan.liquorRefillTotalCount; },
    loadParAgentState() { context.reloaded = true; },
    fetch: async () => ({ ok: true }), parseJsonResponse: async () => context.reply,
    SHARED_HISTORY_REQUEST_TIMEOUT_MS: 1000,
  });
  for (const name of [
    "renderWeeklyPlanLiquorRefillRows", "getWeeklyPlanProductViewItem", "saveVendorOrderDraftAction", "saveWeeklyPlanFinishWeek",
    "reconcileWeeklyOrderTrackingRevision", "loadWeeklyOrderTracking", "loadDashboardStaffPrepPlan", "refreshDashboardStaffPrepPlan",
  ]) {
    const start = source.indexOf("function " + name + "(");
    assert.ok(start > 0, name);
    vm.runInContext(source.slice(source.lastIndexOf("\n", start) + 1, source.indexOf("\n}\n", start) + 2), context);
  }
  return context;
}

test("single, bulk and undo saves update the locked manager refill list and totals without reloading keg counts", async () => {
  const ui = dashboard();
  const refillMessage = "1 bottle available in the cabinet.";
  ui.reply = { generatedAt, stateRevision: 6, staffPrepPlan: prep([{ ...refill, quantity: 1 }]), refillMessage };
  await ui.saveVendorOrderDraftAction({ action: "set-order-adjustment", quantity: 0 });
  assert.match(ui.html, /data-prep-subtract="liquor-refill:vanilia:10"/);
  assert.match(ui.html, /data-(?:refill|prep)-quantity="1"/);
  assert.equal(ui.weeklyOrderTrackingMessage, refillMessage);

  ui.reply = { generatedAt, stateRevision: 7, staffPrepPlan: prep([]) };
  await ui.saveVendorOrderDraftAction({ action: "set-order-adjustments" });
  assert.match(ui.html, /None this week/);
  assert.equal(ui.count, 0);
  assert.equal(ui.dashboardStaffPrepPlan.items[0].name, "Margarita");

  ui.reply = { generatedAt, stateRevision: 8, staffPrepPlan: prep([refill]) };
  await ui.saveVendorOrderDraftAction({ action: "remove-order-adjustment" });
  assert.match(ui.html, /data-(?:refill|prep)-quantity="3"/);
  assert.equal(ui.count, 1);
  assert.equal(ui.parAgentState.revision, 8);
  assert.equal(ui.reloaded, undefined);
});

test("a delayed background read cannot put removed bottles back after a save", async () => {
  const ui = dashboard();
  const pending = Promise.withResolvers();
  ui.requestOperationalSharedJson = () => pending.promise;
  const reads = Promise.all([ui.loadDashboardStaffPrepPlan(), ui.loadWeeklyOrderTracking()]);
  ui.reply = { generatedAt, stateRevision: 6, staffPrepPlan: prep([]) };
  await ui.saveVendorOrderDraftAction({ action: "set-order-adjustment" });
  pending.resolve({ response: { ok: true }, result: { ...prep([refill]), available: true, stateRevision: 5 } });
  await reads;
  assert.equal(ui.dashboardStaffPrepPlan.liquorRefills.length, 0);
  assert.equal(ui.weeklyOrderTracking.stateRevision, 6);
});

test("a staff refresh reflects another manager's removal but a different week cannot hide or edit this list", async () => {
  const ui = dashboard();
  ui.dashboardStaffPrepRefreshRunning = false;
  const result = { ...prep([]), available: true, stateRevision: 6 };
  ui.requestOperationalSharedJson = async () => ({ response: { ok: true }, result });
  await ui.refreshDashboardStaffPrepPlan();
  assert.match(ui.html, /None this week/);
  result.generatedAt = "2026-12-14T17:00:00.000Z";
  await ui.refreshDashboardStaffPrepPlan();
  assert.match(ui.html, /Absolut Vanilia/);
  assert.doesNotMatch(ui.html, /data-prep-subtract/);
});

test("manager checkoffs send the displayed plan separately from actual bottles and refresh on conflict", async () => {
  const ui = dashboard();
  const inline = renderInlinePrepCompletion(refill, "liquor");
  assert.match(renderFinishWeekChecklistItems([refill], "liquor"), /data-expected-quantity="3"/);
  const checkbox = {
    checked: true, matches: () => true,
    dataset: { finishPrepItem: refill.id, finishPrepKind: "liquor", expectedQuantity: inline.match(/data-expected-quantity="(\d+)"/)[1] },
  };
  ui.dashboardFinishWeekActor = "Manager";
  ui.CSS = { escape: String };
  ui.document = {
    querySelectorAll: selector => selector === "[data-finish-prep-item]" ? [checkbox] : [],
    querySelector: selector => selector.includes("data-finish-liquor-quantity") ? { value: "4" } : null,
  };
  let submitted;
  ui.fetch = async (_, body) => {
    submitted = JSON.parse(body.body).updates;
    return { ok: false, status: 409 };
  };
  ui.reply = { code: "STAFF_LIQUOR_QUANTITY_CHANGED", error: "Review the new count." };
  ui.requestOperationalSharedJson = async () => ({
    response: { ok: true }, result: { ...prep([{ ...refill, quantity: 2 }]), available: true, stateRevision: 6 },
  });
  await ui.saveWeeklyPlanFinishWeek({ currentTarget: checkbox });
  assert.deepEqual(submitted, [{ itemId: refill.id, completed: true, expectedQuantity: 3, actualQuantity: 4 }]);
  assert.match(ui.html, /data-(?:refill|prep)-quantity="2"/);
  assert.equal(ui.dashboardFinishWeekMessage, ui.reply.error);
});

test("staff drafts with a changed or removed refill are cleared without disturbing other selected work", () => {
  const staff = readFileSync(new URL("../public/staff-dashboard.js", import.meta.url), "utf8");
  const inputs = [];
  const element = () => ({
    dataset: {}, classList: { toggle() {} }, append() {}, setAttribute() {}, replaceChildren() {}, querySelector() {},
    addEventListener(event, handler) { this[event] = handler; },
  });
  const ui = vm.createContext({
    clean, number: Number, formatNumber: String, formatPlanWeek: String,
    document: { createElement(tag) { const node = element(); if (tag === "input") inputs.push(node); return node; } },
    staffPrepDrafts: new Map(), prepList: element(), liquorList: element(), prepStatusPanel: element(), liquorStatusPanel: element(),
    prepSummary: element(), liquorSummary: element(), appendStaffPrepGroups() {}, initializeRecipeGuides() {}, updateStaffPrepBatchControls() {},
  });
  for (const name of ["createStaffPrepItem", "renderStaffPrepPlan"]) {
    const start = staff.indexOf("function " + name + "(");
    vm.runInContext(staff.slice(start, staff.indexOf("\n}\n", start) + 2), ui);
  }
  ui.createStaffPrepItem({ ...refill, kind: "liquor-refill" });
  const [check, quantity] = inputs;
  check.checked = true;
  quantity.value = "4";
  check.change();
  assert.equal(ui.staffPrepDrafts.get(refill.id).expectedQuantity, 3);
  assert.equal(ui.staffPrepDrafts.get(refill.id).actualQuantity, 4);
  ui.staffPrepDrafts.set("removed", { expectedQuantity: 1 });
  ui.staffPrepDrafts.set("other", { expectedQuantity: 1 });
  ui.staffPrepDrafts.set("cocktail", { completed: true });
  ui.prepPlan = { available: true, ...prep([{ ...refill, quantity: 2 }, { id: "other", quantity: 1 }]) };
  ui.renderStaffPrepPlan();
  assert.deepEqual([...ui.staffPrepDrafts.keys()], ["other", "cocktail"]);
});

test("the open staff refill list refreshes across devices without replacing in-progress entries", async () => {
  const staff = readFileSync(new URL("../public/staff-dashboard.js", import.meta.url), "utf8");
  const panel = { id: "staff-liquor-panel", hidden: false };
  const input = { value: "3", defaultValue: "3" };
  let renders = 0;
  const requests = [];
  const ui = vm.createContext({
    clean, number: Number, document: { hidden: false }, sectionPanels: [panel],
    staffPrepDrafts: new Map(), staffSectionRefreshRunning: false, staffPrepBatchSaving: false,
    prepPlanLoaded: true, refillRefreshRunning: false, isStaffRehearsalMode: () => false,
    liquorList: { contains: () => false, querySelectorAll: () => [input] },
    prepPlan: { ...prep([refill]), available: true, stateRevision: 5 },
    fetchStaffResource: async path => { requests.push(path); return { ok: true }; },
    parseJsonResponse: async () => ui.reply, renderStaffPrepPlan: () => { renders++; }, renderStaffOverview() {},
  });
  for (const name of ["refreshVisibleRefills", "fetchStaffPrepPlan"]) {
    const start = staff.indexOf("async function " + name + "(");
    vm.runInContext(staff.slice(start, staff.indexOf("\n}\n", start) + 2), ui);
  }
  ui.reply = { ...prep([{ ...refill, quantity: 6 }]), stateRevision: 6, available: true };
  input.value = "4";
  await ui.refreshVisibleRefills();
  input.value = "3";
  panel.hidden = true;
  await ui.refreshVisibleRefills();
  panel.hidden = false;
  assert.equal(requests.length, 0);
  await ui.refreshVisibleRefills();
  assert.equal(ui.prepPlan.liquorRefills[0].quantity, 6);
  ui.reply = { unchanged: true, stateRevision: 6 };
  await ui.refreshVisibleRefills();
  assert.deepEqual(requests, ["/api/staff-prep-plan?revision=5", "/api/staff-prep-plan?revision=6"]);
  assert.equal(renders, 1);
});
