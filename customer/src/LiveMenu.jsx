import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./shared.jsx";
import FullscreenButton from "./FullscreenButton.jsx";
import InstallMenu from "./InstallMenu.jsx";
import FeedbackPanel from "./FeedbackPanel.jsx";
import { freshVisit, loadVisit, locate, readMenuProducts, saveVisit, seatRequest } from "./live-order.js";
import { loadFeedback, newVisitId } from "./feedback.js";
import { resolveSeat } from "./seat.js";
import { basket, cartLine, catalog, indexProducts } from "./menu.js";
import MenuList, { EmptyState, MenuSkeleton } from "./MenuList.jsx";
import { RestaurantHeader, Navigation, CartBar, Cart, Orders } from "./Visit.jsx";
import "./live.css";
import "./catalog.css";

function getDishes(location, visitId, coordinates) {
  return location.requiresLocation
    ? seatRequest(location.code, { payload: coordinates, visitId })
    : readMenuProducts(location.code, visitId);
}

export default function LiveMenu({ location, onScan, installed, onRefreshLocation }) {
  const key = "restaurant-visit-" + location.code;
  const scrollArea = useRef(null);
  const addedDish = useRef(null);
  const [tab, setTab] = useState("menu");
  const [visit, setVisit] = useState(() => loadVisit(key));
  const [menu, setMenu] = useState(null);
  const [opening, setOpening] = useState(!location.requiresLocation && (location.accepting !== false || location.additional !== false));
  const [bill, setBill] = useState(null);
  const [checkingBill, setCheckingBill] = useState(true);
  const [trackingError, setTrackingError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [feedback, setFeedback] = useState(() => loadFeedback(location));
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const activeBill = bill?.status === "open";
  const closed = !!bill && !activeBill;
  const accepting = (activeBill ? location.additional : location.accepting) !== false;
  const items = useMemo(() => catalog(menu || []), [menu]);
  const productsById = useMemo(() => indexProducts(items), [items]);
  const cart = useMemo(() => basket(productsById, visit, location.maxQuantity), [productsById, visit, location.maxQuantity]);

  const updateVisit = useCallback(next => {
    saveVisit(key, next);
    setVisit(next);
  }, [key]);

  useEffect(() => {
    const request = new AbortController();
    let timer;
    async function read() {
      try {
        const current = await seatRequest(location.code, {
          suffix: "order/", visitId: visit.id, allowMissing: true, signal: request.signal,
        });
        if (!request.signal.aborted) {
          setTrackingError(false);
          setBill(current);
          if (current?.status === "open") timer = window.setTimeout(read, 7000);
        }
      } catch {
        if (!request.signal.aborted) {
          setTrackingError(true);
          timer = window.setTimeout(read, 15000);
        }
      } finally {
        if (!request.signal.aborted) setCheckingBill(false);
      }
    }
    if (!busy) void read();
    return () => { request.abort(); window.clearTimeout(timer); };
  }, [location.code, visit.id, busy]);

  useEffect(() => {
    if (!opening) return;
    const controller = new AbortController();
    const { signal } = controller;
    readMenuProducts(location.code, visit.id, signal)
      .then(items => { if (!signal.aborted) setMenu(items); })
      .catch(failure => { if (!signal.aborted) setError(failure.message); })
      .finally(() => { if (!signal.aborted) setOpening(false); });
    return () => controller.abort();
  }, [opening, location.code, visit.id]);

  function showTab(next) {
    setTab(next);
    scrollArea.current.scrollTop = 0;
  }

  async function loadMenu() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const current = await resolveSeat(location.code);
      if (current.seats) {
        setMenu(null);
        throw new Error("Scan your table QR again.");
      }
      onRefreshLocation(current);
      if ((activeBill ? current.additional : current.accepting) === false) {
        setMenu(null);
        return;
      }
      if (current.requiresLocation && !location.requiresLocation) setMenu(null);
      const coordinates = current.requiresLocation ? await locate() : {};
      setMenu(await getDishes(current, visit.id, coordinates));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  const quantity = useCallback((id, delta, instructions = visit.note) => {
    if (busy || visit.pending || closed) return;
    const productId = id.split(":")[0];
    const count = cart.counts.get(productId) || 0;
    if (delta > 0 && (count + delta > (location.maxQuantity ?? 99) || !accepting)) return;
    const next = { ...visit.cart, [id]: (visit.cart[id] || 0) + delta };
    const prices = { ...visit.prices };
    if (next[id] <= 0) {
      delete next[id];
      delete prices[id];
    } else if (delta > 0) {
      const line = cartLine(productsById.get(productId), id);
      if (!line?.valid) return;
      prices[id] ??= line.price;
      addedDish.current = tab === "menu" ? productId : null;
    }
    setError("");
    updateVisit({ ...visit, cart: next, prices, note: instructions });
  }, [visit, busy, closed, cart, location.maxQuantity, accepting, productsById, tab, updateVisit]);

  function review() {
    const prices = Object.fromEntries(cart.entries.map(({ key, line }) => [key, line.price]));
    updateVisit({ ...visit, prices });
    setError("");
  }

  async function submit() {
    if (busy || closed || (!visit.pending && (!cart.count || cart.invalid || cart.changed || !accepting))) return;
    setBusy(true);
    setError("");
    setNotice("");
    let pending = visit.pending;
    try {
      const coordinates = location.requiresLocation ? await locate() : {};
      if (!pending) {
        // Refresh before checkout. Django still prices and reserves the submitted lines.
        const current = await getDishes(location, visit.id, coordinates);
        const prices = Object.fromEntries(cart.entries.map(({ key, line }) => [key, line.price]));
        const latest = basket(catalog(current), { ...visit, prices }, location.maxQuantity);
        setMenu(current);
        if (latest.invalid || latest.changed) {
          updateVisit({ ...visit, prices });
          scrollArea.current.scrollTop = 0;
          return;
        }
        pending = {
          request_id: newVisitId(), note: location.instructions === false ? "" : visit.note.trim(),
          items: latest.entries.map(({ quantity, line }) => ({ ...line.payload, quantity })),
        };
        updateVisit({ ...visit, pending });
      }
      const order = await seatRequest(location.code, {
        suffix: "order/", visitId: visit.id,
        payload: { request_id: pending.request_id, note: pending.note, items: pending.items, ...coordinates },
      });
      setBill(order);
      showTab("order");
      updateVisit({ ...visit, pending: null, cart: {}, prices: {}, note: "" });
      setNotice(visit.pending ? "Your order is confirmed." :
        activeBill ? "Items added to your order." : "Your order was sent to the cashier.");
    } catch (failure) {
      // A network failure can follow a successful POST. Always retry with the same request ID.
      if (pending && failure.status >= 400 && failure.status < 500) updateVisit({ ...visit, pending: null });
      setError(failure.message);
      scrollArea.current.scrollTop = 0;
    } finally {
      setBusy(false);
    }
  }

  const viewCart = tab === "menu" && !closed && cart.count > 0 && !!menu;
  useLayoutEffect(() => {
    if (!viewCart || !addedDish.current) return;
    const card = scrollArea.current.querySelector('[data-dish="' + CSS.escape(addedDish.current) + '"]');
    card?.querySelector(".dish-action")?.scrollIntoView({ block: "nearest" });
    addedDish.current = null;
  }, [viewCart, cart.count]);

  const browse = <button className="text-action" disabled={busy} onClick={() => showTab("menu")}>
    {tab === "cart" && cart.count ? <><Icon name="plus" />Add more</> : activeBill ? "Order more items" : "Browse menu"}
  </button>;
  const prompt = !accepting ? "Ordering is paused" : location.requiresLocation ? "Confirm your location" : "Open the menu";
  const retry = <button className="text-action" disabled={busy || opening} onClick={loadMenu}>
    <Icon name="refresh" />{busy ? "Loading…" : "Refresh menu"}
  </button>;
  const orderLink = <button className="closed-order" onClick={() => showTab("order")}>
    <Icon name="receipt" />Order #{bill?.id} · {bill?.status === "paid" ? "Paid" : "Cancelled"}<span>View order →</span>
  </button>;
  return <>
    <RestaurantHeader location={location} accepting={accepting} onScan={onScan}
      onOrders={() => showTab("order")} activeBill={activeBill} disabled={busy} />
    <div className="menu-scroll" ref={scrollArea}>
      <main className={"menu-frame " + (tab === "menu" ? "menu-page" : "visit-page")}>
        {tab !== "menu" && <h2 className="page-title">{{ cart: "Your cart", order: "My orders", more: "More" }[tab]}</h2>}
        {error && (tab === "cart" || tab === "menu") && <div className="warning" role="alert">
          {error}{tab === "cart" && !visit.pending && retry}
        </div>}
        {closed && (tab === "menu" || tab === "cart") && orderLink}
        {tab === "menu" && !closed && !accepting && menu && <div className="warning">Ordering is paused.</div>}
        {(tab === "menu" || (tab === "cart" && !closed && !visit.pending)) && !menu &&
          (opening || busy ? <MenuSkeleton /> : <EmptyState title={prompt} icon={accepting ? "table" : "clock"}>
            {!accepting ? <p>Check again later or speak with the restaurant.</p> : location.requiresLocation &&
              <p>Share your location to see this menu and order from inside the restaurant.</p>}
            {!accepting ? retry : <button className="checkout" onClick={loadMenu}>{error ? "Try again" : "Load menu"}</button>}
            <button className="text-action" onClick={onScan}><Icon name="scan" />Scan table QR</button>
          </EmptyState>)}
        {menu && <section hidden={tab !== "menu"} aria-label="Menu items">
          <MenuList items={items} key={visit.id} location={location} scrollArea={scrollArea} cart={cart} note={visit.note}
            disabled={busy || !!visit.pending || closed || !accepting} quantity={quantity}
            refresh={loadMenu} refreshing={busy || !!visit.pending} />
        </section>}
        {tab === "cart" && !closed && (menu || visit.pending) && <Cart cart={cart} visit={visit} location={location}
          updateNote={note => updateVisit({ ...visit, note })} quantity={quantity} busy={busy} accepting={accepting}
          activeBill={activeBill} browse={browse} submit={submit} review={review} />}
        {tab === "order" && <>
          {trackingError && <p role="status" className="warning">Can’t update your order. Reconnecting…</p>}
          {checkingBill ? <p role="status">Checking your order…</p> : (!trackingError || bill) &&
            <Orders bill={bill} notice={notice} browse={browse} accepting={accepting} restart={() => {
              updateVisit(freshVisit()); setBill(null); setNotice(""); setError(""); showTab("menu");
              setMenu(null); setOpening(!location.requiresLocation && location.accepting !== false);
            }} />}
        </>}
        <section hidden={tab !== "more"} className="surface more-actions">
          <button onClick={() => setFeedbackOpen(true)} aria-haspopup="dialog">
            <Icon name="feedback" />{feedback.rating ? "Your feedback" : "Leave feedback"}
          </button>
          <button disabled={busy || !!visit.pending || opening} onClick={() => { showTab("menu"); void loadMenu(); }}>
            <Icon name="refresh" />Refresh menu
          </button>
          <button onClick={onScan} disabled={busy}><Icon name="scan" />Scan a different QR</button>
          {!installed && <><FullscreenButton labelled /><InstallMenu /></>}
        </section>
        {feedbackOpen && <FeedbackPanel location={location} feedback={feedback} onSaved={setFeedback} onClose={() => setFeedbackOpen(false)} />}
      </main>
    </div>
    {viewCart && <CartBar cart={cart} view={() => showTab("cart")} />}
    <Navigation tab={tab} showTab={showTab} count={closed ? 0 : cart.count} activeBill={activeBill} disabled={busy} />
  </>;
}
