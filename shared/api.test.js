import assert from "node:assert/strict";
import test from "node:test";
import { apiFetch } from "./api-fetch.js";
import { apiOrigin } from "./api-origin.js";
import { createClient } from "./staff-client.js";

test("accepts local Django and HTTPS origins only", () => {
  assert.equal(apiOrigin(), "http://127.0.0.1:8000");
  assert.equal(apiOrigin("http://[::1]:8000/"), "http://[::1]:8000");
  assert.equal(apiOrigin("https://api.example/"), "https://api.example");
  for (const value of ["", "http://api.example", "https://user@api.example",
    "https://api.example/api/", "https://api.example?next=x", "https://api.example#fragment",
    "https://api.example:", "https://api.example:0", "file:///api"]) {
    assert.throws(() => apiOrigin(value), /DJANGO_API_ORIGIN/);
  }
});

test("all API requests use the same browser policy and preserve app headers", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  for (const path of ["/api/main-admin/me/", "/api/reports/overview/", "/api/orders/?page=2", "/api/menu/seat/"]) {
    const headers = { Accept: "application/json" };
    await apiFetch(path, { headers, credentials: "include", redirect: "follow", mode: "cors" });
    const [url, options] = mock.mock.calls.at(-1).arguments;
    assert.equal(url, path);
    assert.equal(options.headers, headers);
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.mode, "same-origin");
    assert.equal(options.cache, "no-store");
    assert.equal(options.referrerPolicy, "no-referrer");
  }
  for (const path of ["https://other.example/api/", "//other.example/", "/admin/", "/api/../admin/"]) {
    assert.throws(() => apiFetch(path), /Invalid API route/);
  }
  assert.equal(mock.mock.callCount(), 4);
});

test("a stale response cannot sign out a newer session or another app", async t => {
  const storage = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete globalThis.sessionStorage;
  });
  const cashier = createClient("cashier");
  const platform = createClient("platform");
  platform.save("independent");
  cashier.save("previous");
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json(
    {detail: "Expired"}, { status: 401 }));
  const first = cashier.request("me/");
  cashier.save("current");
  await assert.rejects(first, /Expired/);
  assert.equal(cashier.hasSession(), true);
  await assert.rejects(cashier.request("me/"), /Expired/);
  assert.equal(cashier.hasSession(), false);
  assert.equal(platform.hasSession(), true);
  await assert.rejects(platform.request("main-admin/login/", { authenticated: false, method: "POST" }));
  assert.equal(mock.mock.calls.at(-1).arguments[1].headers.Authorization, undefined);
});

test("an opted-in cashier can carry the private tunnel cookie on the same origin only", async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "location");
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "location", original);
    else delete globalThis.location;
  });
  const setLocation = url => Object.defineProperty(globalThis, "location", {
    configurable: true, value: new URL(url),
  });
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  setLocation("https://cashier-check.inc1.devtunnels.ms/");
  await apiFetch("/api/auth/login/", {}, { devTunnelSession: true });
  const [, tunnelOptions] = mock.mock.calls.at(-1).arguments;
  assert.equal(tunnelOptions.credentials, "same-origin");
  assert.equal(tunnelOptions.mode, "same-origin");
  assert.equal(tunnelOptions.redirect, "manual");

  await apiFetch("/api/auth/login/");
  assert.equal(mock.mock.calls.at(-1).arguments[1].credentials, "omit");
  for (const site of ["http://cashier-check.inc1.devtunnels.ms/", "https://devtunnels.ms.example/", "http://localhost:5175/"]) {
    setLocation(site);
    await apiFetch("/api/auth/login/", {}, { devTunnelSession: true });
    assert.equal(mock.mock.calls.at(-1).arguments[1].credentials, "omit");
  }
});
