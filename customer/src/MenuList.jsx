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

function FilterChips({ items, filters, change, active, hasFavorites }) {
  const options = Object.keys(diets).filter(key => items.some(p => p.diet === key));
  const flags = [["recommended", "Recommended"], ["available", "Available"], ["spicy", "Spicy"]]
    .filter(([key]) => items.some(p => p[key]) && items.some(p => !p[key]));
  const sort = { low: "Price ↑", high: "Price ↓", time: "Prep time" };
  return <div className="filter-row strip" role="group" aria-label="Filter and sort dishes">
    {active && <button className="reset" onClick={() => change(initialFilters)}>Reset</button>}
    <label className="sort" data-selected={!!filters.sort}>
      <Icon name="sort" />{sort[filters.sort] || "Sort"}<Icon name="down" />
      <select aria-label="Sort within categories" value={filters.sort} onChange={e => change({ sort: e.target.value })}>
        <option value="">Default order</option>
        <option value="low">Price: Low to high</option><option value="high">Price: High to low</option>
        {items.some(p => p.prep_minutes) && <option value="time">Preparation time</option>}
      </select>
    </label>
    {(hasFavorites || filters.favorites) && <button aria-pressed={filters.favorites}
      onClick={() => change({ favorites: !filters.favorites })}>
      <Icon name="heart" />Favorites
    </button>}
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

function DishPrice({ product }) {
  const money = useMoney();
  return <strong className="dish-price">
    {product.custom && <small>From </small>}{money(product.startPrice / 100)}
  </strong>;
}

function FeaturedDish({ product, onOpen }) {
  return <button className="featured" aria-haspopup="dialog" onClick={() => onOpen(product)}>
    <span className="featured-copy">
      <span>{product.recommended ? "Chef’s pick" : "Featured dish"}</span>
      <strong className="featured-name">{product.name}</strong>
      <DishPrice product={product} />
      <span className="featured-arrow"><Icon name="arrow" /></span>
    </span>
    <DishImage src={product.image_url} priority fallback="bowl" />
  </button>;
}

const ProductCard = memo(function DishCard({ product, count, setDetail, disabled, limit, quantity, priority }) {
  const open = () => setDetail(product);
  const { name, available, custom } = product;
  return <article className="dish" data-tone={product.tone} data-dish={product.id} data-sold={!available}>
    <DishImage src={product.image_url} priority={priority} fallback="bowl" />
    <h3><button aria-haspopup="dialog" onClick={open}>{name}</button></h3>
    <DishPrice product={product} />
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
  </article>;
});

const initialFilters = { ...defaultFilters, favorites: false };

export default function MenuList({ items, location, scrollArea, cart, disabled, quantity, refresh, refreshing,
  favorites, toggleFavorite }) {
  const [filters, setFilters] = useState(initialFilters);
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
  const results = useMemo(() => {
    const source = filters.favorites ? items.filter(item => favorites.includes(item.id)) : items;
    return sections(source, filters).flatMap(([, rows]) => rows);
  }, [items, filters, favorites]);
  const limit = location.maxQuantity ?? 99;
  const filtering = Boolean(filters.sort || filters.diet || filters.available || filters.recommended || filters.spicy || filters.favorites);
  const browsing = !filtering && !filters.query.trim() && !filters.category;
  const featured = browsing && items.length > 1 && (
    items.find(item => item.available && item.recommended && item.image_url) ||
    items.find(item => item.available && item.recommended) ||
    items.find(item => item.available && item.image_url) ||
    items.find(item => item.available)
  );
  const title = location.appearance?.title?.trim();
  const customTitle = title && !["menu", location.restaurant, ...categories.keys()]
    .some(name => name.toLowerCase() === title.toLowerCase());
  const heading = filters.category || (filters.query.trim() ? "Search results" :
    filters.favorites ? "Favorites" : customTitle ? title : "Popular dishes");

  function change(values) {
    setFilters({ ...filters, ...values });
    scrollArea.current.scrollTop = 0;
  }

  if (!items.length) return <EmptyState icon="dishes" title="No dishes available">
    <button className="text-action" onClick={refresh} disabled={refreshing}><Icon name="refresh" />Refresh menu</button>
  </EmptyState>;

  return <div className="catalog">
    <div className="search-row">
      <Icon name="search" />
      <input ref={search} type="search" aria-label="Search dishes" placeholder="Search dishes"
        value={filters.query} onChange={e => change({ query: e.target.value })} />
      {filters.query && <button aria-label="Clear search" onClick={() => {
        change({ query: "" }); search.current.focus();
      }}><Icon name="close" /></button>}
      <button className="filter-toggle" aria-label="Filter and sort dishes"
        aria-expanded={showFilters} aria-controls="dish-filters" data-active={filtering} onClick={() => setShowFilters(!showFilters)}>
        <Icon name="sliders" />
      </button>
    </div>
    <div id="dish-filters" hidden={!showFilters}>
      <FilterChips items={items} filters={filters} change={change} active={filtering} hasFavorites={favorites.length > 0} />
    </div>
    {featured && <FeaturedDish product={featured} onOpen={setDetail} />}
    {categories.size > 1 && <div role="group" aria-label="Categories" className="categories strip">
      {[["", items.find(item => item.image_url)?.image_url], ...categories].map(([category, photo]) =>
        <button key={category} aria-pressed={filters.category === category} aria-label={category || "All dishes"}
          onClick={event => {
            event.currentTarget.scrollIntoView({ inline: "nearest", block: "nearest" });
            change({ category });
          }}>
          <DishImage src={photo} fallback={category ? "bowl" : "dishes"} />
          <span>{category || "All"}</span>
        </button>)}
    </div>}
    <span className="sr-only" role="status">{results.length} results</span>
    {results.length ? <>
      <h2 className="catalog-title" data-custom={customTitle && heading === title}>{heading}</h2>
      <div className="dish-grid">
        {results.map((product, index) => <ProductCard product={product} key={product.id} priority={index < 2}
          count={cart.counts.get(String(product.id)) || 0} limit={limit} setDetail={setDetail}
          disabled={disabled} quantity={quantity} />)}
      </div>
    </> : <EmptyState icon="search" title="No matching dishes">
      <button className="text-action" onClick={() => change(initialFilters)}>Clear filters</button>
    </EmptyState>}
    {detail && <ProductDetails product={detail} disabled={disabled}
      favorite={favorites.includes(detail.id)} toggleFavorite={() => toggleFavorite(detail.id)}
      remaining={limit - (cart.counts.get(String(detail.id)) || 0)} onClose={() => setDetail(null)}
      add={(key, qty) => { quantity(key, qty); setDetail(null); }} />}
  </div>;
}
