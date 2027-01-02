import { useEffect, useState } from "react";
import { allPages } from "./Catalog.jsx";
import { Field } from "./ui.jsx";

const cashierPermissions = [
  ["can_view_tables", "Show Tables & seats", true],
  ["can_add_products", "Add and edit menu products", false],
  ["can_add_items", "Add existing menu items to open customer bills", false],
  ["can_collect", "Record payments", true],
  ["can_refund", "Record full bill refunds", false],
  ["can_cancel", "Cancel rounds", true],
  ["can_transfer", "Transfer an open bill to another seat (requires Tables & seats)", false],
  ["can_reprint", "Reprint receipts", true],
  ["can_view_totals", "View personal daily totals and restaurant payment log", true],
];

export function cashierEditor(account) {
  return staffEditor(account, "cashier", cashierPermissions);
}

export function waiterEditor(account) {
  return staffEditor(account, "waiter", []);
}

function staffEditor(account, role, permissions) {
  const label = role === "cashier" ? "Cashier" : "Waiter";
  return {
    title: (account ? "Edit " : "Add ") + role,
    submit: (account ? "Save " : "Add ") + role,
    fields: <>
      <Field label="Username" name="username" autoComplete="off" required maxLength={150} defaultValue={account?.username} />
      <Field label="Sign-in email (optional)" name="email" type="email" autoComplete="off" maxLength={254} defaultValue={account?.email} />
      <Field label={account ? "New password (optional)" : "Password"} name="password" type="password" autoComplete="new-password" required={!account} minLength={8} maxLength={256} />
      <Field label="First name" name="first_name" maxLength={150} defaultValue={account?.first_name} />
      <Field label="Last name" name="last_name" maxLength={150} defaultValue={account?.last_name} />
      {permissions.length > 0 && <fieldset className="wide"><legend>Point of sale permissions</legend>
        {permissions.map(([key, label, enabled]) => <Field key={key} label={label} name={key}
          type="checkbox" defaultChecked={account?.[key] ?? enabled} />)}
        <small>Live orders always show the table and seat for each bill. Turning off Tables &amp; seats hides occupancy and prevents transfers.</small>
      </fieldset>}
      <Field label={"Allow this " + role + " to sign in"} name="is_active" type="checkbox" defaultChecked={account?.is_active ?? true} />
    </>,
    path: role + "s/" + (account ? account.id + "/" : ""),
    method: account ? "PATCH" : "POST",
    payload: form => {
      const data = {
        username: form.get("username"),
        email: form.get("email"),
        first_name: form.get("first_name"),
        last_name: form.get("last_name"),
        is_active: form.has("is_active"),
        ...Object.fromEntries(permissions.map(([key]) => [key, form.has(key)])),
      };
      const password = form.get("password");
      if (password) data.password = password;
      return data;
    },
    success: label + (account ? " account saved." : " account created."),
  };
}

export function areaEditor(kind, area) {
  const label = kind === "floor" ? "floor" : "area";
  return {
    title: (area ? "Rename " : "Add ") + label,
    fields: <Field label={label === "floor" ? "Floor name" : "Area name"} name="name" maxLength={80}
      required defaultValue={area?.name} />,
    submit: area ? "Save name" : "Add " + label,
    path: area ? "areas/" + area.id + "/" : "areas/",
    method: area ? "PATCH" : "POST",
    payload: form => ({ kind, name: form.get("name").trim() }),
    success: area ? "Name updated." : "Saved. You can now assign tables here.",
  };
}

function AreaFields({ table, areas }) {
  // Quick add is also available outside the tables page.
  const [choices, setChoices] = useState(areas);
  const [error, setError] = useState("");
  useEffect(() => {
    if (areas) return;
    const controller = new AbortController();
    allPages("areas/", controller.signal).then(setChoices, e => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, [areas]);
  if (error) return <p className="wide notice error" role="alert">{error}</p>;
  if (!choices) return <p className="wide" role="status">Loading floors and areas…</p>;
  return <>
    {["floor", "area"].map(kind => <label key={kind}>{kind === "floor" ? "Floor" : "Area"}
      <select name={kind + "_id"} defaultValue={table?.[kind + "_id"] ?? ""}>
        <option value="">Unassigned</option>
        {choices.filter(a => a.kind === kind).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </label>)}
    {!choices.length && <p className="wide hint">Create floors or areas in Tables &amp; QR codes. You can also assign this table later.</p>}
  </>;
}

export function tableEditor(table, areas) {
  return {
    title: table ? `Edit Table ${table.number}` : "Add table",
    submit: table ? "Save table" : "Add table",
    fields: <>
      {!table && <>
        <Field label="Table number" name="number" type="number" min="1" max="999" step="1" required />
        <Field label="Number of seats" name="capacity" type="number" min="1" max="100" step="1" required />
      </>}
      <Field label="Table name" name="name" maxLength={80} defaultValue={table?.name} />
      <Field label="Waiter" name="waiter" maxLength={120} defaultValue={table?.waiter} />
      <AreaFields table={table} areas={areas} />
      <label>Table state<select name="state" defaultValue={table?.state}>
        {["available", "reserved", "cleaning", "out_of_service"].map(s => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
      </select></label>
      <Field label="Accept orders at this table" name="active" type="checkbox" defaultChecked={table?.active ?? true} />
    </>,
    path: table ? `tables/${table.id}/` : "tables/",
    method: table ? "PATCH" : "POST",
    payload: form => {
      if (!form.has("floor_id") || !form.has("area_id")) throw new Error("Wait for floors and areas to load, then try again.");
      return {
        ...Object.fromEntries(form), active: form.has("active"),
        floor_id: Number(form.get("floor_id")) || null, area_id: Number(form.get("area_id")) || null,
      };
    },
    success: table ? "Table updated." : "Table created. Select View QR to download its code.",
  };
}
