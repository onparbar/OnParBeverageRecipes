import { getKegOrderKey } from "./keg-order-defaults.mjs";
import { isRecommendationForOperatingWeek } from "./weekly-action-plan.mjs";

// Dec 14–20 only. Each fraction is the share of the eight-week high excluded
// from the 25% uplift for Wednesday's alcohol-free buyout. Calibrated from
// Oct 19–Dec 13 PMB daily pours: max(1.25 * week - 0.25 * Wednesday) per tap.
// The buyout removes only Wednesday's extra demand. Thursday service and
// the following week's pre-delivery coverage are unchanged.
// Run Wild is nonalcoholic and keeps the full uplift.
const wednesdayShares = {
  21: ["michelob-ultra", 0.090789],
  22: ["miller-lite", 0.083464],
  23: ["busch-light", 0.110741],
  24: ["pabst-blue-ribbon", 0.261398],
  25: ["coors-light", 0.008958],
  26: ["bud-light", 0.020219],
  27: ["cincy-light", 0],
  28: ["christmas-ale", 0.086065],
  29: ["kona-big-wave", 0],
  30: ["yuengling", 0.137104],
  31: ["garage-beer-lime", 0.237587],
  32: ["garage-beer", 0.068419],
  33: ["blue-moon", 0.19907],
  34: ["corona", 0.03632],
  35: ["voodoo-ranger-juicy-haze", 0.129635],
  36: ["truth", 0.218834],
  37: ["athletic-run-wild-na-beer", 0],
  38: ["stella-artois", 0],
  39: ["guinness", 0.225738],
  40: ["modelo", 0.147898],
  41: ["two-hearted-ipa", 0.125346],
  42: ["psychopathy", 0.137982],
  43: ["angry-orchard", 0.145712],
  44: ["triple-jam-cider", 0.146696],
  45: ["astra-red-cream-soda", 0.111819],
  46: ["truly-wild-berry", 0.060908],
  73: ["michelob-ultra", 0.007228],
  74: ["bud-light", 0],
  75: ["miller-lite", 0.035882],
  76: ["coors-light", 0],
  77: ["busch-light", 0],
  78: ["garage-beer-lime", 0.044593],
  79: ["triple-jam-cider", 0.081902],
  80: ["modelo", 0],
  81: ["astra-red-cream-soda", 0.054219],
  82: ["angry-orchard", 0.189827],
};

export function isDecemberKegWeek(now) {
  return isRecommendationForOperatingWeek("2026-12-14T07:00:00-05:00", now);
}

export function getDecemberKegProfile(item, policy, now) {
  if (policy.kind !== "beer" || !isDecemberKegWeek(now)) return null;
  const tap = Number(policy.tapNumber);
  const profile = wednesdayShares[tap];
  if (!profile || Number(item.tapNumber) !== tap) return null;
  const [product, wednesdayShare] = profile;
  if (getKegOrderKey(policy.productName) !== product || getKegOrderKey(item.name) !== product
    || String(policy.wall).trim().toLowerCase() !== (tap >= 73 ? "karaoke" : "main")) return null;
  return { product, wednesdayShare };
}

export function getDecemberKegForecast(profile, usage, peak, fullOunces) {
  if (!profile || peak === null || !(fullOunces > 0)) return null;
  // Weekly demand already includes this Monday through Wednesday. Add only
  // the following Monday through the Dec 24 delivery, then apply reserve once.
  const nextWeekKegs = Math.max(0, ...usage.entries.map(entry => {
    const ounces = Number(entry.preThursdayVolumeOz);
    return Number.isFinite(ounces) ? Math.min(entry.value, ounces / fullOunces) : 0;
  }));
  const extraKegs = peak * 0.25 * (1 - profile.wednesdayShare);
  return { extraKegs, nextWeekKegs, demandKegs: peak + extraKegs + nextWeekKegs };
}
