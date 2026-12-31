import { useEffect, useState } from "react";
import { createClient } from "../../shared/staff-client.js";

export const client = createClient("restaurant-platform-token");
export function problem(error) {
  if (error.status === 401 || error.status === 403) return "Your session ended. Please sign in again.";
  if (error.status === 404) return "This record is unavailable. Refresh and try again.";
  if (error.status === 429) return "Too many attempts. Please wait before trying again.";
  if (error.status === 400 || error.status === 409) return error.message;
  return error.status ? "The server could not complete this request. Please try again." :
    "Unable to reach the platform. Check the connection and try again.";
}

/** @param {string} path @param {{signal?:AbortSignal, authenticated?:boolean, method?:string, payload?:unknown}} [options] */
export async function api(path, options={}) {
  try {
    const signal = AbortSignal.timeout(20000);
    return await client.request("main-admin/" + path, { ...options,
      signal: options.signal ? AbortSignal.any([options.signal,signal]) : signal });
  } catch (error) {
    if (error.status === 403 && options.authenticated !== false && !options.signal?.aborted) {
      client.save(null);
      window.dispatchEvent(new Event("platform-denied"));
    }
    throw error;
  }
}

export function useResource(path, version=0) {
  const [state, set] = useState(null);
  const [attempt, bump] = useState(0);
  const key = path + ":" + version + ":" + attempt;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api(path,{signal:controller.signal}).then(
      data => { if (!controller.signal.aborted) set({key,data}); },
      error => {
        if (controller.signal.aborted) return;
        set({key,error:problem(error)});
      });
    return () => controller.abort();
  }, [key,path]);
  return { ...(state?.key === key ? state : {}), retry: () => bump(n => n+1) };
}
