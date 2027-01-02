import { useState } from "react";
import { Check, ChevronDown, LockKeyhole } from "lucide-react";
import { ItemPhoto, TableIcon, useBillMoney } from "./BillUI.jsx";
import { SearchField, orderQueueStage, matchesOrder } from "./OrderQueue.jsx";
import { payable } from "./register.js";
import { minor } from "./money.js";
import "./mobile-bills.css";

const padded = number => String(number).padStart(2, "0");

function groupBills(orders, query) {
  const tables = new Map();
  for (const order of orders) {
    if (!tables.has(order.table)) tables.set(order.table, { table:order.table, total:0, orders:[] });
    const group = tables.get(order.table);
    group.total += minor(order.outstanding);
    group.orders.push(order);
  }
  return [...tables.values()].sort((a,b) => a.table - b.table).flatMap(group => {
    const seats = group.orders.filter(order => matchesOrder(order, query)).sort((a,b) => a.seat_number - b.seat_number);
    return seats.length ? [{ ...group, seats }] : [];
  });
}

function SeatBill({ order, selected, choose, money }) {
  const [, status, tone] = orderQueueStage(order);
  const items = selected ? order.rounds.filter(round => round.status !== "cancelled").flatMap(round => round.items) : [];
  return <li className="mobile-seat" data-selected={selected ? "" : undefined}>
    <button type="button" aria-pressed={selected} onClick={() => choose(order.id)}>
      <span className="mobile-seat-mark" aria-hidden="true">{selected && <Check size={14}/>}</span>
      <strong>Seat {padded(order.seat_number)}</strong>
      <span className="mobile-seat-status">
        <span className={"tag " + tone}>{order.bill_requested_at ? "Bill requested" : status}</span>
        {!payable(order) && <LockKeyhole size={13} aria-label="Payment locked"/>}
      </span>
      <strong className="mobile-bill-amount">{money(order.outstanding)}</strong>
    </button>
    {items.length > 0 && <ul className="mobile-bill-items" aria-label={"Seat " + padded(order.seat_number) + " items"}>
      {items.map(item => <li key={item.id}>
        <ItemPhoto key={item.image_url} url={item.image_url}/>
        <span>
          <strong>{item.name}{item.variant_name && " " + item.variant_name} ×{item.quantity}</strong>
          {item.addons.map((addon,index) => <small key={index}>+ {addon.quantity} × {addon.name}</small>)}
        </span>
        <strong className="mobile-bill-amount">{money(item.line_total)}</strong>
      </li>)}
    </ul>}
  </li>;
}

export function MobileBills({ orders, current, choose, currency, canCollect, blocked, collect, hidden }) {
  const [search, setSearch] = useState("");
  const [expanded, expand] = useState(undefined);
  const query = search.trim().toLowerCase();
  const groups = groupBills(orders, query);
  const activeTable = expanded === undefined ? query ? groups[0]?.table : current?.table : expanded;
  const money = useBillMoney(currency);
  const selectedVisible = current && groups.some(group => group.seats.some(order => order.id === current.id));

  return <section className="mobile-bills" aria-labelledby="mobile-bills-heading" hidden={hidden}>
    <div className="mobile-bills-list">
      <header className="mobile-bills-header">
        <div className="pair">
          <h2 id="mobile-bills-heading">Open bills</h2>
          <span className="mobile-table-count">{groups.length} {groups.length === 1 ? "table" : "tables"}</span>
        </div>
        <SearchField value={search} onChange={value => { setSearch(value); expand(undefined); }}
          placeholder="Search table, seat or food"/>
      </header>
      {groups.map(group => {
        const open = activeTable === group.table;
        const label = "Table " + padded(group.table);
        return <section key={group.table} className="mobile-table-bill box" aria-label={label}>
          <button type="button" className="mobile-table-heading" aria-expanded={open}
            onClick={() => expand(open ? null : group.table)}>
            <TableIcon aria-hidden="true"/>
            <span className="mobile-table-label"><strong>{label}</strong>
              {!open && group.orders.some(order => order.bill_requested_at) && <small>Bill requested</small>}
              {!open && !group.orders.some(order => order.bill_requested_at) && <small>{group.orders.length} {group.orders.length === 1 ? "seat" : "seats"}</small>}
            </span>
            <strong className="mobile-bill-amount">{money(group.total / 100)}</strong>
            <ChevronDown className="mobile-table-chevron" aria-hidden="true"/>
          </button>
          {open && <ul className="mobile-table-seats">
            {group.seats.map(order => <SeatBill key={order.id} order={order} selected={order.id === current?.id}
              choose={id => { choose(id); expand(undefined); }} money={money}/>)}
          </ul>}
        </section>;
      })}
      {!groups.length && <div className="box empty-pos">{query ? "No matching bills" : "No open bills"}</div>}
    </div>
    {selectedVisible && <footer className="mobile-bills-footer">
      <button type="button" className="primary collect-now" disabled={!canCollect || blocked} onClick={collect}>
        Collect {money(current.outstanding)}
      </button>
    </footer>}
  </section>;
}

export function MobileBillsLoading({ label }) {
  return <div className="workspace-pos">
    <div className="mobile-bills mobile-bills-loading" role="status" aria-label={label}>
      <div className="mobile-bills-list" aria-hidden="true">
        <div className="mobile-bills-header">
          <div className="pair"><span className="loading-line"/><span className="loading-field mobile-table-count"/></div>
          <span className="loading-field mobile-search-placeholder"/>
        </div>
        {[0,1,2].map(key => <div key={key} className="box mobile-table-bill mobile-loading-card">
          <span className="loading-line"/><span className="loading-line amount"/>
        </div>)}
      </div>
      <div className="mobile-bills-footer" aria-hidden="true"><span className="loading-field collect-now"/></div>
    </div>
  </div>;
}
