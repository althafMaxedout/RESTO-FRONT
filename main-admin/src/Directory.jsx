import { useEffect, useRef, useState } from "react";
import { ArrowRight, Download, ListFilter, Pencil, Plus, RotateCcw, Search, UserRoundCog } from "lucide-react";
import { api, problem, useResource } from "./api.js";
import { Access, Avatar, Button, Empty, ErrorBox, Header, Loading, Ordering, Pagination, ownerName, dateLabel } from "./ui.jsx";
import { directoryCSV, directoryPath } from "./data.js";
import "./directory.css";

export function Records({rows,open,compact=false,admins=false}) {
  return <div className={"records"+(compact?" compact-list":"")+(admins?" admins":"")}>
    <table>
      <thead><tr>
        <th>{admins?"Administrator":"Restaurant"}</th>
        <th>{admins?"Restaurant":"Administrator"}</th>
        <th>Access</th><th>Ordering</th><th>Registered</th><th>Actions</th>
      </tr></thead>
      <tbody>{rows.map(r=>{
        const owner = r.owner;
        const name = ownerName(owner);
        const title = admins ? name || owner?.email || owner?.username : r.name;
        return <tr key={r.id}>
          <td>
            <button className="entry inline" title={title} onClick={()=>open(admins?"owner":"details",r)}>
              <Avatar square={!admins} name={title}/>
              <span className="ellipsis">{title}
                {admins && name && <small className="ellipsis">{owner.email || owner.username}</small>}
                {!admins && !compact && <small className="ellipsis" title={r.address}>{r.address}</small>}
              </span>
            </button>
            {!admins && !compact && r.contact_phone && <small className="phone ellipsis" title={r.contact_phone}>{r.contact_phone}</small>}
          </td>
          <td data-label={admins?"Restaurant":"Administrator"}>
            {admins ? <button className="link ellipsis" title={r.name} onClick={()=>open("details",r)}>{r.name}</button>
              : <>
                <span className="ellipsis" title={name || owner?.email}>{name || owner?.email || owner?.username || "Unassigned"}</span>
                {name && <small className="ellipsis" title={owner.email}>{owner.email || owner.username}</small>}
              </>}
          </td>
          <td data-label="Admin access"><Access owner={owner}/></td>
          <td data-label="Ordering"><Ordering enabled={r.accepting_orders}/></td>
          <td data-label="Registered" title={r.registered_at||""}>{dateLabel(r.registered_at)}</td>
          <td>
            <div className="inline actions">
              {!compact && !admins && <button className="icon" title="Edit restaurant" aria-label={"Edit "+r.name} onClick={()=>open("edit",r)}><Pencil size={16}/></button>}
              {!compact && owner && <button className="icon" title="Manage owner access" aria-label={"Manage owner access for "+r.name} onClick={()=>open("owner",r)}><UserRoundCog size={18}/></button>}
              <button className="icon" title="View details" aria-label={"View details for "+r.name} onClick={()=>open("details",r)}><ArrowRight size={17}/></button>
            </div>
          </td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

const size=10;
export default function Directory({admins,open,version,initial}) {
  const defaults = {search:"",access:admins?"assigned":"",ordering:"",sort:"name"};
  const [filters,set] = useState({...defaults,...initial});
  const [input,type] = useState(filters.search);
  const [page,change] = useState(1);
  const [busy,wait] = useState(false);
  const [exportError,fail] = useState("");
  const exportRef = useRef(null);
  const {data,error,retry} = useResource(directoryPath(filters,page,size),version);
  const filtered = Object.keys(defaults).some(key=>defaults[key]!==filters[key]);
  useEffect(()=>{
    if(input.trim()===filters.search) return;
    const id=setTimeout(()=>{
      change(1);
      set(old=>({...old,search:input.trim()}));
    },250);
    return ()=>clearTimeout(id);
  },[input,filters.search]);
  useEffect(()=>()=>exportRef.current?.abort(),[]);
  // An edit can remove the final match from a filtered page.
  useEffect(()=>{if (page>1 && error?.startsWith("This record")) change(1);},[error,page]);
  function update(key,value){ change(1);set(old=>({...old,[key]:value})); }
  function reset(){ change(1);type("");set(defaults);fail(""); }
  async function download(){
    if (exportRef.current) return;
    const controller = new AbortController();
    exportRef.current=controller;
    wait(true);
    fail("");
    try {
      const rows=[];
      const count=data.count;
      for (let p=1;p<=Math.ceil(count/100);p++) {
        const batch=await api(directoryPath(filters,p,100),{signal:controller.signal});
        rows.push(...batch.results);
      }
      if (controller.signal.aborted) return;
      if(new Set(rows.map(r=>r.id)).size!==count || rows.length!==count) return fail("The directory changed during export. Refresh and try again.");
      const link=document.createElement("a");
      link.href=URL.createObjectURL(new Blob(["\ufeff",directoryCSV(rows)],{type:"text/csv;charset=utf-8"}));
      link.download=(admins?"administrators":"restaurants")+".csv";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    } catch(err) { if(!controller.signal.aborted) fail(problem(err)); }
    finally { wait(false);exportRef.current=null; }
  }
  const add=()=>open("create");
  return <>
    <Header title={admins?"Restaurant administrators":"Restaurants"}
      description={admins?"Manage access for existing restaurant accounts.":"Manage restaurants and their administrator accounts."}
      add={admins?null:add}/>
    <section className="surface directory">
      <div className="filters">
        <div className="field-control"><Search size={17}/><input type="search" value={input} maxLength={150} aria-label="Search the directory"
          onChange={e=>type(e.target.value)} placeholder="Name, email or phone…"/></div>
        <select aria-label="Admin access" value={filters.access} onChange={e=>update("access",e.target.value)}>
          <option value={defaults.access}>All access</option><option value="active">Active</option><option value="disabled">Disabled</option>
          {!admins && <option value="unassigned">Unassigned</option>}
        </select>
        <select aria-label="Ordering status" value={filters.ordering} onChange={e=>update("ordering",e.target.value)}>
          <option value="">All ordering</option><option value="open">Open</option><option value="paused">Paused</option>
        </select>
        <select aria-label="Sort restaurants" value={filters.sort} onChange={e=>update("sort",e.target.value)}>
          <option value="name">Name A–Z</option><option value="-name">Name Z–A</option>
          <option value="recent">Newest first</option><option value="oldest">Oldest first</option>
        </select>
        <Button icon={RotateCcw} disabled={!filtered && !input} onClick={reset}>Reset</Button>
        <Button icon={Download} disabled={!data?.count || input.trim()!==filters.search} busy={busy} onClick={download}>Export CSV</Button>
      </div>
      {exportError && <ErrorBox error={exportError}/>}
      {error ? <ErrorBox error={error} retry={retry}/> : !data ? <Loading/> :
        data.count ? <>
          <Records rows={data.results} open={open} admins={admins}/>
          <Pagination count={data.count} size={size} page={page} change={p=>{change(p);window.scrollTo(0,0);}}/>
        </> : filtered ? <Empty icon={ListFilter} title="No matching results" text="Try a different name or change your filters."><Button onClick={reset}>Clear filters</Button></Empty>
          : <Empty title={admins?"No administrators yet":"No restaurants yet"} text="Add a restaurant and its administrator to get started.">
            <Button className="primary" icon={Plus} onClick={add}>Add restaurant</Button>
          </Empty>}
    </section>
  </>;
}
