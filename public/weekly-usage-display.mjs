import { isPricingPlaceholder } from "./pricing-placeholders.mjs";
import { getSavedTapOrderProduct } from "./tap-order-product.mjs";
import { getPmbWeeklyUsageRange } from "./pmb-weekly-usage-policy.mjs";
import { isUsableWeeklyUsageEntry, selectWeeklyUsageHistory } from "./weekly-usage-evidence.mjs";

const nameKey = name => String(name || "").trim().toLowerCase();

// A changeover report can reach the archive under the product PLU without
// a tap number. Show it only as product evidence, never as a new assignment.
function withChangeoverReport(product, allItems, changedAt) {
  const plu = Number(product.plu);
  if (!Number.isSafeInteger(plu) || plu <= 0 || product.displayUnit !== "oz") return product;
  const matches = allItems.filter(row => Number(row.plu) === plu);
  const ambiguous = row => row.tapAssignmentUnknown
    || (Array.isArray(row.candidateTapNumbers) && row.candidateTapNumbers.some(number => Number(number) !== Number(product.tapNumber)))
    || (Number(row.tapNumber) > 0 && Number(row.tapNumber) !== Number(product.tapNumber));
  if (matches.some(row => ambiguous(row) || nameKey(row.name) !== nameKey(product.name))) return product;

  const history = selectWeeklyUsageHistory(product.history);
  const recorded = new Set(history.filter(isUsableWeeklyUsageEntry).map(entry => entry.label));
  const reports = matches.filter(row => !Number(row.tapNumber)).flatMap(row => row.history || []);
  const weeks = new Map();
  for (const entry of selectWeeklyUsageHistory(reports)) {
    if (entry.source !== "PMB" || !isUsableWeeklyUsageEntry(entry) || recorded.has(entry.label)
      || ambiguous(entry) || (entry.plu && Number(entry.plu) !== plu)
      || (entry.name && nameKey(entry.name) !== nameKey(product.name))) continue;
    const range = getPmbWeeklyUsageRange(entry.label);
    // The tap can go empty midweek, or the archive can be created on the
    // following Monday when the manager pulls the completed report.
    if (!range || range.startTime > changedAt || range.endTime < changedAt - 7 * 86400000) continue;
    const ounces = Number(entry.volumeOz);
    if (!Number.isFinite(ounces) || ounces <= 0) continue;
    const values = weeks.get(entry.label) || new Map();
    values.set(ounces, { ...entry, value: ounces, productReport: true });
    weeks.set(entry.label, values);
  }
  // Two copies of a report can have different rounded display values or
  // units. Collapse identical ounces and leave disagreements unresolved.
  const additions = [...weeks.values()].flatMap(values => values.size === 1 ? [...values.values()] : []);
  return additions.length ? { ...product, history: selectWeeklyUsageHistory([...history, ...additions]) } : product;
}

// Return view models only. The live PMB rows, overrides, and archived
// observations remain separate for sync, planning and assignment changes.
export function getWeeklyUsageDisplayItems(activeItems, archivedItems, now = new Date()) {
  const allItems = [...activeItems, ...archivedItems];
  return activeItems.map(tap => {
    if (!(Number(tap.tapNumber) > 0) || tap.tapAssignmentUnknown) return tap;
    const placeholder = isPricingPlaceholder(tap.name);
    const product = placeholder ? getSavedTapOrderProduct(tap, activeItems, archivedItems, now) : tap;
    if (!product || product.tapAssignmentUnknown || isPricingPlaceholder(product.name)) return tap;
    // When the same product comes back, sync restores its original row.
    // Keep the transition week's reading visible for that product alone.
    const changes = archivedItems.filter(item => Number(item.tapNumber) === Number(tap.tapNumber)
      && Number.isFinite(Date.parse(item.replacedAt))).sort((a, b) => Date.parse(b.replacedAt) - Date.parse(a.replacedAt));
    const [change, prior] = changes;
    if (!change || change.tapAssignmentUnknown || Date.parse(change.replacedAt) > now.getTime()
      || Date.parse(change.replacedAt) === Date.parse(prior?.replacedAt)) return tap;
    if (placeholder && change !== product) return tap;
    if (!placeholder && (!isPricingPlaceholder(change.name)
      || nameKey(change.replacedBy) !== nameKey(product.name))) return tap;
    const row = withChangeoverReport(product, allItems, Date.parse(change.replacedAt));
    if (!placeholder) return row;
    return { ...row, tapNumber: tap.tapNumber, wall: tap.wall, livePlaceholder: tap.name };
  });
}
