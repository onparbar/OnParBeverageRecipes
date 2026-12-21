import { applyPurchasePackPolicy } from "./purchase-pack-policy.mjs";
import {
  clean,
  escapeHtml,
  formatNumber,
  money,
  toNumber,
} from "./dashboard-formatters.mjs";
import { getCocktailPrepDisplayName } from "./weekly-action-plan.mjs";
import { kegDestination } from "./keg-destination.mjs";
import { renderInlinePrepCompletion } from "./finish-week-view.mjs";
import { renderWeeklyPrepAdder } from "./weekly-prep-add.mjs";

export function getWeeklyPlanTapContext(item, unit, { compact = false } = {}) {
  const taps = item.tapNumbers.length
    ? `Tap${item.tapNumbers.length === 1 ? "" : "s"} ${item.tapNumbers.map(formatNumber).join(", ")}`
    : "Tap assignment unavailable";
  const walls = item.walls.length ? ` · ${item.walls.join(", ")}` : "";
  if (compact) return `${taps}${walls}`;
  if (unit === "oz") {
    return `${taps}${walls} · ${formatNumber(item.currentStockOunces)} oz current · ${formatNumber(item.avgWeeklyOunces)} oz avg/week`;
  }
  return `${taps}${walls} · ${formatNumber(item.currentStockKegs)} kegs in stock · ${formatNumber(item.avgWeeklyKegs)} avg/week`;
}

export function renderWeeklyPlanInventoryRows(items) {
  if (!items.length) return '<p class="weekly-plan-empty">No active order lines in this section.</p>';
  return `<div class="weekly-plan-list">${items.map((item) => {
    const quantity = item.casePackaged
      ? `${formatNumber(item.caseCount)} case${item.caseCount === 1 ? "" : "s"} · ${formatNumber(item.quantity)} units`
      : `${formatNumber(item.quantity)} unit${item.quantity === 1 ? "" : "s"}`;
    const details = [
      item.vendor,
      `${formatNumber(item.onHand)} on hand`,
      item.rollingIngredientVersion >= 1
        ? `${formatNumber(item.cocktailPrepRequiredBottles)} units for this Thursday and next Thursday`
        : "",
      item.estimatedCost > 0 ? `${money(item.estimatedCost)} estimated` : "Price needed",
    ].filter(Boolean).join(" · ");
    return `
      <div class="weekly-plan-item">
        <div><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(details)}</span>
          ${item.reasons?.length ? `<details class="ordering-quantity-details"><summary>Why this quantity?</summary><p>${escapeHtml(item.reasons.join(" "))}</p></details>` : ""}
        </div>
        <b>${escapeHtml(quantity)}</b>
      </div>
    `;
  }).join("")}</div>`;
}

export function renderWeeklyPlanTapRows(items, {
  action,
  unit = "kegs",
} = {}) {
  if (!items.length) return `<p class="weekly-plan-empty">No active lines to ${escapeHtml(action.toLowerCase())} in this section.</p>`;
  return `<div class="weekly-plan-list">${items.map((item) => `
    <div class="weekly-plan-item">
      <div>
        <strong>${escapeHtml(item.displayName || item.name)}</strong>
        <span>${escapeHtml(getWeeklyPlanTapContext(item, unit === "refills" ? "oz" : "kegs"))}</span>
        ${item.reasons?.length ? `<details class="ordering-quantity-details"><summary>Why this quantity?</summary><p>${escapeHtml(item.reasons.join(" "))}</p></details>` : ""}
        ${unit !== "refills" ? `<span>${escapeHtml(kegDestination({ ...item, unit: "kegs", wall: item.walls?.[0] }))}</span>` : ""}
      </div>
      <b>${escapeHtml(action)} ${formatNumber(item.quantity)} ${escapeHtml(unit === "refills" ? `refill${item.quantity === 1 ? "" : "s"}` : `keg${item.quantity === 1 ? "" : "s"}`)}</b>
    </div>
  `).join("")}</div>`;
}

export function renderWeeklyPlanCocktailRows(items, { editable = true, recipeDetails = () => "" } = {}) {
  if (!items.length) return `<p class="weekly-plan-empty">None this week.</p>${editable ? renderWeeklyPrepAdder() : ""}`;
  const orderedItems = [...items].sort((a, b) => (
    toNumber(a.tapNumbers?.[0]) - toNumber(b.tapNumbers?.[0])
    || clean(a.name).localeCompare(clean(b.name))
  ));
  return `${editable ? renderWeeklyPrepAdder() : ""}<div class="weekly-plan-list weekly-plan-label-list">${orderedItems.map((item, index) => {
    const wall = clean(item.walls?.[0]);
    const prepItemId = item.prepAdditionId
      ? `cocktail-addition:${item.prepAdditionId}`
      : `cocktail:${encodeURIComponent(clean(item.name).toLowerCase())}`;
    const statusId = `prep-subtract-status-${index + 1}`;
    const details = [
      kegDestination({ ...item, wall }, { cocktail: true }),
      toNumber(item.batchSizeOz) > 0 ? `${formatNumber(item.batchSizeOz)} oz` : "Batch ounces unavailable",
    ].join(" · ");
    return `
      <div class="weekly-plan-item weekly-plan-label-item">
        <div>
          <strong>${escapeHtml(getCocktailPrepDisplayName(item.displayName || item.name, wall))}</strong>
          <span>${escapeHtml(details)}</span>
        </div>
        ${item.completionItem ? renderInlinePrepCompletion(item.completionItem, "cocktail", { saving: item.completionSaving }) : `<b>${escapeHtml(item.quantityLabel || `${formatNumber(item.quantity)} label${item.quantity === 1 ? "" : "s"}`)}</b>`}
        ${editable ? `${item.completionItem?.completed ? "" : `<button type="button" class="mini-button dashboard-owner-only" data-prep-subtract="${escapeHtml(prepItemId)}" aria-label="Remove one planned keg of ${escapeHtml(item.name)}" aria-describedby="${statusId}" title="Remove one planned keg">&times;</button>`}
        <span class="prep-subtract-status" id="${statusId}" data-prep-subtract-status role="status" aria-live="polite">${item.completionItem?.completed ? "Reopen completed prep before removing it." : ""}</span>` : ""}
        ${recipeDetails(item)}
      </div>
    `;
  }).join("")}</div>`;
}

export function renderWeeklyPlanLiquorTapRows(items) {
  items = items.map(applyPurchasePackPolicy);
  if (!items.length) return '<p class="weekly-plan-empty">No liquor-tap bottle orders this week.</p>';
  return `<div class="weekly-plan-list">${items.map((item) => `
    <div class="weekly-plan-item">
      <div>
        <strong>${escapeHtml(item.name)}</strong>
        <span>${escapeHtml(getWeeklyPlanTapContext(item, "oz", { compact: true }))}${item.vendor ? ` · ${escapeHtml(item.vendor)}` : ""}${item.hasKnownPrice === false ? " · Price needed" : ""}</span>
      </div>
      <b>Order ${formatNumber(item.quantity)} bottle${item.quantity === 1 ? "" : "s"}</b>
    </div>
  `).join("")}</div>`;
}

export function renderWeeklyPlanLiquorRefillRows(items, { editable = false } = {}) {
  if (!items.length) return '<p class="weekly-plan-empty">None this week.</p>';
  return `<div class="weekly-plan-list">${items.map((item, index) => {
    const taps = (item.tapNumbers || []).filter(Boolean);
    const tapLabel = taps.length ? `Tap${taps.length === 1 ? "" : "s"} ${taps.join(", ")}` : "Tap unavailable";
    const saved = item.completionItem;
    const completed = item.completed === true || saved?.completed === true;
    const quantity = completed ? toNumber(item.actualQuantity ?? item.quantity) : toNumber(item.quantity);
    const canRemove = editable && !completed && saved?.id?.startsWith("liquor-refill:")
      && Number.isSafeInteger(quantity) && quantity > 0 && quantity === Number(saved.quantity);
    const statusId = `refill-subtract-status-${index + 1}`;
    const description = `${item.displayName || item.name} (${tapLabel}, ${formatNumber(quantity)} bottle${quantity === 1 ? "" : "s"})`;
    const label = `Remove the entire refill for ${description} from prep. Supplier orders stay unchanged.`;
    const confirm = taps.length > 1 ? `Remove the entire refill for ${description}? This removes all listed taps from this refill. Supplier orders stay unchanged.` : "";
    return `
      <div class="weekly-plan-item${canRemove ? " weekly-plan-label-item" : ""}">
        <div>
          <strong>${escapeHtml(item.displayName || item.name)}</strong>
          <span>${escapeHtml(tapLabel)}</span>
        </div>
        ${saved ? renderInlinePrepCompletion(saved, "liquor", { saving: item.completionSaving }) : `<b>${formatNumber(quantity)} bottle${quantity === 1 ? "" : "s"} ${completed ? "added" : "to add"}</b>`}
        ${canRemove ? `<button type="button" class="mini-button dashboard-owner-only" data-prep-subtract="${escapeHtml(saved.id)}"
          data-prep-quantity="${quantity}"${confirm ? ` data-prep-confirm="${escapeHtml(confirm)}"` : ""}
          aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}" aria-describedby="${statusId}"${item.completionSaving ? " disabled" : ""}>&times;</button>
        <span class="prep-subtract-status" id="${statusId}" data-prep-subtract-status role="status" aria-live="polite"></span>` : ""}
      </div>
    `;
  }).join("")}</div>`;
}

export function renderWeeklyPlanGroup(title, count, content, accent = "") {
  return `
    <section class="weekly-plan-group ${accent ? `weekly-plan-group--${accent}` : ""}">
      <div class="weekly-plan-group__header"><h3>${escapeHtml(title)}</h3><strong>${formatNumber(count)}</strong></div>
      ${content}
    </section>
  `;
}

export function renderWeeklyIngredientPrep(items = []) {
  if (!items.length) return "";
  return `<section class="weekly-ingredient-prep" aria-labelledby="weekly-ingredient-prep-title">
    <h2 id="weekly-ingredient-prep-title">Prep required before cocktail batching</h2>
    ${items.map(item => `<div class="weekly-ingredient-prep__item">
      <h3>${escapeHtml(item.name)}</h3>
      ${item.holdReason
        ? `<p>${escapeHtml(item.holdReason)}</p>`
        : `<p><strong>Prep ${formatNumber(item.quantity)} gallon${item.quantity === 1 ? "" : "s"} of ${escapeHtml(item.name)}.</strong></p><p>Have it ready before making this week's cocktails.</p>`}
    </div>`).join("")}
  </section>`;
}

export function renderWeeklyIngredientOrderReview(items = []) {
  if (!items.length) return "";
  return `<div class="vendor-order-draft-issues vendor-order-draft-issues--blocked" role="status">
    <strong>Ingredient ordering needs attention</strong>
    ${items.map((item) => {
      const quantity = toNumber(item.quantity);
      const unit = clean(item.unit) || (item.casePackaged ? "cases" : "units");
      const amount = quantity > 0 ? `${formatNumber(quantity)} ${quantity === 1 ? unit.replace(/s$/, "") : unit}` : "";
      const instruction = item.kind === "additional-order"
        ? `Contact ${clean(item.vendor) || "the supplier"} to add these ingredients. This amount is not included in the placed order.`
        : item.kind === "adjustment-shortage"
          ? "Update the order adjustment to cover the planned prep."
          : "Resolve the ingredient details before ordering.";
      return `<span><b>${escapeHtml([item.name, amount].filter(Boolean).join(" · "))}</b> ${escapeHtml(instruction)}${item.reason ? ` ${escapeHtml(item.reason)}` : ""}</span>`;
    }).join("")}
    ${items.some(item => item.kind === "ingredient-data") ? '<button type="button" class="ghost-button dashboard-owner-only" data-recalculate-held-ingredients>Recalculate ingredient orders</button>' : ""}
  </div>`;
}
