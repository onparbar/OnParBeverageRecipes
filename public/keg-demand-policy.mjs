import { getDecemberKegForecast, getDecemberKegProfile } from "./december-keg-forecast.mjs";
import { getSixWeekUsage } from "./six-week-usage.mjs";
import { getKegOrderKey } from "./keg-order-defaults.mjs";

export const MINIMUM_KEG_CUSHION = 0.25;
export const KEG_DEMAND_WEEKS = 8;

export function getKegReservePolicy({ kind = "beer", wall = "", productName = "" } = {}) {
  const mainUltra = String(kind).trim().toLowerCase() === "beer"
    && String(wall).trim().toLowerCase() === "main"
    && getKegOrderKey(productName) === "michelob-ultra";
  return mainUltra
    ? { reserveKegs: 1, reserveReason: "1 full unopened backup keg in Main" }
    : { reserveKegs: MINIMUM_KEG_CUSHION, reserveReason: "0.25 keg (25% of a full keg)" };
}

export function getCocktailPrepTargetStock(tap) {
  const rawPeak = tap.peakWeeklyKegs;
  const peak = rawPeak == null || String(rawPeak).trim() === "" ? NaN : Number(rawPeak);
  // Older snapshots recorded average usage only.
  const usage = Number.isFinite(peak) && peak >= 0 ? peak : Number(tap.avgWeeklyKegs);
  const { reserveKegs } = getKegReservePolicy({ kind: "cocktail", wall: tap.wall, productName: tap.name });
  return usage + reserveKegs;
}

export function getEightWeekPeakUsage(item = {}, now = new Date(), fullOunces = 0, policy = {}) {
  const profile = getDecemberKegProfile(item, policy, now);
  const history = (item.history || []).map((entry) => {
    const exact = entry.volumeOz;
    const hasExact = exact !== null && exact !== undefined && exact !== ""
      && Number.isFinite(Number(exact)) && Number(exact) >= 0;
    const hasValue = entry.value !== null && entry.value !== undefined && entry.value !== ""
      && Number.isFinite(Number(entry.value)) && Number(entry.value) >= 0;
    const value = hasExact && fullOunces > 0 ? Number(exact) / fullOunces
      : hasValue && item.displayUnit === "oz" ? (fullOunces > 0 ? Number(entry.value) / fullOunces : null)
      : hasValue ? Number(entry.value) : null;
    // PMB retained the measured ounces for Blue Moon but lost the package
    // size on the placeholder tap. Only this verified half-barrel can use them.
    if (profile?.product === "blue-moon" && Number(item.plu) === 38391 && fullOunces === 1984
      && entry.source === "PMB" && entry.hasValue === false && hasExact && Number(exact) > 0
      && entry.usageUnknownReason === "Poured ounces were saved, but this product's keg size is unavailable.") {
      return { ...entry, value, hasValue: true, usageUnknownReason: "" };
    }
    return { ...entry, value };
  });
  const usage = getSixWeekUsage({ ...item, history }, now, KEG_DEMAND_WEEKS);
  const peak = usage.values.length ? Math.max(...usage.values) : null;
  const reserve = getKegReservePolicy(policy);
  const busyWeek = getDecemberKegForecast(profile, usage, peak, fullOunces);
  const demandKegs = busyWeek?.demandKegs ?? peak;
  return { ...usage, peak, ...reserve, busyWeek, demandKegs,
    targetStock: demandKegs === null ? null : demandKegs + reserve.reserveKegs };
}
