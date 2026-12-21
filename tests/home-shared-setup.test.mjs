import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { buildDashboardOverview, DASHBOARD_OVERVIEW_TARGETS } from "../public/dashboard-overview.mjs";
import { buildThirtySecondBriefing } from "../public/thirty-second-briefing.mjs";

const source = readFileSync(new URL("../public/dashboard.js", import.meta.url), "utf8");
function section(from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + 1);
  assert.ok(start >= 0 && end > start, from);
  return source.slice(start, end);
}
const ready = section("function isDashboardSetupReady(", "function retryFailedSharedReads(");

test("a slow setup read can complete before the browser cancels the store's eight-second deadline", async () => {
  let deadline;
  const context = vm.createContext({
    AbortController,
    window: { setTimeout: (_, ms) => { deadline = ms; }, clearTimeout() {} },
    fetch: async (url, options) => {
      assert.equal(url, "/api/dashboard-state");
      assert.equal(options.method, "GET");
      assert.ok(deadline > 8_000 && deadline < 60_000);
      return { ok: true, status: 200 };
    },
    parseJsonResponse: async () => ({ initialized: true, revision: 152, data: {} }),
    normalizeDashboardSharedState: state => state,
    isPlainDashboardRecord: () => true,
  });
  vm.runInContext(section("const DASHBOARD_STATE_REQUEST_TIMEOUT_MS", "const OPERATIONAL_SHARED_REQUEST_TIMEOUT_MS")
    + section("async function requestDashboardSharedState(", "async function requestSharedBackupSlice("), context);
  assert.equal((await context.requestDashboardSharedState()).state.revision, 152);
});

test("Home offers a read-only retry for failed setup without offering to initialize it or overwrite drafts", async () => {
  const shared = { available: true, initialized: true };
  function notice(unsavedCount) {
    const overview = buildDashboardOverview({ shared: {
      dashboard: { available: false, initialized: false, unsavedCount },
      inventory: shared, weeklyUsage: shared, kegLevels: shared,
    } });
    const alert = overview.alerts.find(item => item.id === "shared-state-unavailable");
    return buildThirtySecondBriefing({ overview: { alerts: [alert] } }).lines[0];
  }
  const retry = notice(0);
  assert.equal(retry.target, "retry-shared-data");
  assert.equal(retry.actionLabel, "Retry");
  assert.equal(retry.tone, "critical");
  assert.notEqual(notice(1).target, retry.target);

  const calls = [];
  const target = { dataset: { dashboardTarget: retry.target } };
  const handler = section("if (target.dataset.dashboardTarget === DASHBOARD_OVERVIEW_TARGETS.retrySharedData)",
    "if (target.dataset.dashboardTarget === DASHBOARD_OVERVIEW_TARGETS.sharedDashboardSetup)");
  vm.runInNewContext(`(() => { ${handler} })()`, {
    target, DASHBOARD_OVERVIEW_TARGETS,
    retryFailedSharedReads: async () => { calls.push("read"); },
    renderDashboardOverview: () => calls.push("render"),
  });
  assert.equal(target.disabled, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ["read", "render"]);
});

test("without shared print records Home waits, then flags only the walls that actually changed", () => {
  const context = vm.createContext({
    dashboardSharedProvisioned: false, dashboardSharedState: { initialized: false },
    formatNumber: String,
    buildTapWallPrintSheets: () => ["Main", "Patio", "Karaoke"].map(label => ({
      label, items: [], isCurrent: label === "Patio",
    })),
  });
  const alerts = vm.runInContext(ready
    + section("function getTapWallPrintAlerts(", "function formatTapWallPrintedAt(")
    + "() => { " + section("const tapPrintSheets =", "const missingPriceAlerts =") + "return tapPrintAlerts; }", context);
  assert.equal(alerts().length, 0);
  context.dashboardSharedProvisioned = true;
  assert.equal(alerts().length, 0);
  context.dashboardSharedState.initialized = true;
  assert.match(alerts()[0].message, /Main, Karaoke/);
  assert.doesNotMatch(alerts()[0].message, /Patio/);
});

test("automatic catalog changes cannot create drafts that prevent recovery after a failed setup read", async () => {
  const context = vm.createContext({
    dashboardSharedProvisioned: false, dashboardSharedState: { initialized: false },
    vendorSyncRunning: false, isEmployeeDashboard: false,
  });
  vm.runInContext(ready
    + section("async function runVendorSync(", "\n}")
    + "\n}\n" + section("async function hydrateComingSoonLiquorItemsFromUntappd(", "\n}")
    + "\n}\n" + section("function reconcileInstalledKegOnDeckProducts(", "\n}") + "\n}", context);
  assert.equal((await context.runVendorSync({ automatic: true })).skipped, true);
  await context.hydrateComingSoonLiquorItemsFromUntappd();
  assert.equal(context.reconcileInstalledKegOnDeckProducts().length, 0);
});
