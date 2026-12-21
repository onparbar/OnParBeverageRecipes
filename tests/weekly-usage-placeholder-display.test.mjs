import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { getWeeklyUsageDisplayItems } from "../public/weekly-usage-display.mjs";
import { getWeeklyUsageEntryPouredOz } from "../public/weekly-usage-performance.mjs";
import { isUsableWeeklyUsageEntry } from "../public/weekly-usage-evidence.mjs";
import { formatNumber } from "../public/dashboard-formatters.mjs";

const now = new Date("2026-12-21T17:00:00Z");
const latest = "12/14/26 - 12/20/26";
const reading = (label, volumeOz) => ({ label, source: "PMB", volumeOz, value: Math.round(volumeOz * 10) / 10, hasValue: true });
const tap = {
  name: "Coming Soon!", tapNumber: 91, plu: 11111, type: "Shots", wall: "Karaoke",
  displayUnit: "oz", history: [{ ...reading(latest, 0), hasValue: false }],
};
const previous = {
  ...tap, name: "Don Julio Blanco Tequila 2", plu: 115468,
  replacedAt: "2026-12-21T16:41:01.133Z", replacedBy: tap.name,
  history: [reading("12/7/26 - 12/13/26", 4.55), reading("11/30/26 - 12/6/26", 8.07)],
};
const report = { tapNumber: null, name: previous.name, plu: previous.plu, history: [reading(latest, 19.09)] };
const duplicate = { ...report, tapNumber: 0, displayUnit: "kegs", history: [{ ...reading(latest, 19.09), value: 0.01 }] };
const old = { ...previous, name: "Pink Whitney Vodka 2", plu: 145987, replacedBy: previous.name,
  replacedAt: "2026-08-24T15:33:00Z", history: [reading(latest, 88)] };
const archives = [old, report, previous, duplicate];
const project = (archived, active = tap) => getWeeklyUsageDisplayItems([active], archived, now)[0];

test("a placeholder keeps the prior tap history and shows a duplicate product report once, in ounces, without writing to either source", () => {
  const original = structuredClone({ tap, archives });
  const view = project(archives);
  assert.equal(view.livePlaceholder, tap.name);
  assert.equal(view.name, previous.name);
  assert.equal(view.tapNumber, 91);
  assert.deepEqual(view.history.map(entry => entry.volumeOz), [19.09, 4.55, 8.07]);
  assert.equal(view.history[0].productReport, true);
  assert.deepEqual({ tap, archives }, original);
});

test("unknown assignments, conflicting changeovers and real replacements cannot inherit the former product", () => {
  assert.equal(project([old]), tap);
  assert.equal(project([previous, { ...previous, plu: 55555 }]), tap);
  assert.equal(project([{ ...previous, tapAssignmentUnknown: true }]), tap);
  assert.equal(project([{ ...previous, replacedAt: "2026-12-22T10:00:00Z" }]), tap);
  const real = { ...tap, name: "Another tequila", plu: 456 };
  assert.equal(project(archives, real), real);
});

test("rejects crossed taps, suffixes, conflicting quantities and future or unrelated reports", () => {
  for (const rows of [
    [report, { ...previous, tapNumber: 4 }],
    [{ ...report, tapAssignmentUnknown: true }],
    [{ ...report, name: "Don Julio Blanco Tequila 3" }],
    [{ ...report, plu: 124587 }],
    [report, { ...report, history: [reading(latest, 21)] }],
    [{ ...report, history: [{ ...reading(latest, 99), tapNumber: 4 }] }],
    [{ ...report, history: [reading("11/16/26 - 11/22/26", 88), reading("12/28/26 - 1/3/27", 3)] }],
  ]) assert.deepEqual(project([previous, ...rows]).history, previous.history);
  const direct = { ...previous, history: [reading(latest, 2.5)] };
  assert.deepEqual(project([direct, report]).history, direct.history);
});

test("the same liquor returning to its original tap retains its changeover week", () => {
  const restored = { ...previous, replacedBy: "", replacedAt: "" };
  const transition = { ...tap, replacedBy: previous.name, replacedAt: "2026-12-21T16:59:00Z" };
  const view = project([old, transition, report, duplicate], restored);
  assert.deepEqual(view.history.map(entry => entry.volumeOz), [19.09, 4.55, 8.07]);
  assert.equal(view.livePlaceholder, undefined);
});

test("Weekly Usage renders the retained label, live status, precise weekly volumes and three-week average", () => {
  const source = readFileSync(new URL("../public/dashboard.js", import.meta.url), "utf8");
  const scope = vm.createContext({
    dashboardRenderCoordinator: { defer: () => false }, weeklyUsageSummary: {}, weeklyUsageHead: { closest: () => null },
    weeklyUsageTable: {}, weeklyUsageItems: [tap], weeklyUsageArchivedItems: archives, weeklyUsageHistoryLimit: 3,
    weeklyUsageRangeInput: null, pullPmbWeeklyUsageButton: null, weeklyUsageLastSyncAt: "", weeklyUsageSyncMessage: "",
    weeklyUsageSharedProvisioned: false, weeklyUsageSharedInitialized: true, weeklyUsageSharedSaveError: false, weeklyUsageSharedOutbox: null,
    window: { matchMedia: () => ({ matches: false }) }, document: { querySelector: () => null },
    renderWeeklyUsageArchiveSummary: () => "", initializeSharedWeeklyUsageFromServiceComputer() {},
    clean: String, escapeHtml: String, normalizeTitle: String, formatNumber, sortWeeklyUsageHistory: rows => rows,
    calculateAverage: values => values.reduce((sum, value) => sum + value, 0) / values.length,
    getWeeklyUsageFullOunces: () => 500, getWeeklyUsageEntryPouredOz, isUsableWeeklyUsageEntry,
    getWeeklyUsageDisplayItems: (active, archive) => getWeeklyUsageDisplayItems(active, archive, now),
  });
  for (const name of ["getWeeklyUsageHistoryHeaders", "formatWeeklyUsageHeader", "formatUsageDisplay", "renderWeeklyUsage"]) {
    const start = source.indexOf(`function ${name}(`);
    assert.notEqual(start, -1);
    vm.runInContext(source.slice(start, source.indexOf("\n}\n", start) + 2), scope);
  }
  scope.renderWeeklyUsage();
  const html = scope.weeklyUsageTable.innerHTML;
  assert.match(html, /Don Julio Blanco Tequila 2/);
  assert.match(html, /PMB shows Coming Soon!/);
  assert.doesNotMatch(html, /Pink Whitney/);
  assert.deepEqual(html.match(/[0-9.]+ oz/g), ["10.57 oz", "19.09 oz", "4.55 oz", "8.07 oz"]);
});
