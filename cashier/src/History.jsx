import { useState, useEffect } from "react";
import { Search, ChevronLeft, ChevronRight, Banknote, CreditCard, QrCode } from "lucide-react";
import { Modal } from "../../shared/StaffGate.jsx";
import { useMoney } from "../../shared/Currency.jsx";
import { client, dateTime, seatLabel } from "./register.js";
import { Details, PaymentTrail, Status } from "./Workspace.jsx";

import { minor, decimal } from "./money.js";

/** @type {Array<[import("lucide-react").LucideIcon, string, string]>} */
const methods = [[Banknote,"cash","Cash"],[QrCode,"upi","UPI"],[CreditCard,"card","Card"]];

export function History({ data, actions }) {
  const money = useMoney();
  const [payments, showPayments] = useState(false);
  const { totals } = data;
  return <>
    {totals && <section className="box day-summary" aria-label="My collections today">
      <div><small>My collections today</small><strong>{money(decimal(Object.values(totals).reduce((s,n) => s + minor(n), 0)))}</strong></div>
      {methods.map(([Icon,key,label]) => <div key={key}>
        <small><Icon size={15}/> {label}</small><strong>{money(totals[key])}</strong>
      </div>)}
    </section>}
    <div className="segments history-mode" role="group" aria-label="History view">
      <button aria-pressed={!payments} onClick={() => showPayments(false)}>Bills</button>
      <button aria-pressed={payments} onClick={() => showPayments(true)}>Payment details</button>
    </div>
    <Ledger key={payments ? "payments" : "bills"} data={data} actions={actions} payments={payments}/>
  </>;
}

function Ledger({ data, actions, payments }) {
  const money = useMoney();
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
  return <>
    <form className="history-filter box" onSubmit={e => {
      e.preventDefault();
      const params = new URLSearchParams();
      for (const [key,value] of new FormData(e.currentTarget)) if (value) params.set(key, String(value));
      search(params.toString()); jump(1); reload(n => n+1); set(null);
    }}>
      {["bill","table","seat"].map(name => <label key={name}>{name}<input name={name} min="1" type="number" placeholder="Any"/></label>)}
      {!payments && <label>Status<select name="status"><option value="paid">Paid</option><option value="cancelled">Cancelled</option></select></label>}
      <label>Method<select name="method"><option value="">Any</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option></select></label>
      <label>From<input type="date" name="start"/></label><label>To<input type="date" name="end"/></label>
      <button className="primary"><Search size={16}/>Search</button>
    </form>
    {error && <p className="alert" role="alert">{error}</p>}
    <section className="box ledger">
      <div className="pair"><h2>{payments ? "Payment allocations" : "Closed bills"}</h2><small>{loading ? "Updating…" : rows?.count + " records"}</small></div>
      {payments && <p>{!data.permissions.view_totals && "Showing your payments only. "}Each row shows one payment method applied to a bill. Split payments can appear on multiple rows.</p>}
      {!error && rows?.results.map(row => <button className="ledger-row" key={row.id} onClick={() => open(payments ? row.order : row.id)}>
        {payments ? <><b>Bill #{row.order}</b><PaymentTrail payments={[row]} zone={data.restaurant.time_zone}/></> :
          <><div><b>Bill #{row.id} · {seatLabel(row)}</b><small>{dateTime(row.closed_at,data.restaurant.time_zone)}</small></div>
          <Status order={row}/><b>{money(row.paid_amount ?? row.total)}</b></>}
        <ChevronRight size={17}/>
      </button>)}
      {!error && rows?.results.length === 0 && <p className="empty-pos">No matching records.</p>}
      {rows && <div className="pair"><button disabled={loading || !rows.previous} onClick={() => jump(page-1)}><ChevronLeft size={16}/>Previous</button> Page {page}
        <button disabled={loading || !rows.next} onClick={() => jump(page+1)}>Next<ChevronRight size={16}/></button></div>}
    </section>
    {bill && <Modal title="Bill details" close={() => view(null)} busy={actions.busy}>
      <Details order={bill} data={data} actions={{ ...actions, print: id => { view(null); actions.print(id); } }}/>
    </Modal>}
  </>;
}
