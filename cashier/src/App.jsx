import { ThemeToggle } from "../../shared/StaffTheme.jsx";
import { isDevTunnelPage } from "../../shared/api-fetch.js";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bell, Check, ChevronDown, CircleAlert, ClipboardList, CloudOff, Download, Fullscreen, Clock3,
  LogOut, MonitorCog, PackagePlus, Palette, RefreshCw, X } from "lucide-react";
import { CounterIcon, TableIcon } from "./BillUI.jsx";
import { StaffGate, Modal } from "../../shared/StaffGate.jsx";
import { CurrencyProvider } from "../../shared/Currency.jsx";
import { client, useActions, useRegister, dateTime, seatLabel } from "./register.js";
import { Tables } from "./Operations.jsx";
import { LiveOrders } from "./Workspace.jsx";
import { MobileBillsLoading } from "./MobileBills.jsx";
import Products from "./Products.jsx";
import { History } from "./History.jsx";
import { createHistoryCache, firstHistoryPage, historyPath } from "./history-cache.js";
import Receipt from "./Receipt.jsx";
import { useInstall } from "./install.js";
import { AppearancePanel, useCashierAppearance } from "./Appearance.jsx";
import "@fontsource-variable/geist";

const reconnectHref = isDevTunnelPage() ? "/?reconnect=1" : undefined;
const paths = { login: "auth/login/", profile: "me/", logout: "auth/logout/" };
const links = [
  { label: "Billing", text: "Billing", Icon: CounterIcon },
  { label: "Tables & seats", text: "Tables", Icon: TableIcon },
  { label: "History", text: "History", Icon: Clock3 },
];

const mobileLinks = [links[0], { label: "Orders", text: "Orders", Icon: ClipboardList }, links[2]];

// Receipt paper can match the mobile media query during printing. Keep the
// payment form mounted by tracking the cashier window instead of paper width.
function subscribeLayout(listener) {
  window.addEventListener("resize", listener);
  return () => window.removeEventListener("resize", listener);
}

function subscribeFullscreen(listener) {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
}

function RegisterBrand({ name = undefined }) {
  return <div className="brand" title={name}><CounterIcon aria-hidden="true"/><strong>Counter</strong></div>;
}

function EmptyBilling({ label }) {
  return <div className="workspace-pos empty-billing" role="status" aria-label={label}>
    <div className="box queue" aria-hidden="true">
      <div className="queue-top">
        <div className="queue-label"><span className="loading-line"/><span className="filter-picker"/></div>
        <div className="loading-field loading-search"/>
      </div>
      <div className="scroll-list">
        <div className="loading-ticket">
          <div className="bill-id"><span className="loading-line"/><span className="loading-line short"/></div>
          <span className="loading-line amount"/>
        </div>
      </div>
    </div>
    <div className="box detail" aria-hidden="true">
      <div className="order-picker loading-field"/>
      <div className="bill-title">
        <div className="location"><span className="loading-line"/><span className="loading-line short"/></div>
        <span className="loading-field loading-print"/>
      </div>
      <div className="order-card">
        <div className="bill-lines">
          <div className="round-info"/>
          <div className="line">
            <span className="loading-field dish"/>
            <div className="dish-name"><span className="loading-line"/><span className="loading-line short"/></div>
            <span className="loading-line amount"/>
          </div>
          <div className="line">
            <div className="dish-name"><span className="loading-line"/><span className="loading-line short"/></div>
            <span className="loading-line amount"/>
          </div>
        </div>
        <div className="bill-foot">
          <div className="payment-status"/>
          <div className="pair grand-total"><span className="loading-line short"/><span className="loading-line amount"/></div>
          <div className="bill-actions"><span className="loading-field"/></div>
        </div>
      </div>
      <div className="collect-now loading-field"/>
    </div>
    <div className="box checkout" aria-hidden="true">
      <div className="collection">
        <div className="checkout-body">
          <div className="due">
            <span className="loading-line short"/>
            <strong><span className="loading-line amount"/></strong>
            <span className="loading-field loading-split"/>
          </div>
          <div className="loading-payment-controls">
            <div className="methods">
              {Array.from({length:3}, (_,index) => <span className="loading-field" key={index}/>)}
            </div>
            <div className="cash-pad">
              <div className="cash-entry"><span className="loading-line"/><span className="loading-field"/></div>
              <div className="keypad">
                <div className="keys">
                  {Array.from({length:12}, (_,index) => <span className="loading-field" key={index}/>)}
                </div>
                <div className="change"/>
              </div>
            </div>
          </div>
        </div>
        <div className="collect-footer"><span className="loading-field"/></div>
      </div>
    </div>
  </div>;
}

function RegisterLoading({ label, registerProps }) {
  const compact = useSyncExternalStore(subscribeLayout, () => window.innerWidth <= 949);
  return <div className="register" {...registerProps}>
    <div className="desk">
      <header className="pos-header">
        <RegisterBrand/>
        <div className="rail loading-rail" aria-hidden="true">
          {Array.from({length:compact ? 3 : 5}, (_,index) => <span className="loading-field" key={index}/>)}
        </div>
        <div className="tools"><span className="header-action-placeholder" aria-hidden="true"/></div>
      </header>
      <main className="pos-content fixed">
        {compact ? <MobileBillsLoading label={label}/> : <EmptyBilling label={label}/>}
      </main>
    </div>
  </div>;
}

function Register({ user, signOut, appearance }) {
  const { registerProps } = appearance;
  const compact = useSyncExternalStore(subscribeLayout, () => window.innerWidth <= 949);
  const fullscreen = useSyncExternalStore(subscribeFullscreen, () => Boolean(document.fullscreenElement));
  const [requested, setPage] = useState("Billing");
  const [queueKey, resetQueue] = useState(0);
  const [selected, select] = useState(null);
  const [account, showAccount] = useState(/** @type {false | true | "appearance"} */ (false));
  const operatorButton = useRef(null);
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
  const viewTotals = data?.permissions.view_totals;
  // Bill pages are kept in memory for this signed-in register.
  const recentHistory = useMemo(createHistoryCache, [user.id, shop.id, viewTotals]);
  const registerVersion = data?.version;
  useEffect(() => () => recentHistory.clear(), [recentHistory]);
  useEffect(() => {
    const path = historyPath(firstHistoryPage);
    if (registerVersion != null && !recentHistory.get(path)) {
      void recentHistory.read(path, registerVersion).catch(() => {});
    }
  }, [registerVersion, recentHistory]);
  const recentCatalog = useMemo(() => ({ firstPage:null }), [user.id, shop.id, products]);
  const visible = compact ? mobileLinks : links.filter(({label}) => label !== "Tables & seats" || tables);
  const canVisit = target => target === "Device settings" || (target === "Add products" && products) ||
    (target === "Tables & seats" && tables) || visible.some(({label}) => label === target);
  const page = canVisit(requested) ? requested : "Billing";
  const onRegister = page === "Billing" || page === "Orders";
  useEffect(() => {
    if (page !== requested) { setPage(page); select(null); }
  }, [requested,page]);
  function go(next, id = null) {
    if (!canVisit(next)) return;
    if (next === "Billing" && id != null) resetQueue(n => n+1);
    setPage(next);
    const switchingMobileWorkspaces = compact && onRegister && (next === "Billing" || next === "Orders");
    if (id != null || (next !== page && !switchingMobileWorkspaces)) select(id);
    showAccount(false); toggle(false);
    if (!actions.notice?.error) actions.announce(null);
  }
  const exit = () => {
    if (actions.busy && !sync.error) return;
    void signOut().catch(() => {});
  };
  useEffect(() => {
    if (page !== "Tables & seats" && account !== true) return;
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [page, account]);
  useEffect(() => {
    function keyboard(e) {
      if (document.querySelector("dialog[open]")) return;
      const link = { F2: tables && "Tables & seats", F4: "Billing", F8: "Billing" }[e.key];
      if (link) { e.preventDefault(); go(link); }
    }
    window.addEventListener("keydown",keyboard);
    return () => window.removeEventListener("keydown",keyboard);
  });

  if (!data && !sync.error) return <RegisterLoading label="Loading register" registerProps={registerProps}/>;

  const connection = sync.error ? "Disconnected" : "Online";
  const refreshButton = <button aria-label="Refresh" title={"Refresh · " + connection}
    onClick={() => { sync.refresh(); showAccount(false); }}>
    <RefreshCw size={18}/>Refresh{compact && " · " + connection}
  </button>;
  const productsButton = products && <button onClick={() => go("Add products")}
    aria-current={page === "Add products" ? "page" : undefined}>
    <PackagePlus size={18}/>Add products
  </button>;
  const notificationCount = sync.notifications.length;
  const notificationsButton = <button className="nav-notifications" aria-label="Notifications" aria-haspopup="dialog"
    aria-description={notificationCount ? notificationCount + " new" : undefined} onClick={() => toggle(true)}>
    Notifications{notificationCount > 0 && <span className="notification-count" aria-hidden="true">{notificationCount}</span>}
  </button>;
  const screenButton = document.fullscreenEnabled && <button className="screen-control" onClick={async () => {
    showAccount(false);
    try { await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); }
    catch { actions.announce({error:true,message:"Full screen unavailable."}); }
  }}><Fullscreen size={18}/>{fullscreen ? "Exit full screen" : "Full screen"}</button>;

  return <div className="register" {...registerProps}>
    <div className="desk">
      <header className="pos-header">
        <RegisterBrand name={shop.name}/>
        <nav className="rail" aria-label="Cashier">
          {visible.map(({label,text,Icon}) => <button key={label} aria-label={label} title={label}
            aria-current={page === label ? "page" : undefined} onClick={() => go(label)}>
            <Icon size={22} strokeWidth={1.75}/><span>{text}</span>
          </button>)}
          {!compact && <>{refreshButton}{notificationsButton}{screenButton}</>}
        </nav>
        <div className="tools">
          {compact && notificationCount > 0 && <button aria-label="Notifications" aria-haspopup="dialog" onClick={() => toggle(true)}>
            <Bell size={18}/><span className="notification-count">{notificationCount}</span></button>}
          <button className="operator" ref={operatorButton} title={name} aria-label="Cashier account" aria-haspopup="dialog" onClick={() => showAccount(true)}>
            <span>{name}</span><ChevronDown size={18}/>
          </button>
        </div>
      </header>
      {sync.error && <div className="alert" role="alert"><CloudOff size={17}/>Data may be stale. {sync.error}<button onClick={() => sync.needsTunnelSignIn && reconnectHref ? location.assign(reconnectHref) : sync.refresh()}>Reconnect</button></div>}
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
      <main className={onRegister || !data ? "pos-content fixed" : "pos-content"} key={page}>
        {!data ? (compact ? <MobileBillsLoading label="Waiting for connection"/> : <EmptyBilling label="Waiting for connection"/>) :
          onRegister ? <LiveOrders key={queueKey} compact={compact} data={data} selected={selected} select={select}
            actions={actions} mobileBilling={compact && page === "Billing"}/> :
          page === "Add products" ? <Products actions={actions} shop={shop} recentCatalog={recentCatalog}/> :
          page === "Tables & seats" ? <Tables data={data} now={now} go={go}/> :
          page === "Device settings" ? <section className="box preferences">
            <h2>Register preferences</h2>
            <label>Receipt paper<select value={width} onChange={e => { paper(e.target.value); localStorage.setItem("pos:width",e.target.value); }}>
              <option value="58">58 mm</option><option value="80">80 mm</option></select></label>
            <label className="check"><input type="checkbox" checked={sound} onChange={e => {
              audio(e.target.checked); localStorage.setItem("pos:sound",e.target.checked ? "yes" : "no");
            }}/>Sound for new order notifications</label>
            <p>{tables && "F2 · Tables & seats　"}F4 / F8 · Billing and live orders</p>
            <h2>Cashier app</h2>
            {install.prompt ? <button onClick={install.open}><Download size={16}/> Install cashier app</button> :
              <p>{install.standalone ? "Running as an installed app." : "Open this site over HTTPS or localhost. Choose Install app in your browser when available."}</p>}
            {install.update && <button disabled={actions.busy} onClick={install.apply}>Reload to update</button>}
            <p>Printing uses the browser print dialog. Match the paper width there or choose Save as PDF.</p>
          </section> : <History key={String(viewTotals)} actions={actions} data={data} recentHistory={recentHistory} compact={compact}/>}
      </main>
    </div>
    {account && <Modal title={account === "appearance" ? "Theme & colors" : "Cashier account"}
      close={() => {
        showAccount(false);
        requestAnimationFrame(() => operatorButton.current?.focus({ preventScroll: true }));
      }} busy={false}>
      {account === "appearance" ? <AppearancePanel {...appearance}/> : <>
        <div><strong>{name}</strong><small>{shop.name} · {dateTime(now, shop.time_zone)}</small></div>
        {compact && refreshButton}
        {compact && <button onClick={() => { showAccount(false); toggle(true); }}><Bell size={18}/>Notifications ({notificationCount})</button>}
        {productsButton}
        {compact && tables && <button type="button" onClick={() => go("Tables & seats")}><TableIcon size={18}/>Tables &amp; seats</button>}
        <button type="button" aria-haspopup="dialog" onClick={() => showAccount("appearance")}>
          <Palette size={18}/>Theme &amp; colors
        </button>
        <button onClick={() => go("Device settings")}><MonitorCog size={18}/>Device settings</button>
        {compact && screenButton}
        <button className="danger" onClick={exit} disabled={actions.busy && !sync.error}><LogOut size={18}/>Sign out</button>
      </>}
    </Modal>}
    {inbox && <Modal title="Notifications" close={() => toggle(false)} busy={false}>
      {!sync.notifications.length ? <p>No open order notifications.</p> : <>
        {sync.notifications.map(e => <button key={e.id} onClick={() => go(compact ? "Orders" : "Billing",e.order_id)}>
          {e.action === "bill_requested" ? "Bill requested" : e.action.replaceAll("_"," ")} · {seatLabel(e)} · #{e.order_id}</button>)}
        <button onClick={sync.clear}>Mark all read</button></>}
    </Modal>}
    {actions.receipt && <Receipt receipt={actions.receipt} width={width} close={() => actions.preview(null)}/>}
  </div>;
}

export default function App() {
  const appearance = useCashierAppearance();

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal:controller.signal, passive:false, capture:true };
    const editable = 'input, textarea, [contenteditable]:not([contenteditable="false"])';
    const zoomKeys = new Set(["+", "=", "-", "0", "Add", "Subtract"]);
    const preventZoom = event => event.preventDefault();

    window.addEventListener("keydown", event => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (zoomKeys.has(event.key)) preventZoom(event);
    }, options);
    window.addEventListener("wheel", event => {
      if (event.ctrlKey || event.metaKey) preventZoom(event);
    }, options);
    document.addEventListener("touchmove", event => {
      if (event.touches.length > 1) preventZoom(event);
    }, options);
    document.addEventListener("gesturestart", preventZoom, options);
    document.addEventListener("gesturechange", preventZoom, options);
    document.addEventListener("selectstart", event => {
      if (event.target instanceof Element && !event.target.closest(editable)) event.preventDefault();
    }, options);

    return () => controller.abort();
  }, []);

  return <StaffGate loginAction={<ThemeToggle/>} client={client} className={"cashier palette-" + appearance.palette}
    role="cashier" paths={paths} initials="CA" title="Cashier"
    reconnectHref={reconnectHref}
    sessionFallback={<RegisterLoading label="Checking your session" registerProps={appearance.registerProps}/>}
    hint="Use the cashier account set up by your restaurant admin." allowEmail>
    {(user, signOut) => <CurrencyProvider currency={user.restaurant.currency}>
      <Register user={user} signOut={signOut} appearance={appearance}/>
    </CurrencyProvider>}
  </StaffGate>;
}
