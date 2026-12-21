import assert from "node:assert/strict";
import test from "node:test";

import {
  buildWeeklySnapshotCompletion,
  summarizeWeeklySnapshotCompletion,
} from "../public/weekly-snapshot-completion.mjs";
import { applyInventoryStateAction, createEmptyInventoryState } from "../lib/inventory-store.mjs";
import { getWeeklySnapshotCompletionSummary, renderSavedWeeklySnapshot } from "../public/weekly-snapshot-view.mjs";
import { buildPriorWeekWorkAlert } from "../public/prep-carry-forward.mjs";
import { weeklyOrderItemId } from "../public/weekly-order-item-identity.mjs";

test("weekly completion keeps delivery, cocktail, and liquor-refill accountability", () => {
  const completion = buildWeeklySnapshotCompletion({
    generatedAt: "2026-09-21T17:18:09.254Z",
    updatedAt: "2026-09-24T16:31:31.979Z",
    tracking: { vendors: [{
      id: "vendor:proof", vendor: "Proof", items: [
        { id: "lime", name: "Lime Juice", quantity: 3, receivedQuantity: 3, unit: "cases", status: "received", handledBy: "Molly Adams", updatedAt: "2026-09-24T14:23:10Z" },
        { id: "triple-sec", name: "Triple Sec", quantity: 3, status: "pending" },
      ],
    }] },
    prep: { items: [
      { id: "cocktail:vodka-cran", name: "Vodka Cran 2", displayName: "Vodka Cran", quantity: 1, tapNumbers: [94], walls: ["Karaoke"], completed: true, preparedBy: "Cameron Reilly", completedAt: "2026-09-25T18:00:00Z" },
      { id: "cocktail:crown-rita", name: "Crown Apple Rita 1", quantity: 1, completed: false },
    ], liquorRefills: [
      { id: "liquor-refill:titos:13", kind: "liquor-refill", name: "Tito's Vodka", quantity: 2, actualQuantity: 3, tapNumbers: [13], walls: ["Karaoke"], completed: true, preparedBy: "Cameron Reilly", completedAt: "2026-09-25T18:05:00Z" },
      { id: "liquor-refill:patron:4", kind: "liquor-refill", name: "Patron Silver", quantity: 2, actualQuantity: 2, tapNumbers: [4], walls: ["Patio"], completed: false },
    ] },
  });

  assert.equal(completion.deliveries[0].items[0].handledBy, "Molly Adams");
  assert.equal(completion.cocktails[0].preparedBy, "Cameron Reilly");
  assert.equal(completion.liquorRefills[0].actualQuantity, 3);
  assert.equal(completion.liquorRefills[0].preparedBy, "Cameron Reilly");
  assert.deepEqual(summarizeWeeklySnapshotCompletion(completion), {
    deliveryChecked: 1,
    deliveryTotal: 2,
    deliveryExceptions: 0,
    cocktailCompleted: 1,
    cocktailTotal: 2,
    liquorRefillCompleted: 1,
    liquorRefillTotal: 2,
  });
});

test("a status without a checker stays not checked", () => {
  const completion = buildWeeklySnapshotCompletion({
    generatedAt: "2026-09-21T17:18:09.254Z",
    tracking: { vendors: [{ id: "vendor:test", vendor: "Test", items: [
      { id: "item", name: "Item", quantity: 1, status: "received" },
    ] }] },
  });
  assert.equal(completion.deliveries[0].items[0].status, "pending");
  assert.equal(summarizeWeeklySnapshotCompletion(completion).deliveryChecked, 0);
});

test("inventory snapshot sync permanently stores the matching weekly checklist", () => {
  const generatedAt = "2026-09-21T17:18:09.254Z";
  const state = createEmptyInventoryState();
  state.initialized = true;
  state.snapshots = [{
    id: "inventory-2026-09-21",
    weekOf: "2026-09-21",
    savedAt: generatedAt,
    savedByRole: "owner",
    summary: {},
    kegPlanSnapshot: { generatedAt, items: [], tapInputs: [], summary: {} },
    items: [{ id: "vodka", name: "Vodka", group: "Liquor", onHandDisplay: "2", parDisplay: "4" }],
  }];
  const completion = buildWeeklySnapshotCompletion({
    generatedAt,
    tracking: { vendors: [{ id: "vendor:ohlq", vendor: "OHLQ", items: [
      { id: "titos", name: "Tito's", quantity: 6, receivedQuantity: 6, status: "received", handledBy: "Molly", updatedAt: "2026-09-24T14:22:43Z" },
    ] }] },
    prep: { items: [] },
  });

  const saved = applyInventoryStateAction(state, "sync-weekly-completion", {
    weeklySnapshotCompletion: completion,
  }, "owner", new Date("2026-09-24T14:23:00Z"));
  assert.equal(saved.snapshots[0].completion.deliveries[0].items[0].handledBy, "Molly");
});

test("a direct-to-keg liquor refill archives even when it has no cabinet inventory movement", () => {
  const generatedAt = "2026-09-21T17:18:09.254Z";
  const state = createEmptyInventoryState();
  state.initialized = true;
  state.snapshots = [{
    id: "inventory-2026-09-21", weekOf: "2026-09-21", savedAt: generatedAt,
    savedByRole: "owner", summary: {},
    kegPlanSnapshot: { generatedAt, items: [], tapInputs: [], summary: {} },
    items: [{ id: "vodka", name: "Vodka", group: "Liquor", onHandDisplay: "2", parDisplay: "4" }],
  }];
  const completion = buildWeeklySnapshotCompletion({
    generatedAt,
    prep: { liquorRefills: [{ id: "liquor-refill:vodka:13", name: "Vodka", quantity: 2,
      actualQuantity: 2, tapNumbers: [13], completed: true, preparedBy: "Cam",
      completedAt: "2026-09-25T18:05:00Z" }] },
  });

  const saved = applyInventoryStateAction(state, "apply-contributions", {
    sources: [], weeklySnapshotCompletion: completion,
  }, "employee", new Date("2026-09-25T18:06:00Z"));
  assert.equal(saved.snapshots[0].completion.liquorRefills[0].preparedBy, "Cam");
});

test("weekly snapshot view shows delivery, cocktail, and liquor-refill completion separately", () => {
  const generatedAt = "2026-09-21T17:18:09.254Z";
  const completion = buildWeeklySnapshotCompletion({
    generatedAt,
    tracking: { vendors: [{ id: "vendor:proof", vendor: "Proof", items: [
      { id: "lime", name: "Lime Juice", quantity: 3, receivedQuantity: 3, status: "received", handledBy: "Molly", updatedAt: "2026-09-24T14:23:10Z" },
    ] }] },
    prep: {
      items: [{ id: "cocktail:vodka-cran", name: "Vodka Cran", quantity: 1, completed: false }],
      liquorRefills: [{ id: "liquor-refill:titos:13", name: "Tito's Vodka", quantity: 2,
        actualQuantity: 3, tapNumbers: [13], walls: ["Karaoke"], completed: true,
        preparedBy: "Cameron", completedAt: "2026-09-25T18:05:00Z" }],
    },
  });
  const html = renderSavedWeeklySnapshot({
    id: "inventory-2026-09-21", weekOf: "2026-09-21", savedAt: generatedAt,
    summary: {}, items: [], completion,
    kegPlanSnapshot: { generatedAt, items: [], tapInputs: [], summary: {} },
    orders: [],
  }, {
    escapeHtml: (value) => String(value),
    formatNumber: (value) => String(value),
    money: (value) => `$${value}`,
    formatUpdatedAt: (value) => String(value),
    dateLabel: "Sep 21, 2026",
    simpleSyrupNeed: "0 gal",
  });
  assert.match(html, /Deliveries<\/span><strong>1 of 1 checked/);
  assert.match(html, /Cocktail prep<\/span><strong>0 of 1 prepared/);
  assert.match(html, /Liquor keg refills<\/span><strong>1 of 1 completed/);
  assert.match(html, /Molly/);
  assert.match(html, /Vodka Cran/);
  assert.match(html, /Tito's Vodka/);
  assert.match(html, /3 bottles added/);
  assert.match(html, /Cameron/);
  assert.match(html, /Not checked/);
});

test("history honors an empty saved refill checklist and uses tap orders for older snapshots without one", () => {
  const generatedAt = "2026-12-21T16:41:14.981Z";
  const helpers = { escapeHtml: String, formatNumber: String, money: String, formatUpdatedAt: String, canReview: true };
  const tap = { key: "tap-10", name: "Absolut Vanilia", isLiquorTap: true, tapNumber: 10, orderQty: 3 };
  const snapshot = { savedAt: generatedAt, kegPlanSnapshot: { generatedAt, items: [tap] } };
  const legacy = renderSavedWeeklySnapshot(snapshot, helpers);
  assert.match(legacy, /Absolut Vanilia/);
  assert.match(legacy, /Liquor keg refills<\/span><strong>0 of 1 completed/);
  assert.equal(getWeeklySnapshotCompletionSummary(snapshot).liquorRefillTotal, 1);

  const completion = buildWeeklySnapshotCompletion({ generatedAt, prep: { liquorRefills: [] } });
  const saved = { ...snapshot, completion };
  const html = renderSavedWeeklySnapshot(saved, helpers);
  assert.doesNotMatch(html, /Absolut Vanilia|data-past-checkoff="liquor-refill"/);
  assert.match(html, /Liquor keg refills<\/span><strong>0 of 0 completed/);
  assert.equal(getWeeklySnapshotCompletionSummary(saved).liquorRefillTotal, 0);
});

test("a historical shortage clears the unchecked-work warning and a skipped refill records zero stock used", () => {
  const generatedAt = "2026-11-30T18:53:00Z";
  const now = new Date("2026-12-08T17:00:00Z");
  const itemId = weeklyOrderItemId("Proof", { internalId: "lime-juice" });
  const refillId = "liquor-refill:patron:12";
  const vendorId = "vendor:proof";
  const snapshotId = "inventory-2026-11-30";
  const state = createEmptyInventoryState();
  state.initialized = true;
  state.current.onHandOverrides["lime-juice"] = "8";
  state.snapshots = [{
    id: snapshotId,
    savedAt: generatedAt,
    weekOf: "2026-11-30",
    items: [{ id: "lime-juice", name: "Lime Juice", group: "Mixer Cabinet", onHandDisplay: "2" }],
    kegPlanSnapshot: { generatedAt, items: [], tapInputs: [], summary: {} },
    orders: [{ vendorId, vendor: "Proof", generatedAt, ordered: true, orderedBy: "Samantha",
      orderedAt: generatedAt, lines: [{ internalId: "lime-juice", name: "Finest Call Lime Juice 1L",
        packSize: 12, requestedUnits: 12, requestedCases: 1 }] }],
    completion: buildWeeklySnapshotCompletion({
      generatedAt,
      tracking: { vendors: [{ id: vendorId, vendor: "Proof", items: [
        { id: itemId, name: "Finest Call Lime Juice", unit: "case", quantity: 1, status: "pending" },
        { id: "proof:triple-sec", name: "Triple Sec", unit: "case", quantity: 1, receivedQuantity: 1,
          status: "received", handledBy: "Molly", updatedAt: "2026-12-03T15:00:00Z" },
      ] }] },
      prep: { liquorRefills: [{ id: refillId, name: "Patron Silver Tequila", quantity: 2,
        walls: ["Patio"], tapNumbers: [12], completed: false }] },
    }),
  }];

  const review = { snapshotId, itemId, vendorId, kind: "delivery", receivedQuantity: null, reviewedBy: "Samantha" };
  const act = (before, payload = review, role = "owner", date = now) =>
    applyInventoryStateAction(before, "review-past-checkoff", payload, role, date);
  const prior = state.snapshots[0];
  const alert = buildPriorWeekWorkAlert(prior, getWeeklySnapshotCompletionSummary(prior), null);
  assert.match(alert.message, /1 of 2 checked/);
  assert.equal(alert.action.target, "past-week-checkoffs:deliveries:inventory-2026-11-30");
  assert.throws(() => act(state, review, "employee"), { code: "OWNER_REQUIRED" });
  assert.throws(() => act(state, review, "owner", new Date("2026-12-07T11:59:59Z")), { code: "PAST_CHECKLIST_NOT_FOUND" });
  assert.throws(() => act(state, { ...review, receivedQuantity: -1 }), { code: "INVALID_RECEIVED_QUANTITY" });

  const short = act(state);
  const saved = act(short, { snapshotId, kind: "liquor-refill", itemId: refillId, reviewedBy: "Samantha" });
  const snapshot = saved.snapshots[0];
  assert.equal(buildPriorWeekWorkAlert(snapshot, getWeeklySnapshotCompletionSummary(snapshot), null), null);
  assert.deepEqual(saved.current, state.current);
  assert.deepEqual(snapshot.completion.deliveries[0].items[1], prior.completion.deliveries[0].items[1]);
  assert.equal(snapshot.completion.deliveries[0].items[0].status, "short");
  assert.equal(snapshot.completion.deliveries[0].items[0].receivedQuantity, null);
  assert.equal(snapshot.completion.liquorRefills[0].completed, false);
  assert.equal(snapshot.completion.liquorRefills[0].actualQuantity, 0);
  assert.equal(snapshot.completion.liquorRefills[0].unavailableBy, "Samantha");

  const helpers = {
    escapeHtml: String, formatNumber: String, money: String, formatUpdatedAt: String,
    dateLabel: "Nov 30, 2026",
  };
  assert.doesNotMatch(renderSavedWeeklySnapshot(prior, helpers), /data-past-checkoff/);
  const before = renderSavedWeeklySnapshot(prior, { ...helpers, canReview: true });
  assert.match(before, /Record delivery result/);
  assert.match(before, /Received \(individual units\)/);
  assert.match(before, /Mark stock unavailable/);
  const html = renderSavedWeeklySnapshot(snapshot, { ...helpers, canReview: true });
  assert.match(html, /Short delivery/);
  assert.match(html, /Add received quantity/);
  assert.match(html, /0 of 1 completed · 1 unavailable/);
  assert.match(html, /Stock unavailable/);
  assert.doesNotMatch(html, /Mark stock unavailable/);

  const partial = act(saved, { ...review, receivedQuantity: 8 });
  const partialItem = partial.snapshots[0].completion.deliveries[0].items[0];
  assert.equal(partialItem.status, "partial");
  assert.equal(partialItem.receivedQuantity, 8 / 12);
  assert.match(renderSavedWeeklySnapshot(partial.snapshots[0], helpers), /8 individual units/);
  const confirmed = act(saved, { ...review, receivedQuantity: 0 });
  assert.equal(confirmed.snapshots[0].completion.deliveries[0].items[0].status, "not-received");
  assert.throws(() => act(confirmed, review), { code: "CHECKOFF_ALREADY_REVIEWED" });
});
