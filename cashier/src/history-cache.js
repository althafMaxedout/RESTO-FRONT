import { client } from "./register.js";

export const firstHistoryPage = { query: "", page: 1 };

export const historyStatuses = [
  ["all", "All statuses"], ["paid", "Paid"], ["partial", "Part paid"],
  ["cancelled", "Cancelled"], ["refunded", "Refunded"],
];

export function historyPath({ page, query }) {
  const params = new URLSearchParams(query);
  params.set("page", String(page));
  params.set("history", params.get("status") || "all");
  params.delete("status");
  params.sort();
  return "orders/?" + params;
}

export function createHistoryCache() {
  const pages = new Map();
  const pending = new Map();

  function read(path, version) {
    const current = pending.get(path);
    if (current && current.version === version) return current.promise;
    current?.controller.abort();

    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    const promise = client.request(path, { signal })
      .then(rows => {
        if (signal.aborted) throw signal.reason;
        pages.delete(path);
        pages.set(path, rows);
        if (pages.size > 10) pages.delete(pages.keys().next().value);
        return rows;
      })
      .catch(error => {
        if (!controller.signal.aborted && (error.status === 401 || error.status === 403)) pages.clear();
        throw error;
      })
      .finally(() => {
        if (pending.get(path)?.controller === controller) pending.delete(path);
      });
    pending.set(path, { version, controller, promise });
    return promise;
  }

  function clear() {
    for (const { controller } of pending.values()) controller.abort();
    pending.clear();
    pages.clear();
  }

  return { get: path => pages.get(path), read, clear };
}
