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
  const [error, fail] = useState("");
  const [notifications, notify] = useState([]);
  const cursor = useRef(null);
  const [revision, bump] = useState(0);
  const refresh = () => bump(n => n + 1);
  useEffect(() => {
    let timer, lastLoad = 0, lastPermissions = "";
    const controller = new AbortController();
    const read = async () => {
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(18000)]);
        const register = await client.request("register/", { signal });
        const incoming = [];
        let after = cursor.current ?? register.after;
        while (after < register.after) {
          const page = await client.request("events/?after=" + after, { signal });
          incoming.push(...page.results.filter(e => ["order_opened", "items_added", "transferred"].includes(e.action)));
          after = page.next_after;
          if (!page.has_more) break;
        }
        const permissions = JSON.stringify(register.permissions);
        if (permissions !== lastPermissions || after !== cursor.current || Date.now() - lastLoad >= 20000) {
          const [orders, tables] = await Promise.all([
            all("orders/?status=open&page=", signal),
            register.permissions.view_tables ? all("tables/?page=", signal) : [],
          ]);
          if (signal.aborted) return;
          const openOrderIds = new Set(orders.map(order => order.id));
          const newNotifications = incoming.reverse().filter(event => openOrderIds.has(event.order_id));
          set({ ...register, orders, tables, version: Date.now() });
          notify(old => [...newNotifications, ...old.filter(event => openOrderIds.has(event.order_id))].slice(0, 30));
          if (newNotifications.length && sound) beep();
          lastLoad = Date.now();
          lastPermissions = permissions;
        }
        if (signal.aborted) return;
        cursor.current = after;
        fail("");
      } catch (e) {
        if (!controller.signal.aborted) fail(e.message || "Server unavailable.");
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(read, 5000);
      }
    };
    const offline = () => fail("Offline. Changes and collections are paused.");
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
  return { snapshot, error, refresh, notifications, clear: () => notify([]) };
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
  return { busy: saving || Boolean(sync.error), saving, notice, announce, change, itemsAdded, collect, refund, pending, reconcile, print, receipt, preview };
}
