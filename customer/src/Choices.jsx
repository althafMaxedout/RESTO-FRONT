import { useState } from "react";
import { useMoney } from "../../shared/Currency.jsx";
import { Panel } from "./Panels.jsx";
import { Icon } from "./shared.jsx";
import { cartLine, diets, minimum, selectionKey } from "./menu.js";

export function Diet({ diet, short = false }) {
  if (!diet) return null;
  return <span className={"diet " + diet}>
    <i aria-hidden="true" />{short ? { veg: "Veg", nonveg: "Non-veg", egg: "Egg" }[diet] : diets[diet]}
  </span>;
}

export function DishImage({ src, priority = false, fallback }) {
  const [broken, setBroken] = useState(null);
  if (!src || broken === src) return fallback ? <div className="food-photo photo-placeholder"><Icon name={fallback} /></div> : null;
  return <div className="food-photo">
    <img key={src} src={src} alt="" loading={priority ? "eager" : "lazy"} referrerPolicy="no-referrer"
      onLoad={e => e.currentTarget.classList.add("loaded")} onError={() => setBroken(src)} />
  </div>;
}

export function Stepper({ name, value, change, max, min = 0, disabled = false }) {
  return <div className="stepper">
    <button aria-label={"Decrease " + name} disabled={disabled || value <= min} onClick={() => change(-1)}>
      <Icon name="minus" />
    </button>
    <output aria-label={name + " quantity"}>{value}</output>
    <button aria-label={"Increase " + name} disabled={disabled || value >= max} onClick={() => change(1)}>
      <Icon name="plus" />
    </button>
  </div>;
}

export function OrderNote({ value, change, disabled = false }) {
  return <label className="order-note">Kitchen notes
    <textarea rows={1} maxLength={500} placeholder="Any special requests?" disabled={disabled}
      value={value} onChange={e => change(e.target.value)} />
  </label>;
}

function AddOnGroup({ group, extras, select }) {
  const money = useMoney();
  const count = group.options.filter(o => extras[o.id]).length;
  const min = minimum(group);
  const single = group.maximum === 1;
  const rule = min === group.maximum ? "Choose " + min :
    min ? "Choose " + min + " to " + group.maximum : "Choose up to " + group.maximum;

  function update(id, quantity) {
    const next = { ...extras };
    if (single) for (const option of group.options) delete next[option.id];
    next[id] = quantity;
    select(next);
  }
  return <fieldset>
    <legend>{group.name}</legend>
    {(min > 0 || group.maximum < group.options.length) && <p>{rule} · {min ? "Required" : "Optional"}</p>}
    {group.options.map(option => {
      const n = extras[option.id] || 0;
      return <div key={option.id} className="option-row">
        <label>
          <input type={single && min ? "radio" : "checkbox"} name={"group-" + group.id}
            checked={!!n} disabled={!single && !n && count >= group.maximum}
            onChange={e => update(option.id, Number(e.target.checked))} />
          {option.name}<span>{Number(option.price) ? "+" + money(option.price) : "Free"}</span>
        </label>
        {group.allow_quantity && !!n && <Stepper name={option.name} value={n} max={99}
          change={delta => update(option.id, n + delta)} />}
      </div>;
    })}
  </fieldset>;
}

export function ProductDetails({ product, remaining, onClose, add, disabled, favorite, toggleFavorite }) {
  const money = useMoney();
  const { name, diet, image_url, description, variants, groups, available, spice, serving, allergens, prep_minutes } = product;
  const [variant, selectVariant] = useState(variants.find(v => v.is_default)?.id ?? variants[0]?.id);
  const [extras, setExtras] = useState({});
  const [quantity, setQuantity] = useState(1);
  const key = selectionKey(product, variant, extras);
  const line = cartLine(product, key);
  const total = (line?.price ?? product.startPrice) * quantity / 100;
  const blocked = !available ? "Sold out" : disabled ? "Ordering unavailable" :
    remaining < 1 ? "Quantity limit reached" : "";
  const actions = blocked ? <strong>{blocked}</strong> : <>
    <div className="sheet-checkout">
      <Stepper value={quantity} name={name} min={1} max={remaining} change={delta => setQuantity(quantity + delta)} />
      <button className="checkout" disabled={!line?.valid} onClick={() => add(key, quantity)}>
        Add to cart <span aria-live="polite">· {money(total)}</span>
      </button>
    </div>
    {!line?.valid && <p role="status">Check the required options before adding this dish.</p>}
  </>;

  return <Panel title="Dish details" dish={product} favorite={favorite} toggleFavorite={toggleFavorite}
    onClose={onClose} actions={actions}>
    <div className="dish-hero">
      <DishImage src={image_url} priority fallback="bowl" />
    </div>
    <div className="detail">
      <h3>{name}</h3>
      <strong className="detail-price">{money((line?.price ?? product.startPrice) / 100)}</strong>
      {description && <p>{description}</p>}
      {(diet || prep_minutes) && <div className="detail-summary">
        <Diet diet={diet} />
        {!!prep_minutes && <span className="prep"><Icon name="clock" />{prep_minutes} min</span>}
      </div>}
      {serving && <p><b>Serving</b> {serving}</p>}
      {spice && <p><b>Spice level</b> {spice}</p>}
      {allergens && <p><b>Allergens</b> {allergens}</p>}
      {!blocked && <>
        {!!variants.length && <fieldset>
          <legend>Choose a portion</legend>
          {variants.map(v => <label key={v.id}>
            <input type="radio" name="variant" checked={variant === v.id} onChange={() => selectVariant(v.id)} />
            {v.name}<span>{money(v.price)}</span>
          </label>)}
        </fieldset>}
        {groups.map(group => <AddOnGroup group={group} key={group.id} extras={extras} select={setExtras} />)}
      </>}
    </div>
  </Panel>;
}
