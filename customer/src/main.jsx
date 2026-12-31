/// <reference path="./browser.d.ts" />
import { StrictMode, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CurrencyProvider } from "../../shared/Currency.jsx";
import '@fontsource-variable/geist'
import { imagePath, menuStyle } from '../../shared/menu-theme.js'
import LiveMenu from './LiveMenu.jsx'
import SeatScanner from './SeatScanner.jsx'
import { resolveSeat } from './seat.js'
import { expandMenu, installMenuGestures, menuEntry, offerMobileFullscreen, rememberSeat } from './menu-device.js'

const params = new URLSearchParams(window.location.search)
const installed = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches
  || window.navigator.standalone === true

function VerifiedMenu({ code, onScan, onChoose }) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    resolveSeat(code, request.signal).then(location => {
      if (!request.signal.aborted) setResult({ location })
    }).catch(error => {
      if (!request.signal.aborted) setResult({ error: error.message })
    })
    return () => request.abort()
  }, [code, attempt])

  const location = result?.location
  useEffect(() => {
    if (!location) return
    rememberSeat(code)
    const { restaurant, appearance } = location
    const title = document.title
    /** @type {HTMLLinkElement} */
    const icon = document.querySelector('link[rel="icon"]')
    /** @type {HTMLMetaElement} */
    const tint = document.querySelector('meta[name="theme-color"]')
    const previous = { icon: icon.href, tint: tint.content }
    document.title = (appearance?.title || 'Menu') + ' · ' + restaurant
    if (appearance?.logo) icon.href = imagePath(appearance.logo)
    tint.content = menuStyle(appearance)['--paper']
    return () => {
      document.title = title
      icon.href = previous.icon
      tint.content = previous.tint
    }
  }, [code, location])

  if (location) {
    const { restaurant, table, seats, appearance } = location
    const expandOnChoice = seats && offerMobileFullscreen(installed)
    return <div className="customer-menu" data-layout={appearance?.layout} data-theme={appearance?.theme} style={menuStyle(appearance)}>
      {seats ? <main className="empty table-picker">
        {appearance?.logo && <img src={imagePath(appearance.logo)} alt="" width="80" height="80" />}
        <h1>{restaurant}</h1><p>Table {table} · Choose your seat</p>
        {expandOnChoice && <p className="small">Choosing a seat opens the menu in full screen.</p>}
        <div className="table-seats">{seats.map(s => <button key={s.number} onClick={() => {
          if (expandOnChoice) expandMenu().catch(() => { /* Continue in this tab. */ })
          onChoose({ code: s.code })
        }}>Seat {s.number}</button>)}</div>
        <button onClick={onScan}>Scan another QR</button>
      </main> : <CurrencyProvider currency={location.currency}>
        <LiveMenu location={location} installed={installed} onScan={onScan}
          onRefreshLocation={location => setResult({ location })} />
      </CurrencyProvider>}
    </div>
  }

  return (
    <main className="empty">
      {result?.error ? <>
        <h1>Couldn’t open this seat</h1>
        <p className="small" role="alert">{result.error}</p>
        <button onClick={() => { setResult(null); setAttempt(value => value + 1) }}>Try again</button>
      </> : <p role="status">Checking your seat…</p>}
      <button onClick={onScan}>Scan seat QR</button>
    </main>
  )
}

function MenuRoot() {
  const [qr, setQr] = useState(() => menuEntry(window.location, history.state))
  const [scanning, setScanning] = useState(false)

  useEffect(() => installMenuGestures(document), [])

  const chooseSeat = useCallback(next => {
    window.scrollTo(0, 0)
    setQr(next)
    setScanning(false)
  }, [])

  if (!qr || scanning) {
    const invalidLink = !qr && params.has('code')
    return <SeatScanner onChoose={chooseSeat} installed={installed} invalidLink={invalidLink}
      onCancel={qr ? () => setScanning(false) : undefined} />
  }

  return <VerifiedMenu key={qr.code} code={qr.code} onChoose={chooseSeat} onScan={() => {
    window.scrollTo(0, 0)
    setScanning(true)
  }} />
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MenuRoot />
  </StrictMode>,
)
