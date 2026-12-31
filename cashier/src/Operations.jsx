import { useState } from "react";
import { Armchair, Clock3, Wallet, ReceiptText, Layers, LayoutGrid, List, ChevronRight, Printer, Search, Banknote, QrCode, CreditCard } from "lucide-react";
import { useMoney } from "../../shared/Currency.jsx";
import { amountLabel, payable, submitted, seatLabel } from "./register.js";
import { decimal, minor } from "./money.js";
import { Status, SearchField } from "./Workspace.jsx";

/** @type {Array<[import("lucide-react").LucideIcon, string, string]>} */
const tenders = [[Banknote,"cash","Cash"],[QrCode,"upi","UPI"],[CreditCard,"card","Card"]];

export function Dashboard({ data, go, actions }) {
  const money = useMoney();
  const { orders, tables, totals } = data;
  const occupied = tables.filter(t => t.seats.some(s => s.open_order_id));
  const free = tables.filter(t => t.active && t.state === "available" && !t.seats.some(s => s.open_order_id));
  const newOrders = orders.filter(submitted);
  const due = orders.filter(payable);
  const stats = [
    ["Open bills", orders.length, ReceiptText, "Billing", "violet"],
    ["Occupied tables", occupied.length, Armchair, "Tables & seats", "blue"],
    ["Available tables", free.length, Layers, "Tables & seats", "green"],
    ["New orders", newOrders.length, Clock3, "Live orders", "amber"],
    ["Awaiting payment", due.length, Wallet, "Billing", "blue"],
  ];
  return <div className="dashboard">
    <section className="metrics">{stats.map(([name,count,Icon,path,color]) =>
      <button className="box metric" key={name} onClick={() => go(path)}>
        <span className={"glyph " + color}><Icon size={20}/></span>
        <span><small>{name}</small><strong>{count}</strong></span>
      </button>)}</section>
    <div className="dash-grid">
      <section className="box latest">
        <div className="pair"><h2>Live bills</h2><button className="link" onClick={() => go("Live orders")}>View orders <ChevronRight size={15}/></button></div>
        {orders.length === 0 && <div className="empty-pos"><ReceiptText size={28}/><strong>No active bills</strong><span>New QR orders will appear here.</span></div>}
        {orders.slice().sort((a,b) => b.rounds.at(-1)?.id - a.rounds.at(-1)?.id).slice(0,10).map(o =>
          <button key={o.id} className="latest-row" onClick={() => go("Billing", o.id)}>
            <span className="table-num">{o.table}</span><span><strong>{seatLabel(o)}</strong><small>Bill #{o.id} · {o.rounds.length} {o.rounds.length === 1 ? "round" : "rounds"}</small></span>
            <Status order={o}/><b>{money(o.outstanding)}</b><ChevronRight size={16}/>
          </button>)}
      </section>
      <aside>
        <section className="box shortcuts-pos"><h2>Quick actions</h2>
          <div>{data.permissions.collect && <button className="primary" onClick={() => go("Billing",due[0]?.id)}><Wallet size={18}/>Collect payment</button>}
            <button onClick={() => go("Tables & seats")}><Armchair size={18}/>View tables</button>
            <button onClick={() => go("Billing")}><Search size={18}/>Find bill</button>
            <button onClick={() => go("Bill history")}><ReceiptText size={18}/>Bill history</button>
          </div>
        </section>
        {totals && <section className="box drawer"><h2>My collections today</h2>
          <strong>{money(decimal(Object.values(totals).reduce((s,n) => s + minor(n), 0)))}</strong>
          {tenders.map(([Icon,k,title]) =>
            <div className="pair" key={k}><span><Icon size={16}/>{title}</span><b>{money(totals[k])}</b></div>)}
        </section>}
      </aside>
    </div>
    {orders.length > 0 && <section className="box ready">
      <h2>Ready for payment</h2>
      {!due.length && <p>No served bills awaiting payment.</p>}
      {due.map(o => <div className="pair" key={o.id}><b>{seatLabel(o)} · {money(o.outstanding)}</b>
        <div className="row"><button onClick={() => actions.print(o.id)} disabled={actions.busy}><Printer size={16}/>Print bill</button>
        <button onClick={() => go("Billing",o.id)}>Bill #{o.id}</button></div></div>)}
    </section>}
  </div>;
}

export function Tables({ data, now, go }) {
  const money = useMoney();
  const [list, setList] = useState(false);
  const [query, set] = useState("");
  const [selected, choose] = useState(null);
  const byId = new Map(data.orders.map(o => [o.id, o]));
  const tables = data.tables.filter(t => [t.name, "Table " + t.number, t.floor, t.section, t.waiter].join(" ")
    .toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className="row table-tools"><SearchField value={query} onChange={set} placeholder="Table, area, floor or waiter"/>
      <div className="segments"><button aria-pressed={!list} onClick={() => setList(false)}><LayoutGrid size={17}/>Grid</button>
        <button aria-pressed={list} onClick={() => setList(true)}><List size={17}/>List</button></div></div>
    {!tables.length && <p className="box empty-pos">No matching tables.</p>}
    <div className={list ? "table-cards list" : "table-cards"}>{tables.map(t => {
      const taken = t.seats.filter(s => s.open_order_id);
      const active = taken.length > 0;
      const duration = active ? Math.max(0, Math.floor((now - Math.min(...taken.map(s => Date.parse(s.occupied_since)))) / 60000)) : 0;
      const status = !t.active ? "Out of service" : !active ? t.state.replaceAll("_"," ") :
        taken.some(s => byId.get(s.open_order_id)?.payment_status === "partial") ? "Part paid" :
        taken.some(s => s.unserved) ? "Occupied" : "Awaiting payment";
      return <article key={t.id} className="box">
        <button className="table-face" onClick={() => choose(selected === t.id ? null : t.id)} aria-expanded={selected === t.id}>
          <div className="pair"><strong>Table {t.number} {t.name}</strong><span className={"tag " + (active ? "amber" : status === "available" ? "green" : "")}>{status}</span></div>
          <small>{[t.floor,t.section,t.waiter].filter(Boolean).join(" · ")}</small>
          <div className="pair"><span>{taken.length} / {t.capacity} seats occupied</span>{active && <span>{duration} min</span>}</div>
          <div className="pair"><b>{money(decimal(taken.reduce((s,row) => s + minor(row.outstanding),0)))}</b>
          <span>{selected === t.id ? "Hide seats" : "View seats"} ›</span></div>
        </button>
        {selected === t.id && <div className="seat-summary">{t.seats.map(s => {
          const order = byId.get(s.open_order_id);
          return order ? <button key={s.id} onClick={() => go("Billing",order.id)}>
            <b>Seat {s.number} · #{order.id}</b> {amountLabel(order)}
            <small>Paid {money(order.collected)} · Due {money(order.outstanding)}</small></button> :
            <span key={s.id}>Seat {s.number} · {s.open_order_id ? "Updating" : "No bill"}</span>;
        })}</div>}
      </article>;
    })}</div>
  </>;
}
