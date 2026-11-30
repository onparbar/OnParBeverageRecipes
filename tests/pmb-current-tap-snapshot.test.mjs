import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { getCanonicalTapDisplayName, resolveCanonicalTap } from "../public/canonical-tap-resolution.mjs";
import { getLastKnownPmbTapAssignment, selectPmbCurrentTapSnapshot } from "../public/pmb-current-tap-snapshot.mjs";

const completeSnapshot = {
  updatedAt: "2026-08-15T13:00:00.000Z",
  items: [
    { tapNumber: 2, plu: 202, name: "Current Lager" },
    { tapNumber: 1, plu: 101, name: "Current IPA" },
  ],
  deviceLevels: { 9: [{ lineNum: 1 }] },
};

test("accepts and sorts a complete authoritative PMB wall", () => {
  const result = selectPmbCurrentTapSnapshot({
    candidate: completeSnapshot,
    expectedTapNumbers: [1, 2],
  });

  assert.equal(result.accepted, true);
  assert.equal(result.source, "candidate");
  assert.deepEqual(result.snapshot.items.map((item) => item.tapNumber), [1, 2]);
});

test("retains the last complete snapshot when the PMB wall is partial", () => {
  const result = selectPmbCurrentTapSnapshot({
    candidate: { items: [completeSnapshot.items[0]] },
    fallback: completeSnapshot,
    expectedTapNumbers: [1, 2],
  });

  assert.equal(result.accepted, false);
  assert.equal(result.source, "fallback");
  assert.equal(result.snapshot.updatedAt, completeSnapshot.updatedAt);
});

test("rejects duplicate taps and does not invent a snapshot", () => {
  const result = selectPmbCurrentTapSnapshot({
    candidate: {
      items: [
        { tapNumber: 1, plu: 101, name: "Current IPA" },
        { tapNumber: 1, plu: 202, name: "Current Lager" },
      ],
    },
    expectedTapNumbers: [1, 2],
  });

  assert.equal(result.accepted, false);
  assert.equal(result.source, "none");
  assert.equal(result.snapshot, null);
});

test("Keg Levels uses the last saved product when tap 42 is offline", () => {
  const source = readFileSync(new URL("../public/dashboard.js", import.meta.url), "utf8");
  const start = source.indexOf("function getKegCanonicalResolution(");
  const end = source.indexOf("\nfunction renderTapChangeControls(", start);
  const tap = { tapNumber: 42, wall: "Main", brand: "BUDWEISER 1", id: "main-42-budweiser-1" };
  const context = {
    tapReplacementOverrides: {},
    getKegItemKey: (item) => item.id,
    getLiveTapPriceForKegWallItem: () => null,
    getKegLiveRow: () => null,
    getLastKnownPmbTapAssignment,
    resolveCanonicalTap,
    getCanonicalTapDisplayName,
    pmbCurrentTapSnapshot: { updatedAt: "2026-08-12T21:00:00Z", items: [{ tapNumber: 42, name: "Budweiser 1", plu: 112145 }] },
    sharedPmbTapSnapshot: { updatedAt: "2026-11-30T18:11:19Z", items: [{ tapNumber: 42, name: "PsycHOPathy 1" }] },
    weeklyUsageSharedBaseline: null,
  };
  const resolve = runInNewContext(`${source.slice(start, end)}\ngetKegCanonicalResolution;`, context);
  assert.equal(getCanonicalTapDisplayName(resolve(tap)), "PsycHOPathy 1");
  assert.equal(resolve(tap).operationallyVerified, false);
  assert.equal(resolve(tap).level, null);
  assert.equal(getCanonicalTapDisplayName(resolve(tap, { name: "Live replacement", plu: 123 })), "Live replacement");

  context.pmbCurrentTapSnapshot = null;
  context.sharedPmbTapSnapshot = null;
  assert.equal(getCanonicalTapDisplayName(resolve(tap)), "Needs current product");
  context.weeklyUsageSharedBaseline = {
    activeItems: [{ tapNumber: 42, name: "PsycHOPathy 1", plu: 72521 }, { tapNumber: 42, name: "Budweiser 1", plu: 112145, hidden: true }],
  };
  assert.equal(getCanonicalTapDisplayName(resolve(tap)), "PsycHOPathy 1");
});
