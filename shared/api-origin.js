const loopback = new Set(["127.0.0.1", "localhost", "[::1]"]);

export function apiOrigin(value = "http://127.0.0.1:8000") {
  const target = URL.canParse(value) ? new URL(value) : null;
  if (!target || !/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(value) || target.port === "0" || /:\/?$/.test(value) ||
      (target.protocol === "http:" && !loopback.has(target.hostname))) {
    throw new Error("Set DJANGO_API_ORIGIN to an HTTPS origin or a local loopback HTTP origin.");
  }
  return target.origin;
}
