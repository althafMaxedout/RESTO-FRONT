import { seatRequest } from './live-order.js'

const seatCode = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

// The scanner selects a seat inside this app.
export function readMenuCode(value, origin) {
  let url
  let current
  try {
    url = new URL(value)
    current = new URL(origin)
  } catch {
    return null
  }
  if (url.username || url.password || url.protocol !== current.protocol) return null

  const localPair = loopbackHosts.has(url.hostname) && loopbackHosts.has(current.hostname)
  if (url.origin !== current.origin && !localPair) return null

  // Older Django downloads linked to the menu API, often on a different
  // loopback port. Extract only the ID. resolveSeat always uses our own API.
  if (url.pathname !== '/') {
    const match = /^\/api\/menu\/([^/]+)\/$/.exec(url.pathname)
    if (!match || url.search || url.hash || !seatCode.test(match[1])) return null
    return { code: match[1].toLowerCase() }
  }

  if (url.port !== current.port) return null
  const codes = url.searchParams.getAll('code')
  if (codes.length !== 1 || !seatCode.test(codes[0])) return null
  return { code: codes[0].toLowerCase() }
}

export async function resolveSeat(code, signal) {
  let seat
  try {
    seat = await seatRequest(code, { signal })
  } catch (error) {
    if (error.status === 404) throw new Error('This table QR is unavailable. Scan the QR on your table again.')
    throw error
  }
  if (Array.isArray(seat.seats) && seat.seats.every(row => seatCode.test(row.code))) return seat
  const { table, seat_number, restaurant } = seat
  if (!Number.isInteger(table) || table < 1 || table > 999 ||
      !Number.isInteger(seat_number) || seat_number < 1 || seat_number > 100 ||
      typeof restaurant !== 'string' || !restaurant.trim()) {
    throw new Error('The restaurant returned invalid seat details. Try scanning again.')
  }
  return {
    table: String(table).padStart(2, '0'),
    seat: String(seat_number).padStart(2, '0'),
    restaurant,
    currency: seat.currency,
    appearance: seat.appearance,
    ...(seat.accepting_orders === false ? { accepting: false } : {}),
    ...(seat.allow_additional === false ? { additional: false } : {}),
    requiresLocation: seat.requires_location !== false,
    ...(seat.max_quantity ? { maxQuantity: seat.max_quantity } : {}),
    ...(seat.instructions === false ? { instructions: false } : {}),
    code,
    storageKey: 'chai-menu-v1-' + code,
  }
}
