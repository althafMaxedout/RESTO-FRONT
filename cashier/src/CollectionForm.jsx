import { useEffect, useState } from "react";
import "./collection.css";
import { Banknote, Send, CreditCard, CircleCheck, Delete, ChevronDown, Minus, Plus } from "lucide-react";
import { client } from "./register.js";
import { Modal } from "../../shared/StaffGate.jsx";
import { minor, decimal, shareFor } from "./money.js";

import { AmountDue, useBillMoney } from "./BillUI.jsx";

const methodsUI = { cash: [Banknote, "Cash"], upi: [Send, "UPI"], card: [CreditCard, "Card"] };

function Upi({ order }) {
  const [qr, set] = useState(null);
  useEffect(() => {
    const abort = new AbortController();
    client.request("orders/" + order.id + "/upi-qr/", { signal: abort.signal })
      .then(data => { if (!abort.signal.aborted) set(data); })
      .catch(() => { if (!abort.signal.aborted) set({}); });
    return () => abort.abort();
  }, [order.id, order.outstanding]);
  return !qr ? <p>Loading QR…</p> : qr.amount === order.outstanding ?
    <img className="upi-code" alt="Scan to pay the restaurant by UPI" src={"data:image/png;base64," + qr.png} /> :
    <p role="alert">QR unavailable. Refresh the bill.</p>;
}

function CashInput({ value, set, amount, money, automatic }) {
  // Keep the input numeric and stable across focus changes. Format only the readout.
  const display = value && !value.endsWith(".") ? money(minor(value)) : value;
  const [quick, showQuick] = useState(false);
  const [lastShortcut, markShortcut] = useState(null);
  const tendered = minor(value);
  const change = money(Math.max(0, tendered - amount));
  function put(next, shortcut = null) {
    if (!/^\d{0,12}(\.\d{0,2})?$/.test(next)) return;
    set(next);
    markShortcut(shortcut);
  }
  return <div className="cash-pad">
    <div className="cash-entry">
      <button type="button" className="quick-toggle" aria-label="Cash shortcuts" aria-expanded={quick}
        onClick={() => showQuick(!quick)}>Cash received<ChevronDown size={15}/></button>
      <span className="received-field">
        <input inputMode="none" aria-label="Cash received" value={value}
          placeholder={money(0)} onFocus={e => { if (automatic) e.currentTarget.select(); }}
          onChange={e => put(e.target.value)} required />
        {value && <span aria-hidden="true" className="received-value"
          style={{fontSize: "min(var(--cash-size), " + 140 / Math.max(display.length, 4) + "cqw)"}}>{display}</span>}
      </span>
    </div>
    {quick && <div className="quick">
      <button type="button" data-highlight={tendered === amount && amount > 0 ? "" : undefined}
        onClick={() => { set(null); markShortcut(null); }}>Exact</button>
      {[100, 200, 500].map(n => <button key={n} type="button"
        data-highlight={lastShortcut === n ? "" : undefined}
        onClick={() => put(decimal((tendered || 0) + n * 100), n)}>+{n}</button>)}
      <button type="button" aria-label="Clear input" onClick={() => put("")}>Clear</button>
    </div>}
    <div className="keypad">
      <div className="keys">
        {["1","2","3","4","5","6","7","8","9","⌫","0","."].map(k =>
          <button type="button" key={k} aria-label={k === "⌫" ? "Backspace" : k}
            onClick={() => put(k === "⌫" ? value.slice(0,-1) : (automatic ? "" : value) + k)}>{k === "⌫" ? <Delete size={23} /> : k}</button>)}
      </div>
      <div className={"change" + (tendered > amount ? " has-change" : "")} aria-live="polite">
        <span>Change to return</span><strong>{change}</strong>
      </div>
    </div>
  </div>;
}

export default function CollectionForm({ order, others, settings, busy, record, supportsSplit }) {
  const [split, setSplit] = useState(null);
  const format = useBillMoney(settings.currency);
  const editing = split === "edit";
  const money = n => Number.isSafeInteger(n) ? format(n / 100) : "—";
  const [selected, setSelected] = useState([]);
  const [mode, setMode] = useState("full");
  const [people, setPeople] = useState(2);
  const [items, setItems] = useState({});
  const [portion, setPortion] = useState("");
  const methods = settings.payment_methods;
  const [choice, setMethod] = useState(null);
  const mixed = Boolean(split && settings.split_payments && methods.length > 1 && choice === "mixed");
  const method = mixed ? "mixed" : methods.includes(choice) ? choice : methods[0];
  const [parts, setParts] = useState({});
  const [cashOverride, setCash] = useState(null);
  const [refs, setRefs] = useState({ type: "debit", terminal: "" });
  const [review, setReview] = useState(null);
  const field = key => ({ value: refs[key] || "", onChange: e => {
    const value = e.currentTarget.value;
    setRefs(current => ({ ...current, [key]: value }));
  } });
  const due = minor(order?.outstanding ?? "0");
  const lines = (order?.rounds ?? []).filter(r => r.status === "served").flatMap(r => r.items);
  const selectedLines = lines.filter(i => items[i.id]);
  const group = others.filter(o => o.service_table === order?.service_table);
  const more = others.filter(o => selected.includes(o.id));
  const share = mode === "equal" ? shareFor(due, Number(people)) : mode === "amount" ? minor(portion) :
    mode === "item" ? selectedLines.reduce((n, i) => n + minor(i.unit_price) * items[i.id], 0) : due;
  const total = share + (mode === "full" ? more.reduce((n, o) => n + minor(o.outstanding), 0) : 0);
  const payments = method === "mixed" ? Object.entries(parts).filter(([key, value]) => methods.includes(key) && minor(value) > 0)
    .map(([method, amount]) => ({ method, amount })) :
    method ? [{ method, amount: decimal(total) }] : [];
  const allocated = payments.reduce((n, p) => n + minor(p.amount), 0);
  const enabled = k => settings[k] === true;
  const valid = Boolean(order) && Number.isSafeInteger(total) && total > 0 && (method === "mixed" ? enabled("split_payments") : enabled(method)) && share <= due && allocated === total && (mode !== "full" || more.length === selected.length);

  const cashPart = payments.find(p => p.method === "cash");
  const cashDue = cashPart ? minor(cashPart.amount) : 0;
  const cash = cashOverride ?? (cashDue > 0 ? decimal(cashDue) : "");
  const referencesReady = payments.every(({ method }) =>
    method === "cash" || ((refs[method]?.trim().length ?? 0) >= 4 &&
      (method !== "card" || refs.terminal.trim().length >= 4)));
  const canSubmit = valid && referencesReady && (!cashPart || (Number.isSafeInteger(minor(cash)) && minor(cash) >= cashDue));
  const bills = order ? [{
    order_id: order.id, outstanding: order.outstanding, amount: decimal(share), last_round: order.rounds.at(-1)?.id,
    items: mode === "item" ? selectedLines.map(i => ({ id: i.id, quantity: items[i.id] })) : [],
  }] : [];
  if (mode === "full") for (const o of more) bills.push({ order_id: o.id, outstanding: o.outstanding,
    amount: o.outstanding, last_round: o.rounds.at(-1).id, items: [] });
  const payload = { bills, payments: payments.map(p => {
    if (p.method === "cash") return { ...p, cash_received: decimal(minor(cash)) };
    const card = p.method === "card" ? { card_type: refs.type || "debit", terminal: refs.terminal?.trim() } : {};
    return { ...p, reference: refs[p.method]?.trim(), ...card };
  }) };
  const signature = JSON.stringify(payload);
  function resetSplit() {
    setMode("full"); setSelected([]); setItems({}); setCash(null); setParts({});
    setMethod(null); setPortion(""); setPeople(2); setSplit(null);
  }
  const references = payments.filter(p => p.method !== "cash").map(p => <div key={p.method} className="external payment-fields">
    {p.method === "card" ? <>
      <div className="card-type">
        <span>Card type</span>
        <div className="payment-choices" role="group" aria-label="Card type">
          {["debit","credit"].map(type => <button type="button" key={type} aria-pressed={refs.type === type}
            onClick={() => setRefs(current => ({ ...current, type }))}>{type === "debit" ? "Debit" : "Credit"}</button>)}
        </div>
      </div>
      <div className="payment-references">
        <label>Terminal reference<input autoComplete="off" required minLength={4} maxLength={32} {...field("terminal")}/></label>
        <label>Payment reference<input autoComplete="off" required minLength={4} maxLength={64} {...field("card")}/></label>
      </div>
      <small>Verify the terminal receipt. Enter its references only.</small>
    </> : <>
      <label>UPI transaction reference
        <input required minLength={4} maxLength={64} autoComplete="off" {...field("upi")}/>
      </label>
      <small>Verify the transfer before recording the payment.</small>
    </>}
  </div>);
  const splitModes = [
    ["full","Full balance"], ["amount","Partial amount"],
    ...(enabled("split_payments") ? [["equal","Equal share"], ["item","Selected items"]] : []),
  ];
  const splitLabel = editing ? "Cancel split" : split ? "Edit split" : "Split bill";

  return <form className="collection" data-cash-payment={method === "cash" && !editing ? "" : undefined} onSubmit={e => {
    e.preventDefault();
    if (editing) {
      if (!busy && valid) { setCash(null); setSplit("ready"); }
      return;
    }
    if (!busy && canSubmit && !review) setReview(signature);
  }}>
    <div className="checkout-body">
      {order && minor(order.collected) > 0 && <div className="pair paid-before">
        <span>Bill {format(order.total)}</span><span>Paid {format(order.collected)}</span></div>}
      <AmountDue amount={money(split ? total : due)}
        label={split ? "Collect now" : "Amount due"} supportsSplit={supportsSplit || Boolean(split)}
        splitLabel={splitLabel} onSplit={busy ? null : editing ? resetSplit : () => setSplit("edit")}/>
      {editing ?
        <fieldset disabled={busy} className="split-options payment-scroll">
          <div className="split-heading">Split bill</div>
          {enabled("partial_payments") && <div className="payment-choices split-modes" role="group" aria-label="Split method">
            {splitModes.map(([value, label]) => <button type="button" key={value} aria-pressed={mode === value}
              onClick={() => setMode(value)}>{label}</button>)}
          </div>}
          {mode === "amount" && <label>Partial amount<input type="number" min="0.01" step=".01" max={decimal(due)}
            value={portion} onChange={e => setPortion(e.target.value)} required /></label>}
          {mode === "equal" && <label>People still to pay<input type="number" min="2" max={Math.min(due, 100)}
            value={people} onChange={e => setPeople(Number(e.target.value))} required />
            <small>Collect this share now. Divide the remaining balance among the remaining people next.</small></label>}
          {mode === "item" && lines.filter(i => i.quantity > i.settled_quantity).map(i => {
            const count = items[i.id] || 0;
            const limit = i.quantity - i.settled_quantity;
            return <div key={i.id} className="pair split-item">
              <span>{i.name} {i.variant_name} {i.addons.map(a => " + " + a.quantity + " × " + a.name)} · {format(i.unit_price)}</span>
              <div className="row">
                <button type="button" aria-label={"Pay for one fewer " + i.name} disabled={!count}
                  onClick={() => setItems({...items,[i.id]:count - 1})}><Minus size={15}/></button>
                <span>{count} / {limit}</span>
                <button type="button" aria-label={"Pay for one more " + i.name} disabled={count >= limit}
                  onClick={() => setItems({...items,[i.id]:count + 1})}><Plus size={15}/></button>
              </div>
            </div>;
          })}
          {mode === "full" && enabled("split_payments") && others.length > 0 && <details>
            <summary>Combine served bills</summary>
            {group.length > 0 && <button type="button" onClick={() => setSelected(group.map(o => o.id))}>Include served bills for table {order.service_table} and joined tables</button>}
            <button type="button" onClick={() => setSelected([])}>Clear selection</button>
            {others.map(o => <label key={o.id} className="include-bill">
              <input type="checkbox" checked={selected.includes(o.id)}
                onChange={e => setSelected(e.target.checked ? [...selected, o.id] : selected.filter(id => id !== o.id))} />
              #{o.id} · Table {o.table} · Seat {o.seat_number} · {format(o.outstanding)}</label>)}
          </details>}
          {enabled("split_payments") && methods.length > 1 && <label className="check">
            <input type="checkbox" checked={mixed} onChange={e => setMethod(e.target.checked ? "mixed" : null)}/>
            Use multiple payment methods
          </label>}
          {mixed && <>
            <div className="split-amounts">{methods.map(k => <label key={k}>{methodsUI[k][1]} amount
              <input type="number" min="0" step=".01" inputMode="decimal" value={parts[k] ?? ""}
                onChange={e => setParts({ ...parts, [k]: e.target.value })}/>
            </label>)}</div>
            <small>{allocated > total ? "Overallocated" : "Unallocated"} {money(Math.abs(total - allocated))}</small>
          </>}
        </fieldset> : <fieldset disabled={busy} className={mixed || method !== "cash" ? "payment-scroll" : undefined}>
      {!mixed && <div className="methods">{methods.map(k => {
        const [Icon, name] = methodsUI[k];
        return <button type="button" key={k} aria-pressed={k === method} onClick={() => setMethod(k)}>
          <Icon size={20}/>{name}
          {k === "cash" && method === "cash" && <CircleCheck className="cash-selected-check" aria-hidden="true"/>}
        </button>;
      })}</div>}
      {mixed && <div className="mixed-summary">{payments.map(p =>
        <div key={p.method} className="pair"><span>{methodsUI[p.method][1]}</span><strong>{format(p.amount)}</strong></div>)}</div>}
      {cashPart && (mixed ? <div className="payment-fields mixed-cash">
        <label>Cash received<input type="number" min={decimal(cashDue)} step=".01" inputMode="decimal"
          value={cash} onChange={e => setCash(e.currentTarget.value)} required/></label>
        <div className="pair"><span>Change</span><strong>{money(Math.max(0, minor(cash) - cashDue))}</strong></div>
      </div> : <CashInput value={cash} set={setCash} amount={cashDue} money={money} automatic={cashOverride === null}/>)}
      {order && method === "upi" && settings.upi_address && settings.currency === "INR" && mode === "full" && !more.length &&
        <Upi order={order} />}
      {references}
    </fieldset>}
    </div>
    <div className="collect-footer">
      <button className="primary" disabled={busy || (editing ? !valid : !canSubmit)}>
        {editing ? "Continue to payment" : split ? "Confirm " + money(total) : "Confirm payment"}
      </button>
    </div>
    {review && <Modal title="Confirm payment" close={() => setReview(null)} busy={false}>
      {review !== signature ? <p role="alert">The bill changed. Close and review the current amounts.</p> : <>
        <p>Bills {bills.map(b => "#" + b.order_id).join(", ")}</p>
        {payload.payments.map(p => <div className="pair" key={p.method}>
          <span>{p.method.toUpperCase()} {"reference" in p && p.reference}</span><strong>{format(p.amount)}</strong>
        </div>)}
        {cashPart && <p>Cash received {money(minor(cash))} · Change {money(minor(cash) - cashDue)}</p>}
        <p>Confirm you received the funds. This records the payment manually.</p>
        <button type="button" disabled={busy || !canSubmit} className="primary" onClick={() => {
          setReview(null); record(payload);
        }}>Confirm {money(total)} received</button>
      </>}
    </Modal>}
  </form>;
}
