import { useState, useEffect, useRef } from "react";
import HistoryFilters from "./HistoryFilters.jsx";
import {
  Banknote, ChevronLeft, ChevronRight, CircleCheck, CircleX, Clock3, CreditCard,
  Printer, QrCode, ReceiptText, Search, SlidersHorizontal, Wallet, X,
} from "lucide-react";
import { Modal } from "../../shared/StaffGate.jsx";
import { client, amountLabel, dateTime } from "./register.js";
import { PaymentTrail } from "./Workspace.jsx";
import { tableSeat, useBillMoney } from "./BillUI.jsx";
import { minor } from "./money.js";
import { firstHistoryPage, historyPath, historyStatuses } from "./history-cache.js";
import { RefundInfo, RefundForm } from "./Refund.jsx";

/** @type {Array<[import("lucide-react").LucideIcon, string, string]>} */
const methods = [[Banknote,"cash","Cash"],[QrCode,"upi","UPI"],[CreditCard,"card","Card"]];

export function History({ data, actions, recentHistory, compact }) {
  const money = useBillMoney(data.restaurant.currency);
  const { totals } = data;
  return <div className="history">
    {totals && <section className="box collections" aria-label="My collections today">
      <div>
        <small><Wallet/> My collections today</small>
        <strong>{money(Object.values(totals).reduce((s,n) => s + minor(n), 0) / 100)}</strong>
      </div>
      {methods.map(([Icon,key,label]) => <div key={key}>
        <small><Icon/> {label}</small><strong>{money(totals[key])}</strong>
      </div>)}
    </section>}
    <Ledger data={data} actions={actions} recentHistory={recentHistory} compact={compact}/>
  </div>;
}

function HistorySearch({ request, zone, load, term, setTerm, empty }) {
  const { query } = request;
  const [expanded, toggle] = useState(false);
  const input = useRef(null);
  const filters = new URLSearchParams(query);
  const bill = filters.get("bill");
  const food = filters.get("search");
  const status = filters.get("status") || "all";
  filters.delete("bill");
  filters.delete("search");
  if (status === "all") filters.delete("status");
  const summary = [
    bill && "Bill #" + bill,
    food && "Food: " + food,
    filters.has("table") && "Table " + filters.get("table"),
    filters.has("seat") && "Seat " + filters.get("seat"),
    status !== "all" && historyStatuses.find(([key]) => key === status)?.[1],
    methods.find(([,value]) => value === filters.get("method"))?.[2],
    filters.has("start") && "From " + filters.get("start"),
    filters.has("end") && "To " + filters.get("end"),
  ].filter(Boolean).join(" · ");
  function apply(params) {
    const value = term.trim();
    params.delete("bill");
    params.delete("search");
    if (/^#?[0-9]{1,18}$/.test(value)) params.set("bill",value.replace(/^#/,""));
    else if (value) params.set("search",value);
    load({ query:params.toString(), page:1 });
    toggle(false);
  }
  function reset() {
    setTerm("");
    toggle(false);
    load({ ...firstHistoryPage });
  }
  return <>
    <form className="history-tools" role="search" onSubmit={e => {
      e.preventDefault();
      apply(new URLSearchParams(query));
    }}>
      <label className="bill-search">
        <Search aria-hidden="true"/>
        <input type="search" name="bill" aria-label="Bill number or food" placeholder="Bill number or food"
          ref={input} value={term} maxLength={120} onChange={e => setTerm(e.target.value)}/>
      </label>
      <button type="button" aria-haspopup="dialog" aria-expanded={expanded} aria-label="Filters"
        onClick={() => { if (input.current.reportValidity()) toggle(true); }}>
        <SlidersHorizontal/><span>Filters</span>{filters.size > 0 && <b>{filters.size}</b>}
      </button>
      <button type="submit" className="primary" aria-label="Search"><Search/><span>Search</span></button>
    </form>
    <div className="history-summary">
      <small role={empty ? "status" : undefined}>
        {empty ? "No matching bills" : summary || "All statuses · All methods · All dates"}
      </small>
      {summary && <button type="button" onClick={reset}>Clear search</button>}
    </div>
    {expanded && <HistoryFilters query={query} methods={methods} zone={zone}
      apply={apply} reset={reset} close={() => toggle(false)}/>}
  </>;
}

function isPartPaid(order) {
  return order.status === "open" && order.payment_status === "partial";
}

const billStatuses = {
  paid: ["Paid", "green", CircleCheck],
  cancelled: ["Cancelled", "history-cancelled", CircleX],
  partial: ["Part paid", "amber", Clock3],
  refunded: ["Refunded", "history-cancelled", CircleCheck],
};

function BillStatus({ order }) {
  const status = order.refund ? "refunded" : isPartPaid(order) ? "partial" : order.status;
  const [label, tone, Mark] = billStatuses[status] ?? [amountLabel(order), "", Clock3];
  return <span className={"tag history-status " + tone}><Mark aria-hidden="true"/>{label}</span>;
}

function BillRow({ order, zone, currency }) {
  const money = useBillMoney(order.refund?.currency || currency);
  const partial = isPartPaid(order);
  const payments = order.payments ?? [];
  const paymentMethods = methods
    .filter(([,key]) => payments.some(payment => payment.method === key) || order.payment_method === key)
    .map(([, , label]) => label);
  const lastPayment = payments.reduce((latest, payment) => payment.at > latest ? payment.at : latest, "");
  const date = order.refund?.at || order.closed_at || lastPayment || order.opened_at;
  return <>
    <span className="history-bill-id">Bill #{order.id}</span>
    <span className="history-location">{tableSeat(order)}</span>
    <time className="history-when" dateTime={date}>{dateTime(date,zone)}</time>
    <span className="history-method">{paymentMethods.join(" + ") || "—"}</span>
    <BillStatus order={order}/>
    <strong>{money(order.refund?.amount ?? (partial ? order.collected : order.status === "cancelled" ? 0 : order.paid_amount ?? order.total))}</strong>
  </>;
}

function EmptyBillRows() {
  return [0, 1].map(index => <div key={index} className="history-row history-placeholder" aria-hidden="true">
    <span className="history-bill-id loading-line"/>
    <span className="history-location loading-line"/>
    <span className="history-when loading-line"/>
    <span className="history-method loading-line"/>
    <span className="history-status"/>
    <strong><span className="loading-line amount"/></strong>
  </div>);
}

function ReceiptDetails({ bill, data, actions, beforePrint, onRefund }) {
  const [recording, showRefund] = useState(false);
  const money = useBillMoney(bill.refund?.currency || bill.refund_quote?.currency || data.restaurant.currency);
  const canRefund = data.permissions.refund && bill.refund_quote && !bill.refund;
  const canPrint = bill.status !== "cancelled" &&
    (data.permissions.reprint || !bill.events.some(event => event.action === "receipt"));
  const partial = isPartPaid(bill);
  return <>
    <div className="history-receipt-heading">
      <div className="pair">
        <h3>Bill #{bill.id}</h3>
        <BillStatus order={bill}/>
      </div>
      <strong>{tableSeat(bill)}</strong>
    </div>
    <div className="history-receipt-scroll">
      <ul className="history-receipt-items">
        {bill.rounds.flatMap(batch => batch.items.map(item => <li key={item.id} className="pair">
          <span>
            {item.quantity} × {item.name} {item.variant_name}
            {item.addons.map((addOn, index) => <small key={index}>+ {addOn.quantity} × {addOn.name}</small>)}
            {batch.status === "cancelled" && <small>Cancelled</small>}
          </span>
          <strong>{money(item.line_total)}</strong>
        </li>))}
      </ul>
      <div className="pair history-receipt-total"><strong>Total</strong><strong>{money(bill.total)}</strong></div>
      {partial && <div className="pair"><span>Remaining balance</span><strong>{money(bill.outstanding)}</strong></div>}
      {bill.rounds.filter(batch => batch.status === "cancelled" && batch.reason).map(batch =>
        <p key={batch.id}><strong>Cancellation reason</strong> {batch.reason}</p>)}
      {bill.payments.length > 0 && <section aria-label="Payment details">
        <h4>Payment details</h4>
        <PaymentTrail payments={bill.payments} zone={data.restaurant.time_zone}/>
      </section>}
      {bill.refund && <RefundInfo refund={bill.refund} zone={data.restaurant.time_zone}/>}
      {canRefund && recording && <RefundForm bill={bill} actions={actions} cancel={() => showRefund(false)}
        onRefund={updated => { showRefund(false); onRefund(updated); }}/>}
    </div>
    {canRefund && !recording && <button type="button" className="danger history-refund-button" disabled={actions.busy}
      onClick={() => showRefund(true)}>Refund bill</button>}
    {canPrint && !recording && <button type="button" className="primary history-reprint" disabled={actions.busy} onClick={() => {
      beforePrint(); actions.print(bill.id);
    }}><Printer/>Reprint receipt</button>}
  </>;
}

function Ledger({ data, actions, recentHistory, compact }) {
  const [request, load] = useState(firstHistoryPage);
  const [result, setResult] = useState(null);
  const [term, setTerm] = useState("");
  const [billId, selectBill] = useState(null);
  const [detail, setDetail] = useState(null);
  const listRef = useRef(null);
  const { page } = request;
  const { version } = data;
  const path = historyPath(request);
  useEffect(() => {
    let active = true;
    recentHistory.read(path, version).then(
      rows => { if (active) setResult({ request, version, rows }); },
      error => { if (active) setResult({ request, version, error }); },
    );
    return () => { active = false; };
  }, [request, path, version, recentHistory]);

  useEffect(() => {
    if (billId == null) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    client.request("orders/" + billId + "/", { signal }).then(
      bill => { if (!controller.signal.aborted) setDetail({ id: billId, bill }); },
      error => { if (!controller.signal.aborted) setDetail({ id: billId, error }); },
    );
    return () => controller.abort();
  }, [billId, version]);

  function closeBill() {
    selectBill(null);
    setDetail(null);
  }
  function change(next) {
    if (listRef.current) listRef.current.scrollTop = 0;
    closeBill();
    load(next);
  }
  const current = result?.request === request && result.version === version ? result : null;
  const error = current?.error;
  const denied = error?.status === 401 || error?.status === 403;
  const rows = denied ? null : current?.rows ?? recentHistory.get(path);
  const loading = !current;
  const empty = rows?.results.length === 0;
  const selection = detail?.id === billId ? detail : null;
  const receipt = selection?.bill ?
    <ReceiptDetails key={selection.bill.id} bill={selection.bill} data={data} actions={actions}
      beforePrint={compact ? closeBill : () => {}} onRefund={bill => setDetail({ id: bill.id, bill })}/> :
    <p className="empty-pos" role={selection?.error ? "alert" : "status"}>
      {selection?.error?.message || (billId == null ? "Select a bill to see its details." : "Loading bill details…")}
    </p>;
  return <div className="history-workspace">
    <section className="box history-panel">
      <header className="history-title">
        <h2>Bill history</h2>
        <span role="status" aria-label={loading && !rows ? "Loading bill history" : undefined}>
          {rows?.count}
        </span>
      </header>
      <HistorySearch request={request} zone={data.restaurant.time_zone} load={change}
        term={term} setTerm={setTerm} empty={empty}/>
      {error && <p className="alert" role="alert">{error.message}</p>}
      <div className="history-column-labels" aria-hidden="true">
        {["Bill","Table / seat","Date & time","Method","Status","Amount"].map(label => <span key={label}>{label}</span>)}
      </div>
      <div ref={listRef} className="history-list" role="region" aria-label="Bill results" tabIndex={0}
        aria-busy={loading}>
        {rows?.results.map(row => <button key={row.id} className="history-row"
          aria-haspopup={compact ? "dialog" : undefined} aria-pressed={!compact ? billId === row.id : undefined}
          onClick={() => selectBill(row.id)}>
          <BillRow order={row} zone={data.restaurant.time_zone} currency={data.restaurant.currency}/>
        </button>)}
        {(!rows || empty) && <EmptyBillRows/>}
        {(rows?.previous || rows?.next) && <footer className="history-pages">
          <button disabled={!rows.previous} onClick={() => change({ ...request, page:page-1 })}><ChevronLeft/>Previous</button>
          Page {page}
          <button disabled={!rows.next} onClick={() => change({ ...request, page:page+1 })}>Next<ChevronRight/></button>
        </footer>}
      </div>
    </section>
    {!compact ? <section className="box history-receipt" aria-label="Bill details">
      {billId != null && !denied ? <>
        <button type="button" className="history-receipt-close" aria-label="Close bill details" onClick={closeBill}><X/></button>
        {receipt}
      </> : <div className="empty-pos"><ReceiptText/><p>Select a bill to see its details.</p></div>}
    </section> : billId != null && !denied && <Modal title="Bill details" close={closeBill} busy={actions.busy}>
      <div className="history-mobile-receipt">{receipt}</div>
    </Modal>}
  </div>;
}
