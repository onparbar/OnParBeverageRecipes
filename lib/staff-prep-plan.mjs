import {
  buildWeeklyActionPlan,
  getCocktailPrepDisplayName,
  normalizeWeeklyPlanProductName,
} from "../public/weekly-action-plan.mjs";

const MAX_PREPARER_LENGTH = 80;

function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function isPlainRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function itemId(name) {
  return `cocktail:${encodeURIComponent(clean(name).toLowerCase())}`;
}

export function liquorRefillItemId(item) {
  const taps = (item.tapNumbers || [])
    .map((tap) => Number(tap) || 0)
    .filter(Boolean)
    .join("-");
  return `liquor-refill:${encodeURIComponent(clean(item.name).toLowerCase())}:${taps || "tap"}`;
}

function legacyItemId(name) {
  return `cocktail:${encodeURIComponent(normalizeWeeklyPlanProductName(name).toLowerCase())}`;
}

export class StaffPrepPlanError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "StaffPrepPlanError";
    this.code = code;
    this.status = status;
  }
}

export function buildStaffPrepPlan(recommendations = {}) {
  const generatedAt = clean(recommendations?.generatedAt);
  const checklist = isPlainRecord(recommendations?.prepChecklist)
    ? recommendations.prepChecklist
    : {};
  const plan = buildWeeklyActionPlan({
    recommendations: Array.isArray(recommendations?.items) ? recommendations.items : [],
  });
  const items = plan.prep.cocktails.map((item) => {
    const id = item.prepAdditionId ? `cocktail-addition:${item.prepAdditionId}` : itemId(item.name);
    const legacyId = item.prepAdditionId ? "" : legacyItemId(item.name);
    const saved = isPlainRecord(checklist[id])
      ? checklist[id]
      : isPlainRecord(checklist[legacyId])
        ? checklist[legacyId]
        : {};
    const completed = saved.completed === true && Boolean(clean(saved.preparedBy));
    return {
      id,
      name: clean(item.name),
      ...(item.prepAdditionId ? { prepAdditionId: item.prepAdditionId } : {}),
      displayName: getCocktailPrepDisplayName(item.name, item.walls?.[0]),
      quantity: Number(item.quantity) || 0,
      batchSizeOz: Number(item.batchSizeOz) || 0,
      tapNumbers: Array.isArray(item.tapNumbers) ? item.tapNumbers : [],
      walls: Array.isArray(item.walls) ? item.walls.map(clean).filter(Boolean) : [],
      wall: Array.isArray(item.walls) && item.walls.length === 1 ? clean(item.walls[0]) : "",
      completed,
      preparedBy: completed ? clean(saved.preparedBy).slice(0, MAX_PREPARER_LENGTH) : "",
      completedAt: completed ? clean(saved.completedAt) : "",
      updatedAt: completed ? clean(saved.updatedAt || saved.completedAt) : "",
    };
  });
  const liquorRefills = (plan.prep.liquorRefills || plan.orders.liquorTapBottles).map((item) => {
    const id = liquorRefillItemId(item);
    const saved = isPlainRecord(checklist[id]) ? checklist[id] : {};
    const completed = saved.completed === true && Boolean(clean(saved.preparedBy));
    return {
      id,
      kind: "liquor-refill",
      ...(item.inventoryItemId ? { inventoryItemId: item.inventoryItemId } : {}),
      name: clean(item.name),
      displayName: clean(item.name),
      quantity: Number(item.quantity) || 0,
      actualQuantity: completed
        ? Math.max(1, Number(saved.actualQuantity) || Number(item.quantity) || 1)
        : Math.max(1, Number(item.quantity) || 1),
      tapNumbers: Array.isArray(item.tapNumbers) ? item.tapNumbers : [],
      walls: Array.isArray(item.walls) ? item.walls.map(clean).filter(Boolean) : [],
      wall: Array.isArray(item.walls) && item.walls.length === 1 ? clean(item.walls[0]) : "",
      completed,
      preparedBy: completed ? clean(saved.preparedBy).slice(0, MAX_PREPARER_LENGTH) : "",
      completedAt: completed ? clean(saved.completedAt) : "",
      updatedAt: completed ? clean(saved.updatedAt || saved.completedAt) : "",
    };
  });
  return {
    generatedAt,
    items,
    liquorRefills,
    completedCount: items.filter((item) => item.completed).length,
    totalCount: items.length,
    liquorRefillCompletedCount: liquorRefills.filter((item) => item.completed).length,
    liquorRefillTotalCount: liquorRefills.length,
  };
}

export function applyStaffPrepPlanUpdate(
  recommendations,
  payload = {},
  { now = () => new Date() } = {},
) {
  if (!isPlainRecord(recommendations) || !clean(recommendations.generatedAt)) {
    throw new StaffPrepPlanError(
      "STAFF_PREP_PLAN_MISSING",
      "The current weekly cocktail prep plan is not available.",
      409,
    );
  }
  if (clean(payload.generatedAt) !== clean(recommendations.generatedAt)) {
    throw new StaffPrepPlanError(
      "STAFF_PREP_PLAN_CHANGED",
      "The weekly plan changed. Reload the checklist before saving.",
      409,
    );
  }
  if (typeof payload.completed !== "boolean") {
    throw new StaffPrepPlanError(
      "STAFF_PREP_COMPLETION_REQUIRED",
      "Choose whether the cocktail is prepared.",
    );
  }

  const currentPlan = buildStaffPrepPlan(recommendations);
  const target = [...currentPlan.items, ...currentPlan.liquorRefills]
    .find((item) => item.id === clean(payload.itemId));
  if (!target) {
    throw new StaffPrepPlanError(
      "STAFF_PREP_ITEM_NOT_FOUND",
      "That cocktail is not on the current weekly prep plan.",
      409,
    );
  }

  const preparedBy = clean(payload.preparedBy).slice(0, MAX_PREPARER_LENGTH);
  if (payload.completed && !preparedBy) {
    throw new StaffPrepPlanError(
      "STAFF_PREPARER_REQUIRED",
      "Enter who prepared the cocktail before checking it off.",
    );
  }

  // Changing the bottle count can leave the tap ID unchanged on an open checklist.
  if (target.kind === "liquor-refill" && Object.hasOwn(payload, "expectedQuantity")
    && payload.expectedQuantity !== target.quantity) {
    throw new StaffPrepPlanError(
      "STAFF_LIQUOR_QUANTITY_CHANGED",
      "The refill quantity changed. Refresh the checklist and confirm the bottles added.",
      409,
    );
  }
  const actualQuantity = target.kind === "liquor-refill"
    ? Number(payload.actualQuantity ?? target.quantity)
    : null;
  if (payload.completed && target.kind === "liquor-refill"
    && (!Number.isInteger(actualQuantity) || actualQuantity < 1 || actualQuantity > 99)) {
    throw new StaffPrepPlanError(
      "STAFF_LIQUOR_QUANTITY_REQUIRED",
      "Enter the number of bottles actually added before checking it off.",
    );
  }

  const timestamp = now().toISOString();
  const prepChecklist = isPlainRecord(recommendations.prepChecklist)
    ? { ...recommendations.prepChecklist }
    : {};
  const legacyTargetId = target.kind === "liquor-refill" || target.prepAdditionId ? "" : legacyItemId(target.name);
  if (legacyTargetId && legacyTargetId !== target.id && isPlainRecord(prepChecklist[legacyTargetId])) {
    const legacySaved = prepChecklist[legacyTargetId];
    currentPlan.items
      .filter((item) => !item.prepAdditionId && legacyItemId(item.name) === legacyTargetId)
      .forEach((item) => {
        if (!isPlainRecord(prepChecklist[item.id])) prepChecklist[item.id] = { ...legacySaved };
      });
    delete prepChecklist[legacyTargetId];
  }
  if (payload.completed) {
    const existing = isPlainRecord(prepChecklist[target.id]) ? prepChecklist[target.id] : {};
    prepChecklist[target.id] = {
      completed: true,
      preparedBy,
      ...(target.kind === "liquor-refill" ? { actualQuantity } : {}),
      completedAt: clean(existing.completedAt) || timestamp,
      updatedAt: timestamp,
    };
  } else {
    delete prepChecklist[target.id];
  }

  return { ...recommendations, prepChecklist };
}
