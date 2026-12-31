// Only an opaque request ID survives a refresh. Never store payment bodies or replay writes.
export async function recordOnce(request, storage, prefix, id, data) {
  const key = prefix + id;
  storage.setItem(key, "pending");
  try {
    const result = await request("collections/", {
      method: "POST", payload: { ...data, request_id: id }, signal: AbortSignal.timeout(20000),
    });
    if (!Array.isArray(result) || result.length !== data.bills.length ||
        !data.bills.every(b => result.some(o => o.id === b.order_id && ["paid", "open"].includes(o.status)))) {
      throw new Error("Missing confirmation");
    }
    storage.removeItem(key);
    return result;
  } catch (e) {
    if ([400, 401, 403, 404, 409, 422].includes(e.status)) {
      storage.removeItem(key);
      throw e;
    }
    throw new Error("Payment outcome unknown. Check the transaction before collecting again.");
  }
}
