import { getCurrentWeeklyPlanSnapshot, normalizeLiquorTapProductName } from "../public/weekly-action-plan.mjs";
import { buildStaffPrepPlan, liquorRefillItemId } from "./staff-prep-plan.mjs";

function fail(message, status = 409, code = "WEEKLY_REFILL_CHANGED") {
  throw Object.assign(new Error(message), { status, code });
}

// The refill is a prep task. A purchase can already be placed, adjusted to
// zero, or partly covered by cabinet bottles, so keep order quantities intact.
export function planLiquorRefillRemoval(state, body, identity, now = new Date()) {
  if (identity?.role !== "owner") fail("A manager must remove a refill.", 403);
  const { itemId, requestId, expectedQuantity, generatedAt, expectedRevision } = body;
  if (typeof itemId !== "string" || !itemId.startsWith("liquor-refill:")
    || typeof requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(requestId)
    || !Number.isSafeInteger(expectedQuantity) || expectedQuantity < 1) {
    fail("Reload the refill list and try again.", 400);
  }
  const current = state.recommendations;
  const snapshot = current?.weeklyPlanSnapshot;
  if (!state.initialized || current?.weeklyPlanRecalledAt || !getCurrentWeeklyPlanSnapshot(current, now)
    || snapshot.generatedAt !== generatedAt) {
    fail("The weekly plan changed. Reload prep.", 409, "WEEKLY_PREP_GENERATION_CHANGED");
  }
  const removals = current.prepRemovals || [];
  const prior = removals.find(entry => entry.requestId === requestId);
  if (prior) {
    if (prior.itemId !== itemId || prior.generatedAt !== generatedAt || prior.quantity !== expectedQuantity) {
      fail("This request was already used for another prep change.");
    }
    return { message: prior.message, duplicate: true };
  }
  if (state.revision !== expectedRevision) {
    fail("The plan changed. Reload prep before removing a refill.", 409, "WEEKLY_PREP_REVISION_CONFLICT");
  }
  const savedRows = snapshot.plan.prep.liquorRefills ?? snapshot.plan.orders.liquorTapBottles;
  const saved = savedRows.filter(row => liquorRefillItemId(row) === itemId);
  const target = buildStaffPrepPlan(current).liquorRefills.find(row => row.id === itemId);
  if (saved.length !== 1 || !target || !target.tapNumbers.length
    || target.quantity !== expectedQuantity || Number(saved[0].quantity) !== expectedQuantity) {
    fail("The refill changed. Refresh the plan and check the taps and quantity.");
  }
  if (target.completed) fail("Reopen this completed refill before removing it.");

  // One visible task can cover several taps. Match the exact product and
  // physical taps that formed it, including legacy order-only source lines.
  const sources = [];
  const items = current.items.map(item => {
    if (!item.isLiquorTap) return item;
    // A manual dismissal also covers taps hidden by an earlier order removal.
    if (item.orderLimitedRefill
      && normalizeLiquorTapProductName(item.orderProductName || item.name).toLowerCase() === target.name.toLowerCase()) {
      item = { ...item };
      delete item.orderLimitedRefill;
    }
    if (!target.tapNumbers.includes(Number(item.tapNumber))) return item;
    const [row] = buildStaffPrepPlan({ items: [item] }).liquorRefills;
    if (!row || row.name.toLowerCase() !== target.name.toLowerCase()) return item;
    sources.push({ key: item.key, tapNumber: item.tapNumber, quantity: row.quantity, cabinetUsedQty: item.cabinetUsedQty });
    return { ...item, refillBottleQty: 0, ...(item.cabinetUsedQty != null ? { cabinetUsedQty: 0 } : {}) };
  });
  if (sources.reduce((sum, row) => sum + row.quantity, 0) !== expectedQuantity
    || sources.length !== target.tapNumbers.length) fail("The refill could not be matched safely.");
  const liquorRefills = savedRows.filter(row => row !== saved[0]);
  const message = `Removed ${target.name} from this week's refills (tap${target.tapNumbers.length === 1 ? "" : "s"} ${target.tapNumbers.join(", ")}). Supplier orders are unchanged.`;
  const recommendations = {
    ...current, items, publishedStateRevision: state.revision + 1,
    weeklyPlanSnapshot: { ...snapshot, plan: { ...snapshot.plan, prep: { ...snapshot.plan.prep, liquorRefills } } },
    prepRemovals: [...removals, {
      requestId, itemId, quantity: expectedQuantity, generatedAt, sources, message,
      removedAt: now.toISOString(), removedBy: identity.name || identity.role,
    }],
  };
  if (buildStaffPrepPlan(recommendations).liquorRefills.some(row => row.id === itemId)) {
    fail("The staff refill list could not be updated safely.");
  }
  return { recommendations, message };
}
