import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { applyStaffPrepPlanUpdate, buildStaffPrepPlan } from "../lib/staff-prep-plan.mjs";
import { planLiquorRefillRemoval } from "../lib/weekly-liquor-refills.mjs";
import { applyWeeklyOrderTrackingUpdate, buildWeeklyOrderTracking } from "../lib/weekly-order-tracking.mjs";
import { createWeeklyPlanSnapshot } from "../public/weekly-action-plan.mjs";

const generatedAt = "2026-12-21T16:41:14.981Z";
const now = () => new Date("2026-12-22T15:00:00Z");
const owner = { role: "owner", name: "Manager" };
const donJulio = "Don Julio Blanco Tequila";

function tap(tapNumber, name, vendorSku, refillBottleQty, cabinetUsedQty = 0) {
  const orderQty = refillBottleQty - cabinetUsedQty;
  return {
    key: "tap-" + tapNumber, tapNumber, wall: tapNumber === 91 ? "Karaoke" : "Patio",
    name: name + (tapNumber === 91 ? " 2" : " 3"), isLiquorTap: true,
    vendor: "OHLQ", vendorProductName: name, vendorSku, unitCost: 25,
    actionType: orderQty ? "order" : "none", orderQty, refillBottleQty,
    cabinetUsedQty, cabinetInventoryId: "cabinet-" + vendorSku,
  };
}

function fixture(items, inventoryItems = []) {
  return {
    generatedAt, items,
    weeklyPlanSnapshot: createWeeklyPlanSnapshot({
      generatedAt, publishedAt: generatedAt, recommendations: items, inventoryItems,
    }),
  };
}

function adjustment(state, sku, quantity, category = "liquorTapBottles") {
  const item = buildWeeklyOrderTracking(state, now()).adjustmentCatalog
    .find(row => row.orderCategory === category && row.vendorSku === sku);
  assert.ok(item, "Missing catalog line for " + category + " " + sku);
  return {
    catalogId: item.catalogId, vendor: item.vendor, expectedQuantity: item.currentOrderQuantity,
    quantity, reason: "Manager order review",
  };
}

function update(state, action, payload) {
  const original = structuredClone(state);
  const next = applyWeeklyOrderTrackingUpdate(state, {
    action, generatedAt, adjustedBy: owner.name, ...payload,
  }, { role: owner.role, now });
  assert.deepEqual(state, original);
  assert.deepEqual(next.weeklyPlanSnapshot.plan.orders, original.weeklyPlanSnapshot.plan.orders);
  assert.deepEqual(next.items.map(item => item.orderQty), original.items.map(item => item.orderQty));
  return next;
}

function assertRefills(state, expected) {
  const quantities = rows => rows.map(row => [row.tapNumbers, row.quantity])
    .sort(([a], [b]) => a[0] - b[0]);
  assert.deepEqual(quantities(buildStaffPrepPlan(state).liquorRefills), expected, "Staff checklist");
  assert.deepEqual(quantities(state.weeklyPlanSnapshot.plan.prep.liquorRefills), expected, "Saved weekly plan");
}

function dismiss(state, tapNumber) {
  const item = buildStaffPrepPlan(state).liquorRefills.find(row => row.tapNumbers.includes(tapNumber));
  return planLiquorRefillRemoval({ initialized: true, revision: 8, recommendations: state }, {
    action: "subtract", generatedAt, expectedRevision: 8, requestId: randomUUID(),
    itemId: item.id, expectedQuantity: item.quantity,
  }, owner, now()).recommendations;
}

test("bulk removals drop unstocked refills and leave exactly the bottles allocated from the cabinet", () => {
  const state = fixture([
    tap(9, "Absolut Raspberri Vodka", "RAS", 5),
    tap(10, "Absolut Vanilia Vodka", "VAN", 5, 2),
    tap(91, donJulio, "2722D", 4),
  ]);
  const removed = update(state, "set-order-adjustments", {
    adjustments: [adjustment(state, "RAS", 0), adjustment(state, "VAN", 0)],
  });
  assertRefills(removed, [[[10], 2], [[91], 4]]);
  assert.deepEqual(removed.items.map(item => item.cabinetUsedQty), [0, 2, 0]);
  const undone = update(removed, "remove-order-adjustment", adjustment(removed, "RAS"));
  assertRefills(undone, [[[9], 5], [[10], 2], [[91], 4]]);
  const added = update(undone, "set-order-adjustment", adjustment(undone, "VAN", 3));
  assertRefills(added, [[[9], 5], [[10], 5], [[91], 4]]);
});

function groupedTaps() {
  return fixture([
    tap(4, donJulio, "2722D", 2, 2),
    tap(5, donJulio, "2722D", 3, 1),
    tap(91, donJulio, "2722D", 2),
  ]);
}

test("shared refills retain a fully covered tap outside the order and a partially covered tap on it", () => {
  const state = groupedTaps();
  assert.deepEqual(state.weeklyPlanSnapshot.plan.orders.liquorTapBottles[0].tapNumbers, [5, 91]);
  assertRefills(state, [[[4, 5, 91], 7]]);
  const removed = update(state, "set-order-adjustment", adjustment(state, "2722D", 0));
  assertRefills(removed, [[[4, 5], 3]]);
  assert.deepEqual(removed.items.map(item => item.refillBottleQty), [2, 1, 0]);
  const undone = update(removed, "remove-order-adjustment", adjustment(removed, "2722D"));
  assertRefills(undone, [[[4, 5, 91], 7]]);
});

test("undo restores only automatic removals and respects a prior manual ×", () => {
  const state = dismiss(fixture([
    tap(9, "Absolut Raspberri Vodka", "RAS", 5),
    tap(10, "Absolut Vanilia Vodka", "VAN", 3),
  ]), 9);
  const removed = update(state, "set-order-adjustments", {
    adjustments: [adjustment(state, "RAS", 0), adjustment(state, "VAN", 0)],
  });
  assertRefills(removed, []);
  const undone = update(removed, "remove-order-adjustment", adjustment(removed, "RAS"));
  const restored = update(undone, "remove-order-adjustment", adjustment(undone, "VAN"));
  assertRefills(restored, [[[10], 3]]);
  assert.deepEqual(restored.prepRemovals, state.prepRemovals);
});

test("a manual × on the remaining cabinet group prevents re-adding any of its taps", () => {
  const state = groupedTaps();
  const removed = update(state, "set-order-adjustment", adjustment(state, "2722D", 0));
  assertRefills(removed, [[[4, 5], 3]]);
  const dismissed = dismiss(removed, 4);
  const added = update(dismissed, "set-order-adjustment", adjustment(dismissed, "2722D", 4));
  assertRefills(added, []);
  assert.deepEqual(added.items.map(item => item.cabinetUsedQty), [0, 0, 0]);
  assert.deepEqual(added.prepRemovals, dismissed.prepRemovals);
});

test("completed refills keep their taps, actual count and staff sign-off through removal or undo", () => {
  for (const afterRemoval of [false, true]) {
    const state = groupedTaps();
    const before = afterRemoval ? update(state, "set-order-adjustment", adjustment(state, "2722D", 0)) : state;
    const [task] = buildStaffPrepPlan(before).liquorRefills;
    const completed = applyStaffPrepPlanUpdate(before, {
      generatedAt, itemId: task.id, completed: true, preparedBy: "Sam", actualQuantity: 2,
    }, { now });
    const next = afterRemoval
      ? update(completed, "remove-order-adjustment", adjustment(completed, "2722D"))
      : update(completed, "set-order-adjustment", adjustment(completed, "2722D", 0));
    assertRefills(next, afterRemoval ? [[[4, 5], 3]] : [[[4, 5, 91], 7]]);
    assert.deepEqual(buildStaffPrepPlan(next).liquorRefills, buildStaffPrepPlan(completed).liquorRefills);
    assert.deepEqual(next.prepChecklist, completed.prepChecklist);
  }
});

test("removing the cabinet purchase with the same OHLQ SKU leaves tap refills alone", () => {
  const state = fixture([tap(91, donJulio, "2722D", 3)], [{
    id: "cabinet-2722D", group: "Liquor Cabinet", name: donJulio,
    vendor: "OHLQ", vendorSku: "2722D", vendorProductName: donJulio, orderUnits: 6, unitCost: 25,
  }]);
  const next = update(state, "set-order-adjustment", adjustment(state, "2722D", 0, "liquor"));
  assertRefills(next, [[[91], 3]]);
  assert.equal(adjustment(next, "2722D").expectedQuantity, 3);
  assert.equal(adjustment(next, "2722D", 0, "liquor").expectedQuantity, 0);
});

test("partial re-adds share the purchase once and never require pouring the excess from a supplier pack", () => {
  const state = fixture([
    { ...tap(4, donJulio, "2722D", 2, 1), orderQty: 2 },
    tap(91, donJulio, "2722D", 2),
  ]);
  let current = state;
  for (const [quantity, taps, bottles] of [
    [0, [4], 1], [1, [4], 2], [2, [4, 91], 3], [1, [4], 2], [0, [4], 1], [4, [4, 91], 4],
  ]) {
    current = update(current, "set-order-adjustment", adjustment(current, "2722D", quantity));
    assertRefills(current, [[taps, bottles]]);
  }
});

test("a stale quantity or an invalid second line leaves every refill alone", () => {
  const state = groupedTaps();
  const removal = adjustment(state, "2722D", 0);
  for (const edits of [[{ ...removal, expectedQuantity: 99 }], [removal, { ...removal, catalogId: "unknown" }]]) {
    assert.throws(() => update(state, "set-order-adjustments", { adjustments: edits }), { status: 409 });
    assertRefills(state, [[[4, 5, 91], 7]]);
  }
});

test("positive edits replace the tap quantity in either direction and undo restores each original tap", () => {
  const state = fixture([tap(4, donJulio, "2722D", 2), tap(91, donJulio, "2722D", 2)]);
  let current = state;
  for (const [quantity, expected] of [[6, [3, 3]], [2, [1, 1]], [5, [3, 2]], [1, [1, 0]], [6, [3, 3]]]) {
    current = update(current, "set-order-adjustment", adjustment(current, "2722D", quantity));
    assertRefills(current, [[quantity === 1 ? [4] : [4, 91], quantity]]);
    assert.deepEqual(current.items.map(item => item.refillBottleQty), expected);
    assert.equal(adjustment(current, "2722D").expectedQuantity, quantity);
  }
  const undone = update(current, "remove-order-adjustment", adjustment(current, "2722D"));
  assert.deepEqual(undone.items, state.items);
  assertRefills(undone, [[[4, 91], 4]]);
});

test("positive edits separate the tap bottles from cocktail prep on the same OHLQ product", () => {
  const sku = "9232D";
  const state = fixture([
    { ...tap(92, "Tito's Vodka", sku, 2), cabinetReservedForCocktails: 60 },
    { key: "daiquiri", actionType: "make", name: "Daiquiri", orderQty: 2, tapNumber: 1 },
  ], [{
    id: "tito-s", group: "Liquor Cabinet", name: "Tito's", vendor: "OHLQ", vendorSku: sku,
    vendorProductName: "Tito's Vodka", orderUnits: 24, unitCost: 25, cocktailPrepRequiredBottles: 48,
  }]);
  const increased = update(state, "set-order-adjustment", adjustment(state, sku, 6));
  assertRefills(increased, [[[92], 6]]);
  assert.equal(adjustment(increased, sku, 0, "liquor").expectedQuantity, 24);
  const prepOnly = update(increased, "set-order-adjustment", adjustment(increased, sku, 26, "liquor"));
  assertRefills(prepOnly, [[[92], 6]]);
  const both = update(prepOnly, "set-order-adjustments", {
    adjustments: [adjustment(prepOnly, sku, 18, "liquor"), adjustment(prepOnly, sku, 3)],
  });
  assertRefills(both, [[[92], 3]]);
  assert.equal(both.items[0].cabinetReservedForCocktails, 60);
  assert.equal(adjustment(both, sku, 0, "liquor").expectedQuantity, 18);
  assert.deepEqual(buildStaffPrepPlan(both).items, buildStaffPrepPlan(state).items);
});

test("an explicit order adds bottles only to the tap's original cabinet allocation", () => {
  for (const cabinet of [2, 4]) {
    const state = fixture([{ ...tap(4, donJulio, "2722D", 4, cabinet), cabinetReservedForCocktails: 8 }]);
    const changed = update(state, "set-order-adjustment", adjustment(state, "2722D", 3));
    assertRefills(changed, [[[4], 3 + cabinet]]);
    assert.equal(changed.items[0].cabinetUsedQty, cabinet);
    const undone = update(changed, "remove-order-adjustment", adjustment(changed, "2722D"));
    assertRefills(undone, [[[4], 4]]);
  }
});

test("completed and manually dismissed refills stay put after positive edits", () => {
  const state = fixture([tap(4, donJulio, "2722D", 4)]);
  const increased = update(state, "set-order-adjustment", adjustment(state, "2722D", 6));
  const dismissed = dismiss(increased, 4);
  assertRefills(update(dismissed, "set-order-adjustment", adjustment(dismissed, "2722D", 8)), []);
  const [task] = buildStaffPrepPlan(increased).liquorRefills;
  const completed = applyStaffPrepPlanUpdate(increased, {
    generatedAt, itemId: task.id, completed: true, preparedBy: "Sam", actualQuantity: 5,
  }, { now });
  const revised = update(completed, "set-order-adjustment", adjustment(completed, "2722D", 3));
  assert.deepEqual(buildStaffPrepPlan(revised).liquorRefills, buildStaffPrepPlan(completed).liquorRefills);
});

test("stale staff counts are rejected even if the taps did not change and actual bottles can still differ", () => {
  const state = fixture([tap(4, donJulio, "2722D", 4)]);
  const [old] = buildStaffPrepPlan(state).liquorRefills;
  const changed = update(state, "set-order-adjustment", adjustment(state, "2722D", 6));
  const payload = { generatedAt, itemId: old.id, expectedQuantity: 4, actualQuantity: 4, completed: true, preparedBy: "Sam" };
  assert.throws(() => applyStaffPrepPlanUpdate(changed, payload, { now }),
    { status: 409, code: "STAFF_LIQUOR_QUANTITY_CHANGED" });
  const checked = applyStaffPrepPlanUpdate(changed, { ...payload, expectedQuantity: 6, actualQuantity: 5 }, { now });
  const [saved] = buildStaffPrepPlan(checked).liquorRefills;
  assert.equal(saved.quantity, 6);
  assert.equal(saved.actualQuantity, 5);
});

test("a combined refill must still fit the staff checkoff limit", () => {
  const state = fixture([tap(4, donJulio, "2722D", 2), tap(91, donJulio, "2722D", 2)]);
  assert.throws(() => update(state, "set-order-adjustment", adjustment(state, "2722D", 100)),
    { code: "LIQUOR_REFILL_QUANTITY_INVALID" });
  assertRefills(state, [[[4, 91], 4]]);
});

test("a case is not a single bottle and undo preserves the original Buffalo Trace refill", () => {
  const state = fixture([tap(15, "Buffalo Trace", "1499L", 3)]);
  assert.equal(adjustment(state, "1499L").expectedQuantity, 1);
  const removed = update(state, "set-order-adjustment", adjustment(state, "1499L", 0));
  const undone = update(removed, "remove-order-adjustment", adjustment(removed, "1499L"));
  assertRefills(undone, [[[15], 3]]);
  const increased = update(state, "set-order-adjustment", adjustment(state, "1499L", 2));
  assertRefills(increased, [[[15], 3]]);
});
