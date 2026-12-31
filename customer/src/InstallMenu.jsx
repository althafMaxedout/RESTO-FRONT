import { useEffect, useState } from 'react'
import { Icon } from './shared.jsx'

export default function InstallMenu() {
  const [installEvent, setInstallEvent] = useState(null)
  const [help, setHelp] = useState(false)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    function ready(event) {
      event.preventDefault()
      setInstallEvent(event)
    }
    function done() {
      setInstalled(true)
      setInstallEvent(null)
    }
    window.addEventListener('beforeinstallprompt', ready)
    window.addEventListener('appinstalled', done)
    return () => {
      window.removeEventListener('beforeinstallprompt', ready)
      window.removeEventListener('appinstalled', done)
    }
  }, [])

  async function install() {
    if (!installEvent) return setHelp(!help)
    setInstallEvent(null)
    try {
      const { outcome } = await installEvent.prompt()
      if (outcome === 'accepted') setInstalled(true)
    } catch {
      setHelp(true)
    }
  }

  return (
    <div className="install-menu">
      {installed ? <p>Open the restaurant menu from your home screen.</p> : (
        <>
          <button onClick={install}><Icon name="install" />Install menu app</button>
          {help && <p role="status">In Chrome, open the menu and choose Install app or Add to Home screen.
            On iPhone, use Safari’s Share menu and choose Add to Home Screen with Open as Web App enabled.
            Open the restaurant menu from the new icon.</p>}
        </>
      )}
    </div>
  )
}
