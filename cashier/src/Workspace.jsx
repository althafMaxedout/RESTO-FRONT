import { useEffect, useState } from "react";
import { Check, Plus, Printer, ArrowRightLeft, ChevronLeft, ChevronDown, Clock3 } from "lucide-react";
import { ItemPhoto, tableSeat, useBillMoney } from "./BillUI.jsx";
import { OrderQueue } from "./OrderQueue.jsx";
import { Modal } from "../../shared/StaffGate.jsx";
import { useMoney } from "../../shared/Currency.jsx";
import { dateTime, seatLabel, amountLabel, payable, submitted } from "./register.js";
import CollectionForm from "./CollectionForm.jsx";
import BillItems from "./BillItems.jsx";
import CancelRound from "./CancelRound.jsx";
import { MobileBills } from "./MobileBills.jsx";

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
      close(); actions.change("orders/" + order.id + "/transfer/", "POST", { seat_id: Number(target) }, "Order transferred.");
    }}>Confirm transfer</button>
  </Modal>;
}

export function Round({ batch, number, order, actions, permissions, zone, money, cancelRound, cancelling }) {
  const next = steps[batch.status];
  // Only replace controls that were on screen. Older served rounds stay compact.
  const [hadControls] = useState(Boolean(next) && order.status === "open");
  function update(status, note = "") {
    actions.changeRound(order.id, batch.id, status, note);
  }
  return <section className={"round " + batch.status}>
    <div className="pair round-info" aria-live="polite" aria-atomic="true" title={dateTime(batch.created_at, zone)}>
      <span>Round {number}</span>
      {batch.status !== "served" && <span className={"tag " + (next ? "amber" : "")}>{batch.status === "submitted" ? "Placed" : batch.status}</span>}
    </div>
    {batch.items.map(line => <div className="line" key={line.id}>
      <ItemPhoto url={line.image_url} key={line.image_url}/>
      <div className="dish-name"><strong>{line.name} {line.variant_name}</strong>
        {line.addons.map((a,i) => <small key={i}>+ {a.quantity} × {a.name}</small>)}
        <small title={money(line.unit_price) + " each"}>×{line.quantity}{line.settled_quantity > 0 && " · " + line.settled_quantity + " paid"}</small>
      </div>
      <strong className="line-amount">{money(line.line_total)}</strong>
    </div>)}
    {batch.note && <p className="note">{batch.note}</p>}
    {batch.reason && <p>Cancelled · {batch.reason}</p>}
    {order.status === "open" && next && <div className="round-actions">
      <button className="primary" disabled={actions.busy || cancelling} onClick={() => update(next[0])}>{next[1]}</button>
      {permissions.cancel && cancelRound && <button className="danger" disabled={actions.busy || cancelling}
        onClick={() => cancelRound(batch.id)}>Cancel round</button>}
    </div>}
    {hadControls && batch.status === "served" && <div className="round-actions" role="status">
      <span><Check size={17}/>Served</span>
    </div>}
  </section>;
}

function PaymentNotes({ payment: p, money }) {
  return <>
    {p.received && <small>{p.tender_amount !== p.amount && "Combined "}Cash received {money(p.received)} · Change {money(p.change)}</small>}
    {p.method !== "cash" && <small>Manually recorded {p.reference} {p.terminal && " · Terminal " + p.terminal}</small>}
  </>;
}

export function PaymentTrail({ payments, zone }) {
  const money = useMoney();
  return payments.map(p => <div className="payment-line" key={p.id}>
    <div className="pair"><b>{p.method.toUpperCase()} {p.card_type}</b><strong>{money(p.amount)}</strong></div>
    <small>Transaction #{p.collection} · {p.operator} · {dateTime(p.at, zone)}</small>
    <PaymentNotes payment={p} money={money}/>
  </div>);
}

export function Details({ order, data, actions, openOrders = null, paymentMessage = null, cancelRound = null, cancelling = null }) {
  const [transfer, show] = useState(false);
  const [adding, add] = useState(false);
  const { restaurant, permissions } = data;
  const format = useBillMoney(restaurant.currency);
  const canAdd = order.status === "open" && permissions.add_items;
  const canPrint = order.status !== "cancelled" && (permissions.reprint || !order.events.some(e => e.action === "receipt"));
  const canTransfer = order.status === "open" && permissions.view_tables && permissions.transfer;
  return <>
    {openOrders && <button className="order-picker" onClick={openOrders} aria-haspopup="dialog">
      <span>{tableSeat(order)}</span><ChevronDown size={21}/></button>}
    <div className="bill-title">
      <div className="location">
        <h2>{tableSeat(order)}</h2>
        <small>Order #{order.id}{order.waiter && " · " + order.waiter}{order.bill_requested_at && " · Bill requested"}</small>
      </div>
      {canAdd && <button className="add-items" aria-label="Add items" title="Add items"
        disabled={actions.busy || !!actions.pending.length} onClick={() => add(true)}><Plus size={19}/></button>}
      {canTransfer && <button title="Transfer bill" aria-label="Transfer" disabled={actions.busy}
        onClick={() => show(true)}><ArrowRightLeft size={18}/></button>}
      {openOrders && <button className="order-count" onClick={openOrders} aria-haspopup="dialog">
        {data.orders.length} open {data.orders.length === 1 ? "order" : "orders"}</button>}
      {canPrint && openOrders && <button className="print-icon" aria-label="Print order" title="Print bill"
        disabled={actions.busy} onClick={() => actions.print(order.id)}><Printer/></button>}
    </div>
    <div className="order-card">
    <div className="bill-lines">
      {order.rounds.map((batch, index) => <Round batch={batch} key={batch.id} number={index+1} order={order} actions={actions}
        permissions={permissions} zone={restaurant.time_zone} money={format} cancelRound={cancelRound} cancelling={cancelling === batch.id}/>)}
      {order.payments.length > 0 && <section className="bill-payments" aria-label="Payment details">
        <h3>Payment details</h3>
        <PaymentTrail payments={order.payments} zone={restaurant.time_zone}/>
      </section>}
    </div>
    <div className="bill-foot">
      {paymentMessage !== null && <p className="payment-status" role="status">{paymentMessage}</p>}
      <div className="pair grand-total"><span>Total</span><strong>{format(order.total)}</strong></div>
      {canPrint && <div className="bill-actions">
        <button disabled={actions.busy} onClick={() => actions.print(order.id)}><Printer size={20}/>
          {order.status === "paid" ? "Receipt" : "Print bill"}</button>
      </div>}
    </div>
    </div>
    {adding && canAdd && <BillItems order={order} data={data} actions={actions} close={()=>add(false)}/>}
    {transfer && permissions.view_tables && permissions.transfer && <Transfer order={order} actions={actions} tables={data.tables} close={() => show(false)} />}
  </>;
}

export function LiveOrders({ data, selected, select, actions, compact, mobileBilling = false }) {
  const [sheet, showSheet] = useState(false);
  const [billToCollect, collectBill] = useState(null);
  const orders = [...data.orders].sort((a,b) =>
    Number(submitted(b)) - Number(submitted(a)) ||
    Number(Boolean(b.bill_requested_at)) - Number(Boolean(a.bill_requested_at)) || b.rounds.at(-1)?.id - a.rounds.at(-1)?.id);
  // A new incoming order or a search must not change the bill being collected.
  const current = orders.find(o => o.id === selected) ?? (mobileBilling ? orders.find(payable) : null) ?? orders[0];
  const id = current?.id ?? null;
  const canCollect = Boolean(current && payable(current) && data.permissions.collect && data.restaurant.payment_methods.length);
  const billingPayment = mobileBilling && canCollect && billToCollect === id;
  useEffect(() => {
    if (!billingPayment) collectBill(null);
  }, [billingPayment]);
  useEffect(() => { if (selected !== id) select(id); }, [id, selected, select]);
  useEffect(() => { if (!compact) showSheet(false); }, [compact]);
  function choose(next) { select(next); showSheet(false); }
  if (mobileBilling) return <div className="workspace-pos">
    <MobileBills orders={orders} current={current} choose={choose} currency={data.restaurant.currency}
      canCollect={canCollect} blocked={actions.busy || actions.pending.length > 0}
      collect={() => collectBill(id)} hidden={billingPayment}/>
    {billingPayment && <ActiveOrder key={id} order={current} data={data} actions={actions} compact={compact}
      billingPayment closeBillingPayment={() => collectBill(null)}/>}
  </div>;
  return <div className="workspace-pos">
    {(!compact || sheet) && <OrderQueue orders={orders} current={current}
      restaurant={data.restaurant} choose={choose} close={compact ? () => showSheet(false) : null}/>}
    <ActiveOrder key={id} order={current} data={data} actions={actions} compact={compact}
      openOrders={() => showSheet(true)}/>
  </div>;
}

function ActiveOrder({ order, data, actions, compact, openOrders = null, billingPayment = false, closeBillingPayment = null }) {
  const [payment, pay] = useState(false);
  const [roundToCancel, chooseRound] = useState(null);
  const money = useBillMoney(data.restaurant.currency);
  const { restaurant, permissions } = data;
  const methods = restaurant.payment_methods;
  const collectionEnabled = permissions.collect && methods.length > 0;
  const canCollect = collectionEnabled && Boolean(order && payable(order));
  const others = order && collectionEnabled ? data.orders.filter(o => o.id !== order.id && payable(o)) : [];
  const supportsSplit = collectionEnabled && (restaurant.partial_payments ||
    (restaurant.split_payments && (others.length > 0 || methods.length > 1)));
  const cancelIndex = permissions.cancel && order?.status === "open" ?
    order.rounds.findIndex(round => round.id === roundToCancel && steps[round.status]) : -1;
  const cancelling = cancelIndex >= 0;
  const cancelBatch = cancelling ? order.rounds[cancelIndex] : null;
  const paying = compact && (payment || billingPayment) && canCollect;
  function confirmCancellation(reason) {
    if (!cancelBatch) return;
    actions.changeRound(order.id, cancelBatch.id, "cancelled", reason);
    chooseRound(null);
  }
  const blocked = !canCollect || actions.busy || !!actions.pending.length;
  useEffect(() => {
    if (!canCollect) pay(false);
  }, [canCollect]);
  const unavailable = !permissions.collect ? "Collection requires manager permission." :
    !methods.length ? "No payment methods enabled." :
    !canCollect ? "Serve or cancel every round before collecting payment." : "";
  return <>
    {!order && <section className="box empty-pos no-bill" role="status"><Clock3 size={30}/>
      <strong>No open orders</strong>New orders will appear here automatically.
    </section>}
    {order && !paying && (!compact || !cancelling) && <section className="box detail" aria-busy={actions.saving}>
      <Details order={order} actions={actions} data={data} openOrders={openOrders}
        paymentMessage={compact ? null : unavailable} cancelRound={chooseRound} cancelling={roundToCancel}/>
      {compact && (canCollect ?
        <button className="primary collect-now" disabled={blocked} onClick={() => pay(true)}>
          Collect {money(order.outstanding)}</button> :
        <div className="waiting">{unavailable}</div>)}
    </section>}
    {paying && <div className="payment-view">
      <button aria-label={billingPayment ? "Back to open bills" : "Back to order"}
        onClick={billingPayment ? closeBillingPayment : () => pay(false)}><ChevronLeft/>Payment</button>
      <h2>{tableSeat(order)}</h2><small>#{order.id}</small>
    </div>}
    {cancelling ? <CancelRound key={cancelBatch.id} order={order} batch={cancelBatch} number={cancelIndex + 1}
      money={money} close={() => chooseRound(null)} confirm={confirmCancellation} busy={actions.busy}/> :
      (!compact || paying) && <section className="box checkout" aria-label="Payment">
      <CollectionForm key={[order?.outstanding,order?.rounds.at(-1)?.id,...methods,
        restaurant.partial_payments,restaurant.split_payments].join("-")}
        order={order} others={others} supportsSplit={supportsSplit}
        settings={restaurant} busy={blocked} record={actions.collect}/>
    </section>}
  </>;
}
