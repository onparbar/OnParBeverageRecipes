import { createPmbReportReader } from "./pmb-report-reader.mjs";
import { getPlaceholderLiquorProduct, getSavedTapOrderProduct, getTapOrderProductName } from "../public/tap-order-product.mjs";
import { readFile } from "node:fs/promises";
import { getEightWeekPeakUsage } from "../public/keg-demand-policy.mjs";
import { getSixWeekUsage } from "./six-week-usage.mjs";
import path from "node:path";
import { getConfirmedBeesKegSku, getKnownBeerKegSizeOz } from "../public/beer-keg-pricing.mjs";
import { getCocktailRecipeYieldOz as resolveCocktailRecipeYieldOz } from "../public/cocktail-recipe-yields.mjs";
import {
  buildInventoryPosition,
  buildOperationalRecommendation,
} from "../public/operations-truth-model.mjs";
import { getTapConfigRows } from "./pmb-tap-config.mjs";
import {
  buildVerifiedKegSlotMap,
  PmbKegSafetyError,
  requireSuccessfulKegLevelResponse,
} from "./pmb-keg-safety.mjs";
import {
  initializeSharedKegParAgentState,
  readSharedKegParAgentMetadata,
  readSharedKegParAgentState,
  replaceSharedKegParAgentState,
} from "./keg-par-agent-shared-store.mjs";
import { readSharedWeeklyUsageState } from "./weekly-usage-shared-store.mjs";
import { readSharedDashboardState } from "./shared-dashboard-store.mjs";
import { sanitizeKegPlanSnapshot } from "./inventory-store.mjs";
import {
  applyTapReplacementSafety,
} from "./tap-replacement-safety.mjs";
import { getMissingLatestCompletedUsageTaps } from "./weekly-usage-periods.mjs";
import {
  createWeeklyPlanSnapshot,
  getCurrentWeeklyPlanSnapshot,
  isRecommendationForOperatingWeek,
  isWeeklyUsageRequiredItem,
} from "../public/weekly-action-plan.mjs";
import { normalizeVendorOrderPolicy } from "../public/vendor-order-drafts.mjs";
import { netRollingLiquorTapRecommendations } from "../public/rolling-cocktail-ingredients.mjs";
import { isPricingPlaceholder } from "../public/pricing-placeholders.mjs";

const STANDARD_BEER_KEG_OZ = 15.5 * 128;
const STANDARD_COCKTAIL_KEG_OZ = 12 * 128;
const STANDARD_LIQUOR_KEG_OZ = 500;
const LIQUOR_RESERVE_OZ = 100;
const STANDARD_LIQUOR_BOTTLE_OZ = 59.1745;
const LIQUOR_BOTTLE_SIZE_OVERRIDES = [
  { names: ["absolut raspberri"], ounces: 25.3605 },
  { names: ["absolut vanilia"], ounces: 33.814 },
  { names: ["buffalo trace"], ounces: 33.814 },
  { names: ["skrewball", "screwball"], ounces: 25.3605 },
];
const DEFAULT_SETTINGS = {
  maxOrderPerTap: 2,
};

export function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

export function toNumber(value) {
  const parsed = Number.parseFloat(String(value ?? "").replace(/[$,%]/g, "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function getLiquorBottleOunces(tap = {}) {
  const configuredOunces = Number(tap.bottleOz ?? tap.bottleSizeOz ?? tap.unitSizeOz);
  if (Number.isFinite(configuredOunces) && configuredOunces > 0) return configuredOunces;

  const productName = clean(tap.name).toLowerCase();
  const override = LIQUOR_BOTTLE_SIZE_OVERRIDES.find(({ names }) => (
    names.some((name) => productName.includes(name))
  ));
  return override?.ounces || STANDARD_LIQUOR_BOTTLE_OZ;
}

function slugify(value) {
  return clean(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getTapStateKey(item = {}) {
  return slugify(`${item.wall || "tap"}-${toNumber(item.tapNumber)}-${item.templateBrand || item.brand || item.name || ""}`);
}

function parseJsonLoose(text) {
  try {
    return JSON.parse(text);
  } catch {
    const safe = [];
    let inString = false;
    let escaping = false;

    for (const char of String(text || "")) {
      if (!inString) {
        if (char === "\"") inString = true;
        safe.push(char);
        continue;
      }
      if (escaping) {
        safe.push(char);
        escaping = false;
        continue;
      }
      if (char === "\\") {
        safe.push(char);
        escaping = true;
        continue;
      }
      if (char === "\"") {
        safe.push(char);
        inString = false;
        continue;
      }
      if (char === "\n") {
        safe.push("\\n");
        continue;
      }
      if (char === "\r") {
        safe.push("\\r");
        continue;
      }
      safe.push(char);
    }

    try {
      return JSON.parse(safe.join("").replace(/,\s*([}\]])/g, "$1"));
    } catch {
      return null;
    }
  }
}

async function postJson(baseUrl, requestPath, body, token = "") {
  const response = await fetch(`${baseUrl}${requestPath}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });

  const raw = await response.text();
  return {
    status: response.status,
    json: parseJsonLoose(raw),
    raw,
  };
}

function getConfig() {
  const baseUrl = (process.env.PMB_API_BASE_URL || "").trim().replace(/\/$/, "");
  if (!baseUrl) throw new Error("Missing PMB_API_BASE_URL in .env.local");
  const username = (process.env.PMB_API_USERNAME || "").trim();
  const password = (process.env.PMB_API_PASSWORD || "").trim();
  if (!username || !password) throw new Error("Missing PMB_API_USERNAME or PMB_API_PASSWORD in .env.local");

  return {
    baseUrl,
    username,
    password,
    clientId: Number(process.env.PMB_API_CLIENT_ID || "910423"),
    clientName: (process.env.PMB_API_CLIENT_NAME || "PourMyBeer API").trim(),
  };
}

async function getAuthtoken(config) {
  const auth = await postJson(config.baseUrl, "/api/authtoken", {
    username: config.username,
    password: config.password,
    id: config.clientId,
    name: config.clientName,
    type: "json-server-control",
    version: 1,
  });

  if (auth.status !== 200 || !auth.json?.authtoken) {
    throw new Error(`PMB authtoken failed (${auth.status})`);
  }

  return String(auth.json.authtoken);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === "\"" && inQuotes && next === "\"") {
      cell += "\"";
      index += 1;
      continue;
    }
    if (char === "\"") {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
      continue;
    }
    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => clean(value))) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }

  row.push(cell);
  if (row.some((value) => clean(value))) rows.push(row);
  return rows;
}

function parseKegLevels(rows) {
  const items = [];
  let currentWall = "";

  rows.forEach((row) => {
    const cells = row.map(clean);
    const wallCell = cells.find((cell) => ["Patio", "Main Bar", "Karaoke"].includes(cell));
    if (wallCell) {
      currentWall = wallCell === "Main Bar" ? "Main" : wallCell;
      return;
    }

    const tapNumber = toNumber(cells[0]);
    const type = cells[1];
    const brand = cells[2];
    if (!tapNumber || !currentWall || !type || !brand) return;

    items.push({
      key: getTapStateKey({ wall: currentWall, tapNumber, brand }),
      tapNumber,
      type,
      brand,
      wall: currentWall,
    });
  });

  return items.sort((a, b) => a.tapNumber - b.tapNumber);
}

export async function getKegWallItems() {
  const csvPath = path.join(process.cwd(), "public", "data", "keg-levels-template.csv");
  return parseKegLevels(parseCsv(await readFile(csvPath, "utf8")));
}

async function getApprovedWeeklyUsageChangeovers() {
  const csvPath = path.join(process.cwd(), "public", "data", "weekly-usage-changeovers.csv");
  let rows;
  try {
    rows = parseCsv(await readFile(csvPath, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
  return rows.slice(1).map((row) => ({
    tapNumber: toNumber(row[0]),
    previousName: clean(row[1]),
    currentName: clean(row[2]),
    effectiveDate: clean(row[3]),
    splitWeek: clean(row[4]).toLowerCase(),
  })).filter((row) => row.tapNumber && row.currentName && row.effectiveDate);
}

function buildTapLookup(kegWallItems) {
  const byTap = new Map();

  kegWallItems.forEach((tap) => {
    byTap.set(toNumber(tap.tapNumber), { ...tap });
  });

  return { byTap };
}

function buildCurrentTaps(rows, productByPlu, tapLookup) {
  return rows
    .map((row) => {
      const plu = toNumber(row.plu);
      const tapNumber = toNumber(row.tapNumber);
      if (!plu || !tapNumber || row.unused) return null;
      const template = tapLookup.byTap.get(tapNumber) || {};
      const productName = clean(productByPlu.get(plu)?.name || row.product);
      return {
        key: template.key || getTapStateKey({ wall: template.wall, tapNumber, brand: productName }),
        plu,
        tapNumber,
        wall: template.wall || "",
        type: template.type || "",
        name: productName,
        brand: productName,
        templateBrand: template.brand || "",
        deviceId: toNumber(row.deviceId),
        lineNum: toNumber(row.lineNum),
        slotKey: clean(row.slotKey) || `tap:${tapNumber}`,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.tapNumber - b.tapNumber || a.name.localeCompare(b.name));
}

function isLiquorOunceTap(tapNumber) {
  return (tapNumber >= 1 && tapNumber <= 20) || (tapNumber >= 83 && tapNumber <= 92);
}

function isKegTap(item) {
  return !isLiquorOunceTap(toNumber(item?.tapNumber)) && clean(item?.type).toLowerCase() !== "shots";
}

function isCocktailTap(item) {
  return clean(item?.type).toLowerCase() === "cocktail";
}

function getKegSizeOverrideOz(item) {
  return getKnownBeerKegSizeOz(item);
}

function getDefaultKegSizeOz(item) {
  if (isLiquorOunceTap(toNumber(item?.tapNumber))) return STANDARD_LIQUOR_KEG_OZ;
  if (clean(item?.type).toLowerCase() === "cocktail") return STANDARD_COCKTAIL_KEG_OZ;
  return getKegSizeOverrideOz(item) || STANDARD_BEER_KEG_OZ;
}

export function getCocktailRecipeYieldOz(item) {
  if (!isCocktailTap(item)) return 0;
  return resolveCocktailRecipeYieldOz(item);
}

export function getKegFullOunces(liveRow, item = null) {
  const recipeYieldOz = getCocktailRecipeYieldOz(item);
  if (recipeYieldOz) return recipeYieldOz;
  const knownBeerKegOz = getKegSizeOverrideOz(liveRow) || getKegSizeOverrideOz(item);
  if (knownBeerKegOz) return knownBeerKegOz;
  if (!liveRow) return getDefaultKegSizeOz(item);
  const rawKegSize = toNumber(liveRow.rawKegSize);
  if (rawKegSize) {
    const decimalPlaces = Math.max(0, Math.round(toNumber(liveRow.rawKegSizeDp)));
    return decimalPlaces ? rawKegSize / (10 ** decimalPlaces) : rawKegSize;
  }
  return getDefaultKegSizeOz(item);
}

function getKegCurrentFraction(liveRow, item = null) {
  if (!liveRow) return 0;
  const rawPercent = toNumber(liveRow.rawPercent);
  if (rawPercent > 0) return rawPercent / 10000;

  const percent = toNumber(liveRow.fillLevelPercent);
  return percent > 0 ? percent / 100 : 0;
}

function round(value, places = 2) {
  const multiplier = 10 ** places;
  return Math.round(toNumber(value) * multiplier) / multiplier;
}

function getSettings(state = {}) {
  const settings = {
    maxOrderPerTap: state.settings?.maxOrderPerTap ?? DEFAULT_SETTINGS.maxOrderPerTap,
  };

  const envMap = {
    PAR_AGENT_MAX_ORDER_PER_TAP: "maxOrderPerTap",
  };
  Object.entries(envMap).forEach(([envKey, settingKey]) => {
    if (process.env[envKey] == null || process.env[envKey] === "") return;
    settings[settingKey] = process.env[envKey];
  });

  Object.keys(settings).forEach((key) => {
    const value = toNumber(settings[key]);
    if (value || String(settings[key]).trim() === "0") settings[key] = value;
  });

  settings.maxOrderPerTap = Math.max(1, Math.round(settings.maxOrderPerTap || DEFAULT_SETTINGS.maxOrderPerTap));
  return settings;
}

export async function readParAgentState() {
  const shared = await readSharedKegParAgentState();
  return { ...shared.data, revision: shared.revision, initialized: shared.initialized, initializedAt: shared.initializedAt, updatedAt: shared.updatedAt, updatedByRole: shared.updatedByRole };
}

export async function readParAgentStateMetadata() {
  return readSharedKegParAgentMetadata();
}

export async function writeParAgentState(nextState, { expectedRevision, initialize = false, role = "owner", inventoryPlan = null } = {}) {
  const payload = {
    expectedRevision: expectedRevision ?? nextState.revision,
    data: {
      onHandOverrides: nextState.onHandOverrides || {},
      parOverrides: nextState.parOverrides || {},
      onDeckOverrides: nextState.onDeckOverrides || {},
      settings: getSettings(nextState),
      recommendations: nextState.recommendations || null,
    },
  };
  const shared = initialize
    ? await initializeSharedKegParAgentState(payload, role)
    : await replaceSharedKegParAgentState(payload, role, inventoryPlan);
  return { ...shared.data, revision: shared.revision, initialized: shared.initialized, initializedAt: shared.initializedAt, updatedAt: shared.updatedAt, updatedByRole: shared.updatedByRole };
}

export async function syncParAgentState(patch = {}, { expectedRevision, role = "owner", initialize = false } = {}) {
  const current = await readParAgentState();
  return writeParAgentState({
    ...current,
    onHandOverrides: patch.onHandOverrides || current.onHandOverrides || {},
    parOverrides: patch.parOverrides || current.parOverrides || {},
    onDeckOverrides: patch.onDeckOverrides || current.onDeckOverrides || {},
    settings: {
      ...(current.settings || {}),
      ...(patch.settings || {}),
    },
  }, { expectedRevision: expectedRevision ?? current.revision, role, initialize });
}

export async function publishWeeklyPlanSnapshot({
  expectedRevision,
  inventoryItems = [],
  orderPolicy = null,
  recommendationPricing = [],
  kegPlanSnapshot = null,
  role = "owner",
} = {}) {
  const current = await readParAgentState();
  const frozenKegPlan = sanitizeKegPlanSnapshot(kegPlanSnapshot);
  if (!current.initialized || !frozenKegPlan?.generatedAt) {
    const error = new Error("Save the Monday snapshot with keg levels and on-hand counts before publishing the plan.");
    error.code = "WEEKLY_PLAN_NOT_GENERATED";
    error.status = 409;
    throw error;
  }
  if (!isRecommendationForOperatingWeek(frozenKegPlan.generatedAt, new Date())) {
    const error = new Error("The saved Monday keg snapshot belongs to an earlier operating week.");
    error.code = "WEEKLY_PLAN_WRONG_WEEK";
    error.status = 409;
    throw error;
  }

  const pricingByKey = new Map(
    (Array.isArray(recommendationPricing) ? recommendationPricing : [])
      .map((item) => [clean(item?.key), item])
      .filter(([key]) => key),
  );
  const recommendations = netRollingLiquorTapRecommendations(frozenKegPlan.items.map((item) => {
    const pricing = pricingByKey.get(clean(item.key));
    if (!pricing) return item;
    return {
      ...item,
      vendor: clean(pricing.vendor).slice(0, 80),
      vendorSku: clean(pricing.vendorSku).slice(0, 120),
      vendorProductName: clean(pricing.vendorProductName).slice(0, 240),
      unitCost: Math.max(0, toNumber(pricing.unitCost)),
    };
  }), inventoryItems);
  // A browser can have the keg cost cached without its newer BEES mapping.
  // Resolve missing codes once, before freezing both the tap and grouped order.
  const missingCodes = recommendations.filter(item => item.isKegTap && !item.isLiquorTap && item.actionType === "order"
    && item.orderQty > 0 && item.vendor === "Heidelberg" && !item.vendorSku);
  if (missingCodes.length) {
    const dashboard = await readSharedDashboardState().catch(() => {
      // Keep the affected supplier blocked without preventing the rest of the plan from saving.
      console.warn("Could not check saved BEES keg codes while publishing the weekly plan.");
      return null;
    });
    if (dashboard?.initialized) {
      for (const item of missingCodes) {
        item.vendorSku = getConfirmedBeesKegSku(item.orderProductName || item.name,
          dashboard.data.pricing.kegPriceOverrides, item.vendorProductName);
      }
    }
  }
  if (current.recommendations?.generatedAt === frozenKegPlan.generatedAt) {
    recommendations.push(...(current.recommendations.items || []).filter(item => item.prepAdditionId));
  }
  const weeklyPlanSnapshot = createWeeklyPlanSnapshot({
    generatedAt: frozenKegPlan.generatedAt,
    inventoryItems: Array.isArray(inventoryItems) ? inventoryItems.slice(0, 1_000) : [],
    orderPolicy: normalizeVendorOrderPolicy(orderPolicy),
    recommendations,
  });
  const nextRevision = Number(current.revision) + 1;
  return writeParAgentState({
    ...current,
    recommendations: {
      ...(current.recommendations || {}),
      generatedAt: frozenKegPlan.generatedAt,
      summary: frozenKegPlan.summary,
      items: recommendations,
      prepChecklist: {},
      weeklyPlanSnapshot,
      publishedStateRevision: nextRevision,
      weeklyPlanRecalledAt: "",
    },
  }, {
    expectedRevision: expectedRevision ?? current.revision,
    role,
  });
}

export async function recallWeeklyPlanSnapshot({
  expectedRevision,
  role = "owner",
} = {}) {
  const current = await readParAgentState();
  const snapshot = getCurrentWeeklyPlanSnapshot(current.recommendations, new Date());
  if (!current.initialized || !snapshot) {
    const error = new Error("There is no current locked Weekly Plan to recall.");
    error.code = "WEEKLY_PLAN_NOT_LOCKED";
    error.status = 409;
    throw error;
  }

  return writeParAgentState({
    ...current,
    recommendations: {
      ...(current.recommendations || {}),
      prepChecklist: {},
      weeklyOrderTracking: {},
      weeklyPlanSnapshot: null,
      publishedStateRevision: 0,
      weeklyPlanRecalledAt: new Date().toISOString(),
    },
  }, {
    expectedRevision: expectedRevision ?? current.revision,
    role,
  });
}

export function validateTapConfigCoverage(verifiedSlots, kegWallItems) {
  const slots = verifiedSlots instanceof Map ? [...verifiedSlots.values()] : [...(verifiedSlots || [])];
  const expectedTapNumbers = [...new Set(
    (kegWallItems || []).map((tap) => toNumber(tap?.tapNumber)).filter(Boolean),
  )].sort((a, b) => a - b);
  const liveTapNumbers = [...new Set(
    slots.map((slot) => toNumber(slot?.tapNumber)).filter(Boolean),
  )].sort((a, b) => a - b);
  const expectedSet = new Set(expectedTapNumbers);
  const liveSet = new Set(liveTapNumbers);
  const missingTapNumbers = expectedTapNumbers.filter((tapNumber) => !liveSet.has(tapNumber));
  const unexpectedTapNumbers = liveTapNumbers.filter((tapNumber) => !expectedSet.has(tapNumber));
  const unidentifiedSlotCount = slots.filter((slot) => !toNumber(slot?.tapNumber)).length;

  if (
    !expectedTapNumbers.length
    || missingTapNumbers.length
    || unexpectedTapNumbers.length
    || unidentifiedSlotCount
    || slots.length !== expectedTapNumbers.length
  ) {
    throw new PmbKegSafetyError(
      "Live PMB tap configuration is incomplete or does not match the configured keg wall. Existing recommendations were kept.",
      {
        code: "PMB_TAP_CONFIG_PARTIAL",
        status: 503,
        details: {
          expectedTapCount: expectedTapNumbers.length,
          liveTapCount: slots.length,
          missingTapNumbers,
          unexpectedTapNumbers,
          unidentifiedSlotCount,
        },
      },
    );
  }

  return slots;
}

export async function fetchPmbSnapshot({
  config: providedConfig = null,
  getConfigImpl = getConfig,
  getAuthtokenImpl = getAuthtoken,
  getKegWallItemsImpl = getKegWallItems,
  getTapConfigRowsImpl = getTapConfigRows,
  postJsonImpl = postJson,
} = {}) {
  const config = providedConfig || getConfigImpl();
  const readReport = await createPmbReportReader(config, getAuthtokenImpl, postJsonImpl);
  const kegWallItems = await getKegWallItemsImpl();
  const tapLookup = buildTapLookup(kegWallItems);

  const products = await readReport("/api/productlist", { id: String(config.clientId) });
  if (products.status !== 200 || !Array.isArray(products.json?.productlist)) {
    throw new PmbKegSafetyError(`PMB productlist failed (${products.status})`, {
      code: "PMB_PRODUCT_LIST_UNAVAILABLE",
      status: 503,
    });
  }

  const productByPlu = new Map();
  products.json.productlist.forEach((product) => {
    const plu = toNumber(product?.plu);
    if (!plu) return;
    productByPlu.set(plu, {
      plu,
      name: clean(product.name),
    });
  });

  let tapConfigRows;
  try {
    tapConfigRows = await getTapConfigRowsImpl(config);
  } catch (error) {
    if (error instanceof PmbKegSafetyError) throw error;
    throw new PmbKegSafetyError(
      `Live PMB tap configuration could not be verified: ${error?.message || "tap configuration unavailable"}. Existing recommendations were kept.`,
      {
        code: "PMB_TAP_CONFIG_UNAVAILABLE",
        status: 503,
      },
    );
  }
  const verifiedSlots = buildVerifiedKegSlotMap(tapConfigRows);
  validateTapConfigCoverage(verifiedSlots, kegWallItems);
  const currentTaps = buildCurrentTaps([...verifiedSlots.values()], productByPlu, tapLookup);

  const levelBySlot = new Map();
  for (const slot of currentTaps) {
    const response = await readReport("/api/getkeglevels", { device_id: slot.deviceId, line_num: slot.lineNum });
    const levelJson = requireSuccessfulKegLevelResponse(response, slot, {
      requireKegSize: false,
    });
    const rawPercent = Number(levelJson.fill_level_perc);
    const rawKegSize = Number(levelJson.fill_level_keg_size);
    const rawKegSizeDp = Number(levelJson.fill_level_keg_size_dp);
    levelBySlot.set(`${slot.deviceId}:${slot.lineNum}`, {
      fillLevelPercent: Math.round((rawPercent / 100) * 10) / 10,
      rawPercent,
      rawKegSize: Number.isFinite(rawKegSize) && rawKegSize > 0 ? rawKegSize : null,
      rawKegSizeDp: Number.isFinite(rawKegSizeDp) && rawKegSizeDp >= 0 ? rawKegSizeDp : null,
    });
  }

  const levelsByTap = new Map();
  currentTaps.forEach((tap) => {
    const level = levelBySlot.get(`${tap.deviceId}:${tap.lineNum}`) || {};
    levelsByTap.set(tap.slotKey, {
      ...level,
      slotKey: tap.slotKey,
      plu: tap.plu,
      name: tap.name,
      tapNumber: tap.tapNumber,
      deviceId: tap.deviceId,
      lineNum: tap.lineNum,
    });
  });

  return {
    currentTaps,
    kegWallItems,
    tapLookup,
    weeklyVolumeByPlu: new Map(),
    levelsByTap,
    weeks: [],
  };
}

function getOnDeckProduct(state, key) {
  const saved = state.onDeckOverrides?.[key];
  if (!saved) return null;
  if (typeof saved === "string") return { name: clean(saved) };
  const name = clean(saved.name || saved.productName);
  return name
    ? {
      comingSoonId: clean(saved.comingSoonId),
      name,
      kind: clean(saved.kind),
      plu: toNumber(saved.plu),
      ...(Number(saved.bottleOz) > 0 ? { bottleOz: Number(saved.bottleOz) } : {}),
      onHand: toNumber(saved.onHand),
      onHandUnit: clean(saved.onHandUnit),
    }
    : null;
}

function getSharedWeeklyUsageValues(item, displayUnit, now) {
  if (!item || clean(item.displayUnit).toLowerCase() !== displayUnit) return null;
  return getSixWeekUsage(item, now);
}

function buildLeanKegPlan({ kind, wall, currentStock, peakUsage, maxOrder }) {
  if (!peakUsage.sampleWeeks) {
    throw new Error("No recorded usage in the last eight weeks; existing recommendations were kept.");
  }
  const { reserveKegs, reserveReason, busyWeek } = peakUsage;
  const need = buildOperationalRecommendation({
    kind,
    wall,
    averageUsage: peakUsage.demandKegs,
    reserve: reserveKegs,
    maxOrder,
    position: buildInventoryPosition({ connected: currentStock }),
  });
  return {
    need,
    reserveKegs,
    reserveReason,
    ...(busyWeek ? { busyWeek } : {}),
    peakWeeklyKegs: peakUsage.peak,
    preThursdayForecastKegs: 0,
    projectedThursdayStockKegs: currentStock,
    preThursdayUsageSharePct: 0,
    preThursdayUsageWeeks: 0,
    preThursdayUsageSource: "current-stock",
    variabilityCushionPct: reserveKegs * 100,
    variabilityHistoryWeeks: peakUsage.sampleWeeks,
    variabilitySource: "eight-week-peak",
    preDeliveryRisk: false,
  };
}

export function buildRawRecommendation(tap, level, weeklyEntries, state, settings, sharedWeeklyUsageItem = null, { now = new Date(), archivedItems = [] } = {}) {
  const isKeg = isKegTap(tap);
  const isLiquor = isLiquorOunceTap(toNumber(tap?.tapNumber));
  const backupKegs = toNumber(state.onHandOverrides?.[tap.key]);
  const onDeckProduct = getOnDeckProduct(state, tap.key);
  const onDeckOnHandKegs = onDeckProduct
    && clean(onDeckProduct.kind).toLowerCase() !== "liquor"
    && clean(onDeckProduct.onHandUnit).toLowerCase() !== "oz"
    ? toNumber(onDeckProduct.onHand)
    : 0;
  const placeholder = isPricingPlaceholder(tap.name);
  const fullOunces = getKegFullOunces(placeholder ? null : level, placeholder ? sharedWeeklyUsageItem || tap : tap);
  const liveFraction = !placeholder && (isKeg || isLiquor) ? round(getKegCurrentFraction(level, tap), 3) : 0;
  const recentWeeklyKegs = isKeg
    ? weeklyEntries.map((entry) => round(fullOunces ? entry.volumeOz / fullOunces : 0, 3))
    : [];
  const beerOrderProductName = isKeg && !isCocktailTap(tap)
    ? getTapOrderProductName(tap, sharedWeeklyUsageItem, onDeckProduct) : "";
  const sharedKegUsage = isKeg ? getEightWeekPeakUsage(sharedWeeklyUsageItem || { history: weeklyEntries }, now, fullOunces, {
    kind: isCocktailTap(tap) ? "cocktail" : "beer",
    tapNumber: tap.tapNumber,
    wall: tap.wall,
    productName: beerOrderProductName,
  }) : null;
  const weeklyKegs = sharedKegUsage ? sharedKegUsage.values.map((value) => round(value, 3)) : recentWeeklyKegs;
  const avgWeeklyKegs = sharedKegUsage
    ? round(sharedKegUsage.average, 3)
    : weeklyKegs.length
      ? round(weeklyKegs.reduce((total, value) => total + value, 0) / weeklyKegs.length, 3)
      : 0;
  const currentStockKegs = round(buildInventoryPosition({
    connected: liveFraction,
    onHand: backupKegs,
    onDeck: onDeckOnHandKegs,
  }).available, 3);

  if (isLiquor) {
    const product = placeholder
      ? getPlaceholderLiquorProduct(tap, sharedWeeklyUsageItem, onDeckProduct, archivedItems, now)
      : tap;
    if (!product) {
      return {
        key: tap.key, tapNumber: tap.tapNumber, wall: tap.wall, type: tap.type,
        name: tap.name, templateBrand: tap.templateBrand, plu: tap.plu,
        isKegTap: false, isLiquorTap: true, liveFraction: 0, currentStockOunces: 0,
        orderProductName: "", actionType: "none", rawOrderQty: 0, orderQty: 0,
        suggestedBottleOrderQty: 0, refillBottleQty: 0, onDeckProduct,
        reason: "Select a liquor in On Deck before calculating a refill for this Coming Soon tap.",
      };
    }
    const sharedOunceUsage = getSharedWeeklyUsageValues(placeholder ? product : sharedWeeklyUsageItem, "oz", now);
    const weeklyOunces = sharedOunceUsage
      ? sharedOunceUsage.values.map((value) => round(value, 2))
      : placeholder ? [] : weeklyEntries.map((entry) => round(entry.volumeOz, 2));
    const avgWeeklyOunces = sharedOunceUsage
      ? round(sharedOunceUsage.average, 2)
      : weeklyOunces.length
        ? round(weeklyOunces.reduce((total, value) => total + value, 0) / weeklyOunces.length, 2)
        : 0;
    const bottleOz = getLiquorBottleOunces(product);
    const currentStockOunces = round(fullOunces * liveFraction, 2);
    const liquorNeed = buildOperationalRecommendation({
      kind: "liquor",
      wall: tap.wall,
      averageUsage: avgWeeklyOunces,
      reserve: LIQUOR_RESERVE_OZ,
      bottleSize: bottleOz,
      position: buildInventoryPosition({ connected: currentStockOunces }),
    });
    const targetStockOunces = round(liquorNeed.targetStock, 2);
    const gapOunces = round(liquorNeed.gap, 2);
    const suggestedBottleOrderQty = liquorNeed.orderQuantity;
    const refillBottleQty = suggestedBottleOrderQty;
    const weeksOfStock = avgWeeklyOunces > 0 ? round(currentStockOunces / avgWeeklyOunces, 2) : 99;
    const reason = suggestedBottleOrderQty
      ? `Current keg ${currentStockOunces} oz is below ${targetStockOunces} oz: ${avgWeeklyOunces} oz/week plus 100 oz. Order ${suggestedBottleOrderQty} bottles (${round(suggestedBottleOrderQty * bottleOz, 2)} oz) for this physical liquor tap.`
      : `Current keg ${currentStockOunces} oz covers ${avgWeeklyOunces} oz/week plus 100 oz.`;

    return {
      key: tap.key,
      tapNumber: tap.tapNumber,
      wall: tap.wall,
      name: product.name,
      templateBrand: tap.templateBrand,
      type: tap.type,
      plu: product.plu,
      isKegTap: false,
      isLiquorTap: true,
      liveFraction,
      backupKegs,
      currentStockKegs: 0,
      avgWeeklyKegs: 0,
      currentStockOunces,
      avgWeeklyOunces,
      targetStockOunces,
      gapOunces,
      suggestedPar: "",
      suggestedBottleOrderQty,
      refillBottleQty: suggestedBottleOrderQty,
      bottleOz: round(bottleOz, 4),
      minimumRefillOunces: LIQUOR_RESERVE_OZ,
      suggestedRefillQty: 0,
      deferredQty: 0,
      rawOrderQty: suggestedBottleOrderQty,
      orderQty: suggestedBottleOrderQty,
      orderProductName: product.name,
      actionType: suggestedBottleOrderQty ? "order" : "none",
      deferredReview: false,
      deferredReason: "",
      onDeckProduct: placeholder ? onDeckProduct : null,
      priority: round(avgWeeklyOunces + Math.max(0, gapOunces), 2),
      weeksOfStock,
      weeklyKegs: [],
      weeklyOunces,
      usageSampleWeeks: sharedOunceUsage?.sampleWeeks ?? weeklyOunces.length,
      usageExpectedWeeks: 6,
      reason,
    };
  }

  if (!isKeg) {
    return {
      key: tap.key,
      tapNumber: tap.tapNumber,
      wall: tap.wall,
      name: tap.name,
      templateBrand: tap.templateBrand,
      type: tap.type,
      plu: tap.plu,
      isKegTap: false,
      liveFraction,
      backupKegs,
      currentStockKegs,
      avgWeeklyKegs: 0,
      suggestedPar: "",
      rawOrderQty: 0,
      orderQty: 0,
      orderProductName: "",
      actionType: "none",
      onDeckProduct,
      reason: "Straight-liquor tap; handled by bottle inventory.",
      weeklyKegs: [],
    };
  }

  const comingSoonCocktailName = clean(onDeckProduct?.name || tap.templateBrand || tap.brand);
  const isComingSoonCocktail = isPricingPlaceholder(tap.name)
    && comingSoonCocktailName
    && !isPricingPlaceholder(comingSoonCocktailName)
    && (isCocktailTap(tap) || ["recipe", "cocktail"].includes(clean(onDeckProduct?.kind).toLowerCase()));
  if (isComingSoonCocktail) {
    const preparedKegs = onDeckProduct ? onDeckOnHandKegs : backupKegs;
    const targetStockKegs = 1;
    const gapKegs = round(Math.max(0, targetStockKegs - preparedKegs), 3);
    const rawMakeQty = Math.ceil(gapKegs);
    const reason = rawMakeQty
      ? `${tap.name} is intended for ${comingSoonCocktailName} with ${preparedKegs} prepared kegs. Make ${rawMakeQty} for this tap.`
      : `${tap.name} is intended for ${comingSoonCocktailName} with ${preparedKegs} prepared kegs, so no additional batch is needed.`;

    return {
      key: tap.key,
      tapNumber: tap.tapNumber,
      wall: tap.wall,
      name: tap.name,
      templateBrand: tap.templateBrand,
      type: tap.type,
      plu: tap.plu,
      isKegTap: true,
      liveFraction,
      backupKegs,
      currentStockKegs: preparedKegs,
      avgWeeklyKegs: 0,
      peakWeeklyKegs: 0,
      preThursdayForecastKegs: 0,
      projectedThursdayStockKegs: preparedKegs,
      preThursdayUsageSharePct: 0,
      preThursdayUsageWeeks: 0,
      preThursdayUsageSource: "on-deck-prep",
      variabilityCushionPct: 0,
      variabilityHistoryWeeks: 0,
      variabilitySource: "on-deck-prep",
      preDeliveryRisk: false,
      targetStockKegs,
      suggestedPar: targetStockKegs,
      gapKegs,
      rawOrderQty: rawMakeQty,
      orderQty: rawMakeQty,
      orderProductName: comingSoonCocktailName,
      actionType: "make",
      onDeckProduct,
      priority: round(100 + (gapKegs * 60), 2),
      weeksOfStock: rawMakeQty ? 0 : 99,
      weeklyKegs: [],
      usageSampleWeeks: 0,
      usageExpectedWeeks: 0,
      reason,
    };
  }

  if (isCocktailTap(tap)) {
    const { need: cocktailNeed, ...cocktailForecast } = buildLeanKegPlan({
      kind: "cocktail",
      wall: tap.wall,
      averageUsage: avgWeeklyKegs,
      currentStock: currentStockKegs,
      peakUsage: sharedKegUsage,
    });
    const targetStockKegs = round(cocktailNeed.targetStock, 2);
    const gapKegs = round(cocktailNeed.gap, 3);
    const rawMakeQty = cocktailNeed.orderQuantity;
    const weeksOfStock = avgWeeklyKegs > 0 ? round(currentStockKegs / avgWeeklyKegs, 2) : 99;
    const reasonParts = [];

    if (rawMakeQty) {
      reasonParts.push(`Current stock ${currentStockKegs} kegs is below the ${targetStockKegs}-keg target: highest week ${cocktailForecast.peakWeeklyKegs} kegs in the last 8 weeks plus 0.25 keg (25% of a full keg).`);
    } else {
      reasonParts.push(`Current stock ${currentStockKegs} kegs covers the ${targetStockKegs}-keg target: highest week in the last 8 weeks plus 0.25 keg (25% of a full keg).`);
    }
    if (rawMakeQty && onDeckProduct?.name) {
      reasonParts.push(`Make ${onDeckProduct.name} from On Deck instead of ${tap.name}.`);
    }

    return {
      key: tap.key,
      tapNumber: tap.tapNumber,
      wall: tap.wall,
      name: tap.name,
      templateBrand: tap.templateBrand,
      type: tap.type,
      plu: tap.plu,
      isKegTap: true,
      liveFraction,
      backupKegs,
      currentStockKegs,
      ...cocktailForecast,
      avgWeeklyKegs,
      targetStockKegs,
      suggestedPar: targetStockKegs,
      gapKegs,
      rawOrderQty: rawMakeQty,
      orderQty: rawMakeQty,
      orderProductName: rawMakeQty && onDeckProduct?.name ? onDeckProduct.name : tap.name,
      actionType: "make",
      onDeckProduct,
      priority: round((avgWeeklyKegs * 100) + Math.max(0, gapKegs) * 60, 2),
      weeksOfStock,
      weeklyKegs,
      usageSampleWeeks: sharedKegUsage?.sampleWeeks ?? weeklyKegs.length,
      usageExpectedWeeks: 8,
      reason: reasonParts.join(" "),
    };
  }

  if (!beerOrderProductName) {
    return {
      key: tap.key, tapNumber: tap.tapNumber, wall: tap.wall,
      name: tap.name, templateBrand: tap.templateBrand, type: tap.type, plu: tap.plu,
      isKegTap: true, liveFraction, backupKegs, currentStockKegs, avgWeeklyKegs,
      rawOrderQty: 0, orderQty: 0, orderProductName: "", actionType: "none",
      onDeckProduct, weeklyKegs,
      reason: "Select the next beer in On Deck before calculating a purchase for this Coming Soon tap.",
    };
  }

  const maxOrderPerTap = Math.max(1, Math.round(toNumber(settings?.maxOrderPerTap) || DEFAULT_SETTINGS.maxOrderPerTap));
  const { need: beerNeed, ...beerForecast } = buildLeanKegPlan({
    kind: "beer",
    wall: tap.wall,
    currentStock: currentStockKegs,
    peakUsage: sharedKegUsage,
    maxOrder: maxOrderPerTap,
  });
  const targetStockKegs = round(beerNeed.targetStock, 2);
  const gapKegs = round(beerNeed.gap, 3);
  const calculatedOrderQty = beerNeed.uncappedOrderQuantity;
  const rawOrderQty = beerNeed.orderQuantity;
  const orderCapApplied = beerNeed.orderCapApplied;
  const weeksOfStock = avgWeeklyKegs > 0 ? round(currentStockKegs / avgWeeklyKegs, 2) : 99;
  const priority = round(
    (avgWeeklyKegs * 100)
    + Math.max(0, 4 - Math.min(weeksOfStock, 4)) * 30
    + Math.max(0, gapKegs) * 20,
    2,
  );
  const reasonParts = [];

  if (beerForecast.busyWeek) {
    const { extraKegs, nextWeekKegs } = beerForecast.busyWeek;
    reasonParts.push(`Dec 14 busy week. Target ${targetStockKegs} kegs includes the eight-week high, ${round(extraKegs)} extra for busy days, ${round(nextWeekKegs)} for next week through Thursday and ${beerForecast.reserveReason}. Current stock is ${currentStockKegs} kegs.`);
  } else if (rawOrderQty) {
    reasonParts.push(`Current stock ${currentStockKegs} kegs is below the ${targetStockKegs}-keg target: highest week ${beerForecast.peakWeeklyKegs} kegs in the last 8 weeks plus ${beerForecast.reserveReason}.`);
  } else {
    reasonParts.push(`Current stock ${currentStockKegs} kegs covers the ${targetStockKegs}-keg target: highest week in the last 8 weeks plus ${beerForecast.reserveReason}.`);
  }
  if (rawOrderQty && onDeckProduct?.name) {
    reasonParts.push(`Order ${onDeckProduct.name} from On Deck instead of ${tap.name}.`);
  }
  if (calculatedOrderQty > maxOrderPerTap) {
    reasonParts.push(`Review this larger order: ${calculatedOrderQty} kegs exceeds the ${maxOrderPerTap}-keg review threshold. The full rounded quantity is retained to cover the shortage and variability cushion.`);
  }

  return {
    key: tap.key,
    tapNumber: tap.tapNumber,
    wall: tap.wall,
    name: tap.name,
    templateBrand: tap.templateBrand,
    type: tap.type,
    plu: tap.plu,
    isKegTap: true,
    liveFraction,
    backupKegs,
    currentStockKegs,
    ...beerForecast,
    avgWeeklyKegs,
    targetStockKegs,
    suggestedPar: targetStockKegs,
    gapKegs,
    calculatedOrderQty,
    orderCap: maxOrderPerTap,
    orderCapApplied,
    rawOrderQty,
    orderQty: rawOrderQty,
    orderProductName: beerOrderProductName,
    actionType: "order",
    onDeckProduct,
    priority,
    weeksOfStock,
    weeklyKegs,
    usageSampleWeeks: sharedKegUsage?.sampleWeeks ?? weeklyKegs.length,
    usageExpectedWeeks: 8,
    reason: reasonParts.join(" "),
  };
}

export function getOnHandCoverage(currentTaps, onHandOverrides = {}) {
  const requiredTaps = (currentTaps || []).filter((tap) => isKegTap(tap));
  const missingTaps = requiredTaps.filter((tap) => {
    if (!Object.hasOwn(onHandOverrides || {}, tap.key)) return false;
    const rawValue = onHandOverrides[tap.key];
    if (rawValue == null || clean(rawValue) === "") return false;
    const numericValue = Number(String(rawValue).replace(/,/g, ""));
    return !Number.isFinite(numericValue) || numericValue < 0;
  });

  return {
    requiredCount: requiredTaps.length,
    coveredCount: requiredTaps.length - missingTaps.length,
    missingTaps: missingTaps.map((tap) => ({
      key: tap.key,
      tapNumber: toNumber(tap.tapNumber),
      name: clean(tap.name),
      wall: clean(tap.wall),
    })),
  };
}

export function applyTapReplacementMetadata(currentTaps, replacements = {}) {
  return applyTapReplacementSafety(currentTaps, replacements);
}

export function getUnsafeTapReplacementHistory(currentTaps, replacements = {}, approvedChangeovers = []) {
  try {
    applyTapReplacementSafety(currentTaps, replacements, approvedChangeovers);
    return [];
  } catch (error) {
    if (error?.code !== "TAP_REPLACEMENT_HISTORY_UNSAFE") throw error;
    return [{ tapNumber: error.details?.tapNumber, name: "", reason: error.details?.reason || error.message }];
  }
}

export async function runParAgentUpdate({ dryRun = false, patch = null, expectedRevision, role = "owner" } = {}) {
  const synced = patch ? await syncParAgentState(patch, { expectedRevision, role }) : await readParAgentState();
  const settings = getSettings(synced);
  const [snapshot, sharedWeeklyUsage, sharedDashboard, approvedChangeovers] = await Promise.all([
    fetchPmbSnapshot(),
    readSharedWeeklyUsageState(),
    readSharedDashboardState(),
    getApprovedWeeklyUsageChangeovers(),
  ]);
  if (!sharedWeeklyUsage.initialized) {
    throw new Error("Shared Weekly Usage must be initialized before the par agent can run.");
  }
  if (!sharedDashboard.initialized) {
    throw new Error("Shared dashboard setup must be initialized before the par agent can verify tap replacements.");
  }
  const tapReplacements = sharedDashboard.data?.products?.tapReplacementOverrides || {};
  const unsafeReplacementHistory = getUnsafeTapReplacementHistory(
    snapshot.currentTaps,
    tapReplacements,
    approvedChangeovers,
  );
  if (unsafeReplacementHistory.length) {
    const taps = unsafeReplacementHistory.map((item) => item.tapNumber).join(", ");
    throw new Error(`Tap replacement history cannot be separated safely for tap${unsafeReplacementHistory.length === 1 ? "" : "s"} ${taps}. Assign a unique PMB PLU or add an approved changeover boundary before running the par agent.`);
  }
  snapshot.currentTaps = applyTapReplacementSafety(
    snapshot.currentTaps,
    tapReplacements,
    approvedChangeovers,
  );
  const weeklyUsageByTap = new Map(
    (sharedWeeklyUsage.data?.activeItems || []).map((item) => [toNumber(item.tapNumber), item]),
  );
  const usageRequiredTaps = snapshot.currentTaps.filter(isWeeklyUsageRequiredItem);
  const missingUsageTaps = usageRequiredTaps
    .map((tap) => toNumber(tap.tapNumber))
    .filter((tapNumber) => tapNumber && !weeklyUsageByTap.has(tapNumber));
  if (missingUsageTaps.length) {
    throw new Error(`Shared Weekly Usage is missing tap${missingUsageTaps.length === 1 ? "" : "s"} ${missingUsageTaps.join(", ")}. Refresh Weekly Usage before running the par agent.`);
  }
  const staleUsageTaps = getMissingLatestCompletedUsageTaps(
    usageRequiredTaps.map((tap) => weeklyUsageByTap.get(toNumber(tap.tapNumber))),
  );
  if (staleUsageTaps.length) {
    throw new Error(`Shared Weekly Usage is missing the latest completed Monday-Sunday week for tap${staleUsageTaps.length === 1 ? "" : "s"} ${staleUsageTaps.join(", ")}. Refresh Weekly Usage before running the par agent.`);
  }
  const state = patch ? await readParAgentState() : synced;
  const onHandEntryCount = Object.keys(state.onHandOverrides || {}).length;
  const onHandCoverage = getOnHandCoverage(snapshot.currentTaps, state.onHandOverrides || {});
  const inventoryStateMissing = onHandCoverage.missingTaps.length > 0;

  const rawRecommendations = snapshot.currentTaps.map((tap) => {
    const level = snapshot.levelsByTap.get(tap.slotKey) || null;
    if (!level) {
      throw new PmbKegSafetyError(
        `PMB did not return a verified level for tap ${tap.tapNumber}. Existing recommendations were kept.`,
        {
          code: "PMB_KEG_LEVEL_READ_FAILED",
          status: 503,
          details: {
            tapNumber: tap.tapNumber,
            deviceId: tap.deviceId,
            lineNum: tap.lineNum,
          },
        },
      );
    }
    const weeklyEntries = snapshot.weeklyVolumeByPlu.get(toNumber(tap.plu)) || [];
    return buildRawRecommendation(
      tap,
      level,
      weeklyEntries,
      state,
      settings,
      getSavedTapOrderProduct(tap, sharedWeeklyUsage.data?.activeItems, sharedWeeklyUsage.data?.archivedItems),
      { archivedItems: sharedWeeklyUsage.data?.archivedItems },
    );
  });

  const items = (inventoryStateMissing
    ? rawRecommendations.map((item) => item.isKegTap ? ({
      ...item,
      orderQty: 0,
      inventoryStateMissing: true,
      reason: `${item.reason} Backup/on-hand counts have not synced to the server yet, so ordering is held for review.`,
    }) : item)
    : rawRecommendations
  ).sort((a, b) => a.tapNumber - b.tapNumber || a.name.localeCompare(b.name));
  const orderTotal = items.reduce((total, item) => total + toNumber(item.orderQty), 0);
  const activeOrderItems = items.filter((item) => toNumber(item.orderQty) > 0);
  const activeCocktailMakeItems = activeOrderItems.filter((item) => item.actionType === "make");
  const activeKegOrderItems = activeOrderItems.filter((item) => item.isKegTap && item.actionType === "order");
  const activeLiquorOrderItems = activeOrderItems.filter((item) => item.isLiquorTap);
  const nextParOverrides = { ...(state.parOverrides || {}) };
  items.forEach((item) => {
    if (item.isKegTap && item.suggestedPar !== "") {
      nextParOverrides[item.key] = String(item.suggestedPar);
    }
  });

  const recommendations = {
    generatedAt: new Date().toISOString(),
    dryRun: Boolean(dryRun),
    sourceStateRevision: Number(state.revision),
    publishedStateRevision: dryRun ? Number(state.revision) : Number(state.revision) + 1,
    weeks: snapshot.weeks,
    settings,
    summary: {
      tapCount: items.length,
      kegTapCount: items.filter((item) => item.isKegTap).length,
      orderItemCount: activeOrderItems.length,
      orderTotal,
      kegOrderCount: activeKegOrderItems.length,
      kegOrderTotal: activeKegOrderItems.reduce((total, item) => total + toNumber(item.orderQty), 0),
      liquorOrderCount: activeLiquorOrderItems.length,
      liquorOrderTotal: activeLiquorOrderItems.reduce((total, item) => total + toNumber(item.orderQty), 0),
      deferredLiquorRefillCount: 0,
      deferredLiquorRefillTotal: 0,
      cocktailMakeCount: activeCocktailMakeItems.length,
      cocktailMakeTotal: activeCocktailMakeItems.reduce((total, item) => total + toNumber(item.orderQty), 0),
      onHandEntryCount,
      requiredOnHandEntryCount: onHandCoverage.requiredCount,
      coveredOnHandEntryCount: onHandCoverage.coveredCount,
      missingOnHandCount: onHandCoverage.missingTaps.length,
      missingOnHandTaps: onHandCoverage.missingTaps,
      inventoryStateMissing,
    },
    items,
  };

  const nextState = {
    ...state,
    settings,
    parOverrides: dryRun || inventoryStateMissing ? state.parOverrides || {} : nextParOverrides,
    recommendations,
  };

  return dryRun ? nextState : writeParAgentState(nextState, { expectedRevision: state.revision, role });
}
