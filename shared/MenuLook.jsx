import { useMoney } from "./Currency.jsx";
import { imagePath, menuStyle } from "./menu-theme.js";
import "@fontsource-variable/geist";
import "./menu-look.css";

export function MenuSurface({ appearance, children, className = "" }) {
  return <div className={"menu-surface " + className} data-layout={appearance?.layout || "cards"}
    style={menuStyle(appearance)}>{children}</div>;
}

export function MenuBrand({ name, logo }) {
  return <div className="menu-brand">
    {logo ? <img src={logo} alt="" width="48" height="48" /> :
      <span className="brand-initial" aria-hidden="true">{Array.from(name.trim())[0]}</span>}
    <span>{name}</span>
  </div>;
}

export function MenuDish({ product, children, priority = false }) {
  const money = useMoney();
  const image = imagePath(product.image) || product.image_url;
  const portions = product.variants.filter(v => !product.available || v.available);
  const price = portions.length ? "From " + money(Math.min(...portions.map(v => Number(v.price)))) : money(product.price);
  const diet = { veg: "Vegetarian", nonveg: "Non-vegetarian", egg: "Egg" }[product.food_type];
  const details = [product.spice, product.serving,
    product.prep_minutes && product.prep_minutes + " min",
    product.allergens && "Allergens · " + product.allergens].filter(Boolean).join(" · ");
  return <article className="live-product" data-dish={product.id}>
    {image && <img key={image} src={image} alt="" loading={priority ? "eager" : "lazy"} referrerPolicy="no-referrer"
      onError={event => { event.currentTarget.hidden = true; }} />}
    <div className="live-product-body">
      <div className="dish-labels">
        {product.category && <span className="dish-category">{product.category}</span>}
        {product.recommended && <span className="dish-pick">★ Recommended</span>}
      </div>
      <div className="dish-name">
        <h2>{product.name}</h2>
        {diet && <span className="diet-label"><i className={"diet-" + product.food_type} />{diet}</span>}
      </div>
      {product.description && <p>{product.description}</p>}
      {details && <p>{details}</p>}
      <div className="live-product-footer">
        <strong className="dish-price">{price}</strong>
        {children}
      </div>
    </div>
  </article>;
}
