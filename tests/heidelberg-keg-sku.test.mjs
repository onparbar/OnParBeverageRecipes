import assert from "node:assert/strict";
import test from "node:test";
import { getKegCountWeek } from "../lib/keg-count-week.mjs";
import { createEmptyKegParAgentData } from "../lib/keg-par-agent-shared-store.mjs";
import { publishWeeklyPlanSnapshot } from "../lib/par-agent.mjs";
import { createEmptySharedDashboardData } from "../lib/shared-dashboard-store.mjs";
import { buildWeeklyOrderTracking } from "../lib/weekly-order-tracking.mjs";
import { createAuthoritativeAssistedOrderHandoff } from "../public/assisted-order-handoff.mjs";
import { getConfirmedBeesKegSku } from "../public/beer-keg-pricing.mjs";
import { buildVendorCartRequest } from "../public/vendor-cart-bridge.mjs";
import { buildUnifiedVendorOrderModel } from "../public/vendor-order-drafts.mjs";

const key = "athletic-run-wild-na-beer";
const mapping = {
  kind: "keg", vendor: "Heidelberg", bottleOz: 992, packSize: 1,
  displayName: "Athletic Run Wild NA Beer", productName: "Athletic Run Wild Non-Alcoholic IPA",
  orderingSystem: "BEES", orderingStatus: "confirmed", orderingSku: "010033",
  syncVendor: "Provi", preferredSku: "", matchStatus: "pending", requireExactMatch: true,
};
const prices = { [key]: { kegOz: "992", kegPrice: "91.50", vendorMapping: mapping } };

test("BEES recovery requires the same confirmed keg and never substitutes a pricing code", () => {
  assert.equal(getConfirmedBeesKegSku("Run Wild", prices), "010033");
  assert.equal(getConfirmedBeesKegSku("Run Wild 1/2 bbl", prices), "");
  assert.equal(getConfirmedBeesKegSku("Run Wild", prices, "Run Wild 1/2 BBL"), "");
  assert.equal(getConfirmedBeesKegSku("Athletic Run Wild IPA 24 Pack (12 oz Cans)", prices), "");
  assert.equal(getConfirmedBeesKegSku("Run Wild", prices, "Upside Dawn"), "");
  assert.equal(getConfirmedBeesKegSku("Run Wild", {
    [key]: { ...prices[key], kegOz: "1984", vendorMapping: { ...mapping, bottleOz: 1984 } },
  }), "");
  assert.equal(getConfirmedBeesKegSku("Athletic Run Wild NA Beer 1", {
    [key]: { ...prices[key], vendorMapping: { ...mapping, preferredSku: "PROVI-ONLY", matchStatus: "matched" } },
  }, "Run Wild"), "010033");
  for (const change of [
    { vendor: "Bonbright" }, { kind: "ingredient" }, { orderingSystem: "Provi" },
    { orderingStatus: "needs-confirmation" }, { orderingSku: "", preferredSku: "12345" },
    { requireExactMatch: false }, { orderingSku: 10033 }, { orderingSku: "x".repeat(121) },
    { bottleOz: 1984 }, { packSize: 24 }, { displayName: "Another beer" },
  ]) {
    const saved = { ...prices[key], vendorMapping: { ...mapping, ...change } };
    assert.equal(getConfirmedBeesKegSku("Run Wild", { [key]: saved }), "");
  }
});

test("a blank browser SKU is recovered before locking Main 37 and building the BEES handoff", async t => {
  const env = { SUPABASE_URL: "https://example.invalid", SUPABASE_SECRET_KEY: "test-only" };
  for (const [name, value] of Object.entries(env)) {
    const previous = process.env[name];
    t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
    process.env[name] = value;
  }
  const now = new Date();
  const generatedAt = now.toISOString();
  const data = createEmptyKegParAgentData();
  data.settings.kegCountWeek = getKegCountWeek(now);
  const state = { id: "keg-par-agent", revision: 3, initialized: true, data };
  const dashboard = createEmptySharedDashboardData();
  dashboard.pricing.kegPriceOverrides = prices;
  let lookups = 0;
  let offline = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (new URL(url).pathname.endsWith("/dashboard_shared_state")) {
      assert.equal(options.method, "GET");
      lookups++;
      if (offline) return Response.json([], { status: 503 });
      return Response.json([{ id: "dashboard-config", revision: 4, initialized: true, data: dashboard }]);
    }
    assert.ok(new URL(url).pathname.endsWith("/keg_par_agent_shared_state"));
    if (options.method === "PATCH") Object.assign(state, JSON.parse(options.body));
    return Response.json([state]);
  });

  const tap = { key: "main-37-dortmunder-gold-lager-1", name: "Athletic Run Wild NA Beer 1",
    wall: "Main", tapNumber: 37, isKegTap: true, orderQty: 1, actionType: "order" };
  const publish = async vendorSku => {
    const result = await publishWeeklyPlanSnapshot({
      kegPlanSnapshot: { generatedAt, items: [tap] },
      recommendationPricing: [{ key: tap.key, vendor: "Heidelberg", vendorSku, vendorProductName: "Run Wild", unitCost: 91.5 }],
    });
    const snapshot = result.recommendations.weeklyPlanSnapshot;
    const [draft] = buildUnifiedVendorOrderModel(snapshot.plan, { snapshot, now }).drafts;
    return { rec: result.recommendations, draft };
  };
  const { rec, draft } = await publish("");
  assert.equal(rec.items[0].vendorSku, "010033");
  const [line] = rec.weeklyPlanSnapshot.plan.orders.beerKegs;
  assert.deepEqual([line.vendorSku, line.vendorSkus, line.quantity, line.estimatedCost], ["010033", ["010033"], 1, 91.5]);
  assert.deepEqual(line.kegDestinations.map(item => [item.tapNumber, item.cooler]), [[37, "Main cooler"]]);
  const choices = buildWeeklyOrderTracking(rec, now).adjustmentCatalog.filter(i => i.vendorSku === "010033");
  assert.equal(choices.length, 1);
  assert.equal(choices[0].orderable, true);
  assert.equal(draft.canApprove, true);
  const order = createAuthoritativeAssistedOrderHandoff(draft);
  assert.equal(order.actionsEnabled, true);
  assert.equal(buildVendorCartRequest({ order }).lines[0].vendorSku, "010033");
  assert.equal((await publish("NEW-CODE")).draft.lines[0].vendorSku, "NEW-CODE");
  assert.equal(lookups, 1);

  const winterTap = { ...tap, key: "main-28-summer-ale-1", name: "Cold Snap 1", tapNumber: 28 };
  dashboard.pricing.kegPriceOverrides = { ...prices,
    "cold-snap": { kegOz: "1984", vendorMapping: { ...mapping, displayName: "Cold Snap",
      productName: "Samuel Adams Cold Snap", orderingSku: "048188-C", bottleOz: 1984 } },
  };
  const multi = await publishWeeklyPlanSnapshot({
    kegPlanSnapshot: { generatedAt, items: [tap, winterTap] },
    recommendationPricing: [
      { key: tap.key, vendor: "Heidelberg", vendorProductName: "Run Wild", unitCost: 91.5 },
      { key: winterTap.key, vendor: "Heidelberg", vendorProductName: "Samuel Adams Cold Snap", unitCost: 182 },
    ],
  });
  assert.equal(lookups, 2, "one shared pricing lookup for multiple missing codes");
  assert.deepEqual(multi.recommendations.items.map(item => item.vendorSku), ["010033", "048188-C"]);

  dashboard.pricing.kegPriceOverrides = {};
  const unresolved = await publish("");
  assert.equal(unresolved.draft.canApprove, false);
  assert.match(unresolved.draft.blockers.find(i => i.code === "VENDOR_SKU_REQUIRED").message, /Athletic Run Wild/);

  offline = true;
  const unavailable = await publish("");
  assert.equal(unavailable.draft.canApprove, false);
  assert.equal(unavailable.rec.items[0].vendorSku, "");
});
