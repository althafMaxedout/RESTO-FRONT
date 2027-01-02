import { api } from "./api.js";
import { cashierEditor, waiterEditor, tableEditor } from "./editors.jsx";
import {
  Button, Empty, fullName, Grid, Pagination, Panel, Pill,
} from "./ui.jsx";

import { catalogPage, allPages } from "./Catalog.jsx";
import { orderPage } from "./Operations.jsx";
import { Tables } from "./TableTools.jsx";
import Settings from "./Settings.jsx";
import Appearance from "./Appearance.jsx";
import { Sales } from "./Reports.jsx";
import Overview from "./Overview.jsx";

function ListPanel({ data, rows, headers, noun, children, page, goToPage }) {
  return (
    <Panel>
      {rows.length ? <>
        <div className="toolbar"><strong>{data.count} {noun}{data.count === 1 ? "" : "s"}</strong></div>
        <Grid headers={headers} rows={rows} />
        <Pagination data={data} page={page} goToPage={goToPage} />
      </> : children}
    </Panel>
  );
}

function Cashiers({ data, edit, ...pagination }) {
  const rows = data.results.map(cashier => ({
    id: cashier.id,
    cells: [
      <strong>{cashier.username}{cashier.email && <span className="subtext">{cashier.email}</span>}</strong>,
      fullName(cashier) || "—",
      <Pill state={cashier.is_active ? "good" : ""}>{cashier.is_active ? "Active" : "Disabled"}</Pill>,
      <span>Tables &amp; seats {cashier.can_view_tables ? "on" : "off"}
        <span className="subtext">Menu changes {cashier.can_add_products ? "on" : "off"}</span>
        <span className="subtext">Add items to bills {cashier.can_add_items ? "on" : "off"}</span></span>,
      <Button className="secondary small" onClick={() => edit(cashierEditor(cashier))}>Edit</Button>,
    ],
  }));
  return (
    <ListPanel data={data} rows={rows} headers={["Username", "Name", "Access", "Cashier tools", "Actions"]} noun="cashier" {...pagination}>
      <Empty title="No cashier accounts">Create an account for a member of staff.</Empty>
    </ListPanel>
  );
}

function Waiters({ data, edit, ...pagination }) {
  const rows = data.results.map(waiter => ({
    id: waiter.id,
    cells: [
      <strong>{waiter.username}{waiter.email && <span className="subtext">{waiter.email}</span>}</strong>,
      fullName(waiter) || "—",
      <Pill state={waiter.is_active ? "good" : ""}>{waiter.is_active ? "Active" : "Disabled"}</Pill>,
      <Button className="secondary small" onClick={() => edit(waiterEditor(waiter))}>Edit</Button>,
    ],
  }));
  return <ListPanel data={data} rows={rows} headers={["Username", "Name", "Access", "Actions"]} noun="waiter" {...pagination}>
    <Empty title="No waiter accounts">Add a waiter to give them access to live orders and bill handoff.</Empty>
  </ListPanel>;
}

export const pages = {
  overview: {
    title: "Overview",
    live: true,
    async load({ signal, page, date }) {
      const [report, orders, analytics] = await Promise.all([
        api("reports/overview/", { signal }),
        api("orders/?status=open&page=" + page, { signal }),
        api("reports/analytics/?" + date, { signal }),
      ]);
      return { report, orders, analytics };
    },
    Component: Overview,
  },
  orders: orderPage,
  products: catalogPage("products", "Products"),
  categories: catalogPage("categories", "Categories"),
  addons: catalogPage("addon-groups", "Variants & add-ons"),
  cashiers: {
    title: "Cashiers",
    description: "Manage cashier accounts and set a sign-in email for staff who use one.",
    action: { label: "Add cashier", form: () => cashierEditor() },
    load: ({ page, signal }) => api(`cashiers/?page=${page}`, { signal }),
    Component: Cashiers,
  },
  waiters: {
    title: "Waiters",
    action: { label: "Add waiter", form: () => waiterEditor() },
    load: ({ page, signal }) => api("waiters/?page=" + page, { signal }),
    Component: Waiters,
  },
  tables: {
    title: "Tables & QR codes",
    description: "One QR code per table. Guests scan it and choose their seat.",
    action: { label: "Add table", form: (_, data) => tableEditor(null, data?.areas) },
    live: true,
    async load({ signal }) {
      const [tables, areas] = await Promise.all([allPages("tables/", signal), allPages("areas/", signal)]);
      return { tables, areas };
    },
    Component: Tables,
  },
  sales: {
    title: "Sales & reports",
    load: ({ date, signal }) => api("reports/analytics/?" + date, { signal }),
    Component: Sales,
  },
  appearance: {
    title: "Menu appearance",
    description: "Customise the menu customers see when they scan your QR codes.",
    async load({ signal }) {
      const [profile, products] = await Promise.all([
        api("me/", { signal }), api("products/?state=available", { signal }),
      ]);
      if (!profile.restaurant.appearance || !profile.restaurant.default_appearance) throw new Error("Update Django to enable menu appearance.");
      return { restaurant: profile.restaurant, products: products.results.slice(0, 3) };
    },
    Component: Appearance,
  },
  settings: {
    title: "Settings",
    load: async ({ signal }) => (await api("me/", { signal })).restaurant,
    Component: Settings,
  },
};
