import { useMoney } from "../../shared/Currency.jsx";
import { imagePath } from "../../shared/menu-theme.js";
import { Icon, Seat } from "./shared.jsx";
import { DishImage, OrderNote, Stepper } from "./Choices.jsx";
import { EmptyState } from "./MenuList.jsx";

export function RestaurantHeader({ location, viewCart, count, disabled }) {
  const logo = imagePath(location.appearance?.logo);
  return <header className="restaurant-header">
    <div className="menu-frame">
      <div className="restaurant-logo">
        <Icon name="bowl" />
        {logo && <img src={logo} key={logo} alt="" onError={e => { e.currentTarget.hidden = true; }} />}
      </div>
      <div className="identity-copy">
        <h1>{location.restaurant}</h1>
        <Seat location={location} />
      </div>
      <button className="round-action" onClick={viewCart} disabled={disabled} aria-label="View cart">
        <Icon name="bag" />
        {count > 0 && <b className="cart-count">{count}</b>}
      </button>
    </div>
  </header>;
}

export function CartHeader({ location, back, disabled }) {
  return <header className="cart-header">
    <div className="menu-frame">
      <div className="page-bar">
        <button className="round-action" onClick={back} disabled={disabled} aria-label="Back to menu"><Icon name="back" /></button>
        <h1>Your cart</h1>
      </div>
      <div className="cart-seat"><Icon name="dining" /><Seat location={location} /></div>
    </div>
  </header>;
}

export function Navigation({ tab, showTab, count, activeBill, disabled }) {
  const tabs = [
    ["menu", "dishes", "Menu"], ["cart", "cart", "Cart"],
    ["order", "receipt", "Orders"], ["more", "more", "More"],
  ];
  return <nav className="menu-nav" aria-label="Customer navigation">
    <div>{tabs.map(([key, icon, label]) => (
      <button key={key} disabled={disabled} aria-current={tab === key ? "page" : undefined} onClick={() => showTab(key)}>
        <span className="nav-icon"><Icon name={icon} />
          {key === "cart" && count > 0 && <b className="cart-count" aria-live="polite">{count}</b>}
          {key === "order" && activeBill && <i><span className="sr-only">Open</span></i>}
        </span>
        {label}
      </button>
    ))}</div>
  </nav>;
}

export function Cart({ cart, visit, location, updateNote, quantity, busy, accepting, activeBill, browse, submit, review }) {
  const money = useMoney();
  const disabled = busy || !!visit.pending;
  const { entries, subtotal, invalid, changed, counts } = cart;
  const label = busy ? "Sending…" : visit.pending ? "Retry order" : changed ? "Accept new prices" :
    activeBill ? "Add to order" : "Place order";
  if (!entries.length && !visit.pending) return <EmptyState icon="bag" title="Your cart is empty">
    {browse}
  </EmptyState>;
  return <>
    <section className="cart-items" aria-label="Your items">
      {entries.map(({ key, quantity: n, product, line, changed }) => {
        const name = product?.name || "Unavailable item";
        const remaining = (location.maxQuantity ?? 99) - counts.get(String(product?.id));
        return <div className="cart-item" data-tone={product?.tone} key={key}>
          <DishImage src={product?.image_url} fallback="bowl" />
          <div className="cart-copy">
            <h3>{name}</h3>
            {line?.valid ? <>
              {line.options.length > 0 && <p>{line.options.join(" · ")}</p>}
              <strong>{money(line.price * n / 100)}</strong>
              {changed && <p>Price updated</p>}
              {remaining < 0 && <p className="warning">Limit of {location.maxQuantity} per round</p>}
            </> : <p className="warning">Unavailable</p>}
          </div>
          {line?.valid ? <Stepper name={name} value={n} max={accepting ? n + remaining : n}
            disabled={disabled} change={delta => quantity(key, delta)} /> :
            <button className="remove-item" disabled={disabled} aria-label={"Remove " + name}
              onClick={() => quantity(key, -n)}>Remove</button>}
        </div>;
      })}
    </section>
    {browse}
    {location.instructions !== false && <OrderNote value={visit.note} disabled={disabled} change={updateNote} />}
    <section className="bill-summary" aria-label="Order total">
      {invalid ? <p role="alert">Check the unavailable items and quantity limits before ordering.</p> :
        <strong className="line">{activeBill ? "Round total" : "Total"}<span>{money(subtotal / 100)}</span></strong>}
      {visit.pending && !busy && <p role="status">This round is unconfirmed. Retry to check it without ordering twice.</p>}
      {changed && !visit.pending && <p role="status">Prices have changed. Review the new total before placing your order.</p>}
      {!accepting && !visit.pending && <p>Ordering is paused.</p>}
    </section>
    <div className="cart-checkout">
      <button className="checkout" onClick={changed && !visit.pending ? review : submit}
        disabled={busy || (!visit.pending && (invalid || !accepting))}>
        {label}{!invalid && !visit.pending && <span>· {money(subtotal / 100)}</span>}<Icon name="arrow" />
      </button>
    </div>
  </>;
}

const steps = ["submitted", "accepted", "preparing", "ready", "served"];
const labels = ["Placed", "Accepted", "Preparing", "Ready", "Served"];

function OrderProgress({ round }) {
  const index = steps.indexOf(round.status);
  if (index < 0) return <p className="warning">
    {round.rejected ? "Rejected" : "Cancelled"}{round.reason && " · " + round.reason}
  </p>;
  return <ol className="progress" aria-label="Order progress">
    {labels.map((step, i) => <li key={step} data-done={i <= index} aria-current={i === index ? "step" : undefined}>
      <span>{i <= index && <Icon name="tick" />}</span>{step}
    </li>)}
  </ol>;
}

export function Orders({ bill, notice, browse, restart, accepting }) {
  const money = useMoney();
  if (!bill) return <EmptyState icon="receipt" title="No orders yet">
    <p>Once you place an order, you can track it here.</p>{browse}
  </EmptyState>;
  const active = bill.status === "open";
  const payment = { paid: "Paid", unpaid: "Unpaid", partial: "Partially paid" }[bill.payment_status];
  return <>
    {active && notice && <p className="notice" role="status"><Icon name="tick" />{notice}</p>}
    <section className="surface">
      <div className="line">
        <h2>Order #{bill.id}</h2>
        <span className="payment">{bill.status === "cancelled" ? "Cancelled" : payment}</span>
      </div>
      <p>Table {bill.table} · Seat {bill.seat_number}</p>
      {bill.bill_requested_at && active && <p role="status" className="notice">Your bill was sent to the cashier.</p>}
    </section>
    <section className="surface" aria-labelledby="live-bill-heading">
      <h2 id="live-bill-heading">Your bill</h2>
      <div className="bill-details">
        {bill.rounds.filter(round => round.status !== "cancelled").flatMap(round => round.items.map(item =>
          <div className="line ordered-item" key={item.id}>
            <div>{item.quantity} × {item.name}
              {item.variant_name && <p>{item.variant_name}</p>}
            </div>
            <span>{money(item.line_total ?? Number(item.unit_price) * item.quantity)}</span>
          </div>))}
        <div className="line">Total<strong>{money(bill.total)}</strong></div>
        <div className="line">Paid<span>{money(bill.paid_amount ?? bill.collected)}</span></div>
        {active && <div className="line">Balance due<strong>{money(bill.outstanding)}</strong></div>}
        {bill.payment_method && <div className="line">Payment method<span>{bill.payment_method.toUpperCase()}</span></div>}
      </div>
    </section>
    {bill.rounds.map((round, index) => <section className="surface order-round" key={round.id}>
      <div className="line">
        <h3>Round {index + 1}</h3>
        <time dateTime={round.created_at}>{new Date(round.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
      </div>
      <OrderProgress round={round} />
      {round.items.map(item => <div className="line ordered-item" key={item.id}>
        <div>{item.quantity} × {item.name}
          <p>{[item.variant_name, ...item.addons.map(a => a.quantity + " × " + a.name)].filter(Boolean).join(" · ")}</p>
        </div>
        <span>{money(item.line_total ?? Number(item.unit_price) * item.quantity)}</span>
      </div>)}
      {round.note && <p>{round.note}</p>}
    </section>)}
    {active ? accepting && browse : <button className="checkout" onClick={restart}>Start a new order</button>}
  </>;
}
