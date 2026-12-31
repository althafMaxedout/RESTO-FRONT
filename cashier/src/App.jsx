import { useEffect, useState } from "react";
import { StaffGate, Topbar } from "../../shared/StaffGate.jsx";
import { createClient } from "../../shared/staff-client.js";

import CollectionForm from "./CollectionForm.jsx";

const client = createClient("restaurant-cashier-token");
const paths = { login: "auth/login/", profile: "me/", logout: "auth/logout/" };
import { CurrencyProvider, useMoney } from "../../shared/Currency.jsx";
const stateText = { submitted: "Awaiting acceptance", accepted: "Accepted", preparing: "Preparing", ready: "Ready", served: "Served", cancelled: "Cancelled", open: "Open", paid: "Paid" };
const nextState = {
  submitted: ["accepted", "Accept round"],
  accepted: ["preparing", "Start preparing"],
  preparing: ["ready", "Mark ready"],
  ready: ["served", "Mark served"],
};
const label = order => "Table " + String(order.table).padStart(2, "0") + " · Seat " + String(order.seat_number).padStart(2, "0");

function RoundCard({ batch, index, canEdit, update, busy }) {
  const money = useMoney();
  const next = nextState[batch.status];
  return (
    <section className="round">
      <div className="bill-heading">
        <h3>Round {index + 1}</h3>
        <span className={"status-pill " + (batch.status === "submitted" ? "waiting" : "")}>{stateText[batch.status] || batch.status}</span>
      </div>
      <ul>{batch.items.map(line => (
        <li key={line.id}><span>{line.quantity} × {line.name} {line.variant_name}
          {line.addons.map(a => " + " + a.quantity + " × " + a.name)}</span><strong>{money(Number(line.unit_price) * line.quantity)}</strong></li>
      ))}</ul>
      {batch.note && <p className="bill-note">{batch.note}</p>}
      {canEdit && next && <div className="actions">
        <button className="primary" onClick={() => update(batch.id, next[0])} disabled={busy}>{next[1]}</button>
        <button disabled={busy} onClick={() => {
          const reason = window.prompt("Reason for cancelling this round");
          if (reason?.trim()) update(batch.id, "cancelled", reason.trim());
        }}>Cancel round</button>
      </div>}
    </section>
  );
}

function Bill({ order, busy, update, settle, settings, others }) {
  const money = useMoney();
  if (!order) return <section className="panel panel-body"><h2>No bill selected</h2><p className="muted">Select an order to see its rounds and payment status.</p></section>;
  const open = order.status === "open";
  const payable = open && order.rounds.length > 0 &&
    order.rounds.every(round => ["served", "cancelled"].includes(round.status));
  return (
    <section className="panel panel-body" aria-label="Selected order">
      <div className="bill-heading">
        <div><p className="queue-meta">Order #{order.id}</p><h2>{label(order)}</h2></div>
        <span className={"status-pill " + (order.status === "paid" ? "good" : "")}>{stateText[order.status]}</span>
      </div>
      {order.rounds.map((batch, index) => (
        <RoundCard key={batch.id} batch={batch} index={index} canEdit={open} busy={busy}
          update={(id, status, reason) => update(order.id, id, status, reason)} />
      ))}
      <div className="bill-heading bill-total">
        <span>{order.status === "paid" ? "Amount paid" : "Bill total"}</span>
        <strong>{money(order.paid_amount ?? order.total)}</strong>
      </div>
      {order.payments?.map(p => <p key={p.id}>{p.method.toUpperCase()} · {money(p.amount)} · {new Date(p.at).toLocaleString(undefined, { timeZone: settings.time_zone })}</p>)}
      {payable ? <CollectionForm key={order.id + "-" + order.outstanding} order={order} busy={busy}
        settings={settings} others={others.filter(o => o.id !== order.id)} record={settle} /> : open && <p className="muted">Serve or cancel all rounds before recording payment.</p>}
    </section>
  );
}

function Shift({ user, signOut }) {
  const money = useMoney();
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [syncError, setSyncError] = useState("");
  const [actionError, setActionError] = useState("");
  const [others, setOthers] = useState([]);
  const [revision, refresh] = useState(0);
  const [settings, setSettings] = useState(user.restaurant || {});

  useEffect(() => {
    if (busy) return;
    const controller = new AbortController();
    let timer;
    async function read() {
      try {
        const data = await client.request("orders/?status=" + status + "&page=" + page, { signal: controller.signal });
        const payable = [];
        const hasPayable = status === "open" && data.results.some(o => o.rounds.every(r => ["served", "cancelled"].includes(r.status)));
        const profile = hasPayable && await client.request("me/", { signal: controller.signal });
        if (profile && !controller.signal.aborted) setSettings(profile.restaurant);
        if (profile?.restaurant?.split_payments) {
          if (!data.next && !data.previous) {
            payable.push(...data.results.filter(o => o.rounds.every(r => ["served", "cancelled"].includes(r.status))));
          }
          let next = data.next || data.previous ? 1 : 0;
          while (next) {
            const batch = await client.request("orders/?payable=1&page=" + next, { signal: controller.signal });
            payable.push(...batch.results);
            next = batch.next ? next + 1 : 0;
          }
        }
        if (!controller.signal.aborted) { setOthers(payable); setResult(data); setSyncError(""); }
      } catch (error) {
        if (!controller.signal.aborted) {
          if (page > 1 && error.message === "Invalid page.") setPage(1);
          else setSyncError(error.message);
        }
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(read, 5000);
      }
    }
    void read();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [status, page, revision, busy]);

  function changeFeed(next) {
    setResult(null);
    setStatus(next);
    setPage(1);
    setSelected(null);
    setActionError("");
  }

  async function change(path, method, payload, success) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const order = await client.request(path, { method, payload });
      if (Array.isArray(order)) setResult(null);
      else setResult(current => current ? {
        ...current, results: current.results.flatMap(previous => previous.id !== order.id
          ? [previous] : order.status === status ? [order] : []),
      } : current);
      setMessage(success);
      refresh(value => value + 1);
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  const rows = result?.results ?? [];
  const order = rows.find(row => row.id === selected) ?? rows[0];

  return <>
    <Topbar initials={user.restaurant.name.slice(0, 2).toUpperCase()} title={user.restaurant.name} account={user.username} signOut={signOut} />
    <main className="staff-content">
      <div className="page-title">
        <div><h1>Cashier orders</h1><p>Review table orders, track their rounds, and record payment.</p></div>
        <button type="button" onClick={() => refresh(value => value + 1)} disabled={busy}>Refresh</button>
      </div>
      {message && <p className="notice" role="status">{message}</p>}
      {(actionError || syncError) && <p className="error-message" role="alert">{actionError || syncError}</p>}
      <div className="queue-layout">
        <section className="panel" aria-label="Order queue">
          <div className="panel-head queue-tabs">
            <button aria-pressed={status === "open"} onClick={() => changeFeed("open")} disabled={busy || status === "open"}>Open bills</button>
            <button aria-pressed={status === "paid"} onClick={() => changeFeed("paid")} disabled={busy || status === "paid"}>Paid bills</button>
          </div>
          {!result ? <p className="panel-body" role="status">Loading orders…</p>
            : rows.length === 0 ? <p className="panel-body">No {status} bills.</p>
            : <div className="queue-list">{rows.map(row => (
              <button className="queue-item" key={row.id} aria-pressed={order?.id === row.id}
                onClick={() => { setSelected(row.id); setActionError(""); }} disabled={busy}>
                <span>{label(row)}{row.payment_status === "partial" && " · Part paid"}<small>Order #{row.id}</small></span><strong>{money(row.status === "open" ? row.outstanding : row.total)}</strong>
              </button>
            ))}</div>}
          {result && (result.previous || result.next) && <div className="page-nav">
            <span>Page {page}</span>
            <button disabled={!result.previous || busy} onClick={() => setPage(value => value - 1)}>Previous</button>
            <button disabled={!result.next || busy} onClick={() => setPage(value => value + 1)}>Next</button>
          </div>}
        </section>
        <Bill order={order} busy={busy} settings={settings} others={others}
          update={(id, batch, state, reason) => change("orders/" + id + "/rounds/" + batch + "/", "PATCH", { status: state, reason }, "Round updated.")}
          settle={payload => change("collections/", "POST", payload, "Payment recorded.")} />
      </div>
    </main>
  </>;
}

export default function App() {
  return (
    <StaffGate client={client} className="cashier" role="cashier" paths={paths} initials="CA" title="Cashier"
      hint="Use the cashier account set up by your restaurant admin." allowEmail>
      {(user, signOut) => <CurrencyProvider currency={user.restaurant.currency}>
        <Shift user={user} signOut={signOut} />
      </CurrencyProvider>}
    </StaffGate>
  );
}
