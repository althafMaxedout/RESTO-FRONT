import test from 'node:test'
import assert from 'node:assert/strict'
import { readMenuCode, resolveSeat } from '../src/seat.js'

const origin = 'https://menu.example'
const code = 'b5d73c36-e90a-4bb4-b1b7-fb65a80860b8'

test('the scanner accepts only this menu’s seat codes', () => {
  assert.deepEqual(readMenuCode(origin + '/?code=' + code.toUpperCase(), origin), { code })
  for (const link of [
    origin + '/',
    origin + '/?table=5&seat=2',
    origin + '/?code=invalid',
    origin + '/?code=' + code + '&code=' + code,
    origin + '/other?code=' + code,
    'https://other.example/?code=' + code,
    'not a URL',
  ]) assert.equal(readMenuCode(link, origin), null)
})

test('locally generated seat QRs work from either loopback address on the same port', () => {
  const localhost = 'http://localhost:5173'
  const ipv4 = 'http://127.0.0.1:5173'
  const ipv6 = 'http://[::1]:5173'
  const query = '/?code=' + code

  assert.deepEqual(readMenuCode(ipv4 + query, localhost), { code })
  assert.deepEqual(readMenuCode(localhost + query, ipv4), { code })
  assert.deepEqual(readMenuCode(ipv6 + query, localhost), { code })
  assert.equal(readMenuCode('http://127.0.0.1:8000' + query, localhost), null)
  assert.equal(readMenuCode('https://127.0.0.1:5173' + query, localhost), null)
  assert.equal(readMenuCode('http://menu.example:5173' + query, localhost), null)
  assert.equal(readMenuCode(ipv4 + query, origin), null)
})

test('older Django QR photos select the code without following the API link', async t => {
  const menu = 'http://127.0.0.1:5173'
  const path = '/api/menu/' + code + '/'
  assert.deepEqual(readMenuCode(origin + path, origin), { code })
  const selected = readMenuCode('http://localhost:8000' + path, menu)
  assert.deepEqual(selected, { code })
  t.mock.method(globalThis, 'fetch', url => {
    assert.equal(url, path)
    return Response.json({ restaurant: 'Restaurant', table: 1, seat_number: 2 })
  })
  assert.equal((await resolveSeat(selected.code)).code, code)
})

test('API QR compatibility rejects unrelated hosts, paths and ambiguous codes', () => {
  const menu = 'http://localhost:5173'
  const api = 'http://127.0.0.1:8000'
  const path = '/api/menu/' + code + '/'
  for (const link of [
    'http://other.example' + path,
    'http://user@localhost:8000' + path,
    'https://localhost:8000' + path,
    api + '/api/menu/invalid/',
    api + path + 'order/',
    api + path + '?code=' + code,
    api + path + '#other',
  ]) assert.equal(readMenuCode(link, menu), null)
  assert.equal(readMenuCode('https://other.example' + path, origin), null)
  assert.equal(readMenuCode('https://localhost:8000' + path, origin), null)
})

test('the table, seat and restaurant come from Django', async t => {
  const link = origin + '/?code=' + code + '&table=3&seat=1'
  const selected = readMenuCode(link, origin)
  t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url, '/api/menu/' + selected.code + '/')
    assert.equal(options.method, 'GET')
    return Response.json({ restaurant: 'Restaurant', table: 5, seat_number: 2, requires_location: false, currency: 'EUR' })
  })
  const location = await resolveSeat(selected.code)
  assert.equal(location.table, '05')
  assert.equal(location.seat, '02')
  assert.equal(location.restaurant, 'Restaurant')
  assert.equal(location.requiresLocation, false)
  assert.equal(location.currency, 'EUR')
})

test('a missing seat or unavailable API fails verification', async t => {
  const request = t.mock.method(globalThis, 'fetch', () => new Response(null, { status: 404 }))
  await assert.rejects(resolveSeat(code), /seat QR is unavailable/i)
  request.mock.mockImplementation(() => new Response(null, { status: 502 }))
  await assert.rejects(resolveSeat(code), /restaurant server is unavailable/i)
  request.mock.mockImplementation(() => { throw new TypeError('Failed to fetch') })
  await assert.rejects(resolveSeat(code), /restaurant server is unavailable/i)
  request.mock.mockImplementation(() => Response.json({ table: 0, seat_number: 2, restaurant: 'Restaurant' }))
  await assert.rejects(resolveSeat(code), /invalid seat details/i)
})
