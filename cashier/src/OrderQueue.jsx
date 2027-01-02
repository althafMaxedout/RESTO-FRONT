import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { tableSeat, useBillMoney } from "./BillUI.jsx";
import { seatLabel, payable, submitted } from "./register.js";

export function SearchField({ value, onChange, placeholder = "Search orders" }) {
  return <div className="pos-search"><Search size={19}/><input type="search" aria-label={placeholder} placeholder={placeholder}
    value={value} onChange={e => onChange(e.target.value)}/></div>;
}

const filters = {
  All: () => true, New: submitted, "In service": o => !payable(o),
  "Bill requested": o => Boolean(o.bill_requested_at), Payable: payable, Partial: o => o.payment_status === "partial",
};

// Show the next actionable round before any completed rounds.
const queueStages = [
  ["submitted", "New", "amber"],
  ["ready", "Ready", "blue"],
  ["preparing", "Preparing", "amber"],
  ["accepted", "Accepted", "green"],
  ["served", "Served", "green"],
];

export function matchesOrder(order, query) {
  const foods = order.rounds.flatMap(round => round.items.map(item => [item.name, item.variant_name].join(" ")));
  const terms = [order.id, "#" + order.id, seatLabel(order), tableSeat(order), order.waiter,
    "Table " + String(order.table).padStart(2,"0"), "Seat " + String(order.seat_number).padStart(2,"0"), ...foods];
  return terms.join(" ").toLowerCase().includes(query);
}

export function orderQueueStage(order) {
  const statuses = new Set(order.rounds.map(round => round.status));
  return queueStages.find(([status]) => statuses.has(status)) ?? ["", "In service", "amber"];
}

function OrderSheet({ children, close }) {
  const ref = useRef(null);
  const start = useRef(null);
  useEffect(() => {
    const sheet = ref.current;
    sheet.showModal();
    sheet.querySelector(".close-sheet").focus({ preventScroll: true });
    return () => sheet.close();
  }, []);
  return <dialog className="order-sheet" aria-labelledby="orders-title" ref={ref}
    onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget && e.clientY < ref.current.getBoundingClientRect().top) close(); }}>
    <div className="grab-area" aria-hidden="true"
      onPointerDown={e => { start.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerUp={e => { if (start.current != null && e.clientY - start.current > 45) close(); start.current = null; }}/>
    {children}
  </dialog>;
}

export function OrderQueue({ orders, current, restaurant, choose, close = null }) {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("All");
  const money = useBillMoney(restaurant.currency);
  const query = search.trim().toLowerCase();
  const results = orders.filter(o => filters[tab](o) && matchesOrder(o, query));

  const queue = <section className="box queue">
    <div className="queue-top">
      <div className="queue-label">
        <h2 id="orders-title">Open orders</h2>
        <label className={"filter-picker" + (tab === "All" ? "" : " active")} title="Filter orders">
          {tab === "All" ? orders.length : tab}
          <select value={tab} aria-label="Order filters" onChange={e => setTab(e.target.value)}>
            {Object.keys(filters).map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        {close && <button className="close-sheet" aria-label="Close orders" onClick={close}><X/></button>}
      </div>
      <SearchField value={search} onChange={setSearch} placeholder="Search orders or food"/>
    </div>
    <div className="scroll-list">
      {results.map(order => {
        const [stage, label, tone] = orderQueueStage(order);
        return <button key={order.id} className="ticket" aria-pressed={current?.id === order.id}
          onClick={() => choose(order.id)}>
          <span className="bill-id"><strong>{tableSeat(order)}</strong><small>#{order.id}</small></span>
          <strong className="ticket-total">{money(order.outstanding)}</strong>
          <span className="ticket-state">
            <span className={"tag " + tone}>{label}</span>
            {order.bill_requested_at && <span className="tag blue">Bill requested</span>}
            {order.payment_status === "partial" && <span className="tag amber">Part paid</span>}
            {stage === "submitted" && <span className="ticket-items">{order.rounds.filter(round => round.status === stage)
              .flatMap(round => round.items.map(item => item.quantity + " × " + item.name)).join(", ")}</span>}
          </span>
        </button>;
      })}
      {!results.length && <div className="empty-pos">{!orders.length ? "Waiting for new orders" :
        <><strong>No matching orders</strong><button onClick={() => { setSearch(""); setTab("All"); }}>Clear filters</button></>}</div>}
    </div>
  </section>;
  return close ? <OrderSheet close={close}>{queue}</OrderSheet> : queue;
}
