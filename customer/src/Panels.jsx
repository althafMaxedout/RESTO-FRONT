import { useLayoutEffect, useRef } from 'react'
import { Icon, Seat } from './shared.jsx'

export function Panel({ title, location, onClose, children, actions, dish, favorite, toggleFavorite }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  function dismiss(event) {
    event.preventDefault()
    const dialog = ref.current
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !dialog.getAnimations) {
      onClose()
      return
    }
    dialog.classList.add('leaving')
    Promise.allSettled(dialog.getAnimations().map(animation => animation.finished)).then(onClose)
  }

  function clickBackdrop(event) {
    if (event.target !== ref.current) return
    const bounds = ref.current.getBoundingClientRect()
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dismiss(event)
  }

  return (
    <dialog ref={ref} className={dish ? 'dish-panel' : undefined} data-tone={dish?.tone}
      aria-labelledby="panel-title" onCancel={dismiss} onClick={clickBackdrop}>
      {dish ? <div className="page-bar">
        <button className="round-action" aria-label="Back to menu" onClick={dismiss}><Icon name="back" /></button>
        <h2 id="panel-title">{title}</h2>
        <button className="round-action favorite" aria-label="Favorite" aria-pressed={favorite} onClick={toggleFavorite}>
          <Icon name="heart" />
        </button>
      </div> : <div className="panel-head">
        <div><h2 id="panel-title">{title}</h2><Seat location={location} /></div>
        <button className="dismiss" aria-label="Close" onClick={dismiss}><Icon name="close" /></button>
      </div>}
      <div id="panel-content">{children}</div>
      <div id="panel-actions">{actions}</div>
    </dialog>
  )
}
