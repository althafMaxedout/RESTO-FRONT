import { useState } from "react";
import { api } from "./api.js";
import { useMoney } from "../../shared/Currency.jsx";
import { Button, Pill } from "./ui.jsx";
import { tableEditor } from "./editors.jsx";

function tableState(table) {
  const bills = table.seats.filter(s => s.open_order_id);
  if (!table.active) return "Out of service";
  if (!bills.length) return table.state.replaceAll("_", " ");
  return bills.some(s => s.unserved) ? "occupied" : "awaiting payment";
}

export async function printCodes(tables) {
  const urls = [];
  const section = document.createElement("section");
  section.className = "print-codes";
  try {
    for (const table of tables) {
      const targets = table.table_qr ? [null] : table.seats;
      for (const seat of targets) {
        const path = (seat ? "seats/" + seat.id : "tables/" + table.id) + "/qr/";
        const url = URL.createObjectURL(await api(path, { image: true }));
        urls.push(url);
        const item = document.createElement("figure");
        item.textContent = "Table " + table.number + (seat ? " · Seat " + seat.number : "");
        const img = new Image();
        img.src = url;
        await img.decode();
        item.appendChild(img);
        section.appendChild(item);
      }
    }
    document.body.appendChild(section);
    window.print();
  } finally {
    section.remove();
    urls.forEach(url => URL.revokeObjectURL(url));
  }
}

export function Tables({ data, edit, showQr, restaurant }) {
  const money = useMoney();
  const [list, toggle] = useState(false);
  const [search, set] = useState({});
  const [busy, working] = useState(false);
  const [error, fail] = useState("");
  const filtered = data.filter(t => [t.name, t.number, t.waiter].join(" ").toLowerCase().includes(search.name || "") &&
    ["floor", "section", "status"].every(key => !search[key] || search[key] === (key === "status" ? tableState(t) : t[key])));
  return <>
    <div className="filters">
      <input type="search" placeholder="Table or waiter" aria-label="Table or waiter" onChange={e => set({ ...search, name: e.target.value.toLowerCase() })} />
      {["floor", "section", "status"].map(key => <select key={key} aria-label={key} onChange={e => set({ ...search, [key]: e.target.value })}>
        <option value="">Any {key}</option>
        {[...new Set(data.map(t => key === "status" ? tableState(t) : t[key]).filter(Boolean))].map(v => <option key={v}>{v}</option>)}
      </select>)}
      <Button onClick={() => toggle(!list)}>{list ? "Grid view" : "List view"}</Button>
      <Button disabled={busy || !filtered.length} onClick={async () => {
        working(true); fail("");
        try { await printCodes(filtered); } catch (e) { fail(e.message); } finally { working(false); }
      }}>{busy ? "Preparing codes…" : "Print QR codes / Save PDF"}</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!filtered.length && <p>No tables match.</p>}
    <div className={list ? "table-list" : "table-grid"}>
      {filtered.map(table => {
        const active = table.seats.filter(s => s.open_order_id);
        const since = active.map(s => s.occupied_since).sort()[0];
        const last = active.map(s => s.last_order).sort().at(-1);
        const stamp = at => new Date(at).toLocaleTimeString(undefined, { timeZone: restaurant.time_zone, timeStyle: "short" });
        return <article className="panel panel-pad" key={table.id}>
          <div className="spread"><h2>Table {table.number} {table.name}</h2><Pill state={active.length ? "warn" : ""}>{tableState(table)}</Pill></div>
          <p className="hint">{[table.floor, table.section, table.waiter, table.capacity + " seats"].filter(Boolean).join(" · ")}</p>
          {active.length > 0 && <p>Due {money(active.reduce((n, s) => n + Number(s.outstanding), 0))} · Since {stamp(since)} · Last order {stamp(last)}</p>}
          <div className="seat-grid">{table.seats.map(seat => <div key={seat.id}>
            <Button className={seat.open_order_id ? "primary" : "secondary"} onClick={() => showQr(table, seat)}>Seat {seat.number}</Button>
            {seat.open_order_id && <a href={"#orders?search=" + seat.open_order_id}>Bill #{seat.open_order_id} · {money(seat.outstanding)}</a>}
          </div>)}</div>
          {table.active && table.state === "available" && data.length > 1 &&
            <label>Serve together
              <select value={table.joined_to || ""} onChange={e => {
                const id = Number(e.target.value) || null;
                edit({ title: id ? "Join tables?" : "Separate tables?", submit: "Confirm", method: "PATCH",
                  path: "tables/" + table.id + "/", payload: () => ({ joined_to: id }),
                  fields: <p className="wide">Seat codes and individual bills stay separate. The cashier can collect all served bills in this group together.</p>,
                  success: "Table grouping updated." });
              }}>
                <option value="">Independent table</option>
                {data.filter(t => t.id !== table.id && t.active && t.state === "available" && !t.joined_to).map(t =>
                  <option key={t.id} value={t.id}>Join table {t.number}</option>)}
              </select>
            </label>}
          <div className="inline"><Button onClick={() => edit(tableEditor(table))}>Edit table</Button>
            {table.table_qr && <Button onClick={() => showQr(table, { tableCode: true, id: table.id })}>Table QR</Button>}
          </div>
        </article>;
      })}
    </div>
  </>;
}
