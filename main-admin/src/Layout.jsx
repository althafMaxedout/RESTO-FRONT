import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, LayoutDashboard, LogOut, Menu, PanelLeft, Search, Store, UserCircle, Users, X } from "lucide-react";
import { useResource } from "./api.js";
import { Avatar, Brand, Button, Dialog, Empty, ErrorBox, Theme, ownerName } from "./ui.jsx";
import "./layout.css";

/** @type {Record<string, [string, typeof Store]>} */
const pages = {
  dashboard:["Dashboard", LayoutDashboard],
  restaurants:["Restaurants", Store],
  administrators:["Administrators", Users]
};
function Sidebar({page,go,user,profile,logout,close=null}) {
  return <aside>
    <div className="between">
      <button aria-label="Platform home" onClick={()=>go("dashboard")}><Brand dark/></button>
      {close && <button className="icon" onClick={close} aria-label="Close navigation"><X size={20}/></button>}
    </div>
    <nav aria-label="Main navigation">
      {Object.entries(pages).map(([key,[title,Icon]],i)=><div key={key}>
        {i<2 && <h3>{i===0 ? "Overview" : "Management"}</h3>}
        <button title={title} aria-label={String(title)} className="nav-link" aria-current={key===page?"page":undefined} onClick={()=>go(key)}>
          <Icon size={19}/><span>{title}</span>
        </button>
      </div>)}
    </nav>
    <div className="nav-account">
      <button className="nav-link" title="My profile" aria-label="My profile" onClick={profile}><Avatar name={user.username}/>
        <span className="ellipsis">{user.username}<small>Platform admin</small></span></button>
      <button className="nav-link" title="Sign out" aria-label="Sign out" onClick={logout}><LogOut size={18}/><span>Sign out</span></button>
    </div>
  </aside>;
}
function Finder({close,open,go}) {
  const [input,type] = useState("");
  const [query,set] = useState("");
  useEffect(()=>{
    const timer = setTimeout(()=>set(input.trim()),250);
    return ()=>clearTimeout(timer);
  },[input]);
  const {data,error,retry} = useResource(query && "restaurants/?page_size=5&search="+encodeURIComponent(query));
  return <Dialog title="Find a restaurant" close={close} className="finder">
    <div className="inline">
      <Search size={20}/>
      <input type="search" aria-label="Find a restaurant" placeholder="Restaurant, email or phone" maxLength={150} value={input} onChange={e=>type(e.target.value)}/>
      <button className="icon" aria-label="Close search" onClick={close}><X size={19}/></button>
    </div>
    {!input.trim() ? <p>Search across all restaurants and their administrators.</p>
      : input.trim()!==query || (!data && !error) ? <p>Searching…</p>
      : error ? <ErrorBox error={error} retry={retry}/>
      : !data.count ? <Empty title="No matches" text="Try a different name, email or phone number."/>
      : <>
        {data.results.map(r=><button key={r.id} className="result inline" onClick={()=>{close();open("details",r);}}>
          <Avatar name={r.name} square/><span className="ellipsis">{r.name}<small className="ellipsis">{r.owner?.email || ownerName(r.owner) || r.address}</small></span>
        </button>)}
        <button className="link" onClick={()=>go("restaurants",{search:query})}>View all results ({data.count}) <ChevronRight size={16}/></button>
      </>}
  </Dialog>;
}

export default function Layout({user,page,go,open,logout,theme,toggle,toast,children}) {
  const [collapsed,collapse] = useState(false);
  const [panel,set] = useState("");
  const account = useRef(null);
  function close(){ set(""); }
  function profile(){ set("profile"); }
  function navigate(next,params={}) { close();go(next,params); }
  useEffect(()=>{
    function keyboard(event) {
      if (event.key==="Escape" && !document.querySelector("dialog[open]")) close();
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase()==="k") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) set("find");
      }
    }
    function outside(e){if(!account.current?.contains(e.target)) set(old=>old==="account"?"":old);}
    document.addEventListener("keydown",keyboard);
    document.addEventListener("pointerdown",outside);
    document.addEventListener("focusin",outside);
    return ()=>{
      document.removeEventListener("keydown",keyboard);
      document.removeEventListener("pointerdown",outside);
      document.removeEventListener("focusin",outside);
    };
  },[]);
  const nav = {user,page,go:navigate,profile,logout};
  return <div className={"shell"+(collapsed?" small":"")}>
    <Sidebar {...nav}/>
    <div className="workspace">
      <header className="top between">
        <div className="inline">
          <button className="icon desktop" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} onClick={()=>collapse(!collapsed)}><PanelLeft size={19}/></button>
          <button className="icon mobile" aria-label="Open navigation" onClick={()=>set("nav")}><Menu size={21}/></button>
          <nav aria-label="Breadcrumb" className="inline">
            <button onClick={()=>navigate("dashboard")}>Platform</button><ChevronRight size={14}/><strong>{pages[page][0]}</strong>
          </nav>
        </div>
        <div className="inline">
          <button className="quick-find inline" aria-label="Search restaurants" onClick={()=>set("find")}><Search size={17}/><span>Search restaurants</span><kbd>Ctrl K</kbd></button>
          <Theme theme={theme} toggle={toggle}/>
          <div className="account" ref={account}>
            <button className="inline" aria-label="Account options" aria-expanded={panel==="account"} onClick={()=>set(panel==="account"?"":"account")}>
              <Avatar name={user.username}/><span className="ellipsis">{user.username}<small>Platform admin</small></span><ChevronDown size={15}/>
            </button>
            {panel==="account" && <div className="popup surface">
              <button onClick={profile}><UserCircle size={17}/>My profile</button>
              <button onClick={logout}><LogOut size={17}/>Sign out</button>
            </div>}
          </div>
        </div>
      </header>
      <main className="content" key={page}>{children}</main>
    </div>
    {panel==="nav" && <Dialog title="Navigation" className="offcanvas" close={close}><Sidebar {...nav} close={close}/></Dialog>}
    {panel==="find" && <Finder close={close} go={navigate} open={open}/>}
    {panel==="profile" && <Dialog title="My profile" className="confirm profile" close={close}>
      <div className="between"><h2>My profile</h2><button className="icon" aria-label="Close" onClick={close}><X size={19}/></button></div>
      <Avatar name={user.username}/><h2>{user.username}</h2><p>{user.email || "No email on file"}</p>
      <span className="badge info">Platform administrator</span>
      <div className="row"><Button icon={LogOut} onClick={logout}>Sign out</Button></div>
    </Dialog>}
    {toast && <div role="status" className="toast surface inline"><CheckCircle2 size={19}/>{toast}</div>}
  </div>;
}
