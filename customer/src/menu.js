// The API sends decimal strings. Keep all cart arithmetic in minor units.
const cents = value => Math.round(Number(value) * 100);
export const minimum = group => Math.max(Number(group.required), group.minimum);
export const diets = { veg: "Vegetarian", nonveg: "Non-vegetarian", egg: "Egg" };

export function catalog(items) {
  return items.map(product => {
    const variants = product.variants.filter(v => v.available);
    const groups = product.groups.filter(g => g.available !== false).map(g => ({
      ...g, options: g.options.filter(o => o.available),
    })).filter(g => g.options.length || minimum(g));
    const available = product.available && (!product.variants.length || variants.length > 0)
      && groups.every(g => g.options.length >= minimum(g));
    const base = variants.length ? Math.min(...variants.map(v => cents(v.price))) : cents(product.price);
    const required = groups.reduce((sum, g) => sum + g.options.map(o => cents(o.price))
      .sort((a, b) => a - b).slice(0, minimum(g)).reduce((a, b) => a + b, 0), 0);
    return {
      ...product, groups, variants, available, startPrice: base + required,
      variantsById: new Map(variants.map(v => [String(v.id), v])),
      custom: !!(groups.length || variants.length),
      diet: Object.hasOwn(diets, product.food_type) ? product.food_type : product.is_veg ? "veg" : "",
      spicy: /^(?:(?:extra|very|medium|super)[ -])?(?:spicy|hot|fiery)$/i.test(product.spice?.trim()),
      keywords: [product.name, product.description, product.category].join(" ").toLowerCase(),
    };
  });
}

export const defaultFilters = { query: "", category: "", diet: "", sort: "", available: false, recommended: false, spicy: false };

export function sections(items, filters) {
  const { query, category, diet, sort, available, recommended, spicy } = filters;
  const search = query.trim().toLowerCase();
  const groups = new Map();
  for (const item of items) {
    if ((category && category !== item.category) || (diet && item.diet !== diet)
        || (available && !item.available) || (recommended && !item.recommended)
        || (spicy && !item.spicy) || !item.keywords.includes(search)) continue;
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }
  for (const rows of groups.values()) {
    if (sort === "time") rows.sort((a, b) => (a.prep_minutes ?? Infinity) - (b.prep_minutes ?? Infinity));
    if (sort === "low" || sort === "high") rows.sort((a, b) => (a.startPrice - b.startPrice) * (sort === "low" ? 1 : -1));
  }
  return [...groups];
}

// Preserve the stored visit format. Integer option IDs enumerate in ascending order.
export function selectionKey(product, variant, extras) {
  if (!product.custom) return String(product.id);
  const choices = Object.entries(extras).filter(([, n]) => n).map(([id, n]) => id + "x" + n);
  return [product.id, variant ?? "", ...choices].join(":");
}

export function cartLine(product, key) {
  const [productId, variantId, ...keys] = key.split(":");
  if (!product?.available || String(product.id) !== productId) return null;
  const variant = product.variantsById.get(variantId);
  if ((variantId || product.variants.length) && !variant) return null;
  if (keys.length > 100 || keys.some(pair => !/^[1-9]\d*x[1-9]\d?$/.test(pair))) return null;
  const selections = new Map(keys.map(pair => pair.split("x").map(Number)));
  if (selections.size !== keys.length) return null;
  let price = cents(variant?.price ?? product.price);
  const options = variant ? [variant.name] : [];
  const addons = [];
  let valid = true;
  for (const group of product.groups) {
    let count = 0;
    for (const option of group.options) {
      if (!selections.has(option.id)) continue;
      const quantity = selections.get(option.id);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > (group.allow_quantity ? 99 : 1)) return null;
      count++;
      addons.push({ id: option.id, quantity });
      options.push((quantity > 1 ? quantity + " × " : "") + option.name);
      price += cents(option.price) * quantity;
    }
    if (count < minimum(group) || count > group.maximum) valid = false;
  }
  if (addons.length !== keys.length) return null;
  return { price, valid, options, payload: { product_id: product.id, variant_id: variant?.id, addons } };
}

export function indexProducts(items) {
  const lookup = new Map();
  for (const product of items) lookup.set(String(product.id), product);
  return lookup;
}

export function basket(items, visit, max = 99) {
  // A refreshed checkout can supply an array. Repeated edits reuse the current index.
  const lookup = items instanceof Map ? items : indexProducts(items);
  const counts = new Map();
  let count = 0, subtotal = 0;
  const entries = Object.entries(visit.cart).map(([key, quantity]) => {
    const id = key.split(":")[0];
    const product = lookup.get(id);
    const line = cartLine(product, key);
    const previous = visit.prices?.[key];
    const changed = line && previous != null && previous !== line.price;
    count += quantity;
    counts.set(id, (counts.get(id) || 0) + quantity);
    if (line?.valid) subtotal += quantity * line.price;
    return { key, quantity, product, line, changed };
  });
  const invalid = entries.length > 100 || entries.some(entry => !entry.line?.valid) ||
    [...counts.values()].some(n => n > max);
  return { entries, subtotal, count, counts, invalid, changed: entries.some(entry => entry.changed) };
}
