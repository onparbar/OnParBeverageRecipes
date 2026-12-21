import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { REQUIRED_INGREDIENT_PRICE_DEFAULTS } from "../public/ingredient-price-defaults.mjs";
import { getCanonicalTapDisplayName, isRetiredProduct, resolveCanonicalTap } from "../public/canonical-tap-resolution.mjs";
import { buildInventoryPosition, buildOperationalRecommendation } from "../public/operations-truth-model.mjs";
import { isPricingPlaceholder } from "../public/pricing-placeholders.mjs";
import { getPlaceholderLiquorProduct, getSavedTapOrderProduct } from "../public/tap-order-product.mjs";

const source = readFileSync(new URL("../public/dashboard.js", import.meta.url), "utf8");
const tap = { id: "karaoke-91-pink-whitney-vodka-2", tapNumber: 91, wall: "Karaoke", type: "Shots", brand: "Pink Whitney (Vodka) 2" };
const empty = { tapNumber: 91, name: "Coming Soon!", plu: 11111, deviceId: 300, lineNum: 1 };
const previous = {
  tapNumber: 91, name: "Don Julio Blanco Tequila 2", plu: 115468, displayUnit: "oz", type: "Shots",
  replacedAt: "2026-12-20T12:00:00Z", replacedBy: empty.name,
};
const patio = { tapPosition: 6, wall: "Patio", name: "Pink Whitney Vodka 3", plu: 112354, chargePerOz: 3 };

function dashboard(overrides = {}) {
  const scope = vm.createContext({
    getCanonicalTapDisplayName, resolveCanonicalTap, isRetiredProduct, isPricingPlaceholder, getSavedTapOrderProduct,
    getPlaceholderLiquorProduct: (row, saved, onDeck, archive) =>
      getPlaceholderLiquorProduct(row, saved, onDeck, archive, new Date("2026-12-21T16:00:00Z")),
    toNumber: Number, clean: value => String(value ?? "").trim(), normalizeTitle: value => String(value).toLowerCase(),
    getKegLiveRow: () => empty, getKegItemKey: item => item.id, tapReplacementOverrides: {},
    weeklyUsageItems: [empty], weeklyUsageArchivedItems: [previous],
    liveTapPriceItems: [patio], liveTapPricingUpdatedAt: "2026-12-21T16:00:00Z",
    ...overrides,
  });
  for (const name of [
    "isLiquorOunceTap", "getLiveTapPriceForKegWallItem", "getNamedKegProduct", "getKegCanonicalResolution",
    "getRetainedShotProduct", "getKegDisplayBrand", "getWeeklyUsageForKegItem", "getKegNeedCalculation",
    "getWallReplacementName", "renderTapChangeControls", "pushKegLevelAdjustment", "replaceTapWithProduct",
  ]) {
    const start = source.indexOf(`function ${name}(`);
    assert.notEqual(start, -1, name);
    vm.runInContext(source.slice(source.lastIndexOf("\n", start) + 1, source.indexOf("\n}\n", start) + 2), scope);
  }
  return scope;
}

test("Karaoke retains its own last shot and calculates a refill with zero connected ounces", () => {
  const ui = dashboard({
    getSixWeekUsage: () => ({ average: 5.58, sampleWeeks: 6 }), buildInventoryPosition, buildOperationalRecommendation,
    normalizeIngredientAlias: String, normalizeLiquorTapProductName: String, slugify: String, inventoryItems: [], priceOverrides: {},
    getVendorMapping: name => name === previous.name ? { bottleOz: 59.1745 } : null,
    getKegOnDeckItem: () => null, getTapReplacementProductOptions: () => "", activeKegAdjustKey: tap.id,
    escapeHtml: String, kegConfigUpdateRunning: false, renderProductNewBadge: () => "",
  });
  const display = ui.getKegDisplayBrand(tap);
  assert.equal(display, previous.name);
  assert.equal(ui.getKegCanonicalResolution(tap, empty).product.name, empty.name);
  assert.equal(ui.getKegNeedCalculation(tap).orderQuantity, 2);
  const html = ui.renderTapChangeControls(tap, empty, display);
  assert.match(html, /Don Julio Blanco Tequila 2/);
  assert.match(html, /PMB shows Coming Soon!/);
  assert.doesNotMatch(html, /Pink Whitney/i);
  assert.equal(ui.getWallReplacementName(tap), "");
});

test("before shared pricing loads, the Don Julio shot wall still uses the 1.75 L refill batch", () => {
  const bundled = source.match(/const DEFAULT_PRICE_OVERRIDES = (\{[\s\S]*?\n\});/);
  assert.ok(bundled);
  const priceOverrides = vm.runInNewContext(`(${bundled[1]})`, { REQUIRED_INGREDIENT_PRICE_DEFAULTS });
  const ui = dashboard({
    getSixWeekUsage: () => ({ average: 5.58, sampleWeeks: 6 }), buildInventoryPosition, buildOperationalRecommendation,
    normalizeIngredientAlias: () => "Don Julio Blanco", normalizeLiquorTapProductName: String,
    slugify: name => name.toLowerCase().replaceAll(" ", "-"), inventoryItems: [], priceOverrides,
  });
  assert.equal(ui.getKegNeedCalculation(tap).orderQuantity, 2);
});

test("pricing and controller assignments cannot be borrowed by template name or stale PLU", () => {
  const ui = dashboard({ kegLiveLevels: new Map([["pink whitney", patio]]), weeklyUsageArchivedItems: [] });
  assert.equal(ui.getNamedKegProduct(tap), null);
  assert.equal(ui.getLiveTapPriceForKegWallItem(tap, null), null);
  assert.equal(ui.getLiveTapPriceForKegWallItem({ wall: "Patio", tapNumber: 6 }, null), patio);
  assert.equal(ui.getKegDisplayBrand(tap), empty.name);
  ui.weeklyUsageArchivedItems = [previous, { ...previous, plu: 20000 }];
  assert.equal(ui.getKegDisplayBrand(tap), empty.name);
  ui.weeklyUsageArchivedItems = [previous];
  ui.liveTapPriceItems = [{ ...patio, wall: tap.wall, tapPosition: tap.tapNumber }];
  const installed = { ...empty, name: "Buffalo Trace Bourbon 2", plu: 55555 };
  assert.equal(ui.getKegDisplayBrand(tap, installed), installed.name);
  assert.equal(ui.getKegDisplayBrand({ ...tap, tapNumber: 44 }, { ...empty, tapNumber: 44 }), empty.name);
});

test("both device confirmation dialogs identify the actual PMB placeholder, device and line", async () => {
  const confirmations = [];
  const ui = dashboard({
    kegWallItems: [tap], getKegWallItemByKey: () => tap, cssEscape: String,
    document: { querySelector: selector => selector.includes("percent") ? { value: "50" } : null },
    getReplacementOptionDetails: () => ({ item: {} }), buildTapReplacementTarget: () => ({ name: "New product" }),
    getWallTapProductName: String,
    confirmDashboardAction: (title, details) => { confirmations.push([title, ...details].join(" ")); return false; },
  });
  await ui.pushKegLevelAdjustment(tap.id);
  await ui.replaceTapWithProduct("pmb:12345", tap.id);
  assert.equal(confirmations.length, 2);
  for (const text of confirmations) {
    assert.match(text, /Coming Soon!/);
    assert.match(text, /PLU 11111, device 300, line 1/);
    assert.doesNotMatch(text, /Pink Whitney|Don Julio/);
  }
});
