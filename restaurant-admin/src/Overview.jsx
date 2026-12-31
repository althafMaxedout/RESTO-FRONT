import { useState } from "react";
import {
  Armchair, ArrowUpRight, CreditCard, ChevronDown, ClipboardList, ReceiptText, Utensils, Wallet,
} from "lucide-react";
import { useMoney } from "../../shared/Currency.jsx";
import { calendarDate, Empty, Pagination, Panel } from "./ui.jsx";
import { Range, Breakdowns } from "./Reports.jsx";
import { Dialog } from "./dialogs.jsx";

const stages = [
  { key: "submitted", label: "Pending" },
  { key: "accepted", label: "Accepted" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready" },
  { key: "served", label: "Served" },
];
const statusLabel = Object.fromEntries(stages.map(stage => [stage.key, stage.label]));
statusLabel.cancelled = "Cancelled";

const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

function Stat({ icon: Icon, tone, label, value, detail, href, onClick }) {
  const Component = href ? "a" : "button";
  return <Component className={"panel stat " + tone} href={href} onClick={onClick}>
    <span className="stat-top">
      <span className="stat-icon"><Icon size={19} /></span>
      {label}
      <ArrowUpRight className="stat-link" size={16} />
    </span>
    <strong>{value}</strong>
    <small>{detail}</small>
  </Component>;
}

function SalesChart({ sales }) {
  const money = useMoney();
  const compact = useMoney(true);
  const [period, setPeriod] = useState(7);
  const [focusDate, setFocusDate] = useState(null);
  const days = sales.slice(-period);
  const focus = days.find(day => day.date === focusDate);
  const amounts = days.map(day => Number(day.total));
  const peak = Math.max(...amounts);
  const interval = 10 ** Math.floor(Math.log10(peak || 1));
  const scale = Math.ceil(peak / interval) * interval;
  const total = amounts.reduce((sum, value) => sum + value, 0);

  return <Panel className="chart-panel">
    <div className="section-heading">
      <h2>Recent collections</h2>
      <label className="period">
        <select value={period} aria-label="Sales period" onChange={event => {
          setFocusDate(null);
          setPeriod(Number(event.target.value));
        }}>
          <option value="7">Last 7 days</option>
          <option value="14">Last 14 days</option>
        </select>
        <ChevronDown size={14} />
      </label>
    </div>
    <div className="sales-amount">
      <strong>{money(focus ? focus.total : total)}</strong>
      <small>{focus ? calendarDate(focus.date) : "Total collected"}</small>
    </div>
    {peak === 0 ? <div className="chart-empty">
      <ReceiptText size={28} />No payments in this period
    </div> : (
      <div className="plot" role="group" aria-label="Daily sales">
        <div className="grid-lines" aria-hidden="true">
          {[1, .75, .5, .25, 0].map(ratio => (
            <div key={ratio}><span>{compact(scale * ratio)}</span></div>
          ))}
        </div>
        <div className={"bars days-" + period}>
          {days.map(day => {
            const date = new Date(day.date + "T00:00:00Z");
            const height = Number(day.total) / scale * 100;
            const active = focusDate === day.date;
            return (
              <button key={day.date} aria-label={calendarDate(day.date) + ", " + money(day.total)}
                aria-pressed={active} onClick={() => setFocusDate(active ? null : day.date)}>
                <span className="bar-space">
                  <span className="bar" style={{ height: height + "%" }} />
                </span>
                <span className="day">{period === 7 ? weekday.format(date) : date.getUTCDate()}</span>
              </button>
            );
          })}
        </div>
      </div>
    )}
    <div className="date-range">
      {shortDate.format(new Date(days[0].date))} – {shortDate.format(new Date(days.at(-1).date))}
      <a href="#sales">Sales report <ArrowUpRight size={15} /></a>
    </div>
  </Panel>;
}

function Payments({ methods, total }) {
  const money = useMoney();
  const colors = ["#7454c9", "#31aa85", "#428bd6"];
  const sum = Number(total);
  let cursor = 0;
  const stops = methods.map(({ amount }, index) => {
    const start = cursor;
    cursor += Number(amount) / sum * 100;
    return colors[index % colors.length] + " " + start + "% " + cursor + "%";
  });
  return <Panel className="payment-panel">
    <div className="section-heading"><h2>Payment methods</h2><CreditCard size={21} /></div>
    {sum > 0 ? <div className="distribution">
      <div className="donut" aria-hidden="true" style={{ background: "conic-gradient(" + stops.join(",") + ")" }}>
        <div><strong>{methods.length}</strong><span>{methods.length === 1 ? "Method" : "Methods"}</span></div>
      </div>
      <ul className="legend">
        {methods.map((entry, index) => <li key={entry.label}>
          <i style={{ background: colors[index % colors.length] }} />{entry.label.toUpperCase()}<strong>{money(entry.amount)}</strong>
        </li>)}
      </ul>
    </div> : <div className="chart-empty"><CreditCard size={28} />No payments in this period</div>}
    <div className="payment-footer">Collected in selected period <strong>{money(total)}</strong></div>
  </Panel>;
}

function RoundStatus({ status }) {
  return <span className={"pill " + status}>{statusLabel[status]}</span>;
}

function BillDetails({ bill, close }) {
  const money = useMoney();
  return <Dialog title={"Bill #" + bill.id + " · Table " + bill.table + " · Seat " + bill.seat_number} close={close}>
    <div className="bill-details">
      {bill.rounds.map((round, index) => (
        <section key={round.id} className={round.status === "cancelled" ? "cancelled-round" : ""}>
          <div><h3>Round {index + 1}</h3><RoundStatus status={round.status} /></div>
          <ul>{round.items.map(item => (
            <li key={item.id}>
              <span>{item.quantity} × {item.name} {item.variant_name} {item.addons.map(a => ' + ' + a.quantity + ' × ' + a.name)}</span>
              <span>{money(Number(item.unit_price) * item.quantity)}</span>
            </li>
          ))}</ul>
          {round.note && <p>{round.note}</p>}
        </section>
      ))}
      <div className="bill-total"><strong>Bill total</strong><strong>{money(bill.total)}</strong></div>
    </div>
  </Dialog>;
}

function OpenOrders({ orders, page, goToPage, timeZone }) {
  const money = useMoney();
  const [selected, select] = useState(null);
  const bill = orders.results.find(order => order.id === selected);
  return <Panel className="open-orders">
    <div className="section-heading"><h2>Open orders</h2><span className="count">{orders.count}</span></div>
    {orders.results.length === 0 ? (
      <Empty title="No open orders">New orders will appear here.</Empty>
    ) : (
      <>
        <div className="order-labels" aria-hidden="true">
          <span>Bill</span><span>Table & seat</span><span>Opened</span><span>Round status</span><span>Bill total</span>
        </div>
        {orders.results.map(order => {
          const statuses = new Set(order.rounds.map(round => round.status));
          return <button key={order.id} className="order-row" onClick={() => select(order.id)} aria-haspopup="dialog">
            <strong>#{order.id}</strong>
            <span>Table {order.table} · Seat {order.seat_number}</span>
            <time dateTime={order.opened_at}>{new Date(order.opened_at).toLocaleTimeString(undefined, { timeZone, timeStyle: "short" })}</time>
            <span className="order-states">
              {stages.filter(stage => statuses.has(stage.key)).map(stage => <RoundStatus key={stage.key} status={stage.key} />)}
            </span>
            <strong>{money(order.total)}</strong><ArrowUpRight size={16} />
          </button>;
        })}
        <Pagination data={orders} page={page} goToPage={goToPage} />
      </>
    )}
    {bill && <BillDetails bill={bill} close={() => select(null)} />}
  </Panel>;
}

export default function Overview({ data: { report, orders, analytics: a }, page, goToPage, query, filter }) {
  const money = useMoney();
  return <>
    <Range query={query} filter={filter} report={a} />
    <section className="stats" aria-label="Restaurant totals">
      <Stat tone="coral" icon={Wallet} label="Collected" value={money(a.collected)} href="#sales"
        detail={a.completed + " completed · " + money(a.gross) + " gross"} />
      <Stat tone="violet" icon={ClipboardList} label="Open orders" value={report.open_orders}
        detail={money(report.outstanding) + " outstanding"}
        onClick={() => document.querySelector(".open-orders").scrollIntoView({ block: "start" })} />
      <Stat tone="blue" icon={Armchair} label="Occupied tables" href="#tables"
        value={a.occupied} detail={a.available + " available · " + report.active_seats + " seats"} />
      <Stat tone="mint" icon={Utensils} label="Menu products" href="#products" value={report.products.total}
        detail={a.sold_out.length + " sold out"} />
    </section>
    <Panel className="live-strip">
      <span>Orders opened<strong>{a.opened}</strong></span>
      <span>Cancelled bills<strong>{a.cancelled}</strong></span>
      <span>Average completed bill<strong>{a.average ? money(a.average) : "—"}</strong></span>
      <a href="#orders?payable=1"><span>Awaiting payment now<strong>{a.awaiting}</strong></span></a>
    </Panel>
    <div className="dashboard">
      <SalesChart sales={report.sales} />
      <Payments methods={a.methods} total={a.collected} />
    </div>
    <OpenOrders timeZone={a.timezone} orders={orders} page={page} goToPage={goToPage} />
    <div className="report-grid">
      <Panel className="panel-pad ranking"><h2>Live service</h2>
        <div className="spread">Awaiting approval <a href="#orders?stage=submitted">{report.rounds.submitted || 0} rounds</a></div>
        <div className="spread">Sold out <a href="#products?state=sold">{a.sold_out.length} products</a></div>
        <p className="hint">{a.sold_out.slice(0, 5).join(", ")}</p>
      </Panel>
      <Panel className="panel-pad ranking"><h2>Recent activity</h2>
        {!a.activity.length && <p className="hint">No activity yet.</p>}
        {a.activity.map(e => <div key={e.id} className="spread"><span>#{e.order_id} · {e.action.replaceAll("_", " ")}</span>
          <small>{new Date(e.created_at).toLocaleString(undefined, { timeZone: a.timezone })}</small></div>)}
      </Panel>
    </div>
    <Breakdowns data={a} />
  </>;
}
