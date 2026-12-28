import assert from "node:assert/strict";
import test from "node:test";
import { buildSavedBeerCatalog, withSavedBeerCatalog } from "../lib/weekly-beer-adjustment-catalog.mjs";
import { applyWeeklyOrderTrackingUpdate, buildWeeklyOrderTracking } from "../lib/weekly-order-tracking.mjs";
import { createWeeklyPlanSnapshot } from "../public/weekly-action-plan.mjs";

test("a locked week offers off-plan beers from its own counts and receives a manual keg at its counted tap", async () => {
  const generatedAt = "2026-11-23T21:45:46.089Z";
  const now = () => new Date(generatedAt);
  const tap = (tapNumber, name, wall = "Main") => ({ key: `tap-${tapNumber}`, name, wall, tapNumber });
  const taps = [tap(78, "Pabst Blue Ribbon 2", "Karaoke"), tap(24, "Pabst Blue Ribbon 1"),
    tap(28, "Christmas Ale 1"), tap(44, "Triple Jam Cider 1"), tap(95, "Spiked Pink Lemonade", "Karaoke")];
  const original = { generatedAt, items: [], weeklyPlanSnapshot: createWeeklyPlanSnapshot({ generatedAt }) };
  const enriched = await withSavedBeerCatalog(original, {
    readInventory: async () => ({ snapshots: [
      { kegPlanSnapshot: { generatedAt: "2026-11-16", tapInputs: [tap(24, "Miller Lite")] } },
      { kegPlanSnapshot: { generatedAt, tapInputs: taps } },
    ] }),
    readDashboard: async () => ({ initialized: true, data: { pricing: { kegPriceOverrides: {
      "christmas-ale": { kegPrice: "190", vendorMapping: { vendor: "Bonbright" } },
    } } } }),
  });
  const before = buildWeeklyOrderTracking(enriched, now());
  const choices = before.adjustmentCatalog.filter(item => item.lineType === "Beer keg");
  assert.deepEqual(choices.map(item => [item.name, item.vendor, item.currentPlanQuantity, item.unitCost]),
    [["Christmas Ale", "Bonbright", 0, 190], ["Pabst Blue Ribbon", "Bonbright", 0, 89],
      ["Triple Jam Cider", "Heidelberg", 0, 189]]);
  assert.equal(before.itemCount, 0);
  assert.equal(choices[2].vendorSku, "041189-C");
  const save = applyWeeklyOrderTrackingUpdate(enriched, {
    action: "set-order-adjustments", generatedAt, adjustedBy: "Manager",
    adjustments: choices.map(item => ({ catalogId: item.catalogId, vendor: item.vendor, quantity: 1,
      expectedQuantity: 0, reason: "Thanksgiving week" })),
  }, { role: "owner", now });
  const orders = buildWeeklyOrderTracking(save, now()).vendors.flatMap(vendor => vendor.items);
  assert.deepEqual(orders.map(line => [line.name, line.quantity,
    line.kegDestinations.filter(d => d.quantity > 0).map(d => [d.tapNumber, d.quantity])]),
  [["Christmas Ale", 1, [[28, 1]]], ["Pabst Blue Ribbon", 1, [[24, 1]]], ["Triple Jam Cider", 1, [[44, 1]]]]);
  assert.deepEqual(original.weeklyPlanSnapshot.plan.orders.beerKegs, []);
  assert.equal(await withSavedBeerCatalog(save), save);
});

test("an off-plan Cold Snap keg uses its BEES code even when Provi has no price match", () => {
  const generatedAt = "2026-12-28T20:56:13.142Z";
  const now = () => new Date(generatedAt);
  const tap = { key: "main-28-summer-ale-1", name: "Cold Snap 1", wall: "Main", tapNumber: 28 };
  const vendorMapping = { vendor: "Heidelberg", productName: "Samuel Adams Cold Snap",
    orderingSystem: "BEES", orderingSku: "048188-C", orderingStatus: "confirmed",
    requireExactMatch: true, preferredSku: "", matchStatus: "pending" };
  const catalog = (mapping) => buildSavedBeerCatalog([tap], {
    "cold-snap": { kegPrice: "182", kegOz: "1984", vendorMapping: mapping },
  });
  const savedBeerCatalog = catalog(vendorMapping);
  const recommendations = { generatedAt, items: [], weeklyPlanSnapshot: {
    ...createWeeklyPlanSnapshot({ generatedAt }), savedBeerCatalog,
  } };
  const before = buildWeeklyOrderTracking(recommendations, now());
  const choice = before.adjustmentCatalog.find(item => item.name === "Cold Snap");
  assert.equal(before.itemCount, 0);
  assert.equal(choice?.orderable, true);
  assert.equal(choice.currentOrderQuantity, 0);
  assert.equal(choice.vendor, "Heidelberg");
  assert.equal(choice.vendorSku, "048188-C");
  assert.equal(choice.unitCost, 182);
  const adjusted = applyWeeklyOrderTrackingUpdate(recommendations, {
    action: "set-order-adjustments", generatedAt, adjustedBy: "Manager",
    adjustments: [{ catalogId: choice.catalogId, vendor: choice.vendor, quantity: 1,
      expectedQuantity: 0, reason: "Seasonal keg" }],
  }, { role: "owner", now });
  const [line] = buildWeeklyOrderTracking(adjusted, now()).vendors.flatMap(vendor => vendor.items);
  assert.equal(line.name, "Cold Snap");
  assert.deepEqual(line.kegDestinations.map(d => [d.tapNumber, d.quantity]), [[28, 1]]);

  const matched = { ...vendorMapping, preferredSku: "PROVI-ONLY", matchStatus: "matched" };
  assert.equal(catalog(matched)[0].vendorSku, "048188-C");
  assert.deepEqual(catalog({ ...matched, orderingSku: "", orderingStatus: "needs-confirmation" }), []);
});
