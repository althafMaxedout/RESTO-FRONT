import { useEffect, useState } from "react";
import { useMoney } from "../../shared/Currency.jsx";
import { api } from "./api.js";
import { deleteDialog } from "./dialogs.jsx";
import { Button, Field, Grid, Pagination, Panel, Pill } from "./ui.jsx";

export async function allPages(path, signal) {
  const rows = [];
  for (let page = 1; ; page++) {
    const result = await api(path + (path.includes("?") ? "&" : "?") + "page=" + page, { signal });
    rows.push(...result.results);
    if (!result.next) return rows;
  }
}

export function useAction(refresh) {
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, done] = useState("");
  async function run(path, payload, method = "PATCH") {
    if (busy) return;
    setBusy(true);
    fail("");
    done("");
    try {
      await api(path, { method, payload });
      done("Changes saved.");
      refresh();
    } catch (e) { fail(e.message); }
    finally { setBusy(false); }
  }
  const notice = error ? <p role="alert" className="notice error">{error}</p> :
    message && <p role="status" className="notice success">{message}</p>;
  return { run, busy, notice };
}

export function Filters({ query, filter, children, search = "Search by name" }) {
  return <form className="filters" onSubmit={e => {
    e.preventDefault();
    filter(new URLSearchParams([...new FormData(e.currentTarget)].filter(([, v]) => v)).toString());
  }}>
    {search && <input type="search" aria-label="Search" name="search" placeholder={search} defaultValue={query.get("search") || ""} />}
    {children}
    <Button type="submit" className="primary">Apply</Button>
    {!!query.size && <Button onClick={() => filter("")}>Clear</Button>}
  </form>;
}

const foods = { veg: "Vegetarian", nonveg: "Non-vegetarian", egg: "Egg", unspecified: "Unspecified" };
const labels = { products: "product", categories: "category", "addon-groups": "add-on group" };
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function ImageField({ row, product }) {
  const [preview, setPreview] = useState(row.image ? "/api/images/" + row.image + "/" : row.image_url);
  const [remove, setRemove] = useState(false);
  useEffect(() => () => { if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);
  return <div className="wide">
    {preview && <img className="photo" alt="Image preview" src={preview} referrerPolicy="no-referrer" />}
    <Field label="Upload JPEG, PNG or WebP · 4 MB max" type="file" name="file" accept="image/jpeg,image/png,image/webp"
      onChange={e => { const file = e.target.files[0]; if (file) { setPreview(URL.createObjectURL(file)); setRemove(false); } }} />
    {product && <Field label="Image URL" name="image_url" type="url" defaultValue={row.image_url}
      onChange={e => { setPreview(e.target.value); setRemove(true); e.target.form.elements.file.value = ""; }} />}
    {remove && <input type="hidden" name="remove" value="1" />}
    {preview && <Button onClick={e => {
      const fields = e.currentTarget.form.elements;
      fields.file.value = "";
      if (fields.image_url) fields.image_url.value = "";
      setRemove(true);
      setPreview("");
    }}>Remove image</Button>}
  </div>;
}

function Rows({ initial, variants = false }) {
  const [rows, update] = useState(initial);
  const [removed, mark] = useState(new Set());
  function toggle(index) {
    const next = new Set(removed);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    mark(next);
  }
  return <div className="wide option-list">
    {variants && rows.length > 0 && <p className="hint">
      Each variant has its own stock. Enter the count left, use 0 for out of stock, or leave it blank for unlimited.
    </p>}
    {rows.map((row, i) => {
      const key = "choice-" + i + "-";
      const deleting = removed.has(i);
      return <div key={key} className="wide">
        {deleting && <input type="hidden" name={key + "remove"} value={row.id || ""} />}
        <fieldset className="fields" hidden={deleting} disabled={deleting}>
        <legend>{variants ? "Variant" : "Option"} {i + 1}</legend>
        <Field label="Name" name={key + "name"} defaultValue={row.name} required />
        <Field label="Price" type="number" min={variants ? ".01" : "0"} step=".01" name={key + "price"} defaultValue={row.price} required />
        {variants && <>
          <Field label="Cost" type="number" min="0" step=".01" name={key + "cost"} defaultValue={row.cost} />
          <Field label="Stock · blank for unlimited" type="number" min="0" name={key + "quantity"} defaultValue={row.quantity} />
          <label><input type="radio" name="default" defaultChecked={row.is_default} value={i} /> Default</label>
        </>}
        <Field label="Display order" name={key + "display_order"} type="number" min="0" defaultValue={row.display_order ?? i} />
        <Field type="checkbox" label="Available" name={key + "available"} defaultChecked={row.available ?? true} />
        </fieldset>
        {variants && <div className="inline variant-actions">
          {deleting && <span role="status">{row.name || "Variant " + (i + 1)} will be removed when you save.</span>}
          <Button className={deleting ? "secondary small" : "danger small"} onClick={() => toggle(i)}>
            {deleting ? "Undo" : row.id ? "Delete variant" : "Remove variant"}
          </Button>
        </div>}
      </div>;
    })}
    <Button onClick={() => update([...rows, {}])}>Add {variants ? "variant" : "option"}</Button>
    {variants && removed.size > 0 && removed.size === rows.length &&
      <p className="hint">Without variants, the menu will use the product’s base price and stock.</p>}
    {!variants && rows.length > initial.length && <Button onClick={() => update(rows.slice(0, -1))}>Remove last</Button>}
  </div>;
}

function CategoryPicker({ row }) {
  const [categories, setCategories] = useState([]);
  const [groups, setGroups] = useState([]);
  const [name, setName] = useState(row.category || "");
  const [error, fail] = useState("");
  const [loaded, finish] = useState(false);
  const match = categories.find(c => c.name.toLowerCase() === name.trim().toLowerCase());
  useEffect(() => {
    const request = new AbortController();
    Promise.all([allPages("categories/", request.signal), allPages("addon-groups/", request.signal)])
      .then(([cats, groups]) => {
        setCategories(cats.filter(c => !c.archived || c.id === row.category_id));
        setGroups(groups);
        finish(true);
      }).catch(e => { if (!request.signal.aborted) fail(e.message); });
    return () => request.abort();
  }, []);
  return <>
    <label>Category<input list="categories" required value={name} onChange={e => setName(e.target.value)} />
      <datalist id="categories">{categories.map(c => <option key={c.id} value={c.name} />)}</datalist>
    </label>
    {match && <input type="hidden" name="category_id" value={match.id} />}
    {loaded && !match && name.trim() && <Button onClick={async () => {
      try {
        const category = await api("categories/", { method: "POST", payload: { name } });
        setCategories([...categories, category]); setName(category.name); fail("");
      } catch (e) { fail(e.message); }
    }}>Create “{name}”</Button>}
    {error && <p className="error wide" role="alert">{error}</p>}
    <details className="wide" open={["variant_stock", "variants_disabled", "required_addons"].includes(row.stock_issue)}>
      <summary>Variants & add-ons</summary>
      <Rows initial={row.variants || []} variants />
      {groups.map(g => <Field key={g.id} type="checkbox" name="group" value={g.id} label={g.name}
        defaultChecked={row.groups?.some(v => v.id === g.id)} />)}
      {loaded && <input type="hidden" name="loaded" value="yes" />}
      {loaded && !groups.length && <p>Create reusable groups under Variants & add-ons.</p>}
    </details>
  </>;
}

function Form({ path, row }) {
  const product = path === "products";
  const input = (key, label, type = "text", props = {}) =>
    <Field name={key} label={label} type={type} defaultValue={row[key] ?? ""} {...props} />;
  const toggle = (key, label, initial = false) =>
    <Field name={key} type="checkbox" label={label} defaultChecked={row[key] ?? initial} />;
  return <div className="fields wide catalog-form">
    {input("name", "Name", "text", { required: true })}
    {input("display_order", "Display order", "number", { min: 0 })}
    {path === "addon-groups" ? <>
      {toggle("available", "Available", true)}
      {toggle("required", "Required")}
      {toggle("multiple", "Allow multiple options", true)}
      {toggle("allow_quantity", "Allow option quantities")}
      {input("minimum", "Minimum choices", "number", { min: 0 })}
      {input("maximum", "Maximum choices", "number", { min: 1 })}
      <Rows initial={row.options || [{}]} />
    </> : <>
      {product && <>
        {input("price", "Selling price", "number", { required: true, min: ".01", step: ".01" })}
        <CategoryPicker row={row} />
        <details className="wide"><summary>Pricing & product code</summary>
          {input("cost", "Cost price", "number", { min: 0, step: ".01" })}{input("code", "Product code")}
        </details>
      </>}
      <details className="wide"><summary>Image & description</summary>
        {input("description", "Description")}<ImageField row={row} product={product} />
      </details>
      <details className="wide" open={row.stock_issue === "product_stock" || row.stock_issue === "manual"}>
        <summary>Availability & schedule</summary>
        {product ? toggle("available", "Available to order", true) : toggle("active", "Active", true)}
        {toggle("visible", "Show on customer menu", true)}
        {product && <>{toggle("track_quantity", "Track total product stock")}{input("quantity", "Available quantity", "number", { min: 0 })}</>}
        <p>Available days · leave empty for every day</p>
        <div className="filters">{weekdays.map((day, i) => <label key={day}><input type="checkbox" name="day" value={i} defaultChecked={row.days?.includes(i)} /> {day}</label>)}</div>
        {input("start_time", "From", "time")}{input("end_time", "Until", "time")}
      </details>
      {product && <details className="wide"><summary>Food & preparation</summary>
        <label>Food type<select name="food_type" defaultValue={row.food_type || "unspecified"}>
          {Object.entries(foods).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select></label>
        {input("prep_minutes", "Preparation minutes", "number", { min: 1, max: 1440 })}
        {input("spice", "Spice level")}{input("serving", "Serving size")}
        {input("allergens", "Allergens")}{toggle("recommended", "Recommended")}
      </details>}
    </>}
  </div>;
}

async function payload(form, path, row) {
  const product = path === "products";
  const group = path === "addon-groups";
  const result = { name: form.get("name"), display_order: Number(form.get("display_order")) };
  const checks = group ? ["required", "multiple", "allow_quantity", "available"] :
    product ? ["track_quantity", "recommended", "available", "visible"] : ["active", "visible"];
  for (const key of checks) result[key] = form.has(key);
  if (group) {
    result.minimum = Number(form.get("minimum") || 0);
    result.maximum = Number(form.get("maximum") || 1);
  } else {
    result.days = form.getAll("day").map(Number);
    for (const key of ["start_time", "end_time"]) result[key] = form.get(key) || null;
    result.description = form.get("description");
    if (form.has("remove")) result.image = null;
    if (product) {
      if (!form.has("category_id") || !form.has("loaded")) throw new Error("Choose or create a category first.");
      for (const key of ["category_id", "code", "price", "spice", "serving", "allergens", "food_type", "image_url"])
        result[key] = form.get(key);
      for (const key of ["quantity", "cost", "prep_minutes"]) result[key] = form.get(key) || null;
      result.group_ids = form.getAll("group").map(Number);
      if (row.id) result.version = row.updated_at;
    }
    if (form.get("file")?.size) {
      const data = new FormData();
      data.append("file", form.get("file"));
      result.image = (await api("images/", { method: "POST", payload: data })).id;
    }
  }
  if (product || group) {
    const key = product ? "variants" : "options";
    const rows = [];
    const removed = [];
    for (let i = 0; ; i++) {
      const prefix = "choice-" + i + "-";
      if (product && form.has(prefix + "remove")) {
        if (row.variants?.[i]?.id) removed.push(row.variants[i].id);
        continue;
      }
      if (!form.has(prefix + "name")) break;
      const value = k => form.get(prefix + k);
      const option = { id: row[key]?.[i]?.id, name: value("name"), price: value("price"),
        display_order: Number(value("display_order")), available: form.has(prefix + "available") };
      if (product) Object.assign(option, { cost: value("cost") || null, quantity: value("quantity") || null,
        is_default: form.get("default") === String(i) });
      rows.push(option);
    }
    if (removed.length) result.delete_variant_ids = removed;
    result[key] = rows;
  }
  return result;
}

export function catalogEditor(path, row = {}) {
  const title = (row.id ? "Edit " : "Add ") + labels[path];
  return { title, fields: <Form path={path} row={row} />, path: path + "/" + (row.id ? row.id + "/" : ""),
    method: row.id ? "PATCH" : "POST", payload: form => payload(form, path, row), submit: "Save " + labels[path], success: "Saved." };
}

function stockWarning(row) {
  if (row.archived || !row.available || row.orderable !== false) return null;
  switch (row.stock_issue) {
    case "product_stock":
      return { label: "Out of stock", detail: "Total product stock is 0", action: "Edit stock" };
    case "variant_stock": {
      const enabled = row.variants.filter(v => v.available);
      return { label: "Out of stock", action: "Edit stock",
        detail: enabled.length === 1 ? "Variant “" + enabled[0].name + "” has 0 left" : "All enabled variants have 0 left" };
    }
    case "variants_disabled":
      return { label: "Unavailable", detail: "No enabled variants", action: "Edit variants" };
    case "required_addons":
      return { label: "Unavailable", detail: "Not enough required add-on choices", action: "Edit add-ons" };
    default:
      return { label: "Unavailable", detail: "Check stock and options", action: "Edit" };
  }
}

export function catalogPage(path, title) {
  const product = path === "products";
  const group = path === "addon-groups";
  return { title, action: { label: "Add " + labels[path], form: () => catalogEditor(path) },
    async load({ signal, page, date }) {
      const [result, categories] = await Promise.all([api(path + "/?page=" + page + "&" + date, { signal }),
        product ? allPages("categories/", signal) : []]);
      return { ...result, categories };
    },
    Component({ data, page, goToPage, edit, refresh, query, filter }) {
      const money = useMoney();
      const { run, busy, notice } = useAction(refresh);
      const rows = data.results.map(row => {
        const warning = product ? stockWarning(row) : null;
        const active = row.orderable ?? row.active ?? row.available;
        const status = row.archived ? "Archived" : row.visible === false ? "Hidden" :
          warning?.label ?? (active ? "Active" : product ? "Sold out" : "Inactive");
        const image = row.image ? "/api/images/" + row.image + "/" : row.image_url;
        const toggle = key => run(path + "/" + row.id + "/", { [key]: !row[key] });
        return { id: row.id, cells: [
          <div className="inline">{image && <img className="thumb" src={image} alt="" referrerPolicy="no-referrer" />}
            <strong>{row.name}<small className="subtext">{product ? row.category + " · " + foods[row.food_type] : "Position " + row.display_order}</small></strong></div>,
          product ? money(row.price) : group ? row.options.map(o => o.name + " " + money(o.price)).join(", ") : row.product_count,
          <div>
            <Pill state={status === "Active" ? "good" : "warn"}>{status}</Pill>
            {warning && <small className="subtext">{warning.detail}</small>}
          </div>,
          <div className="inline">
            <Button disabled={busy} onClick={() => edit(catalogEditor(path, row))}>{warning?.action ?? "Edit"}</Button>
            {product && !row.archived && !warning && <Button disabled={busy} onClick={() => toggle("available")}>{row.available ? "Mark sold out" : "Enable"}</Button>}
            {!group && <Button disabled={busy} onClick={() => {
              if (row.archived || confirm("Archive " + row.name + " and hide it from customers?")) toggle("archived");
            }}>{row.archived ? "Restore" : "Archive"}</Button>}
            {!group && <Button className="danger" disabled={busy}
              onClick={() => edit(deleteDialog(path + "/" + row.id + "/", labels[path] + " “" + row.name + "”",
                product ? "The product and its variants will be removed from the menu. Past sales will stay in your reports."
                  : "Only empty categories can be deleted. Move any products, including archived ones, to another category first."))}>
              Delete
            </Button>}
          </div>,
        ] };
      });
      return <>
        {group ? <p className="hint">Manage portions and their prices in each product’s Variants & add-ons section. Attach these reusable groups there.</p> :
          <Filters query={query} filter={filter}>{product && <>
            <select name="category_id" aria-label="Category" defaultValue={query.get("category_id") || ""}>
              <option value="">All categories</option>{data.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select name="food_type" aria-label="Food type" defaultValue={query.get("food_type") || ""}>
              <option value="">All food types</option>{Object.entries(foods).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
            <select name="state" aria-label="Visibility" defaultValue={query.get("state") || ""}>
              <option value="">Current products</option><option value="available">Available</option>
              <option value="hidden">Hidden</option><option value="sold">Sold out</option><option value="archived">Archived</option>
            </select>
            <select name="sort" aria-label="Sort by" defaultValue={query.get("sort") || "name"}>
              <option value="name">Name A–Z</option><option value="-name">Name Z–A</option>
              <option value="price">Price low first</option><option value="-price">Price high first</option>
            </select>
          </>}</Filters>}
        {notice}
        <Panel>{rows.length ? <Grid rows={rows} headers={["Name", product ? "Price" : group ? "Options" : "Products", "Status", "Actions"]} /> :
          <p className="panel-pad">No matching records.</p>}
          <Pagination data={data} page={page} goToPage={goToPage} />
        </Panel>
      </>;
    },
  };
}
