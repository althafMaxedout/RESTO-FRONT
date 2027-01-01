import { useState, useEffect } from "react";
import {
  Banknote, ChevronLeft, ChevronRight, CircleCheck, CircleX, Clock3, CreditCard,
  QrCode, ReceiptText, Search, SlidersHorizontal, Wallet,
} from "lucide-react";
import { Modal } from "../../shared/StaffGate.jsx";
import { client, amountLabel, dateTime } from "./register.js";
import { Details, PaymentNotes } from "./Workspace.jsx";
import { tableSeat, useBillMoney } from "./BillUI.jsx";
import { minor } from "./money.js";

/** @type {Array<[import("lucide-react").LucideIcon, string, string]>} */
const methods = [[Banknote,"cash","Cash"],[QrCode,"upi","UPI"],[CreditCard,"card","Card"]];

export function History({ data, actions }) {
  const money = useBillMoney(data.restaurant.currency);
  const [payments, showPayments] = useState(false);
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
    <Ledger key={payments ? "payments" : "bills"} data={data} actions={actions}
      payments={payments} showPayments={showPayments}/>
  </div>;
}

function HistorySearch({ payments, query, apply }) {
  const [expanded, toggle] = useState(false);
  const filters = new URLSearchParams(query);
  const bill = filters.get("bill");
  filters.delete("bill");
  if (filters.get("status") === "paid") filters.delete("status");
  const summary = [
    bill && "Bill #" + bill,
    filters.has("table") && "Table " + filters.get("table"),
    filters.has("seat") && "Seat " + filters.get("seat"),
    filters.get("status") === "cancelled" && "Cancelled",
    methods.find(([,value]) => value === filters.get("method"))?.[2],
    filters.has("start") && "From " + filters.get("start"),
    filters.has("end") && "To " + filters.get("end"),
  ].filter(Boolean).join(" · ");
  return <form className="history-search" role="search" onSubmit={e => {
    e.preventDefault();
    const params = new URLSearchParams(query);
    for (const [key,value] of new FormData(e.currentTarget)) {
      if (value) params.set(key, String(value));
      else params.delete(key);
    }
    apply(params.toString());
    toggle(false);
  }} onReset={() => {
    apply(payments ? "" : "status=paid");
    toggle(false);
  }}>
    <div className="history-tools">
      <label className="bill-search">
        <Search aria-hidden="true"/>
        <input type="search" name="bill" aria-label="Bill number" placeholder="Bill number"
          inputMode="numeric" pattern="[0-9]*[1-9][0-9]*" title="Enter a positive bill number"/>
      </label>
      <button type="button" aria-expanded={expanded} aria-controls="history-filters" aria-label="Filters"
        onClick={() => toggle(!expanded)}>
        <SlidersHorizontal/><span>Filters</span>{filters.size > 0 && <b>{filters.size}</b>}
      </button>
      {expanded ? <button type="reset">Reset</button> :
        <button type="submit" className="primary" aria-label="Search"><Search/><span>Search</span></button>}
    </div>
    <div id="history-filters" hidden={!expanded} className="history-fields">
      {expanded && <>
        <label>Table<input name="table" defaultValue={filters.get("table") ?? ""} min="1" type="number" inputMode="numeric" placeholder="Any"/></label>
        <label>Seat<input name="seat" defaultValue={filters.get("seat") ?? ""} min="1" type="number" inputMode="numeric" placeholder="Any"/></label>
        {!payments && <label>Status<select name="status" defaultValue={filters.get("status") ?? "paid"}>
          <option value="paid">Paid</option><option value="cancelled">Cancelled</option>
        </select></label>}
        <label>Method<select name="method" defaultValue={filters.get("method") ?? ""}>
          <option value="">Any</option>
          {methods.map(([,value,label]) => <option value={value} key={value}>{label}</option>)}
        </select></label>
        <label>From<input type="date" name="start" defaultValue={filters.get("start") ?? ""}/></label>
        <label>To<input type="date" name="end" defaultValue={filters.get("end") ?? ""}/></label>
      </>}
    </div>
    {(expanded || summary) && <div className="history-reset">
      {expanded ? <button className="primary" type="submit">Apply filters</button> :
        <><small>{summary}</small><button type="reset">Clear search</button></>}
    </div>}
  </form>;
}

function PaymentRow({ payment, zone, money }) {
  const method = methods.find(([,value]) => value === payment.method);
  const Icon = method?.[0] ?? CreditCard;
  return <>
    <span className="history-location">
      Bill #{payment.order}
      <small>Transaction #{payment.collection} · {payment.operator}</small>
    </span>
    <span className="history-when">
      <time dateTime={payment.at}><Clock3/>{dateTime(payment.at,zone)}</time>
      <PaymentNotes payment={payment} money={money}/>
    </span>
    <span className="history-status"><Icon/>{method?.[2] ?? payment.method} {payment.card_type}</span>
    <strong>{money(payment.amount)}</strong>
  </>;
}

function BillRow({ order, zone, money }) {
  const Mark = order.status === "cancelled" ? CircleX : CircleCheck;
  return <>
    <span className="history-location">{tableSeat(order)}<small>Bill #{order.id}</small></span>
    <time className="history-when" dateTime={order.closed_at}><Clock3/>{dateTime(order.closed_at,zone)}</time>
    <span className="history-status"><Mark/>{amountLabel(order)}</span>
    <strong>{money(order.paid_amount ?? order.total)}</strong>
  </>;
}

function Ledger({ data, actions, payments, showPayments }) {
  const money = useBillMoney(data.restaurant.currency);
  const [query, search] = useState(payments ? "" : "status=paid");
  const [page, jump] = useState(1);
  const [rows, set] = useState(null);
  const [bill, view] = useState(null);
  const [error, fail] = useState("");
  const [revision, reload] = useState(0);
  const [loading, wait] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    wait(true);
    client.request((payments ? "payments/" : "orders/") + "?page=" + page + "&" + query, { signal })
      .then(result => { if (!signal.aborted) { set(result); fail(""); } })
      .catch(e => { if (!controller.signal.aborted) fail(e.message); })
      .finally(() => { if (!controller.signal.aborted) wait(false); });
    return () => controller.abort();
  }, [page, query, payments, revision, data.version]);

  async function open(id) {
    try { view(await client.request("orders/" + id + "/")); }
    catch (e) { fail(e.message); }
  }
  function apply(params) {
    search(params);
    jump(1);
    reload(n => n+1);
    set(null);
    wait(true);
    fail("");
  }

  return <>
    <section className="box history-panel">
      <header className="history-head">
        <div className="history-title">
          <h2>{payments ? "Payment allocations" : "Closed bills"}</h2>
          <span role="status">{rows?.count ?? (loading ? "…" : "—")}</span>
        </div>
        <div className="history-tabs" role="group" aria-label="History view">
          <button aria-pressed={!payments} onClick={() => showPayments(false)}><ReceiptText/>Bills</button>
          <button aria-pressed={payments} onClick={() => showPayments(true)}><CreditCard/>Payment details</button>
        </div>
      </header>
      <HistorySearch payments={payments} query={query} apply={apply}/>
      {error && <p className="alert" role="alert">{error}</p>}
      {payments && <p className="history-hint">{!data.permissions.view_totals && "Showing your payments only. "}Each row shows one payment applied to a bill. Split payments can appear on several rows.</p>}
      <div className="history-list" aria-busy={loading}>
        {!error && rows?.results.map(row => <button key={row.id} className="history-row"
          aria-haspopup="dialog" onClick={() => open(payments ? row.order : row.id)}>
          <span className="history-icon"><ReceiptText/></span>
          {payments ? <PaymentRow payment={row} zone={data.restaurant.time_zone} money={money}/> :
            <BillRow order={row} zone={data.restaurant.time_zone} money={money}/>}
          <ChevronRight className="history-chevron"/>
        </button>)}
        {!error && !rows && loading && <p role="status" className="empty-pos">Loading history…</p>}
        {!error && rows?.results.length === 0 && <p className="empty-pos">No matching records.</p>}
      </div>
      {!error && (rows?.previous || rows?.next) && <footer className="history-pages">
        <button disabled={loading || !rows.previous} onClick={() => jump(page-1)}><ChevronLeft/>Previous</button>
        Page {page}
        <button disabled={loading || !rows.next} onClick={() => jump(page+1)}>Next<ChevronRight/></button>
      </footer>}
    </section>
    {bill && <Modal title="Bill details" close={() => view(null)} busy={actions.busy}>
      <Details order={bill} data={data} actions={{ ...actions, print: id => { view(null); actions.print(id); } }}/>
    </Modal>}
  </>;
}
