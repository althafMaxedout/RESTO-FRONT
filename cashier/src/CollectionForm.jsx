import { useState } from "react";
import "./collection.css";
import { newRequestId } from "../../shared/request-id.js";
import { minor, decimal, shareFor } from "./money.js";

import { useMoney } from "../../shared/Currency.jsx";

export default function CollectionForm({ order, others, settings, busy, record }) {
  const format = useMoney();
  const money = n => format(decimal(n));
  const [selected, setSelected] = useState([]);
  const [mode, setMode] = useState("full");
  const [split, setSplit] = useState(2);
  const [items, setItems] = useState({});
  const [portion, setPortion] = useState("");
  const methods = settings.payment_methods;
  const [choice, setMethod] = useState(null);
  const method = choice === "mixed" && settings.split_payments || methods.includes(choice) ? choice : methods[0];
  const [parts, setParts] = useState({});
  const [pending, setPending] = useState(null);
  const due = minor(order.outstanding);
  const lines = order.rounds.filter(r => r.status === "served").flatMap(r => r.items);
  const selectedLines = lines.filter(i => items[i.id]);
  const group = others.filter(o => o.service_table === order.service_table);
  const more = others.filter(o => selected.includes(o.id));
  const share = mode === "equal" ? shareFor(due, Number(split)) : mode === "amount" ? minor(portion) :
    mode === "item" ? selectedLines.reduce((n, i) => n + minor(i.unit_price) * items[i.id], 0) : due;
  const total = share + (mode === "full" ? more.reduce((n, o) => n + minor(o.outstanding), 0) : 0);
  const payments = method === "mixed" ? Object.entries(parts).filter(([key, value]) => methods.includes(key) && minor(value) > 0)
    .map(([method, amount]) => ({ method, amount })) : [{ method, amount: decimal(total) }];
  const allocated = payments.reduce((n, p) => n + minor(p.amount), 0);
  const enabled = k => settings[k] === true;
  const valid = Number.isSafeInteger(total) && total > 0 && (method === "mixed" ? enabled("split_payments") : enabled(method)) && share <= due && allocated === total && (mode !== "full" || more.length === selected.length);

  async function pay(e) {
    e.preventDefault();
    if (busy || !valid) return;
    const bills = [{ order_id: order.id, outstanding: order.outstanding, amount: decimal(share),
      items: mode === "item" ? selectedLines.map(i => ({ id: i.id, quantity: items[i.id] })) : [] }];
    if (mode === "full") for (const o of more) bills.push({ order_id: o.id, outstanding: o.outstanding, amount: o.outstanding });
    if (!window.confirm("Confirm receipt of " + money(total) + " for " + bills.length + " bill(s)?")) return;
    const signature = JSON.stringify({ bills, payments });
    const id = pending?.signature === signature ? pending.id : newRequestId();
    setPending({ signature, id });
    await record({ request_id: id, bills, payments });
  }

  return <form className="collection" onSubmit={pay}>
    <h3>Outstanding · {money(due)}</h3>
    <fieldset disabled={busy}>
      <label>Collect<select value={mode} onChange={e => setMode(e.target.value)}>
        <option value="full">Full balance</option>
        {enabled("partial_payments") && <option value="amount">Partial amount</option>}
        {enabled("partial_payments") && enabled("split_payments") && <>
          <option value="equal">One equal share</option><option value="item">Selected items</option>
        </>}
      </select></label>
      {mode === "amount" && <label>Amount received<input type="number" min="0.01" step=".01" max={decimal(due)}
        value={portion} onChange={e => setPortion(e.target.value)} required /></label>}
      {mode === "equal" && <label>People still to pay<input type="number" min="2" max={Math.min(due, 100)}
        value={split} onChange={e => setSplit(e.target.value)} required />
        <small>Collect this share now. Divide the remaining balance among the remaining people next.</small></label>}
      {mode === "item" && lines.filter(i => i.quantity > i.settled_quantity).map(i => <label key={i.id}>
        {i.name} {i.variant_name} {i.addons.map(a => " + " + a.quantity + " × " + a.name)} · {format(i.unit_price)}
        <input type="number" min="0" max={i.quantity - i.settled_quantity} value={items[i.id] || 0}
          onChange={e => setItems({ ...items, [i.id]: Number(e.target.value) })} /></label>)}
      {mode === "full" && enabled("split_payments") && others.length > 0 && <details>
        <summary>Combine served bills</summary>
        {group.length > 0 && <button type="button" onClick={() => setSelected(group.map(o => o.id))}>Include served bills for table {order.service_table} and joined tables</button>}
        <button type="button" onClick={() => setSelected([])}>Clear selection</button>
        {others.map(o => <label key={o.id} className="include-bill">
          <input type="checkbox" checked={selected.includes(o.id)}
            onChange={e => setSelected(e.target.checked ? [...selected, o.id] : selected.filter(id => id !== o.id))} />
          #{o.id} · Table {o.table} · Seat {o.seat_number} · {format(o.outstanding)}</label>)}
      </details>}
      <label>Payment method<select value={method} onChange={e => setMethod(e.target.value)}>
        {methods.map(k => <option key={k} value={k}>{k.toUpperCase()}</option>)}
        {enabled("split_payments") && <option value="mixed">Multiple methods</option>}
      </select></label>
      {method === "mixed" && <>{methods.map(k => <label key={k}>{k.toUpperCase()}
        <input type="number" min="0" step=".01" value={parts[k] ?? ""} onChange={e => setParts({ ...parts, [k]: e.target.value })} />
      </label>)}<p>Unallocated · {money(total - allocated)}</p></>}
      <button className="primary" disabled={!valid}>Record {money(total)}</button>
    </fieldset>
  </form>;
}
