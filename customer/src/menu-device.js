import { readMenuCode } from './seat.js'

// A verified code belongs to this history entry only. A new visit to / starts at the scanner.
export function menuEntry(url, state) {
  if (url.search || url.hash || url.pathname !== '/') return readMenuCode(url.href, url.origin)
  const code = state?.menuSeat
  return typeof code === 'string' ? readMenuCode(url.origin + '/?code=' + encodeURIComponent(code), url.origin) : null
}

export function rememberSeat(code) {
  try {
    history.replaceState({ ...history.state, menuSeat: code }, '', location.pathname)
  } catch {
    // Restricted in-app browsers may disable history updates. The menu still works.
  }
}

export function installMenuGestures(target) {
  function prevent(event) {
    if (event.cancelable) event.preventDefault()
  }
  function multiTouch(event) {
    if (event.touches.length > 1) prevent(event)
  }
  function guardText(event) {
    if (!event.target.closest?.('input, textarea, [contenteditable="true"]')) prevent(event)
  }
  const handlers = {
    gesturestart: prevent, gesturechange: prevent, touchmove: multiTouch,
    selectstart: guardText, dragstart: guardText,
  }
  for (const [type, fn] of Object.entries(handlers)) {
    target.addEventListener(type, fn, { passive: false, capture: true })
  }
  return () => {
    for (const [type, fn] of Object.entries(handlers)) target.removeEventListener(type, fn, true)
  }
}

export function canExpand() {
  const root = document.documentElement
  return Boolean((document.fullscreenEnabled && root.requestFullscreen)
    || (document.webkitFullscreenEnabled && root.webkitRequestFullscreen))
}

export function offerMobileFullscreen(installed) {
  return !installed && !document.fullscreenElement && !document.webkitFullscreenElement
    && window.matchMedia('(pointer: coarse)').matches && canExpand()
}

export async function expandMenu() {
  const root = document.documentElement
  if (document.fullscreenEnabled && root.requestFullscreen) {
    return root.requestFullscreen({ navigationUI: 'hide' })
  }
  if (document.webkitFullscreenEnabled && root.webkitRequestFullscreen) return root.webkitRequestFullscreen()
  throw new Error('Full screen unavailable')
}
