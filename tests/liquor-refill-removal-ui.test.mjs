import assert from "node:assert/strict";
import test from "node:test";
import { renderWeeklyPlanLiquorRefillRows } from "../public/weekly-plan-view.mjs";
import { bindWeeklyPrepAdder } from "../public/weekly-prep-add.mjs";

const generatedAt = "2026-12-21T16:41:14.981Z";
const requestId = "4a5aa9df-1047-4b94-9975-87c61a552412";
const raspberry = { name: "Absolut Raspberri Vodka", id: "liquor-refill:absolut%20raspberri%20vodka:9", quantity: 5, tapNumbers: [9] };
const vanilla = { name: "Absolut Vanilia Vodka", id: "liquor-refill:absolut%20vanilia%20vodka:10", quantity: 3, tapNumbers: [10] };
const grouped = { name: "Don Julio Blanco Tequila", id: "liquor-refill:don%20julio%20blanco%20tequila:4-91", quantity: 4, tapNumbers: [4, 91] };
const row = item => ({ ...item, completionItem: item });
const render = items => renderWeeklyPlanLiquorRefillRows(items, { editable: true });

test("each saved Absolut refill has its own owner removal beside the usual checkoff", () => {
  const html = render([row(raspberry), row(vanilla)]);
  for (const [index, item] of [raspberry, vanilla].entries()) {
    assert.ok(html.includes(`data-prep-subtract="${item.id}"`));
    assert.ok(html.includes(`data-prep-quantity="${item.quantity}"`));
    assert.ok(html.includes(`data-finish-prep-item="${item.id}"`));
    assert.ok(html.includes(`aria-describedby="refill-subtract-status-${index + 1}"`));
    assert.ok(html.includes(`id="refill-subtract-status-${index + 1}" data-prep-subtract-status role="status"`));
    assert.ok(html.includes(`Remove the entire refill for ${item.name} (Tap ${item.tapNumbers[0]}, ${item.quantity} bottles)`));
  }
  assert.equal(html.match(/dashboard-owner-only" data-prep-subtract=/g).length, 2);
  assert.doesNotMatch(html, /data-prep-confirm=/);
});

test("refill controls require matching unfinished saved work and respect completion saves", () => {
  assert.doesNotMatch(renderWeeklyPlanLiquorRefillRows([row(vanilla)]), /data-prep-subtract=/);
  const html = render([raspberry, row({ ...vanilla, completed: true }), { ...row(vanilla), quantity: 2 }]);
  assert.doesNotMatch(html, /data-prep-subtract=/);
  assert.match(html, /3 bottles added/);
  assert.match(render([{ ...row(vanilla), completionSaving: true }]), /disabled>&times;/);
});

function fixture(item, options = {}) {
  const html = render([row(item)]);
  const value = name => html.match(new RegExp(`data-prep-${name}="([^"]+)"`))?.[1];
  const rowStatus = { dataset: {} };
  const control = { addEventListener() {} };
  const panel = { querySelector: () => control, querySelectorAll: () => [] };
  const button = {
    disabled: false, textContent: "×",
    dataset: { prepSubtract: value("subtract"), prepQuantity: value("quantity"), prepConfirm: value("confirm") },
    closest: selector => selector === ".weekly-plan-label-item" ? { querySelector: () => rowStatus } : null,
    addEventListener(type, handler) { this[type] = handler; },
    setAttribute(name, text) { this[name] = text; },
    removeAttribute(name) { delete this[name]; },
  };
  const root = {
    dataset: { generatedAt },
    querySelector: selector => selector === "[data-prep-tap-adder]" ? panel : null,
    querySelectorAll: selector => selector === "[data-prep-subtract]" ? [button] : [],
  };
  const posts = [];
  let reloads = 0;
  bindWeeklyPrepAdder(root, {
    createRequestId: () => requestId,
    request: async payload => {
      if (!payload) return { generatedAt, revision: 7 };
      posts.push(payload);
      return { message: "Refill removed from prep." };
    },
    reload: () => { reloads += 1; },
    ...options,
  });
  return { button, rowStatus, posts, reloads: () => reloads };
}

test("one click removes the displayed bottle count, blocks a second click and reloads once", async () => {
  for (const item of [raspberry, vanilla]) {
    const ui = fixture(item);
    const saving = ui.button.click();
    assert.equal(ui.button.disabled, true);
    assert.equal(ui.button["aria-busy"], "true");
    assert.match(ui.rowStatus.textContent, /Removing the refill/);
    await ui.button.click();
    await saving;
    assert.deepEqual(ui.posts, [{ action: "subtract", itemId: item.id, expectedQuantity: item.quantity, expectedRevision: 7, generatedAt, requestId }]);
    assert.equal(ui.reloads(), 1);
    assert.equal(ui.button["aria-label"], "Refill removed from prep");
  }
});

test("a grouped refill identifies every tap and leaves the plan alone when canceled", async () => {
  let confirmed = false;
  const ui = fixture(grouped, { confirmRemoval: message => {
    assert.match(message, /Don Julio Blanco Tequila \(Taps 4, 91, 4 bottles\)/);
    assert.match(message, /Supplier orders stay unchanged/);
    return confirmed;
  } });
  await ui.button.click();
  assert.equal(ui.posts.length, 0);
  assert.equal(ui.button.disabled, false);
  confirmed = true;
  await ui.button.click();
  assert.equal(ui.posts[0].itemId, grouped.id);
  assert.equal(ui.posts[0].expectedQuantity, 4);
});

test("stale plans and invalid quantities fail beside the refill without posting", async () => {
  let reads = 0;
  const ui = fixture(raspberry, { request: async payload => {
    assert.equal(payload, undefined);
    reads += 1;
    return { generatedAt: "2026-12-28T16:41:14.981Z", revision: 8 };
  } });
  await ui.button.click();
  assert.match(ui.rowStatus.textContent, /weekly plan changed/i);
  assert.equal(ui.rowStatus.dataset.error, "true");
  assert.equal(ui.button.disabled, false);
  ui.button.dataset.prepQuantity = "0";
  await ui.button.click();
  assert.match(ui.rowStatus.textContent, /Refresh the plan/);
  assert.equal(reads, 1);
  assert.equal(ui.reloads(), 0);
});
