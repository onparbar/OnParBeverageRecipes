function positiveInteger(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function normalizeSnapshot(snapshot) {
  return {
    updatedAt: String(snapshot?.updatedAt || "").trim(),
    items: Array.isArray(snapshot?.items) ? snapshot.items : [],
    deviceLevels: snapshot?.deviceLevels && typeof snapshot.deviceLevels === "object"
      ? snapshot.deviceLevels
      : {},
  };
}

function validateCompleteSnapshot(snapshot, expectedTapNumbers) {
  const expected = expectedTapNumbers.map(positiveInteger).filter(Boolean);
  const expectedSet = new Set(expected);
  if (!expected.length || expectedSet.size !== expected.length) {
    return { valid: false, issue: "The saved wall tap list is incomplete." };
  }

  const normalized = normalizeSnapshot(snapshot);
  const seen = new Set();
  for (const item of normalized.items) {
    const tapNumber = positiveInteger(item?.tapNumber);
    const productName = String(item?.name || item?.tapProduct || "").trim();
    if (!tapNumber || !positiveInteger(item?.plu) || !productName || seen.has(tapNumber)) {
      return { valid: false, issue: "PMB returned an incomplete or duplicate tap." };
    }
    seen.add(tapNumber);
  }

  const exactWall = seen.size === expectedSet.size
    && [...expectedSet].every((tapNumber) => seen.has(tapNumber));
  if (!exactWall) {
    return { valid: false, issue: "PMB did not return the complete saved wall." };
  }

  return {
    valid: true,
    snapshot: {
      ...normalized,
      items: normalized.items.slice().sort((a, b) => positiveInteger(a.tapNumber) - positiveInteger(b.tapNumber)),
    },
  };
}

export function selectPmbCurrentTapSnapshot({
  candidate,
  fallback,
  expectedTapNumbers = [],
} = {}) {
  const candidateResult = validateCompleteSnapshot(candidate, expectedTapNumbers);
  if (candidateResult.valid) {
    return {
      accepted: true,
      source: "candidate",
      snapshot: candidateResult.snapshot,
      issue: "",
    };
  }

  const fallbackResult = validateCompleteSnapshot(fallback, expectedTapNumbers);
  return {
    accepted: false,
    source: fallbackResult.valid ? "fallback" : "none",
    snapshot: fallbackResult.valid ? fallbackResult.snapshot : null,
    issue: candidateResult.issue,
  };
}

export function getLastKnownPmbTapAssignment(tapNumber, snapshots, weeklyUsageItems = []) {
  const tap = positiveInteger(tapNumber);
  if (!tap) return null;

  let latest = null;
  for (const snapshot of snapshots) {
    const time = Date.parse(snapshot?.updatedAt);
    if (!Number.isFinite(time) || (latest && time <= latest.time)) continue;
    if (!Array.isArray(snapshot.items)) continue;
    const matches = snapshot.items.filter((item) => positiveInteger(item?.tapNumber) === tap);
    if (matches.length !== 1) continue;
    const item = matches[0];
    const productName = String(item.name || item.tapProduct || "").trim();
    if (!productName) continue;
    latest = {
      time,
      assignment: { productName, internalProductId: positiveInteger(item.plu) || null, updatedAt: snapshot.updatedAt },
    };
  }
  if (latest) return latest.assignment;

  const matches = weeklyUsageItems.filter((item) => positiveInteger(item.tapNumber) === tap
    && positiveInteger(item.plu) && !item.hidden && !item.reportOnly && !item.tapAssignmentUnknown);
  const item = matches.length === 1 ? matches[0] : null;
  const productName = String(item?.name || "").trim();
  return productName ? { productName, internalProductId: positiveInteger(item.plu) } : null;
}
