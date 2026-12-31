import test from 'node:test'
import assert from 'node:assert/strict'
import { loadFeedback, saveFeedback } from '../src/feedback.js'

const code = 'b5d73c36-e90a-4bb4-b1b7-fb65a80860b8'

function useTab(t) {
  const data = new Map()
  globalThis.sessionStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
  t.after(() => { delete globalThis.sessionStorage })
}

test('a lost response keeps the private visit for retry without saving unconfirmed text', async t => {
  useTab(t)
  const seat = { code, storageKey: 'verified-seat' }
  const first = loadFeedback(seat)
  t.mock.method(globalThis, 'fetch', () => { throw new TypeError('Connection lost') })
  await assert.rejects(saveFeedback(seat, { ...first, rating: 5, comment: 'New' }))
  assert.deepEqual(loadFeedback(seat), first)
})

test('a corrupt visit ID cannot prevent the next guest from submitting', t => {
  useTab(t)
  const seat = { code, storageKey: 'verified-seat' }
  sessionStorage.setItem('verified-seat-feedback', JSON.stringify({ visitId: 'bad', rating: 1, comment: 'Old' }))
  const fresh = loadFeedback(seat)
  assert.equal(fresh.rating, 0)
  assert.equal(fresh.comment, '')
  assert.match(fresh.visitId, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i)
})

test('the same visit can update feedback and a failed send preserves the previous entry', async t => {
  useTab(t)
  const seat = { code, storageKey: 'verified-seat' }
  const first = loadFeedback(seat)
  const request = t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url, `/api/menu/${code}/feedback/`)
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['X-Visit-ID'], first.visitId)
    return Response.json(JSON.parse(options.body))
  })
  await saveFeedback(seat, { ...first, rating: 5, comment: 'Great' })
  const updated = await saveFeedback(seat, { ...loadFeedback(seat), rating: 4, comment: '' })
  assert.equal(updated.rating, 4)
  assert.equal(updated.comment, '')
  request.mock.mockImplementation(() => new Response(null, { status: 503 }))
  await assert.rejects(saveFeedback(seat, { ...updated, rating: 3 }))
  assert.deepEqual(loadFeedback(seat), updated)
})
