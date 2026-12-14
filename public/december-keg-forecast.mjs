import { getKegOrderKey } from "./keg-order-defaults.mjs";
import { isRecommendationForOperatingWeek } from "./weekly-action-plan.mjs";

// Dec 14–20 only. Each fraction is the share of the eight-week high excluded
// from the 25% uplift for Thursday's alcohol-free buyout. Calibrated from
// Oct 19–Dec 13 PMB daily pours: max(1.25 * week - 0.25 * Thursday) per tap.
// Store the effective share, not purchases. A changed count still nets once.
// Run Wild is nonalcoholic and keeps the full uplift.
const thursdayShares = {
  21: ["michelob-ultra", 0.119688],
  22: ["miller-lite", 0.197345],
  23: ["busch-light", 0.070562],
  24: ["pabst-blue-ribbon", 0.048187],
  25: ["coors-light", 0.106979],
  26: ["bud-light", 0.14325],
  27: ["cincy-light", 0.030156],
  28: ["christmas-ale", 0.238996],
  29: ["kona-big-wave", 0.141264],
  30: ["yuengling", 0.250209],
  31: ["garage-beer-lime", 0.131358],
  32: ["garage-beer", 0.225618],
  33: ["blue-moon", 0.126268],
  34: ["corona", 0.341616],
  35: ["voodoo-ranger-juicy-haze", 0.20507],
  36: ["truth", 0.172297],
  37: ["athletic-run-wild-na-beer", 0],
  38: ["stella-artois", 0.277669],
  39: ["guinness", 0.098912],
  40: ["modelo", 0.126548],
  41: ["two-hearted-ipa", 0.073505],
  42: ["psychopathy", 0.301404],
  43: ["angry-orchard", 0.08523],
  44: ["triple-jam-cider", 0.11564],
  45: ["astra-red-cream-soda", 0.062949],
  46: ["truly-wild-berry", 0.03057],
  73: ["michelob-ultra", 0.173269],
  74: ["bud-light", 0.050866],
  75: ["miller-lite", 0.108909],
  76: ["coors-light", 0.1578],
  77: ["busch-light", 0],
  78: ["garage-beer-lime", 0.019438],
  79: ["triple-jam-cider", 0.139388],
  80: ["modelo", 0.493191],
  81: ["astra-red-cream-soda", 0.04194],
  82: ["angry-orchard", 0.102262],
};

export function isDecemberKegWeek(now) {
  return isRecommendationForOperatingWeek("2026-12-14T07:00:00-05:00", now);
}

export function getDecemberKegProfile(item, policy, now) {
  if (policy.kind !== "beer" || !isDecemberKegWeek(now)) return null;
  const tap = Number(policy.tapNumber);
  const profile = thursdayShares[tap];
  if (!profile || Number(item.tapNumber) !== tap) return null;
  const [product, thursdayShare] = profile;
  if (getKegOrderKey(policy.productName) !== product || getKegOrderKey(item.name) !== product
    || String(policy.wall).trim().toLowerCase() !== (tap >= 73 ? "karaoke" : "main")) return null;
  return { product, thursdayShare };
}

export function getDecemberKegForecast(profile, usage, peak, fullOunces) {
  if (!profile || peak === null || !(fullOunces > 0)) return null;
  // Weekly demand already includes this Monday through Wednesday. Add only
  // the following Monday through the Dec 24 delivery, then apply reserve once.
  const nextWeekKegs = Math.max(0, ...usage.entries.map(entry => {
    const ounces = Number(entry.preThursdayVolumeOz);
    return Number.isFinite(ounces) ? Math.min(entry.value, ounces / fullOunces) : 0;
  }));
  const extraKegs = peak * 0.25 * (1 - profile.thursdayShare);
  return { extraKegs, nextWeekKegs, demandKegs: peak + extraKegs + nextWeekKegs };
}
