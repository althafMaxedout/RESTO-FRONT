import { apiFetch } from "../../shared/api-fetch.js";
const tokenKey = "restaurant-admin-token";

let token = sessionStorage.getItem(tokenKey);

export function setToken(value) {
  token = value;
  if (value) sessionStorage.setItem(tokenKey, value);
  else sessionStorage.removeItem(tokenKey);
}

export function hasToken() {
  return Boolean(token);
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function errorMessage(error) {
  return error instanceof TypeError ? "Could not reach the restaurant server. Try again." : error.message;
}

function describeError(body) {
  if (typeof body === "string") return body;
  if (Array.isArray(body)) return body.map(describeError).join(" ");
  if (!body || typeof body !== "object") return "";
  if (body.detail) return describeError(body.detail);
  return Object.entries(body).map(([key, value]) => {
    const message = describeError(value);
    return key === "non_field_errors" || !message
      ? message
      : `${key.replaceAll("_", " ")} · ${message}`;
  }).filter(Boolean).join(" ");
}

export async function api(path, { method = "GET", payload, signal, image = false, useToken = true } = {}) {
  const headers = { Accept: image ? "image/png" : "application/json" };
  if (useToken && token) headers.Authorization = `Token ${token}`;
  if (payload !== undefined && !(payload instanceof FormData)) headers["Content-Type"] = "application/json";
  const response = await apiFetch(`/api/${path}`, {
    method,
    headers,
    signal,
    body: payload instanceof FormData ? payload : JSON.stringify(payload),
  });
  if (!response.ok) {
    const responseIsJson = response.headers.get("Content-Type")?.includes("application/json");
    const detail = responseIsJson ? describeError(await response.json().catch(() => null)) : "";
    throw new ApiError(detail || `The request failed (HTTP ${response.status}).`, response.status);
  }
  if (response.status === 204) return null;
  if (image) {
    if (!response.headers.get("Content-Type")?.startsWith("image/png")) {
      throw new Error("The server returned an unexpected file format.");
    }
    return response.blob();
  }
  return response.json();
}
