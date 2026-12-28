export const OUNCES_PER_GALLON = 128;
export const GUINNESS_KEG_GALLONS = 13.2;
export const GUINNESS_KEG_OZ = GUINNESS_KEG_GALLONS * OUNCES_PER_GALLON;
export const GUINNESS_KEG_PRICE = 185;

const KNOWN_BEER_KEG_SIZES_OZ = Object.freeze({
  "athletic-run-wild-na-beer": 992,
  guinness: GUINNESS_KEG_OZ,
  "stella-artois": 50 * 33.814,
});

const KEG_NAME_ALIASES = Object.freeze({
  "athletic-run-wild-non-alcoholic-ipa": "athletic-run-wild-na-beer",
  "run-wild": "athletic-run-wild-na-beer",
  "guinness-draught": "guinness",
});

function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function slugify(value) {
  return clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b1\/2\s*bbl\b/g, " ")
    .replace(/\bdraught\b/g, " draught ")
    .replace(/\s+[123]$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getProductNames(value) {
  if (value && typeof value === "object") {
    return [value.name, value.brand, value.tapProduct, value.matchedBrand, value.templateBrand];
  }
  return [value];
}

export function getKnownBeerKegKey(value) {
  for (const name of getProductNames(value)) {
    const rawKey = slugify(name);
    const key = KEG_NAME_ALIASES[rawKey] || rawKey;
    if (Object.hasOwn(KNOWN_BEER_KEG_SIZES_OZ, key)) return key;
  }
  return "";
}

export function getKnownBeerKegSizeOz(value) {
  return KNOWN_BEER_KEG_SIZES_OZ[getKnownBeerKegKey(value)] || 0;
}

// Provi's price match and the confirmed BEES ordering code are independent.
// Use the ordered product, never the tap key, which can name a previous beer.
export function getConfirmedBeesKegSku(name, prices, vendorProductName = "") {
  const productKey = value => getKnownBeerKegKey(value) || slugify(value);
  const key = productKey(name);
  const saved = prices?.[key];
  const mapping = saved?.vendorMapping;
  if (!key || mapping?.vendor !== "Heidelberg" || mapping.kind !== "keg" || mapping.requireExactMatch !== true
    || mapping.orderingSystem !== "BEES" || mapping.orderingStatus !== "confirmed"
    || typeof mapping.orderingSku !== "string" || mapping.orderingSku.trim().length > 120
    || Number(mapping.packSize) !== 1 || productKey(mapping.displayName || mapping.productName) !== key) return "";
  if (vendorProductName && productKey(vendorProductName) !== key
    && productKey(vendorProductName) !== productKey(mapping.productName)) return "";
  const ounces = Number(saved.kegOz);
  const knownSize = getKnownBeerKegSizeOz(key);
  if (!Number.isFinite(ounces) || ounces <= 0 || Number(mapping.bottleOz) !== ounces || (knownSize && ounces !== knownSize)) return "";
  // Pricing keys drop "1/2 bbl", but an explicit size must still agree for ordering.
  if (ounces !== 15.5 * OUNCES_PER_GALLON && [name, vendorProductName, mapping.displayName, mapping.productName]
    .some(value => /\b1\/2\s*bbl\b/i.test(value))) return "";
  return clean(mapping.orderingSku);
}

export function isBeerTapPosition(item) {
  const tapNumber = Number(item?.tapNumber ?? item?.tapPosition);
  const wall = clean(item?.wall).toLowerCase();
  return (
    (tapNumber >= 21 && tapNumber <= 46)
    || (wall === "karaoke" && tapNumber >= 73 && tapNumber <= 82)
  );
}
