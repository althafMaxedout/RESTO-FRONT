import test from 'node:test'
import assert from 'node:assert/strict'
import { menuStyle, themes } from '../../shared/menu-theme.js'
import { resolveSeat } from '../src/seat.js'
import { readMenuProducts } from '../src/live-order.js'

test('opening a default menu only reads the products endpoint', async t => {
  const request = t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url, '/api/menu/seat/products/')
    assert.equal(options.method, 'GET')
    assert.equal(options.body, undefined)
    assert.equal(options.headers['X-Visit-ID'], 'visit')
    return Response.json([])
  })
  assert.deepEqual(await readMenuProducts('seat', 'visit'), [])
  assert.equal(request.mock.callCount(), 1)
})

test('menu styles keep custom accents legible on light and dark surfaces', () => {
  const light = menuStyle({ theme: 'forest', accent: '#ffffff' })
  const dark = menuStyle({ theme: 'midnight', accent: '#000000' })
  assert.equal(light['--on-primary'], '#000000')
  assert.equal(dark['--on-primary'], '#ffffff')
  assert.equal(light['--forest'], light['--ink'])
  assert.equal(dark['--forest'], dark['--ink'])
  assert.deepEqual(menuStyle({ theme: 'unknown', accent: 'url(x)', font: 'invalid' }), menuStyle())
  for (const theme of Object.keys(themes)) assert.equal(menuStyle({ theme })['--primary'], themes[theme].accent)
})

test('verified seats and tables retain the appearance sent by Django', async t => {
  const appearance = { theme: 'clay', title: 'Lunch', layout: 'list' }
  const info = { restaurant: 'Cafe', table: 1, appearance }
  const request = t.mock.method(globalThis, 'fetch', () => Response.json({ ...info, seat_number: 2 }))
  assert.deepEqual((await resolveSeat('seat')).appearance, appearance)
  request.mock.mockImplementation(() => Response.json({ ...info, seats: [] }))
  assert.deepEqual((await resolveSeat('table')).appearance, appearance)
})
