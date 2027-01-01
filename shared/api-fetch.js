// All four apps use explicit tokens or visit IDs. Never forward them on a redirect.
export function isDevTunnelPage() {
  const page = globalThis.location;
  return page?.protocol === "https:" && page.hostname.endsWith(".devtunnels.ms");
}

export function apiFetch(path, options = {}, { devTunnelSession = false } = {}) {
  const pathname = path.split("?", 1)[0];
  if (!/^\/api\/(?:[a-zA-Z0-9_-]+\/)+$/.test(pathname) || /[#\r\n]/.test(path)) {
    throw new TypeError("Invalid API route.");
  }
  const tunnel = devTunnelSession && isDevTunnelPage();
  return fetch(path, {
    ...options,
    mode: "same-origin",
    credentials: tunnel ? "same-origin" : "omit",
    redirect: tunnel ? "manual" : "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
}
