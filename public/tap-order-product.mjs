import { isDecemberKegWeek } from "./december-keg-forecast.mjs";
import { getKegOrderKey } from "./keg-order-defaults.mjs";
import { isPricingPlaceholder } from "./pricing-placeholders.mjs";

// A PMB placeholder does not replace the last saved product on a physical tap.
// An explicit On Deck selection or a real live product takes precedence.
export function getTapOrderProductName(tap, savedProduct = null, onDeck = null) {
  const name = String(onDeck?.name || "").trim();
  if (name && !isPricingPlaceholder(name)) return name;
  const currentName = String(tap?.orderProductName || tap?.name || "").trim();
  if (currentName && !isPricingPlaceholder(currentName)) return currentName;
  const savedName = String(savedProduct?.name || "").trim();
  if (Number(tap?.tapNumber) > 0 && Number(tap.tapNumber) === Number(savedProduct?.tapNumber)
    && savedName && !isPricingPlaceholder(savedName)) return savedName;
  return "";
}

// Weekly Usage archives the previous product when PMB switches to Coming Soon.
// Only that most recent changeover can supply a retained product and its usage.
export function getSavedTapOrderProduct(tap, activeItems = [], archivedItems = [], now = new Date()) {
  const tapNumber = Number(tap?.tapNumber);
  if (!(tapNumber > 0)) return null;
  const active = activeItems.find((item) => Number(item.tapNumber) === tapNumber) || null;
  // The Dec 7–13 Guinness report is still archived under its exact tap
  // and PLU while the active row says Coming Soon. Never borrow a different
  // beer's history or use these pours if the live product changes.
  if (tapNumber === 39 && Number(tap.plu) === 187456 && isPricingPlaceholder(active?.name)
    && getKegOrderKey(tap.name || tap.brand) === "guinness" && isDecemberKegWeek(now)) {
    const matches = archivedItems.filter(item => Number(item.tapNumber) === tapNumber
      && Number(item.plu) === Number(tap.plu) && getKegOrderKey(item.name) === "guinness");
    if (matches.length !== 1 || !isPricingPlaceholder(matches[0].replacedBy)) return null;
    const report = matches[0].history?.some(entry => entry.source === "PMB" && entry.hasValue === true
      && entry.reportStartDate === "2026-12-07" && entry.reportEndDate === "2026-12-13"
      && Number(entry.plu) === Number(tap.plu) && Number(entry.tapNumber) === tapNumber && Number(entry.volumeOz) > 0);
    return report ? matches[0] : null;
  }
  if (!isPricingPlaceholder(tap?.name || tap?.brand)
    || (active?.name && !isPricingPlaceholder(active.name))) return active;
  const archived = archivedItems
    .filter((item) => Number(item.tapNumber) === tapNumber && Number.isFinite(Date.parse(item.replacedAt)))
    .sort((a, b) => Date.parse(b.replacedAt) - Date.parse(a.replacedAt));
  const latest = archived[0];
  if (!latest || !latest.name || isPricingPlaceholder(latest.name)
    || !isPricingPlaceholder(latest.replacedBy)) return active;
  if (archived[1] && Date.parse(archived[1].replacedAt) === Date.parse(latest.replacedAt)
    && archived[1].name !== latest.name) return active;
  return latest;
}

// A template brand identifies a physical slot only. A selected replacement
// must be liquor and must never inherit the old product's PLU or usage.
export function getPlaceholderLiquorProduct(tap, saved, onDeck, archivedItems = [], now = new Date()) {
  if (!isPricingPlaceholder(tap?.name || tap?.brand)) return null;
  if (onDeck) {
    if (!/^liquor$/i.test(onDeck.kind) || !String(onDeck.name || "").trim() || isPricingPlaceholder(onDeck.name)
      || (onDeck.onHandUnit && !/^oz$/i.test(onDeck.onHandUnit))
      || (Number(onDeck.plu) > 0 && Number(onDeck.plu) === Number(tap.plu))) return null;
    return onDeck;
  }

  const replacedAt = Date.parse(saved?.replacedAt);
  const plu = Number(saved?.plu);
  if (!String(saved?.name || "").trim() || isPricingPlaceholder(saved.name) || !isPricingPlaceholder(saved.replacedBy)
    || !Number.isFinite(replacedAt) || replacedAt > now.getTime()
    || Number(saved.tapNumber) !== Number(tap.tapNumber) || saved.tapAssignmentUnknown
    || !Number.isSafeInteger(plu) || plu <= 0 || plu === Number(tap.plu)
    || !/^oz$/i.test(saved.displayUnit)
    || (saved.type && !/^(?:shots?|liquor)$/i.test(saved.type))) return null;
  // The shared selector rejects competing names. Identical names can still
  // hide conflicting PLUs or bottle sizes at the same changeover.
  if (archivedItems.some(item => item !== saved && Number(item.tapNumber) === Number(tap.tapNumber)
    && Date.parse(item.replacedAt) >= replacedAt)) return null;
  return saved;
}
