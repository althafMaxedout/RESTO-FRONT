import { ThemeToggle } from "../../shared/StaffTheme.jsx";
import { useEffect, useState } from "react";
import {
  ClipboardList, Layers, Sliders, PanelLeft, ArrowUpRight, ChartColumn, ChevronDown, ChevronRight, Ellipsis, LayoutDashboard,
  LogOut, MonitorDown, Palette, Plus, QrCode, RefreshCw, Search, Settings, Users, Utensils,
} from "lucide-react";
import { pages } from "./pages.jsx";
import { imagePath } from "../../shared/menu-theme.js";
import { Button, fullName, Pill } from "./ui.jsx";
import { Dialog } from "./dialogs.jsx";

const icons = {
  overview: LayoutDashboard, products: Utensils, cashiers: Users, waiters: Users, tables: QrCode,
  sales: ChartColumn, settings: Settings, orders: ClipboardList, categories: Layers, addons: Sliders, appearance: Palette,
};

const tabs = { overview: "Overview", orders: "Orders", tables: "Tables", products: "Menu" };
const createPages = ["products", "cashiers", "waiters", "tables"];

function NavLink({ route, active, label, onClick }) {
  const Icon = icons[route];
  return (
    <a href={"#" + route} aria-current={active ? "page" : undefined} onClick={onClick}>
      <Icon size={19} />{label || pages[route].title}
    </a>
  );
}

export function Brand({ name, logo }) {
  return <div className="brand">
    <img className={logo ? "custom-mark" : undefined} src={imagePath(logo) || "/app-192.png"} width="40" height="40" alt="" />
    <div><strong title={name}>{name}</strong><small>Restaurant admin</small></div>
  </div>;
}

function Shortcuts({ kind, close, edit, restaurant }) {
  const [query, setQuery] = useState("");
  const searching = kind === "search";
  const match = label => label.toLowerCase().includes(query.trim().toLowerCase());
  const links = searching ? Object.keys(pages).filter(key => match(pages[key].title)) : [];
  const actions = createPages.map(key => pages[key].action).filter(action => match(action.label));

  return <Dialog title={searching ? "Search" : "Quick add"} close={close}>
    <div className="shortcuts">
      {searching && <input type="search" aria-label="Search pages and actions" placeholder="Search pages and actions"
        value={query} onChange={event => setQuery(event.target.value)} />}
      {links.map(key => {
        const Icon = icons[key];
        return <a key={key} href={"#" + key} onClick={close}>
          <Icon size={18} />{pages[key].title}<ChevronRight size={16} />
        </a>;
      })}
      {actions.map(action => (
        <button key={action.label} onClick={() => { close(); edit(action.form(restaurant)); }}>
          <Plus size={18} />{action.label}<ArrowUpRight size={16} />
        </button>
      ))}
      {!links.length && !actions.length && <p className="muted">No matching pages or actions.</p>}
    </div>
  </Dialog>;
}

export function Navigation({ route, restaurant, user, logout, signingOut, edit, install, children }) {
  const [collapsed, collapse] = useState(false);
  const [overlay, setOverlay] = useState(null);
  const name = fullName(user) || user.email || user.username;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  const close = () => setOverlay(null);

  useEffect(() => {
    function shortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) setOverlay("search");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    setOverlay(null);
    window.scrollTo(0, 0);
  }, [route]);

  const installButton = install && (
    <button type="button" onClick={() => install(() => setOverlay("install"))}>
      <MonitorDown size={18} />Install app
    </button>
  );
  const signOut = <button type="button" disabled={signingOut} onClick={() => { close(); logout(); }}>
    <LogOut size={18} />Sign out
  </button>;
  const account = <>
    <span className="avatar" aria-hidden="true">{initials}</span>
    <span className="identity"><strong>{name}</strong><small>Restaurant admin</small></span>
  </>;

  return <div className={collapsed ? "workspace collapsed" : "workspace"} id="workspace">
    <aside className="sidebar">
      <Brand name={restaurant.name} logo={restaurant.appearance?.logo} />
      <nav id="navigation" aria-label="Admin navigation">
        {Object.entries({ Dashboard: ["overview"], Operations: ["orders", "tables"],
          "Menu management": ["products", "categories", "addons", "appearance"], Management: ["cashiers", "waiters"],
          Business: ["sales"], Administration: ["settings"] }).map(([group, keys]) =>
          <details key={group} open><summary>{group}</summary>
            {keys.map(key => <NavLink key={key} route={key} active={route === key} />)}
          </details>)}
      </nav>
      <footer className="sidebar-footer">{installButton}{signOut}</footer>
    </aside>
    <main className="content">
      <div className="topbar">
        <Brand name={restaurant.name} logo={restaurant.appearance?.logo} />
        <button className="collapse-button" onClick={() => collapse(!collapsed)} aria-label="Toggle sidebar" aria-expanded={!collapsed}><PanelLeft size={20} /></button>
        <button className="search-trigger" onClick={() => setOverlay("search")} aria-label="Search pages and actions">
          <Search size={18} /><span>Search pages and actions</span><kbd>Ctrl K</kbd>
        </button>
        <a className="ordering" href="#settings" aria-label={restaurant.open_now ? "Ordering open" : "Ordering paused"}>
          <Pill state={restaurant.open_now ? "good" : "warn"}>
            <span><span className="ordering-prefix">Ordering </span>{restaurant.open_now ? "open" : "paused"}</span>
          </Pill>
        </a>
        <ThemeToggle />
        <button className="account" aria-label="Account menu" onClick={() => setOverlay("account")}>
          {account}<ChevronDown size={16} />
        </button>
      </div>
      {children(() => setOverlay("create"))}
    </main>
    <nav className="mobile-tabs" aria-label="Mobile navigation">
      {Object.entries(tabs).map(([key, label]) => (
        <NavLink key={key} route={key} label={label} active={route === key} />
      ))}
      <button aria-current={!Object.hasOwn(tabs, route) ? "page" : undefined} onClick={() => setOverlay("account")}>
        <Ellipsis size={20} />More
      </button>
    </nav>
    {overlay === "account" && <Dialog title="Account" close={close}>
      <div className="shortcuts">
        <div className="account-summary">{account}</div>
        {Object.keys(pages).filter(k => !Object.hasOwn(tabs, k)).map(k => <NavLink key={k} route={k} onClick={close} />)}
        {installButton}
        {signOut}
      </div>
    </Dialog>}
    {overlay === "install" && <Dialog title="Install restaurant admin" close={close}>
      <div className="install-options">
        <p><strong>Android and desktop</strong>In your browser menu, choose Install app or Add to Home screen.</p>
        <p><strong>iPhone and iPad</strong>Open the dashboard in Safari. Tap Share, then Add to Home Screen.</p>
      </div>
    </Dialog>}
    {(overlay === "search" || overlay === "create") && (
      <Shortcuts kind={overlay} restaurant={restaurant} edit={edit} close={close} />
    )}
  </div>;
}

export function PageActions({ action, onRefresh, busy, onCreate }) {
  return <div className="page-actions">
    <Button className="secondary refresh" title="Refresh" aria-label="Refresh" disabled={busy} onClick={onRefresh}>
      <RefreshCw size={17} className={busy ? "spinning" : ""} />
    </Button>
    {action && <Button className="primary" onClick={onCreate}><Plus size={17} />{action}</Button>}
  </div>;
}
