import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { buildWeeklyActionPlan } from "../public/weekly-action-plan.mjs";
import { buildStaffPrepPlan } from "../lib/staff-prep-plan.mjs";
import { planLiquorRefillRemoval } from "../lib/weekly-liquor-refills.mjs";
import { buildWeeklyOrderTracking } from "../lib/weekly-order-tracking.mjs";

const generatedAt = "2026-12-21T16:41:14.981Z";
const now = new Date("2026-12-22T15:00:00Z");
const owner = { role: "owner", name: "Manager" };

function fixture() {
  const liquor = (name, tapNumber, quantity) => ({
    key: "tap-" + tapNumber, name, tapNumber, wall: tapNumber === 91 ? "Karaoke" : "Patio",
    isLiquorTap: true, orderQty: quantity, refillBottleQty: quantity, actionType: "order", vendor: "OHLQ",
  });
  const items = [
    liquor("Absolut Raspberri Vodka 3", 9, 5), liquor("Absolut Vanilia Vodka 3", 10, 3),
    liquor("Don Julio Blanco Tequila 3", 4, 2), liquor("Don Julio Blanco Tequila 2", 91, 2),
    { key: "cocktail", tapNumber: 60, name: "Lemon Drop Martini 1", wall: "Main", actionType: "make", orderQty: 1 },
  ];
  const plan = buildWeeklyActionPlan({ recommendations: items });
  const recommendations = {
    generatedAt, items, weeklyPlanSnapshot: { version: 3, generatedAt, plan },
    weeklyOrderTracking: { vendors: { "vendor:ohlq": { vendor: "OHLQ", orderedAt: generatedAt, orderedBy: "Owner" } } },
    prepChecklist: {},
  };
  return { initialized: true, revision: 8, recommendations };
}

function requestFor(state, tap) {
  const item = buildStaffPrepPlan(state.recommendations).liquorRefills.find(row => row.tapNumbers.includes(tap));
  return { action: "subtract", generatedAt, expectedRevision: state.revision, requestId: randomUUID(),
    itemId: item.id, expectedQuantity: item.quantity };
}

test("removing both Absolut refills changes only checklist work and leaves supplier records untouched", () => {
  const state = fixture();
  const original = structuredClone(state);
  const staff = buildStaffPrepPlan(state.recommendations);
  const tracking = buildWeeklyOrderTracking(state.recommendations, now);
  let next = state;
  for (const tap of [9, 10]) {
    const body = requestFor(next, tap);
    const result = planLiquorRefillRemoval(next, body, owner, now);
    next = { ...next, recommendations: result.recommendations, revision: next.revision + 1 };
    assert.equal(next.recommendations.publishedStateRevision, next.revision);
    assert.deepEqual(planLiquorRefillRemoval(next, body, owner, now), { duplicate: true, message: result.message });
    assert.throws(() => planLiquorRefillRemoval(next, { ...body, expectedQuantity: 1 }, owner, now), /already used/);
  }
  assert.deepEqual(state, original);
  const rec = next.recommendations;
  assert.deepEqual(rec.weeklyPlanSnapshot.plan.orders, original.recommendations.weeklyPlanSnapshot.plan.orders);
  assert.deepEqual(rec.weeklyOrderTracking, original.recommendations.weeklyOrderTracking);
  assert.deepEqual(buildWeeklyOrderTracking(rec, now), tracking);
  assert.deepEqual(rec.weeklyPlanSnapshot.plan.prep.liquorRefills.map(item => item.tapNumbers), [[4, 91]]);
  assert.deepEqual(buildStaffPrepPlan(rec).items, staff.items);
  assert.deepEqual(buildStaffPrepPlan(rec).liquorRefills, staff.liquorRefills.filter(row => row.tapNumbers.includes(91)));
  assert.deepEqual(rec.items.slice(0, 2).map(row => [row.orderQty, row.refillBottleQty]), [[5, 0], [3, 0]]);
});

test("grouped refills release only their own cabinet reservations and keep the original bottle counts on record", () => {
  const state = fixture();
  const rows = state.recommendations.items;
  rows[3].cabinetUsedQty = 2;
  rows[3].orderQty = 0;
  rows[0].cabinetUsedQty = 1;
  const { recommendations: next } = planLiquorRefillRemoval(state, requestFor(state, 91), owner, now);
  assert.deepEqual(next.items.map(row => row.refillBottleQty), [5, 3, 0, 0, undefined]);
  assert.equal(next.items[0].cabinetUsedQty, 1);
  assert.equal(next.items[3].cabinetUsedQty, 0);
  assert.equal(next.prepRemovals[0].sources[1].cabinetUsedQty, 2);
  assert.equal(next.items[2].orderQty, 2);
});

test("completed, stale, mismatched, recalled, and non-manager removal attempts are rejected", () => {
  const state = fixture();
  const body = requestFor(state, 10);
  const remove = (patch, actor = owner) => planLiquorRefillRemoval(state, { ...body, ...patch }, actor, now);
  assert.throws(() => remove({}, { role: "employee" }), { status: 403 });
  assert.throws(() => remove({ generatedAt: "older" }), { code: "WEEKLY_PREP_GENERATION_CHANGED" });
  assert.throws(() => remove({ expectedRevision: 7 }), { code: "WEEKLY_PREP_REVISION_CONFLICT" });
  assert.throws(() => remove({ expectedQuantity: 1 }), /refill changed/);
  assert.throws(() => remove({ requestId: "invalid" }), { status: 400 });
  assert.throws(() => remove({ itemId: "liquor-refill:unknown:9" }), /refill changed/);
  state.recommendations.prepChecklist[body.itemId] = { completed: true, preparedBy: "Sam" };
  assert.throws(() => remove({}), /Reopen/);
  state.recommendations.weeklyPlanRecalledAt = now.toISOString();
  assert.throws(() => remove({}), { code: "WEEKLY_PREP_GENERATION_CHANGED" });
});
