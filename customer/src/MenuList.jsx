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
    <div className="dish-grid" aria-hidden="true">
      {[0, 1, 2, 3].map(n => <div className="skeleton-card" key={n}><i /><i /><i /></div>)}
    </div>
  </div>;
}

function FilterChips({ items, filters, change, active }) {
  const options = Object.keys(diets).filter(key => items.some(p => p.diet === key));
  const flags = [["recommended", "Recommended"], ["available", "Available"], ["spicy", "Spicy"]]
    .filter(([key]) => items.some(p => p[key]) && items.some(p => !p[key]));
  const sort = { low: "Price ↑", high: "Price ↓", time: "Prep time" };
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

function DishCard({ product, count, setDetail, disabled, limit, quantity, priority }) {
  const open = () => setDetail(product);
  const money = useMoney();
  const { name, available, diet, custom, description, prep_minutes, recommended } = product;
  return <article className="dish" data-dish={product.id} data-sold={!available}>
    <div className="dish-media">
      <DishImage src={product.image_url} priority={priority} fallback="cloche" />
      {recommended && <span className="recommended"><Icon name="star" />Recommended</span>}
    </div>
    <div className="dish-copy">
      <h3><button aria-haspopup="dialog" onClick={open}>{name}</button></h3>
      {description && <p className="dish-description">{description}</p>}
      <div className="dish-tags">
        <Diet diet={diet} short />
        {prep_minutes ? <span className="prep"><Icon name="clock" />{prep_minutes} min</span> : null}
      </div>
    </div>
    <div className="dish-footer">
      <div className="dish-price-block">
        <strong className="dish-price">
          {custom && <span className="dish-price-prefix">From </span>}{money(product.startPrice / 100)}
        </strong>
        {available && (count >= limit || custom) && <small className="dish-quantity-note">
          {count >= limit ? "Limit reached" : count ? count + " in cart" : "Customisable"}
        </small>}
      </div>
      <div className="dish-action">
        {!available ? <strong className="sold-label">Sold out</strong> :
          !custom && count ? <Stepper name={name} value={count} max={limit} disabled={disabled}
            change={delta => quantity(String(product.id), delta)} /> :
            <button className="add" aria-label={"Add " + name} disabled={disabled || count >= limit}
              aria-haspopup={custom ? "dialog" : undefined}
              onClick={custom ? open : () => quantity(String(product.id), 1)}>
              <Icon name="plus" />
            </button>}
      </div>
    </div>
  </article>;
}

const ProductCard = memo(DishCard);

export default function MenuList({ items, location, scrollArea, cart, disabled, quantity, refresh, refreshing, note }) {
  const [filters, setFilters] = useState(defaultFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [detail, setDetail] = useState(null);
  const search = useRef(null);
  const categories = useMemo(() => {
    const photos = new Map();
    for (const item of items) {
      if (!photos.get(item.category)) photos.set(item.category, item.image_url);
    }
    return photos;
  }, [items]);
  const groups = useMemo(() => sections(items, filters), [items, filters]);
  const limit = location.maxQuantity ?? 99;
  const list = location.appearance?.layout === "list";
  const filtering = Boolean(filters.sort || filters.diet || filters.available || filters.recommended || filters.spicy);
  function change(values) {
    setFilters({ ...filters, ...values });
    scrollArea.current.scrollTop = 0;
  }
  const title = location.appearance?.title?.trim();
  const customTitle = Boolean(title && !["menu", location.restaurant, ...categories.keys()]
    .some(name => name.toLowerCase() === title.toLowerCase()));
  const heading = <h2 className="catalog-title" data-custom={customTitle}>
    {customTitle ? title : <>Hungry? <span>Explore the menu.</span></>}
  </h2>;
  if (!items.length) return <>
    {heading}
    <EmptyState icon="dishes" title="No dishes available">
      <p>Check back with the restaurant in a little while.</p>
      <button className="text-action" onClick={refresh} disabled={refreshing}><Icon name="refresh" />Refresh menu</button>
    </EmptyState>
  </>;
  const products = (rows, firstGroup = true) => rows.map((product, i) =>
    <ProductCard product={product} key={product.id} priority={firstGroup && i < 2}
      count={cart.counts.get(String(product.id)) || 0} limit={limit} setDetail={setDetail}
      disabled={disabled} quantity={quantity} />);
  return <>
    {heading}
    <div className="menu-tools">
      <div className="search-row">
        <div className="search-box">
          <Icon name="search" />
          <input ref={search} type="search" aria-label="Search dishes" placeholder="Search dishes or drinks"
            value={filters.query} onChange={e => change({ query: e.target.value })} />
          {filters.query && <button aria-label="Clear search" onClick={() => {
            change({ query: "" }); search.current.focus();
          }}><Icon name="close" /></button>}
        </div>
        {(items.length > 1 || filtering) && <button className="round-action filter-toggle" aria-label="Filter and sort dishes"
          aria-expanded={showFilters} aria-controls="dish-filters" data-active={filtering} onClick={() => setShowFilters(!showFilters)}>
          <Icon name="sliders" />
        </button>}
      </div>
      <div id="dish-filters" hidden={!showFilters}>
        <FilterChips items={items} filters={filters} change={change} active={filtering} />
      </div>
      {categories.size > 1 && <div role="group" aria-label="Categories" className="categories strip">
        {[["", ""], ...categories].map(([category, photo]) => <button key={category} aria-pressed={filters.category === category}
          aria-label={category || "All dishes"}
          onClick={event => {
            event.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest" });
            change({ category });
          }}>
          <DishImage src={photo} fallback={category ? "cloche" : "dishes"} />
          <span>{category || "All"}</span>
        </button>)}
      </div>}
    </div>
    <span className="sr-only" role="status">{groups.reduce((n, [, rows]) => n + rows.length, 0)} results</span>
    {!groups.length ? <EmptyState icon="search" title="No matching dishes">
      <p>Try another name or check all categories.</p>
      <button className="text-action" onClick={() => change(defaultFilters)}>Clear filters</button>
    </EmptyState> : list ? groups.map(([category, rows], i) => <section key={category} className="category">
      <h2>{category}</h2>
      <div className="dish-grid">{products(rows, i === 0)}</div>
    </section>) : <div className="dish-grid">{products(groups.flatMap(([, rows]) => rows))}</div>}
    {detail && <ProductDetails product={detail} location={location} note={note} disabled={disabled}
      remaining={limit - (cart.counts.get(String(detail.id)) || 0)} onClose={() => setDetail(null)}
      add={(key, qty, instructions) => { quantity(key, qty, instructions); setDetail(null); }} />}
  </>;
}
