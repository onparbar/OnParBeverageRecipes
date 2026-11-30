import test from "node:test";
import assert from "node:assert/strict";
import { createWeeklyUsageRecovery, mergeRecoveredWeeklyReport } from "../lib/weekly-usage-recovery.mjs";
import {
  createWeeklyUsageRecoveryJob,
  isWeeklyUsageRecoveryRuntimeEnabled,
  loadPmbWeeklyUsageReport,
} from "../lib/weekly-usage-recovery-runtime.mjs";

const enabledEnv = {
  NEXT_RUNTIME: "nodejs",
  NODE_ENV: "production",
  ONPAR_DEPLOYMENT_TARGET: "on-site",
  ONPAR_PMB_REPAIR_SCHEDULER: "1",
};
const authenticatedEnv = {
  ...enabledEnv,
  DASHBOARD_PASSWORD: "owner-password",
  DASHBOARD_SESSION_SECRET: "a-session-secret-that-is-definitely-long-enough",
};

test("weekly usage recovery runtime is limited to the on-site production service", () => {
  assert.equal(isWeeklyUsageRecoveryRuntimeEnabled(enabledEnv), true);
  assert.equal(isWeeklyUsageRecoveryRuntimeEnabled({ ...enabledEnv, NODE_ENV: "development" }), false);
  assert.equal(isWeeklyUsageRecoveryRuntimeEnabled({ ...enabledEnv, VERCEL: "1" }), false);
  assert.equal(isWeeklyUsageRecoveryRuntimeEnabled({ ...enabledEnv, ONPAR_WEEKLY_USAGE_RECOVERY_ENABLED: "false" }), false);
});

test("background recovery reads shared state and delegates to the fail-closed recovery merge", async () => {
  const state = { initialized: true, revision: 7, data: { activeItems: [] } };
  const calls = [];
  const loadReport = async () => ({ reports: [] });
  const run = createWeeklyUsageRecoveryJob({
    readState: async () => state,
    loadReport,
    recover: async (receivedState, receivedLoader) => {
      calls.push({ receivedState, receivedLoader });
      return { ...receivedState, recovered: true };
    },
  });

  const result = await run();
  assert.equal(result.recovered, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].receivedState, state);
  assert.equal(calls[0].receivedLoader, loadReport);
});

test("background recovery skips uninitialized shared weekly usage", async () => {
  let recoveries = 0;
  const state = { initialized: false, revision: 0, data: null };
  const run = createWeeklyUsageRecoveryJob({
    readState: async () => state,
    recover: async () => { recoveries += 1; },
  });

  assert.equal(await run(), state);
  assert.equal(recoveries, 0);
});

test("overlapping scheduler ticks share one recovery attempt", async () => {
  let finish;
  let reads = 0;
  const pending = new Promise((resolve) => { finish = resolve; });
  const state = { initialized: true, data: { activeItems: [] } };
  const run = createWeeklyUsageRecoveryJob({
    readState: async () => { reads += 1; return state; },
    recover: async () => pending,
  });

  const first = run();
  const second = run();
  finish(state);
  assert.equal(await first, state);
  assert.equal(await second, state);
  assert.equal(reads, 1);
});

test("idle background recovery uses revision metadata instead of rereading weekly history", async () => {
  let reads = 0;
  let metadataReads = 0;
  const state = { initialized: true, revision: 19, data: { activeItems: [] } };
  const run = createWeeklyUsageRecoveryJob({
    readState: async () => { reads += 1; return state; },
    readMetadata: async () => { metadataReads += 1; return { initialized: true, revision: 19 }; },
    recover: async (value) => value,
    now: () => Date.parse("2026-09-28T12:00:00.000Z"),
  });

  await run();
  const skipped = await run();
  assert.equal(reads, 1);
  assert.equal(metadataReads, 1);
  assert.equal(skipped.skipped, true);
});

test("a new completed reporting week forces a full recovery audit even when the revision is unchanged", async () => {
  let time = Date.parse("2026-09-28T12:00:00.000Z");
  let reads = 0;
  const state = { initialized: true, revision: 19, data: { activeItems: [] } };
  const run = createWeeklyUsageRecoveryJob({
    readState: async () => { reads += 1; return state; },
    readMetadata: async () => ({ initialized: true, revision: 19 }),
    recover: async (value) => value,
    now: () => time,
  });

  await run();
  time += 7 * 24 * 60 * 60_000;
  await run();
  assert.equal(reads, 2);
});

test("service recovery requests only the intended completed week with a short-lived owner session", async () => {
  let capturedRequest;
  const payload = { reports: [{ startDate: "2026-09-14" }] };
  const result = await loadPmbWeeklyUsageReport({ startDate: "2026-09-14" }, {
    env: authenticatedEnv,
    loadRoute: async () => ({
      GET: async (request) => {
        capturedRequest = request;
        return Response.json(payload);
      },
    }),
  });

  assert.deepEqual(result, payload);
  assert.equal(new URL(capturedRequest.url).searchParams.get("weeks"), "2026-09-14");
  assert.match(capturedRequest.cookies.get("onpar_dashboard_session").value, /^v2\./);
});

test("service recovery preserves PMB review failures instead of treating them as a report", async () => {
  await assert.rejects(
    loadPmbWeeklyUsageReport({ startDate: "2026-09-14" }, {
      env: authenticatedEnv,
      loadRoute: async () => ({
        GET: async () => Response.json({
          error: "Owner review is required.",
          code: "PMB_WEEKLY_USAGE_REVIEW_REQUIRED",
        }, { status: 409 }),
      }),
    }),
    (error) => error.status === 409 && error.code === "PMB_WEEKLY_USAGE_REVIEW_REQUIRED",
  );
});

test("a hidden report-only copy does not block usage recovery for the active tap", () => {
  const active = { id: "39-coming-soon", tapNumber: 39, plu: 11111, name: "Coming Soon!", displayUnit: "kegs", kegOz: 1984, history: [] };
  const archived = {
    ...active, id: "pmb-report-39-11111-coming-soon-", hidden: true, reportOnly: true,
    history: [{ label: "11/16/26 - 11/22/26", value: 1, source: "PMB" }],
  };
  const report = {
    startDate: "2026-11-23", endDate: "2026-11-29", label: "11/23/26 - 11/29/26",
    items: [{ tapNumber: 39, plu: 11111, name: "Coming Soon!", volumeOz: 19.84 }],
  };
  const result = mergeRecoveredWeeklyReport({ activeItems: [active], archivedItems: [archived] }, report);
  assert.equal(result.activeItems[0].history[0].value, 0.01);
  assert.deepEqual(result.archivedItems, [archived]);
  assert.throws(() => mergeRecoveredWeeklyReport({ activeItems: [active, { ...active, id: "duplicate" }] }, report),
    /duplicate identities for tap 39/);
});

test("the automatic job retries on its next interval after a manual refresh hit a PMB outage", async () => {
  let time = Date.parse("2026-11-30T13:00:00Z");
  const active = { id: "42-psychopathy", tapNumber: 42, plu: 72521, name: "PsycHOPathy 1", displayUnit: "kegs", kegOz: 1984, history: [] };
  let state = { initialized: true, revision: 7, data: { activeItems: [active], archivedItems: [], historyOverrides: {} } };
  const readState = async () => state;
  let pulls = 0;
  let saves = 0;
  const loadReport = async (week) => {
    pulls += 1;
    assert.equal(week.startDate, "2026-11-23");
    if (pulls === 1) throw new Error("PMB temporarily unavailable");
    return { ...week, items: [{ tapNumber: 42, plu: 72521, name: "PsycHOPathy 1", volumeOz: 19.84 }] };
  };
  const recover = createWeeklyUsageRecovery({ now: () => new Date(time), readState,
    readSnapshot: async () => null,
    replaceState: async ({ expectedRevision, data }) => {
      assert.equal(expectedRevision, state.revision);
      saves += 1;
      state = { ...state, data, revision: expectedRevision + 1 };
      return state;
    } });
  const run = createWeeklyUsageRecoveryJob({ now: () => time, readState, recover, loadReport,
    readMetadata: async () => ({ initialized: true, revision: state.revision }) });

  assert.equal((await recover(state, loadReport)).recovery.status, "pending");
  time += 60_000;
  assert.equal((await run()).recovery?.status, "pending");
  assert.equal(pulls, 1);
  time += 15 * 60_000;
  assert.equal((await run()).data.activeItems[0].history[0].label, "11/23/26 - 11/29/26");
  assert.equal(saves, 1);
  assert.equal(pulls, 2);
});
