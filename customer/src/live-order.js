import { apiFetch } from "../../shared/api-fetch.js";
import { newVisitId } from "./feedback.js";

const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function freshVisit() {
  return { id: newVisitId(), cart: {}, note: "", pending: null };
}

export function loadVisit(key) {
  try {
    const previous = JSON.parse(sessionStorage.getItem(key));
    if (validId.test(previous?.id) && previous.cart && typeof previous.cart === "object" &&
        !Array.isArray(previous.cart) && typeof previous.note === "string" &&
        Object.values(previous.cart).every(n => Number.isInteger(n) && n > 0 && n <= 99)) return previous;
  } catch {
    // Continue in this tab if the browser restricts storage access.
  }
  return freshVisit();
}

export function saveVisit(key, data) {
  try { sessionStorage.setItem(key, JSON.stringify(data)); } catch {
    // The in-memory visit remains usable until the page closes.
  }
}

export function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Open this menu over HTTPS to share your location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(position => resolve({
      latitude: position.coords.latitude.toFixed(8),
      longitude: position.coords.longitude.toFixed(8),
    }), error => reject(new Error(error.code === 1
      ? "Allow location access to load the menu and place orders."
      : "Your location was unavailable. Try again from the restaurant.")), {
      enableHighAccuracy: true, timeout: 15000, maximumAge: 10000,
    });
  });
}

// Only the read-only GET products route is used when opening the menu.
export function readMenuProducts(code, visitId, signal) {
  return seatRequest(code, { suffix: "products/", visitId, signal });
}

/**
 * @param {string} code
 * @param {{suffix?: string, visitId?: string, payload?: object, signal?: AbortSignal, allowMissing?: boolean}} [options]
 */
export async function seatRequest(code, { suffix = "", visitId, payload, signal, allowMissing = false } = {}) {
  const headers = { Accept: "application/json" };
  if (visitId) headers["X-Visit-ID"] = visitId;
  if (payload !== undefined) headers["Content-Type"] = "application/json";
  let response;
  try {
    const timeout = AbortSignal.timeout?.(15000);
    const requestSignal = signal && timeout && AbortSignal.any ? AbortSignal.any([signal, timeout]) : signal || timeout;
    response = await apiFetch("/api/menu/" + code + "/" + suffix, {
      method: payload === undefined ? "GET" : "POST", headers,
      body: payload === undefined ? undefined : JSON.stringify(payload),
      signal: requestSignal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("The restaurant server is unavailable. Try again shortly.");
  }
  if (allowMissing && response.status === 404) return null;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = response.status >= 500
      ? "The restaurant server is unavailable. Try again shortly."
      : "The restaurant could not confirm the request.";
    const error = new Error(typeof data?.detail === "string" ? data.detail : (typeof data?.[0] === "string" ? data[0] : (typeof data?.items === "string" ? data.items : data?.items?.[0]) || message));
    throw Object.assign(error, { status: response.status });
  }
  if (data === null) throw new Error("The restaurant returned an unexpected response.");
  return data;
}
