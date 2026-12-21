import assert from "node:assert/strict";
import test from "node:test";
import { netRollingLiquorTapRecommendations } from "../public/rolling-cocktail-ingredients.mjs";

const raspberry = {
  name: "Absolut Raspberri Vodka 3", tapNumber: 9, isLiquorTap: true,
  actionType: "order", orderQty: 5, bottleOz: 25.3605,
};
const vanilla = {
  name: "Absolut Vanilia Vodka 3", tapNumber: 10, isLiquorTap: true,
  actionType: "order", orderQty: 3, bottleOz: 33.814,
};
function cabinet(id, name, onHand) {
  return { id, name, onHand, rollingIngredientVersion: 1, group: "Liquor Cabinet", hasCurrentCount: true };
}

test("Absolut tap and cabinet spelling variants match only their own flavor", () => {
  const citron = cabinet("citron", "Absolut Citron", 14);
  for (const [taps, stock] of [
    [[raspberry, vanilla], [cabinet("v", "Absolut Vanilla", 3), cabinet("r", "Absolut Raspberry", 5)]],
    [[{ ...raspberry, name: "Absolut Raspberry" }, { ...vanilla, name: "Absolut Vanilla Vodka" }],
      [cabinet("v", "Absolut Vanilia", 3), cabinet("r", "Absolut Raspberri Vodka", 5)]],
  ]) {
    const result = netRollingLiquorTapRecommendations(taps, [citron, ...stock]);
    assert.deepEqual(result.map(r => [r.cabinetInventoryId, r.orderQty, r.refillBottleQty]), [["r", 0, 5], ["v", 0, 3]]);
    assert.deepEqual(netRollingLiquorTapRecommendations(taps, [citron]), taps);
  }
});

test("unknown, stale, held or ambiguous cabinet counts never supply a refill", () => {
  const row = cabinet("v", "Absolut Vanilla", 3);
  for (const inventory of [
    [cabinet("plain", "Absolut Vodka", 10), cabinet("r", "Absolut Raspberry", 5)],
    [{ ...row, onHand: null }],
    [{ ...row, hasCurrentCount: false }],
    [{ ...row, orderHoldReason: "Verify count" }],
    [row, cabinet("other", "Absolut Vanilia Vodka", 3)],
  ]) {
    assert.deepEqual(netRollingLiquorTapRecommendations([vanilla], inventory), [vanilla]);
  }
});

test("taps share only whole bottles left after cocktail prep and reserve", () => {
  const stock = { ...cabinet("v", "Absolut Vanilia", 7.5), cocktailPrepRequiredBottles: 2, rollingReserveUnits: 1 };
  const second = { ...vanilla, tapNumber: 92, name: "Absolut Vanilla" };
  const results = netRollingLiquorTapRecommendations([vanilla, second], [stock]);
  assert.deepEqual(results.map(r => [r.cabinetUsedQty, r.orderQty, r.refillBottleQty]), [[3, 0, 3], [1, 3, 3]]);
});

test("cabinet matching preserves an explicit refill quantity including zero", () => {
  for (const refillBottleQty of [0, 2]) {
    const [result] = netRollingLiquorTapRecommendations(
      [{ ...vanilla, refillBottleQty }], [cabinet("v", "Absolut Vanilla", 3)],
    );
    assert.equal(result.refillBottleQty, refillBottleQty);
  }
});
