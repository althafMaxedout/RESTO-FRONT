import { apiFetch } from "../../shared/api-fetch.js";
const keyFor = location => location.storageKey + '-feedback'
const visitPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

import { newRequestId as newVisitId } from "../../shared/request-id.js"
export { newVisitId }

function readSaved(location) {
  try {
    return JSON.parse(sessionStorage.getItem(keyFor(location)))
  } catch {
    return null
  }
}

function remember(location, entry) {
  try {
    sessionStorage.setItem(keyFor(location), JSON.stringify(entry))
  } catch {
    // The acknowledged feedback remains available in the current page.
  }
  return entry
}

export function loadFeedback(location) {
  const saved = readSaved(location)
  const validVisit = visitPattern.test(saved?.visitId)
  if (Number.isInteger(saved?.rating) && saved.rating >= 1 && saved.rating <= 5 &&
      typeof saved.comment === 'string' && saved.comment.length <= 500 &&
      validVisit) return saved
  const visitId = validVisit ? saved.visitId : newVisitId()
  return { rating: 0, comment: '', visitId }
}

export async function saveFeedback(location, { visitId, rating, comment }) {
  const entry = { rating, comment: comment.trim() }
  // A lost response can follow a successful write. Keep the visit for a retry
  // after reload without marking the new rating or comment as accepted.
  if (readSaved(location)?.visitId !== visitId) remember(location, { visitId })
  const response = await apiFetch(`/api/menu/${location.code}/feedback/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Visit-ID': visitId },
    body: JSON.stringify(entry),
    signal: AbortSignal.timeout?.(15000),
  })
  if (!response.ok || (await response.json()).rating !== rating) {
    throw new Error('Feedback was not confirmed')
  }
  return remember(location, { ...entry, visitId })
}
