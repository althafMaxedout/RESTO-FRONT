import { useEffect, useRef, useState } from "react";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { Modal } from "../../shared/StaffGate.jsx";
import { useMoney } from "../../shared/Currency.jsx";
import { newRequestId } from "../../shared/request-id.js";
import { client, seatLabel } from "./register.js";
import { decimal, minor } from "./money.js";

function Options({product, max, add, cancel}) {
  const format = useMoney();
  const variants = product.variants.filter(v => v.available);
  const [variantId, choose] = useState((variants.find(v => v.is_default) ?? variants[0])?.id);
  const variant = variants.find(v => v.id === variantId);
  const [quantity, count] = useState(1);
  const [extras, set] = useState({});
  const options = product.groups.flatMap(g => g.options.filter(o => extras[o.id]));
  const valid = product.groups.every(g => {
    const n = g.options.filter(o => extras[o.id]).length;
    return n >= Math.max(g.minimum, Number(g.required)) && n <= g.maximum;
  });
  const price = options.reduce((sum,o) => sum + minor(o.price)*extras[o.id],minor(variant?.price ?? product.price));
  function change(group, id, value) {
    const copy = {...extras};
    if (group.maximum === 1) for (const o of group.options) delete copy[o.id];
    copy[id] = value;
    set(copy);
  }
  return <div className="item-options">
    <h3>{product.name}</h3>
    {!!variants.length && <label>Variant<select value={variantId} onChange={e=>choose(Number(e.target.value))}>
      {variants.map(v=><option key={v.id} value={v.id}>{v.name} · {format(v.price)}</option>)}
    </select></label>}
    {product.groups.map(group=><fieldset key={group.id}>
      <legend>{group.name} · Choose {Math.max(group.minimum,Number(group.required))}–{group.maximum}</legend>
      {group.options.filter(o=>o.available).map(o=><div key={o.id} className="pair">
        <label className="check"><input type="checkbox" checked={!!extras[o.id]} onChange={e=>change(group,o.id,e.target.checked ? 1 : 0)}/>
          {o.name} +{format(o.price)}</label>
        {group.allow_quantity && !!extras[o.id] && <input className="extra-qty" type="number" aria-label={o.name+" quantity"} min="1" max="99"
          value={extras[o.id]} onChange={e=>change(group,o.id,Math.max(1,Math.min(99,Math.trunc(Number(e.target.value)))))}/>}
      </div>)}
    </fieldset>)}
    <div className="pair"><span>Quantity</span>
      <div className="row"><button aria-label="Decrease quantity" disabled={quantity<=1} onClick={()=>count(quantity-1)}><Minus size={15}/></button>
        <b>{quantity}</b><button aria-label="Increase quantity" disabled={quantity>=max} onClick={()=>count(quantity+1)}><Plus size={15}/></button>
      </div>
    </div>
    {!valid && <small>Check the number of options selected for each group.</small>}
    <div className="pair"><button onClick={cancel}>Back</button>
      <button className="primary" disabled={!valid || (product.variants.length>0 && !variant)} onClick={()=>add({
        product_id:product.id,variant_id:variant?.id,expected_price:decimal(price),quantity,
        addons:options.map(o=>({id:o.id,quantity:extras[o.id]})),
      }, [product.name,variant?.name,...options.map(o=>extras[o.id]+" × "+o.name)].filter(Boolean).join(" · "))}>
        Add to round · {format(decimal(price*quantity))}
      </button>
    </div>
  </div>;
}

export default function BillItems({ order, data, actions, close }) {
  const format = useMoney();
  const [menu, set] = useState(null);
  const [search, find] = useState("");
  const [pick, choose] = useState(null);
  const [cart, replace] = useState([]);
  const [error, fail] = useState("");
  const [sending, wait] = useState(false);
  const [uncertain, check] = useState(false);
  const [version] = useState(order.rounds.at(-1).id);
  const pending = useRef(null);
  const lock = useRef(false);
  const url = "orders/" + order.id + "/items/";
  const max = data.restaurant.max_quantity;
  const changed = version !== order.rounds.at(-1).id;
  useEffect(() => {
    const abort = new AbortController();
    client.request(url, { signal:AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]) })
      .then(items => { if (!abort.signal.aborted) set(items); })
      .catch(e => { if (!abort.signal.aborted) fail(e.message); });
    return () => abort.abort();
  },[url]);
  function add(line, label) {
    const key = JSON.stringify([line.product_id,line.variant_id,line.addons]);
    const total = cart.filter(r => r.line.product_id === line.product_id).reduce((n,r)=>n+r.line.quantity,line.quantity);
    if(total>max) return fail("Maximum " + max + " of this product per round.");
    const same = cart.find(r => r.key === key);
    replace(same ? cart.map(r=>r===same?{...r,line:{...line,quantity:r.line.quantity+line.quantity}}:r) : [...cart,{key,label,line}]);
    choose(null); fail(""); find("");
  }
  async function submit() {
    if(lock.current || actions.busy || !cart.length) return;
    lock.current=true; wait(true); fail("");
    try {
      pending.current ??= {request_id:newRequestId(),last_round:version,items:cart.map(row=>row.line)};
      await client.request(url,{method:"POST",payload:pending.current,signal:AbortSignal.timeout(15000)});
      actions.itemsAdded(order.id);
      close();
    } catch(e) {
      if ([400,403,404,409].includes(e.status)) {
        pending.current=null;
        check(false);
        fail(e.message);
      } else {
        check(true);
        fail("Could not confirm this round. Retry with the same request or close and check the bill before adding more.");
      }
    } finally { wait(false);lock.current=false; }
  }
  const matches = menu?.filter(p=>(p.name+" "+p.category).toLowerCase().includes(search.trim().toLowerCase()));
  return <Modal title={"Add items · Bill #"+order.id} close={close} busy={sending}>
    <strong>{seatLabel(order)}</strong>
    {error && <p className="alert" role="alert">{error}</p>}
    {changed && !uncertain && <p className="alert">This bill changed. Close and review it before adding more.</p>}
    {pick ? <Options product={pick} max={max} add={add} cancel={()=>{choose(null);fail("");}}/> :
      <>
        {!uncertain && !changed && <>
          <div className="pos-search"><Search size={16}/><input type="search" aria-label="Find menu items" placeholder="Find menu items" disabled={sending} value={search} onChange={e=>find(e.target.value)}/></div>
          <div className="bill-menu">
            {!menu && !error && <p>Loading menu…</p>}
            {matches?.length===0 && <p>No matching items available.</p>}
            {matches?.map(item => {
              const variants = item.variants.filter(v=>v.available);
              const from = variants.length ? decimal(Math.min(...variants.map(v => minor(v.price)))) : item.price;
              return <button key={item.id} disabled={sending} onClick={()=>{choose(item);fail("");}}>
                <span>{item.name}<small>{item.category}</small></span>
                <span>{variants.length?"From ":""}{format(from)}</span><Plus size={16}/>
              </button>;
            })}
          </div>
        </>}
        {!!cart.length && <>
          <h3>New round</h3>
          {cart.map(({key,line,label})=><div key={key} className="pair cart-line">
            <span>{line.quantity} × {label}</span>
            <button disabled={sending || uncertain} aria-label={"Remove "+label} onClick={()=>replace(cart.filter(r=>r.key!==key))}><Trash2 size={15}/></button>
          </div>)}
          <button className="primary" disabled={sending || actions.busy || (changed && !uncertain)} onClick={submit}>
            {sending?"Saving…":uncertain?"Retry same round":"Confirm round · "+format(decimal(cart.reduce((n,r)=>n+minor(r.line.expected_price)*r.line.quantity,0)))}
          </button>
        </>}
      </>}
  </Modal>;
}
