import assert from "node:assert/strict";
import test from "node:test";
import { buildRawRecommendation } from "../lib/par-agent.mjs";
import { isDecemberKegWeek } from "../public/december-keg-forecast.mjs";
import { getEightWeekPeakUsage } from "../public/keg-demand-policy.mjs";
import { getSavedTapOrderProduct } from "../public/tap-order-product.mjs";

const now = new Date("2026-12-14T22:00:00Z");
const next = new Date("2026-12-21T12:00:00Z");
const ultra = { tapNumber: 21, name: "Michelob ULTRA 1", plu: 6655, wall: "Main" };
const week = (volumeOz, preThursdayVolumeOz) => ({
  source: "PMB", label: "12/7/26 - 12/13/26", hasValue: true, volumeOz, preThursdayVolumeOz,
});
const history = [week(3918.52, 765.03), { ...week(3283.24, 926.59), label: "11/9/26 - 11/15/26" }];
const usage = { ...ultra, displayUnit: "kegs", history };
const policy = { kind: "beer", wall: "Main", tapNumber: 21, productName: ultra.name };

function calculate(tap, fillLevelPercent, saved, state = {}, date = now) {
  return buildRawRecommendation(
    { key: "tap", type: "Lager", wall: "Main", ...tap },
    { fillLevelPercent, rawKegSize: 1984, rawKegSizeDp: 0 },
    [], state, { maxOrderPerTap: 2 }, saved, { now: date },
  );
}

test("December demand is limited to the Dec 14 operating week in Eastern time", () => {
  assert.equal(isDecemberKegWeek(new Date("2026-12-14T11:59:59Z")), false);
  assert.equal(isDecemberKegWeek(new Date("2026-12-14T12:00:00Z")), true);
  assert.equal(isDecemberKegWeek(new Date("2026-12-21T11:59:59Z")), true);
  assert.equal(isDecemberKegWeek(next), false);
  const normal = calculate(ultra, 84.5, usage, {}, next);
  assert.equal(normal.busyWeek, undefined);
  assert.equal(normal.reserveKegs, 1);
  assert.equal(normal.orderQty, 3);
});

test("Wednesday buyout excludes the alcohol uplift while Thursday service and the delivery window stay covered", () => {
  const result = getEightWeekPeakUsage(usage, now, 1984, policy);
  // The peak week included 355.76 oz on Wednesday. The largest following
  // Monday-to-delivery usage was 926.59 oz in a different week.
  const expected = (3918.52 * 1.25 - 355.76 * 0.25 + 926.59) / 1984 + 1;
  assert.ok(Math.abs(result.targetStock - expected) < 1e-6);
  assert.equal(result.busyWeek.nextWeekKegs, 926.59 / 1984);
  assert.equal(result.peak, 3918.52 / 1984);
  assert.equal(result.sampleWeeks, 2);
  const na = { tapNumber: 37, name: "Athletic Run Wild NA Beer 1", history: [week(992, 0)] };
  const forecast = getEightWeekPeakUsage(na, now, 992, { ...policy, tapNumber: 37, productName: na.name });
  assert.equal(forecast.busyWeek.extraKegs, 0.25);
});

test("Wednesday buyout brings Main 35 to two Voodoo Ranger kegs without a recurring add-on", () => {
  const voodoo = { tapNumber: 35, name: "Voodoo Ranger Juicy Haze 1", plu: 112545 };
  const saved = { ...voodoo, history: [week(1307.36, 423.43)] };
  // 169.48 oz poured Wednesday and 268.10 oz Thursday in the peak week.
  // At 25.8% connected, only the corrected gap exceeds one full keg.
  const target = (1307.36 * 1.25 - 169.48 * 0.25 + 423.43) / 1984 + 0.25;
  const result = calculate(voodoo, 25.8, saved);
  assert.ok(Math.abs(result.busyWeek.demandKegs + result.reserveKegs - target) < 1e-6);
  assert.equal(result.orderQty, 2);
  assert.equal(result.reserveKegs, 0.25);
  assert.equal(calculate(voodoo, 25.8, saved, { onHandOverrides: { tap: 1 } }).orderQty, 1);
  assert.equal(calculate(voodoo, 26.6, saved).orderQty, 1);
  assert.equal(calculate(voodoo, 25.8, saved, {}, next).orderQty, 1);
});

test("Main retains a whole Ultra backup, subtracts real counts once and keeps large orders", () => {
  const main = calculate(ultra, 84.5, usage);
  assert.equal(main.reserveKegs, 1);
  assert.equal(main.orderQty, 4);
  assert.equal(main.orderCapApplied, false);
  assert.deepEqual(calculate(ultra, 84.5, usage), main);
  assert.equal(calculate(ultra, 84.5, usage, { onHandOverrides: { tap: 1 } }).orderQty, 3);
  assert.equal(calculate(ultra, 84.5, usage, {
    onHandOverrides: { tap: 1 }, onDeckOverrides: { tap: { name: ultra.name, onHand: 1 } },
  }).orderQty, 2);
  assert.equal(calculate(ultra, 84.5, usage, { onHandOverrides: { tap: 4 } }).orderQty, 0);
  const karaoke = { tapNumber: 73, name: "Michelob ULTRA 2", plu: 66554, wall: "Karaoke" };
  const second = calculate(karaoke, 29.5, { ...karaoke, history: [week(983.73, 419.79)] });
  assert.equal(second.reserveKegs, 0.25);
  assert.equal(second.orderQty, 1);
});

test("PBR and Garage Lime get the whole Thursday order with no pickup credited", () => {
  const pbr = { tapNumber: 24, name: "Pabst Blue Ribbon 1", plu: 3883 };
  const lime = { tapNumber: 31, name: "Garage Beer Lime 1", plu: 112457 };
  assert.equal(calculate(pbr, 3.8, { ...pbr, history: [week(1557.89, 651.55)] }).orderQty, 2);
  assert.equal(calculate(lime, 5.6, { ...lime, history: [week(2801.58, 1004.5)] }).orderQty, 3);
});

test("Blue Moon uses only verified half-barrel pours and ignores the placeholder level", () => {
  const tap = { tapNumber: 33, name: "Coming Soon!", plu: 11111 };
  const entry = { ...week(2061.89, 651.35), hasValue: false, value: null,
    usageUnknownReason: "Poured ounces were saved, but this product's keg size is unavailable." };
  const blue = { tapNumber: 33, name: "Blue Moon 1", plu: 38391, history: [entry] };
  const result = calculate(tap, 92, blue);
  assert.equal(result.liveFraction, 0);
  assert.equal(result.orderProductName, blue.name);
  assert.equal(result.orderQty, 2);
  assert.equal(result.peakWeeklyKegs, 2061.89 / 1984);
  assert.equal(entry.hasValue, false);
  const rules = { ...policy, tapNumber: 33, productName: blue.name };
  for (const [item, size, date] of [
    [blue, 992, now], [blue, 1984, next], [{ ...blue, plu: 1 }, 1984, now],
    [{ ...blue, history: [{ ...entry, volumeOz: 0 }] }, 1984, now],
    [{ ...blue, history: [{ ...entry, usageUnknownReason: "Unknown assignment" }] }, 1984, now],
  ]) assert.equal(getEightWeekPeakUsage(item, date, size, rules).targetStock, null);
});

test("Guinness requires unique matching tap, PLU and current report while the saved row is Coming Soon", () => {
  const tap = { tapNumber: 39, name: "Guinness Draught 1", plu: 187456 };
  const active = { tapNumber: 39, name: "Coming Soon!", plu: 11111 };
  const archive = { ...tap, replacedBy: active.name, history: [{
    ...tap, ...week(1881.47, 1062.66), reportStartDate: "2026-12-07", reportEndDate: "2026-12-13",
  }] };
  const select = (items, date = now) => getSavedTapOrderProduct(tap, [active], items, date);
  assert.equal(select([archive]), archive);
  assert.equal(calculate(tap, 46.2, select([archive])).orderQty, 2);
  assert.equal(select([archive, archive]), null);
  assert.equal(select([{ ...archive, history: [] }]), null);
  assert.equal(select([{ ...archive, plu: 123 }]), null);
  assert.equal(select([archive], next), active);
  assert.equal(getSavedTapOrderProduct({ ...tap, name: "Replacement" }, [active], [archive], now), active);
});

test("the special forecast does not transfer to a different wall, replacement product or cocktail", () => {
  for (const override of [{ wall: "Patio" }, { productName: "New beer" }, { tapNumber: 22 }, { kind: "cocktail" }]) {
    const result = getEightWeekPeakUsage(usage, now, 1984, { ...policy, ...override });
    assert.equal(result.busyWeek, null);
    assert.equal(result.targetStock, result.peak + result.reserveKegs);
  }
  const replaced = calculate(ultra, 84.5, usage, { onDeckOverrides: { tap: { name: "New beer" } } });
  assert.equal(replaced.busyWeek, undefined);
  assert.equal(replaced.reserveKegs, 0.25);
});
