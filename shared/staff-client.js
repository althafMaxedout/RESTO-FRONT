import { apiFetch, isDevTunnelPage } from "./api-fetch.js";
function describe(value) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(describe).join(" ");
  if (!value || typeof value !== "object") return "";
  if (value.detail) return describe(value.detail);
  return Object.entries(value).map(([key, detail]) =>
    key.replaceAll("_", " ") + " · " + describe(detail)).join(" ");
}

export function createClient(storageKey, { devTunnelSession = false } = {}) {
  let token = sessionStorage.getItem(storageKey);
  const listeners = new Set();

  function save(value) {
    token = value || null;
    if (token) sessionStorage.setItem(storageKey, token);
    else sessionStorage.removeItem(storageKey);
  }

  /**
   * @param {string} path
   * @param {{method?:string,payload?:unknown,signal?:AbortSignal,authenticated?:boolean}} [options]
   */
  async function request(path, { method = "GET", payload, signal, authenticated = true } = {}) {
    const headers = { Accept: "application/json" };
    const requestToken = authenticated && token;
    if (requestToken) headers.Authorization = "Token " + requestToken;
    if (payload !== undefined) headers["Content-Type"] = "application/json";
    let response, json, body;
    try {
      response = await apiFetch("/api/" + path, {
        method, signal, headers,
        body: payload === undefined ? undefined : JSON.stringify(payload),
      }, { devTunnelSession });
      json = response.headers.get("Content-Type")?.includes("application/json");
      body = json ? await response.json() : null;
    } catch (error) {
      if (signal?.aborted && signal.reason?.name === "TimeoutError") {
        throw Object.assign(new Error("The restaurant server took too long to respond. Try again."), { code: "connection" });
      }
      if (error.name === "AbortError") throw error;
      throw Object.assign(new Error("Unable to connect to the restaurant server."), { code: "connection" });
    }
    if (!response.ok) {
      if (devTunnelSession && isDevTunnelPage() &&
          (response.type === "opaqueredirect" || (response.status === 401 && !json))) {
        throw Object.assign(new Error("Reconnect to the private VS Code link to continue."), { code: "connection", needsTunnelSignIn: true });
      }
      if (response.status === 401 && requestToken && token === requestToken) {
        save(null);
        listeners.forEach(listener => listener("Your session ended. Sign in again."));
      }
      throw Object.assign(new Error(describe(body) || "The server returned HTTP " + response.status + "."),
        { status: response.status });
    }
    if (response.status !== 204 && !json) throw new Error("The API returned an unexpected response.");
    return body;
  }

  return {
    request, save,
    hasSession: () => Boolean(token),
    onExpired(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
