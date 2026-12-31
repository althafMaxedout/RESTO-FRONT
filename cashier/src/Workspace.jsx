import { useEffect, useState } from "react";
import { Plus, Printer, Search, ArrowRightLeft, ChevronLeft, ChevronRight, Clock3, ReceiptText, SlidersHorizontal, Copy, Banknote } from "lucide-react";
import { TableIcon, useBillMoney } from "./BillUI.jsx";
import { Modal } from "../../shared/StaffGate.jsx";
import { useMoney } from "../../shared/Currency.jsx";
import { dateTime, seatLabel, amountLabel, payable, submitted } from "./register.js";
import CollectionForm from "./CollectionForm.jsx";
import BillItems from "./BillItems.jsx";

const steps = {
  submitted: ["accepted", "Accept"],
  accepted: ["preparing", "Start preparing"],
  preparing: ["ready", "Mark ready"],
  ready: ["served", "Mark served"],
};

export function Status({ order }) {
  return <span className={"tag " + (order.status === "paid" || payable(order) ? "green" : "amber")}>{amountLabel(order)}</span>;
}

function Transfer({ order, actions, tables, close }) {
  const [target, set] = useState("");
  const available = tables.filter(t => t.active && t.state === "available").flatMap(t =>
    t.seats.filter(s => !s.open_order_id).map(s => ({ id: s.id, label: "Table " + t.number + " · Seat " + s.number })));
  return <Modal title={"Transfer bill #" + order.id} close={close} busy={actions.busy}>
    <p>{seatLabel(order)} · All rounds and payments move with this bill.</p>
    <label>New location<select value={target} onChange={e => set(e.target.value)}>
      <option value="">Select an empty seat</option>
      {available.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
    </select></label>
    <button className="primary" disabled={actions.busy || !available.some(s => String(s.id) === target)} onClick={() => {
      close(); actions.change("orders/" + order.id + "/transfer/", "POST", { seat_id: Number(target) });
    }}>Confirm transfer</button>
  </Modal>;
}

function ItemPhoto({ url }) {
  const [failed, fail] = useState(false);
  if (failed || !url || !/^(\/api\/images\/|https?:\/\/)/i.test(url)) return null;
  return <img className="dish" alt="" src={url} referrerPolicy="no-referrer" loading="lazy" onError={() => fail(true)}/>;
}

export function Round({ batch, number, order, actions, permissions, zone, money }) {
  const next = steps[batch.status];
  const [reason, set] = useState(null);
  function update(status, note = "") {
    actions.change("orders/" + order.id + "/rounds/" + batch.id + "/", "PATCH", { status, reason: note });
  }
  return <section className={"round " + batch.status}>
    {(order.rounds.length > 1 || batch.status !== "served") && <div className="pair round-info">
      <span>Round {number} · {dateTime(batch.created_at, zone)}</span>
      <span className={"tag " + (next ? "amber" : "")}>{batch.status}</span>
    </div>}
    {batch.items.map(line => <div className="line" key={line.id}>
      <ItemPhoto url={line.image_url} key={line.image_url}/>
      <div className="dish-name"><strong>{line.name} {line.variant_name}</strong>
        {line.addons.map((a,i) => <small key={i}>+ {a.quantity} × {a.name}</small>)}
        <small>{money(line.unit_price)} each{line.settled_quantity > 0 && " · " + line.settled_quantity + " paid"}</small>
      </div>
      <span className="quantity" aria-label={"Quantity " + line.quantity}>× {line.quantity}</span>
      <strong className="line-amount">{money(line.line_total)}</strong>
    </div>)}
    {batch.note && <p className="note">{batch.note}</p>}
    {batch.reason && <p>Cancelled · {batch.reason}</p>}
    {order.status === "open" && next && <div className="row">
      <button className="primary" disabled={actions.busy} onClick={() => update(next[0])}>{next[1]}</button>
      {permissions.cancel && <button className="danger" disabled={actions.busy} onClick={() => set("")}>Cancel round</button>}
    </div>}
    {reason !== null && <Modal title={"Cancel round " + number + "?"} close={() => set(null)} busy={actions.busy}>
      <label>Reason<textarea value={reason} onChange={e => set(e.target.value)} maxLength={300}/></label>
      <button disabled={!reason.trim() || actions.busy} className="danger" onClick={() => {
        update("cancelled", reason.trim()); set(null);
      }}>Confirm cancellation</button>
    </Modal>}
  </section>;
}

export function PaymentTrail({ payments, zone }) {
  const money = useMoney();
  return payments.map(p => <div className="payment-line" key={p.id}>
    <div className="pair"><b>{p.method.toUpperCase()} {p.card_type}</b><strong>{money(p.amount)}</strong></div>
    <small>Transaction #{p.collection} · {p.operator} · {dateTime(p.at, zone)}</small>
    {p.received && <small>{p.tender_amount !== p.amount && "Combined "}Cash received {money(p.received)} · Change {money(p.change)}</small>}
    {p.method !== "cash" && <small>Manually recorded {p.reference} {p.terminal && " · Terminal " + p.terminal}</small>}
  </div>);
}

export function Details({ order, data, actions, splitAction = null, splitActive = false }) {
  const [transfer, show] = useState(false);
  const [adding, add] = useState(false);
  const { restaurant, permissions } = data;
  const format = useBillMoney(restaurant.currency);
  const canAdd = order.status === "open" && permissions.add_items;
  const canPrint = order.status !== "cancelled" && (permissions.reprint || !order.events.some(e => e.action === "receipt"));
  const canTransfer = order.status === "open" && permissions.view_tables && permissions.transfer;
  return <>
    <div className="bill-title">
      <span className="symbol"><TableIcon size={32}/></span>
      <div className="location">
        <h2>Table {String(order.table).padStart(2,"0")}</h2>
        <small>Seat {order.seat_number} · Bill #{order.id}{order.waiter && " · " + order.waiter}</small>
      </div>
      {canAdd && <button className="add-items" aria-label="Add items" title="Add items"
        disabled={actions.busy || !!actions.pending.length} onClick={() => add(true)}><Plus size={18}/><span>Add items</span></button>}
      {canTransfer && <button className="move" title="Transfer bill" aria-label="Transfer" disabled={actions.busy}
        onClick={() => show(true)}><ArrowRightLeft size={18}/></button>}
    </div>
    <div className="pair summary-heading"><h3>Order summary</h3><Status order={order}/></div>
    <div className="bill-lines">
      {order.rounds.map((batch, index) => <Round batch={batch} key={batch.id} number={index+1} order={order} actions={actions}
        permissions={permissions} zone={restaurant.time_zone} money={format}/>)}
      <PaymentTrail payments={order.payments} zone={restaurant.time_zone}/>
    </div>
    <div className="bill-foot">
      <div className="pair grand-total"><span>Total</span><strong>{format(order.total)}</strong></div>
      {(splitAction || canPrint) && <div className="bill-actions">
        {splitAction && <button onClick={splitAction} aria-expanded={splitActive} disabled={actions.busy}>
          <Copy size={20}/>Split bill</button>}
        {canPrint && <button disabled={actions.busy} onClick={() => actions.print(order.id)}><Printer size={20}/>
          {order.status === "paid" ? "Receipt" : "Print bill"}</button>}
      </div>}
    </div>
    {adding && canAdd && <BillItems order={order} data={data} actions={actions} close={()=>add(false)}/>}
    {transfer && permissions.view_tables && permissions.transfer && <Transfer order={order} actions={actions} tables={data.tables} close={() => show(false)} />}
  </>;
}

export function SearchField({ value, onChange, placeholder = "Bill, table or seat" }) {
  return <div className="pos-search"><Search size={17}/><input type="search" aria-label={placeholder} placeholder={placeholder}
    value={value} onChange={e => onChange(e.target.value)}/></div>;
}

export function LiveOrders({ data, selected, select, actions, billing }) {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState(billing ? "Payable" : "All");
  const [splitFor, split] = useState(null);
  const money = useBillMoney(data.restaurant.currency);
  const query = search.toLowerCase().trim();
  const filters = {
    All: () => true, New: submitted, "In service": o => !payable(o),
    Payable: payable, Partial: o => o.payment_status === "partial",
  };
  const orders = data.orders.filter(o => filters[tab](o) &&
    ("#" + o.id + " " + seatLabel(o) + " Table " + String(o.table).padStart(2,"0") + " " + (o.waiter || "")).toLowerCase().includes(query));
  orders.sort((a,b) => Number(submitted(b)) - Number(submitted(a)) || b.rounds.at(-1)?.id - a.rounds.at(-1)?.id);
  // Keep the bill being worked on pinned when a new order moves to the top.
  const [preview, pin] = useState(null);
  const current = orders.find(o => o.id === (selected ?? preview)) ?? orders[0];
  useEffect(() => {
    if (selected != null && !data.orders.some(o => o.id === selected)) select(null);
    if (current && current.id !== preview) pin(current.id);
  }, [current?.id, preview, selected, select, data.orders]);
  function reset() { select(null); pin(null); }
  const methods = data.restaurant.payment_methods;
  const newCount = data.orders.filter(submitted).length;
  const canCollect = current && data.permissions.collect && payable(current) && methods.length > 0;
  const others = canCollect ? data.orders.filter(o => o.id !== current.id && payable(o)) : [];
  const canSplit = canCollect && (data.restaurant.partial_payments ||
    (data.restaurant.split_payments && others.length > 0));
  const splitActive = canSplit && splitFor === current.id;
  return <div className={"workspace-pos" + (selected != null && current?.id === selected ? " has-bill" : "")}>
    <section className="box queue">
      <div className="queue-top">
        <div className="queue-label">
          <span className="symbol"><ReceiptText size={23}/></span><h2>Open bills</h2>
          {!billing && <label className={"filter-picker" + (tab === "All" ? "" : " active")}>
            <SlidersHorizontal size={18}/>{tab !== "All" && <span>{tab}</span>}
            <select value={tab} aria-label="Order filters" onChange={e => { reset(); setTab(e.target.value); setSearch(""); }}>
              {Object.keys(filters).map(t => <option key={t} value={t}>{t}{t === "New" && newCount ? " (" + newCount + ")" : ""}</option>)}
            </select>
          </label>}
        </div>
        <SearchField value={search} onChange={v => { reset(); setSearch(v); }} placeholder="Search table, seat or bill"/>
      </div>
      <div className="scroll-list">{orders.map(o => <button key={o.id} className="ticket" aria-pressed={current?.id === o.id}
        onClick={() => select(o.id)} title={seatLabel(o) + " · Bill #" + o.id + " · " + dateTime(o.opened_at, data.restaurant.time_zone)}>
        <span className="symbol"><TableIcon/></span>
        <span className="bill-id"><strong>Table {String(o.table).padStart(2,"0")}</strong>
          <small>Seat {o.seat_number} · #{o.id}</small></span>
        <strong className="ticket-total">{money(o.outstanding)}</strong><ChevronRight size={18}/>
        {(!payable(o) || o.payment_status === "partial") && <span className="ticket-state">
          <Status order={o}/>
          {submitted(o) && <span className="ticket-items">{o.rounds.filter(r => r.status === "submitted")
            .flatMap(r => r.items.map(item => item.quantity + " × " + item.name)).join(", ")}</span>}
        </span>}
      </button>)}
      {!orders.length && <div className="empty-pos">{!data.orders.length ? "Waiting for new orders" :
        billing && !search ? <strong>No bills ready for payment</strong> :
        <><strong>No matching bills</strong><button onClick={() => { reset();setSearch("");setTab(billing ? "Payable" : "All"); }}>Clear filters</button></>}</div>}</div>
    </section>
    {current ? <>
      <section className="box detail">
        <button className="back-bills" onClick={() => select(null)}><ChevronLeft size={16}/>All bills</button>
        <Details key={current.id} order={current} actions={actions} data={data}
          splitActive={splitActive} splitAction={canSplit ? () => split(current.id) : null}/>
      </section>
      <section className="box checkout">
        {!canCollect && <h2 className="payment-heading"><span className="symbol"><Banknote size={24}/></span>Payment</h2>}
        {!data.permissions.collect ? <p className="empty-pos">Collection requires manager permission.</p> :
          !payable(current) ? <div className="awaiting-service">
            <div className="pair"><span>Outstanding</span><strong>{money(current.outstanding)}</strong></div>
            <div className="row"><Clock3 size={17}/>Waiting for service</div>
            <p>Serve or cancel every round before collecting payment.</p>
          </div> :
          !methods.length ? <p className="empty-pos">No payment methods enabled.</p> :
          <CollectionForm key={[current.id,current.outstanding,current.rounds.at(-1).id,...methods,
            data.restaurant.partial_payments,data.restaurant.split_payments].join("-")}
            order={current} others={others} splitActive={splitActive} closeSplit={() => split(null)}
            settings={data.restaurant} busy={actions.busy || !!actions.pending.length} record={actions.collect}/>}
      </section>
    </> : <div className="box empty-pos no-bill"><Clock3 size={27}/>
      {data.orders.length ? (billing ? "Serve all rounds in Orders before collecting payment." : "Choose a different filter to see your bills.") :
        <><strong>No active bills</strong>New QR orders will appear here automatically.</>}
    </div>}
  </div>;
}
