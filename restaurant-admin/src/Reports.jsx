import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { useMoney } from "../../shared/Currency.jsx";
import { Button, calendarDate, Metric, Panel } from "./ui.jsx";
import { Filters } from "./Catalog.jsx";

const periods = { today: "Today", yesterday: "Yesterday", 7: "Last 7 days", 30: "Last 30 days",
  week: "This week", last_week: "Last week", month: "This month", last_month: "Last month", custom: "Custom dates" };

export function Range({ query, filter, report, advanced = false }) {
  const [period, choose] = useState(query.get("period") || "today");
  return <Filters query={query} filter={filter} search="">
    <select name="period" aria-label="Date range" value={period} onChange={e => choose(e.target.value)}>
      {Object.entries(periods).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
    </select>
    {period === "custom" && <>
      <input name="start" aria-label="Start date" type="date" required defaultValue={report.start} />
      <input name="end" aria-label="End date" type="date" required defaultValue={report.end} />
    </>}
    {advanced && <>
      <select name="method" aria-label="Payment method" defaultValue={query.get("method") || ""}>
        <option value="">All methods</option>{report.payment_methods.map(k => <option key={k} value={k}>{k.toUpperCase()}</option>)}
      </select>
      {["cashier", "product", "category"].map(k => <input name={k} aria-label={k} key={k} placeholder={"Filter by " + k} defaultValue={query.get(k) || ""} />)}
    </>}
  </Filters>;
}

export function Ranking({ title, rows, counts = false, limit = 6 }) {
  const money = useMoney();
  const max = rows.reduce((peak, row) => Math.max(peak, Number(row.amount)), 1);
  return <Panel className="panel-pad ranking">
    <h2>{title}</h2>
    {!rows.length && <p className="hint">No records for this period.</p>}
    {rows.slice(0, limit).map(row => <div key={row.label}>
      <div className="spread"><span>{row.label}</span><strong>{counts ? row.amount : money(row.amount)}</strong></div>
      <div className="track"><div style={{ width: Number(row.amount) / max * 100 + "%" }} /></div>
    </div>)}
  </Panel>;
}

export function Breakdowns({ data, expanded = false }) {
  const limit = expanded ? Infinity : 5;
  return <div className="report-grid">
    <Ranking title="Product sales" rows={data.products} limit={limit} />
    <Ranking title="Category sales" rows={data.categories} limit={limit} />
    {expanded && <Ranking title="Payments by method" rows={data.methods} />}
    <Ranking title="Peak hours · orders" counts rows={Object.entries(data.hours)
      .map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount)} limit={limit} />
    {expanded && <>
      <Ranking title="Payments by cashier" rows={data.cashiers} limit={limit} />
      <Ranking title="Lowest sales · sold items" rows={[...data.products].reverse()} />
    </>}
  </div>;
}

function exportCSV(data) {
  const rows = [["Period", data.start, data.end, data.timezone, data.currency],
    ["Live outstanding", data.outstanding], ["Gross completed", data.gross], ["Payments received", data.collected], ["Completed", data.completed],
    ["Average completed", data.average], ["Cancelled bills", data.cancelled],
    ["Date", "Collected", "Orders opened"], ...data.days.map(d => [d.date, d.total, d.orders])];
  for (const k of ["methods", "cashiers", "products", "categories"]) {
    rows.push([k, "Amount"], ...data[k].map(row => [row.label, row.amount]));
  }
  rows.push(["Hour", "Orders opened"], ...Object.entries(data.hours));
  const quote = v => {
    const text = String(v ?? "").replaceAll('"', '""');
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : "") + text + '"';
  };
  const file = new Blob(["\uFEFF", rows.map(row => row.map(quote).join(",")).join("\r\n")], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "sales-" + data.start + "-" + data.end + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

export function Sales({ data, query, filter }) {
  const money = useMoney();
  const [chart, choose] = useState("total");
  return <>
    <Range query={query} filter={filter} report={data} advanced />
    <div className="spread report-title">
      <strong>{calendarDate(data.start)} – {calendarDate(data.end)} · {data.timezone}</strong>
      <div className="inline">
        <Button onClick={() => exportCSV(data)}><Download size={16} /> CSV</Button>
        <Button onClick={() => window.print()}><Printer size={16} /> Print / PDF</Button>
      </div>
    </div>
    <p className="hint">Payment method and cashier filter collections. Product and category filter completed item sales. Bill totals cover the whole period.</p>
    <div className="metrics">
      <Metric label="Gross sales" value={money(data.gross)} detail={data.completed + " completed bills"} />
      <Metric label="Payments received" value={money(data.collected)} detail="Includes partial payments" />
      <Metric label="Average completed bill" value={data.average ? money(data.average) : "—"} detail={data.cancelled + " cancelled bills"} />
    </div>
    <div className="hint">Live outstanding · {money(data.outstanding)} across all open bills.
      {" "}<a href="#orders?payable=1">{data.awaiting} ready for payment</a>
    </div>
    <div className="filters"><select aria-label="Daily trend" value={chart} onChange={e => choose(e.target.value)}>
      <option value="total">Collections over time</option><option value="orders">Orders over time</option>
    </select></div>
    <Ranking title={chart === "total" ? "Daily collections" : "Orders opened"} counts={chart === "orders"}
      limit={Infinity} rows={data.days.map(d => ({ label: calendarDate(d.date), amount: d[chart] }))} />
    <Breakdowns data={data} expanded />
  </>;
}
