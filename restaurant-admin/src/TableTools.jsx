import { useState } from "react";
import { api } from "./api.js";
import { useMoney } from "../../shared/Currency.jsx";
import { Button, Pill } from "./ui.jsx";
import { areaEditor, tableEditor } from "./editors.jsx";
import { deleteDialog } from "./dialogs.jsx";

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
      const url = URL.createObjectURL(await api("tables/" + table.id + "/qr/", { image: true }));
      urls.push(url);
      const item = document.createElement("figure");
      item.textContent = "Table " + table.number + (table.name ? " · " + table.name : "");
      const img = new Image();
      img.src = url;
      await img.decode();
      item.appendChild(img);
      section.appendChild(item);
    }
    document.body.appendChild(section);
    window.print();
  } finally {
    section.remove();
    urls.forEach(url => URL.revokeObjectURL(url));
  }
}

function Locations({ areas, tables, edit }) {
  const counts = new Map();
  for (const table of tables) {
    for (const id of [table.floor_id, table.area_id]) {
      if (id) counts.set(id, (counts.get(id) || 0) + 1);
    }
  }
  return <details className="panel locations">
    <summary>Floors &amp; areas <span className="hint">Manage locations</span></summary>
    <div className="location-groups">{["floor", "area"].map(kind => {
      const choices = areas.filter(a => a.kind === kind);
      return <section key={kind}>
        <div className="spread">
          <h2>{kind === "floor" ? "Floors" : "Areas"}</h2>
          <Button onClick={() => edit(areaEditor(kind))}>+ Add {kind}</Button>
        </div>
        {!choices.length && <p className="hint">No {kind}s yet.</p>}
        {choices.map(a => {
          const count = counts.get(a.id) || 0;
          return <div className="spread location-row" key={a.id}>
            <div><strong>{a.name}</strong><small className="subtext">{count} {count === 1 ? "table" : "tables"}</small></div>
            <div className="inline">
              <Button className="secondary small" onClick={() => edit(areaEditor(kind, a))}>Rename</Button>
              <Button className="danger small" onClick={() => edit(deleteDialog("areas/" + a.id + "/", kind + " “" + a.name + "”",
                "Tables assigned to this " + kind + " will become unassigned. Their QR codes and orders will stay the same."))}>Delete</Button>
            </div>
          </div>;
        })}
      </section>;
    })}</div>
  </details>;
}

export function Tables({ data: { tables, areas }, edit, showQr, restaurant }) {
  const money = useMoney();
  const [list, toggle] = useState(false);
  const [search, set] = useState({});
  const [busy, working] = useState(false);
  const [error, fail] = useState("");
  const statuses = [...new Set(tables.map(tableState))];
  const validIds = new Set(["null", ...areas.map(a => String(a.id))]);
  const floor = validIds.has(search.floor_id) ? search.floor_id : "";
  const area = validIds.has(search.area_id) ? search.area_id : "";
  const status = statuses.includes(search.status) ? search.status : "";
  const filtered = tables.filter(t =>
    [t.name, "Table " + t.number, t.waiter].join(" ").toLowerCase().includes(search.name || "") &&
    (!floor || floor === String(t.floor_id)) && (!area || area === String(t.area_id)) && (!status || status === tableState(t)));
  return <>
    <Locations areas={areas} tables={tables} edit={edit} />
    <div className="filters">
      <input type="search" placeholder="Table or waiter" aria-label="Table or waiter" onChange={e => set({ ...search, name: e.target.value.toLowerCase() })} />
      {["floor", "area"].map(kind => <select key={kind} aria-label={kind} value={kind === "floor" ? floor : area}
        onChange={e => set({ ...search, [kind + "_id"]: e.target.value })}>
        <option value="">Any {kind}</option>
        <option value="null">No {kind}</option>
        {areas.filter(a => a.kind === kind).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>)}
      <select aria-label="Status" value={status} onChange={e => set({ ...search, status: e.target.value })}>
        <option value="">Any status</option>
        {statuses.map(v => <option key={v}>{v}</option>)}
      </select>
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
          {active.length > 0 && <div className="seat-grid">{active.map(seat =>
            <a key={seat.id} href={"#orders?search=" + seat.open_order_id}>
              <strong>Seat {seat.number}</strong><br />Bill #{seat.open_order_id} · {money(seat.outstanding)}
            </a>)}</div>}
          {table.active && table.state === "available" && tables.length > 1 &&
            <label>Serve together
              <select value={table.joined_to || ""} onChange={e => {
                const id = Number(e.target.value) || null;
                edit({ title: id ? "Join tables?" : "Separate tables?", submit: "Confirm", method: "PATCH",
                  path: "tables/" + table.id + "/", payload: () => ({ joined_to: id }),
                  fields: <p className="wide">Each table keeps its QR code and each guest keeps their bill. The cashier can collect all served bills in this group together.</p>,
                  success: "Table grouping updated." });
              }}>
                <option value="">Independent table</option>
                {tables.filter(t => t.id !== table.id && t.active && t.state === "available" && !t.joined_to).map(t =>
                  <option key={t.id} value={t.id}>Join table {t.number}</option>)}
              </select>
            </label>}
          <div className="inline table-actions">
            <Button className="primary" onClick={() => showQr(table)}>View QR</Button>
            <Button onClick={() => edit(tableEditor(table, areas))}>Edit table</Button>
            <Button className="danger" onClick={() => edit(deleteDialog("tables/" + table.id + "/", "Table " + table.number,
              "This QR code will stop working. Closed bills will stay in your reports."))}>Delete</Button>
          </div>
        </article>;
      })}
    </div>
  </>;
}
