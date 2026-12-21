import { createRecipeGuide, renderRecipeGuide, initializeRecipeGuides } from "./recipe-guide.mjs";
import { DEFAULT_KEG_PRICE_OVERRIDES, KEG_PRICING_KEY_ALIASES, KEG_VENDOR_MAPPINGS, KEG_VENDOR_PRODUCT_CATALOG, getKegOrderDefaults } from "./keg-order-defaults.mjs";
import { completeRecipeIngredientInventory, includeMissingRecipeInventory } from "./recipe-ingredient-inventory.mjs";
import { isInHousePrepIngredient, refreshWeeklyIngredientPrep } from "./in-house-ingredient-prep.mjs";
import { mountDashboardSessionRecovery } from "./dashboard-session.mjs";
import { getTapPricingCoverage } from "./tap-pricing-coverage.mjs";
import { buildPriorWeekWorkAlert } from "./prep-carry-forward.mjs";
import { createWeeklyOrderController } from "./weekly-order-controller.mjs";
import { WEEKLY_ORDER_STEPS } from "./weekly-order-view.mjs";
import { formatOperatingWeekLabel } from "./weekly-action-plan.mjs";
import { buildWeeklyOrderInventoryRows, buildWeeklyOrderCoolerRows, weeklyOrderRowsChanged } from "./weekly-order-data.mjs";
import { createWeeklyUsageJournal } from "./weekly-usage-journal.mjs";
import { getWeeklyUsageDisplayItems } from "./weekly-usage-display.mjs";
import { getPlaceholderLiquorProduct, getSavedTapOrderProduct, getTapOrderProductName } from "./tap-order-product.mjs";
import { mountProductDuplicator, pmbCatalogProductKind } from "./product-duplicate.mjs";
import { validateRecipeSetup } from "./recipe-setup.mjs";
import { completeCoolerWallCount, hasCompletedCoolerWallCount } from "./weekly-run-progress.mjs";
import { observePackagePrice, createSupplierMapping, supplierSetupIssues } from "./vendor-pricing-state.mjs";
import { getPmbWeeklyUsageRange } from "./pmb-weekly-usage-policy.mjs";
import { isUsableWeeklyUsageEntry, retainWeeklyUsageItems, retainWeeklyUsageOverrides, selectWeeklyUsageHistory, mergeWeeklyUsageCsvFallbackData } from "./weekly-usage-evidence.mjs";
import { MINIMUM_KEG_CUSHION, getEightWeekPeakUsage } from "./keg-demand-policy.mjs";
import { applyInventoryCountPolicy, getUncountedInventoryAmount, isWeeklyCountOnlyInventoryItem, isInventoryCountExcluded, isKitchenManagedInventoryItem } from "./inventory-count-policy.mjs";
import { getInventoryCountSections } from "./inventory-weekly-counts.mjs";
import { answerLocalInventoryQuestion } from "./local-inventory-questions.mjs";
import { answerLocalBeverageQuestion, BEVERAGE_QUESTION_EXAMPLES } from "./local-beverage-answers.mjs";
import { requestLocalAiAnswer } from "./local-ai-client.mjs";
import { getWeeklySnapshotCompletionSummary, renderSavedWeeklySnapshot } from "./weekly-snapshot-view.mjs";
import { getSixWeekUsage } from "./six-week-usage.mjs";
import { getCurrentTapUsage } from "./current-tap-usage.mjs";
import { reconcileWeeklyUsageData } from "./weekly-usage-reconciliation.mjs";
import { getTapHistoryContext, getTapNewBadge } from "./tap-first-pour.mjs";
import { mountTapPerformance } from "./tap-performance.mjs";
import "./operations-learning-ui.mjs";
import { classifyShotPriceReadback } from "./shot-price-readback.mjs";
import { waitForPmbTapReadiness } from "./pmb-repair-monitor.mjs";
import { inventorySnapshotInputsMatch, isRejectedInventorySnapshot } from "./inventory-snapshot-recovery.mjs";
import {
  buildInventoryPosition,
  buildOperationalRecommendation,
  buildStockGapRecommendation,
  classifyPmbLevelState,
  isOperationalProduct,
} from "./operations-truth-model.mjs";

import {
  getCanonicalTapDisplayName,
  isRetiredProduct,
  resolveCanonicalTap,
} from "./canonical-tap-resolution.mjs";
import {
  buildAssistedOrderView,
  copyAssistedOrderText,
} from "./assisted-order-direct-ui.mjs";
import { buildOrderRehearsalModel } from "./order-rehearsal.mjs";
import {
  buildBossDemoModel,
  normalizeBossDemoStep,
  renderBossDemo,
} from "./boss-demo.mjs";
import {
  convertLegacyCaseCountToUnits,
  getCurrentMondayInventorySnapshot,
  getInventoryItemId,
  getInventoryOnHandUnits,
  getInventoryUnitCost,
  getOrderCaseCount,
  getRoundedOrderUnits,
  normalizeInventoryBaseName,
  normalizePackSize,
} from "./inventory-calculations.mjs";
import {
  getRecipeBuilderPackageQuantity,
  getRecipeBuilderPackageSizeOz,
  getRecipeBuilderPackageUnitHint,
  repairKnownRecipeFormulaEdits,
  repairLegacyGallonRecipeIngredients,
} from "./recipe-builder-calculations.mjs";
import {
  getCocktailAwareKegFullOunces,
  getCocktailRecipeYieldOz,
} from "./cocktail-recipe-yields.mjs";
import {
  getKnownBeerKegKey,
  getKnownBeerKegSizeOz,
  isBeerTapPosition,
} from "./beer-keg-pricing.mjs";
import {
  buildKegOnDeckOptions,
  buildLinkedComingSoonItems,
  isKegOnDeckProductInstalled,
  normalizeKegOnDeckOverrides,
  resolveKegOnDeckOption,
} from "./keg-on-deck-options.mjs";
import {
  buildWeeklyActionPlan,
  canReuseWeeklyUsageHistory,
  evaluateWeeklyPlanReadiness,
  findWeeklyUsageIdentityMatch,
  getCocktailPrepDisplayName,
  getCurrentWeeklyPlanSnapshot,
  groupWeeklyPlanOrdersByVendor,
  hasCompleteWeeklyUsageRows,
  hasWeeklyUsagePhysicalIdentityConflict,
  isRecommendationForOperatingWeek,
  isRecommendationFromPastOperatingWeek,
  isWeeklyUsageRequiredItem,
  isWeeklyUsageNameFallbackEligible,
  isRecommendationSourceRevisionCurrent,
  normalizeLiquorTapProductName,
  refreshWeeklyPlanMetadata,
} from "./weekly-action-plan.mjs";
import {
  canSafelyRetryOperationalOutbox,
  createOperationalOutboxEntry,
  markOperationalOutboxFailure,
  mergeOperationalRecord,
  normalizeOperationalOutboxEntry,
  normalizeOperationalOutboxList,
  normalizeOperationalOutboxMap,
  rebaseOperationalOutboxAfterOwnCommit,
} from "./operational-outbox.mjs";
import {
  createClearedKegOnHandOverrides,
  getAdjacentKegOnHandIndex,
  getKegOnHandEditorValue,
  getKegOnHandOuncesEditorValue,
  normalizeKegOnHandDraft,
  normalizeKegOnHandOuncesDraft,
} from "./keg-on-hand-input.mjs";
import {
  buildActiveComingSoonBeerItems,
  buildAssignedOnDeckBeerItems,
  buildVerifiedCurrentBeerTapItems,
  filterCurrentTapPricingItems,
} from "./keg-pricing-scope.mjs";
import { REQUIRED_INGREDIENT_PRICE_DEFAULTS } from "./ingredient-price-defaults.mjs";
import { isPricingPlaceholder } from "./pricing-placeholders.mjs";
import {
  getPreparedIngredientCost,
  getPreparedIngredientCanonicalName,
  getPreparedIngredientFinishedUnitCost,
  getPreparedIngredientPurchase,
  getPreparedIngredientRecipeAmount,
  getPreparedIngredientYieldNote,
  isPreparedIngredientRecipeNote,
  normalizePreparedIngredientPriceOverrides,
} from "./prepared-ingredient-pricing.mjs";
import {
  enqueuePmbPublishItem,
  getPmbPublishQueueCounts,
  markPmbPublishFailed,
  markPmbPublished,
  normalizePmbPublishQueue,
  removePmbPublishItem,
} from "./pmb-publish-queue.mjs";
import { fetchPmbJsonWithRetry } from "./pmb-refresh.mjs";
import {
  searchDashboardData,
  parseDashboardDataQuery,
  searchDashboardItems,
  getConversationalItemQuery,
  describeDashboardDataSearch,
} from "./global-dashboard-search.mjs";
import {
  buildPricingAdvisor,
  getPmbPriceEditorDefault,
  getPmbPriceUpdateEligibility,
  isPricingAdvisorEligibleKind,
  validatePmbPriceChange,
} from "./pricing-advisor.mjs";
import {
  buildWeeklyUsagePerformance,
  getWeeklyUsageEntryPouredOz,
  getWeeklyUsagePerformanceCategory,
} from "./weekly-usage-performance.mjs";
import { buildWeeklyPlanTrends } from "./weekly-plan-trends.mjs";
import {
  buildDashboardOverview,
  DASHBOARD_OVERVIEW_TARGETS,
  sortDashboardOverviewAlerts,
} from "./dashboard-overview.mjs";
import { buildOhioComplianceWatchViewModel } from "./ohio-compliance-watch.mjs";
import { buildWeeklyUsageSellerRankings } from "./weekly-usage-seller-rankings.mjs";
import {
  buildLastWeekPourLeaders,
  buildLastWeekProjectedSalesMix,
} from "./dashboard-beverage-pulse.mjs";
import {
  buildShotPricingRows,
  validateShotPricePair,
} from "./shot-pricing-view.mjs";
import {
  getComingSoonKindLabel,
  consolidateComingSoonItems,
  mergeRequiredComingSoonItems,
  getActiveComingSoonItems,
} from "./coming-soon-items.mjs";
import {
  buildUnifiedVendorOrderModel,
  findVendorOrderLine,
  normalizeVendorOrderPolicy,
} from "./vendor-order-drafts.mjs";
import { buildProofPrepOrderContext } from "./proof-prep-replacements.mjs";
import { buildRollingCocktailIngredientOrders, netRollingLiquorTapRecommendations, getRollingCocktailReserves } from "./rolling-cocktail-ingredients.mjs";
import {
  getLiquorCabinetOrderQuantity,
  getLiquorCabinetWeeklyBottleNeeds,
  netLiquorTapRecommendations,
} from "./liquor-cabinet-netting.mjs";
import { getLastKnownPmbTapAssignment, selectPmbCurrentTapSnapshot } from "./pmb-current-tap-snapshot.mjs";
import { applyMappedInventoryPackageRule } from "./inventory-product-rules.mjs";
import {
  getProductPriceAliases,
  normalizeProductPriceKey,
  productPriceKeysMatch,
} from "./product-price-matching.mjs";
import { getKegLevelInputPayload, haveKegLevelInputsChanged, reconcileKegLevelInputs } from "./keg-level-state.mjs";
import { buildKegInputEdits, overlayKegInputEdits } from "./keg-input-edits.mjs";
import {
  buildSpeechInventoryCatalog,
  buildSpeechInventoryChanges,
  parseInventoryTranscript,
} from "./speech-inventory.mjs";
import { buildInventoryRealityCheck } from "./inventory-reality-check.mjs";
import { buildThirtySecondBriefing } from "./thirty-second-briefing.mjs";
import { buildWhatIfPlan } from "./what-if-planning.mjs";
import { createDashboardRenderCoordinator } from "./dashboard-render-coordinator.mjs";
import { calculateWeeklyIngredientPrepNeed } from "./weekly-plan-prep-needs.mjs";

import {
  capitalize,
  clean,
  cssEscape,
  escapeHtml,
  formatCalendarDate,
  formatContainerSizeLabel,
  formatInventoryQuantity,
  formatInventorySnapshotLabel,
  formatNumber,
  formatUpdatedAt,
  getInventorySnapshotDate,
  isRoughlyEqual,
  money,
  normalizeTitle,
  slugify,
  sum,
  toNumber,
} from "./dashboard-formatters.mjs";
import { formatPrepCompletionSummary, renderFinishWeekDeliveries, renderFinishWeekPanel } from "./finish-week-view.mjs";
import {
  buildMondayRunModel as buildMondayRunModelView,
  renderMondayRun as renderMondayRunView,
  renderMondayRunCompact as renderMondayRunCompactView,
} from "./monday-run-view.mjs";
import {
  buildFinishWeekProgress,
  normalizeDashboardStaffPrepPlan,
  normalizeWeeklyOrderTracking,
} from "./weekly-handoff-state.mjs";
import {
  renderWeeklyIngredientPrep,
  renderWeeklyIngredientOrderReview,
  renderWeeklyPlanCocktailRows as renderWeeklyPlanCocktailRowsView,
  renderWeeklyPlanGroup as renderWeeklyPlanGroupView,
  renderWeeklyPlanInventoryRows as renderWeeklyPlanInventoryRowsView,
  renderWeeklyPlanLiquorRefillRows as renderWeeklyPlanLiquorRefillRowsView,
  renderWeeklyPlanLiquorTapRows as renderWeeklyPlanLiquorTapRowsView,
  renderWeeklyPlanTapRows as renderWeeklyPlanTapRowsView,
} from "./weekly-plan-view.mjs";
import { bindWeeklyPlanController } from "./weekly-plan-controller.mjs";
import { bindVendorOrderController } from "./vendor-order-controller.mjs";
import { createSupplierOrderFlow, renderSupplierOrderFlow } from "./weekly-order-supplier-flow.mjs";
import {
  canBuildVendorCart,
  getVendorCartLabel,
  sendVendorCartRequest,
} from "./vendor-cart-bridge.mjs";
import { buildWeeklyPlanPresentationModel } from "./weekly-plan-presentation-model.mjs";

const dashboardRenderCoordinator = createDashboardRenderCoordinator();

const CSV_PATH = "./data/cocktail-recipes.csv";
const NEW_COCKTAILS_CSV_PATH = "./data/new-cocktails.csv";
const INVENTORY_CSV_PATH = "./data/inventory-2026-06-01.csv";
const INVENTORY_BASELINE_DATE = "2026-06-01T12:00:00";
const KEG_LEVELS_CSV_PATH = "./data/keg-levels-template.csv";
const WEEKLY_USAGE_CSV_PATH = "./data/weekly-usage-history.csv";
const WEEKLY_USAGE_EXTRA_CSV_PATH = "./data/weekly-usage-history-extra.csv";
const WEEKLY_USAGE_CHANGEOVERS_CSV_PATH = "./data/weekly-usage-changeovers.csv";
const STORAGE_KEY = "cocktail-dashboard-ingredient-prices";
const CHARGE_STORAGE_KEY = "cocktail-dashboard-charge-prices";
const CUSTOM_RECIPE_STORAGE_KEY = "cocktail-dashboard-custom-recipes";
const INACTIVE_RECIPE_STORAGE_KEY = "cocktail-dashboard-inactive-recipes";
const EDITED_RECIPE_STORAGE_KEY = "cocktail-dashboard-edited-recipes";
const INVENTORY_ON_HAND_STORAGE_KEY = "cocktail-dashboard-inventory-on-hand";
const INVENTORY_PAR_STORAGE_KEY = "cocktail-dashboard-inventory-par";
const INVENTORY_HISTORY_STORAGE_KEY = "cocktail-dashboard-inventory-history";
const CUSTOM_INVENTORY_STORAGE_KEY = "cocktail-dashboard-custom-inventory";
const INVENTORY_ORDER_STORAGE_KEY = "cocktail-dashboard-inventory-order";
const INVENTORY_UNIT_MODEL_STORAGE_KEY = "cocktail-dashboard-inventory-unit-model";
const INVENTORY_UNIT_MODEL_VERSION = "2";
const PRICE_OVERRIDE_MODEL_STORAGE_KEY = "cocktail-dashboard-price-override-model";
const PRICE_OVERRIDE_MODEL_VERSION = "4";
const KEG_ON_HAND_STORAGE_KEY = "cocktail-dashboard-keg-on-hand";
const KEG_PAR_STORAGE_KEY = "cocktail-dashboard-keg-par";
const KEG_ON_DECK_STORAGE_KEY = "cocktail-dashboard-keg-on-deck";
const KEG_PRICE_STORAGE_KEY = "cocktail-dashboard-keg-prices";
const CUSTOM_BEER_KEG_STORAGE_KEY = "cocktail-dashboard-custom-beer-kegs";
const CUSTOM_LIQUOR_TAP_STORAGE_KEY = "cocktail-dashboard-custom-liquor-taps";
const PMB_PUBLISH_QUEUE_STORAGE_KEY = "cocktail-dashboard-pmb-publish-queue";
const COMING_SOON_STORAGE_KEY = "cocktail-dashboard-coming-soon";
const TAP_REPLACEMENT_STORAGE_KEY = "cocktail-dashboard-tap-replacements";
const PMB_CURRENT_TAP_SNAPSHOT_STORAGE_KEY = "cocktail-dashboard-pmb-current-tap-snapshot";
const DASHBOARD_STATE_OUTBOX_STORAGE_KEY = "cocktail-dashboard-shared-state-outbox";
const EMPLOYEE_SHARED_RECIPE_CACHE_STORAGE_KEY = "cocktail-dashboard-employee-shared-recipes";
const OWNER_LOGIN_SYNC_LOCK_STORAGE_KEY = "cocktail-dashboard-owner-login-sync-lock";
const OWNER_LOGIN_SYNC_LOCK_MAX_AGE_MS = 2 * 60 * 1000;
const ORDER_REHEARSAL_AVAILABLE = false;
// Allow the store's eight-second request deadline plus the trip to the dashboard.
const DASHBOARD_STATE_REQUEST_TIMEOUT_MS = 15_000;
const OPERATIONAL_SHARED_REQUEST_TIMEOUT_MS = 8000;
// Inventory and usage requests transfer full histories. A write can also spend
// time in several storage calls before the browser receives its acknowledgement.
const SHARED_HISTORY_REQUEST_TIMEOUT_MS = 60_000;
const PAR_AGENT_RUN_REQUEST_TIMEOUT_MS = 90_000;
const WEEKLY_USAGE_CURRENT_STORAGE_KEY = "cocktail-dashboard-weekly-usage-current";
const WEEKLY_USAGE_HISTORY_STORAGE_KEY = "cocktail-dashboard-weekly-usage-history";
const WEEKLY_USAGE_ARCHIVE_STORAGE_KEY = "cocktail-dashboard-weekly-usage-archive";
const WEEKLY_USAGE_LAST_SYNC_STORAGE_KEY = "cocktail-dashboard-weekly-usage-last-sync";
const WEEKLY_USAGE_OUTBOX_STORAGE_KEY = "cocktail-dashboard-weekly-usage-outbox";
const INVENTORY_FIELD_OUTBOX_STORAGE_KEY = "cocktail-dashboard-inventory-field-outbox";
const INVENTORY_ACTION_OUTBOX_STORAGE_KEY = "cocktail-dashboard-inventory-action-outbox";
const KEG_LEVELS_OUTBOX_STORAGE_KEY = "cocktail-dashboard-keg-levels-outbox";
const OWNER_PROFILE_MARKER_STORAGE_KEY = "cocktail-dashboard-owner-profile-marker";
const WEEKLY_USAGE_SYNC_LOOKBACK_WEEKS = 52;
const PMB_WEEKLY_USAGE_REQUEST_BATCH_SIZE = 12;
const SHARED_DASHBOARD_FIELD_PATHS = Object.freeze([
  "pricing.ingredientPriceOverrides",
  "pricing.kegPriceOverrides",
  "pricing.chargeOverrides",
  "recipes.customRecipes",
  "recipes.inactiveRecipeIds",
  "recipes.editedRecipes",
  "products.customBeerKegs",
  "products.customLiquorTaps",
  "products.pmbPublishQueue",
  "products.comingSoonItems",
  "products.tapReplacementOverrides",
  "monitoring.ohioComplianceAcknowledgement",
  "monitoring.comingSoonFollowUps",
    "monitoring.prepCarryForwards",
]);
const SHARED_DASHBOARD_IMPORT_PHRASE = "IMPORT FROM SERVICE COMPUTER";
const INVENTORY_SHARED_IMPORT_PHRASE = "IMPORT INVENTORY FROM SERVICE COMPUTER";
const WEEKLY_USAGE_SHARED_IMPORT_PHRASE = "IMPORT WEEKLY USAGE FROM SERVICE COMPUTER";
const KEG_LEVELS_SHARED_IMPORT_PHRASE = "IMPORT KEG LEVELS FROM SERVICE COMPUTER";
const STANDARD_BEER_KEG_OZ = 15.5 * 128;
const STANDARD_COCKTAIL_KEG_OZ = 12 * 128;
const DEFAULT_BEER_TARGET_MARGIN = 82;
const DEFAULT_PRICE_OVERRIDES = {
  "1800-reposado": {
    bottleOz: "59.1745",
    bottlePrice: "44.18",
    updatedAt: "Default OHLQ pricing",
  },
  "absolut-raspberri": {
    bottleOz: "33.814",
    bottlePrice: "25.38",
    updatedAt: "Default OHLQ pricing",
  },
  "absolut-vanilia": {
    bottleOz: "33.814",
    bottlePrice: "25.38",
    updatedAt: "Default OHLQ pricing",
  },
  "bacardi-superior": {
    bottleOz: "59.1745",
    bottlePrice: "26.32",
    updatedAt: "Default OHLQ pricing",
  },
  "blue-dot-juice": {
    bottleOz: "1",
    bottlePrice: "1",
    updatedAt: "Default pricing",
  },
  "cold-brew-coffee": {
    bottleOz: "32",
    bottlePrice: "25.835",
    updatedAt: "Default pricing",
  },
  "cranberry-juice": {
    bottleOz: "2304",
    bottlePrice: "85",
    updatedAt: "Default pricing",
  },
  "crown-royal-peach": {
    bottleOz: "59.1745",
    bottlePrice: "49.82",
    updatedAt: "Default OHLQ pricing",
  },
  // OHLQ 2722D is the 1.75 L shot-wall bottle, including before shared pricing loads.
  "don-julio-blanco": {
    bottleOz: "59.1745",
    bottlePrice: "94",
    updatedAt: "Default OHLQ pricing",
  },
  "grey-goose": {
    bottleOz: "59.1745",
    bottlePrice: "42.3",
    updatedAt: "Default OHLQ pricing",
  },
  hennessy: {
    bottleOz: "59.1745",
    bottlePrice: "75.2",
    updatedAt: "Default OHLQ pricing",
  },
  jameson: {
    bottleOz: "59.1745",
    bottlePrice: "51.7",
    updatedAt: "Default OHLQ pricing",
  },
  ...REQUIRED_INGREDIENT_PRICE_DEFAULTS,
  "jose-cuervo-gold": {
    bottleOz: "59.1745",
    bottlePrice: "32.9",
    updatedAt: "Default OHLQ pricing",
  },
  lemonade: {
    bottleOz: "2304",
    bottlePrice: "52",
    updatedAt: "Default pricing",
  },
  "patron-silver": {
    bottleOz: "59.1745",
    bottlePrice: "98.7",
    updatedAt: "Default OHLQ pricing",
  },
  "pink-whitney": {
    bottleOz: "59.1745",
    bottlePrice: "20.68",
    updatedAt: "Default OHLQ pricing",
  },
  "simple-syrup": {
    bottleOz: "128",
    bottlePrice: "3.84",
    updatedAt: "Default pricing",
  },
  screwball: {
    bottleOz: "25.3605",
    bottlePrice: "21.62",
    updatedAt: "Default OHLQ pricing",
  },
  "sour-mix": {
    bottleOz: "128",
    bottlePrice: "10.24",
    updatedAt: "Default pricing",
  },
  "strawberry-lemonade": {
    bottleOz: "2304",
    bottlePrice: "85",
    updatedAt: "Default pricing",
  },
  "sweet-tea": {
    bottleOz: "2304",
    bottlePrice: "85",
    updatedAt: "Default pricing",
  },
  "tito-s": {
    bottleOz: "59.17",
    bottlePrice: "34.78",
    updatedAt: "OHLQ pricing 2026-07-25",
  },
  vanilla: {
    bottleOz: "25",
    bottlePrice: "13.12",
    updatedAt: "Default pricing",
  },
};
const BONBRIGHT_KEG_ALIASES = {
  "miller-lite": ["Lite 1/2 BBL", "Lite", "Miller Light"],
  "blue-moon": ["BM BL MOON", "BM BL MOON 1/2 BBL"],
  "pabst-blue-ribbon": ["PABST 1/2 BBL", "PABST", "PBR"],
  modelo: ["MODELO ESP 1/2 BBL", "Modelo ESP", "Modelo Especial"],
  "coors-light": ["COORS LT 1/2 BBL", "Coors LT"],
  guinness: ["GUINNESS 1/2 BBL", "Guinness Draught"],
  "dortmunder-gold-lager": ["GL DORTMUNDER 1/2 BBL", "GL Dortmunder", "Dortmunder Gold"],
  "garage-beer": ["GARAGE BEER 1/2", "Garage Beer"],
  "garage-beer-lime": ["GARAGE LIME 1/2", "Garage Lime"],
  "astra-red-cream-soda": ["ASTRA RED CREAM SELTZ 1/2 BBL", "Astra Red Cream Seltz"],
  "voodoo-ranger-ipa": ["NB VD RGR IPA", "NB VD RGR IPA 1/2 BBL", "Voodoo Ranger IPA"],
  "voodoo-ranger-juicy-haze": ["Voodoo Ranger Juicy Haze", "VD RGR JUICY HAZE", "Juicy Haze"],
  "two-hearted-ipa": ["Two Hearted IPA", "Bell's Two Hearted IPA"],
};


function normalizeKegVendorCatalogKey(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+[123]$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getKegVendorCatalogProduct(...values) {
  for (const value of values) {
    const normalizedKey = normalizeKegVendorCatalogKey(value);
    const product = KEG_VENDOR_PRODUCT_CATALOG[KEG_PRICING_KEY_ALIASES[normalizedKey] || normalizedKey];
    if (product) return product;
  }
  return null;
}
const KEG_PROVI_DISTRIBUTOR_HINTS = {
  Heidelberg: ["Heidelberg", "Heidelberg Distributing", "Heidelberg Distributing Company"],
  Bonbright: ["Bonbright", "Bonbright Distributors", "Bonbright Distributing"],
};
const KEG_PROVI_PRODUCT_MAPPINGS = {
  "triple-jam-cider": {
    productName: "Blake's Hard Cider Triple Jam",
    preferredSku: "41189",
    searchAliases: ["Triple Jam Cider", "Blake's Triple Jam"],
  },
  "truly-wild-berry": {
    productName: "TRULY Hard Seltzer Wild Berry",
    preferredSku: "42517",
    searchAliases: ["Truly Wild Berry", "Truly Hard Seltzer Wild Berry"],
  },
};
const INVENTORY_CABINET_ORDER = [
  "Bulleit Bourbon",
  "Crown Royal",
  "Svedka Blue Raspberry Vodka",
  "Jose Cuervo Silver",
  "Tito's",
  "Ketel One Cucumber Vodka",
  "Absolut Citron",
  "Crown Apple",
  "Captain Morgan",
  "Bombay Sapphire",
  "Jack Daniel's",
  "Jameson",
  "Screwball",
  "Pink Whitney",
  "Patron Silver",
  "Blue Rasp Powder",
  "Bitters",
  "Lemon Juice",
  "Raspberry Schnapps",
  "Pomegranate Schnapps",
  "Strawberry Schnapps",
  "Triple Sec",
  "Peach Schnapps",
  "Blueberry Schnapps",
  "Lime Juice",
  "Watermelon Schnapps",
  "Apple Schnapps",
  "Creme de Cacao",
  "Kahlua",
  "Cold Brew Concentrate",
  "Sour Mix",
];
const DEFAULT_BATCH_LABEL = "12 gallon keg";
const INVENTORY_PROVI_MAPPINGS = {
  "non-alcoholic-beer": {
    vendor: "Heidelberg",
    syncVendor: "Provi",
    productName: "Athletic Brewing Upside Dawn Non-Alcoholic Golden",
    preferredSku: "13452",
    bottleOz: 12,
    packSize: 24,
    unitPrice: 31.99 / 24,
    casePrice: 31.99,
    priceCheckedAt: "2026-09-07",
    distributorIds: [898],
    distributorHints: KEG_PROVI_DISTRIBUTOR_HINTS.Heidelberg,
    searchAliases: [
      "Athletic Brewing Upside Dawn Non-Alcoholic Golden",
      "Upside Dawn 24 pack",
      "Athletic Upside Dawn",
      "Athletic Brewing Upside Dawn Golden Ale",
    ],
  },
};
const PROOF_MAPPINGS = {
  "apple-schnapps": { vendor: "Proof", syncVendor: "Provi", productName: "Llord's Apple Schnapps 30 1L", bottleOz: 33.81, preferredSku: "615006", packSize: 12, casePrice: 44.47, unitPrice: 3.71, priceCheckedAt: "2026-08-14" },
  bitters: { vendor: "Proof", syncVendor: "Provi", productName: "Angostura Bitters Aromatic 16oz", bottleOz: 16, preferredSku: "38000", packSize: 12, casePrice: 287.9, unitPrice: 23.99, priceCheckedAt: "2026-08-14" },
  "blueberry-schnapps": { vendor: "Proof", syncVendor: "Provi", productName: "DeKuyper Blueberry Schnapps 30 1L", bottleOz: 33.81, preferredSku: "301977", packSize: 12, casePrice: 144.4, unitPrice: 12.03, priceCheckedAt: "2026-08-14", searchAliases: ["Blueberry Schnapps", "DeKuyper Blueberry Schnapps"] },
  "creme-de-cacao": { vendor: "Proof", syncVendor: "Provi", productName: "Llord's Creme De Cacao 30 1L", bottleOz: 33.81, preferredSku: "614536", packSize: 12, casePrice: 44.47, unitPrice: 3.71, priceCheckedAt: "2026-08-14", searchAliases: ["Llord's Creme De Cacao White", "Creme De Cacao White"] },
  "lemon-juice": { vendor: "Proof", syncVendor: "Provi", productName: "Finest Call Single Pressed Lemon Juice 1L", bottleOz: 33.81, preferredSku: "472535", packSize: 12, casePrice: 75.2, unitPrice: 6.27, priceCheckedAt: "2026-08-14" },
  "lime-juice": { vendor: "Proof", syncVendor: "Provi", productName: "Finest Call Lime Juice 1L", bottleOz: 33.81, preferredSku: "437071", packSize: 12, casePrice: 62.3, unitPrice: 5.19, priceCheckedAt: "2026-08-14" },
  "korbel-brut": { vendor: "Proof", syncVendor: "Provi", productName: "Korbel Brut Sparkling Wine America 250 Years California 750mL", bottleOz: 25.3605, preferredSku: "697774", packSize: 12, casePrice: 119.95, unitPrice: 10, priceCheckedAt: "2026-08-14", specialEdition: true, searchAliases: ["Korbel Brut", "Korbel California Champagne"] },
  mint: { vendor: "Proof", syncVendor: "Provi", productName: "Master of Mixes Mint Syrup Cocktail Essentials 375mL", bottleOz: 12.68, preferredSku: "437102", packSize: 12, casePackaged: false, orderUnit: "units", unitPrice: 3.67, priceCheckedAt: "2026-08-14", searchAliases: ["Master of Mixes Mint Syrup", "Mint Syrup"] },
  "peach-schnapps": { vendor: "Proof", syncVendor: "Provi", productName: "DeKuyper Peach Schnapps Peachtree 30 1L", bottleOz: 33.81, preferredSku: "25213", packSize: 12, casePrice: 144.4, unitPrice: 12.03, priceCheckedAt: "2026-08-14", searchAliases: ["Peachtree", "DeKuyper Peachtree Schnapps"] },
  "pomegranate-schnapps": { vendor: "Proof", syncVendor: "Provi", productName: "DeKuyper Pomegranate Schnapps Pomegranate Pleasure 30 1L", bottleOz: 33.81, preferredSku: "186701", packSize: 12, casePrice: 144.4, unitPrice: 12.03, priceCheckedAt: "2026-08-14", searchAliases: ["Pomegranate Schnapps", "DeKuyper Pomegranate Schnapps"] },
  "raspberry-schnapps": { vendor: "Proof", syncVendor: "Provi", productName: "DeKuyper Raspberry Schnapps Razzmatazz 33 1L", bottleOz: 33.81, preferredSku: "293371", packSize: 12, casePrice: 144.4, unitPrice: 12.03, priceCheckedAt: "2026-08-14", searchAliases: ["DeKuyper Razzmatazz Schnapps", "Razzmatazz"] },
  "strawberry-schnapps": { vendor: "Proof", syncVendor: "Provi", productName: "DeKuyper Sour Strawberry Schnapps Pucker 30 1L", bottleOz: 33.81, preferredSku: "220898", packSize: 12, casePrice: 144.4, unitPrice: 12.03, priceCheckedAt: "2026-08-14", searchAliases: ["Strawberry Pucker", "DeKuyper Pucker Strawberry Schnapps"] },
  "triple-sec": { vendor: "Proof", syncVendor: "Provi", productName: "DeKuyper Triple Sec 30 1L", bottleOz: 33.81, preferredSku: "33497", packSize: 12, casePrice: 57.5, unitPrice: 4.79, priceCheckedAt: "2026-08-14" },
  "watermelon-schnapps": { vendor: "Proof", syncVendor: "Provi", productName: "DeKuyper Sour Watermelon Schnapps Pucker 30 1L", bottleOz: 33.81, preferredSku: "49357", packSize: 12, casePrice: 144.4, unitPrice: 12.03, priceCheckedAt: "2026-08-14", searchAliases: ["Watermelon Pucker", "DeKuyper Pucker Watermelon Schnapps"] },
};
const OHLQ_MAPPINGS = {
  "1800-reposado": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "1800 Reposado Tequila 1.75L", bottleOz: 59.1745, preferredSku: "2411D", unitPrice: 42.3, priceCheckedAt: "2026-08-15" },
  "absolut-raspberri": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Absolut Raspberri Vodka 750mL", bottleOz: 25.3605, preferredSku: "0068B", unitPrice: 16.92, priceCheckedAt: "2026-08-15" },
  "absolut-vanilia": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Absolut Vanilia Vodka 1L", bottleOz: 33.814, preferredSku: "0069L", unitPrice: 25.38, priceCheckedAt: "2026-08-15" },
  "absolut-citron": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Absolut Citron Vodka 1.75L", bottleOz: 59.17, preferredSku: "0028D", unitPrice: 32.9, priceCheckedAt: "2026-08-15" },
  "bacardi-superior": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Bacardi Superior Traveler Rum 1.75L", bottleOz: 59.1745, preferredSku: "0439D", unitPrice: 26.32, priceCheckedAt: "2026-08-15" },
  "bombay-sapphire": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Bombay Sapphire Gin 1.75L", bottleOz: 59.17, preferredSku: "1327D", unitPrice: 44.18, priceCheckedAt: "2026-08-15" },
  "buffalo-trace": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Buffalo Trace Bourbon 1L", bottleOz: 33.814, preferredSku: "1499L", packSize: 12, minimumOrderUnits: 12, casePrice: 417.36, unitPrice: 34.78, wholesaleOnly: true, priceCheckedAt: "2026-08-15", searchAliases: ["Buffalo Trace", "Buffalo Trace Kentucky Straight Bourbon"] },
  "bulleit-bourbon": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Bulleit Bourbon 1.75L", bottleOz: 59.17, preferredSku: "1497D", unitPrice: 51.7, priceCheckedAt: "2026-08-15" },
  "captain-morgan": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Captain Morgan Original Spiced Rum 1.75L", bottleOz: 59.1745, preferredSku: "1755D", unitPrice: 26.32, priceCheckedAt: "2026-08-15", searchAliases: ["Captain Morgan", "Captain Morgan Original Spiced Rum"] },
  "crown-apple": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Crown Royal Regal Apple 1.75L", bottleOz: 59.17, preferredSku: "2383D", unitPrice: 53.58, priceCheckedAt: "2026-08-15" },
  "crown-royal-peach": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Crown Royal Peach Whisky 1.75L", bottleOz: 59.1745, preferredSku: "2375D", unitPrice: 53.58, priceCheckedAt: "2026-08-15" },
  "crown-royal": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Crown Royal Canadian Whisky 1.75L", bottleOz: 59.17, preferredSku: "8894D", unitPrice: 53.58, priceCheckedAt: "2026-08-15" },
  "don-julio-blanco": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Don Julio Blanco Tequila 1.75L", bottleOz: 59.1745, preferredSku: "2722D", unitPrice: 98.7, priceCheckedAt: "2026-08-15" },
  "grey-goose": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Grey Goose Vodka 1.75L", bottleOz: 59.1745, preferredSku: "3907D", unitPrice: 47, priceCheckedAt: "2026-08-15" },
  hennessy: { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Hennessy VS Cognac 1.75L", bottleOz: 59.1745, preferredSku: "0461D", unitPrice: 75.2, priceCheckedAt: "2026-08-15" },
  "jack-daniel-s": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Jack Daniel's Old No. 7 1.75L", bottleOz: 59.17, preferredSku: "0066D", unitPrice: 47, priceCheckedAt: "2026-08-15" },
  "jack-daniel-s-fire": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Jack Daniel's Tennessee Fire 1.75L", bottleOz: 59.17, preferredSku: "4982D", unitPrice: 47, priceCheckedAt: "2026-08-15" },
  "fireball-cinnamon-whisky": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Fireball Cinnamon Whisky 1.75L", bottleOz: 59.17, preferredSku: "3024D", unitPrice: 25.38, priceCheckedAt: "2026-08-15" },
  jameson: { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Jameson Irish Whiskey 1.75L", bottleOz: 59.1745, preferredSku: "0281D", unitPrice: 51.7, priceCheckedAt: "2026-08-15" },
  "jim-beam": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Jim Beam Bourbon Whiskey 1.75L", bottleOz: 59.1745, preferredSku: "4116D", unitPrice: 32.9, priceCheckedAt: "2026-08-15", searchAliases: ["Jim Beam", "Jim Beam Bourbon", "Jim Beam Bourbon Whiskey Traveler"] },
  "jose-cuervo-gold": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Jose Cuervo Especial Gold 1.75L", bottleOz: 59.1745, preferredSku: "2410D", unitPrice: 34.78, priceCheckedAt: "2026-08-15" },
  "jose-cuervo-silver": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Jose Cuervo Especial Silver 1.75L", bottleOz: 59.17, preferredSku: "5247D", unitPrice: 34.78, priceCheckedAt: "2026-08-15" },
  kahlua: {
    vendor: "OHLQ",
    syncVendor: "OHLQ",
    productName: "Kahlúa 1L",
    bottleOz: 33.814,
    preferredSku: "0893L",
    unitPrice: 27.26,
    priceCheckedAt: "2026-08-15",
    searchAliases: ["Kahlua", "Kahlúa"],
  },
  "makers-mark": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Maker's Mark Bourbon 1.75L", bottleOz: 59.1745, preferredSku: "6060D", unitPrice: 47, priceCheckedAt: "2026-08-15", searchAliases: ["Makers Mark", "Maker's Mark", "Maker's Mark Bourbon"] },
  "ketel-one-cucumber-vodka": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Ketel One Botanical Cucumber & Mint 1L", bottleOz: 33.81, preferredSku: "5376L", unitPrice: 28.2, priceCheckedAt: "2026-08-15" },
  "patron-silver": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Patron Silver Tequila 1.75L", bottleOz: 59.1745, preferredSku: "7984D", unitPrice: 98.7, priceCheckedAt: "2026-08-15" },
  "pink-whitney": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "New Amsterdam Pink Whitney Vodka 1.75L", bottleOz: 59.1745, preferredSku: "6765D", unitPrice: 20.68, priceCheckedAt: "2026-08-15" },
  screwball: { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Skrewball Peanut Butter Whiskey 750mL", bottleOz: 25.3605, preferredSku: "8780B", unitPrice: 18.8, priceCheckedAt: "2026-08-15" },
  "svedka-blue-raspberry-vodka": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Svedka Blue Raspberry Vodka 750mL", bottleOz: 25.36, preferredSku: "8867B", unitPrice: 8.46, priceCheckedAt: "2026-08-15" },
  "tito-s": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Tito's Handmade Vodka 1.75L", bottleOz: 59.17, preferredSku: "9232D", unitPrice: 34.78, priceCheckedAt: "2026-08-15" },
  "woodford-reserve": { vendor: "OHLQ", syncVendor: "OHLQ", productName: "Woodford Reserve Bourbon 1.75L", bottleOz: 59.1745, preferredSku: "9674D", unitPrice: 66.74, priceCheckedAt: "2026-08-15" },
};
const INGREDIENT_ABV_PERCENT = {
  "1800-reposado": 40,
  "absolut-citron": 40,
  "absolut-raspberri": 40,
  "absolut-vanilia": 40,
  "apple-pucker": 15,
  "apple-schnapps": 15,
  "bacardi-superior": 40,
  bitters: 44.7,
  "blueberry-schnapps": 15,
  "bombay-sapphire": 47,
  "bulleit-bourbon": 45,
  "captain-morgan": 35,
  "creme-de-cacao": 15,
  "crown-apple": 35,
  "crown-royal-peach": 35,
  "crown-royal": 40,
  "don-julio-blanco": 40,
  "grey-goose": 40,
  hennessy: 40,
  "jack-daniel-s": 40,
  "jack-daniel-s-fire": 35,
  "fireball-cinnamon-whisky": 33,
  jameson: 40,
  "jim-beam": 40,
  "jose-cuervo-gold": 40,
  "jose-cuervo-silver": 40,
  kahlua: 20,
  "ketel-one-cucumber-vodka": 30,
  "patron-silver": 40,
  "peach-schnapps": 15,
  "pink-whitney": 30,
  "pomegranate-schnapps": 15,
  "raspberry-schnapps": 16.5,
  screwball: 35,
  "strawberry-schnapps": 15,
  "svedka-blue-raspberry-vodka": 35,
  "tito-s": 40,
  "triple-sec": 15,
  "watermelon-schnapps": 15,
};
const MENU_ORDER = [
  ["GIN & JUICE (BOMBAY)", "Ginny from the Block (Gin)"],
  ["CAPTAIN QUENCHER (CAPTAIN MORGAN)", "Captain Quencher (Rum)"],
  ["BLUEBERRY MARGARITA (JOSE CUERVO)", "Strawberry/Watermelon/Peach/Blueberry Marg (Tequilla)"],
  ["HOUSE MARGARITA (JOSE CUERVO)", "House Margarita (Tequilla)"],
  ["PEACH MARGARITA (JOSE CUERVO)", "Strawberry/Watermelon/Peach/Blueberry Marg (Tequilla)"],
  ["RASPBERRY MARGARITA (JOSE CUERVO)", "Strawberry/Watermelon/Peach/Blueberry Marg (Tequilla)"],
  ["STRAWBERRY MARGARITA (JOSE CUERVO)", "Strawberry/Watermelon/Peach/Blueberry Marg (Tequilla)"],
  ["WATERMELON MARGARITA (JOSE CUERVO)", "Strawberry/Watermelon/Peach/Blueberry Marg (Tequilla)"],
  ["STRAWBERRY SENORITA (JOSE CUERVO)", "Strawberry Senorita (Tequilla)"],
  ["APPLETINI (TITO'S)", "Apple-tini(Vodka)"],
  ["BLUE DOT (SVEDKA)", "Blue Dot (Vodka)"],
  ["BOOZY CUCUMBER LEMONADE (KETEL ONE)", "Boozy Cucumber Lemonade (Vodka)"],
  ["ESPRESSO MARTINI (TITO'S)", "Espresso Martini"],
  ["LEMON DROP MARTINI (ABSOLUT CITRON)", "Lemon Drop Martini(Vodka)"],
  ["POMEGRANATE MARTINI (TITO'S)", "Pomegranate Martini(Tito's)"],
  ["SPIKED ARNOLD PALMER (TITO'S)", "Spiked Arnold Palmer (Vodka)"],
  ["SPIKED CRANBERRY LEMONADE (TITO'S)", "Spiked Cranberry Lemonade (Vodka)"],
  ["SPIKED PINK LEMONADE (TITO'S)", "Spiked Strawberry Lemonade (Vodka)"],
  ["SPIKED STRAWBERRY LEMONADE (TITO'S)", "Spiked Strawberry Lemonade (Vodka)"],
  ["VODKA CRAN (TITO'S)", "Vodka Cran(Vodka)"],
  ["CROWN APPLE 'RITA", "Crown Apple 'rita(Whiskey)"],
  ["JACKED UP STRAWBERRY LEMONADE (JACK DANIELS)", "Jacked Up Strawberry Lemonade (Whiskey)"],
  ["OLD FASHIONED (BULLEIT)", "Old fashioned (Whiskey)"],
  ["JACK & LEMONADE", "Jack and Lemonade (Whiskey)"],
  ["WASHINGTON APPLE (CROWN ROYAL APPLE)", "Washington Apple (Whiskey)"],
  ["WHISKEY SOUR (JACK DANIELS)", "Whiskey Sour (Whiskey)"],
];
const MENU_TAB_NAMES = ["inventory", "weekly-snapshots", "performance", "weekly-usage", "recipes", "add", "pricing", "ingredients", "print"];
const NEW_RECIPE_ORDER = [
  ["Bacardi Sunset", "Bacardi Sunset"],
  ["Whiskey Smash", "Whiskey Smash"],
  ["APPLE JACK (WHISKEY)", "Apple Jack (Whiskey)"],
  ["On Par Tee", "On Par Tee"],
];
const STATIC_RECIPE_PRESENTATION = Object.freeze({
  "bacardi-sunset": Object.freeze({
    canonicalTitle: "Bacardi Sunset",
    category: "Rum",
    description: "Bacardi Sunset is a fruit-forward draft cocktail made with Bacardi Superior and strawberry lemonade for a bright, smooth, sunset-colored pour.",
    imageUrl: "/images/products/bacardi-sunset-pmb.png",
  }),
  "whiskey-smash": Object.freeze({
    canonicalTitle: "Whiskey Smash (Jim Beam)",
    imageUrl: "/images/products/whiskey-smash-classic.png",
  }),
  "on-par-tee": Object.freeze({
    canonicalTitle: "On Par Tee (Crown Royal)",
    imageUrl: "/images/products/on-par-tee-classic.png",
  }),
  "apple-jack-whiskey": Object.freeze({
    canonicalTitle: "Apple Jack (Jack Fire)",
  }),
});
const CANONICAL_PRODUCT_DISPLAY_NAMES = Object.freeze({
  "whiskey smash": "Whiskey Smash (Jim Beam) 1",
  "on par tee": "On Par Tee (Crown Royal) 1",
});
const STRAIGHT_LIQUOR_TAP_INGREDIENTS = [
  "1800 Reposado",
  "Absolut Raspberri",
  "Absolut Vanilia",
  "Bacardi Superior",
  "Crown Royal Peach",
  "Don Julio Blanco",
  "Grey Goose",
  "Hennessy",
  "Jameson",
  "Jose Cuervo Gold",
  "Patron Silver",
  "Pink Whitney",
  "Screwball",
];
const dashboardShell = document.querySelector(".shell");
const dashboardRole = dashboardShell?.dataset.dashboardRole || "owner";
const isEmployeeDashboard = dashboardRole === "employee";
const dashboardOverview = document.querySelector("#dashboard-overview");
const tapPrintWorkspace = document.querySelector("#tap-print-workspace");
const recipeGrid = document.querySelector("#recipe-grid");
const oldRecipeGrid = document.querySelector("#old-recipe-grid");
const currentRecipesView = document.querySelector("#current-recipes-view");
const oldRecipesView = document.querySelector("#old-recipes-view");
const recipeViewButtons = [...document.querySelectorAll("[data-recipe-view]")].filter((button) => (
  button.closest(".recipe-view-switcher")
));
const currentRecipeCount = document.querySelector("#current-recipe-count");
const oldRecipeCount = document.querySelector("#old-recipe-count");
const statsGrid = document.querySelector("#stats-grid");
const recipeCoverageAlert = document.querySelector("#recipe-coverage-alert");
const globalSearchTrigger = document.querySelector("#global-search-trigger");
const globalSearchDialog = document.querySelector("#global-search-dialog");
const globalSearchInput = document.querySelector("#global-search-input");
const globalSearchClose = document.querySelector("#global-search-close");
const globalSearchHint = document.querySelector("#global-search-hint");
const globalSearchResults = document.querySelector("#global-search-results");
const dashboardDataSearchForm = document.querySelector("#dashboard-data-search-form");
const dashboardDataSearchInput = document.querySelector("#dashboard-data-search-input");
const dashboardDataSearchFeedback = document.querySelector("#dashboard-data-search-feedback");
const dashboardDataSearchResults = document.querySelector("#dashboard-data-search-results");
let dashboardAiController = null;
let dashboardAiHistory = [];
const categoryFilter = document.querySelector("#category-filter");
const recipeSearch = document.querySelector("#recipe-search");
const oldSearch = document.querySelector("#old-search");
const pricingSearch = document.querySelector("#pricing-search");
const pricingTable = document.querySelector("#pricing-table");
const pricingSummary = document.querySelector("#pricing-summary");
const pricingAdvisorSummary = document.querySelector("#pricing-advisor-summary");
const pricingAdvisorTable = document.querySelector("#pricing-advisor-table");
const pricingAdvisorToggle = document.querySelector("#pricing-advisor-toggle");
const shotPricingTable = document.querySelector("#pricing-table");
const ingredientTable = document.querySelector("#ingredient-table");
const kegPricingTable = document.querySelector("#keg-pricing-table");
const ingredientSummary = document.querySelector("#ingredient-summary");
const customInventoryForm = document.querySelector("#custom-inventory-form");
const customInventoryNameInput = document.querySelector("#custom-inventory-name");
const customInventoryGroupInput = document.querySelector("#custom-inventory-group");
const customInventoryOnHandInput = document.querySelector("#custom-inventory-on-hand");
const customInventoryParInput = document.querySelector("#custom-inventory-par");
const customInventoryUnitCostInput = document.querySelector("#custom-inventory-unit-cost");
const customInventoryPackSizeInput = document.querySelector("#custom-inventory-pack-size");
const customInventorySubmitButton = document.querySelector("#custom-inventory-submit");
const customInventoryCancelButton = document.querySelector("#custom-inventory-cancel");
const inventoryTable = document.querySelector("#inventory-table");
const inventorySubmitCountButton = document.querySelector("#inventory-submit-count");
let inventoryCountSubmitting = false;
const inventorySnapshotRecoveryJournal = createWeeklyUsageJournal({ name: "onpar-inventory-snapshot-recovery" });
const inventoryOrderTable = document.querySelector("#inventory-order-table");
const inventorySummary = document.querySelector("#inventory-summary");
const inventoryHistoryList = document.querySelector("#inventory-history-list");
const weeklyPlan = document.querySelector("#weekly-plan");
const kegSummary = document.querySelector("#keg-summary");
const kegWalls = document.querySelector("#keg-walls");
const weeklyUsageRangeInput = document.querySelector("#weekly-usage-range");
const weeklyUsageHead = document.querySelector("#weekly-usage-head");
const pullPmbWeeklyUsageButton = document.querySelector("#pull-pmb-weekly-usage");
const weeklyUsageSummary = document.querySelector("#weekly-usage-summary");
const weeklyUsageTable = document.querySelector("#weekly-usage-table");
const clearKegPricesButton = document.querySelector("#clear-keg-prices");
const recipeForm = document.querySelector("#recipe-form");
const recipeFormTitle = document.querySelector("#recipe-form-title");
const recipeSubmitButton = document.querySelector("#recipe-submit-button");
const cancelEditButton = document.querySelector("#cancel-edit");
const addIngredientRowButton = document.querySelector("#add-ingredient-row");
const newIngredientRows = document.querySelector("#new-ingredient-rows");
const newRecipeTitleInput = document.querySelector("#new-recipe-title");
const newRecipeCategoryInput = document.querySelector("#new-recipe-category");
const newRecipeDescriptionInput = document.querySelector("#new-recipe-description");
const newRecipeImageInput = document.querySelector("#new-recipe-image");
const newRecipeImagePreview = document.querySelector("#new-recipe-image-preview");
const shuffleRecipeImageButton = document.querySelector("#shuffle-recipe-image");
const shuffleRecipeDescriptionButton = document.querySelector("#shuffle-recipe-description");
const recipeGeneratedSummary = document.querySelector("#recipe-generated-summary");
const pmbProductForm = document.querySelector("#pmb-product-form");
const pmbProductKind = document.querySelector("#pmb-product-kind");
const pmbProductNameInput = document.querySelector("#pmb-product-name");
const pmbProductBreweryInput = document.querySelector("#pmb-product-brewery");
const pmbProductStyleInput = document.querySelector("#pmb-product-style");
const pmbProductPriceInput = document.querySelector("#pmb-product-price");
const pmbProductServingInput = document.querySelector("#pmb-product-serving");
const pmbProductAbvInput = document.querySelector("#pmb-product-abv");
const pmbProductIbuInput = document.querySelector("#pmb-product-ibu");
const pmbProductKegOzInput = document.querySelector("#pmb-product-keg-oz");
const pmbProductKegCostInput = document.querySelector("#pmb-product-keg-cost");
const pmbProductMarginInput = document.querySelector("#pmb-product-margin");
const pmbProductNotesInput = document.querySelector("#pmb-product-notes");
const pmbProductImageInput = document.querySelector("#pmb-product-image");
const pmbProductImagePreview = document.querySelector("#pmb-product-image-preview");
const pmbGeneratedSummary = document.querySelector("#pmb-generated-summary");
const pmbProductSubmitButton = document.querySelector("#pmb-product-submit");
const pmbProductStatus = document.querySelector("#pmb-product-status");
const shufflePmbProductImageButton = document.querySelector("#shuffle-pmb-product-image");
const shufflePmbProductDescriptionButton = document.querySelector("#shuffle-pmb-product-description");
const beerUntappdResults = document.querySelector("#beer-untappd-results");
const liquorProductForm = document.querySelector("#liquor-product-form");
const liquorProductNameInput = document.querySelector("#liquor-product-name");
const liquorProductPriceInput = document.querySelector("#liquor-product-price");
const liquorProductServingInput = document.querySelector("#liquor-product-serving");
const liquorProductAbvInput = document.querySelector("#liquor-product-abv");
const liquorProductBottleCostInput = document.querySelector("#liquor-product-bottle-cost");
const liquorProductBottleOzInput = document.querySelector("#liquor-product-bottle-oz");
const liquorProductNotesInput = document.querySelector("#liquor-product-notes");
const liquorProductSubmitButton = document.querySelector("#liquor-product-submit");
const liquorProductStatus = document.querySelector("#liquor-product-status");
const liquorUntappdResults = document.querySelector("#liquor-untappd-results");
const pmbPublishQueueSummary = document.querySelector("#pmb-publish-queue-summary");
const pmbPublishQueueList = document.querySelector("#pmb-publish-queue-list");
const pmbQueueConnection = document.querySelector("#pmb-queue-connection");
const checkPmbQueueConnectionButton = document.querySelector("#check-pmb-queue-connection");
const addProductTypeButtons = [...document.querySelectorAll("[data-add-product-type]")];
const addProductForms = [...document.querySelectorAll("[data-add-product-form]")];
const cardTemplate = document.querySelector("#recipe-card-template");

let recipes = [];
let ingredients = [];
let inventoryItems = [];
let kegWallItems = [];
let weeklyUsageItems = [];
let weeklyUsageCsvFallbackItems = [];
let weeklyUsageChangeovers = [];
let weeklyUsageCurrentOverrides = loadWeeklyUsageCurrentOverrides();
let weeklyUsageHistoryOverrides = loadWeeklyUsageHistoryOverrides();
let weeklyUsageArchivedItems = loadWeeklyUsageArchivedItems();
let weeklyUsageSyncLoading = false;
let weeklyUsageSyncError = "";
let weeklyUsageSharedBaseline = null;
let weeklyUsageSyncMessage = "Open Weekly Usage on the work network to check Pour My Beer. After the service-computer import, saved reports remain available anywhere.";
let weeklyUsageLastSyncAt = loadWeeklyUsageLastSyncAt();
let weeklyUsageSyncAttempted = false;
let automaticWeeklyUsageRecoveryTimer = null;
let automaticWeeklyUsageReviewRequired = false;
let weeklyUsageHistoryLimit = 6;
let weeklyUsageSharedRevision = 0;
let weeklyUsageSharedInitialized = false;
let weeklyUsageSharedProvisioned = false;
let weeklyUsageSharedSaving = false;
let weeklyUsageSharedSaveError = "";
let weeklyUsageConflictDetails = [];
let weeklyUsageSharedMessage = "Loading shared Weekly Usage...";
let weeklyUsageApplyingSharedState = false;
let weeklyUsageSharedSaveTimer = null;
let weeklyUsageSharedPendingWrites = 0;
let weeklyUsageSharedWriteQueue = Promise.resolve();
let weeklyUsageSharedOutbox = loadWeeklyUsageSharedOutbox();
let weeklyUsageSharedOutboxDurable = true;
const weeklyUsageJournal = createWeeklyUsageJournal();
let weeklyUsagePersistedOutboxId = weeklyUsageSharedOutbox?.id || "";
let weeklyUsageRecoveryEntries = [];
let weeklyUsageJournalLoaded = false;
let kegPricingItems = [];
let priceOverrides = loadOverrides();
let kegPriceOverrides = loadKegPriceOverrides();
let chargeOverrides = loadChargeOverrides();
let customBeerKegs = loadCustomBeerKegs();
let customLiquorTaps = loadCustomLiquorTaps();
let pmbPublishQueue = loadPmbPublishQueue();
let comingSoonItems = mergeRequiredComingSoonItems(loadComingSoonItems(), pmbPublishQueue);
let tapReplacementOverrides = loadTapReplacementOverrides();
let customRecipes = loadCustomRecipes();
let inactiveRecipeIds = loadInactiveRecipeIds();
let editedRecipes = loadEditedRecipes();
let customInventoryItems = loadCustomInventoryItems();
let inventoryItemOrder = loadInventoryItemOrder();
let inventoryGroupOverrides = readDashboardLocalStorageValue("onpar-inventory-group-overrides", {});
let inventoryOnHandOverrides = loadInventoryOnHandOverrides();
let inventoryParOverrides = loadInventoryParOverrides();
let inventoryHistory = loadInventoryHistory();
const inventoryRealityAcceptedIssueIds = new Set();
let inventorySpeechTranscript = "";
let inventorySpeechProposals = [];
let inventorySpeechMessage = "";
let inventorySpeechListening = false;
let inventorySpeechApplying = false;
let inventorySpeechRecognition = null;
let inventorySpeechKegScope = "main";
let inventorySpeechInventoryScope = "liquor";
let inventorySourceRows = [];
let inventorySharedUpdatedAt = "";
let inventoryCountedItemsAt = {};
let inventoryContributions = {};
let inventoryContributionShortfalls = {};
let inventorySharedMessage = "Loading shared inventory...";
let inventorySharedSaving = false;
let inventorySharedSaveError = "";
let inventorySharedInitialized = false;
let inventorySharedProvisioned = false;
let inventorySharedRevision = 0;
let dashboardSharedState = {
  version: 1,
  revision: 0,
  initialized: false,
  updatedAt: "",
  pricing: {
    ingredientPriceOverrides: {},
    kegPriceOverrides: {},
    chargeOverrides: {},
  },
  recipes: {
    customRecipes: [],
    inactiveRecipeIds: [],
    editedRecipes: {},
  },
  products: {
    customBeerKegs: [],
    customLiquorTaps: [],
    pmbPublishQueue: [],
    comingSoonItems: [],
    tapReplacementOverrides: {},
  },
  monitoring: {
    ohioComplianceAcknowledgement: {},
    comingSoonFollowUps: {},
    prepCarryForwards: {},
  },
};
let dashboardSharedSyncStatus = "loading";
let dashboardSharedSyncMessage = "Checking the shared dashboard configuration...";
let dashboardSharedProvisioned = false;
let dashboardBackupRunning = false;
let dashboardRestorePreview = null;
let dashboardRestoreMessage = "Restore files are checked locally first; nothing is overwritten automatically.";
let dashboardActivity = [];
let dashboardActivityMessage = "Loading shared change history...";
let dashboardSharedMutationGeneration = 0;
let dashboardSharedPatchScheduled = false;
let dashboardSharedPatchQueue = Promise.resolve();
let dashboardSharedOptimisticState = null;
let dashboardSharedWritesPaused = false;
let dashboardSharedWritePauseReason = "";
let dashboardSharedOutbox = loadDashboardSharedOutbox();
let dashboardSharedOutboxDurable = true;
let dashboardSharedLocalCacheDurable = true;
const dashboardSharedPendingSlices = new Set();
const inventoryFieldSyncTimers = new Map();
const inventoryFieldSyncFailures = new Map();
const inventoryQueuedFieldKeys = new Set();
const inventoryQueuedActionIds = new Set();
let inventoryFieldSyncPendingCount = 0;
let inventoryFieldSyncQueue = Promise.resolve();
let inventoryFieldOutbox = loadInventoryFieldOutbox();
let inventoryFieldOutboxDurable = true;
let inventoryActionOutbox = loadInventoryActionOutbox();
let inventoryActionOutboxDurable = true;
let inventoryOutboxClientOrder = Math.max(
  Date.now(),
  ...Object.values(inventoryFieldOutbox).map((entry) => Number(entry.clientOrder) || 0),
  ...inventoryActionOutbox.map((entry) => Number(entry.clientOrder) || 0),
);
let kegOnHandOverrides = loadKegOnHandOverrides();
let kegParOverrides = loadKegParOverrides();
let kegOnDeckOverrides = loadKegOnDeckOverrides();
let inventoryRowEditState = {};
let editingCustomInventoryId = "";
let draggedInventoryItemId = "";
const customInventoryPriceStatus = new Map();
let editingRecipeId = null;
let vendorSyncScope = "all";
let vendorSyncMessage = "Prices sync automatically.";
let vendorSyncRunning = false;
let pmbCurrentTapSnapshot = loadPmbCurrentTapSnapshot();
let sharedPmbTapSnapshot = null;
let kegLiveLevels = new Map();
let kegSyncMessage = "Refresh keg levels to pull current percentages from Pour My Beer.";
let kegSyncLoading = false;
let kegSyncAttempted = false;
let kegUpdatedAt = "";
let kegLiveLevelsStale = false;
let kegLiveLevelsError = "";
let kegConfigUpdateRunning = false;
let kegRepairStatus = null;
let kegDeviceLevels = new Map();
let kegTemplateAssignments = new Map();
let parAgentState = null;
let parAgentRunning = false;
let parAgentMessage = "Weekly par agent has not run yet.";
let parAgentError = "";
let parAgentInputsChangedAt = "";
let parAgentStateSyncTimer = null;
let parAgentStateSyncQueue = Promise.resolve();
let parAgentStateMutationVersion = 0;
let liveWeeklyPlanRefreshTimer = null;
let parAgentStateOutbox = loadKegLevelsOutbox();
let parAgentStateOutboxDurable = true;
let weeklyPlanUpdating = false;
let weeklyPlanRefreshMessage = "";
let weeklyPlanOutsideMondayReason = "";
  let weeklyOrderTracking = { available: false, generatedAt: "", drafts: [], adjustments: [], adjustmentCatalog: [], vendors: [], itemCount: 0, receivedCount: 0, notReceivedCount: 0, notReceivedItems: [], activeNotReceivedCount: 0, activeNotReceivedItems: [], criticalNotReceivedItems: [], waitNotReceivedItems: [] };
  let weeklyOrderTrackingMessage = "Loading shared order tracking...";
  let weeklyOrderTrackingRefreshRunning = false;
  let shortageReviewSaving = false;
let orderRehearsalMode = false;
let bossDemoStep = 0;
let currentVendorOrderDraftViews = new Map();
let dashboardStaffPrepPlan = { available: false, generatedAt: "", items: [], completedCount: 0, totalCount: 0 };
let dashboardStaffPrepRefreshRunning = false;
let activeKegAdjustKey = "";
let activeKegWallFilter = "all";
let coolerCountVerifying = false;
let coolerCountVerificationMessage = "";
let pmbProductSaving = false;
let liquorProductSaving = false;
let activePmbQueuePublishId = "";
let pmbQueueConnectionState = "idle";
let pmbQueueConnectionMessage = "PMB connection not checked.";
let recipeImageShuffleIndex = 1;
let pmbProductImageShuffleIndex = 1;
let lastGeneratedRecipeDescription = "";
let lastGeneratedRecipeImage = "";
let lastGeneratedPmbProductDescription = "";
let lastGeneratedPmbProductImage = "";
let recipeLookupItems = [];
let recipeLookupImageIndex = 0;
let recipeLookupTimer = null;
let recipeLookupRequestId = 0;
let beerLookupItems = [];
let beerLookupImageIndex = 0;
let beerLookupDescriptionIndex = 0;
let beerLookupTimer = null;
let beerLookupRequestId = 0;
let beerUntappdItems = [];
let liquorUntappdItems = [];
let beerUntappdSearchTimer = null;
let liquorUntappdSearchTimer = null;
let beerUntappdRequestId = 0;
let liquorUntappdRequestId = 0;
let liquorBottleLookupRequestId = 0;
let selectedUntappdBeer = null;
let selectedUntappdLiquor = null;
let liveTapPrices = new Map();
let liveTapPriceItems = [];
let liveTapPricingAssignments = [];
let liveTapPricingMessage = "Open Tap Pricing on the work network to load current Pour My Beer prices.";
let liveTapPricingUpdatedAt = "";
let tapPricingSyncAttempted = false;
let tapPricingSyncLoading = false;
let shotPricingCapability = {
  writeAvailable: false,
  code: "PMB_PORTION_SCHEMA_UNVERIFIED",
  message: "Refresh PMB prices on the work network to check shot-pricing setup.",
};
let activePmbPortionPriceUpdateKey = "";
const pmbPortionPriceUpdateMessages = new Map();
let shotPricingRowsByKey = new Map();
let activePmbPriceUpdateKey = "";
const pmbPriceUpdateMessages = new Map();
let pricingAdvisorInputsByKey = new Map();
let pricingAdvisorShowAll = false;
const tapPricingDrafts = new Map();
let pricingAdvisorReviewOnly = false;
let beverageNewsPayload = null;
let beverageNewsLoading = false;
let ohioComplianceAcknowledgement = {};
let comingSoonFollowUps = {};
let prepCarryForwards = {};
let tapWallPrintAcknowledgements = {};
let activeTapPrintWall = "main";
let sellerRankingWall = "main";
// Kept for the detailed ranking renderer that remains available as a code-level
// fallback; the owner Dashboard now intentionally exposes only the wall choice.
let sellerRankingCategory = "all";
let sellerRankingMetric = "volume";
let sellerRankingPeriod = "six-weeks";
let sellerRankingListSize = 5;
let sellerRankingIncludeOldTaps = false;
let weeklyOrderController = null;
const supplierOrderFlow = createSupplierOrderFlow({ onExit: () => switchTab("weekly-order") });
let activeRecipeView = "current";
let activeAddProductType = "cocktail";
let globalSearchItems = [];
let visibleGlobalSearchResults = [];
let activeGlobalSearchResultIndex = -1;
let ownerLoginSyncStarted = false;
let dashboardBriefingInitialLoadPending = true;
const DASHBOARD_BACKGROUND_REFRESH_MS = 120_000;

const dashboardSession = mountDashboardSessionRecovery();

init().then(() => {
  dashboardBriefingInitialLoadPending = false;
  renderDashboardOverview();
  void retryFailedSharedReads();
}).catch(error => {
  console.error("Dashboard initialization failed", error);
  window.dispatchEvent(new Event("onpar:dashboard-load-error"));
});

async function init() {
  try {
    localStorage.setItem(OWNER_PROFILE_MARKER_STORAGE_KEY, "1");
  } catch {
    // The owner dashboard can still load when local storage is unavailable; its
    // existing save paths will surface their own fail-closed recovery notices.
  }
  // Static files and shared setup are independent. Starting them together keeps
  // one slow shared read from making the whole dashboard look frozen.
  const sharedDashboardLoad = loadSharedDashboardState();

  if (isEmployeeDashboard) {
    const [, csv, newCocktailsCsv] = await Promise.all([
      sharedDashboardLoad,
      fetchCsv("/api/recipe-data?set=active"),
      fetchCsv("/api/recipe-data?set=new"),
    ]);

    recipes = [
      ...applyMenuOrder(parseRecipes(parseCsv(csv))),
      ...applyRecipeOrder(parseRecipes(parseCsv(newCocktailsCsv)), NEW_RECIPE_ORDER),
      ...customRecipes,
    ].map(applyRecipeEdits);
    ingredients = buildIngredientCatalog(getActiveRecipes());
    hydrateCategoryFilter(recipes);
    bindEvents();
    renderEmployeeDashboard();
    return;
  }

  const [, csv, newCocktailsCsv, inventoryCsv, kegLevelsCsv, weeklyUsageCsv, weeklyUsageExtraCsv, weeklyUsageChangeoversCsv] = await Promise.all([
    sharedDashboardLoad,
    fetchCsv(CSV_PATH),
    fetchCsv(NEW_COCKTAILS_CSV_PATH),
    fetchCsv(INVENTORY_CSV_PATH),
    fetchOptionalCsv(KEG_LEVELS_CSV_PATH),
    fetchOptionalCsv(WEEKLY_USAGE_CSV_PATH),
    fetchOptionalCsv(WEEKLY_USAGE_EXTRA_CSV_PATH),
    fetchOptionalCsv(WEEKLY_USAGE_CHANGEOVERS_CSV_PATH),
  ]);

  recipes = [
    ...applyMenuOrder(parseRecipes(parseCsv(csv))),
    ...applyRecipeOrder(parseRecipes(parseCsv(newCocktailsCsv)), NEW_RECIPE_ORDER),
    ...customRecipes,
  ].map(applyRecipeEdits);
  hydrateComingSoonRecipeItems();
  ingredients = buildIngredientCatalog(getActiveRecipes());
  inventorySourceRows = parseCsv(inventoryCsv);
  migrateInventoryOnHandOverrides(inventorySourceRows);
  inventoryItems = mergeCustomInventoryItems(parseInventory(inventorySourceRows));
  kegWallItems = kegLevelsCsv ? parseKegLevels(parseCsv(kegLevelsCsv)) : [];
  kegPricingItems = buildKegPricingCatalog(kegWallItems, getCurrentKegPricingTapItems());
  weeklyUsageItems = weeklyUsageCsv ? parseWeeklyUsage(parseCsv(weeklyUsageCsv)) : [];
  if (weeklyUsageExtraCsv) {
    weeklyUsageItems = mergeWeeklyUsageExtraHistory(weeklyUsageItems, parseWeeklyUsageExtraHistory(parseCsv(weeklyUsageExtraCsv)));
  }
  weeklyUsageChangeovers = weeklyUsageChangeoversCsv ? parseWeeklyUsageChangeovers(parseCsv(weeklyUsageChangeoversCsv)) : [];
  applyWeeklyUsageProductChangeovers();
  weeklyUsageCsvFallbackItems = cloneWeeklyUsageValue([...weeklyUsageItems, ...weeklyUsageArchivedItems]);
  // These reads use separate shared records and do not need to wait on one
  // another. A database slowdown now costs one timeout window, not six.
  await Promise.all([
    loadSharedInventoryState().then(() => {
      inventoryItems = mergeCustomInventoryItems(parseInventory(inventorySourceRows));
    }),
    loadSharedWeeklyUsageState(),
    loadParAgentState(),
    loadSharedPmbTapSnapshot(),
    loadWeeklyOrderTracking(),
    loadDashboardStaffPrepPlan(),
    loadDashboardActivity(),
  ]);
  reconcileWeeklyOrderTrackingRevision();
  renderDashboardSharedStateStatus();
  hydrateCategoryFilter(recipes);
  bindEvents();
  switchAddProductType(activeAddProductType);
  addIngredientRow();
  addIngredientRow();
  addIngredientRow();
  syncPmbProductDefaults();
  syncRecipeCreativeDefaults();
  syncRecipeBuilderSummary();
  clearBeerLookupResult();
  render();
  void hydrateComingSoonLiquorItemsFromUntappd();
  loadBeverageNews();
  await runOwnerLoginSync();
  // Recheck shared data after login sync, including a failed initial read or
  // changes completed by another manager while this device was loading.
  await refreshSharedWeeklyUsageForDisplay();
  scheduleAutomaticWeeklyUsageRecovery();
}

let failedSharedReadRecoveryPromise = null;

function isDashboardSetupReady() {
  return dashboardSharedProvisioned && dashboardSharedState.initialized;
}

function retryFailedSharedReads() {
  if (failedSharedReadRecoveryPromise) return failedSharedReadRecoveryPromise;
  const busy = () => isEmployeeDashboard || dashboardBriefingInitialLoadPending
    || unifiedPmbRefreshRunning || weeklyPlanUpdating || parAgentRunning
    || document.activeElement?.matches("input, textarea, select, [contenteditable=true]");
  if (busy()) return Promise.resolve(false);
  const dashboardBusy = () => dashboardSharedPatchScheduled || dashboardSharedPendingSlices.size > 0
    || hasDashboardSharedOutbox() || ["loading", "saving", "importing", "conflict"].includes(dashboardSharedSyncStatus);
  const inventoryBusy = () => inventorySharedSaving || inventoryFieldSyncPendingCount > 0
    || inventoryFieldSyncTimers.size > 0 || getPendingInventoryOperations().length > 0;
  const kegBusy = () => parAgentStateOutbox || parAgentStateSyncTimer || parAgentInputsChangedAt;
  const jobs = [];
  // These are read-only retries of failed startup reads. Pending edits retain
  // their existing revision-checked recovery flow; never import or publish here.
  if (!dashboardSharedProvisioned && !dashboardBusy()) {
    const generation = dashboardSharedMutationGeneration;
    const revision = dashboardSharedState.revision;
    jobs.push(async () => {
      const [result, csv, newCsv] = await Promise.all([
        requestDashboardSharedState(), fetchCsv(CSV_PATH), fetchCsv(NEW_COCKTAILS_CSV_PATH),
      ]);
      return () => {
        if (busy() || dashboardBusy() || dashboardSharedMutationGeneration !== generation
          || dashboardSharedState.revision !== revision) return false;
        dashboardSharedProvisioned = true;
        applySharedDashboardState(result.state);
        if (result.state.initialized) {
          recipes = [
            ...applyMenuOrder(parseRecipes(parseCsv(csv))),
            ...applyRecipeOrder(parseRecipes(parseCsv(newCsv)), NEW_RECIPE_ORDER),
            ...customRecipes,
          ].map(applyRecipeEdits);
          dashboardSharedWritesPaused = false;
          dashboardSharedWritePauseReason = "";
        }
        setDashboardSharedSyncStatus(result.state.initialized ? "saved" : "setup",
          result.state.initialized ? "Shared configuration is current." : "Shared setup has not been initialized. Review setup on the service computer.");
        return true;
      };
    });
  }
  if (!inventorySharedProvisioned && !inventoryBusy()) {
    const revision = inventorySharedRevision;
    const generation = inventoryOutboxClientOrder;
    jobs.push(async () => {
      const state = await requestSharedInventory();
      return () => {
        if (busy() || inventoryBusy() || inventorySharedRevision !== revision
          || inventoryOutboxClientOrder !== generation) return false;
        inventorySharedProvisioned = true;
        inventorySharedInitialized = Boolean(state.initialized);
        if (state.initialized) applySharedInventoryState(state, { rebuild: true });
        inventorySharedSaveError = "";
        inventorySharedMessage = state.initialized ? "Shared inventory is current."
          : "Setup needed: import inventory only from the service computer. Changes stay on this device.";
        return true;
      };
    });
  }
  if (!parAgentState && !kegBusy()) {
    const generation = parAgentStateMutationVersion;
    jobs.push(async () => {
      const state = await requestParAgentState();
      return () => {
        if (busy() || kegBusy() || parAgentState || parAgentStateMutationVersion !== generation) return false;
        applyParAgentState(state, { hydrate: true });
        parAgentError = "";
        return true;
      };
    });
  }
  if (!jobs.length) return Promise.resolve(false);
  failedSharedReadRecoveryPromise = Promise.allSettled(jobs.map(job => job()))
    .then(results => {
      const applied = results.map(result => result.status === "fulfilled" && result.value());
      const recovered = applied.some(Boolean);
      if (recovered) render();
      return recovered;
    }).finally(() => { failedSharedReadRecoveryPromise = null; });
  return failedSharedReadRecoveryPromise;
}


async function runOwnerLoginSync() {
  if (isEmployeeDashboard || ownerLoginSyncStarted) return;
  ownerLoginSyncStarted = true;
  const lockToken = acquireOwnerLoginSyncLock();
  try {
    const [kegOutcome, , usageOutcome] = await Promise.allSettled([
      runKegLevelSync(),
      runTapPricingSync(),
      lockToken
        ? runPmbWeeklyUsageSync({ automatic: true })
        : Promise.resolve({ ok: false, skipped: true }),
      checkPmbQueueConnection(),
    ]);
    let kegResult = kegOutcome.status === "fulfilled" && kegOutcome.value;
    const usageResult = usageOutcome.status === "fulfilled" ? usageOutcome.value : null;
    if (!lockToken) {
      renderDashboardOverview();
      return;
    }
    if (!kegResult) kegResult = await runKegLevelSync();
    if (
      !kegResult
      || !usageResult?.ok
      || !parAgentState?.initialized
      || !weeklyUsageSharedInitialized
      || !inventorySharedInitialized
    ) return;

    const usageSaved = await flushPendingSharedWeeklyUsageSave();
    const inventorySaved = await flushPendingInventoryFieldSyncs();
    const parInputsSaved = await flushPendingParAgentStateSync();
    if (!usageSaved || !inventorySaved || !parInputsSaved) return;
    const mondaySnapshot = getCurrentMondayInventorySnapshot(inventoryHistory, new Date());
    const frozenKegPlan = mondaySnapshot?.kegPlanSnapshot;
    if (
      frozenKegPlan
      && !getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations)
      && !clean(parAgentState?.recommendations?.weeklyPlanRecalledAt)
    ) {
      await publishCurrentWeeklyPlanSnapshot();
    }
    renderDashboardOverview();
  } finally {
    if (lockToken) {
      releaseOwnerLoginSyncLock(lockToken);
      window.setTimeout(() => {
        if (!vendorSyncRunning) void runVendorSync({ automatic: true });
      }, 0);
    }
  }
}

function acquireOwnerLoginSyncLock() {
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    const existing = JSON.parse(localStorage.getItem(OWNER_LOGIN_SYNC_LOCK_STORAGE_KEY) || "null");
    if (existing?.token && Date.now() - Number(existing.startedAt) < OWNER_LOGIN_SYNC_LOCK_MAX_AGE_MS) return "";
    localStorage.setItem(OWNER_LOGIN_SYNC_LOCK_STORAGE_KEY, JSON.stringify({ token, startedAt: Date.now() }));
    const saved = JSON.parse(localStorage.getItem(OWNER_LOGIN_SYNC_LOCK_STORAGE_KEY) || "null");
    return saved?.token === token ? token : "";
  } catch {
    return token;
  }
}

function releaseOwnerLoginSyncLock(token) {
  try {
    const existing = JSON.parse(localStorage.getItem(OWNER_LOGIN_SYNC_LOCK_STORAGE_KEY) || "null");
    if (existing?.token === token) localStorage.removeItem(OWNER_LOGIN_SYNC_LOCK_STORAGE_KEY);
  } catch {
    // The lock naturally expires even when browser storage is unavailable.
  }
}

let unifiedPmbRefreshRunning = false;
let tapRepairRefreshTimer = null;

let mondayPmbRefreshPromise = null;

function runUnifiedPmbRefresh(options = {}) {
  if (mondayPmbRefreshPromise) return mondayPmbRefreshPromise;
  mondayPmbRefreshPromise = runUnifiedPmbRefreshAttempt(options).finally(() => {
    mondayPmbRefreshPromise = null;
  });
  return mondayPmbRefreshPromise;
}

async function runUnifiedPmbRefreshAttempt({ afterRepair = false } = {}) {
  if (isEmployeeDashboard || unifiedPmbRefreshRunning) return false;
  if (kegConfigUpdateRunning && !afterRepair) {
    kegSyncMessage = "Tap repair is still being checked. PMB will refresh automatically once all 102 taps are responding.";
    renderKegLevels();
    return false;
  }
  const button = document.querySelector("#refresh-all-pmb");
  const lockToken = acquireOwnerLoginSyncLock();
  if (!lockToken) {
    weeklyPlanRefreshMessage = "PMB is already refreshing in another dashboard tab. Your counts are unchanged; retry shortly.";
    renderWeeklyPlan();
    return false;
  }
  if (tapRepairRefreshTimer) {
    window.clearTimeout(tapRepairRefreshTimer);
    tapRepairRefreshTimer = null;
  }
  unifiedPmbRefreshRunning = true;
  let pmbRefreshed = false;
  if (button) {
    button.disabled = true;
    button.textContent = "Refreshing...";
  }
  renderDashboardOverview();
  try {
    await dashboardRenderCoordinator.batch(async () => {
      // Recover pending writes before replacing locally cached PMB reports.
      await flushPendingSharedWeeklyUsageSave();
      if (!weeklyUsageSharedOutbox) await loadSharedWeeklyUsageState();
      const refreshResults = await Promise.allSettled([
        runKegLevelSync(),
        runTapPricingSync(),
        runPmbWeeklyUsageSync({ automatic: true }),
        checkPmbQueueConnection(),
      ]);
      const saveResults = await Promise.allSettled([
        flushPendingSharedWeeklyUsageSave(),
        flushPendingInventoryFieldSyncs(),
        flushPendingParAgentStateSync(),
      ]);
      pmbRefreshed = refreshResults.slice(0, 3).every((result, index) => result.status === "fulfilled"
        && (index === 2 ? result.value?.ok === true : result.value === true));
      const inputsReady = pmbRefreshed
        && saveResults.every((result) => result.status === "fulfilled" && result.value !== false);
      if (inputsReady && !getCurrentMondayKegPlanSnapshot() && !hasPublishedWeeklyPlanRecommendations()) {
        await runKegParAgent();
      }
      renderDashboardOverview();
    });
  } catch (error) {
    pmbRefreshed = false;
    weeklyPlanRefreshMessage = `PMB refresh did not finish: ${error.message || "connection interrupted"}. Your saved counts remain unchanged.`;
  } finally {
    releaseOwnerLoginSyncLock(lockToken);
    unifiedPmbRefreshRunning = false;
    if (button) {
      button.disabled = false;
      button.textContent = "Refresh PMB";
    }
    renderWeeklyPlan();
    renderDashboardOverview();
  }
  return pmbRefreshed;
}

document.querySelector("#refresh-all-pmb")?.addEventListener("click", () => {
  void runUnifiedPmbRefresh();
});

function cloneDashboardStateValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function isPlainDashboardRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeDashboardSharedState(state = {}) {
  const data = isPlainDashboardRecord(state.data) ? state.data : state;
  const pricing = isPlainDashboardRecord(data.pricing) ? data.pricing : {};
  const recipeState = isPlainDashboardRecord(data.recipes) ? data.recipes : {};
  const products = isPlainDashboardRecord(data.products) ? data.products : {};
  const monitoring = isPlainDashboardRecord(data.monitoring) ? data.monitoring : {};

  return {
    version: Math.max(1, toNumber(state.version) || 1),
    id: clean(state.id),
    revision: Math.max(0, toNumber(state.revision)),
    initialized: state.initialized === true,
    initializedAt: clean(state.initializedAt),
    updatedAt: clean(state.updatedAt),
    updatedByRole: clean(state.updatedByRole),
    pricing: {
      ingredientPriceOverrides: isPlainDashboardRecord(pricing.ingredientPriceOverrides)
        ? cloneDashboardStateValue(pricing.ingredientPriceOverrides)
        : isPlainDashboardRecord(pricing.ingredientPrices)
          ? cloneDashboardStateValue(pricing.ingredientPrices)
          : {},
      kegPriceOverrides: isPlainDashboardRecord(pricing.kegPriceOverrides)
        ? cloneDashboardStateValue(pricing.kegPriceOverrides)
        : isPlainDashboardRecord(pricing.kegPrices)
          ? cloneDashboardStateValue(pricing.kegPrices)
          : {},
      chargeOverrides: isPlainDashboardRecord(pricing.chargeOverrides)
        ? cloneDashboardStateValue(pricing.chargeOverrides)
        : isPlainDashboardRecord(pricing.chargePrices)
          ? cloneDashboardStateValue(pricing.chargePrices)
          : {},
    },
    recipes: {
      customRecipes: Array.isArray(recipeState.customRecipes) ? cloneDashboardStateValue(recipeState.customRecipes) : [],
      inactiveRecipeIds: Array.isArray(recipeState.inactiveRecipeIds) ? cloneDashboardStateValue(recipeState.inactiveRecipeIds) : [],
      editedRecipes: isPlainDashboardRecord(recipeState.editedRecipes) ? cloneDashboardStateValue(recipeState.editedRecipes) : {},
    },
    products: {
      customBeerKegs: Array.isArray(products.customBeerKegs) ? cloneDashboardStateValue(products.customBeerKegs) : [],
      customLiquorTaps: Array.isArray(products.customLiquorTaps) ? cloneDashboardStateValue(products.customLiquorTaps) : [],
      pmbPublishQueue: normalizePmbPublishQueue(products.pmbPublishQueue),
      comingSoonItems: Array.isArray(products.comingSoonItems)
        ? cloneDashboardStateValue(products.comingSoonItems)
        : Array.isArray(products.comingSoon)
          ? cloneDashboardStateValue(products.comingSoon)
          : [],
      tapReplacementOverrides: isPlainDashboardRecord(products.tapReplacementOverrides)
        ? cloneDashboardStateValue(products.tapReplacementOverrides)
        : isPlainDashboardRecord(products.tapReplacements)
          ? cloneDashboardStateValue(products.tapReplacements)
          : {},
    },
    monitoring: {
      ohioComplianceAcknowledgement: isPlainDashboardRecord(monitoring.ohioComplianceAcknowledgement)
        ? cloneDashboardStateValue(monitoring.ohioComplianceAcknowledgement)
        : {},
      prepCarryForwards: isPlainDashboardRecord(monitoring.prepCarryForwards)
        ? cloneDashboardStateValue(monitoring.prepCarryForwards) : {},
      comingSoonFollowUps: isPlainDashboardRecord(monitoring.comingSoonFollowUps)
        ? cloneDashboardStateValue(monitoring.comingSoonFollowUps)
        : {},
    },
  };
}

function isSameDashboardRecord(left, right) {
  if (!isPlainDashboardRecord(left) || !isPlainDashboardRecord(right)) return false;
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort();
  return keys.every((key) => String(left[key] ?? "") === String(right[key] ?? ""));
}

function isConservativeBundledPriceDefault(
  id,
  override,
  defaults,
  { excludeAmbiguous = true } = {},
) {
  if (override?.vendorMapping || override?.priceChangeAlerts?.length) return false;
  const defaultOverride = defaults[id];
  if (!defaultOverride || !isPlainDashboardRecord(override)) return false;
  if (
    id === "tito-s"
    && isRoughlyEqual(toNumber(override.bottleOz), 59.17)
    && Math.abs(toNumber(override.bottlePrice) - 25.85) < 0.001
    && ["", "1683D"].includes(clean(override.matchedSku))
  ) return true;
  if (isSameDashboardRecord(override, defaultOverride)) return true;

  const marker = clean(override.updatedAt);
  const bundledLabels = new Set([
    "default pricing",
    "default ohlq pricing",
    "default heidelberg provi pricing",
    "bonbright manual pricing 2026-07-24",
    "ohlq pricing 2026-07-25",
    "bonbright invoice 2026-07-08",
  ]);
  if (bundledLabels.has(marker.toLowerCase()) || /^default\b/i.test(marker)) return true;

  const hasPositiveProvenance = (
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(marker)
    || Boolean(clean(override.matchedSku))
    || Boolean(clean(override.previousBottlePrice))
    || Boolean(clean(override.previousKegPrice))
    || Boolean(clean(override.previousUpdatedAt))
  );
  return excludeAmbiguous && !hasPositiveProvenance;
}

function filterBundledPriceDefaults(source, defaults, options = {}) {
  return Object.fromEntries(
    Object.entries(isPlainDashboardRecord(source) ? source : {}).filter(
      ([id, override]) => !isConservativeBundledPriceDefault(id, override, defaults, options),
    ),
  );
}

function getUserIngredientPriceOverrides(source = priceOverrides) {
  return filterBundledPriceDefaults(source, DEFAULT_PRICE_OVERRIDES);
}

function getUserKegPriceOverrides(source = kegPriceOverrides) {
  return filterBundledPriceDefaults(source, DEFAULT_KEG_PRICE_OVERRIDES);
}

function getLocalIngredientPriceOverrides(source = priceOverrides) {
  return filterBundledPriceDefaults(
    source,
    DEFAULT_PRICE_OVERRIDES,
    { excludeAmbiguous: false },
  );
}

function getLocalKegPriceOverrides(source = kegPriceOverrides) {
  return filterBundledPriceDefaults(
    source,
    DEFAULT_KEG_PRICE_OVERRIDES,
    { excludeAmbiguous: false },
  );
}

function getAmbiguousLegacyPriceOverrides(source, defaults) {
  return Object.fromEntries(
    Object.entries(isPlainDashboardRecord(source) ? source : {}).filter(([id, override]) => (
      isConservativeBundledPriceDefault(id, override, defaults)
      && !isConservativeBundledPriceDefault(
        id,
        override,
        defaults,
        { excludeAmbiguous: false },
      )
    )),
  );
}

function readDashboardLocalStorageValue(key, fallback) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    if (Array.isArray(fallback)) return Array.isArray(parsed) ? parsed : fallback;
    return isPlainDashboardRecord(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function getSharedDashboardImportSnapshot() {
  return {
    pricing: {
      ingredientPriceOverrides: filterBundledPriceDefaults(
        readDashboardLocalStorageValue(STORAGE_KEY, {}),
        DEFAULT_PRICE_OVERRIDES,
      ),
      kegPriceOverrides: filterBundledPriceDefaults(
        readDashboardLocalStorageValue(KEG_PRICE_STORAGE_KEY, {}),
        DEFAULT_KEG_PRICE_OVERRIDES,
      ),
      chargeOverrides: readDashboardLocalStorageValue(CHARGE_STORAGE_KEY, {}),
    },
    recipes: {
      customRecipes: readDashboardLocalStorageValue(CUSTOM_RECIPE_STORAGE_KEY, []),
      inactiveRecipeIds: readDashboardLocalStorageValue(INACTIVE_RECIPE_STORAGE_KEY, []),
      editedRecipes: readDashboardLocalStorageValue(EDITED_RECIPE_STORAGE_KEY, {}),
    },
    products: {
      customBeerKegs: readDashboardLocalStorageValue(CUSTOM_BEER_KEG_STORAGE_KEY, []),
      customLiquorTaps: readDashboardLocalStorageValue(CUSTOM_LIQUOR_TAP_STORAGE_KEY, []),
      pmbPublishQueue: normalizePmbPublishQueue(
        readDashboardLocalStorageValue(PMB_PUBLISH_QUEUE_STORAGE_KEY, []),
      ),
      comingSoonItems: readDashboardLocalStorageValue(COMING_SOON_STORAGE_KEY, []),
      tapReplacementOverrides: readDashboardLocalStorageValue(TAP_REPLACEMENT_STORAGE_KEY, {}),
    },
    monitoring: {
      ohioComplianceAcknowledgement: {},
      comingSoonFollowUps: {},
    prepCarryForwards: {},
    },
  };
}

function getSharedDashboardImportSummary(data = getSharedDashboardImportSnapshot()) {
  const rawIngredientPrices = readDashboardLocalStorageValue(STORAGE_KEY, {});
  const rawKegPrices = readDashboardLocalStorageValue(KEG_PRICE_STORAGE_KEY, {});
  const counts = {
    ingredientPrices: Object.keys(data.pricing.ingredientPriceOverrides).length,
    kegPrices: Object.keys(data.pricing.kegPriceOverrides).length,
    chargePrices: Object.keys(data.pricing.chargeOverrides).length,
    customRecipes: data.recipes.customRecipes.length,
    inactiveRecipes: data.recipes.inactiveRecipeIds.length,
    editedRecipes: Object.keys(data.recipes.editedRecipes).length,
    beerKegs: data.products.customBeerKegs.length,
    liquorTaps: data.products.customLiquorTaps.length,
    pmbQueue: data.products.pmbPublishQueue.length,
    comingSoon: data.products.comingSoonItems.length,
    tapReplacements: Object.keys(data.products.tapReplacementOverrides).length,
  };
  const excludedLegacyDefaults = (
    Object.keys(rawIngredientPrices).length
    - Object.keys(data.pricing.ingredientPriceOverrides).length
    + Object.keys(rawKegPrices).length
    - Object.keys(data.pricing.kegPriceOverrides).length
  );
  return {
    counts,
    total: Object.values(counts).reduce((total, count) => total + count, 0),
    excludedLegacyDefaults,
    text: [
      `Pricing: ${counts.ingredientPrices} ingredient, ${counts.kegPrices} keg, ${counts.chargePrices} charge override${counts.chargePrices === 1 ? "" : "s"}`,
      `Recipes: ${counts.customRecipes} custom, ${counts.editedRecipes} edited, ${counts.inactiveRecipes} inactive`,
      `Products: ${counts.beerKegs} beer, ${counts.liquorTaps} liquor, ${counts.pmbQueue} PMB queue, ${counts.comingSoon} coming soon, ${counts.tapReplacements} tap replacement${counts.tapReplacements === 1 ? "" : "s"}`,
      excludedLegacyDefaults > 0
        ? `Excluded from import: ${excludedLegacyDefaults} bundled or ambiguous legacy price default${excludedLegacyDefaults === 1 ? "" : "s"}`
        : "Excluded from import: no bundled legacy price defaults found",
    ].join("\n"),
  };
}

function getSharedDashboardPricingSnapshot() {
  return {
    ingredientPriceOverrides: cloneDashboardStateValue(getUserIngredientPriceOverrides()),
    kegPriceOverrides: cloneDashboardStateValue(getUserKegPriceOverrides()),
    chargeOverrides: cloneDashboardStateValue(chargeOverrides),
  };
}

function getSharedDashboardRecipeSnapshot() {
  return {
    customRecipes: cloneDashboardStateValue(customRecipes),
    inactiveRecipeIds: cloneDashboardStateValue(inactiveRecipeIds),
    editedRecipes: cloneDashboardStateValue(editedRecipes),
  };
}

function getSharedDashboardProductSnapshot() {
  return {
    customBeerKegs: cloneDashboardStateValue(customBeerKegs),
    customLiquorTaps: cloneDashboardStateValue(customLiquorTaps),
    pmbPublishQueue: cloneDashboardStateValue(pmbPublishQueue),
    comingSoonItems: cloneDashboardStateValue(comingSoonItems),
    tapReplacementOverrides: cloneDashboardStateValue(tapReplacementOverrides),
  };
}

function getSharedDashboardConfigSnapshot() {
  return {
    pricing: getSharedDashboardPricingSnapshot(),
    recipes: getSharedDashboardRecipeSnapshot(),
    products: getSharedDashboardProductSnapshot(),
    monitoring: {
      ohioComplianceAcknowledgement: {
        ...cloneDashboardStateValue(ohioComplianceAcknowledgement),
        tapWallPrints: cloneDashboardStateValue(tapWallPrintAcknowledgements),
      },
      comingSoonFollowUps: cloneDashboardStateValue(comingSoonFollowUps),
      prepCarryForwards: cloneDashboardStateValue(prepCarryForwards),
    },
  };
}

function getSharedDashboardPatch(slices) {
  const snapshot = getSharedDashboardConfigSnapshot();
  const patch = {};
  slices.forEach((path) => {
    const [group, field] = path.split(".");
    if (!snapshot[group] || !Object.hasOwn(snapshot[group], field)) return;
    patch[group] ||= {};
    patch[group][field] = cloneDashboardStateValue(snapshot[group][field]);
  });
  return patch;
}

function getSharedDashboardStateField(state, path) {
  const [group, field] = path.split(".");
  return state?.[group]?.[field];
}

function areDashboardStateValuesEqual(left, right) {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left)
      && Array.isArray(right)
      && left.length === right.length
      && left.every((value, index) => areDashboardStateValuesEqual(value, right[index]));
  }
  if (isPlainDashboardRecord(left) || isPlainDashboardRecord(right)) {
    if (!isPlainDashboardRecord(left) || !isPlainDashboardRecord(right)) return false;
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    return leftKeys.length === rightKeys.length
      && leftKeys.every((key, index) => (
        key === rightKeys[index]
        && areDashboardStateValuesEqual(left[key], right[key])
      ));
  }
  return Object.is(left, right);
}

function isSharedDashboardArrayField(path) {
  return [
    "recipes.customRecipes",
    "recipes.inactiveRecipeIds",
    "products.customBeerKegs",
    "products.customLiquorTaps",
    "products.pmbPublishQueue",
    "products.comingSoonItems",
  ].includes(path);
}

function isValidSharedDashboardFieldValue(path, value) {
  return isSharedDashboardArrayField(path)
    ? Array.isArray(value)
    : isPlainDashboardRecord(value);
}

function loadDashboardSharedOutbox() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DASHBOARD_STATE_OUTBOX_STORAGE_KEY) || "{}");
    const entries = isPlainDashboardRecord(parsed.entries) ? parsed.entries : {};
    const validEntries = {};

    SHARED_DASHBOARD_FIELD_PATHS.forEach((path) => {
      const entry = entries[path];
      if (!isPlainDashboardRecord(entry)) return;
      if (!isValidSharedDashboardFieldValue(path, entry.desired)) return;
      if (!isValidSharedDashboardFieldValue(path, entry.base)) return;
      validEntries[path] = {
        desired: cloneDashboardStateValue(entry.desired),
        base: cloneDashboardStateValue(entry.base),
        baseRevision: Math.max(0, toNumber(entry.baseRevision)),
        requiresReview: entry.requiresReview === true,
        updatedAt: clean(entry.updatedAt),
      };
    });

    return { version: 1, entries: validEntries };
  } catch {
    return { version: 1, entries: {} };
  }
}

function saveDashboardSharedOutbox() {
  try {
    const paths = Object.keys(dashboardSharedOutbox.entries);
    if (!paths.length) {
      localStorage.removeItem(DASHBOARD_STATE_OUTBOX_STORAGE_KEY);
    } else {
      localStorage.setItem(DASHBOARD_STATE_OUTBOX_STORAGE_KEY, JSON.stringify(dashboardSharedOutbox));
    }
    dashboardSharedOutboxDurable = true;
    return true;
  } catch {
    dashboardSharedOutboxDurable = false;
    return false;
  }
}

function getDashboardSharedOutboxPaths() {
  return SHARED_DASHBOARD_FIELD_PATHS.filter((path) => dashboardSharedOutbox.entries[path]);
}

function hasDashboardSharedOutbox() {
  return getDashboardSharedOutboxPaths().length > 0;
}

function stageDashboardSharedOutbox(patch, touchedFields, { requiresReview = false } = {}) {
  touchedFields.forEach((path) => {
    const [group, field] = path.split(".");
    const desired = patch?.[group]?.[field];
    if (!isValidSharedDashboardFieldValue(path, desired)) return;

    const existing = dashboardSharedOutbox.entries[path];
    const canonicalBase = getSharedDashboardStateField(dashboardSharedState, path);
    const base = existing?.base ?? canonicalBase;
    if (isValidSharedDashboardFieldValue(path, base) && areDashboardStateValuesEqual(desired, base)) {
      delete dashboardSharedOutbox.entries[path];
      return;
    }
    dashboardSharedOutbox.entries[path] = {
      desired: cloneDashboardStateValue(desired),
      base: cloneDashboardStateValue(base),
      baseRevision: existing?.baseRevision ?? dashboardSharedState.revision,
      requiresReview: existing?.requiresReview === true || requiresReview,
      updatedAt: new Date().toISOString(),
    };
  });
  return saveDashboardSharedOutbox();
}

function getDashboardSharedOutboxPatch(paths = getDashboardSharedOutboxPaths()) {
  const patch = {};
  paths.forEach((path) => {
    const entry = dashboardSharedOutbox.entries[path];
    if (!entry) return;
    const [group, field] = path.split(".");
    patch[group] ||= {};
    patch[group][field] = cloneDashboardStateValue(entry.desired);
  });
  return patch;
}

function mergeDashboardSharedOutboxIntoState(rawState, paths = getDashboardSharedOutboxPaths()) {
  const patch = getDashboardSharedOutboxPatch(paths);
  return mergeSharedDashboardPatchIntoState(rawState, patch);
}

function clearCommittedDashboardSharedOutboxFields(paths, committedPatch, canonicalState) {
  let changed = false;
  paths.forEach((path) => {
    const entry = dashboardSharedOutbox.entries[path];
    if (!entry) return;
    const [group, field] = path.split(".");
    const committedValue = committedPatch?.[group]?.[field];
    if (!areDashboardStateValuesEqual(
      getSharedDashboardStateField(canonicalState, path),
      committedValue,
    )) return;

    if (areDashboardStateValuesEqual(entry.desired, committedValue)) {
      delete dashboardSharedOutbox.entries[path];
      changed = true;
      return;
    }

    entry.base = cloneDashboardStateValue(committedValue);
    entry.baseRevision = canonicalState.revision;
    changed = true;
  });
  if (changed) saveDashboardSharedOutbox();
}

function reconcileDashboardSharedOutboxWithCanonical(rawState) {
  const canonicalState = normalizeDashboardSharedState(rawState);
  const safePaths = [];
  const conflictPaths = [];
  let changed = false;

  getDashboardSharedOutboxPaths().forEach((path) => {
    const entry = dashboardSharedOutbox.entries[path];
    const canonicalValue = getSharedDashboardStateField(canonicalState, path);
    if (areDashboardStateValuesEqual(canonicalValue, entry.desired)) {
      delete dashboardSharedOutbox.entries[path];
      changed = true;
      return;
    }
    if (
      !entry.requiresReview
      && areDashboardStateValuesEqual(canonicalValue, entry.base)
    ) {
      safePaths.push(path);
      return;
    }
    conflictPaths.push(path);
  });

  if (changed) saveDashboardSharedOutbox();
  return { canonicalState, safePaths, conflictPaths };
}

function mergeSharedDashboardPatchIntoState(rawState, patch) {
  const next = normalizeDashboardSharedState(rawState);
  Object.entries(patch).forEach(([group, fields]) => {
    Object.entries(fields).forEach(([field, value]) => {
      next[group][field] = cloneDashboardStateValue(value);
    });
  });
  return next;
}

function getSharedDashboardBaseValues(state, paths) {
  return Object.fromEntries(
    paths.map((path) => [path, cloneDashboardStateValue(getSharedDashboardStateField(state, path))]),
  );
}

function hasSharedDashboardFieldConflict(state, baseValues, paths) {
  return paths.some((path) => !areDashboardStateValuesEqual(
    getSharedDashboardStateField(state, path),
    baseValues[path],
  ));
}

function loadEmployeeSharedRecipeCache() {
  try {
    const parsed = JSON.parse(localStorage.getItem(EMPLOYEE_SHARED_RECIPE_CACHE_STORAGE_KEY) || "{}");
    return {
      customRecipes: Array.isArray(parsed.customRecipes) ? parsed.customRecipes : [],
      inactiveRecipeIds: Array.isArray(parsed.inactiveRecipeIds) ? parsed.inactiveRecipeIds : [],
      editedRecipes: isPlainDashboardRecord(parsed.editedRecipes) ? parsed.editedRecipes : {},
    };
  } catch {
    return {
      customRecipes: [],
      inactiveRecipeIds: [],
      editedRecipes: {},
    };
  }
}

function applyEmployeeSharedRecipeCache() {
  const cache = loadEmployeeSharedRecipeCache();
  customRecipes = cloneDashboardStateValue(cache.customRecipes);
  inactiveRecipeIds = cloneDashboardStateValue(cache.inactiveRecipeIds);
  editedRecipes = cloneDashboardStateValue(cache.editedRecipes);
}

function saveEmployeeSharedRecipeCache() {
  dashboardSharedLocalCacheDurable = writeDashboardLocalStorageValue(
    EMPLOYEE_SHARED_RECIPE_CACHE_STORAGE_KEY,
    {
    customRecipes,
    inactiveRecipeIds,
    editedRecipes,
    },
  );
}

function writeDashboardLocalStorageValue(storageKey, value) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value));
    return true;
  } catch {
    dashboardSharedLocalCacheDurable = false;
    return false;
  }
}

function mirrorSharedDashboardState(state) {
  const entries = isEmployeeDashboard
    ? [[EMPLOYEE_SHARED_RECIPE_CACHE_STORAGE_KEY, state.recipes]]
    : [
      [STORAGE_KEY, state.pricing.ingredientPriceOverrides],
      [KEG_PRICE_STORAGE_KEY, state.pricing.kegPriceOverrides],
      [CHARGE_STORAGE_KEY, state.pricing.chargeOverrides],
      [CUSTOM_RECIPE_STORAGE_KEY, state.recipes.customRecipes],
      [INACTIVE_RECIPE_STORAGE_KEY, state.recipes.inactiveRecipeIds],
      [EDITED_RECIPE_STORAGE_KEY, state.recipes.editedRecipes],
      [CUSTOM_BEER_KEG_STORAGE_KEY, state.products.customBeerKegs],
      [CUSTOM_LIQUOR_TAP_STORAGE_KEY, state.products.customLiquorTaps],
      [PMB_PUBLISH_QUEUE_STORAGE_KEY, state.products.pmbPublishQueue],
      [COMING_SOON_STORAGE_KEY, state.products.comingSoonItems],
      [TAP_REPLACEMENT_STORAGE_KEY, state.products.tapReplacementOverrides],
    ];
  const results = entries.map(([storageKey, value]) => (
    writeDashboardLocalStorageValue(storageKey, value)
  ));
  dashboardSharedLocalCacheDurable = results.every(Boolean);
  return dashboardSharedLocalCacheDurable;
}

function applySharedDashboardState(rawState) {
  const state = normalizeDashboardSharedState(rawState);
  dashboardSharedState = state;
  if (!state.initialized) return state;

  const syncState = isEmployeeDashboard
    ? state
    : mergeDashboardSharedOutboxIntoState(state);

  if (isEmployeeDashboard) {
    customRecipes = cloneDashboardStateValue(syncState.recipes.customRecipes);
    inactiveRecipeIds = cloneDashboardStateValue(syncState.recipes.inactiveRecipeIds);
    editedRecipes = cloneDashboardStateValue(syncState.recipes.editedRecipes);
    mirrorSharedDashboardState(syncState);
    return state;
  }

  dashboardSharedOptimisticState = syncState;
  const effectiveState = cloneDashboardStateValue(syncState);
  effectiveState.pricing.ingredientPriceOverrides = {
    ...getAmbiguousLegacyPriceOverrides(
      readDashboardLocalStorageValue(STORAGE_KEY, {}),
      DEFAULT_PRICE_OVERRIDES,
    ),
    ...effectiveState.pricing.ingredientPriceOverrides,
  };
  effectiveState.pricing.kegPriceOverrides = {
    ...getAmbiguousLegacyPriceOverrides(
      readDashboardLocalStorageValue(KEG_PRICE_STORAGE_KEY, {}),
      DEFAULT_KEG_PRICE_OVERRIDES,
    ),
    ...filterBundledPriceDefaults(
      effectiveState.pricing.kegPriceOverrides,
      DEFAULT_KEG_PRICE_OVERRIDES,
      { excludeAmbiguous: false },
    ),
  };

  priceOverrides = normalizePreparedIngredientPriceOverrides({
    ...DEFAULT_PRICE_OVERRIDES,
    ...cloneDashboardStateValue(effectiveState.pricing.ingredientPriceOverrides),
  });
  kegPriceOverrides = normalizeKnownKegSizeOverrides({
    ...DEFAULT_KEG_PRICE_OVERRIDES,
    ...cloneDashboardStateValue(effectiveState.pricing.kegPriceOverrides),
  });
  chargeOverrides = cloneDashboardStateValue(effectiveState.pricing.chargeOverrides);
  customRecipes = cloneDashboardStateValue(effectiveState.recipes.customRecipes);
  inactiveRecipeIds = cloneDashboardStateValue(effectiveState.recipes.inactiveRecipeIds);
  editedRecipes = cloneDashboardStateValue(effectiveState.recipes.editedRecipes);
  customBeerKegs = cloneDashboardStateValue(effectiveState.products.customBeerKegs);
  customLiquorTaps = cloneDashboardStateValue(effectiveState.products.customLiquorTaps);
  pmbPublishQueue = normalizePmbPublishQueue(effectiveState.products.pmbPublishQueue);
  comingSoonItems = mergeRequiredComingSoonItems(
    cloneDashboardStateValue(effectiveState.products.comingSoonItems),
    pmbPublishQueue,
  );
  tapReplacementOverrides = cloneDashboardStateValue(effectiveState.products.tapReplacementOverrides);
  ohioComplianceAcknowledgement = cloneDashboardStateValue(
    effectiveState.monitoring?.ohioComplianceAcknowledgement || {},
  );
  prepCarryForwards = cloneDashboardStateValue(effectiveState.monitoring?.prepCarryForwards || {});
  comingSoonFollowUps = cloneDashboardStateValue(
    effectiveState.monitoring?.comingSoonFollowUps || {},
  );
  tapWallPrintAcknowledgements = isPlainDashboardRecord(ohioComplianceAcknowledgement.tapWallPrints)
    ? cloneDashboardStateValue(ohioComplianceAcknowledgement.tapWallPrints)
    : {};
  mirrorSharedDashboardState(effectiveState);
  return state;
}

function ensureDashboardSharedStatePanel() {
  document.querySelector("#dashboard-shared-state")?.remove();
  return null;
}

function getServiceComputerReadiness() {
  const state = (name, provisioned, initialized) => ({
    name,
    status: initialized ? "ready" : provisioned ? "import" : "unavailable",
    label: initialized ? "Ready" : provisioned ? "Import at work" : "Unavailable",
  });
  return [
    state("Dashboard setup", dashboardSharedProvisioned, dashboardSharedState.initialized),
    state("Inventory", inventorySharedProvisioned, inventorySharedInitialized),
    state("Weekly Usage", weeklyUsageSharedProvisioned, weeklyUsageSharedInitialized),
    state("Keg Levels", Boolean(parAgentState), Boolean(parAgentState?.initialized)),
  ];
}

function renderServiceComputerReadiness() {
  if (isEmployeeDashboard) return "";
  const items = getServiceComputerReadiness();
  const importsNeeded = items.filter((item) => item.status === "import");
  const unavailable = items.filter((item) => item.status === "unavailable");
  const message = importsNeeded.length
    ? "When you are back at work, import in order: Dashboard setup, Inventory, Weekly Usage, then Keg Levels."
    : unavailable.length
      ? "Some shared areas could not be checked right now. Your saved home-browser data remains unchanged."
      : "All shared areas are ready. Live Pour My Beer reads and writes still require the work network.";
  return `
    <div class="service-computer-readiness">
      <p class="service-computer-readiness__title">Service-computer readiness</p>
      <div class="service-computer-readiness__items">
        ${items.map((item) => `<span class="service-computer-readiness__item service-computer-readiness__item--${item.status}">${escapeHtml(item.name)} · ${escapeHtml(item.label)}</span>`).join("")}
      </div>
      <p class="sync-status">${escapeHtml(message)}</p>
    </div>
  `;
}

function renderDashboardActivity() {
  if (isEmployeeDashboard) return "";
  const entries = dashboardActivity.slice(0, 12);
  return `
    <details class="dashboard-activity">
      <summary>Shared change history</summary>
      <p class="sync-status">${escapeHtml(dashboardActivityMessage)}</p>
      ${entries.length ? `
        <ul class="dashboard-activity__list">
          ${entries.map((entry) => `<li><strong>${escapeHtml(entry.area)}</strong> · ${escapeHtml(entry.summary || entry.action)}<span>${escapeHtml(formatUpdatedAt(entry.occurredAt))}</span></li>`).join("")}
        </ul>
      ` : ""}
    </details>
  `;
}

function renderDashboardSharedStateStatus() {
  const panel = ensureDashboardSharedStatePanel();
  if (!panel) return;

  const importSummary = isEmployeeDashboard
    ? { total: 0, text: "" }
    : getSharedDashboardImportSummary();
  const outboxPaths = isEmployeeDashboard ? [] : getDashboardSharedOutboxPaths();
  const labels = {
    loading: "Checking",
    setup: "Setup needed",
    importing: "Importing",
    saving: "Saving",
    saved: isEmployeeDashboard ? "Loaded" : "Saved",
    conflict: "Conflict",
    offline: "Offline",
  };
  const showImport = !isEmployeeDashboard
    && !dashboardSharedState.initialized
    && ["setup", "offline"].includes(dashboardSharedSyncStatus)
    && importSummary.total > 0;
  const showConflictRecovery = !isEmployeeDashboard
    && dashboardSharedState.initialized
    && dashboardSharedSyncStatus === "conflict"
    && outboxPaths.length > 0;
  const showOutboxRetry = !isEmployeeDashboard
    && dashboardSharedState.initialized
    && dashboardSharedSyncStatus === "offline"
    && outboxPaths.length > 0;
  const showBackup = !isEmployeeDashboard;
  panel.dataset.state = dashboardSharedSyncStatus;
  panel.innerHTML = `
    <div>
      <h2>Shared data · ${escapeHtml(labels[dashboardSharedSyncStatus] || "Status")}</h2>
      <p class="sync-status">${escapeHtml(dashboardSharedSyncMessage)}</p>
      ${renderServiceComputerReadiness()}
      ${renderDashboardActivity()}
      ${renderDashboardRestorePreview()}
      ${!isEmployeeDashboard && !dashboardSharedState.initialized ? `
        <p class="sync-status"><strong>Import source:</strong> saved data in this browser (not a live read from the offline service computer).</p>
        ${importSummary.text.split("\n").map((line) => `<p class="sync-status">${escapeHtml(line)}</p>`).join("")}
      ` : ""}
      ${outboxPaths.length ? `
        <p class="sync-status"><strong>${outboxPaths.length} local area${outboxPaths.length === 1 ? "" : "s"} awaiting shared sync.</strong></p>
      ` : ""}
      ${!dashboardSharedOutboxDurable ? `
        <p class="sync-status"><strong>Browser storage could not preserve the pending shared-data backup. Keep this page open and record the edit before reloading.</strong></p>
      ` : ""}
      ${!dashboardSharedLocalCacheDurable ? `
        <p class="sync-status"><strong>This browser could not refresh its normal offline cache.</strong> Shared data and the recovery queue remain separate; reconnect and reload before relying on this device offline.</p>
      ` : ""}
    </div>
    ${showImport || showConflictRecovery || showOutboxRetry || showBackup ? `
      <div class="sync-actions">
        ${showBackup ? `
          <button class="ghost-button" id="download-dashboard-backup" type="button"${dashboardBackupRunning ? " disabled" : ""}>
            ${dashboardBackupRunning ? "Creating backup..." : "Download backup"}
          </button>
          <label class="backup-restore-control" for="validate-dashboard-backup">
            <span>Validate backup</span>
            <input id="validate-dashboard-backup" type="file" accept="application/json,.json">
          </label>
        ` : ""}
        ${showImport ? `
          <button class="primary-button" id="initialize-dashboard-shared-state" type="button">
            Import this browser's saved setup
          </button>
        ` : ""}
        ${showOutboxRetry ? `
          <button class="primary-button" id="retry-dashboard-shared-state" type="button">
            Retry shared sync
          </button>
        ` : ""}
        ${showConflictRecovery ? `
          <button class="primary-button" id="publish-dashboard-local-state" type="button">
            Publish local version
          </button>
          <button class="ghost-button" id="discard-dashboard-local-state" type="button">
            Use shared version
          </button>
        ` : ""}
      </div>
    ` : ""}
  `;
  panel.querySelector("#initialize-dashboard-shared-state")
    ?.addEventListener("click", initializeSharedDashboardState);
  panel.querySelector("#retry-dashboard-shared-state")
    ?.addEventListener("click", retryDashboardSharedOutbox);
  panel.querySelector("#publish-dashboard-local-state")
    ?.addEventListener("click", forcePublishDashboardSharedOutbox);
  panel.querySelector("#discard-dashboard-local-state")
    ?.addEventListener("click", discardDashboardSharedOutbox);
  panel.querySelector("#download-dashboard-backup")
    ?.addEventListener("click", downloadDashboardBackup);
  panel.querySelector("#validate-dashboard-backup")
    ?.addEventListener("change", validateDashboardBackupFile);
}

function renderDashboardRestorePreview() {
  if (isEmployeeDashboard) return "";
  const preview = dashboardRestorePreview;
  return `
    <div class="dashboard-restore-preview">
      <p class="sync-status"><strong>Backup restore guard:</strong> ${escapeHtml(dashboardRestoreMessage)}</p>
      ${preview ? `<p class="sync-status">Valid file created ${escapeHtml(formatUpdatedAt(preview.createdAt))}. Includes: ${escapeHtml(preview.areas.join(", "))}. Current shared data has not been changed.</p>` : ""}
    </div>
  `;
}

async function validateDashboardBackupFile(event) {
  const file = event.currentTarget?.files?.[0];
  if (!file) return;
  dashboardRestorePreview = null;
  dashboardRestoreMessage = "Checking backup file locally...";
  renderDashboardSharedStateStatus();
  try {
    if (file.size > 10 * 1024 * 1024) throw new Error("Backup files must be 10 MB or smaller.");
    const backup = JSON.parse(await file.text());
    if (backup?.format !== "on-par-dashboard-backup" || Number(backup?.version) !== 1) {
      throw new Error("This is not a supported On Par dashboard backup.");
    }
    const areas = [
      backup.dashboard?.data ? "Dashboard setup" : "",
      backup.inventory?.data ? "Inventory" : "",
      backup.weeklyUsage?.data ? "Weekly Usage" : "",
      backup.kegLevels?.data ? "Keg Levels" : "",
    ].filter(Boolean);
    if (!areas.length) throw new Error("The backup does not contain any recognized shared dashboard areas.");
    dashboardRestorePreview = { createdAt: backup.createdAt || "", areas };
    dashboardRestoreMessage = "Backup is valid. Review the included areas above before asking to restore it; restore is intentionally not automatic.";
  } catch (error) {
    dashboardRestoreMessage = `Backup was not accepted: ${error.message || "invalid JSON file."}`;
  } finally {
    event.currentTarget.value = "";
    renderDashboardSharedStateStatus();
  }
}

function setDashboardSharedSyncStatus(status, message) {
  dashboardSharedSyncStatus = status;
  dashboardSharedSyncMessage = message;
  renderDashboardSharedStateStatus();
}

async function loadDashboardActivity() {
  if (isEmployeeDashboard) return;
  try {
    const { response, result } = await requestOperationalSharedJson("/api/dashboard-activity", {
      headers: { Accept: "application/json" },
    });
    if (!response.ok || !Array.isArray(result)) throw new Error(result?.error || "Shared change history is unavailable.");
    dashboardActivity = result;
    dashboardActivityMessage = result.length
      ? "Most recent shared changes. Activity begins after this update is installed."
      : "No shared changes have been recorded yet. Activity begins after this update is installed.";
  } catch (error) {
    dashboardActivity = [];
    dashboardActivityMessage = `Shared change history is unavailable: ${error.message || "could not load activity."}`;
  }
}

function getDashboardSharedUnavailableMessage(error, localChangeMessage) {
  const detail = clean(error?.message);
  if (/supabase.*not configured|not configured.*supabase|shared dashboard storage is not configured/i.test(detail)) {
    return `Shared database (Supabase) is not configured. ${localChangeMessage}`;
  }
  return `Shared sync is unavailable. ${localChangeMessage}`;
}

async function requestDashboardSharedState(method = "GET", body = null) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), DASHBOARD_STATE_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch("/api/dashboard-state", {
      method,
      cache: "no-store",
      credentials: "same-origin",
      headers: body
        ? { Accept: "application/json", "Content-Type": "application/json" }
        : { Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const result = await parseJsonResponse(response);
    if (response.status === 409) {
      const conflictState = result.state || result.currentState;
      if (conflictState) {
        return {
          conflict: true,
          state: normalizeDashboardSharedState(conflictState),
        };
      }
      const canonical = await requestDashboardSharedState("GET");
      return {
        conflict: true,
        state: canonical.state,
      };
    }
    const responseState = result.state
      || (isPlainDashboardRecord(result.data) && Number.isSafeInteger(Number(result.revision)) ? result : null);
    if (!response.ok || result.ok === false || !responseState) {
      throw new Error(result.error || `Shared dashboard request failed (${response.status}).`);
    }
    return {
      conflict: false,
      state: normalizeDashboardSharedState(responseState),
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

async function requestSharedBackupSlice(path, label) {
  const response = await fetch(path, {
    cache: "no-store",
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  const result = await parseJsonResponse(response);
  if (!response.ok) throw new Error(result?.error || `Could not include ${label} in the backup.`);
  return result;
}

function getBackupFilenameTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function downloadJsonFile(filename, payload) {
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function downloadDashboardBackup() {
  if (dashboardBackupRunning || isEmployeeDashboard) return;
  dashboardBackupRunning = true;
  renderDashboardSharedStateStatus();
  try {
    const [dashboard, inventory, weeklyUsage, kegLevels] = await Promise.all([
      requestDashboardSharedState("GET").then((result) => result.state),
      requestSharedBackupSlice("/api/inventory-state", "Inventory"),
      requestSharedBackupSlice("/api/weekly-usage-state", "Weekly Usage"),
      requestSharedBackupSlice("/api/keg-par-agent", "Keg Levels"),
    ]);
    downloadJsonFile(`on-par-dashboard-backup-${getBackupFilenameTimestamp()}.json`, {
      format: "on-par-dashboard-backup",
      version: 1,
      createdAt: new Date().toISOString(),
      dashboard,
      inventory,
      weeklyUsage,
      kegLevels,
    });
    setDashboardSharedSyncStatus("saved", "Backup downloaded. Keep it somewhere private; it may contain pricing and operational data.");
  } catch (error) {
    setDashboardSharedSyncStatus("offline", `Backup was not created: ${error.message || "shared data could not be loaded."}`);
  } finally {
    dashboardBackupRunning = false;
    renderDashboardSharedStateStatus();
  }
}

function getDashboardSharedFieldLabel(path) {
  return {
    "pricing.ingredientPriceOverrides": "ingredient prices",
    "pricing.kegPriceOverrides": "keg prices",
    "pricing.chargeOverrides": "tap charges",
    "recipes.customRecipes": "custom recipes",
    "recipes.inactiveRecipeIds": "inactive recipes",
    "recipes.editedRecipes": "recipe edits",
    "products.customBeerKegs": "beer products",
    "products.customLiquorTaps": "liquor products",
    "products.pmbPublishQueue": "PMB publishing queue",
    "products.comingSoonItems": "coming-soon products",
    "products.tapReplacementOverrides": "tap replacements",
    "monitoring.ohioComplianceAcknowledgement": "Ohio compliance review status",
    "monitoring.comingSoonFollowUps": "Coming Soon follow-up status",
    "monitoring.prepCarryForwards": "Prep moved to the current week",
  }[path] || path;
}

function getDashboardSharedConflictMessage(paths = getDashboardSharedOutboxPaths()) {
  const labels = paths.map(getDashboardSharedFieldLabel);
  const storageWarning = dashboardSharedOutboxDurable
    ? "Local edits were kept for review"
    : "Local edits are available in this open page, but the browser could not preserve their recovery backup";
  return `${storageWarning} because shared data also changed in: ${labels.join(", ")}. Choose Publish local version to intentionally replace those shared areas, or Use shared version to discard the local edits.`;
}

async function recoverDashboardSharedOutbox(canonicalState) {
  let currentState = normalizeDashboardSharedState(canonicalState);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const reconciliation = reconcileDashboardSharedOutboxWithCanonical(currentState);
    currentState = reconciliation.canonicalState;
    applySharedDashboardState(currentState);

    if (!reconciliation.safePaths.length) {
      return {
        state: currentState,
        conflictPaths: reconciliation.conflictPaths,
      };
    }

    const patch = getDashboardSharedOutboxPatch(reconciliation.safePaths);
    const result = await requestDashboardSharedState("POST", {
      action: "patch",
      expectedRevision: currentState.revision,
      patch,
    });
    if (result.conflict) {
      currentState = result.state;
      continue;
    }

    currentState = result.state;
    clearCommittedDashboardSharedOutboxFields(
      reconciliation.safePaths,
      patch,
      currentState,
    );
  }

  const finalReconciliation = reconcileDashboardSharedOutboxWithCanonical(currentState);
  applySharedDashboardState(finalReconciliation.canonicalState);
  return {
    state: finalReconciliation.canonicalState,
    conflictPaths: [
      ...new Set([
        ...finalReconciliation.conflictPaths,
        ...finalReconciliation.safePaths,
      ]),
    ],
  };
}

async function retryDashboardSharedOutbox() {
  if (isEmployeeDashboard || !hasDashboardSharedOutbox()) return;
  setDashboardSharedSyncStatus("saving", "Checking whether the saved local edits can be synced safely...");

  try {
    const latest = await requestDashboardSharedState("GET");
    const recovered = await recoverDashboardSharedOutbox(latest.state);
    dashboardSharedWritesPaused = false;
    dashboardSharedWritePauseReason = "";
    const remainingPaths = getDashboardSharedOutboxPaths();
    if (remainingPaths.length) {
      setDashboardSharedSyncStatus(
        "conflict",
        getDashboardSharedConflictMessage(recovered.conflictPaths.length ? recovered.conflictPaths : remainingPaths),
      );
      render();
      return;
    }
    setDashboardSharedSyncStatus(
      "saved",
      `Saved pending local edits to the shared dashboard${recovered.state.updatedAt ? ` at ${formatUpdatedAt(recovered.state.updatedAt)}` : ""}.`,
    );
    render();
  } catch (error) {
    dashboardSharedWritesPaused = true;
    dashboardSharedWritePauseReason = "offline";
    setDashboardSharedSyncStatus(
      "offline",
      getDashboardSharedUnavailableMessage(
        error,
        "Pending edits remain safely stored in this browser and will be checked again before they are published.",
      ),
    );
  }
}

async function forcePublishDashboardSharedOutbox() {
  if (isEmployeeDashboard || !hasDashboardSharedOutbox()) return;
  const paths = getDashboardSharedOutboxPaths();
  if (!confirmDashboardAction(
    "Publish this browser's local version over the conflicting shared areas?",
    paths.map((path) => getDashboardSharedFieldLabel(path)),
    "This intentionally replaces those shared areas for every device.",
  )) return;

  const phrase = window.prompt(
    `Type PUBLISH LOCAL CHANGES to replace the listed shared areas with this browser's local version.`,
  );
  if (clean(phrase) !== "PUBLISH LOCAL CHANGES") {
    setDashboardSharedSyncStatus(
      "conflict",
      "Publish canceled. The local edits remain safely stored for review.",
    );
    return;
  }

  setDashboardSharedSyncStatus("saving", "Publishing the reviewed local version...");
  try {
    const latest = await requestDashboardSharedState("GET");
    const patch = getDashboardSharedOutboxPatch(paths);
    const result = await requestDashboardSharedState("POST", {
      action: "patch",
      expectedRevision: latest.state.revision,
      patch,
    });
    if (result.conflict) {
      applySharedDashboardState(result.state);
      setDashboardSharedSyncStatus(
        "conflict",
        "Shared data changed again while publishing. Local edits were kept; review the latest shared version and choose again.",
      );
      render();
      return;
    }

    clearCommittedDashboardSharedOutboxFields(paths, patch, result.state);
    applySharedDashboardState(result.state);
    dashboardSharedWritesPaused = false;
    dashboardSharedWritePauseReason = "";
    setDashboardSharedSyncStatus(
      hasDashboardSharedOutbox() ? "conflict" : "saved",
      hasDashboardSharedOutbox()
        ? "Some newer local edits are still waiting for review."
        : `Published the reviewed local version${result.state.updatedAt ? ` at ${formatUpdatedAt(result.state.updatedAt)}` : ""}.`,
    );
    render();
  } catch (error) {
    dashboardSharedWritesPaused = true;
    dashboardSharedWritePauseReason = "offline";
    setDashboardSharedSyncStatus(
      "offline",
      getDashboardSharedUnavailableMessage(
        error,
        "The reviewed local edits remain safely stored in this browser.",
      ),
    );
  }
}

async function discardDashboardSharedOutbox() {
  if (isEmployeeDashboard || !hasDashboardSharedOutbox()) return;
  const discardPaths = getDashboardSharedOutboxPaths();
  const discardSnapshot = Object.fromEntries(
    discardPaths.map((path) => [
      path,
      cloneDashboardStateValue(dashboardSharedOutbox.entries[path].desired),
    ]),
  );
  if (!confirmDashboardAction(
    "Discard this browser's unsynced local edits and use the shared version?",
    discardPaths.map((path) => getDashboardSharedFieldLabel(path)),
    "The listed local edits will be removed from this browser.",
  )) return;

  setDashboardSharedSyncStatus("saving", "Loading the shared version...");
  try {
    const latest = await requestDashboardSharedState("GET");
    discardPaths.forEach((path) => {
      if (areDashboardStateValuesEqual(
        dashboardSharedOutbox.entries[path]?.desired,
        discardSnapshot[path],
      )) {
        delete dashboardSharedOutbox.entries[path];
      }
    });
    saveDashboardSharedOutbox();
    applySharedDashboardState(latest.state);
    dashboardSharedWritesPaused = false;
    dashboardSharedWritePauseReason = "";
    setDashboardSharedSyncStatus(
      hasDashboardSharedOutbox() ? "conflict" : "saved",
      hasDashboardSharedOutbox()
        ? "The reviewed local edits were discarded, but newer local edits remain safely stored for review."
        : `Loaded the shared version${latest.state.updatedAt ? ` from ${formatUpdatedAt(latest.state.updatedAt)}` : ""}.`,
    );
    render();
  } catch (error) {
    setDashboardSharedSyncStatus(
      "offline",
      getDashboardSharedUnavailableMessage(
        error,
        "Local edits were not discarded because the shared version could not be loaded.",
      ),
    );
  }
}

async function loadSharedDashboardState() {
  renderDashboardSharedStateStatus();
  try {
    const result = await requestDashboardSharedState();
    dashboardSharedProvisioned = true;
    dashboardSharedState = result.state;
    if (!result.state.initialized) {
      if (isEmployeeDashboard) applyEmployeeSharedRecipeCache();
      const importSummary = isEmployeeDashboard
        ? { total: 0 }
        : getSharedDashboardImportSummary();
      setDashboardSharedSyncStatus(
        "setup",
        isEmployeeDashboard
          ? "Shared setup is waiting for a manager to import the complete service-computer configuration."
          : hasDashboardSharedOutbox()
            ? "Shared setup is not initialized. Local drafts are safely stored here for review; they will not auto-publish when another device initializes shared data."
            : importSummary.total
              ? "Shared setup is not initialized. Because the service computer is offline, wait and import from that computer unless this browser has the complete saved setup."
              : "Shared setup is not initialized. This authoritative browser has no saved non-default configuration; review setup to initialize the official bundled defaults.",
      );
      return;
    }

    if (!isEmployeeDashboard && hasDashboardSharedOutbox()) {
      const recovered = await recoverDashboardSharedOutbox(result.state);
      dashboardSharedWritesPaused = false;
      dashboardSharedWritePauseReason = "";
      const remainingPaths = getDashboardSharedOutboxPaths();
      if (remainingPaths.length) {
        setDashboardSharedSyncStatus(
          "conflict",
          getDashboardSharedConflictMessage(
            recovered.conflictPaths.length ? recovered.conflictPaths : remainingPaths,
          ),
        );
      } else {
        setDashboardSharedSyncStatus(
          "saved",
          `Recovered and saved this browser's pending edits${recovered.state.updatedAt ? ` at ${formatUpdatedAt(recovered.state.updatedAt)}` : ""}.`,
        );
      }
      return;
    }

    applySharedDashboardState(result.state);
    dashboardSharedWritesPaused = false;
    dashboardSharedWritePauseReason = "";
    setDashboardSharedSyncStatus(
      "saved",
      isEmployeeDashboard
        ? `Shared configuration loaded${result.state.updatedAt ? ` from ${formatUpdatedAt(result.state.updatedAt)}` : ""}.`
        : `Shared configuration is current${result.state.updatedAt ? ` as of ${formatUpdatedAt(result.state.updatedAt)}` : ""}.`,
    );
  } catch (error) {
    dashboardSharedProvisioned = false;
    if (isEmployeeDashboard) {
      applyEmployeeSharedRecipeCache();
      setDashboardSharedSyncStatus(
        "offline",
        getDashboardSharedUnavailableMessage(
          error,
          "Showing the last cached staff recipes on this device. Staff access is read-only; ask a manager to reconnect shared data for updates.",
        ),
      );
      return;
    }
    setDashboardSharedSyncStatus(
      "offline",
      getDashboardSharedUnavailableMessage(
        error,
        hasDashboardSharedOutbox()
          ? "Pending edits remain safely stored in this browser and will be checked against shared data before any retry."
          : "This browser can still be used. New shared edits will be stored locally and checked before they are published.",
      ),
    );
  }
}

async function initializeSharedDashboardState() {
  if (isEmployeeDashboard || dashboardSharedState.initialized) return;
  const importData = getSharedDashboardImportSnapshot();
  const importSummary = getSharedDashboardImportSummary(importData);
  const usesBundledDefaults = importSummary.total === 0;

  if (!confirmDashboardAction(
    usesBundledDefaults
      ? "Initialize the official shared dashboard setup with this release's bundled defaults?"
      : "Make this browser's saved dashboard setup the official shared version?",
    usesBundledDefaults
      ? [
          "Source: the bundled recipes, prices, products, and tap mappings in this release.",
          "This browser has no saved non-default overrides, so shared storage will start with the official bundled configuration.",
          "Future owner edits will then sync normally across devices.",
        ]
      : [
          "Source: saved local data in this browser (not a live read from the service computer).",
          importSummary.text,
          "Only continue if this browser already has the complete configuration.",
        ],
    "Only continue on the authoritative service computer after confirming the displayed setup is correct.",
  )) return;

  const phrase = window.prompt(
    `Type ${SHARED_DASHBOARD_IMPORT_PHRASE} to confirm that this browser contains the complete service-computer setup.`,
  );
  if (clean(phrase) !== SHARED_DASHBOARD_IMPORT_PHRASE) {
    setDashboardSharedSyncStatus(
      "setup",
      "Import canceled. Shared setup remains uninitialized and this browser's saved data was not published.",
    );
    return;
  }

  const importSnapshotStored = stageDashboardSharedOutbox(
    importData,
    SHARED_DASHBOARD_FIELD_PATHS,
    { requiresReview: true },
  );
  if (!importSnapshotStored) {
    setDashboardSharedSyncStatus(
      "offline",
      "Import paused because the browser could not preserve a recovery copy of this setup. Free browser storage, reload, and review the import again.",
    );
    return;
  }
  setDashboardSharedSyncStatus("importing", "Importing this browser's saved configuration...");
  try {
    const result = await requestDashboardSharedState("POST", {
      action: "initialize",
      expectedRevision: 0,
      data: importData,
    });
    if (result.conflict) {
      applySharedDashboardState(result.state);
      setDashboardSharedSyncStatus(
        "conflict",
        hasDashboardSharedOutbox()
          ? "Another device completed shared setup first. Local drafts were retained for review and were not allowed to overwrite its shared version."
          : "Another device completed shared setup first. Its shared configuration has been loaded here.",
      );
      render();
      return;
    }

    clearCommittedDashboardSharedOutboxFields(
      getDashboardSharedOutboxPaths(),
      importData,
      result.state,
    );
    applySharedDashboardState(result.state);
    dashboardSharedWritesPaused = false;
    dashboardSharedWritePauseReason = "";
    const remainingPaths = getDashboardSharedOutboxPaths();
    setDashboardSharedSyncStatus(
      remainingPaths.length ? "conflict" : "saved",
      remainingPaths.length
        ? "Shared setup was initialized, but newer local edits remain safely stored for review."
        : `Shared setup imported and saved${result.state.updatedAt ? ` at ${formatUpdatedAt(result.state.updatedAt)}` : ""}.`,
    );
    render();
  } catch (error) {
    setDashboardSharedSyncStatus(
      "offline",
      getDashboardSharedUnavailableMessage(
        error,
        "Nothing was imported; this browser's saved configuration is still local.",
      ),
    );
  }
}

function scheduleSharedDashboardStateSync(...slices) {
  if (isEmployeeDashboard) return;

  slices
    .filter((slice) => [
      "pricing.ingredientPriceOverrides",
      "pricing.kegPriceOverrides",
      "pricing.chargeOverrides",
      "recipes.customRecipes",
      "recipes.inactiveRecipeIds",
      "recipes.editedRecipes",
      "products.customBeerKegs",
      "products.customLiquorTaps",
      "products.pmbPublishQueue",
      "products.comingSoonItems",
      "products.tapReplacementOverrides",
      "monitoring.ohioComplianceAcknowledgement",
      "monitoring.comingSoonFollowUps",
    "monitoring.prepCarryForwards",
    ].includes(slice))
    .forEach((slice) => dashboardSharedPendingSlices.add(slice));
  if (dashboardSharedPatchScheduled) return;

  dashboardSharedPatchScheduled = true;
  queueMicrotask(() => {
    dashboardSharedPatchScheduled = false;
    const pendingSlices = [...dashboardSharedPendingSlices];
    dashboardSharedPendingSlices.clear();
    if (!pendingSlices.length) return;

    const patch = getSharedDashboardPatch(pendingSlices);
    if (!dashboardSharedState.initialized) {
      const draftStored = stageDashboardSharedOutbox(
        patch,
        pendingSlices,
        { requiresReview: true },
      );
      if (!draftStored) {
        setDashboardSharedSyncStatus(
          "offline",
          "This draft could not be backed up in browser storage. Keep this page open and record the change before reloading.",
        );
      } else if (!hasDashboardSharedOutbox()) {
        setDashboardSharedSyncStatus(
          "setup",
          "Shared setup is not initialized, and this browser has no unpublished local drafts.",
        );
      } else if (dashboardSharedSyncStatus !== "offline") {
        setDashboardSharedSyncStatus(
          "setup",
          "Shared setup is not initialized. This local draft is durably stored for review and will not auto-publish when shared setup is initialized elsewhere.",
        );
      } else {
        renderDashboardSharedStateStatus();
      }
      return;
    }

    enqueueSharedDashboardPatch(patch, pendingSlices);
  });
}

function enqueueSharedDashboardPatch(patch, touchedFields) {
  const generation = ++dashboardSharedMutationGeneration;
  const optimisticBase = dashboardSharedOptimisticState || dashboardSharedState;
  const baseValues = getSharedDashboardBaseValues(optimisticBase, touchedFields);
  const outboxStored = stageDashboardSharedOutbox(patch, touchedFields);
  dashboardSharedOptimisticState = mergeSharedDashboardPatchIntoState(optimisticBase, patch);
  const requiresReview = touchedFields.some(
    (path) => dashboardSharedOutbox.entries[path]?.requiresReview,
  );
  if (requiresReview) {
    setDashboardSharedSyncStatus(
      outboxStored ? "conflict" : "offline",
      outboxStored
        ? "This area contains a local draft created before shared setup was initialized. Review it and choose whether to publish the local or shared version."
        : "This draft needs review, but the browser could not preserve its recovery backup. Keep this page open and record the change before reloading.",
    );
    return;
  }
  setDashboardSharedSyncStatus("saving", "Saving this change to the shared dashboard...");
  dashboardSharedPatchQueue = dashboardSharedPatchQueue
    .then(() => persistSharedDashboardPatch(patch, touchedFields, baseValues, generation))
    .catch(() => {});
}

async function persistSharedDashboardPatch(patch, touchedFields, baseValues, generation) {
  let conflictFound = false;

  try {
    if (dashboardSharedWritesPaused) {
      if (generation === dashboardSharedMutationGeneration) {
        setDashboardSharedSyncStatus(
          dashboardSharedWritePauseReason === "conflict" ? "conflict" : "offline",
          dashboardSharedWritePauseReason === "conflict"
            ? dashboardSharedOutboxDurable
              ? "Another manager changed this same area while you were editing. Your local edits remain safely stored for explicit review."
              : "Another manager changed this same area, and the browser could not preserve the local recovery backup. Keep this page open and record the edit before reloading."
            : dashboardSharedOutboxDurable
              ? "Shared sync is paused after a connection error. Pending edits are safely stored in this browser; use Retry shared sync when the connection returns."
              : "Shared sync is paused and the browser could not preserve the pending backup. Keep this page open and record the edit before reloading.",
        );
      }
      return;
    }

    if (hasSharedDashboardFieldConflict(dashboardSharedState, baseValues, touchedFields)) {
      if (generation === dashboardSharedMutationGeneration) {
        applySharedDashboardState(dashboardSharedState);
        setDashboardSharedSyncStatus(
          "conflict",
          getDashboardSharedConflictMessage(touchedFields),
        );
        render();
      } else {
        dashboardSharedWritesPaused = true;
        dashboardSharedWritePauseReason = "conflict";
      }
      return;
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await requestDashboardSharedState("POST", {
        action: "patch",
        expectedRevision: dashboardSharedState.revision,
        patch,
      });

      if (result.conflict) {
        conflictFound = true;
        dashboardSharedState = result.state;
        if (!result.state.initialized) {
          if (generation === dashboardSharedMutationGeneration) {
            setDashboardSharedSyncStatus(
              "conflict",
              "Shared setup changed while saving. Your change remains only on this browser.",
            );
          } else {
            dashboardSharedWritesPaused = true;
            dashboardSharedWritePauseReason = "conflict";
          }
          return;
        }
        if (hasSharedDashboardFieldConflict(result.state, baseValues, touchedFields)) {
          if (generation === dashboardSharedMutationGeneration) {
            applySharedDashboardState(result.state);
            setDashboardSharedSyncStatus(
              "conflict",
              getDashboardSharedConflictMessage(touchedFields),
            );
            render();
          } else {
            dashboardSharedWritesPaused = true;
            dashboardSharedWritePauseReason = "conflict";
          }
          return;
        }
        continue;
      }

      dashboardSharedState = result.state;
      clearCommittedDashboardSharedOutboxFields(
        touchedFields,
        patch,
        result.state,
      );
      if (generation === dashboardSharedMutationGeneration) {
        applySharedDashboardState(result.state);
        const remainingPaths = getDashboardSharedOutboxPaths();
        setDashboardSharedSyncStatus(
          remainingPaths.length ? "conflict" : "saved",
          remainingPaths.length
            ? getDashboardSharedConflictMessage(remainingPaths)
            : conflictFound
              ? "A newer change was found elsewhere. Your change was safely reapplied to that version and saved."
              : `Saved to the shared dashboard${result.state.updatedAt ? ` at ${formatUpdatedAt(result.state.updatedAt)}` : ""}.`,
        );
        render();
      }
      return;
    }

    if (generation === dashboardSharedMutationGeneration) {
      applySharedDashboardState(dashboardSharedState);
      setDashboardSharedSyncStatus(
        "conflict",
        `The shared dashboard changed repeatedly. ${getDashboardSharedConflictMessage(touchedFields)}`,
      );
      render();
    } else {
      dashboardSharedWritesPaused = true;
      dashboardSharedWritePauseReason = "conflict";
    }
  } catch (error) {
    dashboardSharedWritesPaused = true;
    dashboardSharedWritePauseReason = "offline";
    if (generation === dashboardSharedMutationGeneration) {
      setDashboardSharedSyncStatus(
        "offline",
        getDashboardSharedUnavailableMessage(
          error,
          dashboardSharedOutboxDurable
            ? "Your change was not published to other devices, but it remains safely stored in this browser for a later retry."
            : "Your change was not published, and the browser could not preserve its pending backup. Keep this page open and record the edit before reloading.",
        ),
      );
    }
  }
}

function bindEvents() {
  document.querySelector("#weekly-order-overview")?.addEventListener("click", () => switchTab("weekly-order"));
  bindGlobalSearchEvents();
  bindDashboardDataSearchEvents();
  document.querySelectorAll(".tab-button").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.recipeView) switchRecipeView(button.dataset.recipeView);
      switchTab(button.dataset.tab);
    });
  });
  document.querySelectorAll(".dashboard-menu-item").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.recipeView) switchRecipeView(button.dataset.recipeView);
      switchTab(button.dataset.menuTab);
      button.closest("details")?.removeAttribute("open");
    });
  });
  const menu = document.querySelector(".dashboard-menu");
  if (menu) {
    const closeOutsideMenu = (event) => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener("pointerdown", closeOutsideMenu);
    document.addEventListener("focusin", closeOutsideMenu);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    });
  }
  document.querySelector("#onpar-insights")?.addEventListener("change", (event) => {
    const category = event.target.closest("[data-seller-ranking-category]");
    const wall = event.target.closest("[data-seller-ranking-wall]");
    const listSize = event.target.closest("[data-seller-ranking-list-size]");
    const period = event.target.closest("[data-seller-ranking-period]");
    const metric = event.target.closest("[data-seller-ranking-metric]");
    const includeOldTaps = event.target.closest("[data-seller-ranking-old-taps]");
    if (includeOldTaps) sellerRankingIncludeOldTaps = includeOldTaps.checked;
    if (category) {
      sellerRankingCategory = clean(category.value).toLowerCase() || "all";
    }
    if (wall) {
      sellerRankingWall = clean(wall.value).toLowerCase() || "main";
    }
    if (listSize) sellerRankingListSize = Math.max(3, Math.min(25, Math.floor(toNumber(listSize.value) || 5)));
    if (period) sellerRankingPeriod = clean(period.value).toLowerCase() || "six-weeks";
    if (metric) {
      const selectedMetric = clean(metric.value).toLowerCase();
      sellerRankingMetric = ["profit", "margin"].includes(selectedMetric) ? selectedMetric : "volume";
    }
    renderOnParInsights();
  });
  tapPrintWorkspace?.addEventListener("click", (event) => {
    const wallButton = event.target.closest("[data-tap-print-wall]");
    if (wallButton) {
      activeTapPrintWall = clean(wallButton.dataset.tapPrintWall).toLowerCase() || "main";
      renderTapPrintWorkspace();
      return;
    }
    const printButton = event.target.closest("[data-print-tap-wall]");
    if (printButton) printTapWallSheet(printButton.dataset.printTapWall);
  });
  recipeViewButtons.forEach((button) => {
    button.addEventListener("click", () => switchRecipeView(button.dataset.recipeView));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const currentIndex = recipeViewButtons.indexOf(button);
      const nextIndex = event.key === "Home"
        ? 0
        : event.key === "End"
          ? recipeViewButtons.length - 1
          : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + recipeViewButtons.length)
            % recipeViewButtons.length;
      switchRecipeView(recipeViewButtons[nextIndex]?.dataset.recipeView, { focus: true });
    });
  });
    dashboardOverview?.addEventListener("click", (event) => {
    const complianceReview = event.target.closest("[data-ohio-compliance-reviewed]");
    if (complianceReview) {
      acknowledgeOhioComplianceWatch();
        return;
      }
      const shortageReview = event.target.closest("[data-shortage-review]");
      if (shortageReview) {
        let itemIds = [];
        try {
          itemIds = JSON.parse(decodeURIComponent(shortageReview.dataset.shortageItemIds || ""));
        } catch {
          itemIds = [];
        }
        void saveDeliveryShortageReview(shortageReview.dataset.shortageReview, itemIds);
        return;
      }
      const target = event.target.closest("[data-dashboard-target]");
    if (!target) return;
    const comingSoonContact = clean(target.dataset.dashboardTarget)
      .match(/^coming-soon-contact:(\d+)$/i);
    if (clean(target.dataset.dashboardTarget).startsWith("prep-carried-forward:")) {
      const snapshotId = decodeURIComponent(target.dataset.dashboardTarget.slice("prep-carried-forward:".length));
      const current = getCurrentMondayInventorySnapshot(inventoryHistory, new Date());
      if (!current?.id || current.id === snapshotId) return;
      prepCarryForwards = { ...prepCarryForwards, [snapshotId]: {
        fromSnapshotId: snapshotId, toSnapshotId: current.id,
        acknowledgedAt: new Date().toISOString(),
        acknowledgedBy: clean(globalThis.onParDashboardIdentity?.name) || "Manager",
      } };
      scheduleSharedDashboardStateSync("monitoring.prepCarryForwards");
      renderDashboardOverview();
      return;
    }
    const snapshotReview = clean(target.dataset.dashboardTarget).match(/^past-week-checkoffs:(deliveries|cocktails):(.+)$/);
    if (snapshotReview && inventoryHistoryList) {
      const [, section, expectedId] = snapshotReview;
      inventoryHistoryList.dataset.selectedSnapshotId = decodeURIComponent(expectedId);
      switchTab("weekly-snapshots");
      renderInventoryHistory();
      const checklist = inventoryHistoryList.querySelector(`[data-snapshot-section="${section}"]`);
      if (checklist) {
        checklist.open = true;
        checklist.querySelector("summary")?.focus();
      }
      return;
    }
    if (comingSoonContact) {
      acknowledgeComingSoonStarkDraftContact(comingSoonContact[1]);
      return;
    }
    if (target.dataset.mondayRunStep) {
      openMondayRunStep(target.dataset.mondayRunStep, target.dataset.dashboardTarget);
      return;
    }
    if (target.dataset.dashboardTarget === DASHBOARD_OVERVIEW_TARGETS.retrySharedData) {
      target.disabled = true;
      target.textContent = "Checking shared data…";
      void retryFailedSharedReads().finally(renderDashboardOverview);
      return;
    }
    if (target.dataset.dashboardTarget === DASHBOARD_OVERVIEW_TARGETS.sharedDashboardSetup) {
      initializeSharedDashboardState();
      return;
    }
    if (target.dataset.dashboardTarget === DASHBOARD_OVERVIEW_TARGETS.refreshPmb) {
      void runUnifiedPmbRefresh();
      return;
    }
    if (target.dataset.dashboardTarget === "recipes") switchRecipeView("current");
    switchTab(target.dataset.dashboardTarget);
  });
  const handleDashboardPulseChange = (event) => {
    const periodControl = event.target.closest("[data-dashboard-pulse-period]");
    if (periodControl) {
      const nextPeriod = clean(periodControl.value).toLowerCase();
      sellerRankingPeriod = [
        "one-week",
        "four-weeks",
        "six-weeks",
        "eight-weeks",
        "twelve-weeks",
        "fifty-two-weeks",
        "all-time",
      ].includes(nextPeriod)
        ? nextPeriod
        : "six-weeks";
      renderDashboardBeveragePulse();
      void refreshSharedWeeklyUsageForDisplay();
      return;
    }
    const wallFilterControl = event.target.closest("[data-seller-ranking-wall]");
    if (!wallFilterControl) return;
    sellerRankingWall = clean(wallFilterControl.value).toLowerCase() || "main";
    renderDashboardBeveragePulse();
    void refreshSharedWeeklyUsageForDisplay();
  };
  dashboardOverview?.addEventListener("change", handleDashboardPulseChange);
  document.querySelector("#dashboard-guest-favorites")?.addEventListener("change", handleDashboardPulseChange);
  document.querySelector("#dashboard-beverage-pulse")?.addEventListener("change", handleDashboardPulseChange);
  const handleHistoryRefresh = (event) => {
    if (!event.target.closest("[data-dashboard-history-refresh]")) return;
    void refreshSharedWeeklyUsageForDisplay();
  };
  document.querySelector("#dashboard-guest-favorites")?.addEventListener("click", handleHistoryRefresh);
  document.querySelector("#dashboard-beverage-pulse")?.addEventListener("click", handleHistoryRefresh);
  addProductTypeButtons.forEach((button) => {
    button.addEventListener("click", () => switchAddProductType(button.dataset.addProductType));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const currentIndex = addProductTypeButtons.indexOf(button);
      const nextIndex = event.key === "Home"
        ? 0
        : event.key === "End"
          ? addProductTypeButtons.length - 1
          : (currentIndex + (event.key === "ArrowRight" ? 1 : -1) + addProductTypeButtons.length)
            % addProductTypeButtons.length;
      switchAddProductType(addProductTypeButtons[nextIndex]?.dataset.addProductType, { focus: true });
    });
  });

  recipeSearch.addEventListener("input", renderRecipes);
  categoryFilter.addEventListener("change", renderRecipes);
  recipeCoverageAlert?.addEventListener("click", handleRecipeCoverageAction);

  if (isEmployeeDashboard) return;

  oldSearch.addEventListener("input", renderOldRecipes);
  pricingSearch.addEventListener("input", renderPricing);
  customInventoryForm?.addEventListener("submit", addCustomInventoryItem);
  customInventoryCancelButton?.addEventListener("click", resetCustomInventoryForm);
  weeklyUsageRangeInput?.addEventListener("change", () => {
    weeklyUsageHistoryLimit = Math.max(0, toNumber(weeklyUsageRangeInput.value));
    renderWeeklyUsage();
  });
  pullPmbWeeklyUsageButton?.addEventListener("click", runPmbWeeklyUsageSync);
  recipeForm.addEventListener("submit", addCustomRecipe);
  addIngredientRowButton.addEventListener("click", addIngredientRow);
  cancelEditButton.addEventListener("click", resetRecipeForm);
  newRecipeTitleInput?.addEventListener("input", () => {
    syncRecipeCreativeDefaults({ preserveDescription: true, preserveImage: true });
    scheduleRecipeImageLookup();
    syncRecipeBuilderSummary();
  });
  newRecipeCategoryInput?.addEventListener("change", () => {
    syncRecipeCreativeDefaults({ preserveDescription: true, preserveImage: true });
    syncRecipeBuilderSummary();
  });
  document.querySelector("#new-recipe-charge")?.addEventListener("input", syncRecipeBuilderSummary);
  shuffleRecipeImageButton?.addEventListener("click", () => {
    shuffleRecipeLookupImage();
  });
  shuffleRecipeDescriptionButton?.addEventListener("click", () => {
    syncRecipeCreativeDefaults({ forceDescription: true, preserveImage: true });
  });
  pmbProductForm?.addEventListener("submit", addPmbProduct);
  pmbProductKind?.addEventListener("change", syncPmbProductDefaults);
  pmbProductNameInput?.addEventListener("input", () => {
    if (selectedUntappdBeer && clean(pmbProductNameInput.value) !== clean(selectedUntappdBeer.name)) {
      selectedUntappdBeer = null;
    }
    syncPmbProductDefaults();
    scheduleUntappdProductSearch("beer");
  });
  pmbProductKegCostInput?.addEventListener("input", () => syncPmbProductDefaults());
  pmbProductMarginInput?.addEventListener("input", () => syncPmbProductDefaults());
  pmbProductKegOzInput?.addEventListener("change", () => syncPmbProductDefaults());
  liquorProductForm?.addEventListener("submit", addLiquorProduct);
  liquorProductNameInput?.addEventListener("input", () => {
    if (selectedUntappdLiquor && clean(liquorProductNameInput.value) !== clean(selectedUntappdLiquor.name)) {
      selectedUntappdLiquor = null;
    }
    scheduleUntappdProductSearch("liquor");
  });
  checkPmbQueueConnectionButton?.addEventListener("click", () => {
    checkPmbQueueConnection();
  });
  pmbPublishQueueList?.addEventListener("click", handlePmbPublishQueueAction);
  beerUntappdResults?.addEventListener("click", (event) => selectUntappdSearchResult(event, "beer"));
  liquorUntappdResults?.addEventListener("click", (event) => selectUntappdSearchResult(event, "liquor"));
  shufflePmbProductImageButton?.addEventListener("click", () => {
    shuffleBeerLookupImage();
  });
  shufflePmbProductDescriptionButton?.addEventListener("click", () => {
    shuffleBeerLookupDescription();
  });
  clearKegPricesButton?.addEventListener("click", () => {
    if (!confirmDashboardAction(
      "Clear every keg-cost override?",
      [`${Object.keys(kegPriceOverrides).length} saved keg price entries will be reset.`],
      "This cannot be undone from the dashboard.",
    )) return;
    kegPriceOverrides = {};
    saveKegPriceOverrides();
    render();
  });
  document.addEventListener("keydown", handleEnterKeyNavigation);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") hideUntappdSearchResults();
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".untappd-search-field")) hideUntappdSearchResults();
  });
  window.addEventListener("focus", () => {
    void retryFailedSharedReads();
    void refreshSharedWeeklyUsageForDisplay();
    void refreshWeeklyOrderTracking();
    void refreshDashboardStaffPrepPlan();
    scheduleAutomaticWeeklyUsageRecovery();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    void retryFailedSharedReads();
    void refreshSharedWeeklyUsageForDisplay();
    void refreshWeeklyOrderTracking();
    void refreshDashboardStaffPrepPlan();
    scheduleAutomaticWeeklyUsageRecovery();
  });
  window.addEventListener("online", () => {
    void retryFailedSharedReads();
    scheduleAutomaticWeeklyUsageRecovery({ immediate: true });
  });
  window.addEventListener("onpar:session-restored", () => {
    void retryFailedSharedReads();
    void refreshSharedWeeklyUsageForDisplay();
    void refreshWeeklyOrderTracking();
    void refreshDashboardStaffPrepPlan();
    void runKegLevelSync();
    void runTapPricingSync();
    void refreshTapRepairBriefing();
  });
  void refreshTapRepairBriefing();
  window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    void refreshTapRepairBriefing();
    void refreshDashboardStaffPrepPlan();
    void retryFailedSharedReads();
    void refreshSharedWeeklyUsageForDisplay();
    scheduleAutomaticWeeklyUsageRecovery();
  }, DASHBOARD_BACKGROUND_REFRESH_MS);
}

function keepSellerRankingFiltersCompatible({ categoryChanged = false, wallChanged = false } = {}) {
  if (categoryChanged) {
    if (sellerRankingCategory === "liquor" && sellerRankingWall === "main") sellerRankingWall = "patio";
    if (["beer", "cocktail"].includes(sellerRankingCategory) && sellerRankingWall === "patio") sellerRankingWall = "main";
    return;
  }
  if (!wallChanged) return;
  if (sellerRankingWall === "patio" && ["beer", "cocktail"].includes(sellerRankingCategory)) {
    sellerRankingCategory = "liquor";
  } else if (sellerRankingWall === "main" && sellerRankingCategory === "liquor") {
    sellerRankingCategory = "all";
  }
}

function switchAddProductType(productType, { focus = false } = {}) {
  const nextType = ["cocktail", "beer", "liquor"].includes(productType) ? productType : "cocktail";
  activeAddProductType = nextType;

  addProductTypeButtons.forEach((button) => {
    const isActive = button.dataset.addProductType === nextType;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-selected", String(isActive));
    button.tabIndex = isActive ? 0 : -1;
    if (isActive && focus) button.focus();
  });

  addProductForms.forEach((form) => {
    form.hidden = form.dataset.addProductForm !== nextType;
  });
}

function switchRecipeView(viewName, { focus = false } = {}) {
  const nextView = viewName === "old" ? "old" : "current";
  activeRecipeView = nextView;

  recipeViewButtons.forEach((button) => {
    const isActive = button.dataset.recipeView === nextView;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-selected", String(isActive));
    button.tabIndex = isActive ? 0 : -1;
    if (isActive && focus) button.focus();
  });

  if (currentRecipesView) currentRecipesView.hidden = nextView !== "current";
  if (oldRecipesView) oldRecipesView.hidden = nextView !== "old";
}

function confirmDashboardAction(title, details = [], warning = "") {
  const message = [
    title,
    "",
    ...details.filter(Boolean),
    warning ? `\n${warning}` : "",
  ].join("\n");
  return window.confirm(message);
}

function switchTab(tabName) {
  if (tabName === "search") {
    dashboardDataSearchInput?.scrollIntoView({ block: "center" });
    dashboardDataSearchInput?.focus();
    return;
  }
  const requestedTab = tabName === "operations" ? "keg-levels" : tabName;
  const isMenuTab = MENU_TAB_NAMES.includes(requestedTab);

  document.querySelectorAll(".tab-button").forEach((button) => {
    const isActive = requestedTab === "weekly-plan" ? button.dataset.tab === "weekly-order" : button.dataset.tab === requestedTab;
    button.classList.toggle("is-active", isActive);
  });

  document.querySelector(".dashboard-menu-trigger")?.classList.toggle("is-active", isMenuTab);
  document.querySelectorAll(".dashboard-menu-item").forEach((button) => {
    const isActive = button.dataset.menuTab === requestedTab;
    button.classList.toggle("is-active", isActive);
    if (isActive) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });

  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.toggle("is-active", panel.id === `${requestedTab}-panel`);
  });

  if (!isEmployeeDashboard && ["weekly-usage", "performance", "insights"].includes(requestedTab) && !weeklyUsageSyncAttempted) {
    runPmbWeeklyUsageSync({ automatic: true });
  }
  if (!isEmployeeDashboard && ["weekly-order", "weekly-plan", "keg-levels", "ingredients", "inventory"].includes(requestedTab) && !kegSyncAttempted) {
    runKegLevelSync();
  }
  if (!isEmployeeDashboard && ["keg-levels", "pricing", "ingredients"].includes(requestedTab) && !tapPricingSyncAttempted) {
    runTapPricingSync();
  }
  if (requestedTab === "dashboard") renderDashboardOverview();
  if (requestedTab === "weekly-order") openWeeklyOrder();
  if (requestedTab === "insights") renderDashboardBeveragePulse();
  if (requestedTab === "print") renderTapPrintWorkspace();
}

function render() {
  ingredients = buildIngredientCatalog(getActiveRecipes());
  kegPricingItems = buildKegPricingCatalog(kegWallItems, getCurrentKegPricingTapItems());
  syncInventoryItemCatalogLinks();
  renderStats();
  renderRecipes();
  renderPricing();
  renderIngredients();
  renderInventory();
  renderKegLevels();
  renderWeeklyUsage();
  renderOldRecipes();
  renderPmbPublishQueue();
  renderDashboardOverview();
  renderTapPrintWorkspace();
  renderDashboardDataSearch();
  renderOnParInsights();
  refreshGlobalSearchIndex();
}

function renderEmployeeDashboard() {
  ingredients = buildIngredientCatalog(getActiveRecipes());
  renderStats();
  renderRecipes();
}

function bindGlobalSearchEvents() {
  if (!globalSearchTrigger || !globalSearchDialog || !globalSearchInput || !globalSearchResults) return;

  globalSearchTrigger.addEventListener("click", openGlobalSearch);
  globalSearchClose?.addEventListener("click", () => {
    closeGlobalSearch();
    globalSearchTrigger?.focus();
  });
  globalSearchInput.addEventListener("input", renderGlobalSearchResults);
  globalSearchInput.addEventListener("keydown", handleGlobalSearchKeydown);
  globalSearchResults.addEventListener("click", (event) => {
    const resultButton = event.target.closest("[data-global-search-result]");
    if (!resultButton) return;
    activateGlobalSearchResult(visibleGlobalSearchResults[toNumber(resultButton.dataset.globalSearchResult)]);
  });
  globalSearchDialog.addEventListener("click", (event) => {
    if (event.target === globalSearchDialog) {
      closeGlobalSearch();
      globalSearchTrigger?.focus();
    }
  });
  globalSearchDialog.addEventListener("close", () => {
    globalSearchInput.value = "";
    activeGlobalSearchResultIndex = -1;
    if (document.activeElement === document.body) globalSearchTrigger?.focus();
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (globalSearchDialog.open) {
        closeGlobalSearch();
        globalSearchTrigger?.focus();
      } else {
        openGlobalSearch();
      }
    }
  });
}

function setHeaderSearchResultsVisible(visible) {
  if (!visible) dashboardAiController?.abort();
  const results = document.querySelector("#header-search-results");
  if (results) results.hidden = !visible;
  dashboardDataSearchInput?.setAttribute("aria-expanded", String(visible));
}

function bindDashboardDataSearchEvents() {
  let searchDebounce;
  document.querySelector("#header-search-close")?.addEventListener("click", () => {
    window.clearTimeout(searchDebounce);
    setHeaderSearchResultsVisible(false);
    dashboardDataSearchInput?.focus();
  });
  dashboardDataSearchInput?.addEventListener("input", () => {
    dashboardAiController?.abort();
    window.clearTimeout(searchDebounce);
    if (!clean(dashboardDataSearchInput.value)) {
      setHeaderSearchResultsVisible(false);
      dashboardDataSearchFeedback.textContent = "";
      dashboardDataSearchResults.innerHTML = "";
    } else {
      searchDebounce = window.setTimeout(() => renderDashboardDataSearch({ submitted: true }), 220);
    }
  });
  document.querySelector(".header-search")?.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const buttons = [...(dashboardDataSearchResults?.querySelectorAll("button") || [])];
      if (!buttons.length) return;
      event.preventDefault();
      const index = buttons.indexOf(document.activeElement);
      buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      return;
    }
    if (event.key !== "Escape") return;
    window.clearTimeout(searchDebounce);
    event.preventDefault();
    setHeaderSearchResultsVisible(false);
    dashboardDataSearchInput?.focus();
  });
  document.addEventListener("keydown", (event) => {
    if (isEmployeeDashboard || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
    event.preventDefault();
    dashboardDataSearchInput?.scrollIntoView({ block: "center" });
    dashboardDataSearchInput?.focus();
  });
  dashboardDataSearchForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    window.clearTimeout(searchDebounce);
    void runLocalAiDashboardSearch();
  });
  dashboardDataSearchResults?.addEventListener("click", (event) => {
    const example = event.target.closest("[data-search-example]");
    if (example) {
      dashboardDataSearchInput.value = example.dataset.searchExample;
      window.clearTimeout(searchDebounce);
      void runLocalAiDashboardSearch();
      return;
    }
    const quickLink = event.target.closest("[data-header-search-item]");
    if (quickLink) {
      setHeaderSearchResultsVisible(false);
      activateGlobalSearchResult(globalSearchItems.find((item) => item.id === quickLink.dataset.headerSearchItem));
      return;
    }
    const link = event.target.closest("[data-dashboard-data-search-name]");
    if (!link) return;
    setHeaderSearchResultsVisible(false);
    renderWeeklyUsage();
    switchTab("weekly-usage");
  });
}

function getDashboardDataSearchEntryOunces(item, entry) {
  return getWeeklyUsageEntryPouredOz(item, entry, getWeeklyUsageFullOunces);
}

function getDashboardDataSearchPeriod(item, label, entries, sellingPricePerOz, expectedWeeks = entries.length, totalLabel = "Total for selected period") {
  const ounceValues = entries
    .map((entry) => getDashboardDataSearchEntryOunces(item, entry))
    .filter((value) => value !== null);
  if (!ounceValues.length) return null;
  const ounces = ounceValues.reduce((total, value) => total + value, 0) / ounceValues.length;
  const totalOunces = ounceValues.reduce((total, value) => total + value, 0);
  return {
    label,
    totalLabel,
    partialCoverage: ounceValues.length < expectedWeeks,
    totals: {
      ounces: totalOunces,
      dollars: totalOunces === 0 ? 0 : sellingPricePerOz > 0 ? totalOunces * sellingPricePerOz : null,
    },
    ounces,
    dollars: ounces === 0 ? 0 : sellingPricePerOz > 0 ? ounces * sellingPricePerOz : null,
  };
}

function buildDashboardDataSearchItems(requestedIntent = null) {
  const sourceItems = [...weeklyUsageItems, ...weeklyUsageArchivedItems]
    .filter((item) => !isRetiredProduct(item));
  const historyLabels = getWeeklyUsageHistoryHeaders(sourceItems);
  const recentLabels = historyLabels.slice(0, 6);
  const latestLabel = historyLabels[0] || "";

  return sourceItems.map((item, index) => {
    const history = Array.isArray(item.history) ? item.history : [];
    const entriesByLabel = new Map(history.map((entry) => [entry.label, entry]));
    const recentEntries = recentLabels.map((label) => entriesByLabel.get(label)).filter(Boolean);
    const latestEntry = latestLabel ? entriesByLabel.get(latestLabel) : null;
    const sellingPricePerOz = toNumber(getWeeklyUsageItemSellingRate(item).sellingPricePerOz);
    const getSavedWindow = (weekLimit, fallbackLabel) => {
      const labels = historyLabels.slice(0, weekLimit);
      const entries = labels.map((label) => entriesByLabel.get(label)).filter(Boolean);
      const label = entries.length
        ? `${entries.length}-week average`
        : fallbackLabel;
      return getDashboardDataSearchPeriod(item, label, entries, sellingPricePerOz, weekLimit,
        `Total for the last ${weekLimit} saved week${weekLimit === 1 ? "" : "s"}${labels.length ? ` (${labels[labels.length - 1]} through ${labels[0]})` : ""}`);
    };
    const currentOunces = Object.prototype.hasOwnProperty.call(item, "rawOz")
      && Number.isFinite(Number(item.rawOz))
      ? Number(item.rawOz)
      : null;
    const thisWeek = currentOunces === null ? null : {
      label: "This week",
      ounces: currentOunces,
      dollars: currentOunces === 0 ? 0 : sellingPricePerOz > 0 ? currentOunces * sellingPricePerOz : null,
    };

    const result = {
      id: item.archiveId || item.id || `usage-search-${index}`,
      name: clean(item.name) || "Unnamed product",
      tapNumber: toNumber(item.tapNumber) || null,
      wall: getDashboardPulseWall(item) || clean(item.wall).toLowerCase(),
      category: getWeeklyUsagePerformanceCategory(item),
      hidden: item.hidden === true || weeklyUsageArchivedItems.includes(item),
      periods: {
        "this-week": thisWeek,
        "last-week": latestEntry
          ? getDashboardDataSearchPeriod(item, latestLabel, [latestEntry], sellingPricePerOz)
          : null,
        "one-week": getSavedWindow(1, "Latest saved week"),
        "four-weeks": getSavedWindow(4, "Last 4 saved weeks"),
        "six-weeks": getSavedWindow(6, "Last 6 saved weeks"),
        "eight-weeks": getSavedWindow(8, "Last 8 saved weeks"),
        "twelve-weeks": getSavedWindow(12, "Last 12 saved weeks"),
        "all-time": getSavedWindow(historyLabels.length, "All saved history"),
        recent: getDashboardDataSearchPeriod(
          item,
          recentLabels.length ? `Recent ${recentLabels.length}-week average` : "Recent history",
          recentEntries,
          sellingPricePerOz,
        ),
      },
    };
    if (requestedIntent?.weekCount) {
      result.periods[requestedIntent.period] = getSavedWindow(requestedIntent.weekCount, "Requested saved weeks");
    }
    const estimate = getPerformanceEstimatedProfitRate(item);
    result.profitPerOz = estimate.grossProfitPerOz;
    result.sellingPricePerOz = estimate.sellingPricePerOz;
    Object.values(result.periods).forEach((period) => {
      if (!period) return;
      period.profit = period.ounces === 0 ? 0 : estimate.grossProfitPerOz != null ? period.ounces * estimate.grossProfitPerOz : null;
      period.margin = estimate.grossProfitPerOz != null && estimate.sellingPricePerOz > 0
        ? estimate.grossProfitPerOz / estimate.sellingPricePerOz * 100 : null;
      if (period.totals) {
        period.totals.profit = period.totals.ounces === 0 ? 0 : estimate.grossProfitPerOz != null ? period.totals.ounces * estimate.grossProfitPerOz : null;
        period.totals.margin = period.margin;
      }
    });
    return result;
  });
}

async function runLocalAiDashboardSearch() {
  const query = clean(dashboardDataSearchInput?.value);
  if (!query) return renderDashboardDataSearch({ submitted: true });
  dashboardAiController?.abort();
  const controller = new AbortController();
  dashboardAiController = controller;
  let timedOut = false;
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 100000);
  setHeaderSearchResultsVisible(true);
  dashboardDataSearchFeedback.textContent = "Asking the local AI...";
  dashboardDataSearchResults.textContent = "Reading relevant dashboard records. Nothing will be changed.";
  const isCurrent = () => dashboardAiController === controller && clean(dashboardDataSearchInput.value) === query && !controller.signal.aborted;
  try {
    const result = await requestLocalAiAnswer({ question: query, history: dashboardAiHistory,
      getContext: getLocalBeverageQuestionContext, signal: controller.signal });
    if (!isCurrent()) return;
    if (!result) {
      renderDashboardDataSearch({ submitted: true });
      const notice = document.createElement("p");
      notice.className = "header-search-data-note";
      notice.textContent = "Local AI is not enabled yet. This answer uses the regular dashboard search.";
      dashboardDataSearchResults.prepend(notice);
      return;
    }
    dashboardDataSearchFeedback.textContent = "Local AI answer";
    dashboardDataSearchResults.replaceChildren();
    const answer = document.createElement("p");
    answer.style.whiteSpace = "pre-wrap";
    answer.textContent = result.answer;
    const note = document.createElement("p");
    note.className = "header-search-data-note";
    note.textContent = `Computed on the service computer from the dashboard snapshot captured ${formatUpdatedAt(result.capturedAt)}. AI can make mistakes; check the source readings for important decisions.`;
    const sources = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "Data used";
    sources.append(summary);
    for (const source of result.sources || []) {
      const row = document.createElement("p");
      row.textContent = `${source.dataset}: ${source.matchedReadings} matching readings${source.truncated ? "; displayed query results were limited" : ""}. Filters: ${JSON.stringify(source.filters || [])}`;
      sources.append(row);
    }
    dashboardDataSearchResults.append(answer, note, sources);
    dashboardAiHistory = [...dashboardAiHistory, { question: query, answer: result.answer }].slice(-4);
  } catch (failure) {
    if (!isCurrent() && !(timedOut && dashboardAiController === controller && clean(dashboardDataSearchInput.value) === query)) return;
    renderDashboardDataSearch({ submitted: true });
    const notice = document.createElement("p");
    notice.className = "header-search-data-note";
    notice.textContent = `${timedOut ? "The local AI took too long to respond." : failure.message} Showing regular dashboard search instead.`;
    dashboardDataSearchResults.prepend(notice);
  } finally {
    window.clearTimeout(timeout);
    if (dashboardAiController === controller) dashboardAiController = null;
  }
}

function getLocalBeverageQuestionContext() {
  return {
    usage: () => {
      const source = [...weeklyUsageItems, ...weeklyUsageArchivedItems]
        .filter((item) => !isRetiredProduct(item) && !isPricingPlaceholder(item.name));
      return {
        labels: getWeeklyUsageHistoryHeaders(source),
        items: source.map((item) => {
          const estimate = getPerformanceEstimatedProfitRate(item);
          return {
            id: item.archiveId || item.id,
            name: clean(item.name),
            tapNumber: item.tapNumber,
            wall: getDashboardPulseWall(item) || clean(item.wall).toLowerCase(),
            category: getWeeklyUsagePerformanceCategory(item),
            kegOz: getWeeklyUsageFullOunces(item),
            profitPerOz: estimate.grossProfitPerOz,
            sellingPricePerOz: estimate.sellingPricePerOz,
            history: (item.history || []).map((entry) => ({
              label: entry.label,
              ounces: isUsableWeeklyUsageEntry(entry) ? getDashboardDataSearchEntryOunces(item, entry) : null,
            })),
          };
        }),
      };
    },
    inventory: () => ({
      countedAt: inventoryCountedItemsAt,
      state: getInventorySharedOverviewSource(),
      items: getVisibleInventoryItems().map((item) => ({
        ...item,
        physicalCountRequired: !isInventoryCountExcluded(item),
        orderUnits: item.orderingPlan ? getInventoryRoundedOrderQuantity(item) : null,
        orderReason: getInventoryOrderingReason(item),
      })),
    }),
    levels: () => kegWallItems.map((item) => {
      const liveRow = getKegLiveRow(item);
      const name = getKegDisplayBrand(item, liveRow);
      const historyMatches = clean(name).toLowerCase() === clean(liveRow?.name || liveRow?.tapProduct).toLowerCase();
      return {
        name,
        tapNumber: item.tapNumber,
        wall: item.wall,
        fraction: getKegCurrentFraction(item, liveRow),
        ounces: getKegCurrentLevelOz(liveRow, item),
        ...getTapHistoryContext(historyMatches ? { ...liveRow, tapNumber: item.tapNumber } : null),
      };
    }).filter((item) => !isPricingPlaceholder(item.name)),
    recipes: () => getActiveRecipes().map((recipe) => {
      const totals = getRecipeTotals(recipe);
      return {
        name: recipe.title,
        oz: totals.oz,
        cost: totals.cost,
        costComplete: recipe.ingredients.every((item) => !toNumber(item.oz)
          || clean(item.name).toLowerCase() === "water" || getIngredientCost(item).cost > 0),
        abv: totals.abvPercent,
        ingredients: recipe.ingredients.map((item) => ({ name: normalizeIngredientAlias(item.name) || item.name, oz: toNumber(item.oz) })),
      };
    }),
    prices: () => [
      ...ingredients.filter((item) => item.id !== "water" && !isHiddenPricingIngredient(item)).map((item) => {
        const values = getIngredientPriceEditorValues(item);
        const prepared = getPreparedIngredientPurchase(item.id);
        return {
          name: item.name,
          unit: prepared?.priceInputLabel || "package",
          price: values.bottlePrice,
          oz: prepared ? null : item.vendorProduct?.bottleOz || values.bottleOz,
          vendor: item.vendorProduct?.vendor,
          updatedAt: values.updatedAt,
        };
      }),
      ...kegPricingItems.filter((item) => !isPricingPlaceholder(item.name)).map((item) => ({
        name: item.name,
        unit: "keg",
        price: getKegPrice(item),
        oz: getKegPricingOz(item),
        vendor: item.vendor,
        updatedAt: kegPriceOverrides[item.id]?.updatedAt,
      })),
    ],
    health: () => [
      { name: "Inventory", state: getInventorySharedOverviewSource() },
      { name: "Weekly usage", state: getWeeklyUsageSharedOverviewSource() },
      { name: "Keg counts", state: getKegLevelsSharedOverviewSource() },
    ],
  };
}

function renderLocalBeverageAnswer(result) {
  dashboardDataSearchFeedback.textContent = result.title;
  dashboardDataSearchResults.innerHTML = `<section class="header-search-performance"><h3>${escapeHtml(result.title)}</h3><p>${escapeHtml(result.text)}</p>${result.rows.map((row) => `<article class="dashboard-data-search-result"><div><strong>${escapeHtml(row.name)}</strong><p>${escapeHtml(row.text)}</p></div></article>`).join("")}${result.notes.map((note) => `<p class="header-search-data-note">${escapeHtml(note)}</p>`).join("")}</section>`;
}

function renderDashboardQuestionExamples() {
  return BEVERAGE_QUESTION_EXAMPLES.map(([category, examples]) => `<details class="header-search-question-examples"><summary>${escapeHtml(category)}</summary><div class="header-search-examples">${examples.map((example) => `<button type="button" class="mini-button" data-search-example="${escapeHtml(example)}">${escapeHtml(example)}</button>`).join("")}</div></details>`).join("");
}

function renderDashboardDataSearch({ submitted = false } = {}) {
  if (!dashboardDataSearchInput || !dashboardDataSearchResults || !dashboardDataSearchFeedback) return;
  if (submitted) setHeaderSearchResultsVisible(true);
  const query = clean(dashboardDataSearchInput.value);
  const stockQuestion = /\b(?:on hand|in stock|inventory|cabinet|bottles?)\b/i.test(query)
    && !/\b(?:order|buy|reorder|need|enough|cost|price|missing|uncounted|received|saved|save|pending|failed|status|why)\b/i.test(query);
  const localAnswer = stockQuestion ? null : answerLocalBeverageQuestion(query, getLocalBeverageQuestionContext());
  if (localAnswer) {
    renderLocalBeverageAnswer(localAnswer);
    return;
  }
  const inventoryAnswer = answerLocalInventoryQuestion(query, inventoryItems, inventoryCountedItemsAt);
  if (inventoryAnswer) {
    dashboardDataSearchFeedback.textContent = "Answer from saved inventory";
    dashboardDataSearchResults.innerHTML = `<p>${escapeHtml(inventoryAnswer.text)}</p>${inventoryAnswer.rows.map((row) => `<article class="dashboard-data-search-result"><div><strong>${escapeHtml(row.name)}</strong><p>${escapeHtml(row.text)}</p></div></article>`).join("")}`;
    return;
  }
  if (/\bwhat\s+if\b/i.test(query)) {
    renderWhatIfPlan(query);
    return;
  }
  refreshGlobalSearchIndex();
  const quickMatches = query ? searchDashboardItems(globalSearchItems, getConversationalItemQuery(query), { limit: 12 }) : [];
  const quickResults = quickMatches.length ? `<section class="header-search-matches"><h3>Open an item</h3><div class="header-search-match-grid">${quickMatches.map((item) => `<button type="button" class="header-search-match" data-header-search-item="${escapeHtml(item.id)}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.section)}</span><small>${escapeHtml(item.subtitle || "")}</small></button>`).join("")}</div></section>` : "";
  if (!query) {
    dashboardDataSearchFeedback.textContent = "Find products, recipes, inventory, taps, or ask about performance.";
    dashboardDataSearchResults.innerHTML = `<p>Ask about saved usage, comparisons, trends, recipes, pricing, stock, or ordering. Answers stay local and do not change your data.</p>${renderDashboardQuestionExamples()}`;
    return;
  }

  const parsedQuestion = parseDashboardDataQuery(query);
  const search = searchDashboardData(buildDashboardDataSearchItems(parsedQuestion.intent), query);
  const localExplanation = describeDashboardDataSearch(search);
  if (localExplanation) {
    // Queue after the synchronous result markup below, without reopening a closed panel.
    queueMicrotask(() => {
      if (clean(dashboardDataSearchInput.value) !== query) return;
      const explanation = document.createElement("p");
      explanation.className = "dashboard-data-search-explanation";
      explanation.textContent = localExplanation;
      dashboardDataSearchResults.prepend(explanation);
    });
  }
  if (search.status === "needs-clarification") {
    dashboardDataSearchFeedback.textContent = quickMatches.length ? "Matching dashboard items" : "One quick question";
    dashboardDataSearchResults.innerHTML = `${quickResults}<div class="dashboard-data-search-question">${escapeHtml(search.question)}</div>`;
    return;
  }

  dashboardDataSearchFeedback.textContent = search.groups
    ? `Top ${search.groups.top.length} and bottom ${search.groups.bottom.length}`
    : `${quickMatches.length} quick link${quickMatches.length === 1 ? "" : "s"} · ${search.results.length}${search.total > search.results.length ? ` of ${search.total}` : ""} performance result${search.results.length === 1 ? "" : "s"}`;
  if (!search.results.length) {
    dashboardDataSearchResults.innerHTML = `${quickResults}<div class="dashboard-data-search-empty">${quickMatches.length ? "No verified usage matches this question. The item links above are still available." : "I couldn't match this question to verified dashboard data. Include a product, tap, or wall and a saved-week period, or choose an example below."}</div>${renderDashboardQuestionExamples()}`;
    return;
  }

  const renderSearchRows = (rows) => rows.map((item) => {
    const dollarsAvailable = Number.isFinite(Number(item.dollars)) && Number(item.dollars) > 0;
    const primaryValue = search.intent.metric === "margin" ? `${formatNumber(item.value)}% estimated margin`
      : search.intent.metric === "profit" ? `${money(item.value)} estimated profit`
      : search.intent.metric === "dollars"
      ? `${money(item.value)} estimated sales`
      : `${formatNumber(item.value)} oz`;
    const secondaryValue = search.intent.metric === "dollars"
      ? item.ounces === null ? "Sales estimate" : `${formatNumber(item.ounces)} oz poured`
      : dollarsAvailable ? `${money(item.dollars)} estimated sales` : "Sales unavailable";
    const wallLabel = item.wall ? `${normalizeTitle(item.wall)} wall` : "Historical";
    const rankingLabel = item.rankingGroup
      ? `${item.rankingGroup === "top" ? "Top" : "Bottom"} #${formatNumber(item.rankingPosition)}`
      : "";
    return `
      <article class="dashboard-data-search-result">
        <div class="dashboard-data-search-result__identity">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${rankingLabel ? `${escapeHtml(rankingLabel)} · ` : ""}${escapeHtml(wallLabel)} · ${escapeHtml(getWeeklyUsagePerformanceCategoryLabel(item.category))}${item.tapNumber ? ` · Tap ${formatNumber(item.tapNumber)}` : ""}</span>
        </div>
        <div class="dashboard-data-search-result__value">
          <strong>${escapeHtml(primaryValue)}</strong>
          <small>${escapeHtml(item.periodLabel)} · ${escapeHtml(secondaryValue)}</small>
        </div>
        <button class="mini-button" type="button" data-dashboard-data-search-name="${escapeHtml(item.name)}">View in Weekly Usage</button>
      </article>
    `;
  }).join("");
  dashboardDataSearchResults.innerHTML = quickResults + `<section class="header-search-performance"><h3>Usage &amp; performance</h3><p class="header-search-data-note">${search.intent.period === "recent" ? "Period: last six saved weeks. " : ""}Sales and gross profit are estimates from recorded pours and available pricing, not POS totals. ${search.intent.aggregation === "total" ? "Showing recorded totals; missing or unverified weeks are not treated as zero." : "Multi-week results are weekly averages."}</p>` + (search.groups
    ? `<section class="dashboard-data-search-group"><h3>Top ${formatNumber(search.groups.top.length)}</h3>${renderSearchRows(search.groups.top)}</section>
       <section class="dashboard-data-search-group"><h3>Bottom ${formatNumber(search.groups.bottom.length)}</h3>${renderSearchRows(search.groups.bottom)}</section>`
    : renderSearchRows(search.results)) + "</section>";
}

function renderWhatIfPlan(query) {
  if (!dashboardDataSearchFeedback || !dashboardDataSearchResults) return;
  const scenario = buildWhatIfPlan(buildDashboardDataSearchItems(), query);
  if (scenario.status === "needs-clarification") {
    dashboardDataSearchFeedback.textContent = "One quick question";
    dashboardDataSearchResults.innerHTML = `<div class="dashboard-data-search-question">${escapeHtml(scenario.question)}</div>`;
    return;
  }
  if (scenario.status === "no-data") {
    dashboardDataSearchFeedback.textContent = "Preview unavailable";
    dashboardDataSearchResults.innerHTML = `<div class="dashboard-data-search-empty">${escapeHtml(scenario.message)}</div>`;
    return;
  }

  const direction = scenario.changeOz >= 0 ? "+" : "";
  const scope = [
    scenario.intent.wall === "all" ? "All walls" : `${normalizeTitle(scenario.intent.wall)} wall`,
    scenario.intent.category === "all" ? "All drinks" : getWeeklyUsagePerformanceCategoryLabel(scenario.intent.category),
  ].join(" · ");
  dashboardDataSearchFeedback.textContent = "Preview only · no dashboard data changed";
  dashboardDataSearchResults.innerHTML = `
    <section class="what-if-planner__summary">
      <span>${escapeHtml(scope)}</span>
      <strong>${formatNumber(scenario.projectedOz)} oz</strong>
      <small>${escapeHtml(scenario.periodLabel)} · ${direction}${formatNumber(scenario.changeOz)} oz</small>
    </section>
    <div class="what-if-planner__rows">
      ${scenario.rows.slice(0, 6).map((item) => `
        <article>
          <span><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(normalizeTitle(item.wall))}${item.tapNumber ? ` · Tap ${formatNumber(item.tapNumber)}` : ""}</small></span>
          <span><strong>${formatNumber(item.projectedOz)} oz</strong><small>${item.changeOz >= 0 ? "+" : ""}${formatNumber(item.changeOz)} oz</small></span>
        </article>
      `).join("")}
    </div>
    ${scenario.unavailableCount ? `<p class="what-if-planner__note">${formatNumber(scenario.unavailableCount)} item${scenario.unavailableCount === 1 ? "" : "s"} excluded because poured volume was unavailable.</p>` : ""}
  `;
}

function openGlobalSearch() {
  if (!globalSearchDialog || !globalSearchInput) return;
  refreshGlobalSearchIndex();
  renderGlobalSearchResults();
  if (!globalSearchDialog.open) globalSearchDialog.showModal();
  globalSearchInput.focus();
}

function closeGlobalSearch() {
  if (globalSearchDialog?.open) globalSearchDialog.close();
}

function getRecipeGlobalSearchItems(sourceRecipes, { inactive = false } = {}) {
  return sourceRecipes.map((recipe) => ({
    id: `${inactive ? "old-recipe" : "recipe"}:${recipe.id}`,
    kind: inactive ? "old-recipe" : "recipe",
    title: recipe.title,
    subtitle: `${recipe.category} · ${formatBatchLabel(recipe.batch)}`,
    section: inactive ? "Old Recipes" : "Recipes",
    searchText: [
      recipe.category,
      recipe.batch,
      recipe.description,
      ...(recipe.ingredients || []).map((ingredient) => ingredient.name),
    ],
    tab: "recipes",
    recipeView: inactive ? "old" : "current",
    filterId: inactive ? "old-search" : "recipe-search",
    query: recipe.title,
    highlightId: `recipe:${recipe.id}`,
  }));
}

function refreshGlobalSearchIndex() {
  if (isEmployeeDashboard) return;

  const ingredientItems = ingredients
    .filter((ingredient) => ingredient.id !== "water" && !isHiddenPricingIngredient(ingredient))
    .map((ingredient) => ({
      id: `ingredient:${ingredient.id}`,
      kind: "ingredient",
      title: ingredient.name,
      subtitle: ingredient.group || "Ingredient cost",
      section: "Ingredient & Keg Costs",
      searchText: [ingredient.group, ingredient.vendorProduct?.vendor, ingredient.vendorProduct?.productName, ...(ingredient.recipes || [])],
      tab: "ingredients",
      filterId: "ingredient-search",
      query: ingredient.name,
      highlightId: `ingredient:${ingredient.id}`,
    }));

  const kegPriceItems = kegPricingItems.map((item) => ({
    id: `keg-price:${item.id}`,
    kind: "keg-price",
    title: item.name,
    subtitle: [item.vendor, item.tapSummary].filter(Boolean).join(" · ") || "Beer keg cost",
    section: "Ingredient & Keg Costs",
    searchText: [item.wall, item.tapNumber ? `tap ${item.tapNumber}` : "", item.vendor, item.vendorProduct?.productName],
    tab: "ingredients",
    filterId: "ingredient-search",
    query: item.name,
    highlightId: `keg-price:${item.id}`,
  }));

  const inventorySearchItems = inventoryItems
    .filter((item) => !isRetiredProduct(item))
    .map((item) => ({
    id: `inventory:${item.id}`,
    kind: "inventory",
    title: item.name,
    subtitle: item.group || "Inventory",
    section: "Inventory",
    searchText: [item.group, item.vendorProduct?.vendor, item.vendorProduct?.productName, item.orderQuantity > 0 ? "needs order reorder" : ""],
    tab: "inventory",
    filterId: "inventory-search",
    query: item.name,
    highlightId: `inventory:${item.id}`,
  }));

  const tapItems = kegWallItems.map((item) => {
    const liveRow = getKegLiveRow(item);
    const name = getKegDisplayBrand(item, liveRow);
    const itemKey = getKegItemKey(item);
    return {
      id: `tap:${itemKey}`,
      kind: "tap",
      title: name,
      subtitle: `${item.wall} · Tap ${formatNumber(item.tapNumber)}`,
      section: "Keg Levels",
      searchText: [item.type, item.wall, `tap ${item.tapNumber}`, liveRow?.plu, liveRow?.productId],
      tab: "keg-levels",
      highlightId: `tap:${itemKey}`,
    };
  });

  const usageItems = [...weeklyUsageItems, ...weeklyUsageArchivedItems]
    .filter((item) => !isRetiredProduct(item))
    .filter((item) => (item.history || []).length || weeklyUsageItems.includes(item))
    .map((item, index) => ({
      id: `usage:${item.tapNumber || "history"}:${slugify(item.name)}:${index}`,
      kind: "usage",
      title: item.name,
      subtitle: `${item.tapNumber ? `Tap ${item.tapNumber} · ` : ""}${item.wall || "Historical"}`,
      section: "Weekly Usage",
      searchText: [item.type, item.wall, item.replacedBy, item.tapNumber ? `tap ${item.tapNumber}` : ""],
      tab: "weekly-usage",
    }));

  globalSearchItems = [
    ...getRecipeGlobalSearchItems(getActiveRecipes()),
    ...getRecipeGlobalSearchItems(getInactiveRecipes(), { inactive: true }),
    ...ingredientItems,
    ...kegPriceItems,
    ...inventorySearchItems,
    ...tapItems,
    ...usageItems,
  ];
}

function getGlobalSearchKindLabel(kind) {
  return ({
    section: "Open",
    recipe: "Recipe",
    "old-recipe": "Old recipe",
    ingredient: "Ingredient",
    "keg-price": "Keg",
    inventory: "Inventory",
    tap: "Tap",
    usage: "Usage",
  })[kind] || "Result";
}

function renderGlobalSearchResults() {
  if (!globalSearchResults || !globalSearchInput) return;
  visibleGlobalSearchResults = searchDashboardItems(globalSearchItems, globalSearchInput.value, { limit: 14 });
  activeGlobalSearchResultIndex = visibleGlobalSearchResults.length ? 0 : -1;
  if (globalSearchHint) {
    globalSearchHint.textContent = clean(globalSearchInput.value)
      ? `${visibleGlobalSearchResults.length} result${visibleGlobalSearchResults.length === 1 ? "" : "s"}`
      : "";
  }
  globalSearchResults.innerHTML = visibleGlobalSearchResults.length
    ? visibleGlobalSearchResults.map((item, index) => `
        <button
          class="global-search-result${index === activeGlobalSearchResultIndex ? " is-active" : ""}"
          type="button"
          role="option"
          aria-selected="${index === activeGlobalSearchResultIndex}"
          data-global-search-result="${index}"
        >
          <span class="global-search-result__copy">
            <strong>${escapeHtml(item.title)}</strong>
            <small>${escapeHtml(item.subtitle || getGlobalSearchKindLabel(item.kind))}</small>
          </span>
          <span class="global-search-result__section">${escapeHtml(item.section || getGlobalSearchKindLabel(item.kind))}</span>
        </button>
      `).join("")
    : '<div class="global-search-empty">No dashboard items match that search.</div>';
}

function setActiveGlobalSearchResult(nextIndex) {
  if (!visibleGlobalSearchResults.length) return;
  activeGlobalSearchResultIndex = (nextIndex + visibleGlobalSearchResults.length) % visibleGlobalSearchResults.length;
  globalSearchResults.querySelectorAll("[data-global-search-result]").forEach((button, index) => {
    const active = index === activeGlobalSearchResultIndex;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-selected", String(active));
    if (active) button.scrollIntoView({ block: "nearest" });
  });
}

function handleGlobalSearchKeydown(event) {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    setActiveGlobalSearchResult(activeGlobalSearchResultIndex + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    setActiveGlobalSearchResult(activeGlobalSearchResultIndex - 1);
  } else if (event.key === "Enter" && activeGlobalSearchResultIndex >= 0) {
    event.preventDefault();
    activateGlobalSearchResult(visibleGlobalSearchResults[activeGlobalSearchResultIndex]);
  }
}

function highlightGlobalSearchTarget(item) {
  if (!item?.highlightId) return;
  window.requestAnimationFrame(() => {
    const target = item.kind === "recipe" || item.kind === "old-recipe"
      ? [...document.querySelectorAll(".recipe-card")].find((card) => card.dataset.recipeId === item.highlightId.slice(item.highlightId.indexOf(":") + 1))
      : item.kind === "tap"
        ? [...document.querySelectorAll("[data-keg-row-key]")].find((row) => `tap:${row.dataset.kegRowKey}` === item.highlightId)
        : [...document.querySelectorAll("[data-global-search-key]")].find((element) => element.dataset.globalSearchKey === item.highlightId);
    if (!target) return;
    target.classList.remove("global-search-target");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    window.requestAnimationFrame(() => target.classList.add("global-search-target"));
    window.setTimeout(() => target.classList.remove("global-search-target"), 2100);
  });
}

function activateGlobalSearchResult(item) {
  if (!item) return;
  if (item.recipeView) switchRecipeView(item.recipeView);
  if (item.filterId) {
    const input = document.getElementById(item.filterId);
    if (input) {
      input.value = item.query || item.title;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  switchTab(item.tab || "recipes");
  closeGlobalSearch();
  if (item.highlightId) {
    highlightGlobalSearchTarget(item);
  } else {
    window.requestAnimationFrame(() => document.querySelector(`#${item.tab}-panel`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
}

function renderStats() {
  const selectedCategory = categoryFilter.value || "all";
  const activeRecipes = getActiveRecipes().filter((recipe) => (
    selectedCategory === "all"
    || normalizeRecipeCategory(recipe.category) === normalizeRecipeCategory(selectedCategory)
  ));
  const totals = activeRecipes.map(getRecipeTotals);
  const recipeCount = activeRecipes.length;
  const totalCost = sum(totals.map((total) => total.cost));
  const totalOz = sum(totals.map((total) => total.oz));
  const avgCostPerOz = totalOz ? totalCost / totalOz : 0;
  const totalRevenue = sum(activeRecipes.map((recipe) => getRecipePricing(recipe).revenue));
  const avgMargin = totalRevenue ? ((totalRevenue - totalCost) / totalRevenue) * 100 : 0;
  const stats = isEmployeeDashboard
    ? [
        ["Recipes", recipeCount.toLocaleString()],
        ["Spirit groups", new Set(activeRecipes.map((recipe) => recipe.category)).size.toLocaleString()],
        ["Ingredients", ingredients.filter((ingredient) => ingredient.id !== "water").length.toLocaleString()],
        ["Avg batch oz", formatNumber(recipeCount ? totalOz / recipeCount : 0)],
      ]
    : [
        ["Recipes", recipeCount.toLocaleString()],
        ["Avg profit margin", `${formatNumber(avgMargin)}%`],
      ];

  statsGrid.innerHTML = "";
  stats.forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "stat-card";
    card.innerHTML = `<strong>${value}</strong><span>${label}</span>`;
    statsGrid.append(card);
  });
}

function renderRecipes() {
  renderStats();
  const searchTerm = recipeSearch.value.trim().toLowerCase();
  const category = categoryFilter.value;
  const activeRecipes = getActiveRecipes();
  if (currentRecipeCount) currentRecipeCount.textContent = `(${activeRecipes.length.toLocaleString()})`;
  const visibleRecipes = activeRecipes.filter((recipe) => {
    const matchesCategory = category === "all" || recipe.category === category;
    const haystack = `${recipe.title} ${recipe.batch} ${recipe.ingredients.map((item) => item.name).join(" ")}`.toLowerCase();
    return matchesCategory && haystack.includes(searchTerm);
  });

  recipeGrid.innerHTML = "";
  renderRecipeCoverageAlert();

  visibleRecipes.forEach((recipe) => {
    const card = createRecipeCard(recipe, "active");
    recipeGrid.append(card);
  });
  initializeRecipeGuides(recipeGrid);
}

function getWallCocktailRecipeCoverage() {
  const records = kegWallItems
    .map((item) => {
      const liveRow = kegLiveLevels.get(`tap:${toNumber(item.tapNumber)}`) || null;
      if (!liveRow) return null;
      const displayBrand = getKegDisplayBrand(item, liveRow);
      const context = getKegCostContext(item, displayBrand);
      if (context.kind !== "cocktail") return null;
      const productName = getKegDisplayName(context.livePrice?.name || displayBrand || item.brand);
      if (/^coming soon\b/i.test(clean(productName))) return null;
      const inactiveRecipe = context.recipe ? null : findRecipeForWallProduct(getInactiveRecipes(), productName);
      return {
        item,
        productName,
        recipe: context.recipe,
        inactiveRecipe,
      };
    })
    .filter(Boolean);

  const missingByProduct = new Map();
  records
    .filter((record) => !record.recipe)
    .forEach((record) => {
      const key = getTapPriceAliases(record.productName)[0] || slugify(record.productName);
      const existing = missingByProduct.get(key) || {
        name: record.productName,
        locations: [],
        inactiveRecipeId: record.inactiveRecipe?.id || "",
      };
      existing.locations.push(`${record.item.wall} tap ${record.item.tapNumber}`);
      if (!existing.inactiveRecipeId && record.inactiveRecipe?.id) {
        existing.inactiveRecipeId = record.inactiveRecipe.id;
      }
      missingByProduct.set(key, existing);
    });

  return {
    totalTaps: records.length,
    coveredTaps: records.filter((record) => record.recipe).length,
    missing: [...missingByProduct.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

function findRecipeForWallProduct(sourceRecipes, productName) {
  const aliases = getTapPriceAliases(productName);
  return sourceRecipes.find((recipe) => {
    const recipeAliases = getTapPriceAliases(recipe.title);
    return aliases.some((alias) => recipeAliases.includes(alias));
  }) || null;
}

function renderRecipeCoverageAlert() {
  if (!recipeCoverageAlert || !kegWallItems.length) return;
  const coverage = getWallCocktailRecipeCoverage();
  const missingRecipes = coverage.missing;
  const actionableTapCount = coverage.coveredTaps + missingRecipes.length;
  recipeCoverageAlert.hidden = false;
  recipeCoverageAlert.classList.toggle("is-complete", missingRecipes.length === 0);

  if (!missingRecipes.length) {
    recipeCoverageAlert.hidden = true;
    recipeCoverageAlert.innerHTML = "";
    return;
  }

  recipeCoverageAlert.innerHTML = `
    <div class="recipe-coverage-alert__header">
      <div>
        <h2>${missingRecipes.length} wall cocktail${missingRecipes.length === 1 ? "" : "s"} need recipe cards</h2>
        <p>${coverage.coveredTaps} of ${actionableTapCount} cocktail taps are covered. Counts refresh from ${isEmployeeDashboard ? "the current wall configuration" : "the current wall and Pour My Beer data"}.</p>
      </div>
    </div>
    <div class="recipe-coverage-alert__list">
      ${missingRecipes.map((item) => `
        <div class="recipe-coverage-alert__item">
          <div>
            <strong>${escapeHtml(item.name)}</strong>
            <span>${escapeHtml(item.locations.join(", "))}</span>
          </div>
          ${isEmployeeDashboard
            ? '<span class="table-note table-note--accent">Manager action needed</span>'
            : `
              <button
                class="mini-button"
                type="button"
                ${item.inactiveRecipeId
                  ? `data-reactivate-wall-recipe="${escapeHtml(item.inactiveRecipeId)}"`
                  : `data-create-wall-recipe="${escapeHtml(item.name)}"`}
              >${item.inactiveRecipeId ? "Reactivate recipe" : "Create recipe"}</button>
            `}
        </div>
      `).join("")}
    </div>
  `;
}

function handleRecipeCoverageAction(event) {
  const reactivateButton = event.target.closest("[data-reactivate-wall-recipe]");
  if (reactivateButton) {
    reactivateRecipe(reactivateButton.dataset.reactivateWallRecipe);
    return;
  }

  const createButton = event.target.closest("[data-create-wall-recipe]");
  if (!createButton) return;
  resetRecipeForm();
  newRecipeTitleInput.value = createButton.dataset.createWallRecipe || "";
  newRecipeCategoryInput.value = "Other";
  syncRecipeCreativeDefaults({ preserveDescription: false, preserveImage: false });
  scheduleRecipeImageLookup();
  syncRecipeBuilderSummary();
  switchTab("add");
  newRecipeTitleInput.focus();
}

function renderOldRecipes() {
  const searchTerm = oldSearch.value.trim().toLowerCase();
  const inactiveRecipes = getInactiveRecipes();
  if (oldRecipeCount) oldRecipeCount.textContent = `(${inactiveRecipes.length.toLocaleString()})`;
  const oldRecipes = inactiveRecipes.filter((recipe) => {
    const haystack = `${recipe.title} ${recipe.batch} ${recipe.ingredients.map((item) => item.name).join(" ")}`.toLowerCase();
    return haystack.includes(searchTerm);
  });

  oldRecipeGrid.innerHTML = "";
  if (!oldRecipes.length) {
    oldRecipeGrid.innerHTML = `<div class="empty-state">No old recipes yet.</div>`;
    return;
  }

  oldRecipes.forEach((recipe) => {
    oldRecipeGrid.append(createRecipeCard(recipe, "inactive"));
  });
}

function createRecipeCard(recipe, state) {
  const totals = getRecipeTotals(recipe);
  const pricing = getRecipePricing(recipe);
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  card.dataset.recipeId = recipe.id;
  card.querySelector("h2").textContent = recipe.title;
  card.querySelector(".recipe-card__search-category").textContent = recipe.category;
  card.querySelector(".recipe-card__batch-pill").textContent = formatBatchLabel(recipe.batch);
  const actions = card.querySelector(".recipe-card__actions");
  if (isEmployeeDashboard) {
    actions.remove();
  } else {
    actions.innerHTML = `
      <div class="recipe-card__total-oz" aria-label="Total batch ounces">
        <strong>${formatNumber(totals.oz)}</strong>
        <span>oz</span>
      </div>
      <button class="mini-button" data-action="edit" type="button">Edit</button>
      <button class="mini-button" data-action="toggle" type="button">${state === "active" ? "Deactivate" : "Reactivate"}</button>
      ${state === "inactive" && recipe.isCustom ? '<button class="mini-button mini-button--danger" data-action="delete" type="button">Delete custom</button>' : ""}
    `;
    actions.querySelector('[data-action="edit"]').addEventListener("click", () => startEditingRecipe(recipe.id));
    actions.querySelector('[data-action="toggle"]').addEventListener("click", () => {
      if (state === "active") {
        deactivateRecipe(recipe.id);
      } else {
        reactivateRecipe(recipe.id);
      }
    });
    const deleteButton = actions.querySelector('[data-action="delete"]');
    if (deleteButton) {
      deleteButton.addEventListener("click", () => deleteCustomRecipe(recipe.id));
    }
  }
  const summaryNumbers = isEmployeeDashboard
    ? [
        ["Total oz", formatNumber(totals.oz)],
        ["ABV", `${formatNumber(totals.abvPercent)}%`],
        ["Batch", formatBatchLabel(recipe.batch)],
      ]
    : [
        ["Total cost", money(totals.cost)],
        ["ABV", `${formatNumber(totals.abvPercent)}%`],
        ["Profit margin", `${formatNumber(pricing.margin)}%`],
      ];
  card.querySelector(".recipe-card__numbers").innerHTML = summaryNumbers
    .map(([label, value]) => `<div class="recipe-number"><strong>${value}</strong><span>${label}</span></div>`)
    .join("");

  if (isEmployeeDashboard) {
    card.querySelector("thead").innerHTML = `
      <tr>
        <th>Ingredient</th>
        <th>Oz</th>
      </tr>
    `;
  }

  const tbody = card.querySelector("tbody");
  recipe.ingredients.forEach((ingredient) => {
    const liveCost = getIngredientCost(ingredient);
    const addAmount = getRecipeCardAddAmount(ingredient);
    const row = document.createElement("tr");
    row.innerHTML = isEmployeeDashboard
      ? `
        <td><strong>${escapeHtml(ingredient.name)}</strong>${addAmount ? `<span class="table-note">${escapeHtml(addAmount)}</span>` : ""}</td>
        <td>${formatNumber(ingredient.oz)}</td>
      `
      : `
        <td><strong>${escapeHtml(ingredient.name)}</strong>${addAmount ? `<span class="table-note">${escapeHtml(addAmount)}</span>` : ""}</td>
        <td class="${liveCost.source === "override" ? "updated-cost" : ""}">${money(liveCost.cost)}</td>
        <td>${formatNumber(ingredient.oz)}</td>
      `;
    tbody.append(row);
  });

  if (isEmployeeDashboard) {
    card.append(createRecipeGuide(recipe, { compact: true }));
    return card;
  }

  const detailMetrics = getCalculatedMetrics(recipe, totals, pricing);
  const details = document.createElement("details");
  details.className = "recipe-card__details";
  details.innerHTML = `
    <summary class="recipe-card__details-summary">Show more</summary>
    <div class="recipe-card__details-body"></div>
  `;

  const detailsBody = details.querySelector(".recipe-card__details-body");
  const metricsTableWrap = document.createElement("div");
  metricsTableWrap.className = "recipe-table-wrap recipe-table-wrap--details";
  metricsTableWrap.innerHTML = `
    <table class="recipe-table recipe-table--details">
      <tbody>
        ${detailMetrics
          .map(
            (metric) => `
              <tr class="muted">
                <td>${escapeHtml(metric.label)}</td>
                <td>${metric.value}</td>
              </tr>`,
          )
          .join("")}
      </tbody>
    </table>
  `;
  detailsBody.append(metricsTableWrap, createRecipeGuide(recipe));
  card.append(details);

  return card;
}

function renderPricing() {
  if (dashboardRenderCoordinator.defer("pricing", renderPricing)) return;
  const searchTerm = pricingSearch.value.trim().toLowerCase();
  const visibleTapRows = getLiveTapPricingRows(searchTerm);

  renderPricingSummary(visibleTapRows);
  renderPricingAdvisor(visibleTapRows);
  pricingTable.innerHTML = "";

  visibleTapRows.forEach((tapRow) => {
    const row = renderTapPricingRow(tapRow);
    const source = buildPricingAdvisorInput(tapRow);
    if (isPricingAdvisorEligibleKind(source.kind)) {
      const key = getPmbPriceUpdateKey(source);
      const item = buildPricingAdvisor([source]).rows[0];
      const identity = JSON.stringify([source.plu, source.currentPricePerOz, source.assignments]);
      let draft = tapPricingDrafts.get(key);
      if (draft && draft.identity !== identity) {
        tapPricingDrafts.delete(key);
        draft = null;
      }
      row.dataset.pricingAdvisorKey = key;
      const editor = document.createElement("details");
      editor.className = "shot-pricing-editor tap-price-editor";
      editor.open = activePmbPriceUpdateKey === key || (draft?.open ?? pmbPriceUpdateMessages.has(key));
      editor.innerHTML = `<summary>Edit tap price</summary>${renderPmbPriceUpdateControl(item, source)}`;
      const rememberDraft = () => {
        if (!editor.isConnected) return;
        const input = editor.querySelector("[data-pmb-price-input]");
        if (input) tapPricingDrafts.set(key, { identity, value: input.value, open: editor.open });
      };
      editor.addEventListener("input", rememberDraft);
      editor.addEventListener("toggle", rememberDraft);
      const advisorButton = [...pricingAdvisorTable.querySelectorAll("[data-pricing-tap-edit]")]
        .find((button) => button.dataset.pricingTapEdit === key);
      if (advisorButton) advisorButton.replaceWith(editor);
      else row.children[3]?.append(editor);
    }
    pricingTable.append(row);
  });
  renderShotPricing(visibleTapRows);
  bindPmbPriceUpdateControls();
}

const shotPricingDrafts = new Map();

function renderShotPricing(visibleTapRows = []) {
  if (!shotPricingTable) return;
  const rows = buildShotPricingRows(visibleTapRows, shotPricingCapability);
  const recommendations = new Map(buildPricingAdvisor(
    visibleTapRows.map(buildPricingAdvisorInput),
  ).rows.map((item) => [item.updateKey || item.id, item]));
  shotPricingRowsByKey = new Map(rows.map((row) => [row.key, row]));
  rows.forEach((row) => {
    const index = visibleTapRows.findIndex((tap) => (tap.livePrice || tap) === row.livePrice);
    const chargeCell = shotPricingTable.children[index]?.children[3];
    const productCell = shotPricingTable.children[index]?.children[1];
    if (!chargeCell || !productCell) return;
    const running = activePmbPortionPriceUpdateKey === row.key;
    const message = pmbPortionPriceUpdateMessages.get(row.key);
    const suggestedPrices = new Map((recommendations.get(row.key)?.portions || []).map((portion) => [
      clean(portion.portionName).toLowerCase(),
      portion.costPerOz > 0 && portion.servingOz > 0 && portion.recommendedPricePerOz > 0
        ? `Suggested (82% margin or $8 gross profit): ${money(portion.recommendedPricePerOz)}`
        : "Suggestion needs a mapped cost and serving size.",
    ]));
    const draftIdentity = JSON.stringify(row.portions.map(({ itemId, name }) => [itemId, name]));
    let draft = shotPricingDrafts.get(row.key);
    if (draft && draft.identity !== draftIdentity) {
      shotPricingDrafts.delete(row.key);
      draft = null;
    }
    const editors = row.portions.slice(0, 2).map((portion, index) => `
      <label class="shot-pricing-field">
        <span>${escapeHtml(portion.name)}</span>
        <span class="shot-pricing-field__input"><i aria-hidden="true">$</i><input
          type="number"
          inputmode="decimal"
          min="0.01"
          max="1000"
          step="0.01"
          value="${escapeHtml(draft?.values[index] ?? formatPriceInput(portion.price))}"
          data-shot-price-input="${index}"
          aria-label="New ${escapeHtml(portion.name)} price for ${escapeHtml(row.name)}"
          ${activePmbPortionPriceUpdateKey ? "disabled" : ""}
        ></span>
        <small class="shot-pricing-suggestion">${escapeHtml(suggestedPrices.get(clean(portion.name).toLowerCase()) || "Suggestion needs a mapped cost and serving size.")}</small>
      </label>
    `).join("");

    const editor = document.createElement("details");
    editor.className = "shot-pricing-editor";
    editor.open = running || Boolean(message) || Boolean(draft?.open);
    editor.dataset.shotPricingKey = row.key;
    editor.innerHTML = `
      <summary aria-label="Edit prices for ${escapeHtml(row.name)}">Edit prices</summary>
      <div class="shot-pricing-fields">${editors}</div>
      <p class="shot-pricing-editor__status" role="status">${escapeHtml(row.canEdit ? "" : row.blockers.map((blocker) => /socket hang up|econnreset|econnrefused|fetch failed|failed to fetch|timed? ?out|etimedout/i.test(blocker)
        ? "The PMB connection was interrupted. You can enter both prices now; your entries stay here during a recheck. Saving is paused until PMB verification succeeds."
        : blocker).join(" "))}</p>
      <div class="pricing-advisor-action">
        ${!row.canEdit ? '<button class="mini-button" type="button" data-shot-pricing-recheck>Recheck PMB connection</button>' : ""}
        <button class="mini-button" type="button" data-shot-price-update="${escapeHtml(row.key)}"${!row.canEdit || activePmbPortionPriceUpdateKey ? " disabled" : ""}>${running ? "Saving..." : "Save in PMB"}</button>
        ${message ? `<span class="pricing-advisor-action__message pricing-advisor-action__message--${escapeHtml(message.tone)}" role="status">${escapeHtml(message.text)}</span>` : ""}
      </div>`;
    const rememberDraft = () => {
      if (!editor.isConnected) return;
      shotPricingDrafts.set(row.key, {
        identity: draftIdentity,
        values: Array.from(editor.querySelectorAll("[data-shot-price-input]"), (input) => input.value),
        open: editor.open,
      });
    };
    editor.addEventListener("input", rememberDraft);
    editor.addEventListener("toggle", rememberDraft);
    chargeCell.innerHTML = renderPortionList(row.portions.slice(0, 2));
    productCell.append(editor);
  });
  pricingAdvisorTable.querySelectorAll("[data-pricing-portion-tap]").forEach((button) => {
    button.addEventListener("click", () => {
      const row = rows.find((item) => item.tapNumber === Number(button.dataset.pricingPortionTap));
      const editor = [...shotPricingTable.querySelectorAll("[data-shot-pricing-key]")]
        .find((item) => item.dataset.shotPricingKey === row?.key);
      if (!editor) return;
      const directory = editor.closest(".pricing-directory");
      if (directory) directory.open = true;
      editor.open = true;
      editor.scrollIntoView({ block: "center", behavior: "smooth" });
      editor.querySelector("input")?.focus({ preventScroll: true });
    });
  });
  bindShotPricingControls();
}

function bindShotPricingControls() {
  [shotPricingTable, pricingAdvisorTable].flatMap((scope) => [...scope.querySelectorAll("[data-shot-pricing-key]")]).forEach((tableRow) => {
    const key = clean(tableRow.dataset.shotPricingKey);
    const row = shotPricingRowsByKey.get(key);
    const inputs = [...tableRow.querySelectorAll("[data-shot-price-input]")];
    const button = tableRow.querySelector("[data-shot-price-update]");
    tableRow.querySelector("[data-shot-pricing-recheck]")?.addEventListener("click", async (event) => {
      const retryButton = event.currentTarget;
      retryButton.disabled = true;
      retryButton.textContent = "Checking PMB...";
      try {
        await runTapPricingSync();
      } finally {
        retryButton.disabled = false;
        retryButton.textContent = "Recheck PMB connection";
      }
    });
    if (!row || !button) return;
    const updateButtonState = () => {
      if (activePmbPortionPriceUpdateKey || !row.canEdit) return;
      button.disabled = !validateShotPricePair(row, inputs.map((input) => input.value)).valid;
    };
    inputs.forEach((input) => input.addEventListener("input", updateButtonState));
    updateButtonState();
    button.addEventListener("click", () => submitPmbPortionPriceUpdate(key));
  });
}

async function submitPmbPortionPriceUpdate(updateKey) {
  const key = clean(updateKey);
  if (!key || activePmbPortionPriceUpdateKey) return;
  const row = shotPricingRowsByKey.get(key);
  const tableRow = [shotPricingTable, pricingAdvisorTable].flatMap((scope) => [...scope.querySelectorAll("[data-shot-pricing-key]")])
    .find((candidate) => candidate.dataset.shotPricingKey === key);
  const inputs = [...tableRow?.querySelectorAll("[data-shot-price-input]") || []];
  const values = inputs.map((input) => input.value);
  const validation = validateShotPricePair(row, values);
  if (!validation.valid) {
    pmbPortionPriceUpdateMessages.set(key, { tone: "error", text: validation.message });
    renderPricing();
    return;
  }

  const changes = row.portions.map((portion, index) => (
    `${portion.name}: ${money(portion.price)} → ${money(validation.cents[index] / 100)}`
  ));
  const assignmentDetails = row.assignments.map((assignment) => (
    `${assignment.wall || "PMB"} tap ${formatNumber(assignment.tapNumber)} · device ${assignment.deviceId} · line ${assignment.lineNum}`
  ));
  if (!confirmDashboardAction(
    `Update both shot prices for ${row.name}?`,
    [...changes, `PMB PLU: ${row.plu}`, ...assignmentDetails],
    "Liquor price warnings apply only below both 82% margin and $8 gross profit per Single or Double. Both PMB portions will be re-verified before and after saving.",
  )) return;

  activePmbPortionPriceUpdateKey = key;
  pmbPortionPriceUpdateMessages.set(key, { tone: "pending", text: "Re-verifying both PMB portions..." });
  renderPricing();
  const saveStartedAt = Date.now();

  try {
    const representative = row.assignments[0] || {};
    const response = await fetch("/api/pmb-portion-price-update", {
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
      cache: "no-store",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        kind: "liquor",
        plu: row.plu,
        exactIdentity: {
          plu: row.plu,
          tapNumber: row.tapNumber,
          deviceId: representative.deviceId,
          lineNum: representative.lineNum,
          name: row.name,
        },
        expectedAssignments: row.assignments.map(({ tapNumber, deviceId, lineNum }) => ({ tapNumber, deviceId, lineNum })),
        portions: row.portions.map((portion, index) => ({
          itemId: portion.itemId,
          name: portion.name,
          quantityOz: portion.quantityOz,
          expectedPriceRaw: portion.priceRaw,
          priceDp: portion.priceDp,
          expectedCurrentPrice: formatPriceInput(portion.price),
          newPrice: (validation.cents[index] / 100).toFixed(2),
        })),
      }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok || result?.ok !== true) {
      throw new Error(result?.error || (
        response.type === "opaqueredirect" || response.status === 0
          ? "The dashboard save request was redirected without a readable confirmation."
          : `The dashboard returned no price-save confirmation (HTTP ${response.status}).`
      ));
    }
    shotPricingDrafts.delete(key);
    pmbPortionPriceUpdateMessages.set(key, { tone: "success", text: "PMB accepted both prices. Refreshing the exact portions..." });
    await runTapPricingSync();
  } catch (error) {
    pmbPortionPriceUpdateMessages.set(key, { tone: "pending", text: "Checking the actual PMB prices before reporting the save result. No save will be repeated." });
    renderPricing();
    let readback = { state: "unknown" };
    try {
      const response = await fetch("/api/tap-pricing", {
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(60_000),
      });
      if (response.ok) {
        readback = classifyShotPriceReadback(await parseJsonResponse(response), row, validation.cents, saveStartedAt);
      }
    } catch {
      // An uncertain save is never replayed, even when read-back also fails.
    }
    const detail = clean(error?.message) || "The save response was interrupted.";
    const actual = readback.amounts?.map((amount, index) => `${row.portions[index].name} ${money(amount / 100)}`).join("; ");
    if (readback.state === "saved") shotPricingDrafts.delete(key);
    pmbPortionPriceUpdateMessages.set(key, {
      tone: readback.state === "saved" ? "success" : "error",
      text: readback.state === "saved"
        ? `PMB now shows both requested prices: ${actual}. The original save response was interrupted; configuration delivery was not confirmed.`
        : readback.state === "unchanged"
          ? `PMB still shows ${actual}; the requested prices are not saved. Your entries have been kept. ${detail}`
          : readback.state === "partial"
            ? `PMB shows different or partially changed prices: ${actual}. Do not repeat the save until these are reviewed. ${detail}`
            : `The save could not be confirmed, and fresh PMB prices could not be read. Your entries have been kept; check PMB before retrying. ${detail}`,
    });
  } finally {
    activePmbPortionPriceUpdateKey = "";
    renderPricing();
  }
}

function renderPricingAdvisor(visibleTapRows = []) {
  if (!pricingAdvisorSummary || !pricingAdvisorTable) return;

  const advisorInputs = visibleTapRows
    .map(buildPricingAdvisorInput)
    .filter((item) => isPricingAdvisorEligibleKind(item.kind) || item.kind === "Liquor");
  const advisor = buildPricingAdvisor(advisorInputs);
  const suggestedRows = advisor.rows.filter((item) => item.action === "increase" || item.action === "set");
  const displayedRows = pricingAdvisorReviewOnly
    ? advisor.rows.filter((item) => item.needsReview)
    : pricingAdvisorShowAll ? advisor.rows : suggestedRows;
  const advisorByKey = new Map(advisorInputs.map((input) => [input.updateKey, input]));
  pricingAdvisorInputsByKey = advisorByKey;
  if (pricingAdvisorToggle) {
    pricingAdvisorToggle.textContent = pricingAdvisorShowAll
      ? "Show suggestions"
      : `Show all ${formatNumber(advisor.rows.length)}`;
    pricingAdvisorToggle.setAttribute("aria-expanded", pricingAdvisorShowAll ? "true" : "false");
    pricingAdvisorToggle.onclick = () => {
      pricingAdvisorReviewOnly = false;
      pricingAdvisorShowAll = !pricingAdvisorShowAll;
      renderPricing();
    };
  }
  pricingAdvisorSummary.innerHTML = `
    <div><strong>${formatNumber(advisor.summary.priceChangeCount)}</strong><span>Price suggestions</span></div>
    ${advisor.summary.onTargetCount ? `<div><strong>${formatNumber(advisor.summary.onTargetCount)}</strong><span>At or above target</span></div>` : ""}
    ${advisor.summary.reviewCount || pricingAdvisorReviewOnly ? `<button type="button" class="pricing-advisor-review-filter" data-pricing-review-filter aria-pressed="${pricingAdvisorReviewOnly}" aria-controls="pricing-advisor-table"><strong>${formatNumber(advisor.summary.reviewCount)}</strong><span>Need review</span><small>${pricingAdvisorReviewOnly ? "Showing review items" : "View review items"}</small></button>` : ""}
    ${advisor.summary.blockedCount ? `<div><strong>${formatNumber(advisor.summary.blockedCount)}</strong><span>Missing data</span></div>` : ""}
  `;

  pricingAdvisorSummary.querySelector("[data-pricing-review-filter]")?.addEventListener("click", () => {
    pricingAdvisorReviewOnly = !pricingAdvisorReviewOnly;
    pricingAdvisorShowAll = false;
    renderPricing();
    pricingAdvisorTable.closest("table")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });

  pricingAdvisorTable.innerHTML = displayedRows.map((item) => {
    const source = advisorByKey.get(item.updateKey || item.id) || {};
    const status = getPricingAdvisorStatus(item);
    const issueCopy = item.issues.filter((entry) => entry.code !== "large-change").map((entry) => entry.message).join(" ");
    const tapLabel = item.tapPosition
      ? `${item.tapPosition}${item.wall ? `<span>${escapeHtml(item.wall)}</span>` : ""}`
      : "—";
    const currentMargin = item.currentPricePerOz && item.costPerOz
      ? `${formatNumber(item.currentMarginPercent)}% / ${money(item.currentPricePerOz - item.costPerOz)} per oz`
      : "—";
    const delta = item.currentPricePerOz && item.recommendedPricePerOz
      ? `${item.priceChange > 0 ? "+" : ""}${money(item.priceChange)} / oz`
      : "—";
    const costNote = item.costPerOz ? `${money(item.costPerOz)} / oz cost` : "Cost needed";
    const portionValues = (field, suffix = "") => `<div class="portion-list${field === "currentMarginPercent" ? "" : " portion-list--prices"}">${item.portions.map((portion) => {
      const value = field === "currentMarginPercent"
        ? (portion.costPerOz && portion.currentPricePerOz ? `${formatNumber(portion[field])}% / ${money(portion.currentPricePerOz - portion.costPerOz)}` : "Not available")
        : (field === "priceChange" || portion[field] > 0 ? `${money(portion[field])}${suffix}` : "Not available");
      return `<span><b>${escapeHtml(portion.portionName)}</b> ${escapeHtml(value)}</span>`;
    }).join("") || "Portion prices needed"}</div>`;
    const updateControl = item.portionPricing
      ? `<button type="button" data-pricing-portion-tap="${escapeHtml(item.tapPosition)}" aria-label="Edit prices for ${escapeHtml(item.name)}">Edit prices</button>`
      : `<button type="button" data-pricing-tap-edit="${escapeHtml(getPmbPriceUpdateKey(source))}">Edit tap price</button>`;

    return `
      <tr class="pricing-advisor-row pricing-advisor-row--${escapeHtml(status.tone)}" data-pricing-advisor-key="${escapeHtml(source.updateKey || item.id)}">
        <td class="pricing-advisor__tap"><strong>${tapLabel}</strong></td>
        <td>
          <strong>${escapeHtml(item.name)}</strong>
          <span class="table-note">${escapeHtml(costNote)}</span>
        </td>
        <td>${item.portionPricing ? portionValues("currentPricePerOz") : item.currentPricePerOz ? `${money(item.currentPricePerOz)} / oz` : "—"}</td>
        <td>${item.portionPricing ? portionValues("currentMarginPercent") : escapeHtml(currentMargin)}</td>
        <td><strong>${item.portionPricing ? portionValues("recommendedPricePerOz") : item.recommendedPricePerOz ? `${money(item.recommendedPricePerOz)} / oz` : "—"}</strong></td>
        <td>${item.portionPricing ? portionValues("priceChange") : escapeHtml(delta)}</td>
        <td>
          <span class="pricing-advisor-status pricing-advisor-status--${escapeHtml(status.tone)}">${escapeHtml(status.label)}</span>
          ${issueCopy ? `<span class="table-note">${escapeHtml(issueCopy)}</span>` : ""}
        </td>
        <td>${updateControl}</td>
      </tr>
    `;
  }).join("") || `<tr><td colspan="8" class="empty-state">${pricingAdvisorReviewOnly ? "No pricing items need review in this search." : pricingAdvisorShowAll ? "No tap-pricing rows match this search." : "No price changes suggested."}</td></tr>`;

}

function buildPricingAdvisorInput({ livePrice, recipe, kegItem }) {
  const ingredient = livePrice?.ingredient || null;
  const pricingContext = recipe
    ? {
        kind: "Cocktail",
        costPerOz: getRecipeTotals(recipe).costPerOz,
        costSource: "Recipe ingredient costs",
        costUpdatedAt: getRecipePricingAdvisorTimestamp(recipe),
      }
    : kegItem
      ? {
          kind: "Beer",
          costPerOz: getKegCatalogUnitCost(kegItem),
          costSource: "Keg cost",
          costUpdatedAt: kegPriceOverrides[kegItem.id]?.updatedAt,
          currentPricePerOz: toNumber(livePrice?.chargePerOz),
        }
      : ingredient
        ? {
            kind: "Liquor",
            portions: (Array.isArray(livePrice?.portions) ? livePrice.portions : []).map((portion) => ({
              name: portion.name,
              price: toNumber(portion.price),
              servingOz: getPortionServingOz(portion),
            })),
            costPerOz: getCatalogUnitCost(ingredient),
            costSource: "Bottle cost",
            costUpdatedAt: priceOverrides[ingredient.id]?.updatedAt,
            currentPricePerOz: getPricingAdvisorCurrentPrice(livePrice),
          }
        : {
            kind: clean(livePrice?.type) || "Tap",
            costPerOz: 0,
            costSource: "No mapped cost",
            costUpdatedAt: "",
          };

  const assignments = getPmbPriceAssignments(livePrice);
  const firstAssignment = assignments[0] || {};
  const tapNumber = toNumber(livePrice?.tapPosition || firstAssignment.tapNumber || kegItem?.tapNumber);
  const plu = toNumber(livePrice?.plu);
  const updateKey = `${plu || "no-plu"}:${tapNumber || "no-tap"}`;
  return {
    id: updateKey,
    updateKey,
    name: clean(livePrice?.name || recipe?.title || kegItem?.name) || "Unmapped PMB tap",
    wall: clean(livePrice?.wall || kegItem?.wall),
    tapPosition: tapNumber,
    tapNumber,
    mappingVerified: Boolean(recipe || kegItem || ingredient),
    currentPricePerOz: getPricingAdvisorCurrentPrice(livePrice),
    livePriceUpdatedAt: livePrice ? liveTapPricingUpdatedAt : "",
    plu,
    deviceId: toNumber(livePrice?.deviceId || firstAssignment.deviceId),
    lineNum: toNumber(livePrice?.lineNum || firstAssignment.lineNum),
    isCurrentTap: livePrice?.isCurrentTap === true,
    identityVerified: livePrice?.identityVerified === true,
    tapMatchSource: clean(livePrice?.tapMatchSource),
    assignments,
    ...pricingContext,
  };
}

function getPmbPriceAssignments(livePrice) {
  const provided = Array.isArray(livePrice?.assignments) ? livePrice.assignments : [];
  const fallback = livePrice?.tapPosition ? [livePrice] : [];
  return (provided.length ? provided : fallback)
    .map((assignment) => ({
      tapNumber: toNumber(assignment?.tapNumber || assignment?.tapPosition),
      deviceId: toNumber(assignment?.deviceId),
      lineNum: toNumber(assignment?.lineNum),
      wall: clean(assignment?.wall),
      name: clean(assignment?.name || livePrice?.name),
    }));
}

function getPmbPriceUpdateKey(input) {
  return clean(input?.updateKey || input?.id);
}

function renderPmbPriceUpdateControl(item, source) {
  const key = getPmbPriceUpdateKey(source);
  const eligibility = getPmbPriceUpdateEligibility(source);
  const isRunning = activePmbPriceUpdateKey === key;
  const defaultPrice = tapPricingDrafts.get(key)?.value ?? item.currentPricePerOz;
  const message = pmbPriceUpdateMessages.get(key);
  if (!eligibility.eligible) {
    const needsLiveRefresh = eligibility.blockers.some((blocker) => (
      /current PMB|freshness|identity|assignment/i.test(blocker)
    ));
    const reason = needsLiveRefresh
      ? "Refresh PMB prices to verify this tap before editing."
      : eligibility.blockers[0] || "This PMB price cannot be edited safely.";
    return `
      <div class="pricing-advisor-action pricing-advisor-action--unavailable">
        <span class="pricing-advisor-action__unavailable">Unavailable</span>
        <span class="table-note">${escapeHtml(reason)}</span>
        ${message ? `<span class="pricing-advisor-action__message pricing-advisor-action__message--${escapeHtml(message.tone)}" role="status">${escapeHtml(message.text)}</span>` : ""}
      </div>
    `;
  }
  const noOpDefault = !validatePmbPriceChange({
    currentPricePerOz: item.currentPricePerOz,
    newPricePerOz: defaultPrice,
  }).valid;
  const controlDisabled = Boolean(activePmbPriceUpdateKey);
  const buttonDisabled = controlDisabled || noOpDefault;

  return `
    <div class="pricing-advisor-action">
      <label>
        <span>Price per ounce</span>
        <span class="pricing-advisor-action__currency" aria-hidden="true">$</span>
        <input
          type="number"
          inputmode="decimal"
          min="0.01"
          max="100"
          step="0.01"
          value="${escapeHtml(String(defaultPrice))}"
          data-pmb-price-input
          data-current-price="${escapeHtml(formatPriceInput(item.currentPricePerOz))}"
          data-update-eligible="${eligibility.eligible ? "true" : "false"}"
          aria-label="New PMB price per ounce for ${escapeHtml(item.name)}"
          ${controlDisabled ? "disabled" : ""}
        >
      </label>
      ${item.costPerOz > 0 && item.recommendedPricePerOz > 0 ? `<small class="shot-pricing-suggestion">Suggested (82% margin target): ${money(item.recommendedPricePerOz)} / oz</small>` : ""}
      <button class="mini-button" type="button" data-pmb-price-update="${escapeHtml(key)}"${buttonDisabled ? " disabled" : ""}>${isRunning ? "Updating..." : "Save price to PMB"}</button>
      ${message ? `<span class="pricing-advisor-action__message pricing-advisor-action__message--${escapeHtml(message.tone)}" role="status">${escapeHtml(message.text)}</span>` : ""}
    </div>
  `;
}

function bindPmbPriceUpdateControls() {
  [pricingTable, pricingAdvisorTable].flatMap((scope) => [...scope.querySelectorAll("[data-pmb-price-update]")]).forEach((button) => {
    const row = button.closest("[data-pricing-advisor-key]");
    const input = row?.querySelector("[data-pmb-price-input]");
    button.addEventListener("click", () => submitPmbPriceUpdate(button.dataset.pmbPriceUpdate));
    input?.addEventListener("input", () => {
      if (activePmbPriceUpdateKey || input.dataset.updateEligible !== "true") return;
      button.disabled = !validatePmbPriceChange({
        currentPricePerOz: input.dataset.currentPrice,
        newPricePerOz: input.value,
      }).valid;
    });
  });
}

function formatPriceInput(value) {
  const price = toNumber(value);
  return price ? price.toFixed(2) : "";
}

async function submitPmbPriceUpdate(updateKey) {
  const key = clean(updateKey);
  if (!key || activePmbPriceUpdateKey) return;
  const source = pricingAdvisorInputsByKey.get(key);
  const eligibility = getPmbPriceUpdateEligibility(source);
  const row = [pricingTable, pricingAdvisorTable].flatMap((scope) => [...scope.querySelectorAll("[data-pricing-advisor-key]")])
    .find((candidate) => candidate.dataset.pricingAdvisorKey === key && candidate.querySelector("[data-pmb-price-input]"));
  const input = row?.querySelector("[data-pmb-price-input]");
  const newPricePerOz = toNumber(input?.value);
  const validation = validatePmbPriceChange({
    currentPricePerOz: eligibility.currentPricePerOz,
    newPricePerOz,
  });

  if (!eligibility.eligible) {
    pmbPriceUpdateMessages.set(key, {
      tone: "error",
      text: eligibility.blockers.join(" ") || "This PMB price cannot be updated safely.",
    });
    renderPricing();
    return;
  }
  if (!validation.valid) {
    pmbPriceUpdateMessages.set(key, { tone: "error", text: validation.message });
    renderPricing();
    return;
  }

  const assignments = source.assignments?.length
    ? source.assignments
    : [{ ...eligibility.identity, wall: source.wall }];
  const assignmentDetails = assignments.map((assignment) => {
    const location = [
      assignment.wall,
      assignment.tapNumber ? `tap ${formatNumber(assignment.tapNumber)}` : "",
    ].filter(Boolean).join(" ") || `Tap ${formatNumber(assignment.tapNumber)}`;
    return `Affected assignment: ${location} · device ${assignment.deviceId} · line ${assignment.lineNum}`;
  });

  if (!confirmDashboardAction(
    `Update ${source.name} in Pour My Beer?`,
    [
      `Current PMB price: ${money(eligibility.currentPricePerOz)} / oz`,
      `New PMB price: ${money(newPricePerOz)} / oz`,
      `PMB PLU: ${eligibility.plu}`,
      ...assignmentDetails,
    ],
    "This changes the live selling price for every listed assignment. No change is sent unless you confirm.",
  )) return;

  activePmbPriceUpdateKey = key;
  pmbPriceUpdateMessages.set(key, { tone: "pending", text: "Sending the confirmed price change to PMB..." });
  renderPricing();

  try {
    const response = await fetch("/api/pmb-price-update", {
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        plu: eligibility.plu,
        kind: eligibility.kind,
        exactIdentity: eligibility.identity,
        expectedAssignments: assignments.map(({ tapNumber, deviceId, lineNum }) => ({
          tapNumber,
          deviceId,
          lineNum,
        })),
        expectedCurrentPricePerOz: eligibility.currentPricePerOz,
        newPricePerOz,
      }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok || result?.ok !== true) {
      throw new Error(result?.error || "PMB did not confirm the price update.");
    }
    const backendWarning = clean(result?.warning);
    const configUpdateIncomplete = result?.configUpdateComplete === false;

    pmbPriceUpdateMessages.set(key, {
      tone: backendWarning || configUpdateIncomplete ? "warning" : "success",
      text: `PMB accepted ${money(newPricePerOz)} / oz. Refreshing live prices...${backendWarning ? ` ${backendWarning}` : ""}`,
    });
    const refreshed = await runTapPricingSync();
    const refreshedPrice = toNumber(pricingAdvisorInputsByKey.get(key)?.currentPricePerOz);
    const verifiedPrice = toNumber(result?.product?.pricePerOz);
    const backendVerified = Math.abs(verifiedPrice - newPricePerOz) < 0.005;
    const dashboardConfirmed = refreshed && Math.abs(refreshedPrice - newPricePerOz) < 0.005;
    const priceConfirmed = backendVerified || dashboardConfirmed;
    const warningCopy = [
      backendWarning || (configUpdateIncomplete ? "The PMB configuration refresh did not complete." : ""),
    ].filter(Boolean).join(" ");
    const dashboardRefreshWarning = dashboardConfirmed
      ? ""
      : refreshed && refreshedPrice
        ? `The dashboard refresh still returned ${money(refreshedPrice)} / oz; refresh PMB prices again before another change. Do not submit this price again.`
        : "The dashboard price list did not reload; refresh PMB prices before another change. Do not submit this price again.";
    const completeWarning = [warningCopy, dashboardRefreshWarning].filter(Boolean).join(" ");
    pmbPriceUpdateMessages.set(key, {
      tone: priceConfirmed ? (completeWarning ? "warning" : "success") : "error",
      text: priceConfirmed
        ? `PMB price verified at ${money(newPricePerOz)} / oz.${completeWarning ? ` ${completeWarning}` : ""}`
        : refreshed && refreshedPrice
          ? `PMB accepted the update, but the refresh returned ${money(refreshedPrice)} / oz. Verify PMB before retrying.${warningCopy ? ` ${warningCopy}` : ""}`
          : `PMB accepted the update, but the live price could not be refreshed. Refresh PMB prices before another change.${warningCopy ? ` ${warningCopy}` : ""}`,
    });
  } catch (error) {
    pmbPriceUpdateMessages.set(key, {
      tone: "error",
      text: getPmbConnectionErrorMessage(error, "Could not update the PMB price.", { writeAttempted: true }),
    });
  } finally {
    activePmbPriceUpdateKey = "";
    renderPricing();
  }
}

function getPricingAdvisorCurrentPrice(livePrice) {
  const directPrice = toNumber(livePrice?.chargePerOz);
  if (directPrice) return directPrice;
  const portions = getLiveTapPortions(livePrice);
  const single = portions.find((portion) => !/double/i.test(portion?.name || "")) || portions[0];
  const servingOz = getPortionServingOz(single);
  return servingOz ? toNumber(single?.price) / servingOz : 0;
}

function getAverageLiquorSellingPricePerOz(livePrice) {
  const portionRates = getLiveTapPortions(livePrice).flatMap((portion) => {
    const price = toNumber(portion?.price);
    const servingOz = getPortionServingOz(portion);
    return price > 0 && servingOz > 0 ? [price / servingOz] : [];
  });
  if (portionRates.length) {
    return portionRates.reduce((total, rate) => total + rate, 0) / portionRates.length;
  }
  return toNumber(livePrice?.chargePerOz);
}

function getRecipePricingAdvisorTimestamp(recipe) {
  const pricedIngredients = (recipe?.ingredients || []).filter((ingredient) => (
    toNumber(ingredient.oz) > 0 && getIngredientCost(ingredient).cost > 0
  ));
  if (!pricedIngredients.length) return "";

  const timestamps = pricedIngredients.map((ingredient) => {
    if (ingredient.manualCost) return "";
    return clean(priceOverrides[getResolvedIngredientId(ingredient)]?.updatedAt);
  });
  if (timestamps.some((value) => !value)) return "";

  return timestamps.reduce((oldest, value) => {
    const valueTime = new Date(value.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] || value).getTime();
    const oldestTime = new Date(oldest.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] || oldest).getTime();
    if (!Number.isFinite(valueTime)) return value;
    if (!Number.isFinite(oldestTime)) return oldest;
    return valueTime < oldestTime ? value : oldest;
  });
}

function getPricingAdvisorStatus(item) {
  if (item.hasBlocker) return { label: "Needs data", tone: "blocked" };
  if (item.action === "increase") return { label: "Review increase", tone: "change" };
  if (item.action === "set") return { label: "Review new price", tone: "change" };
  if (item.action === "hold") return { label: "No change", tone: "ready" };
  if (item.needsReview) return { label: "Review inputs", tone: "review" };
  return { label: "No change", tone: "ready" };
}

function renderTapPricingRow({ livePrice, recipe, kegItem }) {
  if (recipe) return renderRecipeTapPricingRow(livePrice, recipe);
  if (kegItem) return renderKegTapPricingRow(livePrice, kegItem);
  if (livePrice?.ingredient) return renderIngredientTapPricingRow(livePrice, livePrice.ingredient);
  return renderUnmappedTapPricingRow(livePrice);
}

function renderRecipeTapPricingRow(livePrice, recipe) {
  const override = chargeOverrides[recipe.id];
  const chargePerOz = toNumber(override) || livePrice?.chargePerOz || recipe.defaultChargePerOz || 0;
  const pricing = calculateRecipePricing(recipe, chargePerOz);
  const sourceLabel = override ? "Dashboard-only price (not saved to PMB)" : livePrice ? "" : "Saved price; refresh PMB to verify";
  const row = document.createElement("tr");
  row.innerHTML = `
    <td>${formatTapCell(livePrice)}</td>
    <td>
      <strong>${escapeHtml(livePrice?.name || recipe.title)}</strong>
      ${sourceLabel ? `<span class="table-note">${escapeHtml(sourceLabel)}</span>` : ""}
    </td>
    <td data-pricing-cell="cost">${money(pricing.costPerOz)}</td>
    <td>${chargePerOz ? `${money(chargePerOz)} / oz` : "-"}</td>
    <td data-pricing-cell="margin">${formatNumber(pricing.margin)}%</td>
  `;

  return row;
}

function renderKegTapPricingRow(livePrice, kegItem) {
  const costPerOz = getKegCatalogUnitCost(kegItem);
  const chargePerOz = livePrice?.chargePerOz || 0;
  const profitPerOz = chargePerOz && costPerOz ? chargePerOz - costPerOz : 0;
  const margin = chargePerOz ? (profitPerOz / chargePerOz) * 100 : 0;
  const locationLabel = getLiveTapLocationLabel(livePrice, kegItem);
  const row = document.createElement("tr");
  row.innerHTML = `
    <td>${formatTapCell(livePrice)}</td>
    <td>
      <strong>${escapeHtml(livePrice?.name || kegItem.name)}</strong>
      <span class="table-note">${escapeHtml(locationLabel)}</span>
    </td>
    <td>${costPerOz ? money(costPerOz) : "-"}</td>
    <td>${chargePerOz ? `${money(chargePerOz)} / oz` : "-"}</td>
    <td>${chargePerOz && costPerOz ? `${formatNumber(margin)}%` : "-"}</td>
  `;
  return row;
}

function getLiveTapLocationLabel(livePrice, kegItem) {
  if (livePrice?.wall && livePrice?.tapPosition) {
    return `${livePrice.wall} ${formatNumber(livePrice.tapPosition)}`;
  }
  return kegItem?.tapSummary || "Beer tap";
}

function renderIngredientTapPricingRow(livePrice, ingredient) {
  const costPerOz = getCatalogUnitCost(ingredient);
  const chargePerOz = livePrice?.chargePerOz || 0;
  const portions = getLiveTapPortions(livePrice);
  const profitPerOz = chargePerOz && costPerOz ? chargePerOz - costPerOz : 0;
  const margin = chargePerOz ? (profitPerOz / chargePerOz) * 100 : 0;
  const row = document.createElement("tr");
  row.dataset.portionPricingTap = String(livePrice.tapPosition);
  row.innerHTML = `
    <td>${formatTapCell(livePrice)}</td>
    <td>
      <strong>${escapeHtml(livePrice.name)}</strong>
    </td>
    <td>${costPerOz ? money(costPerOz) : "-"}</td>
    <td>${portions.length ? renderPortionList(portions) : chargePerOz ? money(chargePerOz) : "-"}</td>
    <td>${portions.length && costPerOz ? renderPortionMarginList(portions, costPerOz) : chargePerOz && costPerOz ? `${formatNumber(margin)}%` : "-"}</td>
  `;
  return row;
}

function renderUnmappedTapPricingRow(livePrice) {
  const portions = getLiveTapPortions(livePrice);
  const row = document.createElement("tr");
  row.innerHTML = `
    <td>${formatTapCell(livePrice)}</td>
    <td>
      <strong>${escapeHtml(livePrice.name)}</strong>
    </td>
    <td>-</td>
    <td>${portions.length ? renderPortionList(portions) : livePrice.chargePerOz ? money(livePrice.chargePerOz) : "-"}</td>
    <td>-</td>
  `;
  return row;
}

function getLiveTapPortions(livePrice) {
  return Array.isArray(livePrice?.portions) ? livePrice.portions.filter((portion) => portion?.name && toNumber(portion.price) > 0) : [];
}

function renderPortionList(portions) {
  return `<div class="portion-list portion-list--prices">${portions.map((portion) => `
    <span><b>${escapeHtml(portion.name)}</b> ${money(toNumber(portion.price))}</span>
  `).join("")}</div>`;
}

function renderPortionProfitList(portions, costPerOz) {
  return `<div class="portion-list">${portions.map((portion) => {
    const servingOz = getPortionServingOz(portion);
    const profit = toNumber(portion.price) - (costPerOz * servingOz);
    return `<span><b>${escapeHtml(portion.name)}</b> ${money(profit)}</span>`;
  }).join("")}</div>`;
}

function renderPortionMarginList(portions, costPerOz) {
  return `<div class="portion-list">${portions.map((portion) => {
    const price = toNumber(portion.price);
    const servingOz = getPortionServingOz(portion);
    const profit = price - (costPerOz * servingOz);
    const margin = price ? (profit / price) * 100 : 0;
    return `<span><b>${escapeHtml(portion.name)}</b> ${formatNumber(margin)}% / ${money(profit)}</span>`;
  }).join("")}</div>`;
}

function getPortionServingOz(portion) {
  if (/double/i.test(portion?.name || "")) return 2;
  const configuredOz = toNumber(portion?.quantityOz);
  return configuredOz > 0 ? configuredOz : 1.5;
}

function formatTapCell(livePrice) {
  return livePrice?.tapPosition ? `<strong>${formatNumber(livePrice.tapPosition)}</strong>` : "-";
}

function updatePricingRow(row, recipe) {
  const pricing = getRecipePricing(recipe);
  row.querySelector('[data-pricing-cell="cost"]').textContent = money(pricing.costPerOz);
  row.querySelector('[data-pricing-cell="margin"]').textContent = `${formatNumber(pricing.margin)}%`;
}

function updateRecipeTapPricingRow(row, recipe, livePrice) {
  const chargePerOz = toNumber(chargeOverrides[recipe.id]) || livePrice?.chargePerOz || recipe.defaultChargePerOz || 0;
  const pricing = calculateRecipePricing(recipe, chargePerOz);
  row.querySelector('[data-pricing-cell="cost"]').textContent = money(pricing.costPerOz);
  row.querySelector('[data-pricing-cell="margin"]').textContent = `${formatNumber(pricing.margin)}%`;
}

function renderPricingSummary() {
  pricingSummary.innerHTML = `
    <p class="sync-status" role="status">${escapeHtml(liveTapPricingMessage)}${liveTapPricingUpdatedAt ? ` Last updated ${escapeHtml(formatUpdatedAt(liveTapPricingUpdatedAt))}.` : ""}</p>
  `;
  document.querySelector("#refresh-tap-pricing")?.addEventListener("click", runTapPricingSync);
}

function renderIngredients() {
  if (dashboardRenderCoordinator.defer("ingredients", renderIngredients)) return;
  const searchTerm = "";
  const visibleIngredients = ingredients.filter((ingredient) => {
    if (ingredient.id === "water") return false;
    if (isHiddenPricingIngredient(ingredient)) return false;
    const haystack = `${ingredient.name} ${ingredient.recipes.join(" ")}`.toLowerCase();
    return haystack.includes(searchTerm);
  });
  const visibleKegs = kegPricingItems.filter((item) => {
    if (isPricingPlaceholder(item.name)) return false;
    const haystack = `${item.name} ${item.wall} ${item.tapNumber} ${item.tapSummary} ${item.vendor}`.toLowerCase();
    return haystack.includes(searchTerm);
  });
  const groupedIngredients = groupIngredientsForDisplay(visibleIngredients);
  const groupedKegs = groupKegPricingItemsForDisplay(visibleKegs);

  renderIngredientSummary(visibleIngredients, visibleKegs);
  ingredientTable.innerHTML = "";
  if (kegPricingTable) kegPricingTable.innerHTML = "";

  groupedIngredients.forEach(([groupName, items]) => {
    const groupRow = document.createElement("tr");
    groupRow.className = "ingredient-group-row";
    groupRow.innerHTML = `<td colspan="4">${escapeHtml(groupName)}</td>`;
    ingredientTable.append(groupRow);

    items.forEach((ingredient) => {
      const override = getIngredientPriceEditorValues(ingredient);
      const automaticPrice = Boolean(ingredient.vendorProduct && ["Provi", "OHLQ"].includes(getVendorSyncName(ingredient.vendorProduct)));
      const currentUnitCost = getCatalogUnitCost(ingredient);
      const mappedBottleOz = ingredient.vendorProduct?.bottleOz ? formatNumber(ingredient.vendorProduct.bottleOz) : "";
      const preparedPurchase = getPreparedIngredientPurchase(ingredient.id);
      const row = document.createElement("tr");
      row.dataset.globalSearchKey = `ingredient:${ingredient.id}`;
      row.innerHTML = `
        <td>
          <strong>${escapeHtml(ingredient.name)}</strong>
        </td>
        <td>${money(currentUnitCost)}</td>
        <td><span class="table-note">${escapeHtml(preparedPurchase ? getPreparedIngredientYieldNote(ingredient.id) : (formatNumber(toNumber(ingredient.vendorProduct?.bottleOz) || toNumber(override.bottleOz)) + " oz"))}</span></td>
        <td>${automaticPrice ? money(toNumber(override.bottlePrice)) : `<div class="manual-price-editor"><input type="text" inputmode="decimal" pattern="[0-9]*[.]?[0-9]*" value="${escapeHtml(override.bottlePrice ?? "")}" aria-label="${escapeHtml(preparedPurchase?.priceInputLabel || `Package price for ${ingredient.name}`)}"></div>`}</td>
      `;
      const ingredientPriceInput = row.querySelector("input");
      ingredientPriceInput?.addEventListener("change", () => saveIngredientOverride(ingredient.id,
        preparedPurchase?.purchaseUnitStorageValue || ingredient.vendorProduct?.bottleOz || override.bottleOz || mappedBottleOz,
        ingredientPriceInput.value));
      ingredientPriceInput?.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          ingredientPriceInput.blur();
        }
      });
      ingredientTable.append(row);
    });
  });

  groupedKegs.forEach(([vendorName, items]) => {
    const groupRow = document.createElement("tr");
    groupRow.className = "ingredient-group-row";
    groupRow.innerHTML = `<td colspan="5">${escapeHtml(vendorName)}</td>`;
    kegPricingTable?.append(groupRow);

    items.forEach((item) => {
      const override = kegPriceOverrides[item.id] || {};
      const currentUnitCost = getKegCatalogUnitCost(item);
      const staleSmallKegOverride = isStaleSmallBeerKegOverride(item, override);
      const automaticPrice = Boolean(item.vendorProduct && ["Provi", "OHLQ"].includes(getVendorSyncName(item.vendorProduct)));
      const row = document.createElement("tr");
      row.dataset.globalSearchKey = `keg-price:${item.id}`;
      row.innerHTML = `
        <td>
          <strong>${escapeHtml(item.name)}</strong>
          <span class="table-note table-note--accent">${escapeHtml(item.tapSummary)}</span>
        </td>
        <td>${escapeHtml(vendorName)}</td>
        <td>${money(currentUnitCost)}</td>
        <td><span class="table-note">${escapeHtml(getKegOverrideDisplayOz(item, override) || formatNumber(item.kegOz))} oz</span></td>
        <td>${automaticPrice ? money(getKegPrice(item)) : `<div class="manual-price-editor"><input type="text" inputmode="decimal" pattern="[0-9]*[.]?[0-9]*" value="${escapeHtml(staleSmallKegOverride ? "" : override.kegPrice ?? "")}" aria-label="Keg price for ${escapeHtml(item.name)}"></div>`}</td>
      `;

      const kegPriceInput = row.querySelector("input");
      kegPriceInput?.addEventListener("change", () => saveKegPriceOverride(item.id, getKegOverrideDisplayOz(item, override) || item.kegOz, kegPriceInput.value, item));
      kegPriceInput?.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          kegPriceInput.blur();
        }
      });
      kegPricingTable?.append(row);
    });
  });
}

function renderIngredientSummary() {
  // Supplier refreshes remain automatic; this section no longer has filters.
  ingredientSummary?.replaceChildren();
}

function renderInventory() {
  if (dashboardRenderCoordinator.defer("inventory", renderInventory)) return;
  const visibleItems = getVisibleInventoryItems();
  const groupedItems = groupInventoryForDisplay(visibleItems);
  const reorderItems = getInventoryReorderItems(visibleItems);

  renderWeeklyPlan();
  renderInventorySummary(visibleItems, reorderItems);
  renderInventoryStockTable(groupedItems);
  renderCabinetReserveSettings();
  renderInventoryOrderTable(reorderItems);
  renderInventoryHistory();
  renderInventorySpeechAssistant();
}

function getWeeklyPlanInventoryItems({ live = false } = {}) {
  const mondaySnapshot = getCurrentMondayInventorySnapshot(inventoryHistory, new Date());
  const sourceItems = (live ? getInventorySnapshotItems() : includeMissingRecipeInventory(mondaySnapshot?.items || [], getInventorySnapshotItems()))
    .map(applyInventoryCountPolicy);
  const frozenKegPlan = getCurrentMondayKegPlanSnapshot();
  const currentSnapshot = getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date());
  const recommendationItems = live && liveParRecommendations?.items
    ? liveParRecommendations.items
    : currentSnapshot && Array.isArray(parAgentState?.recommendations?.items)
      ? parAgentState.recommendations.items
    : Array.isArray(frozenKegPlan?.items)
    ? frozenKegPlan.items
    : live && isRecommendationForOperatingWeek(parAgentState?.recommendations?.generatedAt, new Date()) && Array.isArray(parAgentState?.recommendations?.items)
      ? parAgentState.recommendations.items
      : [];
  const liquorBottleNeeds = getLiquorCabinetWeeklyBottleNeeds({
    recommendations: recommendationItems,
    inventoryItems,
    recipes,
  });
  const pricedItems = sourceItems
    .map((snapshotItem) => {
      if (!/liquor/i.test(clean(snapshotItem.group)) || !liquorBottleNeeds) return snapshotItem;
      const requiredBottles = liquorBottleNeeds.get(clean(snapshotItem.id))?.requiredBottles || 0;
      const onHand = Math.max(0, Math.floor(toNumber(snapshotItem.onHandDisplay)));
      const cocktailPrepShortageUnits = Math.max(0, requiredBottles - onHand);
      const packSize = normalizePackSize(snapshotItem.packSize || 1);
      const requestedOrderUnits = getLiquorCabinetOrderQuantity({
        parOrderQty: snapshotItem.orderDisplay,
        onHand,
        requiredBottles,
      });
      const orderUnits = snapshotItem.casePackaged && requestedOrderUnits > 0
        ? Math.ceil(requestedOrderUnits / packSize) * packSize
        : requestedOrderUnits;
      return {
        ...snapshotItem,
        orderDisplay: String(orderUnits),
        cocktailPrepRequiredBottles: requiredBottles,
        cocktailPrepShortageUnits,
      };
    })
    .filter((snapshotItem) => {
      const currentItem = inventoryItems.find((item) => item.id === snapshotItem.id)
        || inventoryItems.find((item) => item.name === snapshotItem.name);
      return !isKitchenManagedInventoryItem(snapshotItem) && !currentItem?.excludeFromOrderList
        && !isFoodDepartmentOrderedInventoryItem(snapshotItem.name);
    })
    .map((snapshotItem) => {
      const item = inventoryItems.find((candidate) => candidate.id === snapshotItem.id)
        || inventoryItems.find((candidate) => candidate.name === snapshotItem.name);
      const vendorProduct = item?.vendorProduct || getVendorMapping(snapshotItem.id);
      const orderUnits = toNumber(snapshotItem.orderDisplay);
      const unitCost = toNumber(snapshotItem.unitCost);
      return {
        id: snapshotItem.id,
        name: snapshotItem.name,
        group: snapshotItem.group,
        orderUnits,
        casePackaged: Boolean(snapshotItem.casePackaged),
        packSize: normalizePackSize(snapshotItem.packSize || 1),
        vendor: vendorProduct?.vendor || vendorProduct?.syncVendor || "",
        vendorSku: vendorProduct?.preferredSku || item?.matchedSku || "",
        vendorProductName: vendorProduct?.productName || snapshotItem.name,
        estimatedCost: item?.excludeFromInventoryValue ? 0 : orderUnits * unitCost,
        unitCost: item?.excludeFromInventoryValue ? 0 : unitCost,
        hasKnownPrice: Boolean(item?.excludeFromInventoryValue) || unitCost > 0,
        excludeFromOrderCost: Boolean(item?.excludeFromInventoryValue),
        onHand: toNumber(snapshotItem.onHandDisplay),
        par: toNumber(snapshotItem.parDisplay),
        hasCurrentCount: true,
        orderHoldReason: "",
        cocktailPrepRequiredBottles: toNumber(snapshotItem.cocktailPrepRequiredBottles),
        cocktailPrepShortageUnits: toNumber(snapshotItem.cocktailPrepShortageUnits),
        bottleOz: toNumber(item?.bottleOz || vendorProduct?.bottleOz || getRecipeBuilderPackageConfig(snapshotItem.name)?.sizeOz),
      };
    });
  const savedCounts = new Map(sourceItems.map((item) => [item.id, item.onHandDisplay]));
  return buildRollingCocktailIngredientOrders({
    inventoryItems: pricedItems.map((item) => ({ ...item, hasCurrentCount: clean(savedCounts.get(item.id)) !== "" })),
    tapInputs: frozenKegPlan?.tapInputs?.length ? frozenKegPlan.tapInputs : recommendationItems,
    recipes,
    recipeAliases: Object.fromEntries([...MENU_ORDER, ...NEW_RECIPE_ORDER]),
    cocktails: recommendationItems.filter(item => item.actionType === "make" && toNumber(item.orderQty) > 0),
  });
}

function getCurrentMondayKegPlanSnapshot(now = new Date()) {
  return getCurrentMondayInventorySnapshot(inventoryHistory, now)?.kegPlanSnapshot || null;
}

function getWeeklyPlanLiquorBottleCost(ingredientId, productName) {
  const inventoryItem = inventoryItems.find((item) => normalizeIngredientAlias(item.name) === productName);
  const ingredient = ingredients.find((item) => item.id === ingredientId);
  return toNumber(priceOverrides[ingredientId]?.bottlePrice)
    || toNumber(inventoryItem?.unitCost)
    || (ingredient ? getIngredientBottleCost(ingredient) : 0)
    || toNumber(getVendorMapping(ingredientId)?.unitPrice);
}

function getWeeklyPlanRecommendations({ live = false } = {}) {
  const frozenKegPlan = getCurrentMondayKegPlanSnapshot();
  const sourceItems = live && liveParRecommendations?.items
    ? liveParRecommendations.items
    : Array.isArray(frozenKegPlan?.items)
    ? frozenKegPlan.items
    : live && isRecommendationForOperatingWeek(parAgentState?.recommendations?.generatedAt, new Date()) && Array.isArray(parAgentState?.recommendations?.items)
      ? parAgentState.recommendations.items
      : [];
  const nettedSourceItems = netRollingLiquorTapRecommendations(sourceItems, getWeeklyPlanInventoryItems({ live }));
  return nettedSourceItems.map((item) => {
    if (item.isLiquorTap) {
      const orderProductName = normalizeIngredientAlias(
        normalizeLiquorTapProductName(item.orderProductName || item.name),
      );
      const ingredientId = slugify(orderProductName);
      const inventoryItem = inventoryItems.find((candidate) => (
        normalizeIngredientAlias(candidate.name) === orderProductName
      ));
      const vendorMapping = getVendorMapping(ingredientId);
      const unitCost = getWeeklyPlanLiquorBottleCost(ingredientId, orderProductName);
      return {
        ...item,
        internalId: item.key || ingredientId,
        orderProductName,
        vendor: vendorMapping?.vendor || inventoryItem?.vendorProduct?.vendor || "OHLQ",
        vendorSku: vendorMapping?.preferredSku || inventoryItem?.vendorProduct?.preferredSku || inventoryItem?.matchedSku || "",
        vendorProductName: vendorMapping?.productName || inventoryItem?.vendorProduct?.productName || orderProductName,
        unitCost,
      };
    }
    if (!item.isKegTap || item.actionType !== "order") return item;
    const orderProductName = getTapOrderProductName(item,
      getSavedTapOrderProduct(item, weeklyUsageItems, weeklyUsageArchivedItems),
      item.onDeckProduct);
    const pricingItem = getKegPricingItem(orderProductName);
    const orderDefaults = getKegOrderDefaults(orderProductName);
    const vendorCatalogProduct = getKegVendorCatalogProduct(
      pricingItem?.id,
      pricingItem?.name,
      orderProductName,
      item.name,
    );
    const unitCost = vendorCatalogProduct?.currentPrice ?? (pricingItem ? getKegPrice(pricingItem) : orderDefaults?.unitCost || 0);
    return {
      ...item,
      orderProductName,
      internalId: pricingItem?.id || item.key,
      vendor: vendorCatalogProduct?.vendor || pricingItem?.vendor || orderDefaults?.vendor || "",
      vendorSku: vendorCatalogProduct?.vendorSku || getOrderingSku(pricingItem?.vendorProduct) || pricingItem?.preferredSku || orderDefaults?.vendorSku || "",
      vendorProductName: vendorCatalogProduct?.productName || pricingItem?.vendorProduct?.productName || pricingItem?.name || orderDefaults?.vendorProductName || item.orderProductName || item.name,
      unitCost,
      vendorListPrice: vendorCatalogProduct?.listPrice ?? unitCost,
      vendorPriceCheckedAt: vendorCatalogProduct?.priceCheckedAt || "",
      vendorPromotion: Boolean(vendorCatalogProduct?.promotion),
    };
  });
}

function hasPublishedWeeklyPlanRecommendations(now = new Date()) {
  const snapshot = getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, now);
  return Boolean(snapshot) && isRecommendationForOperatingWeek(snapshot.generatedAt, now);
}

function getWeeklyPlanModel({ live = false } = {}) {
  const snapshot = live
    ? null
    : getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date());
  const plan = snapshot
    ? hydrateWeeklyPlanLiquorTapPricing(snapshot.plan)
    : buildWeeklyActionPlan({
      inventoryItems: getWeeklyPlanInventoryItems({ live: true }),
      recommendations: getWeeklyPlanRecommendations({ live: true }),
    });
  const refreshedPlan = refreshWeeklyPlanMetadata(plan, {
    resolveBeerOrder: (item) => {
      if (snapshot) return null;
      const pricingKey = getKegPricingKey(item.name);
      const pricingItem = getKegPricingItem(item.name);
      const vendor = pricingItem?.vendor || KEG_VENDOR_MAPPINGS[pricingKey] || "";
      const unitCost = pricingItem
        ? getKegPrice(pricingItem)
        : toNumber(kegPriceOverrides[pricingKey]?.kegPrice);
      if (!vendor && !unitCost) return null;
      return {
        vendor,
        vendorSku: getOrderingSku(pricingItem?.vendorProduct) || pricingItem?.preferredSku || item.vendorSku,
        vendorProductName: pricingItem?.vendorProduct?.productName || pricingItem?.name || item.vendorProductName,
        unitCost,
      };
    },
    excludeInventoryReview: (item) => {
      if (isFoodDepartmentOrderedInventoryItem(item.name)) return true;
      const currentItem = inventoryItems.find((candidate) => candidate.id === item.id)
        || inventoryItems.find((candidate) => candidate.name === item.name);
      return Boolean(currentItem) && toNumber(currentItem.parDisplay) <= 0;
    },
  });
  const syrup = inventoryItems.find(isInHousePrepIngredient);
  const recipes = getActiveRecipes();
  return refreshWeeklyIngredientPrep(refreshedPlan, {
    resolveRecipe: (item) => findRecipeForWallProduct(recipes, item.name),
    getRecipeYieldOz: (recipe) => getRecipeTotals(recipe).oz,
    normalizeIngredientName: normalizeIngredientAlias,
    onHandGallons: syrup?.onHandDisplay,
    hasCurrentCount: Boolean(syrup) && clean(syrup.onHandDisplay) !== "",
  });
}

function hydrateWeeklyPlanLiquorTapPricing(plan) {
  const liquorTapBottles = plan?.orders?.liquorTapBottles || [];
  let resolvedMissingPriceCount = 0;
  const pricedLiquorTapBottles = liquorTapBottles.map((item) => {
    if (item.hasKnownPrice !== false && toNumber(item.estimatedCost) > 0) return item;
    const ingredientName = normalizeIngredientAlias(normalizeLiquorTapProductName(item.name));
    const ingredientId = slugify(ingredientName);
    const vendorMapping = getVendorMapping(ingredientId);
    const unitCost = getWeeklyPlanLiquorBottleCost(ingredientId, ingredientName);
    if (!unitCost) return item;
    if (item.hasKnownPrice === false) resolvedMissingPriceCount += 1;
    return {
      ...item,
      vendor: item.vendor || vendorMapping?.vendor || "OHLQ",
      vendorSku: item.vendorSku || vendorMapping?.preferredSku || "",
      vendorProductName: item.vendorProductName || vendorMapping?.productName || item.name,
      unitCost,
      estimatedCost: toNumber(item.quantity) * unitCost,
      hasKnownPrice: true,
    };
  });
  if (!resolvedMissingPriceCount) return plan;
  const priorLiquorTapCost = toNumber(plan.summary.estimatedLiquorTapCost);
  const estimatedLiquorTapCost = pricedLiquorTapBottles
    .reduce((total, item) => total + toNumber(item.estimatedCost), 0);
  const missingPriceCount = Math.max(
    0,
    toNumber(plan.summary.missingPriceCount) - resolvedMissingPriceCount,
  );
  return {
    ...plan,
    orders: { ...plan.orders, liquorTapBottles: pricedLiquorTapBottles },
    summary: {
      ...plan.summary,
      estimatedLiquorTapCost,
      estimatedKnownPurchaseCost: toNumber(plan.summary.estimatedKnownPurchaseCost)
        + estimatedLiquorTapCost
        - priorLiquorTapCost,
      missingPriceCount,
      estimatedPurchaseCostComplete: missingPriceCount === 0,
    },
  };
}

async function publishCurrentWeeklyPlanSnapshot() {
  const mondaySnapshot = getCurrentMondayInventorySnapshot(inventoryHistory, new Date());
  if (!mondaySnapshot?.kegPlanSnapshot || !parAgentState?.initialized) return false;
  try {
    const savedInventoryItems = getWeeklyPlanInventoryItems();
    const savedRecommendations = getWeeklyPlanRecommendations();
    const savedPlan = buildWeeklyActionPlan({
      inventoryItems: savedInventoryItems,
      recommendations: savedRecommendations,
    });
    const recommendationPricing = getWeeklyPlanRecommendations().map((item) => ({
      key: item.key,
      vendor: item.vendor,
      vendorSku: item.vendorSku,
      vendorProductName: item.vendorProductName,
      unitCost: item.unitCost,
    }));
    const buildPublishRequest = () => ({
      action: "publish-weekly-plan",
      expectedRevision: parAgentState.revision,
      inventoryItems: savedInventoryItems,
      orderPolicy: getCurrentVendorOrderPolicy(savedPlan),
      recommendationPricing,
      kegPlanSnapshot: mondaySnapshot.kegPlanSnapshot,
    });
    let result;
    try {
      result = await requestParAgentState(buildPublishRequest(), SHARED_HISTORY_REQUEST_TIMEOUT_MS);
    } catch (error) {
      if (error?.code !== "KEG_STATE_REVISION_CONFLICT") throw error;
      const latestState = await requestParAgentState();
      applyParAgentState(latestState);
      result = await requestParAgentState(buildPublishRequest(), SHARED_HISTORY_REQUEST_TIMEOUT_MS);
    }
    applyParAgentState(result);
    const locked = Boolean(getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations));
    if (locked) {
      void loadWeeklyOrderTracking().then(() => renderWeeklyPlan()).catch(() => {});
      void loadDashboardStaffPrepPlan().catch(() => {});
    }
    return locked;
  } catch (error) {
    weeklyPlanRefreshMessage = error?.message || "The Monday plan could not be locked for the week.";
    return false;
  }
}

async function recallCurrentWeeklyPlan() {
  if (weeklyPlanUpdating || parAgentRunning) return;
  const lockedPlan = getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date());
  const mondaySnapshot = getCurrentMondayInventorySnapshot(inventoryHistory, new Date());
  if (!lockedPlan || !mondaySnapshot) {
    weeklyPlanRefreshMessage = "The current locked plan or its Monday snapshot is unavailable.";
    renderWeeklyPlan();
    return;
  }
  if (!confirmDashboardAction(
    "Recall this week's locked plan?",
    [
      "The saved Monday snapshot will remain and its counts will be restored for editing.",
      "Order approvals, completion marks, and staff prep checkmarks for this plan will be cleared.",
    ],
    "Save & Lock Plan again before placing orders.",
  )) return;

  weeklyPlanUpdating = true;
  weeklyPlanRefreshMessage = "Recalling the plan and restoring its saved counts...";
  renderWeeklyPlan();

  try {
    const result = await requestParAgentState({
      action: "recall-weekly-plan",
      expectedRevision: parAgentState.revision,
    });
    applyParAgentState(result);

    const inventoryState = await runSharedInventoryAction(
      { action: "restore-snapshot", id: mondaySnapshot.id },
      {
        successMessage: "The Monday snapshot is restored for editing.",
        rebuild: true,
      },
    );
    if (!inventoryState) throw new Error("The plan was recalled, but its saved inventory counts could not be restored.");

    const savedTapInputs = mondaySnapshot.kegPlanSnapshot?.tapInputs || [];
    if (savedTapInputs.length) {
      kegOnHandOverrides = Object.fromEntries(savedTapInputs.map((item) => [item.key, String(toNumber(item.backupKegs))]));
      saveKegOnHandOverrides();
      scheduleParAgentStateSync({ immediate: true });
      if (!await flushPendingParAgentStateSync()) {
        throw new Error("The plan was recalled, but its saved backup-keg counts did not finish syncing.");
      }
    }

    await Promise.all([loadWeeklyOrderTracking(), loadDashboardStaffPrepPlan()]);
    weeklyPlanRefreshMessage = "Plan recalled. Update the counts, then Save & Lock Plan again.";
    parAgentError = "";
    renderInventory();
    renderKegLevels();
  } catch (error) {
    parAgentError = error?.message || "The Weekly Plan could not be recalled.";
    weeklyPlanRefreshMessage = parAgentError;
  } finally {
    weeklyPlanUpdating = false;
    renderWeeklyPlan();
    renderDashboardOverview();
  }
}

async function loadWeeklyOrderTracking() {
  const requestedTracking = weeklyOrderTracking;
  try {
    const knownRevision = toNumber(weeklyOrderTracking?.stateRevision);
    const path = knownRevision > 0 ? `/api/weekly-order-tracking?revision=${knownRevision}` : "/api/weekly-order-tracking";
    const { response, result } = await requestOperationalSharedJson(path, {
      headers: { Accept: "application/json" },
    }, SHARED_HISTORY_REQUEST_TIMEOUT_MS);
    if (weeklyOrderTracking !== requestedTracking && !(result?.stateRevision > weeklyOrderTracking.stateRevision)) return true;
    if (!response.ok) throw new Error(result?.error || "Weekly order tracking could not be loaded.");
    if (result?.unchanged === true) return true;
    weeklyOrderTracking = normalizeWeeklyOrderTracking(result);
    reconcileWeeklyOrderTrackingRevision();
    weeklyOrderTrackingMessage = weeklyOrderTracking.message;
  } catch {
    if (weeklyOrderTracking.generatedAt !== parAgentState?.recommendations?.generatedAt) {
      weeklyOrderTracking = normalizeWeeklyOrderTracking();
    }
    weeklyOrderTrackingMessage = "Supplier orders could not be refreshed.";
  }
}

function reconcileWeeklyOrderTrackingRevision() {
  if (!parAgentState || weeklyOrderTracking.stateRevision <= toNumber(parAgentState.revision)) return;
  parAgentState.revision = weeklyOrderTracking.stateRevision;
  if (parAgentState.recommendations) {
    parAgentState.recommendations.publishedStateRevision = weeklyOrderTracking.stateRevision;
  }
}

  async function refreshWeeklyOrderTracking() {
  if (weeklyOrderTrackingRefreshRunning || isEmployeeDashboard) return;
  weeklyOrderTrackingRefreshRunning = true;
  try {
    await loadWeeklyOrderTracking();
    renderWeeklyPlan();
    renderDashboardOverview();
    } finally {
      weeklyOrderTrackingRefreshRunning = false;
    }
  }

  async function saveDeliveryShortageReview(disposition, itemIds) {
    if (shortageReviewSaving || !weeklyOrderTracking.available || !Array.isArray(itemIds) || !itemIds.length) return;
    shortageReviewSaving = true;
    weeklyOrderTrackingMessage = disposition === "wait"
      ? "Saving until next week..."
      : "Saving addressed shortages...";
    renderDashboardOverview();
    try {
      const response = await fetch("/api/weekly-order-tracking", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review-shortages",
          generatedAt: weeklyOrderTracking.generatedAt,
          disposition,
          itemIds,
        }),
      });
      const result = await parseJsonResponse(response);
      if (!response.ok) throw new Error(result?.error || "The delivery shortages could not be reviewed.");
      weeklyOrderTracking = normalizeWeeklyOrderTracking(result);
      weeklyOrderTrackingMessage = disposition === "wait"
        ? "These items can wait until next week."
        : "Critical delivery shortages marked addressed.";
      await loadParAgentState();
    } catch (error) {
      weeklyOrderTrackingMessage = error?.message || "The delivery shortages could not be reviewed.";
    } finally {
      shortageReviewSaving = false;
      renderWeeklyPlan();
      renderDashboardOverview();
    }
  }

let dashboardFinishWeekActor = "";
let dashboardFinishWeekSaving = false;
let dashboardFinishWeekMessage = "";

async function loadDashboardStaffPrepPlan() {
  const requestedPrep = dashboardStaffPrepPlan;
  try {
    const knownRevision = toNumber(dashboardStaffPrepPlan?.stateRevision);
    const path = knownRevision > 0 ? `/api/staff-prep-plan?revision=${knownRevision}` : "/api/staff-prep-plan";
    const { response, result } = await requestOperationalSharedJson(path, {
      headers: { Accept: "application/json" },
    });
    // A background read started before an order edit can finish after the save.
    if (dashboardStaffPrepPlan !== requestedPrep && !(result?.stateRevision > dashboardStaffPrepPlan.stateRevision)) return true;
    if (!response.ok) throw new Error(result?.error || "Cocktail prep history could not be loaded.");
    if (result?.unchanged === true) return true;
    dashboardStaffPrepPlan = normalizeDashboardStaffPrepPlan(result);
    return true;
  } catch {
    return false;
  }
}

async function refreshDashboardStaffPrepPlan() {
  if (dashboardStaffPrepRefreshRunning || isEmployeeDashboard) return;
  dashboardStaffPrepRefreshRunning = true;
  try {
    const previousPrepPlan = JSON.stringify(dashboardStaffPrepPlan);
    const refreshed = await loadDashboardStaffPrepPlan();
    if (refreshed) {
      renderDashboardOverview();
      if (previousPrepPlan !== JSON.stringify(dashboardStaffPrepPlan)) renderWeeklyPlan();
    }
  } finally {
    dashboardStaffPrepRefreshRunning = false;
  }
}

function getFinishWeekProgress() {
  return buildFinishWeekProgress({ weeklyOrderTracking, dashboardStaffPrepPlan });
}

function renderWeeklyPlanFinishWeek(planLocked, expandFirstIncomplete = true, section = "all") {
  return renderFinishWeekPanel({
    planLocked,
    expandFirstIncomplete,
    section,
    inline: section !== "all",
    progress: getFinishWeekProgress(),
    weeklyOrderTracking,
    cocktails: Array.isArray(dashboardStaffPrepPlan.items) ? dashboardStaffPrepPlan.items : [],
    liquor: Array.isArray(dashboardStaffPrepPlan.liquorRefills) ? dashboardStaffPrepPlan.liquorRefills : [],
    actor: dashboardFinishWeekActor,
    saving: dashboardFinishWeekSaving,
    message: dashboardFinishWeekMessage,
  });
}

async function saveWeeklyPlanFinishWeek(event) {
  if (dashboardFinishWeekSaving) return;
  const changedInput = event?.currentTarget?.matches?.("[data-finish-prep-item], [data-finish-delivery-item]") ? event.currentTarget : null;
  const controlSuffix = changedInput?.dataset.finishDeliveryItem || event?.currentTarget?.id === "weekly-plan-finish-save-deliveries" ? "-deliveries" : "";
  const actorInput = document.querySelector(`#weekly-plan-finish-actor${controlSuffix}`);
  const status = document.querySelector(`#weekly-plan-finish-status${controlSuffix}`);
  dashboardFinishWeekActor = clean(actorInput?.value || globalThis.onParDashboardIdentity?.name || dashboardFinishWeekActor);
  if (!dashboardFinishWeekActor) {
    if (status) {
      status.hidden = false;
      status.textContent = "Enter the manager completing these items.";
      status.dataset.state = "error";
    }
    if (changedInput) changedInput.checked = changedInput.dataset.completed === "true";
    actorInput?.focus();
    return;
  }

  const prepUpdates = [...document.querySelectorAll("[data-finish-prep-item]")]
    .filter((input) => !changedInput || input === changedInput)
    .filter((input) => input.checked !== (input.dataset.completed === "true"))
    .map((input) => ({
      itemId: input.dataset.finishPrepItem,
      completed: input.checked,
      ...(input.dataset.finishPrepKind === "liquor" && input.checked ? {
        expectedQuantity: toNumber(input.dataset.expectedQuantity),
        actualQuantity: toNumber(document.querySelector(`[data-finish-liquor-quantity="${CSS.escape(input.dataset.finishPrepItem)}"]`)?.value),
      } : {}),
    }));
    const deliveryUpdates = [...document.querySelectorAll("[data-finish-delivery-item]")]
      .filter((input) => !changedInput || input === changedInput)
      .filter((input) => input.checked && input.dataset.completed !== "true")
      .map((input) => ({
          vendorId: input.dataset.vendorId,
          itemId: input.dataset.finishDeliveryItem,
          status: "received",
          receivedQuantity: toNumber(input.dataset.quantity),
          reason: "",
      }));
    if (!prepUpdates.length && !deliveryUpdates.length) {
    if (status) {
      status.hidden = false;
      status.textContent = "Select at least one new completion to save.";
      delete status.dataset.state;
    }
    return;
  }

  dashboardFinishWeekSaving = true;
  dashboardFinishWeekMessage = "Saving shared checklist changes...";
  renderWeeklyPlan();
  const warnings = [];
  try {
    if (prepUpdates.length) {
      const response = await fetch("/api/staff-prep-plan", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          generatedAt: dashboardStaffPrepPlan.generatedAt,
          preparedBy: dashboardFinishWeekActor,
          updates: prepUpdates,
        }),
      });
      const result = await parseJsonResponse(response);
      if (!response.ok) {
        if (["STAFF_LIQUOR_QUANTITY_CHANGED", "STAFF_PREP_ITEM_NOT_FOUND"].includes(result?.code)) {
          await loadDashboardStaffPrepPlan();
        }
        throw new Error(result?.error || "The prep checklist could not be saved.");
      }
      dashboardStaffPrepPlan = normalizeDashboardStaffPrepPlan(result);
      if (result?.inventoryUpdate?.warning) warnings.push(result.inventoryUpdate.warning);
    }
      const deliveryBatches = [...deliveryUpdates.reduce((batches, receipt) => {
        const vendorReceipts = batches.get(receipt.vendorId) || [];
        vendorReceipts.push({
          itemId: receipt.itemId,
          status: receipt.status,
          receivedQuantity: receipt.receivedQuantity,
          reason: receipt.reason,
        });
        batches.set(receipt.vendorId, vendorReceipts);
        return batches;
      }, new Map()).entries()];
      for (const [vendorId, receipts] of deliveryBatches) {
        const response = await fetch("/api/weekly-order-tracking", {
          method: "POST",
          credentials: "same-origin",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "set-selected-receipts",
            generatedAt: weeklyOrderTracking.generatedAt,
            vendorId,
            handledBy: dashboardFinishWeekActor,
            confirmed: true,
            receipts,
          }),
        });
      const result = await parseJsonResponse(response);
      if (!response.ok) throw new Error(result?.error || "The delivery checklist could not be saved.");
      weeklyOrderTracking = normalizeWeeklyOrderTracking(result);
      if (result?.inventoryUpdate?.warning) warnings.push(result.inventoryUpdate.warning);
    }
    await loadParAgentState();
    dashboardFinishWeekMessage = warnings.length
      ? warnings.join(" ")
      : "Selected items saved for both admin and staff views.";
  } catch (error) {
    dashboardFinishWeekMessage = error?.message || "The selected checklist changes could not be saved.";
  } finally {
    dashboardFinishWeekSaving = false;
    renderWeeklyPlan();
    renderDashboardOverview();
  }
}

async function saveWeeklyOrderPlaced(vendorId, ordered, orderedBy, expectedDraftId) {
  weeklyOrderTrackingMessage = "Saving order status...";
  try {
    const response = await fetch("/api/weekly-order-tracking", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "set-ordered",
        expectedDraftId,
        generatedAt: weeklyOrderTracking.generatedAt,
        vendorId,
        ordered,
        orderedBy,
      }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "The ordered-by update could not be saved.");
    weeklyOrderTracking = normalizeWeeklyOrderTracking(result);
    weeklyOrderTrackingMessage = ordered ? "Order marked as placed." : "Order placement cleared.";
    await loadParAgentState();
  } catch (error) {
    weeklyOrderTrackingMessage = error?.message || "The ordered-by update could not be saved.";
  }
  renderWeeklyPlan();
  renderDashboardOverview();
}

async function saveVendorOrderDraftAction(payload) {
  const generatedAt = weeklyOrderTracking.generatedAt;
  const adjusting = ["set-order-adjustment", "set-order-adjustments", "remove-order-adjustment"].includes(payload.action);
  const approving = ["approve-draft", "review-and-approve"].includes(payload.action);
  weeklyOrderTrackingMessage = approving ? "Reviewing vendor order..." : adjusting ? "Saving Weekly Plan changes..." : "Saving vendor draft...";
  try {
    const response = await fetch("/api/weekly-order-tracking", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ generatedAt, ...payload }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "The vendor draft could not be saved.");
    if (adjusting && (generatedAt !== weeklyOrderTracking.generatedAt || result.stateRevision < weeklyOrderTracking.stateRevision)) return;
    weeklyOrderTracking = normalizeWeeklyOrderTracking(result);
    weeklyOrderTrackingMessage = approving
      ? "Vendor order approved and ready for handoff."
      : payload.action === "reopen-draft" ? "Draft reopened. Remove unwanted items or use Change quantities, then review and approve again. Existing vendor carts are unchanged."
      : adjusting ? clean(result.refillMessage) || "Weekly Plan updated." : "Vendor draft saved for review.";
    if (adjusting) {
      reconcileWeeklyOrderTrackingRevision();
      const prep = result.staffPrepPlan;
      if (prep?.generatedAt === generatedAt && Array.isArray(prep?.liquorRefills)
          && weeklyOrderTracking.stateRevision >= toNumber(dashboardStaffPrepPlan.stateRevision)) {
        dashboardStaffPrepPlan = normalizeDashboardStaffPrepPlan({
          ...prep, available: true, stateRevision: weeklyOrderTracking.stateRevision,
        });
      }
    } else {
      await loadParAgentState();
    }
  } catch (error) {
    weeklyOrderTrackingMessage = error?.message || "The vendor draft could not be saved.";
  }
  renderWeeklyPlan();
  renderDashboardOverview();
}

async function saveVendorHandoffEvent(view, event) {
  try {
    const response = await fetch("/api/weekly-order-tracking", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "record-handoff",
        generatedAt: weeklyOrderTracking.generatedAt,
        draftId: view.order.id,
        vendor: view.order.vendor,
        event,
      }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "The assisted-order status could not be saved.");
    weeklyOrderTracking = normalizeWeeklyOrderTracking(result);
    weeklyOrderTrackingMessage = event === "opened_vendor" ? "Vendor handoff opened." : "Order list copied.";
    await loadParAgentState();
  } catch (error) {
    weeklyOrderTrackingMessage = error?.message || "The assisted-order status could not be saved.";
  }
  renderWeeklyPlan();
}

function renderWeeklyPlanInventoryRows(items) {
  return renderWeeklyPlanInventoryRowsView(items);
}

function getWeeklyPlanProductViewItem(item) {
  return {
    ...item,
    displayName: getCanonicalProductDisplayName(item.name),
  };
}

function renderWeeklyPlanTapRows(items, { action, unit = "kegs" } = {}) {
  return renderWeeklyPlanTapRowsView(items.map(getWeeklyPlanProductViewItem), { action, unit });
}

function renderWeeklyPlanCocktailRows(items, { editable = true, recipeDetails = () => "" } = {}) {
  const completionAvailable = dashboardStaffPrepPlan.available
    && Boolean(getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date()))
    && clean(dashboardStaffPrepPlan.generatedAt) === clean(parAgentState?.recommendations?.generatedAt);
  const viewItems = items.map((item) => ({
    ...getWeeklyPlanProductViewItem(item),
    batchSizeOz: item.batchSizeOz,
    quantityLabel: `${formatNumber(item.quantity)} label${item.quantity === 1 ? "" : "s"}`,
    completionItem: completionAvailable ? dashboardStaffPrepPlan.items.find((entry) => item.prepAdditionId
      ? entry.prepAdditionId === item.prepAdditionId
      : !entry.prepAdditionId && clean(entry.name).toLowerCase() === clean(item.name).toLowerCase()) : null,
    completionSaving: dashboardFinishWeekSaving,
  }));
  return renderWeeklyPlanCocktailRowsView(viewItems, { editable, recipeDetails });
}

function getWeeklySimpleSyrupNeed(cocktails = []) {
  const activeRecipes = getActiveRecipes();
  return calculateWeeklyIngredientPrepNeed({
    plannedItems: cocktails,
    ingredientName: "simple syrup",
    resolveRecipe: (item) => findRecipeForWallProduct(activeRecipes, item.name),
    getRecipeYieldOz: (recipe) => getRecipeTotals(recipe).oz,
    normalizeIngredientName: normalizeIngredientAlias,
  });
}

function getInventorySnapshotSimpleSyrupNeed(snapshot) {
  if (snapshot?.summary?.simpleSyrupNeed) return snapshot.summary.simpleSyrupNeed;
  const frozenPlanItems = snapshot?.kegPlanSnapshot?.items;
  if (!Array.isArray(frozenPlanItems)) return null;

  const activeRecipes = getActiveRecipes();
  const plannedCocktails = frozenPlanItems
    .filter((item) => item.actionType === "make" && toNumber(item.orderQty) > 0)
    .map((item) => {
      const name = item.orderProductName || item.name;
      const recipe = findRecipeForWallProduct(activeRecipes, name);
      return {
        name,
        quantity: toNumber(item.orderQty),
        batchSizeOz: recipe ? getRecipeTotals(recipe).oz : 0,
      };
    });

  return getWeeklySimpleSyrupNeed(plannedCocktails);
}

function formatInventorySnapshotSimpleSyrupNeed(snapshot) {
  const need = getInventorySnapshotSimpleSyrupNeed(snapshot);
  return formatSimpleSyrupNeed(need);
}

function getCurrentSnapshotSimpleSyrupNeed(snapshot) {
  const current = getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date());
  if (!current || !snapshot?.kegPlanSnapshot?.generatedAt
    || current.generatedAt !== snapshot.kegPlanSnapshot.generatedAt) return "";
  return formatSimpleSyrupNeed(getWeeklySimpleSyrupNeed(current.plan.prep.cocktails));
}

function formatSimpleSyrupNeed(need) {
  if (!need) return "Not recorded";
  if (!need.complete) {
    return need.totalOz > 0
      ? `${formatNumber(need.gallons)} gal plus recipe review`
      : "Recipe review needed";
  }
  if (need.totalOz <= 0) return "0 gal";
  return `${formatNumber(need.gallons)} gal`;
}

function renderWeeklyPlanLiquorTapRows(items) {
  return renderWeeklyPlanLiquorTapRowsView(items);
}

function renderWeeklyPlanLiquorRefillRows(items) {
  const completionAvailable = dashboardStaffPrepPlan.available
    && Array.isArray(dashboardStaffPrepPlan.liquorRefills)
    && Boolean(getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date()))
    && clean(dashboardStaffPrepPlan.generatedAt) === clean(parAgentState?.recommendations?.generatedAt);
  // The saved checklist can have fewer bottles or no refills after a supplier edit.
  const refills = completionAvailable ? dashboardStaffPrepPlan.liquorRefills : items;
  return renderWeeklyPlanLiquorRefillRowsView(refills.map((item) => ({
    ...getWeeklyPlanProductViewItem(item),
    completionItem: completionAvailable ? item : undefined,
    completionSaving: dashboardFinishWeekSaving,
  })), { editable: completionAvailable && !isEmployeeDashboard });
}

function renderWeeklyPlanGroup(title, count, content, accent = "") {
  return renderWeeklyPlanGroupView(title, count, content, accent);
}

function getLatestPriceTimestamp() {
  return [...Object.values(priceOverrides), ...Object.values(kegPriceOverrides)]
    .map((entry) => clean(entry?.updatedAt))
    .map((value) => {
      const embeddedDate = value.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
      const time = new Date(embeddedDate || value).getTime();
      return Number.isFinite(time) ? time : 0;
    })
    .reduce((latest, time) => Math.max(latest, time), 0);
}

function getWeeklyPlanMissingInventoryCount() {
  return getAutomaticInventoryCountSections()
    .reduce((total, section) => total + section.missing.length, 0);
}

function getAutomaticInventoryCountSections(now = new Date()) {
  return getInventoryCountSections(inventoryItems, inventoryCountedItemsAt, now, {
    allowTrackedBalances: true,
    inventoryContributions,
    contributionShortfalls: inventoryContributionShortfalls,
  });
}

function getInventorySnapshotFreshness(now = new Date()) {
  return getAutomaticInventoryCountSections(now).some((section) => section.tracked.length > 0)
    ? "tracked"
    : "current";
}

function getWeeklyPlanFreshness(plan) {
  const latestCompletedWeek = getCompletedMondayWeekStarts(1)[0] || null;
  const latestCompletedTime = latestCompletedWeek?.getTime() || 0;
  const requiredWeeklyUsageItems = weeklyUsageItems.filter(isWeeklyUsageRequiredItem);
  const latestCompletedUsageRowCount = latestCompletedTime
    ? requiredWeeklyUsageItems.filter((item) => (
      (item.history || []).some((entry) => getWeeklyUsageLabelTime(entry.label) === latestCompletedTime)
    )).length
    : 0;
  const requiredUsageRows = Math.max(1, requiredWeeklyUsageItems.length);
  const missingUsageItems = requiredWeeklyUsageItems.filter((item) => !(item.history || []).some(
    (entry) => getWeeklyUsageLabelTime(entry.label) === latestCompletedTime,
  ));
  const usageCoverageMessage = missingUsageItems.length
    ? `${latestCompletedUsageRowCount}/${requiredUsageRows} active taps have saved usage. Missing: ${missingUsageItems.map((item) => `Tap ${item.tapNumber} (${item.name})`).join(", ")}.`
    : "";
  const latestCompletedUsageSaved = latestCompletedTime > 0 && hasCompleteWeeklyUsageRows(
    requiredWeeklyUsageItems,
    (item) => (item.history || []).some((entry) => getWeeklyUsageLabelTime(entry.label) === latestCompletedTime),
  );
  const mondayKegPlan = getCurrentMondayKegPlanSnapshot();
  const lockedSnapshot = Boolean(getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date()));
  const liveRecommendations = !lockedSnapshot && !mondayKegPlan
    ? parAgentState?.recommendations
    : null;
  const recommendationSummary = lockedSnapshot
    ? parAgentState?.recommendations?.summary || {}
    : mondayKegPlan?.summary || liveRecommendations?.summary || {};
  const inventorySnapshotCurrent = Boolean(mondayKegPlan);
  const readiness = evaluateWeeklyPlanReadiness({
    parInitialized: Boolean(parAgentState?.initialized),
    recommendationGeneratedAt: lockedSnapshot
      ? parAgentState?.recommendations?.generatedAt
      : mondayKegPlan?.generatedAt || liveRecommendations?.generatedAt,
    recommendationError: lockedSnapshot ? "" : parAgentError || (parAgentStateOutbox ? "Keg Levels has an unsynced recovery operation." : ""),
    recommendationInventoryMissing: Boolean(recommendationSummary.inventoryStateMissing),
    recommendationSourceCurrent: lockedSnapshot || Boolean(mondayKegPlan) || Boolean(liveRecommendations?.generatedAt),
    parInputsChangedAt: lockedSnapshot ? "" : parAgentInputsChangedAt,
    weeklyUsageInitialized: weeklyUsageSharedInitialized,
    weeklyUsageSavePending: lockedSnapshot ? false : weeklyUsageSharedSaving || weeklyUsageSharedPendingWrites > 0 || Boolean(weeklyUsageSharedSaveTimer) || Boolean(weeklyUsageSharedOutbox),
    weeklyUsageSaveError: lockedSnapshot ? "" : weeklyUsageSharedSaveError || (!weeklyUsageSharedOutboxDurable ? "Pending Weekly Usage could not be stored durably in this browser." : ""),
    latestCompletedUsageSaved: lockedSnapshot ? true : latestCompletedUsageSaved,
    usageCoverageMessage,
    weeklyUsageLastSyncAt: mondayKegPlan?.generatedAt || weeklyUsageLastSyncAt,
    inventoryInitialized: inventorySharedInitialized,
    inventorySnapshotCurrent: lockedSnapshot || inventorySnapshotCurrent,
    inventorySavePending: lockedSnapshot ? false : inventorySharedSaving || inventoryFieldSyncPendingCount > 0 || inventoryFieldSyncTimers.size > 0 || Object.keys(inventoryFieldOutbox).length > 0 || inventoryActionOutbox.length > 0,
    inventorySaveError: lockedSnapshot ? "" : inventorySharedSaveError || (!inventoryFieldOutboxDurable || !inventoryActionOutboxDurable ? "Pending Inventory changes could not be stored durably in this browser." : ""),
    missingInventoryCount: lockedSnapshot ? 0 : getWeeklyPlanMissingInventoryCount(),
    heldLineCount: plan.summary.heldLineCount,
    excludedLineCount: plan.summary.heldInventoryRuleCount,
    missingPriceCount: plan.summary.missingPriceCount,
    lockedForWeek: lockedSnapshot,
  });
  return {
    latestCompletedWeek,
    latestCompletedUsageSaved,
    latestCompletedUsageRowCount,
    requiredUsageRows,
    usageCoverageMessage,
    lockedSnapshot,
    readiness,
  };
}

function getDashboardSharedOverviewSource() {
  return {
    available: dashboardSharedProvisioned,
    provisioned: dashboardSharedProvisioned,
    initialized: Boolean(dashboardSharedState.initialized),
    savePending: ["loading", "importing", "saving"].includes(dashboardSharedSyncStatus)
      || dashboardSharedPendingSlices.size > 0
      || getDashboardSharedOutboxPaths().length > 0,
    saveError: ["conflict", "offline"].includes(dashboardSharedSyncStatus)
      ? dashboardSharedSyncMessage
      : "",
    unsavedCount: getDashboardSharedOutboxPaths().length,
    durable: dashboardSharedOutboxDurable && dashboardSharedLocalCacheDurable,
    setupMessage: dashboardSharedState.initialized ? "" : dashboardSharedSyncMessage,
    setupActionAvailable: dashboardSharedSyncStatus === "setup",
  };
}

function getInventorySharedOverviewSource() {
  const unsavedCount = inventoryFieldSyncPendingCount
    + inventoryFieldSyncTimers.size
    + Object.keys(inventoryFieldOutbox).length
    + inventoryActionOutbox.length;
  return {
    available: inventorySharedProvisioned,
    provisioned: inventorySharedProvisioned,
    initialized: inventorySharedInitialized,
    savePending: inventorySharedSaving || unsavedCount > 0,
    saveError: inventorySharedSaveError,
    unsavedCount,
    durable: inventoryFieldOutboxDurable && inventoryActionOutboxDurable,
  };
}

function getWeeklyUsageSharedOverviewSource() {
  const unsavedCount = weeklyUsageSharedPendingWrites
    + Number(Boolean(weeklyUsageSharedSaveTimer))
    + Number(Boolean(weeklyUsageSharedOutbox));
  return {
    available: weeklyUsageSharedProvisioned,
    provisioned: weeklyUsageSharedProvisioned,
    initialized: weeklyUsageSharedInitialized,
    savePending: weeklyUsageSharedSaving || unsavedCount > 0,
    saveError: weeklyUsageSharedSaveError,
    unsavedCount,
    durable: weeklyUsageSharedOutboxDurable,
  };
}

function getKegLevelsSharedOverviewSource() {
  return {
    available: Boolean(parAgentState),
    provisioned: Boolean(parAgentState),
    initialized: Boolean(parAgentState?.initialized),
    savePending: Boolean(parAgentStateSyncTimer || parAgentStateOutbox),
    // Recommendation refresh errors are shown by the Weekly Plan itself. Only
    // report a shared-save error here when a recovery copy is actually waiting
    // to be published; otherwise one failed refresh is mislabeled as lost data.
    saveError: parAgentStateOutbox ? parAgentError : "",
    hasOutbox: Boolean(parAgentStateOutbox),
    durable: parAgentStateOutboxDurable,
  };
}

function getPmbKegLevelOverviewFeed() {
  const expectedCount = kegWallItems.length;
  const capturedCount = kegWallItems.filter((item) => {
    const row = getKegLiveRow(item);
    return row?.levelAvailable !== false
      && row?.fillLevelPercent != null
      && Number.isFinite(Number(row.fillLevelPercent));
  }).length;
  const hasCompleteSnapshot = Boolean(kegUpdatedAt)
    && expectedCount > 0
    && capturedCount === expectedCount;
  const status = kegSyncLoading
    ? "loading"
    : kegLiveLevelsStale
      ? hasCompleteSnapshot
        ? "stale"
        : "offline"
    : kegUpdatedAt
      ? capturedCount < expectedCount
        ? "partial"
        : "online"
      : kegSyncAttempted
        ? "offline"
        : "not-checked";
  return {
    status,
    capturedCount,
    expectedCount: status === "not-checked" ? 0 : expectedCount,
    updatedAt: kegUpdatedAt,
    reason: kegLiveLevelsError,
    error: !kegUpdatedAt && kegSyncAttempted ? kegSyncMessage : "",
  };
}

function getCurrentTapPricingCoverage() {
  return getTapPricingCoverage({
    assignments: liveTapPricingAssignments,
    priceItems: liveTapPriceItems,
    expectedTapNumbers: kegWallItems.map(item => toNumber(item.tapNumber)),
    updatedAt: liveTapPricingUpdatedAt,
  });
}

function getPmbPricingOverviewFeed() {
  const coverage = getCurrentTapPricingCoverage();
  const pricedTapCount = kegWallItems.filter((item) => {
    const liveItem = kegLiveLevels.get(`tap:${toNumber(item?.tapNumber)}`);
    const currentName = clean(liveItem?.name || item?.brand);
    return !/^coming soon!?$/i.test(currentName);
  }).length;
  const expectedCount = coverage?.expectedCount ?? (pricedTapCount || liveTapPriceItems.length);
  const capturedCount = coverage?.capturedCount ?? liveTapPriceItems.length;
  const status = tapPricingSyncLoading
    ? "loading"
    : liveTapPricingUpdatedAt
      ? expectedCount > 0 && capturedCount < expectedCount
        ? "partial"
        : "online"
      : tapPricingSyncAttempted
        ? "offline"
        : "not-checked";
  return {
    status,
    capturedCount,
    expectedCount: status === "not-checked" ? 0 : expectedCount,
    updatedAt: liveTapPricingUpdatedAt,
    error: !liveTapPricingUpdatedAt && tapPricingSyncAttempted ? liveTapPricingMessage : "",
  };
}

function getDashboardCompletedPrepItems() {
  if (!dashboardStaffPrepPlan.available) return [];
  return dashboardStaffPrepPlan.items
    .filter((item) => item?.completed === true && clean(item?.preparedBy) && clean(item?.completedAt))
    .sort((left, right) => Date.parse(right.completedAt) - Date.parse(left.completedAt));
}

function formatDashboardPrepTime(value) {
  const calendarDate = formatCalendarDate(value);
  if (calendarDate) return calendarDate;
  const completedAt = new Date(value);
  if (Number.isNaN(completedAt.getTime())) return "Time unavailable";
  return completedAt.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function renderDashboardCompletedPrep() {
  const completedItems = getDashboardCompletedPrepItems();
  if (!completedItems.length) return "";
  return `
    <section class="dashboard-prepped" aria-labelledby="dashboard-prepped-title">
      <div class="dashboard-section-heading">
        <h2 id="dashboard-prepped-title">Cocktails Prepped</h2>
        <span>${formatNumber(completedItems.length)} done</span>
      </div>
      <div class="dashboard-prepped-list">
        ${completedItems.map((item) => {
          const wall = clean(item.wall || item.walls?.[0]);
          return `
            <article class="dashboard-prepped-item">
              <span class="dashboard-prepped-check" aria-hidden="true">✓</span>
              <div>
                <strong>${escapeHtml(item.displayName || item.name)}</strong>
                <small>${wall ? `${escapeHtml(wall)} wall · ` : ""}Prepped by ${escapeHtml(item.preparedBy)}</small>
              </div>
              <time datetime="${escapeHtml(item.completedAt)}">${escapeHtml(formatDashboardPrepTime(item.completedAt))}</time>
            </article>
          `;
        }).join("")}
      </div>
    </section>
  `;
}

function getMissingPriceAlerts() {
  const pricingCoverage = getCurrentTapPricingCoverage();
  const missingTapPrices = [];
  const missingCosts = [];
  const seenTapPrices = new Set();
  const seenCosts = new Set();
  for (const assignment of pricingCoverage?.missingAssignments || []) {
    const item = kegWallItems.find(row => Number(row.tapNumber) === Number(assignment.tapNumber));
    const product = clean(assignment.product);
    if (seenTapPrices.has(product.toLowerCase())) continue;
    seenTapPrices.add(product.toLowerCase());
    missingTapPrices.push(`${product} · ${item?.wall || "Wall"} tap ${assignment.tapNumber}`);
  }
  kegWallItems.forEach((item) => {
    if (pricingCoverage?.placeholderTapNumbers.includes(Number(item.tapNumber))) return;
    const liveRow = getKegLiveRow(item);
    const resolution = getKegCanonicalResolution(item, liveRow);
    const product = String(resolution.product?.name || "").trim();
    if (!product || isPricingPlaceholder(product) || !resolution.operationallyVerified) return;
    const pricing = getKegWallPricing(item, product);
    const location = `${item.wall || "Wall"} tap ${item.tapNumber || "?"}`;
    const productKey = product.toLowerCase();
    if (!(Number(pricing.costPerOz) > 0) && !seenCosts.has(productKey)) {
      seenCosts.add(productKey);
      missingCosts.push(`${product} · ${location}`);
    }
    if (!pricingCoverage && !kegLiveLevelsStale && liveTapPricingUpdatedAt && liveRow
      && pricing.chargeAvailable !== true && !seenTapPrices.has(productKey)) {
      seenTapPrices.add(productKey);
      missingTapPrices.push(`${product} · ${location}`);
    }
  });
  getWeeklyPlanInventoryItems().forEach((item) => {
    const name = clean(item?.name);
    if (item?.id === "non-alcoholic-beer" || /^non[-\s]*alcoholic beer$/i.test(name)) return;
    const productKey = normalizeProductPriceKey(name);
    if (!name || isPricingPlaceholder(name) || !productKey || toNumber(item?.par) <= 0 || toNumber(item?.unitCost) > 0 || seenCosts.has(productKey)) return;
    seenCosts.add(productKey);
    missingCosts.push(`${name} · ${clean(item?.group) || "Inventory"}`);
  });
  const alerts = [];
  if (missingTapPrices.length) {
    alerts.push({
      id: "missing-tap-prices",
      severity: "warning",
      title: "Tap prices missing",
      message: `${formatNumber(missingTapPrices.length)} current product${missingTapPrices.length === 1 ? " needs" : "s need"} a sell price.`,
      details: missingTapPrices.slice(0, 10),
      action: { label: "Open Tap Pricing", target: "pricing" },
    });
  }
  if (missingCosts.length) {
    alerts.push({
      id: "missing-product-costs",
      severity: "warning",
      title: "Product costs missing",
      message: formatMissingCostMessage(missingCosts),
      details: missingCosts.slice(0, 10),
      action: { label: "Open Costs", target: "ingredients" },
    });
  }
  return alerts;
}

function formatMissingCostMessage(items) {
  const names = items
    .map((item) => String(item || "").split(" · ")[0].trim())
    .filter(Boolean);
  if (names.length === 1) return `${names[0]} needs a cost.`;
  if (names.length === 2) return `${names[0]} and ${names[1]} need a cost.`;
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more need a cost.`;
}

function getMondayRunModel(plan, freshness) {
  // Weekly completion comes from the persisted plan, not later live-stock edits.
  // Keep live outboxes/errors intact for recovery outside this locked workflow.
  const planLocked = hasPublishedWeeklyPlanRecommendations();
  const kegFeed = getPmbKegLevelOverviewFeed();
  const pricingFeed = getPmbPricingOverviewFeed();
  const inventoryMissingCount = planLocked ? 0 : getWeeklyPlanMissingInventoryCount();
  const inventorySaving = !planLocked && (inventorySharedSaving
    || inventoryFieldSyncPendingCount > 0
    || inventoryFieldSyncTimers.size > 0
    || Object.keys(inventoryFieldOutbox).length > 0
    || inventoryActionOutbox.length > 0);
  const mondaySnapshotSaved = Boolean(getCurrentMondayInventorySnapshot(inventoryHistory, new Date()));
  const countSections = planLocked ? [] : getAutomaticInventoryCountSections();
  const inventoryMissingSections = countSections.filter((section) => !section.complete).map((section) => section.name);
  const inventoryCountedThisWeek = planLocked || (countSections.length > 0 && inventoryMissingSections.length === 0);
  const weeklyUsageCaptured = freshness.latestCompletedUsageSaved === true && !weeklyUsageSharedSaveError;
  const pmbRefreshPending = unifiedPmbRefreshRunning
    || kegFeed.status === "loading"
    || pricingFeed.status === "loading"
    || weeklyUsageSyncLoading
    || weeklyUsageSharedSaving
    || weeklyUsageSharedPendingWrites
    || Boolean(weeklyUsageSharedSaveTimer);
  const vendorOrders = Array.isArray(weeklyOrderTracking.vendors) ? weeklyOrderTracking.vendors : [];
  const orderModel = getVendorOrderDraftModel(plan, freshness);
  const orderLineCount = orderModel.drafts.reduce((total, draft) => total + toNumber(draft.lineCount), 0);
  renderCoolerCountVerification();
  const reasonField = document.getElementById("inventory-snapshot-reason-field");
  if (reasonField) reasonField.hidden = isEasternMonday() || planLocked;
  if (inventorySubmitCountButton && !inventoryCountSubmitting) {
    inventorySubmitCountButton.hidden = planLocked;
    inventorySubmitCountButton.textContent = "Bottle inventory verified";
  }
  const tapSheets = buildTapWallPrintSheets();
  return buildMondayRunModelView({
    mainCoolerCountComplete: planLocked || hasCompletedCoolerWallCount("main"),
    karaokeCoolerCountComplete: planLocked || hasCompletedCoolerWallCount("karaoke"),
    coolerCountSaving: !planLocked && Boolean(parAgentStateOutbox),
    kegFeed,
    pricingFeed,
    inventoryMissingCount,
    inventoryCountedThisWeek,
    inventoryMissingSections,
    inventorySaving: !planLocked && (inventorySaving || inventoryCountSubmitting || weeklyPlanUpdating),
    inventorySharedInitialized,
    inventorySharedSaveError: planLocked ? "" : inventorySharedSaveError,
    mondaySnapshotSaved,
    planLocked,
    weeklyUsageCaptured,
    weeklyUsageSavePending: weeklyUsageSharedSaving || weeklyUsageSharedPendingWrites > 0
      || Boolean(weeklyUsageSharedSaveTimer || weeklyUsageSharedOutbox),
    weeklyUsageSaveError: weeklyUsageSharedSaveError,
    weeklyUsageSyncError: weeklyUsageCaptured ? "" : freshness.usageCoverageMessage || weeklyUsageSyncError,
    kegCountSaveError: parAgentStateOutbox ? parAgentError : "",
    tapRepairRefreshPending: Boolean(tapRepairRefreshTimer),
    pmbRefreshPending,
    vendorOrders,
    weeklyOrderTrackingAvailable: weeklyOrderTracking.available,
    orderLineCount,
    expectedVendorCount: orderModel.drafts.length,
    orderingBlocked: orderModel.drafts.some((draft) => draft.blockers.length > 0)
      || (plan.review?.heldRecommendations?.length || 0) > 0,
    tapSheets,
    planActionable: ["ready", "review"].includes(freshness.readiness?.status),
  });
}

function renderMondayRun(run) {
  return renderMondayRunView(run, { unlocking: weeklyPlanUpdating });
}

function renderMondayRunCompact(run) {
  return renderMondayRunCompactView(run);
}

function openWeeklyOrder() {
  if (!weeklyOrderController) {
    weeklyOrderController = createWeeklyOrderController({
      root: document.querySelector("#weekly-order"),
      getContext: () => ({
        weekLabel: formatOperatingWeekLabel(),
        planLocked: Boolean(getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date())),
        needsReason: !isEasternMonday(),
        ready: Boolean(parAgentState?.initialized && inventorySharedInitialized && kegWallItems.length && inventoryItems.length),
      }),
      getRows: getWeeklyOrderRows,
      saveStep: saveWeeklyOrderStep,
      savePlan: saveWeeklyOrderPlan,
      openPlan: () => openMondayRunStep("orders", "weekly-plan"),
      exit: () => switchTab("dashboard"),
    });
  }
  weeklyOrderController.open();
}

function getWeeklyOrderRows(stepId) {
  const step = WEEKLY_ORDER_STEPS.find((entry) => entry.id === stepId);
  if (!step) return [];
  const items = groupInventoryForDisplay(inventoryItems).flatMap(([, rows]) => rows);
  if (step.type === "inventory") {
    return buildWeeklyOrderInventoryRows(items, step.group, inventoryOnHandOverrides);
  }
  const rows = buildWeeklyOrderCoolerRows(kegWallItems.map((item) => {
    const name = getKegDisplayBrand(item, getKegLiveRow(item));
    const key = getKegItemKey(item);
    return {
      key, wall: item.wall, tapNumber: item.tapNumber,
      name: getTapOrderProductName({ ...item, name }, getSavedTapOrderProduct({ ...item, name }, weeklyUsageItems, weeklyUsageArchivedItems)),
      isLiquorTap: isLiquorOunceTap(toNumber(item.tapNumber)),
      onHand: kegOnHandOverrides[key],
      onDeck: getKegOnDeckItem(item),
    };
  }), step.wall);
  if (step.id === "karaoke") {
    rows.push(...buildWeeklyOrderInventoryRows(items, "Karaoke Cooler", inventoryOnHandOverrides));
  }
  return rows;
}

function weeklyOrderCountsChangedError(stepId) {
  const error = new Error("Saved counts changed while this screen was open. Check the highlighted numbers, then choose Next again.");
  error.code = "WEEKLY_ORDER_COUNTS_CHANGED";
  error.latestRows = getWeeklyOrderRows(stepId);
  return error;
}

async function saveWeeklyOrderStep(stepId, rows) {
  const verifiedAt = new Date();
  const step = WEEKLY_ORDER_STEPS.find((entry) => entry.id === stepId);
  if (!step || hasPublishedWeeklyPlanRecommendations()) throw new Error("This week's plan is already saved. Open the weekly plan to continue.");
  const coolerRows = step.type === "cooler" ? rows.filter((row) => row.kind !== "inventory") : [];
  const inventoryRows = step.type === "cooler" ? rows.filter((row) => row.kind === "inventory") : rows;
  // Karaoke includes Simple Syrup. Refresh both stores before writing either,
  // including when syrup was added after this screen was first opened.
  const checksInventory = step.type === "inventory" || step.id === "karaoke";
  if (step.type === "cooler") {
    if (!parAgentState?.initialized) throw new Error("Cooler counts are still loading. Please try again.");
    if (!await flushPendingParAgentStateSync()) throw new Error("The cooler counts have not finished saving. Your numbers are still here. Choose Next to try again.");
    const latest = await requestParAgentState();
    if (!latest.initialized) throw new Error("Cooler counts could not be loaded. Your numbers are still here.");
    applyParAgentState(latest);
  }
  if (checksInventory) await refreshInventoryForSubmit();
  if (hasPublishedWeeklyPlanRecommendations()) throw new Error("This week's plan was saved on another screen. Open the weekly plan to continue.");
  if (weeklyOrderRowsChanged(rows, getWeeklyOrderRows(stepId))) throw weeklyOrderCountsChangedError(stepId);
  const inventoryChanges = inventoryRows.map((row) => ({
    id: row.id, field: "onHand", value: row.value, expectedValue: clean(inventoryOnHandOverrides[row.id]),
  }));
  if (step.type === "cooler") {
    coolerRows.forEach((row) => {
      if (row.kind === "on-deck") {
        const saved = kegOnDeckOverrides[row.key];
        kegOnDeckOverrides[row.key] = {
          ...(typeof saved === "object" ? saved : getKegOnDeckItem(row.key)),
          onHand: row.value, updatedAt: new Date().toISOString(),
        };
      } else {
        kegOnHandOverrides[row.key] = row.value;
      }
    });
    saveKegOnHandOverrides();
    saveKegOnDeckOverrides();
    scheduleParAgentStateSync({ immediate: true });
    if (!await flushPendingParAgentStateSync()) throw new Error("The cooler counts have not finished saving. Your numbers are still here. Choose Next to try again.");
  }
  if (inventoryRows.length) {
    if (weeklyOrderRowsChanged(rows, getWeeklyOrderRows(stepId))) throw weeklyOrderCountsChangedError(stepId);
    const saved = await runSharedInventoryAction({
      action: "batch-update-fields", source: "section-count",
      changes: inventoryChanges,
    }, { successMessage: `${step.label} counts saved.`, rebuild: true });
    if (!saved) throw new Error("The inventory counts have not finished saving. Your numbers are still here. Choose Next to try again.");
  }
  // A mixed cooler stop is verified only after both stores accept its counts.
  // Inventory can preserve a newer field without reporting a failed request.
  const savedRows = new Map(getWeeklyOrderRows(stepId).map((row) => [row.id, row]));
  if (savedRows.size !== rows.length || rows.some((row) => savedRows.get(row.id)?.value !== row.value || savedRows.get(row.id)?.identity !== row.identity)) {
    throw weeklyOrderCountsChangedError(stepId);
  }
  if (step.type === "cooler") {
    completeCoolerWallCount(step.wall, verifiedAt);
    renderKegLevels();
  }
  if (checksInventory) renderInventory();
  renderDashboardOverview();
}

async function saveWeeklyOrderPlan(reason) {
  weeklyPlanOutsideMondayReason = clean(reason);
  weeklyPlanRefreshMessage = "";
  inventorySharedMessage = "";
  const reasonInput = document.querySelector("#inventory-snapshot-reason");
  if (reasonInput) reasonInput.value = weeklyPlanOutsideMondayReason;
  // Each location was already saved by Next. Capture the shared counts without
  // submitting them all again with a new physical-count timestamp.
  await runWeeklyPlanUpdate();
  if (!getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date())) {
    throw new Error(weeklyPlanRefreshMessage || inventorySharedMessage || "Your counts are saved. Choose Save weekly plan to try again.");
  }
}

function openMondayRunStep(stepId, target) {
  if (target === "weekly-order") {
    switchTab("weekly-order");
    return;
  }
  if (stepId === "pmb") {
    void runUnifiedPmbRefresh();
    return;
  }
  const targetTab = clean(target) || "weekly-plan";
  if (stepId === "cooler" || stepId === "karaoke") {
    openCoolerCountWall(stepId === "karaoke" ? "karaoke" : "main");
    return;
  }
  if (stepId === "inventory") {
    const filter = document.querySelector("#inventory-group-filter");
    if (filter) {
      filter.dataset.group = "all";
      filter.open = false;
      filter.querySelector(".keg-wall-filter__title").textContent = "Current Inventory";
      filter.querySelectorAll("[data-inventory-group-filter]").forEach(option => {
        const active = option.dataset.inventoryGroupFilter === "all";
        option.classList.toggle("is-active", active);
        option.setAttribute("aria-pressed", String(active));
      });
    }
    renderInventory();
  }
  switchTab(targetTab);
  if (targetTab === "inventory") {
    requestAnimationFrame(() => document.querySelector("#inventory-panel")?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }
  if (targetTab !== "weekly-plan") return;

  if (weeklyPlan?.querySelector("[data-supplier-order-flow]")) {
    if (stepId === "orders") supplierOrderFlow.show("orders");
    else if (stepId === "prep") supplierOrderFlow.show("prep");
    else if (stepId === "finish") supplierOrderFlow.show(getFinishWeekProgress().sections[0]?.complete ? "prep" : "orders");
    return;
  }

  const selector = {
    orders: "#weekly-plan-orders",
    prep: ".weekly-plan-column--prep",
    finish: getFinishWeekProgress().sections[0]?.complete
      ? ".weekly-plan-phase--prep" : "#weekly-plan-orders",
    review: ".weekly-plan-header",
  }[stepId];
  if (stepId !== "plan" && !selector) return;

  requestAnimationFrame(() => {
    const saveButton = weeklyPlan?.querySelector("#run-weekly-plan-agent");
    const lateReason = weeklyPlan?.querySelector("#weekly-plan-late-reason");
    const needsLateReason = stepId === "plan"
      && lateReason instanceof HTMLInputElement
      && saveButton instanceof HTMLButtonElement
      && saveButton.disabled
      && !clean(lateReason.value);
    const destination = stepId === "plan"
      ? needsLateReason ? lateReason : saveButton
      : weeklyPlan?.querySelector(selector);
    if (needsLateReason) {
      weeklyPlanRefreshMessage = "Enter why this snapshot was saved outside Monday, then choose Save & Lock Plan.";
      const status = weeklyPlan?.querySelector("#weekly-plan-live-status");
      if (status) status.textContent = weeklyPlanRefreshMessage;
    }
    if (destination instanceof HTMLDetailsElement) destination.open = true;
    const parentDetails = destination?.closest("details");
    if (parentDetails) parentDetails.open = true;
    destination?.scrollIntoView({ block: "center", behavior: "smooth" });
    if (destination instanceof HTMLInputElement || (destination instanceof HTMLButtonElement && !destination.disabled)) {
      destination.focus({ preventScroll: true });
    }
  });
}

function openCoolerCountWall(wall) {
  activeKegWallFilter = wall === "karaoke" ? "karaoke" : "main";
  inventorySpeechKegScope = activeKegWallFilter;
  coolerCountVerificationMessage = "";
  switchTab("keg-levels");
  renderKegLevels();
  requestAnimationFrame(() => {
    const heading = kegWalls?.querySelector(".keg-wall-filter > summary");
    heading?.scrollIntoView({ block: "start", behavior: "smooth" });
    heading?.focus({ preventScroll: true });
  });
}

function renderCoolerCountVerification() {
  const button = document.getElementById("cooler-count-continue");
  if (!button) return;
  const countWall = ["main", "karaoke"].includes(activeKegWallFilter);
  button.hidden = hasPublishedWeeklyPlanRecommendations();
  button.disabled = coolerCountVerifying || !parAgentState?.initialized;
  button.textContent = coolerCountVerifying ? "Saving cooler counts..."
    : !countWall ? "Start Count"
      : activeKegWallFilter === "main" ? "Main Cooler Count Verified" : "Karaoke Cooler Count Verified";
  const feedback = document.getElementById("cooler-count-feedback");
  if (feedback) {
    feedback.textContent = coolerCountVerificationMessage;
    feedback.hidden = !feedback.textContent;
  }
}

async function verifyCoolerCountAndContinue() {
  if (coolerCountVerifying || !parAgentState?.initialized || hasPublishedWeeklyPlanRecommendations()) return;
  const wall = activeKegWallFilter;
  if (!["main", "karaoke"].includes(wall)) {
    openCoolerCountWall("main");
    return;
  }
  coolerCountVerifying = true;
  coolerCountVerificationMessage = "Saving cooler counts...";
  renderCoolerCountVerification();
  try {
    if (!await flushPendingParAgentStateSync()) {
      throw new Error(parAgentError || "Cooler counts have not finished saving. Your entries are preserved; press the verification button to retry.");
    }
    coolerCountVerificationMessage = "";
    completeCoolerWallCount(wall);
    if (wall === "main") openCoolerCountWall("karaoke");
    else if (!hasCompletedCoolerWallCount("main")) openCoolerCountWall("main");
    else openMondayRunStep("inventory", "inventory");
  } catch (error) {
    coolerCountVerificationMessage = error.message || "Cooler counts could not be saved. Your entries remain here.";
  } finally {
    coolerCountVerifying = false;
    renderCoolerCountVerification();
    renderWeeklyPlan();
    renderDashboardOverview();
  }
}

document.addEventListener("click", (event) => {
  const button = event.target?.closest?.("#cooler-count-continue");
  if (!button || button.disabled) return;
  void verifyCoolerCountAndContinue();
});

let tapRepairBriefing = { items: [], unavailable: false };
let liveParRecommendations = null;
let tapRepairBriefingLoading = false;

async function refreshTapRepairBriefing() {
  if (tapRepairBriefingLoading) return;
  tapRepairBriefingLoading = true;
  try {
    const liveResponse = await fetch("/api/live-par", { cache: "no-store", signal: AbortSignal.timeout(10000) });
    const liveResult = liveResponse.ok ? await liveResponse.json() : null;
    liveParRecommendations = liveResult?.status === "ready" ? liveResult.recommendations : null;
  } catch {
    liveParRecommendations = null;
  }
  try {
    const response = await fetch("/api/pmb-repair-queue", { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error("Repair status unavailable");
    const result = await response.json();
    if (!Array.isArray(result.items)) throw new Error("Invalid repair status");
    tapRepairBriefing = { ...result, unavailable: Boolean(result.statusUnavailable) };
  } catch {
    tapRepairBriefing = { ...tapRepairBriefing, unavailable: true };
  } finally {
    tapRepairBriefingLoading = false;
    renderDashboardOverview();
  }
}

function formatComingSoonFollowUpTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function normalizeComingSoonBriefingItem(item) {
  const title = clean(item?.text || item?.title || item?.heading || item?.label);
  const match = title.match(/^Tap\s+(\d+)-\s*(?:set to coming soon\.?|Coming Soon)$/i);
  if (!match) return item;

  const tapNumber = Number(match[1]);
  const followUp = comingSoonFollowUps[String(tapNumber)] || {};
  const contactedAt = clean(followUp.contactedAt);
  const contactedBy = clean(followUp.contactedBy);
  const contactedTime = formatComingSoonFollowUpTime(contactedAt);
  const contactDetail = contactedAt
    ? `Stark Draft contacted${contactedBy ? ` by ${contactedBy}` : ""}${contactedTime ? ` · ${contactedTime}` : ""}`
    : "";
  const detail = [clean(item.detail || item.description), contactDetail]
    .filter(Boolean)
    .join("\n");
  const normalizedTitle = `Tap ${tapNumber}- Coming Soon`;

  return {
    ...item,
    text: normalizedTitle,
    title: normalizedTitle,
    heading: normalizedTitle,
    label: normalizedTitle,
    description: detail,
    detail,
    actionLabel: contactedAt ? "" : "Contacted Stark Draft",
    target: contactedAt ? (item.target || "keg-levels") : `coming-soon-contact:${tapNumber}`,
  };
}

function acknowledgeComingSoonStarkDraftContact(value) {
  const tapNumber = Number(value);
  if (!Number.isFinite(tapNumber) || tapNumber <= 0) return;
  const contactedBy = clean(window.onParDashboardIdentity?.name) || "Manager";
  comingSoonFollowUps = {
    ...comingSoonFollowUps,
    [String(tapNumber)]: {
      tapNumber,
      contactedAt: new Date().toISOString(),
      contactedBy,
    },
  };
  scheduleSharedDashboardStateSync("monitoring.comingSoonFollowUps");
  renderDashboardOverview();
}

function renderDashboardOverview() {
  if (dashboardRenderCoordinator.defer("overview", renderDashboardOverview)) return;
  if (!dashboardOverview || isEmployeeDashboard) return;
  // Loading is not a failed readiness check. Keep the real alerts intact and
  // reveal them after the initial reads, retries, or current refresh settle.
  const briefingLoading = dashboardBriefingInitialLoadPending
    || unifiedPmbRefreshRunning
    || kegSyncLoading
    || tapPricingSyncLoading
    || weeklyUsageSyncLoading;
  const lockedForWeek = hasPublishedWeeklyPlanRecommendations();
  const plan = getWeeklyPlanModel();
  const livePlan = lockedForWeek ? getWeeklyPlanModel({ live: true }) : plan;
  const freshness = getWeeklyPlanFreshness(plan);
  const usagePerformance = buildWeeklyUsagePerformance(getAnalyticsUsageItems({ includeArchived: false }), {
    category: "all",
    getFullOunces: getWeeklyUsageFullOunces,
    getCurrentAssignment: (item) => {
      const live = [...kegLiveLevels.values()].find((row) => (
        toNumber(row.tapNumber) === toNumber(item.tapNumber)
        && toNumber(row.plu) > 0 && toNumber(row.plu) === toNumber(item.plu)
        && hasExactWeeklyUsageProductNameMatch(row.name || row.tapProduct, item.name)
      ));
      return live ? { ...item, productHistory: live.productHistory || item.productHistory } : item;
    },
    limit: 10,
  });
  const pricingAdvisor = buildPricingAdvisor(
    getLiveTapPricingRows("").map(buildPricingAdvisorInput).filter((item) => isPricingAdvisorEligibleKind(item.kind)),
  );
  const recipeCoverage = getWallCocktailRecipeCoverage();
  const overview = buildDashboardOverview({
    weeklyPlan: {
        readiness: freshness.readiness,
        generatedAt: parAgentState?.recommendations?.generatedAt,
        lockedForWeek,
        summary: plan.summary,
      },
      liveWeeklyPlan: {
        available: true,
        summary: livePlan.summary,
      },
    shared: {
      dashboard: getDashboardSharedOverviewSource(),
      inventory: getInventorySharedOverviewSource(),
      weeklyUsage: getWeeklyUsageSharedOverviewSource(),
      kegLevels: getKegLevelsSharedOverviewSource(),
    },
    pmb: {
      kegLevels: getPmbKegLevelOverviewFeed(),
      pricing: getPmbPricingOverviewFeed(),
    },
    usage: {
      initialized: weeklyUsageSharedInitialized,
      lastSyncAt: weeklyUsageLastSyncAt,
      performance: usagePerformance,
    },
    pricing: {
      targetMarginPercent: DEFAULT_BEER_TARGET_MARGIN,
      advisorSummary: pricingAdvisor.summary,
    },
    inventory: { missingCurrentCount: getWeeklyPlanMissingInventoryCount() },
    orders: {
      available: weeklyOrderTracking.available,
      vendors: weeklyOrderTracking.vendors,
      notReceivedItems:
        weeklyOrderTracking.activeNotReceivedItems || weeklyOrderTracking.notReceivedItems,
    },
    prep: dashboardStaffPrepPlan,
    recipes: { missingRecipeCount: recipeCoverage.missing.length },
    deferred: { cocktailIngredientNetting: true },
  }, { now: new Date() });
  const tapPrintSheets = isDashboardSetupReady() ? buildTapWallPrintSheets() : [];
  const tapPrintAlerts = getTapWallPrintAlerts(tapPrintSheets);
  const missingPriceAlerts = getMissingPriceAlerts();
  const currentSnapshot = getCurrentMondayInventorySnapshot(inventoryHistory, new Date());
  const priorSnapshot = [...inventoryHistory]
    .filter((snapshot) => snapshot?.completion && snapshot.id !== currentSnapshot?.id)
    .sort((left, right) => String(right.weekOf || "").localeCompare(String(left.weekOf || "")))[0];
  const priorCompletion = priorSnapshot ? getWeeklySnapshotCompletionSummary(priorSnapshot) : null;
  const priorAlert = buildPriorWeekWorkAlert(priorSnapshot, priorCompletion, currentSnapshot, prepCarryForwards);
  const priorWeekAlerts = priorAlert ? [priorAlert] : [];
  overview.alerts = sortDashboardOverviewAlerts([
    ...tapPrintAlerts,
    ...missingPriceAlerts,
    ...priorWeekAlerts,
    ...overview.alerts,
  ]);
  overview.alertCounts = {
    ...overview.alertCounts,
    warning: overview.alertCounts.warning + tapPrintAlerts.length + missingPriceAlerts.length + priorWeekAlerts.length,
  };
  const mondayRun = getMondayRunModel(plan, freshness);
    const briefing = buildThirtySecondBriefing({
      overview,
      mondayRun,
      readiness: freshness.readiness,
      staffPrepPlan: dashboardStaffPrepPlan,
      orders: weeklyOrderTracking,
      tapReplacementOverrides,
      comingSoonItems,
      currentTapAssignments: kegWallItems.map((item) => {
        const tap = { ...item, name: getKegDisplayBrand(item) };
        const saved = getSavedTapOrderProduct(tap, weeklyUsageItems, weeklyUsageArchivedItems);
        return { tapNumber: item.tapNumber, name: getTapOrderProductName(tap, saved) || tap.name };
      }),
      tapPrintSheets,
    });
    const visibleKpis = overview.kpis.filter((kpi) => (
      !["items-to-order", "cocktails-to-make"].includes(kpi.id)
    ));

    const briefingLines = briefing.lines.filter((item) => !(
      clean(item.text) === "Tap sheets need printing"
      && briefing.lines.some((candidate) => /^Next:\s*Print tap sheets\b/i.test(clean(candidate.text)))
    )).map(normalizeComingSoonBriefingItem);

    const currentBriefingIssues = briefingLines.flatMap((item) => {
      if (["next", "ready"].includes(item.tone)) return [];
      if (item.tone !== "plan") return [item];
      // Routine prep stays in the plan; overdue delivery checks remain visible.
      const bullets = (item.bullets || []).filter((bullet) => !/^\d+ (?:cocktails? left to be made|liquor refills? left to complete)$/i.test(clean(bullet)));
      return bullets.length ? [{ ...item, text: "Delivery needs attention", tone: "warning", bullets }] : [];
    });
    const repairTime = tapRepairBriefing.nextRunAt ? new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    }).format(new Date(tapRepairBriefing.nextRunAt)) : "";
    for (const repair of tapRepairBriefing.items) {
      currentBriefingIssues.push({
        text: `Tap ${repair.tapNumber} - ${repair.name}`,
        tone: "ready",
        informational: true,
        detail: repair.state === "awaiting-verification"
          ? "Automatic fix sent; waiting for repair confirmation."
          : repair.state === "paused"
            ? "Automatic fix pending; scheduled repairs are paused."
            : `Automatic fix queued${repairTime ? ` for ${repairTime} Eastern` : " for the next approved repair window"}. No action needed.${repair.fresh ? "" : " Saved status; live assignment will be checked before repair."}`,
      });
    }
    if (tapRepairBriefing.unavailable) currentBriefingIssues.push({
      text: "Automatic tap repairs", tone: "ready", informational: true,
      detail: "Repair status could not be checked. Retrying automatically; completion is not yet confirmed.",
    });
    const supplierPriceAlerts = briefingLoading ? "" : renderSupplierPriceAlerts();
    const briefingAllWell = !briefingLoading && !currentBriefingIssues.length && !supplierPriceAlerts.trim();

    dashboardOverview.innerHTML = `
    <header class="dashboard-overview-hero dashboard-overview-hero--${escapeHtml(overview.status)} dashboard-overview-hero--compact">
      <div class="dashboard-overview-hero__copy">
        <h2>This week</h2>
      </div>
    </header>

    <section class="thirty-second-briefing" aria-labelledby="thirty-second-briefing-title" aria-busy="${briefingLoading}">
      <header>
        <h2 id="thirty-second-briefing-title"${briefingAllWell ? ' style="width: 100%; text-align: center;"' : ""}>${briefingAllWell ? '<span aria-hidden="true">&#127775;</span> All is Well <span aria-hidden="true">&#127775;</span>' : "Beverage Brief"}</h2>
      </header>
      ${briefingAllWell ? '<p style="margin: 6px 0 0; text-align: center; font-size: .85rem; color: var(--muted);">No current issues</p>' : ""}
        <div class="thirty-second-briefing__lines"${briefingAllWell ? " hidden" : ""}>
          ${briefingLoading ? '<p class="sync-status" role="status">Checking the latest information...</p>' : supplierPriceAlerts}
          ${(briefingLoading ? [] : currentBriefingIssues).map((item) => {
            const content = `
              <strong>${escapeHtml(item.text)}</strong>
              ${item.detail ? `<small>${escapeHtml(item.detail)}</small>` : ""}
              ${Array.isArray(item.bullets) && item.bullets.length ? `
                <span class="thirty-second-briefing__bullets">
                  ${item.bullets.map((bullet) => `<span>${escapeHtml(bullet)}</span>`).join("")}
                </span>
              ` : ""}
            `;
            if (item.informational) {
              return `<div class="thirty-second-briefing__line thirty-second-briefing__line--ready" role="status">${content}</div>`;
            }
            if (item.actionLabel) {
              return `
                <div class="thirty-second-briefing__line thirty-second-briefing__line--reviewable thirty-second-briefing__line--${escapeHtml(item.tone)}">
                  <div class="thirty-second-briefing__line-main">${content}</div>
                  <button class="mini-button thirty-second-briefing__review" type="button" data-dashboard-target="${escapeHtml(item.target || "pricing")}">${escapeHtml(item.actionLabel)}</button>
                </div>
              `;
            }
            if (!item.reviewAction || !Array.isArray(item.reviewAction.itemIds) || !item.reviewAction.itemIds.length) {
              return `<button class="thirty-second-briefing__line thirty-second-briefing__line--${escapeHtml(item.tone)}" type="button" data-dashboard-target="${escapeHtml(item.target || "dashboard")}">${content}</button>`;
            }
            const encodedItemIds = encodeURIComponent(JSON.stringify(item.reviewAction.itemIds));
            return `
              <div class="thirty-second-briefing__line thirty-second-briefing__line--reviewable thirty-second-briefing__line--${escapeHtml(item.tone)}">
                <button class="thirty-second-briefing__line-main" type="button" data-dashboard-target="${escapeHtml(item.target || "weekly-plan")}">${content}</button>
                <button class="mini-button thirty-second-briefing__review" type="button" data-shortage-review="${escapeHtml(item.reviewAction.disposition)}" data-shortage-item-ids="${escapeHtml(encodedItemIds)}"${shortageReviewSaving ? " disabled" : ""}>${escapeHtml(item.reviewAction.label)}</button>
              </div>
            `;
          }).join("")}
        </div>
    </section>

    ${renderMondayRunCompact(mondayRun)}

        ${visibleKpis.length ? `<section class="dashboard-kpi-grid" aria-label="Weekly operations summary">
          ${visibleKpis.map((kpi) => {
            const showDetail = kpi.confidence !== "verified" || kpi.id === "items-to-order";
          return `
            <button class="dashboard-kpi dashboard-kpi--${escapeHtml(kpi.tone)}" type="button" data-dashboard-target="${escapeHtml(kpi.target)}">
            <span>${escapeHtml(kpi.label)}</span>
            <strong>${escapeHtml(kpi.value)}</strong>
            ${showDetail ? `<small>${escapeHtml(kpi.detail)}</small>` : ""}
            ${kpi.confidence === "verified" ? "" : `<em>${kpi.confidence === "partial" ? "Partial" : "Needs current data"}</em>`}
          </button>
          `;
        }).join("")}
      </section>` : ""}

  `;
  renderDashboardBeveragePulse();
}

function getWeeklyUsageLivePrice(item) {
  const tapNumber = toNumber(item?.tapNumber);
  const plu = toNumber(item?.plu);
  if (!tapNumber || !plu) return null;

  const matches = liveTapPriceItems.filter((livePrice) => {
    if (livePrice?.isCurrentTap !== true || clean(livePrice?.tapMatchSource) !== "pmb-tap-config") return false;
    if (toNumber(livePrice?.plu) !== plu) return false;
    const assignments = Array.isArray(livePrice.assignments) ? livePrice.assignments : [];
    return assignments.some((assignment) => toNumber(assignment?.tapNumber) === tapNumber);
  });
  return matches.length === 1 ? matches[0] : null;
}

function normalizeWeeklyUsageSellingRate(value) {
  const rate = toNumber(value);
  return rate > 0 ? Math.round(rate * 10_000) / 10_000 : null;
}

function getWeeklyUsageLiveSellingRate(priceItem, category) {
  if (getWeeklyUsagePerformanceCategory(priceItem) !== category || category === "unknown") return null;
  return normalizeWeeklyUsageSellingRate(category === "liquor"
    ? getAverageLiquorSellingPricePerOz(priceItem)
    : priceItem?.chargePerOz);
}

function getWeeklyUsagePluSellingRate(item, category) {
  const plu = toNumber(item?.plu);
  if (!(plu > 0)) return null;
  const rates = (Array.isArray(liveTapPriceItems) ? liveTapPriceItems : [])
    .filter((priceItem) => toNumber(priceItem?.plu) === plu)
    .map((priceItem) => getWeeklyUsageLiveSellingRate(priceItem, category))
    .filter((rate) => rate > 0);
  const uniqueRates = [...new Set(rates.map((rate) => rate.toFixed(4)))];
  return uniqueRates.length === 1 ? rates[0] : null;
}

function getWeeklyUsageCategoryAverageSellingRate(category) {
  if (category === "unknown") return null;
  const ratesByProduct = new Map();
  (Array.isArray(liveTapPriceItems) ? liveTapPriceItems : [])
    .filter((priceItem) => priceItem?.isCurrentTap === true
      && clean(priceItem?.tapMatchSource) === "pmb-tap-config"
      && getWeeklyUsagePerformanceCategory(priceItem) === category)
    .forEach((priceItem) => {
      const rate = getWeeklyUsageLiveSellingRate(priceItem, category);
      const key = getWeeklyUsageSellingProductKey(priceItem);
      if (!(rate > 0) || !key) return;
      const rates = ratesByProduct.get(key) || new Set();
      rates.add(rate);
      ratesByProduct.set(key, rates);
    });
  const rates = [...ratesByProduct.values()].map((values) => sum([...values]) / values.size);
  if (!rates.length) return null;
  return normalizeWeeklyUsageSellingRate(rates.reduce((sum, rate) => sum + rate, 0) / rates.length);
}

function getWeeklyUsageSellingProductKey(item) {
  return clean(item?.name).replace(/\s+[123]\s*$/, "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function getWeeklyUsageSameProductSellingRate(item, category) {
  const key = getWeeklyUsageSellingProductKey(item);
  if (!key) return null;
  const rates = (Array.isArray(liveTapPriceItems) ? liveTapPriceItems : [])
    .filter((priceItem) => priceItem?.isCurrentTap === true
      && clean(priceItem?.tapMatchSource) === "pmb-tap-config"
      && getWeeklyUsageSellingProductKey(priceItem) === key)
    .map((priceItem) => getWeeklyUsageLiveSellingRate(priceItem, category))
    .filter((rate) => rate > 0);
  return new Set(rates).size === 1 ? rates[0] : null;
}

function getWeeklyUsageSavedSellingRate(item, entry) {
  // Re-resolve estimates instead of perpetuating an old category fallback.
  if (entry?.sellingPriceEstimated === true
    || clean(entry?.sellingPriceSource) === "category-average") return null;
  if (toNumber(entry?.pricePlu) > 0 && toNumber(entry.pricePlu) !== toNumber(item?.plu)) return null;
  if (toNumber(entry?.priceTapNumber) > 0
    && toNumber(entry.priceTapNumber) !== toNumber(item?.tapNumber)) return null;
  return normalizeWeeklyUsageSellingRate(entry?.sellingPricePerOz);
}

function getWeeklyUsageItemSellingRate(item, context = {}) {
  const entryRate = getWeeklyUsageSavedSellingRate(item, context?.entry);
  if (entryRate) {
    if (context?.entry?.sellingPriceEstimated === true) context.estimated = true;
    return {
      sellingPricePerOz: entryRate,
      source: context?.entry?.sellingPriceSource || "weekly-price-snapshot",
    };
  }

  const livePrice = getWeeklyUsageLivePrice(item);
  const category = getWeeklyUsagePerformanceCategory(item);
  const liveRate = livePrice ? getWeeklyUsageLiveSellingRate(livePrice, category) : null;
  if (liveRate) return { sellingPricePerOz: liveRate, source: "pmb-current-tap" };

  const savedEntry = (Array.isArray(item?.history) ? item.history : [])
    .find((entry) => getWeeklyUsageSavedSellingRate(item, entry));
  const savedRate = getWeeklyUsageSavedSellingRate(item, savedEntry);
  if (savedRate) {
    context.estimated = true;
    return { sellingPricePerOz: savedRate, source: "saved-product-price" };
  }

  const pluRate = getWeeklyUsagePluSellingRate(item, category);
  if (pluRate) {
    context.estimated = true;
    return { sellingPricePerOz: pluRate, source: "pmb-product-plu" };
  }

  const productRate = getWeeklyUsageSameProductSellingRate(item, category);
  if (productRate) {
    context.estimated = true;
    return { sellingPricePerOz: productRate, source: "same-product-current-price" };
  }

  const categoryRate = getWeeklyUsageCategoryAverageSellingRate(category);
  if (categoryRate) {
    context.estimated = true;
    return { sellingPricePerOz: categoryRate, source: "category-average" };
  }

  return {
    sellingPricePerOz: null,
    reason: "No saved, current, or category-average selling price is available.",
  };
}

function getWeeklyUsagePriceSnapshot(item) {
  const context = {};
  const resolved = getWeeklyUsageItemSellingRate(item, context);
  const sellingPricePerOz = normalizeWeeklyUsageSellingRate(resolved?.sellingPricePerOz);
  if (!sellingPricePerOz) return {};
  return {
    sellingPricePerOz,
    sellingPriceSource: resolved?.source || "pmb-current-tap",
    sellingPriceEstimated: context.estimated === true,
    priceCapturedAt: new Date().toISOString(),
    priceTapNumber: toNumber(item?.tapNumber) || null,
    pricePlu: toNumber(item?.plu) || null,
  };
}

function getWeeklyUsageItemProfitRate(item) {
  const tapNumber = toNumber(item?.tapNumber);
  const plu = toNumber(item?.plu);
  if (!tapNumber || !plu) {
    return { grossProfitPerOz: null, reason: "Exact PMB tap and PLU identity are required." };
  }
  const livePrice = getWeeklyUsageLivePrice(item);
  if (!livePrice) {
    return { grossProfitPerOz: null, reason: "Refresh PMB prices to verify this exact physical tap." };
  }
  const category = getWeeklyUsagePerformanceCategory(item);

  if (category === "beer") {
    const kegMatches = kegPricingItems.filter((kegItem) => (
      getKegPricingKey(kegItem?.name) === getKegPricingKey(livePrice.name)
    ));
    const sellingPrice = toNumber(livePrice.chargePerOz);
    const costPerOz = kegMatches.length === 1 ? getKegCatalogUnitCost(kegMatches[0]) : 0;
    if (!sellingPrice || !costPerOz) {
      return { grossProfitPerOz: null, reason: "Verified live beer price and keg cost are required." };
    }
    return sellingPrice - costPerOz;
  }

  if (category === "cocktail") {
    const liveAliases = getTapPriceAliases(livePrice.name);
    const recipeMatches = getActiveRecipes().filter((recipe) => (
      liveAliases.some((alias) => getTapPriceAliases(recipe.title).includes(alias))
    ));
    const recipe = recipeMatches.length === 1 ? recipeMatches[0] : null;
    const sellingPrice = toNumber(livePrice.chargePerOz);
    const missingCost = recipe?.ingredients?.some((ingredient) => (
      toNumber(ingredient.oz) > 0
      && normalizeIngredientAlias(ingredient.name).toLowerCase() !== "water"
      && !(getIngredientCost(ingredient).cost > 0)
    ));
    const costPerOz = recipe && !missingCost ? getRecipeTotals(recipe).costPerOz : 0;
    if (!sellingPrice || !costPerOz) {
      return { grossProfitPerOz: null, reason: "Verified live cocktail price and complete recipe cost are required." };
    }
    return sellingPrice - costPerOz;
  }

  const ingredient = getIngredientForLiveTapPrice(livePrice);
  const costPerOz = ingredient ? getCatalogUnitCost(ingredient) : 0;
  const portions = getLiveTapPortions(livePrice);
  if (!costPerOz || portions.length !== 2 || portions.some((portion) => (
    !(toNumber(portion.price) > 0) || !(toNumber(portion.quantityOz) > 0)
  ))) {
    return {
      grossProfitPerOz: null,
      reason: "Liquor profit needs two verified PMB portion quantities and a mapped bottle cost.",
    };
  }
  const sellingRates = portions.map((portion) => toNumber(portion.price) / toNumber(portion.quantityOz));
  if (Math.abs(sellingRates[0] - sellingRates[1]) > 0.0001) {
    return {
      grossProfitPerOz: null,
      reason: "Single and Double portions have different per-ounce prices, and PMB usage does not include the portion mix.",
    };
  }
  return sellingRates[0] - costPerOz;
}

function getPerformanceProductCostPerOz(item) {
  const category = getWeeklyUsagePerformanceCategory(item);
  const livePrice = getWeeklyUsageLivePrice(item);
  const names = getTapPriceAliases(item?.name || "");
  const matchesName = (name) => getTapPriceAliases(name || "").some((alias) => names.includes(alias));
  if (category === "beer") {
    const product = getKegPricingItem(item?.name);
    const cost = product ? getKegCatalogUnitCost(product) : 0;
    return cost > 0 ? cost : null;
  }
  if (category === "cocktail") {
    const matches = recipes.filter((recipe) => matchesName(recipe.title) || matchesName(recipe.sourceTitle));
    if (matches.length !== 1) return null;
    const recipe = matches[0];
    const missingCost = recipe.ingredients.some((ingredient) => (
      toNumber(ingredient.oz) > 0
      && normalizeIngredientAlias(ingredient.name).toLowerCase() !== "water"
      && !(getIngredientCost(ingredient).cost > 0)
    ));
    const cost = missingCost ? 0 : getRecipeTotals(recipe).costPerOz;
    return cost > 0 ? cost : null;
  }
  const exactIngredient = livePrice ? getIngredientForLiveTapPrice(livePrice) : null;
  const matches = exactIngredient ? [exactIngredient] : ingredients.filter((ingredient) => matchesName(ingredient.name));
  const cost = matches.length === 1 ? getCatalogUnitCost(matches[0]) : 0;
  return cost > 0 ? cost : null;
}

function getPerformanceCurrentMarginRate(item) {
  const livePrice = getWeeklyUsageLivePrice(item);
  if (!livePrice) {
    return { grossProfitPerOz: null, reason: "Current margin requires this product's own current tap pricing." };
  }
  // Use the same recipe mapping, draft selling price, and cost calculation as
  // the Pricing table. Historical snapshots belong to profit/sales, not here.
  const recipe = getRecipeForLiveTapPrice(livePrice);
  if (recipe) {
    const chargePerOz = toNumber(chargeOverrides[recipe.id])
      || livePrice.chargePerOz || recipe.defaultChargePerOz || 0;
    const pricing = calculateRecipePricing(recipe, chargePerOz);
    if (!(pricing.chargePerOz > 0) || !(pricing.costPerOz > 0)) {
      return { grossProfitPerOz: null, reason: "Current recipe price and cost are required." };
    }
    return {
      grossProfitPerOz: pricing.profitPerOz,
      sellingPricePerOz: pricing.chargePerOz,
      estimated: true,
    };
  }
  const kegItem = getKegPricingItemForLiveTapPrice(livePrice);
  const ingredient = kegItem ? null : getIngredientForLiveTapPrice(livePrice);
  const costPerOz = kegItem ? getKegCatalogUnitCost(kegItem)
    : ingredient ? getCatalogUnitCost(ingredient) : null;
  const category = getWeeklyUsagePerformanceCategory(item);
  const sellingPricePerOz = getWeeklyUsageLiveSellingRate(livePrice, category);
  if (!(sellingPricePerOz > 0) || !(costPerOz > 0)) {
    return { grossProfitPerOz: null, reason: "Current product pricing and mapped cost are required; category averages are not used for current margins." };
  }
  return { grossProfitPerOz: sellingPricePerOz - costPerOz, sellingPricePerOz, estimated: true };
}

function getPerformanceEstimatedProfitRate(item, context = {}) {
  const selling = getWeeklyUsageItemSellingRate(item, context);
  const sellingPricePerOz = toNumber(selling?.sellingPricePerOz);
  const category = getWeeklyUsagePerformanceCategory(item);
  let costPerOz = getPerformanceProductCostPerOz(item);
  let costSource = "product recipe or bottle/keg cost";
  if (!(costPerOz > 0)) {
    const costsByProduct = new Map();
    weeklyUsageItems.filter((candidate) => getWeeklyUsagePerformanceCategory(candidate) === category)
      .forEach((candidate) => {
        const cost = getPerformanceProductCostPerOz(candidate);
        if (cost > 0) costsByProduct.set(normalizeTapPriceKey(candidate.name), cost);
      });
    const costs = [...costsByProduct.values()];
    costPerOz = costs.length ? sum(costs) / costs.length : null;
    costSource = `${category} category-average cost`;
  }
  if (!(sellingPricePerOz > 0) || !(costPerOz > 0)) {
    return { grossProfitPerOz: null, reason: "Neither product pricing nor a usable same-category price/cost estimate is available." };
  }
  return {
    grossProfitPerOz: sellingPricePerOz - costPerOz,
    sellingPricePerOz,
    estimated: true,
    reason: `Estimated using ${selling.source || "available selling rates"} and ${costSource}; liquor uses average portion pricing when needed.`,
  };
}

function renderProductNewBadge(newBadge) {
  if (!newBadge) return "";
  const label = escapeHtml(`Added: ${newBadge.date}`);
  return `<details class="tap-product-detail tap-new-detail">
    <summary title="${label}" aria-label="New product. ${label}"><span class="tap-new-badge">New</span></summary>
    <div class="tap-product-detail__body">${label}</div>
  </details>`;
}

function getRankingNewBadge(row) {
  const products = row.sourceProducts || [];
  if (!products.length) return null;
  const badges = products.map((product) => getTapNewBadge(product));
  // A grouped product is new only when every original PMB identity is known new.
  if (badges.some((badge) => !badge)) return null;
  return badges.reduce((earliest, badge) => (
    badge.firstRecordedPourAt < earliest.firstRecordedPourAt ? badge : earliest
  ));
}

function renderSellerRankingList(rows, metric, emptyMessage = "There is not enough saved PMB history for a seller list yet.") {
  if (!rows.length) {
    return `<p class="onpar-ranking-empty">${escapeHtml(emptyMessage)}</p>`;
  }
  return `<ol class="onpar-ranking-list">${rows.map((row, index) => {
    const average = metric === "volume" ? toNumber(row.averageWeeklyOz) : toNumber(row.averageWeeklyValue);
    const value = metric === "volume" ? `${formatNumber(average)} oz` : metric === "margin" ? `${formatNumber(average)}%` : money(average);
    const wallNumber = { main: "1", karaoke: "2", patio: "3" }[row.wall];
    const displayName = wallNumber ? `${clean(row.name).replace(/ [123]$/, "")} ${wallNumber}` : row.name;
    return `
      <li>
        <span class="onpar-ranking-list__rank">${index + 1}</span>
        <div class="onpar-ranking-list__product"><div class="tap-product-heading"><strong>${escapeHtml(displayName)}</strong>${renderProductNewBadge(getRankingNewBadge(row))}</div></div>
        <span class="onpar-ranking-list__value">${escapeHtml(value)}</span>
      </li>`;
  }).join("")}</ol>`;
}

function renderSellerRankingPeriod(period, { title, allTime, metric, emptyMessage, listSize }) {
  return `
    <article class="onpar-insights-period${allTime ? " onpar-insights-period--all-time" : ""}">
      <header class="onpar-insights-period__header">
        <div><p class="eyebrow">${allTime ? "Long view" : "Recent demand"}</p><h3>${escapeHtml(title)}</h3></div>
      </header>
      <div class="onpar-insights-period__body">
        <section class="onpar-ranking" aria-label="Top ${formatNumber(listSize)} sellers">
          <div class="onpar-ranking__title"><h4>Top ${formatNumber(period.top.length)}</h4><span>${metric === "margin" ? "Profit margin" : metric === "sales" ? "Avg projected sales" : metric === "profit" ? "Avg projected profit" : "Avg poured volume"}</span></div>
          ${renderSellerRankingList(period.top, metric, emptyMessage)}
        </section>
        <section class="onpar-ranking" aria-label="Bottom ${formatNumber(listSize)} sellers">
          <div class="onpar-ranking__title"><h4>Bottom ${formatNumber(period.bottom.length)}</h4><span>${metric === "margin" ? "Profit margin" : metric === "sales" ? "Avg projected sales" : metric === "profit" ? "Avg projected profit" : "Avg poured volume"}</span></div>
          ${renderSellerRankingList(period.bottom, metric, emptyMessage)}
        </section>
      </div>
    </article>`;
}

function getSellerRankingRowIdentity(row) {
  const taps = (Array.isArray(row?.tapNumbers) ? row.tapNumbers : [])
    .map((tapNumber) => toNumber(tapNumber))
    .filter(Boolean)
    .sort((a, b) => a - b)
    .join(",");
  return `${clean(row?.name).toLowerCase()}|${taps}`;
}

function getSellerRankingPeriod(period, requestedListSize) {
  const listSize = requestedListSize === 25 ? 26 : [3, 5, 10, 15, 26].includes(requestedListSize) ? requestedListSize : 5;
  const top = (period?.top || []).slice(0, listSize);
  const topIdentities = new Set(top.map(getSellerRankingRowIdentity));
  const bottom = (period?.bottom || []).slice(0, listSize);
  const overlapping = bottom.some((row) => topIdentities.has(getSellerRankingRowIdentity(row)));
  return { ...period, top, bottom, listSize, overlapping };
}

function renderOhioComplianceAlert() {
  const watch = buildOhioComplianceWatchViewModel(beverageNewsPayload?.complianceWatch, {
    acknowledgedFingerprint: ohioComplianceAcknowledgement.fingerprint,
  });
  if (!watch.isVisible) return "";
  const links = watch.sources.map((source) => `
    <a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.source || "Official Ohio source")} ↗</a>
  `).join("");
  return `
    <aside class="ohio-compliance-alert" role="region" aria-labelledby="ohio-compliance-alert-title">
      <span class="ohio-compliance-alert__marker" aria-hidden="true"></span>
      <div class="ohio-compliance-alert__copy">
        <span>Official Ohio change</span>
        <h3 id="ohio-compliance-alert-title">${escapeHtml(watch.alert.title)}</h3>
        <p>${escapeHtml(watch.alert.message)} Review the official pages before making a compliance decision.</p>
      </div>
      <div class="ohio-compliance-alert__actions">${links}<button class="ghost-button" type="button" data-ohio-compliance-reviewed>Mark reviewed</button></div>
    </aside>`;
}

function getAnalyticsUsageItems({ includeArchived = true } = {}) {
  const pendingProducts = getActiveComingSoonItems(comingSoonItems);
  const productName = (value) => clean(value).normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const matchesProductName = (left, right, usageItem) => {
    const a = productName(left);
    const b = productName(right);
    if (!a || !b) return false;
    if (a === b) return true;
    const aWall = a.match(/ ([123])$/)?.[1];
    const bWall = b.match(/ ([123])$/)?.[1];
    if (a.replace(/ [123]$/, "") !== b.replace(/ [123]$/, "")) return false;
    const usageWall = { main: "1", karaoke: "2", patio: "3" }[getDashboardPulseWall(usageItem)];
    return (!aWall || aWall === (bWall || usageWall))
      && (!bWall || bWall === (aWall || usageWall));
  };
  const items = includeArchived ? [...weeklyUsageItems, ...weeklyUsageArchivedItems] : weeklyUsageItems;
  return items.filter((item) => {
    if (!item || item.isComingSoon === true || item.comingSoon === true
      || /^(coming[ -]?soon|on[ -]?deck)$/.test(clean(item.status).toLowerCase())
      || /^(coming[ -]?soon|on[ -]?deck)$/.test(clean(item.sourceBucket).toLowerCase())) return false;
    const queued = pendingProducts.some((pending) => (
      (clean(item.comingSoonId) && clean(item.comingSoonId) === clean(pending.id))
      || (clean(item.id) && clean(item.id) === clean(pending.id))
      || [pending.name, pending.pmbProductName].some((name) => matchesProductName(name, item.name, item))
    ));
    if (!queued) return true;
    // A PMB catalog activation is not a tap installation. Only an exact live
    // assignment can supersede an outstanding Coming Soon record.
    if (kegLiveLevelsStale) return false;
    return [...kegLiveLevels.values()].some((live) => (
      toNumber(item.tapNumber) > 0
      && toNumber(live.tapNumber) === toNumber(item.tapNumber)
      && matchesProductName(live.name || live.tapProduct, item.name, item)
      && (!(toNumber(item.plu) > 0) || toNumber(live.plu) === toNumber(item.plu))
    ));
  });
}

function renderOnParInsights() {
  const container = document.querySelector("#onpar-insights");
  if (!container || isEmployeeDashboard) return;
  const recentWeekLimit = {
    "one-week": 1,
    "four-weeks": 4,
    "six-weeks": 6,
    "eight-weeks": 8,
    "twelve-weeks": 12,
    "fifty-two-weeks": 52,
  }[sellerRankingPeriod] || 6;
  const isSalesRanking = sellerRankingMetric === "sales";
  const isProfitRanking = sellerRankingMetric === "profit";
  const isMarginRanking = sellerRankingMetric === "margin";
  const isDollarRanking = isSalesRanking || isProfitRanking;
  const currentPerformanceItems = new Set(weeklyUsageItems);
  const rankingItems = getAnalyticsUsageItems({ includeArchived: sellerRankingIncludeOldTaps })
    .filter((item) => {
      if (sellerRankingIncludeOldTaps) return true;
      if (isRetiredProduct(item) || !isOperationalProduct(item)) return false;
      // Prefer the latest tap assignment, retaining saved active rows while PMB loads.
      const live = kegLiveLevels.get(`tap:${toNumber(item.tapNumber)}`);
      if (!live) return kegLiveLevels.size === 0 && currentPerformanceItems.has(item);
      const nameKey = (name) => clean(name).toLowerCase().replace(/\s+/g, " ").replace(/ [123]$/, "");
      return nameKey(live.name || live.tapProduct) === nameKey(item.name)
        && (!(toNumber(item.plu) > 0) || toNumber(live.plu) === toNumber(item.plu));
    });
  const availableCategories = new Set(rankingItems
    .filter((item) => sellerRankingWall === "all" || getDashboardPulseWall(item) === sellerRankingWall)
    .map((item) => getWeeklyUsagePerformanceCategory(item)));
  if (sellerRankingCategory !== "all" && !availableCategories.has(sellerRankingCategory)) {
    sellerRankingCategory = "all";
  }
  const rankings = buildWeeklyUsageSellerRankings(
    rankingItems,
    {
      category: sellerRankingCategory,
      wall: sellerRankingWall,
      metric: isMarginRanking ? "margin" : isDollarRanking ? "profit" : "volume",
      getFullOunces: getWeeklyUsageFullOunces,
      getGrossProfitPerOz: isMarginRanking ? getPerformanceCurrentMarginRate
        : isSalesRanking ? getWeeklyUsageItemSellingRate : getPerformanceEstimatedProfitRate,
      getSellingPricePerOz: (item) => {
        const livePrice = getWeeklyUsageLivePrice(item);
        return livePrice ? getWeeklyUsageLiveSellingRate(livePrice, getWeeklyUsagePerformanceCategory(item)) : null;
      },
      isBottomEligible: (item) => (
        sellerRankingIncludeOldTaps || (currentPerformanceItems.has(item)
        && !isRetiredProduct(item)
        && isOperationalProduct(item))
      ),
      recentWeekLimit,
      topLimit: 26,
      bottomLimit: 26,
    },
  );
  const emptyMessage = isDollarRanking || isMarginRanking
    ? isProfitRanking || isMarginRanking
      ? "No products in this filter have recorded usage and a usable product or same-category price/cost estimate."
      : "No products in this filter have enough exact PMB usage and verified current pricing."
    : "No positive poured usage is saved for this filter.";
  const selectedPeriodRankings = sellerRankingPeriod === "all-time"
      ? rankings.allTime
      : rankings.recent;
  const periodRankings = getSellerRankingPeriod(selectedPeriodRankings, sellerRankingListSize);
  const displayedListSize = periodRankings.listSize;
  const periodTitle = sellerRankingPeriod === "all-time"
    ? "All saved usage weeks"
    : recentWeekLimit === 1
      ? "Latest saved week"
      : `Last ${recentWeekLimit} saved weeks`;

  container.innerHTML = `
    <header class="onpar-insights__header onpar-rankings-header">
      <div class="onpar-rankings-heading">
        <h2 id="onpar-insights-title">Drink rankings</h2>
      </div>
      <div class="onpar-insights__controls">
        <label class="select-field"><span>Wall</span><select data-seller-ranking-wall>
          <option value="all"${sellerRankingWall === "all" ? " selected" : ""}>All walls</option>
          <option value="main"${sellerRankingWall === "main" ? " selected" : ""}>Main wall</option>
          <option value="karaoke"${sellerRankingWall === "karaoke" ? " selected" : ""}>Karaoke wall</option>
          <option value="patio"${sellerRankingWall === "patio" ? " selected" : ""}>Patio liquor wall</option>
        </select></label>
        <label class="select-field"><span>Drinks</span><select data-seller-ranking-category>
          <option value="all"${sellerRankingCategory === "all" ? " selected" : ""}>All beverages</option>
          ${[["beer", "Beer"], ["cocktail", "Cocktails"], ["liquor", "Liquor"]]
            .filter(([value]) => availableCategories.has(value))
            .map(([value, label]) => `<option value="${value}"${sellerRankingCategory === value ? " selected" : ""}>${label}</option>`).join("")}
        </select></label>
        <label class="select-field"><span>Show per list</span><select data-seller-ranking-list-size>
          ${[3, 5, 10, 15, 26].map((size) => `<option value="${size}"${displayedListSize === size ? " selected" : ""}>${size} drinks</option>`).join("")}
        </select></label>
        <label class="select-field"><span>Period</span><select data-seller-ranking-period>
          <option value="one-week"${sellerRankingPeriod === "one-week" ? " selected" : ""}>1 week</option>
          <option value="four-weeks"${sellerRankingPeriod === "four-weeks" ? " selected" : ""}>4 weeks</option>
          <option value="six-weeks"${sellerRankingPeriod === "six-weeks" ? " selected" : ""}>6 weeks</option>
          <option value="eight-weeks"${sellerRankingPeriod === "eight-weeks" ? " selected" : ""}>8 weeks</option>
          <option value="twelve-weeks"${sellerRankingPeriod === "twelve-weeks" ? " selected" : ""}>12 weeks</option>
          <option value="fifty-two-weeks"${sellerRankingPeriod === "fifty-two-weeks" ? " selected" : ""}>52 weeks</option>
          <option value="all-time"${sellerRankingPeriod === "all-time" ? " selected" : ""}>All time</option>
        </select></label>
        <label class="select-field"><span>Rank by</span><select data-seller-ranking-metric>
          <option value="volume"${sellerRankingMetric === "volume" ? " selected" : ""}>Poured volume</option>
          <option value="profit"${sellerRankingMetric === "profit" ? " selected" : ""}>Projected profit</option>
          <option value="margin"${sellerRankingMetric === "margin" ? " selected" : ""}>Profit margin</option>
        </select></label>
        <label class="onpar-rankings-toggle">
          <input type="checkbox" role="switch" data-seller-ranking-old-taps${sellerRankingIncludeOldTaps ? " checked" : ""}>
          <span>Include old taps</span>
        </label>
      </div>
    </header>
    <div class="onpar-insights__periods">
      ${isMarginRanking ? '<p class="onpar-ranking-empty">Current margins use the same current prices and product costs as Pricing, including dashboard-only price edits. Historical selling prices and category averages are not used. The selected period determines which recorded pours contribute. Products without their own current pricing are excluded. Liquor uses an estimated average Single/Double selling rate because the actual portion mix is unknown.</p>' : isProfitRanking ? '<p class="onpar-ranking-empty">Estimates, not recorded sales: poured ounces multiplied by estimated profit per ounce, averaged over the recorded weeks shown for each product, not necessarily the entire selected period. Missing weeks are not treated as zero. Saved product prices are preferred; otherwise current product pricing or same-category estimates are used. Retired products retain their own history, not their replacement tap\'s pricing. Liquor may use average Single/Double pricing because the actual portion mix is unknown.</p>' : ""}
      ${renderSellerRankingPeriod(periodRankings, { title: periodTitle, allTime: sellerRankingPeriod === "all-time", metric: sellerRankingMetric, emptyMessage, listSize: displayedListSize })}
    </div>`;
}

function getDashboardPulseWall(item) {
  const tapNumber = toNumber(item?.tapNumber);
  if (tapNumber >= 1 && tapNumber <= 20) return "patio";
  if (tapNumber >= 21 && tapNumber <= 72) return "main";
  if (tapNumber >= 73 && tapNumber <= 102) return "karaoke";
  const wall = clean(item?.wall).toLowerCase();
  return wall === "main bar" ? "main" : wall;
}

function getDashboardPulseMovementCopy(item, direction) {
  if (!item) return "Waiting for another complete PMB week.";
  const magnitude = Math.abs(toNumber(item.changePercent));
  return direction === "up"
    ? `Poured ${formatNumber(magnitude)}% more than last week.`
    : `Poured ${formatNumber(magnitude)}% less than last week.`;
}

function renderDashboardPulseStory({ tone, symbol, eyebrow, item, copy, emptyCopy }) {
  return `
    <article class="dashboard-pulse-story dashboard-pulse-story--${escapeHtml(tone)}">
      <span class="dashboard-pulse-story__symbol" aria-hidden="true">${escapeHtml(symbol)}</span>
      <p>${escapeHtml(eyebrow)}</p>
      <h3>${escapeHtml(item?.name || emptyCopy)}</h3>
      <small>${escapeHtml(item ? copy : "This insight will appear when enough PMB history is saved.")}</small>
    </article>
  `;
}

function renderDashboardPulseLeaderList(rows, metric, emptyMessage, periodWeeks = 1) {
  if (!rows.length) return `<p class="dashboard-pulse-empty">${escapeHtml(emptyMessage)}</p>`;
  const highestValue = Math.max(...rows.map((row) => toNumber(row.value)), 1);
  const weekDivisor = Math.max(1, Math.floor(toNumber(periodWeeks)) || 1);
  return `<ol class="dashboard-pulse-bars dashboard-pulse-bars--valued">${rows.map((row, index) => {
    const width = Math.max(12, Math.round((toNumber(row.value) / highestValue) * 100));
    const averageWeeklyValue = toNumber(row.value) / weekDivisor;
    const kegEquivalent = toNumber(row.kegEquivalent) / weekDivisor;
    const kegSuffix = metric === "oz"
      && ["beer", "cocktail"].includes(row.category)
      && kegEquivalent > 0
      ? ` · ${formatNumber(kegEquivalent)} keg`
      : "";
    const value = metric === "sales" ? money(averageWeeklyValue) : `${formatNumber(averageWeeklyValue)} oz${kegSuffix}`;
    return `
      <li style="grid-template-columns: 1fr; gap: 6px;">
        <div><span>${String(index + 1).padStart(2, "0")}</span><strong>${escapeHtml(row.name)}</strong><small>${escapeHtml(value)}</small></div>
        <span class="dashboard-pulse-bar" aria-hidden="true"><i style="--pulse-width: ${width}%"></i></span>
      </li>`;
  }).join("")}</ol>`;
}

function renderDashboardPulseCategoryLeaders({
  pourLeaders,
  wallLabel,
  categories = ["beer", "cocktail", "liquor"],
}) {
  const metric = pourLeaders.metric;
  const metricLabel = metric === "sales" ? "Avg $ / week" : "Avg / week";
  const categorySettings = {
    beer: {
      title: "Top beers",
      emptyCopy: `No beer pours were saved for the ${wallLabel.toLowerCase()} last week.`,
    },
    cocktail: {
      title: "Top cocktails",
      emptyCopy: `No cocktail pours were saved for the ${wallLabel.toLowerCase()} last week.`,
    },
    liquor: {
      title: "Top liquor",
      emptyCopy: metric === "sales"
        ? "Add current PMB prices to rank liquor."
        : "No liquor pours were saved for the Patio or Karaoke wall last week.",
    },
  };
  const visibleCategories = categories.filter((category) => categorySettings[category]);
  const layoutClass = visibleCategories.length === 1
    ? " dashboard-pulse-category-leaders--single"
    : visibleCategories.length === 2
      ? " dashboard-pulse-category-leaders--double"
      : "";
  return `
    <div class="dashboard-pulse-category-leaders${layoutClass}">
      ${visibleCategories.map((category) => {
        const settings = categorySettings[category];
        const headingId = `dashboard-pulse-${category}-leaders-title`;
        return `
          <section aria-labelledby="${headingId}">
            <div class="dashboard-pulse-leader-heading"><h3 id="${headingId}">${settings.title}</h3><small>${metricLabel}</small></div>
            ${renderDashboardPulseLeaderList(
              pourLeaders.sections[category].rows,
              metric,
              settings.emptyCopy,
              pourLeaders.periodWeeks,
            )}
          </section>
        `;
      }).join("")}
    </div>
  `;
}

function renderDashboardProjectedWallMix(rows = [], weekLabel = "") {
  const wallColors = {
    main: "#bf604c",
    karaoke: "#2f7ca3",
    patio: "#2f7569",
  };
  const visibleRows = rows.filter((row) => row && row.label);
  if (!visibleRows.length) return "";
  const share = (row) => row.preciseSharePercent ?? row.sharePercent;
  const percentFormatter = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const currencyFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  return `
    <div style="margin-top:18px;padding-top:16px;border-top:1px solid rgba(34, 68, 60, 0.16);">
      <div class="dashboard-pulse-sales-mix__header"><h3>Estimated profit by wall</h3><small>All walls · ${escapeHtml(weekLabel || "Selected period")}</small></div>
      <div class="dashboard-pulse-mix-bar" aria-label="Estimated profit share across all walls for ${escapeHtml(weekLabel || "selected period")}">
        ${visibleRows.filter((row) => share(row) > 0).map((row) => `<i style="--mix-share:${share(row)}%;background:${wallColors[row.wall] || "#718078"}"></i>`).join("")}
      </div>
      <div class="dashboard-pulse-mix-legend">
        ${visibleRows.map((row) => `
          <div>
            <span aria-hidden="true" style="background:${wallColors[row.wall] || "#718078"}"></span>
            <strong>${percentFormatter.format(share(row))}%</strong>
            <small>${escapeHtml(row.label)} · ${currencyFormatter.format(row.projectedSales)}</small>
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

function renderDashboardCategoryMix(mix) {
  const isProfit = mix.metric === "profit";
  const title = isProfit ? "Sales mix by estimated profit" : "Sales mix by volume";
  const header = `<div class="dashboard-pulse-sales-mix__header">
    <h3>${title}</h3><small>${escapeHtml(mix.weekLabel || "Selected period")}</small>
  </div>`;
  if (!mix.available) {
    return `<section>${header}
      <p class="dashboard-pulse-empty">${isProfit
        ? "No usable pour history or product/category pricing estimate is available for this selection."
        : "No recorded pours are available for this selection."}</p>
    </section>`;
  }
  return `
    <section>
      ${header}
      <div class="dashboard-pulse-mix-bar" aria-label="${title} for ${escapeHtml(mix.weekLabel || "selected period")}">
        ${mix.categories.filter((row) => row.sharePercent > 0).map((row) => `<i class="dashboard-pulse-mix-bar__${escapeHtml(row.category)}" style="--mix-share:${row.sharePercent}%"></i>`).join("")}
      </div>
      <div class="dashboard-pulse-mix-legend">
        ${mix.categories.map((row) => `
          <div class="dashboard-pulse-mix-legend__${escapeHtml(row.category)}">
            <span aria-hidden="true"></span>
            <strong>${formatNumber(row.sharePercent)}%</strong>
            <small>${escapeHtml(row.label)}${isProfit ? ` · ${money(row.projectedSales)}` : ""}</small>
          </div>
        `).join("")}
      </div>
      ${isProfit ? `
      <p class="dashboard-pulse-empty">
        Percentages show each category's share of estimated gross profit for the selected period. Liquor uses average Single/Double pricing when the actual portion mix is unknown.
        ${mix.unpricedTapCount ? `${mix.unpricedTapCount} tap(s) excluded because neither product pricing nor a category estimate is available.` : ""}
        ${mix.hasLosses ? "Percentages show positive category contributions only; categories with a net loss have a 0% share." : ""}
      </p>` : ""}
    </section>
  `;
}

function renderDashboardPulseHistoryStatus(profitMix) {
  // The mix stores the Monday printed on the report as a UTC calendar date.
  const monday = getCompletedMondayWeekStarts(1)[0];
  const expectedWeek = Date.UTC(monday.getFullYear(), monday.getMonth(), monday.getDate());
  const behind = !profitMix.weekStartTime || profitMix.weekStartTime < expectedWeek;
  if (!behind && !weeklyUsageDisplayReadError && !weeklyUsageSharedOutbox) return "";
  const message = weeklyUsageSharedOutbox
    ? "This browser has an unsaved report. Open Weekly Usage to review its recovery status; these estimates may differ from other devices."
    : weeklyUsageDisplayReadError
      ? "Could not check saved history. Showing the last available report; these estimates may differ from other devices."
      : profitMix.weekStartTime
        ? `History is behind. These estimates cover ${profitMix.weekLabel}; newer completed weeks are missing from this view.`
        : "No saved pour history is available for these estimates.";
  return `<div class="sync-status" role="status">
    <p>${escapeHtml(message)}</p>
    <button type="button" class="ghost-button" data-dashboard-history-refresh>Check saved history</button>
  </div>`;
}

function renderDashboardProjectedSalesMix(profitMix) {
  return `<aside class="dashboard-pulse-sales-mix">
    ${renderDashboardPulseHistoryStatus(profitMix)}
    ${renderDashboardCategoryMix(profitMix)}
    ${renderDashboardProjectedWallMix(profitMix.walls, profitMix.weekLabel)}
  </aside>`;
}

function renderDashboardBeveragePulse() {
  const containers = [
    document.querySelector("#dashboard-beverage-pulse"),
    document.querySelector("#dashboard-guest-favorites"),
  ].filter(Boolean);
  if (!containers.length || isEmployeeDashboard) return;
  const analyticsItems = getAnalyticsUsageItems();
  const activeItems = new Set(weeklyUsageItems);
  const wallItems = analyticsItems.filter((item) => activeItems.has(item)
    && (sellerRankingWall === "all" || getDashboardPulseWall(item) === sellerRankingWall));
  const trends = buildWeeklyPlanTrends(wallItems, { now: new Date(), limit: 3 });
  const recentWeekLimit = {
    "one-week": 1,
    "four-weeks": 4,
    "six-weeks": 6,
    "eight-weeks": 8,
    "twelve-weeks": 12,
    "fifty-two-weeks": 52,
    "all-time": Number.MAX_SAFE_INTEGER,
  }[sellerRankingPeriod] || 6;
  const rankings = buildWeeklyUsageSellerRankings(
    analyticsItems,
    {
      category: "all",
      wall: sellerRankingWall,
      metric: "volume",
      getFullOunces: getWeeklyUsageFullOunces,
      recentWeekLimit,
      topLimit: 3,
      bottomLimit: 3,
    },
  );
  const leaders = (sellerRankingPeriod === "all-time" ? rankings.allTime : rankings.recent).top || [];
  const pourLeaders = buildLastWeekPourLeaders(
    analyticsItems,
    {
      wall: sellerRankingWall,
      period: recentWeekLimit,
      metric: "oz",
      getFullOunces: getWeeklyUsageFullOunces,
      getSellingPricePerOz: getWeeklyUsageItemSellingRate,
      limit: 3,
    },
  );
  const profitMix = buildLastWeekProjectedSalesMix(
    analyticsItems,
    {
      wall: sellerRankingWall,
      period: recentWeekLimit,
      getFullOunces: getWeeklyUsageFullOunces,
      getSellingPricePerOz: getWeeklyUsageItemSellingRate,
      metric: "profit",
      getGrossProfitPerOz: getPerformanceEstimatedProfitRate,
    },
  );
  const favorite = leaders[0] || null;
  const favoriteName = clean(favorite?.name).toLowerCase();
  const rising = [
    ...(trends.sections.movers.risers || []),
    ...(trends.sections.sustained.items || []),
  ].find((item) => clean(item?.name).toLowerCase() !== favoriteName)
    || null;
  const lowSignal = trends.sections.emergingLow.items?.[0] || null;
  const cooling = lowSignal || trends.sections.movers.fallers?.[0] || null;
  const wallLabel = sellerRankingWall === "all" ? "All walls" : sellerRankingWall === "patio"
    ? "Patio liquor wall"
    : sellerRankingWall === "karaoke"
      ? "Karaoke wall"
      : "Main wall";
  const markup = `
    <header class="dashboard-pulse-header">
      <div class="dashboard-pulse-title-lockup">
        <span class="dashboard-pulse-brand-mark" aria-hidden="true">OPE</span>
        <h2>Guest favorites</h2>
        <span class="dashboard-pulse-brand-mark" aria-hidden="true">OPE</span>
      </div>
      <div class="dashboard-pulse-controls">
        <label class="dashboard-pulse-wall"><span>Wall</span><select data-seller-ranking-wall>
          <option value="all"${sellerRankingWall === "all" ? " selected" : ""}>All walls</option>
          <option value="main"${sellerRankingWall === "main" ? " selected" : ""}>Main wall</option>
          <option value="karaoke"${sellerRankingWall === "karaoke" ? " selected" : ""}>Karaoke wall</option>
          <option value="patio"${sellerRankingWall === "patio" ? " selected" : ""}>Patio liquor wall</option>
        </select></label>
        <label class="dashboard-pulse-wall dashboard-pulse-period"><span>Look back</span><select data-dashboard-pulse-period>
          <option value="one-week"${sellerRankingPeriod === "one-week" ? " selected" : ""}>1 week</option>
          <option value="four-weeks"${sellerRankingPeriod === "four-weeks" ? " selected" : ""}>4 weeks</option>
          <option value="six-weeks"${sellerRankingPeriod === "six-weeks" ? " selected" : ""}>6 weeks</option>
          <option value="eight-weeks"${sellerRankingPeriod === "eight-weeks" ? " selected" : ""}>8 weeks</option>
          <option value="twelve-weeks"${sellerRankingPeriod === "twelve-weeks" ? " selected" : ""}>12 weeks</option>
          <option value="fifty-two-weeks"${sellerRankingPeriod === "fifty-two-weeks" ? " selected" : ""}>52 weeks</option>
          <option value="all-time"${sellerRankingPeriod === "all-time" ? " selected" : ""}>All time</option>
        </select></label>
      </div>
    </header>
    ${renderOhioComplianceAlert()}
    <div class="dashboard-pulse-detail">
        ${renderDashboardPulseCategoryLeaders({
          pourLeaders,
          wallLabel,
          categories: sellerRankingWall === "patio"
            ? ["liquor"]
            : sellerRankingWall === "main"
              ? ["beer", "cocktail"]
              : ["beer", "cocktail", "liquor"],
        })}
    ${renderDashboardProjectedSalesMix(profitMix)}
    </div>
    <div class="dashboard-pulse-stories">
      ${renderDashboardPulseStory({
        tone: "favorite",
        symbol: "★",
        eyebrow: "Crowd favorite",
        item: favorite,
        copy: "Highest poured volume for this wall and look-back.",
        emptyCopy: "A favorite will show up here",
      })}
      ${renderDashboardPulseStory({
        tone: "rising",
        symbol: "↗",
        eyebrow: "Gaining attention",
        item: rising,
        copy: trends.sections.movers.risers?.[0]
          ? getDashboardPulseMovementCopy(rising, "up")
          : "Staying popular week after week.",
        emptyCopy: "Nothing is clearly rising yet",
      })}
      ${renderDashboardPulseStory({
        tone: "watch",
        symbol: "◌",
        eyebrow: "Worth a glance",
        item: cooling,
        copy: lowSignal
          ? `Poured ${formatNumber(Math.abs(toNumber(lowSignal.changeOz)))} oz less than its recent average.`
          : getDashboardPulseMovementCopy(cooling, "down"),
        emptyCopy: "Nothing needs special attention",
      })}
    </div>
  `;
  containers.forEach((container) => {
    container.innerHTML = markup;
  });
  // The detailed renderer is intentionally retained as a fallback for future
  // drill-down work, but it is no longer mounted on the owner Dashboard.
  void renderOnParInsights;
  void renderSellerRankingPeriod;
  void getWeeklyUsageItemProfitRate;
  void renderWeeklyPlanTrends;
}

async function loadBeverageNews({ force = false } = {}) {
  if (beverageNewsLoading || isEmployeeDashboard) return;
  beverageNewsLoading = true;
  renderDashboardOverview();

  try {
    const response = await fetch(`/api/beverage-news?scope=compliance${force ? "&refresh=1" : ""}`, {
      cache: "no-store",
      credentials: "same-origin",
      redirect: "manual",
      headers: { Accept: "application/json" },
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "Could not check official Ohio compliance sources.");
    beverageNewsPayload = result;
    establishOhioComplianceBaselineIfNeeded();
  } catch (error) {
    const message = clean(error?.message) || "Official Ohio compliance sources could not be checked.";
    beverageNewsPayload = beverageNewsPayload
      ? {
          ...beverageNewsPayload,
          status: "partial",
          errors: [...(beverageNewsPayload.errors || []), { source: "Ohio compliance watch", message }].slice(-6),
        }
      : {
          status: "offline",
          updatedAt: "",
          items: [],
          regulatoryWatch: [],
          officialResources: [],
          complianceWatch: { status: "unavailable", isComplete: false, currentFingerprint: "", sources: [] },
          errors: [{ source: "Ohio compliance watch", message }],
        };
  } finally {
    beverageNewsLoading = false;
    renderDashboardOverview();
  }
}

function getOhioComplianceView() {
  return buildOhioComplianceWatchViewModel(beverageNewsPayload?.complianceWatch, {
    acknowledgedFingerprint: ohioComplianceAcknowledgement.fingerprint,
  });
}

function saveOhioComplianceAcknowledgement(fingerprint) {
  ohioComplianceAcknowledgement = {
    ...ohioComplianceAcknowledgement,
    fingerprint: clean(fingerprint),
    acknowledgedAt: new Date().toISOString(),
  };
  scheduleSharedDashboardStateSync("monitoring.ohioComplianceAcknowledgement");
}

function getTapWallPrintKey(value) {
  return clean(value).toLowerCase().replace(/\s+/g, "-");
}

function getTapWallPrintLabel(value) {
  const key = getTapWallPrintKey(value);
  return key === "main" ? "Main" : key === "patio" ? "Patio" : key === "karaoke" ? "Karaoke" : normalizeTitle(value);
}

function hashTapWallPrintValue(value) {
  let hash = 2166136261;
  for (const character of String(value || "")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function buildTapWallPrintSheets() {
  const grouped = new Map();
  kegWallItems.forEach((item) => {
    const wallKey = getTapWallPrintKey(item.wall);
    if (!wallKey) return;
    if (!grouped.has(wallKey)) grouped.set(wallKey, []);
    const liveRow = getKegLiveRow(item);
    const onDeck = getKegOnDeckItem(item);
    grouped.get(wallKey).push({
      tapNumber: toNumber(item.tapNumber),
      product: getKegDisplayBrand(item, liveRow) || clean(item.brand) || "Unassigned",
      onDeck: clean(onDeck?.name),
    });
  });

  const wallOrder = ["main", "patio", "karaoke"];
  return [...grouped.entries()]
    .map(([key, items]) => {
      items.sort((left, right) => left.tapNumber - right.tapNumber);
      const fingerprint = hashTapWallPrintValue(JSON.stringify({ version: 1, key, items }));
      const acknowledgement = isPlainDashboardRecord(tapWallPrintAcknowledgements[key])
        ? tapWallPrintAcknowledgements[key]
        : {};
      return {
        key,
        label: getTapWallPrintLabel(key),
        items,
        fingerprint,
        printedAt: clean(acknowledgement.printedAt),
        isCurrent: clean(acknowledgement.fingerprint) === fingerprint,
      };
    })
    .sort((left, right) => {
      const leftIndex = wallOrder.indexOf(left.key);
      const rightIndex = wallOrder.indexOf(right.key);
      return (leftIndex < 0 ? wallOrder.length : leftIndex) - (rightIndex < 0 ? wallOrder.length : rightIndex);
    });
}

function getTapWallPrintAlerts(sheets) {
  const changedSheets = sheets.filter((sheet) => !sheet.isCurrent);
  if (!changedSheets.length) return [];
  return [{
    id: "tap-wall-sheets-outdated",
    severity: "warning",
    title: "Tap sheets need printing",
    message: changedSheets.map((sheet) => sheet.label).join(", ") + (changedSheets.length === 1 ? " has" : " have") + " a current or On Deck change.",
    details: changedSheets.map((sheet) => sheet.label + ": print the current " + formatNumber(sheet.items.length) + "-tap sheet."),
    action: { label: "Open Print", target: "print" },
  }];
}

function formatTapWallPrintedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not printed";
  return "Printed " + date.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function renderTapWallSheet(sheet) {
  return `
    <article class="tap-sheet-page${sheet.key === activeTapPrintWall ? " is-print-target" : ""}" data-tap-sheet="${escapeHtml(sheet.key)}"${sheet.key === activeTapPrintWall ? "" : " hidden"}>
      <header class="tap-sheet-header">
        <div><span>On Par</span><h2>${escapeHtml(sheet.label)} Wall Taps</h2></div>
        <strong>${formatNumber(sheet.items.length)} taps</strong>
      </header>
      <div class="tap-sheet-column-headings" aria-hidden="true"><span>Tap</span><span>Current</span><span>On Deck</span><span>Tap</span><span>Current</span><span>On Deck</span></div>
      <div class="tap-sheet-grid">
        ${sheet.items.map((item) => `<div class="tap-sheet-row"><strong>${formatNumber(item.tapNumber)}</strong><span>${escapeHtml(item.product)}</span><span>${item.onDeck ? escapeHtml(item.onDeck) : "—"}</span></div>`).join("")}
      </div>
      <footer>Current and On Deck tap list · ${escapeHtml(new Date().toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }))}</footer>
    </article>
  `;
}

function renderTapPrintWorkspace() {
  if (!tapPrintWorkspace || isEmployeeDashboard) return;
  const sheets = buildTapWallPrintSheets();
  if (!sheets.length) {
    tapPrintWorkspace.innerHTML = '<div class="empty-state">Tap list unavailable.</div>';
    return;
  }
  if (!sheets.some((sheet) => sheet.key === activeTapPrintWall)) activeTapPrintWall = sheets[0].key;
  const activeSheet = sheets.find((sheet) => sheet.key === activeTapPrintWall) || sheets[0];
  const canCheckPrints = isDashboardSetupReady();
  const printStatus = !canCheckPrints ? "Print history unavailable"
    : activeSheet.isCurrent ? formatTapWallPrintedAt(activeSheet.printedAt) : "Needs printing";
  tapPrintWorkspace.innerHTML = `
    <section class="tap-print-workspace">
      <header class="tap-print-toolbar">
        <div><h2>Tap sheets</h2><p>${printStatus}</p></div>
        <button class="primary-button" type="button" data-print-tap-wall="${escapeHtml(activeSheet.key)}">Print ${escapeHtml(activeSheet.label)}</button>
      </header>
      <div class="tap-print-wall-tabs" role="tablist" aria-label="Wall to print">
        ${sheets.map((sheet) => `<button class="${sheet.key === activeTapPrintWall ? "is-active" : ""}" type="button" role="tab" data-tap-print-wall="${escapeHtml(sheet.key)}" aria-selected="${sheet.key === activeTapPrintWall}">${escapeHtml(sheet.label)}${!canCheckPrints || sheet.isCurrent ? "" : '<span aria-label="Needs printing">!</span>'}</button>`).join("")}
      </div>
      <div class="tap-sheet-preview">${sheets.map(renderTapWallSheet).join("")}</div>
    </section>
  `;
}

function printTapWallSheet(wallKey) {
  const sheet = buildTapWallPrintSheets().find((entry) => entry.key === getTapWallPrintKey(wallKey));
  if (!sheet) return;
  activeTapPrintWall = sheet.key;
  renderTapPrintWorkspace();
  document.body.classList.add("tap-sheet-printing");
  let printed = false;
  try {
    window.print();
    printed = window.confirm("Did the " + sheet.label + " wall tap sheet print successfully?");
  } finally {
    document.body.classList.remove("tap-sheet-printing");
  }
  if (printed) {
    tapWallPrintAcknowledgements = {
      ...tapWallPrintAcknowledgements,
      [sheet.key]: { fingerprint: sheet.fingerprint, printedAt: new Date().toISOString() },
    };
    scheduleSharedDashboardStateSync("monitoring.ohioComplianceAcknowledgement");
  }
  renderTapPrintWorkspace();
  renderDashboardOverview();
}

function establishOhioComplianceBaselineIfNeeded() {
  const view = getOhioComplianceView();
  if (view.shouldEstablishBaseline && dashboardSharedState.initialized) {
    saveOhioComplianceAcknowledgement(view.currentFingerprint);
  }
}

function acknowledgeOhioComplianceWatch() {
  const view = getOhioComplianceView();
  if (!view.shouldAlert) return;
  saveOhioComplianceAcknowledgement(view.currentFingerprint);
  renderDashboardOverview();
}

function isWeeklyPlanRecoveryMessage(value) {
  return /revision|recovery copy|changed on another device|shared weekly usage is now/i.test(clean(value));
}

function getWeeklyPlanManagerMessage(value) {
  const message = clean(value);
  if (!message) return "";
  if (isWeeklyPlanRecoveryMessage(message)) {
    return "Shared data changed on another device. Reload current data before saving.";
  }
  if (/prompt\(\) is not supported/i.test(message)) {
    return "That action could not be completed. Reload current data and try again.";
  }
  if (/\b(fetch failed|failed to fetch|networkerror|econnrefused|econnreset|enotfound|etimedout|timed? ?out|socket hang up|aborted)\b/i.test(message)) {
    return "The connection was interrupted. Reload current data and try again.";
  }
  return message;
}

function renderWeeklyPlanReadiness(readiness) {
  const reasons = [...readiness.blockers, ...readiness.staleReasons, ...readiness.reviewReasons];
  const needsReload = reasons.some(isWeeklyPlanRecoveryMessage);
  const friendlyReasons = [...new Set(reasons.map(getWeeklyPlanManagerMessage).filter(Boolean))];
  return `
    <section class="weekly-plan-readiness weekly-plan-readiness--${escapeHtml(readiness.status)}" aria-labelledby="weekly-plan-readiness-title">
      <h3 id="weekly-plan-readiness-title">${escapeHtml(readiness.label)}</h3>
      ${friendlyReasons.length ? `<ul>${friendlyReasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}</ul>` : ""}
      ${needsReload ? '<button class="mini-button" type="button" data-weekly-plan-reload>Reload current data</button>' : ""}
    </section>
  `;
}

function vendorOrderItemLabel(name, lineType) {
  if (lineType === "Liquor tap bottle") return `${name} (tap refill)`;
  if (lineType === "Liquor bottle") return `${name} (cocktail prep / cabinet)`;
  return name;
}

function getWeeklyPlanVendorLines(plan, deferredOrders = []) {
  const deferredVendors = new Set(deferredOrders.map((item) => item.vendor));
  return groupWeeklyPlanOrdersByVendor(plan).filter((group) => !deferredVendors.has(group.vendor)).map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      quantityLabel: item.lineType === "Beer keg"
        ? `${formatNumber(item.quantity)} keg${item.quantity === 1 ? "" : "s"}`
        : item.lineType === "Liquor tap bottle"
          ? `${formatNumber(item.quantity)} bottle${item.quantity === 1 ? "" : "s"}`
        : item.casePackaged
          ? `${formatNumber(item.caseCount)} case${item.caseCount === 1 ? "" : "s"} · ${formatNumber(item.quantity)} units`
          : `${formatNumber(item.quantity)} unit${item.quantity === 1 ? "" : "s"}`,
    })),
  }));
}

function renderWeeklyPlanByVendor(plan, deferredOrders = []) {
  const groups = getWeeklyPlanVendorLines(plan, deferredOrders);
  const adjustmentsByCatalogId = new Map(weeklyOrderTracking.adjustments.map((item) => [item.catalogId, item]));
  const activeOrders = [];
  const manuallyDeferred = [];
  groups.forEach((group) => {
    const catalogItems = [...new Map(group.items.map((item) => {
      const catalogItem = findDraftLineAdjustmentCatalogItem(item, group.vendor);
      return catalogItem ? [catalogItem.catalogId, catalogItem] : null;
    }).filter(Boolean)).values()];
    const canDeferEntireOrder = catalogItems.length === group.items.length && catalogItems.length <= 100;
    const vendorIsDeferred = canDeferEntireOrder && catalogItems.every((item) => {
      const adjustment = adjustmentsByCatalogId.get(item.catalogId);
      return Boolean(adjustment) && toNumber(adjustment.quantity) === 0;
    });
    if (vendorIsDeferred) {
      const deferral = adjustmentsByCatalogId.get(catalogItems[0].catalogId);
      manuallyDeferred.push(renderWeeklyPlanGroup(
        `${group.vendor} deferred`,
        0,
        `<div class="weekly-plan-vendor-summary"><strong>${money(group.estimatedCost)}</strong><span>${escapeHtml(deferral?.reason || `Entire ${group.vendor} order deferred for this week.`)}</span></div>`,
        "held",
      ));
      return;
    }
    const deferAction = canDeferEntireOrder
      ? `<button class="mini-button" type="button" data-weekly-plan-defer-vendor="${escapeHtml(group.vendor)}" data-weekly-plan-defer-lines="${escapeHtml(JSON.stringify(catalogItems.map((item) => item.catalogId)))}">Defer entire order</button>`
      : "";
    activeOrders.push(renderWeeklyPlanGroup(
      `${group.vendor} Order`,
      sum(group.items.map((item) => toNumber(item.quantity))),
      `<div class="weekly-plan-vendor-summary"><strong>${group.hasCompletePricing ? money(group.estimatedCost) : `${money(group.estimatedCost)} subtotal`}</strong>${deferAction}</div><div class="weekly-plan-list">${group.items.map((item) => {
      const details = [
        item.tapNumbers?.length ? `Tap${item.tapNumbers.length === 1 ? "" : "s"} ${item.tapNumbers.map(formatNumber).join(", ")}` : "",
        item.hasKnownPrice === false ? "Price needed" : "",
      ].filter(Boolean).join(" · ");
      return `
        <div class="weekly-plan-item">
          <div>
            <strong>${escapeHtml(vendorOrderItemLabel(item.name, item.lineType))}</strong>
            ${details ? `<span>${escapeHtml(details)}</span>` : ""}
          </div>
          <b>${escapeHtml(item.quantityLabel)}</b>
        </div>
      `;
      }).join("")}</div>`,
    ));
  });
  const deferred = deferredOrders.map((item) => renderWeeklyPlanGroup(
    `${item.vendor} skipped`,
    0,
    `<div class="weekly-plan-vendor-summary"><strong>${money(item.estimatedTotal)}</strong><span>${escapeHtml(item.reason)}</span></div>`,
    "held",
  )).join("");
  const active = activeOrders.join("");
  const deferredForWeek = manuallyDeferred.join("");
  return active || deferredForWeek || deferred
    ? `${active}${deferredForWeek}${deferred}`
    : '<p class="weekly-plan-empty">No active purchasing lines.</p>';
}

function getCurrentVendorOrderPolicy(plan, snapshot = null) {
  if (toNumber(snapshot?.orderPolicy?.version) >= 2) {
    return normalizeVendorOrderPolicy(snapshot.orderPolicy);
  }
  const savedInventoryItems = getWeeklyPlanInventoryItems();
  const savedKegPlan = getCurrentMondayKegPlanSnapshot();
  const forecastTapInputs = savedKegPlan?.tapInputs?.length
    ? savedKegPlan.tapInputs
    : savedKegPlan?.items || [];
  const proofPrep = buildProofPrepOrderContext({
    cocktails: plan?.prep?.cocktails,
    recipes,
    inventoryItems,
    savedInventoryItems,
    recipeAliases: Object.fromEntries([...MENU_ORDER, ...NEW_RECIPE_ORDER]),
    tapInputs: forecastTapInputs,
  });
  const cocktailIngredientMinimumOrders = savedInventoryItems
    .filter((item) => item.group === "Liquor Cabinet" && !item.orderHoldReason && toNumber(item.cocktailPrepShortageUnits) > 0)
    .map((item) => {
      const packSize = normalizePackSize(item.packSize || 1);
      const shortageUnits = Math.ceil(toNumber(item.cocktailPrepShortageUnits));
      const quantity = item.casePackaged
        ? Math.ceil(shortageUnits / packSize) * packSize
        : shortageUnits;
      return {
        id: item.id,
        name: item.name,
        vendor: item.vendor,
        vendorSku: item.vendorSku,
        vendorProductName: item.vendorProductName,
        orderCategory: "liquor",
        lineType: "Liquor bottle",
        quantity,
        casePackaged: item.casePackaged,
        packSize,
        unitCost: item.unitCost,
        estimatedCost: quantity * toNumber(item.unitCost),
        hasKnownPrice: item.hasKnownPrice,
        excludeFromOrderCost: item.excludeFromOrderCost,
        onHand: item.onHand,
        par: item.par,
        reason: item.rollingPlanReason || `Cocktail prep needs ${formatNumber(item.cocktailPrepRequiredBottles)} bottle${toNumber(item.cocktailPrepRequiredBottles) === 1 ? "" : "s"}; ${formatNumber(item.onHand)} counted on hand.`,
      };
    });
  return normalizeVendorOrderPolicy({
    proofMinimum: 350,
    proofMinimumCandidates: proofPrep.candidates,
    proofPrepRequirement: savedInventoryItems.some((item) => clean(item.vendor).toLowerCase() === "proof"
      && toNumber(item.orderUnits) > 0 && !item.orderHoldReason) ? "required" : proofPrep.requirement,
    cocktailIngredientMinimumOrders,
  });
}

function getVendorOrderDraftModel(plan, freshness) {
  const snapshot = getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date());
  const model = buildUnifiedVendorOrderModel(plan, {
    snapshot,
    orderPolicy: getCurrentVendorOrderPolicy(plan, snapshot),
    freshness: freshness.readiness,
    budgetLimit: null,
    now: new Date(),
    confirmationRecipient: "samantha@onparbar.com",
    manualAdjustments: weeklyOrderTracking.adjustments,
    manualCatalog: weeklyOrderTracking.adjustmentCatalog,
  });
  return orderRehearsalMode ? buildOrderRehearsalModel(model) : model;
}

function renderVendorOrderAdjustments(vendorScope = "") {
  if (orderRehearsalMode) return "";
  const trackedVendors = weeklyOrderTracking.vendors || [];
  const placedVendors = new Set(trackedVendors.filter((vendor) => vendor.ordered === true).map((vendor) => vendor.vendor));
  const catalog = weeklyOrderTracking.adjustmentCatalog.filter((item) => item.orderable
    && !placedVendors.has(item.vendor) && (!vendorScope || item.vendor === vendorScope));
  if (!catalog.length) return "";
  const editableAdjustments = weeklyOrderTracking.adjustments.filter((item) => !placedVendors.has(item.vendor)
    && (!vendorScope || item.vendor === vendorScope));
  const savedByCatalogId = new Map(weeklyOrderTracking.adjustments.map((item) => [item.catalogId, item]));
  const lineTypesById = new Map(weeklyOrderTracking.adjustmentCatalog.map((item) => [item.catalogId, item.lineType]));
  const vendors = [...new Set(catalog.map((item) => item.vendor))].sort((left, right) => left.localeCompare(right));
  return `
    <details class="vendor-order-adjustments" data-order-adjustment-panel data-order-adjustment-vendor="${escapeHtml(vendorScope)}">
      <summary>Adjust order</summary>
      <div class="vendor-order-adjustments__fields">
        ${vendorScope ? "" : `<label data-order-adjustment-only><span>Vendor</span><select data-order-adjustment-vendor-filter><option value="">All vendors</option>${vendors.map((vendor) => `<option value="${escapeHtml(vendor)}">${escapeHtml(vendor)}</option>`).join("")}</select></label>`}
        <label data-order-adjustment-only><span>Product</span><select data-order-adjustment-product>${catalog.map((item) => {
          const saved = savedByCatalogId.get(item.catalogId);
          const currentQuantity = item.currentOrderQuantity ?? saved?.quantity ?? item.currentPlanQuantity ?? 0;
          const defaultQuantity = currentQuantity;
          const name = vendorOrderItemLabel(item.name, item.lineType);
          return `<option value="${escapeHtml(item.catalogId)}" data-order-adjustment-vendor="${escapeHtml(item.vendor)}" data-order-adjustment-current-quantity="${formatNumber(currentQuantity)}" data-order-adjustment-default-quantity="${formatNumber(defaultQuantity)}" data-order-adjustment-default-reason="${escapeHtml(saved?.reason || "")}" data-order-adjustment-quantity-unit="${escapeHtml(item.quantityUnit)}">${escapeHtml(vendorScope ? name : `${item.vendor} · ${name}`)}</option>`;
        }).join("")}</select></label>
        <div class="vendor-order-adjustments__quantity-field" data-order-adjustment-quantity-field>
          <span>Order quantity</span>
          <div class="vendor-order-adjustments__counter" role="group" aria-label="Order quantity">
            <button type="button" data-order-adjustment-direction="remove" aria-label="Decrease order quantity">−</button>
            <input type="number" min="0" max="999" step="1" inputmode="numeric" aria-label="Order quantity" data-order-adjustment-quantity-input>
            <button type="button" data-order-adjustment-direction="add" aria-label="Increase order quantity">+</button>
            <small data-order-adjustment-unit-label></small>
          </div>
        </div>
        <label data-order-adjustment-only><span>Manager</span><input type="text" maxlength="80" autocomplete="name" data-order-adjustment-manager placeholder="Manager name"></label>
        <button class="primary-button" type="button" data-order-adjustment-save>Save changes</button>
      </div>
      ${editableAdjustments.length ? `<div class="vendor-order-adjustments__saved">${editableAdjustments.map((item) => `<div><span><strong>${escapeHtml(vendorOrderItemLabel(item.name, lineTypesById.get(item.catalogId)))}</strong> · ${item.quantity === 0 ? "Removed this week" : `${formatNumber(item.quantity)} ${escapeHtml(item.quantityUnit)}`}</span><small>${escapeHtml(item.reason)} · ${escapeHtml(item.adjustedBy)}</small><button class="mini-button" type="button" data-order-adjustment-remove="${escapeHtml(item.catalogId)}" data-order-adjustment-vendor="${escapeHtml(item.vendor)}">Undo</button></div>`).join("")}</div>` : ""}
    </details>
  `;
}

function renderAssistedOrderPanel(draft, saved) {
  const view = buildAssistedOrderView(draft, saved, { rehearsal: orderRehearsalMode });
  currentVendorOrderDraftViews.set(view.order.id, view);
  const disabled = !view.order.actionsEnabled;
  const handedOff = !orderRehearsalMode && Boolean(saved.copiedAt || saved.openedAt || saved.status === "opened_vendor");
  return `
    <section class="assisted-order-handoff${orderRehearsalMode ? " assisted-order-handoff--rehearsal" : ""}" data-assisted-order-id="${escapeHtml(view.order.id)}">
      ${handedOff ? '<details><summary>Reopen supplier or copy order again</summary>' : ""}
      <div class="assisted-order-handoff__actions">
        ${view.order.vendorKey === "bonbright" || view.order.rehearsal ? `<button class="assisted-order-handoff__button" type="button" data-assisted-order-copy="${escapeHtml(view.order.id)}"${disabled ? " disabled" : ""}>${escapeHtml(view.copyLabel)}</button>` : ""}
        ${view.vendorActionLabel ? `<button class="assisted-order-handoff__button" type="button" data-assisted-order-open="${escapeHtml(view.order.id)}"${disabled ? " disabled" : ""}>${escapeHtml(view.vendorActionLabel)}</button>` : ""}
      </div>
      ${handedOff ? "</details>" : ""}
      <small class="assisted-order-handoff__note">${escapeHtml(view.note)}</small>
    </section>
  `;
}

function confirmLateVendorOrder(view) {
  if (!view?.lateOrderWarning) return true;
  return confirmDashboardAction(
    "The ordering window has passed.",
    [view.lateOrderWarning],
    "Continue only if the vendor can still accept this order.",
  );
}

function getVendorWorkflowState(draft, saved, vendor) {
  const items = vendor?.items || [];
  const receivedCount = items.filter((item) => item.status === "received").length;
  const exceptionCount = items.filter((item) => ["partial", "not-received"].includes(item.status)).length;
  const pendingCount = items.filter((item) => item.status === "pending").length;
  const handedOff = Boolean(saved.copiedAt || saved.openedAt || ["opened_vendor", "manually_completed"].includes(saved.status));
  if (draft.blockers.length) return { label: "Needs attention", step: 1, receivedCount, exceptionCount, pendingCount, handedOff };
  if (!saved.approvedAt) return { label: "Review", step: 1, receivedCount, exceptionCount, pendingCount, handedOff };
  if (!vendor?.ordered) return { label: handedOff ? "Mark placed" : "Open supplier", step: handedOff ? 3 : 2, receivedCount, exceptionCount, pendingCount, handedOff };
  if (exceptionCount) return { label: "Delivery issue", step: 4, receivedCount, exceptionCount, pendingCount, handedOff };
  if (pendingCount) return { label: "Awaiting delivery", step: 4, receivedCount, exceptionCount, pendingCount, handedOff };
  return { label: "Received", step: 4, receivedCount, exceptionCount, pendingCount, handedOff };
}

function findDraftLineAdjustmentCatalogItem(line, vendor) {
  const candidates = weeklyOrderTracking.adjustmentCatalog.filter(item =>
    Number(item.currentPlanQuantity) > 0 && (!line.lineType || item.lineType === line.lineType));
  return findVendorOrderLine(candidates, { ...line, vendor }) || null;
}

function renderVendorOrderDraftWorkspace(plan, freshness, providedModel = null, { guided = false } = {}) {
  const model = providedModel || getVendorOrderDraftModel(plan, freshness);
  currentVendorOrderDraftViews = new Map();
  const savedDrafts = orderRehearsalMode ? model.savedDrafts : weeklyOrderTracking.drafts;
  const savedById = new Map((savedDrafts || []).map((draft) => [draft.id, draft]));
  const vendorsByName = new Map((orderRehearsalMode ? [] : weeklyOrderTracking.vendors || []).map((vendor) => [vendor.vendor, vendor]));
  const ingredientReviews = orderRehearsalMode ? []
    : getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date())?.ingredientOrderReview || [];
  const draftVendors = new Set(model.drafts.map((draft) => draft.vendor));
  const reloadOrders = !orderRehearsalMode && !weeklyOrderTracking.available
    ? '<button type="button" class="ghost-button" data-reload-supplier-orders>Reload supplier orders</button>' : "";
  const unmatchedIngredientReviews = ingredientReviews.filter((item) => !draftVendors.has(item.vendor));
  if (!model.drafts.length) return `${reloadOrders}${renderWeeklyIngredientOrderReview(ingredientReviews)}${weeklyOrderTrackingMessage ? `<p class="weekly-plan-live-status" role="status">${escapeHtml(weeklyOrderTrackingMessage)}</p>` : ""}${renderVendorOrderAdjustments()}`;
  const allOrdersPlaced = !orderRehearsalMode && model.drafts.every((draft) => vendorsByName.get(draft.vendor)?.ordered === true);
  return `
    <section class="vendor-order-drafts" ${guided ? 'aria-label="Supplier order"' : 'aria-labelledby="vendor-order-drafts-title"'}>
      ${guided ? "" : `<header class="vendor-order-drafts__header">
        <div><h2 id="vendor-order-drafts-title">${allOrdersPlaced ? "Placed orders" : "Order"}</h2></div>
        <div><strong>${formatNumber(model.drafts.reduce((total, draft) => total + draft.lineCount, 0))} items</strong><span>${money(model.weeklyTotal)}</span></div>
      </header>`}
      ${weeklyOrderTrackingMessage ? `<p class="weekly-plan-live-status" role="status">${escapeHtml(weeklyOrderTrackingMessage)}</p>` : ""}
      ${reloadOrders}
      ${renderWeeklyIngredientOrderReview(unmatchedIngredientReviews)}
      ${guided ? "" : renderVendorOrderAdjustments()}
      <div class="vendor-order-drafts__grid">
        ${model.drafts.map((draft) => {
          const saved = savedById.get(draft.id) || {};
          const vendor = vendorsByName.get(draft.vendor);
          const placed = !orderRehearsalMode && vendor?.ordered === true;
          const workflow = getVendorWorkflowState(draft, saved, vendor);
          const manager = clean(globalThis.onParDashboardIdentity?.name || dashboardFinishWeekActor || saved.approvedBy || saved.createdBy);
          const kegOrder = draft.lines.length > 0 && draft.lines.every((line) => line.lineType === "Beer keg");
          const orderCount = kegOrder ? sum(draft.lines.map((line) => toNumber(line.requestedUnits))) : draft.lineCount;
          const orderUnit = kegOrder ? "keg" : "item";
          return `
            <section class="vendor-order-draft-card vendor-order-draft-card--${placed ? "approved vendor-order-draft-card--placed" : draft.status}" data-vendor-order-draft-id="${escapeHtml(draft.vendor)}"${guided ? ` data-supplier-order-card="${escapeHtml(draft.vendor)}" data-supplier-order-placed="${placed}" hidden` : ""}>
              <header><div><h3${guided ? ' class="supplier-order-card-title"' : ""}>${escapeHtml(draft.vendor)}</h3><p>${formatNumber(orderCount)} ${orderUnit}${orderCount === 1 ? "" : "s"} · ${money(draft.estimatedTotal)}</p></div><span title="${escapeHtml(workflow.label)}">${placed ? escapeHtml(workflow.label) : draft.blockers.length ? "Needs attention" : "Ready"}</span></header>
              ${renderWeeklyIngredientOrderReview(ingredientReviews.filter((item) => item.vendor === draft.vendor))}
              ${guided && !placed ? renderVendorOrderAdjustments(draft.vendor) : ""}
              ${placed ? `<details><summary>${workflow.label === "Received" ? "View received order" : "View order and receive delivery"}</summary>` : ""}
              <div class="vendor-order-draft-lines vendor-order-draft-lines--inline">
                ${placed ? renderFinishWeekDeliveries({ available: true, vendors: [vendor] }, { showVendor: false, saving: dashboardFinishWeekSaving }) : draft.lines.map((line) => {
                  const coolerNames = [...new Set((line.kegDestinations || []).filter(destination => destination.quantity !== 0).map((destination) => {
                    const name = typeof destination === "string" ? destination : destination.cooler || destination.coolerName || destination.wall;
                    return name === "Main" ? "Main cooler" : name === "Karaoke" ? "Karaoke cooler" : clean(name);
                  }).filter(Boolean))];
                  const amount = line.requestedCases > 0
                    ? `${formatNumber(line.requestedCases)} case${line.requestedCases === 1 ? "" : "s"}`
                    : `${formatNumber(line.requestedUnits)} ${line.lineType === "Beer keg" ? "keg" : line.lineType === "Liquor tap bottle" ? "bottle" : "unit"}${line.requestedUnits === 1 ? "" : "s"}`;
                  return `<div class="vendor-order-draft-line"><span class="vendor-order-draft-line__copy"><strong>${escapeHtml(vendorOrderItemLabel(line.productName || line.name, line.lineType))}</strong><span>${escapeHtml([amount, ...coolerNames].join(" · "))}</span></span><b>${line.extendedCost ? money(line.extendedCost) : "Price needed"}</b></div>`;
                }).join("")}
              </div>
              ${placed ? "</details>" : ""}
              ${!placed && draft.blockers.length ? `<div class="vendor-order-draft-issues vendor-order-draft-issues--blocked"><strong>Needs attention</strong>${draft.blockers.map((item) => `<span>${escapeHtml(item.message)}</span>`).join("")}</div>` : ""}
              ${!placed && draft.warnings.length ? `<div class="vendor-order-draft-issues">${draft.warnings.map((item) => `<span>${escapeHtml(item.message)}</span>`).join("")}</div>` : ""}
              ${!placed ? renderAssistedOrderPanel(draft, saved) : ""}
              ${!orderRehearsalMode && !placed ? `<div class="vendor-order-place"><button class="primary-button" type="button" data-weekly-order-place data-weekly-order-vendor-id="${escapeHtml(vendor?.id || "")}" data-weekly-order-draft-id="${escapeHtml(draft.id)}" data-weekly-ordered-by="${escapeHtml(manager)}" data-weekly-order-vendor="${escapeHtml(draft.vendor)}"${!vendor?.id || draft.blockers.length ? " disabled" : ""}>Mark as placed</button></div>` : ""}
            </section>`;
        }).join("")}
      </div>
      ${guided ? `<p class="weekly-plan-cost-note">Weekly order total: ${money(model.weeklyTotal)}</p>` : ""}
    </section>`;
}

function bindOwnerWeeklyOrderTrackingEvents() {
  bindVendorOrderController({
    documentRef: document,
    clean,
    rehearsalMode: orderRehearsalMode,
    getDraftView: (key) => currentVendorOrderDraftViews.get(key),
    confirmLateVendorOrder,
    copyAssistedOrderText,
    saveVendorHandoffEvent,
    canBuildVendorCart,
    getVendorCartLabel,
    sendVendorCartRequest: (view) => sendVendorCartRequest(view, { windowRef: window }),
    openVendorPath: (view) => {
      window.open(view.vendorPath, "_blank", "noopener,noreferrer");
    },
    setWeeklyOrderTrackingMessage: (value) => {
      weeklyOrderTrackingMessage = value;
    },
    renderWeeklyPlan,
    saveVendorOrderDraftAction,
    confirmDashboardAction,
    saveWeeklyOrderPlaced,
    getReviewAndApproveOrderPolicy: () => {
      const plan = getWeeklyPlanModel();
      const snapshot = getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date());
      return getCurrentVendorOrderPolicy(plan, snapshot);
    },
  });
  weeklyPlan?.querySelector("[data-reload-supplier-orders]")?.addEventListener("click", event => {
    event.currentTarget.disabled = true;
    void refreshWeeklyOrderTracking();
    void refreshDashboardStaffPrepPlan();
  });
  weeklyPlan?.querySelectorAll("[data-recalculate-held-ingredients]").forEach(button => {
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Recalculating…";
      try {
        const { response, result } = await requestOperationalSharedJson("/api/weekly-prep-additions", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "recalculate-held-ingredients", generatedAt: parAgentState.recommendations.generatedAt }),
        }, SHARED_HISTORY_REQUEST_TIMEOUT_MS);
        if (!response.ok) throw new Error(result?.error || "Ingredient orders could not be recalculated.");
        window.location.reload();
      } catch (error) {
        weeklyOrderTrackingMessage = error.message;
        renderWeeklyPlan();
      }
    });
  });
  weeklyPlan?.querySelectorAll("[data-weekly-plan-defer-vendor]").forEach((button) => {
    button.addEventListener("click", async () => {
      const vendor = clean(button.dataset.weeklyPlanDeferVendor);
      let catalogIds = [];
      try {
        catalogIds = JSON.parse(button.dataset.weeklyPlanDeferLines || "[]").map(clean).filter(Boolean);
      } catch {
        catalogIds = [];
      }
      if (!vendor || !catalogIds.length) {
        weeklyOrderTrackingMessage = "This vendor order is still loading. Try again in a moment.";
        renderWeeklyPlan();
        return;
      }
      if (!confirmDashboardAction(
        `Defer the entire ${vendor} order for this week?`,
        [
          `${catalogIds.length} order line${catalogIds.length === 1 ? "" : "s"} will be removed from this week's order.`,
          "The normal products and ordering rules will stay unchanged for future weeks.",
        ],
        "You can still undo these changes from Adjust order before approval.",
      )) return;
      const adjustedBy = clean(globalThis.onParDashboardIdentity?.name || dashboardFinishWeekActor || "Manager");
      button.disabled = true;
      await saveVendorOrderDraftAction({
        action: "set-order-adjustments",
        vendor,
        adjustedBy,
        adjustments: catalogIds.map((catalogId) => ({
          catalogId,
          vendor,
          quantity: 0,
          reason: `Entire ${vendor} order deferred for this week.`,
        })),
      });
    });
  });
}

function renderWeeklyPlanTrendRows(items, { kind }) {
  if (!items.length) return '<p class="weekly-plan-trend-empty">No beverages meet this signal yet.</p>';
  return `<ol class="weekly-plan-trend-list">${items.map((item) => {
    const meta = kind === "sustained"
      ? `${formatNumber(item.averageOz)} oz weekly average · ${formatNumber(item.currentOz)} oz latest`
      : kind === "mix"
        ? `${formatNumber(item.previousSharePercent)}% → ${formatNumber(item.currentSharePercent)}% of captured pours`
        : `${formatNumber(item.previousOz ?? item.baselineOz)} oz → ${formatNumber(item.currentOz)} oz`;
    const signal = kind === "sustained"
      ? `${formatNumber(item.lowestWeekOz)}–${formatNumber(item.highestWeekOz)} oz range`
      : kind === "mix"
        ? `${item.sharePointChange > 0 ? "+" : ""}${formatNumber(item.sharePointChange)} pts`
        : item.percentGuard
          ? `${item.changeOz > 0 ? "+" : ""}${formatNumber(item.changeOz)} oz`
          : `${item.changePercent > 0 ? "+" : ""}${formatNumber(item.changePercent)}%`;
    return `
      <li>
        <div>
          <strong>${escapeHtml(item.name || item.category)}</strong>
          <small>${escapeHtml(meta)}</small>
        </div>
        <b class="weekly-plan-trend-signal${kind === "fallers" || kind === "low" || (kind === "mix" && item.sharePointChange < 0) ? " is-down" : ""}">${escapeHtml(signal)}</b>
      </li>
    `;
  }).join("")}</ol>`;
}

function renderWeeklyPlanTrendCard({ eyebrow, title, section, content }) {
  return `
    <article class="weekly-plan-trend-card">
      <div class="weekly-plan-trend-card__header">
        <p class="eyebrow">${escapeHtml(eyebrow)}</p>
        <h3>${escapeHtml(title)}</h3>
      </div>
      ${section.available ? content : `<p class="weekly-plan-trend-empty">${escapeHtml(section.reason)}</p>`}
    </article>
  `;
}

function renderWeeklyPlanTrends() {
  const trends = buildWeeklyPlanTrends(weeklyUsageItems, { now: new Date(), limit: 5 });
  const status = ["ready", "limited", "incomplete", "stale", "unavailable"].includes(trends.status)
    ? trends.status
    : "unavailable";
  const coverage = trends.coverage;
  const period = trends.period;
  const latestCoverageCopy = coverage.eligibleTapCount
    ? `${formatNumber(coverage.latestCapturedTapCount)} of ${formatNumber(coverage.eligibleTapCount)} current taps captured`
    : "No eligible current taps";
  const comparisonCoverageCopy = period.previousLabel
    ? `${formatNumber(coverage.comparisonIncludedTapCount)} comparable${coverage.comparisonExcludedTapCount ? ` · ${formatNumber(coverage.comparisonExcludedTapCount)} excluded` : ""}`
    : "";
  const coverageCopy = [latestCoverageCopy, comparisonCoverageCopy].filter(Boolean).join(" · ");
  const periodCopy = period.latestLabel && period.previousLabel
    ? `${period.latestLabel} compared with ${period.previousLabel}`
    : period.latestLabel || "Waiting for two completed PMB weeks";
  const emergingItems = trends.sections.emergingLow.items || [];

  return `
    <section class="weekly-plan-trends" aria-labelledby="weekly-plan-trends-title">
      <header class="weekly-plan-trends__header">
        <div>
          <p class="eyebrow">Beverage pulse</p>
          <h2 id="weekly-plan-trends-title">What changed in the pours</h2>
          <p>Signals use exact Pour My Beer ounces—not drinks sold or revenue—so corporate-party pours remain represented.</p>
        </div>
        <div class="weekly-plan-trends__status">
          <span class="weekly-plan-trends__badge weekly-plan-trends__badge--${status}">${escapeHtml(trends.statusLabel)}</span>
          <strong>${escapeHtml(periodCopy)}</strong>
          <small>${escapeHtml(coverageCopy)}</small>
        </div>
      </header>
      ${status === "ready" ? "" : `<p class="weekly-plan-trends__notice">${escapeHtml(trends.statusCopy)}</p>`}
      <div class="weekly-plan-trends__grid">
        ${renderWeeklyPlanTrendCard({
          eyebrow: "Week over week",
          title: "Biggest movers",
          section: trends.sections.movers,
          content: `
            <div class="weekly-plan-trend-split">
              <div><h4>Rising</h4>${renderWeeklyPlanTrendRows(trends.sections.movers.risers || [], { kind: "risers" })}</div>
              <div><h4>Cooling</h4>${renderWeeklyPlanTrendRows(trends.sections.movers.fallers || [], { kind: "fallers" })}</div>
            </div>
          `,
        })}
        ${renderWeeklyPlanTrendCard({
          eyebrow: "Repeat demand",
          title: "Sustained high volume",
          section: trends.sections.sustained,
          content: renderWeeklyPlanTrendRows(trends.sections.sustained.items || [], { kind: "sustained" }),
        })}
        ${renderWeeklyPlanTrendCard({
          eyebrow: "Needs a look",
          title: "Emerging low or zero movement",
          section: trends.sections.emergingLow,
          content: renderWeeklyPlanTrendRows(emergingItems, { kind: "low" }),
        })}
        ${renderWeeklyPlanTrendCard({
          eyebrow: "Category balance",
          title: "Pour mix shifts",
          section: trends.sections.categoryMix,
          content: renderWeeklyPlanTrendRows(trends.sections.categoryMix.items || [], { kind: "mix" }),
        })}
      </div>
    </section>
  `;
}

const weeklyPlanDisclosureState = new Map();

function getWeeklyPlanDisclosureKey(details) {
  const vendor = details.closest("[data-vendor-order-draft-id]")?.dataset.vendorOrderDraftId || "";
  const identity = details.id || details.className || details.querySelector("summary")?.textContent?.trim() || "details";
  return `${orderRehearsalMode ? "rehearsal" : "live"}:${vendor}:${identity}`;
}

function isEasternMonday(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
  }).format(now) === "Mon";
}

function bindBossDemoEvents() {
  if (!orderRehearsalMode) return;
  weeklyPlan.querySelectorAll("[data-boss-demo-step]").forEach((button) => {
    button.addEventListener("click", () => {
      bossDemoStep = normalizeBossDemoStep(button.dataset.bossDemoStep);
      renderWeeklyPlan();
    });
  });
  weeklyPlan.querySelector("[data-boss-demo-reset]")?.addEventListener("click", () => {
    bossDemoStep = 0;
    weeklyOrderTrackingMessage = "Rehearsal reset. Live records were not changed.";
    renderWeeklyPlan();
  });
}

function renderWeeklyPrepRecipe(item) {
  const recipe = getRecipeForKegWallItem(item.name, null, [item.displayName]);
  const title = recipe?.title || item.displayName || item.name;
  const ingredients = recipe ? `<table aria-label="${escapeHtml(title)} ingredients"><thead><tr><th>Ingredient</th><th>Add per batch</th></tr></thead><tbody>${recipe.ingredients.map((ingredient) => `<tr><td>${escapeHtml(ingredient.name)}</td><td>${escapeHtml(getRecipeCardAddAmount(ingredient) || `${formatNumber(ingredient.oz)} oz`)}</td></tr>`).join("")}</tbody></table>`
    : '<p>Recipe quantities are unavailable. Check the Recipes tab.</p>';
  return `<details class="prep-recipe-details" id="prep-recipe-${slugify(item.name)}-${slugify((item.walls || []).join("-"))}"><summary>View recipe and guide · ${escapeHtml(title)}</summary><div class="prep-recipe-details__body">${ingredients}${renderRecipeGuide(recipe || { title })}</div></details>`;
}

function renderWeeklyPlan() {
  if (dashboardRenderCoordinator.defer("weekly-plan", renderWeeklyPlan)) return;
  weeklyOrderController?.refresh();
  if (!weeklyPlan) return;
  const recommendations = parAgentState?.recommendations;
  const plan = getWeeklyPlanModel();
  const liquorRefills = plan.prep.liquorRefills || plan.orders.liquorTapBottles;
  const freshness = getWeeklyPlanFreshness(plan);
  const vendorOrderModel = getVendorOrderDraftModel(plan, freshness);
  const planLocked = Boolean(getCurrentWeeklyPlanSnapshot(recommendations, new Date()));
  const currentWeekPlanAvailable = planLocked
    || Boolean(getCurrentMondayKegPlanSnapshot())
    || isRecommendationForOperatingWeek(recommendations?.generatedAt, new Date());
  const {
    activeOrderLines,
    priceNote,
    requiresLateSnapshotReason,
    summary,
  } = buildWeeklyPlanPresentationModel({
    plan,
    vendorOrderModel,
    planLocked,
    isMonday: isEasternMonday(),
  });
  const mondayRun = getMondayRunModel(plan, freshness);
  const orderStep = mondayRun.steps.find((step) => step.id === "orders");
  const prepCompletionAvailable = planLocked && dashboardStaffPrepPlan.available
    && clean(dashboardStaffPrepPlan.generatedAt) === clean(recommendations?.generatedAt);
  const prepStatus = formatPrepCompletionSummary({
    cocktails: prepCompletionAvailable ? dashboardStaffPrepPlan.items : plan.prep.cocktails,
    liquor: prepCompletionAvailable ? dashboardStaffPrepPlan.liquorRefills : liquorRefills,
    completionAvailable: prepCompletionAvailable,
  });
  const demoToggle = ORDER_REHEARSAL_AVAILABLE && (planLocked || orderRehearsalMode)
    ? `<button class="ghost-button" id="toggle-order-rehearsal" type="button">${orderRehearsalMode ? "Exit Rehearsal" : "Rehearsal"}</button>`
    : "";
  const liveHeaderActions = `
    ${demoToggle ? `<details class="weekly-plan-tools" id="weekly-plan-tools"><summary>Plan tools</summary><div>${demoToggle}</div></details>` : ""}
    ${requiresLateSnapshotReason ? `
      <label class="weekly-plan-late-reason">
        <span>Reason required</span>
        <input id="weekly-plan-late-reason" type="text" autocomplete="off" value="${escapeHtml(weeklyPlanOutsideMondayReason)}" placeholder="Why is this snapshot late?">
      </label>
    ` : ""}
    ${planLocked
      ? ""
      : `<button class="primary-button" type="button" data-monday-run-step="start" data-dashboard-target="weekly-order"${parAgentRunning || weeklyPlanUpdating ? " disabled" : ""}>${parAgentRunning || weeklyPlanUpdating ? "Saving snapshot..." : "Weekly Order — Start here"}</button>`}
  `;
  const prepWorkspace = `
    ${renderWeeklyIngredientPrep(plan.prep.ingredients)}
    <section class="weekly-plan-column weekly-plan-column--prep">
      <div class="weekly-plan-column__header"><h2>Cocktails</h2></div>
      ${renderWeeklyPlanCocktailRows(plan.prep.cocktails, { editable: planLocked, recipeDetails: renderWeeklyPrepRecipe })}
      <div class="weekly-plan-column__header"><h2>Liquor Tap Refills</h2></div>
      ${renderWeeklyPlanLiquorRefillRows(liquorRefills)}
    </section>
    ${renderWeeklyPlanFinishWeek(planLocked, Boolean(orderStep?.complete), "prep")}
  `;
  const liveWeeklyPlanBody = `
    <p class="weekly-plan-live-status" id="weekly-plan-live-status" role="status" aria-live="polite" aria-atomic="true">${escapeHtml(getWeeklyPlanManagerMessage(weeklyPlanRefreshMessage || (parAgentRunning || weeklyPlanUpdating || parAgentError ? parAgentMessage : "")))}</p>
    ${planLocked ? "" : renderMondayRun(mondayRun)}
    ${renderWeeklyPlanReadiness(freshness.readiness)}
    ${currentWeekPlanAvailable ? `
    ${priceNote ? `<p class="weekly-plan-cost-note">${escapeHtml(priceNote)}</p>` : ""}
    ${planLocked
      ? renderSupplierOrderFlow({
        ordersHtml: `<section id="weekly-plan-orders">${renderVendorOrderDraftWorkspace(plan, freshness, vendorOrderModel, { guided: true })}${renderWeeklyPlanFinishWeek(planLocked, Boolean(orderStep?.complete), "deliveries")}</section>`,
        prepHtml: prepWorkspace,
      })
      : `<div class="weekly-plan-columns">
      <section class="weekly-plan-column">
        <div class="weekly-plan-column__header"><h2>Order This Week</h2></div>
        ${renderWeeklyPlanByVendor(plan, vendorOrderModel.deferredOrders)}
      </section>
      <details class="weekly-plan-phase weekly-plan-phase--prep" open>
        <summary><span>Prep plan</span><strong>${escapeHtml(prepStatus)}</strong></summary>
        ${prepWorkspace}
      </details>
    </div>`}
    ` : `<section class="weekly-plan-empty" role="status"><h2>Start with Cooler Count</h2><p>Submit inventory after counting to save this week's plan.</p></section>`}
  `;
  let weeklyPlanBody = liveWeeklyPlanBody;
  if (orderRehearsalMode) {
    const demoModel = buildBossDemoModel({
      step: bossDemoStep,
      planLocked,
      planDate: recommendations?.generatedAt,
      pmbTapCount: kegWallItems.length,
      summary,
      vendors: vendorOrderModel.drafts,
    });
    const orderWorkspace = demoModel.currentStep.id === "orders"
      ? renderVendorOrderDraftWorkspace(plan, freshness, vendorOrderModel)
      : "";
    weeklyPlanBody = renderBossDemo(demoModel, { orderWorkspace });
  }

  weeklyPlan.querySelectorAll("details").forEach((details) => {
    weeklyPlanDisclosureState.set(getWeeklyPlanDisclosureKey(details), details.open);
  });
  weeklyPlan.innerHTML = `
    ${orderRehearsalMode || liveHeaderActions.trim() ? `<header class="weekly-plan-header">
      ${orderRehearsalMode ? `<div class="weekly-plan-header__heading">
        <p class="eyebrow">Practice mode</p>
        <h2>Rehearsal</h2>
      </div>` : ""}
      <div class="weekly-plan-actions">
        ${orderRehearsalMode ? demoToggle : liveHeaderActions}
      </div>
    </header>` : ""}
    ${weeklyPlanBody}
  `;
  weeklyPlan.dataset.generatedAt = clean(recommendations?.generatedAt);
  initializeRecipeGuides(weeklyPlan);

  globalThis.onParWeeklyPlanEstimatedPurchaseCost = toNumber(summary.estimatedKnownPurchaseCost);
  weeklyPlan.classList.toggle("weekly-plan--orders-complete", Boolean(orderStep?.complete));
  const inventoryEstimatedPurchase = document.querySelector("[data-inventory-estimated-purchase]");
  if (inventoryEstimatedPurchase) {
    inventoryEstimatedPurchase.textContent = money(globalThis.onParWeeklyPlanEstimatedPurchaseCost);
  }
  weeklyPlan.querySelectorAll("details").forEach((details) => {
    const key = getWeeklyPlanDisclosureKey(details);
    if (weeklyPlanDisclosureState.has(key)) details.open = weeklyPlanDisclosureState.get(key);
    details.addEventListener("toggle", () => {
      if (details.isConnected) weeklyPlanDisclosureState.set(key, details.open);
    });
  });

  weeklyPlan.querySelector("[data-weekly-plan-reload]")?.addEventListener("click", () => window.location.reload());

  bindWeeklyPlanController({
    root: weeklyPlan,
    documentRef: document,
    clean,
    runWeeklyPlanUpdate,
    recallCurrentWeeklyPlan,
    saveWeeklyPlanFinishWeek,
    openMondayRunStep,
    bindOrderTrackingEvents: bindOwnerWeeklyOrderTrackingEvents,
    getOutsideMondayReason: () => weeklyPlanOutsideMondayReason,
    setOutsideMondayReason: (value) => {
      weeklyPlanOutsideMondayReason = value;
    },
    getOrderRehearsalMode: () => orderRehearsalMode,
    setOrderRehearsalMode: (value) => {
      orderRehearsalMode = value;
      if (value) bossDemoStep = 0;
    },
    setWeeklyOrderTrackingMessage: (value) => {
      weeklyOrderTrackingMessage = value;
    },
    setFinishWeekActor: (value) => {
      dashboardFinishWeekActor = value;
    },
    renderWeeklyPlan,
  });
  if (!orderRehearsalMode) supplierOrderFlow.bind({ root: weeklyPlan, scope: `live:${clean(recommendations?.generatedAt)}` });
  bindBossDemoEvents();
}

function renderKegLevels() {
  if (dashboardRenderCoordinator.defer("keg-levels", renderKegLevels)) return;
  if (!kegSummary || !kegWalls) return;
  renderCoolerCountVerification();

  const wallNames = ["Main", "Karaoke", "Patio"];
  const totalTaps = kegWallItems.length;
  const liveCount = kegWallItems.filter((item) => {
    const row = getKegLiveRow(item);
    const level = row?.fillLevelPercent;
    return row?.levelAvailable !== false && level != null && String(level).trim() !== "" && Number.isFinite(Number(level));
  }).length;
  const recipeCoverage = getWallCocktailRecipeCoverage();

  kegSummary.hidden = true;
  kegSummary.innerHTML = "";
  const kegRepairActions = `
    <div class="sync-panel sync-panel--keg-actions keg-wall-repair-actions">
      <div class="sync-actions sync-actions--keg-primary">
      <button class="ghost-button" id="send-keg-config-update" type="button"${kegSyncLoading || kegConfigUpdateRunning ? " disabled" : ""}>${kegConfigUpdateRunning ? "Updating..." : "Repair tap connection"}</button>
      </div>
      <div id="keg-repair-status" role="status" aria-live="polite" aria-atomic="true">${kegRepairStatus ? `<p class="sync-status${kegRepairStatus.warning ? " sync-status--warning" : ""}"><strong>${escapeHtml(kegRepairStatus.message)}</strong>${kegRepairStatus.completedAt ? `<br>Completed ${escapeHtml(formatUpdatedAt(kegRepairStatus.completedAt))}.` : ""}</p>` : ""}</div>
      ${kegSyncAttempted && !kegConfigUpdateRunning && (kegLiveLevelsStale || liveCount < totalTaps || kegLiveLevelsError) ? `<p class="sync-status" role="status">${kegLiveLevelsStale || kegLiveLevelsError ? "Waiting for fresh PMB readings." : `${formatNumber(liveCount)} of ${formatNumber(totalTaps)} taps responding.`} Retrying automatically.</p>` : ""}
    </div>
    ${recipeCoverage.missing.length ? `
      <div class="recipe-coverage-summary">
        <p>${recipeCoverage.missing.length} wall cocktail${recipeCoverage.missing.length === 1 ? "" : "s"} need attention.</p>
        <button class="mini-button" id="view-missing-recipes" type="button">View missing recipes</button>
      </div>
    ` : ""}
    ${parAgentError || parAgentState?.initialized === false ? renderParAgentPanel() : ""}
  `;

  const selectedWall = wallNames.find((wallName) => wallName.toLowerCase() === activeKegWallFilter);
  const sortedTaps = [...kegWallItems].sort((a, b) => toNumber(a.tapNumber) - toNumber(b.tapNumber));
  const activeComingSoonCount = getVisibleComingSoonItems().length;
  const wallFilterOptions = [
    ["all", `${formatNumber(totalTaps)} Taps`, kegWallItems.length],
    ...["Main", "Karaoke", "Patio"].map((wallName) => [wallName.toLowerCase(), wallName, kegWallItems.filter((item) => item.wall === wallName).length]),
  ];
  const selectedWallFilter = wallFilterOptions.find(([key]) => key === activeKegWallFilter) || wallFilterOptions[0];
  const wallHeader = `
    <details class="keg-wall-filter">
      <summary aria-label="Filter taps: ${escapeHtml(selectedWallFilter[1])}">
        <span class="keg-wall-filter__title">${escapeHtml(selectedWallFilter[1])}</span>
        ${selectedWallFilter[0] === "all" ? "" : `<span class="keg-wall-filter__count">${formatNumber(selectedWallFilter[2])} taps</span>`}
      </summary>
      <nav class="keg-wall-filter__options" aria-label="Filter taps by wall">
        ${wallFilterOptions.map(([key, label, count]) => `<button class="${key === activeKegWallFilter ? "is-active" : ""}" type="button" data-keg-wall-filter="${escapeHtml(key)}" aria-pressed="${key === activeKegWallFilter}"><span>${escapeHtml(label)}</span>${key === "all" ? "" : `<span class="keg-wall-filter__option-count">${formatNumber(count)}</span>`}</button>`).join("")}
      </nav>
    </details>
  `;
  const visibleWallBlocks = renderKegWallBlock(
    selectedWall || "All",
    selectedWall ? sortedTaps.filter((item) => item.wall === selectedWall) : sortedTaps,
    { hideHeader: true, headerContent: wallHeader + kegRepairActions },
  );
  kegWalls.dataset.activeWallFilter = activeKegWallFilter;
  kegWalls.innerHTML = `
    ${visibleWallBlocks}
    <details class="keg-coming-soon">
      <summary>Coming Soon · ${formatNumber(activeComingSoonCount)}</summary>
      ${renderComingSoonBlock()}
    </details>
  `;

  kegWalls.querySelectorAll("[data-keg-wall-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      activeKegWallFilter = clean(button.dataset.kegWallFilter) || "all";
      renderKegLevels();
      kegWalls.querySelector(".keg-wall-filter > summary")?.focus({ preventScroll: true });
    });
  });
  kegWalls.querySelector(".keg-wall-filter")?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.currentTarget.open = false;
    event.currentTarget.querySelector("summary")?.focus({ preventScroll: true });
  });

  kegWalls.querySelectorAll(".tap-product-detail").forEach((detail) => {
    detail.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse") detail.open = true;
    });
    detail.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse" && !detail.contains(document.activeElement)) detail.open = false;
    });
    detail.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      detail.open = false;
      detail.querySelector("summary")?.focus({ preventScroll: true });
    });
  });
  bindKegLevelEvents();
}

function getVisibleComingSoonItems() {
  const currentProducts = kegLiveLevelsStale ? [] : [...kegLiveLevels.values()]
    .filter(item => toNumber(item.tapNumber) > 0 && clean(item.name || item.tapProduct));
  return buildLinkedComingSoonItems({
    comingSoonItems,
    onDeckOverrides: kegOnDeckOverrides,
    recipes,
    currentProducts,
    taps: kegWallItems.map((item) => ({ key: getKegItemKey(item), tapNumber: item.tapNumber, wall: item.wall })),
  });
}

function renderComingSoonBlock() {
  const items = getVisibleComingSoonItems();

  return `
    <section class="keg-wall-card coming-soon-card">
      <div class="keg-wall-card__header">
        <div>
          <h2>Coming Soon</h2>
        </div>
        <div class="keg-wall-card__meta">
          <strong>${items.length} waiting</strong>
        </div>
      </div>
      ${items.length ? `
        <div class="coming-soon-list">
          ${items.map(renderComingSoonItem).join("")}
        </div>
      ` : '<div class="empty-state">New beer products and recipes will appear here.</div>'}
    </section>
  `;
}

function renderComingSoonItem(item) {
  const imageUrl = getComingSoonImageUrl(item);
  const description = getComingSoonCardDescription(item.description);
  const label = item.pmbActiveAt ? "Update PMB product" : item.plu ? "Update & activate on PMB" : "Create & activate on PMB";
  const onDeckLocations = (item.onDeckAssignments || []).map((assignment) => assignment.tapNumber
    ? `${assignment.wall ? `${assignment.wall} · ` : ""}Tap ${assignment.tapNumber}`
    : "Assigned tap");
  return `
    <article class="coming-soon-item" data-coming-soon-id="${escapeHtml(item.id)}">
      ${imageUrl ? `<img class="coming-soon-item__image" src="${escapeHtml(imageUrl)}" alt="${escapeHtml(item.name)}">` : ""}
      <div class="coming-soon-item__body">
        <div class="coming-soon-item__title">
          <strong>${escapeHtml(item.name)}</strong>
          <span>${escapeHtml(getComingSoonKindLabel(item.kind))}</span>
        </div>
        ${description ? `<p>${escapeHtml(description)}</p>` : ""}
        ${item.kind === "liquor" ? renderComingSoonLiquorDetails(item) : ""}
        ${onDeckLocations.length ? `<span class="table-note table-note--accent">On Deck: ${escapeHtml(onDeckLocations.join(", "))}</span>` : ""}
        <div class="coming-soon-controls">
          <button class="mini-button activate-coming-soon-pmb" type="button"${item.replacedAt ? " disabled" : ""}>${label}</button>
        </div>
      </div>
    </article>
  `;
}

function getComingSoonImageUrl(item) {
  const cloneSourceName = clean(item?.cloneSourceName);
  return cloneSourceName
    ? `/api/pmb-products?cloneImageFor=${encodeURIComponent(cloneSourceName)}`
    : clean(item?.imageUrl);
}

function getComingSoonCardDescription(value) {
  const description = clean(value);
  if (description.length <= 260) return description;
  const firstSentence = description.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim();
  if (firstSentence && firstSentence.length >= 80) return firstSentence;
  return `${description.slice(0, 257).trim()}…`;
}

function renderComingSoonRecipeStats(item) {
  return `
    <div class="coming-soon-stats">
      <span><b>${money(item.chargePerOz)}</b> / oz</span>
      <span><b>${money(item.costPerOz)}</b> cost / oz</span>
      <span><b>${formatNumber(item.abvPercent)}%</b> ABV</span>
      <span><b>${formatNumber(item.margin)}%</b> margin</span>
      <span><b>${item.pourOz ? formatNumber(item.pourOz) : "-"}</b> oz pour</span>
      <span><b>${item.chargePerPour ? money(item.chargePerPour) : "-"}</b> / pour</span>
    </div>
  `;
}

function renderComingSoonLiquorDetails(item) {
  const catalogPricing = getComingSoonLiquorCatalogPricing(item);
  const producer = clean(item.producer || item.brewery);
  const bottleCost = toNumber(item.bottleCost || item.kegCost || catalogPricing?.unitPrice);
  const bottleOz = toNumber(item.bottleOz || item.kegOz || catalogPricing?.bottleOz);
  const pricePerOz = toNumber(item.chargePerOz || item.pricePerOz);
  const proposed = item.priceStatus === "proposed";
  const savedPortions = (Array.isArray(item.portions) ? item.portions : []).map((portion) => ({
    name: clean(portion.name),
    servingOz: toNumber(portion.servingOz || portion.quantityOz),
    price: toNumber(portion.price),
  })).filter((portion) => portion.price > 0 && portion.servingOz > 0);
  const portions = savedPortions.length ? savedPortions : pricePerOz > 0 ? [
    { name: "Single", servingOz: 1.5, price: Math.ceil(pricePerOz * 1.5 - 1e-9) },
    { name: "Double", servingOz: 2, price: Math.ceil(pricePerOz * 2 - 1e-9) },
  ] : [];
  const details = [
    producer ? `<span><b>${escapeHtml(producer)}</b> maker</span>` : "",
    item.style ? `<span><b>${escapeHtml(item.style)}</b></span>` : "",
    toNumber(item.abvPercent) ? `<span><b>${formatNumber(item.abvPercent)}%</b> ABV</span>` : "",
    bottleCost > 0 ? `<span><b>${money(bottleCost)}</b> ${item.bottleCostStatus === "estimate" ? "estimated bottle cost" : "bottle cost"}</span>` : "",
    bottleOz > 0 ? `<span><b>${escapeHtml(clean(item.bottleSizeLabel)) || `${formatNumber(bottleOz)} oz`}</b> bottle size</span>` : "",
    savedPortions.length ? "" : pricePerOz > 0
      ? `<span><b>${money(pricePerOz)}</b> ${proposed ? "proposed price" : "tap price"} / oz</span>`
      : "<span><b>Tap price not set</b></span>",
    ...portions.map((portion) => `<span><b>${money(portion.price).replace(/\.00$/, "")}</b> ${proposed ? "proposed " : ""}${escapeHtml(portion.name || "Pour")} · ${formatNumber(portion.servingOz)} oz</span>`),
  ].filter(Boolean);
  const costSource = clean(item.bottleCostSource);
  return `<div class="coming-soon-stats">${details.join("")}</div>${costSource ? `<p class="table-note">Bottle cost source: ${escapeHtml(costSource)}</p>` : ""}`;
}

function getReplaceableTapOptions(selectedKey = "") {
  return kegWallItems
    .map((item) => {
      const key = getKegItemKey(item);
      const label = `${item.wall} ${item.tapNumber} - ${getKegDisplayBrand(item)}`;
      return `<option value="${escapeHtml(key)}"${key === selectedKey ? " selected" : ""}>${escapeHtml(label)}</option>`;
    })
    .join("");
}

function getPmbSyncWeekStarts() {
  const existingTimes = getSavedWeeklyUsageStartTimes();
  const weekStarts = getCompletedMondayWeekStarts(WEEKLY_USAGE_SYNC_LOOKBACK_WEEKS);
  const missing = weekStarts.filter((start) => !existingTimes.has(start.getTime()));
  const latest = weekStarts[weekStarts.length - 1];
  if (latest && !missing.some((start) => start.getTime() === latest.getTime())) {
    missing.push(latest);
  }
  return missing.sort((a, b) => a.getTime() - b.getTime());
}

function getSavedWeeklyUsageStartTimes() {
  const savedTimes = new Set();
  [...weeklyUsageItems, ...weeklyUsageArchivedItems].forEach((item) => {
    (item.history || []).forEach((entry) => {
      const time = getWeeklyUsageLabelTime(entry.label);
      if (time) savedTimes.add(time);
    });
  });
  // This only avoids re-fetching represented historical weeks. The latest completed week
  // is always checked by getPmbSyncWeekStarts, and order readiness requires every active row.
  return savedTimes;
}

function getCompletedMondayWeekStarts(lookbackWeeks = 12) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = today.getDay();
  const diffToThisMonday = day === 0 ? -6 : 1 - day;
  const thisMonday = new Date(today);
  thisMonday.setDate(today.getDate() + diffToThisMonday);
  const latestCompletedMonday = new Date(thisMonday);
  latestCompletedMonday.setDate(thisMonday.getDate() - 7);

  return Array.from({ length: lookbackWeeks }, (_, index) => {
    const start = new Date(latestCompletedMonday);
    start.setDate(latestCompletedMonday.getDate() - ((lookbackWeeks - 1 - index) * 7));
    return start;
  });
}

function formatIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function syncWeeklyUsageWithCurrentPmbTaps(rawTaps = []) {
  const assignments = rawTaps
    .map(normalizeCurrentTapAssignment)
    .filter((tap) => tap.tapNumber && tap.name)
    .sort((a, b) => a.tapNumber - b.tapNumber || a.name.localeCompare(b.name));

  if (!assignments.length) return { changed: 0, archived: 0 };

  const sourceItems = [
    ...weeklyUsageItems.map((item) => ({ ...item, sourceBucket: "active" })),
    ...weeklyUsageArchivedItems.map((item) => ({ ...item, sourceBucket: "archive" })),
  ];
  const usedSourceIds = new Set();
  const restoredArchiveIds = new Set();
  const nextItems = [];
  let changed = 0;

  assignments.forEach((assignment) => {
    const matches = sourceItems
      .filter((item) => !usedSourceIds.has(getWeeklyUsageSourceId(item)))
      .filter((item) => isWeeklyUsageAssignmentReusableMatch(item, assignment, sourceItems))
      .sort((a, b) => scoreWeeklyUsageAssignmentMatch(b, assignment) - scoreWeeklyUsageAssignmentMatch(a, assignment));

    matches.forEach((item) => {
      usedSourceIds.add(getWeeklyUsageSourceId(item));
      if (item.sourceBucket === "archive") restoredArchiveIds.add(item.archiveId || item.id);
    });

    const nextItem = buildWeeklyUsageItemFromAssignment(assignment, matches);
    if (nextItem) {
      nextItems.push(nextItem);
    }
  });

  let archived = 0;
  sourceItems
    .filter((item) => item.sourceBucket === "active")
    .filter((item) => !usedSourceIds.has(getWeeklyUsageSourceId(item)))
    .forEach((item) => {
      if (!(item.history || []).length) return;
      archiveWeeklyUsageItem(item, {
        replacedBy: getReplacementNameForArchivedWeeklyUsageItem(item, assignments),
        replacedAt: new Date().toISOString(),
      });
      delete weeklyUsageCurrentOverrides[item.id];
      archived += 1;
    });

  const previousSignature = JSON.stringify(weeklyUsageItems.map((item) => ({
    id: item.id,
    tapNumber: item.tapNumber,
    name: item.name,
    productHistory: item.productHistory || null,
    history: (item.history || []).map((entry) => entry.label),
  })));
  const nextSignature = JSON.stringify(nextItems.map((item) => ({
    id: item.id,
    tapNumber: item.tapNumber,
    name: item.name,
    productHistory: item.productHistory || null,
    history: (item.history || []).map((entry) => entry.label),
  })));
  changed = previousSignature === nextSignature ? 0 : nextItems.length;

  weeklyUsageArchivedItems = weeklyUsageArchivedItems.filter((item) => !restoredArchiveIds.has(item.archiveId || item.id));
  weeklyUsageItems = nextItems.sort((a, b) => toNumber(a.tapNumber) - toNumber(b.tapNumber));
  const prunedOverrides = pruneInactiveWeeklyUsageOverrides(weeklyUsageItems);

  if (archived || restoredArchiveIds.size) saveWeeklyUsageArchivedItems();
  if (changed || prunedOverrides) {
    saveWeeklyUsageCurrentOverrides();
    saveWeeklyUsageHistoryOverrides();
  }

  return { changed, archived };
}

function getWeeklyUsageSourceId(item) {
  return `${item.sourceBucket || "active"}:${item.archiveId || item.id || slugify(`${item.tapNumber}-${item.name}`)}`;
}

function pruneInactiveWeeklyUsageOverrides(activeItems = []) {
  const activeIds = new Set(activeItems.map((item) => item.id).filter(Boolean));
  let pruned = false;

  [weeklyUsageCurrentOverrides, weeklyUsageHistoryOverrides].forEach((overrideMap) => {
    Object.keys(overrideMap).forEach((id) => {
      if (activeIds.has(id)) return;
      delete overrideMap[id];
      pruned = true;
    });
  });

  return pruned;
}

function isWeeklyUsageAssignmentReusableMatch(item, assignment, sourceItems = []) {
  const namesMatch = hasExactWeeklyUsageProductNameMatch(item.name, assignment.name)
    || isSameWeeklyUsageProductName(item.name, assignment.name);
  if (!namesMatch) return false;
  const plu = toNumber(item.plu) || toNumber(assignment.plu);
  const matchingPluSourceCount = plu
    ? sourceItems.filter((sourceItem) => toNumber(sourceItem.plu) === plu).length
    : 0;
  return canReuseWeeklyUsageHistory(item, assignment, matchingPluSourceCount);
}

function buildWeeklyUsageItemFromAssignment(assignment, matches = []) {
  const currentName = clean(assignment.name);
  if (!currentName) return null;

  const nextId = slugify(`${assignment.tapNumber}-${currentName}`);
  const best = matches[0] || {};
  const displayUnit = getWeeklyUsageDisplayUnitForTap(assignment, best);
  const history = mergeWeeklyUsageHistory([
    ...(weeklyUsageHistoryOverrides[nextId] || []),
    ...matches.flatMap((item) => item.history || []),
  ]);
  const normalizedHistory = pruneWeeklyUsageCurrentHistory(normalizeWeeklyUsageHistoryForDisplayUnit(history, {
    tapNumber: toNumber(assignment.tapNumber),
    type: assignment.type || best.type,
    displayUnit,
    currentName,
  }), {
    tapNumber: toNumber(assignment.tapNumber),
    name: currentName,
  });
  const currentSource = matches.find((item) => clean(weeklyUsageCurrentOverrides[item.id] || item.currentDisplayValue));
  const currentDisplayValue = currentSource ? getWeeklyUsageCurrentDisplay(currentSource) : "";
  const oldIds = matches.map((item) => item.id).filter(Boolean);
  oldIds.forEach((id) => {
    if (id !== nextId) delete weeklyUsageCurrentOverrides[id];
  });

  weeklyUsageHistoryOverrides[nextId] = normalizedHistory;

  return {
    ...best,
    id: nextId,
    tapNumber: toNumber(assignment.tapNumber),
    name: currentName,
    wall: assignment.wall || best.wall || "",
    type: assignment.type || best.type || "",
    plu: toNumber(assignment.plu) || toNumber(best.plu),
    templateBrand: assignment.templateBrand || best.templateBrand || "",
    productHistory: assignment.productHistory || best.productHistory || null,
    displayUnit,
    isLiquorShot: displayUnit === "oz",
    rawOz: 0,
    currentEquivalent: 0,
    currentDisplayValue,
    sourceBucket: undefined,
    archiveId: undefined,
    hidden: false,
    replacedBy: "",
    replacedAt: "",
    history: normalizedHistory,
    average: calculateAverage(normalizedHistory.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
  };
}

function scoreWeeklyUsageAssignmentMatch(item, assignment) {
  let score = 0;
  if (toNumber(item.tapNumber) === toNumber(assignment.tapNumber)) score += 80;
  if (normalizeWeeklyUsageName(item.name, { stripWallNumber: false }) === normalizeWeeklyUsageName(assignment.name, { stripWallNumber: false })) score += 50;
  if (item.sourceBucket === "active") score += 15;
  score += Math.min(20, (item.history || []).length);
  return score;
}

function getWeeklyUsageCurrentChangeover(item) {
  const tapNumber = toNumber(item?.tapNumber);
  if (!tapNumber) return null;
  return weeklyUsageChangeovers.find((changeover) => (
    toNumber(changeover.tapNumber) === tapNumber
    && isSameWeeklyUsageProductName(item?.name, changeover.currentName)
  )) || null;
}

function isWeeklyUsageEntryCurrentForChangeover(entry, changeover) {
  const entryTime = getWeeklyUsageLabelTime(entry?.label);
  const boundaryTime = getWeeklyUsageChangeoverBoundaryTime(changeover?.effectiveDate);
  if (!entryTime || !boundaryTime) return true;
  return changeover.splitWeek === "previous" ? entryTime > boundaryTime : entryTime >= boundaryTime;
}

function isWeeklyUsageItemActiveForLabel(item, label) {
  const changeover = getWeeklyUsageCurrentChangeover(item);
  if (!changeover) return true;
  return isWeeklyUsageEntryCurrentForChangeover({ label }, changeover);
}

function pruneWeeklyUsageCurrentHistory(history, item) {
  const changeover = getWeeklyUsageCurrentChangeover(item);
  if (!changeover) return history;
  return mergeWeeklyUsageHistory((history || []).filter((entry) => isWeeklyUsageEntryCurrentForChangeover(entry, changeover)));
}

function hasWeeklyUsageKnownActiveHistory(item, label) {
  if (getWeeklyUsageCurrentChangeover(item)) return true;
  return (item?.history || []).some((entry) => entry.label !== label);
}

function shouldApplyWeeklyUsageReportItemToItem(item, reportItem, label) {
  if (!isWeeklyUsageItemActiveForLabel(item, label)) return false;
  const isCurrentTapZero = reportItem?.isCurrentTap && toNumber(reportItem?.volumeOz) === 0;
  if (isCurrentTapZero && !hasWeeklyUsageKnownActiveHistory(item, label) && isWeeklyUsageRequiredItem(item)) return false;
  return true;
}

function getReplacementNameForArchivedWeeklyUsageItem(item, assignments) {
  const sameTap = assignments.find((assignment) => toNumber(assignment.tapNumber) === toNumber(item.tapNumber));
  return clean(sameTap?.name);
}

function normalizeCurrentTapAssignment(source) {
  const tapNumber = toNumber(source?.tapNumber || source?.tapPosition);
  return {
    tapNumber,
    plu: toNumber(source?.plu),
    name: clean(source?.currentName || source?.name || source?.brand || source?.product),
    wall: clean(source?.wall),
    type: clean(source?.type),
    templateBrand: clean(source?.templateBrand || source?.matchedBrand),
    productHistory: source?.productHistory || null,
  };
}

function getWeeklyUsageDisplayUnitForTap(assignment, fallback = null) {
  if (isLiquorOunceTap(toNumber(assignment?.tapNumber)) || normalizeTitle(assignment?.type) === "shots") return "oz";
  if (!assignment?.tapNumber && normalizeTitle(fallback?.type) === "shots") return "oz";
  return "kegs";
}

function archiveWeeklyUsageItem(item, details = {}) {
  const id = item.archiveId || item.id || slugify(`${item.tapNumber || "pmb"}-${item.name}`);
  const archivedItem = {
    ...item,
    id,
    archiveId: id,
    hidden: true,
    replacedBy: clean(details.replacedBy || item.replacedBy),
    replacedAt: details.replacedAt || item.replacedAt || new Date().toISOString(),
    history: mergeWeeklyUsageHistory(item.history || []),
  };
  archivedItem.average = calculateAverage(archivedItem.history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value));
  upsertWeeklyUsageArchive(archivedItem);
}

function applyWeeklyUsageProductChangeovers() {
  if (!weeklyUsageChangeovers.length || !weeklyUsageItems.length) return { changed: 0, archived: 0 };

  let changed = 0;
  let archived = 0;

  weeklyUsageChangeovers.forEach((changeover) => {
    const item = findWeeklyUsageChangeoverItem(changeover);
    const boundaryTime = getWeeklyUsageChangeoverBoundaryTime(changeover.effectiveDate);
    if (!item || !boundaryTime) return;

    const currentHistory = [];
    const previousHistory = [];
    (item.history || []).forEach((entry) => {
      const entryTime = getWeeklyUsageLabelTime(entry.label);
      if (!entryTime) {
        currentHistory.push(entry);
        return;
      }

      const belongsToPrevious = changeover.splitWeek === "previous"
        ? entryTime <= boundaryTime
        : entryTime < boundaryTime;
      if (belongsToPrevious) {
        previousHistory.push(entry);
      } else {
        currentHistory.push(entry);
      }
    });

    if (!previousHistory.length) return;

    const currentMerged = mergeWeeklyUsageHistory(currentHistory);
    const previousMerged = mergeWeeklyUsageHistory(previousHistory);
    const archiveId = slugify(`${changeover.tapNumber}-${changeover.previousName}`);
    upsertWeeklyUsageArchive({
      id: archiveId,
      archiveId,
      tapNumber: changeover.tapNumber,
      name: changeover.previousName,
      wall: item.wall,
      type: item.type,
      displayUnit: item.displayUnit,
      isLiquorShot: item.isLiquorShot,
      hidden: true,
      replacedBy: item.name,
      replacedAt: `${changeover.effectiveDate}T00:00:00`,
      history: previousMerged,
      average: calculateAverage(previousMerged.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
    });
    pruneWeeklyUsageArchiveHistory(archiveId, (entry) => {
      const entryTime = getWeeklyUsageLabelTime(entry.label);
      if (!entryTime) return true;
      return changeover.splitWeek === "previous" ? entryTime <= boundaryTime : entryTime < boundaryTime;
    });

    item.history = currentMerged;
    item.average = calculateAverage(currentMerged.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value));
    weeklyUsageHistoryOverrides[item.id] = currentMerged;
    changed += 1;
    archived += 1;
  });

  if (changed) saveWeeklyUsageHistoryOverrides();
  if (archived) saveWeeklyUsageArchivedItems();
  return { changed, archived };
}

function findWeeklyUsageChangeoverItem(changeover) {
  const sameTap = weeklyUsageItems.filter((item) => toNumber(item.tapNumber) === toNumber(changeover.tapNumber));
  return sameTap.find((item) => isSameWeeklyUsageProductName(item.name, changeover.currentName)) || null;
}

function getWeeklyUsageChangeoverBoundaryTime(effectiveDate) {
  const date = parseWeeklyUsageLocalDate(effectiveDate);
  if (!date) return 0;

  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diffToMonday);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function parseWeeklyUsageLocalDate(value) {
  const match = clean(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isFinite(date.getTime()) ? date : null;
}

function pruneWeeklyUsageArchiveHistory(archiveId, shouldKeep) {
  const index = weeklyUsageArchivedItems.findIndex((item) => (item.archiveId || item.id) === archiveId);
  if (index === -1) return;

  const item = weeklyUsageArchivedItems[index];
  const history = mergeWeeklyUsageHistory((item.history || []).filter(shouldKeep));
  weeklyUsageArchivedItems[index] = {
    ...item,
    history,
    average: calculateAverage(history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
  };
}

function upsertWeeklyUsageArchive(item) {
  const id = item.archiveId || item.id;
  if (!id) return;
  const existingIndex = weeklyUsageArchivedItems.findIndex((entry) => (entry.archiveId || entry.id) === id);
  if (existingIndex === -1) {
    weeklyUsageArchivedItems.push(item);
    return;
  }

  const existing = weeklyUsageArchivedItems[existingIndex];
  const history = mergeWeeklyUsageHistory([...(item.history || []), ...(existing.history || [])]);
  weeklyUsageArchivedItems[existingIndex] = {
    ...existing,
    ...item,
    history,
    average: calculateAverage(history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
  };
}

function renderWeeklyUsageArchiveSummary() {
  const archived = weeklyUsageArchivedItems
    .filter((item) => (item.history || []).length)
    .sort((a, b) => toNumber(a.tapNumber) - toNumber(b.tapNumber) || a.name.localeCompare(b.name));

  if (!archived.length) {
    return "";
  }

  return `
    <details class="weekly-usage-archive">
      <summary>
        <span>Replaced product history</span>
        <strong>${archived.length}</strong>
      </summary>
      <div class="weekly-usage-archive__list">
        ${archived.map((item) => `
          <div class="weekly-usage-archive__item">
            <span>${escapeHtml(item.tapNumber ? `Tap ${item.tapNumber}` : "PMB")}</span>
            <strong>${escapeHtml(item.name)}</strong>
            <small>${item.replacedBy ? `Now ${escapeHtml(item.replacedBy)}` : "Archived"} | ${escapeHtml(formatUsageDisplay(item.average, item.displayUnit))} avg | ${(item.history || []).length} weeks</small>
          </div>
        `).join("")}
      </div>
    </details>
  `;
}

function getWeeklyUsagePerformanceCategoryLabel(category) {
  return {
    beer: "Beer",
    cocktail: "Cocktail",
    liquor: "Liquor",
  }[category] || "Drink";
}

function renderWeeklyUsage() {
  if (dashboardRenderCoordinator.defer("weekly-usage", renderWeeklyUsage)) return;
  if (!weeklyUsageSummary || !weeklyUsageTable || !weeklyUsageHead) return;

  const searchTerm = "";
  const visibleActiveItems = getWeeklyUsageDisplayItems(weeklyUsageItems, weeklyUsageArchivedItems)
    .filter((item) => !searchTerm || weeklyUsageItemMatchesSearch(item, searchTerm))
    .map((item) => ({ ...item, isArchivedSearchResult: false }));
  const visibleArchivedItems = searchTerm
    ? weeklyUsageArchivedItems
      .filter((item) => (item.history || []).length)
      .filter((item) => weeklyUsageItemMatchesSearch(item, searchTerm))
      .map((item) => ({ ...item, isArchivedSearchResult: true }))
    : [];
  const visibleItems = [...visibleActiveItems, ...visibleArchivedItems]
    .sort((a, b) => (
      Number(a.isArchivedSearchResult) - Number(b.isArchivedSearchResult)
      || toNumber(a.tapNumber) - toNumber(b.tapNumber)
      || clean(a.name).localeCompare(clean(b.name))
    ));

  const latestLabel = weeklyUsageItems[0]?.history?.[0]?.label || "Latest week";
  const searchArchiveRows = visibleItems.filter((item) => item.isArchivedSearchResult).length;
  const allHistoryHeaders = getWeeklyUsageHistoryHeaders(visibleItems);
  const historyHeaders = weeklyUsageHistoryLimit
    ? allHistoryHeaders.slice(0, weeklyUsageHistoryLimit)
    : allHistoryHeaders;
  const compactUsageTable = window.matchMedia("(max-width: 720px)").matches;
  const usageColumnWidths = compactUsageTable
    ? { tap: 46, product: 150, average: 132, week: 90 }
    : { tap: 70, product: 340, average: 156, week: 112 };
  const weeklyUsageTableElement = weeklyUsageHead.closest("table");
  if (weeklyUsageTableElement) {
    const tableWidth = `${usageColumnWidths.tap + usageColumnWidths.product + usageColumnWidths.average + (historyHeaders.length * usageColumnWidths.week)}px`;
    weeklyUsageTableElement.style.width = tableWidth;
    weeklyUsageTableElement.style.minWidth = tableWidth;
    weeklyUsageTableElement.querySelector("colgroup")?.remove();
    weeklyUsageTableElement.insertAdjacentHTML("afterbegin", `
      <colgroup>
        <col style="width: ${usageColumnWidths.tap}px;">
        <col style="width: ${usageColumnWidths.product}px;">
        <col style="width: ${usageColumnWidths.average}px;">
        ${historyHeaders.map(() => `<col style="width: ${usageColumnWidths.week}px;">`).join("")}
      </colgroup>
    `);
  }

  if (weeklyUsageRangeInput) {
    weeklyUsageRangeInput.value = String(weeklyUsageHistoryLimit);
  }

  if (pullPmbWeeklyUsageButton) {
    pullPmbWeeklyUsageButton.textContent = weeklyUsageSyncLoading ? "Pulling..." : "Pull PMB report";
    pullPmbWeeklyUsageButton.disabled = weeklyUsageSyncLoading;
  }

  weeklyUsageSummary.innerHTML = `
    <h2>Weekly Usage</h2>
    <p class="sync-status">Usable PMB readings take priority. CSV history fills gaps for the same product.</p>
    <div class="weekly-usage-summary__hero">
      <span>Latest history week</span>
      <strong>${escapeHtml(latestLabel)}</strong>
    </div>
    ${searchArchiveRows ? `
      <div class="weekly-usage-summary__grid">
        <div><strong>${searchArchiveRows}</strong><span>Archived matches</span></div>
      </div>
    ` : ""}
    <div class="summary-line"><span>History saved</span><strong>${allHistoryHeaders.length < 52 ? `${allHistoryHeaders.length} / 52 weeks` : `${allHistoryHeaders.length} weeks`}</strong></div>
    <div class="summary-line"><span>Last PMB sync</span><strong>${weeklyUsageLastSyncAt ? escapeHtml(formatUpdatedAt(weeklyUsageLastSyncAt)) : "Not yet"}</strong></div>
    <div class="sync-panel sync-panel--weekly-usage">
      <p class="sync-status">${escapeHtml(weeklyUsageSyncMessage)}</p>
      ${weeklyUsageSharedProvisioned && !weeklyUsageSharedInitialized ? '<button class="ghost-button" id="initialize-shared-weekly-usage" type="button">Import from service computer</button>' : ""}
      ${!weeklyUsageSharedInitialized || weeklyUsageSharedSaveError ? `<p class="sync-status">${escapeHtml(weeklyUsageSharedMessage)}</p>` : ""}
      ${weeklyUsageSharedOutbox?.conflict && weeklyUsageConflictDetails.length ? `<details id="weekly-usage-recovery-details"><summary>Report recovery details</summary><pre>${escapeHtml(JSON.stringify(weeklyUsageConflictDetails.slice(0, 30), null, 2))}</pre></details>` : ""}
    </div>
    ${renderWeeklyUsageArchiveSummary()}
  `;

  weeklyUsageHead.innerHTML = `
    <tr>
      <th>Tap #</th>
      <th>Product</th>
      <th class="weekly-usage-average" title="Average of usable readings in the displayed weeks. PMB takes priority; CSV fills gaps. Recorded CSV zeros and verified PMB zeros are included; missing readings are excluded.">Avg weekly</th>
      ${historyHeaders.map((label) => `<th class="weekly-usage-week">${formatWeeklyUsageHeader(label)}</th>`).join("")}
    </tr>
  `;

  weeklyUsageTable.innerHTML = visibleItems
    .map((item) => {
      const rowClass = [
        item.isLiquorShot ? "weekly-usage-row--shot" : "weekly-usage-row--pour",
        item.isArchivedSearchResult ? "weekly-usage-row--archived" : "",
      ].filter(Boolean).join(" ");
      const displayCocktailInOunces = normalizeTitle(item.type) === "cocktail";
      const displayUnit = displayCocktailInOunces ? "oz" : item.displayUnit;
      const getDisplayValue = (entry) => {
        if (!isUsableWeeklyUsageEntry(entry)) return null;
        if (displayUnit !== "oz") return entry.value;
        return getWeeklyUsageEntryPouredOz(item, entry, getWeeklyUsageFullOunces);
      };
      const wallLabel = item.livePlaceholder
        ? `Last assigned · PMB shows ${item.livePlaceholder}`
        : item.isArchivedSearchResult
          ? `Historical - no longer on wall${item.replacedBy ? ` | Current tap: ${item.replacedBy}` : ""}`
          : "";
      const historyCells = historyHeaders
        .map((label) => {
          const match = item.history.find((entry) => entry.label === label);
          const csvFallback = match?.source === "CSV";
          const source = csvFallback ? "CSV" : match?.productReport ? "Product" : "";
          const title = csvFallback ? "CSV fallback: no usable PMB reading for this product and week"
            : match?.productReport ? "PMB report matched by exact product name and PLU. The report omitted the tap number."
              : "PMB weekly reading";
          return `<td class="weekly-usage-week" title="${title}">${escapeHtml(formatUsageDisplay(getDisplayValue(match), displayUnit))}${source ? `<small class="weekly-usage-source">${source}</small>` : ""}</td>`;
        })
        .join("");
      const displayHistoryValues = historyHeaders
        .map((label) => getDisplayValue(item.history.find((entry) => entry.label === label)))
        .filter((value) => Number.isFinite(value));
      const averageDisplay = displayHistoryValues.length
        ? formatUsageDisplay(calculateAverage(displayHistoryValues), displayUnit)
        : "—";
      return `
        <tr class="${rowClass}">
          <td class="weekly-usage-tap"><span>${item.tapNumber || "-"}</span></td>
          <td class="weekly-usage-product">
            <div class="tap-product-heading"><strong>${escapeHtml(item.name)}</strong>${item.livePlaceholder ? "" : renderProductNewBadge(getTapNewBadge(item))}</div>
            ${wallLabel ? `<span>${escapeHtml(wallLabel)}</span>` : ""}
          </td>
          <td class="weekly-usage-average">
            <strong>${escapeHtml(averageDisplay)}</strong>
          </td>
          ${historyCells}
        </tr>
      `;
    })
    .join("") || `<tr><td colspan="${3 + historyHeaders.length}" class="empty-state">No weekly usage rows match that search.</td></tr>`;

  document.querySelector("#initialize-shared-weekly-usage")?.addEventListener(
    "click",
    initializeSharedWeeklyUsageFromServiceComputer,
  );
}

function weeklyUsageItemMatchesSearch(item, rawSearchTerm) {
  const searchTerm = clean(rawSearchTerm).toLowerCase();
  if (!searchTerm) return true;

  const fields = [
    item.tapNumber ? `tap ${item.tapNumber}` : "",
    item.tapNumber,
    item.wall,
    item.type,
    item.name,
    item.replacedBy,
  ];
  const haystack = fields.map(clean).filter(Boolean).join(" ").toLowerCase();
  if (haystack.includes(searchTerm)) return true;

  const normalizedHaystack = getWeeklyUsageNameKeys(haystack, { stripWallNumber: false }).join(" ");
  const normalizedSearch = normalizeWeeklyUsageName(searchTerm, { stripWallNumber: false });
  if (normalizedSearch && normalizedHaystack.includes(normalizedSearch)) return true;

  const tokens = normalizeWeeklyUsageName(searchTerm, { stripWallNumber: false }).split(/\s+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => normalizedHaystack.includes(token));
}

function getWeeklyUsageHistoryHeaders(sourceItems) {
  const labels = [];
  sourceItems.forEach((item) => {
    item.history.forEach((entry) => {
      if (!isUsableWeeklyUsageEntry(entry)) return;
      if (!labels.includes(entry.label)) labels.push(entry.label);
    });
  });
  return sortWeeklyUsageHistory(labels.map((label) => ({ label, value: 0 }))).map((entry) => entry.label);
}

function formatWeeklyUsageHeader(label) {
  const cleaned = clean(label).replace(/\s+/g, " ");
  const parts = cleaned.split(/\s*-\s*/);
  if (parts.length >= 2) {
    return `<span class="weekly-usage-week-label"><span>${escapeHtml(parts[0])}</span><span>- ${escapeHtml(parts.slice(1).join(" - "))}</span></span>`;
  }
  return `<span class="weekly-usage-week-label"><span>${escapeHtml(cleaned)}</span></span>`;
}

function getWeeklyUsageCurrentDisplay(item) {
  if (!item) return "";
  return clean(weeklyUsageCurrentOverrides[item.id] ?? item.currentDisplayValue ?? "");
}

function getPmbConnectionErrorMessage(error, fallback, { writeAttempted = false } = {}) {
  const message = clean(error?.message || error);
  if (/fetch failed|failed to fetch|networkerror|econnrefused|econnreset|enotfound|etimedout|timed? ?out|socket hang up|aborted|pmb .+ failed \(0\)|pmb .+ unavailable/i.test(message)) {
    return writeAttempted
      ? "Pour My Beer is reachable only from the work network. The dashboard could not confirm whether that change completed, so check PMB at work before retrying."
      : "PMB unavailable. Showing saved data.";
  }
  return message || fallback;
}

async function requirePmbWorkNetworkForServiceImport() {
  let response;
  let result = {};
  try {
    response = await fetch("/api/pmb-products", {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
      redirect: "manual",
    });
    result = await parseJsonResponse(response);
  } catch (error) {
    throw new Error(getPmbConnectionErrorMessage(error, "Pour My Beer could not be reached."));
  }
  if (!response.ok || !result?.ok) {
    throw new Error(getPmbConnectionErrorMessage(
      result?.error || `PMB connection check failed (${response.status}).`,
      "Pour My Beer could not be reached.",
    ));
  }
  return result;
}

async function requestOperationalSharedJson(path, options = {}, timeoutMs = OPERATIONAL_SHARED_REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(path, {
      cache: "no-store",
      credentials: "same-origin",
      ...options,
      signal: controller.signal,
    });
    return { response, result: await parseJsonResponse(response) };
  } catch (error) {
    if (controller.signal.aborted || error?.name === "AbortError") {
      const timeoutError = new Error("The shared-state request timed out. The local change remains saved for recovery.");
      timeoutError.code = "OPERATIONAL_SHARED_TIMEOUT";
      throw timeoutError;
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function requestSharedWeeklyUsage(body = null, { knownRevision = null } = {}) {
  const path = !body && knownRevision !== null
    && Number.isSafeInteger(Number(knownRevision)) && Number(knownRevision) >= 0
    ? `/api/weekly-usage-state?revision=${Number(knownRevision)}`
    : "/api/weekly-usage-state";
  const { response, result } = await requestOperationalSharedJson(path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }, SHARED_HISTORY_REQUEST_TIMEOUT_MS);
  if (!response.ok) {
    const error = new Error(result.error || `Shared Weekly Usage request failed (${response.status}).`);
    error.code = result.code || "WEEKLY_USAGE_STATE_ERROR";
    error.status = response.status;
    error.currentRevision = result.currentRevision;
    throw error;
  }
  return result;
}

function loadWeeklyUsageSharedOutbox() {
  try {
    return normalizeOperationalOutboxEntry(JSON.parse(localStorage.getItem(WEEKLY_USAGE_OUTBOX_STORAGE_KEY) || "null"));
  } catch {
    return null;
  }
}

async function saveWeeklyUsageSharedOutbox() {
  const entry = weeklyUsageSharedOutbox;
  const previousId = weeklyUsagePersistedOutboxId;
  weeklyUsagePersistedOutboxId = entry?.id || "";
  weeklyUsageSharedOutboxDurable = !entry;
  try {
    if (entry) await weeklyUsageJournal.put(entry, previousId);
    else if (previousId) await weeklyUsageJournal.remove(previousId);
    // Migrate the legacy record only after its replacement transaction commits.
    try {
      const legacy = loadWeeklyUsageSharedOutbox();
      if (legacy && (legacy.id === previousId || legacy.id === entry?.id)) {
        localStorage.removeItem(WEEKLY_USAGE_OUTBOX_STORAGE_KEY);
      }
    } catch { /* A saved server report does not depend on browser cache cleanup. */ }
    if (weeklyUsageSharedOutbox?.id === entry?.id) weeklyUsageSharedOutboxDurable = true;
    return true;
  } catch (error) {
    console.warn("Weekly Usage recovery storage failed:", error?.name, error?.message);
    if (weeklyUsageSharedOutbox?.id === entry?.id && entry) {
      weeklyUsageSharedOutboxDurable = false;
      weeklyUsageSharedSaveError = "This browser could not keep an offline recovery copy. Trying to save to the server; keep this page open until saving finishes.";
    }
    return false;
  }
}

async function loadWeeklyUsageJournal() {
  if (weeklyUsageJournalLoaded) return;
  const entries = (await weeklyUsageJournal.list()).map(normalizeOperationalOutboxEntry).filter(Boolean);
  const legacy = weeklyUsageSharedOutbox;
  if (legacy && !entries.some(entry => entry.id === legacy.id)) {
    await weeklyUsageJournal.put(legacy);
    entries.push(legacy);
  }
  // Oldest first preserves edits from separate tabs; each goes through the
  // server's revision check and three-way reconciliation before acknowledgement.
  entries.sort((a, b) => a.clientOrder - b.clientOrder);
  weeklyUsageRecoveryEntries = entries;
  weeklyUsageSharedOutbox = weeklyUsageRecoveryEntries.shift() || legacy;
  weeklyUsagePersistedOutboxId = weeklyUsageSharedOutbox?.id || "";
  weeklyUsageJournalLoaded = true;
}

function advanceWeeklyUsageRecovery() {
  if (!weeklyUsageSharedOutbox && weeklyUsageRecoveryEntries.length) {
    weeklyUsageSharedOutbox = weeklyUsageRecoveryEntries.shift();
    weeklyUsagePersistedOutboxId = weeklyUsageSharedOutbox.id;
    restoreWeeklyUsageFromOutbox();
  }
}

function stageWeeklyUsageSharedOutbox() {
  const prior = weeklyUsageSharedOutbox;
  const entry = createOperationalOutboxEntry({
    baseRevision: prior?.baseRevision ?? weeklyUsageSharedRevision,
    payload: {
      action: "replace",
      data: getSharedWeeklyUsageData(),
      baseData: prior ? prior.payload?.baseData ?? null : weeklyUsageSharedBaseline,
    },
    updatedAt: new Date().toISOString(),
  });
  if (!entry) return false;
  weeklyUsageSharedOutbox = {
    ...entry,
    ...(prior?.conflict ? {
      conflict: true,
      currentRevision: prior.currentRevision,
      lastError: prior.lastError,
    } : {}),
  };
  return saveWeeklyUsageSharedOutbox();
}

function restoreWeeklyUsageFromOutbox() {
  const saved = weeklyUsageSharedOutbox?.payload?.data;
  if (!saved || typeof saved !== "object") return false;
  const data = mergeWeeklyUsageCsvFallbackData(saved, weeklyUsageCsvFallbackItems);
  weeklyUsageApplyingSharedState = true;
  try {
    weeklyUsageItems = Array.isArray(data.activeItems) ? retainWeeklyUsageItems(cloneWeeklyUsageValue(data.activeItems)) : weeklyUsageItems;
    weeklyUsageArchivedItems = Array.isArray(data.archivedItems) ? retainWeeklyUsageItems(cloneWeeklyUsageValue(data.archivedItems)) : weeklyUsageArchivedItems;
    weeklyUsageCurrentOverrides = data.currentOverrides && typeof data.currentOverrides === "object"
      ? cloneWeeklyUsageValue(data.currentOverrides)
      : weeklyUsageCurrentOverrides;
    weeklyUsageHistoryOverrides = data.historyOverrides && typeof data.historyOverrides === "object"
      ? retainWeeklyUsageOverrides(cloneWeeklyUsageValue(data.historyOverrides))
      : weeklyUsageHistoryOverrides;
    weeklyUsageLastSyncAt = clean(data.lastSyncAt) || weeklyUsageLastSyncAt;
    saveWeeklyUsageCurrentOverrides();
    saveWeeklyUsageHistoryOverrides();
    saveWeeklyUsageArchivedItems();
    saveWeeklyUsageLastSyncAt();
  } finally {
    weeklyUsageApplyingSharedState = false;
  }
  return true;
}

function cloneWeeklyUsageValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function getSharedWeeklyUsageData() {
  return {
    activeItems: cloneWeeklyUsageValue(weeklyUsageItems),
    archivedItems: cloneWeeklyUsageValue(weeklyUsageArchivedItems),
    currentOverrides: cloneWeeklyUsageValue(weeklyUsageCurrentOverrides),
    historyOverrides: cloneWeeklyUsageValue(weeklyUsageHistoryOverrides),
    lastSyncAt: clean(weeklyUsageLastSyncAt),
  };
}

function applySharedWeeklyUsageState(state) {
  const saved = state?.data || {};
  weeklyUsageSharedBaseline = cloneWeeklyUsageValue(saved);
  const data = mergeWeeklyUsageCsvFallbackData(saved, weeklyUsageCsvFallbackItems);
  weeklyUsageApplyingSharedState = true;
  try {
    weeklyUsageSharedRevision = Number(state.revision) || 0;
    weeklyUsageSharedInitialized = Boolean(state.initialized);
    weeklyUsageSharedProvisioned = true;
    weeklyUsageItems = Array.isArray(data.activeItems) ? retainWeeklyUsageItems(cloneWeeklyUsageValue(data.activeItems)) : [];
    weeklyUsageArchivedItems = Array.isArray(data.archivedItems)
      ? retainWeeklyUsageItems(cloneWeeklyUsageValue(data.archivedItems))
      : [];
    weeklyUsageCurrentOverrides = data.currentOverrides && typeof data.currentOverrides === "object"
      ? cloneWeeklyUsageValue(data.currentOverrides)
      : {};
    weeklyUsageHistoryOverrides = data.historyOverrides && typeof data.historyOverrides === "object"
      ? retainWeeklyUsageOverrides(cloneWeeklyUsageValue(data.historyOverrides))
      : {};
    weeklyUsageLastSyncAt = clean(data.lastSyncAt);
    saveWeeklyUsageCurrentOverrides();
    saveWeeklyUsageHistoryOverrides();
    saveWeeklyUsageArchivedItems();
    saveWeeklyUsageLastSyncAt();
  } finally {
    weeklyUsageApplyingSharedState = false;
  }
}

let weeklyUsageDisplayRefreshPromise = null;
let weeklyUsageDisplayReadError = "";

function refreshSharedWeeklyUsageForDisplay() {
  if (weeklyUsageDisplayRefreshPromise) return weeklyUsageDisplayRefreshPromise;
  if (!isEmployeeDashboard && !weeklyUsageJournalLoaded) {
    weeklyUsageDisplayRefreshPromise = loadSharedWeeklyUsageState().finally(() => {
      weeklyUsageDisplayRefreshPromise = null;
      renderDashboardBeveragePulse();
    });
    return weeklyUsageDisplayRefreshPromise;
  }
  // Retry both network failures and conflicts. Any pending report otherwise
  // blocks reads indefinitely. The queue preserves edits with revision checks.
  if (!isEmployeeDashboard && weeklyUsageSharedInitialized && weeklyUsageSharedOutbox
    && !weeklyUsageSharedSaving && !weeklyUsageSharedPendingWrites
    && weeklyUsageSharedSaveTimer === null && !weeklyUsageSyncLoading
    && !weeklyUsageApplyingSharedState && !unifiedPmbRefreshRunning) {
    weeklyUsageDisplayRefreshPromise = queueSharedWeeklyUsageSave().finally(() => {
      weeklyUsageDisplayRefreshPromise = null;
    });
    return weeklyUsageDisplayRefreshPromise;
  }
  const hasLocalWork = () => weeklyUsageSharedOutbox
    || weeklyUsageSharedSaving
    || weeklyUsageSharedPendingWrites > 0
    || weeklyUsageSharedSaveTimer !== null
    || weeklyUsageSyncLoading
    || weeklyUsageApplyingSharedState
    || unifiedPmbRefreshRunning;
  if (isEmployeeDashboard || hasLocalWork()) {
    return Promise.resolve(false);
  }

  const revisionAtStart = weeklyUsageSharedRevision;
  weeklyUsageDisplayRefreshPromise = (async () => {
    try {
      const state = await requestSharedWeeklyUsage(null, { knownRevision: revisionAtStart });
      if (state.initialized || state?.unchanged === true) weeklyUsageDisplayReadError = "";
      if (state?.unchanged === true) return false;
      // A read must never replace edits or another refresh that arrived in flight.
      if (hasLocalWork() || weeklyUsageSharedRevision !== revisionAtStart
        || !state.initialized
        || (weeklyUsageSharedInitialized && !(Number(state.revision) > revisionAtStart))) return false;
      applySharedWeeklyUsageState(state);
      weeklyUsageSharedSaveError = "";
      weeklyUsageSharedMessage = "Shared Weekly Usage is current.";
      await dashboardRenderCoordinator.batch(() => {
        renderWeeklyUsage();
        renderOnParInsights();
        renderDashboardOverview();
      });
      return true;
    } catch {
      // Keep the last saved report during a transient read failure. The next
      // visible refresh retries without discarding data or creating a write.
      weeklyUsageDisplayReadError = "Could not check saved history.";
      return false;
    } finally {
      weeklyUsageDisplayRefreshPromise = null;
      renderDashboardBeveragePulse();
    }
  })();
  return weeklyUsageDisplayRefreshPromise;
}

async function loadSharedWeeklyUsageState() {
  try {
    await loadWeeklyUsageJournal();
  } catch (error) {
    weeklyUsageSharedSaveError = "Could not read browser recovery storage. Keep this page open while recovery retries.";
    console.warn("Weekly Usage recovery read failed:", error?.name, error?.message);
    // Preserve the legacy/in-memory report and do not silently declare it saved.
    if (!weeklyUsageSharedOutbox) return;
  }
  try {
    const state = await requestSharedWeeklyUsage();
    weeklyUsageSharedProvisioned = true;
    weeklyUsageSharedInitialized = Boolean(state.initialized);
    weeklyUsageSharedRevision = Number(state.revision) || 0;
    if (state.initialized) {
      if (weeklyUsageSharedOutbox) {
        if (areDashboardStateValuesEqual(weeklyUsageSharedOutbox.payload?.data, state.data)) {
          weeklyUsageSharedOutbox = null;
          const acknowledged = saveWeeklyUsageSharedOutbox();
          applySharedWeeklyUsageState(state);
          weeklyUsageSharedSaveError = "";
          weeklyUsageSharedMessage = "The pending Weekly Usage report was already saved by another dashboard tab.";
          advanceWeeklyUsageRecovery();
          await acknowledged;
          if (weeklyUsageSharedOutbox) return loadSharedWeeklyUsageState();
          return;
        }
        restoreWeeklyUsageFromOutbox();
        if (canSafelyRetryOperationalOutbox(weeklyUsageSharedOutbox, state.revision)) {
          weeklyUsageSharedOutbox = markOperationalOutboxFailure(weeklyUsageSharedOutbox);
          await saveWeeklyUsageSharedOutbox();
          weeklyUsageSharedMessage = "Recovering a Weekly Usage change that did not finish saving...";
          const recovered = await queueSharedWeeklyUsageSave();
          if (recovered) return;
        } else {
          if (await tryRebaseWeeklyUsageOutbox(state)) {
            if (!weeklyUsageSharedOutbox || await queueSharedWeeklyUsageSave()) return;
          }
        }
        weeklyUsageSharedSaveError = weeklyUsageSharedOutbox?.lastError || "Pending Weekly Usage recovery needs review.";
        weeklyUsageSharedMessage = weeklyUsageSharedOutbox?.conflict
          ? `Weekly Usage conflict: this browser kept its unsynced report from revision ${weeklyUsageSharedOutbox.baseRevision} instead of overwriting it with shared revision ${weeklyUsageSharedOutbox.currentRevision}. Review the local and shared versions before publishing either one.`
          : `Weekly Usage recovery is still pending. This browser kept the unsynced report from revision ${weeklyUsageSharedOutbox?.baseRevision}; ordering remains blocked until it saves successfully.`;
        return;
      }
      applySharedWeeklyUsageState(state);
      weeklyUsageSharedSaveError = "";
      weeklyUsageSharedMessage = "Shared Weekly Usage is available on all signed-in manager devices.";
    } else {
      weeklyUsageSharedMessage = "Setup needed: import Weekly Usage only from the service computer. Until then, reports stay on this device.";
    }
  } catch (error) {
    weeklyUsageSharedProvisioned = false;
    if (weeklyUsageSharedOutbox && restoreWeeklyUsageFromOutbox()) {
      weeklyUsageSharedInitialized = true;
      weeklyUsageSharedRevision = weeklyUsageSharedOutbox.baseRevision;
      weeklyUsageSharedSaveError = error.message || "Shared Weekly Usage could not be loaded.";
      weeklyUsageSharedMessage = `Shared Weekly Usage unavailable. This browser restored its pending local report and blocked ordering: ${error.message}`;
    } else {
      weeklyUsageSharedInitialized = false;
      weeklyUsageSharedMessage = `Shared Weekly Usage unavailable. Reports remain saved on this device only: ${error.message}`;
    }
  }
}

function scheduleSharedWeeklyUsageSave() {
  if (weeklyUsageApplyingSharedState) return;
  if (!weeklyUsageSharedInitialized) {
    weeklyUsageSharedMessage = "Shared Weekly Usage is not initialized. Reports remain saved on this device only.";
    return;
  }

  stageWeeklyUsageSharedOutbox();
  if (weeklyUsageSharedOutbox?.conflict) {
    weeklyUsageSharedSaveError = weeklyUsageSharedOutbox.lastError || "Weekly Usage has an unresolved revision conflict.";
    weeklyUsageSharedMessage = "Weekly Usage changes remain in this browser for explicit conflict review; they will not overwrite the newer shared version.";
    renderWeeklyPlan();
    return;
  }

  clearTimeout(weeklyUsageSharedSaveTimer);
  weeklyUsageSharedSaving = true;
  weeklyUsageSharedMessage = "Saving shared Weekly Usage...";
  weeklyUsageSharedSaveTimer = setTimeout(() => {
    weeklyUsageSharedSaveTimer = null;
    queueSharedWeeklyUsageSave();
  }, 350);
  renderWeeklyPlan();
}

async function tryRebaseWeeklyUsageOutbox(state) {
  const entry = normalizeOperationalOutboxEntry(weeklyUsageSharedOutbox);
  if (!entry || !state?.initialized) return false;
  if (areDashboardStateValuesEqual(entry.payload.data, state.data)) {
    weeklyUsageSharedOutbox = null;
    const acknowledged = saveWeeklyUsageSharedOutbox();
    applySharedWeeklyUsageState(state);
    weeklyUsageSharedSaveError = "";
    weeklyUsageSharedMessage = "The pending Weekly Usage report was already saved by another dashboard tab.";
    advanceWeeklyUsageRecovery();
    await acknowledged;
    return true;
  }
  const merged = entry.baseRevision === Number(state.revision)
    ? { ok: true, data: entry.payload.data }
    : reconcileWeeklyUsageData(entry.payload.baseData, entry.payload.data, state.data);
  if (!merged.ok) {
    weeklyUsageConflictDetails = merged.conflictDetails?.length ? merged.conflictDetails : merged.conflicts.map((path) => ({ path }));
    weeklyUsageSharedSaveError = "Weekly usage differs from the shared report. Your local report is preserved; no newer report was overwritten.";
    weeklyUsageSharedOutbox = markOperationalOutboxFailure(entry, {
      conflict: true, currentRevision: state.revision, message: weeklyUsageSharedSaveError,
    });
    await saveWeeklyUsageSharedOutbox();
    return false;
  }
  weeklyUsageSharedOutbox = {
    ...entry, baseRevision: Number(state.revision), conflict: false, currentRevision: null, lastError: "",
    payload: { ...entry.payload, data: merged.data, baseData: cloneWeeklyUsageValue(state.data) },
  };
  weeklyUsageConflictDetails = [];
  weeklyUsageSharedRevision = Number(state.revision);
  weeklyUsageSharedBaseline = cloneWeeklyUsageValue(state.data);
  weeklyUsageSharedSaveError = "";
  restoreWeeklyUsageFromOutbox();
  await saveWeeklyUsageSharedOutbox();
  return true;
}

function queueSharedWeeklyUsageSave() {
  if (!weeklyUsageSharedOutbox) stageWeeklyUsageSharedOutbox();
  const initialEntry = normalizeOperationalOutboxEntry(weeklyUsageSharedOutbox);
  if (!initialEntry) return Promise.resolve(false);
  let activeEntry = initialEntry;
  weeklyUsageSharedPendingWrites += 1;
  weeklyUsageSharedWriteQueue = weeklyUsageSharedWriteQueue.catch(() => {}).then(async () => {
    try {
      // A preceding queued save may already have acknowledged this report.
      if (!weeklyUsageSharedOutbox) return true;
      await saveWeeklyUsageSharedOutbox();
      activeEntry = normalizeOperationalOutboxEntry(weeklyUsageSharedOutbox);
      if (activeEntry.conflict) {
        const latest = await requestSharedWeeklyUsage();
        if (!(await tryRebaseWeeklyUsageOutbox(latest))) return false;
        if (!weeklyUsageSharedOutbox) return true;
        activeEntry = normalizeOperationalOutboxEntry(weeklyUsageSharedOutbox);
      }
      const write = () => requestSharedWeeklyUsage({
        action: "replace", expectedRevision: activeEntry.baseRevision, data: activeEntry.payload.data,
      });
      let state;
      try {
        state = await write();
      } catch (error) {
        if (error.code !== "WEEKLY_USAGE_STATE_REVISION_CONFLICT") throw error;
        const latest = await requestSharedWeeklyUsage();
        if (!(await tryRebaseWeeklyUsageOutbox(latest))) return false;
        if (!weeklyUsageSharedOutbox) return true;
        activeEntry = normalizeOperationalOutboxEntry(weeklyUsageSharedOutbox);
        state = await write();
      }
      if (weeklyUsageSharedOutbox?.id === activeEntry.id) {
        weeklyUsageSharedOutbox = null;
        const acknowledged = saveWeeklyUsageSharedOutbox();
        applySharedWeeklyUsageState(state);
        weeklyUsageSharedSaveError = "";
        weeklyUsageSharedMessage = "Shared Weekly Usage saved.";
        advanceWeeklyUsageRecovery();
        await acknowledged;
      } else {
        weeklyUsageSharedOutbox.payload.baseData = cloneWeeklyUsageValue(state.data);
        weeklyUsageSharedOutbox = rebaseOperationalOutboxAfterOwnCommit(weeklyUsageSharedOutbox, {
          committedBaseRevision: activeEntry.baseRevision,
          nextRevision: state.revision,
        });
        await saveWeeklyUsageSharedOutbox();
        weeklyUsageSharedRevision = Number(state.revision) || weeklyUsageSharedRevision;
        weeklyUsageSharedBaseline = cloneWeeklyUsageValue(state.data);
        weeklyUsageSharedMessage = "An earlier Weekly Usage save completed; a newer local edit is still pending.";
      }
      return true;
    } catch (error) {
      weeklyUsageSharedSaveError = error.message || "Shared Weekly Usage could not be saved.";
      weeklyUsageSharedOutbox = markOperationalOutboxFailure(weeklyUsageSharedOutbox || activeEntry, {
        message: weeklyUsageSharedSaveError,
        currentRevision: error.currentRevision,
        conflict: error.code === "WEEKLY_USAGE_STATE_REVISION_CONFLICT",
      });
      await saveWeeklyUsageSharedOutbox();
      weeklyUsageSharedMessage = error.code === "WEEKLY_USAGE_STATE_REVISION_CONFLICT"
        ? "Another manager changed Weekly Usage first. This browser kept the complete local report for explicit review and will not retry it against a different revision."
        : weeklyUsageSharedOutboxDurable
          ? `Could not save shared Weekly Usage. Pending changes are saved in this browser for retry: ${error.message}`
          : `Could not save shared Weekly Usage. Pending changes are only in this open page; keep it open while saving retries: ${error.message}`;
      return false;
    } finally {
      weeklyUsageSharedPendingWrites = Math.max(0, weeklyUsageSharedPendingWrites - 1);
      weeklyUsageSharedSaving = weeklyUsageSharedPendingWrites > 0 || Boolean(weeklyUsageSharedSaveTimer);
      renderWeeklyUsage();
      renderWeeklyPlan();
      renderDashboardOverview();
    }
  });
  return weeklyUsageSharedWriteQueue;
}

let mondayWeeklyUsageSavePromise = null;

function flushPendingSharedWeeklyUsageSave() {
  if (mondayWeeklyUsageSavePromise) return mondayWeeklyUsageSavePromise;
  mondayWeeklyUsageSavePromise = drainPendingSharedWeeklyUsageSave().finally(() => {
    mondayWeeklyUsageSavePromise = null;
  });
  return mondayWeeklyUsageSavePromise;
}

async function drainPendingSharedWeeklyUsageSave() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (await flushPendingSharedWeeklyUsageSaveAttempt()) return true;
  }
  return false;
}

async function flushPendingSharedWeeklyUsageSaveAttempt() {
  if (weeklyUsageSharedSaveTimer) {
    clearTimeout(weeklyUsageSharedSaveTimer);
    weeklyUsageSharedSaveTimer = null;
    const result = await queueSharedWeeklyUsageSave();
    return result !== false
      && weeklyUsageSharedPendingWrites === 0
      && !weeklyUsageSharedSaving
      && !weeklyUsageSharedSaveError
      && !weeklyUsageSharedOutbox
      && weeklyUsageSharedOutboxDurable;
  }
  if (weeklyUsageSharedOutbox) {
    const recovered = await queueSharedWeeklyUsageSave();
    return recovered !== false && !weeklyUsageSharedOutbox && !weeklyUsageSharedSaveError && weeklyUsageSharedOutboxDurable;
  }
  await weeklyUsageSharedWriteQueue;
  return weeklyUsageSharedPendingWrites === 0 && !weeklyUsageSharedSaving && !weeklyUsageSharedSaveError && !weeklyUsageSharedOutbox && weeklyUsageSharedOutboxDurable;
}

async function initializeSharedWeeklyUsageFromServiceComputer() {
  if (!weeklyUsageSharedProvisioned || weeklyUsageSharedInitialized || weeklyUsageSharedSaving) return;
  const data = getSharedWeeklyUsageData();
  const reportCount = data.activeItems.reduce((total, item) => total + (item.history || []).length, 0);

  if (!confirmDashboardAction(
    "Make this browser's Weekly Usage reports the official shared version?",
    [
      "Source: saved Weekly Usage data in this browser (not a live PMB read).",
      `${data.activeItems.length} current tap row${data.activeItems.length === 1 ? "" : "s"}, ${reportCount} saved weekly report${reportCount === 1 ? "" : "s"}, and ${data.archivedItems.length} replaced-product history row${data.archivedItems.length === 1 ? "" : "s"}.`,
      "Only continue while using the service computer with its complete saved PMB history.",
    ],
    "If you are at home or unsure, cancel and wait until you are back at the service computer.",
  )) return;

  const phrase = window.prompt(
    `Type ${WEEKLY_USAGE_SHARED_IMPORT_PHRASE} to confirm that this is the service computer and its Weekly Usage history is complete.`,
  );
  if (clean(phrase) !== WEEKLY_USAGE_SHARED_IMPORT_PHRASE) {
    weeklyUsageSharedMessage = "Weekly Usage import canceled. Shared reports remain uninitialized.";
    renderWeeklyUsage();
    return;
  }

  weeklyUsageSharedSaving = true;
  weeklyUsageSharedMessage = "Checking the service-computer connection to Pour My Beer...";
  renderWeeklyUsage();
  try {
    await requirePmbWorkNetworkForServiceImport();
    weeklyUsageSharedMessage = "Importing the service computer's Weekly Usage reports...";
    renderWeeklyUsage();
    const state = await requestSharedWeeklyUsage({
      action: "initialize",
      expectedRevision: 0,
      data,
    });
    applySharedWeeklyUsageState(state);
    weeklyUsageSharedSaveError = "";
    weeklyUsageSharedMessage = "Service-computer Weekly Usage imported. PMB reports and replaced-product history are now shared.";
  } catch (error) {
    weeklyUsageSharedMessage = error.code === "WEEKLY_USAGE_STATE_ALREADY_INITIALIZED"
      ? "Shared Weekly Usage was already initialized in another session. Reload to use the official version."
      : `Weekly Usage import failed. Nothing was published from this browser: ${error.message}`;
  } finally {
    weeklyUsageSharedSaving = false;
    renderWeeklyUsage();
  }
}

async function refreshSharedWeeklyUsageBeforeMondaySnapshot() {
  // Do not discard a pending report just because another dashboard saved first.
  if (!(await flushPendingSharedWeeklyUsageSave())) return false;
  try {
    const state = await requestSharedWeeklyUsage();
    if (!state.initialized) {
      weeklyUsageSharedSaveError = "Shared Weekly Usage setup is incomplete.";
      weeklyUsageSharedMessage = weeklyUsageSharedSaveError;
      return false;
    }

    const sharedRevision = Number(state.revision) || 0;

    if (!weeklyUsageSharedOutbox) {
      clearTimeout(weeklyUsageSharedSaveTimer);
      weeklyUsageSharedSaveTimer = null;
      weeklyUsageSharedOutbox = null;
      saveWeeklyUsageSharedOutbox();
      applySharedWeeklyUsageState(state);
      weeklyUsageSharedSaving = false;
      weeklyUsageSharedSaveError = "";
      weeklyUsageSharedMessage = "Shared Weekly Usage is current.";
    } else {
      weeklyUsageSharedRevision = sharedRevision;
    }

    return true;
  } catch (error) {
    weeklyUsageSharedSaveError = error.message || "Shared Weekly Usage could not be refreshed.";
    weeklyUsageSharedMessage = weeklyUsageSharedSaveError;
    return false;
  }
}

let mondayWeeklyUsageSyncPromise = null;

function scheduleAutomaticWeeklyUsageRecovery({ immediate = false } = {}) {
  if (isEmployeeDashboard || automaticWeeklyUsageReviewRequired || automaticWeeklyUsageRecoveryTimer
    || weeklyUsageSyncLoading || !weeklyUsageSharedInitialized || !getPmbSyncWeekStarts().length) return;
  automaticWeeklyUsageRecoveryTimer = window.setTimeout(async () => {
    automaticWeeklyUsageRecoveryTimer = null;
    if (document.visibilityState !== "visible" || weeklyUsageSharedOutbox || weeklyUsageSharedSaving) {
      scheduleAutomaticWeeklyUsageRecovery();
      return;
    }
    const result = await runPmbWeeklyUsageSync({ automatic: true });
    if (!result?.ok && !result?.reviewRequired) scheduleAutomaticWeeklyUsageRecovery();
  }, immediate ? 0 : DASHBOARD_BACKGROUND_REFRESH_MS);
}

function runPmbWeeklyUsageSync(options = {}) {
  if (mondayWeeklyUsageSyncPromise) return mondayWeeklyUsageSyncPromise;
  mondayWeeklyUsageSyncPromise = runPmbWeeklyUsageSyncAttempt(options).finally(() => {
    mondayWeeklyUsageSyncPromise = null;
  });
  return mondayWeeklyUsageSyncPromise;
}

async function refreshWeeklyUsageOnServer() {
  if (!(await flushPendingSharedWeeklyUsageSave())) {
    return { ok: false, error: weeklyUsageSharedSaveError || "Weekly Usage changes are still saving." };
  }
  weeklyUsageSyncLoading = true;
  weeklyUsageSyncMessage = "Checking saved Weekly Usage on the service computer...";
  renderWeeklyUsage();
  try {
    const revisionAtStart = weeklyUsageSharedRevision;
    const { response, result } = await requestOperationalSharedJson("/api/weekly-usage-refresh", {
      method: "POST", headers: { Accept: "application/json" },
    }, 45_000);
    if (!response.ok || !result.initialized) throw new Error(result.error || "Shared Weekly Usage is not available yet.");
    // A response must not replace a manual edit made while the request ran.
    if (!weeklyUsageSharedOutbox && !weeklyUsageSharedPendingWrites && !weeklyUsageSharedSaveTimer
      && weeklyUsageSharedRevision === revisionAtStart) {
      applySharedWeeklyUsageState(result);
    }
    const pending = result.recovery?.status === "pending";
    weeklyUsageSyncError = pending ? result.recovery.message : "";
    weeklyUsageSyncMessage = pending ? result.recovery.message : "Weekly Usage is saved on the server.";
    return { ok: !pending, serverSaved: !pending };
  } catch (error) {
    weeklyUsageSyncError = error.message;
    weeklyUsageSyncMessage = "The service computer will retry Weekly Usage. Your saved history is unchanged.";
    return { ok: false, error: error.message };
  } finally {
    weeklyUsageSyncLoading = false;
    renderWeeklyUsage();
    renderWeeklyPlan();
    renderDashboardOverview();
  }
}

async function runPmbWeeklyUsageSyncAttempt({ automatic = false } = {}) {
  if (automatic) return refreshWeeklyUsageOnServer();
  if (weeklyUsageSyncLoading) return { ok: false, error: "Weekly Usage is already refreshing." };
  weeklyUsageSyncError = "";
  weeklyUsageSyncAttempted = true;

  const weekStarts = getPmbSyncWeekStarts();
  if (!weekStarts.length) {
    automaticWeeklyUsageReviewRequired = false;
    if (automaticWeeklyUsageRecoveryTimer) window.clearTimeout(automaticWeeklyUsageRecoveryTimer);
    automaticWeeklyUsageRecoveryTimer = null;
    weeklyUsageSyncMessage = `${automatic ? "Automatic PMB check complete. " : ""}All recent completed Monday-Sunday weeks are already saved.`;
    renderWeeklyUsage();
    return { ok: true, checkedWeeks: 0, matched: 0, alreadyCurrent: true };
  }

  weeklyUsageSyncLoading = true;
  weeklyUsageSyncMessage = `${automatic ? "Automatically checking" : "Pulling"} ${weekStarts.length} completed PMB week${weekStarts.length === 1 ? "" : "s"}...`;
  renderWeeklyUsage();
  renderDashboardOverview();

  try {
    const weekBatches = [];
    for (let index = 0; index < weekStarts.length; index += PMB_WEEKLY_USAGE_REQUEST_BATCH_SIZE) {
      weekBatches.push(weekStarts.slice(index, index + PMB_WEEKLY_USAGE_REQUEST_BATCH_SIZE));
    }
    const syncResults = [];

    for (let batchIndex = 0; batchIndex < weekBatches.length; batchIndex += 1) {
      const batch = weekBatches[batchIndex];
      if (weekBatches.length > 1) {
        weeklyUsageSyncMessage = `${automatic ? "Automatically checking" : "Pulling"} PMB history ${batchIndex + 1} of ${weekBatches.length}...`;
        renderWeeklyUsage();
      }
      const requestParams = new URLSearchParams({
        weeks: batch.map(formatIsoDate).join(","),
      });
      const requestWeeklyUsage = async (confirmationToken = "") => {
        const params = new URLSearchParams(requestParams);
        if (confirmationToken) params.set("confirm", confirmationToken);
        return requestOperationalSharedJson(`/api/pmb-weekly-usage?${params.toString()}`, {
          cache: "no-store",
          credentials: "same-origin",
          headers: {
            Accept: "application/json",
          },
        }, 90_000);
      };

      let { response, result } = await requestWeeklyUsage();
      if (!response.ok && result?.code === "PMB_WEEKLY_USAGE_REVIEW_REQUIRED") {
        const reviewWeeks = Array.isArray(result.reviewWeeks) ? result.reviewWeeks : [];
        const reviewDetails = reviewWeeks.map((entry) => {
          if (typeof entry === "string") return `Week: ${clean(entry)}`;
          const range = [
            clean(entry?.weekStart || entry?.start || entry?.week || entry?.label),
            clean(entry?.weekEnd || entry?.end),
          ].filter(Boolean).join(" to ");
          const reason = clean(entry?.reason || entry?.message);
          return [range ? `Week: ${range}` : "Week requiring review", reason].filter(Boolean).join(" — ");
        });
        const overallReason = clean(result.reviewReason || result.reason || result.error);
        if (automatic) {
          automaticWeeklyUsageReviewRequired = true;
          weeklyUsageSyncError = "The PMB weekly report needs owner attention.";
          weeklyUsageSyncAttempted = false;
          weeklyUsageSyncMessage = [
            "Automatic PMB check paused for owner review.",
            overallReason,
            ...reviewDetails,
            "Open Weekly Usage and refresh manually to review this exception; nothing was accepted or saved automatically.",
          ].filter(Boolean).join(" ");
          return { ok: false, reviewRequired: true, error: weeklyUsageSyncMessage };
        }
        const confirmed = confirmDashboardAction(
          "Pour My Beer returned a sparse or closed week that needs owner review.",
          [overallReason, ...reviewDetails],
          "Continue only if these weeks are legitimately closed or sparse. Confirming records the exception and retries the same report; it does not invent usage rows.",
        );
        if (!confirmed) {
          weeklyUsageSyncAttempted = false;
          weeklyUsageSyncMessage = "Weekly Usage review canceled. No sparse or closed week was accepted or saved.";
          return { ok: false, canceled: true, error: weeklyUsageSyncMessage };
        }
        const confirmationToken = clean(result.confirmationToken);
        if (!confirmationToken) {
          throw new Error("PMB requested owner review but did not provide a valid confirmation token. Nothing was saved.");
        }
        weeklyUsageSyncMessage = "Owner confirmed the reviewed week; retrying the same PMB report...";
        renderWeeklyUsage();
        ({ response, result } = await requestWeeklyUsage(confirmationToken));
      }
      if (!response.ok) {
        const error = new Error(result?.error || "Could not pull PMB weekly usage.");
        error.code = result?.code;
        throw error;
      }
      syncResults.push(result);
    }

    const latestResult = syncResults[syncResults.length - 1] || {};
    const resultWithCurrentTaps = [...syncResults]
      .reverse()
      .find((entry) => Array.isArray(entry?.currentTaps));
    const combinedResult = {
      ...latestResult,
      currentTaps: resultWithCurrentTaps?.currentTaps || [],
      reports: syncResults.flatMap((entry) => (
        Array.isArray(entry?.reports) && entry.reports.length ? entry.reports : [entry]
      )),
    };
    const applied = applyPmbWeeklyUsageSync(combinedResult);
    automaticWeeklyUsageReviewRequired = false;
    weeklyUsageLastSyncAt = latestResult.updatedAt || new Date().toISOString();
    saveWeeklyUsageLastSyncAt();
    const successPrefix = automatic ? "Automatic PMB check complete. " : "";
    weeklyUsageSyncMessage = applied.matched
      ? `${successPrefix}Saved ${applied.matched} PMB row${applied.matched === 1 ? "" : "s"} across ${applied.reports} week${applied.reports === 1 ? "" : "s"}. ${applied.archived ? `${applied.archived} old/replaced product row${applied.archived === 1 ? "" : "s"} went to hidden history.` : ""}`
      : `PMB returned ${applied.reportItems} product row${applied.reportItems === 1 ? "" : "s"} across ${applied.reports} week${applied.reports === 1 ? "" : "s"}, but none matched the active tracker.`;
    return { ok: true, checkedWeeks: weekStarts.length, batches: weekBatches.length, ...applied };
  } catch (error) {
    weeklyUsageSyncAttempted = false;
    const message = getPmbConnectionErrorMessage(error, "Could not pull PMB weekly usage.");
    weeklyUsageSyncError = message;
    weeklyUsageSyncMessage = automatic
      ? `${message} Existing saved usage remains visible.`
      : message;
    return { ok: false, error: message };
  } finally {
    weeklyUsageSyncLoading = false;
    renderWeeklyUsage();
    renderKegLevels();
    renderWeeklyPlan();
    renderDashboardOverview();
  }
}

function applyPmbWeeklyUsageSync(result) {
  syncWeeklyUsageWithCurrentPmbTaps(result.currentTaps || []);
  const reports = Array.isArray(result.reports) && result.reports.length ? result.reports : [result];
  const totals = reports.reduce((memo, report) => {
    const applied = applyPmbWeeklyUsageReport(report);
    memo.reports += 1;
    memo.matched += applied.matched;
    memo.archived += applied.archived;
    memo.unmatched += applied.unmatched;
    memo.reportItems += Array.isArray(report.items) ? report.items.length : 0;
    return memo;
  }, {
    reports: 0,
    matched: 0,
    archived: 0,
    unmatched: 0,
    reportItems: 0,
  });
  const changeovers = applyWeeklyUsageProductChangeovers();
  totals.archived += changeovers.archived;
  return totals;
}

function applyPmbWeeklyUsageReport(report) {
  const reportItems = Array.isArray(report?.items)
    ? report.items.filter((item) => item.hasValue !== false)
    : [];
  const label = clean(report?.label) || buildWeeklyUsageSaveLabel();
  const usedReportIds = new Set();
  let matched = 0;
  let archived = 0;

  weeklyUsageItems = weeklyUsageItems.map((item) => {
    const match = getPmbWeeklyUsageMatch(item, reportItems, usedReportIds, label);
    if (!match) return item;

    const value = getWeeklyUsageReportValue(item, match.volumeOz);
    if (!Number.isFinite(value) || value < 0) return item;

    const normalizedValue = roundWeeklyUsageValue(value, item.displayUnit);
    const historyEntry = {
      label,
      value: normalizedValue,
      hasValue: true,
      source: "PMB",
      volumeOz: Math.round(toNumber(match.volumeOz) * 100) / 100,
      zeroUsageVerified: match.zeroUsageVerified === true,
      reportComplete: match.reportComplete === true,
      historicalAssignmentVerified: match.historicalAssignmentVerified === true,
      zeroUsageEvidence: match.zeroUsageEvidence || null,
      preThursdayVolumeOz: Number.isFinite(Number(match.preThursdayVolumeOz))
        ? Math.round(Number(match.preThursdayVolumeOz) * 100) / 100
        : null,
      ...getWeeklyUsagePriceSnapshot({
        ...item,
        tapNumber: match.tapNumber ?? item.tapNumber,
        plu: match.plu ?? item.plu,
      }),
    };
    const mergedHistory = mergeWeeklyUsageHistory([
      historyEntry,
      ...item.history.filter((entry) => entry.label !== label),
    ]);

    weeklyUsageHistoryOverrides[item.id] = mergedHistory;
    delete weeklyUsageCurrentOverrides[item.id];
    usedReportIds.add(getPmbWeeklyUsageReportId(match));
    matched += 1;

    return {
      ...item,
      history: mergedHistory,
      average: calculateAverage(mergedHistory.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
      currentDisplayValue: "",
    };
  });

  matched += applyCurrentTapZeroUsageRows(label, reportItems, usedReportIds);

  reportItems.forEach((reportItem) => {
    const reportId = getPmbWeeklyUsageReportId(reportItem);
    if (usedReportIds.has(reportId) || toNumber(reportItem.volumeOz) < 0) return;
    if (reportItem?.isCurrentTap && toNumber(reportItem.volumeOz) === 0) return;
    if (archivePmbWeeklyUsageReportItem(reportItem, label)) {
      usedReportIds.add(reportId);
      archived += 1;
    }
  });

  saveWeeklyUsageCurrentOverrides();
  saveWeeklyUsageHistoryOverrides();
  if (archived) saveWeeklyUsageArchivedItems();

  return {
    matched,
    archived,
    unmatched: reportItems.filter((item) => toNumber(item.volumeOz) > 0 && !usedReportIds.has(getPmbWeeklyUsageReportId(item))).length,
  };
}

function getPmbWeeklyUsageMatch(item, reportItems, usedReportIds = new Set(), label = "") {
  const isIdentityCandidate = (reportItem) => (
      !usedReportIds.has(getPmbWeeklyUsageReportId(reportItem))
      && toNumber(reportItem.volumeOz) >= 0
      && shouldApplyWeeklyUsageReportItemToItem(item, reportItem, label)
  );
  const identityMatch = findWeeklyUsageIdentityMatch(item, reportItems, isIdentityCandidate);
  if (identityMatch) return identityMatch;
  if (hasWeeklyUsagePhysicalIdentityConflict(item, reportItems, isIdentityCandidate)) return null;

  const exactKeys = getWeeklyUsageNameKeys(item.name, { stripWallNumber: false });
  const exactMatch = reportItems.find((reportItem) => (
    isWeeklyUsageNameFallbackEligible(reportItem)
    &&
    !usedReportIds.has(getPmbWeeklyUsageReportId(reportItem))
    && toNumber(reportItem.volumeOz) > 0
    && shouldApplyWeeklyUsageReportItemToItem(item, reportItem, label)
    && getWeeklyUsageNameKeys(reportItem.name || reportItem.brand, { stripWallNumber: false }).some((key) => exactKeys.includes(key))
  ));
  if (exactMatch) return exactMatch;

  const looseKeys = getWeeklyUsageNameKeys(item.name, { stripWallNumber: true });
  return reportItems.find((reportItem) => (
    isWeeklyUsageNameFallbackEligible(reportItem)
    &&
    !usedReportIds.has(getPmbWeeklyUsageReportId(reportItem))
    && toNumber(reportItem.volumeOz) > 0
    && shouldApplyWeeklyUsageReportItemToItem(item, reportItem, label)
    && canLooseMatchWeeklyUsageNames(item.name, reportItem.name || reportItem.brand)
    && getWeeklyUsageNameKeys(reportItem.name || reportItem.brand, { stripWallNumber: true }).some((key) => looseKeys.includes(key))
  )) || null;
}

function applyCurrentTapZeroUsageRows(label, reportItems, usedReportIds) {
  const zeroReportItems = reportItems.filter((reportItem) => (
    reportItem?.isCurrentTap
    && reportItem.hasValue !== false
    && toNumber(reportItem.tapNumber)
    && toNumber(reportItem.volumeOz) === 0
  ));
  if (!zeroReportItems.length) return 0;

  let matched = 0;
  weeklyUsageItems = weeklyUsageItems.map((item) => {
    if ((item.history || []).some((entry) => entry.label === label)) return item;

    const reportItem = zeroReportItems.find((candidate) => (
      toNumber(candidate.tapNumber) === toNumber(item.tapNumber)
      && shouldApplyWeeklyUsageReportItemToItem(item, candidate, label)
      && (
        (toNumber(item.plu) && toNumber(candidate.plu) === toNumber(item.plu))
        || isSameWeeklyUsageProductName(item.name, candidate.name || candidate.brand)
      )
    ));
    if (!reportItem) return item;

    const historyEntry = {
      label,
      value: 0,
      hasValue: true,
      source: "PMB",
      volumeOz: 0,
      preThursdayVolumeOz: Number.isFinite(Number(reportItem.preThursdayVolumeOz))
        ? Math.round(Number(reportItem.preThursdayVolumeOz) * 100) / 100
        : 0,
      zeroUsageVerified: reportItem.zeroUsageVerified === true,
      reportComplete: reportItem.reportComplete === true,
      historicalAssignmentVerified: reportItem.historicalAssignmentVerified === true,
      zeroUsageEvidence: reportItem.zeroUsageEvidence || null,
      ...getWeeklyUsagePriceSnapshot({
        ...item,
        tapNumber: reportItem.tapNumber ?? item.tapNumber,
        plu: reportItem.plu ?? item.plu,
      }),
    };
    const mergedHistory = mergeWeeklyUsageHistory([
      historyEntry,
      ...item.history.filter((entry) => entry.label !== label),
    ]);
    weeklyUsageHistoryOverrides[item.id] = mergedHistory;
    delete weeklyUsageCurrentOverrides[item.id];

    const reportId = getPmbWeeklyUsageReportId(reportItem);
    if (!usedReportIds.has(reportId)) {
      usedReportIds.add(reportId);
      matched += 1;
    }

    return {
      ...item,
      history: mergedHistory,
      average: calculateAverage(mergedHistory.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
      currentDisplayValue: "",
    };
  });

  return matched;
}

function getPmbWeeklyUsageReportId(item) {
  return `${toNumber(item?.plu) || 0}:${toNumber(item?.tapNumber) || 0}:${normalizeWeeklyUsageName(item?.name || item?.brand || "")}`;
}

function hasExactWeeklyUsageProductNameMatch(a, b) {
  const exactA = getWeeklyUsageNameKeys(a, { stripWallNumber: false });
  const exactB = getWeeklyUsageNameKeys(b, { stripWallNumber: false });
  return exactA.some((key) => exactB.includes(key));
}

function isSameWeeklyUsageProductName(a, b) {
  if (hasExactWeeklyUsageProductNameMatch(a, b)) return true;

  if (!canLooseMatchWeeklyUsageNames(a, b)) return false;
  const looseA = getWeeklyUsageNameKeys(a, { stripWallNumber: true });
  const looseB = getWeeklyUsageNameKeys(b, { stripWallNumber: true });
  return looseA.some((key) => looseB.includes(key));
}

function archivePmbWeeklyUsageReportItem(reportItem, label) {
  const name = clean(reportItem?.name || reportItem?.brand);
  const volumeOz = toNumber(reportItem?.volumeOz);
  if (!name || !volumeOz) return false;

  const tapNumber = toNumber(reportItem.tapNumber);
  const unassignedPlaceholder = reportItem.tapAssignmentUnknown === true && !tapNumber;
  const savedUnassigned = unassignedPlaceholder && weeklyUsageArchivedItems.find((item) => (
    !toNumber(item.tapNumber) && toNumber(item.plu) === toNumber(reportItem.plu)
    && clean(item.name) === name
  ));
  const id = savedUnassigned?.archiveId || savedUnassigned?.id || slugify(`${tapNumber || "pmb"}-${name}`);
  const displayUnit = unassignedPlaceholder ? "oz" : getWeeklyUsageDisplayUnitForTap({
    tapNumber,
    type: reportItem.type,
    name,
  }, null);
  const value = getWeeklyUsageReportValue({
    tapNumber,
    type: reportItem.type,
    name,
    displayUnit,
  }, volumeOz);
  if (!Number.isFinite(value) || value <= 0) return false;

  const existing = weeklyUsageArchivedItems.find((item) => (item.archiveId || item.id) === id);
  const assignmentEvidence = unassignedPlaceholder
    ? { tapAssignmentUnknown: true, candidateTapNumbers: reportItem.candidateTapNumbers || [] }
    : {};
  const historyEntry = {
    ...assignmentEvidence,
    label,
    value: roundWeeklyUsageValue(value, displayUnit),
    hasValue: true,
    source: "PMB",
    volumeOz: Math.round(volumeOz * 100) / 100,
    preThursdayVolumeOz: Number.isFinite(Number(reportItem.preThursdayVolumeOz))
      ? Math.round(Number(reportItem.preThursdayVolumeOz) * 100) / 100
      : null,
    ...getWeeklyUsagePriceSnapshot({
      ...(existing || {}),
      tapNumber,
      plu: reportItem.plu,
      wall: reportItem.wall,
      type: reportItem.type,
      name,
      history: existing?.history || [],
    }),
  };
  const history = mergeWeeklyUsageHistory([
    historyEntry,
    ...((existing?.history || []).filter((entry) => entry.label !== label)),
  ]);

  upsertWeeklyUsageArchive({
    ...(existing || {}),
    ...assignmentEvidence,
    id,
    archiveId: id,
    tapNumber,
    name,
    wall: clean(reportItem.wall),
    type: clean(reportItem.type),
    plu: toNumber(reportItem.plu),
    displayUnit,
    isLiquorShot: displayUnit === "oz",
    hidden: true,
    replacedBy: existing?.replacedBy || "",
    replacedAt: existing?.replacedAt || new Date().toISOString(),
    history,
    average: calculateAverage(history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
  });
  return true;
}

function getWeeklyUsageNameKeys(value, { stripWallNumber = false } = {}) {
  const cleaned = clean(value);
  return [...new Set(getWeeklyUsageAliasVariants(cleaned)
    .flatMap((variant) => [
      normalizeWeeklyUsageName(variant, { stripWallNumber }),
      normalizeWeeklyUsageName(variant.replace(/\(([^)]*)\)/g, " $1 "), { stripWallNumber }),
      normalizeWeeklyUsageName(variant.replace(/\([^)]*\)/g, " "), { stripWallNumber }),
    ])
    .filter(Boolean))];
}

function getWeeklyUsageAliasVariants(value) {
  const text = clean(value);
  const variants = new Set([text]);
  const add = (variant) => {
    const cleaned = clean(variant);
    if (cleaned) variants.add(cleaned);
  };

  add(text.replace(/\b\d+(?:\.\d+)?\s*(?:ml|l|liter|litre)\b/gi, " "));
  add(text.replace(/\bvanilla\b/gi, "Vanilia"));
  add(text.replace(/\bvanilia\b/gi, "Vanilla"));
  add(text.replace(/\bMiller Light\b/gi, "Miller Lite"));
  add(text.replace(/\bMiller Lite\b/gi, "Miller Light"));
  add(text.replace(/\bCrown Royal Apple\b/gi, "Crown Apple"));
  add(text.replace(/\bCrown Apple\b/gi, "Crown Royal Apple"));
  add(text.replace(/\bCrown Royal Peach\b/gi, "Crown Peach"));
  add(text.replace(/\bCrown Peach\b/gi, "Crown Royal Peach"));
  add(text.replace(/\bPatron Silver\b/gi, "Patron"));
  add(text.replace(/\bJameson Irish\b/gi, "Jameson"));
  add(text.replace(/\bStella Artois\b/gi, "Stella"));
  add(text.replace(/\bDortmunder Gold Lager\b/gi, "Dortmunder Gold"));
  add(text.replace(/\bNB\s+VD\s+RGR\s+IPA\b/gi, "Voodoo Ranger IPA"));
  add(text.replace(/\bVoodoo Ranger IPA\b/gi, "NB VD RGR IPA"));
  add(text.replace(/\bGarage Beer Lime\b/gi, "Garage Beer"));
  add(text.replace(/\bGinny From The Block\b/gi, "Gin & Juice"));
  add(text.replace(/\bBombay Sapphire\b/gi, "Bombay"));

  return [...variants];
}

function canLooseMatchWeeklyUsageNames(itemName, reportName) {
  const itemWallNumber = getWeeklyUsageWallNumber(itemName);
  const reportWallNumber = getWeeklyUsageWallNumber(reportName);
  return !itemWallNumber || !reportWallNumber || itemWallNumber === reportWallNumber;
}

function getWeeklyUsageWallNumber(value) {
  const match = clean(value).match(/\s+([123])\s*$/);
  return match ? toNumber(match[1]) : 0;
}

function getWeeklyUsageReportValue(item, volumeOz) {
  const ounces = toNumber(volumeOz);
  if (!ounces) return 0;
  if (item.displayUnit === "oz") return ounces;
  const fullOunces = getWeeklyUsageFullOunces(item);
  return fullOunces ? ounces / fullOunces : 0;
}

function normalizeWeeklyUsageHistoryForDisplayUnit(history, item) {
  return mergeWeeklyUsageHistory((history || []).map((entry) => {
    if (!Object.prototype.hasOwnProperty.call(entry, "volumeOz")) return entry;

    const value = getWeeklyUsageReportValue(item, entry.volumeOz);
    if (!Number.isFinite(value)) return entry;

    return {
      ...entry,
      value: roundWeeklyUsageValue(value, item.displayUnit),
    };
  }));
}

function getWeeklyUsageFullOunces(item) {
  const historicalFullKegOunces = toNumber(item?.historicalFullKegOunces);
  if (Number.isFinite(historicalFullKegOunces) && historicalFullKegOunces > 0) return historicalFullKegOunces;
  const kegItem = kegWallItems.find((entry) => toNumber(entry.tapNumber) === toNumber(item.tapNumber));
  if (!kegItem) return item.displayUnit === "kegs" ? STANDARD_BEER_KEG_OZ : 0;
  if (normalizeTitle(kegItem.type) === "cocktail") {
    return getCocktailAwareKegFullOunces(
      item,
      kegItem,
      STANDARD_COCKTAIL_KEG_OZ,
    );
  }
  return getDefaultKegSizeOz(kegItem);
}

function roundWeeklyUsageValue(value, unit) {
  const places = unit === "oz" ? 10 : 100;
  return Math.round(toNumber(value) * places) / places;
}

function buildWeeklyUsageSaveLabel() {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return `${monday.getMonth() + 1}/${monday.getDate()}/${String(monday.getFullYear()).slice(-2)} - ${sunday.getMonth() + 1}/${sunday.getDate()}/${String(sunday.getFullYear()).slice(-2)}`;
}

function renderKegWallBlock(wallName, items, { attentionOnly = false, hideHeader = false, headerContent = "" } = {}) {
  const belowParCount = items.filter((item) => getKegNeed(item) > 0).length;
  const unavailableCount = items.filter((item) => getKegNeed(item) === null).length;
  return `
    <section class="keg-wall-card" data-keg-wall="${escapeHtml(wallName.toLowerCase())}">
      ${headerContent}
      ${hideHeader ? "" : `<div class="keg-wall-card__header">
        <div>
          <h2>${escapeHtml(wallName)}</h2>
        </div>
        <div class="keg-wall-card__meta">
          <strong>${items.length} ${attentionOnly ? "flagged" : "taps"}</strong>
          <span class="keg-wall-card__badge">${attentionOnly ? "Needs attention" : `${belowParCount} need stock${unavailableCount ? ` / ${unavailableCount} order estimates pending` : ""}`}</span>
        </div>
      </div>`}
      <div class="inventory-table-wrap">
        <table class="inventory-table keg-table">
          <thead>
            <tr>
              <th>Tap #</th>
              <th>Product</th>
              <th>Current level</th>
              <th>Full back up kegs</th>
              <th>Order / make</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map((item) => {
                const liveRow = getKegLiveRow(item);
                const itemKey = getKegItemKey(item);
                const replacement = tapReplacementOverrides[itemKey];
                const displayBrand = getKegDisplayBrand(item, liveRow);
                const onHand = getKegOnHandDisplay(item);
                const need = getKegNeed(item);
                const onDeck = getKegOnDeckItem(item);
                const isLiquorTap = isLiquorOunceTap(toNumber(item.tapNumber));
                const isLiquorOnDeck = normalizeTitle(onDeck?.kind) === "liquor";
                const rowTypeClass = getKegRowTypeClass(item);
                const mainRow = `
                  <tr class="${rowTypeClass}" data-keg-row-key="${escapeHtml(itemKey)}">
                    <td>${item.tapNumber}</td>
                    <td class="keg-product-cell">
                      ${replacement ? `<span class="table-note">Replacing ${escapeHtml(replacement.oldBrand)}</span>` : ""}
                      ${renderTapChangeControls(item, liveRow, displayBrand)}
                    </td>
                    <td class="keg-level-cell ${getKegLevelClass(liveRow?.fillLevelPercent)}">
                      <span class="keg-level-display">${formatKegCurrentLevel(item, liveRow)}</span>
                    </td>
                    <td>
                      <div class="keg-on-hand-stack">
                        ${isLiquorTap
                          ? '<span class="inventory-order-zero">-</span>'
                          : `<input class="inventory-input keg-input keg-on-hand-input" data-keg-field="onHand" data-keg-key="${escapeHtml(itemKey)}" name="keg-on-hand-${escapeHtml(itemKey)}" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" autocapitalize="off" spellcheck="false" data-1p-ignore="true" data-lpignore="true" data-form-type="other" value="${escapeHtml(getKegOnHandEditorValue(onHand))}" placeholder="0" aria-label="Full back up kegs for ${escapeHtml(displayBrand)}">`}
                        ${onDeck ? `
                          <label class="keg-on-deck-count">
                            <span>${isLiquorOnDeck ? "On Deck oz" : "On Deck"}</span>
                            <input class="inventory-input keg-on-deck-on-hand-input" data-keg-key="${escapeHtml(itemKey)}" data-on-hand-unit="${isLiquorOnDeck ? "oz" : "keg"}" name="keg-on-deck-on-hand-${escapeHtml(itemKey)}" type="text" inputmode="${isLiquorOnDeck ? "decimal" : "numeric"}"${isLiquorOnDeck ? "" : ' pattern="[0-9]*"'} autocomplete="off" autocapitalize="off" spellcheck="false" data-1p-ignore="true" data-lpignore="true" data-form-type="other" value="${escapeHtml(isLiquorOnDeck ? getKegOnHandOuncesEditorValue(onDeck.onHand) : getKegOnHandEditorValue(onDeck.onHand))}" placeholder="0" aria-label="On hand ${isLiquorOnDeck ? "ounces" : "kegs"} of ${escapeHtml(onDeck.name)} on deck for tap ${escapeHtml(item.tapNumber)}">
                          </label>
                        ` : ""}
                      </div>
                    </td>
                    <td class="keg-need-cell">${renderKegNeedCell(item, need)}</td>
                  </tr>`;
                return `${mainRow}${activeKegAdjustKey === itemKey ? renderKegLevelAdjustRow(item, liveRow, displayBrand) : ""}`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function getKegCanonicalResolution(item, liveRow = null) {
  const replacement = tapReplacementOverrides[getKegItemKey(item)];
  const livePrice = getLiveTapPriceForKegWallItem(item, liveRow);
  const savedAssignment = !liveRow && !(livePrice && liveTapPricingUpdatedAt)
    ? getLastKnownPmbTapAssignment(
        item?.tapNumber,
        [pmbCurrentTapSnapshot, sharedPmbTapSnapshot],
        weeklyUsageSharedBaseline?.activeItems,
      )
    : null;
  return resolveCanonicalTap({
    physicalTapId: getKegItemKey(item),
    wall: item?.wall,
    tapNumber: item?.tapNumber,
    managerOverride: replacement?.newBrand
      ? {
          productName: replacement.newBrand,
          internalProductId: replacement.comingSoonId || replacement.productId,
          category: replacement.newKind || item?.type,
          updatedAt: replacement.updatedAt,
          expiresAt: replacement.expiresAt,
        }
      : null,
    live: livePrice && liveTapPricingUpdatedAt
      ? {
          verified: true,
          productName: livePrice.name,
          internalProductId: livePrice.productId || livePrice.plu,
          category: item?.type,
          updatedAt: liveTapPricingUpdatedAt,
          price: livePrice.chargePerOz,
          priceVerified: Boolean(livePrice.chargePerOz || getLiveTapPortions(livePrice).length),
        }
      : null,
    snapshot: liveRow
      ? {
          verified: true,
          productName: liveRow.name || liveRow.tapProduct,
          internalProductId: liveRow.productId || liveRow.plu,
          category: item?.type,
          updatedAt: liveRow.updatedAt,
          level: liveRow.fillLevelPercent,
        }
      : null,
    configured: savedAssignment && { ...savedAssignment, category: item?.type },
  });
}

function getRetainedShotProduct(item, liveRow) {
  const name = liveRow?.name || liveRow?.tapProduct;
  if (!isPricingPlaceholder(name) || !isLiquorOunceTap(Number(item.tapNumber))
    || Number(liveRow.tapNumber) !== Number(item.tapNumber)) return null;
  const tap = { tapNumber: item.tapNumber, name, plu: liveRow.plu };
  const saved = getSavedTapOrderProduct(tap, weeklyUsageItems, weeklyUsageArchivedItems);
  const product = getPlaceholderLiquorProduct(tap, saved, null, weeklyUsageArchivedItems);
  return product && !isRetiredProduct(product) ? product : null;
}

function getKegDisplayBrand(item, liveRow = getKegLiveRow(item)) {
  const resolved = getKegCanonicalResolution(item, liveRow);
  // A retained shot is a refill label only. Keep PMB's live identity for device actions.
  if (resolved.source !== "manager_override" && isPricingPlaceholder(resolved.product?.name)
    && isLiquorOunceTap(Number(item.tapNumber))) {
    const retained = getRetainedShotProduct(item, liveRow);
    if (retained) return retained.name;
  }
  return getCanonicalTapDisplayName(resolved);
}

function renderTapChangeControls(item, liveRow, displayBrand = item.brand) {
  const itemKey = getKegItemKey(item);
  const onDeck = getKegOnDeckItem(item);
  const replacement = tapReplacementOverrides[itemKey];
  const selectedValue = replacement?.sourceValue || (replacement?.comingSoonId ? `coming-soon:${replacement.comingSoonId}` : "");
  const isEditing = activeKegAdjustKey === itemKey;
  const options = isEditing ? getTapReplacementProductOptions(item, replacement) : "";
  const hasOptions = /<option/.test(options);
  const selectDisabled = !hasOptions || kegConfigUpdateRunning;
  const changeDisabled = !selectedValue;
  const adjustDisabled = kegConfigUpdateRunning;
  const liveName = clean(liveRow?.name || liveRow?.tapProduct);
  const retained = !replacement && item.type === "Shots" && isPricingPlaceholder(liveName) && !isPricingPlaceholder(displayBrand);
  const currentLabel = replacement ? `${displayBrand} (current replacement)` : retained ? liveName : displayBrand;
  const historyMatches = clean(displayBrand).toLowerCase() === liveName.toLowerCase();
  const newBadge = replacement || !historyMatches ? null : getTapNewBadge({
    ...liveRow,
    tapNumber: item.tapNumber,
  });
  return `
    <div class="tap-product-current">
      <div class="tap-product-heading">
        <strong class="keg-product-edit-trigger" data-keg-key="${escapeHtml(itemKey)}" role="button" tabindex="0" aria-label="Change product for ${escapeHtml(displayBrand)}" aria-expanded="${isEditing}">${escapeHtml(displayBrand)}</strong>
        ${renderProductNewBadge(newBadge)}
      </div>
      ${replacement ? `<span class="table-note">Current replacement</span>` : ""}
      ${retained ? `<span class="table-note">Last assigned · PMB shows ${escapeHtml(liveName)}</span>` : ""}
    </div>
    ${onDeck ? `
      <span class="table-note table-note--accent keg-on-deck-summary">
        <span>On deck: ${escapeHtml(onDeck.name)}</span>
        <button class="keg-on-deck-remove" data-keg-key="${escapeHtml(itemKey)}" type="button" aria-label="Remove ${escapeHtml(onDeck.name)} from On Deck for tap ${escapeHtml(item.tapNumber)}">Remove</button>
      </span>
    ` : ""}
    ${isEditing ? `<div class="tap-change-controls">
      <button class="mini-button toggle-keg-adjust" data-keg-key="${escapeHtml(itemKey)}" type="button" aria-expanded="${isEditing}"${adjustDisabled ? " disabled" : ""}>Change product</button>
      ${isEditing ? `
        <select class="tap-change-select" data-keg-key="${escapeHtml(itemKey)}" aria-label="Replacement product for ${escapeHtml(displayBrand)}"${selectDisabled ? " disabled" : ""}>
          <option value="">${hasOptions ? `Current: ${escapeHtml(currentLabel)}` : "No beverages loaded"}</option>
          ${options}
        </select>
        <button class="mini-button change-tap-product" data-keg-key="${escapeHtml(itemKey)}" type="button"${changeDisabled || kegConfigUpdateRunning ? " disabled" : ""}>${kegConfigUpdateRunning ? "Updating..." : "Change"}</button>
      ` : ""}
    </div>` : ""}
  `;
}

function getMappedIngredientUnitCost(name) {
  const mappingEntry = [
    ...Object.entries(PROOF_MAPPINGS),
    ...Object.entries(OHLQ_MAPPINGS),
  ].find(([id, mapping]) => (
    [
      id.replace(/-/g, " "),
      mapping?.productName,
      ...(Array.isArray(mapping?.searchAliases) ? mapping.searchAliases : []),
    ]
      .filter(Boolean)
      .some((alias) => productPriceKeysMatch(name, alias))
  ));
  if (!mappingEntry) return 0;

  const [id, mapping] = mappingEntry;
  const override = priceOverrides[id];
  const bottleOz = toNumber(override?.bottleOz) || toNumber(mapping?.bottleOz);
  const bottlePrice = toNumber(override?.bottlePrice) || toNumber(mapping?.unitPrice);
  return bottleOz > 0 && bottlePrice > 0 ? bottlePrice / bottleOz : 0;
}

function getKegWallPricing(item, displayBrand = item?.brand) {
  const livePrice = getLiveTapPriceForKegWallItem(item);
  const portions = getLiveTapPortions(livePrice);
  const itemType = normalizeTitle(item?.type);
  const replacement = tapReplacementOverrides[getKegItemKey(item)];
  const comingSoonItem = replacement?.comingSoonId
    ? comingSoonItems.find((entry) => entry.id === replacement.comingSoonId)
    : null;
  const productKind = normalizeTitle(comingSoonItem?.kind === "recipe" ? "cocktail" : comingSoonItem?.kind || replacement?.newKind || item?.type);

  if (livePrice?.ingredient || itemType === "shots" || isLiquorOunceTap(toNumber(item?.tapNumber))) {
    const ingredient = livePrice?.ingredient || getIngredientForKegWallItem(displayBrand || item?.brand, livePrice);
    const costPerOz = (ingredient ? getCatalogUnitCost(ingredient) : 0)
      || getMappedIngredientUnitCost(displayBrand || item?.brand);
    return {
      livePrice,
      costPerOz,
      chargeAvailable: portions.length > 0 || Boolean(livePrice?.chargePerOz),
      chargeHtml: portions.length ? renderPortionList(portions) : livePrice?.chargePerOz ? money(livePrice.chargePerOz) : '<span class="inventory-order-zero">-</span>',
      marginHtml: portions.length && costPerOz
        ? renderPortionMarginList(portions, costPerOz)
        : livePrice?.chargePerOz && costPerOz
          ? `${formatNumber(((livePrice.chargePerOz - costPerOz) / livePrice.chargePerOz) * 100)}%`
          : '<span class="inventory-order-zero">-</span>',
    };
  }

  if (productKind === "cocktail") {
    const recipe = getRecipeFromCostContext(comingSoonItem, displayBrand || item?.brand, livePrice, item);
    if (!recipe) {
      return getUnmappedKegWallPricing(livePrice);
    }
    const chargePerOz = toNumber(chargeOverrides[recipe.id]) || livePrice?.chargePerOz || recipe.defaultChargePerOz || 0;
    const pricing = calculateRecipePricing(recipe, chargePerOz);
    return {
      livePrice,
      costPerOz: pricing.costPerOz,
      chargeAvailable: chargePerOz > 0,
      chargeHtml: chargePerOz ? money(chargePerOz) : '<span class="inventory-order-zero">-</span>',
      marginHtml: chargePerOz ? `${formatNumber(pricing.margin)}%` : '<span class="inventory-order-zero">-</span>',
    };
  }

  const kegItem = livePrice ? getKegPricingItemForLiveTapPrice(livePrice) : null;
  const pricingItem = livePrice
    ? kegItem
    : findKegPricingItem(displayBrand || item?.brand) || getKegEditorItemFromComingSoon(comingSoonItem);
  const costPerOz = pricingItem ? getKegCatalogUnitCost(pricingItem) : 0;
  const chargePerOz = livePrice?.chargePerOz || toNumber(replacement?.newChargePerOz || comingSoonItem?.chargePerOz || comingSoonItem?.pricePerOz);
  const margin = chargePerOz && costPerOz ? ((chargePerOz - costPerOz) / chargePerOz) * 100 : 0;

  return {
    livePrice,
    costPerOz,
    chargeAvailable: chargePerOz > 0,
    chargeHtml: chargePerOz ? money(chargePerOz) : '<span class="inventory-order-zero">-</span>',
    marginHtml: chargePerOz && costPerOz ? `${formatNumber(margin)}%` : '<span class="inventory-order-zero">-</span>',
  };
}

function getUnmappedKegWallPricing(livePrice) {
  const portions = getLiveTapPortions(livePrice);
  return {
    livePrice,
    costPerOz: 0,
    chargeAvailable: portions.length > 0 || Boolean(livePrice?.chargePerOz),
    chargeHtml: portions.length ? renderPortionList(portions) : livePrice?.chargePerOz ? money(livePrice.chargePerOz) : '<span class="inventory-order-zero">-</span>',
    marginHtml: '<span class="inventory-order-zero">-</span>',
  };
}

function getWeeklyUsageForKegItem(item, displayBrand = item?.brand) {
  const liveRow = getKegLiveRow(item);
  // Pricing can supply an older display name while the physical tap is Coming Soon.
  const currentName = liveRow?.name || liveRow?.tapProduct || displayBrand;
  if (item.type === "Shots" && isPricingPlaceholder(currentName)) return getRetainedShotProduct(item, liveRow);
  const tapMatch = getSavedTapOrderProduct({
    ...item, name: currentName, plu: liveRow?.plu ?? item?.plu,
  }, weeklyUsageItems, weeklyUsageArchivedItems);
  if (isPricingPlaceholder(currentName) && tapMatch?.name && !isPricingPlaceholder(tapMatch.name)) return tapMatch;
  const tapNumber = toNumber(item?.tapNumber);
  const liveName = liveRow?.name || liveRow?.tapProduct || "";
  const sameLiveProduct = getWeeklyUsageNameKeys(liveName, { stripWallNumber: true })
    .some((key) => getWeeklyUsageNameKeys(displayBrand, { stripWallNumber: true }).includes(key));
  return getCurrentTapUsage(tapMatch, {
    tapNumber,
    name: displayBrand || item?.brand,
    plu: sameLiveProduct ? liveRow?.plu : null,
    productHistory: sameLiveProduct ? liveRow?.productHistory : null,
  });
}

function getLiveTapPriceForKegWallItem(item, liveRow = item && getKegLiveRow(item)) {
  if (!item || isPricingPlaceholder(liveRow?.name || liveRow?.tapProduct)) return null;
  const tapNumber = toNumber(item.tapNumber);
  if (!(tapNumber > 0)) return null;
  const wall = normalizeTitle(item.wall);
  // Pricing omits Coming Soon. A similarly named product on another wall is a different tap.
  const matches = liveTapPriceItems.filter((price) => toNumber(price.tapPosition) === tapNumber
    && (!liveRow?.plu || !price.plu || toNumber(price.plu) === toNumber(liveRow.plu)));
  return matches.find((price) => normalizeTitle(price.wall) === wall)
    || matches.find((price) => !clean(price.wall)) || null;
}

function getRecipeForKegWallItem(name, livePrice = null, fallbackNames = []) {
  if (livePrice) {
    const recipe = getRecipeForLiveTapPrice(livePrice);
    if (recipe) return recipe;
  }
  const candidateNames = [name, ...fallbackNames, livePrice?.name]
    .map(clean)
    .filter(Boolean);
  for (const candidate of candidateNames) {
    const aliases = getTapPriceAliases(candidate);
    const match = getActiveRecipes().find((recipe) => {
      const recipeAliases = getTapPriceAliases(recipe.title);
      return aliases.some((alias) => recipeAliases.includes(alias));
    });
    if (match) return match;
  }
  return null;
}

function getIngredientForKegWallItem(name, livePrice = null) {
  if (livePrice) {
    const ingredient = getIngredientForLiveTapPrice(livePrice);
    if (ingredient) return ingredient;
  }
  const candidates = getTapPriceAliases(name)
    .map((alias) => normalizeIngredientAlias(alias))
    .filter(Boolean);
  const exactIngredient = ingredients.find((ingredient) => {
    const ingredientAliases = [
      normalizeTapPriceKey(ingredient.name),
      normalizeTapPriceKey(normalizeIngredientAlias(ingredient.name)),
    ].filter(Boolean);
    return candidates.some((candidate) => ingredientAliases.includes(normalizeTapPriceKey(candidate)));
  });
  if (exactIngredient) return exactIngredient;

  const productAliases = getProductPriceAliases(name);
  return ingredients.find((ingredient) => (
    getProductPriceAliases(ingredient.name).some((alias) => productAliases.includes(alias))
  )) || null;
}

function getTapReplacementProductOptions(item, replacement = null) {
  const selectedValue = replacement?.sourceValue || (replacement?.comingSoonId ? `coming-soon:${replacement.comingSoonId}` : "");
  const currentTapKey = getKegItemKey(item);
  const groups = [
    ["PMB beverages", getPmbReplacementOptions()],
    ["Wall list", getWallReplacementOptions(currentTapKey)],
    ["Coming Soon", getComingSoonReplacementOptions()],
  ].filter(([, options]) => options.length);

  return groups
    .map(([label, options]) => `
      <optgroup label="${escapeHtml(label)}">
        ${options.map((option) => `<option value="${escapeHtml(option.value)}"${option.value === selectedValue ? " selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}
      </optgroup>
    `)
    .join("");
}

function getPmbReplacementOptions() {
  const byValue = new Map();
  liveTapPriceItems.forEach((item) => {
    const plu = toNumber(item.plu);
    const name = clean(item.name);
    if (!name) return;
    const value = `pmb:${plu || slugify(name)}`;
    if (!byValue.has(value)) {
      byValue.set(value, {
        value,
        label: `${name}${plu ? ` - PLU ${plu}` : ""}`,
        name,
        plu,
        chargePerOz: toNumber(item.chargePerOz),
      });
    }
  });

  kegLiveLevels.forEach((item) => {
    const plu = toNumber(item.plu);
    const name = clean(item.name);
    if (!name) return;
    const value = `pmb:${plu || slugify(name)}`;
    if (!byValue.has(value)) {
      byValue.set(value, {
        value,
        label: `${name}${plu ? ` - PLU ${plu}` : ""}`,
        name,
        plu,
        chargePerOz: 0,
      });
    }
  });

  return [...byValue.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function getWallReplacementName(item) {
  const row = getKegLiveRow(item);
  const name = clean(row?.name || row?.tapProduct);
  return isPricingPlaceholder(name) ? "" : name;
}

function getWallReplacementOptions(excludeTapKey = "") {
  const byValue = new Map();
  kegWallItems.forEach((item) => {
    if (excludeTapKey && getKegItemKey(item) === excludeTapKey) return;
    const name = getWallReplacementName(item);
    if (!name) return;
    const value = `wall:${getKegItemKey(item)}`;
    if (!byValue.has(value)) {
      byValue.set(value, {
        value,
        label: `${name} - ${item.wall} ${item.tapNumber}`,
        name,
        tapKey: getKegItemKey(item),
      });
    }
  });
  return [...byValue.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function getComingSoonReplacementOptions() {
  return comingSoonItems
    .filter((item) => !item.replacedAt)
    .map((item) => ({
      value: `coming-soon:${item.id}`,
      label: item.name,
      name: item.name,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function getReplacementOptionDetails(value) {
  const [source, ...rest] = String(value || "").split(":");
  const id = rest.join(":");
  if (source === "coming-soon") {
    const item = comingSoonItems.find((entry) => entry.id === id);
    if (!item) return null;
    return {
      source,
      id,
      item,
      name: item.name,
      kind: item.kind,
      plu: toNumber(item.plu),
      chargePerOz: toNumber(item.chargePerOz || item.pricePerOz),
    };
  }
  if (source === "pmb") {
    const plu = toNumber(id);
    const item = liveTapPriceItems.find((entry) => toNumber(entry.plu) === plu)
      || [...kegLiveLevels.values()].find((entry) => toNumber(entry.plu) === plu)
      || liveTapPriceItems.find((entry) => slugify(entry.name) === id)
      || [...kegLiveLevels.values()].find((entry) => slugify(entry.name) === id);
    if (!item) return null;
    return {
      source,
      id,
      item,
      name: item.name,
      kind: item.type || "PMB beverage",
      plu: toNumber(item.plu),
      chargePerOz: toNumber(item.chargePerOz),
    };
  }
  if (source === "wall") {
    const item = kegWallItems.find((entry) => getKegItemKey(entry) === id);
    const name = item && getWallReplacementName(item);
    if (!name) return null;
    return {
      source,
      id,
      item,
      name,
      kind: item.type,
      plu: 0,
      chargePerOz: 0,
    };
  }
  return null;
}

function getKegCostContext(item, displayBrand = item?.brand) {
  const replacement = tapReplacementOverrides[getKegItemKey(item)];
  const comingSoonItem = replacement?.comingSoonId
    ? comingSoonItems.find((entry) => entry.id === replacement.comingSoonId)
    : null;
  const livePrice = getLiveTapPriceForKegWallItem(item);
  const itemType = normalizeTitle(item?.type);
  const replacementKind = normalizeTitle(comingSoonItem?.kind === "recipe" ? "cocktail" : comingSoonItem?.kind || replacement?.newKind || "");

  if (livePrice?.ingredient || itemType === "shots" || isLiquorOunceTap(toNumber(item?.tapNumber))) {
    const ingredient = livePrice?.ingredient || getIngredientForKegWallItem(displayBrand || item?.brand, livePrice);
    return {
      kind: "liquor",
      title: ingredient?.name || clean(livePrice?.name) || displayBrand || item?.brand || "Liquor tap",
      livePrice,
      ingredient,
    };
  }

  if (itemType === "cocktail" || replacementKind === "cocktail") {
    const recipe = getRecipeFromCostContext(comingSoonItem, displayBrand, livePrice, item);
    return {
      kind: "cocktail",
      title: recipe?.title || displayBrand || item?.brand || "Cocktail",
      livePrice,
      recipe,
    };
  }

  const kegItem = livePrice ? getKegPricingItemForLiveTapPrice(livePrice) : null;
  return {
    kind: "beer",
    title: clean(livePrice?.name) || displayBrand || item?.brand || "Beer keg",
    livePrice,
    kegItem: livePrice
      ? kegItem
      : findKegPricingItem(displayBrand || item?.brand) || getKegEditorItemFromComingSoon(comingSoonItem),
  };
}

function getRecipeFromCostContext(comingSoonItem, displayBrand, livePrice, item = null) {
  if (livePrice) {
    return getRecipeForLiveTapPrice(livePrice);
  }
  if (comingSoonItem?.recipeId) {
    const recipe = recipes.find((item) => item.id === comingSoonItem.recipeId);
    if (recipe) return recipe;
  }
  return getRecipeForKegWallItem(displayBrand, livePrice, [
    item?.brand,
    item?.templateBrand,
  ]);
}

function getKegEditorItemFromComingSoon(item) {
  if (!item || item.kind !== "beer") return null;
  const name = getKegDisplayName(item.name);
  if (!name) return null;
  const id = getKegPricingKey(name);
  return {
    id,
    name,
    tapNumber: 0,
    wall: "Coming Soon",
    type: "Beer",
    priceType: "keg",
    kegOz: toNumber(item.kegOz) || STANDARD_BEER_KEG_OZ,
    vendor: "Manual",
    sourceNames: [name],
    sourceTaps: ["Coming Soon"],
    sourceTypes: ["Beer"],
    vendorProduct: null,
  };
}

function renderKegProductCostEditor(item, displayBrand = item?.brand) {
  const context = getKegCostContext(item, displayBrand);
  const pricing = getKegWallPricing(item, displayBrand);
  const status = [
    pricing.costPerOz ? `${money(pricing.costPerOz)} cost/oz` : "No cost/oz yet",
    clean(pricing.marginHtml.replace(/<[^>]*>/g, " ")) || "No margin yet",
  ].join(" | ");

  if (context.kind === "cocktail") {
    return `
      <div class="keg-cost-editor__header">
        <h3>${escapeHtml(context.title)}</h3>
        <span>${escapeHtml(status)}</span>
      </div>
      ${context.recipe ? renderCocktailCostEditor(context.recipe) : renderKegCostEmptyState("No matching cocktail recipe was found for this tap yet.")}
    `;
  }

  if (context.kind === "liquor") {
    return `
      <div class="keg-cost-editor__header">
        <h3>${escapeHtml(context.title)}</h3>
        <span>${escapeHtml(status)}</span>
      </div>
      ${context.ingredient ? renderIngredientCostEditor([context.ingredient]) : renderKegCostEmptyState("No mapped bottle cost was found for this liquor tap yet.")}
    `;
  }

  return `
    <div class="keg-cost-editor__header">
      <h3>${escapeHtml(context.title)}</h3>
      <span>${escapeHtml(status)}</span>
    </div>
    ${context.kegItem ? renderBeerKegCostEditor(context.kegItem) : renderKegCostEmptyState("No keg pricing record was found for this product yet.")}
  `;
}

function renderCocktailCostEditor(recipe) {
  const costIngredients = getRecipeCostEditorIngredients(recipe);
  const totals = getRecipeTotals(recipe);
  const pricing = getRecipePricing(recipe);
  return `
    <div class="keg-cost-metrics">
      <span><b>${money(totals.cost)}</b> batch cost</span>
      <span><b>${money(totals.costPerOz)}</b> cost / oz</span>
      <span><b>${formatNumber(totals.abvPercent)}%</b> ABV</span>
      <span><b>${formatNumber(pricing.margin)}%</b> margin</span>
    </div>
    ${renderIngredientCostEditor(costIngredients)}
  `;
}

function getRecipeCostEditorIngredients(recipe) {
  const byId = new Map();
  recipe.ingredients.forEach((ingredient) => {
    const id = getResolvedIngredientId(ingredient);
    if (!id || id === "water") return;
    const catalogIngredient = ingredients.find((item) => item.id === id);
    const existing = byId.get(id);
    const nextIngredient = catalogIngredient || {
      id,
      name: normalizeIngredientAlias(ingredient.name) || ingredient.name,
      vendorProduct: getVendorMapping(id),
      totalCost: toNumber(ingredient.cost),
      totalOz: toNumber(ingredient.oz),
      recipes: [recipe.title],
    };

    if (existing) {
      existing.recipeOz += toNumber(ingredient.oz);
      return;
    }

    byId.set(id, {
      ...nextIngredient,
      recipeOz: toNumber(ingredient.oz),
    });
  });

  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function renderIngredientCostEditor(costIngredients) {
  if (!costIngredients.length) {
    return renderKegCostEmptyState("No editable product costs are attached to this drink.");
  }

  return `
    <div class="keg-cost-table-wrap">
      <table class="keg-cost-table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Current $/oz</th>
            <th>Package size</th>
            <th>Package price</th>
            <th>Last updated</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${costIngredients.map(renderIngredientCostEditorRow).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderIngredientCostEditorRow(ingredient) {
  const override = priceOverrides[ingredient.id] || {};
  const currentUnitCost = getCatalogUnitCost(ingredient);
  const mappedBottleOz = ingredient.vendorProduct?.bottleOz ? formatNumber(ingredient.vendorProduct.bottleOz) : "";
  const preparedPurchase = getPreparedIngredientPurchase(ingredient.id);
  const previousPriceNote = getPreviousPriceNote(override);
  return `
    <tr>
      <td>
        <strong>${escapeHtml(ingredient.name)}</strong>
        ${ingredient.recipeOz ? `<span class="table-note">${formatNumber(ingredient.recipeOz)} oz in recipe</span>` : ""}
      </td>
      <td>${currentUnitCost ? money(currentUnitCost) : '<span class="inventory-order-zero">-</span>'}</td>
      <td>${preparedPurchase
        ? `<span class="table-note">${escapeHtml(getPreparedIngredientYieldNote(ingredient.id))}</span><input class="keg-cost-bottle-oz" data-ingredient-id="${escapeHtml(ingredient.id)}" type="hidden" value="${escapeHtml(preparedPurchase.purchaseUnitStorageValue)}">`
        : `<input class="inventory-input keg-cost-bottle-oz" data-ingredient-id="${escapeHtml(ingredient.id)}" type="text" inputmode="decimal" value="${escapeHtml(override.bottleOz ?? "")}" placeholder="${escapeHtml(mappedBottleOz)}" aria-label="Package size in ounces for ${escapeHtml(ingredient.name)}">`}</td>
      <td><input class="inventory-input keg-cost-bottle-price" data-ingredient-id="${escapeHtml(ingredient.id)}" type="text" inputmode="decimal" value="${escapeHtml(override.bottlePrice ?? "")}" aria-label="${escapeHtml(preparedPurchase?.priceInputLabel || `Package price for ${ingredient.name}`)}"></td>
      <td class="muted">${formatUpdatedAt(override.updatedAt)}${previousPriceNote ? `<span class="table-note">${escapeHtml(previousPriceNote)}</span>` : ""}</td>
      <td><button class="mini-button save-keg-ingredient-cost" data-ingredient-id="${escapeHtml(ingredient.id)}" type="button">Save</button></td>
    </tr>
  `;
}

function renderBeerKegCostEditor(kegItem) {
  const override = kegPriceOverrides[kegItem.id] || {};
  const currentUnitCost = getKegCatalogUnitCost(kegItem);
  const previousPriceNote = getPreviousPriceNote(override);
  const staleSmallKegOverride = isStaleSmallBeerKegOverride(kegItem, override);
  const kegOzValue = getKegOverrideDisplayOz(kegItem, override);
  const kegPriceValue = staleSmallKegOverride ? "" : override.kegPrice ?? "";
  const kegOzPlaceholder = formatNumber(kegItem.kegOz || getKegPricingOz(kegItem));
  return `
    <div class="keg-cost-table-wrap">
      <table class="keg-cost-table keg-cost-table--beer">
        <thead>
          <tr>
            <th>Keg</th>
            <th>Current $/oz</th>
            <th>Keg oz</th>
            <th>Keg price</th>
            <th>Last updated</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong>${escapeHtml(kegItem.name)}</strong>
              <span class="table-note table-note--accent">${escapeHtml(kegItem.tapSummary || kegItem.sourceTaps?.join(", ") || "Keg pricing")}</span>
            </td>
            <td>${currentUnitCost ? money(currentUnitCost) : '<span class="inventory-order-zero">-</span>'}</td>
            <td><input class="inventory-input keg-cost-keg-oz" data-keg-price-id="${escapeHtml(kegItem.id)}" type="text" inputmode="decimal" value="${escapeHtml(kegOzValue)}" placeholder="${escapeHtml(kegOzPlaceholder)}" aria-label="Keg ounces for ${escapeHtml(kegItem.name)}"></td>
            <td><input class="inventory-input keg-cost-keg-price" data-keg-price-id="${escapeHtml(kegItem.id)}" type="text" inputmode="decimal" value="${escapeHtml(kegPriceValue)}" aria-label="Keg price for ${escapeHtml(kegItem.name)}"></td>
            <td class="muted">${staleSmallKegOverride ? '<span class="table-note">Ignored old small-keg price</span>' : formatUpdatedAt(override.updatedAt)}${previousPriceNote && !staleSmallKegOverride ? `<span class="table-note">${escapeHtml(previousPriceNote)}</span>` : ""}</td>
            <td><button class="mini-button save-keg-product-cost" data-keg-price-id="${escapeHtml(kegItem.id)}" type="button">Save</button></td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function renderKegCostEmptyState(message) {
  return `<div class="empty-state keg-cost-empty">${escapeHtml(message)}</div>`;
}

function renderKegOnDeckControl(item) {
  const itemKey = getKegItemKey(item);
  const onDeck = getKegOnDeckItem(item);
  const options = getKegOnDeckOptions(item);
  const selectedId = onDeck?.comingSoonId || "";
  return `
    <label class="keg-on-deck-control">
      <span>On Deck product</span>
      <select class="keg-on-deck-select" data-keg-key="${escapeHtml(itemKey)}"${options.length ? "" : " disabled"}>
        <option value="">No On Deck product</option>
        ${options.map((entry) => `
          <option value="${escapeHtml(entry.id)}"${entry.id === selectedId ? " selected" : ""}>
            ${escapeHtml(entry.name)} (${escapeHtml(getComingSoonKindLabel(entry.kind, { compact: true }))})
          </option>
        `).join("")}
      </select>
    </label>
  `;
}

function renderKegLevelAdjustRow(item) {
  return `
    <tr class="keg-adjust-row">
      <td colspan="5">
        <div class="keg-adjust-panel keg-edit-panel">
          <section class="keg-edit-section keg-edit-section--on-deck">
            ${renderKegOnDeckControl(item)}
          </section>
        </div>
      </td>
    </tr>
  `;
}

function syncKegAdjustPercentInput(key) {
  const item = getKegWallItemByKey(key);
  const liveRow = item ? getKegLiveRow(item) : null;
  if (!item || !liveRow) return;

  const ozInput = document.querySelector(`.keg-adjust-oz[data-keg-key="${cssEscape(key)}"]`);
  const percentInput = document.querySelector(`.keg-adjust-percent[data-keg-key="${cssEscape(key)}"]`);
  if (!ozInput || !percentInput) return;

  const deltaOunces = toNumber(ozInput.value);
  if (!deltaOunces && clean(ozInput.value) !== "0") {
    percentInput.value = liveRow.fillLevelPercent == null ? "" : formatNumber(liveRow.fillLevelPercent);
    return;
  }

  const currentOunces = getKegCurrentLevelOz(liveRow, item);
  const fullOunces = getKegFullOunces(liveRow, item);
  if (!Number.isFinite(currentOunces) || !fullOunces) return;

  const targetOunces = Math.min(fullOunces, Math.max(0, currentOunces + deltaOunces));
  const targetPercent = (targetOunces / fullOunces) * 100;
  percentInput.value = formatNumber(Math.round(targetPercent * 10) / 10);
}

async function pushKegLevelAdjustment(key) {
  const item = getKegWallItemByKey(key);
  const liveRow = item ? getKegLiveRow(item) : null;
  if (!item || !liveRow?.plu || !liveRow?.deviceId || !liveRow?.lineNum) {
    kegSyncMessage = "That tap does not have a verified PMB PLU, device, and line yet. Refresh keg levels first.";
    renderKegLevels();
    return;
  }

  const ozInput = document.querySelector(`.keg-adjust-oz[data-keg-key="${cssEscape(key)}"]`);
  const percentInput = document.querySelector(`.keg-adjust-percent[data-keg-key="${cssEscape(key)}"]`);
  const deltaOunces = clean(ozInput?.value || "");
  const targetPercent = clean(percentInput?.value || "");
  if (!deltaOunces && !targetPercent) {
    kegSyncMessage = "Enter ounces to add/remove or a target percent before pushing.";
    renderKegLevels();
    return;
  }

  const liveName = clean(liveRow.name || liveRow.tapProduct) || `PLU ${liveRow.plu}`;
  if (!confirmDashboardAction(
    `Push a live keg-level change for ${item.wall} ${item.tapNumber} (${liveName})?`,
    [
      `PMB target: PLU ${liveRow.plu}, device ${liveRow.deviceId}, line ${liveRow.lineNum}`,
      liveRow.fillLevelPercent == null
        ? "Current level: Not reported"
        : `Current level: ${formatNumber(liveRow.fillLevelPercent)}%`,
      deltaOunces ? `Ounce adjustment: ${deltaOunces}` : "",
      targetPercent ? `Target level: ${targetPercent}%` : "",
    ],
    "The server will re-check this exact PMB tap mapping before changing the physical wall.",
  )) return;

  kegConfigUpdateRunning = true;
  kegSyncMessage = `Pushing ${liveName} level change to PMB device ${liveRow.deviceId}, line ${liveRow.lineNum}...`;
  renderKegLevels();

  try {
    const response = await fetch("/api/keg-level-adjust", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        plu: toNumber(liveRow.plu),
        deviceId: toNumber(liveRow.deviceId),
        lineNum: toNumber(liveRow.lineNum),
        deltaOunces,
        targetPercent,
        sendConfigUpdate: false,
      }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) {
      const meaningfulAttempt = Array.isArray(result?.attempts)
        ? result.attempts.find((attempt) => toNumber(attempt.status) > 0) || result.attempts[result.attempts.length - 1]
        : null;
      const detail = meaningfulAttempt
        ? ` PMB response: ${meaningfulAttempt.status}. No config update was sent.`
        : "";
      throw new Error(`${result?.error || "PMB keg level update failed."}${detail}`);
    }

    kegSyncMessage = result.message || `${liveName} level update sent.`;
    await runKegLevelSync();
  } catch (error) {
    kegSyncMessage = getPmbConnectionErrorMessage(
      error,
      "Could not push keg level adjustment.",
      { writeAttempted: true },
    );
  } finally {
    kegConfigUpdateRunning = false;
    renderKegLevels();
  }
}

function clearAllKegOnHand({ skipConfirmation = false } = {}) {
  const activeNonZeroCount = kegWallItems.filter((item) => (
    toNumber(kegOnHandOverrides[getKegItemKey(item)]) > 0
  )).length;
  const assignedOnDeck = Object.entries(kegOnDeckOverrides).filter(([, item]) => item && typeof item === "object");
  const onDeckNonZeroCount = assignedOnDeck.filter(([, item]) => toNumber(item.onHand) > 0).length;
  const nonZeroCount = activeNonZeroCount + onDeckNonZeroCount;
  if (!skipConfirmation && !confirmDashboardAction(
    "Clear every Keg Levels on-hand count?",
    [
      `All ${kegWallItems.length} current and ${assignedOnDeck.length} On Deck counts will be set to zero.`,
      `${nonZeroCount} non-zero count${nonZeroCount === 1 ? "" : "s"} will be cleared.`,
    ],
    "This updates the shared counts used by the par agent.",
  )) return;

  kegOnHandOverrides = createClearedKegOnHandOverrides(kegWallItems, getKegItemKey);
  assignedOnDeck.forEach(([key, item]) => {
    kegOnDeckOverrides[key] = { ...item, onHand: "0", updatedAt: new Date().toISOString() };
  });
  saveKegOnHandOverrides();
  saveKegOnDeckOverrides();
  kegSyncMessage = "Cleared all current and On Deck counts to zero.";
  scheduleParAgentStateSync({ immediate: true });
  renderKegLevels();
  return true;
}

function bindKegLevelEvents() {
  document.querySelector("#view-missing-recipes")?.addEventListener("click", () => {
    switchRecipeView("current");
    switchTab("recipes");
    recipeCoverageAlert?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  document.querySelector("#refresh-keg-levels")?.addEventListener("click", () => {
    runKegLevelSync();
  });
  document.querySelector("#send-keg-config-update")?.addEventListener("click", () => {
    runKegConfigUpdate();
  });
  document.querySelector("#run-keg-vendor-sync")?.addEventListener("click", () => {
    vendorSyncScope = "all";
    runVendorSync();
  });
  document.querySelector("#run-par-agent")?.addEventListener("click", () => {
    runKegParAgent();
  });
  document.querySelector("#recover-keg-counts")?.addEventListener("click", recoverConflictingKegCounts);
  document.querySelector("#initialize-shared-keg-levels")?.addEventListener("click", () => {
    initializeSharedKegLevelsFromServiceComputer();
  });
  document.querySelectorAll(".keg-product-edit-trigger").forEach((trigger) => {
    const openControls = (event) => {
      event.preventDefault();
      if (kegConfigUpdateRunning) return;
      const key = trigger.dataset.kegKey;
      activeKegAdjustKey = key;
      renderKegLevels();
      [...document.querySelectorAll(".toggle-keg-adjust")]
        .find((button) => button.dataset.kegKey === key)?.focus();
    };
    trigger.addEventListener("dblclick", openControls);
    trigger.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") openControls(event);
    });
  });

  document.querySelectorAll(".toggle-keg-adjust").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.kegKey;
      activeKegAdjustKey = activeKegAdjustKey === key ? "" : key;
      renderKegLevels();
    });
  });

  document.querySelectorAll('.keg-input[data-keg-field="onHand"]').forEach((input) => {
    input.dataset.lastValidValue = normalizeKegOnHandDraft(input.value);

    input.addEventListener("focus", () => input.select());
    input.addEventListener("click", () => input.select());

    input.addEventListener("keydown", (event) => {
      if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const inputs = [...document.querySelectorAll('.keg-input[data-keg-field="onHand"]')];
      const currentIndex = inputs.indexOf(input);
      const nextIndex = getAdjacentKegOnHandIndex(
        currentIndex,
        inputs.length,
        event.key === "ArrowUp" ? "up" : "down",
      );
      const nextInput = inputs[nextIndex];
      if (!nextInput || nextInput === input) return;
      nextInput.focus();
      nextInput.select();
      nextInput.scrollIntoView({ block: "nearest" });
    });

    input.addEventListener("input", (event) => {
      const target = event.currentTarget;
      const key = target.dataset.kegKey;
      if (!key) return;

      const nextValue = normalizeKegOnHandDraft(target.value, target.dataset.lastValidValue || "");
      if (target.value !== nextValue) target.value = nextValue;
      target.dataset.lastValidValue = nextValue;
      kegOnHandOverrides[key] = nextValue || "0";
      saveKegOnHandOverrides();
      updateKegNeedCell(key, target);
    });

    input.addEventListener("change", () => {
      scheduleParAgentStateSync();
    });
  });

  document.querySelectorAll(".keg-on-deck-on-hand-input").forEach((input) => {
    const normalizeValue = input.dataset.onHandUnit === "oz"
      ? normalizeKegOnHandOuncesDraft
      : normalizeKegOnHandDraft;
    input.dataset.lastValidValue = normalizeValue(input.value);
    input.addEventListener("focus", () => input.select());
    input.addEventListener("click", () => input.select());
    input.addEventListener("input", (event) => {
      const target = event.currentTarget;
      const key = target.dataset.kegKey;
      const saved = kegOnDeckOverrides[key];
      if (!key || !saved || typeof saved !== "object") return;
      const nextValue = normalizeValue(target.value, target.dataset.lastValidValue || "");
      if (target.value !== nextValue) target.value = nextValue;
      target.dataset.lastValidValue = nextValue;
      kegOnDeckOverrides[key] = {
        ...saved,
        onHand: nextValue || "0",
        updatedAt: new Date().toISOString(),
      };
      saveKegOnDeckOverrides();
    });
    input.addEventListener("change", () => {
      scheduleParAgentStateSync();
      renderKegLevels();
    });
  });

  document.querySelectorAll('.keg-input:not([data-keg-field="onHand"])').forEach((input) => {
    input.addEventListener("input", (event) => {
      const target = event.currentTarget;
      const key = target.dataset.kegKey;
      const field = target.dataset.kegField;
      if (!key || !field) return;

      const nextValue = target.value;

      if (field === "par") {
        if (nextValue) {
          kegParOverrides[key] = nextValue;
        } else {
          delete kegParOverrides[key];
        }
        saveKegParOverrides();
        scheduleParAgentStateSync();
      }

      renderKegLevels();
    });
  });

  document.querySelectorAll(".keg-on-deck-select").forEach((select) => {
    select.addEventListener("change", () => {
      const key = select.dataset.kegKey;
      if (!key) return;
      setKegOnDeckItem(key, select.value);
      saveKegOnDeckOverrides();
      scheduleParAgentStateSync();
      renderKegLevels();
    });
  });

  document.querySelectorAll(".keg-on-deck-remove").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.kegKey;
      const onDeck = getKegOnDeckItem(key);
      if (!key || !onDeck) return;
      setKegOnDeckItem(key, "");
      saveKegOnDeckOverrides();
      scheduleParAgentStateSync({ immediate: true });
      kegSyncMessage = `${onDeck.name} was removed from On Deck.`;
      renderKegLevels();
    });
  });

  document.querySelectorAll(".tap-change-select").forEach((select) => {
    select.addEventListener("change", () => {
      const controls = select.closest(".tap-change-controls");
      const button = controls?.querySelector(".change-tap-product");
      if (button) {
        button.disabled = !select.value || kegConfigUpdateRunning;
      }
    });
  });

  document.querySelectorAll(".change-tap-product").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.kegKey;
      const select = document.querySelector(`.tap-change-select[data-keg-key="${cssEscape(key)}"]`);
      const replacementValue = select?.value;
      if (!key || !replacementValue) {
        kegSyncMessage = "Choose a beverage for that tap.";
        renderKegLevels();
        return;
      }
      replaceTapWithProduct(replacementValue, key);
    });
  });

  document.querySelectorAll(".keg-adjust-oz").forEach((input) => {
    input.addEventListener("focus", () => input.select());
    input.addEventListener("input", () => {
      syncKegAdjustPercentInput(input.dataset.kegKey);
    });
  });

  document.querySelectorAll(".keg-adjust-percent").forEach((input) => {
    input.addEventListener("focus", () => input.select());
  });

  document.querySelectorAll(".push-keg-level-adjust").forEach((button) => {
    button.addEventListener("click", () => {
      pushKegLevelAdjustment(button.dataset.kegKey);
    });
  });

  document.querySelectorAll(".keg-cost-table input").forEach((input) => {
    input.addEventListener("focus", () => input.select());
  });

  document.querySelectorAll(".save-keg-ingredient-cost").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.ingredientId;
      if (!id) return;
      const bottleOzInput = document.querySelector(`.keg-cost-bottle-oz[data-ingredient-id="${cssEscape(id)}"]`);
      const bottlePriceInput = document.querySelector(`.keg-cost-bottle-price[data-ingredient-id="${cssEscape(id)}"]`);
      saveIngredientOverride(id, bottleOzInput?.value || "", bottlePriceInput?.value || "");
    });
  });

  document.querySelectorAll(".save-keg-product-cost").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.kegPriceId;
      if (!id) return;
      const kegOzInput = document.querySelector(`.keg-cost-keg-oz[data-keg-price-id="${cssEscape(id)}"]`);
      const kegPriceInput = document.querySelector(`.keg-cost-keg-price[data-keg-price-id="${cssEscape(id)}"]`);
      saveKegPriceOverride(id, kegOzInput?.value || "", kegPriceInput?.value || "", getKegPricingItem(id));
    });
  });

  document.querySelectorAll(".coming-soon-item").forEach((card) => {
    const id = card.dataset.comingSoonId;
    card.querySelector(".activate-coming-soon-pmb")?.addEventListener("click", () => {
      const item = comingSoonItems.find(entry => entry.id === id);
      sendComingSoonItemToPmb(id, { activate: !item?.pmbActiveAt });
    });
  });
}

function updateKegNeedCell(key, input = null) {
  const item = getKegWallItemByKey(key);
  if (!item) return;

  const row = input?.closest(`[data-keg-row-key="${cssEscape(key)}"]`)
    || document.querySelector(`[data-keg-row-key="${cssEscape(key)}"]`);
  const cell = row?.querySelector(".keg-need-cell");
  if (!cell) return;

  cell.innerHTML = renderKegNeedCell(item, getKegNeed(item));
}

async function updateComingSoonMargin(id, marginValue) {
  const item = comingSoonItems.find((entry) => entry.id === id);
  if (!item || item.kind !== "beer") return;

  const targetMargin = getBeerTargetMargin(marginValue);
  const pricePerOz = getGeneratedBeerChargePerOz(item.kegCost, targetMargin);
  const abvPercent = toNumber(item.abvPercent);
  if (!item.plu || !pricePerOz || abvPercent <= 0 || abvPercent > 100) {
    kegSyncMessage = "That beer is missing a PMB product id, keg cost, or verified ABV, so pricing was not updated.";
    renderKegLevels();
    return;
  }

  if (!confirmDashboardAction(
    `Update ${item.name} pricing in Pour My Beer?`,
    [
      `PMB PLU: ${item.plu}`,
      `New charge: ${money(pricePerOz)} / oz`,
      `Target margin: ${formatNumber(targetMargin)}%`,
      `ABV: ${formatNumber(abvPercent)}%`,
    ],
    "This updates the existing PMB product immediately.",
  )) return;

  kegSyncMessage = `Updating ${item.name} to ${money(pricePerOz)}/oz in Pour My Beer...`;
  renderKegLevels();

  try {
    const response = await fetch("/api/pmb-products", {
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        productKind: "beer",
        plu: item.plu,
        name: item.name,
        pricePerOz,
        servingOz: "16",
        brewery: inferBeerBrewery(item.name),
        style: inferBeerStyle(item.name),
        abvPercent,
        ibu: "0",
        kegOz: item.kegOz || STANDARD_BEER_KEG_OZ,
        kegCost: item.kegCost,
        targetMargin,
        notes: item.description,
        imageUrl: "",
      }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "PMB price update failed.");

    comingSoonItems = comingSoonItems.map((entry) => (entry.id === id ? { ...entry, targetMargin, pricePerOz, updatedAt: new Date().toISOString() } : entry));
    saveComingSoonItems();
    saveCustomBeerMargin(id, targetMargin, pricePerOz);
    kegSyncMessage = `${item.name} pricing updated to ${money(pricePerOz)}/oz at ${formatNumber(targetMargin)}% margin.`;
  } catch (error) {
    kegSyncMessage = getPmbConnectionErrorMessage(
      error,
      "Could not update PMB pricing.",
      { writeAttempted: true },
    );
  }

  renderKegLevels();
  runTapPricingSync();
}

async function sendComingSoonItemToPmb(id, { activate = false } = {}) {
  const item = comingSoonItems.find((entry) => entry.id === id);
  if (!item) return null;

  let payload;
  try {
    payload = {
      ...buildPmbPayloadFromComingSoonItem(item),
      ...(activate ? { isActive: true, isInUse: true, sendConfigUpdate: true } : {}),
    };
  } catch (error) {
    kegSyncMessage = clean(error?.message) || `${item.name} needs more information before it can be sent to PMB.`;
    if (item.kind === "liquor" && !(Array.isArray(item.portions) && item.portions.length)) {
      openComingSoonLiquorSetup(item);
    } else {
      renderKegLevels();
    }
    return null;
  }
  if (!payload.pricePerOz) {
    kegSyncMessage = `${item.name} needs a tap wall price before PMB product creation.`;
    renderKegLevels();
    return null;
  }

  if (!confirmDashboardAction(
    activate ? `${item.plu ? "Update" : "Create"} and activate ${item.name} in Pour My Beer?` : `${item.plu ? "Update" : "Create"} ${item.name} in Pour My Beer?`,
    [
      item.plu ? `Existing PMB PLU: ${item.plu}` : "A new PMB product will be created.",
      ...(payload.portions?.length
        ? payload.portions.map(portion => `${portion.name}: ${money(portion.price)} / ${formatNumber(portion.quantityOz)} oz`)
        : [`Charge: ${money(payload.pricePerOz)} / oz`, `Serving size: ${formatNumber(payload.servingOz)} oz`]),
      payload.abvPercent ? `ABV: ${formatNumber(payload.abvPercent)}%` : "",
      activate ? "The PMB configuration update will be sent." : "",
    ],
    "Review the product and price before continuing.",
  )) return null;

  kegSyncMessage = activate ? `Making ${item.name} active in Pour My Beer...` : `${item.plu ? "Updating" : "Creating"} ${item.name} in Pour My Beer...`;
  renderKegLevels();

  try {
    const response = await fetch("/api/pmb-products", {
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) {
      if (payload.portions?.length && result.staged === true
          && toNumber(result.product?.plu) > 0 && clean(result.product?.name) === clean(item.name)) {
        const stagedItem = {
          ...item,
          plu: toNumber(result.product.plu),
          pmbProductName: result.product.name,
          pmbUpdatedAt: new Date().toISOString(),
        };
        delete stagedItem.pmbActiveAt;
        delete stagedItem.pmbPortionsVerifiedAt;
        comingSoonItems = comingSoonItems.map((entry) => (entry.id === id ? stagedItem : entry));
        saveComingSoonItems();
      }
      throw new Error(result?.error || "PMB product save failed.");
    }
    if (payload.portions?.length && result.portionsVerified !== true) {
      throw new Error("PMB has not verified both Single/Double prices. Refresh the product before trying again.");
    }

    if (payload.portions?.length && activate && result.activationVerified !== true) {
      throw new Error("PMB has not confirmed activation. Refresh the product before trying again.");
    }

    const updatedItem = {
      ...item,
      plu: toNumber(result.product?.plu || item.plu),
      pmbProductName: result.product?.name || item.name,
      pmbUpdatedAt: new Date().toISOString(),
      ...(payload.portions?.length ? { pmbPortionsVerifiedAt: new Date().toISOString() } : {}),
      ...(activate ? { pmbActiveAt: new Date().toISOString() } : {}),
    };
    comingSoonItems = comingSoonItems.map((entry) => (entry.id === id ? updatedItem : entry));
    saveComingSoonItems();
    kegSyncMessage = activate
      ? `${item.name} is active in Pour My Beer${result.configUpdateSent ? " and the configuration update was sent" : ""}.`
      : result.message || `${item.name} was saved in Pour My Beer.`;
    render();
    runTapPricingSync();
    return updatedItem;
  } catch (error) {
    kegSyncMessage = getPmbConnectionErrorMessage(
      error,
      "Could not save the PMB product.",
      { writeAttempted: true },
    );
    renderKegLevels();
    return null;
  }
}

function getComingSoonLiquorCatalogPricing(item) {
  if (item?.kind !== "liquor") return null;
  const catalogKey = clean(item.id).replace(/^liquor:/, "");
  return OHLQ_MAPPINGS[catalogKey] || null;
}

function openComingSoonLiquorSetup(item) {
  const catalogPricing = getComingSoonLiquorCatalogPricing(item);
  const bottleCost = toNumber(item.bottleCost || item.kegCost || catalogPricing?.unitPrice);
  const bottleOz = toNumber(item.bottleOz || item.kegOz || catalogPricing?.bottleOz);

  switchTab("add");
  switchAddProductType("liquor");
  selectedUntappdLiquor = {
    name: item.name,
    producer: clean(item.brewery) || "On Par Entertainment",
    brewery: clean(item.brewery) || "On Par Entertainment",
    style: clean(item.style) || "Liquor",
    abv: toNumber(item.abvPercent),
    description: clean(item.description),
    bottleImageUrl: clean(item.imageUrl),
    untappdId: toNumber(item.untappdId),
  };

  if (liquorProductNameInput) liquorProductNameInput.value = item.name;
  if (liquorProductPriceInput) liquorProductPriceInput.value = toNumber(item.chargePerOz || item.pricePerOz) || "";
  if (liquorProductServingInput) liquorProductServingInput.value = toNumber(item.pourOz) || 1.5;
  if (liquorProductAbvInput) liquorProductAbvInput.value = toNumber(item.abvPercent) || 40;
  if (liquorProductBottleCostInput) liquorProductBottleCostInput.value = bottleCost || "";
  if (liquorProductBottleOzInput) liquorProductBottleOzInput.value = bottleOz || "";
  if (liquorProductNotesInput) liquorProductNotesInput.value = clean(item.description);

  setLiquorProductStatus(`${item.name} needs a tap wall price. Enter it, then save.`, "error");
  window.requestAnimationFrame(() => {
    liquorProductForm?.scrollIntoView({ behavior: "smooth", block: "start" });
    liquorProductPriceInput?.focus();
  });
}

function buildPmbPayloadFromComingSoonItem(item) {
  // Let PMB copy the original wall product's image for a duplicate product.
  // A saved preview must not override that source image during publishing.
  const imageUrl = clean(item.cloneSourceName) ? "" : clean(item.imageUrl);
  const liquorCatalogPricing = getComingSoonLiquorCatalogPricing(item);
  const liquorBottleOz = toNumber(item.bottleOz || item.kegOz || liquorCatalogPricing?.bottleOz);
  const liquorBottleCost = toNumber(item.bottleCost || item.kegCost || liquorCatalogPricing?.unitPrice);
  const payload = {
    productKind: item.kind === "recipe" ? "cocktail" : item.kind,
    plu: toNumber(item.plu) || "",
    name: item.name,
    pricePerOz: toNumber(item.chargePerOz || item.pricePerOz),
    servingOz: toNumber(item.pourOz || item.servingOz) || (item.kind === "liquor" ? 1.5 : item.kind === "beer" ? 16 : 5.8),
    brewery: clean(item.producer || item.brewery) || "On Par Entertainment",
    style: clean(item.style) || (item.kind === "beer" ? "Beer" : item.kind === "liquor" ? "Liquor" : "Draft Cocktail"),
    abvPercent: toNumber(item.abvPercent),
    ibu: "0",
    kegOz: item.kind === "beer"
      ? toNumber(item.kegOz) || STANDARD_BEER_KEG_OZ
      : item.kind === "liquor"
        ? liquorBottleOz
        : STANDARD_COCKTAIL_KEG_OZ,
    kegCost: item.kind === "liquor" ? liquorBottleCost : toNumber(item.kegCost || item.batchCost),
    targetMargin: toNumber(item.targetMargin),
    notes: item.description,
    imageUrl: imageUrl.startsWith("/") ? new URL(imageUrl, window.location.origin).href : imageUrl,
    cloneSourceName: clean(item.cloneSourceName),
  };
  if (item.kind === "liquor" && Array.isArray(item.portions) && item.portions.length) {
    const portions = item.portions.map(portion => ({
      name: clean(portion.name),
      quantityOz: toNumber(portion.quantityOz || portion.servingOz),
      price: toNumber(portion.price),
    }));
    if (portions.length !== 2 || new Set(portions.map(portion => portion.name.toLowerCase())).size !== 2
        || portions.some(portion => !/^(single|double)$/i.test(portion.name) || portion.quantityOz <= 0 || portion.price <= 0)) {
      throw new Error("Set valid Single and Double sizes and prices before sending this product to PMB.");
    }
    payload.portions = portions;
    payload.comingSoonId = item.id;
  }
  if (!payload.cloneSourceName) {
    const missing = [];
    if (!clean(payload.name)) missing.push("name");
    if (!(toNumber(payload.pricePerOz) > 0)) missing.push("pour price");
    if (!(toNumber(payload.servingOz) > 0)) missing.push("serving size");
    if (!clean(payload.imageUrl)) missing.push("picture");
    if (!clean(payload.notes)) missing.push("description");
    if (!clean(payload.brewery)) missing.push("producer");
    if (!clean(payload.style)) missing.push("style");
    if (!(toNumber(payload.abvPercent) > 0)) missing.push("ABV");
    if (!(toNumber(payload.kegOz) > 0)) missing.push("keg size");
    if (!(toNumber(payload.kegCost) > 0)) missing.push("keg cost");
    if (missing.length) {
      throw new Error(`Finish this product before sending it to PMB: ${missing.join(", ")}.`);
    }
  }
  return payload;
}

function saveCustomBeerMargin(comingSoonId, targetMargin, pricePerOz) {
  const item = comingSoonItems.find((entry) => entry.id === comingSoonId);
  if (!item) return;
  const id = getKegPricingKey(item.name);
  customBeerKegs = customBeerKegs.map((entry) => (entry.id === id ? { ...entry, targetMargin, pricePerOz } : entry));
  saveCustomBeerKegs();
}

async function replaceTapWithComingSoonItem(id, tapKey) {
  return replaceTapWithProduct(`coming-soon:${id}`, tapKey);
}

function getWallTapProductName(name, wall) {
  const suffix = { main: "1", karaoke: "2", patio: "3" }[clean(wall).toLowerCase()];
  const baseName = clean(name).replace(/\s+[123]$/, "");
  return suffix && baseName ? `${baseName} ${suffix}` : baseName;
}

function buildTapReplacementTarget(details, item, replacementValue) {
  if (details.source === "coming-soon") {
    return {
      ...buildPmbPayloadFromComingSoonItem(item),
      source: details.source,
      sourceValue: replacementValue,
      kind: item.kind,
      name: item.name,
      description: item.description,
      chargePerOz: toNumber(item.chargePerOz || item.pricePerOz),
      pricePerOz: toNumber(item.chargePerOz || item.pricePerOz),
    };
  }

  if (details.source === "pmb") {
    return {
      source: details.source,
      sourceValue: replacementValue,
      plu: toNumber(details.plu || item.plu),
      name: details.name || item.name,
      kind: details.kind || item.type || "PMB beverage",
      pricePerOz: toNumber(details.chargePerOz || item.chargePerOz),
      chargePerOz: toNumber(details.chargePerOz || item.chargePerOz),
    };
  }

  return {
    source: details.source,
    sourceValue: replacementValue,
    name: details.name,
    kind: item.type || details.kind,
    productKind: normalizeTitle(item.type) === "beer" ? "beer" : "cocktail",
    pricePerOz: toNumber(details.chargePerOz),
    chargePerOz: toNumber(details.chargePerOz),
  };
}

async function replaceTapWithProduct(replacementValue, tapKey) {
  const details = getReplacementOptionDetails(replacementValue);
  const tap = kegWallItems.find((entry) => getKegItemKey(entry) === tapKey);
  if (!details || !tap) {
    kegSyncMessage = "Choose a current wall product to replace.";
    renderKegLevels();
    return;
  }

  let item = details.item;
  const liveRow = getKegLiveRow(tap);
  if (!liveRow?.plu || !liveRow?.deviceId || !liveRow?.lineNum) {
    kegSyncMessage = "That physical tap has not been verified against live PMB yet. Refresh keg levels on the work network before replacing it.";
    renderKegLevels();
    return;
  }
  const tapLabel = `${tap.wall} ${tap.tapNumber}`;
  const currentBrand = clean(liveRow.name || liveRow.tapProduct) || `PLU ${liveRow.plu}`;
  const target = buildTapReplacementTarget(details, item, replacementValue);
  target.name = getWallTapProductName(target.name, tap.wall);
  if (!confirmDashboardAction(
    `Change ${tapLabel} in Pour My Beer?`,
    [
      `Current product: ${currentBrand}`,
      `New product: ${target.name}`,
      `PMB target: PLU ${liveRow.plu}, device ${liveRow.deviceId}, line ${liveRow.lineNum}`,
      target.plu ? `Existing PMB PLU: ${target.plu}` : "A new or matching PMB product may be used.",
      target.chargePerOz ? `Charge: ${money(target.chargePerOz)} / oz` : "",
    ],
    "This changes the product assigned to a physical tap and sends a wall configuration update.",
  )) return;

  kegConfigUpdateRunning = true;
  kegSyncMessage = `Changing ${tapLabel} from ${currentBrand} to ${target.name} in Pour My Beer...`;
  renderKegLevels();

  try {
    const response = await fetch("/api/pmb-tap-product", {
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        tapKey,
        tapNumber: tap.tapNumber,
        currentPlu: toNumber(liveRow.plu),
        deviceId: toNumber(liveRow.deviceId),
        lineNum: toNumber(liveRow.lineNum),
        wall: tap.wall,
        currentBrand,
        target,
        sendConfigUpdate: true,
      }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "PMB tap product change failed.");

    const replacedAt = new Date().toISOString();
    const savedProduct = result.product || {};
    const newBrand = savedProduct.name || target.name;
    const newPlu = toNumber(savedProduct.plu || result.slot?.plu || details.plu || item.plu);

    if (details.source === "coming-soon") {
      item = {
        ...item,
        plu: newPlu || toNumber(item.plu),
        pmbProductName: newBrand,
        pmbUpdatedAt: replacedAt,
      };
    }

    tapReplacementOverrides[tapKey] = {
      comingSoonId: details.source === "coming-soon" ? details.id : "",
      source: details.source,
      sourceValue: replacementValue,
      tapLabel,
      tapNumber: toNumber(tap.tapNumber),
      oldBrand: currentBrand,
      oldPlu: toNumber(liveRow.plu),
      newBrand,
      newKind: target.productKind || target.kind || details.kind,
      newPlu,
      newChargePerOz: toNumber(target.chargePerOz || target.pricePerOz || details.chargePerOz || item.chargePerOz || item.pricePerOz),
      deviceId: toNumber(result.slot?.deviceId),
      lineNum: toNumber(result.slot?.lineNum),
      configUpdateSent: Boolean(result.configUpdateSent),
      replacedAt,
    };

    if (details.source === "coming-soon") {
      comingSoonItems = comingSoonItems.map((entry) => (
        entry.id === details.id
          ? { ...entry, ...item, replaceTapKey: tapKey, replacedAt }
          : entry
      ));
    }

    const clearedOnDeck = clearKegOnDeckIfInstalled(tapKey, {
      name: newBrand,
      tapProduct: newBrand,
      plu: newPlu,
    });
    if (clearedOnDeck) {
      saveKegOnDeckOverrides();
      scheduleParAgentStateSync({ immediate: true });
    }

    saveTapReplacementOverrides();
    saveComingSoonItems();
    kegSyncMessage = `${newBrand} was pushed to PMB on ${tapLabel}${result.configUpdateSent ? " and the affected tap wall was updated." : "."}`;
    await runTapPricingSync();
    await runKegLevelSync();
    kegSyncMessage = `${newBrand} was pushed to PMB on ${tapLabel}${result.configUpdateSent ? " and the affected tap wall was updated." : "."}`;
  } catch (error) {
    kegSyncMessage = getPmbConnectionErrorMessage(
      error,
      "Could not change the PMB tap product.",
      { writeAttempted: true },
    );
  } finally {
    kegConfigUpdateRunning = false;
    render();
  }
}

function handleEnterKeyNavigation(event) {
  if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;

  const active = event.target;
  if (!(active instanceof HTMLElement)) return;
  if (!isNavigableEditable(active)) return;

  event.preventDefault();

  const nextInTable = getNextEditableInTable(active);
  if (nextInTable) {
    focusEditable(nextInTable);
    return;
  }

  const nextGlobal = getNextEditableInScope(active);
  if (nextGlobal) {
    focusEditable(nextGlobal);
  }
}

function isNavigableEditable(element) {
  if (!element.matches("input, select, textarea")) return false;
  if (element.matches('[type="hidden"], [type="search"]')) return false;
  if (element.hasAttribute("disabled") || element.hasAttribute("readonly")) return false;
  return element.offsetParent !== null;
}

function getEditableElements(scope) {
  return [...scope.querySelectorAll('input:not([type="hidden"]):not([type="search"]):not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled]):not([readonly])')]
    .filter((element) => element.offsetParent !== null);
}

function getNextEditableInTable(active) {
  const cell = active.closest("td, th");
  const row = active.closest("tr");
  const table = active.closest("table");
  if (!cell || !row || !table) return null;

  const cellIndex = [...row.children].indexOf(cell);
  if (cellIndex < 0) return null;

  const rows = [...table.querySelectorAll("tbody tr")];
  const rowIndex = rows.indexOf(row);
  if (rowIndex < 0) return null;

  for (let index = rowIndex + 1; index < rows.length; index += 1) {
    const nextRow = rows[index];
    const nextCell = nextRow.children[cellIndex];
    if (!nextCell) continue;
    const nextEditable = getEditableElements(nextCell)[0];
    if (nextEditable) return nextEditable;
  }

  return null;
}

function getNextEditableInScope(active) {
  const scope = active.closest("form, .panel, body") || document.body;
  const editables = getEditableElements(scope);
  const currentIndex = editables.indexOf(active);
  if (currentIndex < 0) return null;
  return editables[currentIndex + 1] || null;
}

function focusEditable(element) {
  element.focus();
  if (typeof element.select === "function" && element.matches('input:not([type="number"]), textarea')) {
    element.select();
  }
}

async function requestParAgentState(body = null, timeoutMs = OPERATIONAL_SHARED_REQUEST_TIMEOUT_MS) {
  const { response, result } = await requestOperationalSharedJson("/api/keg-par-agent", {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }, timeoutMs);
  if (!response.ok) {
    const error = new Error(result?.error || `Keg Levels shared-state request failed (${response.status}).`);
    error.code = result?.code || "KEG_STATE_ERROR";
    error.status = response.status;
    error.currentRevision = result?.currentRevision;
    throw error;
  }
  return result;
}

function loadKegLevelsOutbox() {
  try {
    return normalizeOperationalOutboxEntry(JSON.parse(localStorage.getItem(KEG_LEVELS_OUTBOX_STORAGE_KEY) || "null"));
  } catch {
    return null;
  }
}

function saveKegLevelsOutbox() {
  try {
    if (parAgentStateOutbox) localStorage.setItem(KEG_LEVELS_OUTBOX_STORAGE_KEY, JSON.stringify(parAgentStateOutbox));
    else localStorage.removeItem(KEG_LEVELS_OUTBOX_STORAGE_KEY);
    parAgentStateOutboxDurable = true;
    return true;
  } catch {
    parAgentStateOutboxDurable = false;
    parAgentError = "This browser could not preserve the pending Keg Levels recovery copy. Keep this page open and do not order from the plan.";
    return false;
  }
}

function stageKegLevelsOutbox({ deliberate = false } = {}) {
  const prior = parAgentStateOutbox;
  const entry = createOperationalOutboxEntry({
    baseRevision: prior?.baseRevision ?? parAgentState?.revision,
    payload: {
      action: "sync-state",
      onHandOverrides: getShareableKegOnHandOverrides(),
      parOverrides: { ...kegParOverrides },
      onDeckOverrides: getShareableKegOnDeckOverrides(),
      settings: getParAgentSettings(),
      baseInputs: prior ? prior.payload?.baseInputs ?? null : getKegLevelInputPayload(parAgentState),
    },
    updatedAt: new Date().toISOString(),
  });
  if (!entry) return null;
  entry.payload.edits = buildKegInputEdits(prior?.payload || parAgentState, entry.payload, {
    editedAt: entry.updatedAt,
    idPrefix: entry.id,
    pending: prior?.payload?.edits || [],
  });
  if (prior && !Array.isArray(prior.payload?.edits) && !deliberate) {
    entry.payload.edits = buildKegInputEdits(prior.payload?.baseInputs || parAgentState, prior.payload, {
      editedAt: prior.updatedAt, idPrefix: prior.id,
    });
  }
  parAgentStateOutbox = {
    ...entry,
    ...(prior?.conflict ? {
      conflict: true,
      currentRevision: prior.currentRevision,
      lastError: prior.lastError,
    } : {}),
  };
  saveKegLevelsOutbox();
  return parAgentStateOutbox;
}

function restoreKegLevelsOutbox(result = {}) {
  const payload = parAgentStateOutbox?.payload;
  if (!payload) return false;
  parAgentState = {
    ...(result || {}),
    revision: Number(result?.revision ?? parAgentStateOutbox.baseRevision),
    initialized: result?.initialized !== false,
    onHandOverrides: getShareableKegOnHandOverrides(payload.onHandOverrides),
    parOverrides: { ...(payload.parOverrides || {}) },
    onDeckOverrides: { ...(payload.onDeckOverrides || {}) },
    settings: { ...(payload.settings || {}) },
  };
  kegOnHandOverrides = getShareableKegOnHandOverrides(payload.onHandOverrides);
  kegParOverrides = { ...(payload.parOverrides || {}) };
  kegOnDeckOverrides = { ...(payload.onDeckOverrides || {}) };
  saveKegOnHandOverrides();
  saveKegParOverrides();
  saveKegOnDeckOverrides();
  parAgentInputsChangedAt = parAgentStateOutbox.updatedAt || new Date().toISOString();
  return true;
}

async function loadParAgentState() {
  try {
    const result = await requestParAgentState();
    if (parAgentStateOutbox && !Array.isArray(parAgentStateOutbox.payload?.edits)) {
      parAgentStateOutbox.payload.edits = buildKegInputEdits(parAgentStateOutbox.payload.baseInputs || result, parAgentStateOutbox.payload, {
        editedAt: parAgentStateOutbox.updatedAt,
        idPrefix: parAgentStateOutbox.id,
      });
      saveKegLevelsOutbox();
    }
    if (parAgentStateOutbox && !haveKegLevelInputsChanged(result, parAgentStateOutbox.payload)) {
      parAgentStateOutbox = null;
      parAgentInputsChangedAt = "";
      saveKegLevelsOutbox();
      parAgentError = "";
      applyParAgentState(result, { hydrate: true });
      return;
    }
    if (parAgentStateOutbox) {
      restoreKegLevelsOutbox(result);
      if (canSafelyRetryOperationalOutbox(parAgentStateOutbox, result.revision)) {
        parAgentStateOutbox = markOperationalOutboxFailure(parAgentStateOutbox);
        saveKegLevelsOutbox();
        parAgentMessage = "Recovering Keg Levels inputs that did not finish saving...";
        const recovered = await syncParAgentState({ silent: false });
        if (recovered) return;
      } else {
        if (tryRebaseKegLevelsOutbox(result)) {
          if (!parAgentStateOutbox || await syncParAgentState({ silent: false })) return;
        }
      }
      parAgentError = parAgentStateOutbox?.lastError || "Pending Keg Levels recovery needs review.";
      parAgentMessage = parAgentStateOutbox?.conflict
        ? parAgentError
        : "Your keg counts are kept on this device. Saving could not finish; choose Try again.";
      return;
    }
    parAgentError = "";
    applyParAgentState(result, { hydrate: true });
  } catch (error) {
    if (parAgentStateOutbox && restoreKegLevelsOutbox()) {
      parAgentError = error.message || "Could not load shared Keg Levels.";
      parAgentMessage = `Shared Keg Levels is unavailable. This browser restored its pending inputs and blocked ordering: ${parAgentError}`;
    } else {
      parAgentError = error.message || "Could not load weekly par agent.";
      parAgentMessage = parAgentError;
    }
  }
}

function applyParAgentState(state, { hydrate = false } = {}) {
  if (parAgentStateOutbox) {
    restoreKegLevelsOutbox(state);
    return;
  }
  parAgentState = state || {};
  if (!parAgentState.initialized) {
    parAgentMessage = "Setup needed: import Keg Levels only from the service computer. Counts and par choices stay on this device until then.";
    return;
  }
  const serverOnHand = getShareableKegOnHandOverrides(parAgentState.onHandOverrides);
  const serverPars = parAgentState.parOverrides || {};
  const serverOnDeck = parAgentState.onDeckOverrides || {};
  kegOnHandOverrides = { ...serverOnHand };
  kegParOverrides = { ...serverPars };
  kegOnDeckOverrides = { ...serverOnDeck };
  writeDashboardLocalStorageValue(KEG_ON_HAND_STORAGE_KEY, kegOnHandOverrides);
  writeDashboardLocalStorageValue(KEG_PAR_STORAGE_KEY, kegParOverrides);
  writeDashboardLocalStorageValue(KEG_ON_DECK_STORAGE_KEY, kegOnDeckOverrides);

  parAgentMessage = getParAgentStatusMessage();
}

function hasCurrentParAgentRecommendations() {
  const recommendations = parAgentState?.recommendations;
  if (!recommendations?.generatedAt) return false;
  if (parAgentInputsChangedAt) return false;
  return isRecommendationSourceRevisionCurrent(
    parAgentState?.revision,
    recommendations.sourceStateRevision,
    recommendations.publishedStateRevision,
  );
}

function getParAgentStatusMessage() {
  if (!parAgentState?.initialized) {
    return "Setup needed: import Keg Levels only from the service computer. Counts and par choices stay on this device until then.";
  }
  if (parAgentError) return parAgentError;
  if (parAgentRunning) return "Updating needs...";
  if (parAgentStateOutbox || parAgentStateSyncTimer) return "Count changes are waiting to finish saving.";
  const recommendations = parAgentState?.recommendations;
  if (!recommendations?.generatedAt) {
    return "Needs have not been calculated yet.";
  }
  if (!hasCurrentParAgentRecommendations()) {
    return "";
  }

  const summary = recommendations.summary || {};
  if (summary.inventoryStateMissing) {
    return "On-hand counts are still syncing.";
  }
  return `Updated ${formatUpdatedAt(recommendations.generatedAt)}`;
}

function getParAgentSettings() {
  const maxOrderPerTap = parAgentState?.settings?.maxOrderPerTap;
  return maxOrderPerTap == null ? {} : { maxOrderPerTap };
}

let kegCountsNeedReview = false;

function renderParAgentPanel() {
  return `
    <div class="sync-panel sync-panel--par-agent">
      ${parAgentError ? `
        <div class="sync-actions par-agent-actions">
          ${parAgentStateOutbox?.conflict && kegCountsNeedReview ? '<button class="primary-button" id="recover-keg-counts" type="button">Review conflicting counts</button>' : ""}
          <button class="primary-button" id="run-par-agent" type="button"${parAgentRunning ? " disabled" : ""}>${parAgentRunning ? "Updating..." : "Try again"}</button>
        </div>
      ` : ""}
      ${parAgentState?.initialized === false ? '<button class="ghost-button" id="initialize-shared-keg-levels" type="button">Import from service computer</button>' : ""}
      <p class="sync-status">${escapeHtml(parAgentMessage)}</p>
    </div>
  `;
}

function getParAgentRecommendation(item) {
  if (!hasCurrentParAgentRecommendations()) return null;
  const key = getKegItemKey(item);
  const recommendations = parAgentState?.recommendations?.items || [];
  const recommendation = recommendations.find((entry) => entry.key === key)
    || recommendations.find((entry) => toNumber(entry.tapNumber) === toNumber(item.tapNumber))
    || null;
  if (!recommendation?.isLiquorTap) return recommendation;
  return getWeeklyPlanRecommendations({ live: true }).find((entry) => (
    entry.key === recommendation.key
    || toNumber(entry.tapNumber) === toNumber(recommendation.tapNumber)
  )) || recommendation;
}

function scheduleLiveWeeklyPlanRefresh() {
  if (
    !parAgentState?.initialized
    || getCurrentMondayKegPlanSnapshot()
    || hasPublishedWeeklyPlanRecommendations()
  ) return;
  clearTimeout(liveWeeklyPlanRefreshTimer);
  liveWeeklyPlanRefreshTimer = window.setTimeout(() => {
    liveWeeklyPlanRefreshTimer = null;
    void runKegParAgent();
  }, 900);
}

function scheduleParAgentStateSync({ immediate = false } = {}) {
  const candidate = {
    onHandOverrides: getShareableKegOnHandOverrides(),
    parOverrides: kegParOverrides,
    onDeckOverrides: getShareableKegOnDeckOverrides(),
    settings: getParAgentSettings(),
  };
  if (!parAgentStateOutbox && !haveKegLevelInputsChanged(parAgentState, candidate)) {
    parAgentInputsChangedAt = "";
    return;
  }
  parAgentInputsChangedAt = new Date().toISOString();
  scheduleLiveWeeklyPlanRefresh();
  parAgentStateMutationVersion += 1;
  const mutationVersion = parAgentStateMutationVersion;
  const staged = stageKegLevelsOutbox({ deliberate: true });
  if (staged?.conflict) {
    kegCountsNeedReview = false;
    parAgentError = "";
    parAgentMessage = "Checking the latest saved keg counts and combining changes automatically...";
    renderKegLevels();
  }
  clearTimeout(parAgentStateSyncTimer);
  parAgentStateSyncTimer = setTimeout(() => {
    parAgentStateSyncTimer = null;
    parAgentStateSyncQueue = parAgentStateSyncQueue
      .then(() => syncParAgentState({ silent: true, mutationVersion }))
      .catch(() => {});
  }, immediate ? 0 : 1500);
  renderWeeklyPlan();
}

async function recoverConflictingKegCounts() {
  const button = document.querySelector("#recover-keg-counts");
  if (button) button.disabled = true;
  try {
    clearTimeout(parAgentStateSyncTimer);
    parAgentStateSyncTimer = null;
    await parAgentStateSyncQueue;
    const latest = await requestParAgentState();
    const entry = normalizeOperationalOutboxEntry(parAgentStateOutbox);
    if (!entry || !latest?.initialized) return;
    const local = getKegLevelInputPayload(entry.payload);
    const remote = getKegLevelInputPayload(latest);
    const merged = reconcileKegLevelInputs(entry.payload.baseInputs, local, remote);
    const missingBaseline = merged.conflicts.includes("missing-baseline");
    const resolved = merged.ok ? merged.data : {};
    const differences = [];
    const labels = { onHandOverrides: "On hand", parOverrides: "Par", onDeckOverrides: "On Deck", settings: "Setting" };
    if (!merged.ok) {
      for (const field of Object.keys(local)) {
        resolved[field] = { ...remote[field] };
        for (const key of new Set([...Object.keys(local[field]), ...Object.keys(remote[field])])) {
          const ours = local[field][key];
          const theirs = remote[field][key];
          if (JSON.stringify(ours) === JSON.stringify(theirs)) continue;
          const base = entry.payload.baseInputs ? getKegLevelInputPayload(entry.payload.baseInputs)[field][key] : undefined;
          if (!missingBaseline && JSON.stringify(ours) === JSON.stringify(base)) continue;
          if (ours === undefined) delete resolved[field][key];
          else resolved[field][key] = ours;
          differences.push(`${labels[field]} ${key}: saved ${JSON.stringify(theirs) ?? "blank"}; this browser ${JSON.stringify(ours) ?? "blank"}`);
        }
      }
    }
    if (!merged.ok && !confirmDashboardAction(
      "Save this browser's pending keg inputs?",
      differences.length ? differences : ["Your pending inputs can be combined with the saved version without conflicting changes."],
      missingBaseline
        ? "The original comparison copy is unavailable. Confirm only if this browser's counts, pars, and On Deck choices are correct. The listed saved values will be replaced."
        : "The listed differences will use this browser's values. Unchanged inputs keep the saved values. No weekly snapshot will be locked by this action.",
    )) return;
    parAgentStateMutationVersion += 1;
    parAgentStateOutbox = createOperationalOutboxEntry({
      baseRevision: latest.revision,
      payload: { ...entry.payload, ...resolved, baseInputs: remote },
      updatedAt: new Date().toISOString(),
    });
    if (!saveKegLevelsOutbox()) return;
    restoreKegLevelsOutbox(latest);
    parAgentStateSyncQueue = parAgentStateSyncQueue.then(() => syncParAgentState({ silent: false }));
    const saved = await parAgentStateSyncQueue;
    if (saved && !parAgentStateOutbox) parAgentMessage = "Keg counts saved. You can return to Weekly Plan and Save & Lock Plan.";
  } catch (error) {
    parAgentError = error.message || "Keg count recovery could not finish. Your pending inputs have not been discarded.";
    parAgentMessage = parAgentError;
  } finally {
    renderKegLevels();
    renderWeeklyPlan();
  }
}

function tryRebaseKegLevelsOutbox(state) {
  const entry = normalizeOperationalOutboxEntry(parAgentStateOutbox);
  if (!entry || !state?.initialized) return false;
  if (Array.isArray(entry.payload.edits)) {
    // The server reconciles these original, timestamped field edits atomically.
    // Never restamp a restored tab's old input as a new deliberate edit.
    parAgentStateOutbox = { ...entry, conflict: false, lastError: "", currentRevision: null };
    kegCountsNeedReview = false;
    parAgentError = "";
    return saveKegLevelsOutbox();
  }
  if (!haveKegLevelInputsChanged(state, entry.payload)) {
    kegCountsNeedReview = false;
    parAgentStateOutbox = null;
    parAgentInputsChangedAt = "";
    saveKegLevelsOutbox();
    parAgentError = "";
    applyParAgentState(state);
    return true;
  }
  const merged = entry.baseRevision === Number(state.revision)
    ? { ok: true, data: getKegLevelInputPayload(entry.payload) }
    : reconcileKegLevelInputs(entry.payload.baseInputs, entry.payload, state);
  if (!merged.ok) {
    kegCountsNeedReview = true;
    parAgentError = merged.conflicts.includes("missing-baseline")
      ? "Your counts are preserved, but this older save has no comparison copy. Review conflicting counts once so no saved entries are silently replaced."
      : "Different values were entered for the same keg inputs. Your counts are preserved; review those differences before saving.";
    parAgentMessage = parAgentError;
    parAgentStateOutbox = markOperationalOutboxFailure(entry, {
      conflict: true, currentRevision: state.revision, message: parAgentError,
    });
    saveKegLevelsOutbox();
    return false;
  }
  parAgentStateOutbox = {
    ...entry, baseRevision: Number(state.revision), conflict: false, currentRevision: null, lastError: "",
    payload: { ...entry.payload, ...merged.data, baseInputs: getKegLevelInputPayload(state) },
  };
  kegCountsNeedReview = false;
  restoreKegLevelsOutbox(state);
  parAgentError = "";
  parAgentMessage = "Recovered non-conflicting Keg Levels changes. Saving your counts...";
  return saveKegLevelsOutbox();
}

async function syncParAgentState({ silent = false, mutationVersion = parAgentStateMutationVersion } = {}) {
  if (!parAgentState?.initialized) {
    if (!silent) {
      parAgentMessage = getParAgentStatusMessage();
      renderKegLevels();
    }
    return false;
  }
  if (!parAgentStateOutbox) stageKegLevelsOutbox();
  let sentEntry = normalizeOperationalOutboxEntry(parAgentStateOutbox);
  if (!sentEntry) {
    parAgentError = sentEntry?.lastError || "Keg Levels has an unresolved recovery conflict.";
    parAgentMessage = parAgentError;
    if (!silent) renderKegLevels();
    renderWeeklyPlan();
    return false;
  }
  try {
    if (Array.isArray(sentEntry.payload.edits)) {
      const result = await requestParAgentState({ action: "sync-input-edits", edits: sentEntry.payload.edits });
      if (parAgentStateOutbox?.id === sentEntry.id && mutationVersion === parAgentStateMutationVersion) {
        parAgentStateOutbox = null;
        parAgentInputsChangedAt = "";
        saveKegLevelsOutbox();
        applyParAgentState(result);
      } else if (parAgentStateOutbox) {
        const acknowledged = new Set(sentEntry.payload.edits.map((edit) => edit.id));
        const edits = (parAgentStateOutbox.payload.edits || []).filter((edit) => !acknowledged.has(edit.id));
        parAgentStateOutbox = {
          ...parAgentStateOutbox, baseRevision: result.revision, conflict: false, currentRevision: null, lastError: "",
          payload: { ...parAgentStateOutbox.payload, ...overlayKegInputEdits(result, edits), edits, baseInputs: getKegLevelInputPayload(result) },
        };
        saveKegLevelsOutbox();
        restoreKegLevelsOutbox(result);
      }
      kegCountsNeedReview = false;
      parAgentError = "";
      parAgentMessage = parAgentStateOutbox ? "Saving your latest count changes..." : "Keg counts saved.";
      renderKegLevels();
      renderWeeklyPlan();
      return true;
    }
    if (sentEntry.conflict) {
      const latest = await requestParAgentState();
      if (!tryRebaseKegLevelsOutbox(latest)) return false;
      if (!parAgentStateOutbox) return true;
      sentEntry = normalizeOperationalOutboxEntry(parAgentStateOutbox);
      mutationVersion = parAgentStateMutationVersion;
    }
    const write = () => requestParAgentState({ ...sentEntry.payload, expectedRevision: sentEntry.baseRevision });
    let result;
    try {
      result = await write();
    } catch (error) {
      if (error.code !== "KEG_STATE_REVISION_CONFLICT") throw error;
      const latest = await requestParAgentState();
      if (!tryRebaseKegLevelsOutbox(latest)) return false;
      if (!parAgentStateOutbox) return true;
      sentEntry = normalizeOperationalOutboxEntry(parAgentStateOutbox);
      mutationVersion = parAgentStateMutationVersion;
      result = await write();
    }
    if (parAgentStateOutbox?.id === sentEntry.id && mutationVersion === parAgentStateMutationVersion) {
      parAgentStateOutbox = null;
      parAgentInputsChangedAt = "";
      saveKegLevelsOutbox();
      applyParAgentState(result);
    } else {
      parAgentStateOutbox.payload.baseInputs = getKegLevelInputPayload(result);
      parAgentStateOutbox = rebaseOperationalOutboxAfterOwnCommit(parAgentStateOutbox, {
        committedBaseRevision: sentEntry.baseRevision,
        nextRevision: result.revision,
      });
      saveKegLevelsOutbox();
      parAgentState = {
        ...(parAgentState || {}),
        revision: result.revision,
        initialized: result.initialized,
        updatedAt: result.updatedAt,
      };
    }
    parAgentError = "";
    parAgentMessage = parAgentStateOutbox
      ? "An earlier Keg Levels save completed; newer local inputs are still pending."
      : getParAgentStatusMessage();
    return true;
  } catch (error) {
    parAgentStateOutbox = markOperationalOutboxFailure(parAgentStateOutbox || sentEntry, {
      message: error.message || "Could not save par agent state.",
      currentRevision: error.currentRevision,
      conflict: error.code === "KEG_STATE_REVISION_CONFLICT",
    });
    saveKegLevelsOutbox();
    parAgentError = error.message || "Could not save par agent state.";
    if (error.code === "KEG_STATE_REVISION_CONFLICT") {
      parAgentMessage = "Another manager changed Keg Levels first. This browser preserved its local inputs for explicit review and will not retry them against a different revision.";
      renderKegLevels();
      renderWeeklyPlan();
      return false;
    }
    parAgentMessage = `Could not save Keg Levels. The complete input payload remains in this browser for a safe retry: ${parAgentError}`;
    if (!silent) renderKegLevels();
    renderWeeklyPlan();
    return false;
  }
}

let mondayKegCountsFlushPromise = null;

function flushPendingParAgentStateSync() {
  if (mondayKegCountsFlushPromise) return mondayKegCountsFlushPromise;
  mondayKegCountsFlushPromise = drainPendingParAgentStateSync().finally(() => {
    mondayKegCountsFlushPromise = null;
  });
  return mondayKegCountsFlushPromise;
}

async function drainPendingParAgentStateSync() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    // Finish the existing write before rebasing or sending another batch.
    await parAgentStateSyncQueue;
    if (await flushPendingParAgentStateSyncAttempt()) return true;
  }
  return false;
}

async function flushPendingParAgentStateSyncAttempt() {
  let enqueued = false;
  if (parAgentStateSyncTimer) {
    clearTimeout(parAgentStateSyncTimer);
    parAgentStateSyncTimer = null;
    const mutationVersion = parAgentStateMutationVersion;
    parAgentStateSyncQueue = parAgentStateSyncQueue
      .then(() => syncParAgentState({ silent: false, mutationVersion }))
      .catch(() => false);
    enqueued = true;
  }
  if (parAgentStateOutbox && !enqueued) {
    if (parAgentStateOutbox.conflict || !canSafelyRetryOperationalOutbox(parAgentStateOutbox, parAgentState?.revision)) {
      try {
        const latestState = await requestParAgentState();
        if (!tryRebaseKegLevelsOutbox(latestState)) return false;
        if (!parAgentStateOutbox) return true;
      } catch (error) {
        parAgentError = error.message || "Could not check the latest shared Keg Levels.";
        return false;
      }
    }
    const mutationVersion = parAgentStateMutationVersion;
    parAgentStateSyncQueue = parAgentStateSyncQueue
      .then(() => syncParAgentState({ silent: false, mutationVersion }))
      .catch(() => false);
  }
  await parAgentStateSyncQueue;
  return !parAgentStateOutbox && parAgentStateOutboxDurable;
}

let mondayCalculationPromise = null;

function runKegParAgent() {
  if (mondayCalculationPromise) return mondayCalculationPromise;
  mondayCalculationPromise = calculateWithLatestKegCounts().finally(() => {
    mondayCalculationPromise = null;
  });
  return mondayCalculationPromise;
}

async function calculateWithLatestKegCounts() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (!(await flushPendingParAgentStateSync())) return false;
    const calculationVersion = parAgentStateMutationVersion;
    const result = await runKegParAgentAttempt();
    if (calculationVersion === parAgentStateMutationVersion) return result;
    // Counts entered during the calculation stay queued and feed the next run.
  }
  return false;
}

async function runKegParAgentAttempt() {
  if (!parAgentState?.initialized) {
    parAgentMessage = getParAgentStatusMessage();
    renderKegLevels();
    renderWeeklyPlan();
    return false;
  }
  if (parAgentRunning) return false;
  if (parAgentStateSyncTimer || parAgentStateOutbox) {
    const inputsSaved = await flushPendingParAgentStateSync();
    if (!inputsSaved) {
      parAgentError = parAgentError || "Pending Keg Levels inputs could not be saved before the recommendation run.";
      parAgentMessage = parAgentError;
      renderKegLevels();
      renderWeeklyPlan();
      return false;
    }
  }
  parAgentRunning = true;
  parAgentError = "";
  parAgentMessage = "Pulling PMB levels and matching configured taps to the saved Weekly Usage averages...";
  renderKegLevels();
  renderWeeklyPlan();

  try {
    const buildRunRequest = () => ({
        action: "run",
        expectedRevision: parAgentState.revision,
        onHandOverrides: getShareableKegOnHandOverrides(),
        parOverrides: kegParOverrides,
        onDeckOverrides: getShareableKegOnDeckOverrides(),
        settings: getParAgentSettings(),
      });
    let result;
    try {
      result = await requestParAgentState(buildRunRequest(), PAR_AGENT_RUN_REQUEST_TIMEOUT_MS);
    } catch (error) {
      if (error.code !== "KEG_STATE_REVISION_CONFLICT") throw error;

      const latestState = await requestParAgentState();
      applyParAgentState(latestState);
      parAgentMessage = "Keg Levels changed while PMB was refreshing. Using the newest shared counts and finishing the update...";
      renderKegLevels();
      renderWeeklyPlan();
      result = await requestParAgentState(buildRunRequest(), PAR_AGENT_RUN_REQUEST_TIMEOUT_MS);
    }

    applyParAgentState(result);
    parAgentInputsChangedAt = "";
    parAgentError = "";
    parAgentMessage = getParAgentStatusMessage();
    return true;
  } catch (error) {
    parAgentError = error.code === "KEG_STATE_REVISION_CONFLICT"
      ? "Keg Levels changed again while PMB was refreshing. Press Refresh PMB once more."
      : error.message || "Could not run par agent.";
    parAgentMessage = parAgentError;
    return false;
  } finally {
    parAgentRunning = false;
    if (!parAgentError) parAgentMessage = getParAgentStatusMessage();
    renderKegLevels();
    renderWeeklyPlan();
    renderDashboardOverview();
  }
}

async function runWeeklyPlanUpdate() {
  if (weeklyPlanUpdating || parAgentRunning) return false;
  if (getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date())) {
    weeklyPlanRefreshMessage = "This Monday order is locked through Sunday for Thursday delivery. Live keg levels can still refresh without changing the published plan.";
    renderWeeklyPlan();
    return;
  }
  if (!parAgentState?.initialized || !weeklyUsageSharedInitialized || !inventorySharedInitialized) {
    parAgentError = "Complete the shared Keg Levels, Weekly Usage, and Inventory setup before updating the Weekly Plan.";
    weeklyPlanRefreshMessage = parAgentError;
    renderWeeklyPlan();
    return;
  }
  if (!isEasternMonday() && !clean(weeklyPlanOutsideMondayReason)) {
    weeklyPlanRefreshMessage = "Enter a reason before saving this week's snapshot outside Monday.";
    renderWeeklyPlan();
    document.querySelector("#weekly-plan-late-reason")?.focus();
    return;
  }
  weeklyPlanUpdating = true;
  parAgentError = "";
  weeklyPlanRefreshMessage = "Saving and locking this week's plan...";
  renderWeeklyPlan();
  let lockedSuccessfully = false;

  try {
    const replacingRecalledPlan = Boolean(clean(parAgentState?.recommendations?.weeklyPlanRecalledAt));
    if (!getCurrentMondayInventorySnapshot(inventoryHistory, new Date()) || replacingRecalledPlan) {
      const snapshotSaved = await saveInventorySnapshot({ replaceExisting: replacingRecalledPlan });
      if (!snapshotSaved) {
        throw new Error(inventorySharedMessage || "The Monday snapshot could not be saved.");
      }
    }
    const frozenKegPlan = getCurrentMondayKegPlanSnapshot();
    if (!frozenKegPlan) {
      throw new Error("The Monday snapshot does not include verified keg levels, on-hand kegs, and cocktail prep needs.");
    }
    const published = await publishCurrentWeeklyPlanSnapshot();
    if (!published) throw new Error(weeklyPlanRefreshMessage || "Save & Lock Plan could not finish.");

    const summary = parAgentState?.recommendations?.summary || {};
    weeklyPlanRefreshMessage = `Weekly Plan saved and locked for Thursday delivery: ${formatNumber(summary.tapCount || 0)} tap recommendation${toNumber(summary.tapCount) === 1 ? "" : "s"}, including keg levels, on-hand kegs, and cocktail prep, will stay fixed through Sunday.`;
    parAgentError = "";
    lockedSuccessfully = true;
  } catch (error) {
    parAgentError = error.message || "Weekly Plan update failed.";
    weeklyPlanRefreshMessage = `Snapshot save did not finish: ${parAgentError} Your checked counts are kept. Try saving the weekly plan again.`;
  } finally {
    weeklyPlanUpdating = false;
    inventorySharedSaving = inventoryFieldSyncPendingCount > 0 || inventoryFieldSyncTimers.size > 0;
    renderWeeklyPlan();
    if (lockedSuccessfully) openMondayRunStep("orders", "weekly-plan");
  }
  return lockedSuccessfully;
}

async function initializeSharedKegLevelsFromServiceComputer() {
  if (parAgentState?.initialized || !parAgentState) return;
  const count = Object.keys(kegOnHandOverrides).length;
  if (!confirmDashboardAction(
    "Make this browser's Keg Levels choices the official shared version?",
    [
      "Source: the saved keg counts, pars, on-deck selections, and cooler setting in this browser.",
      `${count} backup/on-hand count${count === 1 ? "" : "s"} will be published for all signed-in managers.`,
      "Only continue while using the service computer with the complete current keg setup.",
    ],
    "If you are at home or unsure, cancel and wait until you are back at the service computer.",
  )) return;
  const phrase = window.prompt(`Type ${KEG_LEVELS_SHARED_IMPORT_PHRASE} to confirm this is the service computer.`);
  if (clean(phrase) !== KEG_LEVELS_SHARED_IMPORT_PHRASE) {
    parAgentMessage = "Keg Levels import canceled. Shared Keg Levels remain uninitialized.";
    renderKegLevels();
    return;
  }
  parAgentMessage = "Checking the service-computer connection to Pour My Beer...";
  renderKegLevels();
  try {
    await requirePmbWorkNetworkForServiceImport();
    parAgentMessage = "Importing the service computer's Keg Levels choices...";
    renderKegLevels();
    const result = await requestParAgentState({ action: "initialize", expectedRevision: 0, onHandOverrides: getShareableKegOnHandOverrides(), parOverrides: kegParOverrides, onDeckOverrides: getShareableKegOnDeckOverrides(), settings: getParAgentSettings() });
    applyParAgentState(result);
    parAgentMessage = "Service-computer Keg Levels imported. Counts, pars, on-deck choices, and recommendations are now shared.";
  } catch (error) {
    parAgentMessage = error.code === "KEG_STATE_ALREADY_INITIALIZED"
      ? "Shared Keg Levels was already initialized in another session. Reload to use the official version."
      : `Keg Levels import failed. Nothing was published from this browser: ${error.message}`;
  }
  renderKegLevels();
}

let kegReadRetryTimer = null;

function scheduleKegReadRetry() {
  window.clearTimeout(kegReadRetryTimer);
  kegReadRetryTimer = window.setTimeout(() => {
    kegReadRetryTimer = null;
    if (kegConfigUpdateRunning || unifiedPmbRefreshRunning || kegSyncLoading) {
      scheduleKegReadRetry();
      return;
    }
    void runKegLevelSync();
  }, 30_000);
}

let mondayKegLevelSyncPromise = null;

function runKegLevelSync() {
  if (mondayKegLevelSyncPromise) return mondayKegLevelSyncPromise;
  mondayKegLevelSyncPromise = runKegLevelSyncAttempt().finally(() => {
    mondayKegLevelSyncPromise = null;
  });
  return mondayKegLevelSyncPromise;
}

async function runKegLevelSyncAttempt() {
  if (kegSyncLoading) return false;
  window.clearTimeout(kegReadRetryTimer);
  kegReadRetryTimer = null;
  kegSyncAttempted = true;
  kegSyncLoading = true;
  kegSyncMessage = "Checking Pour My Beer for live keg levels...";
  renderKegLevels();
  renderDashboardOverview();
  let succeeded = false;
  let retryAllowed = true;

  try {
    const { response, result } = await fetchPmbJsonWithRetry({
      // Reading all taps can outlast the short timeout used for pricing calls.
      // Abort each timed-out browser request before starting another attempt.
      fetcher: () => fetch("/api/keg-levels", {
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      }),
      parseResponse: parseJsonResponse,
      timeoutMs: 61_000,
      shouldRetryResult: (result) => result?.stale === true,
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) retryAllowed = false;
      throw new Error(result?.error || "Could not load keg levels.");
    }

    const expectedTapNumbers = kegWallItems.map((item) => item.tapNumber);
    const newerSavedSnapshot = result.stale && Date.parse(pmbCurrentTapSnapshot?.updatedAt) > Date.parse(result.updatedAt)
      ? selectPmbCurrentTapSnapshot({ candidate: pmbCurrentTapSnapshot, expectedTapNumbers }).snapshot
      : null;
    const selection = selectPmbCurrentTapSnapshot({
      candidate: newerSavedSnapshot || result,
      fallback: pmbCurrentTapSnapshot,
      expectedTapNumbers,
    });
    if (selection.source !== "candidate") {
      if (selection.snapshot) applyPmbCurrentTapSnapshot(selection.snapshot);
      throw new Error(selection.issue || "PMB did not return the complete wall.");
    }

    pmbCurrentTapSnapshot = selection.snapshot;
    applyPmbCurrentTapSnapshot(pmbCurrentTapSnapshot);
    kegLiveLevelsStale = Boolean(result.stale);
    kegLiveLevelsError = kegLiveLevelsStale
      ? getPmbConnectionErrorMessage(new Error(result.liveError || "PMB returned saved readings instead of live levels."), "Live keg levels could not be refreshed.")
      : "";
    if (result.coolerEstimate?.available && !kegLiveLevelsStale) await loadParAgentState();
    const partial = Boolean(result.partial);
    const installedOnDeckItems = kegLiveLevelsStale || partial ? [] : reconcileInstalledKegOnDeckProducts();
    if (!kegLiveLevelsStale && !partial) savePmbCurrentTapSnapshot();
    kegSyncMessage = kegLiveLevelsStale
      ? `Last known taps and levels from ${formatUpdatedAt(kegUpdatedAt)}. ${kegLiveLevelsError}`
      : partial
        ? `${formatNumber(result.capturedCount || 0)} live · ${formatNumber(result.unreachableTaps?.length || 0)} need update.`
      : installedOnDeckItems.length
        ? `Found live levels for ${result.items?.length || 0} products. Removed ${installedOnDeckItems.map((entry) => `${entry.name} from On Deck on tap ${entry.tapNumber}`).join(", ")} because ${installedOnDeckItems.length === 1 ? "it is" : "they are"} now connected.`
        : `Found live levels for ${result.items?.length || 0} products.`;
    renderIngredients();
    renderPricing();
    succeeded = !kegLiveLevelsStale && !partial;
  } catch (error) {
    const fallback = selectPmbCurrentTapSnapshot({
      fallback: pmbCurrentTapSnapshot,
      expectedTapNumbers: kegWallItems.map((item) => item.tapNumber),
    });
    if (fallback.snapshot) {
      applyPmbCurrentTapSnapshot(fallback.snapshot);
      kegLiveLevelsStale = true;
    }
    kegLiveLevelsError = getPmbConnectionErrorMessage(error, "Live keg levels could not be refreshed.");
    kegSyncMessage = fallback.snapshot
      ? "PMB unavailable. Showing last complete sync."
      : getPmbConnectionErrorMessage(error, "Could not load live keg levels.");
  } finally {
    kegSyncLoading = false;
    if (!succeeded && retryAllowed) scheduleKegReadRetry();
    renderKegLevels();
    renderWeeklyPlan();
    renderDashboardOverview();
  }
  return succeeded;
}

let tapPricingReadRetryTimer = null;

function scheduleTapPricingReadRetry() {
  window.clearTimeout(tapPricingReadRetryTimer);
  if (dashboardSession.isBlocked()) return;
  tapPricingReadRetryTimer = window.setTimeout(() => {
    tapPricingReadRetryTimer = null;
    if (document.visibilityState !== "visible" || unifiedPmbRefreshRunning || kegConfigUpdateRunning || tapPricingSyncLoading) {
      scheduleTapPricingReadRetry();
      return;
    }
    void runTapPricingSync();
  }, 30_000);
}

let tapPricingReadPromise = null;

async function runTapPricingSync() {
  if (!tapPricingReadPromise) {
    tapPricingReadPromise = runTapPricingSyncAttempt().finally(() => { tapPricingReadPromise = null; });
  }
  return tapPricingReadPromise;
}

async function runTapPricingSyncAttempt() {
  if (tapPricingSyncLoading || dashboardSession.isBlocked()) return false;
  window.clearTimeout(tapPricingReadRetryTimer);
  tapPricingReadRetryTimer = null;
  tapPricingSyncAttempted = true;
  tapPricingSyncLoading = true;
  liveTapPricingMessage = "Checking Pour My Beer for current tap prices...";
  renderPricingSummary();
  renderDashboardOverview();
  let succeeded = false;

  try {
    const { response, result } = await fetchPmbJsonWithRetry({
      fetcher: () => fetch("/api/tap-pricing", { cache: "no-store", signal: AbortSignal.timeout(60_000) }),
      parseResponse: parseJsonResponse,
      timeoutMs: 61_000,
      shouldRetryResult: (result) => result?.stale === true || result?.degraded === true,
    });
    if (!response.ok) {
      throw new Error(result?.error || "Could not load tap pricing.");
    }

    liveTapPriceItems = filterCurrentTapPricingItems(result.items);
    const stalePricing = result.stale === true || result.degraded === true;
    liveTapPricingAssignments = stalePricing ? [] : (result.tapAssignments || []);
    shotPricingCapability = stalePricing
      ? {
          writeAvailable: false,
          code: "PMB_PRICING_STALE",
          message: "Showing saved prices. A fresh PMB connection check is required before editing.",
        }
      : result.portionPricing && typeof result.portionPricing === "object"
      ? result.portionPricing
      : {
          writeAvailable: false,
          code: "PMB_PORTION_SCHEMA_UNVERIFIED",
          message: "PMB did not report a verified shot-pricing write capability. Existing prices remain untouched.",
        };
    kegPricingItems = buildKegPricingCatalog(kegWallItems, getCurrentKegPricingTapItems());
    liveTapPrices = buildLiveTapPriceMap(liveTapPriceItems);
    liveTapPricingUpdatedAt = stalePricing ? "" : clean(result.updatedAt);
    const matchedCount = getActiveRecipes().filter((recipe) => getLiveTapPrice(recipe)).length;
    liveTapPricingMessage = stalePricing
      ? "PMB live verification failed. Showing saved prices; editing is paused."
      : result.portionPricing?.stale
      ? result.portionPricing.dataSource === "saved"
        ? "Current tap prices loaded. Shot prices are using saved values; shot-price editing is paused."
        : "Current tap prices loaded. PMB shot prices could not be refreshed."
      : `Matched ${matchedCount} recipes from Pour My Beer.`;
    renderPricing();
    renderKegLevels();
    renderWeeklyUsage();
    renderRecipes();
    renderOldRecipes();
    renderStats();
    succeeded = !stalePricing;
  } catch (error) {
    liveTapPricingUpdatedAt = "";
    liveTapPricingAssignments = [];
    shotPricingCapability = {
      writeAvailable: false,
      code: "PMB_PRICING_REFRESH_FAILED",
      message: "PMB could not be verified. Displayed prices are read-only until the connection is restored.",
    };
    liveTapPricingMessage = getPmbConnectionErrorMessage(error, "Could not load current tap pricing.");
    renderPricing();
    renderKegLevels();
  } finally {
    tapPricingSyncLoading = false;
    if (!succeeded) scheduleTapPricingReadRetry();
    renderPricingSummary();
    renderDashboardOverview();
  }
  return succeeded;
}

async function runKegConfigUpdate() {
  if (kegConfigUpdateRunning || unifiedPmbRefreshRunning) return;
  if (!confirmDashboardAction(
    "Update the Pour My Beer tap connections?",
    [
      "This temporarily disables all 102 taps for several minutes.",
      "Confirm that no guests are using any of the 102 taps.",
    ],
    "Only continue after all guest taps are clear.",
  )) return;

  kegConfigUpdateRunning = true;
  kegRepairStatus = { message: "Configuring taps. PMB will refresh when the update finishes." };
  kegSyncMessage = "Sending config update to Pour My Beer...";
  renderKegLevels();

  let repairSent = false;
  try {
    const response = await fetch("/api/keg-config-update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledgeTapInterruption: true }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) {
      throw new Error(result?.error || "Could not send config update.");
    }

    repairSent = true;
    const sentAt = new Date().toISOString();
    window.clearTimeout(tapRepairRefreshTimer);
    tapRepairRefreshTimer = null;
    kegSyncMessage = "Configuration update sent. Waiting for all 102 taps to reconnect before refreshing PMB.";
    kegRepairStatus = { message: kegSyncMessage };
    renderKegLevels();
    await waitForPmbTapReadiness({
      expectedTapNumbers: kegWallItems.map((item) => Number(item.tapNumber)),
      sentAt,
      readLevels: async (timeoutMs) => {
        const response = await fetch("/api/keg-levels", {
          cache: "no-store",
          signal: AbortSignal.timeout(timeoutMs),
        });
        const levels = await parseJsonResponse(response);
        if (!response.ok) throw new Error("PMB tap readings are not ready yet.");
        return levels;
      },
      onProgress: (message) => {
        kegRepairStatus = { message };
        kegSyncMessage = message;
        renderKegLevels();
      },
    });
    kegRepairStatus = { message: "All 102 taps are responding. Refreshing PMB now..." };
    kegSyncMessage = kegRepairStatus.message;
    renderKegLevels();
    let refreshed = await runUnifiedPmbRefresh({ afterRepair: true });
    while (!refreshed) {
      kegRepairStatus = { message: "Taps reconnected. Retrying the PMB refresh automatically; no additional repair will be sent." };
      renderKegLevels();
      await new Promise((resolve) => window.setTimeout(resolve, 30_000));
      refreshed = await runUnifiedPmbRefresh({ afterRepair: true });
    }
    kegRepairStatus = refreshed
      ? { message: "Tap repair verified: all 102 taps are responding and PMB has been refreshed.", completedAt: new Date().toISOString() }
      : { message: "All 102 taps responded after the repair, but the full PMB refresh could not be confirmed. Use Refresh PMB to retry; do not repeat the tap repair.", warning: true };
  } catch (error) {
    kegRepairStatus = {
      message: repairSent
        ? error.message || "Repair sent, but tap readiness could not be confirmed. The repair was not repeated."
        : "Tap configuration could not be confirmed. Review the connection message below before retrying.",
      warning: true,
    };
    kegSyncMessage = getPmbConnectionErrorMessage(
      error,
      "Could not send config update.",
      { writeAttempted: true },
    );
  } finally {
    kegConfigUpdateRunning = false;
    renderKegLevels();
    renderWeeklyPlan();
  }
}

function getKegItemKey(item) {
  return item.id || slugify(`${item.wall}-${item.tapNumber}-${item.brand}`);
}

function getKegWallItemByKey(key) {
  return kegWallItems.find((item) => getKegItemKey(item) === key) || null;
}

function getKegOnHandDisplay(item) {
  if (isLiquorOunceTap(toNumber(item?.tapNumber))) return "";
  return String(kegOnHandOverrides[getKegItemKey(item)] ?? "");
}

function getShareableKegOnHandOverrides(overrides = kegOnHandOverrides) {
  const liquorKeys = new Set(
    kegWallItems
      .filter((item) => isLiquorOunceTap(toNumber(item?.tapNumber)))
      .map((item) => getKegItemKey(item)),
  );
  return Object.fromEntries(
    Object.entries(overrides || {}).filter(([key]) => !liquorKeys.has(key)),
  );
}

function getKegParDisplay(item) {
  return String(kegParOverrides[getKegItemKey(item)] ?? "");
}

function getKegOnDeckItem(itemOrKey) {
  const key = typeof itemOrKey === "string" ? itemOrKey : getKegItemKey(itemOrKey);
  const saved = kegOnDeckOverrides[key];
  if (!saved) return null;
  const option = resolveKegOnDeckOption(buildKegOnDeckOptions({
    comingSoonItems, recipes, selected: saved,
  }), saved);
  if (option) {
    return {
      comingSoonId: option.id,
      name: option.name,
      kind: option.kind,
      plu: toNumber(option.plu),
      onHand: String(saved?.onHand ?? ""),
      onHandUnit: normalizeTitle(option.kind) === "liquor" ? "oz" : "keg",
    };
  }
  return typeof saved === "object" && clean(saved.name)
    ? saved
    : null;
}

function getKegOnDeckOptions(itemOrKey) {
  const key = typeof itemOrKey === "string" ? itemOrKey : getKegItemKey(itemOrKey);
  return buildKegOnDeckOptions({
    comingSoonItems: getVisibleComingSoonItems(),
    recipes,
    selected: kegOnDeckOverrides[key],
  });
}

function getShareableKegOnDeckOverrides(overrides = kegOnDeckOverrides) {
  return normalizeKegOnDeckOverrides({ overrides, comingSoonItems, recipes });
}

function clearKegOnDeckIfInstalled(itemOrKey, currentProduct) {
  if (kegLiveLevelsStale || currentProduct?.levelAvailable === false) return null;
  const key = typeof itemOrKey === "string" ? itemOrKey : getKegItemKey(itemOrKey);
  const onDeck = getKegOnDeckItem(key);
  if (!key || !onDeck || !isKegOnDeckProductInstalled(onDeck, currentProduct)) return null;

  // Do not erase the queued count before the shared observer has transferred
  // its remaining backups and recorded the single physical keg deduction.
  const savedDeck = kegOnDeckOverrides[key];
  const isKegStock = normalizeTitle(onDeck.kind) !== "liquor" && onDeck.onHandUnit !== "oz";
  if (isKegStock && (!Number(currentProduct?.plu)
    || Number(savedDeck?.coolerTransferredPlu) !== Number(currentProduct.plu))) return null;

  delete kegOnDeckOverrides[key];
  return onDeck;
}

function reconcileInstalledKegOnDeckProducts() {
  if (!isDashboardSetupReady()) return [];
  const replacedAt = new Date().toISOString();
  const cleared = kegWallItems.flatMap((item) => {
    const liveProduct = getKegLiveRow(item);
    const onDeck = clearKegOnDeckIfInstalled(item, liveProduct);
    return onDeck ? [{ ...onDeck, tapKey: getKegItemKey(item), tapNumber: item.tapNumber, liveProduct }] : [];
  });
  if (!cleared.length) return cleared;

  let comingSoonChanged = false;
  comingSoonItems = comingSoonItems.map((item) => {
    const installed = cleared.find((entry) => entry.comingSoonId === item.id);
    if (!installed || item.replacedAt) return item;
    if (Object.keys(kegOnDeckOverrides).some((key) => getKegOnDeckItem(key)?.comingSoonId === item.id)) return item;
    comingSoonChanged = true;
    return {
      ...item,
      plu: toNumber(installed.liveProduct?.plu) || toNumber(item.plu),
      pmbProductName: clean(installed.liveProduct?.name || installed.liveProduct?.tapProduct) || item.pmbProductName,
      pmbUpdatedAt: replacedAt,
      replaceTapKey: installed.tapKey,
      replacedAt,
    };
  });

  saveKegOnDeckOverrides();
  if (comingSoonChanged) saveComingSoonItems();
  scheduleParAgentStateSync({ immediate: true });
  return cleared;
}

function setKegOnDeckItem(key, comingSoonId) {
  const item = resolveKegOnDeckOption(getKegOnDeckOptions(key), comingSoonId);
  const previous = kegOnDeckOverrides[key];
  if (!key) return;
  if (!item) {
    delete kegOnDeckOverrides[key];
    return;
  }
  // Promote a recovered legacy selection into the shared queue once, so its
  // name, PMB identity, and recipe details have one persistent product record.
  if (!comingSoonItems.some((entry) => entry.id === item.id)) {
    const recipe = recipes.find((entry) => entry.id === item.recipeId);
    const queuedItem = { ...item };
    delete queuedItem.onDeckAssignments;
    upsertComingSoonItem({
      ...(recipe ? buildComingSoonItemFromRecipe(recipe) : {}),
      ...queuedItem,
      createdAt: item.createdAt || new Date().toISOString(),
    });
  }
  kegOnDeckOverrides[key] = {
    comingSoonId: item.id,
    name: item.name,
    kind: item.kind,
    plu: toNumber(item.plu),
    onHand: previous?.comingSoonId === item.id ? String(previous.onHand ?? "") : "",
    onHandUnit: normalizeTitle(item.kind) === "liquor" ? "oz" : "keg",
    updatedAt: new Date().toISOString(),
  };
}

function getKegNeedCalculation(item) {
  const liveRow = getKegLiveRow(item);
  const displayBrand = getKegDisplayBrand(item, liveRow);
  const currentName = liveRow?.name || liveRow?.tapProduct || displayBrand;
  const placeholder = isPricingPlaceholder(currentName);
  const liveFraction = placeholder ? 0 : getKegCurrentFraction(item, liveRow);
  if (liveFraction === null) return null;
  const usageItem = getWeeklyUsageForKegItem(item, displayBrand);
  const recentUsage = getSixWeekUsage(usageItem || {});
  if (isLiquorOunceTap(toNumber(item.tapNumber))) {
    if (placeholder && isPricingPlaceholder(displayBrand)) return null;
    const currentOunces = placeholder ? 0 : getKegCurrentLevelOz(liveRow, item);
    const productName = normalizeIngredientAlias(normalizeLiquorTapProductName(displayBrand));
    const ingredientId = slugify(productName);
    const inventoryItem = inventoryItems.find((candidate) => normalizeIngredientAlias(candidate.name) === productName);
    const bottleSize = toNumber(priceOverrides[ingredientId]?.bottleOz)
      || toNumber(inventoryItem?.bottleOz)
      || toNumber(getVendorMapping(ingredientId)?.bottleOz);
    if (!recentUsage.sampleWeeks || currentOunces == null || !bottleSize) return null;
    const averageOunces = usageItem?.displayUnit === "oz"
      ? recentUsage.average
      : recentUsage.average * getKegFullOunces(liveRow, item);
    const onHandBottles = inventoryItem
      ? toNumber(inventoryOnHandOverrides[inventoryItem.id] ?? inventoryItem.onHandDisplay)
      : 0;
    return buildOperationalRecommendation({
      kind: "liquor",
      averageUsage: averageOunces,
      reserve: 100,
      bottleSize,
      position: buildInventoryPosition({ connected: currentOunces, onHand: onHandBottles * bottleSize }),
    });
  }

  const onDeck = getKegOnDeckItem(item);
  const intendedCocktailName = clean(onDeck?.name || item.brand || item.tapProduct);
  const isComingSoonCocktail = placeholder
    && intendedCocktailName
    && !isPricingPlaceholder(intendedCocktailName)
    && (normalizeTitle(item.type) === "cocktail"
      || ["recipe", "cocktail"].includes(normalizeTitle(onDeck?.kind)));
  if (isComingSoonCocktail) {
    return buildStockGapRecommendation({
      targetStock: 1,
      position: buildInventoryPosition(onDeck
        ? { onDeck: toNumber(onDeck.onHand) }
        : { onHand: toNumber(getKegOnHandDisplay(item)) }),
    });
  }

  const orderProductName = onDeck?.name && !isPricingPlaceholder(onDeck.name)
    ? onDeck.name
    : placeholder ? getTapOrderProductName({ ...item, name: currentName }, usageItem, onDeck) : currentName;
  if (placeholder && !orderProductName) return null;

  const fullOunces = placeholder
    ? getKegSizeOverrideOz(usageItem) || STANDARD_BEER_KEG_OZ
    : getKegFullOunces(liveRow, item);
  const peakUsage = getEightWeekPeakUsage(usageItem || {}, new Date(), fullOunces, {
    kind: normalizeTitle(item.type) === "cocktail" ? "cocktail" : "beer",
    tapNumber: item.tapNumber,
    wall: item.wall,
    productName: orderProductName,
  });
  if (!peakUsage.sampleWeeks) return null;
  const bufferedTarget = peakUsage.targetStock;
  const position = buildInventoryPosition({
    connected: liveFraction,
    onHand: toNumber(getKegOnHandDisplay(item)),
    onDeck: onDeck && normalizeTitle(onDeck.kind) !== "liquor" && onDeck.onHandUnit !== "oz"
      ? toNumber(onDeck.onHand) : 0,
  });
  return {
    ...buildStockGapRecommendation({ targetStock: bufferedTarget, position }),
    reserveKegs: peakUsage.reserveKegs,
    reserveReason: peakUsage.reserveReason,
    ...(peakUsage.busyWeek ? { peakUsage } : {}),
  };
}

function getKegNeed(item) {
  return getKegNeedCalculation(item)?.orderQuantity ?? null;
}

function renderKegNeedCell(item, need) {
  const liveRow = getKegLiveRow(item);
  const displayBrand = getKegDisplayBrand(item, liveRow);
  const usageItem = getWeeklyUsageForKegItem(item, displayBrand);
  const calculation = getKegNeedCalculation(item);
  const unit = isLiquorOunceTap(toNumber(item.tapNumber)) ? "oz" : "kegs";
  const placeholder = isPricingPlaceholder(liveRow?.name || liveRow?.tapProduct || displayBrand);
  const fullOunces = placeholder
    ? getKegSizeOverrideOz(usageItem) || STANDARD_BEER_KEG_OZ
    : getKegFullOunces(liveRow, item);
  const peakUsage = calculation?.peakUsage ?? getEightWeekPeakUsage(usageItem || {}, new Date(), fullOunces);
  const usage = unit === "kegs"
    ? peakUsage
    : getSixWeekUsage(usageItem || {});
  const usageUnit = unit === "kegs" ? "kegs" : usageItem?.displayUnit === "oz" ? "oz" : "kegs";
  return `<details class="tap-product-detail tap-order-detail">
    <summary aria-label="Order calculation for ${escapeHtml(displayBrand)}">${renderKegNeedValue(item, need)}</summary>
    <div class="tap-product-detail__body">
      <span class="tap-product-detail__label">Avg</span>
      <strong>${usage.sampleWeeks ? `${formatNumber(usage.average)} ${usageUnit}` : "Not available"}</strong>
      <span class="tap-product-detail__label">8-week high</span>
      <strong>${peakUsage.sampleWeeks && (unit === "kegs" || fullOunces > 0) ? `${formatNumber(unit === "oz" ? peakUsage.peak * fullOunces : peakUsage.peak)} ${unit}` : "Not available"}</strong>
      ${peakUsage.busyWeek ? `
        <span class="tap-product-detail__label">Dec 14 busy week</span>
        <strong>+${formatNumber(peakUsage.busyWeek.extraKegs)} kegs</strong>
        <span class="tap-product-detail__label">Dec 21–24</span>
        <strong>+${formatNumber(peakUsage.busyWeek.nextWeekKegs)} kegs</strong>
      ` : ""}
      <span class="tap-product-detail__label">Need at least</span>
      <strong>${calculation ? `${formatNumber(calculation.targetStock)} ${unit}` : "Not available"}</strong>
      ${calculation?.reserveKegs === 1 || peakUsage.busyWeek ? `<span class="tap-product-detail__label">Backup reserve</span><strong>${escapeHtml(calculation.reserveReason)}</strong>` : ""}
    </div>
  </details>`;
}

function renderKegNeedValue(item, need) {
  const recommendation = getParAgentRecommendation(item);
  if (need === null) {
    return '<span class="inventory-order-zero" title="Live level or usage target unavailable">-</span>';
  }
  if (!(need > 0)) return '<span class="inventory-order-zero">0</span>';
  const onDeck = getKegOnDeckItem(item);
  const orderProductName = getCanonicalProductDisplayName(
    recommendation?.orderProductName || onDeck?.name || item.brand || item.tapProduct
      || getKegDisplayBrand(item, getKegLiveRow(item)),
  );
  if (isLiquorOunceTap(toNumber(item.tapNumber))) {
    return `<span class="inventory-order-value">Order ${formatNumber(need)} bottle${need === 1 ? "" : "s"}</span>`;
  }
  const actionLabel = recommendation?.actionType === "make"
    || (!recommendation && (normalizeTitle(item.type) === "cocktail"
      || ["recipe", "cocktail"].includes(normalizeTitle(onDeck?.kind)))) ? "Make" : "Order";
  return `<span class="inventory-order-value" title="${escapeHtml(orderProductName)}">${actionLabel} ${formatNumber(need)}</span>`;
}

function getKegLiveRow(item) {
  const row = kegTemplateAssignments.get(getKegItemKey(item)) || null;
  if (!row) return row;
  // Older responses accepted an all-zero, unconfigured controller payload.
  // Do not promote those cached readings to confirmed empty kegs.
  const livePmbZero = !kegLiveLevelsStale
    && row.levelAvailable === true
    && row.rawPercent === 0
    && row.fillLevelPercent === 0
    && Number(row.rawKegSize) > 0
    && row.rawKegSizeDp != null
    && row.rawKegSizeDp !== ""
    && Number.isInteger(Number(row.rawKegSizeDp))
    && Number(row.rawKegSizeDp) >= 0
    && Number(row.rawKegSizeDp) <= 6
    && !row.lastKnownAt
    && !row.levelError
    && toNumber(row.deviceId) > 0
    && toNumber(row.lineNum) > 0
    && toNumber(row.tapNumber) === toNumber(item.tapNumber);
  const levelState = classifyPmbLevelState({
    levelAvailable: row.levelAvailable,
    levelPercent: row.fillLevelPercent,
    stale: row.stale === true,
    zeroVerified: row.zeroVerified === true || livePmbZero,
  });
  if (levelState.usable) return row;
  return {
    ...row,
    levelAvailable: false,
    fillLevelPercent: null,
    rawPercent: null,
    levelIssue: levelState.reason,
  };
}

function getDefaultKegLevelSize(item) {
  if (isLiquorOunceTap(toNumber(item?.tapNumber))) return 500;
  if (normalizeTitle(item?.type) === "cocktail") {
    return getCocktailRecipeYieldOz(item) || STANDARD_COCKTAIL_KEG_OZ;
  }
  return getDefaultKegSizeOz(item);
}

function normalizeKegProductName(value) {
  return clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .replace(/\)\s*(\d)\s*$/g, " $1")
    .replace(/([A-Za-z])(\d)$/g, "$1 $2")
    .replace(/[()]/g, " ")
    .replace(/\b(cognac|rum|tequila|vodka|whiskey|bourbon|beer|lager|blonde|ipa|wheat|import|stout|sour|cider|seltzer|seasonal|strong ale|shots|cocktail)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function buildKegLiveLevelMap(items) {
  const map = new Map();

  items.forEach((item) => {
    const tapNumber = toNumber(item.tapNumber);
    if (tapNumber) {
      map.set(`tap:${tapNumber}`, item);
    }
    const aliases = getKegNameAliases(item.name);
    aliases.forEach((alias) => {
      if (alias && !map.has(alias)) {
        map.set(alias, item);
      }
    });
  });

  return map;
}

function buildKegDeviceLevelsMap(rawDeviceLevels) {
  return new Map(
    Object.entries(rawDeviceLevels).map(([deviceId, levels]) => [
      String(deviceId),
      Array.isArray(levels) ? levels.slice().sort((a, b) => a.lineNum - b.lineNum) : [],
    ]),
  );
}

function applyPmbCurrentTapSnapshot(snapshot) {
  kegLiveLevels = buildKegLiveLevelMap(snapshot?.items || []);
  kegDeviceLevels = buildKegDeviceLevelsMap(snapshot?.deviceLevels || {});
  kegTemplateAssignments = buildKegTemplateAssignments();
  kegPricingItems = buildKegPricingCatalog(kegWallItems, getCurrentKegPricingTapItems());
  kegUpdatedAt = snapshot?.updatedAt || "";
}

function buildKegTemplateAssignments() {
  const assignments = new Map();
  kegWallItems.forEach((item) => {
    const matchedProduct = getNamedKegProduct(item);
    if (!matchedProduct) return;
    assignments.set(getKegItemKey(item), matchedProduct);
  });

  return assignments;
}

function getNamedKegProduct(item) {
  return kegLiveLevels.get(`tap:${toNumber(item.tapNumber)}`) || null;
}

function getKegNameAliases(name) {
  const raw = clean(name);
  const aliases = new Set();
  const normalized = normalizeKegProductName(raw);
  if (normalized) aliases.add(normalized);

  const withoutWallNumber = raw.replace(/\s+\d+$/, "").trim();
  const normalizedWithoutWall = normalizeKegProductName(withoutWallNumber);
  if (normalizedWithoutWall) aliases.add(normalizedWithoutWall);

  const withoutParenthetical = raw.replace(/\(([^)]+)\)/g, " $1 ").trim();
  const normalizedWithoutParen = normalizeKegProductName(withoutParenthetical);
  if (normalizedWithoutParen) aliases.add(normalizedWithoutParen);

  const compact = normalizeKegProductName(
    raw.replace(/\(([^)]+)\)/g, " ").replace(/\s+\d+$/, "").trim(),
  );
  if (compact) aliases.add(compact);

  if (/gin\s*&?\s*juice/i.test(raw) && /bombay sapphire/i.test(raw)) {
    aliases.add(normalizeKegProductName(raw.replace(/bombay sapphire/gi, "bombay")));
  }

  if (/gin\s*&?\s*juice/i.test(raw) && /\bbombay\b/i.test(raw)) {
    aliases.add(normalizeKegProductName(raw.replace(/\bbombay\b/gi, "bombay sapphire")));
  }

  return [...aliases];
}

function isLiquorOunceTap(tapNumber) {
  return (tapNumber >= 1 && tapNumber <= 20) || (tapNumber >= 83 && tapNumber <= 92);
}

function getKegFullOunces(liveRow, item = null) {
  if (!liveRow) return null;
  const knownBeerKegOz = getKegSizeOverrideOz(liveRow) || getKegSizeOverrideOz(item);
  if (knownBeerKegOz) return knownBeerKegOz;
  return getCocktailAwareKegFullOunces(
    liveRow,
    item,
    item ? getDefaultKegLevelSize(item) : 0,
  ) || null;
}

function getKegCurrentLevelOz(liveRow, item = null) {
  if (!liveRow || liveRow.levelAvailable === false) return null;
  const rawPercentValue = liveRow.rawPercent;
  if (rawPercentValue == null || String(rawPercentValue).trim() === "") return null;
  const rawPercent = Number(rawPercentValue);
  const fullOunces = getKegFullOunces(liveRow, item);
  if (!Number.isFinite(rawPercent) || rawPercent < 0 || !fullOunces) return null;

  const currentOunces = (rawPercent / 10000) * fullOunces;
  return Number.isFinite(currentOunces) ? currentOunces : null;
}

function formatKegCurrentLevel(item, liveRow) {
  if (!liveRow || liveRow.levelAvailable === false) return "PMB sync issue";
  const reportedPercent = liveRow.fillLevelPercent;
  if (reportedPercent == null || String(reportedPercent).trim() === "" || !Number.isFinite(Number(reportedPercent))) {
    return "Unknown";
  }
  if (isLiquorOunceTap(toNumber(item?.tapNumber))) {
    const currentOunces = getKegCurrentLevelOz(liveRow, item);
    if (!Number.isFinite(currentOunces)) return "Unknown";
    return `${formatNumber(currentOunces)} oz${liveRow.levelAvailable === false ? " · Update" : ""}`;
  }
  return `${formatKegLevelPercent(liveRow.fillLevelPercent)}${liveRow.levelAvailable === false ? " · Update" : ""}`;
}

function getKegCurrentFraction(item, liveRow) {
  if (!liveRow || liveRow.levelAvailable === false) return null;
  if (isLiquorOunceTap(toNumber(item?.tapNumber))) {
    const currentOunces = getKegCurrentLevelOz(liveRow, item);
    const fullOunces = getKegFullOunces(liveRow, item);
    return Number.isFinite(currentOunces) && fullOunces ? currentOunces / fullOunces : null;
  }
  const rawPercent = liveRow.fillLevelPercent;
  if (rawPercent == null || String(rawPercent).trim() === "") return null;
  const percent = Number(rawPercent);
  return Number.isFinite(percent) && percent >= 0 ? percent / 100 : null;
}

function getKegCurrentValueBreakdown(item, liveRow) {
  const replacement = tapReplacementOverrides[getKegItemKey(item)];
  const onHandKegs = toNumber(getKegOnHandDisplay(item));
  if (replacement?.comingSoonId) {
    const comingSoonItem = comingSoonItems.find((entry) => entry.id === replacement.comingSoonId);
    const replacementCost = toNumber(comingSoonItem?.batchCost || comingSoonItem?.kegCost);
    const fraction = getKegCurrentFraction(item, liveRow);
    if (replacementCost) {
      return {
        connectedValue: replacementCost * (fraction || 0),
        backupValue: replacementCost * onHandKegs,
      };
    }
  }

  const displayBrand = getKegDisplayBrand(item, liveRow);
  const currentOunces = getKegCurrentLevelOz(liveRow, item);
  const fullOunces = getKegFullOunces(liveRow, item) || getDefaultKegLevelSize(item);
  const costPerOz = getKegWallPricing(item, displayBrand).costPerOz;
  if (!costPerOz) return { connectedValue: 0, backupValue: 0 };
  return {
    connectedValue: Number.isFinite(currentOunces) && currentOunces ? currentOunces * costPerOz : 0,
    backupValue: onHandKegs && fullOunces ? onHandKegs * fullOunces * costPerOz : 0,
  };
}

function getKegCurrentValue(item, liveRow) {
  const values = getKegCurrentValueBreakdown(item, liveRow);
  return values.connectedValue + values.backupValue;
}

function getKegOnDeckInventoryValue(item, onDeck = getKegOnDeckItem(item)) {
  const onHandAmount = toNumber(onDeck?.onHand);
  if (!onDeck || onHandAmount <= 0) return 0;

  const comingSoonItem = comingSoonItems.find((entry) => entry.id === onDeck.comingSoonId) || {};
  const kind = normalizeTitle(onDeck.kind || comingSoonItem.kind);

  if (kind === "liquor") {
    const mappedLiquor = customLiquorTaps.find((entry) => (
      normalizeKegProductName(entry.name) === normalizeKegProductName(onDeck.name)
    )) || {};
    const bottleCost = toNumber(comingSoonItem.bottleCost || mappedLiquor.bottleCost);
    const bottleOz = toNumber(comingSoonItem.bottleOz || mappedLiquor.bottleOz);
    const mappedCostPerOz = getMappedIngredientUnitCost(onDeck.name);
    const costPerOz = bottleCost && bottleOz ? bottleCost / bottleOz : mappedCostPerOz;
    return costPerOz > 0 ? costPerOz * onHandAmount : 0;
  }

  const directCost = toNumber(comingSoonItem.batchCost || comingSoonItem.kegCost);
  if (directCost > 0) return directCost * onHandAmount;

  if (kind === "recipe") {
    const recipe = recipes.find((entry) => entry.id === (comingSoonItem.recipeId || onDeck.comingSoonId?.replace(/^recipe:/, "")));
    const batchCost = recipe ? toNumber(getRecipeTotals(recipe).cost) : 0;
    return batchCost * onHandAmount;
  }

  const pricingItem = findKegPricingItem(onDeck.name);
  const costPerOz = pricingItem ? getKegCatalogUnitCost(pricingItem) : 0;
  const kegOz = toNumber(comingSoonItem.kegOz) || toNumber(pricingItem?.kegOz) || getDefaultKegSizeOz(item);
  return costPerOz && kegOz ? costPerOz * kegOz * onHandAmount : 0;
}

function findKegPricingItem(name) {
  const key = getKegPricingKey(name);
  return kegPricingItems.find((entry) => entry.id === key) || null;
}

function getKegPricingItem(idOrName) {
  const key = String(idOrName || "").trim();
  if (!key) return null;
  return kegPricingItems.find((entry) => entry.id === key) || findKegPricingItem(key);
}

function getKegRowTypeClass(item) {
  if (isLiquorOunceTap(toNumber(item.tapNumber))) return "keg-row--liquor";
  if (normalizeTitle(item.type) === "cocktail") return "keg-row--cocktail";
  return "keg-row--beer";
}

function formatKegLevelPercent(value) {
  if (!Number.isFinite(value)) return "—";
  return `${formatNumber(value)}%`;
}

function getKegLevelClass(value) {
  if (!Number.isFinite(value)) return "keg-level-unknown";
  if (value <= 15) return "keg-level-critical";
  if (value <= 30) return "keg-level-low";
  return "keg-level-ok";
}

async function requestSharedInventory(body = null) {
  const { response, result } = await requestOperationalSharedJson("/api/inventory-state", {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json", Accept: "application/json" } : { Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }, SHARED_HISTORY_REQUEST_TIMEOUT_MS);
  if (!response.ok) {
    const error = new Error(result.error || `Shared inventory request failed (${response.status}).`);
    error.code = result.code || "INVENTORY_STATE_ERROR";
    error.status = response.status;
    error.currentRevision = result.currentRevision;
    throw error;
  }
  return result;
}

function loadInventoryFieldOutbox() {
  try {
    return normalizeOperationalOutboxMap(JSON.parse(localStorage.getItem(INVENTORY_FIELD_OUTBOX_STORAGE_KEY) || "{}"));
  } catch {
    return {};
  }
}

function loadInventoryActionOutbox() {
  try {
    return normalizeOperationalOutboxList(JSON.parse(localStorage.getItem(INVENTORY_ACTION_OUTBOX_STORAGE_KEY) || "[]"));
  } catch {
    return [];
  }
}

function saveInventoryActionOutbox() {
  try {
    if (inventoryActionOutbox.length) {
      localStorage.setItem(INVENTORY_ACTION_OUTBOX_STORAGE_KEY, JSON.stringify(inventoryActionOutbox));
    } else {
      localStorage.removeItem(INVENTORY_ACTION_OUTBOX_STORAGE_KEY);
    }
    inventoryActionOutboxDurable = true;
    return true;
  } catch {
    inventoryActionOutboxDurable = false;
    inventorySharedSaveError = "This browser could not preserve pending Inventory recovery operations. Keep this page open and do not order from the plan.";
    return false;
  }
}

function nextInventoryOutboxClientOrder() {
  inventoryOutboxClientOrder = Math.max(Date.now(), inventoryOutboxClientOrder + 1);
  return inventoryOutboxClientOrder;
}

function stageInventoryActionOutbox(payload, options = {}) {
  const capturedRevision = payload.action === "save-snapshot" && payload.reliableCapture === true
    ? payload.snapshotBaseState?.revision : undefined;
  const entry = createOperationalOutboxEntry({
    baseRevision: capturedRevision ?? inventorySharedRevision,
    payload: {
      ...payload,
      countedAt: new Date().toISOString(),
      recoveryOptions: {
        applyState: options.applyState !== false,
        rebuild: options.rebuild === true,
        successMessage: clean(options.successMessage) || "Shared inventory saved.",
      },
    },
    updatedAt: new Date().toISOString(),
    clientOrder: nextInventoryOutboxClientOrder(),
  });
  if (!entry) return null;
  if (entry.payload.action === "save-snapshot" && !clean(entry.payload.captureId)) {
    // This survives an uncertain response and lets the server recognize that a
    // retry is the same snapshot write, not a competing inventory change.
    entry.payload.captureId = entry.id;
  }
  inventoryActionOutbox.push(entry);
  saveInventoryActionOutbox();
  return entry;
}

function saveInventoryFieldOutbox() {
  try {
    if (Object.keys(inventoryFieldOutbox).length) {
      localStorage.setItem(INVENTORY_FIELD_OUTBOX_STORAGE_KEY, JSON.stringify(inventoryFieldOutbox));
    } else {
      localStorage.removeItem(INVENTORY_FIELD_OUTBOX_STORAGE_KEY);
    }
    inventoryFieldOutboxDurable = true;
    return true;
  } catch {
    inventoryFieldOutboxDurable = false;
    inventorySharedSaveError = "This browser could not preserve pending Inventory recovery operations. Keep this page open and do not order from the plan.";
    return false;
  }
}

function stageInventoryFieldOutbox(key, payload) {
  const prior = inventoryFieldOutbox[key];
  const entry = createOperationalOutboxEntry({
    baseRevision: prior?.baseRevision ?? inventorySharedRevision,
    payload: { ...payload, countedAt: new Date().toISOString() },
    updatedAt: new Date().toISOString(),
    clientOrder: nextInventoryOutboxClientOrder(),
  });
  if (!entry) return null;
  inventoryFieldOutbox[key] = {
    ...entry,
    ...(prior?.conflict ? {
      conflict: true,
      currentRevision: prior.currentRevision,
      lastError: prior.lastError,
    } : {}),
  };
  saveInventoryFieldOutbox();
  return inventoryFieldOutbox[key];
}

function stageInventoryFieldBatchOutbox() {
  const pendingFields = Object.entries(inventoryFieldOutbox)
    .map(([key, entry]) => ({ key, entry: normalizeOperationalOutboxEntry(entry) }));
  if (!pendingFields.length
    || inventoryActionOutbox.length
    || inventoryQueuedFieldKeys.size
    || inventoryQueuedActionIds.size
    || inventoryFieldSyncPendingCount > 0
    || pendingFields.some(({ entry }) => !entry || entry.conflict)) return null;
  const changes = pendingFields.map(({ entry }) => ({
    id: clean(entry.payload.id),
    field: clean(entry.payload.field),
    value: clean(entry.payload.value),
    countedAt: entry.payload.countedAt || entry.updatedAt,
  }));
  if (changes.some((change) => !change.id || !["onHand", "par"].includes(change.field))) return null;
  const entry = createOperationalOutboxEntry({
    baseRevision: inventorySharedRevision,
    payload: {
      action: "batch-update-fields",
      source: "field-auto-save",
      changes,
      countedAt: new Date().toISOString(),
      recoveryOptions: {
        applyState: true,
        rebuild: true,
        successMessage: "Shared inventory saved.",
      },
    },
    updatedAt: new Date().toISOString(),
    clientOrder: Math.min(...pendingFields.map(({ entry: pending }) => pending.clientOrder)),
  });
  if (!entry) return null;

  // Persist the combined operation before removing its individual recovery
  // entries so a browser interruption can never discard an entered count.
  inventoryActionOutbox.push(entry);
  if (!saveInventoryActionOutbox()) {
    inventoryActionOutbox = inventoryActionOutbox.filter((candidate) => candidate.id !== entry.id);
    return null;
  }
  const previousFields = inventoryFieldOutbox;
  inventoryFieldOutbox = {};
  if (!saveInventoryFieldOutbox()) {
    inventoryFieldOutbox = previousFields;
    inventoryActionOutbox = inventoryActionOutbox.filter((candidate) => candidate.id !== entry.id);
    saveInventoryActionOutbox();
    return null;
  }
  return entry;
}

function overlayInventoryFieldOutbox() {
  Object.values(inventoryFieldOutbox).forEach((entry) => {
    const payload = entry?.payload || {};
    const id = clean(payload.id);
    if (!id || !["onHand", "par"].includes(payload.field)) return;
    const target = payload.field === "par" ? inventoryParOverrides : inventoryOnHandOverrides;
    const value = clean(payload.value);
    if (value === "") delete target[id];
    else target[id] = value;
  });
  saveInventoryOnHandOverrides();
  saveInventoryParOverrides();
}

function getPendingInventoryOperations() {
  return [
    ...Object.entries(inventoryFieldOutbox).map(([key, entry]) => ({ kind: "field", key, entry })),
    ...inventoryActionOutbox.map((entry) => ({ kind: "action", key: entry.id, entry })),
  ].sort((left, right) => (
    left.entry.clientOrder - right.entry.clientOrder
    || left.entry.updatedAt.localeCompare(right.entry.updatedAt)
    || left.entry.id.localeCompare(right.entry.id)
  ));
}

function canAutoRecoverInventoryOperation(kind, entry, currentRevision) {
  const action = clean(entry?.payload?.action);
  return kind === "field"
    || action === "batch-update-fields"
    || action === "reorder-items"
    || canSafelyRetryOperationalOutbox(entry, currentRevision);
}

function hasEarlierFailedInventoryOperation(entry) {
  return getPendingInventoryOperations().some(({ entry: candidate }) => (
    candidate.clientOrder < entry.clientOrder
    && (candidate.conflict || Boolean(candidate.lastError))
  ));
}

function applyPendingInventoryActionLocally(payload) {
  if (!payload || typeof payload !== "object") return;
  switch (payload.action) {
    case "upsert-custom": {
      const item = payload.item;
      if (!item?.id) return;
      customInventoryItems = [...customInventoryItems.filter((entry) => entry.id !== item.id), { ...item }];
      if (clean(item.onHandDisplay) === "") delete inventoryOnHandOverrides[item.id];
      else inventoryOnHandOverrides[item.id] = clean(item.onHandDisplay);
      if (clean(item.parDisplay) === "") delete inventoryParOverrides[item.id];
      else inventoryParOverrides[item.id] = clean(item.parDisplay);
      break;
    }
    case "delete-custom":
      customInventoryItems = customInventoryItems.filter((item) => item.id !== payload.id);
      inventoryItemOrder = inventoryItemOrder.filter((id) => id !== payload.id);
      delete inventoryOnHandOverrides[payload.id];
      delete inventoryParOverrides[payload.id];
      break;
    case "reorder-items":
      inventoryItemOrder = Array.isArray(payload.itemOrder) ? [...new Set(payload.itemOrder)] : inventoryItemOrder;
      if (payload.movedItem) applyInventoryCabinetMove(payload.movedItem);
      break;
    case "batch-update-fields": {
      (Array.isArray(payload.changes) ? payload.changes : []).forEach((change) => {
        const target = change.field === "par" ? inventoryParOverrides : inventoryOnHandOverrides;
        if (!change.id || !["onHand", "par"].includes(change.field)) return;
        const value = clean(change.value);
        if (value === "") delete target[change.id];
        else target[change.id] = value;
      });
      break;
    }
    case "restore-snapshot": {
      const snapshot = inventoryHistory.find((entry) => entry.id === payload.id);
      if (!snapshot) return;
      inventoryOnHandOverrides = {};
      inventoryParOverrides = {};
      snapshot.items.forEach((item) => {
        const id = clean(item.id) || slugify(item.name);
        if (id && clean(item.onHandDisplay) !== "") inventoryOnHandOverrides[id] = clean(item.onHandDisplay);
        if (id && clean(item.parDisplay) !== "") inventoryParOverrides[id] = clean(item.parDisplay);
      });
      break;
    }
    case "delete-snapshot":
      inventoryHistory = inventoryHistory.filter((snapshot) => snapshot.id !== payload.id);
      break;
    case "save-snapshot":
      // The server owns the canonical snapshot id, week, and timestamp. The exact
      // payload remains durable and visible as pending until its revision-bound save finishes.
      break;
    default:
      break;
  }
}

function overlayInventoryOutboxes() {
  getPendingInventoryOperations().forEach(({ kind, entry }) => {
    if (kind === "action") applyPendingInventoryActionLocally(entry.payload);
    else {
      const payload = entry.payload || {};
      const target = payload.field === "par" ? inventoryParOverrides : inventoryOnHandOverrides;
      const value = clean(payload.value);
      if (!payload.id || !["onHand", "par"].includes(payload.field)) return;
      if (value === "") delete target[payload.id];
      else target[payload.id] = value;
    }
  });
  saveInventoryOnHandOverrides();
  saveInventoryParOverrides();
  saveCustomInventoryItems();
  saveInventoryItemOrder();
  saveInventoryHistory();
  if (inventorySourceRows.length) {
    inventoryItems = mergeCustomInventoryItems(parseInventory(inventorySourceRows));
    syncInventoryItemCatalogLinks();
  }
}

function markInventoryOutboxConflicts(currentRevision, message = "") {
  inventoryFieldOutbox = Object.fromEntries(Object.entries(inventoryFieldOutbox).map(([key, entry]) => [
    key,
    markOperationalOutboxFailure(entry, {
      conflict: true,
      currentRevision,
      message: message || `Shared Inventory is now revision ${currentRevision}, but this pending change was based on revision ${entry.baseRevision}.`,
    }),
  ]));
  saveInventoryFieldOutbox();
  inventoryActionOutbox = inventoryActionOutbox.map((entry) => markOperationalOutboxFailure(entry, {
    conflict: true,
    currentRevision,
    message: message || `Shared Inventory is now revision ${currentRevision}, but this pending ${entry.payload.action} operation was based on revision ${entry.baseRevision}.`,
  }));
  saveInventoryActionOutbox();
}

async function loadSharedInventoryState() {
  try {
    const state = await requestSharedInventory();
    inventorySharedProvisioned = true;
    inventorySharedInitialized = Boolean(state.initialized);
    inventorySharedRevision = Number(state.revision) || 0;
    if (state.initialized) {
      applySharedInventoryState(state);
      if (getPendingInventoryOperations().length) {
        overlayInventoryOutboxes();
        if (!await retireRejectedInventorySnapshots()) return;
        if (!getPendingInventoryOperations().length) {
          inventorySharedSaveError = "";
          inventorySharedMessage = "The outdated snapshot attempt was backed up. Current inventory counts are preserved.";
          return;
        }
        const safeToRetry = getPendingInventoryOperations().every(({ kind, entry }) => (
          canAutoRecoverInventoryOperation(kind, entry, state.revision)
        ));
        if (safeToRetry) {
          inventoryFieldOutbox = Object.fromEntries(Object.entries(inventoryFieldOutbox).map(([key, entry]) => [
            key,
            markOperationalOutboxFailure(entry),
          ]));
          saveInventoryFieldOutbox();
          inventoryActionOutbox = inventoryActionOutbox.map((entry) => markOperationalOutboxFailure(entry));
          saveInventoryActionOutbox();
          inventorySharedMessage = "Recovering Inventory changes that did not finish saving...";
          const recovered = await flushPendingInventorySyncs();
          if (recovered) {
            inventorySharedSaveError = "";
            inventorySharedMessage = "Recovered and saved pending Inventory changes.";
            return;
          }
        } else {
          markInventoryOutboxConflicts(state.revision);
          const pending = getPendingInventoryOperations();
          if (pending.every(({ kind, entry }) => kind === "action" && entry.payload.action === "save-snapshot")
            && inventoryFieldSyncPendingCount === 0
            && inventorySnapshotInputsMatch(getLocalInventorySnapshotInputs(), state.current)) {
            await reconcileInventorySnapshotConflict();
            if (!getPendingInventoryOperations().length) return;
          }
        }
        const pendingEntry = getPendingInventoryOperations()[0]?.entry;
        inventorySharedSaveError = pendingEntry?.lastError || "Pending Inventory recovery needs review.";
        inventorySharedMessage = pendingEntry?.conflict
          ? `Inventory conflict: this browser restored unsynced field values from revision ${pendingEntry.baseRevision} instead of overwriting them with shared revision ${pendingEntry.currentRevision}. Review them against the shared version before publishing.`
          : `Inventory recovery is still pending. This browser restored unsynced field values from revision ${pendingEntry?.baseRevision}; ordering remains blocked until they save successfully.`;
        return;
      }
      inventorySharedSaveError = "";
      inventorySharedMessage = "";
    } else {
      inventorySharedMessage = "Setup needed: import inventory only from the service computer. Until then, changes stay on this device.";
    }
  } catch (error) {
    inventorySharedProvisioned = false;
    if (getPendingInventoryOperations().length) {
      overlayInventoryOutboxes();
      inventorySharedInitialized = true;
      inventorySharedRevision = Math.min(...getPendingInventoryOperations().map(({ entry }) => entry.baseRevision));
    } else {
      inventorySharedInitialized = false;
    }
    inventorySharedSaveError = error.message || "Shared inventory could not be loaded.";
    inventorySharedMessage = getPendingInventoryOperations().length
      ? `Shared inventory unavailable. This browser restored its pending changes and blocked ordering: ${error.message}`
      : `Shared inventory unavailable. Changes are saved on this device only: ${error.message}`;
  }
}

function getMigratedInventoryHistory() {
  return inventoryHistory.map((snapshot) => {
    const isCurrentUnitModel = Number(snapshot.unitModelVersion) === Number(INVENTORY_UNIT_MODEL_VERSION);
    return {
      ...snapshot,
      unitModelVersion: Number(INVENTORY_UNIT_MODEL_VERSION),
      items: (snapshot.items || []).map((snapshotItem) => {
        const id = snapshotItem.id || slugify(snapshotItem.name);
        const currentItem = findInventoryItem(id);
        const onHandDisplay = isCurrentUnitModel || !currentItem?.casePackaged
          ? clean(snapshotItem.onHandDisplay)
          : String(convertLegacyCaseCountToUnits(snapshotItem.onHandDisplay, currentItem.legacyPackSize));
        const onHand = toNumber(onHandDisplay);
        const par = toNumber(snapshotItem.parDisplay);
        const shortage = Math.max(0, par - onHand);
        const orderUnits = currentItem
          ? getRoundedOrderUnits(shortage, currentItem.packSize, currentItem.casePackaged)
          : shortage;
        return {
          ...snapshotItem,
          id,
          onHandDisplay,
          shortageDisplay: String(shortage),
          orderDisplay: String(orderUnits),
          totalValue: onHand * toNumber(snapshotItem.unitCost),
        };
      }),
    };
  });
}

function applySharedInventoryState(state, { rebuild = false } = {}) {
  inventorySharedProvisioned = true;
  inventorySharedInitialized = Boolean(state.initialized);
  inventorySharedRevision = Number(state.revision) || 0;
  inventoryOnHandOverrides = { ...(state.current?.onHandOverrides || {}) };
  inventoryParOverrides = { ...(state.current?.parOverrides || {}) };
  customInventoryItems = Array.isArray(state.current?.customItems) ? state.current.customItems : [];
  inventoryItemOrder = Array.isArray(state.current?.itemOrder) ? state.current.itemOrder : [];
  inventoryGroupOverrides = { ...(state.current?.groupOverrides || {}) };
  writeDashboardLocalStorageValue("onpar-inventory-group-overrides", inventoryGroupOverrides);
  inventoryHistory = Array.isArray(state.snapshots) ? state.snapshots : [];
  inventorySharedUpdatedAt = state.current?.updatedAt || "";
  inventoryCountedItemsAt = { ...(state.current?.countedItemsAt || {}) };
  inventoryContributions = { ...(state.current?.inventoryContributions || {}) };
  inventoryContributionShortfalls = { ...(state.current?.contributionShortfalls || {}) };
  // These are offline copies of a successful shared read.
  writeDashboardLocalStorageValue(INVENTORY_ON_HAND_STORAGE_KEY, inventoryOnHandOverrides);
  writeDashboardLocalStorageValue(INVENTORY_PAR_STORAGE_KEY, inventoryParOverrides);
  writeDashboardLocalStorageValue(CUSTOM_INVENTORY_STORAGE_KEY, customInventoryItems);
  writeDashboardLocalStorageValue(INVENTORY_ORDER_STORAGE_KEY, inventoryItemOrder);
  writeDashboardLocalStorageValue(INVENTORY_HISTORY_STORAGE_KEY, inventoryHistory);

  if (rebuild && inventorySourceRows.length) {
    inventoryItems = mergeCustomInventoryItems(parseInventory(inventorySourceRows));
    syncInventoryItemCatalogLinks();
  }
}

function getInventorySharedImportSnapshot() {
  return {
    onHandOverrides: { ...inventoryOnHandOverrides },
    parOverrides: { ...inventoryParOverrides },
    customItems: [...customInventoryItems],
    itemOrder: [...inventoryItemOrder],
    groupOverrides: { ...inventoryGroupOverrides },
    snapshots: getMigratedInventoryHistory(),
  };
}

async function initializeSharedInventoryFromServiceComputer() {
  if (!inventorySharedProvisioned || inventorySharedInitialized || inventorySharedSaving) return;
  const data = getInventorySharedImportSnapshot();
  const savedCountCount = Object.keys(data.onHandOverrides).length;
  const parCount = Object.keys(data.parOverrides).length;

  if (!confirmDashboardAction(
    "Make this browser's saved inventory the official shared inventory?",
    [
      "Source: saved inventory data in this browser (not a live read from the service computer).",
      `${savedCountCount} saved count${savedCountCount === 1 ? "" : "s"}, ${parCount} par override${parCount === 1 ? "" : "s"}, ${data.customItems.length} custom item${data.customItems.length === 1 ? "" : "s"}, and ${data.snapshots.length} Monday snapshot${data.snapshots.length === 1 ? "" : "s"}.`,
      "Only continue while using the service computer with its complete saved inventory.",
    ],
    "If you are at home or unsure, cancel and wait until you are back at the service computer.",
  )) return;

  const phrase = window.prompt(
    `Type ${INVENTORY_SHARED_IMPORT_PHRASE} to confirm that this is the service computer and its saved inventory is complete.`,
  );
  if (clean(phrase) !== INVENTORY_SHARED_IMPORT_PHRASE) {
    inventorySharedMessage = "Inventory import canceled. Shared inventory remains uninitialized.";
    renderInventoryPanels();
    return;
  }

  setInventorySharedStatus("Checking the service-computer connection to Pour My Beer...", true);
  try {
    await requirePmbWorkNetworkForServiceImport();
    setInventorySharedStatus("Importing the service computer's saved inventory...", true);
    const state = await requestSharedInventory({
      action: "initialize",
      expectedRevision: 0,
      data,
    });
    applySharedInventoryState(state, { rebuild: true });
    inventorySharedMessage = "Service-computer inventory imported. Counts, pars, custom items, and Monday snapshots are now shared.";
    inventorySharedSaveError = "";
    inventorySharedSaving = false;
  } catch (error) {
    inventorySharedSaveError = error.message || "Inventory import failed.";
    inventorySharedMessage = error.code === "INVENTORY_STATE_ALREADY_INITIALIZED"
      ? "Shared inventory was already initialized in another session. Reload to use the official version."
      : `Inventory import failed. Nothing was published from this browser: ${error.message}`;
    inventorySharedSaving = false;
  } finally {
    renderInventoryPanels();
  }
}

function setInventorySharedStatus(message, saving = false) {
  inventorySharedMessage = message;
  inventorySharedSaving = saving;
  renderInventoryPanels();
}

async function runSharedInventoryAction(body, {
  successMessage = "Shared inventory saved.",
  applyState = true,
  rebuild = false,
  flushFields = true,
} = {}) {
  if (!inventorySharedInitialized) {
    inventorySharedMessage = "Shared inventory is not initialized. This change remains saved on this device only; import later from the service computer.";
    inventorySharedSaving = false;
    renderInventoryPanels();
    return null;
  }
  const staged = stageInventoryActionOutbox(body, {
    successMessage,
    applyState,
    rebuild,
  });
  if (!staged || !inventoryActionOutboxDurable) {
    inventorySharedSaving = false;
    renderInventoryPanels();
    renderWeeklyPlan();
    return null;
  }
  overlayInventoryOutboxes();
  renderInventory();
  setInventorySharedStatus("Saving shared inventory...", true);
  if (flushFields) {
    const saved = await flushPendingInventorySyncs();
    return saved ? true : null;
  }
  return queueInventoryActionSync(staged.id);
}

function queueInventoryActionSync(operationId) {
  if (inventoryQueuedActionIds.has(operationId)) return inventoryFieldSyncQueue;
  inventoryQueuedActionIds.add(operationId);
  inventoryFieldSyncPendingCount += 1;
  inventoryFieldSyncQueue = inventoryFieldSyncQueue.then(async () => {
    const entryIndex = inventoryActionOutbox.findIndex((entry) => entry.id === operationId);
    const activeEntry = entryIndex >= 0 ? normalizeOperationalOutboxEntry(inventoryActionOutbox[entryIndex]) : null;
    if (!activeEntry || activeEntry.conflict || hasEarlierFailedInventoryOperation(activeEntry)) {
      inventoryQueuedActionIds.delete(operationId);
      inventoryFieldSyncPendingCount = Math.max(0, inventoryFieldSyncPendingCount - 1);
      return null;
    }
    const { recoveryOptions = {}, ...body } = activeEntry.payload;
    inventorySharedSaving = true;
    try {
      const state = await requestSharedInventory({
        ...body,
        expectedRevision: activeEntry.baseRevision,
      });
      inventorySharedRevision = Number(state.revision) || inventorySharedRevision;
      inventorySharedUpdatedAt = state.current?.updatedAt || inventorySharedUpdatedAt;
      inventoryCountedItemsAt = { ...(state.current?.countedItemsAt || {}) };
      inventoryContributions = { ...(state.current?.inventoryContributions || {}) };
      inventoryContributionShortfalls = { ...(state.current?.contributionShortfalls || {}) };
      inventoryActionOutbox = inventoryActionOutbox.filter((entry) => entry.id !== activeEntry.id);
      inventoryActionOutbox = inventoryActionOutbox.map((entry) => rebaseOperationalOutboxAfterOwnCommit(entry, {
        committedBaseRevision: activeEntry.baseRevision,
        nextRevision: state.revision,
      }));
      inventoryFieldOutbox = Object.fromEntries(Object.entries(inventoryFieldOutbox).map(([key, entry]) => [
        key,
        rebaseOperationalOutboxAfterOwnCommit(entry, {
          committedBaseRevision: activeEntry.baseRevision,
          nextRevision: state.revision,
        }),
      ]));
      saveInventoryActionOutbox();
      saveInventoryFieldOutbox();
      if (recoveryOptions.applyState !== false) applySharedInventoryState(state, { rebuild: recoveryOptions.rebuild === true });
      overlayInventoryOutboxes();
      if (!getPendingInventoryOperations().length && inventoryFieldOutboxDurable && inventoryActionOutboxDurable) inventorySharedSaveError = "";
      inventorySharedMessage = getPendingInventoryOperations().length
        ? "An earlier Inventory operation saved; newer local changes are still pending."
        : recoveryOptions.successMessage || "Shared inventory saved.";
      return state;
    } catch (error) {
      const currentIndex = inventoryActionOutbox.findIndex((entry) => entry.id === activeEntry.id);
      if (currentIndex >= 0) {
        inventoryActionOutbox[currentIndex] = markOperationalOutboxFailure(inventoryActionOutbox[currentIndex], {
          message: error.message || "A pending Inventory operation could not be saved.",
          currentRevision: error.currentRevision,
          conflict: error.code === "INVENTORY_STATE_REVISION_CONFLICT"
            || (body.action === "save-snapshot" && error.code === "INVALID_INVENTORY_STATE_REVISION"),
        });
      }
      saveInventoryActionOutbox();
      inventorySharedSaveError = error.message || "A pending Inventory operation could not be saved.";
      inventorySharedMessage = error.code === "INVENTORY_STATE_REVISION_CONFLICT"
        ? `Inventory conflict: the local ${body.action} operation is preserved for explicit review and will not be retried against the newer shared revision.`
        : `Could not save shared inventory. The complete ${body.action} operation remains in this browser for a safe retry: ${error.message}`;
      return null;
    } finally {
      inventoryQueuedActionIds.delete(operationId);
      inventoryFieldSyncPendingCount = Math.max(0, inventoryFieldSyncPendingCount - 1);
      inventorySharedSaving = inventoryFieldSyncPendingCount > 0 || inventoryFieldSyncTimers.size > 0;
      renderInventoryPanels();
      renderWeeklyPlan();
    }
  }).catch((error) => {
    inventoryQueuedActionIds.delete(operationId);
    inventorySharedSaveError = error.message || "A pending Inventory operation could not be saved.";
    inventorySharedSaving = false;
    return null;
  });
  return inventoryFieldSyncQueue;
}

function scheduleInventoryFieldSync(id, field, value) {
  if (!inventorySharedInitialized) {
    inventorySharedMessage = "Shared inventory is not initialized. Changes remain saved on this device only.";
    inventorySharedSaving = false;
    return;
  }
  const key = `${id}:${field}`;
  const payload = { action: "update-field", id, field, value };
  const staged = stageInventoryFieldOutbox(key, payload);
  if (staged?.conflict) {
    inventorySharedSaveError = staged.lastError || "Inventory has an unresolved revision conflict.";
    inventorySharedMessage = "This Inventory change remains saved locally for explicit conflict review; it will not overwrite the newer shared revision.";
    inventorySharedSaving = false;
    renderInventoryPanels();
    renderWeeklyPlan();
    return;
  }
  clearTimeout(inventoryFieldSyncTimers.get(key)?.timer);
  inventoryFieldSyncFailures.delete(key);
  if (!inventoryFieldSyncFailures.size
    && !getPendingInventoryOperations().some(({ entry }) => entry.conflict)
    && inventoryFieldOutboxDurable
    && inventoryActionOutboxDurable) inventorySharedSaveError = "";
  inventorySharedMessage = "Saving shared inventory...";
  inventorySharedSaving = true;
  const timer = setTimeout(() => {
    inventoryFieldSyncTimers.delete(key);
    // Flush every pending field together. A full weekly count should be one
    // revision-bound save, not dozens of sequential network requests.
    flushPendingInventorySyncs();
  }, 500);
  inventoryFieldSyncTimers.set(key, { timer, payload });
  renderWeeklyPlan();
}

function queueInventoryFieldSync(key, payload) {
  if (inventoryQueuedFieldKeys.has(key)) return inventoryFieldSyncQueue;
  const staged = inventoryFieldOutbox[key] || stageInventoryFieldOutbox(key, payload);
  const initialEntry = normalizeOperationalOutboxEntry(staged);
  if (!initialEntry || initialEntry.conflict) {
    if (initialEntry) inventoryFieldSyncFailures.set(key, initialEntry.payload);
    return Promise.resolve(null);
  }
  let activeEntry = initialEntry;
  let committed = false;
  inventoryQueuedFieldKeys.add(key);
  inventoryFieldSyncPendingCount += 1;
  inventoryFieldSyncQueue = inventoryFieldSyncQueue.then(async () => {
    activeEntry = normalizeOperationalOutboxEntry(inventoryFieldOutbox[key]) || initialEntry;
    if (activeEntry.conflict || hasEarlierFailedInventoryOperation(activeEntry)) {
      inventoryFieldSyncFailures.set(key, activeEntry.payload);
      return null;
    }
    inventorySharedSaving = true;
    try {
      const state = await requestSharedInventory({
        ...activeEntry.payload,
        expectedRevision: activeEntry.baseRevision,
      });
      inventorySharedRevision = Number(state.revision) || inventorySharedRevision;
      inventorySharedUpdatedAt = state.current?.updatedAt || inventorySharedUpdatedAt;
      inventoryCountedItemsAt = { ...(state.current?.countedItemsAt || {}) };
      inventoryContributions = { ...(state.current?.inventoryContributions || {}) };
      inventoryContributionShortfalls = { ...(state.current?.contributionShortfalls || {}) };
      if (inventoryFieldOutbox[key]?.id === activeEntry.id) delete inventoryFieldOutbox[key];
      else {
        inventoryFieldOutbox[key] = rebaseOperationalOutboxAfterOwnCommit(inventoryFieldOutbox[key], {
          committedBaseRevision: activeEntry.baseRevision,
          nextRevision: state.revision,
        });
      }
      inventoryFieldOutbox = Object.fromEntries(Object.entries(inventoryFieldOutbox).map(([entryKey, entry]) => [
        entryKey,
        rebaseOperationalOutboxAfterOwnCommit(entry, {
          committedBaseRevision: activeEntry.baseRevision,
          nextRevision: state.revision,
        }),
      ]));
      inventoryActionOutbox = inventoryActionOutbox.map((entry) => rebaseOperationalOutboxAfterOwnCommit(entry, {
        committedBaseRevision: activeEntry.baseRevision,
        nextRevision: state.revision,
      }));
      saveInventoryFieldOutbox();
      saveInventoryActionOutbox();
      inventoryFieldSyncFailures.delete(key);
      if (!inventoryFieldSyncFailures.size && !getPendingInventoryOperations().length && inventoryFieldOutboxDurable && inventoryActionOutboxDurable) inventorySharedSaveError = "";
      inventorySharedMessage = getPendingInventoryOperations().length
        ? "An earlier Inventory field saved; newer local changes are still pending."
        : "Shared inventory saved.";
      committed = true;
      return state;
    } catch (error) {
      inventorySharedSaveError = error.message || "A pending inventory field could not be saved.";
      inventoryFieldOutbox[key] = markOperationalOutboxFailure(inventoryFieldOutbox[key] || activeEntry, {
        message: inventorySharedSaveError,
        currentRevision: error.currentRevision,
        conflict: error.code === "INVENTORY_STATE_REVISION_CONFLICT",
      });
      saveInventoryFieldOutbox();
      inventoryFieldSyncFailures.set(key, activeEntry.payload);
      inventorySharedMessage = error.code === "INVENTORY_STATE_REVISION_CONFLICT"
        ? "Inventory conflict: the local field value is preserved for explicit review and will not be retried against the newer shared revision."
        : `Could not save shared inventory. The field change remains in this browser for a safe retry: ${error.message}`;
      return null;
    }
  }).catch((error) => {
    inventoryFieldSyncFailures.set(key, activeEntry.payload);
    inventorySharedSaveError = error.message || "A pending inventory field could not be saved.";
    inventorySharedSaving = false;
    return null;
  }).finally(() => {
    inventoryQueuedFieldKeys.delete(key);
    inventoryFieldSyncPendingCount = Math.max(0, inventoryFieldSyncPendingCount - 1);
    inventorySharedSaving = inventoryFieldSyncPendingCount > 0 || inventoryFieldSyncTimers.size > 0;
    if (committed && inventoryFieldOutbox[key] && inventoryFieldOutbox[key].id !== activeEntry.id && !inventoryFieldOutbox[key].conflict) {
      window.setTimeout(() => queueInventoryFieldSync(key, inventoryFieldOutbox[key].payload), 0);
      inventorySharedSaving = true;
    }
    renderInventoryPanels();
    renderWeeklyPlan();
  });
  return inventoryFieldSyncQueue;
}

async function flushPendingInventoryFieldSyncs() {
  return flushPendingInventorySyncs();
}

async function flushPendingInventorySyncs() {
  const timers = [...inventoryFieldSyncTimers.values()].map((entry) => entry.timer);
  inventoryFieldSyncTimers.clear();
  timers.forEach((timer) => clearTimeout(timer));
  inventoryFieldSyncFailures.clear();
  if (!await retireRejectedInventorySnapshots()) return false;
  if (!recoverRoutineInventoryConflicts()) return false;
  stageInventoryFieldBatchOutbox();
  const operations = getPendingInventoryOperations();
  const conflictEntry = operations.find(({ entry }) => entry?.conflict)?.entry;
  if (operations.length && !conflictEntry) {
    inventorySharedSaveError = "";
    inventorySharedSaving = true;
  } else if (conflictEntry) {
    inventorySharedSaveError = conflictEntry.lastError || "Pending Inventory changes need explicit conflict review.";
    inventorySharedMessage = "Inventory has locally preserved changes that conflict with the current shared revision. Ordering remains blocked until they are reviewed.";
    inventorySharedSaving = inventoryFieldSyncPendingCount > 0;
    renderInventoryPanels();
    renderWeeklyPlan();
    return false;
  }
  operations.forEach(({ kind, key, entry }) => {
    if (entry.conflict) {
      if (kind === "field") inventoryFieldSyncFailures.set(key, entry.payload);
      return;
    }
    if (kind === "field") queueInventoryFieldSync(key, entry.payload);
    else queueInventoryActionSync(entry.id);
  });
  await inventoryFieldSyncQueue;
  inventorySharedSaving = inventoryFieldSyncPendingCount > 0 || inventoryFieldSyncTimers.size > 0;
  return inventoryFieldSyncPendingCount === 0
    && !inventorySharedSaving
    && !inventorySharedSaveError
    && inventoryFieldSyncFailures.size === 0
    && Object.keys(inventoryFieldOutbox).length === 0
    && inventoryActionOutbox.length === 0
    && inventoryFieldOutboxDurable
    && inventoryActionOutboxDurable;
}

function getLocalInventorySnapshotInputs() {
  return {
    onHandOverrides: inventoryOnHandOverrides,
    parOverrides: inventoryParOverrides,
    customItems: customInventoryItems,
    itemOrder: inventoryItemOrder,
  };
}

async function refreshInventoryRevisionForSnapshot() {
  const state = await requestSharedInventory();
  if (!state.initialized || !inventorySnapshotInputsMatch(getLocalInventorySnapshotInputs(), state.current)) {
    const error = new Error("Newer saved inventory is available. The plan needs recalculating with those counts.");
    error.code = state.initialized ? "INVENTORY_SNAPSHOT_INPUTS_CHANGED" : "INVENTORY_STATE_NOT_INITIALIZED";
    throw error;
  }
  inventorySharedRevision = Number(state.revision);
  inventorySharedUpdatedAt = state.current.updatedAt || "";
  inventoryCountedItemsAt = { ...(state.current?.countedItemsAt || {}) };
  inventoryContributions = { ...(state.current?.inventoryContributions || {}) };
  inventoryContributionShortfalls = { ...(state.current?.contributionShortfalls || {}) };
  return state;
}

function recoverRoutineInventoryConflicts() {
  // Fields and arrangement changes merge on the server. A stale browser-wide
  // revision must not strand these operations behind an obsolete conflict flag.
  const recover = (kind, entry) => entry.conflict
    && canAutoRecoverInventoryOperation(kind, entry, inventorySharedRevision)
    ? markOperationalOutboxFailure(entry) : entry;
  inventoryFieldOutbox = Object.fromEntries(Object.entries(inventoryFieldOutbox)
    .map(([key, entry]) => [key, recover("field", entry)]));
  inventoryActionOutbox = inventoryActionOutbox.map(entry => recover("action", entry));
  return saveInventoryFieldOutbox() && saveInventoryActionOutbox();
}

async function refreshInventoryForSubmit() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (!await flushPendingInventorySyncs()) {
      throw new Error("The entered counts have not finished saving. They are preserved for retry.");
    }
    const latest = await requestSharedInventory();
    if (!latest.initialized) throw new Error("Inventory is still connecting. Your entries remain preserved.");
    // Keep any edit entered while this read was in flight, then save it first.
    if (getPendingInventoryOperations().length || inventoryFieldSyncPendingCount || inventoryFieldSyncTimers.size) continue;
    applySharedInventoryState(latest, { rebuild: true });
    return;
  }
  throw new Error("Counts are still being entered. Finish the count, then submit again.");
}

async function reconcileInventorySnapshotConflict() {
  if (inventorySharedSaving) return;
  const pending = getPendingInventoryOperations();
  if (!pending.length || pending.some(({ kind, entry }) => kind !== "action" || entry.payload.action !== "save-snapshot")) {
    inventorySharedMessage = "Other inventory edits are pending. They must be reconciled before recovering the snapshot attempt.";
    renderInventoryPanels();
    return;
  }
  setInventorySharedStatus("Comparing your counts with saved inventory...", true);
  try {
    const state = await refreshInventoryRevisionForSnapshot();
    // Preserve the failed capture for recovery, but never replay stale PMB,
    // pricing, or weekly-plan inputs against a newer inventory revision.
    await Promise.all(pending.map(({ entry }) => inventorySnapshotRecoveryJournal.put({
      ...entry, archivedAt: new Date().toISOString(), sharedRevision: state.revision,
    })));
    const previousOutbox = inventoryActionOutbox;
    const recoveredIds = new Set(pending.map(({ entry }) => entry.id));
    inventoryActionOutbox = inventoryActionOutbox.filter(entry => !recoveredIds.has(entry.id));
    if (!saveInventoryActionOutbox()) {
      inventoryActionOutbox = previousOutbox;
      throw new Error("The browser could not persist the recovery. The blocked attempt and your counts are preserved.");
    }
    inventorySharedSaveError = "";
    inventoryFieldSyncFailures.clear();
    applySharedInventoryState(state, { rebuild: true });
    overlayInventoryOutboxes();
    inventorySharedMessage = "Your counts match saved inventory. The blocked snapshot attempt was backed up and removed. Use Save & Lock Plan to capture a fresh plan; existing snapshots were not changed.";
  } catch (error) {
    inventorySharedSaveError = error.message || "Snapshot recovery could not finish.";
    inventorySharedMessage = inventorySharedSaveError;
  } finally {
    inventorySharedSaving = false;
    renderInventoryPanels();
    renderWeeklyPlan();
  }
}

function isIncludedInInventoryValue(item) {
  // These ingredients remain tracked and priced, but do not contribute to stock valuation.
  const excludedIds = ["cold-brew", "sweet-and-sour", "sour-mix"];
  return !item.excludeFromInventoryValue
    && !excludedIds.includes(item.id)
    && !excludedIds.includes(slugify(item.name));
}

function renderInventorySummary() {
  const needsSetup = inventorySharedProvisioned && !inventorySharedInitialized;
  const needsRecovery = inventoryActionOutbox.some(isRejectedInventorySnapshot);
  const message = inventorySharedSaveError || inventorySharedMessage;
  const feedback = document.querySelector("#inventory-submit-feedback");
  if (feedback) {
    feedback.textContent = message;
    feedback.hidden = !feedback.textContent;
  }
  inventorySummary.hidden = !needsSetup && !needsRecovery && !message;
  inventorySummary.innerHTML = `
    <div class="sync-panel inventory-actions-panel">
      ${needsSetup ? '<button class="ghost-button" id="initialize-shared-inventory" type="button">Import from service computer</button>' : ""}
      ${message ? `<p class="sync-status" role="status">${escapeHtml(message)}</p>` : ""}
      ${needsRecovery ? `<button class="ghost-button" id="reconcile-inventory-snapshot" type="button" ${inventorySharedSaving ? "disabled" : ""}>Recover snapshot save (keep counts)</button>` : ""}
    </div>
  `;

  const clearOnHandButton = document.querySelector("#clear-inventory-on-hand");
  if (clearOnHandButton) clearOnHandButton.disabled = inventorySharedSaving;
  bindInventorySummaryEvents();
}

function bindInventorySummaryEvents() {
  document.querySelector("#reconcile-inventory-snapshot")?.addEventListener("click", reconcileInventorySnapshotConflict);
  document.querySelector("#initialize-shared-inventory")?.addEventListener(
    "click",
    initializeSharedInventoryFromServiceComputer,
  );
}

async function clearAllInventoryOnHand() {
  const countedItems = inventoryItems.filter((item) => !isInventoryCountExcluded(item));
  const changes = countedItems.map((item) => ({ id: item.id, field: "onHand", value: "" }));
  const populatedCount = countedItems.filter((item) => clean(item.onHandDisplay) !== "").length;
  if (!changes.length || !confirmDashboardAction(
    "Clear every Inventory on-hand field?",
    [
      `${changes.length} on-hand field${changes.length === 1 ? "" : "s"} will be cleared.`,
      `${populatedCount} currently contain a value. Current-keg backup and On Deck counts will also be reset to zero.`,
      "Pars, prices, PMB live levels, and snapshots stay unchanged.",
    ],
    "Cleared fields remain blank until a new count is entered.",
  )) return;
  const inventoryClearSucceeded = await runSharedInventoryAction(
    { action: "batch-update-fields", changes, source: "clear-on-hand" },
    { successMessage: "All cabinet, current-keg backup, and On Deck on-hand fields were cleared.", rebuild: true },
  );
  if (!inventoryClearSucceeded) return;
  clearAllKegOnHand({ skipConfirmation: true });
}

function getKegSpeechAliases(value) {
  const source = String(value || "").trim();
  if (!source) return [];
  const withoutTapNumber = source.replace(/\s+[123]\s*$/, "").trim();
  const withoutAttribution = withoutTapNumber.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const sourceKey = slugify(withoutTapNumber);
  const mappedAliases = [...MENU_ORDER, ...NEW_RECIPE_ORDER].flatMap(([pmbName, recipeName]) => {
    const pmbKey = slugify(pmbName);
    if (!sourceKey.includes(pmbKey) && !pmbKey.includes(sourceKey)) return [];
    return [
      pmbName,
      recipeName,
      String(pmbName).replace(/\s*\([^)]*\)\s*$/, "").trim(),
      String(recipeName).replace(/\s*\([^)]*\)\s*$/, "").trim(),
    ];
  });
  return [...new Set([withoutTapNumber, withoutAttribution, ...mappedAliases].filter(Boolean))];
}

function speechProposalNeedsReview(proposal) {
  if (proposal?.status === "skipped") return false;
  return proposal?.status !== "matched"
    || proposal.quantity === null
    || !Number.isFinite(Number(proposal.quantity));
}

function getInventorySpeechSourceItems() {
  const inventorySources = inventoryItems.filter((item) => !isInventoryCountExcluded(item)).map((item) => ({
    id: item.id,
    name: item.name,
    target: "inventory",
    group: item.group,
    cabinetAssigned: Object.prototype.hasOwnProperty.call(inventoryGroupOverrides, item.id),
    unit: "units",
    packSize: item.packSize,
    currentValue: item.onHandDisplay,
    aliases: [
      item.linkedIngredientName,
      item.vendorProduct?.productName,
      ...(item.vendorProduct?.searchAliases || []),
      normalizeTitle(item.name).includes("tito") ? "Titos" : "",
      normalizeTitle(item.name).includes("buffalo trace") ? "Buffalo Trace" : "",
      normalizeTitle(item.name).includes("fireball") ? "Fireball" : "",
    ].filter(Boolean),
  }));
  const kegSources = kegWallItems
    .filter((item) => !isLiquorOunceTap(toNumber(item?.tapNumber)))
    .map((item) => {
    const key = getKegItemKey(item);
    const liveRow = getKegLiveRow(item);
    const name = getKegDisplayBrand(item, liveRow);
    return {
      id: `keg:${key}`,
      name,
      target: "keg",
      kegKind: isBeerTapPosition(item) ? "beer" : "cocktail",
      group: `${item.wall} tap ${formatNumber(item.tapNumber)}`,
      wall: item.wall,
      unit: "kegs",
      packSize: 1,
      currentValue: getKegOnHandDisplay(item),
      aliases: [
        item.brand,
        liveRow?.name,
        liveRow?.tapProduct,
        `${item.wall} wall ${name}`,
        normalizeTitle(name).includes("michelob ultra") ? "Michelob" : "",
        normalizeTitle(name).includes("garage beer lime") ? "Garage Lime" : "",
        ...[name, item.brand, liveRow?.name, liveRow?.tapProduct].flatMap(getKegSpeechAliases),
      ].filter(Boolean),
    };
  });
  const onDeckSources = kegWallItems.flatMap((item) => {
    const key = getKegItemKey(item);
    const onDeck = getKegOnDeckItem(item);
    if (!onDeck) return [];
    return [{
      id: `keg-on-deck:${key}`,
      name: onDeck.name,
      target: "keg",
      kegKind: normalizeTitle(onDeck.kind),
      group: `${item.wall} tap ${formatNumber(item.tapNumber)} · On Deck`,
      wall: item.wall,
      unit: normalizeTitle(onDeck.kind) === "liquor" ? "oz" : "kegs",
      packSize: 1,
      currentValue: onDeck.onHand,
      aliases: [
        `On Deck ${onDeck.name}`,
        `${onDeck.name} On Deck`,
        `${item.wall} wall On Deck ${onDeck.name}`,
      ],
    }];
  });
  return [...inventorySources, ...kegSources, ...onDeckSources];
}

function getKegSpeechCountSummary(sourceItems) {
  const sources = new Map(sourceItems.map((item) => [item.id, item]));
  const proposals = inventorySpeechProposals.filter((proposal) => !speechProposalNeedsReview(proposal)
    && proposal.quantity !== null && proposal.quantity !== "");
  // Applying multiple corrections to one field leaves its last value, not a sum.
  const changes = new Map(buildSpeechInventoryChanges(proposals).map((change) => [change.id, change]));
  const totals = { beer: 0, cocktail: 0, other: 0 };
  for (const change of changes.values()) {
    const item = sources.get(change.id);
    if (!item || item.target !== "keg" || item.unit !== "kegs") continue;
    const kind = ["beer", "cocktail"].includes(item.kegKind) ? item.kegKind : "other";
    totals[kind] += Number(change.value);
  }
  const label = (quantity, kind) => `${formatNumber(quantity)} ${kind} keg${quantity === 1 ? "" : "s"}`;
  const reviewCount = inventorySpeechProposals.filter(speechProposalNeedsReview).length;
  return `Heard ${label(totals.beer, "beer")} and ${label(totals.cocktail, "cocktail")}${totals.other ? `; ${label(totals.other, "other")}` : ""}.${reviewCount ? ` ${reviewCount} entr${reviewCount === 1 ? "y needs" : "ies need"} review and ${reviewCount === 1 ? "is" : "are"} not included yet.` : ""}`;
}

function renderInventorySpeechAssistant() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  document.querySelectorAll("#inventory-speech-assistant, #keg-speech-assistant").forEach((assistant) => {
    const kegOnly = assistant.id === "keg-speech-assistant";
    const selectedWalls = inventorySpeechKegScope === "karaoke" ? new Set(["karaoke"]) : new Set(["main", "patio"]);
    const sourceItems = getInventorySpeechSourceItems().filter((item) => {
      if (!kegOnly) {
        const inventoryGroup = String(item.group || "").trim().toLowerCase();
        const inventoryName = String(item.name || "").trim().toLowerCase();
        const isSharedCabinetItem = [
          "sour mix",
          "non alcoholic beer",
          "simple syrup",
          "vanilla syrup",
        ].includes(inventoryName);
        if (item.target !== "inventory") return false;
        if (inventoryGroup === "other") return true;
        if (item.cabinetAssigned) {
          return inventoryGroup === (inventorySpeechInventoryScope === "mixer" ? "mixer cabinet" : "liquor cabinet");
        }
        if (inventorySpeechInventoryScope === "mixer") {
          return inventoryGroup === "mixer cabinet" || isSharedCabinetItem;
        }
        return inventoryGroup === "liquor cabinet" || item.id === "korbel-brut" || isSharedCabinetItem;
      }
      return item.target === "keg" && selectedWalls.has(String(item.wall || "").toLowerCase());
    });
    const catalog = buildSpeechInventoryCatalog(sourceItems);
    assistant.dataset.speechContext = kegOnly ? inventorySpeechKegScope : inventorySpeechInventoryScope;
    const wasOpen = assistant.open || inventorySpeechListening || inventorySpeechProposals.length > 0;
    const orderedProposals = [...inventorySpeechProposals].sort((left, right) => (
      Number(speechProposalNeedsReview(right)) - Number(speechProposalNeedsReview(left))
    ));
    const reviewCards = orderedProposals.map((proposal) => {
      const selected = catalog.find((item) => item.id === proposal.matchedId);
      const candidateIds = new Set(proposal.candidateIds || []);
      const needsReview = speechProposalNeedsReview(proposal);
      const options = [...catalog]
        .sort((left, right) => {
          const leftRank = left.id === proposal.matchedId ? 0 : candidateIds.has(left.id) ? 1 : 2;
          const rightRank = right.id === proposal.matchedId ? 0 : candidateIds.has(right.id) ? 1 : 2;
          return leftRank - rightRank || left.name.localeCompare(right.name) || left.group.localeCompare(right.group);
        })
        .map((item) => `<option value="${escapeHtml(item.id)}"${item.id === proposal.matchedId ? " selected" : ""}>${escapeHtml(item.name)} · ${escapeHtml(item.group)}</option>`)
        .join("");
      return `
        <article class="speech-review-card${needsReview ? " speech-review-card--needs-review" : ""}" data-speech-proposal-id="${escapeHtml(proposal.id)}">
          <div class="speech-review-card__heard">
            <span>${needsReview ? "Review this" : "Heard"}</span>
            <strong>${escapeHtml(proposal.phrase)}</strong>
          </div>
          <label class="speech-review-card__field speech-review-card__item">
            <span>Item</span>
            <select class="speech-match-select" aria-label="Matched product for ${escapeHtml(proposal.phrase)}">
              <option value="">${proposal.status === "skipped" ? "Skipped" : "Choose item"}</option>
              ${options}
            </select>
          </label>
          <label class="speech-review-card__field">
            <span>Count</span>
            <input class="inventory-input speech-quantity-input" type="text" inputmode="decimal" pattern="[0-9]*[.]?[0-9]*" autocomplete="off" data-1p-ignore="true" data-lpignore="true" value="${proposal.quantity != null && Number.isFinite(Number(proposal.quantity)) ? escapeHtml(String(proposal.quantity)) : ""}" aria-label="Proposed quantity for ${escapeHtml(selected?.name || proposal.phrase)}">
          </label>
          <div class="speech-review-card__field speech-review-card__location">
            <span>Location</span>
            <strong>${escapeHtml(selected?.group || proposal.group || "-")}</strong>
          </div>
          <div class="speech-review-card__field">
            <span>Unit</span>
            <strong>${escapeHtml(selected?.unit || proposal.unit || "-")}</strong>
          </div>
          <button class="mini-button speech-remove-proposal" type="button">Remove</button>
          ${proposal.warning ? `<p class="speech-review-card__warning">${escapeHtml(proposal.warning)}</p>` : ""}
        </article>`;
    }).join("");
    const applicableCount = buildSpeechInventoryChanges(inventorySpeechProposals).length;
    assistant.innerHTML = `
      <summary>Count by voice</summary>
      <div class="inventory-speech__body">
        ${kegOnly ? `
          <div class="inventory-speech__scope" role="group" aria-label="Cooler">
            <button class="ghost-button${inventorySpeechKegScope === "main" ? " is-active" : ""}" data-speech-scope="main" type="button" aria-pressed="${inventorySpeechKegScope === "main"}">Main cooler</button>
            <button class="ghost-button${inventorySpeechKegScope === "karaoke" ? " is-active" : ""}" data-speech-scope="karaoke" type="button" aria-pressed="${inventorySpeechKegScope === "karaoke"}">Karaoke cooler</button>
          </div>` : `
          <div class="inventory-speech__scope" role="group" aria-label="Inventory area">
            <button class="ghost-button${inventorySpeechInventoryScope === "liquor" ? " is-active" : ""}" data-speech-inventory-scope="liquor" type="button" aria-pressed="${inventorySpeechInventoryScope === "liquor"}">Liquor cabinet</button>
            <button class="ghost-button${inventorySpeechInventoryScope === "mixer" ? " is-active" : ""}" data-speech-inventory-scope="mixer" type="button" aria-pressed="${inventorySpeechInventoryScope === "mixer"}">Mixer cabinet</button>
          </div>`}
        <label>
          <span class="sr-only">Spoken inventory transcript</span>
          <textarea class="inventory-speech-transcript" aria-label="Spoken inventory transcript" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" data-1p-ignore="true" data-lpignore="true" placeholder="${kegOnly ? "Main wall: one Guinness, two Modelo, add another Angry Orchard" : inventorySpeechInventoryScope === "mixer" ? "Two sour mix, one pomegranate, three lime juice" : "Three Tito's, two Kahlua, one Crown Apple"}">${escapeHtml(inventorySpeechTranscript)}</textarea>
        </label>
        <div class="inventory-speech__actions">
          <button class="primary-button inventory-speech-listen" type="button"${inventorySpeechReviewAfterStop ? " disabled" : ""}>${inventorySpeechReviewAfterStop ? "Finishing count..." : inventorySpeechListening || inventorySpeechTranscript.trim() || inventorySpeechKeyboardCounting ? "Finish Count / Review" : "Start count"}</button>
          <button class="ghost-button inventory-speech-clear" type="button">Clear</button>
          ${kegOnly ? '<button class="ghost-button keg-clear-on-hand-button" id="clear-keg-on-hand" type="button">Clear all on hand</button>' : `<button class="ghost-button inventory-clear-on-hand-button" id="clear-inventory-on-hand" type="button"${inventorySharedSaving ? " disabled" : ""}>Clear all on hand</button>`}
        </div>
        <p class="sync-status" role="status">${escapeHtml(inventorySpeechMessage || "")}</p>
        ${inventorySpeechProposals.length ? `
          ${kegOnly ? `<p class="sync-status" data-keg-speech-totals role="status">${escapeHtml(getKegSpeechCountSummary(sourceItems))}</p>` : ""}
          <div class="inventory-speech__review">${reviewCards}</div>
          <button class="primary-button inventory-speech-apply" type="button"${inventorySpeechApplying || !applicableCount ? " disabled" : ""}>${inventorySpeechApplying ? "Applying..." : kegOnly ? "Apply keg counts" : `Apply ${applicableCount}`}</button>
        ` : ""}
      </div>`;
    assistant.open = wasOpen;
    bindInventorySpeechEvents(catalog, sourceItems, assistant);
  });
}

function bindInventorySpeechEvents(catalog, sourceItems, assistant) {
  assistant.querySelector("#clear-keg-on-hand")?.addEventListener("click", clearAllKegOnHand);
  assistant.querySelector("#clear-inventory-on-hand")?.addEventListener("click", clearAllInventoryOnHand);
  const transcriptInput = assistant.querySelector(".inventory-speech-transcript");
  assistant.querySelectorAll("[data-speech-scope]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextScope = button.dataset.speechScope === "karaoke" ? "karaoke" : "main";
      if (nextScope === inventorySpeechKegScope) return;
      stopInventorySpeechRecognition();
      inventorySpeechKegScope = nextScope;
      inventorySpeechTranscript = "";
      inventorySpeechProposals = [];
      inventorySpeechMessage = `${nextScope === "karaoke" ? "Karaoke" : "Main"} cooler selected.`;
      renderInventorySpeechAssistant();
    });
  });
  assistant.querySelectorAll("[data-speech-inventory-scope]").forEach((button) => {
    button.addEventListener("click", () => {
      const nextScope = ["mixer", "other"].includes(button.dataset.speechInventoryScope) ? button.dataset.speechInventoryScope : "liquor";
      if (nextScope === inventorySpeechInventoryScope) return;
      stopInventorySpeechRecognition();
      inventorySpeechInventoryScope = nextScope;
      inventorySpeechTranscript = "";
      inventorySpeechProposals = [];
      inventorySpeechMessage = nextScope === "other" ? "Other inventory selected." : nextScope === "mixer" ? "Mixer cabinet selected." : "Liquor cabinet selected.";
      renderInventorySpeechAssistant();
    });
  });
  transcriptInput?.addEventListener("input", (event) => {
    // Keep the live-speech helper from rebuilding the field during phone dictation.
    event.stopPropagation();
    inventorySpeechTranscript = transcriptInput.value;
    inventorySpeechProposals = [];
    const countButton = assistant.querySelector(".inventory-speech-listen");
    if (countButton) countButton.textContent = inventorySpeechTranscript.trim() || inventorySpeechListening || inventorySpeechKeyboardCounting ? "Finish Count / Review" : "Start count";
    assistant.querySelector(".inventory-speech-apply")?.setAttribute("disabled", "");
  });
  assistant.querySelector(".inventory-speech-listen")?.addEventListener("click", () => {
    if (inventorySpeechRecognition) stopInventorySpeechRecognition({ review: reviewTranscript });
    else if (inventorySpeechTranscript.trim() || inventorySpeechKeyboardCounting) reviewTranscript();
    else if (window.SpeechRecognition || window.webkitSpeechRecognition) startInventorySpeechRecognition();
    else {
      inventorySpeechKeyboardCounting = true;
      assistant.querySelector(".inventory-speech-listen").textContent = "Finish Count / Review";
      transcriptInput?.focus();
      const status = assistant.querySelector(".sync-status");
      if (status) status.textContent = "Type or use keyboard dictation, then tap Finish Count / Review.";
    }
  });
  function reviewTranscript() {
    if (transcriptInput?.isConnected) inventorySpeechTranscript = transcriptInput.value;
    inventorySpeechKeyboardCounting = false;
    const parsed = parseInventoryTranscript(inventorySpeechTranscript, sourceItems);
    inventorySpeechProposals = parsed.proposals;
    const reviewItems = parsed.proposals.filter(speechProposalNeedsReview);
    const needsReview = reviewItems.length;
    inventorySpeechMessage = parsed.proposals.length
      ? `${assistant.id === "keg-speech-assistant" ? "Keg counts recognized" : `${parsed.proposals.length} count${parsed.proposals.length === 1 ? "" : "s"} found`}${needsReview ? ` · Review: ${reviewItems.map((proposal) => `“${proposal.phrase}”`).join("; ")}` : " · Ready to apply"}.`
      : "No inventory counts were recognized.";
    renderInventorySpeechAssistant();
  }
  assistant.querySelector(".inventory-speech-clear")?.addEventListener("click", () => {
    stopInventorySpeechRecognition();
    inventorySpeechTranscript = "";
    inventorySpeechProposals = [];
    inventorySpeechMessage = "";
    renderInventorySpeechAssistant();
  });
  assistant.querySelectorAll("[data-speech-proposal-id]").forEach((row) => {
    const proposal = inventorySpeechProposals.find((entry) => entry.id === row.dataset.speechProposalId);
    if (!proposal) return;
    row.querySelector(".speech-match-select")?.addEventListener("change", (event) => {
      const match = catalog.find((item) => item.id === event.currentTarget.value);
      if (!match) {
        proposal.status = "unmatched";
        proposal.matchedId = "";
        return;
      }
      Object.assign(proposal, {
        status: "matched",
        matchedId: match.id,
        matchedName: match.name,
        target: match.target,
        group: match.group,
        unit: match.unit,
        confidence: "confirmed",
        warning: "",
      });
      renderInventorySpeechAssistant();
    });
    row.querySelector(".speech-quantity-input")?.addEventListener("input", (event) => {
      const value = event.currentTarget.value.trim() === "" ? NaN : Number(event.currentTarget.value);
      proposal.quantity = Number.isFinite(value) && value >= 0 ? value : null;
      const totals = assistant.querySelector("[data-keg-speech-totals]");
      if (totals) totals.textContent = getKegSpeechCountSummary(sourceItems);
    });
    row.querySelector(".speech-remove-proposal")?.addEventListener("click", () => {
      inventorySpeechProposals = inventorySpeechProposals.filter((entry) => entry.id !== proposal.id);
      renderInventorySpeechAssistant();
    });
  });
  assistant.querySelector(".inventory-speech-apply")?.addEventListener("click", applyReviewedInventorySpeechChanges);
}

function cleanInventorySpeechRecognitionText(value) {
  return String(value || "")
    .replace(/\b(schnapps)(?:[\s,]+\1)+\b/gi, "$1")
    .trim();
}

let inventorySpeechReviewAfterStop = null;
let inventorySpeechKeyboardCounting = false;

function startInventorySpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition || inventorySpeechRecognition) return;
  inventorySpeechListening = true;
  inventorySpeechKeyboardCounting = false;
  const recognition = new SpeechRecognition();
  inventorySpeechRecognition = recognition;
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = true;
  const startingTranscript = inventorySpeechTranscript.trim();
  recognition.onstart = () => {
    if (inventorySpeechRecognition !== recognition) return;
    inventorySpeechMessage = "Listening...";
    renderInventorySpeechAssistant();
  };
  recognition.onresult = (event) => {
    if (inventorySpeechRecognition !== recognition) return;
    inventorySpeechProposals = [];
    const phrases = [];
    // Results are cumulative for this session. Rebuild rather than append repeats.
    for (let index = 0; index < event.results.length; index += 1) {
      const words = cleanInventorySpeechRecognitionText(event.results[index][0].transcript);
      if (words) phrases.push(words);
    }
    inventorySpeechTranscript = cleanInventorySpeechRecognitionText(
      [startingTranscript, ...phrases].filter(Boolean).join(", "),
    );
    inventorySpeechMessage = inventorySpeechReviewAfterStop ? "Finishing count..." : "Listening...";
    renderInventorySpeechAssistant();
  };
  recognition.onerror = (event) => {
    if (inventorySpeechRecognition !== recognition) return;
    inventorySpeechMessage = {
      "not-allowed": "Microphone permission was not granted.",
      "service-not-allowed": "Voice input is not available in this browser.",
      "audio-capture": "No microphone was found.",
      "no-speech": "I didn't hear anything. Try again, or type the count below.",
      network: "Voice input could not reach the speech service.",
    }[event.error] || "Voice input stopped. You can continue in the text box.";
    renderInventorySpeechAssistant();
  };
  recognition.onend = () => {
    if (inventorySpeechRecognition !== recognition) return;
    inventorySpeechListening = false;
    inventorySpeechRecognition = null;
    const review = inventorySpeechReviewAfterStop;
    inventorySpeechReviewAfterStop = null;
    if (review) { review(); return; }
    if (inventorySpeechMessage === "Listening...") {
      inventorySpeechMessage = inventorySpeechTranscript.trim()
        ? "Count kept. Tap Finish Count / Review when ready."
        : "I didn't hear anything. Try again, or type the count below.";
    }
    renderInventorySpeechAssistant();
  };
  inventorySpeechMessage = "Starting microphone...";
  renderInventorySpeechAssistant();
  try { recognition.start(); }
  catch {
    inventorySpeechListening = false;
    inventorySpeechRecognition = null;
    inventorySpeechMessage = "Voice input could not start. Type or use keyboard dictation, then tap Finish Count / Review.";
    renderInventorySpeechAssistant();
  }
}

function stopInventorySpeechRecognition({ review = null } = {}) {
  const recognition = inventorySpeechRecognition;
  inventorySpeechListening = false;
  inventorySpeechKeyboardCounting = false;
  inventorySpeechReviewAfterStop = review;
  if (recognition && review) {
    inventorySpeechMessage = "Finishing count...";
    renderInventorySpeechAssistant();
    try { recognition.stop(); return; } catch { /* Review the retained transcript. */ }
  }
  // Discard callbacks from an old session after Clear or a cooler change.
  inventorySpeechRecognition = null;
  inventorySpeechReviewAfterStop = null;
  if (recognition) { try { recognition.abort(); } catch { /* Already stopped. */ } }
  if (review) { review(); return; }
  inventorySpeechMessage = inventorySpeechTranscript.trim() ? "Ready to review." : "Count stopped.";
  renderInventorySpeechAssistant();
}

function buildCompletedInventorySectionChanges(group, submittedChanges) {
  const changes = new Map(submittedChanges.map((change) => [change.id, change]));
  inventoryItems.forEach((item) => {
    if (item.group !== group || isInventoryCountExcluded(item) || changes.has(item.id)) return;
    changes.set(item.id, { id: item.id, target: "inventory", value: "0" });
  });
  const submittedAt = new Date().toISOString();
  const receivedCounts = { ...inventoryCountedItemsAt };
  changes.forEach((change) => { receivedCounts[change.id] = submittedAt; });
  const sections = getInventoryCountSections(inventoryItems, receivedCounts);
  const cabinets = sections.filter((section) => section.name !== "Other");
  if (cabinets.length && cabinets.every((section) => section.complete)) {
    const other = sections.find((section) => section.name === "Other");
    other?.missing.forEach((item) => {
      if (isWeeklyCountOnlyInventoryItem(item)) return;
      changes.set(item.id, { id: item.id, target: "inventory", value: "0" });
    });
  }
  return [...changes.values()];
}

async function submitInventoryCount() {
  if (inventoryCountSubmitting) return;
  if (weeklyPlanUpdating || parAgentRunning || !inventorySharedInitialized) {
    inventorySharedSaveError = "";
    inventorySharedMessage = !inventorySharedInitialized
      ? "Inventory is still connecting. Your counts remain here; retry when loading finishes."
      : "The dashboard is still updating the plan. Wait for it to finish, then press Bottle inventory verified again.";
    renderInventorySummary();
    return;
  }
  if (getCurrentWeeklyPlanSnapshot(parAgentState?.recommendations, new Date())) {
    openMondayRunStep("orders", "weekly-plan");
    return;
  }
  const reasonInput = document.querySelector("#inventory-snapshot-reason");
  if (!isEasternMonday()) {
    weeklyPlanOutsideMondayReason = clean(reasonInput?.value || weeklyPlanOutsideMondayReason);
    if (!weeklyPlanOutsideMondayReason) {
      const reasonField = document.querySelector("#inventory-snapshot-reason-field");
      if (reasonField) reasonField.hidden = false;
      inventorySharedMessage = "Enter a reason for submitting after Monday.";
      reasonInput?.focus();
      renderInventory();
      return;
    }
  }
  inventoryCountSubmitting = true;
  if (inventorySubmitCountButton) {
    inventorySubmitCountButton.disabled = true;
    inventorySubmitCountButton.textContent = "Saving snapshot...";
  }
  try {
    const retryingSavedSnapshot = Boolean(getCurrentMondayInventorySnapshot(inventoryHistory, new Date()))
      && !clean(parAgentState?.recommendations?.weeklyPlanRecalledAt);
    if (!retryingSavedSnapshot) {
      await refreshInventoryForSubmit();
      const changes = inventoryItems
        .filter((item) => !isInventoryCountExcluded(item))
        .map((item) => ({ id: item.id, value: clean(item.onHandDisplay) }));
      if (!changes.length) throw new Error("Enter inventory counts before submitting.");
      if (changes.some((change) => change.value === "" || !Number.isFinite(Number(change.value)) || Number(change.value) < 0)) {
        throw new Error("Enter a valid on-hand count for each counted item before submitting. Existing counts are preserved.");
      }
      const saved = await runSharedInventoryAction({
        action: "batch-update-fields", source: "section-count",
        changes: changes.map((change) => ({ id: change.id, field: "onHand", value: change.value, expectedValue: clean(inventoryOnHandOverrides[change.id]) })),
      }, { successMessage: "Counts saved. Saving weekly snapshot...", rebuild: true });
      if (!saved) throw new Error("The inventory count could not be saved. It is preserved for retry.");
    }
    const published = await runWeeklyPlanUpdate();
    if (!published) throw new Error(weeklyPlanRefreshMessage || "Counts are saved, but the weekly snapshot needs a retry. Press Bottle inventory verified again.");
    inventorySharedMessage = "Cooler and inventory counts saved to the weekly snapshot.";
  } catch (error) {
    inventorySharedMessage = error.message;
  } finally {
    inventoryCountSubmitting = false;
    renderInventory();
    renderWeeklyPlan();
    renderDashboardOverview();
  }
}

async function applyReviewedInventorySpeechChanges() {
  const changes = buildSpeechInventoryChanges(inventorySpeechProposals);
  let inventoryChanges = changes.filter((change) => change.target === "inventory");
  const kegChanges = changes.filter((change) => change.target === "keg");
  if (!changes.length || inventorySpeechApplying) return;
  if (inventoryChanges.length && inventorySpeechProposals.some(speechProposalNeedsReview)) {
    inventorySpeechMessage = "Match or skip the remaining entries before submitting this section's count.";
    renderInventorySpeechAssistant();
    return;
  }
  if (inventoryChanges.length && !inventorySharedInitialized) {
    inventorySpeechMessage = "Shared Inventory must be available before applying these counts.";
    renderInventorySpeechAssistant();
    return;
  }
  if (kegChanges.length && !parAgentState?.initialized) {
    inventorySpeechMessage = "Shared Keg Levels must be available before applying these counts.";
    renderInventorySpeechAssistant();
    return;
  }
  const submittedCabinet = inventorySpeechInventoryScope === "mixer" ? "Mixer Cabinet" : "Liquor Cabinet";

  if (!confirmDashboardAction(
    `Apply ${changes.length} reviewed count${changes.length === 1 ? "" : "s"}?`,
    [
      `${inventoryChanges.length} Inventory field${inventoryChanges.length === 1 ? "" : "s"}.`,
      `${kegChanges.length} Keg Levels field${kegChanges.length === 1 ? "" : "s"}.`,
    ],
    inventoryChanges.length
      ? `${submittedCabinet} will be submitted. Only reviewed items will be updated. Other counts stay unchanged.`
      : "Only the reviewed on-hand values will change.",
  )) return;
  inventorySpeechApplying = true;
  inventorySpeechMessage = "Applying reviewed counts...";
  renderInventorySpeechAssistant();
  try {
    if (inventoryChanges.length) {
      const saved = await runSharedInventoryAction({
        action: "batch-update-fields",
        source: "speech",
        changes: inventoryChanges.map((change) => ({ id: change.id, field: "onHand", value: change.value })),
      }, { successMessage: "Reviewed Inventory counts saved.", rebuild: true });
      if (!saved) throw new Error("Inventory counts did not finish saving.");
    }
    if (kegChanges.length) {
      kegChanges.forEach((change) => {
        if (change.id.startsWith("keg-on-deck:")) {
          const key = change.id.replace(/^keg-on-deck:/, "");
          const saved = kegOnDeckOverrides[key];
          if (!saved || typeof saved !== "object") return;
          kegOnDeckOverrides[key] = {
            ...saved,
            onHand: change.value,
            onHandUnit: normalizeTitle(saved.kind) === "liquor" ? "oz" : "keg",
            updatedAt: new Date().toISOString(),
          };
          return;
        }
        const key = change.id.replace(/^keg:/, "");
        kegOnHandOverrides[key] = change.value;
      });
      saveKegOnHandOverrides();
      saveKegOnDeckOverrides();
      scheduleParAgentStateSync({ immediate: true });
      const saved = await flushPendingParAgentStateSync();
      if (!saved) throw new Error("Keg Levels counts did not finish saving.");
    }
    inventorySpeechTranscript = "";
    inventorySpeechProposals = [];
    inventorySpeechMessage = inventoryChanges.length
      ? `${submittedCabinet} count received. Reviewed counts saved.`
      : `${changes.length} reviewed count${changes.length === 1 ? "" : "s"} applied.`;
  } catch (error) {
    inventorySpeechMessage = `${error.message} The reviewed list is still here for retry.`;
  } finally {
    inventorySpeechApplying = false;
    renderInventory();
    renderKegLevels();
  }
}

function renderInventoryStockTable(groupedItems) {
  inventoryTable.innerHTML = "";
  if (inventorySubmitCountButton) {
    inventorySubmitCountButton.disabled = inventoryCountSubmitting || !inventorySharedInitialized;
    inventorySubmitCountButton.textContent = inventoryCountSubmitting ? "Saving verified inventory..." : "Bottle inventory verified";
    inventorySubmitCountButton.onclick = () => void submitInventoryCount();
  }
  const filter = document.querySelector("#inventory-group-filter");
  const selectedGroup = filter?.dataset.group || "all";
  if (filter) {
    filter.onclick = (event) => {
      const button = event.target.closest("[data-inventory-group-filter]");
      if (!button || !filter.contains(button)) return;
      const group = button.dataset.inventoryGroupFilter;
      if (!["all", "Liquor Cabinet", "Mixer Cabinet", "Other"].includes(group)) return;
      filter.dataset.group = group;
      filter.querySelector(".keg-wall-filter__title").textContent = group === "all" ? "Current Inventory" : group;
      filter.querySelectorAll("[data-inventory-group-filter]").forEach((option) => {
        const active = option.dataset.inventoryGroupFilter === group;
        option.classList.toggle("is-active", active);
        option.setAttribute("aria-pressed", String(active));
      });
      filter.open = false;
      filter.querySelector("summary").focus();
      renderInventoryStockTable(groupInventoryForDisplay(getVisibleInventoryItems()));
    };
  }
  const groups = new Map(groupedItems);
  ["Liquor Cabinet", "Mixer Cabinet", "Other"].forEach((groupName) => {
    if (selectedGroup !== "all" && selectedGroup !== groupName) return;
    const items = groups.get(groupName) || [];
    if (selectedGroup === "all") inventoryTable.append(createInventoryGroupRow(groupName, 2));
    items.forEach((item) => inventoryTable.append(createInventoryRow(item, "stock")));
  });
}

async function addCustomInventoryItem(event) {
  event.preventDefault();
  const name = clean(customInventoryNameInput?.value || "");
  if (!name) return;

  const id = editingCustomInventoryId || slugify(name);
  const existing = findInventoryItem(id);
  const group = clean(customInventoryGroupInput?.value) || getInventoryGroup(name, "Custom Inventory");
  const onHandDisplay = normalizeInventoryInputValue(customInventoryOnHandInput?.value || "", false);
  const parDisplay = normalizeInventoryInputValue(customInventoryParInput?.value || "", false);
  const packSize = normalizePackSize(customInventoryPackSizeInput?.value || 1);
  const casePackaged = packSize > 1;
  const caseCost = toNumber(customInventoryUnitCostInput?.value);
  const unitCost = getInventoryUnitCost(caseCost, packSize);
  const vendorProduct = getVendorMapping(id) || getCustomInventoryVendorProduct(name, group);

  if (existing && !existing.isCustomInventory && !editingCustomInventoryId) {
    if (onHandDisplay) inventoryOnHandOverrides[id] = onHandDisplay;
    if (parDisplay) inventoryParOverrides[id] = parDisplay;
    saveInventoryOnHandOverrides();
    saveInventoryParOverrides();
    existing.onHandDisplay = inventoryOnHandOverrides[id] ?? existing.onHandDisplay;
    existing.parDisplay = inventoryParOverrides[id] ?? existing.parDisplay;
    recalculateInventoryItem(existing);
    if (onHandDisplay) scheduleInventoryFieldSync(id, "onHand", onHandDisplay);
    if (parDisplay) scheduleInventoryFieldSync(id, "par", parDisplay);
  } else {
    const nextItem = {
      id,
      name,
      group,
      onHandDisplay,
      parDisplay,
      packSize,
      casePackaged,
      caseCost,
      unitCost,
      vendorProduct,
      updatedAt: new Date().toISOString(),
    };
    customInventoryItems = [
      ...customInventoryItems.filter((item) => item.id !== id),
      nextItem,
    ];
    if (unitCost > 0) customInventoryPriceStatus.delete(id);
    saveCustomInventoryItems();
    if (onHandDisplay) inventoryOnHandOverrides[id] = onHandDisplay;
    if (parDisplay) inventoryParOverrides[id] = parDisplay;
    saveInventoryOnHandOverrides();
    saveInventoryParOverrides();
    inventoryItems = mergeCustomInventoryItems(inventoryItems.filter((item) => !item.isCustomInventory));
    await runSharedInventoryAction(
      { action: "upsert-custom", item: nextItem, countInput: onHandDisplay !== "" },
      {
        successMessage: editingCustomInventoryId
          ? `${name} was updated in shared inventory.`
          : `${name} was added to shared inventory.`,
        rebuild: true,
      },
    );

    if (unitCost <= 0 && vendorProduct) {
      await syncCustomInventoryPrice(id, { automatic: true });
    }
  }

  resetCustomInventoryForm();
  renderInventory();
}

function mergeCustomInventoryItems(baseItems) {
  const byId = new Map(baseItems.map((item) => [item.id, item]));

  customInventoryItems.forEach((item) => {
    const normalized = normalizeCustomInventoryItem(item);
    if (!normalized || byId.has(normalized.id)) return;
    byId.set(normalized.id, normalized);
  });

  return completeRecipeIngredientInventory([...byId.values()], getActiveRecipes(), {
    productFor: (id, name) => getVendorMapping(id) || getVendorMapping(slugify(normalizeIngredientAlias(name))),
    normalizeName: normalizeIngredientAlias, onHand: inventoryOnHandOverrides, pars: inventoryParOverrides,
  }).map((item) => {
    recalculateInventoryItem(item);
    return applyInventoryCountPolicy({
      ...item,
      group: inventoryGroupOverrides[item.id] || item.group,
    });
  });
}

function normalizeCustomInventoryItem(item) {
  const name = clean(item?.name || "");
  if (!name) return null;
  const id = item.id || slugify(name);
  const group = clean(item.group) || getInventoryGroup(name, "Custom Inventory");
  const onHandDisplay = Object.prototype.hasOwnProperty.call(inventoryOnHandOverrides, id)
    ? inventoryOnHandOverrides[id]
    : inventorySharedInitialized ? "" : clean(item.onHandDisplay);
  const parDisplay = inventoryParOverrides[id] ?? clean(item.parDisplay);
  const packSize = normalizePackSize(item.packSize || 1);
  const casePackaged = Boolean(item.casePackaged) || packSize > 1;
  const caseCost = toNumber(item.caseCost) || (toNumber(item.unitCost) * packSize);
  const unitCost = getInventoryUnitCost(caseCost, packSize);
  const vendorProduct = getVendorMapping(id) || item.vendorProduct || getCustomInventoryVendorProduct(name, group);
  const priceSource = clean(vendorProduct?.syncVendor || vendorProduct?.vendor);
  const normalized = {
    id,
    name,
    group,
    allowsDecimal: false,
    sourceSection: "Custom Inventory",
    onHandDisplay,
    casePackaged,
    packSize,
    legacyPackSize: 1,
    caseCost,
    baseUnitCost: unitCost,
    unitCost,
    vendorProduct,
    parDisplay,
    note: unitCost > 0
      ? `${priceSource || "Manual"} price`
      : "Price needed",
    isCustomInventory: true,
    matchedSku: clean(item.matchedSku),
    priceUpdatedAt: clean(item.priceUpdatedAt),
  };
  recalculateInventoryItem(normalized);
  return normalized;
}

function editCustomInventoryItem(id) {
  const item = customInventoryItems.find((entry) => entry.id === id);
  if (!item) return;
  editingCustomInventoryId = id;
  customInventoryNameInput.value = item.name || "";
  customInventoryGroupInput.value = item.group || "Other";
  customInventoryOnHandInput.value = item.onHandDisplay || "";
  customInventoryParInput.value = item.parDisplay || "";
  customInventoryPackSizeInput.value = String(item.packSize || 1);
  customInventoryUnitCostInput.value = toNumber(item.caseCost) > 0 ? String(item.caseCost) : "";
  customInventorySubmitButton.textContent = "Update item";
  customInventoryCancelButton.hidden = false;
  const editor = document.querySelector("#custom-inventory-editor");
  if (editor) editor.open = true;
  customInventoryNameInput.focus();
}

function resetCustomInventoryForm() {
  editingCustomInventoryId = "";
  customInventoryForm?.reset();
  if (customInventoryPackSizeInput) customInventoryPackSizeInput.value = "1";
  if (customInventorySubmitButton) customInventorySubmitButton.textContent = "Save";
  if (customInventoryCancelButton) customInventoryCancelButton.hidden = true;
  const editor = document.querySelector("#custom-inventory-editor");
  if (editor) editor.open = false;
}

function getCustomInventoryVendorProduct(name, group) {
  const bottleOz = getBottleOzFromInventoryName(name);
  if (bottleOz <= 0) return null;
  const syncVendor = group === "Liquor Cabinet" ? "OHLQ" : "Provi";
  return {
    vendor: syncVendor,
    syncVendor,
    productName: clean(name),
    bottleOz,
  };
}

function getBottleOzFromInventoryName(name) {
  const text = clean(name);
  const literMatch = text.match(/(\d+(?:\.\d+)?)\s*l\b/i);
  if (literMatch) return Number.parseFloat(literMatch[1]) * 33.814;
  const mlMatch = text.match(/(\d+(?:\.\d+)?)\s*ml\b/i);
  if (mlMatch) return Number.parseFloat(mlMatch[1]) * 0.033814;
  const ozMatch = text.match(/(\d+(?:\.\d+)?)\s*oz\b/i);
  return ozMatch ? Number.parseFloat(ozMatch[1]) : 0;
}

async function syncCustomInventoryPrice(id, { automatic = false } = {}) {
  const item = customInventoryItems.find((entry) => entry.id === id);
  if (!item) return;
  const vendorProduct = getVendorMapping(id) || item.vendorProduct || getCustomInventoryVendorProduct(item.name, item.group);
  if (!vendorProduct?.bottleOz) {
    customInventoryPriceStatus.set(id, "Add the bottle size to the item name before finding a price.");
    renderInventory();
    return;
  }

  customInventoryPriceStatus.set(id, `Checking ${vendorProduct.syncVendor}...`);
  renderInventory();

  try {
    const response = await fetch("/api/vendor-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope: vendorProduct.syncVendor,
        items: [{
          id,
          name: item.name,
          priceType: "ingredient",
          syncVendor: vendorProduct.syncVendor,
          vendorProduct,
        }],
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result?.error || "Price lookup failed.");
    const update = (result.updates || []).find((entry) => entry.id === id);
    if (!update || !isRoughlyEqual(update.bottleOz, vendorProduct.bottleOz)) {
      throw new Error(`No exact ${formatPackageSizeFromOz(vendorProduct.bottleOz)} match was found.`);
    }

    const nextItem = {
      ...item,
      caseCost: update.bottlePrice * normalizePackSize(item.packSize),
      unitCost: update.bottlePrice,
      vendorProduct: {
        ...vendorProduct,
        preferredSku: update.matchedSku || vendorProduct.preferredSku || "",
      },
      matchedSku: update.matchedSku || "",
      priceUpdatedAt: update.updatedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    customInventoryItems = [
      ...customInventoryItems.filter((entry) => entry.id !== id),
      nextItem,
    ];
    saveCustomInventoryItems();
    inventoryItems = mergeCustomInventoryItems(inventoryItems.filter((entry) => !entry.isCustomInventory));
    customInventoryPriceStatus.set(
      id,
      `${update.matchedProductName || item.name} ${update.matchedSize || ""} linked at ${money(update.bottlePrice)}.`,
    );
    await runSharedInventoryAction(
      { action: "upsert-custom", item: nextItem },
      {
        successMessage: `${item.name} pricing was linked from ${vendorProduct.syncVendor}.`,
        rebuild: true,
      },
    );
  } catch (error) {
    customInventoryPriceStatus.set(
      id,
      automatic
        ? `Count saved. Price still needed: ${error.message}`
        : error.message,
    );
    renderInventory();
  }
}

async function deleteCustomInventoryItem(id) {
  const item = customInventoryItems.find((entry) => entry.id === id);
  if (!confirmDashboardAction(
    `Remove ${item?.name || "this custom item"} from shared inventory?`,
    ["Its saved on-hand count, par, position, and linked pricing will also be removed."],
    "This change affects every signed-in manager.",
  )) return;

  customInventoryItems = customInventoryItems.filter((item) => item.id !== id);
  delete inventoryOnHandOverrides[id];
  delete inventoryParOverrides[id];
  saveCustomInventoryItems();
  saveInventoryOnHandOverrides();
  saveInventoryParOverrides();
  inventoryItems = inventoryItems.filter((item) => item.id !== id);
  inventoryItemOrder = inventoryItemOrder.filter((itemId) => itemId !== id);
  saveInventoryItemOrder();
  customInventoryPriceStatus.delete(id);
  if (editingCustomInventoryId === id) resetCustomInventoryForm();
  renderInventory();
  await runSharedInventoryAction(
    { action: "delete-custom", id },
    { successMessage: "The custom item was removed from shared inventory." },
  );
}

function renderInventoryOrderTable(reorderItems) {
  if (!inventoryOrderTable) return;
  inventoryOrderTable.innerHTML = "";

  if (!reorderItems.length) {
    inventoryOrderTable.innerHTML = `<tr><td colspan="7" class="muted">Nothing needs to be ordered right now.</td></tr>`;
    return;
  }

  groupInventoryForDisplay(reorderItems).forEach(([groupName, items]) => {
    inventoryOrderTable.append(createInventoryGroupRow(groupName));
    items.forEach((item) => inventoryOrderTable.append(createInventoryRow(item, "order")));
  });

  const vendorTotals = getInventoryVendorTotals(reorderItems);
  ["OHLQ", "Proof"].forEach((vendorName) => {
    const total = vendorTotals.get(vendorName) || 0;
    inventoryOrderTable.append(createInventoryTotalRow(`${vendorName} reorder total`, money(total), "inventory-subtotal-row"));
  });

  const reorderCost = sum(reorderItems.filter((item) => !item.excludeFromInventoryValue).map((item) => getInventoryRoundedOrderQuantity(item) * item.unitCost));
  inventoryOrderTable.append(createInventoryTotalRow("Estimated reorder total", money(reorderCost)));
}

function createInventoryGroupRow(groupName, columnCount = 7) {
  const row = document.createElement("tr");
  row.className = "inventory-group-row";
  row.dataset.inventoryGroup = groupName;
  if (columnCount === 2) {
    row.addEventListener("dragover", (event) => {
      if (!draggedInventoryItemId) return;
      event.preventDefault();
      row.classList.add("inventory-row--drag-target");
    });
    row.addEventListener("dragleave", () => row.classList.remove("inventory-row--drag-target"));
    row.addEventListener("drop", (event) => {
      event.preventDefault();
      row.classList.remove("inventory-row--drag-target");
      moveInventoryItemToCabinet(draggedInventoryItemId, groupName);
    });
  }
  row.innerHTML = `<td colspan="${columnCount}">${escapeHtml(groupName)}</td>`;
  return row;
}

function createInventoryTotalRow(label, value, className = "inventory-total-row") {
  const row = document.createElement("tr");
  row.className = className;
  row.innerHTML = `
    <td colspan="6"><strong>${escapeHtml(label)}</strong></td>
    <td><strong>${escapeHtml(value)}</strong></td>
  `;
  return row;
}

function getInventoryVendorTotals(items) {
  const totals = new Map();

  items.forEach((item) => {
    if (item.excludeFromInventoryValue) return;
    const vendorName = item.vendorProduct?.vendor || "Other";
    const currentTotal = totals.get(vendorName) || 0;
    totals.set(vendorName, currentTotal + getInventoryRoundedOrderQuantity(item) * item.unitCost);
  });

  return totals;
}

function createInventoryRow(item, mode) {
  const row = document.createElement("tr");
  const notCounted = isInventoryCountExcluded(item);
  row.dataset.inventoryId = item.id;
  if (mode === "stock") row.dataset.globalSearchKey = `inventory:${item.id}`;
  const orderQuantityForMode = mode === "order" ? getInventoryRoundedOrderQuantity(item) : item.orderQuantity;
  const costCell = item.unitCost > 0
    ? (mode === "order" ? money(orderQuantityForMode * item.unitCost) : money(item.totalValue))
    : '<span class="inventory-order-zero">Price needed</span>';
  const orderCell = item.orderHoldReason
    ? '<span class="table-note table-note--warning">Review needed</span>'
    : mode === "order" ? getInventoryOrderCell(item, orderQuantityForMode) : formatInventoryQuantity(item.orderDisplay);
  const packLabel = item.casePackaged ? `${formatNumber(item.packSize)} / case` : "Each";
  row.className = mode === "order" && item.orderQuantity > 0 ? "inventory-row--order" : "";
  const inputMode = item.allowsDecimal ? "decimal" : "numeric";
  const isRowEditing = Boolean(inventoryRowEditState[item.id]);
  const rollingPlan = item.orderingPlan?.rollingIngredientVersion === 1;
  const twoWeekNeed = rollingPlan && !item.orderHoldReason
    ? formatInventoryQuantity(item.orderingPlan.cocktailPrepRequiredBottles)
    : '<span class="inventory-order-zero">-</span>';
  const fallbackSetting = mode === "stock" && !rollingPlan && !isKitchenManagedInventoryItem(item) ? `
    <label class="ordering-fallback-setting"><span>Fallback stock target (units)</span>
      <input class="inventory-input inventory-input--par" data-field="par" name="inventory-par-${escapeHtml(item.id)}" type="text" inputmode="${inputMode}" value="${escapeHtml(item.parDisplay)}" aria-label="Fallback stock target for ${escapeHtml(item.name)}" ${isRowEditing ? "" : "readonly"}>
    </label>` : "";
  const linkedNotes = [];
  if (mode === "stock" && (isRowEditing || customInventoryPriceStatus.has(item.id))) {
    linkedNotes.push(`
      <div class="inventory-row-controls">
        ${isRowEditing ? `
          <button class="icon-button inventory-move-up" type="button" title="Move up" aria-label="Move ${escapeHtml(item.name)} up">&uarr;</button>
          <button class="icon-button inventory-move-down" type="button" title="Move down" aria-label="Move ${escapeHtml(item.name)} down">&darr;</button>
          ${item.isCustomInventory ? `
            <button class="mini-button custom-inventory-edit" type="button">Edit item</button>
            <button class="mini-button mini-button--danger custom-inventory-delete" data-custom-inventory-id="${escapeHtml(item.id)}" type="button">Remove</button>
          ` : ""}
        ` : ""}
      </div>
      ${customInventoryPriceStatus.has(item.id) ? `<span class="table-note">${escapeHtml(customInventoryPriceStatus.get(item.id))}</span>` : ""}
    `);
  }
  const unitCostCell = item.unitCost > 0
    ? money(item.unitCost)
    : '<span class="inventory-order-zero">Price needed</span>';
  row.innerHTML = `
    <td><strong ${mode === "stock" ? 'class="inventory-item-drag-target" draggable="true" tabindex="0" title="Drag to reorder; use arrow keys when focused"' : ""}>${escapeHtml(item.name)}</strong>${isRowEditing && item.note ? `<span class="table-note">${escapeHtml(item.note)}</span>` : ""}${linkedNotes.join("")}
      ${isRowEditing ? fallbackSetting : ""}
    </td>
    <td>${notCounted ? `<span class="inventory-not-counted">${isKitchenManagedInventoryItem(item) ? "Kitchen managed" : "Not counted"}</span>` : mode === "stock" ? `<input class="inventory-input" data-field="onHand" name="inventory-on-hand-${escapeHtml(item.id)}" type="text" inputmode="${inputMode}" pattern="${item.allowsDecimal ? "[0-9]*[.]?[0-9]*" : "[0-9]*"}" autocomplete="off" autocapitalize="off" spellcheck="false" data-1p-ignore="true" data-lpignore="true" data-form-type="other" value="${escapeHtml(getInventoryDisplayValue(item, "onHand"))}" aria-label="On hand for ${escapeHtml(item.name)}">` : formatInventoryQuantity(item.onHandDisplay)}</td>
    ${mode === "order" ? `<td data-cell="two-week-need">${twoWeekNeed}</td>
    <td data-cell="order" class="${item.orderQuantity > 0 ? "inventory-order-flag" : "muted"}">${orderCell}</td>
    <td>${escapeHtml(packLabel)}</td>
    <td>${unitCostCell}</td>
    <td data-cell="cost">${costCell}</td>` : ""}
  `;
  if (mode === "stock") {
    row.querySelectorAll("input").forEach((input) => {
      const field = input.dataset.field;
      input.addEventListener("focus", () => input.select());
      input.addEventListener("input", () => previewInventoryValue(item.id, field, input.value, row));
      input.addEventListener("change", () => commitInventoryValue(item.id, field, input.value));
      input.addEventListener("blur", () => {
        commitInventoryValue(item.id, field, input.value);
        input.value = getInventoryDisplayValue(findInventoryItem(item.id), field);
        syncInventoryRowCells(row, findInventoryItem(item.id));
        renderInventoryPanels();
      });
    });
    row.querySelector(".inventory-row-edit-toggle")?.addEventListener("click", () => toggleInventoryRowEdit(item.id));
    row.querySelector(".custom-inventory-edit")?.addEventListener("click", () => editCustomInventoryItem(item.id));
    row.querySelector(".custom-inventory-delete")?.addEventListener("click", () => deleteCustomInventoryItem(item.id));
    row.querySelector(".inventory-move-up")?.addEventListener("click", () => moveInventoryItem(item.id, -1));
    row.querySelector(".inventory-move-down")?.addEventListener("click", () => moveInventoryItem(item.id, 1));
    const dragHandle = row.querySelector(".inventory-item-drag-target");
    dragHandle?.addEventListener("keydown", (event) => {
      if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      moveInventoryItem(item.id, event.key === "ArrowUp" ? -1 : 1);
      inventoryTable.querySelector(`[data-inventory-id="${CSS.escape(item.id)}"] .inventory-item-drag-target`)?.focus();
    });
    let touchDrag = null;
    const finishTouchDrag = (event, canceled = false) => {
      if (!touchDrag || touchDrag.pointerId !== event.pointerId) return;
      const { targetId, targetGroup, after } = touchDrag;
      touchDrag = null;
      draggedInventoryItemId = "";
      row.classList.remove("is-dragging");
      inventoryTable.querySelectorAll(".inventory-row--drag-target").forEach((target) => target.classList.remove("inventory-row--drag-target"));
      if (!canceled && targetId) reorderInventoryItemBefore(item.id, targetId, after);
      else if (!canceled && targetGroup) moveInventoryItemToCabinet(item.id, targetGroup);
    };
    dragHandle?.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse") return;
      event.preventDefault();
      touchDrag = { pointerId: event.pointerId, targetId: null, after: false };
      draggedInventoryItemId = item.id;
      dragHandle.setPointerCapture(event.pointerId);
      row.classList.add("is-dragging");
    });
    dragHandle?.addEventListener("pointermove", (event) => {
      if (!touchDrag || touchDrag.pointerId !== event.pointerId) return;
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("tr[data-inventory-id], tr[data-inventory-group]");
      inventoryTable.querySelectorAll(".inventory-row--drag-target").forEach((entry) => entry.classList.remove("inventory-row--drag-target"));
      touchDrag.targetId = null;
      touchDrag.targetGroup = null;
      if (target && inventoryTable.contains(target) && target.dataset.inventoryGroup) {
        touchDrag.targetGroup = target.dataset.inventoryGroup;
        target.classList.add("inventory-row--drag-target");
      }
      if (target && inventoryTable.contains(target) && canReorderInventoryItems(item.id, target.dataset.inventoryId)) {
        touchDrag.targetId = target.dataset.inventoryId;
        const bounds = target.getBoundingClientRect();
        touchDrag.after = event.clientY > bounds.top + bounds.height / 2;
        target.classList.add("inventory-row--drag-target");
      }
    });
    dragHandle?.addEventListener("pointerup", (event) => finishTouchDrag(event));
    dragHandle?.addEventListener("pointercancel", (event) => finishTouchDrag(event, true));
    dragHandle?.addEventListener("lostpointercapture", (event) => finishTouchDrag(event, true));
    dragHandle?.addEventListener("dragstart", (event) => {
      draggedInventoryItemId = item.id;
      row.classList.add("is-dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", item.id);
    });
    dragHandle?.addEventListener("dragend", () => {
      draggedInventoryItemId = "";
      row.classList.remove("is-dragging");
      document.querySelectorAll(".inventory-row--drag-target").forEach((target) => target.classList.remove("inventory-row--drag-target"));
    });
    row.addEventListener("dragover", (event) => {
      if (!canReorderInventoryItems(draggedInventoryItemId, item.id)) return;
      event.preventDefault();
      row.classList.add("inventory-row--drag-target");
    });
    row.addEventListener("dragleave", () => row.classList.remove("inventory-row--drag-target"));
    row.addEventListener("drop", (event) => {
      event.preventDefault();
      row.classList.remove("inventory-row--drag-target");
      const bounds = row.getBoundingClientRect();
      reorderInventoryItemBefore(draggedInventoryItemId, item.id, event.clientY > bounds.top + bounds.height / 2);
    });
  }
  return row;
}

function getSortedInventoryGroupItems(group) {
  return inventoryItems
    .filter((item) => item.group === group)
    .sort((a, b) => getInventorySortKey(a).localeCompare(getInventorySortKey(b)));
}

function canReorderInventoryItems(sourceId, targetId) {
  if (!sourceId || !targetId || sourceId === targetId) return false;
  const source = findInventoryItem(sourceId);
  const target = findInventoryItem(targetId);
  return Boolean(source && target);
}

function moveInventoryItem(id, direction) {
  const item = findInventoryItem(id);
  if (!item) return;
  const groupItems = getSortedInventoryGroupItems(item.group);
  const currentIndex = groupItems.findIndex((entry) => entry.id === id);
  const target = groupItems[currentIndex + direction];
  if (!target) return;
  const fullOrder = getCompleteInventoryItemOrder();
  const sourceIndex = fullOrder.indexOf(id);
  const targetIndex = fullOrder.indexOf(target.id);
  [fullOrder[sourceIndex], fullOrder[targetIndex]] = [fullOrder[targetIndex], fullOrder[sourceIndex]];
  persistInventoryItemOrder(fullOrder);
}

function reorderInventoryItemBefore(sourceId, targetId, after = false) {
  if (!canReorderInventoryItems(sourceId, targetId)) return;
  const fullOrder = getCompleteInventoryItemOrder().filter((id) => id !== sourceId);
  const targetIndex = fullOrder.indexOf(targetId);
  fullOrder.splice(targetIndex + (after ? 1 : 0), 0, sourceId);
  draggedInventoryItemId = "";
  const source = findInventoryItem(sourceId);
  const target = findInventoryItem(targetId);
  persistInventoryItemOrder(fullOrder, source.group !== target.group ? { id: sourceId, group: target.group } : null);
}

function applyInventoryCabinetMove({ id, group }) {
  if (!id || !["Liquor Cabinet", "Mixer Cabinet", "Other"].includes(group)) return;
  if (isInventoryCountExcluded(findInventoryItem(id))) group = "Other";
  inventoryGroupOverrides[id] = group;
  inventoryItems = inventoryItems.map((item) => item.id === id ? { ...item, group } : item);
  writeDashboardLocalStorageValue("onpar-inventory-group-overrides", inventoryGroupOverrides);
}

function moveInventoryItemToCabinet(id, group) {
  if (!findInventoryItem(id) || !["Liquor Cabinet", "Mixer Cabinet", "Other"].includes(group)) return;
  const fullOrder = getCompleteInventoryItemOrder().filter((itemId) => itemId !== id);
  const firstInGroup = fullOrder.findIndex((itemId) => findInventoryItem(itemId)?.group === group);
  fullOrder.splice(firstInGroup < 0 ? fullOrder.length : firstInGroup, 0, id);
  draggedInventoryItemId = "";
  persistInventoryItemOrder(fullOrder, { id, group });
}

function getCompleteInventoryItemOrder() {
  return ["Liquor Cabinet", "Mixer Cabinet", "Other"]
    .flatMap((group) => getSortedInventoryGroupItems(group).map((item) => item.id));
}

function persistInventoryItemOrder(itemOrder, movedItem = null) {
  if (movedItem) applyInventoryCabinetMove(movedItem);
  inventoryItemOrder = [...new Set(itemOrder)];
  saveInventoryItemOrder();
  renderInventory();
  runSharedInventoryAction(
    { action: "reorder-items", itemOrder: inventoryItemOrder, ...(movedItem ? { movedItem } : {}) },
    { successMessage: "Cabinet order saved for all managers.", applyState: false },
  );
}

function getInventoryRoundedOrderQuantity(item) {
  if (!item) return 0;
  return getRoundedOrderUnits(item.orderQuantity, item.packSize, item.casePackaged);
}

function getInventoryOrderCell(item, orderUnits) {
  const unitLabel = `${formatInventoryQuantity(orderUnits)} unit${orderUnits === 1 ? "" : "s"}`;
  if (!item.casePackaged) return escapeHtml(unitLabel);

  const caseCount = getOrderCaseCount(orderUnits, item.packSize);
  const caseLabel = `${formatNumber(caseCount)} case${caseCount === 1 ? "" : "s"}`;
  return `<strong>${escapeHtml(unitLabel)}</strong><span class="table-note">${escapeHtml(caseLabel)}</span>`;
}

function previewInventoryValue(id, field, value, row) {
  const item = findInventoryItem(id);
  if (!item) return;

  const nextValue = field === "onHand" && !clean(value) ? "0" : value;
  setInventoryItemDisplayValue(item, field, nextValue);
  syncInventoryRowCells(row, item);
  persistInventoryField(id, field, nextValue);
  renderInventoryPanels();
}

function commitInventoryValue(id, field, value) {
  const item = findInventoryItem(id);
  if (!item) return;

  const normalizedInput = normalizeInventoryInputValue(value, item.allowsDecimal);
  const normalized = field === "onHand" && !normalizedInput ? "0" : normalizedInput;
  setInventoryItemDisplayValue(item, field, normalized);
  persistInventoryField(id, field, normalized);
}

function syncInventoryRowCells(row, item) {
  if (!item) return;
  const displayItem = item.orderingPlan ? item : buildInventoryOrderingDisplay(item,
    getWeeklyPlanInventoryItems({ live: true }).find((entry) => entry.id === item.id));
  const orderCell = row.querySelector('[data-cell="order"]');
  const costCell = row.querySelector('[data-cell="cost"]');
  if (orderCell) {
    orderCell.textContent = displayItem.orderHoldReason ? "Review needed" : formatInventoryQuantity(displayItem.orderDisplay);
    orderCell.className = displayItem.orderQuantity > 0 ? "inventory-order-flag" : "muted";
  }
  const needCell = row.querySelector('[data-cell="two-week-need"]');
  if (needCell) needCell.textContent = displayItem.orderingPlan?.rollingIngredientVersion === 1 && !displayItem.orderHoldReason
    ? formatInventoryQuantity(displayItem.orderingPlan.cocktailPrepRequiredBottles) : "-";
  const reason = row.querySelector('[data-cell="ordering-reason"]');
  if (reason) reason.textContent = getInventoryOrderingReason(displayItem);
  if (costCell) {
    costCell.textContent = money(item.totalValue);
  }
}

function renderInventoryPanels() {
  const visibleItems = getVisibleInventoryItems();
  const reorderItems = getInventoryReorderItems(visibleItems);
  renderWeeklyPlan();
  renderInventorySummary(visibleItems, reorderItems);
  renderInventoryOrderTable(reorderItems);
  const byId = new Map(visibleItems.map((item) => [item.id, item]));
  inventoryTable?.querySelectorAll("tr[data-inventory-id]").forEach((row) => {
    const item = byId.get(row.dataset.inventoryId);
    if (item) syncInventoryRowCells(row, item);
  });
}

function getInventoryReorderItems(sourceItems) {
  return sourceItems.filter((item) => item.orderQuantity > 0 && !item.excludeFromOrderList);
}

function syncInventoryItemCatalogLinks() {
  const ingredientById = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));

  inventoryItems.forEach((item) => {
    item.onHandDisplay = clean(item.onHandDisplay);
    const ingredient = ingredientById.get(item.id) || null;
    item.linkedIngredientName = ingredient?.name || item.name;
    item.vendorProduct = ingredient?.vendorProduct || getVendorMapping(item.id) || item.vendorProduct || null;
    if (item.id === "non-alcoholic-beer") item.excludeFromInventoryValue = false;
    Object.assign(item, applyMappedInventoryPackageRule(item, item.vendorProduct));
    item.unitCost = getInventoryBottleCost(item, ingredient);
    item.note = getInventoryPriceSourceNote(item);
    recalculateInventoryItem(item);
  });
}

function getInventoryPriceSourceNote(item) {
  const override = priceOverrides[item.id];
  const overrideSource = clean(override?.updatedAt);
  const existingNote = /^(?:ohlq|provi) price$/i.test(clean(item.note)) ? "" : item.note;
  if (toNumber(override?.bottlePrice) > 0) {
    if (/ohlq|provi/i.test(overrideSource)) return "";
    return existingNote;
  }

  const mappedUnitPrice = toNumber(item.vendorProduct?.unitPrice)
    || (toNumber(item.vendorProduct?.casePrice) / normalizePackSize(item.vendorProduct?.packSize || 1));
  const mappedSource = clean(item.vendorProduct?.syncVendor || item.vendorProduct?.vendor);
  return mappedUnitPrice > 0 && /ohlq|provi/i.test(mappedSource) ? "" : existingNote;
}

function getInventoryBottleCost(item, ingredient) {
  const override = priceOverrides[item.id];
  const overrideBottlePrice = toNumber(override?.bottlePrice);
  if (overrideBottlePrice > 0) return overrideBottlePrice;

  const mappedUnitPrice = toNumber(item.vendorProduct?.unitPrice)
    || (toNumber(item.vendorProduct?.casePrice) / normalizePackSize(item.vendorProduct?.packSize || 1));
  if (mappedUnitPrice > 0) return mappedUnitPrice;

  if (ingredient) {
    const catalogBottleCost = getIngredientBottleCost(ingredient);
    if (catalogBottleCost > 0) return catalogBottleCost;
  }

  return item.baseUnitCost || item.unitCost || 0;
}

function getVisibleInventoryItems() {
  const planById = new Map(getWeeklyPlanInventoryItems({ live: true }).map((item) => [item.id, item]));
  return inventoryItems.map((item) => buildInventoryOrderingDisplay(item, planById.get(item.id)));
}

function buildInventoryOrderingDisplay(item, plan) {
  if (plan?.rollingIngredientVersion !== 1) return { ...item, orderingPlan: plan || null };
  return {
    ...item,
    orderingPlan: plan,
    orderQuantity: plan.orderUnits,
    orderDisplay: String(plan.orderUnits),
    orderHoldReason: plan.orderHoldReason,
  };
}

function getInventoryOrderingReason(item) {
  const plan = item.orderingPlan;
  if (plan?.rollingIngredientVersion === 1) {
    if (plan.orderHoldReason) return `Cannot calculate the two-week order yet: ${plan.orderHoldReason}`;
    return `${plan.rollingPlanReason} These are the weekly plan ingredient quantities and use its saved counts when available. The full Weekly Plan also includes liquor-tap refill orders and vendor minimum adjustments.`;
  }
  return item.orderHoldReason || `This item is outside the two-week cocktail ingredient calculation. Its saved stock target and counted inventory determine the shortage, rounded to its order pack. Review the Weekly Plan before ordering.`;
}

function renderCabinetReserveSettings() {
  const container = document.querySelector("#cabinet-reserve-settings");
  if (!container) return;
  container.innerHTML = `<dl class="cabinet-reserve-list">${Object.entries(getRollingCocktailReserves()).map(([id, units]) => {
    const item = inventoryItems.find((entry) => entry.id === id);
    return `<div><dt>${escapeHtml(item?.name || id.replace(/-/g, " "))}</dt><dd>${formatNumber(units)} units</dd></div>`;
  }).join("")}</dl>`;
}

function findInventoryItem(id) {
  return inventoryItems.find((item) => item.id === id) || null;
}

function setInventoryItemDisplayValue(item, field, value) {
  if (field === "par") {
    item.parDisplay = clean(value);
  } else {
    item.onHandDisplay = clean(value) || "0";
  }
  recalculateInventoryItem(item);
}

function getInventoryDisplayValue(item, field) {
  if (!item) return "";
  return field === "par" ? item.parDisplay : clean(item.onHandDisplay);
}

function persistInventoryField(id, field, value) {
  if (isKitchenManagedInventoryItem(findInventoryItem(id))) return;
  if (field === "onHand" && isInventoryCountExcluded(findInventoryItem(id))) return;
  if (field === "par") {
    persistInventoryOverride(inventoryParOverrides, saveInventoryParOverrides, id, value);
  } else {
    persistInventoryOverride(inventoryOnHandOverrides, saveInventoryOnHandOverrides, id, value);
  }
  scheduleInventoryFieldSync(id, field, clean(value));
}

function persistInventoryOverride(store, saveFn, id, value) {
  const normalized = clean(value);
  if (!normalized) {
    delete store[id];
  } else {
    store[id] = normalized;
  }
  saveFn();
}

function normalizeInventoryInputValue(value, allowsDecimal) {
  const normalized = clean(value);
  if (!normalized) return "";

  const number = toNumber(normalized);
  if (!Number.isFinite(number)) return "";
  if (allowsDecimal) return String(number);
  return String(Math.round(number));
}

function recalculateInventoryItem(item) {
  Object.assign(item, applyInventoryCountPolicy(item));
  if (isKitchenManagedInventoryItem(item)) return;
  item.onHand = toNumber(item.onHandDisplay);
  item.par = toNumber(item.parDisplay);
  item.totalValue = item.onHand * item.unitCost;
  item.orderQuantity = item.par > item.onHand ? item.par - item.onHand : 0;
  item.orderDisplay = item.orderQuantity > 0 ? String(item.orderQuantity) : "0";
}

function getInventoryRealityUsageItems() {
  return weeklyUsageItems.map((item) => {
    const latest = [...(item.history || [])]
      .filter((entry) => getWeeklyUsageLabelTime(entry.label) > 0)
      .sort((left, right) => getWeeklyUsageLabelTime(right.label) - getWeeklyUsageLabelTime(left.label))[0];
    const ounces = latest ? getWeeklyUsageEntryPouredOz(item, latest, getWeeklyUsageFullOunces) : null;
    return {
      name: item.name,
      ounces,
      label: latest?.label || "",
      verified: clean(latest?.source).toLowerCase() === "pmb" && Number.isFinite(ounces),
    };
  });
}

function getInventoryRealityCheckModel() {
  return buildInventoryRealityCheck({
    currentItems: inventoryItems.filter(item => !isKitchenManagedInventoryItem(item)),
    previousSnapshot: inventoryHistory[0] || null,
    receipts: weeklyOrderTracking.available
      ? weeklyOrderTracking.vendors.flatMap((vendor) => vendor.items || [])
      : [],
    usageItems: getInventoryRealityUsageItems(),
    now: new Date(),
  });
}

function focusInventoryRealityItem(itemName) {
  const row = [...(inventoryTable?.querySelectorAll("tr") || [])]
    .find((entry) => clean(entry.textContent).toLowerCase().includes(clean(itemName).toLowerCase()));
  const input = row?.querySelector("input");
  row?.scrollIntoView({ block: "center", behavior: "smooth" });
  input?.focus();
  input?.select?.();
}

function renderInventoryRealityCheck(model, { scroll = false } = {}) {
  let panel = document.querySelector("#inventory-reality-check");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "inventory-reality-check";
    panel.className = "inventory-reality-check";
    const anchor = inventoryTable?.closest(".inventory-table-wrap") || inventoryTable;
    anchor?.parentElement?.insertBefore(panel, anchor);
  }
  if (!panel) return;
  const unresolvedReviews = model.reviews.filter((issue) => !inventoryRealityAcceptedIssueIds.has(issue.id));
  panel.innerHTML = `
    <div class="inventory-reality-check__header">
      <div><h3>Inventory Reality Check</h3><p>${escapeHtml(model.sourceMessage)}</p></div>
      <strong>${formatNumber(model.blockers.length)} blocked · ${formatNumber(unresolvedReviews.length)} to review</strong>
    </div>
    <div class="inventory-reality-check__list">
      ${model.issues.map((issue) => {
        const reviewed = inventoryRealityAcceptedIssueIds.has(issue.id);
        return `
          <article class="inventory-reality-check__item" data-severity="${escapeHtml(issue.severity)}" data-reviewed="${reviewed}">
            <div><strong>${escapeHtml(issue.itemName)}</strong><p>${escapeHtml(issue.title)} · ${escapeHtml(issue.detail)}</p></div>
            <div class="inventory-reality-check__actions">
              ${issue.severity === "review" && !reviewed ? `<button class="ghost-button" type="button" data-inventory-reality-keep="${escapeHtml(issue.id)}">Keep count</button>` : reviewed ? "<span>Reviewed</span>" : ""}
              <button class="ghost-button" type="button" data-inventory-reality-correct="${escapeHtml(issue.itemName)}">Correct count</button>
            </div>
          </article>
        `;
      }).join("")}
    </div>
    <div class="inventory-reality-check__footer">
      <button class="primary-button" type="button" data-inventory-reality-continue${model.blockers.length || unresolvedReviews.length ? " disabled" : ""}>Continue saving snapshot</button>
    </div>
  `;
  panel.querySelectorAll("[data-inventory-reality-keep]").forEach((button) => {
    button.addEventListener("click", () => {
      inventoryRealityAcceptedIssueIds.add(button.dataset.inventoryRealityKeep);
      renderInventoryRealityCheck(getInventoryRealityCheckModel());
    });
  });
  panel.querySelectorAll("[data-inventory-reality-correct]").forEach((button) => {
    button.addEventListener("click", () => focusInventoryRealityItem(button.dataset.inventoryRealityCorrect));
  });
  panel.querySelector("[data-inventory-reality-continue]")?.addEventListener("click", saveInventorySnapshot);
  if (scroll) panel.scrollIntoView({ block: "start", behavior: "smooth" });
}

function toggleInventoryRowEdit(id) {
  inventoryRowEditState[id] = !inventoryRowEditState[id];
  renderInventory();
}

async function retireRejectedInventorySnapshots() {
  const rejected = inventoryActionOutbox.filter(isRejectedInventorySnapshot);
  if (!rejected.length) return true;
  try {
    // These captures cannot be reused with new inputs. Archive each independently
    // before retiring it; never remove an unacknowledged network-only attempt.
    await Promise.all(rejected.map(entry => inventorySnapshotRecoveryJournal.put({
      ...entry, archivedAt: new Date().toISOString(),
    })));
    const rejectedIds = new Set(rejected.map(entry => entry.id));
    const previous = inventoryActionOutbox;
    inventoryActionOutbox = inventoryActionOutbox.filter(entry => !rejectedIds.has(entry.id));
    if (!saveInventoryActionOutbox()) {
      inventoryActionOutbox = previous;
      return false;
    }
    if (!getPendingInventoryOperations().length) inventorySharedSaveError = "";
    return true;
  } catch (error) {
    inventorySharedSaveError = `Inventory recovery could not finish: ${error.message}. Your entries remain here.`;
    return false;
  }
}

async function saveInventorySnapshot(options = {}) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (!await retireRejectedInventorySnapshots()) return false;
    if ((getPendingInventoryOperations().length || inventoryFieldSyncPendingCount || inventoryFieldSyncTimers.size)
      && !await flushPendingInventorySyncs()) return false;
    const latest = await requestSharedInventory();
    if (!latest.initialized) throw new Error("Shared inventory setup is incomplete.");
    // An edit made while the read was in flight must be saved, not replaced.
    if (getPendingInventoryOperations().length || inventoryFieldSyncPendingCount || inventoryFieldSyncTimers.size) continue;
    if (!inventoryFieldOutboxDurable || !inventoryActionOutboxDurable) return false;
    applySharedInventoryState(latest, { rebuild: true });
    inventorySharedSaveError = "";
    try {
      return await saveInventorySnapshotAttempt({ ...options, snapshotBaseState: latest });
    } catch (error) {
      if (error.code !== "INVENTORY_SNAPSHOT_INPUTS_CHANGED") throw error;
      inventorySharedMessage = "Inventory changed while saving. Using the latest saved counts and recalculating...";
      weeklyPlanRefreshMessage = inventorySharedMessage;
      renderWeeklyPlan();
    }
  }
  inventorySharedSaving = false;
  inventorySharedMessage = "Inventory kept changing during Save & Lock. Your counts are preserved. Finish counting, then try Save & Lock again.";
  weeklyPlanRefreshMessage = inventorySharedMessage;
  renderInventoryPanels();
  renderWeeklyPlan();
  return false;
}

async function saveInventorySnapshotAttempt({ replaceExisting = false, snapshotBaseState = null } = {}) {
  // Login refresh and Save & Lock share the same work instead of racing it.
  if (mondayPmbRefreshPromise) await mondayPmbRefreshPromise;
  if (mondayKegLevelSyncPromise) await mondayKegLevelSyncPromise;
  if (mondayWeeklyUsageSyncPromise) await mondayWeeklyUsageSyncPromise;
  if (mondayCalculationPromise) await mondayCalculationPromise;
  const now = new Date();
  const easternWeekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
  }).format(now);
  const outsideMondayReason = easternWeekday === "Mon" ? "" : clean(weeklyPlanOutsideMondayReason);
  const recordCaptureEvent = async (event, code = "") => {
    void fetch("/api/dashboard-activity", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ event, code }),
    }).catch(() => {});
  };
  const failCapture = async (message, code) => {
    inventorySharedSaving = false;
    inventorySharedMessage = `Monday snapshot not saved: ${message}`;
    await recordCaptureEvent("monday_snapshot_failed", code);
    renderInventoryPanels();
  };
  if (easternWeekday !== "Mon") {
    if (!outsideMondayReason) {
      await failCapture("a reason is required when saving outside Monday.", "MONDAY_SNAPSHOT_REASON_REQUIRED");
      return false;
    }
  }
  if (getCurrentMondayInventorySnapshot(inventoryHistory, now) && !replaceExisting) {
    inventorySharedMessage = "This Monday snapshot is already saved.";
    renderInventoryPanels();
    return true;
  }
  if (!inventorySharedInitialized) {
    setInventorySharedStatus("Monday snapshots cannot be shared until the service computer completes the one-time inventory import.");
    return false;
  }
  if (kegSyncLoading) {
    setInventorySharedStatus("PMB keg levels are still loading. Save the Monday snapshot after the refresh finishes.");
    return false;
  }

  document.querySelector("#inventory-reality-check")?.remove();

  await recordCaptureEvent("monday_snapshot_attempt");

  weeklyPlanRefreshMessage = "Saving inventory counts...";
  renderWeeklyPlan();
  if (inventoryActionOutbox.some((entry) => entry.payload?.action === "save-snapshot")) {
    await reconcileInventorySnapshotConflict();
  }
  if (!await flushPendingInventorySyncs()) {
    await failCapture(inventorySharedSaveError || "Your counts are preserved, but could not be saved. Retry Save & Lock Plan.", "INVENTORY_NOT_READY");
    return false;
  }
  let calculationBaseState;
  try {
    calculationBaseState = snapshotBaseState || await refreshInventoryRevisionForSnapshot();
    const missingSections = getAutomaticInventoryCountSections(now)
      .filter((section) => !section.complete);
    if (missingSections.length) {
      await failCapture(`This week's counts are still needed for: ${missingSections.map((section) => section.name).join(", ")}.`, "INVENTORY_COUNTS_NOT_CURRENT");
      return false;
    }
  } catch (error) {
    if (error.code === "INVENTORY_SNAPSHOT_INPUTS_CHANGED") throw error;
    await failCapture(error.message, "INVENTORY_REVISION_REVIEW_REQUIRED");
    return false;
  }

  weeklyPlanRefreshMessage = "Checking saved usage and keg counts...";
  renderWeeklyPlan();
  setInventorySharedStatus("Checking Weekly Usage and PMB keg levels for the Monday snapshot...", true);
  const sharedUsageReady = await refreshSharedWeeklyUsageBeforeMondaySnapshot();
  const usageResult = sharedUsageReady
    ? await runPmbWeeklyUsageSync()
    : {
        ok: false,
        error: weeklyUsageSharedSaveError || "Shared Weekly Usage could not be refreshed.",
      };
  if (!usageResult?.ok || !await flushPendingSharedWeeklyUsageSave()) {
    await failCapture(usageResult?.error || weeklyUsageSharedSaveError || "Weekly Usage could not be saved.", "WEEKLY_USAGE_NOT_READY");
    return false;
  }
  if (!await flushPendingParAgentStateSync()) {
    await failCapture(parAgentError || "Backup/on-hand keg counts are still pending. Open Keg Levels to resolve the save before locking the plan.", "KEG_COUNTS_NOT_READY");
    return false;
  }
  weeklyPlanRefreshMessage = "Checking PMB keg levels...";
  renderWeeklyPlan();
  const levelsLoaded = await runKegLevelSync();
  const summary = getInventorySnapshotSummary();
  if (!levelsLoaded || summary.liveTapCount !== summary.tapCount) {
    await failCapture(levelsLoaded
      ? `PMB returned ${summary.liveTapCount} of ${summary.tapCount} configured taps. Refresh Keg Levels and try again.`
      : kegSyncMessage, "PMB_LEVELS_NOT_READY");
    return false;
  }
  if (!liveTapPricingUpdatedAt) await runTapPricingSync();
  if (!liveTapPricingUpdatedAt) {
    await failCapture("current PMB pricing has not been verified.", "PRICING_NOT_READY");
    return false;
  }

  setInventorySharedStatus("Calculating and freezing Monday keg orders and cocktail prep...", true);
  weeklyPlanRefreshMessage = "Calculating this week's orders and cocktail prep...";
  renderWeeklyPlan();
  const recommendationsSaved = await runKegParAgent();
  const kegPlanSnapshot = recommendationsSaved && parAgentState?.recommendations?.generatedAt
    ? {
        generatedAt: parAgentState.recommendations.generatedAt,
        items: parAgentState.recommendations.items,
        tapInputs: (parAgentState.recommendations.items || []).map((item) => ({
          key: item.key,
          tapNumber: item.tapNumber,
          wall: item.wall,
          name: item.name,
          liveFraction: item.liveFraction,
          backupKegs: item.backupKegs,
          currentStockKegs: item.currentStockKegs,
          currentStockOunces: item.currentStockOunces,
          avgWeeklyKegs: item.avgWeeklyKegs,
          peakWeeklyKegs: item.peakWeeklyKegs,
          avgWeeklyOunces: item.avgWeeklyOunces,
          variabilityCushionPct: item.variabilityCushionPct,
          preThursdayUsageSharePct: item.preThursdayUsageSharePct,
          inventoryStateMissing: item.inventoryStateMissing,
        })),
        summary: parAgentState.recommendations.summary,
      }
    : null;
  if (!kegPlanSnapshot) {
    await failCapture(parAgentMessage || "keg and cocktail recommendations could not be calculated.", "RECOMMENDATIONS_NOT_READY");
    return false;
  }
  summary.simpleSyrupNeed = getInventorySnapshotSimpleSyrupNeed({ kegPlanSnapshot });

  if (!await flushPendingInventorySyncs()) {
    await failCapture("Inventory changes are pending. Recover any blocked snapshot attempt from Inventory before saving again.", "INVENTORY_NOT_READY");
    return false;
  }
  weeklyPlanRefreshMessage = "Saving this week's snapshot and locking the plan...";
  renderWeeklyPlan();
  const state = await runSharedInventoryAction(
    {
      action: "save-snapshot",
      snapshotBaseState: calculationBaseState,
      items: getInventorySnapshotItems(),
      summary,
      kegPlanSnapshot,
      reliableCapture: true,
      replaceExisting,
      captureMetadata: {
        outsideMondayReason,
        sourceFreshness: {
          inventory: getInventorySnapshotFreshness(now),
          weeklyUsage: "current",
          pmb: "verified",
          pricing: "current",
          recommendations: "current",
        },
        sourceRevisions: {
          inventory: calculationBaseState.revision,
          weeklyUsage: weeklyUsageSharedRevision,
          pmb: toNumber(parAgentState?.revision),
          pricing: toNumber(parAgentState?.revision),
          recommendations: toNumber(parAgentState?.revision),
        },
        sourceTimestamps: {
          inventory: inventorySharedUpdatedAt,
          weeklyUsage: weeklyUsageLastSyncAt,
          pmb: kegUpdatedAt,
          pricing: liveTapPricingUpdatedAt,
          recommendations: parAgentState?.recommendations?.generatedAt,
        },
      },
    },
    {
      successMessage: "Weekly counts saved with inventory on hand, live keg levels, and backup kegs.",
      rebuild: true,
    },
  );
  if (state) {
    weeklyPlanOutsideMondayReason = "";
    inventorySharedMessage = "Weekly counts saved. Live on-hand counts continue tracking; the saved count record stays unchanged.";
    renderInventoryHistory();
    renderInventoryPanels();
    return true;
  }
  if (inventoryActionOutbox.some((entry) => entry.conflict && entry.payload?.action === "save-snapshot")) {
    const error = new Error("Inventory changed before the snapshot could be saved.");
    error.code = "INVENTORY_SNAPSHOT_INPUTS_CHANGED";
    throw error;
  }
  return false;
}

function getInventorySnapshotSummary() {
  const bottleInventoryValue = sum(
    inventoryItems
      .filter(isIncludedInInventoryValue)
      .map((item) => item.totalValue),
  );
  const lineValues = kegWallItems.reduce((totals, item) => {
    const values = getKegCurrentValueBreakdown(item, getKegLiveRow(item));
    totals.connectedLineValue += values.connectedValue;
    totals.backupKegValue += values.backupValue;
    return totals;
  }, { connectedLineValue: 0, backupKegValue: 0 });
  const currentLineValue = lineValues.connectedLineValue + lineValues.backupKegValue;
  return {
    bottleInventoryValue,
    ...lineValues,
    currentLineValue,
    totalBeverageInventoryValue: bottleInventoryValue + currentLineValue,
    pmbUpdatedAt: kegUpdatedAt,
    liveTapCount: kegWallItems.filter((item) => getKegLiveRow(item)).length,
    tapCount: kegWallItems.length,
  };
}

function getInventorySnapshotItems() {
  return groupInventoryForDisplay(inventoryItems.filter(item => !isKitchenManagedInventoryItem(item))).flatMap(([, items]) => items).map((item) => ({
    id: item.id,
    name: item.name,
    group: item.group,
    onHandDisplay: item.onHandDisplay,
    parDisplay: item.parDisplay,
    orderDisplay: String(getInventoryRoundedOrderQuantity(item)),
    shortageDisplay: item.orderDisplay,
    packSize: item.packSize,
    casePackaged: item.casePackaged,
    unitCost: item.unitCost,
    totalValue: item.totalValue,
    note: !isInventoryCountExcluded(item) ? item.note
      : `Not counted; assumes ${getUncountedInventoryAmount(item)} units on hand.`,
  }));
}

function renderInventoryHistory() {
  if (!inventoryHistoryList) return;
  if (!inventoryHistory.length) {
    inventoryHistoryList.innerHTML = '<div class="empty-state">No weekly snapshots saved yet.</div>';
    delete inventoryHistoryList.dataset.selectedSnapshotId;
    return;
  }

  const snapshots = [...inventoryHistory].sort((a, b) => (
    new Date(getInventorySnapshotDate(b)).getTime() - new Date(getInventorySnapshotDate(a)).getTime()
    || new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
  ));
  const selected = snapshots.find((entry) => entry.id === inventoryHistoryList.dataset.selectedSnapshotId) || snapshots[0];
  const openSectionKeys = new Set([...inventoryHistoryList.querySelectorAll("[data-snapshot-section][open]")]
    .map((section) => section.dataset.snapshotSection));
  inventoryHistoryList.dataset.selectedSnapshotId = selected.id;
  inventoryHistoryList.innerHTML = `
    <label class="weekly-snapshot-picker" for="weekly-snapshot-date">
      <span>Snapshot date</span>
      <select id="weekly-snapshot-date" aria-controls="weekly-snapshot-content">
        ${snapshots.map((snapshot) => `<option value="${escapeHtml(snapshot.id)}"${snapshot.id === selected.id ? " selected" : ""}>${escapeHtml(formatInventorySnapshotLabel(getInventorySnapshotDate(snapshot)))}</option>`).join("")}
      </select>
    </label>
    <div id="weekly-snapshot-content"></div>
  `;
  const showSnapshot = (snapshot) => {
    inventoryHistoryList.dataset.selectedSnapshotId = snapshot.id;
    const content = inventoryHistoryList.querySelector("#weekly-snapshot-content");
    if (content.querySelector(".weekly-snapshot-record")) {
      openSectionKeys.clear();
      content.querySelectorAll("[data-snapshot-section][open]").forEach((section) => {
        openSectionKeys.add(section.dataset.snapshotSection);
      });
    }
    content.innerHTML = renderSavedWeeklySnapshot(snapshot, {
      escapeHtml, formatNumber, money, formatUpdatedAt,
      openSections: [...openSectionKeys],
      dateLabel: formatInventorySnapshotLabel(getInventorySnapshotDate(snapshot)),
      simpleSyrupNeed: formatInventorySnapshotSimpleSyrupNeed(snapshot),
      currentSimpleSyrupNeed: getCurrentSnapshotSimpleSyrupNeed(snapshot),
      canReview: inventorySharedInitialized && isRecommendationFromPastOperatingWeek(snapshot.kegPlanSnapshot?.generatedAt),
    });
    content.onsubmit = (event) => {
      const form = event.target.closest("[data-past-checkoff]");
      if (!form) return;
      event.preventDefault();
      void reviewPastCheckoff(form, snapshot.id);
    };
    content.querySelector(".inventory-history-restore")?.addEventListener("click", () => restoreInventorySnapshot(snapshot.id));
  };
  showSnapshot(selected);
  inventoryHistoryList.querySelector("#weekly-snapshot-date").addEventListener("change", (event) => {
    const snapshot = snapshots.find((entry) => entry.id === event.target.value);
    if (snapshot) showSnapshot(snapshot);
  });
}

async function reviewPastCheckoff(form, snapshotId) {
  const button = form.querySelector("button[type=submit]");
  const feedback = form.querySelector("[role=status]");
  if (button.disabled) return;
  button.disabled = true;
  feedback.textContent = "Saving…";
  const section = form.closest("[data-snapshot-section]").dataset.snapshotSection;
  try {
    const state = await requestSharedInventory({
      action: "review-past-checkoff",
      snapshotId,
      kind: form.dataset.pastCheckoff,
      itemId: form.dataset.itemId,
      vendorId: form.dataset.vendorId,
      receivedQuantity: new FormData(form).get("receivedQuantity"),
    });
    if (state.revision >= inventorySharedRevision) {
      applySharedInventoryState(state);
      overlayInventoryOutboxes();
    }
    renderInventoryHistory();
    renderDashboardOverview();
    if (inventoryHistoryList.dataset.selectedSnapshotId === snapshotId) {
      inventoryHistoryList.querySelector(`[data-snapshot-section="${section}"] > summary`)?.focus();
    }
  } catch (error) {
    feedback.textContent = error.message || "The review could not be saved.";
    button.disabled = false;
  }
}

function renderInventorySnapshotValueSummary(summary) {
  return `
    <div class="inventory-history-value-summary">
      <div><span>Bottle inventory</span><strong>${money(summary.bottleInventoryValue)}</strong></div>
      <div><span>Connected contents</span><strong>${money(summary.connectedLineValue)}</strong></div>
      <div><span>Full cooler backups</span><strong>${money(summary.backupKegValue)}</strong></div>
      <div><span>Current line value</span><strong>${money(summary.currentLineValue)}</strong></div>
      <div class="inventory-history-value-summary__total"><span>Total beverage inventory</span><strong>${money(summary.totalBeverageInventoryValue)}</strong></div>
      <p>PMB levels ${formatNumber(summary.liveTapCount)} of ${formatNumber(summary.tapCount)} taps${summary.pmbUpdatedAt ? ` | Updated ${escapeHtml(formatUpdatedAt(summary.pmbUpdatedAt))}` : ""}</p>
    </div>
  `;
}

function renderInventoryHistoryRows(items) {
  const grouped = groupInventorySnapshotItems(items);
  return grouped.map(([groupName, groupItems]) => `
    <tr class="inventory-group-row"><td colspan="5">${escapeHtml(groupName)}</td></tr>
    ${groupItems.map((item) => `
      <tr>
        <td><strong>${escapeHtml(item.name)}</strong>${item.note ? `<span class="table-note">${escapeHtml(item.note)}</span>` : ""}</td>
        <td>${formatInventoryQuantity(item.onHandDisplay)}</td>
        <td class="${toNumber(item.orderDisplay) > 0 ? "inventory-order-flag" : "muted"}">${formatInventoryQuantity(item.orderDisplay)}</td>
        <td>${money(item.unitCost)}</td>
        <td>${money(item.totalValue)}</td>
      </tr>
    `).join("")}
  `).join("");
}

function groupInventorySnapshotItems(sourceItems) {
  const grouped = new Map();

  sourceItems.forEach((item) => {
    if (!grouped.has(item.group)) {
      grouped.set(item.group, []);
    }
    grouped.get(item.group).push(item);
  });

  const preferredGroups = ["Liquor Cabinet", "Mixer Cabinet"];
  const remainingGroups = [...grouped.keys()]
    .filter((groupName) => !preferredGroups.includes(groupName))
    .sort((a, b) => a.localeCompare(b));
  return [...preferredGroups, ...remainingGroups]
    .map((groupName) => [
      groupName,
      (grouped.get(groupName) || []).sort((a, b) => getInventorySortKey(a).localeCompare(getInventorySortKey(b))),
    ])
    .filter(([, items]) => items.length);
}

async function deleteInventorySnapshot(snapshotId) {
  const snapshot = inventoryHistory.find((entry) => entry.id === snapshotId);
  if (!snapshot) return;
  if (!confirmDashboardAction(
    `Delete the ${formatInventorySnapshotLabel(getInventorySnapshotDate(snapshot))} snapshot?`,
    ["The shared weekly inventory record will be removed for every manager."],
    "This cannot be undone from the dashboard.",
  )) return;

  const state = await runSharedInventoryAction(
    { action: "delete-snapshot", id: snapshotId },
    { successMessage: "The shared Monday snapshot was deleted." },
  );
  if (state) renderInventoryHistory();
}

async function restoreInventorySnapshot(snapshotId) {
  const snapshot = inventoryHistory.find((entry) => entry.id === snapshotId);
  if (!snapshot) return;
  if (!confirmDashboardAction(
    `Restore inventory from ${formatInventorySnapshotLabel(getInventorySnapshotDate(snapshot))}?`,
    [`${snapshot.items.length} saved item counts and pars will replace the current shared values.`, "Saved backup/on-hand keg counts will also be restored when this snapshot includes them."],
    "Current inventory values will change for every signed-in manager.",
  )) return;

  const state = await runSharedInventoryAction(
    { action: "restore-snapshot", id: snapshotId },
    {
      successMessage: `Restored the shared inventory from ${formatInventorySnapshotLabel(getInventorySnapshotDate(snapshot))}.`,
      rebuild: true,
    },
  );
  if (state) {
    const savedTapInputs = snapshot.kegPlanSnapshot?.tapInputs || [];
    if (savedTapInputs.length) {
      kegOnHandOverrides = Object.fromEntries(savedTapInputs.map((item) => [item.key, String(toNumber(item.backupKegs))]));
      saveKegOnHandOverrides();
      scheduleParAgentStateSync({ immediate: true });
      await flushPendingParAgentStateSync();
    }
    renderInventory();
    renderKegLevels();
  }
}

function saveIngredientOverride(id, bottleOz, bottlePrice) {
  const nextOverride = {
    ...(priceOverrides[id] || {}),
    bottleOz,
    bottlePrice,
    updatedAt: new Date().toISOString(),
  };

  delete nextOverride.previousBottlePrice;
  delete nextOverride.previousUpdatedAt;

  if (!nextOverride.bottleOz && !nextOverride.bottlePrice) {
    delete priceOverrides[id];
  } else {
    priceOverrides[id] = observePackagePrice(priceOverrides[id], nextOverride, { name: ingredients.find(item => item.id === id)?.name || id });
  }
  saveOverrides();
  render();
}

function saveKegPriceOverride(id, kegOz, kegPrice, item = null) {
  const existingOverride = kegPriceOverrides[id] || {};
  const nextKegOz = item && isBeerPricingTap(item) ? String(getExpectedBeerKegOz(item)) : kegOz;
  const nextKegPrice = toNumber(kegPrice);
  const previousKegPrice = toNumber(existingOverride.kegPrice);
  const didPriceChange = nextKegPrice > 0 && previousKegPrice > 0 && Math.abs(nextKegPrice - previousKegPrice) > 0.001;
  const nextOverride = {
    ...existingOverride,
    kegOz: nextKegOz,
    kegPrice,
    updatedAt: new Date().toISOString(),
    previousKegPrice: didPriceChange ? String(previousKegPrice) : existingOverride.previousKegPrice || "",
    previousUpdatedAt: didPriceChange ? existingOverride.updatedAt || "" : existingOverride.previousUpdatedAt || "",
  };

  if (!nextOverride.kegOz && !nextOverride.kegPrice) {
    delete kegPriceOverrides[id];
  } else {
    kegPriceOverrides[id] = nextOverride;
  }

  saveKegPriceOverrides();
  render();
}

function setChargeOverride(id, value) {
  if (value) {
    chargeOverrides[id] = value;
  } else {
    delete chargeOverrides[id];
  }
  saveChargeOverrides();
  renderStats();
  renderRecipes();
  renderPricingSummary();
}

async function addCustomRecipe(event) {
  event.preventDefault();
  const title = clean(document.querySelector("#new-recipe-title").value);
  if (!title) return;
  syncRecipeCreativeDefaults();
  if (!clean(newRecipeImageInput?.value)) {
    await ensureRecipeImageLookup({ force: true });
  }
  syncRecipeCreativeDefaults({ preserveImage: true });

  const ingredientsForRecipe = getRecipeBuilderIngredientsFromRows();

  const setup = validateRecipeSetup({ ingredients: ingredientsForRecipe }, {
    inventory: inventoryItems,
    normalize: name => normalizeTitle(normalizeIngredientAlias(name)),
    mappingFor: (ingredient, item) => getVendorMapping(getResolvedIngredientId(ingredient)) || item.vendorProduct,
  });
  let setupStatus = recipeForm.querySelector('[data-recipe-setup-status]');
  if (!setupStatus) {
    setupStatus = document.createElement("p");
    setupStatus.dataset.recipeSetupStatus = "true";
    setupStatus.setAttribute("role", "alert");
    recipeForm.append(setupStatus);
  }
  setupStatus.textContent = setup.issues.join(" ");
  if (setup.issues.length) {
    setupStatus.scrollIntoView({ block: "nearest" });
    return;
  }

  const recipe = {
    id: editingRecipeId || `custom-${Date.now()}-${slugify(title)}`,
    title,
    batch: DEFAULT_BATCH_LABEL,
    category: normalizeRecipeCategory(document.querySelector("#new-recipe-category").value),
    defaultChargePerOz: toNumber(document.querySelector("#new-recipe-charge").value),
    description: clean(newRecipeDescriptionInput?.value),
    imageUrl: clean(newRecipeImageInput?.value),
    ingredients: setup.ingredients,
    metrics: [],
    isCustom: editingRecipeId ? recipes.find((item) => item.id === editingRecipeId)?.isCustom === true : true,
  };

  if (editingRecipeId) {
    const existingRecipe = recipes.find((item) => item.id === editingRecipeId);
    recipe.sourceTitle = existingRecipe?.sourceTitle;
    recipes = recipes.map((item) => (item.id === editingRecipeId ? recipe : item));

    if (recipe.isCustom) {
      customRecipes = customRecipes.map((item) => (item.id === editingRecipeId ? recipe : item));
      saveCustomRecipes();
    } else {
      editedRecipes[recipe.id] = {
        title: recipe.title,
        batch: recipe.batch,
        category: recipe.category,
        defaultChargePerOz: recipe.defaultChargePerOz,
        description: recipe.description,
        imageUrl: recipe.imageUrl,
        ingredients: recipe.ingredients,
      };
      saveEditedRecipes();
    }
  } else {
    customRecipes.push(recipe);
    recipes.push(recipe);
    saveCustomRecipes();
  }

  if (recipe.isCustom) {
    addComingSoonItemFromRecipe(recipe);
  }

  resetRecipeForm();
  switchRecipeView("current");
  switchTab("recipes");
  render();
}

async function addPmbProduct(event) {
  event.preventDefault();
  if (pmbProductSaving) return;
  syncPmbProductDefaults();

  const productKind = clean(document.querySelector("#pmb-product-kind")?.value) || "cocktail";
  const name = clean(document.querySelector("#pmb-product-name")?.value);
  const kegCost = toNumber(pmbProductKegCostInput?.value);
  const kegOz = toNumber(pmbProductKegOzInput?.value);
  const abvPercent = toNumber(pmbProductAbvInput?.value);
  const targetMargin = getBeerTargetMargin();
  const pricePerOz = getGeneratedBeerChargePerOz(kegCost, targetMargin, kegOz);
  if (!name || kegCost <= 0 || kegOz <= 0 || pricePerOz <= 0 || abvPercent <= 0 || abvPercent > 100) {
    setPmbProductStatus("Add a beer name, positive keg cost, correct keg size, and a verified ABV from Untappd before saving to PMB.", "error");
    return;
  }

  pmbProductSaving = true;
  if (pmbProductSubmitButton) pmbProductSubmitButton.textContent = "Saving...";
  if (pmbProductSubmitButton) pmbProductSubmitButton.disabled = true;
  setPmbProductStatus("Saving to Pour My Beer...", "loading");

  try {
    if (!clean(pmbProductNotesInput?.value) || !clean(pmbProductImageInput?.value)) {
      await ensureBeerProductLookup({ force: true });
    }

    if (!clean(pmbProductNotesInput?.value) || !clean(pmbProductImageInput?.value)) {
      setPmbProductStatus("I could not find both an internet description and image for that beer yet. Try the full beer name or click Shuffle image after lookup.", "error");
      return;
    }

    const localImageUrl = clean(document.querySelector("#pmb-product-image")?.value);
    const payload = {
      productKind,
      name,
      vendor: clean(document.querySelector("#pmb-product-vendor")?.value),
      pricePerOz,
      servingOz: document.querySelector("#pmb-product-serving")?.value,
      brewery: document.querySelector("#pmb-product-brewery")?.value,
      style: document.querySelector("#pmb-product-style")?.value,
      abvPercent,
      ibu: document.querySelector("#pmb-product-ibu")?.value,
      kegOz,
      kegCost,
      targetMargin,
      notes: document.querySelector("#pmb-product-notes")?.value,
      imageUrl: localImageUrl,
    };

    payload.vendorMapping = await mapAddedProduct({ name, kind: "keg", vendor: payload.vendor, bottleOz: kegOz });
    payload.setupIssues = supplierSetupIssues(payload.vendorMapping, { packageOz: kegOz, packageCost: kegCost });
    const queued = enqueuePmbPublishItem(pmbPublishQueue, payload);
    pmbPublishQueue = queued.queue;
    savePmbPublishQueue();
    addComingSoonItemFromPmbProduct(payload);

    const published = await publishPmbQueueItem(queued.item.id, { automatic: true });
    setPmbProductStatus(
      published ? `${name} was saved to Pour My Beer.${payload.setupIssues?.length ? ` Finish supplier setup: ${payload.setupIssues.join(" ")}` : ""}` : `${name} was saved locally, but PMB publishing needs retry. ${pmbQueueConnectionMessage}`,
      published ? "success" : "error",
    );
    cancelUntappdProductSearch("beer");
    pmbProductForm.reset();
    syncPmbProductDefaults();
    clearBeerLookupResult();
    render();
  } catch (error) {
    setPmbProductStatus(
      clean(error?.message) || "Could not save the beer to the PMB publishing queue.",
      "error",
    );
  } finally {
    pmbProductSaving = false;
    if (pmbProductSubmitButton) pmbProductSubmitButton.textContent = "Save beer";
    if (pmbProductSubmitButton) pmbProductSubmitButton.disabled = false;
  }
}

async function addLiquorProduct(event) {
  event.preventDefault();
  if (liquorProductSaving) return;

  const name = normalizeIngredientAlias(clean(liquorProductNameInput?.value));
  const pricePerOz = toNumber(liquorProductPriceInput?.value);
  const servingOz = toNumber(liquorProductServingInput?.value);
  const bottleCost = toNumber(liquorProductBottleCostInput?.value);
  const bottleOz = toNumber(liquorProductBottleOzInput?.value);
  const abvPercent = toNumber(liquorProductAbvInput?.value);
  const notes = clean(liquorProductNotesInput?.value) || `${name || "This liquor"} is available as a straight liquor tap on the tap wall.`;

  if (
    !name
    || pricePerOz <= 0
    || servingOz <= 0
    || servingOz > 16
    || bottleCost <= 0
    || bottleOz <= 0
    || abvPercent <= 0
    || abvPercent > 100
  ) {
    setLiquorProductStatus("Enter a name plus positive charge, pour size, bottle cost, bottle size, and an ABV above 0 and no more than 100 before saving it to the queue.", "error");
    return;
  }

  const payload = {
    productKind: "liquor",
    name,
    pricePerOz,
    servingOz,
    brewery: clean(selectedUntappdLiquor?.producer || selectedUntappdLiquor?.brewery) || "On Par Entertainment",
    style: clean(selectedUntappdLiquor?.style) || "Liquor",
    abvPercent,
    ibu: 0,
    kegOz: bottleOz,
    kegCost: bottleCost,
    bottleCost,
    bottleOz,
    notes,
    imageUrl: clean(selectedUntappdLiquor?.bottleImageUrl),
    untappdId: toNumber(selectedUntappdLiquor?.untappdId),
  };

  liquorProductSaving = true;
  if (liquorProductSubmitButton) liquorProductSubmitButton.textContent = "Saving...";
  if (liquorProductSubmitButton) liquorProductSubmitButton.disabled = true;
  setLiquorProductStatus("", "loading");

  try {
    payload.vendorMapping = await mapAddedProduct({ name, kind: "ingredient", vendor: "OHLQ", bottleOz });
    payload.setupIssues = supplierSetupIssues(payload.vendorMapping, { packageOz: bottleOz, packageCost: bottleCost });
    const queued = enqueuePmbPublishItem(pmbPublishQueue, payload);
    pmbPublishQueue = queued.queue;
    savePmbPublishQueue();
    comingSoonItems = mergeRequiredComingSoonItems(comingSoonItems, pmbPublishQueue);
    saveComingSoonItems();

    const published = await publishPmbQueueItem(queued.item.id, { automatic: true });
    setLiquorProductStatus(
      published ? `${name} was saved to Pour My Beer.${payload.setupIssues?.length ? ` Finish supplier setup: ${payload.setupIssues.join(" ")}` : ""}` : `${name} was saved locally, but PMB publishing needs retry. ${pmbQueueConnectionMessage}`,
      published ? "success" : "error",
    );
    cancelUntappdProductSearch("liquor");
    liquorProductForm.reset();
    selectedUntappdLiquor = null;
    render();
  } catch (error) {
    setLiquorProductStatus(
      clean(error?.message) || "Could not save the liquor tap to the PMB publishing queue.",
      "error",
    );
  } finally {
    liquorProductSaving = false;
    if (liquorProductSubmitButton) liquorProductSubmitButton.textContent = "Save liquor";
    if (liquorProductSubmitButton) liquorProductSubmitButton.disabled = false;
  }
}

function getPmbQueueStatusLabel(status) {
  return {
    ready: "Ready",
    failed: "Needs retry",
    published: "Published",
  }[status] || "Ready";
}

function getPmbQueueItemMeta(item) {
  const payload = item.payload || {};
  const parts = [
    item.kind === "liquor" ? "Liquor tap" : "Beer keg",
    toNumber(payload.pricePerOz) ? `${money(payload.pricePerOz)} / oz` : "",
    toNumber(payload.abvPercent) ? `${formatNumber(payload.abvPercent)}% ABV` : "",
  ];
  if (item.kind === "beer") {
    if (toNumber(payload.kegCost)) parts.push(`${money(payload.kegCost)} keg`);
    if (toNumber(payload.kegOz)) parts.push(`${formatNumber(payload.kegOz)} oz`);
  } else {
    if (toNumber(payload.bottleCost)) parts.push(`${money(payload.bottleCost)} bottle`);
    if (toNumber(payload.bottleOz)) parts.push(`${formatNumber(payload.bottleOz)} oz bottle`);
  }
  return parts.filter(Boolean).join(" · ");
}

function renderPmbPublishQueue() {
  if (!pmbPublishQueueList || !pmbPublishQueueSummary || !pmbQueueConnection) return;

  pmbPublishQueue = normalizePmbPublishQueue(pmbPublishQueue);
  const counts = getPmbPublishQueueCounts(pmbPublishQueue);
  const pendingCount = counts.ready + counts.failed;
  pmbPublishQueueSummary.textContent = pendingCount
    ? `${pendingCount} waiting for PMB review · ${counts.published} published record${counts.published === 1 ? "" : "s"}`
    : counts.published
      ? `No products waiting · ${counts.published} published record${counts.published === 1 ? "" : "s"}`
      : "";
  pmbQueueConnection.hidden = pendingCount === 0;
  pmbQueueConnection.dataset.state = pmbQueueConnectionState;
  pmbQueueConnection.textContent = pmbQueueConnectionMessage;
  if (checkPmbQueueConnectionButton) {
    checkPmbQueueConnectionButton.hidden = pendingCount === 0;
    checkPmbQueueConnectionButton.disabled = pmbQueueConnectionState === "checking";
    checkPmbQueueConnectionButton.textContent = pmbQueueConnectionState === "checking"
      ? "Checking..."
      : "Check PMB connection";
  }

  const sortedItems = [...pmbPublishQueue].sort((left, right) => {
    if (left.status === "published" && right.status !== "published") return 1;
    if (left.status !== "published" && right.status === "published") return -1;
    return String(right.updatedAt || "").localeCompare(String(left.updatedAt || ""));
  });
  if (!sortedItems.length) {
    pmbPublishQueueList.innerHTML = '<div class="pmb-queue-empty">Queue is empty.</div>';
    return;
  }

  pmbPublishQueueList.innerHTML = sortedItems.map((item) => {
    const isPublishing = activePmbQueuePublishId === item.id;
    const publishedPlu = toNumber(item.publishedProduct?.plu);
    const timing = item.status === "published"
      ? `Published ${formatUpdatedAt(item.publishedAt)}${publishedPlu ? ` · PMB PLU ${publishedPlu}` : ""}`
      : `Saved ${formatUpdatedAt(item.updatedAt)}${item.attempts ? ` · ${item.attempts} publish attempt${item.attempts === 1 ? "" : "s"}` : ""}`;
    return `
      <article class="pmb-queue-item" data-status="${escapeHtml(item.status)}">
        <div class="pmb-queue-item__details">
          <div class="pmb-queue-item__title">
            <strong>${escapeHtml(item.name)}</strong>
            <span class="pmb-queue-badge">${escapeHtml(getPmbQueueStatusLabel(item.status))}</span>
          </div>
          <div class="pmb-queue-item__meta">${escapeHtml(getPmbQueueItemMeta(item))}</div>
          <div class="pmb-queue-item__meta">${escapeHtml(timing)}</div>
          ${item.lastError ? `<div class="pmb-queue-item__error">${escapeHtml(item.lastError)}</div>` : ""}
        </div>
        <div class="pmb-queue-item__actions">
          ${item.status !== "published" ? `
            <button
              class="primary-button"
              type="button"
              data-pmb-queue-action="publish"
              data-pmb-queue-id="${escapeHtml(item.id)}"
              ${isPublishing ? "disabled" : ""}
            >${isPublishing ? "Publishing..." : item.status === "failed" ? "Check & retry" : "Check & publish"}</button>
          ` : ""}
          <button
            class="ghost-button"
            type="button"
            data-pmb-queue-action="remove"
            data-pmb-queue-id="${escapeHtml(item.id)}"
            ${isPublishing ? "disabled" : ""}
          >${item.status === "published" ? "Remove history" : "Remove"}</button>
        </div>
      </article>
    `;
  }).join("");
}

async function checkPmbQueueConnection() {
  if (pmbQueueConnectionState === "checking") return false;
  pmbQueueConnectionState = "checking";
  pmbQueueConnectionMessage = "Checking the service-computer connection to Pour My Beer...";
  renderPmbPublishQueue();

  try {
    const response = await fetch("/api/pmb-products", {
      method: "GET",
      cache: "no-store",
      credentials: "same-origin",
      redirect: "manual",
      headers: { Accept: "application/json" },
    });
    const result = await parseJsonResponse(response);
    if (!response.ok || result.ok !== true) {
      throw new Error(result.error || `PMB connection check failed (${response.status}).`);
    }
    pmbQueueConnectionState = "connected";
    pmbQueueConnectionMessage = result.message || "Pour My Beer is reachable from this computer. Queue publishing is available.";
    renderPmbPublishQueue();
    return true;
  } catch (error) {
    pmbQueueConnectionState = "offline";
    pmbQueueConnectionMessage = getPmbConnectionErrorMessage(
      error,
      "Pour My Beer is not reachable. The queue is unchanged; try again on the work network.",
    ).replace(
      "Showing saved dashboard data; no live values were changed.",
      "The queue is unchanged; no product was published.",
    );
    renderPmbPublishQueue();
    return false;
  }
}

function handlePmbPublishQueueAction(event) {
  const button = event.target.closest("[data-pmb-queue-action]");
  if (!button) return;
  const id = clean(button.dataset.pmbQueueId);
  if (!id) return;

  if (button.dataset.pmbQueueAction === "publish") {
    publishPmbQueueItem(id);
  } else if (button.dataset.pmbQueueAction === "remove") {
    removePmbQueueItemWithConfirmation(id);
  }
}

async function publishPmbQueueItem(id, { automatic = false } = {}) {
  if (activePmbQueuePublishId) {
    pmbQueueConnectionMessage = "Another product is still publishing. This product remains saved for retry.";
    return false;
  }
  const item = pmbPublishQueue.find((entry) => entry.id === id);
  if (!item || item.status === "published") return;

  const connected = automatic || await checkPmbQueueConnection();
  if (!connected) return false;

  const payload = item.payload || {};
  if (!automatic && !confirmDashboardAction(
    `Publish “${item.name}” to Pour My Beer now?`,
    [
      item.kind === "liquor" ? "Type: Straight liquor tap" : "Type: Beer keg",
      `Charge: ${money(payload.pricePerOz)} / oz`,
      `Serving size: ${formatNumber(payload.servingOz)} oz`,
      `ABV: ${formatNumber(payload.abvPercent)}%`,
      item.kind === "beer" && toNumber(payload.kegCost) ? `Keg cost: ${money(payload.kegCost)}` : "",
      item.kind === "liquor" && toNumber(payload.bottleCost) ? `Bottle cost: ${money(payload.bottleCost)}` : "",
    ],
    "This sends immediately. If an exact-name PMB product already exists, its values may be updated.",
  )) return;

  activePmbQueuePublishId = id;
  pmbQueueConnectionMessage = `Publishing ${item.name} to Pour My Beer...`;
  renderPmbPublishQueue();

  try {
    const response = await fetch("/api/pmb-products", {
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok || result.ok !== true) {
      const attemptSummary = (result.attempts || [])
        .map((attempt) => {
          const responseText = clean(attempt.response);
          return `${attempt.path}: ${attempt.status || "failed"}${responseText ? ` (${responseText.slice(0, 120)})` : ""}`;
        })
        .join(", ");
      throw new Error(`${result.error || "PMB product publish failed."}${attemptSummary ? ` Tried ${attemptSummary}.` : ""}`);
    }

    if (item.kind === "beer") {
      saveCustomBeerKegFromPmbProduct(payload, result.product);
      addComingSoonItemFromPmbProduct(payload, result.product);
    } else {
      saveCustomLiquorTapFromPmbProduct(payload, result.product);
      if (toNumber(payload.bottleCost) && toNumber(payload.bottleOz)) {
        saveIngredientOverride(
          slugify(item.name),
          String(payload.bottleOz),
          String(payload.bottleCost),
        );
      }
    }

    pmbPublishQueue = markPmbPublished(pmbPublishQueue, id, result.product);
    savePmbPublishQueue();
    pmbQueueConnectionState = "connected";
    pmbQueueConnectionMessage = result.message || `${item.name} was published to Pour My Beer.`;
    ingredients = buildIngredientCatalog(getActiveRecipes());
    render();
    runTapPricingSync();
    return true;
  } catch (error) {
    const message = getPmbConnectionErrorMessage(
      error,
      "Could not publish the queued PMB product.",
      { writeAttempted: true },
    );
    pmbPublishQueue = markPmbPublishFailed(pmbPublishQueue, id, message);
    savePmbPublishQueue();
    if (/work network|could not confirm/i.test(message)) {
      pmbQueueConnectionState = "offline";
    }
    pmbQueueConnectionMessage = message;
    renderPmbPublishQueue();
    return false;
  } finally {
    activePmbQueuePublishId = "";
    renderPmbPublishQueue();
  }
}

function removePmbQueueItemWithConfirmation(id) {
  if (activePmbQueuePublishId === id) return;
  const item = pmbPublishQueue.find((entry) => entry.id === id);
  if (!item) return;
  const prompt = item.status === "published"
    ? `Remove the published queue history for “${item.name}”?`
    : `Remove “${item.name}” from the PMB publishing queue?`;
  const warning = item.status === "published"
    ? "This only removes the dashboard history. It does not delete anything from Pour My Beer."
    : "The product has not been sent to Pour My Beer.";
  if (!confirmDashboardAction(prompt, [], warning)) return;

  pmbPublishQueue = removePmbPublishItem(pmbPublishQueue, id);
  savePmbPublishQueue();
  if (item.kind === "beer") {
    setPmbProductStatus(`${item.name} was removed from the PMB publishing queue.`, "success");
  } else {
    setLiquorProductStatus(`${item.name} was removed from the PMB publishing queue.`, "success");
  }
  renderPmbPublishQueue();
}

function saveCustomBeerKegFromPmbProduct(payload, product = null) {
  const name = getKegDisplayName(payload.name);
  if (!name) return;

  const id = getKegPricingKey(name);
  const kegOz = toNumber(payload.kegOz) || STANDARD_BEER_KEG_OZ;
  const kegCost = toNumber(payload.kegCost);
  const existing = customBeerKegs.find((item) => item.id === id);
  const nextItem = {
    id,
    name,
    tapNumber: 0,
    wall: "New keg",
    type: "Beer",
    kegOz,
    vendor: clean(payload.vendorMapping?.vendor || payload.vendor) || getKegVendorLabel({ name }),
    vendorMapping: payload.vendorMapping || existing?.vendorMapping || null,
    setupIssues: payload.setupIssues || [],
    sourceNames: [name],
    sourceTaps: ["New keg"],
    sourceTypes: ["Beer"],
    description: clean(payload.notes),
    imageUrl: clean(payload.imageUrl),
    plu: toNumber(product?.plu || payload.plu),
    pricePerOz: toNumber(payload.pricePerOz),
    targetMargin: toNumber(payload.targetMargin) || DEFAULT_BEER_TARGET_MARGIN,
    isCustomBeerKeg: true,
  };

  if (existing) {
    customBeerKegs = customBeerKegs.map((item) => (item.id === id ? { ...item, ...nextItem } : item));
  } else {
    customBeerKegs.push(nextItem);
  }

  const savedPrice = kegPriceOverrides[id] || {};
  const hasMatchedVendorPrice = toNumber(savedPrice.kegPrice) > 0 && (
    savedPrice.priceSource === "Provi"
    || savedPrice.vendorMapping?.matchStatus === "matched"
    || Boolean(clean(savedPrice.matchedSku))
  );
  // Publishing uses the queued product details, not a new supplier observation.
  // Preserve the matched package price, size, timestamp, and price history.
  if (kegCost && !hasMatchedVendorPrice) {
    const existingOverride = savedPrice;
    kegPriceOverrides[id] = {
      ...existingOverride,
      kegOz: String(kegOz),
      kegPrice: String(kegCost),
      updatedAt: new Date().toISOString(),
    };
    saveKegPriceOverrides();
  }

  saveCustomBeerKegs();
}

function saveCustomLiquorTapFromPmbProduct(payload, product = null) {
  const name = normalizeIngredientAlias(clean(payload.name));
  if (!name) return;

  const id = slugify(name);
  const existing = customLiquorTaps.find((item) => item.id === id);
  const nextItem = {
    id,
    name,
    bottleOz: toNumber(payload.bottleOz) || 59.1745,
    bottleCost: toNumber(payload.bottleCost),
    pricePerOz: toNumber(payload.pricePerOz),
    servingOz: toNumber(payload.servingOz) || 1.5,
    abvPercent: toNumber(payload.abvPercent) || 40,
    notes: clean(payload.notes),
    imageUrl: clean(payload.imageUrl),
    producer: clean(payload.brewery),
    vendorMapping: payload.vendorMapping || existing?.vendorMapping || null,
    setupIssues: payload.setupIssues || [],
    style: clean(payload.style),
    untappdId: toNumber(payload.untappdId),
    plu: toNumber(product?.plu || payload.plu),
    createdAt: existing?.createdAt || new Date().toISOString(),
  };

  if (existing) {
    customLiquorTaps = customLiquorTaps.map((item) => (item.id === id ? { ...item, ...nextItem } : item));
  } else {
    customLiquorTaps.push(nextItem);
  }

  saveCustomLiquorTaps();
}

function buildComingSoonItemFromRecipe(recipe, { createdAt = "" } = {}) {
  const totals = getRecipeTotals(recipe);
  const pricing = getRecipePricing(recipe);
  return {
    id: `recipe:${recipe.id}`,
    kind: "recipe",
    recipeId: recipe.id,
    name: recipe.title,
    description: clean(recipe.description) || buildRecipeDescription(recipe.title, recipe.category, recipe.ingredients),
    imageUrl: clean(recipe.imageUrl),
    chargePerOz: toNumber(pricing.chargePerOz),
    costPerOz: toNumber(totals.costPerOz),
    batchCost: toNumber(totals.cost),
    batchOz: toNumber(totals.oz),
    abvPercent: toNumber(totals.abvPercent),
    pourOz: toNumber(pricing.pourOz),
    chargePerPour: toNumber(pricing.chargePerPour),
    margin: toNumber(pricing.margin),
    ingredients: recipe.ingredients.map((ingredient) => ({
      inventoryItemId: ingredient.inventoryItemId || "",
      packageCount: ingredient.packageCount,
      packageSizeOz: ingredient.packageSizeOz,
      name: ingredient.name,
      cost: toNumber(getIngredientCost(ingredient).cost),
      oz: toNumber(ingredient.oz),
      manualCost: Boolean(ingredient.manualCost),
      manualAbvPercent: ingredient.manualAbvPercent === "" || ingredient.manualAbvPercent == null ? "" : toNumber(ingredient.manualAbvPercent),
    })),
    ...(createdAt ? { createdAt } : {}),
  };
}

function hydrateComingSoonRecipeItems() {
  comingSoonItems = comingSoonItems.map((item) => {
    if (item.kind !== "recipe" || !item.recipeId) return item;
    const recipe = recipes.find((entry) => entry.id === item.recipeId);
    if (!recipe) return item;
    const hydrated = buildComingSoonItemFromRecipe(recipe, { createdAt: item.createdAt });
    return {
      ...item,
      ...hydrated,
      id: item.id,
      name: item.name,
      recipeId: item.recipeId,
      cloneSourceName: item.cloneSourceName,
      imageUrl: clean(item.imageUrl) || clean(hydrated.imageUrl),
    };
  });
}

function getComingSoonUntappdFields(item) {
  return {
    description: clean(item.description),
    imageUrl: clean(item.imageUrl),
    producer: clean(item.producer || item.brewery),
    style: clean(item.style || item.category),
    abvPercent: toNumber(item.abv),
    untappdId: toNumber(item.untappdId),
    untappdName: clean(item.name),
    untappdSource: clean(item.sourceName),
  };
}

async function hydrateComingSoonLiquorItemsFromUntappd() {
  // Background enrichment must not create a local draft that blocks setup recovery.
  if (!isDashboardSetupReady()) return;
  const targets = comingSoonItems.filter((item) => item.kind === "liquor" && clean(item.untappdQuery));
  if (!targets.length) return;

  const results = await Promise.all(targets.map(async (item) => {
    try {
      const response = await fetch(`/api/untappd-search?q=${encodeURIComponent(item.untappdQuery)}&kind=liquor`, {
        cache: "no-store",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const payload = await parseJsonResponse(response);
      if (!response.ok || !payload?.items?.length) return null;
      return { id: item.id, fields: getComingSoonUntappdFields(payload.items[0]) };
    } catch {
      return null;
    }
  }));

  const fieldsById = new Map(results.filter(Boolean).map((result) => [result.id, result.fields]));
  if (!fieldsById.size) return;
  let changed = false;
  comingSoonItems = comingSoonItems.map((item) => {
    const fields = fieldsById.get(item.id);
    if (!fields) return item;
    const populatedFields = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== "" && value !== 0 && value != null),
    );
    const nextItem = { ...item, ...populatedFields };
    if (JSON.stringify(nextItem) !== JSON.stringify(item)) changed = true;
    return nextItem;
  });
  if (!changed) return;
  saveComingSoonItems();
  renderKegLevels();
}

function addComingSoonItemFromRecipe(recipe) {
  upsertComingSoonItem(buildComingSoonItemFromRecipe(recipe, {
    createdAt: new Date().toISOString(),
  }));
}

function addComingSoonItemFromPmbProduct(payload, product = null) {
  const id = `beer:${toNumber(product?.plu || payload.plu) || slugify(payload.name)}`;
  upsertComingSoonItem({
    id,
    kind: "beer",
    name: clean(payload.name),
    description: clean(payload.notes),
    imageUrl: clean(payload.imageUrl),
    kegCost: toNumber(payload.kegCost),
    kegOz: toNumber(payload.kegOz) || STANDARD_BEER_KEG_OZ,
    pricePerOz: toNumber(payload.pricePerOz),
    abvPercent: toNumber(payload.abvPercent),
    targetMargin: toNumber(payload.targetMargin) || DEFAULT_BEER_TARGET_MARGIN,
    plu: toNumber(product?.plu || payload.plu),
    createdAt: new Date().toISOString(),
  });
}

function upsertComingSoonItem(item) {
  if (!item?.id || !item.name) return;
  comingSoonItems = consolidateComingSoonItems([...comingSoonItems, item]);
  saveComingSoonItems();
}

function syncRecipeCreativeDefaults({ preserveDescription = false, preserveImage = false, forceImage = false, forceDescription = false } = {}) {
  const title = clean(newRecipeTitleInput?.value) || "New Cocktail";
  const category = clean(newRecipeCategoryInput?.value) || "Other";
  const nextDescription = buildRecipeDescription(title, category, getRecipeBuilderIngredientsFromRows());

  if (
    newRecipeDescriptionInput &&
    (forceDescription || !preserveDescription || !clean(newRecipeDescriptionInput.value) || newRecipeDescriptionInput.value === lastGeneratedRecipeDescription)
  ) {
    newRecipeDescriptionInput.value = nextDescription;
    lastGeneratedRecipeDescription = nextDescription;
  }

  const currentImage = clean(newRecipeImageInput?.value);
  const needsImage = forceImage || !preserveImage || !currentImage || currentImage === lastGeneratedRecipeImage;
  if (needsImage) {
    const nextImage = buildDefaultImageUrl(title, "cocktail", recipeImageShuffleIndex);
    setRecipeImage(nextImage);
    lastGeneratedRecipeImage = nextImage;
  } else if (newRecipeImageInput?.value) {
    setRecipeImage(newRecipeImageInput.value);
  }
}

function scheduleRecipeImageLookup() {
  clearTimeout(recipeLookupTimer);
  recipeLookupRequestId += 1;
  recipeLookupItems = [];
  recipeLookupImageIndex = 0;

  const currentImage = clean(newRecipeImageInput?.value);
  if (!currentImage || currentImage === lastGeneratedRecipeImage) {
    setRecipeImage("");
    lastGeneratedRecipeImage = "";
  }

  const query = getRecipeImageLookupQuery();
  if (!query) return;

  recipeLookupTimer = setTimeout(() => {
    ensureRecipeImageLookup({ force: true });
  }, 700);
}

async function ensureRecipeImageLookup({ force = false } = {}) {
  const query = getRecipeImageLookupQuery();
  if (!query) return false;

  if (!force && recipeLookupItems.length) {
    applyRecipeLookupImage(recipeLookupImageIndex);
    return true;
  }

  const requestId = ++recipeLookupRequestId;

  try {
    const response = await fetch(`/api/cocktail-lookup?q=${encodeURIComponent(query)}`, { cache: "no-store" });
    const result = await response.json();
    if (requestId !== recipeLookupRequestId || query !== getRecipeImageLookupQuery()) return false;
    if (!response.ok) throw new Error(result?.error || "Cocktail image lookup failed.");

    recipeLookupItems = (result.items || []).filter((item) => item.imageUrl);
    recipeLookupImageIndex = 0;
    if (!recipeLookupItems.length) return false;
    applyRecipeLookupImage(0);
    return true;
  } catch {
    return false;
  }
}

function getRecipeImageLookupQuery() {
  const title = clean(newRecipeTitleInput?.value);
  const ingredients = getRecipeBuilderIngredientsFromRows()
    .map((ingredient) => ingredient.name)
    .filter(Boolean)
    .slice(0, 4)
    .join(" ");
  if (!title && !ingredients) return "";
  return clean(`${title} ${ingredients} cocktail`).slice(0, 120);
}

function applyRecipeLookupImage(index) {
  const item = recipeLookupItems[index];
  if (!item?.imageUrl) return;
  recipeLookupImageIndex = index;
  setRecipeImage(item.imageUrl);
  lastGeneratedRecipeImage = item.imageUrl;
}

function shuffleRecipeLookupImage() {
  if (recipeLookupItems.length > 1) {
    applyRecipeLookupImage((recipeLookupImageIndex + 1) % recipeLookupItems.length);
    return;
  }
  recipeImageShuffleIndex += 1;
  syncRecipeCreativeDefaults({ preserveDescription: true, forceImage: true });
  ensureRecipeImageLookup({ force: true });
}

function getUntappdSearchElements(kind) {
  if (kind === "liquor") {
    return {
      input: liquorProductNameInput,
      results: liquorUntappdResults,
      items: liquorUntappdItems,
    };
  }
  return {
    input: pmbProductNameInput,
    results: beerUntappdResults,
    items: beerUntappdItems,
  };
}

function scheduleUntappdProductSearch(kind) {
  const { input } = getUntappdSearchElements(kind);
  const query = clean(input?.value);
  const isLiquor = kind === "liquor";
  const currentTimer = isLiquor ? liquorUntappdSearchTimer : beerUntappdSearchTimer;
  clearTimeout(currentTimer);

  if (query.length < 2) {
    if (isLiquor) {
      liquorUntappdItems = [];
      liquorUntappdSearchTimer = null;
    } else {
      beerUntappdItems = [];
      beerUntappdSearchTimer = null;
    }
    hideUntappdSearchResults(kind);
    return;
  }

  const timer = setTimeout(() => searchUntappdProducts(kind, query), 350);
  if (isLiquor) liquorUntappdSearchTimer = timer;
  else beerUntappdSearchTimer = timer;
}

async function searchUntappdProducts(kind, query) {
  const isLiquor = kind === "liquor";
  const requestId = isLiquor ? ++liquorUntappdRequestId : ++beerUntappdRequestId;
  const setStatus = isLiquor ? setLiquorProductStatus : setPmbProductStatus;
  setStatus(
    isLiquor
      ? "Searching spirits carried on On Par’s Untappd menus..."
      : "Searching the Untappd beer database...",
    "loading",
  );

  try {
    const response = await fetch(
      `/api/untappd-search?kind=${encodeURIComponent(kind)}&q=${encodeURIComponent(query)}`,
      { cache: "no-store" },
    );
    const result = await parseJsonResponse(response);
    const latestRequestId = isLiquor ? liquorUntappdRequestId : beerUntappdRequestId;
    if (requestId !== latestRequestId) return;
    if (!response.ok) throw new Error(result.error || "Untappd search failed.");

    const items = Array.isArray(result.items) ? result.items : [];
    if (isLiquor) liquorUntappdItems = items;
    else beerUntappdItems = items;
    renderUntappdSearchResults(kind, items);
    setStatus(
      items.length
        ? `Choose from ${items.length} Untappd ${items.length === 1 ? "match" : "matches"}.`
        : isLiquor
          ? "No matching spirit was found in On Par’s Untappd menus."
          : "No matching beer was found in Untappd.",
      items.length ? "success" : "error",
    );
  } catch (error) {
    if (requestId !== (isLiquor ? liquorUntappdRequestId : beerUntappdRequestId)) return;
    if (isLiquor) liquorUntappdItems = [];
    else beerUntappdItems = [];
    renderUntappdSearchResults(kind, [], error.message || "Untappd search failed.");
    setStatus(error.message || "Untappd search failed.", "error");
  }
}

function renderUntappdSearchResults(kind, items, emptyMessage = "") {
  const { input, results } = getUntappdSearchElements(kind);
  if (!results || !input) return;

  if (!items.length) {
    results.innerHTML = `<p class="untappd-search-empty">${escapeHtml(emptyMessage || "No Untappd matches found.")}</p>`;
  } else {
    results.innerHTML = items.map((item, index) => {
      const producer = clean(item.producer || item.brewery);
      const category = clean(item.style || item.category || (kind === "liquor" ? "Spirit" : "Beer"));
      const strength = toNumber(item.abv) ? `${formatNumber(item.abv)}% ABV` : "";
      const source = item.carried ? "Carried at On Par" : "Untappd";
      const details = [producer, category, strength, source].filter(Boolean).join(" · ");
      const image = clean(item.imageUrl);
      return `
        <button class="untappd-search-result" type="button" role="option" data-untappd-index="${index}">
          ${image
            ? `<img src="${escapeHtml(image)}" alt="">`
            : `<span class="untappd-search-result__placeholder">${kind === "liquor" ? "SPIRIT" : "BEER"}</span>`}
          <span>
            <strong>${escapeHtml(item.name)}</strong>
            <span>${escapeHtml(details)}</span>
          </span>
        </button>
      `;
    }).join("");
  }

  results.hidden = false;
  input.setAttribute("aria-expanded", "true");
}

function hideUntappdSearchResults(kind = "") {
  const kinds = kind ? [kind] : ["beer", "liquor"];
  kinds.forEach((currentKind) => {
    const { input, results } = getUntappdSearchElements(currentKind);
    if (results) results.hidden = true;
    input?.setAttribute("aria-expanded", "false");
  });
}

function cancelUntappdProductSearch(kind) {
  if (kind === "liquor") {
    clearTimeout(liquorUntappdSearchTimer);
    liquorUntappdSearchTimer = null;
    liquorUntappdRequestId += 1;
    liquorUntappdItems = [];
  } else {
    clearTimeout(beerUntappdSearchTimer);
    beerUntappdSearchTimer = null;
    beerUntappdRequestId += 1;
    beerUntappdItems = [];
  }
  hideUntappdSearchResults(kind);
}

function selectUntappdSearchResult(event, kind) {
  const button = event.target.closest("[data-untappd-index]");
  if (!button) return;
  const { items } = getUntappdSearchElements(kind);
  const item = items[Number(button.dataset.untappdIndex)];
  if (!item) return;

  if (kind === "liquor") {
    applyUntappdLiquorSelection(item);
  } else {
    applyUntappdBeerSelection(item);
  }
}

function applyUntappdBeerSelection(item) {
  selectedUntappdBeer = item;
  if (pmbProductNameInput) pmbProductNameInput.value = item.name;
  syncPmbProductDefaults();
  if (pmbProductBreweryInput) pmbProductBreweryInput.value = clean(item.producer || item.brewery);
  if (pmbProductStyleInput) pmbProductStyleInput.value = clean(item.style) || "Beer";
  if (pmbProductAbvInput) pmbProductAbvInput.value = item.abv == null ? "" : String(item.abv);
  if (pmbProductIbuInput) pmbProductIbuInput.value = item.ibu == null ? "0" : String(item.ibu);
  if (pmbProductNotesInput) pmbProductNotesInput.value = clean(item.description);
  setPmbProductImage(clean(item.imageUrl));
  lastGeneratedPmbProductDescription = clean(item.description);
  lastGeneratedPmbProductImage = clean(item.imageUrl);
  beerLookupItems = beerUntappdItems
    .filter((result) => result.description && result.imageUrl)
    .map((result) => ({ ...result, sourceName: "Untappd" }));
  beerLookupImageIndex = Math.max(
    0,
    beerLookupItems.findIndex((result) => (
      result.id === item.id
      || (result.untappdId && result.untappdId === item.untappdId)
    )),
  );
  beerLookupDescriptionIndex = beerLookupImageIndex;
  hideUntappdSearchResults("beer");
  setPmbProductStatus(
    `Selected ${item.name} from Untappd${item.producer ? ` by ${item.producer}` : ""}.`,
    "success",
  );
}

function applyUntappdLiquorSelection(item) {
  selectedUntappdLiquor = { ...item, bottleImageUrl: "" };
  if (liquorProductNameInput) liquorProductNameInput.value = item.name;
  if (liquorProductAbvInput && item.abv != null) liquorProductAbvInput.value = String(item.abv);
  if (liquorProductNotesInput) {
    liquorProductNotesInput.value = clean(item.description)
      || [item.producer, item.category || item.style].filter(Boolean).join(" · ");
  }
  hideUntappdSearchResults("liquor");
  setLiquorProductStatus(
    `Selected ${item.name}. Finding its bottle picture...`,
    "loading",
  );
  void hydrateSelectedLiquorBottleImage(item);
}

async function hydrateSelectedLiquorBottleImage(item) {
  const requestId = ++liquorBottleLookupRequestId;
  const identity = clean(item?.name);
  try {
    const response = await fetch(
      `/api/cocktail-lookup?kind=liquor&q=${encodeURIComponent(identity)}`,
      { cache: "no-store" },
    );
    const result = await parseJsonResponse(response);
    if (requestId !== liquorBottleLookupRequestId || clean(selectedUntappdLiquor?.name) !== identity) return;
    const bottleImageUrl = clean(result?.items?.[0]?.imageUrl);
    if (!response.ok || !bottleImageUrl) {
      throw new Error(result?.error || "No exact bottle picture was found.");
    }
    selectedUntappdLiquor = {
      ...selectedUntappdLiquor,
      bottleImageUrl,
      bottleImageSource: clean(result.items[0].sourceName),
    };
    setLiquorProductStatus(`${identity} is ready with a bottle picture.`, "success");
  } catch (error) {
    if (requestId !== liquorBottleLookupRequestId || clean(selectedUntappdLiquor?.name) !== identity) return;
    setLiquorProductStatus(
      clean(error?.message) || "No exact bottle picture was found. Try the full liquor name.",
      "error",
    );
  }
}

function syncPmbProductCreativeDefaults() {
  scheduleBeerProductLookup();
}

function scheduleBeerProductLookup() {
  const name = clean(pmbProductNameInput?.value);
  beerLookupItems = [];
  beerLookupImageIndex = 0;
  beerLookupDescriptionIndex = 0;
  clearTimeout(beerLookupTimer);

  if (!name) {
    clearBeerLookupResult();
    return;
  }

  setPmbProductStatus("Looking up beer description and image from the internet...", "loading");
  beerLookupTimer = setTimeout(() => {
    ensureBeerProductLookup({ force: true });
  }, 650);
}

async function ensureBeerProductLookup({ force = false } = {}) {
  const name = clean(pmbProductNameInput?.value) || "New Beer";
  if (!name || name === "New Beer") {
    clearBeerLookupResult();
    return false;
  }

  if (!force && beerLookupItems.length) {
    applyBeerLookupResult(beerLookupImageIndex, beerLookupDescriptionIndex);
    return true;
  }

  const requestId = ++beerLookupRequestId;
  setPmbProductStatus("Looking up beer description and image from the internet...", "loading");

  try {
    const response = await fetch(`/api/beer-lookup?q=${encodeURIComponent(name)}`, { cache: "no-store" });
    const result = await response.json();
    if (requestId !== beerLookupRequestId) return false;
    if (!response.ok) throw new Error(result?.error || "Beer lookup failed.");

    beerLookupItems = (result.items || []).filter((item) => item.description && item.imageUrl);
    beerLookupImageIndex = 0;
    beerLookupDescriptionIndex = 0;
    if (!beerLookupItems.length) {
      clearBeerLookupResult({ keepStatus: true });
      setPmbProductStatus("No internet result with both description and image was found. Try the full beer name.", "error");
      return false;
    }

    applyBeerLookupResult(0);
    return true;
  } catch (error) {
    if (requestId !== beerLookupRequestId) return false;
    clearBeerLookupResult({ keepStatus: true });
    setPmbProductStatus(error.message || "Could not look up beer details.", "error");
    return false;
  }
}

function applyBeerLookupResult(imageIndex, descriptionIndex = imageIndex) {
  const imageItem = beerLookupItems[imageIndex];
  const descriptionItem = beerLookupItems[descriptionIndex];
  if (!imageItem || !descriptionItem) return;
  applyBeerLookupDescription(descriptionIndex, { silent: true });
  applyBeerLookupImage(imageIndex, { silent: true });
  const imageDetails = buildBeerLookupImageDetails(imageItem);
  setPmbProductStatus(`Using internet info from ${descriptionItem.sourceName || imageItem.sourceName || "a web result"}.${imageDetails}`, "success");
}

function applyBeerLookupDescription(index, { silent = false } = {}) {
  const item = beerLookupItems[index];
  if (!item) return;
  beerLookupDescriptionIndex = index;
  if (pmbProductNotesInput) {
    pmbProductNotesInput.value = item.description;
    lastGeneratedPmbProductDescription = item.description;
  }
  if (!silent) {
    setPmbProductStatus(`Using description from ${item.sourceName || "a web result"}.`, "success");
  }
}

function applyBeerLookupImage(index, { silent = false } = {}) {
  const item = beerLookupItems[index];
  if (!item) return;
  beerLookupImageIndex = index;
  setPmbProductImage(item.imageUrl);
  lastGeneratedPmbProductImage = item.imageUrl;
  if (!silent) {
    setPmbProductStatus(`Using image from ${item.sourceName || "a web result"}.${buildBeerLookupImageDetails(item)}`, "success");
  }
}

function buildBeerLookupImageDetails(item) {
  const imageDetails = item.imageWidth && item.imageHeight && item.imageBytes
    ? ` Preview is the final ${item.imageWidth}x${item.imageHeight} crop, ${formatFileSize(item.imageBytes)}.`
    : "";
  return imageDetails;
}

function shuffleBeerLookupImage() {
  if (beerLookupItems.length > 1) {
    applyBeerLookupImage((beerLookupImageIndex + 1) % beerLookupItems.length);
    return;
  }
  ensureBeerProductLookup({ force: true });
}

function shuffleBeerLookupDescription() {
  if (beerLookupItems.length > 1) {
    applyBeerLookupDescription((beerLookupDescriptionIndex + 1) % beerLookupItems.length);
    return;
  }
  ensureBeerProductLookup({ force: true });
}

function clearBeerLookupResult({ keepStatus = false } = {}) {
  if (!keepStatus) {
    selectedUntappdBeer = null;
    beerUntappdItems = [];
  }
  beerLookupItems = [];
  beerLookupImageIndex = 0;
  beerLookupDescriptionIndex = 0;
  if (!keepStatus) {
    if (pmbProductNotesInput) pmbProductNotesInput.value = "";
    setPmbProductImage("");
  }
  hideUntappdSearchResults("beer");
  if (!keepStatus) setPmbProductStatus("", "");
}

function buildRecipeDescription(title, category, recipeIngredients = getRecipeBuilderIngredientsFromRows()) {
  const cleanedTitle = clean(title) || "This cocktail";
  const primaryIngredient = recipeIngredients.find((ingredient) => ingredient.oz > 0)?.name || getRecipeBuilderPrimaryIngredient();
  const ingredientNames = recipeIngredients.map((ingredient) => ingredient.name).filter(Boolean);
  const flavorWords = getCocktailFlavorWords(ingredientNames);
  const secondaryIngredients = ingredientNames
    .filter((name) => name !== primaryIngredient)
    .slice(0, 3);
  const supportingPhrase = secondaryIngredients.length ? ` with ${formatNaturalList(secondaryIngredients)}` : "";
  const flavorPhrase = flavorWords.length ? `${formatNaturalList(flavorWords)} ` : "";
  const spiritPhrase = primaryIngredient ? `built on ${primaryIngredient}` : `${category.toLowerCase()}-forward`;
  return `${cleanedTitle} is a ${flavorPhrase}draft cocktail ${spiritPhrase}${supportingPhrase}, made for a bright, smooth pour and an easy finish from the tap wall.`;
}

function getCocktailFlavorWords(ingredientNames) {
  const text = ingredientNames.join(" ").toLowerCase();
  const words = [];
  if (/pineapple|mango|passion|coconut|banana|guava/.test(text)) words.push("tropical");
  if (/lemon|lime|orange|citrus|sour|lemonade/.test(text)) words.push("citrus-kissed");
  if (/cranberry|strawberry|raspberry|blueberry|pomegranate|peach|apple/.test(text)) words.push("fruit-forward");
  if (/jalapeno|spicy|ginger|cinnamon|fireball/.test(text)) words.push("lively");
  if (/coffee|cold brew|espresso|kahlua|chocolate|cacao/.test(text)) words.push("rich");
  if (/cream|coconut|vanilla|horchata/.test(text)) words.push("smooth");
  if (/mint|cucumber|watermelon/.test(text)) words.push("refreshing");
  return words.slice(0, 2);
}

function formatNaturalList(items) {
  const values = items.map(clean).filter(Boolean);
  if (!values.length) return "";
  if (values.length === 1) return values[0];
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")}, and ${values.at(-1)}`;
}

function buildBeerProductDescription(name, brewery, style) {
  const cleanedName = clean(name) || "This beer";
  const cleanedStyle = clean(style) || inferBeerStyle(cleanedName);
  const maker = brewery ? ` from ${brewery}` : "";
  const normalized = cleanedName.toLowerCase();

  if (normalized.includes("garage beer")) {
    return `${cleanedName} is a crisp, laid-back classic lager${maker}, built for easy sipping with light malt character, a clean body, and a refreshing finish that feels right at home on the beer wall.`;
  }
  if (normalized.includes("ipa")) {
    return `${cleanedName} is a hop-forward ${cleanedStyle}${maker}, pouring with bright aromatics, balanced bitterness, and a clean finish for guests who want something bold without feeling heavy.`;
  }
  if (normalized.includes("stout") || normalized.includes("porter")) {
    return `${cleanedName} is a smooth ${cleanedStyle}${maker}, bringing roasty depth, a rounded body, and a steady finish that gives the tap wall a richer, darker option.`;
  }
  if (normalized.includes("cider")) {
    return `${cleanedName} is a bright ${cleanedStyle}${maker}, pouring crisp and fruit-forward with a clean finish for a refreshing alternative to beer.`;
  }
  if (normalized.includes("seltzer")) {
    return `${cleanedName} is a light, sparkling ${cleanedStyle}${maker}, made for a clean pour with a crisp finish and an easy-drinking feel.`;
  }

  return `${cleanedName} is a refreshing ${cleanedStyle}${maker}, selected for a balanced draft pour, approachable flavor, and clean finish that fits naturally into the beer wall lineup.`;
}

function getRecipeBuilderPrimaryIngredient() {
  const firstRow = newIngredientRows?.querySelector("tr");
  const rawName = firstRow?.querySelector('[data-field="ingredient-name"]')?.value;
  return clean(rawName);
}

function buildDefaultImageUrl(name, kind, shuffleIndex) {
  if (kind === "cocktail") return "/on-par-logo-white.png";
  const seed = encodeURIComponent(slugify(`${kind}-${name || "default"}-${shuffleIndex || 1}`));
  return `https://picsum.photos/seed/${seed}/720/480`;
}

function setRecipeImage(url) {
  const placeholder = buildDefaultImageUrl("New Cocktail", "cocktail", recipeImageShuffleIndex);
  const imageUrl = clean(url);
  const selectedImage = !imageUrl || imageUrl === placeholder || /^https?:\/\/picsum\.photos\//i.test(imageUrl) ? "" : imageUrl;
  if (newRecipeImageInput) newRecipeImageInput.value = selectedImage;
  if (!newRecipeImagePreview) return;

  const requestId = String(Number(newRecipeImagePreview.dataset.imageRequest || 0) + 1);
  newRecipeImagePreview.dataset.imageRequest = requestId;
  const showPlaceholder = () => {
    newRecipeImagePreview.src = placeholder;
    newRecipeImagePreview.alt = "On Par Entertainment";
    newRecipeImagePreview.style.objectFit = "contain";
    newRecipeImagePreview.style.padding = "2rem";
    newRecipeImagePreview.style.background = "#28665c";
    newRecipeImagePreview.style.boxSizing = "border-box";
  };
  showPlaceholder();
  if (!selectedImage) return;

  const candidate = new Image();
  candidate.onload = () => {
    if (newRecipeImagePreview.dataset.imageRequest !== requestId) return;
    newRecipeImagePreview.src = selectedImage;
    newRecipeImagePreview.alt = "Cocktail preview";
    newRecipeImagePreview.style.objectFit = "contain";
    newRecipeImagePreview.style.padding = "0";
    newRecipeImagePreview.style.background = "#f3efe7";
  };
  candidate.onerror = () => {
    if (newRecipeImagePreview.dataset.imageRequest !== requestId) return;
    if (newRecipeImageInput) newRecipeImageInput.value = "";
    showPlaceholder();
  };
  candidate.src = selectedImage;
}

function setPmbProductImage(url) {
  const placeholder = "/on-par-logo-white.png";
  const imageUrl = clean(url);
  const selectedImage = !imageUrl || imageUrl === placeholder || /^https?:\/\/picsum\.photos\//i.test(imageUrl) ? "" : imageUrl;
  if (pmbProductImageInput) pmbProductImageInput.value = selectedImage;
  if (pmbProductImagePreview) {
    const requestId = String(Number(pmbProductImagePreview.dataset.imageRequest || 0) + 1);
    pmbProductImagePreview.dataset.imageRequest = requestId;
    const showPlaceholder = () => {
      pmbProductImagePreview.src = placeholder;
      pmbProductImagePreview.alt = "On Par Entertainment";
      pmbProductImagePreview.hidden = false;
      pmbProductImagePreview.style.objectFit = "contain";
      pmbProductImagePreview.style.padding = "2rem";
      pmbProductImagePreview.style.background = "#28665c";
      pmbProductImagePreview.style.boxSizing = "border-box";
    };
    showPlaceholder();
    if (!selectedImage) return;

    const candidate = new Image();
    candidate.onload = () => {
      if (pmbProductImagePreview.dataset.imageRequest !== requestId) return;
      pmbProductImagePreview.src = selectedImage;
      pmbProductImagePreview.alt = "Beer product preview";
      pmbProductImagePreview.style.objectFit = "contain";
      pmbProductImagePreview.style.padding = "0";
      pmbProductImagePreview.style.background = "transparent";
    };
    candidate.onerror = () => {
      if (pmbProductImagePreview.dataset.imageRequest !== requestId) return;
      if (pmbProductImageInput) pmbProductImageInput.value = "";
      showPlaceholder();
    };
    candidate.src = selectedImage;
  }
}

function syncPmbProductDefaults() {
  const kind = clean(pmbProductKind?.value) || "cocktail";

  if (kind === "beer") {
    const untappdItem = selectedUntappdBeer
      && clean(selectedUntappdBeer.name) === clean(pmbProductNameInput?.value)
      ? selectedUntappdBeer
      : null;
    const kegCost = toNumber(pmbProductKegCostInput?.value);
    const kegOz = toNumber(pmbProductKegOzInput?.value) || STANDARD_BEER_KEG_OZ;
    const targetMargin = getBeerTargetMargin();
    const chargePerOz = getGeneratedBeerChargePerOz(kegCost, targetMargin, kegOz);
    if (pmbProductServingInput) pmbProductServingInput.value = "16";
    if (pmbProductMarginInput && !clean(pmbProductMarginInput.value)) pmbProductMarginInput.value = String(DEFAULT_BEER_TARGET_MARGIN);
    if (pmbProductStyleInput) {
      pmbProductStyleInput.value = clean(untappdItem?.style) || inferBeerStyle(pmbProductNameInput?.value);
    }
    if (pmbProductBreweryInput) {
      pmbProductBreweryInput.value = clean(untappdItem?.producer || untappdItem?.brewery)
        || inferBeerBrewery(pmbProductNameInput?.value);
    }
    if (pmbProductAbvInput) {
      pmbProductAbvInput.value = untappdItem?.abv == null ? "" : String(untappdItem.abv);
    }
    if (pmbProductIbuInput) {
      pmbProductIbuInput.value = untappdItem?.ibu == null ? "0" : String(untappdItem.ibu);
    }
    if (pmbProductKegOzInput && !clean(pmbProductKegOzInput.value)) {
      pmbProductKegOzInput.value = String(STANDARD_BEER_KEG_OZ);
    }
    if (pmbProductPriceInput) pmbProductPriceInput.value = chargePerOz ? formatNumber(chargePerOz) : "";
    if (pmbGeneratedSummary) {
      pmbGeneratedSummary.textContent = chargePerOz
        ? `Generated: ${money(chargePerOz)}/oz at ${formatNumber(targetMargin)}% margin, 16 oz serving, ${formatNumber(kegOz)} oz keg.`
        : "";
    }
    return;
  }

  if (pmbProductServingInput && !clean(pmbProductServingInput.value)) pmbProductServingInput.value = "5.8";
  if (pmbProductBreweryInput && !clean(pmbProductBreweryInput.value)) pmbProductBreweryInput.value = "On Par Entertainment";
  if (pmbProductStyleInput && !clean(pmbProductStyleInput.value)) pmbProductStyleInput.value = "Cocktail";
  if (pmbProductIbuInput && !clean(pmbProductIbuInput.value)) pmbProductIbuInput.value = "0";
  if (pmbProductKegOzInput && !clean(pmbProductKegOzInput.value)) pmbProductKegOzInput.value = "1536";
}

function getBeerTargetMargin(value = pmbProductMarginInput?.value) {
  const margin = toNumber(value);
  if (!margin) return DEFAULT_BEER_TARGET_MARGIN;
  return Math.min(95, Math.max(1, margin));
}

function getGeneratedBeerChargePerOz(
  kegCost,
  targetMargin = DEFAULT_BEER_TARGET_MARGIN,
  kegOz = toNumber(pmbProductKegOzInput?.value) || STANDARD_BEER_KEG_OZ,
) {
  const costPerOz = toNumber(kegCost) / toNumber(kegOz);
  if (!costPerOz) return 0;
  const targetMarginFraction = getBeerTargetMargin(targetMargin) / 100;
  return Math.max(0.01, Math.round((costPerOz / (1 - targetMarginFraction)) * 100) / 100);
}

function inferBeerStyle(name) {
  const normalized = clean(name).toLowerCase();
  if (normalized.includes("ipa")) return "IPA";
  if (normalized.includes("lager") || normalized.includes("garage beer")) return "Classic Lager";
  if (normalized.includes("pils")) return "Pilsner";
  if (normalized.includes("wheat")) return "Wheat Beer";
  if (normalized.includes("stout")) return "Stout";
  if (normalized.includes("porter")) return "Porter";
  if (normalized.includes("cider")) return "Cider";
  if (normalized.includes("seltzer")) return "Hard Seltzer";
  if (normalized.includes("ale")) return "Ale";
  return "Beer";
}

function inferBeerBrewery(name) {
  const cleaned = clean(name);
  const known = [
    ["Garage Beer", "Garage Beer Co."],
    ["Kona", "Kona Brewing"],
    ["Stella", "Stella Artois"],
    ["Modelo", "Modelo"],
    ["Pabst", "Pabst Brewing Company"],
    ["Yuengling", "Yuengling"],
    ["Miller", "Miller Brewing Company"],
    ["Coors", "Coors Brewing Company"],
    ["Bud Light", "Anheuser-Busch"],
    ["Michelob", "Anheuser-Busch"],
  ];
  const match = known.find(([needle]) => cleaned.toLowerCase().includes(needle.toLowerCase()));
  return match?.[1] || "";
}

function setPmbProductStatus(message, state = "") {
  if (!pmbProductStatus) return;
  pmbProductStatus.textContent = message;
  pmbProductStatus.dataset.state = state;
}

function setLiquorProductStatus(message, state = "") {
  if (!liquorProductStatus) return;
  liquorProductStatus.textContent = message;
  liquorProductStatus.dataset.state = state;
}

async function parseJsonResponse(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    const contentType = response.headers.get("content-type") || "";
    const location = response.headers.get("location") || "";
    if (response.status >= 300 && response.status < 400) {
      return {
        error: location.includes("/login")
          ? "Your dashboard login expired. Log in again, then send the product."
          : `The dashboard was redirected instead of returning JSON (${response.status}${location ? ` to ${location}` : ""}).`,
      };
    }
    const isHtml = contentType.includes("text/html") || /^\s*</.test(text);
    if (isHtml && response.status >= 500) {
      return {
        error: `The dashboard hit a temporary server gateway error (${response.status}). The refresh was retried automatically; please try the button again if PMB is still unavailable.`,
      };
    }
    return {
      error: isHtml
        ? `The dashboard received an HTML page instead of JSON (${response.status}). Log in again and try once more.`
        : `Unexpected response: ${text.slice(0, 180)}`,
    };
  }
}

function formatFileSize(bytes) {
  const size = toNumber(bytes);
  if (!size) return "0 KB";
  if (size >= 1024 * 1024) return `${formatNumber(size / (1024 * 1024))} MB`;
  return `${formatNumber(size / 1024)} KB`;
}

function addIngredientRow(ingredient = null) {
  const row = document.createElement("tr");
  const isFirstRow = newIngredientRows.children.length === 0;
  if (isFirstRow) row.classList.add("primary-liquor-row");
  const packageUnitHint = getRecipeBuilderPackageUnitHint(ingredient || {});
  const packageConfig = getRecipeBuilderPackageConfig(ingredient?.name || "", ingredient);
  row.dataset.packageUnitHint = packageUnitHint || packageConfig?.unitLabel || "";
  const quantityValue = getRecipeBuilderQuantityValue(ingredient, packageConfig);
  const ozValue = ingredient?.oz
    || (packageConfig ? calculateRecipeBuilderOunces(quantityValue, packageConfig) : "")
    || "";
  const costValue = ingredient?.manualCost ? ingredient.cost : "";
  const abvValue = ingredient?.manualAbvPercent === "" || ingredient?.manualAbvPercent == null ? "" : ingredient.manualAbvPercent;
  row.innerHTML = `
    <td>
      <input data-field="ingredient-name" type="text" value="${escapeHtml(ingredient?.name || "")}" placeholder="${isFirstRow ? "Liquor / primary alcohol" : "Ingredient name"}" aria-label="${isFirstRow ? "New recipe primary liquor" : "New recipe ingredient"}">
    </td>
    <td>
      <input data-field="ingredient-cost" type="text" inputmode="decimal" value="${escapeHtml(costValue)}" placeholder="0" aria-label="New recipe ingredient cost">
      <span class="table-note" data-field="cost-note"></span>
    </td>
    <td>
      <input data-field="ingredient-quantity" type="text" inputmode="decimal" value="${escapeHtml(quantityValue)}" placeholder="${packageConfig?.unitLabel === "gallons" ? "2.5" : "1"}" aria-label="New recipe ingredient bottle or gallon count">
      <span class="table-note" data-field="package-note">${escapeHtml(getRecipeBuilderPackageNote(packageConfig))}</span>
    </td>
    <td>
      <input data-field="ingredient-oz" type="text" inputmode="decimal" value="${escapeHtml(ozValue)}" placeholder="0" aria-label="New recipe ingredient ounces"${packageConfig ? " readonly" : ""}>
      <span class="table-note" data-field="oz-note">${escapeHtml(getRecipeBuilderOzNote(packageConfig))}</span>
    </td>
    <td>
      <input data-field="ingredient-abv" type="text" inputmode="decimal" value="${escapeHtml(abvValue)}" placeholder="Auto" aria-label="New recipe ingredient ABV percent">
      <span class="table-note" data-field="abv-note"></span>
    </td>
    <td><button class="icon-button" type="button" aria-label="Remove ingredient row">x</button></td>
  `;
  const nameInput = row.querySelector('[data-field="ingredient-name"]');
  const quantityInput = row.querySelector('[data-field="ingredient-quantity"]');
  const costInput = row.querySelector('[data-field="ingredient-cost"]');
  const ozInput = row.querySelector('[data-field="ingredient-oz"]');
  const abvInput = row.querySelector('[data-field="ingredient-abv"]');
  nameInput.addEventListener("input", () => {
    row.dataset.packageUnitHint = "";
    syncRecipeBuilderRow(row);
    syncRecipeCreativeDefaults({ preserveDescription: true, preserveImage: true });
    scheduleRecipeImageLookup();
    syncRecipeBuilderSummary();
  });
  quantityInput.addEventListener("input", () => {
    syncRecipeBuilderRow(row);
    syncRecipeBuilderSummary();
  });
  costInput.addEventListener("input", syncRecipeBuilderSummary);
  ozInput.addEventListener("input", () => {
    syncRecipeBuilderRow(row, { preserveManualOz: true });
    syncRecipeBuilderSummary();
  });
  abvInput.addEventListener("input", syncRecipeBuilderSummary);
  row.querySelector("button").addEventListener("click", () => {
    row.remove();
    syncRecipeCreativeDefaults({ preserveDescription: true, preserveImage: true });
    syncRecipeBuilderSummary();
  });
  syncRecipeBuilderRow(row, {
    preserveExistingOz: Boolean(toNumber(ingredient?.oz)),
    preserveManualOz: true,
  });
  newIngredientRows.append(row);
  syncRecipeBuilderSummary();
}

function syncRecipeBuilderRow(row, options = {}) {
  const nameInput = row.querySelector('[data-field="ingredient-name"]');
  const quantityInput = row.querySelector('[data-field="ingredient-quantity"]');
  const costInput = row.querySelector('[data-field="ingredient-cost"]');
  const ozInput = row.querySelector('[data-field="ingredient-oz"]');
  const abvInput = row.querySelector('[data-field="ingredient-abv"]');
  const costNote = row.querySelector('[data-field="cost-note"]');
  const abvNote = row.querySelector('[data-field="abv-note"]');
  const packageNote = row.querySelector('[data-field="package-note"]');
  const ozNote = row.querySelector('[data-field="oz-note"]');
  const packageConfig = getRecipeBuilderPackageConfig(nameInput.value, {
    packageUnit: row.dataset.packageUnitHint,
  });

  if (packageNote) packageNote.textContent = getRecipeBuilderPackageNote(packageConfig);
  if (ozNote) ozNote.textContent = getRecipeBuilderOzNote(packageConfig);

  if (packageConfig) {
    ozInput.readOnly = true;
    if (!options.preserveExistingOz || !toNumber(ozInput.value)) {
      const ounces = calculateRecipeBuilderOunces(quantityInput.value, packageConfig);
      ozInput.value = ounces ? formatNumber(ounces) : "";
    }
  } else {
    ozInput.readOnly = false;
    if (!options.preserveManualOz) {
      ozInput.value = "";
    }
  }

  const name = normalizeIngredientAlias(clean(nameInput.value));
  const oz = toNumber(ozInput.value);
  const estimatedCost = estimateIngredientCost(name, oz);
  if (costInput && !clean(costInput.value)) {
    costInput.placeholder = estimatedCost ? money(estimatedCost) : "0";
  }
  if (costNote) {
    costNote.textContent = clean(costInput?.value)
      ? ""
      : estimatedCost
        ? `${money(estimatedCost)} est.`
        : "";
  }
  if (abvNote) {
    const inferredAbv = getIngredientAbvPercent({ name, manualAbvPercent: clean(abvInput?.value) });
    abvNote.textContent = clean(abvInput?.value)
      ? ""
      : inferredAbv
        ? `${formatNumber(inferredAbv)}% auto`
        : "";
  }
}

function getRecipeBuilderIngredientsFromRows() {
  return [...newIngredientRows.querySelectorAll("tr")]
    .map(getRecipeBuilderIngredientFromRow)
    .filter((ingredient) => ingredient.name);
}

function getRecipeBuilderIngredientFromRow(row) {
  const nameInput = row.querySelector('[data-field="ingredient-name"]');
  const quantityInput = row.querySelector('[data-field="ingredient-quantity"]');
  const costInput = row.querySelector('[data-field="ingredient-cost"]');
  const ozInput = row.querySelector('[data-field="ingredient-oz"]');
  const abvInput = row.querySelector('[data-field="ingredient-abv"]');
  const inputName = clean(nameInput?.value);
  const name = normalizeIngredientAlias(inputName);
  const packageConfig = getRecipeBuilderPackageConfig(name, {
    packageUnit: row.dataset.packageUnitHint,
  });
  const packageCount = clean(quantityInput?.value);
  const oz = toNumber(ozInput?.value);
  const manualCostValue = clean(costInput?.value);
  const manualCost = manualCostValue !== "";
  const manualAbvValue = clean(abvInput?.value);
  const estimatedCost = estimateIngredientCost(name, oz);

  return {
    id: slugify(name),
    raw: buildRecipeIngredientRaw(name, packageCount, packageConfig),
    name,
    cost: manualCost ? toNumber(manualCostValue) : estimatedCost,
    manualCost,
    oz,
    manualAbvPercent: manualAbvValue === "" ? "" : Math.max(0, toNumber(manualAbvValue)),
    packageCount,
    packageUnit: packageConfig?.unitLabel || "",
    packageSizeOz: packageConfig?.sizeOz || 0,
  };
}

function buildRecipeBuilderDraftRecipe() {
  const title = clean(newRecipeTitleInput?.value) || "New Cocktail";
  const category = clean(newRecipeCategoryInput?.value) || "Other";
  return {
    id: editingRecipeId || `draft-${slugify(title)}`,
    title,
    batch: DEFAULT_BATCH_LABEL,
    category,
    defaultChargePerOz: toNumber(document.querySelector("#new-recipe-charge")?.value),
    description: clean(newRecipeDescriptionInput?.value),
    imageUrl: clean(newRecipeImageInput?.value),
    ingredients: getRecipeBuilderIngredientsFromRows(),
    metrics: [],
    isCustom: true,
  };
}

function syncRecipeBuilderSummary() {
  if (!recipeGeneratedSummary || !newIngredientRows) return;
  const recipe = buildRecipeBuilderDraftRecipe();
  const totals = getRecipeTotals(recipe);
  const pricing = calculateRecipePricing(recipe, recipe.defaultChargePerOz, totals);
  const ingredientCount = recipe.ingredients.filter((ingredient) => ingredient.name).length;

  recipeGeneratedSummary.innerHTML = `
    <span><b>${ingredientCount}</b> ingredients</span>
    <span><b>${formatNumber(totals.oz)}</b> oz</span>
    <span><b>${money(totals.cost)}</b> batch cost</span>
    <span><b>${formatNumber(totals.abvPercent)}%</b> ABV</span>
    <span><b>${money(totals.costPerOz)}</b> cost/oz</span>
    <span><b>${pricing.chargePerOz ? `${formatNumber(pricing.margin)}%` : "-"}</b> margin</span>
    <span><b>${pricing.pourOz ? formatNumber(pricing.pourOz) : "-"}</b> oz pour</span>
    <span><b>${pricing.chargePerPour ? money(pricing.chargePerPour) : "-"}</b> pour</span>
  `;
}

function getRecipeBuilderPackageConfig(name, ingredient = null) {
  const normalizedName = normalizeIngredientAlias(clean(name));
  if (!normalizedName) return null;

  const id = slugify(normalizedName);
  const override = priceOverrides[id];
  const overrideBottleOz = toNumber(override?.bottleOz);
  const mappedBottleOz = toNumber(getVendorMapping(id)?.bottleOz);
  const unitHint = getRecipeBuilderPackageUnitHint(ingredient || {});
  if (unitHint === "ounces") return null;
  const isGallon = unitHint === "gallons"
    || (!unitHint && getIngredientGroup(normalizedName) === "Buckeye Beverage");
  const sizeOz = getRecipeBuilderPackageSizeOz({
    isGallon,
    overrideBottleOz,
    mappedBottleOz,
  });

  if (!sizeOz) return null;

  return {
    sizeOz,
    unitLabel: isGallon ? "gallons" : "bottles",
    unitSingle: isGallon ? "gallon" : "bottle",
  };
}

function getRecipeBuilderQuantityValue(ingredient, packageConfig) {
  if (!ingredient || !packageConfig) return "";
  return getRecipeBuilderPackageQuantity({
    packageCount: ingredient.packageCount,
    raw: ingredient.raw,
    oz: ingredient.oz,
    packageSizeOz: packageConfig.sizeOz,
    packageUnit: packageConfig.unitLabel,
  });
}

function calculateRecipeBuilderOunces(quantityValue, packageConfig) {
  if (!packageConfig) return 0;
  const quantity = toNumber(quantityValue);
  if (!quantity) return 0;
  return quantity * packageConfig.sizeOz;
}

function getRecipeBuilderPackageNote(packageConfig) {
  if (!packageConfig) return "";
  return `${formatNumber(packageConfig.sizeOz)} oz each`;
}

function getRecipeBuilderOzNote(packageConfig) {
  if (!packageConfig) return "";
  return "Auto";
}

function buildRecipeIngredientRaw(name, packageCount, packageConfig) {
  const cleanedName = clean(name);
  const cleanedCount = clean(packageCount);
  if (!cleanedName || !cleanedCount || !packageConfig) return cleanedName;

  const count = toNumber(cleanedCount);
  const unit = count === 1 ? packageConfig.unitSingle : packageConfig.unitLabel;
  return `${cleanedName} ${formatNumber(count)} ${unit}`;
}

function getRecipeBuilderUnitCost(name) {
  const normalizedName = normalizeIngredientAlias(clean(name));
  if (!normalizedName) return 0;

  const id = slugify(normalizedName);
  const override = priceOverrides[id];
  const overrideBottleOz = toNumber(override?.bottleOz);
  const overrideBottlePrice = toNumber(override?.bottlePrice);
  const preparedUnitCost = getPreparedIngredientFinishedUnitCost(id, overrideBottlePrice);
  if (preparedUnitCost) return preparedUnitCost;
  if (overrideBottleOz && overrideBottlePrice) {
    return overrideBottlePrice / overrideBottleOz;
  }

  const catalogIngredient = ingredients.find((item) => item.id === id);
  if (catalogIngredient) {
    return getCatalogUnitCost(catalogIngredient);
  }

  return 0;
}

function estimateIngredientCost(name, ounces) {
  const unitCost = getRecipeBuilderUnitCost(name);
  if (!unitCost || !ounces) return 0;
  return unitCost * ounces;
}

function deactivateRecipe(id) {
  const recipe = recipes.find((entry) => entry.id === id);
  if (!confirmDashboardAction(
    `Move ${recipe?.title || "this recipe"} to Old Recipes?`,
    ["It will no longer appear in the active recipe list."],
    "You can reactivate it later.",
  )) return;

  if (!inactiveRecipeIds.includes(id)) {
    inactiveRecipeIds.push(id);
  }
  saveInactiveRecipeIds();
  render();
}

function reactivateRecipe(id) {
  inactiveRecipeIds = inactiveRecipeIds.filter((recipeId) => recipeId !== id);
  saveInactiveRecipeIds();
  render();
}

function deleteCustomRecipe(id) {
  const recipe = recipes.find((entry) => entry.id === id);
  if (!confirmDashboardAction(
    `Permanently delete ${recipe?.title || "this custom recipe"}?`,
    ["Its saved recipe, inactive status, and charge override will be removed."],
    "This cannot be undone from the dashboard.",
  )) return;

  customRecipes = customRecipes.filter((recipe) => recipe.id !== id);
  recipes = recipes.filter((recipe) => recipe.id !== id);
  inactiveRecipeIds = inactiveRecipeIds.filter((recipeId) => recipeId !== id);
  delete chargeOverrides[id];
  saveCustomRecipes();
  saveInactiveRecipeIds();
  saveChargeOverrides();
  render();
}

function startEditingRecipe(id) {
  const recipe = recipes.find((item) => item.id === id);
  if (!recipe) return;

  switchAddProductType("cocktail");
  editingRecipeId = id;
  recipeFormTitle.textContent = `Edit ${recipe.title}`;
  recipeSubmitButton.textContent = "Save changes";
  cancelEditButton.hidden = false;
  recipeForm.reset();
  newIngredientRows.innerHTML = "";
  document.querySelector("#new-recipe-title").value = recipe.title;
  document.querySelector("#new-recipe-category").value = recipe.category || "Other";
  document.querySelector("#new-recipe-charge").value = recipe.defaultChargePerOz || "";
  if (newRecipeDescriptionInput) newRecipeDescriptionInput.value = recipe.description || buildRecipeDescription(recipe.title, recipe.category || "Other");
  if (recipe.imageUrl) {
    setRecipeImage(recipe.imageUrl);
  } else {
    recipeImageShuffleIndex += 1;
    setRecipeImage(buildDefaultImageUrl(recipe.title, "cocktail", recipeImageShuffleIndex));
  }

  if (recipe.ingredients.length) {
    recipe.ingredients.forEach((ingredient) => addIngredientRow(ingredient));
  } else {
    addIngredientRow();
  }

  switchTab("add");
}

function resetRecipeForm() {
  editingRecipeId = null;
  recipeFormTitle.textContent = "Add cocktail product";
  recipeSubmitButton.textContent = "Save recipe draft";
  cancelEditButton.hidden = true;
  recipeForm.reset();
  newIngredientRows.innerHTML = "";
  addIngredientRow();
  addIngredientRow();
  addIngredientRow();
  recipeLookupItems = [];
  recipeLookupImageIndex = 0;
  clearTimeout(recipeLookupTimer);
  recipeImageShuffleIndex += 1;
  syncRecipeCreativeDefaults();
  syncRecipeBuilderSummary();
}

function hydrateCategoryFilter(sourceRecipes) {
  const categories = [...new Set(sourceRecipes.map((recipe) => normalizeRecipeCategory(recipe.category)))].sort();
  categories.forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categoryFilter.append(option);
  });
}

function applyMenuOrder(sourceRecipes) {
  return applyRecipeOrder(sourceRecipes, MENU_ORDER);
}

function applyRecipeOrder(sourceRecipes, order) {
  const byTitle = new Map(sourceRecipes.map((recipe) => [normalizeTitle(recipe.title), recipe]));

  return order.map(([displayTitle, sourceTitle]) => {
    const source = byTitle.get(normalizeTitle(sourceTitle));
    if (!source) return null;

    return {
      ...source,
      id: slugify(displayTitle),
      title: displayTitle,
      sourceTitle: source.title,
      ingredients: source.ingredients.map((ingredient) => {
        const mappedName = getIngredientName(ingredient.raw, displayTitle);
        return {
          ...ingredient,
          id: slugify(mappedName),
          name: mappedName,
        };
      }),
      metrics: source.metrics.map((metric) => ({ ...metric })),
    };
  }).filter(Boolean);
}

function applyRecipeEdits(recipe) {
  const presentation = STATIC_RECIPE_PRESENTATION[recipe.id] || {};
  const { canonicalTitle = "", ...presentationFields } = presentation;
  const presentedRecipe = {
    ...recipe,
    ...presentationFields,
    category: normalizeRecipeCategory(presentationFields.category || recipe.category),
    title: clean(canonicalTitle) || recipe.title,
    description: clean(recipe.description) || clean(presentationFields.description),
    imageUrl: clean(recipe.imageUrl) || clean(presentationFields.imageUrl),
  };
  const edits = editedRecipes[recipe.id];
  if (!edits) return presentedRecipe;
  const repairedGallons = repairLegacyGallonRecipeIngredients(
    edits.ingredients || [],
    presentedRecipe.ingredients || [],
  );
  const repairedFormula = repairKnownRecipeFormulaEdits(
    presentedRecipe.id,
    repairedGallons.ingredients,
    presentedRecipe.ingredients || [],
  );
  if (repairedGallons.repaired || repairedFormula.repaired) {
    edits.ingredients = repairedFormula.ingredients;
    editedRecipes[recipe.id] = edits;
    saveEditedRecipes();
  }

  return {
    ...presentedRecipe,
    ...edits,
    category: normalizeRecipeCategory(edits.category || presentedRecipe.category),
    title: clean(canonicalTitle) || clean(edits.title) || presentedRecipe.title,
    description: clean(edits.description) || presentedRecipe.description,
    imageUrl: clean(edits.imageUrl) || presentedRecipe.imageUrl,
    ingredients: (edits.ingredients || []).map((ingredient) => ({
      ...ingredient,
      id: slugify(ingredient.name),
      raw: ingredient.raw || buildRecipeIngredientRaw(
        ingredient.name,
        ingredient.packageCount,
        getRecipeBuilderPackageConfig(ingredient.name, ingredient),
      ),
      name: ingredient.name,
      cost: toNumber(ingredient.cost),
      manualCost: Boolean(ingredient.manualCost),
      oz: toNumber(ingredient.oz),
      manualAbvPercent: ingredient.manualAbvPercent === "" || ingredient.manualAbvPercent == null ? "" : toNumber(ingredient.manualAbvPercent),
      packageCount: clean(ingredient.packageCount),
      packageUnit: clean(ingredient.packageUnit),
      packageSizeOz: toNumber(ingredient.packageSizeOz),
    })),
  };
}

async function fetchCsv(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw new Error(`Unable to load ${path}`);
  return response.text();
}

async function fetchOptionalCsv(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (response.status === 404) return "";
  if (!response.ok) throw new Error(`Unable to load ${path}`);
  return response.text();
}

function parseRecipes(rows) {
  const header = rows[0] || [];
  const batchRow = rows[1] || [];
  const groups = [];

  for (let index = 0; index < header.length; index += 1) {
    const title = clean(header[index]);
    const costHeader = clean(header[index + 1]).toLowerCase();
    const ozHeader = clean(header[index + 2]).toLowerCase();
    if (title && costHeader === "$" && ozHeader === "oz") {
      groups.push({ title, start: index });
    }
  }

  return groups.map((group) => {
    const ingredientsForRecipe = [];
    const metrics = [];

    rows.slice(2).forEach((row) => {
      const label = clean(row[group.start]);
      const costCell = clean(row[group.start + 1]);
      const ozCell = clean(row[group.start + 2]);
      if (!label) return;

      if (isMetricLabel(label)) {
        metrics.push({ label, value: costCell || ozCell });
        return;
      }

      if (isPreparedIngredientRecipeNote({ raw: label, cost: costCell, ounces: ozCell })) return;

      ingredientsForRecipe.push({
        id: slugify(getIngredientName(label, group.title)),
        raw: label,
        name: getIngredientName(label, group.title),
        cost: toNumber(costCell),
        oz: toNumber(ozCell),
      });
    });

    return {
      id: slugify(group.title),
      title: group.title,
      batch: clean(batchRow[group.start]),
      category: inferCategory(group.title),
      defaultChargePerOz: getMetricNumber(metrics, "Price we're charging"),
      ingredients: ingredientsForRecipe,
      metrics,
    };
  });
}

function buildIngredientCatalog(sourceRecipes) {
  const byId = new Map();

  sourceRecipes.forEach((recipe) => {
    recipe.ingredients.forEach((ingredient) => {
      const resolvedId = getResolvedIngredientId(ingredient);
      const resolvedName = normalizeIngredientAlias(ingredient.name);
      if (!byId.has(resolvedId)) {
        byId.set(resolvedId, {
          id: resolvedId,
          name: resolvedName,
          vendorProduct: getVendorMapping(resolvedId),
          totalCost: 0,
          totalOz: 0,
          recipes: [],
        });
      }

      const record = byId.get(resolvedId);
      record.totalCost += ingredient.cost || 0;
      record.totalOz += ingredient.oz || 0;
      if (!record.recipes.includes(recipe.title)) {
        record.recipes.push(recipe.title);
      }
    });
  });

  STRAIGHT_LIQUOR_TAP_INGREDIENTS.forEach((name) => {
    const id = slugify(name);
    if (byId.has(id)) return;
    byId.set(id, {
      id,
      name,
      vendorProduct: getVendorMapping(id),
      totalCost: 0,
      totalOz: 0,
      recipes: ["Straight liquor tap"],
    });
  });

  customLiquorTaps.forEach((item) => {
    const name = normalizeIngredientAlias(clean(item.name));
    const id = slugify(name);
    if (!name || byId.has(id)) return;
    byId.set(id, {
      id,
      name,
      vendorProduct: getVendorMapping(id),
      totalCost: 0,
      totalOz: 0,
      recipes: ["Straight liquor tap"],
    });
  });

  Object.entries(priceOverrides).forEach(([id, override]) => {
    if (!override.vendorMapping || byId.has(id)) return;
    byId.set(id, { id, name: override.vendorMapping.displayName || override.vendorMapping.productName, vendorProduct: override.vendorMapping, totalCost: 0, totalOz: 0, recipes: [] });
  });
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function getRecipeTotals(recipe) {
  const cost = sum(recipe.ingredients.map((ingredient) => getIngredientCost(ingredient).cost));
  const oz = sum(recipe.ingredients.map((ingredient) => ingredient.oz));
  const alcoholOz = sum(recipe.ingredients.map((ingredient) => ingredient.oz * getIngredientAbvFraction(ingredient)));
  return {
    cost,
    oz,
    costPerOz: oz ? cost / oz : 0,
    alcoholOz,
    abvPercent: oz ? (alcoholOz / oz) * 100 : 0,
  };
}

function getRecipePricing(recipe) {
  const totals = getRecipeTotals(recipe);
  const chargePerOz = toNumber(chargeOverrides[recipe.id]) || getLiveTapPrice(recipe)?.chargePerOz || recipe.defaultChargePerOz || 0;
  return calculateRecipePricing(recipe, chargePerOz, totals);
}

function calculateRecipePricing(recipe, chargePerOz, existingTotals = null) {
  const totals = existingTotals || getRecipeTotals(recipe);
  const pourOz = getPourOzForAlcoholTarget(recipe, totals.oz);
  const profitPerOz = chargePerOz - totals.costPerOz;
  const revenue = chargePerOz * totals.oz;
  const profit = revenue - totals.cost;

  return {
    ...totals,
    chargePerOz,
    chargePerPour: chargePerOz * pourOz,
    revenue,
    profit,
    profitPerOz,
    margin: chargePerOz ? (profitPerOz / chargePerOz) * 100 : 0,
    pourOz,
  };
}

function getLiveTapPricingRows(searchTerm = "") {
  const normalizedSearch = String(searchTerm || "").trim().toLowerCase();

  if (!liveTapPriceItems.length) return [];

  return liveTapPriceItems
    .map((livePrice) => ({
      livePrice,
      recipe: getRecipeForLiveTapPrice(livePrice),
      kegItem: getKegPricingItemForLiveTapPrice(livePrice),
    }))
    .map((tapRow) => {
      if (!tapRow.recipe && !tapRow.kegItem) {
        tapRow.livePrice.ingredient = getIngredientForLiveTapPrice(tapRow.livePrice);
      }
      return tapRow;
    })
    .filter(({ livePrice, recipe, kegItem }) => {
      const haystack = `${livePrice.name} ${livePrice.tapPosition} ${recipe?.title || ""} ${kegItem?.name || ""} ${kegItem?.tapSummary || ""} ${livePrice.ingredient?.name || ""}`.toLowerCase();
      return haystack.includes(normalizedSearch);
    })
    .sort((a, b) => toNumber(a.livePrice?.tapPosition) - toNumber(b.livePrice?.tapPosition));
}

function buildLiveTapPriceMap(items) {
  const map = new Map();
  items.forEach((item) => {
    if (!item?.name || !item.chargePerOz) return;
    getTapPriceAliases(item.name).forEach((key) => {
      if (!map.has(key)) {
        map.set(key, item);
      }
    });
  });
  return map;
}

function getLiveTapPrice(recipe) {
  for (const key of getTapPriceAliases(recipe.title)) {
    const match = liveTapPrices.get(key);
    if (match) return match;
  }
  return null;
}

function getRecipeForLiveTapPrice(livePrice) {
  if (!livePrice?.name) return null;
  const aliases = getTapPriceAliases(livePrice.name);
  return getActiveRecipes().find((recipe) => {
    const recipeAliases = getTapPriceAliases(recipe.title);
    return aliases.some((alias) => recipeAliases.includes(alias));
  }) || null;
}

function getIngredientForLiveTapPrice(livePrice) {
  if (!livePrice?.name || normalizeTitle(livePrice.type) !== "shots") return null;
  const candidates = getTapPriceAliases(livePrice.name)
    .map((alias) => normalizeIngredientAlias(alias))
    .filter(Boolean);

  const catalogIngredient = ingredients.find((ingredient) => {
    const ingredientAliases = [
      normalizeTapPriceKey(ingredient.name),
      normalizeTapPriceKey(normalizeIngredientAlias(ingredient.name)),
    ].filter(Boolean);

    return candidates.some((candidate) => {
      const candidateKey = normalizeTapPriceKey(candidate);
      return ingredientAliases.includes(candidateKey);
    });
  });

  return catalogIngredient || buildCurrentWallIngredient(candidates[0], livePrice);
}

function buildCurrentWallIngredient(name, livePrice = null) {
  const normalizedName = normalizeIngredientAlias(clean(name || livePrice?.name));
  const id = slugify(normalizedName);
  if (!id) return null;
  return {
    id,
    name: normalizedName,
    vendorProduct: getVendorMapping(id),
    totalCost: 0,
    totalOz: 0,
    recipes: [`Current wall${toNumber(livePrice?.tapPosition) ? ` tap ${toNumber(livePrice.tapPosition)}` : ""}`],
    isCurrentWallProduct: true,
  };
}

function getLiveBeerTapPricingRows(searchTerm = "") {
  const normalizedSearch = String(searchTerm || "").trim().toLowerCase();
  const liveRows = liveTapPriceItems
    .map((livePrice) => {
      const kegItem = getKegPricingItemForLiveTapPrice(livePrice);
      return kegItem ? { livePrice, kegItem } : null;
    })
    .filter(Boolean);

  const rows = liveRows.length
    ? liveRows
    : kegPricingItems.map((kegItem) => ({ livePrice: null, kegItem }));

  return rows
    .filter(({ livePrice, kegItem }) => {
      const haystack = `${livePrice?.name || ""} ${kegItem.name} ${kegItem.tapSummary} ${kegItem.vendor}`.toLowerCase();
      return haystack.includes(normalizedSearch);
    })
    .sort((a, b) => {
      const tapA = getLiveTapWallNumber(a.livePrice?.name) || a.kegItem.tapNumber || 0;
      const tapB = getLiveTapWallNumber(b.livePrice?.name) || b.kegItem.tapNumber || 0;
      if (tapA !== tapB) return tapA - tapB;
      return (a.livePrice?.name || a.kegItem.name).localeCompare(b.livePrice?.name || b.kegItem.name);
    });
}

function getKegPricingItemForLiveTapPrice(livePrice) {
  if (!livePrice?.name) return null;
  const exactMatch = findKegPricingItem(livePrice.name);
  if (exactMatch) return exactMatch;
  const aliases = getTapPriceAliases(livePrice.name);
  return kegPricingItems.find((item) => {
    const itemAliases = getTapPriceAliases(item.name);
    return aliases.some((alias) => itemAliases.includes(alias));
  }) || null;
}

function getLiveTapWallNumber(name) {
  return toNumber(String(name || "").match(/\s*([123])\s*$/)?.[1]);
}

function getTapPriceAliases(value) {
  return getProductPriceAliases(value);
}

function normalizeTapPriceKey(value) {
  return normalizeProductPriceKey(value);
}

function getPourOzForAlcoholTarget(recipe, totalOz) {
  const primaryAlcoholOz = recipe.ingredients.find((ingredient) => ingredient.oz > 0)?.oz || 0;
  if (!primaryAlcoholOz || !totalOz) return 0;
  return 1.5 / (primaryAlcoholOz / totalOz);
}

function getCalculatedMetrics(recipe, totals, pricing) {
  return [
    { label: "Total price", value: money(totals.cost) },
    { label: "Total oz", value: formatNumber(totals.oz) },
    { label: "Pure alcohol oz", value: formatNumber(totals.alcoholOz) },
    { label: "Batch ABV", value: `${formatNumber(totals.abvPercent)}%` },
    { label: "Total price per oz", value: money(totals.costPerOz) },
    { label: "Price we're charging", value: money(pricing.chargePerOz) },
    { label: "Profit per oz", value: money(pricing.profitPerOz) },
    { label: "Profit margin", value: `${formatNumber(pricing.margin)}%` },
    { label: "Oz pour for 1.5 oz alcohol", value: pricing.pourOz ? formatNumber(pricing.pourOz) : "-" },
    { label: "Charge per pour", value: pricing.pourOz ? money(pricing.chargePerPour) : "-" },
  ];
}

function getIngredientCost(ingredient) {
  if (ingredient?.manualCost) {
    return {
      cost: toNumber(ingredient.cost),
      source: "manual",
    };
  }

  const resolvedId = getResolvedIngredientId(ingredient);
  const override = priceOverrides[resolvedId];
  const bottleOz = toNumber(override?.bottleOz);
  const bottlePrice = toNumber(override?.bottlePrice);
  const preparedCost = getPreparedIngredientCost(resolvedId, ingredient.oz, bottlePrice);

  if (preparedCost) {
    return {
      cost: preparedCost,
      source: "override",
    };
  }

  if (bottleOz && bottlePrice && ingredient.oz) {
    return {
      cost: ingredient.oz * (bottlePrice / bottleOz),
      source: "override",
    };
  }

  const catalogIngredient = ingredients.find((item) => item.id === resolvedId);
  const catalogUnitCost = catalogIngredient ? getCatalogUnitCost(catalogIngredient) : 0;
  if (catalogUnitCost && ingredient.oz) {
    return {
      cost: ingredient.oz * catalogUnitCost,
      source: "catalog",
    };
  }

  return {
    cost: ingredient.cost || 0,
    source: "sheet",
  };
}

function getIngredientAbvFraction(ingredient) {
  const percent = getIngredientAbvPercent(ingredient);
  return percent ? percent / 100 : 0;
}

function getIngredientAbvPercent(ingredient) {
  if (ingredient?.manualAbvPercent !== "" && ingredient?.manualAbvPercent != null) {
    return Math.max(0, toNumber(ingredient.manualAbvPercent));
  }

  const resolvedId = getResolvedIngredientId(ingredient);
  if (!resolvedId) return 0;
  if (Object.hasOwn(INGREDIENT_ABV_PERCENT, resolvedId)) {
    return INGREDIENT_ABV_PERCENT[resolvedId];
  }

  const mappedProduct = getVendorMapping(resolvedId);
  const parsedProofAbv = getAbvPercentFromProductName(mappedProduct?.productName);
  if (parsedProofAbv) return parsedProofAbv;

  return inferFallbackAbvPercent(ingredient.name);
}

function getResolvedIngredientId(ingredient) {
  const resolvedName = normalizeIngredientAlias(clean(ingredient?.name));
  if (!resolvedName) return clean(ingredient?.id);
  return slugify(resolvedName);
}

function getAbvPercentFromProductName(productName) {
  const cleaned = clean(productName);
  if (!cleaned) return 0;

  const proofMatch = cleaned.match(/\b(\d{2,3})(?:\s*proof|\s+(?=1(?:\.\d+)?l\b|750ml\b|375ml\b|16oz\b))/i);
  if (!proofMatch) return 0;

  const proof = Number.parseFloat(proofMatch[1]);
  if (!Number.isFinite(proof)) return 0;
  return proof / 2;
}

function inferFallbackAbvPercent(name) {
  const normalized = clean(name).toLowerCase();
  if (!normalized) return 0;
  if (normalized.includes("vodka") || normalized.includes("tequila")) return 40;
  if (normalized.includes("bourbon")) return 45;
  if (normalized.includes("whiskey") || normalized.includes("whisky")) return 40;
  if (normalized.includes("rum")) return 35;
  if (normalized.includes("gin")) return 40;
  if (normalized.includes("triple sec") || normalized.includes("schnapps") || normalized.includes("creme de cacao")) return 15;
  if (normalized.includes("kahlua")) return 20;
  if (normalized.includes("bitters")) return 44.7;
  return 0;
}

function getCatalogUnitCost(ingredient) {
  const override = priceOverrides[ingredient.id];
  const bottleOz = toNumber(override?.bottleOz);
  const bottlePrice = toNumber(override?.bottlePrice);
  const preparedUnitCost = getPreparedIngredientFinishedUnitCost(ingredient.id, bottlePrice);
  if (preparedUnitCost) return preparedUnitCost;
  if (bottleOz && bottlePrice) return bottlePrice / bottleOz;
  const catalogUnitCost = ingredient.totalOz ? ingredient.totalCost / ingredient.totalOz : 0;
  if (catalogUnitCost) return catalogUnitCost;
  const vendorProduct = ingredient?.vendorProduct || getVendorMapping(ingredient?.id);
  const mappedBottleOz = toNumber(vendorProduct?.bottleOz);
  const mappedBottlePrice = toNumber(vendorProduct?.unitPrice);
  if (mappedBottleOz && mappedBottlePrice) return mappedBottlePrice / mappedBottleOz;
  return 0;
}

function getCatalogCost(ingredient) {
  return getCatalogUnitCost(ingredient) * ingredient.totalOz;
}

function getCurrentKegPricingTapItems() {
  return buildVerifiedCurrentBeerTapItems({
    wallItems: kegWallItems,
    weeklyUsageItems,
    liveLevelItems: [...kegLiveLevels.values()],
    tapPriceItems: liveTapPriceItems,
    isBeerTapPosition,
  });
}

function buildKegPricingCatalog(sourceKegWallItems, currentTapItems = []) {
  // A published product retains its entered cost even if its separate pricing
  // override is missing. Recover only exact, unambiguous product matches.
  const savedBeerCosts = [
    ...customBeerKegs,
    ...comingSoonItems.filter((item) => item.kind === "beer"),
    ...pmbPublishQueue
      .filter((item) => item.kind === "beer" && item.status === "published")
      .map((item) => ({ ...item.payload, updatedAt: item.publishedAt })),
  ];
  const costsByProduct = new Map();
  savedBeerCosts.forEach((item) => {
    if (!clean(item.name) || !(toNumber(item.kegCost) > 0) || !(toNumber(item.kegOz) > 0)) return;
    const id = getKegPricingKey(item.name);
    if (Object.prototype.hasOwnProperty.call(kegPriceOverrides[id] || {}, "kegPrice")) return;
    const candidates = costsByProduct.get(id) || [];
    candidates.push({
      kegPrice: String(toNumber(item.kegCost)),
      kegOz: String(toNumber(item.kegOz)),
      updatedAt: item.updatedAt || item.createdAt || "",
    });
    costsByProduct.set(id, candidates);
  });
  costsByProduct.forEach((candidates, id) => {
    const first = candidates[0];
    if (candidates.every((item) => item.kegPrice === first.kegPrice && item.kegOz === first.kegOz)) {
      kegPriceOverrides[id] = { ...kegPriceOverrides[id], ...first };
    }
  });
  const byId = new Map();
  const currentBeerByTap = new Map(
    currentTapItems
      .filter((item) => isBeerTapPosition(item) && toNumber(item.tapPosition))
      .map((item) => [toNumber(item.tapPosition), item]),
  );

  currentBeerByTap.forEach((item, tapNumber) => {
    const name = clean(item.name || item.matchedBrand);
    if (!name) return;
    const id = getKegPricingKey(name);
    const tapLabel = `${clean(item.wall) || "Current wall"} ${tapNumber}`;
    const existing = byId.get(id);
    if (existing) {
      if (!existing.sourceNames.includes(name)) existing.sourceNames.push(name);
      if (!existing.sourceTaps.includes(tapLabel)) existing.sourceTaps.push(tapLabel);
      return;
    }

    const catalogItem = {
      id,
      name: getKegDisplayName(name),
      tapNumber,
      wall: clean(item.wall),
      type: clean(item.type) || "Beer",
      brand: name,
    };
    const vendor = getKegVendorLabel(catalogItem);
    const kegOz = getDefaultKegSizeOz(catalogItem);
    byId.set(id, {
      ...catalogItem,
      kegOz,
      vendor,
      vendorProduct: getKegVendorProduct(catalogItem.name, vendor, kegOz),
      sourceNames: [name],
      sourceTaps: [tapLabel],
      sourceTypes: [catalogItem.type],
      isCurrentWallProduct: true,
    });
  });

  [
    ...buildActiveComingSoonBeerItems({ comingSoonItems }),
    ...buildAssignedOnDeckBeerItems({
      wallItems: sourceKegWallItems,
      isBeerTapPosition,
      resolveOnDeck: getKegOnDeckItem,
    }),
  ].forEach((item) => {
    const id = getKegPricingKey(item.name);
    const existing = byId.get(id);
    if (existing) {
      if (!existing.sourceTaps.includes(item.sourceTapLabel)) existing.sourceTaps.push(item.sourceTapLabel);
      return;
    }

    const customItem = customBeerKegs.find((entry) => getKegPricingKey(entry.name) === id) || {};
    const catalogItem = {
      ...customItem,
      ...item,
      id,
      brand: item.name,
    };
    const vendor = getKegVendorLabel(catalogItem);
    const kegOz = toNumber(item.kegOz) || toNumber(customItem.kegOz) || getDefaultKegSizeOz(catalogItem);
    byId.set(id, {
      ...catalogItem,
      kegOz,
      vendor,
      vendorProduct: getKegVendorProduct(item.name, vendor, kegOz),
      sourceNames: [item.name],
      sourceTaps: [item.sourceTapLabel],
      sourceTypes: ["Beer"],
    });
  });

  return [...byId.values()]
    .map((item) => ({
      ...item,
      tapSummary: item.sourceTaps.sort(sortTapLabels).join(", "),
      typeSummary: [...new Set(item.sourceTypes)].join(", "),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function isBeerPricingTap(item) {
  return isBeerTapPosition(item);
}

function sortTapLabels(a, b) {
  return toNumber(a.match(/\d+/)?.[0]) - toNumber(b.match(/\d+/)?.[0]);
}

function getDefaultKegSizeOz(item) {
  const liveRow = getKegLiveRow(item);
  const replacement = tapReplacementOverrides[getKegItemKey(item)];
  const overrideKegOz = getKegSizeOverrideOz(liveRow)
    || getKegSizeOverrideOz(replacement?.newBrand)
    || getKegSizeOverrideOz(item);
  if (overrideKegOz) return overrideKegOz;

  const rawKegSize = toNumber(liveRow?.rawKegSize);
  if (rawKegSize > 500) return rawKegSize;
  return STANDARD_BEER_KEG_OZ;
}

function getKegVendorLabel(item) {
  const key = getKegPricingKey(item?.brand || item?.name || "");
  return kegPriceOverrides[key]?.vendorMapping?.vendor || KEG_VENDOR_MAPPINGS[key] || "Needs mapping";
}

function getKegVendorProduct(name, vendor, kegOz) {
  // Bonbright prices are entered manually, not refreshed from Provi.
  if (clean(vendor).toLowerCase() === "bonbright") return null;
  const saved = kegPriceOverrides[getKegPricingKey(name)]?.vendorMapping;
  if (saved) return { ...saved, bottleOz: kegOz };
  if (!KEG_PROVI_DISTRIBUTOR_HINTS[vendor]) return null;
  const key = getKegPricingKey(name);
  const aliases = BONBRIGHT_KEG_ALIASES[key] || [];
  const mappedProduct = KEG_PROVI_PRODUCT_MAPPINGS[key] || {};
  return {
    vendor,
    syncVendor: "Provi",
    productName: mappedProduct.productName || aliases[0] || name,
    bottleOz: kegOz,
    preferredSku: mappedProduct.preferredSku || "",
    distributorHints: KEG_PROVI_DISTRIBUTOR_HINTS[vendor],
    searchAliases: [...new Set([
      name.replace(/\s+[123]$/, "").trim(),
      ...(mappedProduct.searchAliases || []),
      ...aliases,
    ].filter(Boolean))],
  };
}

function getKegPricingKey(value) {
  const normalizedName = getKegDisplayName(value)
    .replace(/\b1\/2\s*bbl\b/gi, "")
    .replace(/\b1\/2\b/gi, "")
    .trim();
  const key = slugify(normalizedName);
  return KEG_PRICING_KEY_ALIASES[key] || getKnownBeerKegKey(key) || key;
}

function getKegDisplayName(value) {
  return clean(value).replace(/\s+[123]$/, "").trim();
}

function getKegCatalogUnitCost(item) {
  const override = kegPriceOverrides[item.id];
  if (isStaleSmallBeerKegOverride(item, override)) return 0;
  const kegOz = getKegPricingOz(item);
  const kegPrice = toNumber(override?.kegPrice);
  if (kegOz && kegPrice) return kegPrice / kegOz;
  return 0;
}

function getKegPrice(item) {
  const override = kegPriceOverrides[item.id];
  if (isStaleSmallBeerKegOverride(item, override)) return 0;
  const explicitPrice = toNumber(override?.kegPrice);
  if (explicitPrice > 0) return explicitPrice;
  const unitCost = getKegCatalogUnitCost(item);
  const kegOz = getKegPricingOz(item);
  return unitCost && kegOz ? unitCost * kegOz : 0;
}

function getKegPricingOz(item) {
  if (item?.priceType === "keg" || isBeerPricingTap(item)) return getExpectedBeerKegOz(item);
  return toNumber(kegPriceOverrides[item.id]?.kegOz) || toNumber(item.kegOz) || STANDARD_BEER_KEG_OZ;
}

function getKegOverrideDisplayOz(item, override = {}) {
  if (isBeerPricingTap(item)) return String(getExpectedBeerKegOz(item));
  return override.kegOz ?? "";
}

function isStaleSmallBeerKegOverride(item, override = {}) {
  if (!item || !isBeerPricingTap(item)) return false;
  const overrideKegOz = toNumber(override?.kegOz);
  return overrideKegOz > 0 && !isRoughlyEqual(overrideKegOz, getExpectedBeerKegOz(item));
}

function getExpectedBeerKegOz(item) {
  return getKegSizeOverrideOz(item) || STANDARD_BEER_KEG_OZ;
}

function getKegSizeOverrideOz(item) {
  return getKnownBeerKegSizeOz(item);
}

function normalizeKnownKegSizeOverrides(source = {}) {
  const normalized = { ...source };
  for (const [id, override] of Object.entries(source)) {
    const key = getKnownBeerKegKey(id);
    if (!key || !isPlainDashboardRecord(override)) continue;
    // Legacy records supply missing fields; explicit canonical values take precedence.
    normalized[key] = { ...override, ...normalized[key], kegOz: String(getKnownBeerKegSizeOz(key)) };
    if (key !== id) delete normalized[id];
  }
  return normalized;
}

function getIngredientPriceEditorValues(ingredient) {
  const override = priceOverrides[ingredient.id] || {};
  // Package references from cocktail-recipes.csv: two 32 oz concentrate
  // bottles cost $25.835; two 25 oz vanilla bottles cost $26.24.
  const reference = {
    "cold-brew-concentrate": { bottleOz: 32, bottlePrice: 25.835 / 2 },
    "vanilla-syrup": { bottleOz: 25, bottlePrice: 26.24 / 2 },
  }[ingredient.id];
  if (!reference || (toNumber(override.bottleOz) > 0 && toNumber(override.bottlePrice) > 0)) return override;
  const bottleOz = toNumber(override.bottleOz) > 0 ? toNumber(override.bottleOz) : reference.bottleOz;
  return {
    ...override,
    bottleOz: String(bottleOz),
    bottlePrice: toNumber(override.bottlePrice) > 0 ? override.bottlePrice : String(reference.bottlePrice * bottleOz / reference.bottleOz),
    recipeReference: true,
  };
}

function getIngredientBottleCost(ingredient) {
  const override = priceOverrides[ingredient.id];
  const overrideBottlePrice = toNumber(override?.bottlePrice);
  if (overrideBottlePrice > 0) return overrideBottlePrice;

  const bottleOz = toNumber(override?.bottleOz) || toNumber(ingredient.vendorProduct?.bottleOz);
  const unitCost = getCatalogUnitCost(ingredient);
  if (bottleOz > 0 && unitCost > 0) return bottleOz * unitCost;
  return 0;
}

function countVendorMappings(sourceIngredients = ingredients) {
  return sourceIngredients.filter((ingredient) => ingredient.vendorProduct).length;
}

function groupKegPricingItemsForDisplay(sourceItems) {
  const grouped = new Map();

  sourceItems.forEach((item) => {
    const vendorName = item.vendor || "Needs mapping";
    if (!grouped.has(vendorName)) {
      grouped.set(vendorName, []);
    }
    grouped.get(vendorName).push(item);
  });

  return ["Heidelberg", "Bonbright", "Needs mapping"]
    .map((groupName) => [
      groupName,
      (grouped.get(groupName) || []).slice().sort((a, b) => a.name.localeCompare(b.name)),
    ])
    .filter(([, items]) => items.length);
}

function groupIngredientsForDisplay(sourceIngredients) {
  const grouped = new Map();

  sourceIngredients.forEach((ingredient) => {
    const groupName = getIngredientGroup(ingredient.name);
    if (groupName === "Other") return;
    if (!grouped.has(groupName)) {
      grouped.set(groupName, []);
    }
    grouped.get(groupName).push(ingredient);
  });

  return ["Liquor", "Proof", "Buckeye Beverage", "Food Vendors", "Made In House", "Other"]
    .map((groupName) => [
      groupName,
      (grouped.get(groupName) || []).sort((a, b) => getIngredientSortKey(a).localeCompare(getIngredientSortKey(b))),
    ])
    .filter(([, items]) => items.length);
}

function isHiddenPricingIngredient(ingredient) {
  const normalized = clean(ingredient?.name).toLowerCase();
  return isPricingPlaceholder(normalized) || getIngredientGroup(ingredient?.name) === "Other";
}

function getActiveRecipes() {
  return recipes.filter((recipe) => !inactiveRecipeIds.includes(recipe.id));
}

function getInactiveRecipes() {
  return recipes.filter((recipe) => inactiveRecipeIds.includes(recipe.id));
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function parseInventory(rows) {
  const items = [];
  let currentSection = "Liquor";

  rows.forEach((row) => {
    const first = clean(row[0]);
    const last = clean(row[row.length - 1]);

    if (!first) return;
    if (/^total /i.test(first)) return;

    if (isInventorySectionRow(first, last)) {
      currentSection = first;
      return;
    }

    if (isInventoryHeaderRow(first)) return;
    if (currentSection === "Bubbly in patio cooler") return;

    const normalizedName = normalizeInventoryName(first);
    const casePackaged = currentSection === "Juices and Mixers";
    const packSize = casePackaged ? normalizePackSize(row[4]) : 1;
    const caseCost = toNumber(row[3]);
    const unitCost = getInventoryUnitCost(caseCost, packSize);
    const note = clean(row[10]);
    const group = getInventoryGroup(normalizedName, currentSection);
    const baseId = getInventoryItemId(normalizedName);
    const id = baseId;
    const sourceOnHandUnits = getInventoryOnHandUnits({
      caseEquivalent: row[1],
      individualUnits: row[2],
      packSize,
      casePackaged,
    });
    const onHandDisplay = Object.prototype.hasOwnProperty.call(inventoryOnHandOverrides, id)
      ? inventoryOnHandOverrides[id]
      : inventorySharedInitialized ? "" : String(sourceOnHandUnits);
    const parDisplay = inventoryParOverrides[id] ?? clean(row[7]);

    const item = {
      id,
      name: normalizedName,
      group,
      allowsDecimal: false,
      sourceSection: currentSection,
      onHandDisplay,
      casePackaged,
      packSize,
      legacyPackSize: getLegacyInventoryPackSize(normalizedName, packSize, casePackaged),
      caseCost,
      baseUnitCost: unitCost,
      unitCost,
      parDisplay,
      note,
      orderHoldReason: getInventoryOrderHoldReason(normalizedName, group, note),
      excludeFromInventoryValue: normalizedName === "Blue Rasp Powder",
    };

    item.excludeFromOrderList = Boolean(
      normalizedName === "Blue Rasp Powder"
      || item.orderHoldReason || isFoodDepartmentOrderedInventoryItem(item.name),
    );

    recalculateInventoryItem(item);
    items.push(item);
  });

  ensureInventoryPlaceholder(items, {
    name: "Non Alcoholic Beer",
    group: "Other",
    unitCost: INVENTORY_PROVI_MAPPINGS["non-alcoholic-beer"].unitPrice,
    note: "Upside Dawn - counted in cans; ordered in 24-can cases",
    excludeFromInventoryValue: false,
  });

  ensureInventoryPlaceholder(items, {
    name: "Simple Syrup",
    group: "Other",
    note: "128 oz container",
  });

  ensureInventoryPlaceholder(items, {
    id: "vanilla",
    name: "Vanilla Syrup",
    group: "Other",
    note: "25 oz bottle",
  });

  return items;
}

function migrateInventoryOnHandOverrides(rows) {
  try {
    if (localStorage.getItem(INVENTORY_UNIT_MODEL_STORAGE_KEY) === INVENTORY_UNIT_MODEL_VERSION) return;
  } catch {
    // The legacy counts and their migration marker are stored on the same device.
    return;
  }

  let currentSection = "Liquor";
  let changed = false;

  rows.forEach((row) => {
    const first = clean(row[0]);
    const last = clean(row[row.length - 1]);
    if (!first) return;

    if (isInventorySectionRow(first, last)) {
      currentSection = first;
      return;
    }

    if (currentSection !== "Juices and Mixers" || isInventoryHeaderRow(first)) return;

    const normalizedName = normalizeInventoryName(first);
    const id = getInventoryItemId(normalizedName);
    if (!Object.prototype.hasOwnProperty.call(inventoryOnHandOverrides, id)) return;

    const packSize = normalizePackSize(row[4]);
    const legacyPackSize = getLegacyInventoryPackSize(normalizedName, packSize, true);
    inventoryOnHandOverrides[id] = String(
      convertLegacyCaseCountToUnits(inventoryOnHandOverrides[id], legacyPackSize),
    );
    changed = true;
  });

  if (changed) saveInventoryOnHandOverrides();
  localStorage.setItem(INVENTORY_UNIT_MODEL_STORAGE_KEY, INVENTORY_UNIT_MODEL_VERSION);
}

function getLegacyInventoryPackSize(name, packSize, casePackaged) {
  if (!casePackaged) return 1;
  if (name === "Cold Brew" || name === "Cold Brew Concentrate") return 1;
  return normalizePackSize(packSize);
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
    if (!tapNumber || !currentWall) return;

    const type = cells[1];
    const brand = cells[2];
    if (!type || !brand) return;

    items.push({
      id: slugify(`${currentWall}-${tapNumber}-${brand}`),
      tapNumber,
      type,
      brand,
      wall: currentWall,
    });
  });

  return items.sort((a, b) => a.tapNumber - b.tapNumber);
}


function parseWeeklyUsage(rows) {
  const headerRow = rows[0] || [];
  const historyColumns = headerRow
    .map((value, index) => ({ label: clean(value).replace(/\s+/g, " "), index }))
    .filter((entry) => entry.index >= 6 && isWeeklyHistoryHeader(entry.label));

  const parsedItems = rows
    .slice(2)
    .map((row) => {
      const tapNumber = toNumber(row[1]);
      const name = clean(row[2]);
      if (!tapNumber || !name || /^do not erase/i.test(name)) return null;

      const kegInfo = kegWallItems.find((item) => item.tapNumber === tapNumber);
      const rawOz = toNumber(row[3]);
      const currentEquivalentRaw = clean(row[4]);
      const currentEquivalent = toNumber(row[4]);
      const historicalFullKegOunces = toNumber(rawOz / currentEquivalent);
      const averageRaw = clean(row[5]);
      const average = toNumber(row[5]);
      const displayUnit = getWeeklyUsageDisplayUnitForTap({
        tapNumber,
        type: kegInfo?.type,
        name,
      }, {
        displayUnit: currentEquivalentRaw !== "" ? "kegs" : "oz",
      });
      const history = historyColumns
        .map((column) => {
          const rawValue = clean(row[column.index]);
          return {
            label: column.label,
            value: toNumber(row[column.index]),
            hasValue: /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(rawValue),
            source: "CSV",
            sourceFile: "weekly-usage-history.csv",
          };
        })
        .filter((entry) => entry.hasValue);

      return {
        id: slugify(`${tapNumber}-${name}`),
        tapNumber,
        name,
        wall: kegInfo?.wall || "",
        type: kegInfo?.type || "",
        rawOz,
        currentEquivalent,
        historicalFullKegOunces,
        average: averageRaw !== "" ? average : calculateAverage(history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
        history: [...(weeklyUsageHistoryOverrides[slugify(`${tapNumber}-${name}`)] || []), ...history],
        isLiquorShot: displayUnit === "oz",
        displayUnit,
        currentDisplayValue: currentEquivalentRaw !== "" ? currentEquivalent : rawOz,
      };
    })
    .map((item) => item ? ({
      ...item,
      average: calculateAverage(item.history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
    }) : null)
    .filter(Boolean);

  return mergeWeeklyUsageDuplicates(parsedItems).sort((a, b) => a.tapNumber - b.tapNumber);
}

function mergeWeeklyUsageDuplicates(items) {
  const byId = new Map();

  items.forEach((item) => {
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, {
        ...item,
        history: mergeWeeklyUsageHistory(item.history),
      });
      return;
    }

    existing.rawOz = pickWeeklyUsageValue(existing.rawOz, item.rawOz);
    existing.currentEquivalent = pickWeeklyUsageValue(existing.currentEquivalent, item.currentEquivalent);
    existing.currentDisplayValue = pickWeeklyUsageValue(existing.currentDisplayValue, item.currentDisplayValue);
    existing.historicalFullKegOunces = pickWeeklyUsageValue(
      existing.historicalFullKegOunces,
      item.historicalFullKegOunces,
    );
    existing.history = mergeWeeklyUsageHistory([...existing.history, ...item.history]);
    existing.average = calculateAverage(existing.history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value));
  });

  return [...byId.values()].map((item) => ({
    ...item,
    average: calculateAverage(item.history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value)),
  }));
}

function parseWeeklyUsageExtraHistory(rows) {
  const headerRow = rows[0] || [];
  const historyColumns = headerRow
    .map((value, index) => ({ label: clean(value).replace(/\s+/g, " "), index }))
    .filter((entry) => entry.index >= 4 && isWeeklyHistoryHeader(entry.label));

  return rows
    .slice(1)
    .map((row) => {
      const tapNumber = toNumber(row[1]);
      const name = clean(row[2]);
      if (!tapNumber || !name || /^do not erase/i.test(name)) return null;

      const history = historyColumns
        .map((column) => {
          const rawValue = clean(row[column.index]);
          if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(rawValue)) return null;
          return {
            label: column.label,
            value: toNumber(rawValue),
            hasValue: true,
            source: "CSV",
            sourceFile: "weekly-usage-history-extra.csv",
          };
        })
        .filter(Boolean);

      return {
        id: slugify(`${tapNumber}-${name}`),
        tapNumber,
        name,
        nameKey: normalizeWeeklyUsageName(name),
        history,
      };
    })
    .filter(Boolean);
}

function mergeWeeklyUsageExtraHistory(items, extraRows) {
  if (!extraRows.length) return items;

  const byId = new Map(items.map((item) => [item.id, item]));

  extraRows.forEach((extra) => {
    const item = byId.get(extra.id) || items.find(candidate => candidate.tapNumber === extra.tapNumber && normalizeWeeklyUsageName(candidate.name) === extra.nameKey);
    if (!item) {
      const displayUnit = getWeeklyUsageDisplayUnitForTap(extra);
      archiveWeeklyUsageItem({ ...extra, displayUnit, isLiquorShot: displayUnit === "oz",
        type: getWeeklyUsagePerformanceCategory(extra),
        wall: extra.tapNumber <= 20 ? "Patio" : extra.tapNumber <= 72 ? "Main" : "Karaoke",
      });
      return;
    }

    item.history = mergeWeeklyUsageHistory([...extra.history, ...item.history]);
    item.average = calculateAverage(item.history.filter(isUsableWeeklyUsageEntry).map((entry) => entry.value));
  });

  return items;
}

function pickWeeklyUsageValue(primary, fallback) {
  const primaryNumber = toNumber(primary);
  const fallbackNumber = toNumber(fallback);
  if (Number.isFinite(primaryNumber) && primaryNumber > 0) return primaryNumber;
  if (Number.isFinite(fallbackNumber) && fallbackNumber > 0) return fallbackNumber;
  return Number.isFinite(primaryNumber) ? primaryNumber : fallbackNumber;
}

function isWeeklyHistoryHeader(label) {
  return Boolean(getPmbWeeklyUsageRange(label));
}

function parseWeeklyUsageChangeovers(rows) {
  const headerRow = (rows[0] || []).map((value) => normalizeWeeklyUsageColumnName(value));
  const columnIndex = (aliases, fallback) => {
    const match = aliases.map(normalizeWeeklyUsageColumnName).find((alias) => headerRow.includes(alias));
    return match ? headerRow.indexOf(match) : fallback;
  };

  const tapIndex = columnIndex(["Tap #", "Tap", "Tap Number"], 0);
  const previousIndex = columnIndex(["Previous Product", "Old Product", "Replaced Product"], 1);
  const currentIndex = columnIndex(["Current Product", "New Product", "Replacement Product"], 2);
  const effectiveIndex = columnIndex(["Effective Date", "Changed On", "Change Date"], 3);
  const splitWeekIndex = columnIndex(["Split Week", "Change Week"], 4);

  return rows
    .slice(1)
    .map((row) => {
      const tapNumber = toNumber(row[tapIndex]);
      const previousName = clean(row[previousIndex]);
      const currentName = clean(row[currentIndex]);
      const effectiveDate = normalizeWeeklyUsageEffectiveDate(row[effectiveIndex]);
      if (!tapNumber || !previousName || !currentName || !effectiveDate) return null;

      return {
        tapNumber,
        previousName,
        currentName,
        effectiveDate,
        splitWeek: normalizeWeeklyUsageSplitWeek(row[splitWeekIndex]),
      };
    })
    .filter(Boolean);
}

function normalizeWeeklyUsageColumnName(value) {
  return clean(value).toLowerCase().replace(/[^a-z0-9#]+/g, " ").replace(/\s+/g, " ").trim();
}

function normalizeWeeklyUsageEffectiveDate(value) {
  const cleaned = clean(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) return cleaned;

  const match = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!match) return "";

  const month = Number(match[1]);
  const day = Number(match[2]);
  const rawYear = Number(match[3]);
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  if (!month || !day || !year) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeWeeklyUsageSplitWeek(value) {
  const normalized = normalizeTitle(value);
  if (["previous", "old", "prior", "archive"].includes(normalized)) return "previous";
  return "current";
}




function normalizeWeeklyUsageName(value, { stripWallNumber = false } = {}) {
  return clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .toLowerCase()
    .replace(/\b\d+(?:\.\d+)?\s*(?:ml|l|liter|litre)\b/g, " ")
    .replace(/&/g, "and")
    .replace(stripWallNumber ? /\s+[123]\s*$/ : /$^/, "")
    .replace(/\b(vodka|tequila|whiskey|whisky|rum|bourbon|cognac|gin)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\btito s\b/g, "titos")
    .replace(/\bdaniel s\b/g, "daniels")
    .replace(/\b([123])\s+\1$/g, "$1")
    .trim();
}


function mergeWeeklyUsageHistory(history) {
  return sortWeeklyUsageHistory(selectWeeklyUsageHistory(history));
}

function sortWeeklyUsageHistory(history) {
  return [...history].sort((a, b) => getWeeklyUsageLabelTime(b.label) - getWeeklyUsageLabelTime(a.label));
}

function getWeeklyUsageLabelTime(label) {
  const match = clean(label).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!match) return 0;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const rawYear = Number(match[3]);
  const year = rawYear < 100 ? 2000 + rawYear : rawYear;
  return new Date(year, month - 1, day).getTime();
}


function calculateAverage(values) {
  const numbers = values.filter((value) => Number.isFinite(value));
  return numbers.length ? sum(numbers) / numbers.length : 0;
}

function formatUsageDisplay(value, unit) {
  if (!Number.isFinite(value)) return "—";
  return `${formatNumber(value)} ${unit}`;
}

function ensureInventoryPlaceholder(items, config) {
  const id = config.id || slugify(config.name);
  if (items.some((item) => item.id === id)) return;

  const item = {
    id,
    name: config.name,
    group: config.group,
    allowsDecimal: false,
    sourceSection: config.group,
    onHandDisplay: Object.prototype.hasOwnProperty.call(inventoryOnHandOverrides, id)
      ? inventoryOnHandOverrides[id]
      : inventorySharedInitialized ? "" : "0",
    casePackaged: false,
    packSize: 1,
    legacyPackSize: 1,
    caseCost: config.unitCost || 0,
    baseUnitCost: config.unitCost || 0,
    unitCost: config.unitCost || 0,
    parDisplay: inventoryParOverrides[id] ?? "0",
    note: config.note || "",
    excludeFromOrderList: Boolean(config.excludeFromOrderList),
    excludeFromInventoryValue: Boolean(config.excludeFromInventoryValue),
  };

  recalculateInventoryItem(item);
  items.push(item);
}

function isInventorySectionRow(first, last) {
  if (first === last && first) return true;
  return ["Juices and Mixers", "Bubbly in patio cooler"].includes(first);
}

function isInventoryHeaderRow(first) {
  return /^bottle inventory/i.test(first) || /^on hand/i.test(first);
}

function normalizeInventoryName(name) {
  const normalized = normalizeInventoryBaseName(clean(name));

  return normalizeIngredientAlias(normalized);
}

function groupInventoryForDisplay(sourceItems) {
  const grouped = new Map();

  sourceItems.forEach((item) => {
    if (!grouped.has(item.group)) {
      grouped.set(item.group, []);
    }
    grouped.get(item.group).push(item);
  });

  return ["Liquor Cabinet", "Mixer Cabinet", "Other"]
    .map((groupName) => [
      groupName,
      (grouped.get(groupName) || []).sort((a, b) => getInventorySortKey(a).localeCompare(getInventorySortKey(b))),
    ])
    .filter(([, items]) => items.length);
}

function getInventoryGroup(name, sourceSection) {
  const normalized = clean(name).toLowerCase();
  if (sourceSection === "Bubbly in patio cooler") return "Other";
  if (normalized === "kahlua") return "Mixer Cabinet";
  if (normalized === "sweet and sour" || normalized === "non alcoholic beer") return "Other";

  const ingredientGroup = getIngredientGroup(name);
  if (ingredientGroup === "Liquor") return "Liquor Cabinet";
  return "Mixer Cabinet";
}

function getInventoryOrderHoldReason(name, group, note = "") {
  const sourceNote = clean(note);
  if (/do not order|hold|paused?/i.test(sourceNote)) {
    return `Source note: ${sourceNote}`;
  }
  return "";
}

function isFoodDepartmentOrderedInventoryItem(name) {
  return normalizeIngredientAlias(name) === "Sour Mix";
}

function normalizeRecipeCategory(category) {
  const value = clean(category);
  if (/^tito['\u2019]?s(?:\s+(?:handmade\s+)?vodka)?$/i.test(value) || /^vodka$/i.test(value)) return "Vodka";
  return value.replace("Tequilla", "Tequila") || "Other";
}

function inferCategory(title) {
  const match = title.match(/\(([^)]+)\)/);
  if (match) return normalizeRecipeCategory(match[1]);
  if (/margarita|marg|senorita/i.test(title)) return "Tequila";
  if (/martini|cran|lemonade|palmer|blue dot/i.test(title)) return "Vodka";
  if (/whiskey|jack|old fashioned|apple jack|smash|sour|on par tee/i.test(title)) return "Whiskey";
  if (/rum|captain/i.test(title)) return "Rum";
  return "Other";
}

function getIngredientName(value, recipeTitle = "") {
  let cleanedName = clean(value)
    .replace(/^\d+(\.\d+)?\s*(gallons?|oz|cups?)\s+/i, "")
    .replace(/\s*=\s*.*$/, "")
    .replace(/\s*\([^)]*\)\s*$/g, "")
    .replace(/\b\d+(\.\d+)?\s*(bottles?|btls?|liter|liters|l|ml|oz|gallons?|cups?|diluted|pitchers|packets|water)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (/^flavored schnapps$/i.test(cleanedName)) {
    const flavor = getRecipeFlavor(recipeTitle);
    if (flavor) cleanedName = `${flavor} Schnapps`;
  }

  return normalizeIngredientAlias(cleanedName);
}

function getRecipeFlavor(recipeTitle) {
  const match = clean(recipeTitle).match(/blueberry|strawberry|raspberry|watermelon|peach/i);
  return match ? capitalize(match[0].toLowerCase()) : "";
}

function getVendorMapping(ingredientId) {
  if (ingredientId === "mint-syrup") ingredientId = "mint";
  if (priceOverrides[ingredientId]?.vendorMapping) return priceOverrides[ingredientId].vendorMapping;
  if (INVENTORY_PROVI_MAPPINGS[ingredientId] || PROOF_MAPPINGS[ingredientId] || OHLQ_MAPPINGS[ingredientId]) {
    return INVENTORY_PROVI_MAPPINGS[ingredientId] || PROOF_MAPPINGS[ingredientId] || OHLQ_MAPPINGS[ingredientId] || null;
  }

  const fallbackId = slugify(normalizeIngredientAlias(clean(String(ingredientId).replace(/-/g, " "))));
  return INVENTORY_PROVI_MAPPINGS[fallbackId] || PROOF_MAPPINGS[fallbackId] || OHLQ_MAPPINGS[fallbackId] || null;
}

function normalizeIngredientAlias(name) {
  const normalized = clean(name).toLowerCase();
  if (/^mint(?: syrup)?$/.test(normalized)) return "Mint Syrup";
  const preparedName = getPreparedIngredientCanonicalName(normalized);
  if (preparedName) return preparedName;

  if (/^tito'?s(\s+vodka)?$/.test(normalized)) return "Tito's";
  if (/^hennessy(\s+cognac)?$/.test(normalized)) return "Hennessy";
  if (normalized === "bacardi" || /^bacardi superior( traveler)?(\s+rum)?$/.test(normalized)) return "Bacardi Superior";
  if (/^1800 reposado(\s+tequila)?$/.test(normalized)) return "1800 Reposado";
  if (/^don julio blanco(\s+tequila)?$/.test(normalized)) return "Don Julio Blanco";
  if (/^pink whitney(\s+vodka)?$/.test(normalized)) return "Pink Whitney";
  if (/^jameson( irish)?(\s+whiskey)?$/.test(normalized)) return "Jameson";
  if (/^skr?ewball( peanut butter)?(\s+whiskey)?$/.test(normalized)) return "Screwball";
  if (/^absolut raspberri(\s+vodka)?$/.test(normalized)) return "Absolut Raspberri";
  if (/^absolut vanilia(\s+vodka)?$/.test(normalized)) return "Absolut Vanilia";
  if (/^grey goose(\s+vodka)?$/.test(normalized)) return "Grey Goose";
  if (/^patron( silver)?(\s+tequila)?$/.test(normalized)) return "Patron Silver";
  if (/^crown royal peach(\s+whiskey)?$/.test(normalized)) return "Crown Royal Peach";
  if (/^jose cuervo gold(\s+tequila)?$/.test(normalized)) return "Jose Cuervo Gold";
  if (/^ket(t)?le one cucumber vodka$/.test(normalized)) return "Ketel One Cucumber Vodka";
  if (/^ket(t)?le one cucumber$/.test(normalized)) return "Ketel One Cucumber Vodka";
  if (/^jose cuervo(?:\s+(?:especial\s+)?silver(?:\s+tequila)?)?$/.test(normalized)) return "Jose Cuervo Silver";
  if (/^bull?iet$/.test(normalized) || /^bull?iet bourbon$/.test(normalized)) return "Bulleit Bourbon";
  if (/^crown royal(\s+whiskey)?$/.test(normalized)) return "Crown Royal";
  if (/^pomegrante schnapps$/.test(normalized)) return "Pomegranate Schnapps";
  if (
    /^crown apple royal$/.test(normalized) ||
    /^crown apple$/.test(normalized) ||
    /^crown apple 6-?$/.test(normalized) ||
    /^crown royal apple$/.test(normalized) ||
    /^crown royal regal apple$/.test(normalized) ||
    /^crown apple\b/.test(normalized)
  ) return "Crown Apple";
  if (/^jack daniel'?s fire(?: whiskey)?$/.test(normalized)) return "Jack Daniel's Fire";
  if (/^jack daniel'?s(?: whiskey)?$/.test(normalized)) return "Jack Daniel's";
  if (/^buffalo trace(?: bourbon)?$/.test(normalized)) return "Buffalo Trace";
  if (/^woodford reserve(?: bourbon)?$/.test(normalized)) return "Woodford Reserve";
  if (/^fireball(\s+cinnamon)?(\s+whisk(e)?y)?$/.test(normalized)) return "Fireball Cinnamon Whisky";
  if (/^svedka$/.test(normalized) || /^\d+\s+svedka blue raspberry$/.test(normalized) || /^svedka blue raspberry$/.test(normalized)) return "Svedka Blue Raspberry Vodka";
  if (/^gallon lemonade$/.test(normalized) || /^lemonade$/.test(normalized)) return "Lemonade";
  if (/pink lemonade$/.test(normalized)) return "Pink Lemonade";
  if (/strawberry lemonade$/.test(normalized)) return "Strawberry Lemonade";
  if (/^cranberry juice$/.test(normalized) || /^cranberry$/.test(normalized)) return "Cranberry Juice";
  if (/^simple syrup$/.test(normalized)) return "Simple Syrup";
  if (/^sour mix$/.test(normalized) || /^sweet and sour$/.test(normalized)) return "Sour Mix";
  if (/^blue dot$/.test(normalized)) return "Blue Dot Juice";
  if (/^lime juice$/.test(normalized)) return "Lime Juice";
  if (/^lemon juice$/.test(normalized)) return "Lemon Juice";
  if (/^creme de cocao$/.test(normalized)) return "Creme de Cacao";
  if (/^llords /.test(normalized)) return titleCaseIngredientName(name.replace(/^Llords/i, "Llord's"));

  return titleCaseIngredientName(name);
}

function getIngredientGroup(name) {
  const normalized = clean(name).toLowerCase();

  if (STRAIGHT_LIQUOR_TAP_INGREDIENTS.some((item) => item.toLowerCase() === normalized)) return "Liquor";
  if (["lemonade", "pink lemonade", "cranberry juice", "sweet tea", "strawberry lemonade"].includes(normalized)) return "Buckeye Beverage";
  if (
    ["cold brew", "cold brew coffee", "cold brew concentrate", "sour mix", "vanilla", "vanilla syrup"].includes(normalized)
  ) return "Food Vendors";
  if (
    normalized === "triple sec" ||
    normalized === "bitters" ||
    normalized === "creme de cacao" ||
    normalized === "mint" ||
    normalized === "lime juice" ||
    normalized === "lemon juice" ||
    normalized.includes("schnapps") ||
    normalized.includes("pucker")
  ) {
    return "Proof";
  }
  if (normalized === "blue dot juice") return "Made In House";
  if (normalized === "simple syrup" || normalized.includes("syrup")) return "Made In House";
  if (
    normalized.includes("juice") ||
    normalized.includes("mix") ||
    normalized.includes("blue dot")
  ) return "Other";
  if (
    normalized.includes("vodka") ||
    normalized === "tito's" ||
    normalized.includes("gin") ||
    normalized.includes("rum") ||
    normalized.includes("tequila") ||
    normalized.includes("whiskey") ||
    normalized.includes("bourbon") ||
    normalized.includes("crown apple") ||
    normalized.includes("crown royal") ||
    normalized.includes("jose cuervo") ||
    normalized.includes("bombay") ||
    normalized.includes("captain morgan") ||
    normalized.includes("jim beam") ||
    normalized.includes("absolut citron") ||
    normalized.includes("svedka") ||
    normalized.includes("bulleit") ||
    normalized.includes("jack daniel") ||
    normalized === "kahlua"
  ) {
    return "Liquor";
  }

  return "Other";
}

function getIngredientSortKey(ingredient) {
  const normalized = clean(ingredient.name).toLowerCase();
  if (normalized === "kahlua") return "zzzz-kahlua";
  if (normalized === "simple syrup") return "zzzz-simple-syrup";
  return normalized;
}

function getInventorySortKey(item) {
  const sharedIndex = inventoryItemOrder.indexOf(item.id);
  if (sharedIndex >= 0) return `${String(sharedIndex).padStart(4, "0")}-${item.name.toLowerCase()}`;
  const cabinetIndex = INVENTORY_CABINET_ORDER.indexOf(item.name);
  if (cabinetIndex >= 0) return `a-${String(cabinetIndex).padStart(3, "0")}-${item.name.toLowerCase()}`;
  return `zzz-${item.name.toLowerCase()}`;
}

function titleCaseIngredientName(name) {
  return clean(name).replace(/\b([a-z])([a-z']*)/gi, (_, first, rest) => `${first.toUpperCase()}${rest.toLowerCase()}`);
}

function getVendorMappedItems(scope = "all") {
  const ingredientItems = ingredients
    .filter((ingredient) => ingredient.id !== "water" && ingredient.vendorProduct)
    .map((ingredient) => ({
      id: ingredient.id,
      name: ingredient.name,
      priceType: "ingredient",
      vendorProduct: ingredient.vendorProduct,
    }));

  const kegItems = kegPricingItems
    .filter((item) => item.vendorProduct)
    .map((item) => ({
      id: item.id,
      name: item.name,
      priceType: "keg",
      vendorProduct: item.vendorProduct,
    }));

  const inventoryPriceItems = inventoryItems
    .filter((item) => item.vendorProduct)
    .map((item) => ({
      id: item.id,
      name: item.name,
      priceType: "ingredient",
      vendorProduct: item.vendorProduct,
    }));

  const currentWallLiquorItems = getCurrentWallLiquorVendorItems();
  const byItemKey = new Map();
  [...ingredientItems, ...inventoryPriceItems, ...currentWallLiquorItems, ...kegItems].forEach((item) => {
    byItemKey.set(`${item.priceType}:${item.id}`, item);
  });

  return [...byItemKey.values()]
    .filter((ingredient) => scope === "all" || getVendorSyncName(ingredient.vendorProduct) === scope)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function getCurrentWallLiquorVendorItems() {
  const byId = new Map();
  liveTapPriceItems.forEach((livePrice) => {
    const ingredient = getIngredientForLiveTapPrice(livePrice);
    if (!ingredient?.vendorProduct || byId.has(ingredient.id)) return;
    byId.set(ingredient.id, {
      id: ingredient.id,
      name: ingredient.name,
      priceType: "ingredient",
      vendorProduct: ingredient.vendorProduct,
    });
  });
  return [...byId.values()];
}

function getVendorSyncName(vendorProduct) {
  return vendorProduct?.syncVendor || vendorProduct?.vendor || "";
}

async function runVendorSync({ automatic = false } = {}) {
  if (vendorSyncRunning || isEmployeeDashboard || (automatic && !isDashboardSetupReady())) {
    return { ok: false, skipped: true };
  }
  const syncScope = automatic ? "all" : vendorSyncScope;
  const candidates = getVendorMappedItems(syncScope);
  if (!candidates.length) {
    vendorSyncMessage = "No mapped pricing items match that vendor scope yet.";
    renderIngredientSummary();
    renderKegLevels();
    return { ok: false, skipped: true };
  }

  vendorSyncRunning = true;
  vendorSyncMessage = automatic
    ? "Automatically checking all mapped vendor prices..."
    : `Checking ${syncScope === "all" ? "all mapped vendors" : syncScope}...`;
  renderIngredientSummary();
  renderKegLevels();

  try {
    const response = await fetch("/api/vendor-sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        scope: syncScope,
        items: candidates.map((item) => ({
          id: item.id,
          name: item.name,
          priceType: item.priceType,
          vendorProduct: item.vendorProduct,
          syncVendor: getVendorSyncName(item.vendorProduct),
        })),
      }),
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result?.error || "Vendor sync failed.");
    }

    const candidatesByKey = new Map(
      candidates.map((item) => [`${item.priceType || "ingredient"}:${item.id}`, item]),
    );
    let applied = 0;
    let rejected = 0;
    (result.updates || []).forEach((update) => {
      if (!update.id || !Number.isFinite(update.bottleOz) || !Number.isFinite(update.bottlePrice)) return;
      const candidate = candidatesByKey.get(`${update.priceType || "ingredient"}:${update.id}`);
      if (!candidate) return;
      const expectedBottleOz = toNumber(candidate?.vendorProduct?.bottleOz);
      if (expectedBottleOz > 0 && !isRoughlyEqual(update.bottleOz, expectedBottleOz)) {
        rejected += 1;
        return;
      }
      if (update.priceType === "keg") {
        const existingOverride = kegPriceOverrides[update.id] || {};
        const previousKegPrice = toNumber(existingOverride.kegPrice);
        const nextKegPrice = Number(update.bottlePrice);
        const pricingItem = getKegPricingItem(update.id);
        const nextKegOz = pricingItem && isBeerPricingTap(pricingItem) ? getExpectedBeerKegOz(pricingItem) : update.bottleOz;
        const didPriceChange = previousKegPrice > 0 && Math.abs(previousKegPrice - nextKegPrice) > 0.001;
        kegPriceOverrides[update.id] = observePackagePrice(existingOverride, {
          ...existingOverride,
          kegOz: String(nextKegOz),
          kegPrice: String(update.bottlePrice),
          updatedAt: update.updatedAt || new Date().toISOString(),
          previousKegPrice: didPriceChange ? String(previousKegPrice) : "",
          previousUpdatedAt: didPriceChange ? existingOverride.updatedAt || "" : "",
          matchedSku: update.matchedSku || existingOverride.matchedSku || "",
        }, { name: candidate?.name || update.id, kind: "keg", source: "Provi" });
        applied += 1;
        return;
      }

      const existingOverride = priceOverrides[update.id] || {};
      const previousBottlePrice = toNumber(existingOverride.bottlePrice);
      const nextBottlePrice = Number(update.bottlePrice);
      const didPriceChange = previousBottlePrice > 0 && Math.abs(previousBottlePrice - nextBottlePrice) > 0.001;
      priceOverrides[update.id] = observePackagePrice(existingOverride, {
        ...existingOverride,
        bottleOz: String(update.bottleOz),
        bottlePrice: String(update.bottlePrice),
        updatedAt: update.updatedAt || new Date().toISOString(),
        matchedSku: update.matchedSku || "",
        previousBottlePrice: didPriceChange ? String(previousBottlePrice) : "",
        previousUpdatedAt: didPriceChange ? existingOverride.updatedAt || "" : "",
      }, { name: candidate?.name || update.id, source: "Provi" });
      applied += 1;
    });

    if (applied) {
      saveOverrides();
      saveKegPriceOverrides();
    }

    const vendorStatuses = result.vendorStatuses || [];
    const blockedStatuses = vendorStatuses.filter((status) => ["blocked", "pending"].includes(status.status));
    const blockedNotes = blockedStatuses
      .map((status) => `${status.vendor}: ${status.message}`)
      .join(" ");

    const rejectionNote = rejected
      ? ` ${rejected} size mismatch${rejected === 1 ? "" : "es"}.`
      : "";
    vendorSyncMessage = blockedStatuses.length
      ? `${applied} price${applied === 1 ? "" : "s"} synced.${rejectionNote} ${blockedNotes}`
      : `${applied} price${applied === 1 ? "" : "s"} synced.${rejectionNote}`;
    render();
    return { ok: true, applied, rejected };
  } catch (error) {
    const errorMessage = error.message || "Vendor sync failed.";
    vendorSyncMessage = automatic
      ? `Automatic price sync could not finish: ${errorMessage} Use Sync Prices to retry.`
      : errorMessage;
    renderIngredientSummary();
    renderKegLevels();
    return { ok: false, error: errorMessage };
  } finally {
    vendorSyncRunning = false;
    renderIngredientSummary();
    renderKegLevels();
  }
}

function getIngredientAddAmount(rawValue) {
  const raw = clean(rawValue);
  if (!raw) return "";

  if (raw.includes("=")) {
    const afterEquals = clean(raw.split("=").slice(1).join("="));
    return afterEquals.replace(/\s*=\s*.*$/, "").trim();
  }

  const leadingMatch = raw.match(/^(\d+(?:\.\d+)?)\s*(gallons?|oz|cups?|packets?|pitchers?)\b/i);
  if (leadingMatch) {
    return clean(leadingMatch[0]);
  }

  const shorthandBottleMatch = raw.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*(l|ml)\b/i);
  if (shorthandBottleMatch) {
    const [, count, size, unit] = shorthandBottleMatch;
    return `${formatInventoryQuantity(count)} bottles (${formatContainerSizeLabel(size, unit)})`;
  }

  const quantityMatch = raw.match(/(\d+(?:\.\d+)?)\s*(bottles?|btls?|gallons?|oz|cups?|packets?|pitchers?)(.*)$/i);
  if (quantityMatch) {
    return clean(quantityMatch[0]);
  }

  return "";
}

function getRecipeCardAddAmount(ingredient) {
  const normalizedName = normalizeIngredientAlias(ingredient?.name || "");
  const rawValue = clean(ingredient?.raw);
  const preparedAmount = getPreparedIngredientRecipeAmount(slugify(normalizedName), ingredient?.oz);
  if (preparedAmount) return preparedAmount;
  const gallonDisplayName = getRecipeCardGallonDisplayName(normalizedName, rawValue);

  const explicitGallonMatch = rawValue.match(/(\d+(?:\.\d+)?)\s*gallons?/i);
  if (explicitGallonMatch && gallonDisplayName) {
    const gallons = toNumber(explicitGallonMatch[1]);
    if (gallons > 0) {
      return `${formatNumber(gallons)} ${gallons === 1 ? "gallon" : "gallons"}`;
    }
  }

  if (gallonDisplayName && ingredient?.oz) {
    const gallons = ingredient.oz / 128;
    if (Number.isFinite(gallons) && gallons > 0) {
      return `${formatNumber(gallons)} ${gallons === 1 ? "gallon" : "gallons"}`;
    }
  }

  const baseAmount = getIngredientAddAmount(ingredient?.raw);
  if (!baseAmount) return "";
  if (/\(([^)]+)\)/.test(baseAmount)) return baseAmount;

  const packageSizeLabel = getRecipeCardPackageSizeLabel(ingredient);
  if (!packageSizeLabel) return baseAmount;
  if (!/\bbottles?\b/i.test(baseAmount)) return baseAmount;

  return `${baseAmount} (${packageSizeLabel})`;
}

function getRecipeCardGallonDisplayName(normalizedName, rawValue) {
  const normalizedRaw = clean(rawValue).toLowerCase();
  const gallonDisplayNames = new Set(["cranberry juice", "lemonade", "strawberry lemonade", "simple syrup", "sour mix", "blue dot juice"]);
  if (gallonDisplayNames.has(normalizedName)) return normalizedName;
  if (normalizedRaw.includes("strawberry lemonade")) return "strawberry lemonade";
  if (normalizedRaw.includes("gallon lemonade") || /\blemonade\b/.test(normalizedRaw)) return "lemonade";
  if (normalizedRaw.includes("cranberry")) return "cranberry juice";
  if (normalizedRaw.includes("simple syrup")) return "simple syrup";
  if (normalizedRaw.includes("sour mix") || normalizedRaw.includes("sweet and sour")) return "sour mix";
  if (normalizedRaw.includes("blue dot juice") || normalizedRaw.includes("blue dot")) return "blue dot juice";
  return "";
}

function getRecipeCardPackageSizeLabel(ingredient) {
  const explicitSizeOz = toNumber(ingredient?.packageSizeOz);
  if (explicitSizeOz) return formatPackageSizeFromOz(explicitSizeOz);

  const resolvedId = getResolvedIngredientId(ingredient);
  const overrideBottleOz = toNumber(priceOverrides[resolvedId]?.bottleOz);
  if (overrideBottleOz) return formatPackageSizeFromOz(overrideBottleOz);

  const mappedBottleOz = toNumber(getVendorMapping(resolvedId)?.bottleOz);
  if (mappedBottleOz) return formatPackageSizeFromOz(mappedBottleOz);

  return "";
}

function formatPackageSizeFromOz(sizeOz) {
  if (!sizeOz) return "";

  const roundedMl = Math.round(sizeOz * 29.5735);
  const literSizes = [
    { ml: 1750, label: "1.75L" },
    { ml: 1000, label: "1L" },
    { ml: 750, label: "750mL" },
    { ml: 375, label: "375mL" },
  ];

  const literMatch = literSizes.find((item) => Math.abs(roundedMl - item.ml) <= 20);
  if (literMatch) return literMatch.label;

  if (Math.abs(sizeOz - 16) <= 0.2) return "16oz";
  if (Math.abs(sizeOz - 128) <= 1) return "1 gallon";

  return `${formatNumber(sizeOz)} oz`;
}

function isMetricLabel(value) {
  return /^(total price|total oz|total price per oz|price we're charging|profit per oz|profit margin|cost for|how many oz per shot)/i.test(value);
}

function getMetricNumber(metrics, label) {
  const metric = metrics.find((item) => item.label.toLowerCase().startsWith(label.toLowerCase()));
  return toNumber(metric?.value);
}

function loadOverrides() {
  try {
    const savedOverrides = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const needsKnownBadOverrideRepair =
      localStorage.getItem(PRICE_OVERRIDE_MODEL_STORAGE_KEY) !== PRICE_OVERRIDE_MODEL_VERSION;

    if (
      needsKnownBadOverrideRepair &&
      isRoughlyEqual(toNumber(savedOverrides["tito-s"]?.bottleOz), 59.17) &&
      Math.abs(toNumber(savedOverrides["tito-s"]?.bottlePrice) - 25.85) < 0.001
    ) {
      savedOverrides["tito-s"] = DEFAULT_PRICE_OVERRIDES["tito-s"];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedOverrides));
    }
    if (
      needsKnownBadOverrideRepair &&
      isRoughlyEqual(toNumber(savedOverrides["bacardi-superior"]?.bottleOz), 59.1745) &&
      Math.abs(toNumber(savedOverrides["bacardi-superior"]?.bottlePrice) - 24.44) < 0.001 &&
      /ohlq/i.test(clean(savedOverrides["bacardi-superior"]?.updatedAt))
    ) {
      savedOverrides["bacardi-superior"] = DEFAULT_PRICE_OVERRIDES["bacardi-superior"];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedOverrides));
    }
    localStorage.setItem(PRICE_OVERRIDE_MODEL_STORAGE_KEY, PRICE_OVERRIDE_MODEL_VERSION);

    return normalizePreparedIngredientPriceOverrides({
      ...DEFAULT_PRICE_OVERRIDES,
      ...savedOverrides,
    });
  } catch {
    return { ...DEFAULT_PRICE_OVERRIDES };
  }
}

function saveOverrides() {
  writeDashboardLocalStorageValue(STORAGE_KEY, getLocalIngredientPriceOverrides());
  scheduleSharedDashboardStateSync("pricing.ingredientPriceOverrides");
}

function loadKegPriceOverrides() {
  try {
    const savedOverrides = JSON.parse(localStorage.getItem(KEG_PRICE_STORAGE_KEY) || "{}");
    const merged = {
      ...DEFAULT_KEG_PRICE_OVERRIDES,
      ...savedOverrides,
    };

    Object.entries(DEFAULT_KEG_PRICE_OVERRIDES).forEach(([key, defaultOverride]) => {
      const savedOverride = savedOverrides[key];
      if (!savedOverride || isConservativeBundledPriceDefault(
        key,
        savedOverride,
        DEFAULT_KEG_PRICE_OVERRIDES,
        { excludeAmbiguous: false },
      )) {
        merged[key] = defaultOverride;
      }
    });

    return normalizeKnownKegSizeOverrides(merged);
  } catch {
    return normalizeKnownKegSizeOverrides({
      ...DEFAULT_KEG_PRICE_OVERRIDES,
    });
  }
}

function saveKegPriceOverrides() {
  writeDashboardLocalStorageValue(KEG_PRICE_STORAGE_KEY, getLocalKegPriceOverrides());
  scheduleSharedDashboardStateSync("pricing.kegPriceOverrides");
}

function loadCustomBeerKegs() {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_BEER_KEG_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveCustomBeerKegs() {
  writeDashboardLocalStorageValue(CUSTOM_BEER_KEG_STORAGE_KEY, customBeerKegs);
  scheduleSharedDashboardStateSync("products.customBeerKegs");
}

function loadCustomLiquorTaps() {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_LIQUOR_TAP_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveCustomLiquorTaps() {
  writeDashboardLocalStorageValue(CUSTOM_LIQUOR_TAP_STORAGE_KEY, customLiquorTaps);
  scheduleSharedDashboardStateSync("products.customLiquorTaps");
}

function loadPmbPublishQueue() {
  try {
    return normalizePmbPublishQueue(
      JSON.parse(localStorage.getItem(PMB_PUBLISH_QUEUE_STORAGE_KEY) || "[]"),
    );
  } catch {
    return [];
  }
}

function savePmbPublishQueue() {
  pmbPublishQueue = normalizePmbPublishQueue(pmbPublishQueue);
  writeDashboardLocalStorageValue(PMB_PUBLISH_QUEUE_STORAGE_KEY, pmbPublishQueue);
  scheduleSharedDashboardStateSync("products.pmbPublishQueue");
}

function loadComingSoonItems() {
  try {
    return JSON.parse(localStorage.getItem(COMING_SOON_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveComingSoonItems() {
  comingSoonItems = consolidateComingSoonItems(comingSoonItems);
  writeDashboardLocalStorageValue(COMING_SOON_STORAGE_KEY, comingSoonItems);
  scheduleSharedDashboardStateSync("products.comingSoonItems");
}

function loadTapReplacementOverrides() {
  try {
    return JSON.parse(localStorage.getItem(TAP_REPLACEMENT_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveTapReplacementOverrides() {
  writeDashboardLocalStorageValue(TAP_REPLACEMENT_STORAGE_KEY, tapReplacementOverrides);
  scheduleSharedDashboardStateSync("products.tapReplacementOverrides");
}

function loadChargeOverrides() {
  try {
    return JSON.parse(localStorage.getItem(CHARGE_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveChargeOverrides() {
  writeDashboardLocalStorageValue(CHARGE_STORAGE_KEY, chargeOverrides);
  scheduleSharedDashboardStateSync("pricing.chargeOverrides");
}

function loadCustomRecipes() {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_RECIPE_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveCustomRecipes() {
  if (isEmployeeDashboard) {
    saveEmployeeSharedRecipeCache();
    return;
  }
  writeDashboardLocalStorageValue(CUSTOM_RECIPE_STORAGE_KEY, customRecipes);
  scheduleSharedDashboardStateSync("recipes.customRecipes");
}

function loadInactiveRecipeIds() {
  try {
    return JSON.parse(localStorage.getItem(INACTIVE_RECIPE_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveInactiveRecipeIds() {
  if (isEmployeeDashboard) {
    saveEmployeeSharedRecipeCache();
    return;
  }
  writeDashboardLocalStorageValue(INACTIVE_RECIPE_STORAGE_KEY, inactiveRecipeIds);
  scheduleSharedDashboardStateSync("recipes.inactiveRecipeIds");
}

function loadEditedRecipes() {
  try {
    return JSON.parse(localStorage.getItem(EDITED_RECIPE_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveEditedRecipes() {
  if (isEmployeeDashboard) {
    saveEmployeeSharedRecipeCache();
    return;
  }
  writeDashboardLocalStorageValue(EDITED_RECIPE_STORAGE_KEY, editedRecipes);
  scheduleSharedDashboardStateSync("recipes.editedRecipes");
}

function loadCustomInventoryItems() {
  try {
    return JSON.parse(localStorage.getItem(CUSTOM_INVENTORY_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveCustomInventoryItems() {
  localStorage.setItem(CUSTOM_INVENTORY_STORAGE_KEY, JSON.stringify(customInventoryItems));
}

function loadInventoryItemOrder() {
  try {
    return JSON.parse(localStorage.getItem(INVENTORY_ORDER_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveInventoryItemOrder() {
  localStorage.setItem(INVENTORY_ORDER_STORAGE_KEY, JSON.stringify(inventoryItemOrder));
}

function loadInventoryOnHandOverrides() {
  try {
    return JSON.parse(localStorage.getItem(INVENTORY_ON_HAND_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveInventoryOnHandOverrides() {
  localStorage.setItem(INVENTORY_ON_HAND_STORAGE_KEY, JSON.stringify(inventoryOnHandOverrides));
}

function loadInventoryParOverrides() {
  try {
    return JSON.parse(localStorage.getItem(INVENTORY_PAR_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveInventoryParOverrides() {
  localStorage.setItem(INVENTORY_PAR_STORAGE_KEY, JSON.stringify(inventoryParOverrides));
}

function loadInventoryHistory() {
  try {
    return JSON.parse(localStorage.getItem(INVENTORY_HISTORY_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function loadWeeklyUsageCurrentOverrides() {
  try {
    return JSON.parse(localStorage.getItem(WEEKLY_USAGE_CURRENT_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveWeeklyUsageCurrentOverrides() {
  // Shared history and the recovery journal are authoritative. Legacy caches
  // are best effort and are no longer duplicated after shared setup.
  if (!weeklyUsageSharedInitialized) {
    try { localStorage.setItem(WEEKLY_USAGE_CURRENT_STORAGE_KEY, JSON.stringify(weeklyUsageCurrentOverrides)); } catch { /* The full pending report is saved separately. */ }
  }
  scheduleSharedWeeklyUsageSave();
}

function loadWeeklyUsageHistoryOverrides() {
  try {
    return retainWeeklyUsageOverrides(JSON.parse(localStorage.getItem(WEEKLY_USAGE_HISTORY_STORAGE_KEY) || "{}"));
  } catch {
    return {};
  }
}

function saveWeeklyUsageHistoryOverrides() {
  // Shared history and the recovery journal are authoritative. Legacy caches
  // are best effort and are no longer duplicated after shared setup.
  if (!weeklyUsageSharedInitialized) {
    try { localStorage.setItem(WEEKLY_USAGE_HISTORY_STORAGE_KEY, JSON.stringify(weeklyUsageHistoryOverrides)); } catch { /* The full pending report is saved separately. */ }
  }
  scheduleSharedWeeklyUsageSave();
}

function loadWeeklyUsageArchivedItems() {
  try {
    return retainWeeklyUsageItems(JSON.parse(localStorage.getItem(WEEKLY_USAGE_ARCHIVE_STORAGE_KEY) || "[]"));
  } catch {
    return [];
  }
}

function saveWeeklyUsageArchivedItems() {
  // Shared history and the recovery journal are authoritative. Legacy caches
  // are best effort and are no longer duplicated after shared setup.
  if (!weeklyUsageSharedInitialized) {
    try { localStorage.setItem(WEEKLY_USAGE_ARCHIVE_STORAGE_KEY, JSON.stringify(weeklyUsageArchivedItems)); } catch { /* The full pending report is saved separately. */ }
  }
  scheduleSharedWeeklyUsageSave();
}

function loadWeeklyUsageLastSyncAt() {
  try {
    return clean(localStorage.getItem(WEEKLY_USAGE_LAST_SYNC_STORAGE_KEY) || "");
  } catch {
    return "";
  }
}

function saveWeeklyUsageLastSyncAt() {
  // Shared history and the recovery journal are authoritative. Legacy caches
  // are best effort and are no longer duplicated after shared setup.
  if (!weeklyUsageSharedInitialized) {
    try { localStorage.setItem(WEEKLY_USAGE_LAST_SYNC_STORAGE_KEY, weeklyUsageLastSyncAt); } catch { /* The full pending report is saved separately. */ }
  }
  scheduleSharedWeeklyUsageSave();
}

function loadKegOnHandOverrides() {
  try {
    return JSON.parse(localStorage.getItem(KEG_ON_HAND_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function loadPmbCurrentTapSnapshot() {
  try {
    const snapshot = JSON.parse(localStorage.getItem(PMB_CURRENT_TAP_SNAPSHOT_STORAGE_KEY) || "null");
    return snapshot && typeof snapshot === "object" ? snapshot : null;
  } catch {
    return null;
  }
}

async function loadSharedPmbTapSnapshot() {
  try {
    const response = await fetch("/api/staff-tap-sheets", {
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });
    if (!response.ok) return;
    const data = await response.json();
    if (!data?.available || !Array.isArray(data.walls)) return;
    sharedPmbTapSnapshot = {
      updatedAt: data.updatedAt,
      items: data.walls.flatMap((wall) => wall.items).filter((item) =>
        item?.source === "pmb_snapshot" && item.confidence === "verified"
      ).map((item) => ({ tapNumber: item.tapNumber, name: item.product })),
    };
  } catch {
    // The browser snapshot and saved Weekly Usage can still supply tap names.
  }
}

function savePmbCurrentTapSnapshot() {
  try {
    localStorage.setItem(PMB_CURRENT_TAP_SNAPSHOT_STORAGE_KEY, JSON.stringify(pmbCurrentTapSnapshot));
  } catch {
    // A live complete snapshot still remains authoritative for this session.
  }
}

function saveKegOnHandOverrides() {
  localStorage.setItem(KEG_ON_HAND_STORAGE_KEY, JSON.stringify(kegOnHandOverrides));
}

function loadKegParOverrides() {
  try {
    return JSON.parse(localStorage.getItem(KEG_PAR_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveKegParOverrides() {
  localStorage.setItem(KEG_PAR_STORAGE_KEY, JSON.stringify(kegParOverrides));
}

function loadKegOnDeckOverrides() {
  try {
    return JSON.parse(localStorage.getItem(KEG_ON_DECK_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function saveKegOnDeckOverrides() {
  localStorage.setItem(KEG_ON_DECK_STORAGE_KEY, JSON.stringify(kegOnDeckOverrides));
}

function saveInventoryHistory() {
  localStorage.setItem(INVENTORY_HISTORY_STORAGE_KEY, JSON.stringify(inventoryHistory));
}

function getCanonicalProductDisplayName(value) {
  const original = clean(value);
  const key = original
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+[123]\s*$/, "")
    .replace(/[^a-z0-9]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return CANONICAL_PRODUCT_DISPLAY_NAMES[key] || original;
}

function getPreviousPriceNote(override) {
  const currentPrice = toNumber(override?.bottlePrice) || toNumber(override?.kegPrice);
  const previousPrice = toNumber(override?.previousBottlePrice) || toNumber(override?.previousKegPrice);
  if (!currentPrice || !previousPrice) return "";
  if (Math.abs(currentPrice - previousPrice) <= 0.001) return "";

  const previousDate = override?.previousUpdatedAt ? formatUpdatedAt(override.previousUpdatedAt) : "";
  return previousDate ? `Was ${money(previousPrice)} before ${previousDate}` : `Was ${money(previousPrice)}`;
}

function formatBatchLabel(value) {
  const cleaned = clean(value);
  if (!cleaned) return DEFAULT_BATCH_LABEL;
  if (/^12\s*gallons?$/i.test(cleaned) || /^12\s*gallon\s*keg$/i.test(cleaned)) return DEFAULT_BATCH_LABEL;
  return cleaned;
}

function getOrderingSku(mapping) {
  if (!mapping) return "";
  return mapping.requireExactMatch ? mapping.orderingSku || "" : mapping.preferredSku || "";
}

function renderSupplierPriceAlerts() {
  return [["ingredient", priceOverrides], ["keg", kegPriceOverrides]].flatMap(([kind, records]) =>
    Object.entries(records).flatMap(([id, record]) => (record.priceChangeAlerts || []).filter(event => !event.dismissedAt).map(event =>
      `<div class="thirty-second-briefing__line thirty-second-briefing__line--warning"><strong>${escapeHtml(event.name || id)}: price ${event.changePercent > 0 ? "increased" : "decreased"} ${formatNumber(Math.abs(event.changePercent))}%</strong><small>${money(event.oldPrice)} to ${money(event.newPrice)} per package</small><button class="mini-button" type="button" data-dismiss-price-kind="${kind}" data-dismiss-price-id="${escapeHtml(id)}" data-dismiss-price-event="${escapeHtml(event.id)}">Clear</button></div>`
    ))).join("");
}

document.addEventListener("click", event => {
  const button = event.target.closest?.("[data-dismiss-price-event]");
  if (!button || isEmployeeDashboard) return;
  const records = button.dataset.dismissPriceKind === "keg" ? kegPriceOverrides : priceOverrides;
  const record = records[button.dataset.dismissPriceId];
  if (!record) return;
  record.priceChangeAlerts = (record.priceChangeAlerts || []).map(item => item.id === button.dataset.dismissPriceEvent ? { ...item, dismissedAt: new Date().toISOString() } : item);
  if (button.dataset.dismissPriceKind === "keg") saveKegPriceOverrides(); else saveOverrides();
  renderDashboardOverview();
});

async function findSupplierMatches(mapping) {
  const response = await fetch("/api/vendor-sync", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resolveOnly: true, mapping }), signal: AbortSignal.timeout(30_000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Supplier matching is unavailable.");
  return result;
}

function storeSupplierMapping(mapping, match = null) {
  const name = mapping.displayName || mapping.productName;
  const id = mapping.kind === "keg" ? getKegPricingKey(name) : slugify(normalizeIngredientAlias(name));
  const records = mapping.kind === "keg" ? kegPriceOverrides : priceOverrides;
  const catalog = mapping.kind === "keg" ? getKegVendorCatalogProduct(name) : getVendorMapping(id);
  const knownOrderSku = catalog?.vendor === mapping.vendor && isRoughlyEqual(toNumber(catalog?.kegOz || catalog?.bottleOz), mapping.bottleOz)
    ? catalog.vendorSku || getOrderingSku(catalog) : "";
  const saved = { ...mapping, displayName: name, orderingSku: mapping.orderingSku || knownOrderSku || "",
    matchStatus: match ? "matched" : mapping.matchStatus || "pending", preferredSku: match?.sku || mapping.preferredSku || "", productName: match?.name || mapping.productName,
    matchedAt: match ? new Date().toISOString() : mapping.matchedAt || "" };
  saved.orderingStatus = saved.orderingSku ? "confirmed" : "needs-confirmation";
  const previous = records[id] || {};
  const update = { ...previous, vendorMapping: saved };
  if (match) {
    const kind = mapping.kind;
    update[kind === "keg" ? "kegOz" : "bottleOz"] = String(mapping.bottleOz);
    update[kind === "keg" ? "kegPrice" : "bottlePrice"] = String(match.price);
    update.updatedAt = new Date().toISOString();
    update.matchedSku = match.sku;
    records[id] = observePackagePrice(previous, update, { name, kind, source: "Provi" });
  } else records[id] = update;
  if (mapping.kind === "keg") saveKegPriceOverrides(); else saveOverrides();
  return saved;
}

async function mapAddedProduct({ name, vendor, bottleOz, kind }) {
  const id = kind === "keg" ? getKegPricingKey(name) : slugify(normalizeIngredientAlias(name));
  const existing = (kind === "keg" ? kegPriceOverrides : priceOverrides)[id]?.vendorMapping;
  const samePackage = existing?.vendor === vendor && isRoughlyEqual(existing.bottleOz, bottleOz);
  if (samePackage && existing.matchStatus === "matched" && (existing.orderingSku || vendor === "Bonbright")) return existing;
  const mapping = samePackage ? { ...existing } : createSupplierMapping({ name, vendor, bottleOz, kind });
  if (!mapping) return null;
  const pending = storeSupplierMapping(mapping);
  try {
    const result = await findSupplierMatches(mapping);
    if (result.automatic && result.candidates.length === 1) return storeSupplierMapping(mapping, result.candidates[0]);
  } catch { /* Preserve the selected distributor when its catalog is unavailable. */ }
  return pending;
}

const supplierMappingForm = document.querySelector("#supplier-mapping-form");
supplierMappingForm?.addEventListener("submit", async event => {
  event.preventDefault();
  if (isEmployeeDashboard) return;
  const values = new FormData(supplierMappingForm);
  const mapping = createSupplierMapping(Object.fromEntries(values));
  const status = document.querySelector("#supplier-mapping-status");
  const results = document.querySelector("#supplier-mapping-results");
  if (!mapping) { status.textContent = "Choose a supplier, product name, and positive package size."; return; }
  const button = supplierMappingForm.querySelector('button[type="submit"]');
  button.disabled = true;
  results.replaceChildren();
  storeSupplierMapping(mapping);
  status.textContent = "Supplier saved. Looking for the same product and package in Provi...";
  try {
    const result = await findSupplierMatches(mapping);
    const accept = match => {
      const saved = storeSupplierMapping(mapping, match);
      status.textContent = saved.orderingSku ? "Supplier, ordering item, and Provi price saved." : `Provi price saved. Confirm the ${saved.orderingSystem} item code to finish the ordering link.`;
      results.replaceChildren();
      ingredients = buildIngredientCatalog(getActiveRecipes());
      kegPricingItems = buildKegPricingCatalog(kegWallItems, getCurrentKegPricingTapItems());
      render();
    };
    if (result.automatic && result.candidates.length === 1) accept(result.candidates[0]);
    else {
      status.textContent = result.candidates.length ? "Choose the correct item. Similar names are not automatically linked." : "Supplier saved. No safe package match found; check the full brand name and package size.";
      result.candidates.forEach(match => {
        const choice = document.createElement("button");
        choice.type = "button"; choice.className = "ghost-button";
        choice.textContent = `${match.name} | ${match.size} | ${money(match.price)} | SKU ${match.sku}`;
        choice.addEventListener("click", () => accept(match));
        results.append(choice);
      });
    }
  } catch (error) { status.textContent = `Supplier saved; price match pending. ${error.message}`; }
  finally { button.disabled = false; }
});

mountTapPerformance(document.querySelector('#tap-performance'), () => kegWallItems.flatMap((item) => {
  const liveRow = getKegLiveRow(item);
  const resolution = getKegCanonicalResolution(item, liveRow);
  if (!resolution.operationallyVerified || !liveRow?.plu) return [];
  const product = liveRow.name || liveRow.tapProduct;
  const pricing = getKegWallPricing(item, getKegDisplayBrand(item, liveRow));
  return product && pricing.costPerOz > 0 ? [{ tapNumber: item.tapNumber, plu: liveRow.plu, product, costPerOz: pricing.costPerOz }] : [];
}));

mountProductDuplicator(document.querySelector("#product-duplicate"), {
  onCreated: ({ source, product, wall }) => {
    const kind = pmbCatalogProductKind(product);
    const sourceName = clean(source.name);
    const key = name => normalizeTitle(name).replace(/\s+[123]$/, "");
    const recipeMatches = kind === "recipe" ? getActiveRecipes().filter(item => key(item.title) === key(sourceName)) : [];
    const recipe = recipeMatches.length === 1 ? recipeMatches[0] : null;
    const existing = comingSoonItems.find(item => Number(item.plu) === Number(source.plu)) || {};
    const setupIssues = [];
    let inheritedMapping = null;
    if (kind === "recipe") {
      if (!recipe) setupIssues.push("Link one recipe to this copy; its source recipe is missing or ambiguous.");
      else setupIssues.push(...validateRecipeSetup(recipe, {
        inventory: inventoryItems,
        normalize: name => normalizeTitle(normalizeIngredientAlias(name)),
        mappingFor: (ingredient, item) => getVendorMapping(getResolvedIngredientId(ingredient)) || item.vendorProduct,
      }).issues);
    } else {
      const sourceKey = kind === "beer" ? getKegPricingKey(sourceName) : slugify(normalizeIngredientAlias(sourceName.replace(/\s+[123]$/, "")));
      const sourcePricing = (kind === "beer" ? kegPriceOverrides : priceOverrides)[sourceKey] || {};
      const mapping = sourcePricing.vendorMapping || existing.vendorMapping ||
        (kind === "beer" ? getKegVendorCatalogProduct(sourceName) : getVendorMapping(sourceKey));
      if (mapping) {
        inheritedMapping = storeSupplierMapping({
          ...mapping,
          kind: kind === "beer" ? "keg" : "ingredient",
          displayName: clean(product.name),
          sourcePlu: Number(source.plu),
          destinationPlu: Number(product.plu),
        });
        const destinationKey = kind === "beer" ? getKegPricingKey(product.name) : slugify(normalizeIngredientAlias(product.name));
        const records = kind === "beer" ? kegPriceOverrides : priceOverrides;
        const pricingFields = kind === "beer" ? ["kegOz", "kegCost"] : ["bottleOz", "bottlePrice"];
        for (const field of pricingFields) {
          if (sourcePricing[field] != null) records[destinationKey][field] = sourcePricing[field];
        }
        if (kind === "beer") saveKegPriceOverrides(); else saveOverrides();
        setupIssues.push(...supplierSetupIssues(inheritedMapping, {
          packageOz: sourcePricing.kegOz || sourcePricing.bottleOz || mapping.kegOz || mapping.bottleOz,
          packageCost: sourcePricing.kegCost || sourcePricing.bottlePrice || mapping.kegCost || mapping.bottlePrice,
        }));
      } else setupIssues.push("The source product needs a supplier mapping before this copy can be ordered.");
    }
    upsertComingSoonItem({
      ...existing,
      ...(recipe ? buildComingSoonItemFromRecipe(recipe) : {}),
      id: kind + ":" + product.plu,
      kind,
      name: clean(product.name),
      plu: Number(product.plu),
      cloneSourceName: sourceName,
      sourcePlu: Number(source.plu),
      vendorMapping: inheritedMapping || existing.vendorMapping || null,
      setupIssues,
      destinationWall: wall,
      wall,
      imageUrl: "/api/pmb-products?cloneImagePlu=" + product.plu,
      description: clean(product.tasting_notes).replace(/<[^>]*>/g, " "),
      pricePerOz: Number(product.price_per_unit) / 100,
      abvPercent: Number(product.abv) / 100,
      createdAt: new Date().toISOString(),
      replacedAt: "", replaceTapKey: "", pmbActiveAt: new Date().toISOString(),
    });
    render();
    return { setupIssues };
  },
});
