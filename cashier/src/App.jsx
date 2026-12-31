import { ThemeToggle } from "../../shared/StaffTheme.jsx";
import { useEffect, useState } from "react";
import { Armchair, Bell, Check, ChevronLeft, ChevronRight, CircleAlert, CloudOff, Download, Fullscreen,
  History as HistoryIcon, LockKeyhole, LogOut, Menu, MonitorCog, PackagePlus, RefreshCw, Utensils, Wifi, X } from "lucide-react";
import { StaffGate, Modal } from "../../shared/StaffGate.jsx";
import { CurrencyProvider } from "../../shared/Currency.jsx";
import { client, useActions, useRegister, dateTime, seatLabel } from "./register.js";
import { Tables } from "./Operations.jsx";
import { LiveOrders } from "./Workspace.jsx";
import Products from "./Products.jsx";
import { History } from "./History.jsx";
import Receipt from "./Receipt.jsx";
import { useInstall } from "./install.js";
import "@fontsource-variable/geist";

const paths = { login: "auth/login/", profile: "me/", logout: "auth/logout/" };
/** @type {Array<[string, import("lucide-react").LucideIcon]>} */
const links = [
  ["Live orders",Utensils], ["Tables & seats",Armchair], ["Add products",PackagePlus],
  ["History",HistoryIcon], ["Device settings",MonitorCog],
];

function Register({ user, signOut }) {
  const [requested, setPage] = useState("Live orders");
  const [queueKey, resetQueue] = useState(0);
  const [selected, select] = useState(null);
  const [collapsed, shrink] = useState(false);
  const [mobile, drawer] = useState(false);
  const [inbox, toggle] = useState(false);
  const [now, tick] = useState(Date.now);
  const [width, paper] = useState(localStorage.getItem("pos:width") === "58" ? "58" : "80");
  const [sound, audio] = useState(localStorage.getItem("pos:sound") === "yes");
  const sync = useRegister(sound);
  const data = sync.snapshot;
  const actions = useActions(user, sync);
  const install = useInstall();
  const shop = data?.restaurant || user.restaurant;
  const name = [user.first_name,user.last_name].filter(Boolean).join(" ") || user.username;
  const tables = data?.permissions.view_tables;
  const products = data?.permissions.add_products;
  const visible = links.filter(([label]) =>
    (label !== "Tables & seats" || tables) && (label !== "Add products" || products));
  const page = visible.some(([label]) => label === requested) ? requested : "Live orders";
  useEffect(() => {
    if (page !== requested) { setPage(page); select(null); }
  }, [requested,page]);
  function go(next, id = null) {
    if (!visible.some(([label]) => label === next)) return;
    if (next === "Live orders" && id != null) resetQueue(n => n+1);
    setPage(next); select(id); drawer(false); toggle(false);
    if (!actions.notice?.error) actions.announce(null);
  }
  const exit = () => {
    if (actions.busy && !sync.error) return;
    void signOut().catch(() => {});
  };
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    function keyboard(e) {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") drawer(false);
      const link = { F2: tables && "Tables & seats", F4: "Live orders", F8: "Live orders" }[e.key];
      if (link) { e.preventDefault(); go(link); }
    }
    window.addEventListener("keydown",keyboard);
    return () => window.removeEventListener("keydown",keyboard);
  });
  return <div className={"register " + (collapsed ? "collapsed " : "") + (mobile ? "drawer-open" : "")}>
    {mobile && <button className="shade" aria-label="Close menu" onClick={() => drawer(false)}/>}
    <aside className="rail">
      <div className="brand">{shop.appearance?.logo ? <img src={"/api/images/" + shop.appearance.logo + "/"} alt=""/> :
        <span><Utensils size={21}/></span>}<div><strong>{shop.name}</strong><small>Point of sale</small></div></div>
      <nav>{visible.map(([label,Icon]) => <button title={label} key={label} aria-label={label}
        aria-current={page === label ? "page" : undefined} onClick={() => go(label)}>
        <Icon size={19}/><span>{label}</span>{label === "Live orders" && sync.notifications.length > 0 && <i>{sync.notifications.length}</i>}
      </button>)}</nav>
      <button className="collapse" onClick={() => shrink(!collapsed)} aria-label="Toggle sidebar">
        {collapsed ? <ChevronRight size={18}/> : <ChevronLeft size={18}/>}<span>Collapse sidebar</span></button>
      <button onClick={exit} disabled={actions.busy && !sync.error} aria-label="Sign out" title="Sign out"><LogOut size={19}/><span>Sign out</span></button>
    </aside>
    <div className="desk">
      <header className="pos-header">
        <button className="mobile-menu" aria-label="Menu" onClick={() => drawer(true)}><Menu size={20}/></button>
        <div className="heading"><h1>{page}</h1><small>{shop.name} · {dateTime(now,shop.time_zone)}</small></div>
        <div className="row">
          <span className={"connection " + (sync.error ? "lost" : "")} title={sync.error || "Server connection"}>
            {sync.error ? <CloudOff size={16}/> : <Wifi size={16}/>}<span>{sync.error ? "Disconnected" : data ? "Online" : "Connecting"}</span>
          </span>
          <ThemeToggle/>
          <button aria-label="Refresh" title="Refresh" onClick={sync.refresh}><RefreshCw size={18}/></button>
          {document.fullscreenEnabled && <button className="expand" title="Full screen" aria-label="Full screen" onClick={async () => {
            try { await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); }
            catch { actions.announce({error:true,message:"Full screen unavailable."}); }
          }}><Fullscreen size={19}/></button>}
          <button title="Notifications" aria-label="Notifications" onClick={() => toggle(true)}><Bell size={18}/>
            {!!sync.notifications.length && <i>{sync.notifications.length}</i>}</button>
          <button title="Lock and sign out" aria-label="Lock and sign out" onClick={exit} disabled={actions.busy && !sync.error}><LockKeyhole size={17}/></button>
          <div className="operator"><b>{name.slice(0,1).toUpperCase()}</b><span>{name}<small>Cashier</small></span></div>
        </div>
      </header>
      {sync.error && <div className="alert" role="alert"><CloudOff size={17}/>Data may be stale. {sync.error}<button onClick={sync.refresh}>Reconnect</button></div>}
      {actions.notice && <div className={actions.notice.error ? "alert" : "message"} role="status">
        {actions.notice.error ? <CircleAlert size={18}/> : <Check size={18}/>} {actions.notice.message}
        {actions.notice.bill && <button disabled={actions.busy} onClick={() => actions.print(actions.notice.bill)}>Print receipt</button>}
        <button aria-label="Dismiss" onClick={() => actions.announce(null)}><X size={16}/></button></div>}
      {actions.pending.map(id => <div className="alert" key={id}>Unconfirmed payment · {id.slice(0,8)}
        <button disabled={actions.busy} onClick={() => actions.reconcile(id,false)}>Check outcome</button>
        <button disabled={actions.busy} onClick={() => {
          if (confirm("Check again and prevent this request from posting if it has not arrived? Recorded payments remain intact.")) actions.reconcile(id,true);
        }}>Stop if missing</button>
      </div>)}
      <main className={page === "Live orders" ? "pos-content fixed" : "pos-content"} key={page}>
        {!data ? <div className="box empty-pos" role="status">{sync.error ? "Waiting for connection" : "Loading register…"}</div> :
          page === "Live orders" ? <LiveOrders key={queueKey} data={data} selected={selected} select={select} actions={actions}/> :
          page === "Add products" ? <Products actions={actions} shop={shop}/> :
          page === "Tables & seats" ? <Tables data={data} now={now} go={go}/> :
          page === "Device settings" ? <section className="box preferences">
            <h2>Register preferences</h2>
            <label>Receipt paper<select value={width} onChange={e => { paper(e.target.value); localStorage.setItem("pos:width",e.target.value); }}>
              <option value="58">58 mm</option><option value="80">80 mm</option></select></label>
            <label className="check"><input type="checkbox" checked={sound} onChange={e => {
              audio(e.target.checked); localStorage.setItem("pos:sound",e.target.checked ? "yes" : "no");
            }}/>Sound for new order notifications</label>
            <p>{tables && "F2 · Tables & seats　"}F4 / F8 · Live orders and billing</p>
            <h2>Cashier app</h2>
            {install.prompt ? <button onClick={install.open}><Download size={16}/> Install cashier app</button> :
              <p>{install.standalone ? "Running as an installed app." : "Open this site over HTTPS or localhost. Choose Install app in your browser when available."}</p>}
            {install.update && <button disabled={actions.busy} onClick={install.apply}>Reload to update</button>}
            <p>Printing uses the browser print dialog. Match the paper width there or choose Save as PDF.</p>
          </section> : <History actions={actions} data={data}/>}
      </main>
    </div>
    {inbox && <Modal title="Notifications" close={() => toggle(false)} busy={false}>
      {!sync.notifications.length ? <p>No new notifications since opening this register.</p> : <>
        {sync.notifications.map(e => <button key={e.id} onClick={() => go("Live orders",e.order_id)}>
          {e.action.replaceAll("_"," ")} · {seatLabel(e)} · #{e.order_id}</button>)}
        <button onClick={sync.clear}>Mark all read</button></>}
    </Modal>}
    {actions.receipt && <Receipt receipt={actions.receipt} width={width} close={() => actions.preview(null)}/>}
  </div>;
}

export default function App() {
  return <StaffGate loginAction={<ThemeToggle/>} client={client} className="cashier" role="cashier" paths={paths} initials="CA" title="Cashier"
    hint="Use the cashier account set up by your restaurant admin." allowEmail>
    {(user, signOut) => <CurrencyProvider currency={user.restaurant.currency}>
      <Register user={user} signOut={signOut}/>
    </CurrencyProvider>}
  </StaffGate>;
}
