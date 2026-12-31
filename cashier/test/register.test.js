import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { recordOnce } from "../src/transactions.js";

const body = { bills: [{ order_id: 42 }] };
function journal() {
  const map = new Map();
  return { setItem: (id,state) => map.set(id,state), removeItem: id => map.delete(id), map };
}

test("a network interruption leaves only an opaque lookup ID and never retries", async () => {
  for (const result of [new TypeError(), { status: 502 }, null, [], [{ id: 8, status: "paid" }]]) {
    let sends = 0;
    const storage = journal();
    const request = async () => {
      sends++;
      if (result && !Array.isArray(result)) throw result;
      return result;
    };
    await assert.rejects(recordOnce(request, storage, "pending:", "key", body), /outcome unknown/);
    assert.equal(sends, 1);
    assert.deepEqual([...storage.map], [["pending:key","pending"]]);
  }
});

test("confirmed and explicitly rejected transactions clear the pending ID", async () => {
  const storage = journal();
  const send = async (path, options) => {
    assert.equal(path, "collections/");
    assert.equal(options.payload.request_id, "one");
    assert.equal(storage.map.size, 1);
    return [{ id: 42, status: "open" }];
  };
  await recordOnce(send, storage, "", "one", body);
  assert.equal(storage.map.size, 0);
  await assert.rejects(recordOnce(async () => { throw Object.assign(new Error("Stale"), { status: 409 }); },
    storage, "", "two", body), /Stale/);
  assert.equal(storage.map.size, 0);
});

test("service worker handles only static GETs and never queues financial actions", () => {
  const listeners = {};
  const origin = "https://cashier.test";
  runInNewContext(readFileSync(new URL("../sw-template.js", import.meta.url),"utf8"), {
    self: { location: { origin }, addEventListener: (kind, fn) => { listeners[kind] = fn; } },
    VERSION: "test", ASSETS: ["/index.html","/assets/a.js"], URL,
    caches: { open: async () => ({ match: async () => "static" }) },
  });
  function handles(path,method="GET",headers={}) {
    let handled = false;
    listeners.fetch({ request: new Request(origin + path, { method, headers }), respondWith() { handled = true; } });
    return handled;
  }
  assert.equal(handles("/"),true);
  assert.equal(handles("/assets/a.js"),true);
  assert.equal(handles("/api/payments/"),false);
  assert.equal(handles("/api/collections/","POST"),false);
  assert.equal(handles("/index.html","GET",{Authorization:"private"}),false);
  assert.equal(handles("/?private=1"),false);
  assert.equal(listeners.sync,undefined);
});
