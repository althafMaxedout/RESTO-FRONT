import { useState } from "react";
import { LayoutGrid, List } from "lucide-react";
import { useMoney } from "../../shared/Currency.jsx";
import { amountLabel } from "./register.js";
import { decimal, minor } from "./money.js";
import { SearchField } from "./Workspace.jsx";

export function Tables({ data, now, go }) {
  const money = useMoney();
  const [list, setList] = useState(false);
  const [query, set] = useState("");
  const [selected, choose] = useState(null);
  const byId = new Map(data.orders.map(o => [o.id, o]));
  const occupied = data.tables.filter(t => t.seats.some(s => s.open_order_id)).length;
  const free = data.tables.filter(t => t.active && t.state === "available" && !t.seats.some(s => s.open_order_id)).length;
  const tables = data.tables.filter(t => [t.name, "Table " + t.number, t.floor, t.section, t.waiter].join(" ")
    .toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className="row table-tools">
      <span className="tag blue">{occupied} occupied</span><span className="tag green">{free} available</span><SearchField value={query} onChange={set} placeholder="Table, area, floor or waiter"/>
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
          return order ? <button key={s.id} onClick={() => go("Live orders",order.id)}>
            <b>Seat {s.number} · #{order.id}</b> {amountLabel(order)}
            <small>Paid {money(order.collected)} · Due {money(order.outstanding)}</small></button> :
            <span key={s.id}>Seat {s.number} · {s.open_order_id ? "Updating" : "No bill"}</span>;
        })}</div>}
      </article>;
    })}</div>
  </>;
}
