import test from "node:test";
import { loadVisit } from "../src/live-order.js";
import assert from "node:assert/strict";
import { basket, cartLine, catalog, defaultFilters, indexProducts, sections, selectionKey } from "../src/menu.js";

const product = {
  id: 1, name: "One", category: "First", description: "Baked", price: "2.01",
  available: true, food_type: "veg", groups: [], variants: [],
};
const choice = {
  ...product,
  variants: [{ id: 3, price: "1.10", available: true }, { id: 4, price: "0.01", available: false }],
  groups: [{
    required: true, minimum: 0, maximum: 1, allow_quantity: true,
    options: [{ id: 5, price: "0.20", available: true }, { id: 6, price: "0.40", available: true }],
  }],
};

test("case insensitive menu search combines category, diet, spice and availability", () => {
  const menu = catalog([product, { ...product, id: 2, food_type: "egg", spice: "Hot" },
    { ...product, id: 3, category: "Second", available: false, spice: "Not spicy" }]);
  const filter = values => sections(menu, { ...defaultFilters, ...values }).flatMap(([, rows]) => rows.map(p => p.id));
  assert.deepEqual(filter({ query: " BAKED ", category: "First", diet: "veg" }), [1]);
  assert.deepEqual(filter({ query: "second" }), [3]);
  assert.deepEqual(filter({ query: "one", spicy: true }), [2]);
  assert.deepEqual(filter({ query: "SECOND", available: true }), []);
});

test("sorts by purchasable price and known preparation times within each category", () => {
  const menu = catalog([product, { ...choice, id: 2, prep_minutes: 10 }]);
  const sorted = sort => sections(menu, { ...defaultFilters, sort })[0][1].map(p => p.id);
  assert.deepEqual(sorted("low"), [2, 1]);
  assert.deepEqual(sorted("high"), [1, 2]);
  assert.deepEqual(sorted("time"), [2, 1]);
  assert.equal(menu[1].startPrice, 130);
});

test("cart keys preserve options and use whole minor units for quantity arithmetic", () => {
  const [item] = catalog([choice]);
  const a = selectionKey(item, 3, { 6: 0, 5: 2 });
  const b = selectionKey(item, 3, { 6: 1 });
  const visit = { cart: { [a]: 3, [b]: 1 } };
  const cart = basket([item], visit, 4);
  assert.equal(a, "1:3:5x2");
  assert.equal(cart.subtotal, 600);
  assert.equal(cart.count, 4);
  assert.equal(cart.invalid, false);
  assert.equal(cart.entries.length, 2);
  assert.equal(basket([item], visit, 3).invalid, true);
  assert.deepEqual(cartLine(item, a).payload, { product_id: 1, variant_id: 3, addons: [{ id: 5, quantity: 2 }] });
});

test("rejects missing required options, duplicates, sold-out variants and invalid quantities", () => {
  const items = catalog([choice]);
  for (const key of ["1:3", "1:4:5x1", "1:3:5x1:5x1", "1:3:5x1:6x1", "1:3:5x100", "1:3:7x1"]) {
    assert.equal(basket(items, { cart: { [key]: 1 } }).invalid, true, key);
  }
});

test("saved cart quantities must be valid integers before the visit is restored", t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  const id = crypto.randomUUID();
  let quantity = 1;
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: () => JSON.stringify({ id, note: "", cart: { 1: quantity } }),
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete globalThis.sessionStorage;
  });
  assert.equal(loadVisit("seat").id, id);
  for (quantity of [0, -1, 0.1, "3", 100]) assert.deepEqual(loadVisit("seat").cart, {});
});

test("cart edits reuse the product index and refreshes discard old variants", () => {
  const lookup = indexProducts(catalog([choice]));
  const key = "1:3:5x2";
  const visit = { cart: { [key]: 2 } };
  assert.equal(lookup.get("1").variantsById.get("3").price, "1.10");
  assert.equal(basket(lookup, visit).subtotal, 300);
  assert.equal(basket(lookup, {cart: { [key]: 1 }}).subtotal, 150);
  const updated = indexProducts(catalog([{ ...choice, variants: choice.variants.slice(1) }]));
  assert.equal(basket(updated, visit).invalid, true);
  assert.equal(cartLine(lookup.get("1"), "1:3:5x2x3"), null);
});

test("stored cart detects changed prices and missing products before checkout", () => {
  const visit = { cart: { 1: 2 }, prices: { 1: 201 } };
  assert.equal(basket(catalog([product]), visit).changed, false);
  assert.equal(basket(catalog([{ ...product, price: "2.02" }]), visit).changed, true);
  assert.equal(basket([], visit).invalid, true);
  assert.equal(basket(catalog([{ ...product, available: false }]), visit).invalid, true);
});
