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

function HistorySearch({ request, zone, load, number, setNumber }) {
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
    load(defaultRequest());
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
      <small>{summary || "Paid bills · All methods · All dates"}</small>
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

function defaultRequest() {
  return { query:"status=paid", page:1 };
}

function historyPath({ page, query }) {
  const params = new URLSearchParams("page=" + page + "&" + query);
  if (params.get("status") === "partial") {
    params.set("status","open");
    params.set("payment","partial");
  }
  return "orders/?" + params;
}

function Ledger({ data, actions, recentHistory }) {
  const money = useBillMoney(data.restaurant.currency);
  const [request, load] = useState(defaultRequest);
  const [result, setResult] = useState(() => {
    const rows = recentHistory.get(historyPath(request));
    return rows ? { request, rows } : null;
  });
  const [number, setNumber] = useState("");
  const [bill, view] = useState(null);
  const listRef = useRef(null);
  const [error, fail] = useState("");
  const [loading, wait] = useState(true);
  const { page } = request;
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    wait(true);
    const path = historyPath(request);
    client.request(path, { signal })
      .then(rows => {
        if (!signal.aborted) {
          if (path === historyPath(defaultRequest())) recentHistory.set(path, rows);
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
    if (listRef.current) listRef.current.scrollTop = 0;
    fail("");
    wait(true);
    const rows = recentHistory.get(historyPath(next));
    if (rows) setResult({ request:next, rows });
    load(next);
  }
  const current = error ? null : result;
  const rows = current?.rows;
  const pending = loading && result?.request !== request;
  return <>
    <section className="box history-panel">
      <header className="history-title">
        <h2>Bill history</h2>
        <span role="status">{rows?.count ?? (loading ? "…" : "—")}</span>
      </header>
      <HistorySearch request={request} zone={data.restaurant.time_zone} load={change}
        number={number} setNumber={setNumber}/>
      {error && <p className="alert" role="alert">{error}</p>}
      <div ref={listRef} className="history-list" role="region" aria-label="Bill results" tabIndex={0}
        aria-busy={loading} inert={pending && !!rows}>
        {!error && rows?.results.map(row => <button key={row.id} className="history-row"
          aria-haspopup="dialog" onClick={() => open(row.id)}>
          <span className="history-icon"><ReceiptText/></span>
          <BillRow order={row} zone={data.restaurant.time_zone} money={money}/>
          <ChevronRight className="history-chevron"/>
        </button>)}
        {!error && !rows && loading && <p role="status" className="empty-pos">Loading history…</p>}
        {!error && rows?.results.length === 0 && <p className="empty-pos">No matching records.</p>}
        {!error && (rows?.previous || rows?.next) && <footer className="history-pages">
          <button disabled={loading || !rows.previous} onClick={() => change({ ...request, page:page-1 })}><ChevronLeft/>Previous</button>
          Page {current.request.page}
          <button disabled={loading || !rows.next} onClick={() => change({ ...request, page:page+1 })}>Next<ChevronRight/></button>
        </footer>}
      </div>
    </section>
    {bill && <Modal title="Bill details" close={() => view(null)} busy={actions.busy}>
      <Details order={bill} data={data} actions={{ ...actions, print: id => { view(null); actions.print(id); } }}/>
    </Modal>}
  </>;
}
