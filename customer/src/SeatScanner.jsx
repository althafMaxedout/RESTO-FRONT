import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import FullscreenButton from './FullscreenButton.jsx'
import InstallMenu from './InstallMenu.jsx'
import { readMenuCode } from './seat.js'
import { Icon } from './shared.jsx'
import { expandMenu, offerMobileFullscreen } from './menu-device.js'

function readFrame(image, width, height, ctx) {
  const scale = Math.min(1, 960 / Math.max(width, height))
  const w = Math.round(width * scale)
  const h = Math.round(height * scale)
  if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
    ctx.canvas.width = w
    ctx.canvas.height = h
  }
  ctx.drawImage(image, 0, 0, w, h)
  return jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data
}

export default function SeatScanner({ onChoose, installed, invalidLink, onCancel }) {
  const [scanning, setScanning] = useState(false)
  const [notice, setNotice] = useState(invalidLink ? 'This seat link is invalid. Scan the QR at your seat.' : '')
  const expandOnScan = offerMobileFullscreen(installed)
  const video = useRef(null)
  const file = useRef(null)

  function accept(value) {
    const next = readMenuCode(value, window.location.origin)
    if (next) onChoose(next)
    else setNotice('This QR doesn’t match this menu. Try the latest table or seat QR from the restaurant.')
  }

  useEffect(() => {
    if (!scanning) return
    let cancelled = false
    let stream
    let timer
    const camera = video.current
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    function stop() {
      clearTimeout(timer)
      stream?.getTracks().forEach(track => track.stop())
      camera.srcObject = null
    }
    function pause() {
      if (document.hidden) setScanning(false)
    }
    function checkFrame() {
      if (cancelled) return
      if (camera.readyState >= 2 && camera.videoWidth) {
        const code = readFrame(camera, camera.videoWidth, camera.videoHeight, ctx)
        if (code) {
          const next = readMenuCode(code, window.location.origin)
          if (next) {
            stop()
            onChoose(next)
            return
          }
          setNotice('This QR doesn’t match this menu. Try the latest table or seat QR from the restaurant.')
        }
      }
      timer = window.setTimeout(checkFrame, 160)
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } }, audio: false,
        })
        if (cancelled) return stop()
        camera.srcObject = stream
        await camera.play()
        checkFrame()
      } catch {
        if (cancelled) return
        setNotice('Camera unavailable. Choose a photo of the table code instead.')
        setScanning(false)
      }
    }
    document.addEventListener('visibilitychange', pause)
    start()
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', pause)
      stop()
    }
  }, [scanning, onChoose])

  async function scanPhoto(event) {
    const photo = event.target.files?.[0]
    if (!photo) return
    event.target.value = ''
    const source = URL.createObjectURL(photo)
    try {
      const image = new Image()
      image.src = source
      await image.decode()
      const ctx = document.createElement('canvas').getContext('2d')
      const code = readFrame(image, image.naturalWidth, image.naturalHeight, ctx)
      if (code) accept(code)
      else setNotice('No code found. Try a closer, clearer photo.')
    } catch {
      setNotice('Could not read this image. Try another photo.')
    } finally {
      URL.revokeObjectURL(source)
    }
  }

  return (
    <main className="scanner">
      <div className="brand"><Icon name="cloche" />Restaurant menu</div>
      <div className="scan-preview" hidden={!scanning}>
        {scanning && <><video ref={video} muted playsInline /><span className="frame" /></>}
      </div>
      <h1>{scanning ? 'Point at the QR code' : 'Scan your seat QR'}</h1>
      <p>{scanning ? 'Keep the code inside the square.' : 'Use the code at your seat to open the right menu.'}</p>
      <button className="checkout" onClick={() => {
        if (!scanning && expandOnScan) expandMenu().catch(() => { /* Keep scanning in this tab. */ })
        setNotice('')
        setScanning(!scanning)
      }}>
        <Icon name={scanning ? 'close' : 'scan'} />{scanning ? 'Stop scanning' : 'Scan QR code'}
        {!scanning && expandOnScan && <span className="camera-mode">· Full screen</span>}
      </button>
      {!scanning && <button className="scan-photo" onClick={() => file.current.click()}>Choose a QR photo</button>}
      {!installed && (
        <div className="fullscreen-controls scanner-screen-controls">
          <FullscreenButton labelled />
          {!scanning && <InstallMenu />}
        </div>
      )}
      {onCancel && <button className="scan-photo" onClick={onCancel}>Back to menu</button>}
      <input ref={file} type="file" accept="image/*" hidden onChange={scanPhoto} />
      {notice && <p className="scan-notice" role="status">{notice}</p>}
    </main>
  )
}
