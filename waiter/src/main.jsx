import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { StaffGate, Topbar } from "../../shared/StaffGate.jsx";
import { CurrencyProvider, useMoney } from "../../shared/Currency.jsx";
import { createClient } from "../../shared/staff-client.js";
import { isDevTunnelPage } from "../../shared/api-fetch.js";
import "@fontsource-variable/geist";
import "../../shared/operations.css";
import "./waiter.css";

const client = createClient("restaurant-waiter-token", { devTunnelSession: true });
const paths = { login: "auth/login/", profile: "me/", logout: "auth/logout/" };
const stages = {
  submitted: "Placed", accepted: "Accepted", preparing: "Preparing",
  ready: "Ready to serve", served: "Served", cancelled: "Cancelled",
};

async function loadOrders(signal) {
  const orders = new Map();
  for (let page = 1; ; page++) {
    const result = await client.request("waiter/orders/?page=" + page, { signal });
    for (const order of result.results) orders.set(order.id, order);
    if (!result.next) return [...orders.values()];
  }
}

function OrderCard({ order, update, disabled }) {
  const money = useMoney();
  const complete = order.rounds.length > 0 && order.rounds.every(round =>
    round.status === "served" || round.status === "cancelled");
  const path = "waiter/orders/" + order.id + "/";

  return <article className="waiter-order" aria-label={"Order #" + order.id}>
    <header>
      <div><h2>Table {order.table} · Seat {order.seat_number}</h2><span>Order #{order.id}</span></div>
      {order.bill_requested_at && <span className="waiter-tag" data-stage="served">Sent to cashier</span>}
    </header>
    {order.rounds.map((round, index) => <section key={round.id} className="waiter-round">
      <div className="waiter-row">
        <h3>Round {index + 1}</h3>
        <span className="waiter-tag" data-stage={round.status}>{stages[round.status]}</span>
      </div>
      <ul>
        {round.items.map(item => <li key={item.id}>
          {item.quantity} × {item.name}
          {(item.variant_name || item.addons.length > 0) && <small>{[
            item.variant_name, ...item.addons.map(addon => addon.quantity + " × " + addon.name),
          ].filter(Boolean).join(" · ")}</small>}
        </li>)}
      </ul>
      {round.note && <p className="waiter-note">{round.note}</p>}
      {round.status === "ready" && <button className="primary" disabled={disabled}
        onClick={() => update(path + "rounds/" + round.id + "/serve/")}>Mark served</button>}
    </section>)}
    <footer className="waiter-row">
      <div><small>Balance due</small><strong>{money(order.outstanding)}</strong></div>
      {complete && !order.bill_requested_at && <button disabled={disabled}
        onClick={() => update(path + "handoff/")}>Send bill to cashier</button>}
    </footer>
  </article>;
}

function Orders({ user, signOut }) {
  const [orders, setOrders] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [revision, bump] = useState(0);
  const [busy, setBusy] = useState(false);
  const mutation = useRef(false);
  const poll = useRef(null);

  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    poll.current = controller;
    let timer;
    async function refresh() {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
        const latest = await loadOrders(signal);
        if (!controller.signal.aborted) {
          setOrders(latest);
          setError("");
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 5000);
      }
    }
    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [busy, revision]);

  async function update(path) {
    if (mutation.current || error) return;
    mutation.current = true;
    poll.current?.abort();
    setBusy(true);
    setActionError("");
    try {
      const updated = await client.request(path, { method: "POST", signal: AbortSignal.timeout(15000) });
      setOrders(previous => previous.map(order => order.id === updated.id ? updated : order));
    } catch (failure) {
      setActionError(failure.message);
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }

  const term = query.trim().toLowerCase();
  const visible = orders?.filter(order => [order.id, "#" + order.id, "Table " + order.table, "Seat " + order.seat_number,
    ...order.rounds.flatMap(round => round.items.map(item => item.name))].join(" ").toLowerCase().includes(term));
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username;

  return <CurrencyProvider currency={user.restaurant.currency}>
    <Topbar initials="W" title={user.restaurant.name} account={name} signOut={signOut}/>
    <main className="waiter-page">
      <div className="waiter-page-heading">
        <h1>Live orders</h1>
        <button disabled={busy} onClick={() => bump(count => count + 1)}>Refresh</button>
      </div>
      <label className="waiter-search">Search orders
        <input type="search" placeholder="Table, seat or food" value={query}
          onChange={event => setQuery(event.target.value)}/>
      </label>
      {error && <p role="alert" className="waiter-alert">{error}</p>}
      {actionError && <p role="alert" className="waiter-alert">{actionError}</p>}
      {!visible ? !error && <p role="status">Loading orders…</p> :
        visible.length ? <div className="waiter-grid">{visible.map(order =>
          <OrderCard key={order.id} order={order} update={update} disabled={busy || Boolean(error)}/>)}</div> :
        <p role="status" className="waiter-empty">{term ? "No matching orders" : "No open orders"}</p>}
    </main>
  </CurrencyProvider>;
}

createRoot(document.getElementById("root")).render(<StrictMode>
  <StaffGate client={client} title="Waiter" initials="W" role="waiter" paths={paths} allowEmail
    reconnectHref={isDevTunnelPage() ? "/?reconnect=1" : undefined}
    hint="Sign in with the waiter account set up by your restaurant admin.">
    {(user, signOut) => <Orders user={user} signOut={signOut}/>}
  </StaffGate>
</StrictMode>);
