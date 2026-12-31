// All four apps use explicit tokens or visit IDs. Never forward them on a redirect.
export function apiFetch(path, options = {}) {
  const pathname = path.split("?", 1)[0];
  if (!/^\/api\/(?:[a-zA-Z0-9_-]+\/)+$/.test(pathname) || /[#\r\n]/.test(path)) {
    throw new TypeError("Invalid API route.");
  }
  return fetch(path, {
    ...options,
    mode: "same-origin",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
}
