import assert from "node:assert/strict";
import test from "node:test";
import {
  WeeklyUsageStateError,
  createEmptyWeeklyUsageData,
  createSharedWeeklyUsageStore,
} from "../lib/weekly-usage-shared-store.mjs";

function makeRow(overrides = {}) {
  return {
    id: "weekly-usage",
    revision: 0,
    initialized: false,
    data: {},
    initialized_at: null,
    updated_at: "2026-07-31T12:00:00.000Z",
    updated_by_role: "",
    ...overrides,
  };
}

function makeEnvironment(overrides = {}) {
  return {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SECRET_KEY: "sb_secret_test-only",
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createSupabaseFetch(initialRow, { missingTable = false } = {}) {
  let row = structuredClone(initialRow);
  const calls = [];
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(input);
    const method = String(init.method || "GET").toUpperCase();
    calls.push({ method, url, body: init.body ? JSON.parse(init.body) : null });
    if (missingTable) return jsonResponse({ code: "PGRST205" }, 404);
    if (method === "GET") return jsonResponse(row ? [structuredClone(row)] : []);
    const revision = Number(String(url.searchParams.get("revision") || "").replace(/^eq\./, ""));
    const initialized = String(url.searchParams.get("initialized") || "").replace(/^eq\./, "") === "true";
    if (!row || row.revision !== revision || row.initialized !== initialized) return jsonResponse([]);
    row = { ...row, ...JSON.parse(init.body) };
    const selected = url.searchParams.get("select").split(",");
    return jsonResponse([Object.fromEntries(selected.map(key => [key, row[key]]))]);
  };
  fetchImpl.calls = calls;
  fetchImpl.getRow = () => structuredClone(row);
  return fetchImpl;
}

function assertStoreError(error, code, status) {
  assert.ok(error instanceof WeeklyUsageStateError);
  assert.equal(error.code, code);
  assert.equal(error.status, status);
  return true;
}

test("reads an uninitialized Weekly Usage row without importing browser reports", async () => {
  const fetchImpl = createSupabaseFetch(makeRow());
  const store = createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl });
  const state = await store.read();
  assert.equal(state.initialized, false);
  assert.equal(state.revision, 0);
  assert.deepEqual(state.data, createEmptyWeeklyUsageData());
  assert.deepEqual(fetchImpl.calls.map((call) => call.method), ["GET"]);
});

test("reads Weekly Usage revision metadata without selecting the multi-megabyte data field", async () => {
  const fetchImpl = createSupabaseFetch(makeRow({ revision: 42, initialized: true }));
  const metadata = await createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl }).readMetadata();
  assert.equal(metadata.revision, 42);
  assert.equal(metadata.initialized, true);
  assert.equal(fetchImpl.calls[0].url.searchParams.get("select"), "id,revision,initialized,updated_at");
});

test("Weekly Usage Supabase requests abort after the configured timeout", async () => {
  let observedSignal = null;
  const shared = createSharedWeeklyUsageStore({
    env: makeEnvironment({ SUPABASE_REQUEST_TIMEOUT_MS: "25" }),
    fetchImpl: async (_input, init) => {
      observedSignal = init.signal;
      return new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      });
    },
  });

  await assert.rejects(
    shared.read(),
    (error) => assertStoreError(error, "WEEKLY_USAGE_STATE_UNAVAILABLE", 503),
  );
  assert.equal(observedSignal?.aborted, true);
});

test("requires explicit revision-zero Weekly Usage initialization", async () => {
  const fetchImpl = createSupabaseFetch(makeRow());
  const store = createSharedWeeklyUsageStore({
    env: makeEnvironment(),
    fetchImpl,
    now: () => new Date("2026-07-31T16:00:00.000Z"),
  });
  await assert.rejects(
    store.initialize({ expectedRevision: 2, data: createEmptyWeeklyUsageData() }),
    (error) => assertStoreError(error, "INVALID_WEEKLY_USAGE_REVISION", 400),
  );

  const data = createEmptyWeeklyUsageData();
  data.activeItems = [{ id: "tap-1", history: [{ label: "7/20/26 - 7/26/26", value: 1 }] }];
  data.lastSyncAt = "2026-07-31T15:30:00.000Z";
  const state = await store.initialize({ expectedRevision: 0, data });
  assert.equal(state.initialized, true);
  assert.equal(state.revision, 1);
  assert.deepEqual(state.data, data);
  const patch = fetchImpl.calls.find((call) => call.method === "PATCH");
  assert.equal(patch.url.searchParams.get("revision"), "eq.0");
  assert.equal(patch.url.searchParams.get("initialized"), "eq.false");
});

test("a successful report replacement returns full state with one metadata-only acknowledgement", async () => {
  const initializedAt = "2026-07-31T16:00:00.000Z";
  const fetchImpl = createSupabaseFetch(makeRow({ revision: 11, initialized: true, initialized_at: initializedAt }));
  const store = createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl });
  const data = { ...createEmptyWeeklyUsageData(), activeItems: [{ id: "tap-1", history: [{ value: 42 }] }] };
  const state = await store.replace({ expectedRevision: 11, data });
  assert.deepEqual(fetchImpl.calls.map(call => call.method), ["PATCH"]);
  const { url } = fetchImpl.calls[0];
  assert.equal(url.searchParams.get("revision"), "eq.11");
  assert.equal(url.searchParams.get("initialized"), "eq.true");
  assert.ok(!url.searchParams.get("select").split(",").includes("data"));
  assert.equal(state.revision, 12);
  assert.equal(state.initializedAt, initializedAt);
  assert.equal(state.updatedByRole, "owner");
  assert.deepEqual(state.data, data);
});

test("only identical active histories are stored once, without changing the caller or the returned report", async () => {
  const fetchImpl = createSupabaseFetch(makeRow());
  const store = createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl });
  const history = [{ label: "12/21/26 - 12/27/26", source: "PMB", value: 0, zeroUsageVerified: true }];
  const data = {
    ...createEmptyWeeklyUsageData(),
    activeItems: ["same", "different", "missing", "ambiguous", "ambiguous"].map(id => ({ id, history })),
    archivedItems: [{ id: "archived", hidden: true, history }],
    historyOverrides: {
      same: structuredClone(history),
      different: [{ ...history[0], zeroUsageVerified: false }],
      ambiguous: history,
      archived: history,
    },
  };
  const original = structuredClone(data);
  const saved = await store.initialize({ expectedRevision: 0, data });
  const stored = fetchImpl.getRow().data;
  assert.deepEqual(data, original);
  assert.deepEqual(saved.data, original);
  assert.deepEqual(stored.activeItems[0].history, history);
  assert.deepEqual(Object.keys(stored.historyOverrides), ["different", "ambiguous", "archived"]);
  assert.deepEqual(stored.archivedItems, original.archivedItems);
  const read = await store.read();
  assert.deepEqual(read.data, original);
  read.data.historyOverrides.same[0].value = 3;
  assert.equal(read.data.activeItems[0].history[0].value, 0);
  await store.replace({ expectedRevision: 1, data: read.data });
  assert.deepEqual((await store.read()).data, read.data);
  assert.equal(fetchImpl.getRow().data.historyOverrides.same[0].value, 3);
});

test("legacy rows load intact and an older writer's explicit override takes precedence over a storage flag", async () => {
  const data = createEmptyWeeklyUsageData();
  data.activeItems = [{ id: "tap", history: [{ value: 42 }] }];
  data.historyOverrides.tap = [{ value: 18 }];
  const legacy = makeRow({ initialized: true, revision: 7, data });
  const fetchImpl = createSupabaseFetch(legacy);
  const store = createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl });
  assert.deepEqual((await store.read()).data, data);
  data.activeItems[0].historyIsOverride = true;
  await assert.rejects(store.replace({ expectedRevision: 7, data }),
    error => assertStoreError(error, "INVALID_WEEKLY_USAGE_STATE", 400));
  assert.deepEqual(fetchImpl.calls.map(call => call.method), ["GET"]);
  const olderWriter = createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl: createSupabaseFetch(legacy) });
  assert.deepEqual((await olderWriter.read()).data, (await store.read()).data);
  delete data.activeItems[0].history;
  const invalid = createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl: createSupabaseFetch(legacy) });
  await assert.rejects(invalid.read(), error => assertStoreError(error, "WEEKLY_USAGE_STATE_INVALID_RESPONSE", 503));
});

test("unique history over the UTF-8 storage limit fails before writing, without dropping older weeks", async () => {
  const fetchImpl = createSupabaseFetch(makeRow({ initialized: true, revision: 2 }));
  const store = createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl });
  const data = createEmptyWeeklyUsageData();
  data.archivedItems = [{ id: "old", history: [{ evidence: "é".repeat(2_000_000) }] }];
  await assert.rejects(store.replace({ expectedRevision: 2, data }),
    error => assertStoreError(error, "WEEKLY_USAGE_STATE_TOO_LARGE", 413));
  assert.equal(fetchImpl.calls.length, 0);
});

test("rejects updates before initialization and stale whole-report saves", async () => {
  const fetchImpl = createSupabaseFetch(makeRow());
  const store = createSharedWeeklyUsageStore({ env: makeEnvironment(), fetchImpl });
  await assert.rejects(
    store.replace({ expectedRevision: 0, data: createEmptyWeeklyUsageData() }),
    (error) => assertStoreError(error, "WEEKLY_USAGE_STATE_NOT_INITIALIZED", 409),
  );

  await store.initialize({ expectedRevision: 0, data: createEmptyWeeklyUsageData() });
  await store.replace({ expectedRevision: 1, data: createEmptyWeeklyUsageData() });
  await assert.rejects(
    store.replace({ expectedRevision: 1, data: createEmptyWeeklyUsageData() }),
    (error) => assertStoreError(error, "WEEKLY_USAGE_STATE_REVISION_CONFLICT", 409),
  );
});

test("fails closed when Weekly Usage storage is unavailable", async () => {
  const store = createSharedWeeklyUsageStore({
    env: makeEnvironment(),
    fetchImpl: createSupabaseFetch(makeRow(), { missingTable: true }),
  });
  await assert.rejects(
    store.read(),
    (error) => assertStoreError(error, "WEEKLY_USAGE_STATE_UNAVAILABLE", 503),
  );
});
