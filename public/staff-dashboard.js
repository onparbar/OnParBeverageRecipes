import { createRecipeGuide, initializeRecipeGuides } from "./recipe-guide.mjs";
import { parseSmartReceivingTranscript } from "./smart-receiving.mjs";
import { formatCalendarDate } from "./dashboard-formatters.mjs";
import { kegDestination } from "./keg-destination.mjs";
import { renderStaffReceiving } from "./staff-receiving-view.mjs";
import "./staff-resilience.mjs";

import {
  applyRehearsalReceipts,
  BOSS_DEMO_STEPS,
  buildRehearsalOrderTracking,
  normalizeBossDemoStep,
} from "./boss-demo.mjs";

const DEFAULT_BATCH_LABEL = "12 gallon keg";
const STAFF_MENU_ORDER = [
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
const STAFF_NEW_RECIPE_ORDER = [
  ["Bacardi Sunset", "Bacardi Sunset"],
  ["Whiskey Smash", "Whiskey Smash"],
  ["APPLE JACK (WHISKEY)", "Apple Jack (Whiskey)"],
  ["On Par Tee", "On Par Tee"],
];
const searchInput = document.querySelector("#staff-recipe-search");
const categoryFilter = document.querySelector("#staff-category-filter");
const statusPanel = document.querySelector("#staff-recipe-status");
const statsGrid = document.querySelector("#staff-stats-grid");
const recipeGrid = document.querySelector("#staff-recipe-grid");
const prepStatusPanel = document.querySelector("#staff-prep-status");
const prepSummary = document.querySelector("#staff-prep-summary");
const prepList = document.querySelector("#staff-prep-list");
const liquorStatusPanel = document.querySelector("#staff-liquor-status");
const liquorSummary = document.querySelector("#staff-liquor-summary");
const liquorList = document.querySelector("#staff-liquor-list");
const orderStatusPanel = document.querySelector("#staff-order-status");
const orderSummary = document.querySelector("#staff-order-summary");
const orderList = document.querySelector("#staff-order-list");
const smartReceivingTranscript = document.querySelector("#smart-receiving-transcript");
const smartReceivingName = document.querySelector("#smart-receiving-name");
const smartReceivingNote = document.querySelector("#smart-receiving-note");
const smartReceivingSpeak = document.querySelector("#smart-receiving-speak");
const smartReceivingReview = document.querySelector("#smart-receiving-review");
const smartReceivingApply = document.querySelector("#smart-receiving-apply");
const smartReceivingStatus = document.querySelector("#smart-receiving-status");
const smartReceivingReviewList = document.querySelector("#smart-receiving-review-list");
const tapSheetStatus = document.querySelector("#staff-tap-sheet-status");
const tapPrintWorkspace = document.querySelector("#staff-tap-print-workspace");
const recipeViewButtons = [...document.querySelectorAll("[data-staff-recipe-view]")];
const currentRecipeCount = document.querySelector("#staff-current-recipe-count");
const inactiveRecipeCount = document.querySelector("#staff-inactive-recipe-count");
const sectionTabButtons = [...document.querySelectorAll("[data-staff-section-tab]")];
const sectionPanels = [...document.querySelectorAll("main > [role='tabpanel']")];
const overviewTargets = [...document.querySelectorAll("[data-staff-section-target]")];
const overviewWeek = document.querySelector("#staff-overview-week");
const overviewPrepValue = document.querySelector("#staff-overview-prep-value");
const overviewPrepDetail = document.querySelector("#staff-overview-prep-detail");
const overviewLiquorValue = document.querySelector("#staff-overview-liquor-value");
const overviewLiquorDetail = document.querySelector("#staff-overview-liquor-detail");
const overviewOrderValue = document.querySelector("#staff-overview-order-value");
const overviewOrderDetail = document.querySelector("#staff-overview-order-detail");
const overviewRecipeValue = document.querySelector("#staff-overview-recipe-value");
const overviewRecipeDetail = document.querySelector("#staff-overview-recipe-detail");
const overviewRetryButton = document.querySelector("#staff-overview-retry");

let recipes = [];
let activeRecipeView = "current";
let prepPlan = {
  available: false,
  generatedAt: "",
  items: [],
  liquorRefills: [],
  completedCount: 0,
  totalCount: 0,
  liquorRefillCompletedCount: 0,
  liquorRefillTotalCount: 0,
};
let orderTracking = { available: false, generatedAt: "", vendors: [], itemCount: 0, receivedCount: 0, notReceivedCount: 0 };
let tapSheets = { available: false, updatedAt: "", onDeckAvailable: false, walls: [] };
let activeTapSheetWall = "main";
let smartReceivingProposal = null;
let smartReceivingRecognition = null;
let staffPrepDrafts = new Map();
let staffPrepBatchName = "";
let staffPrepBatchSaving = false;
let staffPrepBatchViews = [];
let recipesLoaded = false;
let recipesAvailable = false;
let prepPlanLoaded = false;
let orderTrackingLoaded = false;
let tapSheetsLoaded = false;
let staffSectionRefreshRunning = false;
let refillRefreshRunning = false;
const STAFF_FETCH_TIMEOUT_MS = 8000;

initStaffRecipes();

async function fetchStaffResource(input, options = {}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), STAFF_FETCH_TIMEOUT_MS);
  try {
    return await fetch(input, { ...options, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("The staff dashboard took too long to respond. Reload to try again.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function initStaffRecipes() {
  try {
    const sessionResponse = await fetchStaffResource("/api/session", {
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    const session = await parseJsonResponse(sessionResponse);
    if (sessionResponse.status === 401) {
      window.location.replace("/login?next=/staff");
      return;
    }
    if (!sessionResponse.ok) throw new Error("Couldn’t check your sign-in. Check your connection and try again.");
    if (!["employee", "owner"].includes(session.role)) {
      throw new Error("Couldn’t verify staff access. Reload to try again.");
    }

    staffPrepBatchName = clean(session.name || session.user?.name);

    bindStaffSectionEvents();
    applyStaffDemoContext();

    // Access comes from the authenticated session and staff-only API permissions,
    // not browser history. Never inspect or clear saved owner edits on this page.
    bindStaffRecipeEvents();
    overviewRetryButton?.addEventListener("click", refreshStaffSections);
    await refreshStaffSections();
  } catch (error) {
    statusPanel.textContent = error?.message || "Recipes could not be loaded.";
    statusPanel.dataset.state = "error";
    prepStatusPanel.dataset.state = "error";
    prepStatusPanel.textContent = "The weekly prep checklist could not be loaded.";
    prepList.setAttribute("aria-busy", "false");
    prepList.replaceChildren(createEmptyState("Ask a manager to check the dashboard service."));
    orderStatusPanel.dataset.state = "error";
    orderStatusPanel.textContent = "The weekly delivery checklist could not be loaded.";
    if (tapSheetStatus) {
      tapSheetStatus.dataset.state = "error";
      tapSheetStatus.textContent = "Tap sheets could not be loaded.";
    }
    orderList.setAttribute("aria-busy", "false");
    orderList.replaceChildren(createEmptyState("Ask a manager to check the dashboard service."));
    recipeGrid.setAttribute("aria-busy", "false");
    recipeGrid.replaceChildren(createEmptyState("Recipe data is unavailable. Ask a manager to check the dashboard service."));
    if (overviewWeek) overviewWeek.textContent = error?.message || "This week's plan could not be loaded. Reload to try again.";
    if (overviewRetryButton) {
      overviewRetryButton.removeEventListener("click", refreshStaffSections);
      overviewRetryButton.hidden = false;
      overviewRetryButton.disabled = false;
      overviewRetryButton.addEventListener("click", () => window.location.reload(), { once: true });
    }
    if (overviewPrepValue) overviewPrepValue.textContent = "—";
    if (overviewPrepDetail) overviewPrepDetail.textContent = "Unavailable";
    if (overviewLiquorValue) overviewLiquorValue.textContent = "—";
    if (overviewLiquorDetail) overviewLiquorDetail.textContent = "Unavailable";
    if (overviewOrderValue) overviewOrderValue.textContent = "—";
    if (overviewOrderDetail) overviewOrderDetail.textContent = "Unavailable";
    if (overviewRecipeValue) overviewRecipeValue.textContent = "—";
    if (overviewRecipeDetail) overviewRecipeDetail.textContent = "Unavailable";
  }
}

async function refreshStaffSections() {
  if (staffSectionRefreshRunning) return;
  staffSectionRefreshRunning = true;
  updateStaffRetryState();
  await Promise.allSettled([
    loadStaffRecipeSection(),
    loadStaffPrepSection(),
    loadStaffOrderSection(),
    loadStaffTapSheetSection(),
  ]);
  staffSectionRefreshRunning = false;
  updateStaffRetryState();
}

async function loadStaffRecipeSection() {
  const [activeCsvResult, newCsvResult, sharedLoadResult] = await Promise.allSettled([
    fetchStaffRecipeCsv("active"),
    fetchStaffRecipeCsv("new"),
    fetchSharedRecipeUpdates(),
  ]);
  recipesLoaded = true;
  recipesAvailable = activeCsvResult.status === "fulfilled" && newCsvResult.status === "fulfilled";
  const sharedResult = sharedLoadResult.status === "fulfilled"
    ? sharedLoadResult.value
    : { available: false, recipes: null };
  recipes = recipesAvailable
    ? buildRecipeCollection(activeCsvResult.value, newCsvResult.value, sharedResult.recipes)
    : [];
  populateCategoryFilter();
  renderStaffRecipes();
  statusPanel.textContent = recipesAvailable
    ? (sharedResult.available
      ? ""
      : "Core recipes are available. Shared recipe updates could not be checked right now.")
    : "Recipes could not be loaded.";
  if (recipesAvailable) delete statusPanel.dataset.state;
  else statusPanel.dataset.state = "error";
  updateStaffRetryState();
}

async function loadStaffPrepSection() {
  try {
    const nextPlan = await fetchStaffPrepPlan();
    if (nextPlan.available || !prepPlan.available) prepPlan = nextPlan;
  } catch (error) {
    if (!prepPlan.available) {
      prepPlan = {
        ...prepPlan,
        available: false,
        message: error?.message || "The weekly prep checklist could not be loaded.",
      };
    }
  } finally {
    prepPlanLoaded = true;
    renderStaffOverview();
    renderStaffPrepPlan();
    updateStaffRetryState();
  }
}

async function loadStaffOrderSection() {
  try {
    const nextTracking = await fetchWeeklyOrderTracking();
    if (nextTracking.available || !orderTracking.available) orderTracking = nextTracking;
  } catch (error) {
    if (!orderTracking.available) {
      orderTracking = {
        ...orderTracking,
        available: false,
        message: error?.message || "The weekly delivery checklist could not be loaded.",
      };
    }
  } finally {
    orderTrackingLoaded = true;
    renderStaffOverview();
    renderWeeklyOrderTracking();
    updateStaffRetryState();
  }
}

async function loadStaffTapSheetSection() {
  const nextTapSheets = await fetchStaffTapSheets();
  tapSheetsLoaded = true;
  if (nextTapSheets.available || !tapSheets.available) tapSheets = nextTapSheets;
  renderStaffTapSheets();
  updateStaffRetryState();
}

function isRetryableStaffMessage(value) {
  return /unavailable|too long|reload|could not|failed/i.test(clean(value));
}

function updateStaffRetryState() {
  if (!overviewRetryButton) return;
  const hasRetryableFailure = (recipesLoaded && !recipesAvailable)
    || (prepPlanLoaded && !prepPlan.available && isRetryableStaffMessage(prepPlan.message))
    || (orderTrackingLoaded && !orderTracking.available && isRetryableStaffMessage(orderTracking.message))
    || (tapSheetsLoaded && !tapSheets.available && isRetryableStaffMessage(tapSheets.message));
  overviewRetryButton.hidden = !hasRetryableFailure && !staffSectionRefreshRunning;
  overviewRetryButton.disabled = staffSectionRefreshRunning;
  overviewRetryButton.textContent = staffSectionRefreshRunning ? "Refreshing..." : "Retry";
}

async function fetchStaffRecipeCsv(set) {
  const response = await fetchStaffResource(`/api/recipe-data?set=${encodeURIComponent(set)}`, {
    cache: "no-store",
    credentials: "same-origin",
    headers: { Accept: "text/csv" },
  });
  if (!response.ok) throw new Error("Recipe data could not be loaded.");
  return response.text();
}

async function fetchSharedRecipeUpdates() {
  try {
    const response = await fetchStaffResource("/api/recipe-data?set=shared", {
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    const result = await parseJsonResponse(response);
    if (!response.ok || !result?.recipes) return { available: false, recipes: null };
    return { available: true, recipes: result.recipes };
  } catch {
    return { available: false, recipes: null };
  }
}

function isStaffRehearsalMode() {
  return new URLSearchParams(window.location.search).get("rehearsal") === "1";
}

if (isStaffRehearsalMode()) {
  const banner = document.querySelector("#staff-rehearsal-banner");
  if (banner) banner.hidden = false;
  document.body.classList.add("staff-rehearsal-mode");
  const params = new URLSearchParams(window.location.search);
  if (params.get("demo") === "1") {
    document.body.classList.add("staff-boss-demo-mode");
    const stepIndex = normalizeBossDemoStep(params.get("demoStep"));
    const step = BOSS_DEMO_STEPS[stepIndex];
    const title = document.querySelector("#staff-rehearsal-title");
    const description = document.querySelector("#staff-rehearsal-description");
    const progress = document.querySelector("#staff-demo-progress");
    const reset = document.querySelector("#staff-demo-reset");
    const next = document.querySelector("#staff-demo-next");
    if (title) title.textContent = "Rehearsal · Staff workflow";
    if (description) description.textContent = "Try the saved Weekly Plan. Every change stays in this browser tab.";
    if (progress) {
      progress.hidden = false;
      progress.textContent = `Demo ${stepIndex + 1} of ${BOSS_DEMO_STEPS.length} · ${step.label}`;
    }
    if (reset) {
      reset.hidden = false;
      reset.href = `/staff?rehearsal=1&demo=1&section=${encodeURIComponent(params.get("section") || "overview")}&demoStep=${stepIndex}`;
    }
    if (next && step.id === "receiving") {
      next.hidden = false;
      next.textContent = "Next: Staff prep";
      next.href = "/staff?rehearsal=1&demo=1&section=prep&demoStep=5";
    } else if (next && step.id === "prep") {
      next.hidden = false;
      next.textContent = "Next: Finish";
      next.href = "/staff?rehearsal=1&demo=1&section=overview&demoStep=6";
    }
    const prepHelp = document.querySelector("#staff-prep-help");
    const liquorHelp = document.querySelector("#staff-liquor-help");
    const orderHelp = document.querySelector("#staff-order-help");
    if (prepHelp) prepHelp.textContent = "Select completed cocktails and save the rehearsal batch under your signed-in name.";
    if (liquorHelp) liquorHelp.textContent = "Enter the bottles actually added, select the refills, and save the rehearsal batch.";
    if (orderHelp) orderHelp.textContent = "Try a full delivery or an exception. Reloading resets this rehearsal checklist.";
  }
  const liveFetch = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const method = clean(options.method || (typeof input === "object" ? input?.method : "GET")).toUpperCase();
    const inputUrl = typeof input === "string" ? input : input?.url || "";
    const pathname = new URL(inputUrl, window.location.origin).pathname;
    if (!["GET", "HEAD"].includes(method) && pathname.startsWith("/api/")) {
      return Promise.resolve(new Response(JSON.stringify({
        error: "Staff Rehearsal does not save live changes.",
        code: "STAFF_REHEARSAL_READ_ONLY",
      }), {
        status: 409,
        headers: { "Content-Type": "application/json" },
      }));
    }
    return liveFetch(input, options);
  };
}

// A staff device may stay on the refill list while a manager edits the order.
async function refreshVisibleRefills() {
  const ready = () => !document.hidden && !staffSectionRefreshRunning && !staffPrepBatchSaving
    && !staffPrepDrafts.size && prepPlanLoaded && !isStaffRehearsalMode()
    && sectionPanels.some(panel => panel.id === "staff-liquor-panel" && !panel.hidden)
    && !liquorList.contains(document.activeElement)
    && ![...liquorList.querySelectorAll('input[type="number"]')].some(input => input.value !== input.defaultValue);
  if (refillRefreshRunning || !ready()) return;
  refillRefreshRunning = true;
  const prior = prepPlan;
  try {
    const next = await fetchStaffPrepPlan(prior);
    if (!next.available || next === prior || prepPlan !== prior || !ready()) return;
    if (prior.generatedAt === next.generatedAt && JSON.stringify(prior.liquorRefills) === JSON.stringify(next.liquorRefills)) {
      prior.stateRevision = next.stateRevision;
      return;
    }
    prepPlan = next;
    renderStaffPrepPlan();
    renderStaffOverview();
  } finally {
    refillRefreshRunning = false;
  }
}

async function fetchStaffPrepPlan(prior) {
  try {
    const response = await fetchStaffResource(isStaffRehearsalMode()
      ? "/api/staff-prep-plan?rehearsal=1"
      : prior?.stateRevision ? `/api/staff-prep-plan?revision=${prior.stateRevision}` : "/api/staff-prep-plan", {
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "The weekly prep checklist is unavailable.");
    if (prior && result?.unchanged === true) return prior;
    return {
      stateRevision: number(result?.stateRevision),
      available: result?.available === true,
      generatedAt: clean(result?.generatedAt),
      items: Array.isArray(result?.items) ? result.items : [],
      liquorRefills: Array.isArray(result?.liquorRefills) ? result.liquorRefills : [],
      completedCount: number(result?.completedCount),
      totalCount: number(result?.totalCount),
      liquorRefillCompletedCount: number(result?.liquorRefillCompletedCount),
      liquorRefillTotalCount: number(result?.liquorRefillTotalCount),
      message: clean(result?.message),
    };
  } catch (error) {
    return {
      available: false,
      generatedAt: "",
      items: [],
      liquorRefills: [],
      completedCount: 0,
      totalCount: 0,
      liquorRefillCompletedCount: 0,
      liquorRefillTotalCount: 0,
      message: error?.message || "The weekly prep checklist is unavailable.",
    };
  }
}

async function fetchWeeklyOrderTracking() {
  try {
    const response = await fetchStaffResource("/api/weekly-order-tracking", {
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "The delivery checklist is unavailable.");
    const tracking = normalizeOrderTracking(result);
    return isStaffRehearsalMode() ? buildRehearsalOrderTracking(tracking) : tracking;
  } catch (error) {
    return {
      available: false,
      generatedAt: "",
      vendors: [],
      itemCount: 0,
      receivedCount: 0,
      notReceivedCount: 0,
      message: error?.message || "The delivery checklist is unavailable.",
    };
  }
}

async function fetchStaffTapSheets() {
  try {
    const response = await fetchStaffResource("/api/staff-tap-sheets", {
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) throw new Error(result?.error || "Tap sheets are unavailable.");
    return {
      available: result?.available === true,
      updatedAt: clean(result?.updatedAt),
      onDeckAvailable: result?.onDeckAvailable === true,
      walls: Array.isArray(result?.walls) ? result.walls : [],
      message: clean(result?.message),
    };
  } catch (error) {
    return { available: false, updatedAt: "", onDeckAvailable: false, walls: [], message: error?.message || "Tap sheets are unavailable." };
  }
}

function escapeTapSheetHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderStaffTapSheetPage(wall) {
  return `
    <article class="tap-sheet-page${wall.key === activeTapSheetWall ? " is-print-target" : ""}" data-staff-tap-sheet="${escapeTapSheetHtml(wall.key)}"${wall.key === activeTapSheetWall ? "" : " hidden"}>
      <header class="tap-sheet-header">
        <div><span>On Par</span><h2>${escapeTapSheetHtml(wall.label)} Wall Taps</h2></div>
        <strong>${wall.items.length} taps</strong>
      </header>
      <div class="tap-sheet-column-headings" aria-hidden="true"><span>Tap</span><span>Current</span><span>On Deck</span><span>Tap</span><span>Current</span><span>On Deck</span></div>
      <div class="tap-sheet-grid">
        ${wall.items.map((item) => `<div class="tap-sheet-row"><strong>${item.tapNumber}</strong><span>${escapeTapSheetHtml(item.product)}</span><span>${item.onDeck === null ? "Unavailable" : (escapeTapSheetHtml(item.onDeck) || "—")}</span></div>`).join("")}
      </div>
      <footer>Current and On Deck tap list · ${escapeTapSheetHtml(new Date().toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }))}</footer>
    </article>
  `;
}

function renderStaffTapSheets() {
  if (!tapPrintWorkspace || !tapSheetStatus) return;
  if (!tapSheets.available || !tapSheets.walls.length) {
    tapSheetStatus.textContent = tapSheets.message || "Tap sheets are unavailable.";
    tapPrintWorkspace.replaceChildren();
    tapPrintWorkspace.setAttribute("aria-busy", "false");
    return;
  }
  if (!tapSheets.walls.some((wall) => wall.key === activeTapSheetWall)) activeTapSheetWall = tapSheets.walls[0].key;
  tapSheetStatus.textContent = tapSheets.updatedAt ? `Updated ${new Date(tapSheets.updatedAt).toLocaleString()}` : "Current tap sheets";
  tapPrintWorkspace.innerHTML = `
    <section class="tap-print-workspace">
      <div class="tap-print-toolbar">
        <div class="tap-print-wall-tabs" role="tablist" aria-label="Tap wall">
          ${tapSheets.walls.map((wall) => `<button class="${wall.key === activeTapSheetWall ? "is-active" : ""}" type="button" data-staff-tap-wall="${escapeTapSheetHtml(wall.key)}">${escapeTapSheetHtml(wall.label)}</button>`).join("")}
        </div>
        <button class="primary-button" type="button" data-staff-print-taps>Print</button>
      </div>
      <div class="tap-sheet-preview">${tapSheets.walls.map(renderStaffTapSheetPage).join("")}</div>
    </section>
  `;
  tapPrintWorkspace.setAttribute("aria-busy", "false");
}

function printStaffTapSheet() {
  document.body.classList.add("tap-sheet-printing");
  window.addEventListener("afterprint", () => document.body.classList.remove("tap-sheet-printing"), { once: true });
  window.print();
}

function normalizeOrderTracking(result = {}) {
  return {
    available: result?.available === true,
    generatedAt: clean(result?.generatedAt),
    vendors: Array.isArray(result?.vendors) ? result.vendors : [],
    itemCount: number(result?.itemCount),
    receivedCount: number(result?.receivedCount),
    notReceivedCount: number(result?.notReceivedCount),
    message: clean(result?.message),
  };
}

function renderWeeklyOrderTracking() {
  orderList.replaceChildren();
  orderList.setAttribute("aria-busy", "false");
  if (!orderTracking.available) {
    orderStatusPanel.dataset.state = "error";
    orderStatusPanel.textContent = orderTracking.message || "A manager has not published this week's order plan yet.";
    orderSummary.textContent = "";
    orderList.append(createEmptyState("There are no current delivery assignments."));
    return;
  }

  delete orderStatusPanel.dataset.state;
  orderStatusPanel.textContent = isStaffRehearsalMode()
    ? "Rehearsal copy of the current delivery plan. Live delivery records are unchanged."
    : orderTracking.generatedAt
    ? formatPlanWeek(orderTracking.generatedAt)
    : "";
  orderSummary.textContent = orderTracking.itemCount
    ? `${formatNumber(orderTracking.receivedCount)} fully received · ${formatNumber(orderTracking.notReceivedCount)} short or missing · ${formatNumber(orderTracking.itemCount)} total items`
    : "No vendor deliveries are on this week's plan.";
  if (!orderTracking.vendors.length) {
    orderList.append(createEmptyState("Nothing is scheduled for delivery from the current weekly plan."));
    return;
  }

  renderStaffReceiving({ root: orderList, tracking: orderTracking, saveReceipts: saveStaffChecklistReceipts });
}

async function saveStaffChecklistReceipts(vendor, receipts) {
  if (isStaffRehearsalMode()) {
    orderTracking = applyRehearsalReceipts(orderTracking, {
      vendorId: vendor.id, receipts, handledBy: clean(smartReceivingName?.value) || "Staff rehearsal",
      note: vendor.deliveryNote || "",
    });
    renderStaffOverview();
    return { tracking: orderTracking, warning: "Saved in rehearsal only. Live deliveries are unchanged." };
  }
  const response = await fetch("/api/weekly-order-tracking", {
    method: "POST", credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "set-selected-receipts", generatedAt: orderTracking.generatedAt,
      vendorId: vendor.id, receipts, confirmed: true,
      handledBy: clean(smartReceivingName?.value), note: vendor.deliveryNote || "",
    }),
  });
  const result = await parseJsonResponse(response);
  if (!response.ok || result.available !== true) throw new Error(result?.error || "The delivery update could not be saved.");
  orderTracking = normalizeOrderTracking(result);
  orderSummary.textContent = `${formatNumber(orderTracking.receivedCount)} fully received / ${formatNumber(orderTracking.notReceivedCount)} short or missing / ${formatNumber(orderTracking.itemCount)} total items`;
  renderStaffOverview();
  return { tracking: orderTracking, warning: clean(result.inventoryUpdate?.warning) };
}

function setSmartReceivingStatus(message, state = "") {
  if (!smartReceivingStatus) return;
  smartReceivingStatus.textContent = message;
  if (state) smartReceivingStatus.dataset.state = state;
  else delete smartReceivingStatus.dataset.state;
}

function clearSmartReceivingProposal() {
  smartReceivingProposal = null;
  if (smartReceivingApply) smartReceivingApply.disabled = true;
  smartReceivingReviewList?.replaceChildren();
}

function renderSmartReceivingProposal(proposal) {
  if (!smartReceivingReviewList) return;
  smartReceivingReviewList.replaceChildren();
  const list = document.createElement("ul");
  const exceptions = proposal.lines.filter((line) => line.status !== "received");
  exceptions.forEach((line) => {
    const row = document.createElement("li");
    row.dataset.state = line.status === "extra" ? "extra" : "short";
    const name = document.createElement("strong");
    name.textContent = proposal.batches?.length > 1 ? `${line.vendor}: ${line.name}` : line.name;
    const controls = document.createElement("span");
    controls.className = "smart-receiving__review-controls";
    const quantity = document.createElement("input");
    quantity.type = "number";
    quantity.min = "0";
    quantity.max = "9999";
    quantity.step = "1";
    quantity.value = String(line.receivedQuantity);
    quantity.setAttribute("aria-label", `Quantity received for ${line.name}`);
    const reason = document.createElement("select");
    reason.setAttribute("aria-label", `Delivery result for ${line.name}`);
    [["short", "Short"], ["out-of-stock", "Out of stock"], ["rejected", "Rejected"], ["extra", "Extra"], ["received", "Received"]].forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      option.selected = line.reason === value || (line.reason === "missing" && value === "short");
      reason.append(option);
    });
    const update = () => {
      line.receivedQuantity = Math.max(0, Math.round(number(quantity.value)));
      line.reason = reason.value;
      line.status = line.receivedQuantity > line.quantity ? "extra"
        : line.reason === "rejected" && line.receivedQuantity === 0 ? "rejected"
          : line.receivedQuantity >= line.quantity ? "received"
            : line.receivedQuantity > 0 ? "partial" : "not-received";
      row.dataset.state = line.status === "extra" ? "extra" : "short";
    };
    quantity.addEventListener("input", update);
    reason.addEventListener("change", update);
    controls.append(quantity, reason);
    row.append(name, controls);
    list.append(row);
  });
  if (exceptions.length) smartReceivingReviewList.append(list);
  const receivedCount = proposal.lines.length - exceptions.length;
  if (receivedCount) {
    const received = document.createElement("details");
    received.className = "smart-receiving__received";
    const summary = document.createElement("summary");
    summary.textContent = `${formatNumber(receivedCount)} received as ordered`;
    const names = document.createElement("p");
    names.textContent = proposal.lines
      .filter((line) => line.status === "received")
      .map((line) => proposal.batches?.length > 1 ? `${line.vendor}: ${line.name}` : line.name)
      .join(", ");
    received.append(summary, names);
    smartReceivingReviewList.append(received);
  }
}

function reviewSmartReceivingTranscript() {
  clearSmartReceivingProposal();
  const result = parseSmartReceivingTranscript(smartReceivingTranscript?.value, orderTracking);
  if (result.status !== "ready") {
    setSmartReceivingStatus(result.question, "error");
    return;
  }
  smartReceivingProposal = result.proposal;
  if (result.proposal.note && smartReceivingNote) {
    smartReceivingNote.value = [clean(smartReceivingNote.value), result.proposal.note].filter(Boolean).join("; ");
  }
  renderSmartReceivingProposal(result.proposal);
  smartReceivingApply.disabled = false;
  const shortCount = result.proposal.lines.filter((line) => line.status !== "received").length;
  setSmartReceivingStatus(`${result.proposal.vendor}: ${formatNumber(result.proposal.lines.length)} lines ready to review${shortCount ? `, ${formatNumber(shortCount)} short or missing` : ""}.`);
}

function updateSmartReceivingSpeakButton(listening) {
  if (!smartReceivingSpeak) return;
  smartReceivingSpeak.textContent = listening ? "Stop" : "Speak";
  smartReceivingSpeak.setAttribute("aria-pressed", listening ? "true" : "false");
}

function startSmartReceivingSpeech() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition || !smartReceivingTranscript) return;
  const recognition = new Recognition();
  const startingText = clean(smartReceivingTranscript.value);
  smartReceivingRecognition = recognition;
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.onstart = () => updateSmartReceivingSpeakButton(true);
  recognition.onresult = (event) => {
    const finalPhrases = [];
    const interimPhrases = [];
    for (let index = 0; index < event.results.length; index += 1) {
      const phrase = clean(event.results[index]?.[0]?.transcript);
      if (!phrase) continue;
      if (event.results[index].isFinal) finalPhrases.push(phrase);
      else interimPhrases.push(phrase);
    }
    smartReceivingTranscript.value = [startingText, ...finalPhrases, ...interimPhrases].filter(Boolean).join(" ");
    clearSmartReceivingProposal();
  };
  recognition.onerror = () => {
    smartReceivingRecognition = null;
    updateSmartReceivingSpeakButton(false);
    setSmartReceivingStatus("Speech could not be captured. Type the delivery update instead.", "error");
  };
  recognition.onend = () => {
    smartReceivingRecognition = null;
    updateSmartReceivingSpeakButton(false);
    if (clean(smartReceivingTranscript.value)) reviewSmartReceivingTranscript();
  };
  recognition.start();
}

async function applySmartReceivingProposal() {
  if (!smartReceivingProposal || !smartReceivingApply) return;
  const handledBy = clean(smartReceivingName?.value);
  if (!handledBy) {
    setSmartReceivingStatus("Enter your name before applying the delivery.", "error");
    smartReceivingName?.focus();
    return;
  }
  const receiptBatches = Array.isArray(smartReceivingProposal.batches) && smartReceivingProposal.batches.length
    ? smartReceivingProposal.batches
    : [{
      generatedAt: smartReceivingProposal.generatedAt,
      vendorId: smartReceivingProposal.vendorId,
      vendor: smartReceivingProposal.vendor,
      lines: smartReceivingProposal.lines,
    }];
  if (isStaffRehearsalMode()) {
    let savedLineCount = 0;
    receiptBatches.forEach((batch) => {
      orderTracking = applyRehearsalReceipts(orderTracking, {
        vendorId: batch.vendorId,
        handledBy,
        receipts: batch.lines.map((line) => ({
          itemId: line.itemId,
          status: line.status,
          receivedQuantity: line.receivedQuantity,
          reason: line.reason,
        })),
        note: clean(smartReceivingNote?.value),
      });
      savedLineCount += batch.lines.length;
    });
    smartReceivingTranscript.value = "";
    if (smartReceivingNote) smartReceivingNote.value = "";
    clearSmartReceivingProposal();
    renderWeeklyOrderTracking();
    renderStaffOverview();
    setSmartReceivingStatus(`${formatNumber(savedLineCount)} delivery lines applied in rehearsal. Live deliveries are unchanged.`);
    return;
  }
  smartReceivingApply.disabled = true;
  smartReceivingReview.disabled = true;
  smartReceivingSpeak.disabled = true;
  setSmartReceivingStatus(`Saving ${receiptBatches.length === 1 ? "reviewed delivery" : `${formatNumber(receiptBatches.length)} reviewed deliveries`}...`);
  try {
    let result = null;
    const inventoryWarnings = [];
    let savedLineCount = 0;
    for (const batch of receiptBatches) {
      const response = await fetch("/api/weekly-order-tracking", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set-receipts",
          generatedAt: batch.generatedAt,
          vendorId: batch.vendorId,
          handledBy,
          confirmed: true,
          receipts: batch.lines.map((line) => ({
            itemId: line.itemId,
            status: line.status,
            receivedQuantity: line.receivedQuantity,
            reason: line.reason,
          })),
          note: clean(smartReceivingNote?.value),
        }),
      });
      result = await parseJsonResponse(response);
      if (!response.ok) throw new Error(`${batch.vendor}: ${result?.error || "The reviewed delivery could not be saved."}`);
      if (result?.inventoryUpdate?.warning) inventoryWarnings.push(result.inventoryUpdate.warning);
      savedLineCount += batch.lines.length;
    }
    orderTracking = normalizeOrderTracking(result);
    smartReceivingTranscript.value = "";
    if (smartReceivingNote) smartReceivingNote.value = "";
    clearSmartReceivingProposal();
    renderWeeklyOrderTracking();
    renderStaffOverview();
    const inventoryMessage = inventoryWarnings.length
      ? inventoryWarnings.join(" ")
      : result?.inventoryUpdate ? " Cabinet inventory updated." : "";
    setSmartReceivingStatus(`${formatNumber(savedLineCount)} delivery lines saved.${inventoryMessage}`, inventoryWarnings.length ? "error" : "");
  } catch (error) {
    smartReceivingApply.disabled = false;
    setSmartReceivingStatus(error?.message || "The reviewed delivery could not be saved.", "error");
  } finally {
    smartReceivingReview.disabled = false;
    smartReceivingSpeak.disabled = false;
  }
}

function bindSmartReceivingEvents() {
  if (!smartReceivingTranscript) return;
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition && smartReceivingSpeak) {
    smartReceivingSpeak.disabled = true;
    smartReceivingSpeak.title = "Speech recognition is unavailable in this browser.";
  }
  smartReceivingTranscript.addEventListener("input", clearSmartReceivingProposal);
  smartReceivingReview?.addEventListener("click", reviewSmartReceivingTranscript);
  smartReceivingApply?.addEventListener("click", applySmartReceivingProposal);
  smartReceivingSpeak?.addEventListener("click", () => {
    if (smartReceivingRecognition) smartReceivingRecognition.stop();
    else startSmartReceivingSpeech();
  });
}

function renderStaffPrepPlan() {
  const completedOpen = {
    cocktail: Boolean(prepList.querySelector(".staff-completed-group[open]")),
    liquor: Boolean(liquorList.querySelector(".staff-completed-group[open]")),
  };
  staffPrepBatchViews = [];
  prepList.replaceChildren();
  liquorList.replaceChildren();
  prepList.setAttribute("aria-busy", "false");
  liquorList.setAttribute("aria-busy", "false");
  if (!prepPlan.available) {
    prepStatusPanel.dataset.state = "error";
    liquorStatusPanel.dataset.state = "error";
    prepStatusPanel.textContent = prepPlan.message || "A manager has not published this week's cocktail prep plan yet.";
    liquorStatusPanel.textContent = prepPlan.message || "A manager has not published this week's liquor plan yet.";
    prepSummary.textContent = "";
    liquorSummary.textContent = "";
    prepList.append(createEmptyState("There are no current cocktail prep assignments to check off."));
    liquorList.append(createEmptyState("There are no current liquor keg assignments to check off."));
    return;
  }

  delete prepStatusPanel.dataset.state;
  delete liquorStatusPanel.dataset.state;
  const planMessage = prepPlan.generatedAt
    ? formatPlanWeek(prepPlan.generatedAt)
    : "";
  prepStatusPanel.textContent = planMessage;
  liquorStatusPanel.textContent = planMessage;
  const liquorRefills = Array.isArray(prepPlan.liquorRefills) ? prepPlan.liquorRefills : [];
  // A quantity change can keep the same tap ID. Do not reuse an old bottle count.
  const plannedBottles = new Map(liquorRefills.map(item => [item.id, item.quantity]));
  for (const [id, draft] of staffPrepDrafts) {
    if (draft.expectedQuantity !== undefined && draft.expectedQuantity !== plannedBottles.get(id)) {
      staffPrepDrafts.delete(id);
    }
  }
  prepSummary.textContent = prepPlan.totalCount
    ? `${formatNumber(prepPlan.completedCount)} of ${formatNumber(prepPlan.totalCount)} prepared`
    : "No cocktails to make this week.";
  liquorSummary.textContent = prepPlan.liquorRefillTotalCount
    ? `${formatNumber(prepPlan.liquorRefillCompletedCount)} of ${formatNumber(prepPlan.liquorRefillTotalCount)} added`
    : "No liquor to add this week.";

  if (prepPlan.items.length) {
    appendStaffPrepGroups(prepList, prepPlan.items, "cocktail", completedOpen.cocktail);
  } else {
    prepList.append(createEmptyState("No cocktails need to be made this week."));
  }
  if (liquorRefills.length) {
    appendStaffPrepGroups(liquorList, liquorRefills, "liquor-refill", completedOpen.liquor);
  } else {
    liquorList.append(createEmptyState("No liquor needs to be added to kegs this week."));
  }
  updateStaffPrepBatchControls();
  initializeRecipeGuides(prepList);
}

function appendStaffPrepGroups(root, items, kind, completedOpen) {
  const pending = items.filter((item) => !item.completed);
  const completed = items.filter((item) => item.completed);
  root.append(createStaffPrepBatchControls(kind));
  pending.forEach((item) => root.append(createStaffPrepItem(item)));
  if (!pending.length) root.append(createEmptyState(kind === "cocktail"
    ? "All cocktails are prepared." : "All liquor refills are complete."));
  if (!completed.length) return;
  const group = document.createElement("details");
  group.className = "staff-completed-group";
  group.open = completedOpen || completed.some((item) => staffPrepDrafts.has(item.id));
  const summary = document.createElement("summary");
  summary.textContent = `Completed (${completed.length})`;
  group.append(summary);
  completed.forEach((item) => group.append(createStaffPrepItem(item)));
  root.append(group);
}

function getStaffPrepDraftsForKind(kind) {
  const items = kind === "liquor-refill" ? prepPlan.liquorRefills : prepPlan.items;
  const itemIds = new Set((Array.isArray(items) ? items : []).map((item) => item.id));
  return [...staffPrepDrafts.values()].filter((update) => itemIds.has(update.itemId));
}

function createStaffPrepBatchControls(kind = "cocktail") {
  const form = document.createElement("form");
  form.className = "staff-prep-batch";
  form.dataset.staffPrepBatchKind = kind;

  const copy = document.createElement("div");
  copy.className = "staff-prep-batch__copy";
  const title = document.createElement("strong");
  title.textContent = "Save completed work";
  const hint = document.createElement("span");
  hint.textContent = "Select completed items below.";
  copy.append(title, hint);

  const completedBy = document.createElement("p");
  completedBy.className = "staff-prep-name-field";
  completedBy.textContent = staffPrepBatchName
    ? `Completed by ${staffPrepBatchName}`
    : "Completion is recorded under your signed-in account.";

  const saveButton = document.createElement("button");
  saveButton.className = "primary-button staff-prep-batch__save";
  saveButton.type = "submit";
  saveButton.textContent = "Save selected";

  const status = document.createElement("p");
  status.className = "staff-prep-batch__status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const view = { form, saveButton, status, kind };
  staffPrepBatchViews.push(view);
  form.addEventListener("submit", saveStaffPrepBatch);
  form.append(copy, completedBy, saveButton, status);
  return form;
}

function updateStaffPrepBatchControls({ message = "", state = "", kind = "" } = {}) {
  staffPrepBatchViews.forEach((view) => {
    const count = getStaffPrepDraftsForKind(view.kind).length;
    const showMessage = !kind || kind === view.kind;
    view.form.setAttribute("aria-busy", String(staffPrepBatchSaving));
    view.saveButton.disabled = staffPrepBatchSaving || count === 0;
    view.saveButton.textContent = staffPrepBatchSaving
      ? "Saving..."
      : count > 0
        ? `Save ${count} change${count === 1 ? "" : "s"}`
        : "Save selected";
    view.status.textContent = (showMessage ? message : "") || (count > 0
      ? `${count} change${count === 1 ? "" : "s"} ready to save.`
      : "");
    if (showMessage && state) view.status.dataset.state = state;
    else delete view.status.dataset.state;
  });
}

function setStaffPrepItemInputsDisabled(disabled) {
  [...prepList.querySelectorAll("[data-staff-prep-item-input]"), ...liquorList.querySelectorAll("[data-staff-prep-item-input]")]
    .forEach((input) => { input.disabled = disabled; });
}

async function saveStaffPrepBatch(event) {
  event.preventDefault();
  const batchKind = event.currentTarget.dataset.staffPrepBatchKind || "cocktail";
  const updates = getStaffPrepDraftsForKind(batchKind);
  if (staffPrepBatchSaving || updates.length === 0) return;
  const preparedBy = clean(staffPrepBatchName);
  const invalidLiquor = updates.find((update) => update.completed
    && update.actualQuantity !== undefined
    && (!Number.isInteger(update.actualQuantity) || update.actualQuantity < 1 || update.actualQuantity > 99));
  if (invalidLiquor) {
    updateStaffPrepBatchControls({ message: "Enter a valid bottle quantity for every selected liquor refill.", state: "error", kind: batchKind });
    return;
  }

  staffPrepBatchSaving = true;
  setStaffPrepItemInputsDisabled(true);
  updateStaffPrepBatchControls({ message: "Saving all selected items...", kind: batchKind });
  try {
    if (isStaffRehearsalMode()) {
      const timestamp = new Date().toISOString();
      updates.forEach((update) => {
        const item = [...prepPlan.items, ...prepPlan.liquorRefills]
          .find((entry) => entry.id === update.itemId);
        if (!item) return;
        item.completed = update.completed;
        item.preparedBy = update.completed ? preparedBy : "";
        item.completedAt = update.completed ? (item.completedAt || timestamp) : "";
        item.updatedAt = update.completed ? timestamp : "";
        if (item.kind === "liquor-refill" && update.completed) item.actualQuantity = update.actualQuantity;
      });
      prepPlan.completedCount = prepPlan.items.filter((entry) => entry.completed).length;
      prepPlan.liquorRefillCompletedCount = prepPlan.liquorRefills.filter((entry) => entry.completed).length;
      updates.forEach((update) => staffPrepDrafts.delete(update.itemId));
      staffPrepBatchName = preparedBy;
      staffPrepBatchSaving = false;
      renderStaffPrepPlan();
      renderStaffOverview();
      prepStatusPanel.textContent = `${updates.length} item${updates.length === 1 ? "" : "s"} saved in rehearsal by ${preparedBy}.`;
      liquorStatusPanel.textContent = prepStatusPanel.textContent;
      return;
    }

    const response = await fetchStaffResource("/api/staff-prep-plan", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        generatedAt: prepPlan.generatedAt,
        preparedBy,
        updates,
      }),
    });
    const result = await parseJsonResponse(response);
    if (!response.ok) {
      if (batchKind === "liquor-refill" && ["STAFF_LIQUOR_QUANTITY_CHANGED", "STAFF_PREP_ITEM_NOT_FOUND"].includes(result?.code)) {
        await loadStaffPrepSection();
        liquorStatusPanel.textContent = result.error;
        liquorStatusPanel.dataset.state = "error";
      }
      throw new Error(result?.error || "The selected checklist updates could not be saved.");
    }
    prepPlan = {
      available: result.available === true,
      generatedAt: clean(result.generatedAt),
      items: Array.isArray(result.items) ? result.items : [],
      liquorRefills: Array.isArray(result.liquorRefills) ? result.liquorRefills : [],
      completedCount: number(result.completedCount),
      totalCount: number(result.totalCount),
      liquorRefillCompletedCount: number(result.liquorRefillCompletedCount),
      liquorRefillTotalCount: number(result.liquorRefillTotalCount),
      message: clean(result.message),
    };
    updates.forEach((update) => staffPrepDrafts.delete(update.itemId));
    staffPrepBatchName = preparedBy;
    staffPrepBatchSaving = false;
    renderStaffPrepPlan();
    renderStaffOverview();
    prepStatusPanel.textContent = `${updates.length} item${updates.length === 1 ? "" : "s"} saved by ${preparedBy}.`;
    liquorStatusPanel.textContent = prepStatusPanel.textContent;
    if (result?.inventoryUpdate?.warning) {
      prepStatusPanel.textContent = result.inventoryUpdate.warning;
      liquorStatusPanel.textContent = result.inventoryUpdate.warning;
      prepStatusPanel.dataset.state = "error";
      liquorStatusPanel.dataset.state = "error";
    }
  } catch (error) {
    staffPrepBatchSaving = false;
    setStaffPrepItemInputsDisabled(false);
    updateStaffPrepBatchControls({
      message: error?.message || "The selected checklist updates could not be saved.",
      state: "error",
      kind: batchKind,
    });
  }
}

function createStaffPrepItem(item) {
  const form = document.createElement("form");
  form.className = `staff-prep-item${item.completed ? " is-complete" : ""}`;
  form.dataset.staffPrepItemId = item.id;
  const isLiquorRefill = item.kind === "liquor-refill";
  const draft = staffPrepDrafts.get(item.id);
  const recipe = isLiquorRefill ? null : findStaffRecipeForPrepItem(item);

  const checkLabel = document.createElement("label");
  checkLabel.className = "staff-prep-check";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = draft?.completed ?? (item.completed === true);
  checkbox.dataset.staffPrepItemInput = "true";
  const checkText = document.createElement("span");
  checkText.textContent = item.completed
    ? (isLiquorRefill ? "Added" : "Prepared")
    : (isLiquorRefill ? "Mark added" : "Mark prepared");
  checkLabel.append(checkbox, checkText);

  const details = document.createElement("div");
  details.className = "staff-prep-item__details";
  let recipePanel = null;
  if (recipe) {
    const recipePanelId = `staff-prep-recipe-${slugify(item.id)}`;
    const recipeToggle = document.createElement("button");
    recipeToggle.className = "staff-prep-recipe-toggle";
    recipeToggle.type = "button";
    recipeToggle.setAttribute("aria-expanded", "false");
    recipeToggle.setAttribute("aria-controls", recipePanelId);
    const recipeName = document.createElement("strong");
    recipeName.className = "staff-cocktail-name";
    recipeName.textContent = formatStaffCocktailName(clean(item.displayName) || item.name);
    const recipeHint = document.createElement("span");
    recipeHint.textContent = "View recipe +";
    recipeToggle.append(recipeName, recipeHint);
    details.append(recipeToggle);
    recipePanel = createInlineStaffPrepRecipe(recipe, recipePanelId);
    recipeToggle.addEventListener("click", () => {
      const expanded = recipeToggle.getAttribute("aria-expanded") === "true";
      recipeToggle.setAttribute("aria-expanded", String(!expanded));
      recipeHint.textContent = expanded ? "View recipe +" : "Hide recipe −";
      recipePanel.hidden = expanded;
    });
  } else {
    const heading = document.createElement("h3");
    heading.className = "staff-cocktail-name";
    heading.textContent = isLiquorRefill
      ? (clean(item.displayName) || item.name)
      : formatStaffCocktailName(clean(item.displayName) || item.name);
    details.append(heading);
  }
  const meta = document.createElement("p");
  const labelDetails = isLiquorRefill
    ? [
      item.tapNumbers?.length ? `Tap${item.tapNumbers.length === 1 ? "" : "s"} ${item.tapNumbers.join(", ")}` : "",
      `${formatNumber(item.quantity)} bottle${number(item.quantity) === 1 ? "" : "s"}`,
    ].filter(Boolean)
    : [
      kegDestination(item, { cocktail: true }),
      number(item.batchSizeOz) > 0 ? `${formatNumber(item.batchSizeOz)} oz` : "",
      number(item.quantity) > 1 ? `${formatNumber(item.quantity)} labels` : "",
    ].filter(Boolean);
  meta.textContent = labelDetails.join(" · ");
  details.append(meta);
  let actualQuantityInput = null;
  if (isLiquorRefill) {
    const actualField = document.createElement("label");
    actualField.className = "staff-prep-name-field";
    const actualLabel = document.createElement("span");
    actualLabel.textContent = "Bottles actually added";
    actualQuantityInput = document.createElement("input");
    actualQuantityInput.type = "number";
    actualQuantityInput.min = "1";
    actualQuantityInput.max = "99";
    actualQuantityInput.step = "1";
    actualQuantityInput.inputMode = "numeric";
    actualQuantityInput.autoComplete = "off";
    actualQuantityInput.dataset.lpignore = "true";
    actualQuantityInput.dataset.staffPrepItemInput = "true";
    actualQuantityInput.value = draft?.actualQuantity !== undefined
      ? String(draft.actualQuantity)
      : String(Math.max(1, Number(item.actualQuantity ?? item.quantity) || 1));
    actualQuantityInput.defaultValue = actualQuantityInput.value;
    actualField.append(actualLabel, actualQuantityInput);
    details.append(actualField);
  }
  if (item.completed) {
    const completion = document.createElement("small");
    completion.textContent = [
      clean(item.preparedBy) ? `${isLiquorRefill ? "Added" : "Prepared"} by ${clean(item.preparedBy)}` : "",
      item.completedAt ? `Completed ${formatCompletionTime(item.completedAt)}` : "",
    ].filter(Boolean).join(" · ");
    details.append(completion);
  }

  const updateDraft = () => {
    const actualQuantity = isLiquorRefill ? Number(actualQuantityInput?.value) : undefined;
    const completionChanged = checkbox.checked !== (item.completed === true);
    const actualQuantityChanged = isLiquorRefill
      && checkbox.checked
      && actualQuantity !== Number(item.actualQuantity ?? item.quantity);
    if (completionChanged || actualQuantityChanged) {
      staffPrepDrafts.set(item.id, {
        itemId: item.id,
        completed: checkbox.checked,
        ...(isLiquorRefill ? { expectedQuantity: item.quantity, actualQuantity } : {}),
      });
    } else {
      staffPrepDrafts.delete(item.id);
    }
    form.classList.toggle("is-complete", checkbox.checked);
    form.classList.toggle("has-unsaved-change", completionChanged || actualQuantityChanged);
    checkText.textContent = checkbox.checked
      ? (isLiquorRefill ? "Added" : "Prepared")
      : (isLiquorRefill ? "Mark added" : "Mark prepared");
    updateStaffPrepBatchControls();
  };
  checkbox.addEventListener("change", updateDraft);
  actualQuantityInput?.addEventListener("input", updateDraft);

  if (draft) updateDraft();
  form.append(details, checkLabel);
  if (recipePanel) form.append(recipePanel);
  return form;
}

function findStaffRecipeForPrepItem(item) {
  const candidates = [item?.displayName, item?.name]
    .map(getStaffPrepRecipeMatchKey)
    .filter(Boolean);
  const activeRecipes = recipes.filter((recipe) => !recipe.inactive);
  return activeRecipes.find((recipe) => candidates.includes(getStaffPrepRecipeMatchKey(recipe.title))) || null;
}

function getStaffPrepRecipeMatchKey(value) {
  return normalizeTitle(
    clean(value)
      .replace(/\s+\d+\s*$/, "")
      .replace(/\s*\([^)]*\)\s*/g, " "),
  );
}

function createInlineStaffPrepRecipe(recipe, panelId) {
  const panel = document.createElement("section");
  panel.className = "staff-prep-recipe-panel";
  panel.id = panelId;
  panel.hidden = true;

  const header = document.createElement("header");
  const title = document.createElement("h4");
  title.textContent = "Recipe";
  const total = document.createElement("strong");
  total.textContent = `${formatNumber(getTotalOunces(recipe))} total oz`;
  header.append(title, total);

  const table = document.createElement("table");
  table.className = "staff-prep-recipe-table";
  const body = document.createElement("tbody");
  recipe.ingredients.forEach((ingredient) => {
    const row = document.createElement("tr");
    const name = document.createElement("td");
    name.textContent = ingredient.name;
    const amount = document.createElement("td");
    amount.textContent = getIngredientAddAmount(ingredient.raw) || `${formatNumber(ingredient.oz)} oz`;
    row.append(name, amount);
    body.append(row);
    const progress = getOptionalIngredientProgress(ingredient.raw, ingredient.name);
    if (progress) body.append(createOptionalIngredientProgressRow(ingredient.name, progress));
  });
  table.append(body);
  panel.append(header, table, createRecipeGuide(recipe, { compact: true }));
  return panel;
}

function supportsOptionalIngredientProgress(ingredientName) {
  const normalizedName = clean(ingredientName)
    .toLowerCase()
    .replace(/\bjuice\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return new Set([
    "cranberry",
    "sweet tea",
    "strawberry lemonade",
    "pink lemonade",
    "lemonade",
    "water",
  ]).has(normalizedName);
}

function getOptionalIngredientProgress(rawValue, ingredientName) {
  if (!supportsOptionalIngredientProgress(ingredientName)) return null;
  const amount = getIngredientAddAmount(rawValue);
  const standard = amount.match(/^(\d+)\s*(gallons?|bottles?|btls?|bts|packets?|pitchers?|boxes?|cans?)\b/i);
  const sizedBottles = amount.match(/^(\d+)\s*\([^)]*(?:btls?|bts)\b[^)]*\)/i);
  const match = standard || sizedBottles;
  if (!match) return null;
  const count = Number(match[1]);
  if (!Number.isInteger(count) || count < 1 || count > 20) return null;
  const rawUnit = standard?.[2] || "bottles";
  const unit = /^(?:bottles?|btls?|bts)$/i.test(rawUnit)
    ? (count === 1 ? "bottle" : "bottles")
    : rawUnit.toLowerCase();
  return { count, unit };
}

function createOptionalIngredientProgressRow(ingredientName, progress) {
  const row = document.createElement("tr");
  row.className = "staff-prep-recipe-progress-row";
  const cell = document.createElement("td");
  cell.colSpan = 2;
  const tracker = document.createElement("div");
  tracker.className = "staff-ingredient-progress";
  const header = document.createElement("div");
  const label = document.createElement("span");
  label.textContent = "Optional progress";
  const count = document.createElement("small");
  count.textContent = `0 of ${progress.count} ${progress.unit}`;
  header.append(label, count);
  const checks = document.createElement("div");
  checks.className = "staff-ingredient-progress__checks";
  const inputs = [];
  for (let index = 1; index <= progress.count; index += 1) {
    const checkLabel = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.setAttribute("aria-label", `${ingredientName}: ${progress.unit} ${index} added`);
    const checkNumber = document.createElement("span");
    checkNumber.textContent = String(index);
    checkLabel.append(checkbox, checkNumber);
    checks.append(checkLabel);
    inputs.push(checkbox);
  }
  checks.addEventListener("change", () => {
    const completed = inputs.filter((input) => input.checked).length;
    count.textContent = `${completed} of ${progress.count} ${progress.unit}`;
    tracker.classList.toggle("is-complete", completed === progress.count);
  });
  tracker.append(header, checks);
  cell.append(tracker);
  row.append(cell);
  return row;
}

function formatPlanWeek(value) {
  const generated = new Date(value || "");
  if (Number.isNaN(generated.getTime())) return "current Monday–Sunday";
  const monday = new Date(generated);
  const daysSinceMonday = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - daysSinceMonday);
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);
  const start = monday.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const end = sunday.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `${start}–${end}`;
}

function formatCompletionTime(value) {
  const calendarDate = formatCalendarDate(value);
  if (calendarDate) return calendarDate;
  const date = new Date(value || "");
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function parseJsonResponse(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function buildRecipeCollection(activeCsv, newCsv, sharedRecipes) {
  const sourceRecipes = [
    ...applyStaffRecipeOrder(parseRecipes(parseCsv(activeCsv)), STAFF_MENU_ORDER),
    ...applyStaffRecipeOrder(parseRecipes(parseCsv(newCsv)), STAFF_NEW_RECIPE_ORDER),
  ];
  const customRecipes = Array.isArray(sharedRecipes?.customRecipes)
    ? sharedRecipes.customRecipes.map(normalizeSharedRecipe).filter(Boolean)
    : [];
  const edits = isPlainRecord(sharedRecipes?.editedRecipes)
    ? sharedRecipes.editedRecipes
    : {};
  const inactiveIds = new Set(
    Array.isArray(sharedRecipes?.inactiveRecipeIds) ? sharedRecipes.inactiveRecipeIds : [],
  );
  return [...sourceRecipes, ...customRecipes]
    .map((recipe) => {
      const rawEdit = edits[recipe.id];
      const edit = rawEdit ? normalizeSharedRecipe({ ...recipe, ...rawEdit, id: recipe.id }) : null;
      const merged = edit ? mergeRecipeEdit(recipe, edit, rawEdit) : recipe;
      return { ...merged, inactive: inactiveIds.has(recipe.id) };
    })
    .sort((left, right) => left.title.localeCompare(right.title));
}

function applyStaffRecipeOrder(sourceRecipes, order) {
  const byTitle = new Map(sourceRecipes.map((recipe) => [normalizeTitle(recipe.title), recipe]));
  return order.map(([displayTitle, sourceTitle]) => {
    const source = byTitle.get(normalizeTitle(sourceTitle));
    if (!source) return null;
    return {
      ...source,
      id: slugify(displayTitle),
      title: displayTitle,
      ingredients: source.ingredients.map((ingredient) => ({
        ...ingredient,
        name: getIngredientName(ingredient.raw, displayTitle),
      })),
    };
  }).filter(Boolean);
}

function normalizeTitle(value) {
  return clean(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function mergeRecipeEdit(current, edit, rawEdit) {
  return {
    ...current,
    ...(clean(rawEdit?.title) ? { title: edit.title } : {}),
    ...(clean(rawEdit?.batch) ? { batch: edit.batch } : {}),
    ...(clean(rawEdit?.category) ? { category: edit.category } : {}),
    ...(Array.isArray(rawEdit?.ingredients) ? { ingredients: edit.ingredients } : {}),
  };
}

function normalizeSharedRecipe(value) {
  if (!isPlainRecord(value)) return null;
  const title = clean(value.title || value.sourceTitle);
  if (!title) return null;
  return {
    id: clean(value.id) || slugify(title),
    title,
    batch: clean(value.batch),
    category: clean(value.category) || inferCategory(title),
    ingredients: Array.isArray(value.ingredients)
      ? value.ingredients.map((ingredient) => normalizeIngredient(ingredient, title)).filter(Boolean)
      : [],
  };
}

function parseRecipes(rows) {
  const header = rows[0] || [];
  const batchRow = rows[1] || [];
  const groups = [];

  for (let index = 0; index < header.length; index += 1) {
    const title = clean(header[index]);
    if (title && clean(header[index + 1]) === "$" && clean(header[index + 2]).toLowerCase() === "oz") {
      groups.push({ title, start: index });
    }
  }

  return groups.map(({ title, start }) => ({
    id: slugify(title),
    title,
    batch: clean(batchRow[start]),
    category: inferCategory(title),
    ingredients: rows.slice(2).map((row) => {
      const raw = clean(row[start]);
      if (!raw || isMetricLabel(raw)) return null;
      return normalizeIngredient({ raw, oz: number(row[start + 2]) }, title);
    }).filter(Boolean),
  }));
}

function normalizeIngredient(value, recipeTitle) {
  if (!isPlainRecord(value)) return null;
  const raw = clean(value.raw || value.name);
  const name = clean(value.name) || getIngredientName(raw, recipeTitle);
  if (!name) return null;
  return {
    name,
    raw,
    oz: Math.max(0, number(value.oz ?? value.quantity)),
  };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const source = String(text || "");

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    const next = source[index + 1];
    if (character === '"' && quoted && next === '"') {
      cell += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && next === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function populateCategoryFilter() {
  [...new Set(recipes.map((recipe) => recipe.category).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right))
    .forEach((category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      categoryFilter.append(option);
    });
}

function bindStaffRecipeEvents() {
  searchInput.addEventListener("input", renderStaffRecipes);
  categoryFilter.addEventListener("change", renderStaffRecipes);
  recipeViewButtons.forEach((button) => {
    button.addEventListener("click", () => switchStaffRecipeView(button.dataset.staffRecipeView));
  });
}

function bindStaffSectionEvents() {
  document.addEventListener("visibilitychange", refreshVisibleRefills);
  window.setInterval(refreshVisibleRefills, 30000);
  bindSmartReceivingEvents();
  sectionTabButtons.forEach((button) => {
    button.addEventListener("click", () => switchStaffSection(button.dataset.staffSectionTab));
    button.addEventListener("keydown", (event) => {
      const index = sectionTabButtons.indexOf(button);
      const next = event.key === "ArrowRight" ? (index + 1) % sectionTabButtons.length
        : event.key === "ArrowLeft" ? (index - 1 + sectionTabButtons.length) % sectionTabButtons.length
          : event.key === "Home" ? 0 : event.key === "End" ? sectionTabButtons.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault();
      switchStaffSection(sectionTabButtons[next].dataset.staffSectionTab);
      sectionTabButtons[next].focus({ preventScroll: true });
    });
  });
  overviewTargets.forEach((button) => {
    button.addEventListener("click", () => switchStaffSection(button.dataset.staffSectionTarget));
  });
  tapPrintWorkspace?.addEventListener("click", (event) => {
    const wallButton = event.target.closest("[data-staff-tap-wall]");
    if (wallButton) {
      activeTapSheetWall = wallButton.dataset.staffTapWall;
      renderStaffTapSheets();
      return;
    }
    if (event.target.closest("[data-staff-print-taps]")) printStaffTapSheet();
  });
}

function applyStaffDemoContext() {
  if (!isStaffRehearsalMode()) return;
  const requestedSection = new URLSearchParams(window.location.search).get("section");
  if (requestedSection) switchStaffSection(requestedSection);
}

function switchStaffSection(section) {
  const nextSection = ["overview", "prep", "liquor", "recipes", "orders", "taps"].includes(section) ? section : "overview";
  sectionTabButtons.forEach((button) => {
    const selected = button.dataset.staffSectionTab === nextSection;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  sectionPanels.forEach((panel) => {
    const selected = panel.id === `staff-${nextSection === "orders" ? "orders" : nextSection}-panel`;
    panel.classList.toggle("is-active", selected);
    panel.hidden = !selected;
  });
  if (nextSection === "liquor") void refreshVisibleRefills();
  document.querySelector(".staff-section-tabs")?.scrollIntoView({ block: "start", behavior: "smooth" });
}

function renderStaffOverview() {
  const currentRecipes = recipes.filter((recipe) => !recipe.inactive);
  const inactiveRecipes = recipes.filter((recipe) => recipe.inactive);
  const planDate = prepPlan.generatedAt || orderTracking.generatedAt;
  overviewWeek.textContent = planDate
    ? formatPlanWeek(planDate)
    : prepPlanLoaded && orderTrackingLoaded
      ? "No Monday plan has been published yet."
      : "Loading this week's plan...";

  if (prepPlan.available) {
    const remainingPrep = Math.max(0, prepPlan.totalCount - prepPlan.completedCount);
    overviewPrepValue.textContent = remainingPrep ? `${formatNumber(remainingPrep)} left` : prepPlan.totalCount ? "Done" : "None needed";
    overviewPrepDetail.textContent = `${formatNumber(prepPlan.completedCount)} of ${formatNumber(prepPlan.totalCount)} prepared`;
    const remainingLiquor = Math.max(0, prepPlan.liquorRefillTotalCount - prepPlan.liquorRefillCompletedCount);
    overviewLiquorValue.textContent = remainingLiquor ? `${formatNumber(remainingLiquor)} left` : prepPlan.liquorRefillTotalCount ? "Done" : "None needed";
    overviewLiquorDetail.textContent = `${formatNumber(prepPlan.liquorRefillCompletedCount)} of ${formatNumber(prepPlan.liquorRefillTotalCount)} added`;
  } else if (prepPlanLoaded) {
    const unavailable = isRetryableStaffMessage(prepPlan.message);
    overviewPrepValue.textContent = unavailable ? "Unavailable" : "No plan";
    overviewPrepDetail.textContent = unavailable ? "Retry loading the plan" : "Waiting for the Monday plan";
    overviewLiquorValue.textContent = unavailable ? "Unavailable" : "No plan";
    overviewLiquorDetail.textContent = overviewPrepDetail.textContent;
  } else {
    overviewPrepValue.textContent = "—";
    overviewPrepDetail.textContent = "Loading prep plan...";
    overviewLiquorValue.textContent = "—";
    overviewLiquorDetail.textContent = "Loading keg refills...";
  }

  if (orderTracking.available) {
    const checkedOrders = orderTracking.receivedCount + orderTracking.notReceivedCount;
    const remainingOrders = Math.max(0, orderTracking.itemCount - checkedOrders);
    overviewOrderValue.textContent = orderTracking.notReceivedCount
      ? `${formatNumber(orderTracking.notReceivedCount)} short`
      : remainingOrders ? `${formatNumber(remainingOrders)} left` : orderTracking.itemCount ? "Done" : "None expected";
    overviewOrderDetail.textContent = orderTracking.notReceivedCount
      ? `${formatNumber(remainingOrders)} unchecked; short or missing items still need follow-up`
      : `${formatNumber(checkedOrders)} of ${formatNumber(orderTracking.itemCount)} checked`;
  } else if (orderTrackingLoaded) {
    const unavailable = isRetryableStaffMessage(orderTracking.message);
    overviewOrderValue.textContent = unavailable ? "Unavailable" : "No plan";
    overviewOrderDetail.textContent = unavailable ? "Retry loading deliveries" : "Waiting for the Monday plan";
  } else {
    overviewOrderValue.textContent = "—";
    overviewOrderDetail.textContent = "Loading delivery plan...";
  }

  overviewRecipeValue.textContent = recipesLoaded ? `${formatNumber(currentRecipes.length)} current` : "—";
  overviewRecipeDetail.textContent = recipesLoaded ? `${formatNumber(inactiveRecipes.length)} deactivated` : "Loading recipes...";
}

function switchStaffRecipeView(view) {
  activeRecipeView = view === "inactive" ? "inactive" : "current";
  searchInput.value = "";
  categoryFilter.value = "all";
  recipeViewButtons.forEach((button) => {
    const selected = button.dataset.staffRecipeView === activeRecipeView;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  searchInput.placeholder = activeRecipeView === "inactive"
    ? "Search deactivated cocktails..."
    : "Search cocktails, liquor, juice...";
  renderStaffRecipes();
}

function renderStaffRecipes() {
  const search = clean(searchInput.value).toLowerCase();
  const category = categoryFilter.value;
  const currentRecipes = recipes.filter((recipe) => !recipe.inactive);
  const inactiveRecipes = recipes.filter((recipe) => recipe.inactive);
  const selectedRecipes = activeRecipeView === "inactive" ? inactiveRecipes : currentRecipes;
  const visible = selectedRecipes.filter((recipe) => {
    if (category !== "all" && recipe.category !== category) return false;
    const searchText = `${recipe.title} ${recipe.batch} ${recipe.category} ${recipe.ingredients.map((item) => `${item.name} ${item.raw}`).join(" ")}`.toLowerCase();
    return searchText.includes(search);
  });

  currentRecipeCount.textContent = `(${currentRecipes.length})`;
  inactiveRecipeCount.textContent = `(${inactiveRecipes.length})`;
  renderStats(visible.length);
  recipeGrid.replaceChildren();
  visible.forEach((recipe) => recipeGrid.append(createRecipeCard(recipe)));
  if (!visible.length) {
    recipeGrid.append(createEmptyState(
      activeRecipeView === "inactive" && !inactiveRecipes.length
        ? "No deactivated recipes."
        : "No recipes match that search.",
    ));
  }
  renderStaffOverview();
  recipeGrid.setAttribute("aria-busy", "false");
  initializeRecipeGuides(recipeGrid);
}

function renderStats(visibleCount) {
  const stats = [[
    String(visibleCount),
    visibleCount === recipes.length ? "Recipes" : "Recipes shown",
  ]];

  statsGrid.replaceChildren();
  stats.forEach(([value, label]) => {
    const card = document.createElement("div");
    card.className = "stat-card";
    const strong = document.createElement("strong");
    strong.textContent = value;
    const span = document.createElement("span");
    span.textContent = label;
    card.append(strong, span);
    statsGrid.append(card);
  });
}

function createRecipeCard(recipe) {
  const article = document.createElement("details");
  article.className = "recipe-card staff-recipe-card";

  const header = document.createElement("summary");
  header.className = "recipe-card__header staff-recipe-card__header";
  const headingGroup = document.createElement("div");
  const heading = document.createElement("h2");
  heading.className = "staff-cocktail-name";
  heading.textContent = getStaffRecipeDisplayTitle(recipe.title);
  headingGroup.append(heading);
  const total = document.createElement("div");
  total.className = "staff-recipe-card__total";
  const totalValue = document.createElement("strong");
  totalValue.textContent = formatNumber(getTotalOunces(recipe));
  const totalLabel = document.createElement("span");
  totalLabel.textContent = "Total oz";
  total.append(totalValue, totalLabel);
  header.append(headingGroup, total);

  const tableWrap = document.createElement("div");
  tableWrap.className = "recipe-table-wrap";
  const table = document.createElement("table");
  table.className = "recipe-table staff-recipe-table";
  const thead = document.createElement("thead");
  const headerRow = document.createElement("tr");
  ["Ingredient", "Add"].forEach((label) => {
    const cell = document.createElement("th");
    cell.textContent = label;
    headerRow.append(cell);
  });
  thead.append(headerRow);
  const tbody = document.createElement("tbody");
  recipe.ingredients.forEach((ingredient) => {
    const row = document.createElement("tr");
    const name = document.createElement("td");
    const strong = document.createElement("strong");
    strong.textContent = ingredient.name;
    name.append(strong);
    const prep = document.createElement("td");
    const addAmount = getIngredientAddAmount(ingredient.raw) || `${formatNumber(ingredient.oz)} oz`;
    prep.textContent = addAmount;
    if (/\bbottles?\b/i.test(addAmount) && /\([^)]*(?:l|ml)[^)]*\)/i.test(addAmount)) {
      prep.classList.add("staff-recipe-add--bottle-size");
    }
    row.append(name, prep);
    tbody.append(row);
  });
  table.append(thead, tbody);
  tableWrap.append(table);
  article.append(header, tableWrap, createRecipeGuide(recipe, { compact: true }));
  return article;
}

function getStaffRecipeDisplayTitle(value) {
  return formatStaffCocktailName(clean(value).replace(/\s*\([^)]*\)\s*$/, "").trim());
}

function formatStaffCocktailName(value) {
  return clean(value)
    .toLocaleLowerCase("en-US")
    .replace(/(^|[\s/&'-])([a-z])/g, (_match, separator, letter) => `${separator}${letter.toLocaleUpperCase("en-US")}`)
    .replace(/'S\b/g, "'s")
    .replace(/\b(?:And|Of|The)\b/g, (word) => word.toLocaleLowerCase("en-US"));
}

function createEmptyState(message) {
  const state = document.createElement("div");
  state.className = "empty-state staff-recipe-empty";
  state.textContent = message;
  return state;
}

function getTotalOunces(recipe) {
  return recipe.ingredients.reduce((total, ingredient) => total + number(ingredient.oz), 0);
}

function getIngredientAddAmount(value) {
  const raw = clean(value);
  if (!raw) return "";
  if (raw.includes("=")) return clean(raw.split("=").slice(1).join("="));
  const leading = raw.match(/^(\d+(?:\.\d+)?)\s*(gallons?|oz|cups?|packets?|pitchers?)\b/i);
  if (leading) return clean(leading[0]);
  const quantity = raw.match(/(\d+(?:\.\d+)?)\s*(bottles?|btls?|gallons?|oz|cups?|packets?|pitchers?)(.*)$/i);
  return quantity ? clean(quantity[0]) : "";
}

function getIngredientName(value, recipeTitle = "") {
  let name = clean(value)
    .replace(/^\d+(?:\.\d+)?\s*(?:gallons?|oz|cups?)\s+/i, "")
    .replace(/\s*=\s*.*$/, "")
    .replace(/\s*\([^)]*\)\s*$/g, "")
    .replace(/\b\d+(?:\.\d+)?\s*(?:bottles?|btls?|liter|liters|l|ml|oz|gallons?|cups?|diluted|pitchers|packets|water)\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (/^flavored schnapps$/i.test(name)) {
    const flavor = clean(recipeTitle).match(/blueberry|strawberry|raspberry|watermelon|peach/i)?.[0];
    if (flavor) name = `${capitalize(flavor.toLowerCase())} Schnapps`;
  }
  return name;
}

function inferCategory(title) {
  const explicit = clean(title).match(/\(([^)]+)\)/)?.[1];
  if (explicit) return clean(explicit).replace(/Tequilla/i, "Tequila").replace(/Tito'?s/i, "Vodka");
  if (/margarita|marg|senorita/i.test(title)) return "Tequila";
  if (/martini|cran|lemonade|palmer|blue dot/i.test(title)) return "Vodka";
  if (/whiskey|jack|old fashioned|apple jack|smash|sour|on par tee/i.test(title)) return "Whiskey";
  if (/rum|captain/i.test(title)) return "Rum";
  if (/gin/i.test(title)) return "Gin";
  return "Other";
}

function isMetricLabel(value) {
  return /^(total price|total oz|total price per oz|price we're charging|profit per oz|profit margin|cost for|how many oz per shot)/i.test(clean(value));
}

function formatBatchLabel(value) {
  const batch = clean(value);
  return !batch || /^12\s*gallons?$/i.test(batch) || /^12\s*gallon\s*keg$/i.test(batch)
    ? DEFAULT_BATCH_LABEL
    : batch;
}

function formatNumber(value) {
  const numeric = number(value);
  return Number.isInteger(numeric)
    ? numeric.toLocaleString("en-US")
    : numeric.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function number(value) {
  const parsed = Number.parseFloat(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function slugify(value) {
  return clean(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function capitalize(value) {
  return value ? `${value[0].toUpperCase()}${value.slice(1)}` : "";
}

function isPlainRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
