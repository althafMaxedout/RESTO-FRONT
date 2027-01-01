import { useState, useEffect, useRef } from "react";
import HistoryFilters from "./HistoryFilters.jsx";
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

export function History({ data, actions, recentHistory }) {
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
    <Ledger data={data} actions={actions} recentHistory={recentHistory}/>
  </div>;
}

function HistorySearch({ request, zone, load, number, setNumber, viewTotals }) {
  const { payments, query } = request;
  const [expanded, toggle] = useState(false);
  const input = useRef(null);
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
  function apply(params) {
    if (number) params.set("bill",number);
    else params.delete("bill");
    load({ payments, query:params.toString(), page:1 });
    toggle(false);
  }
  function reset() {
    setNumber("");
    toggle(false);
    load(defaultRequest(payments));
  }
  return <>
    <form className="history-tools" role="search" onSubmit={e => {
      e.preventDefault();
      apply(new URLSearchParams(query));
    }}>
      <label className="bill-search">
        <Search aria-hidden="true"/>
        <input type="search" name="bill" aria-label="Bill number" placeholder="Bill number"
          ref={input} value={number} onChange={e => setNumber(e.target.value)}
          inputMode="numeric" pattern="[0-9]*[1-9][0-9]*" title="Enter a positive bill number"/>
      </label>
      <button type="button" aria-haspopup="dialog" aria-expanded={expanded} aria-label="Filters"
        onClick={() => { if (input.current.reportValidity()) toggle(true); }}>
        <SlidersHorizontal/><span>Filters</span>{filters.size > 0 && <b>{filters.size}</b>}
      </button>
      <button type="submit" className="primary" aria-label="Search"><Search/><span>Search</span></button>
    </form>
    <div className="history-summary">
      <small>{summary || (payments ? (viewTotals ? "All payments" : "My payments") : "Paid bills") + " · All methods · All dates"}</small>
      {summary && <button type="button" onClick={reset}>Clear search</button>}
    </div>
    {expanded && <HistoryFilters payments={payments} query={query} methods={methods} zone={zone}
      apply={apply} reset={reset} close={() => toggle(false)}/>}
  </>;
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

function defaultRequest(payments) {
  return { payments, query:payments ? "" : "status=paid", page:1 };
}

function historyPath({ payments, page, query }) {
  return (payments ? "payments/" : "orders/") + "?page=" + page + "&" + query;
}

function Ledger({ data, actions, recentHistory }) {
  const money = useBillMoney(data.restaurant.currency);
  const [request, load] = useState(() => defaultRequest(false));
  const [result, setResult] = useState(() => {
    const rows = recentHistory.get(historyPath(request));
    return rows ? { request, rows } : null;
  });
  const [number, setNumber] = useState("");
  const [bill, view] = useState(null);
  const [error, fail] = useState("");
  const [loading, wait] = useState(true);
  const { payments, page } = request;
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    wait(true);
    const path = historyPath(request);
    client.request(path, { signal })
      .then(rows => {
        if (!signal.aborted) {
          if (path === historyPath(defaultRequest(payments))) recentHistory.set(path, rows);
          setResult({ request, rows });
          fail("");
        }
      })
      .catch(e => { if (!controller.signal.aborted) fail(e.message); })
      .finally(() => { if (!controller.signal.aborted) wait(false); });
    return () => controller.abort();
  }, [request, data.version, recentHistory]);

  async function open(id) {
    try { view(await client.request("orders/" + id + "/")); }
    catch (e) { fail(e.message); }
  }
  function change(next) {
    fail("");
    wait(true);
    const rows = recentHistory.get(historyPath(next));
    if (rows) setResult({ request:next, rows });
    else if (next.payments !== payments) setResult(null);
    load(next);
  }
  function showPayments(next) {
    if (payments === next) return;
    setNumber("");
    change(defaultRequest(next));
  }
  // Swap the heading, count and matching records together when the request completes.
  const current = error ? null : result;
  const rows = current?.rows;
  const showAllocations = current?.request.payments ?? payments;
  const pending = loading && result?.request !== request;
  return <>
    <section className="box history-panel">
      <header className="history-head">
        <div className="history-title">
          <h2>{showAllocations ? "Payment allocations" : "Closed bills"}</h2>
          <span role="status">{rows?.count ?? (loading ? "…" : "—")}</span>
        </div>
        <div className="history-tabs" role="group" aria-label="History view">
          <button aria-pressed={!payments} onClick={() => showPayments(false)}><ReceiptText/>Bills</button>
          <button aria-pressed={payments} onClick={() => showPayments(true)}><CreditCard/>Payment details</button>
        </div>
      </header>
      <HistorySearch request={request} zone={data.restaurant.time_zone} load={change} viewTotals={data.permissions.view_totals}
        number={number} setNumber={setNumber}/>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="history-list" aria-busy={loading} inert={pending && !!rows}>
        {!error && rows?.results.map(row => <button key={row.id} className="history-row"
          aria-haspopup="dialog" onClick={() => open(showAllocations ? row.order : row.id)}>
          <span className="history-icon"><ReceiptText/></span>
          {showAllocations ? <PaymentRow payment={row} zone={data.restaurant.time_zone} money={money}/> :
            <BillRow order={row} zone={data.restaurant.time_zone} money={money}/>}
          <ChevronRight className="history-chevron"/>
        </button>)}
        {!error && !rows && loading && <p role="status" className="empty-pos">Loading history…</p>}
        {!error && rows?.results.length === 0 && <p className="empty-pos">No matching records.</p>}
      </div>
      {showAllocations && rows?.results.length > 0 && <small className="history-hint">
        {!data.permissions.view_totals && "Showing your payments only. "}Split payments can appear on several rows.
      </small>}
      {!error && (rows?.previous || rows?.next) && <footer className="history-pages">
        <button disabled={loading || !rows.previous} onClick={() => change({ ...request, page:page-1 })}><ChevronLeft/>Previous</button>
        Page {current.request.page}
        <button disabled={loading || !rows.next} onClick={() => change({ ...request, page:page+1 })}>Next<ChevronRight/></button>
      </footer>}
    </section>
    {bill && <Modal title="Bill details" close={() => view(null)} busy={actions.busy}>
      <Details order={bill} data={data} actions={{ ...actions, print: id => { view(null); actions.print(id); } }}/>
    </Modal>}
  </>;
}
