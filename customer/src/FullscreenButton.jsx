import { useEffect, useState } from 'react'
import { canExpand, expandMenu } from './menu-device.js'

function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement)
}

export default function FullscreenButton({ labelled = false }) {
  const [active, setActive] = useState(isFullscreen)
  const [message, setMessage] = useState('')

  useEffect(() => {
    function sync() {
      setActive(isFullscreen())
      setMessage('')
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
    }
  }, [])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 6500)
    return () => window.clearTimeout(timer)
  }, [message])

  async function toggle() {
    setMessage('')
    try {
      if (isFullscreen()) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      } else if (canExpand()) {
        await expandMenu()
      } else {
        setMessage('To use full screen here, install the menu app and open it from your home screen.')
      }
    } catch {
      setMessage('This browser blocked full screen. Try installing the menu app from your browser menu.')
    }
  }

  const label = active ? 'Exit full screen' : 'Full screen'
  return (
    <>
      <button type="button" className={labelled ? "fullscreen-action" : "screen-mode"} aria-label={label} title={label} onClick={toggle}>
        <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
          <path d={active
            ? 'M9 3v6H3m12-6v6h6M3 15h6v6m12-6h-6v6'
            : 'M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5M3 15v5a1 1 0 0 0 1 1h5m6 0h5a1 1 0 0 0 1-1v-5'} />
        </svg>
        <span className={labelled ? undefined : "sr-only"}>{label}</span>
      </button>
      {message && <div role="status" className={labelled ? "screen-message screen-message-inline" : "screen-message"}>{message}</div>}
    </>
  )
}
