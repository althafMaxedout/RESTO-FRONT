import assert from 'node:assert/strict'
import test from 'node:test'
import { installMenuGestures, menuEntry } from '../src/menu-device.js'

test('the verified seat survives reload but a new tab or a new QR never reuses it', () => {
  const current = crypto.randomUUID()
  const next = crypto.randomUUID()
  const address = new URL('https://menu.example/')
  const entry = { menuSeat: current }
  assert.deepEqual(menuEntry(address, entry), { code: current })
  assert.equal(menuEntry(address, null), null)
  assert.equal(menuEntry(address, { menuSeat: 'invalid' }), null)
  assert.equal(menuEntry(new URL('?launch=app', address), entry), null)
  assert.equal(menuEntry(new URL('?code=invalid', address), entry), null)
  assert.deepEqual(menuEntry(new URL('?code=' + next, address), entry), { code: next })
})

test('block pinch and accidental text selection while preserving scrolling and editing', () => {
  const handlers = new Map()
  const cleanup = installMenuGestures({
    addEventListener: (type, fn) => handlers.set(type, fn),
    removeEventListener: type => handlers.delete(type),
  })
  function blocked(type, count = 1, editable = false) {
    let prevented = false
    handlers.get(type)({ cancelable: true, preventDefault: () => { prevented = true },
      touches: { length: count }, target: { closest: () => editable } })
    return prevented
  }
  assert.equal(blocked('touchmove'), false)
  assert.equal(blocked('touchmove', 2), true)
  assert.equal(blocked('gesturestart'), true)
  assert.equal(blocked('gesturechange'), true)
  assert.equal(blocked('selectstart'), true)
  assert.equal(blocked('selectstart', 1, true), false)
  assert.equal(blocked('dragstart'), true)
  cleanup()
  assert.equal(handlers.size, 0)
})
