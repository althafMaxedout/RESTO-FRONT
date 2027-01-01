// ASSETS and VERSION are injected at build time. No runtime caching.
const cacheName = "cashier-shell-" + VERSION;
const assets = new Set(ASSETS);
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assets])));
});
self.addEventListener("message", event => {
  if (event.data === "activate") event.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith("cashier-shell-") && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || request.headers.has("Authorization") || url.origin !== self.location.origin ||
      url.pathname.startsWith("/api/") || url.search) return;
  // Let the tunnel authorize the page before showing the cached cashier shell.
  if (request.mode === "navigate" && url.hostname.endsWith(".devtunnels.ms")) return;
  const asset = url.pathname === "/" ? "/index.html" : url.pathname;
  if (!assets.has(asset)) return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(asset)).then(hit => hit || fetch(request)));
});
