import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { buildRawRecommendation } from "../lib/par-agent.mjs";
import { buildWeeklyActionPlan, normalizeLiquorTapProductName } from "../public/weekly-action-plan.mjs";
import { getKnownBeerKegKey, getKnownBeerKegSizeOz, isBeerTapPosition } from "../public/beer-keg-pricing.mjs";
import { getKegOrderDefaults, getKegOrderKey } from "../public/keg-order-defaults.mjs";
import { buildActiveComingSoonBeerItems, buildAssignedOnDeckBeerItems, buildVerifiedCurrentBeerTapItems } from "../public/keg-pricing-scope.mjs";
import { evaluatePricingRecommendation } from "../public/pricing-advisor.mjs";
import { getProductPriceAliases } from "../public/product-price-matching.mjs";
import { buildVendorOrderDrafts } from "../public/vendor-order-drafts.mjs";
import { getSavedTapOrderProduct, getTapOrderProductName } from "../public/tap-order-product.mjs";
import { isPricingPlaceholder } from "../public/pricing-placeholders.mjs";

const source = readFileSync(new URL("../public/dashboard.js", import.meta.url), "utf8");
function load(name, scope) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return vm.runInNewContext(`(${source.slice(start, source.indexOf("\n}\n", start) + 2)})`, scope);
}
const tap = { key: "main-28", tapNumber: 28, wall: "Main", name: "Coming Soon!", templateBrand: "SUMMER ALE 1", type: "Seasonal" };
const now = new Date("2026-10-12T15:00:00Z");
function recommend(onDeckOverrides = {}, savedProduct = null) {
  return buildRawRecommendation(tap, { fillLevelPercent: 11.5, rawKegSize: 1984, rawKegSizeDp: 0 },
    [{ label: "10/5/2026 - 10/11/2026", source: "PMB", volumeOz: 960 }],
    { onHandOverrides: {}, onDeckOverrides }, {}, savedProduct, { now });
}
test("seasonal placeholder waits for a real beer instead of purchasing Coming Soon", () => {
  const result = recommend();
  assert.equal(result.orderQty, 0);
  assert.equal(result.orderProductName, "");
  assert.equal(result.actionType, "none");
  assert.match(result.reason, /select.*on deck/i);
});
test("seasonal placeholder can purchase an explicitly selected On Deck beer", () => {
  const result = recommend({ [tap.key]: { name: "Winter White Ale", kind: "beer", onHand: "0", onHandUnit: "keg" } });
  assert.ok(result.orderQty > 0);
  assert.equal(result.orderProductName, "Winter White Ale");
});
test("cached placeholder purchases cannot enter the weekly purchase plan", () => {
  const result = buildWeeklyActionPlan({ recommendations: [
    { ...tap, isKegTap: true, actionType: "order", orderQty: 1, orderProductName: "Coming Soon!", unitCost: 0 },
    { ...tap, key: "other", isKegTap: true, actionType: "order", orderQty: 1, orderProductName: "Winter White Ale", unitCost: 182 },
  ] });
  assert.equal(result.orders.beerKegs.length, 1);
  assert.equal(result.orders.beerKegs[0].name, "Winter White Ale");
  assert.equal(result.summary.missingPriceCount, 0);
});
function pricingScope() {
  const scope = { getKegOrderDefaults, toNumber: value => Number(value) || 0, priceOverrides: {}, inventoryItems: [],
    ingredients: [{ id: "1800-reposado", name: "1800 Reposado" }],
    normalizeIngredientAlias: () => "1800 Reposado", normalizeLiquorTapProductName: value => value,
    slugify: () => "1800-reposado", getVendorMapping: () => ({ unitPrice: 42.3, preferredSku: "2411D", vendor: "OHLQ" }),
    getIngredientBottleCost: () => 44.18,
    getCurrentMondayKegPlanSnapshot: () => null,
    liveParRecommendations: { items: [{ name: "1800 Reposado Tequila 3", isLiquorTap: true, orderQty: 2, actionType: "order" }] },
    getWeeklyPlanInventoryItems: () => [], netRollingLiquorTapRecommendations: items => items,
  };
  scope.getWeeklyPlanLiquorBottleCost = (...args) => load("getWeeklyPlanLiquorBottleCost", scope)(...args);
  return scope;
}
test("1800 weekly orders use the current catalog bottle price without a cabinet item", () => {
  const result = load("getWeeklyPlanRecommendations", pricingScope())({ live: true });
  assert.equal(result[0].unitCost, 44.18);
  assert.equal(buildWeeklyActionPlan({ recommendations: result }).summary.missingPriceCount, 0);
});
test("bottle pricing preserves saved and inventory prices, then falls back to a mapped cost", () => {
  const scope = pricingScope();
  const cost = () => scope.getWeeklyPlanLiquorBottleCost("1800-reposado", "1800 Reposado");
  scope.priceOverrides["1800-reposado"] = { bottlePrice: 45 };
  assert.equal(cost(), 45);
  scope.priceOverrides = {};
  scope.inventoryItems = [{ name: "1800 Reposado", unitCost: 43 }];
  assert.equal(cost(), 43);
  scope.inventoryItems = [];
  scope.ingredients = [];
  assert.equal(cost(), 42.3);
  scope.getVendorMapping = () => null;
  assert.equal(cost(), 0);
});
test("previously unpriced saved liquor lines receive the same current bottle cost", () => {
  const plan = buildWeeklyActionPlan({ recommendations: [{ name: "1800 Reposado", isLiquorTap: true, actionType: "order", orderQty: 2, unitCost: 0 }] });
  const result = load("hydrateWeeklyPlanLiquorTapPricing", pricingScope())(plan);
  assert.equal(result.orders.liquorTapBottles[0].estimatedCost, 88.36);
  assert.equal(result.summary.missingPriceCount, 0);
});

test("Crown Royal Apple on Patio 16 uses the existing Crown Apple bottle price and SKU", () => {
  const tap = {
    key: "patio-16-crown-royal-apple-whiskey-3", name: "Crown Royal Apple Whiskey 3",
    tapNumber: 16, isLiquorTap: true, actionType: "order", orderQty: 2,
  };
  const mapping = { vendor: "OHLQ", preferredSku: "2383D", productName: "Crown Royal Regal Apple" };
  const scope = {
    ...pricingScope(), normalizeIngredientAlias: value => value, normalizeLiquorTapProductName,
    slugify: value => value.toLowerCase().replaceAll(" ", "-"),
    ingredients: [], priceOverrides: { "crown-apple": { bottlePrice: 47 } },
    getVendorMapping: id => id === "crown-apple" ? mapping : null,
    liveParRecommendations: { items: [tap] },
  };
  scope.getWeeklyPlanLiquorBottleCost = load("getWeeklyPlanLiquorBottleCost", scope);
  assert.equal(normalizeLiquorTapProductName("Crown Royal Apple (Whiskey) 3"), "Crown Apple");
  assert.equal(normalizeLiquorTapProductName("Crown Royal Peach Whiskey 3"), "Crown Royal Peach Whiskey");
  const preview = buildWeeklyActionPlan({ recommendations: load("getWeeklyPlanRecommendations", scope)({ live: true }) });
  const saved = buildWeeklyActionPlan({ recommendations: [tap] });
  saved.orders.liquorTapBottles[0].name = "Crown Royal Apple Whiskey";
  const hydrated = load("hydrateWeeklyPlanLiquorTapPricing", scope)(saved);
  for (const plan of [preview, hydrated]) {
    const [line] = plan.orders.liquorTapBottles;
    assert.deepEqual([line.quantity, line.unitCost, line.estimatedCost, line.vendorSku], [2, 47, 94, "2383D"]);
    assert.equal(plan.summary.missingPriceCount, 0);
  }
});

test("José Cuervo Silver can price its tap refill and cabinet order with the same saved SKU", () => {
  const id = "jose-cuervo-silver";
  const tapKey = "karaoke-85-jose-cuervo-silver-tequila-2";
  const mapping = { vendor: "OHLQ", preferredSku: "5247D", productName: "Jose Cuervo Especial Silver 1.75L" };
  const scope = {
    ...pricingScope(),
    clean: (value) => String(value || "").trim(),
    normalizeLiquorTapProductName,
    slugify: (value) => value.toLowerCase().replaceAll(" ", "-"),
    getPreparedIngredientCanonicalName: () => "",
    titleCaseIngredientName: (value) => value,
    getVendorMapping: (key) => key === id ? mapping : null,
    inventoryItems: [], ingredients: [], priceOverrides: { [id]: { bottlePrice: 34.78 } },
    liveParRecommendations: { items: [{ key: tapKey, name: "Jose Cuervo Silver Tequila 2", isLiquorTap: true, orderQty: 2, actionType: "order", tapNumber: 85 }] },
  };
  scope.normalizeIngredientAlias = load("normalizeIngredientAlias", scope);
  scope.getWeeklyPlanLiquorBottleCost = load("getWeeklyPlanLiquorBottleCost", scope);
  const recommendations = load("getWeeklyPlanRecommendations", scope)({ live: true });
  const plan = buildWeeklyActionPlan({ recommendations, inventoryItems: [{
    id, name: "Jose Cuervo Silver", group: "Liquor Cabinet", orderUnits: 24, vendor: "OHLQ",
    vendorSku: mapping.preferredSku, vendorProductName: mapping.productName, unitCost: 34.78, estimatedCost: 834.72,
  }] });
  const draft = buildVendorOrderDrafts(plan, {
    generatedAt: "2026-11-30T18:53:39Z", sourceDate: "2026-11-30T18:53:39Z", now: new Date("2026-11-30T19:00:00Z"),
  }).drafts.find(({ vendor }) => vendor === "OHLQ");
  assert.equal(plan.summary.missingPriceCount, 0);
  assert.deepEqual(draft.lines.map(({ internalId, vendorSku, requestedUnits }) => [internalId, vendorSku, requestedUnits]).sort(),
    [[id, "5247D", 24], [tapKey, "5247D", 2]]);
  assert.deepEqual(draft.blockers, []);
});

test("Athletic Run Wild uses its saved quarter-barrel cost on Main tap 37", () => {
  const id = "athletic-run-wild-na-beer";
  const item = { id, tapNumber: 37, wall: "Main", name: "Athletic Run Wild NA Beer 1" };
  const scope = {
    kegPriceOverrides: { [id]: { kegOz: "992", kegPrice: "91.50" } }, toNumber: Number,
    isBeerPricingTap: () => true, isRoughlyEqual: (first, second) => first === second,
    getKegSizeOverrideOz: getKnownBeerKegSizeOz, STANDARD_BEER_KEG_OZ: 1984,
  };
  for (const name of ["getExpectedBeerKegOz", "isStaleSmallBeerKegOverride", "getKegPricingOz", "getKegCatalogUnitCost"]) {
    scope[name] = load(name, scope);
  }
  assert.equal(scope.getKegPricingOz(item), 992);
  assert.equal(scope.getKegCatalogUnitCost(item), 91.50 / 992);
  assert.equal(scope.getKegCatalogUnitCost({ ...item, name: "Other Beer 1" }), 0);
});
test("the legacy Run Wild price follows the active product into the Beverage Brief", () => {
  const id = "athletic-run-wild-na-beer";
  const tap = { id, tapNumber: 37, wall: "Main", name: "Athletic Run Wild NA Beer 1" };
  const legacy = { "run-wild": { kegOz: "992", kegPrice: "91.50", vendorMapping: { vendor: "Heidelberg" } } };
  const clean = (value) => String(value || "").trim();
  const scope = {
    clean, slugify: (value) => value.toLowerCase().replaceAll(" ", "-"), KEG_PRICING_KEY_ALIASES: {},
    getKnownBeerKegKey, getKnownBeerKegSizeOz,
    toNumber: Number, isBeerPricingTap: () => true, isRoughlyEqual: (a, b) => a === b,
    getKegSizeOverrideOz: getKnownBeerKegSizeOz, STANDARD_BEER_KEG_OZ: 1984,
    isPlainDashboardRecord: (value) => Boolean(value && typeof value === "object" && !Array.isArray(value)),
    getCurrentTapPricingCoverage: () => null, kegWallItems: [tap], getKegLiveRow: () => null,
    getKegCanonicalResolution: (item) => ({ product: item, operationallyVerified: true }),
    getWeeklyPlanInventoryItems: () => [], isPricingPlaceholder, kegLiveLevelsStale: false,
    liveTapPricingUpdatedAt: null, formatMissingCostMessage: () => "Missing cost",
  };
  for (const name of ["getKegPricingKey", "getKegDisplayName", "normalizeKnownKegSizeOverrides", "getExpectedBeerKegOz", "isStaleSmallBeerKegOverride", "getKegPricingOz", "getKegCatalogUnitCost"]) {
    scope[name] = load(name, scope);
  }
  assert.equal(scope.getKegPricingKey("Run Wild"), scope.getKegPricingKey(tap.name));
  scope.kegPriceOverrides = scope.normalizeKnownKegSizeOverrides(legacy);
  scope.getKegWallPricing = (item) => ({ costPerOz: scope.getKegCatalogUnitCost(item) });
  assert.deepEqual(Object.keys(scope.kegPriceOverrides), [id]);
  assert.equal(scope.getKegCatalogUnitCost(tap), 91.50 / 992);
  assert.equal(scope.kegPriceOverrides[id].vendorMapping.vendor, "Heidelberg");
  assert.equal(load("getMissingPriceAlerts", scope)().length, 0);
  scope.kegPriceOverrides = scope.normalizeKnownKegSizeOverrides({ ...legacy, [id]: { kegOz: "992", kegPrice: "95" } });
  assert.equal(scope.getKegCatalogUnitCost(tap), 95 / 992);
  scope.kegPriceOverrides = scope.normalizeKnownKegSizeOverrides({ ...legacy, [id]: { vendorMapping: { orderingSku: "010033" } } });
  assert.equal(scope.getKegCatalogUnitCost(tap), 91.50 / 992);
  assert.equal(scope.kegPriceOverrides[id].vendorMapping.orderingSku, "010033");
  scope.kegPriceOverrides = {};
  assert.deepEqual(Array.from(load("getMissingPriceAlerts", scope)()[0].details), [`${tap.name} · Main tap 37`]);
});

test("a cached Run Wild listing prices Main 37 in the active catalog, purchase plan and margin check", () => {
  const id = "athletic-run-wild-na-beer";
  const wall = { tapNumber: 37, wall: "Main", type: "Bourbon Ale", brand: "Dortmunder Gold Lager 1" };
  const livePrice = {
    name: "Athletic Run Wild NA Beer 1", tapPosition: 37, tapNumber: 37, wall: "Main",
    isCurrentTap: true, tapMatchSource: "pmb-tap-config", chargePerOz: 0.51, plu: 26600, deviceId: 9, lineNum: 2,
  };
  const clean = value => String(value ?? "").trim();
  const scope = {
    clean, slugify: value => value.toLowerCase().replaceAll(" ", "-"), KEG_PRICING_KEY_ALIASES: {},
    getKnownBeerKegKey, getKnownBeerKegSizeOz, isBeerTapPosition,
    buildActiveComingSoonBeerItems, buildAssignedOnDeckBeerItems,
    getTapPriceAliases: getProductPriceAliases, getKegOnDeckItem: () => null,
    getDefaultKegSizeOz: getKnownBeerKegSizeOz,
    toNumber: value => Number(value) || 0, isRoughlyEqual: (a, b) => a === b,
    STANDARD_BEER_KEG_OZ: 1984,
    kegPriceOverrides: {
      [id]: { vendorMapping: { vendor: "Heidelberg", orderingSku: "010033" } },
    },
    customBeerKegs: [], pmbPublishQueue: [],
    comingSoonItems: [{ name: "Run Wild", kind: "beer", kegOz: 992, kegCost: 91.50 }],
    getKegVendorLabel: item => scope.kegPriceOverrides[item.id]?.vendorMapping?.vendor || "Needs mapping",
    getKegVendorProduct: name => scope.kegPriceOverrides[scope.getKegPricingKey(name)]?.vendorMapping,
    getOrderingSku: mapping => mapping?.orderingSku,
    getKegVendorCatalogProduct: () => null,
    getKegOrderDefaults, getTapOrderProductName, getSavedTapOrderProduct,
    weeklyUsageItems: [], weeklyUsageArchivedItems: [],
    getCurrentMondayKegPlanSnapshot: () => null,
    liveParRecommendations: { items: [{ ...livePrice, key: "main-37-dortmunder", isKegTap: true, actionType: "order", orderQty: 1 }] },
    getWeeklyPlanInventoryItems: () => [], netRollingLiquorTapRecommendations: items => items,
    getPricingAdvisorCurrentPrice: row => row.chargePerOz,
    liveTapPricingUpdatedAt: "2026-12-07T17:00:00Z",
  };
  for (const name of [
    "getKegPricingKey", "getKegDisplayName", "isBeerPricingTap", "getKegSizeOverrideOz",
    "getExpectedBeerKegOz", "isStaleSmallBeerKegOverride", "getKegPricingOz", "getKegCatalogUnitCost", "getKegPrice",
    "sortTapLabels", "buildKegPricingCatalog", "findKegPricingItem", "getKegPricingItem", "getKegPricingItemForLiveTapPrice", "getPmbPriceAssignments",
  ]) scope[name] = load(name, scope);

  const currentTapItems = buildVerifiedCurrentBeerTapItems({ wallItems: [wall], tapPriceItems: [livePrice], isBeerTapPosition });
  scope.kegPricingItems = scope.buildKegPricingCatalog([wall], currentTapItems);
  assert.equal(getKegOrderKey("Run Wild"), id);
  assert.equal(getKegOrderKey("Athletic Run Wild IPA 24 Pack (12 oz Cans)"), "athletic-run-wild-ipa-24-pack-12-oz-cans");
  assert.deepEqual(Array.from(scope.kegPricingItems, item => item.id), [id]);
  const kegItem = scope.getKegPricingItemForLiveTapPrice(livePrice);
  assert.equal(scope.getKegPricingItemForLiveTapPrice({ ...livePrice, name: "Run Wild" }), kegItem);
  assert.equal(scope.getKegCatalogUnitCost(kegItem), 91.50 / 992);

  const recommendations = load("getWeeklyPlanRecommendations", scope)({ live: true });
  const plan = buildWeeklyActionPlan({ recommendations });
  assert.equal(plan.summary.missingPriceCount, 0);
  assert.equal(plan.orders.beerKegs[0].quantity, 1);
  assert.equal(plan.orders.beerKegs[0].estimatedCost, 91.50);
  assert.equal(plan.orders.beerKegs[0].vendorSku, "010033");

  const input = load("buildPricingAdvisorInput", scope)({ livePrice, kegItem });
  const advice = evaluatePricingRecommendation(input, { now: new Date("2026-12-07T17:01:00Z") });
  assert.equal(advice.issues.some(issue => issue.severity === "blocker"), false);
  assert.equal(advice.currentMarginPercent.toFixed(2), "81.91");
});
test("keg screen does not calculate an order for an unassigned seasonal placeholder", () => {
  const result = load("getKegNeedCalculation", {
    getKegLiveRow: () => ({}), getKegCurrentFraction: () => 0.115,
    getKegDisplayBrand: () => "Coming Soon!", getWeeklyUsageForKegItem: () => ({}),
    getSixWeekUsage: () => ({}), isLiquorOunceTap: () => false, toNumber: Number,
    getKegOnDeckItem: () => null, clean: value => String(value || "").trim(),
    getTapOrderProductName, isPricingPlaceholder, normalizeTitle: value => String(value || "").toLowerCase(),
  })(tap);
  assert.equal(result, null);
});


test("Tap 28 retains Octoberfest while PMB shows Coming Soon, until a real replacement is selected", () => {
  const saved = { tapNumber: 28, name: "Octoberfest", history: [{ label: "10/5/2026 - 10/11/2026", source: "PMB", volumeOz: 960 }] };
  const result = recommend({}, saved);
  assert.equal(result.orderProductName, "Octoberfest");
  assert.ok(result.orderQty > 0);
  assert.equal(getTapOrderProductName({ ...tap, name: "Winter White Ale" }, saved), "Winter White Ale");
  assert.equal(getTapOrderProductName(tap, saved, { name: "Winter White Ale" }), "Winter White Ale");
  assert.equal(getTapOrderProductName(tap, { ...saved, tapNumber: 29 }), "");
});
test("cached Tap 28 placeholder resolves to the saved Octoberfest keg price without changing its quantity", () => {
  const scope = pricingScope();
  scope.liveParRecommendations.items = [{ ...tap, isKegTap: true, orderQty: 1, actionType: "order", orderProductName: "Coming Soon!" }];
  scope.weeklyUsageItems = [{ tapNumber: 28, name: "Octoberfest" }];
  scope.getTapOrderProductName = getTapOrderProductName;
  scope.getSavedTapOrderProduct = getSavedTapOrderProduct;
  scope.weeklyUsageArchivedItems = [];
  scope.getKegPricingItem = name => name === "Octoberfest" ? { id: "octoberfest", name, vendor: "Heidelberg" } : null;
  scope.getKegVendorCatalogProduct = () => null;
  scope.getKegPrice = () => 182;
  scope.getOrderingSku = () => "";
  const result = load("getWeeklyPlanRecommendations", scope)({ live: true });
  assert.equal(result[0].orderProductName, "Octoberfest");
  assert.equal(result[0].orderQty, 1);
  assert.equal(result[0].unitCost, 182);
  assert.equal(buildWeeklyActionPlan({ recommendations: result }).summary.missingPriceCount, 0);
});

const archivedOctoberfest = {
  tapNumber: 28, name: "Octoberfest", replacedAt: "2026-10-12T15:08:14.581Z", replacedBy: "Coming Soon!",
  history: [{ label: "9/28/2026 - 10/4/2026", source: "PMB", hasValue: true, volumeOz: 960.56 }],
};
test("a weekly refresh preserves the archived Octoberfest identity and usage for ordering", () => {
  const active = [{ ...tap, history: [{ label: "10/5/2026 - 10/11/2026", hasValue: false, volumeOz: 0 }] }];
  const archived = [
    { ...archivedOctoberfest, name: "Summer Ale 1", replacedAt: "2026-09-28T21:32:03.534Z", replacedBy: "Octoberfest" },
    archivedOctoberfest,
  ];
  const saved = getSavedTapOrderProduct(tap, active, archived);
  assert.equal(saved, archivedOctoberfest);
  const result = recommend({}, saved);
  assert.equal(result.orderProductName, "Octoberfest");
  assert.equal(result.orderQty, 1);
  assert.ok(result.avgWeeklyKegs > 0);
  const scope = { isPricingPlaceholder, getSavedTapOrderProduct, getKegLiveRow: () => tap, weeklyUsageItems: active, weeklyUsageArchivedItems: archived };
  assert.equal(load("getWeeklyUsageForKegItem", scope)(tap, tap.name), archivedOctoberfest);
});
test("retention cannot revive an older beer after a real replacement or cross physical taps", () => {
  const active = [{ ...tap }];
  assert.equal(getSavedTapOrderProduct(tap, active, [{ ...archivedOctoberfest, tapNumber: 29 }]), active[0]);
  assert.equal(getSavedTapOrderProduct(tap, active, [{ ...archivedOctoberfest, replacedBy: "Winter White Ale" }]), active[0]);
  const replacement = { ...tap, name: "Winter White Ale" };
  assert.equal(getSavedTapOrderProduct(replacement, [replacement], [archivedOctoberfest]), replacement);
  assert.equal(getTapOrderProductName(replacement, archivedOctoberfest), "Winter White Ale");
  assert.equal(getTapOrderProductName(tap, archivedOctoberfest, { name: "Winter White Ale" }), "Winter White Ale");
});

test("a newly needed Buffalo Trace Bourbon tap matches the saved Buffalo Trace bottle price", () => {
  const scope = pricingScope();
  scope.normalizeIngredientAlias = load("normalizeIngredientAlias", {
    clean: value => String(value || "").trim(), getPreparedIngredientCanonicalName: () => "",
    titleCaseIngredientName: value => value,
  });
  scope.normalizeLiquorTapProductName = value => value.replace(/\s+[123]$/, "");
  scope.slugify = value => value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  scope.ingredients = [];
  scope.getVendorMapping = id => id === "buffalo-trace" ? { unitPrice: 34.78, vendor: "OHLQ", preferredSku: "1499L" } : null;
  scope.liveParRecommendations.items = [{ name: "Buffalo Trace Bourbon 3", isLiquorTap: true, orderQty: 3, actionType: "order" }];
  const result = load("getWeeklyPlanRecommendations", scope)({ live: true });
  assert.equal(result[0].orderProductName, "Buffalo Trace");
  assert.equal(result[0].unitCost, 34.78);
  assert.equal(buildWeeklyActionPlan({ recommendations: result }).summary.missingPriceCount, 0);
});
