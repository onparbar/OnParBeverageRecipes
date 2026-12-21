import { buildWeeklyActionPlan, normalizeLiquorTapProductName } from "../public/weekly-action-plan.mjs";
import { findVendorOrderLine } from "../public/vendor-order-drafts.mjs";
import { liquorRefillItemId } from "./staff-prep-plan.mjs";

function product(row) {
  return normalizeLiquorTapProductName(row.orderProductName || row.name).toLowerCase();
}

function wholeBottles(value) {
  return Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;
}

// The purchase is frozen for pricing, supplier review and undo. Only change
// unfinished prep on the physical taps that contributed to this purchase.
export function syncLiquorOrderRefills(recommendations, edits) {
  const { weeklyPlanSnapshot: snapshot, generatedAt, prepChecklist = {} } = recommendations;
  const plan = snapshot?.plan;
  if (!edits.size || !plan?.orders?.liquorTapBottles || !Array.isArray(recommendations.items)) return recommendations;
  const saved = plan.prep.liquorRefills ?? plan.orders.liquorTapBottles;
  const changed = new Set();
  const items = recommendations.items.slice();
  for (const [catalog, quantity] of edits) {
    const line = findVendorOrderLine(plan.orders.liquorTapBottles, catalog);
    if (!line) continue;
    const name = product(line);
    const task = saved.find(row => product(row) === name);
    if (task && prepChecklist?.[liquorRefillItemId(task)]?.completed) continue;
    const ids = new Set((line.internalIds || []).filter(Boolean));
    const taps = new Set((line.tapNumbers || []).map(Number));
    let remaining = quantity;
    for (const [index, item] of items.entries()) {
      if (!item.isLiquorTap || item.actionType !== "order" || product(item) !== name) continue;
      const id = item.internalId || item.id || item.key;
      const matches = ids.size && id ? ids.has(id) : taps.has(Number(item.tapNumber));
      if (!matches) continue;

      const prior = item.orderLimitedRefill;
      const limited = prior?.generatedAt === generatedAt && prior?.catalogId === catalog.catalogId;
      if (quantity > 0 && !limited) continue;
      const current = wholeBottles(item.refillBottleQty ?? item.orderQty);
      const target = limited ? prior.quantity : current;
      // This allocation already excludes cocktail reservations and stock
      // committed to other taps. Purchase packs may exceed the refill need.
      const cabinet = Math.min(target, wholeBottles(item.cabinetUsedQty));
      const fromOrder = Math.min(target - cabinet, remaining);
      remaining -= fromOrder;
      const refillBottleQty = cabinet + fromOrder;
      if (current === refillBottleQty && !limited) continue;
      const next = { ...item, refillBottleQty };
      if (quantity < catalog.currentPlanQuantity) {
        // Keep the original allocation across partial re-adds of a shared line.
        next.orderLimitedRefill = { generatedAt, catalogId: catalog.catalogId, quantity: target };
      } else {
        delete next.orderLimitedRefill;
      }
      items[index] = next;
      changed.add(name);
    }
  }
  if (!changed.size) return recommendations;

  const rebuilt = buildWeeklyActionPlan({ recommendations: items }).prep.liquorRefills;
  const rows = new Map(saved.map(row => [product(row), row]));
  for (const name of changed) {
    const next = rebuilt.find(row => product(row) === name);
    if (next) rows.set(name, next);
    else rows.delete(name);
  }
  const prep = { ...plan.prep, liquorRefills: [...rows.values()] };
  return { ...recommendations, items, weeklyPlanSnapshot: { ...snapshot, plan: { ...plan, prep } } };
}

export function describeRefillChanges(before, after, items) {
  const previous = new Map(before.map(row => [product(row), row]));
  const current = new Map(after.map(row => [product(row), row]));
  const changes = [];
  for (const name of new Set([...previous.keys(), ...current.keys()])) {
    const old = previous.get(name);
    const next = current.get(name);
    if (!next) changes.push(`Removed ${old.name} from tap refills.`);
    else if (next.quantity !== old?.quantity) {
      const bottles = `${next.quantity} bottle${next.quantity === 1 ? "" : "s"} of ${next.name}`;
      const cabinetOnly = items.filter(row => row.isLiquorTap && product(row) === name
        && next.tapNumbers.includes(Number(row.tapNumber)))
        .every(row => wholeBottles(row.cabinetUsedQty) >= wholeBottles(row.refillBottleQty ?? row.orderQty));
      if (cabinetOnly) changes.push(`Kept ${bottles} from the cabinet for tap refills.`);
      else changes.push(`Tap refills now call for ${bottles}.`);
    }
  }
  return changes.length > 2 ? `Updated ${changes.length} tap refills.` : changes.join(" ");
}
