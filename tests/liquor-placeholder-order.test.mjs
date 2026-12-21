import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { sanitizeKegPlanSnapshot } from "../lib/inventory-store.mjs";
import { buildRawRecommendation, getTapStateKey } from "../lib/par-agent.mjs";
import { netRollingLiquorTapRecommendations } from "../public/rolling-cocktail-ingredients.mjs";
import { getSavedTapOrderProduct } from "../public/tap-order-product.mjs";
import { buildWeeklyActionPlan, normalizeLiquorTapProductName } from "../public/weekly-action-plan.mjs";

const now = new Date("2026-12-21T17:00:00Z");
const slot = { tapNumber: 91, wall: "Karaoke", type: "Shots", templateBrand: "Pink Whitney (Vodka) 2" };
const tap = { ...slot, key: getTapStateKey(slot), name: "Coming Soon!", plu: 11111 };
const previous = {
  ...slot, name: "Don Julio Blanco Tequila 2", plu: 115468, displayUnit: "oz",
  replacedAt: "2026-12-21T16:41:01.133Z", replacedBy: "Coming Soon!",
  history: [{ source: "PMB", label: "12/14/26 - 12/20/26", value: 45, volumeOz: 45, hasValue: true }],
};

function recommend({ live = tap, archived = [previous], onDeck } = {}) {
  const saved = getSavedTapOrderProduct(live, [live], archived);
  return buildRawRecommendation(live, { fillLevelPercent: 95, rawKegSize: 500 }, [{ volumeOz: 999 }],
    { onDeckOverrides: { [tap.key]: onDeck } }, {}, saved, { now, archivedItems: archived });
}

test("a liquor placeholder uses the last confirmed product on this tap and keeps its physical key", () => {
  const earlier = { ...previous, name: slot.templateBrand, plu: 9000, replacedBy: previous.name, replacedAt: "2026-11-08T12:00:00Z" };
  const item = recommend({ archived: [earlier, previous] });
  assert.equal(item.key, "karaoke-91-pink-whitney-vodka-2");
  assert.equal(item.name, previous.name);
  assert.equal(item.orderProductName, previous.name);
  assert.equal(item.plu, previous.plu);
  assert.equal(item.currentStockOunces, 0);
  assert.equal(item.avgWeeklyOunces, 45);
  assert.equal(item.bottleOz, 59.1745);
  assert.equal(item.orderQty, 2);
  assert.equal(item.refillBottleQty, 2);
  assert.equal(tap.name, "Coming Soon!");
});

test("the frozen recommendation reaches the dashboard's Don Julio bottle pricing and weekly order", () => {
  const snapshot = sanitizeKegPlanSnapshot({ generatedAt: now.toISOString(), items: [recommend()] });
  const source = readFileSync(new URL("../public/dashboard.js", import.meta.url), "utf8");
  const context = vm.createContext({
    getCurrentMondayKegPlanSnapshot: () => snapshot,
    getWeeklyPlanInventoryItems: () => [], inventoryItems: [], ingredients: [], priceOverrides: {},
    netRollingLiquorTapRecommendations, normalizeLiquorTapProductName,
    clean: value => String(value || "").trim(), toNumber: value => Number(value) || 0,
    slugify: value => value.toLowerCase().replaceAll(" ", "-"),
    getPreparedIngredientCanonicalName: () => "", titleCaseIngredientName: value => value,
    getVendorMapping: id => id === "don-julio-blanco"
      ? { vendor: "OHLQ", preferredSku: "2722D", productName: "Don Julio Blanco Tequila 1.75L", unitPrice: 98.70 }
      : null,
  });
  for (const name of ["normalizeIngredientAlias", "getWeeklyPlanLiquorBottleCost", "getWeeklyPlanRecommendations"]) {
    const start = source.indexOf(`function ${name}(`);
    assert.ok(start >= 0, name);
    vm.runInContext(source.slice(start, source.indexOf("\n}\n", start) + 2), context);
  }
  const plan = buildWeeklyActionPlan({ recommendations: context.getWeeklyPlanRecommendations() });
  assert.equal(plan.orders.liquorTapBottles.length, 1);
  const [order] = plan.orders.liquorTapBottles;
  assert.equal(order.name, "Don Julio Blanco");
  assert.equal(order.id, tap.key);
  assert.equal(order.vendorSku, "2722D");
  assert.equal(order.quantity, 2);
  assert.equal(plan.summary.missingPriceCount, 0);
});

test("retained liquor uses its own package size and never a placeholder bottle size", () => {
  const result = recommend({ live: { ...tap, bottleOz: 59.1745 }, archived: [{ ...previous, bottleOz: 25.3605 }] });
  assert.equal(result.bottleOz, 25.3605);
  assert.equal(result.orderQty, 5);
});

test("a specific On Deck liquor takes precedence without borrowing the previous product's pours", () => {
  const onDeck = { name: "Buffalo Trace Bourbon 2", kind: "liquor", plu: 22222, onHandUnit: "oz" };
  const item = recommend({ onDeck });
  assert.equal(item.orderProductName, onDeck.name);
  assert.equal(item.plu, onDeck.plu);
  assert.equal(item.bottleOz, 33.814);
  assert.equal(item.orderQty, 3);
  assert.equal(item.usageSampleWeeks, 0);
});

test("without a confirmed liquor identity there is no purchase or refill", () => {
  for (const options of [
    { archived: [] },
    { archived: [{ ...previous, tapNumber: 90 }] },
    { archived: [{ ...previous, replacedBy: "Different Tequila 2" }] },
    { archived: [{ ...previous, displayUnit: "kegs" }] },
    { archived: [{ ...previous, plu: tap.plu }] },
    { archived: [previous, { ...previous, name: "Another brand", plu: 9999 }] },
    { archived: [previous, { ...previous, plu: 9999 }] },
    { archived: [{ ...previous, tapAssignmentUnknown: true }] },
    { archived: [{ ...previous, type: "Cocktail" }] },
    { archived: [{ ...previous, replacedAt: "2026-12-22T17:00:00Z" }] },
    { onDeck: { name: "Some IPA", kind: "beer" } },
  ]) {
    const item = recommend(options);
    assert.equal(item.orderQty, 0);
    assert.equal(item.refillBottleQty, 0);
    assert.equal(item.actionType, "none");
    assert.equal(item.orderProductName, "");
  }
});

test("a real replacement uses its own identity and current level", () => {
  const live = { ...tap, name: "Absolut Vanilia 2", plu: 23456 };
  const item = recommend({ live, onDeck: { name: "Test vodka", kind: "liquor" } });
  assert.equal(item.orderProductName, live.name);
  assert.equal(item.plu, live.plu);
  assert.equal(item.currentStockOunces, 475);
  assert.equal(item.bottleOz, 33.814);
});
