import { memo, useMemo, useRef, useState } from "react";
import { useMoney } from "../../shared/Currency.jsx";
import { Icon } from "./shared.jsx";
import { defaultFilters, diets, sections } from "./menu.js";
import { DishImage, Diet, Stepper, ProductDetails } from "./Choices.jsx";

export function EmptyState({ icon, title, children }) {
  return <div className="empty-state">
    <span><Icon name={icon} /></span><h2>{title}</h2>{children}
  </div>;
}

export function MenuSkeleton() {
  return <div role="status" className="skeleton">
    <span className="sr-only">Loading menu…</span>
    <div className="skeleton-bar" />
    {[0, 1, 2].map(n => <div key={n}><i /><i /><i /><i /></div>)}
  </div>;
}

function FilterChips({ items, filters, change }) {
  const options = Object.keys(diets).filter(key => items.some(p => p.diet === key));
  const flags = [["recommended", "Recommended"], ["available", "Available"], ["spicy", "Spicy"]]
    .filter(([key]) => items.some(p => p[key]) && items.some(p => !p[key]));
  const sort = { low: "Price ↑", high: "Price ↓", time: "Prep time" };
  const active = filters.sort || filters.diet || flags.some(([key]) => filters[key]);
  return <div className="filter-row strip" role="group" aria-label="Filter and sort dishes">
    {active && <button className="reset" onClick={() => change(defaultFilters)}>Reset</button>}
    <label className="sort" data-selected={!!filters.sort}>
      <Icon name="sort" />{sort[filters.sort] || "Sort"}<Icon name="down" />
      <select aria-label="Sort within categories" value={filters.sort} onChange={e => change({ sort: e.target.value })}>
        <option value="">Default order</option>
        <option value="low">Price: Low to high</option><option value="high">Price: High to low</option>
        {items.some(p => p.prep_minutes) && <option value="time">Preparation time</option>}
      </select>
    </label>
    {options.map(diet => <button key={diet} aria-pressed={filters.diet === diet}
      onClick={() => change({ diet: filters.diet === diet ? "" : diet })}>
      <Diet diet={diet} short />
    </button>)}
    {flags.map(([key, label]) => <button key={key} aria-pressed={filters[key]}
      onClick={() => change({ [key]: !filters[key] })}>
      {filters[key] && <Icon name="tick" />}{label}
    </button>)}
  </div>;
}

function DishRow({ product, count, setDetail, disabled, limit, quantity, priority }) {
  const open = () => setDetail(product);
  const money = useMoney();
  const { name, available, diet, custom, description, prep_minutes, recommended } = product;
  return <article className="dish" data-dish={product.id} data-sold={!available}>
    <div className="dish-copy">
      <div className="dish-tags">
        <Diet diet={diet} />
        {recommended && <span className="recommended"><Icon name="star" />Recommended</span>}
      </div>
      <h3><button aria-haspopup="dialog" onClick={open}>{name}</button></h3>
      <strong className="dish-price">{custom && "From "}{money(product.startPrice / 100)}</strong>
      {description && <p className="dish-description">{description}</p>}
      {prep_minutes && <span className="prep"><Icon name="clock" />{prep_minutes} min</span>}
    </div>
    <div className="dish-side">
      <DishImage src={product.image_url} priority={priority} />
      <div className="dish-action">
        {!available ? <strong className="sold-label">Sold out</strong> :
          !custom && count ? <Stepper name={name} value={count} max={limit} disabled={disabled}
            change={delta => quantity(String(product.id), delta)} /> :
            <button className="add" aria-label={"Add " + name} disabled={disabled || count >= limit}
              aria-haspopup={custom ? "dialog" : undefined}
              onClick={custom ? open : () => quantity(String(product.id), 1)}>
              ADD<Icon name="plus" />
            </button>}
        {available && count >= limit ? <small>Limit reached</small> :
          custom && available && <small>{count ? count + " in cart" : "Customisable"}</small>}
      </div>
    </div>
  </article>;
}

const ProductCard = memo(DishRow);

export default function MenuList({ items, location, scrollArea, cart, disabled, quantity, refresh, refreshing, note }) {
  const [filters, setFilters] = useState(defaultFilters);
  const [detail, setDetail] = useState(null);
  const search = useRef(null);
  const categories = useMemo(() => [...new Set(items.map(p => p.category))], [items]);
  const groups = useMemo(() => sections(items, filters), [items, filters]);
  const limit = location.maxQuantity ?? 99;
  function change(values) {
    setFilters({ ...filters, ...values });
    scrollArea.current.scrollTop = 0;
  }
  if (!items.length) return <EmptyState icon="dishes" title="No dishes available">
    <p>Check back with the restaurant in a little while.</p>
    <button className="text-action" onClick={refresh} disabled={refreshing}><Icon name="refresh" />Refresh menu</button>
  </EmptyState>;
  const title = location.appearance?.title?.trim();
  return <>
    <div className="menu-tools">
      <div className="search-row">
        <div className="search-box">
          <Icon name="search" />
          <input ref={search} type="search" aria-label="Search dishes" placeholder="Search for dishes, drinks and more..."
            value={filters.query} onChange={e => change({ query: e.target.value })} />
          {filters.query && <button aria-label="Clear search" onClick={() => {
            change({ query: "" }); search.current.focus();
          }}><Icon name="close" /></button>}
        </div>
        <button className="round-action" aria-label="Refresh menu" onClick={refresh} disabled={refreshing}>
          <Icon name="refresh" />
        </button>
      </div>
      {items.length > 1 && <FilterChips items={items} filters={filters} change={change} />}
      {categories.length > 1 && <div role="group" aria-label="Categories" className="categories strip">
        {["", ...categories].map(category => <button key={category} aria-pressed={filters.category === category}
          onClick={event => {
            event.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest" });
            change({ category });
          }}>{category || "All"}</button>)}
      </div>}
    </div>
    <span className="sr-only" role="status">{groups.reduce((n, [, rows]) => n + rows.length, 0)} results</span>
    {title && !["menu", location.restaurant.toLowerCase(), ...categories.map(c => c.toLowerCase())].includes(title.toLowerCase()) &&
      <p className="menu-title">{title}</p>}
    {groups.length ? groups.map(([category, rows], i) => <section key={category} className="category">
      <h2>{category}<span>{rows.length}</span></h2>
      <div className="dish-grid">
        {rows.map((product, j) => <ProductCard product={product} key={product.id} priority={i === 0 && j < 2}
          count={cart.counts.get(String(product.id)) || 0} limit={limit} setDetail={setDetail}
          disabled={disabled} quantity={quantity} />)}
      </div>
    </section>) : <EmptyState icon="search" title="No matching dishes">
      <p>Try another name or check all categories.</p>
      <button className="text-action" onClick={() => change(defaultFilters)}>Clear filters</button>
    </EmptyState>}
    {detail && <ProductDetails product={detail} location={location} note={note} disabled={disabled}
      remaining={limit - (cart.counts.get(String(detail.id)) || 0)} onClose={() => setDetail(null)}
      add={(key, qty, instructions) => { quantity(key, qty, instructions); setDetail(null); }} />}
  </>;
}
