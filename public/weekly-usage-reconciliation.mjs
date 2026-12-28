import { isUsableWeeklyUsageEntry, mergeCsvUsageCopies } from "./weekly-usage-evidence.mjs";

const clone = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const object = (value) => value && typeof value === "object" && !Array.isArray(value);
const stable = (value) => Array.isArray(value) ? value.map(stable)
  : object(value) ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])])) : value;
const equal = (a, b) => JSON.stringify(stable(a)) === JSON.stringify(stable(b));
const number = (value) => value === null || value === undefined || String(value).trim() === ""
  ? null : Number.isFinite(Number(value)) ? Number(value) : null;
const ounces = (entry) => number(entry?.volumeOz) ?? number(entry?.value);
const evidenceFields = ["zeroUsageVerified", "reportComplete", "historicalAssignmentVerified", "zeroUsageEvidence", "usageUnknownReason", "hasValue"];

// Merge repeated captures of the SAME measurement without losing reviewed-zero
// evidence. Different measurements take the normal three-way conflict path.
function sameMeasurement(left, right) {
  return object(left) && object(right) && left.label === right.label
    && left.source === right.source && ounces(left) !== null
    && ounces(left) === ounces(right)
    && (number(left.volumeOz) === null) === (number(right.volumeOz) === null);
}

function mergeCapture(left, right) {
  const leftTime = Date.parse(left.priceCapturedAt) || 0;
  const rightTime = Date.parse(right.priceCapturedAt) || 0;
  const result = leftTime > rightTime ? { ...right, ...left } : { ...left, ...right };
  if (ounces(left) === 0) {
    const verified = [left, right].find((entry) => isUsableWeeklyUsageEntry(entry));
    if (verified) {
      for (const field of evidenceFields) {
        if (Object.hasOwn(verified, field)) result[field] = clone(verified[field]);
        else delete result[field];
      }
    }
  }
  return clone(result);
}

// A browser can move a product back to the wall while server recovery appends
// the same PMB week to its old archive ID. Only follow the move if the archive
// has no other edits and the active product already carries the measurements.
function restoredProduct(base, archived, moved) {
  if (!base?.hidden || !Array.isArray(base.history) || !Array.isArray(archived?.history)
    || !(base.tapNumber > 0 && base.plu > 0 && base.name)) return null;
  const prior = new Set(base.history.map(entry => entry.label));
  const history = archived.history.filter(entry => prior.has(entry.label));
  const added = archived.history.filter(entry => !prior.has(entry.label));
  if (!added.length || new Set(archived.history.map(row => row.label)).size !== archived.history.length
    || !equal({ ...archived, history, average: base.average }, base)) return null;
  const sameProduct = item => !item.hidden && item.tapNumber === base.tapNumber
    && item.plu === base.plu && item.name === base.name;
  const matches = (moved.activeItems || []).filter(sameProduct);
  if (matches.length !== 1 || !matches[0].id) return null;
  return { id: matches[0].id, sameProduct, history, added };
}

function applyRestoredReadings(data, { id, sameProduct, history: prior, added }) {
  const items = (data?.activeItems || []).filter(item => item.id === id);
  const [active] = items;
  if (items.length !== 1 || !sameProduct(active) || !Array.isArray(active.history)) return false;
  if (!prior.every(old => active.history.some(row => sameMeasurement(old, row)
    && (!isUsableWeeklyUsageEntry(old) || isUsableWeeklyUsageEntry(row))))) return false;
  const histories = [active.history];
  if (Object.hasOwn(data.historyOverrides || {}, id)) histories.push(data.historyOverrides[id]);
  for (const entry of added) {
    if (entry.source !== "PMB" || !entry.label || !(number(entry.volumeOz) > 0)
      || !isUsableWeeklyUsageEntry(entry) || !sameProduct(entry)) return false;
    for (const history of histories) {
      if (!Array.isArray(history)) return false;
      const matches = history.filter(row => row.label === entry.label);
      if (matches.length !== 1 || !sameMeasurement(matches[0], entry) || !isUsableWeeklyUsageEntry(matches[0])) return false;
      // The archive may be in ounces while the wall displays keg equivalents.
      const row = matches[0];
      const merged = mergeCapture(entry, row);
      merged.value = row.value;
      history[history.indexOf(row)] = merged;
    }
  }
  return true;
}

export function reconcileWeeklyUsageData(base, local, remote) {
  const conflicts = [];
  const conflictDetails = [];
  const restorations = [];
  const preview = (value) => Array.isArray(value) ? { records: value.length }
    : object(value) ? { fields: Object.keys(value).slice(0, 12) } : value ?? null;
  if (![base, local, remote].every(object)) return { ok: false, data: null, conflicts: ["missing-baseline"], conflictDetails: [{ path: "missing-baseline", base: Boolean(base), local: Boolean(local), shared: Boolean(remote) }] };

  function merge(b, l, r, path, key = "") {
    if (key === "capture" && sameMeasurement(l, r)) return mergeCapture(l, r);
    if (equal(l, r)) return clone(l);
    if (equal(l, b)) return clone(r);
    if (equal(r, b)) return clone(l);
    if (key === "item" && path.startsWith("archivedItems.") && (l === undefined || r === undefined)) {
      const restored = restoredProduct(b, l ?? r, l === undefined ? local : remote);
      if (restored) {
        restorations.push({ ...restored, path });
        return undefined;
      }
    }
    if (key === "lastSyncAt" && [l, r].every((value) => Number.isFinite(Date.parse(value)))) {
      return Date.parse(l) > Date.parse(r) ? l : r;
    }
    // Independent syncs can archive the same former assignment at different
    // times. Keep the earliest observation, not a fabricated pour/swap date.
    // Other record fields still follow the normal conflict checks below.
    if (key === "replacedAt" && /^archivedItems\.[^.]+\.replacedAt$/.test(path)
      && [l, r].every((value) => typeof value === "string" && Number.isFinite(Date.parse(value)))) {
      return Date.parse(l) < Date.parse(r) ? l : r;
    }
    if ([l, r].every(Array.isArray) && (b === undefined || Array.isArray(b))) {
      const history = key === "history" || key === "excludedUnverifiedHistory" || path.startsWith("historyOverrides.");
      const records = key === "activeItems" || key === "archivedItems";
      if (history || records) {
        const id = (entry) => history ? entry?.label : entry?.archiveId || entry?.id;
        const index = (rows) => {
          const map = new Map();
          for (const entry of rows || []) {
            const identity = id(entry);
            if (!identity || map.has(identity)) {
              const combined = history && identity && mergeCsvUsageCopies(map.get(identity), entry);
              if (combined) {
                map.set(identity, combined);
                continue;
              }
              const issue = `${path}:ambiguous-identity`;
              conflicts.push(issue);
              conflictDetails.push({ path: issue, identity, first: preview(map.get(identity)), second: preview(entry) });
              continue;
            }
            map.set(identity, entry);
          }
          return map;
        };
        const bm = index(b), lm = index(l), rm = index(r);
        return [...new Set([...bm.keys(), ...lm.keys(), ...rm.keys()])].flatMap((identity) => {
          const value = merge(bm.get(identity), lm.get(identity), rm.get(identity), `${path}.${identity}`, history ? "capture" : "item");
          return value === undefined ? [] : [value];
        });
      }
    }
    if (object(l) && object(r) && (b === undefined || object(b))) {
      const result = {};
      for (const field of new Set([...Object.keys(b || {}), ...Object.keys(l), ...Object.keys(r)])) {
        // Averages are derived from the merged history, not independently edited.
        if (key === "item" && field === "average") continue;
        const value = merge(b?.[field], l[field], r[field], path ? `${path}.${field}` : field, field);
        if (value !== undefined) result[field] = value;
      }
      if (key === "item" && Array.isArray(result.history)) {
        const values = result.history.filter(isUsableWeeklyUsageEntry).map((entry) => number(entry.value)).filter((value) => value !== null);
        result.average = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
      }
      return result;
    }
    conflicts.push(path || "data");
    conflictDetails.push({ path: path || "data", base: preview(b), local: preview(l), shared: preview(r) });
    return undefined;
  }

  const data = merge(base, local, remote, "");
  for (const restored of restorations) {
    if (!applyRestoredReadings(data, restored)) conflicts.push(restored.path);
  }
  // Two simultaneous assignments cannot both become the current product on a tap.
  const taps = new Set();
  for (const item of data?.activeItems || []) {
    const tap = Number(item.tapNumber);
    if (!(tap > 0)) continue;
    if (taps.has(tap)) conflicts.push(`activeItems:tap-${tap}`);
    taps.add(tap);
  }
  return { ok: conflicts.length === 0, data: conflicts.length ? null : data, conflicts, conflictDetails };
}
