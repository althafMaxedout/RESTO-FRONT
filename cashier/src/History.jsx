import { useState, useEffect, useRef } from "react";
import HistoryFilters from "./HistoryFilters.jsx";
import {
  Banknote, ChevronLeft, ChevronRight, CircleCheck, CircleX, Clock3, CreditCard,
  QrCode, ReceiptText, Search, SlidersHorizontal, Wallet,
} from "lucide-react";
import { Modal } from "../../shared/StaffGate.jsx";
import { client, amountLabel, dateTime } from "./register.js";
import { Details } from "./Workspace.jsx";
import { tableSeat, useBillMoney } from "./BillUI.jsx";
import { minor } from "./money.js";
import { firstHistoryPage, historyPath } from "./history-cache.js";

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

function HistorySearch({ request, zone, load, number, setNumber, empty }) {
  const { query } = request;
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
    filters.get("status") === "partial" && "Part paid",
    methods.find(([,value]) => value === filters.get("method"))?.[2],
    filters.has("start") && "From " + filters.get("start"),
    filters.has("end") && "To " + filters.get("end"),
  ].filter(Boolean).join(" · ");
  function apply(params) {
    if (number) params.set("bill",number);
    else params.delete("bill");
    load({ query:params.toString(), page:1 });
    toggle(false);
  }
  function reset() {
    setNumber("");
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
      <small role={empty ? "status" : undefined}>
        {empty ? "No matching bills" : summary || "Paid bills · All methods · All dates"}
      </small>
      {summary && <button type="button" onClick={reset}>Clear search</button>}
    </div>
    {expanded && <HistoryFilters query={query} methods={methods} zone={zone}
      apply={apply} reset={reset} close={() => toggle(false)}/>}
  </>;
}

function BillRow({ order, zone, money }) {
  const partial = order.status === "open" && order.payment_status === "partial";
  const Mark = partial ? Clock3 : order.status === "cancelled" ? CircleX : CircleCheck;
  const payments = order.payments ?? [];
  const paymentMethods = methods
    .filter(([,key]) => payments.some(payment => payment.method === key) || order.payment_method === key)
    .map(([, , label]) => label);
  const lastPayment = payments.reduce((latest, payment) => payment.at > latest ? payment.at : latest, "");
  const date = order.closed_at || lastPayment || order.opened_at;
  return <>
    <span className="history-location">{tableSeat(order)}<small>Bill #{order.id}</small></span>
    <span className="history-when">
      <time dateTime={date}><Clock3/>{dateTime(date,zone)}</time>
      {paymentMethods.length > 0 && <small>{paymentMethods.join(" + ")}</small>}
    </span>
    <span className="history-status"><Mark/>{partial ? "Part paid" : amountLabel(order)}</span>
    <strong>{money(partial ? order.collected : order.paid_amount ?? order.total)}</strong>
  </>;
}

function EmptyBillRows() {
  return [0, 1].map(index => <div key={index} className="history-row history-placeholder" aria-hidden="true">
    <span className="history-icon"/>
    <span className="history-location"><span className="loading-line"/><small className="loading-line short"/></span>
    <span className="history-when"><span className="loading-line"/><small className="loading-line short"/></span>
    <span className="history-status"/>
    <strong><span className="loading-line amount"/></strong>
    <span className="history-chevron"/>
  </div>);
}

function Ledger({ data, actions, recentHistory }) {
  const money = useBillMoney(data.restaurant.currency);
  const [request, load] = useState(firstHistoryPage);
  const [result, setResult] = useState(null);
  const [number, setNumber] = useState("");
  const [bill, view] = useState(null);
  const listRef = useRef(null);
  const [detailError, fail] = useState("");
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

  async function open(id) {
    fail("");
    try { view(await client.request("orders/" + id + "/")); }
    catch (e) { fail(e.message); }
  }
  function change(next) {
    if (listRef.current) listRef.current.scrollTop = 0;
    fail("");
    load(next);
  }
  const current = result?.request === request && result.version === version ? result : null;
  const error = current?.error;
  const denied = error?.status === 401 || error?.status === 403;
  const rows = denied ? null : current?.rows ?? recentHistory.get(path);
  const loading = !current;
  const empty = rows?.results.length === 0;
  return <>
    <section className="box history-panel">
      <header className="history-title">
        <h2>Bill history</h2>
        <span role="status" aria-label={loading && !rows ? "Loading bill history" : undefined}>
          {rows?.count}
        </span>
      </header>
      <HistorySearch request={request} zone={data.restaurant.time_zone} load={change}
        number={number} setNumber={setNumber} empty={empty}/>
      {(error || detailError) && <p className="alert" role="alert">{error?.message || detailError}</p>}
      <div ref={listRef} className="history-list" role="region" aria-label="Bill results" tabIndex={0}
        aria-busy={loading}>
        {rows?.results.map(row => <button key={row.id} className="history-row"
          aria-haspopup="dialog" onClick={() => open(row.id)}>
          <span className="history-icon"><ReceiptText/></span>
          <BillRow order={row} zone={data.restaurant.time_zone} money={money}/>
          <ChevronRight className="history-chevron"/>
        </button>)}
        {(!rows || empty) && <EmptyBillRows/>}
        {(rows?.previous || rows?.next) && <footer className="history-pages">
          <button disabled={!rows.previous} onClick={() => change({ ...request, page:page-1 })}><ChevronLeft/>Previous</button>
          Page {page}
          <button disabled={!rows.next} onClick={() => change({ ...request, page:page+1 })}>Next<ChevronRight/></button>
        </footer>}
      </div>
    </section>
    {bill && <Modal title="Bill details" close={() => view(null)} busy={actions.busy}>
      <Details order={bill} data={data} actions={{ ...actions, print: id => { view(null); actions.print(id); } }}/>
    </Modal>}
  </>;
}
