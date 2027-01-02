import { useEffect, useRef, useState } from "react";
import { createClient } from "../../shared/staff-client.js";
import { newRequestId } from "../../shared/request-id.js";
import { recordOnce } from "./transactions.js";

export const client = createClient("restaurant-cashier-token", { devTunnelSession: true });
export const seatLabel = o => "Table " + o.table + " · Seat " + o.seat_number;
export const payable = o => o.status === "open" && o.rounds.length > 0 &&
  o.rounds.every(r => ["served", "cancelled"].includes(r.status));
export const submitted = o => o.rounds.some(r => r.status === "submitted");
export const dateTime = (value, zone) => new Date(value).toLocaleString(undefined, {
  timeZone: zone, dateStyle: "medium", timeStyle: "short",
});
export const amountLabel = o => o.status === "paid" ? "Paid" : o.status === "cancelled" ? "Cancelled" :
  submitted(o) ? "New" : o.payment_status === "partial" ? "Part paid" : payable(o) ? "Payable" : "In service";

async function all(path, signal) {
  const rows = new Map();
  for (let page = 1; ; page++) {
    const result = await client.request(path + page, { signal });
    for (const row of result.results) rows.set(row.id, row);
    if (!result.next) return [...rows.values()];
  }
}

async function readNotifications(after, through, signal) {
  const incoming = [];
  while (after < through) {
    const page = await client.request("events/?after=" + after, { signal });
    incoming.push(...page.results.filter(event => ["order_opened", "items_added", "transferred", "bill_requested"].includes(event.action)));
    after = page.next_after;
    if (!page.has_more) break;
  }
  return { after, incoming };
}

function mergeConfirmedOrder(order, confirmed) {
  const items = new Map(order.rounds.flatMap(round => round.items.map(item => [item.id, item])));
  return { ...order, ...confirmed, rounds: confirmed.rounds.map(round => ({
    ...round, items: round.items.map(item => ({ ...items.get(item.id), ...item })),
  })) };
}

function beep() {
  try {
    const ctx = new AudioContext();
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.frequency.value = 720;
    volume.gain.setValueAtTime(.09, ctx.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .22);
    tone.connect(volume).connect(ctx.destination);
    tone.start();
    tone.stop(ctx.currentTime + .23);
    tone.onended = () => ctx.close();
  } catch { /* The visual inbox remains available when audio is blocked. */ }
}

export function useRegister(sound) {
  const [snapshot, set] = useState(null);
  const [error, fail] = useState(null);
  const [notifications, notify] = useState([]);
  const cursor = useRef(null);
  const active = useRef(null);
  const [revision, bump] = useState(0);
  const refresh = () => {
    active.current?.abort();
    bump(n => n + 1);
  };

  function applyOrder(confirmed) {
    set(previous => previous && {
      ...previous,
      orders: previous.orders.flatMap(order => order.id !== confirmed.id ? [order] :
        confirmed.status === "open" ? [mergeConfirmedOrder(order, confirmed)] : []),
    });
    if (confirmed.status !== "open") {
      notify(old => old.filter(event => event.order_id !== confirmed.id));
    }
  }
  useEffect(() => {
    let timer, lastLoad = 0, lastPermissions = "", lastCursor = null, orders = [];
    let retryDelay = 5000;
    const controller = new AbortController();
    active.current = controller;
    const read = async () => {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(18000)]);
        const register = await client.request("register/", { signal });
        const activity = readNotifications(cursor.current ?? register.after, register.after, signal).catch(() => null);
        const permissions = JSON.stringify(register.permissions);
        if (permissions !== lastPermissions || register.after !== lastCursor || Date.now() - lastLoad >= 20000) {
          const [freshOrders, tables] = await Promise.all([
            all("orders/?status=open&page=", signal),
            register.permissions.view_tables ? all("tables/?page=", signal) : [],
          ]);
          if (signal.aborted) return;
          orders = freshOrders;
          const openIds = new Set(orders.map(order => order.id));
          set({ ...register, orders, tables, version: Date.now() });
          notify(old => old.filter(event => openIds.has(event.order_id)));
          lastLoad = Date.now();
          lastPermissions = permissions;
          lastCursor = register.after;
        }
        fail(null);
        retryDelay = 5000;
        const events = await activity;
        if (!events || signal.aborted) return;
        cursor.current = events.after;
        if (events.incoming.length) {
          const openIds = new Set(orders.map(order => order.id));
          const incoming = events.incoming.reverse().filter(event => openIds.has(event.order_id));
          notify(old => [...incoming, ...old].slice(0, 30));
          if (incoming.length && sound) beep();
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          fail(e);
          retryDelay = e.needsTunnelSignIn ? 5000 : 2000;
        }
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(read, retryDelay);
      }
    };
    const offline = () => fail(new Error("Offline. Changes and collections are paused."));
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    read();
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
    };
  }, [revision, sound]);
  return { snapshot, error: error?.message, needsTunnelSignIn: error?.needsTunnelSignIn, refresh, applyOrder, notifications, clear: () => notify([]) };
}

export function useActions(user, sync) {
  const prefix = "pos:unresolved:" + user.restaurant.id + ":" + user.id + ":";
  const readIds = () => Object.keys(localStorage).filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length));
  const [pending, setPending] = useState(readIds);
  const [busy, working] = useState(false);
  const running = useRef(false);
  const [notice, announce] = useState(null);
  const [receipt, preview] = useState(null);
  const [settlingVersion, freeze] = useState(null);
  useEffect(() => {
    const update = () => setPending(readIds());
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, [prefix]);

  async function act(task) {
    if (running.current || sync.error || !navigator.onLine) return;
    running.current = true;
    working(true);
    announce(null);
    try { return await task(); }
    catch (e) { announce({ error: true, message: e.message }); }
    finally {
      running.current = false;
      working(false);
      sync.refresh();
    }
  }
  const print = id => act(async () => {
    preview(await client.request("orders/" + id + "/receipt/", { method: "POST", signal: AbortSignal.timeout(15000) }));
  });
  const change = (path, method, payload, confirmation = "") => act(async () => {
    await client.request(path, { method, payload, signal: AbortSignal.timeout(15000) });
    // Keep the previous step locked until the refreshed staff bill arrives.
    freeze(sync.snapshot.version);
    if (confirmation) announce({ message: confirmation });
  });
  const changeRound = (orderId, roundId, status, reason) => act(async () => {
    const order = await client.request("orders/" + orderId + "/rounds/" + roundId + "/", {
      method: "PATCH", payload: { status, reason }, signal: AbortSignal.timeout(15000),
    });
    sync.applyOrder(order);
  });
  function itemsAdded(id) {
    freeze(sync.snapshot.version);
    announce({message:"Items added to bill #" + id + "."});
    sync.refresh();
  }
  const collect = data => act(async () => {
    if (readIds().length) throw new Error("Check the previous transaction first.");
    const id = newRequestId();
    try {
      freeze(sync.snapshot.version);
      await recordOnce(client.request, localStorage, prefix, id, data);
    } finally { setPending(readIds()); }
  });
  const refund = (id, payload) => act(async () => {
    try {
      const bill = await client.request("orders/" + id + "/refund/", {
        method: "POST", payload, signal: AbortSignal.timeout(15000),
      });
      freeze(sync.snapshot.version);
      return { bill };
    } catch (error) {
      return { error: error.message };
    }
  });
  const reconcile = (id, stop) => act(async () => {
    const result = await client.request("collections/" + id + "/", {
      method: stop ? "POST" : "GET", signal: AbortSignal.timeout(15000),
    });
    if (!["recorded", "stopped"].includes(result.state)) throw new Error("No result yet. Check again or stop this request before collecting again.");
    localStorage.removeItem(prefix + id);
    setPending(readIds());
    announce(result.state === "recorded"
      ? { message: "Confirmed transaction #" + result.id + ".", bill: result.payments[0]?.order }
      : { message: "Request stopped. Check the drawer or external provider before recording another payment." });
  });
  const saving = busy || settlingVersion === sync.snapshot?.version;
  return { busy: saving || Boolean(sync.error), saving, notice, announce, change, changeRound, itemsAdded, collect, refund, pending, reconcile, print, receipt, preview };
}
