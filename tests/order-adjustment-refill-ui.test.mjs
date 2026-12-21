import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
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
    "renderWeeklyPlanLiquorRefillRows", "getWeeklyPlanProductViewItem", "saveVendorOrderDraftAction",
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
