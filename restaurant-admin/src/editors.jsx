import { Field } from "./ui.jsx";

export function cashierEditor(cashier) {
  return {
    title: cashier ? "Edit cashier" : "Add cashier",
    submit: cashier ? "Save cashier" : "Add cashier",
    fields: <>
      <Field label="Username" name="username" autoComplete="off" required maxLength={150} defaultValue={cashier?.username} />
      <Field label="Sign-in email (optional)" name="email" type="email" autoComplete="off" maxLength={254} defaultValue={cashier?.email} />
      <Field label={cashier ? "New password (optional)" : "Password"} name="password" type="password" autoComplete="new-password" required={!cashier} minLength={8} maxLength={256} />
      <Field label="First name" name="first_name" maxLength={150} defaultValue={cashier?.first_name} />
      <Field label="Last name" name="last_name" maxLength={150} defaultValue={cashier?.last_name} />
      <Field label="Allow this cashier to sign in" name="is_active" type="checkbox" defaultChecked={cashier?.is_active ?? true} />
    </>,
    path: cashier ? `cashiers/${cashier.id}/` : "cashiers/",
    method: cashier ? "PATCH" : "POST",
    payload: form => {
      const data = {
        username: form.get("username"),
        email: form.get("email"),
        first_name: form.get("first_name"),
        last_name: form.get("last_name"),
        is_active: form.has("is_active"),
      };
      const password = form.get("password");
      if (password) data.password = password;
      return data;
    },
    success: cashier ? "Cashier account saved." : "Cashier account created.",
  };
}

export function tableEditor(table) {
  return {
    title: table ? `Edit Table ${table.number}` : "Add table",
    submit: table ? "Save table" : "Add table",
    fields: <>
      {!table && <>
        <Field label="Table number" name="number" type="number" min="1" max="999" step="1" required />
        <Field label="Number of seats" name="capacity" type="number" min="1" max="100" step="1" required />
      </>}
      {["name", "floor", "section", "waiter"].map(k => <Field key={k} label={k[0].toUpperCase() + k.slice(1)} name={k} defaultValue={table?.[k]} />)}
      <label>Table state<select name="state" defaultValue={table?.state}>
        {["available", "reserved", "cleaning", "out_of_service"].map(s => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
      </select></label>
      <Field type="checkbox" label="Enable shared table QR with seat selection" name="table_qr" defaultChecked={table?.table_qr} />
      <Field label="Accept orders at this table" name="active" type="checkbox" defaultChecked={table?.active ?? true} />
    </>,
    path: table ? `tables/${table.id}/` : "tables/",
    method: table ? "PATCH" : "POST",
    payload: form => {
      const active = form.has("active");
      return {
        ...Object.fromEntries(form), active, table_qr: form.has("table_qr"),
      };
    },
    success: table ? "Table updated." : "Table and seats created.",
  };
}
