import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, PackagePlus, Pencil } from "lucide-react";
import { useMoney } from "../../shared/Currency.jsx";
import { Modal } from "../../shared/StaffGate.jsx";
import { client } from "./register.js";
import { SearchField } from "./OrderQueue.jsx";

function ProductForm({ item, shop, onSave, close, actions }) {
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const lock = useRef(false);
  async function submit(event) {
    event.preventDefault();
    if (lock.current || actions.busy) return;
    const fields = new FormData(event.currentTarget);
    const payload = {};
    for (const key of ["name","category","price","description","image_url"]) {
      const value = String(fields.get(key)).trim();
      if (item?.[key] !== value) payload[key] = value;
    }
    if (fields.has("available") !== item?.available) payload.available = fields.has("available");
    const diet = fields.get("diet");
    if (diet && diet !== item?.food_type) payload.is_veg = diet === "veg";
    if (!Object.keys(payload).length) return close();
    lock.current = true;
    wait(true);
    fail("");
    try {
      const result = await client.request(item ? "products/" + item.id + "/" : "products/", {
        method: item ? "PATCH" : "POST", payload, signal: AbortSignal.timeout(15000),
      });
      onSave(result);
    } catch (err) {
      fail(err.status === 403 ? "You no longer have permission to change the menu." :
        [400,409].includes(err.status) ? err.message : "Could not confirm the change. Check the menu before trying again.");
    } finally { lock.current = false; wait(false); }
  }
  return <Modal title={item ? "Edit product" : "Add product"} close={close} busy={busy}>
    <form className="product-form" onSubmit={submit}>
      <label>Product name<input name="name" required maxLength={120} defaultValue={item?.name}/></label>
      <label>Category<input name="category" required maxLength={80} defaultValue={item?.category}/></label>
      <div className="product-fields">
        <label>Price ({shop.currency})<input type="number" name="price" inputMode="decimal" required min="0.01" max="9999999.99" step="0.01" defaultValue={item?.price}/></label>
        <label>Food type<select name="diet" defaultValue={["veg","nonveg"].includes(item?.food_type) ? item.food_type : ""}>
          <option value="">{item ? "Keep current" : "Unspecified"}</option>
          <option value="veg">Vegetarian</option><option value="nonveg">Non-vegetarian</option>
        </select></label>
      </div>
      <label>Description (optional)<textarea name="description" maxLength={1000} rows={2} defaultValue={item?.description}/></label>
      <label>Image URL (optional)<input name="image_url" type="url" maxLength={500} pattern="https?://.+" defaultValue={item?.image_url}/></label>
      <label className="check"><input name="available" type="checkbox" defaultChecked={item?.available ?? true}/>Available for orders</label>
      <small>Changes apply to the menu at {shop.name}. Stock, visibility and opening hours still apply.</small>
      {error && <p role="alert" className="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy || actions.busy}>{busy ? "Saving…" : item ? "Save changes" : "Add to menu"}</button>
    </form>
  </Modal>;
}

export default function Products({ shop, actions, recentCatalog }) {
  const money = useMoney();
  const [form, edit] = useState(null);
  const [page, jump] = useState(1);
  const [search, find] = useState("");
  const [items, set] = useState(() => recentCatalog.firstPage);
  const [loading, wait] = useState(true);
  const [revision, refresh] = useState(0);
  const [error, fail] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const term = search.trim();
    const firstPage = page === 1 && !term;
    set(firstPage ? recentCatalog.firstPage : null);
    fail("");
    wait(true);
    const query = new URLSearchParams({page:String(page)});
    if (term) query.set("search",term);
    const read = () => {
      client.request("products/?" + query, {signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])})
        .then(rows => {
          if (controller.signal.aborted) return;
          if (firstPage) recentCatalog.firstPage = rows;
          set(rows);
        })
        .catch(e => { if (!controller.signal.aborted) fail(e.message); })
        .finally(() => { if (!controller.signal.aborted) wait(false); });
    };
    const timer = term ? setTimeout(read, 250) : null;
    if (timer === null) read();
    return () => { clearTimeout(timer); controller.abort(); };
  },[page,search,revision,recentCatalog]);
  function saved(item) {
    edit(null);
    recentCatalog.firstPage = null;
    actions.announce({ message: item.name + " saved to the menu." });
    find(""); jump(1); refresh(n => n+1);
  }
  return <section className="box ledger">
    <div className="pair catalog-head">
      <h2>Menu products</h2>
      <SearchField value={search} onChange={value => { find(value); jump(1); }} placeholder="Search products"/>
      <button className="primary" onClick={() => edit({})} disabled={actions.busy}><PackagePlus size={17}/>Add product</button>
    </div>
    {error ? <div className="alert" role="alert">{error}<button onClick={() => refresh(n => n+1)}>Retry</button></div> :
      !items ? <p role="status" className="empty-pos">Loading products…</p> :
        !items.results.length ? <p className="empty-pos">{search ? "No matching products." : "No menu products yet."}</p> :
          items.results.map(item => <button className="ledger-row" key={item.id} disabled={actions.busy || loading} onClick={() => edit(item)}>
            <div><b>{item.name}</b><small>{item.category}</small></div>
            <strong>{money(item.price)}</strong><Pencil size={16}/></button>)}
    {items && (items.next || items.previous) && <div className="pair">
      <button disabled={loading || !items.previous} onClick={()=>jump(page-1)}><ChevronLeft size={16}/>Previous</button>
      Page {page}<button disabled={loading || !items.next} onClick={()=>jump(page+1)}>Next<ChevronRight size={16}/></button>
    </div>}
    {form && <ProductForm item={form.id ? form : null} close={() => edit(null)} shop={shop} onSave={saved} actions={actions}/>}
  </section>;
}
