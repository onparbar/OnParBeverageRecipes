import { buildWeeklyActionPlan, normalizeLiquorTapProductName } from "../public/weekly-action-plan.mjs";
import { findVendorOrderLine } from "../public/vendor-order-drafts.mjs";
import { liquorRefillItemId } from "./staff-prep-plan.mjs";

function product(row) {
  return normalizeLiquorTapProductName(row.orderProductName || row.name).toLowerCase();
}

function wholeBottles(value) {
  return Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;
}

// Share a single order across its physical taps, first covering planned
// bottles. Supplier case rounding alone never calls for extra pours.
function allocateBottles(sources, quantity, catalog) {
  if (quantity === catalog.currentPlanQuantity) {
    for (const source of sources) source.refill = source.target;
    return;
  }
  let remaining = catalog.casePackaged ? quantity * catalog.packSize : quantity;
  while (remaining > 0) {
    const pending = sources.filter(source => source.refill < source.target);
    if (!pending.length) break;
    for (const source of pending) {
      source.refill += 1;
      if (--remaining === 0) break;
    }
  }
  if (catalog.casePackaged) return;
  // An explicit increase in bottles goes to the taps, even above forecast.
  sources.forEach((source, index) => {
    source.refill += Math.floor(remaining / sources.length) + Number(index < remaining % sources.length);
  });
}

// Keep the purchase frozen for pricing and undo. Only the tap order line
// can change refills, even when a recipe uses the very same supplier SKU.
export function syncLiquorOrderRefills(recommendations, edits) {
  const { weeklyPlanSnapshot: snapshot, generatedAt, prepChecklist = {} } = recommendations;
  const plan = snapshot?.plan;
  if (!edits.size || !plan?.orders?.liquorTapBottles || !Array.isArray(recommendations.items)) return recommendations;
  const saved = plan.prep.liquorRefills ?? plan.orders.liquorTapBottles;
  const changed = new Set();
  const items = recommendations.items.slice();
  for (const [catalog, quantity] of edits) {
    const line = findVendorOrderLine(plan.orders.liquorTapBottles, catalog);
    const name = product(line || catalog);
    const task = saved.find(row => product(row) === name);
    if (task && prepChecklist?.[liquorRefillItemId(task)]?.completed) continue;
    const ids = new Set((line?.internalIds || []).filter(Boolean));
    const taps = new Set((line?.tapNumbers || []).map(Number));
    const sources = [];
    for (const [index, item] of items.entries()) {
      if (!item.isLiquorTap || product(item) !== name) continue;
      const id = item.internalId || item.id || item.key;
      if (line) {
        const matches = ids.size && id ? ids.has(id) : taps.has(Number(item.tapNumber));
        if (!matches || item.actionType !== "order") continue;
      } else {
        // A tap fully covered by cabinet stock has no frozen purchase line.
        if (!id || id !== catalog.internalId || item.vendor !== catalog.vendor || !item.tapNumber) continue;
      }
      const prior = item.orderLimitedRefill;
      const adjusted = prior?.generatedAt === generatedAt && prior?.catalogId === catalog.catalogId;
      const current = wholeBottles(item.refillBottleQty ?? item.orderQty);
      const target = adjusted ? prior.quantity : current;
      if (!target) continue; // A manager already dismissed this refill.
      // The saved allocation excludes cocktail prep and other taps. Never
      // recompute it from a live count that can include deliveries.
      const refill = Math.min(target, wholeBottles(item.cabinetUsedQty));
      sources.push({ index, item, current, target, refill, adjusted });
    }
    if (!sources.length || (!line && sources.length !== 1)) continue;
    allocateBottles(sources, quantity, catalog);
    for (const { index, item, current, target, refill, adjusted } of sources) {
      if (refill === current && !adjusted) continue;
      const next = { ...item, refillBottleQty: refill };
      if (refill === target) delete next.orderLimitedRefill;
      else next.orderLimitedRefill = { generatedAt, catalogId: catalog.catalogId, quantity: target };
      items[index] = next;
      changed.add(name);
    }
  }
  if (!changed.size) return recommendations;

  const rebuilt = buildWeeklyActionPlan({ recommendations: items }).prep.liquorRefills;
  const rows = new Map(saved.map(row => [product(row), row]));
  for (const name of changed) {
    const next = rebuilt.find(row => product(row) === name);
    if (next?.quantity > 99) {
      throw Object.assign(new Error(`Staff can check off up to 99 bottles of ${next.name} per refill. Put any extra bottles on the cabinet line.`),
        { status: 400, code: "LIQUOR_REFILL_QUANTITY_INVALID" });
    }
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
