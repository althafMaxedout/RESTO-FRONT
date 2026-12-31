import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button, Empty, Panel, Pagination, Pill } from "./ui.jsx";
import { allPages, Filters, useAction } from "./Catalog.jsx";
import { useMoney } from "../../shared/Currency.jsx";
import { api } from "./api.js";

const stages = { submitted: "Pending", accepted: "Accepted", preparing: "Preparing", ready: "Ready", served: "Served", cancelled: "Cancelled" };
const actions = { submitted: ["accepted", "Accept"], accepted: ["preparing", "Start preparation"],
  preparing: ["ready", "Mark ready"], ready: ["served", "Mark served"] };
const time = (at, zone) => new Date(at).toLocaleString(undefined, { timeZone: zone, dateStyle: "medium", timeStyle: "short" });
const label = o => "Table " + o.table + " · Seat " + o.seat_number;

function OrderRound({ order, round, number, run, busy, restaurant }) {
  const money = useMoney();
  const next = actions[round.status];
  const path = "orders/" + order.id + "/rounds/" + round.id + "/";
  return <article className="order-round">
    <header className="spread">
      <strong>Round {number}</strong>
      <Pill state={round.status}>{round.rejected ? "Rejected" : stages[round.status]}</Pill>
    </header>
    <div className="hint"><time dateTime={round.created_at}>{time(round.created_at, restaurant.time_zone)}</time></div>
    {round.items.map(item => <div key={item.id} className="round-line">
      <div><strong>{item.quantity} × {item.name} {item.variant_name}</strong>
        {item.addons.map(a => <div key={a.id}>+ {a.quantity} × {a.name}</div>)}
      </div>
      {money(Number(item.unit_price) * item.quantity)}
    </div>)}
    {round.note && <p className="order-note">{round.note}</p>}
    {round.reason && <p>{round.reason}</p>}
    {order.status === "open" && next && <footer className="inline">
      <Button className="primary" disabled={busy} onClick={() => run(path, { status: next[0] })}>
        {next[1]} <ArrowRight size={16} />
      </Button>
      <Button disabled={busy} onClick={() => {
        const reason = window.prompt("Give a reason for cancelling round " + number);
        if (reason?.trim()) run(path, { status: "cancelled", reason: reason.trim(), rejected: round.status === "submitted" });
      }}>{round.status === "submitted" ? "Reject" : "Cancel round"}</Button>
    </footer>}
  </article>;
}

export const orderPage = {
    title: "Orders", live: true,
    async load({ signal, page, date }) {
      const params = new URLSearchParams(date);
      if (!params.has("status")) params.set("status", "open");
      if (params.get("status") === "all") params.delete("status");
      if (params.get("stage") === "rejected") params.delete("status");
      if (params.has("payment")) params.set("status", params.get("payment") === "paid" ? "paid" : "open");
      params.set("page", page);
      return api("orders/?" + params, { signal });
    },
    Component({ data, query, filter, restaurant, refresh, page, goToPage }) {
      const money = useMoney();
      const action = useAction(refresh);
      const [destination, choose] = useState(null);
      const [seats, showSeats] = useState([]);
      const [error, fail] = useState("");
      return <>
        <Filters query={query} filter={filter} search="Bill, table or product">
          {query.has("payable") && <strong>Ready for payment</strong>}
          <select name="payment" aria-label="Payment status" defaultValue={query.get("payment") || ""}>
            <option value="">Any payment</option><option value="unpaid">Unpaid</option>
            <option value="partial">Partially paid</option><option value="paid">Paid</option>
          </select>
          <select name="status" aria-label="Bill status" defaultValue={query.get("status") || "open"}>
            <option value="open">Live orders</option><option value="paid">Completed</option>
            <option value="cancelled">Cancelled</option><option value="all">All history</option>
          </select>
          <select name="stage" aria-label="Round status" defaultValue={query.get("stage") || ""}>
            <option value="">Every stage</option>
            {Object.entries(stages).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            <option value="rejected">Rejected</option>
          </select>
        </Filters>
        {action.notice}
        {error && <p role="alert">{error}</p>}
        {!data.count && <Empty title="No matching bills">New orders appear here automatically.</Empty>}
        {data.results.map(order => <details className="panel order-detail" key={order.id}>
          <summary><strong>#{order.id} · {label(order)}{order.payment_status === "partial" ? " · Partially paid" : ""}</strong> · {time(order.opened_at, restaurant.time_zone)}
            <span className="order-money">{order.status === "open" ? "Due " + money(order.outstanding) : order.status + " · " + money(order.total)}</span>
          </summary>
          <div className="panel-pad">
            {order.waiter && <p className="hint">Waiter · {order.waiter}</p>}
            <div className="order-rounds">{order.rounds.map((round, i) =>
              <OrderRound key={round.id} number={i + 1} {...action} restaurant={restaurant} order={order} round={round} />
            )}</div>
            <p>Total {money(order.total)} · Paid {money(order.collected)} · Outstanding {money(order.outstanding)}</p>
            {order.payments.map(p => <p key={p.id}>{time(p.at, restaurant.time_zone)} · {p.method.toUpperCase()} · {money(p.amount)}</p>)}
            <details><summary>Order history</summary>
              {order.events.map(e => <p key={e.id}>{time(e.created_at, restaurant.time_zone)} · {e.action.replaceAll("_", " ")} {e.actor_id && " · Staff #" + e.actor_id}</p>)}
            </details>
            {order.status === "open" && <Button onClick={async () => {
              try {
                const tables = await allPages("tables/");
                showSeats(tables.filter(t => t.active && t.state === "available").flatMap(t =>
                  t.seats.filter(s => !s.open_order_id).map(s => ({ id: s.id, name: "Table " + t.number + " · Seat " + s.number }))));
                choose(order.id); fail("");
              } catch (e) { fail(e.message); }
            }}>Transfer order</Button>}
            {destination === order.id && <form className="filters" onSubmit={e => {
              e.preventDefault();
              if (confirm("Move this bill to the chosen seat?")) {
                action.run("orders/" + order.id + "/transfer/", { seat_id: e.target.elements.seat.value }, "POST");
                choose(null);
              }
            }}><select name="seat" aria-label="Destination seat" required>
              <option value="">{seats.length ? "Choose a free seat" : "No seats free"}</option>
              {seats.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <Button type="submit" disabled={action.busy}>Move bill</Button></form>}
          </div>
        </details>)}
        <Pagination data={data} page={page} goToPage={goToPage} />
      </>;
    },
};
