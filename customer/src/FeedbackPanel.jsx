import { useState } from 'react'
import { Panel } from './Panels.jsx'
import { Icon } from './shared.jsx'
import { saveFeedback } from './feedback.js'

const ratings = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent']

export default function FeedbackPanel({ location, feedback, onSaved, onClose }) {
  const [rating, setRating] = useState(feedback.rating)
  const [comment, setComment] = useState(feedback.comment)
  const [status, setStatus] = useState('idle')
  const sending = status === 'sending'
  const editing = feedback.rating > 0

  async function submit(event) {
    event.preventDefault()
    if (sending || !rating) return
    setStatus('sending')
    try {
      const saved = await saveFeedback(location, { visitId: feedback.visitId, rating, comment })
      onSaved(saved)
      setStatus('saved')
    } catch {
      setStatus('error')
    }
  }

  if (status === 'saved') {
    return (
      <Panel title="Thank you!" location={location} onClose={onClose}
        actions={<button className="checkout" onClick={onClose}>Done</button>}>
        <div className="feedback-confirm" role="status">
          <div className="notice"><Icon name="tick" />Feedback sent to {location.restaurant}.</div>
          <p className="small">You can update your feedback from the menu.</p>
        </div>
      </Panel>
    )
  }

  const actions = (
    <>
      {status === 'error' && <p className="feedback-error" role="alert">Couldn’t send feedback. Check your connection and try again.</p>}
      <button className="checkout" type="submit" form="feedback-form" disabled={!rating || sending}>
        {sending ? 'Sending…' : editing ? 'Update feedback' : 'Send feedback'}
      </button>
      <p className="small">Shared privately with {location.restaurant}.</p>
    </>
  )

  return (
    <Panel title={editing ? 'Your feedback' : 'Leave feedback'} location={location} onClose={onClose} actions={actions}>
      <form id="feedback-form" onSubmit={submit}>
        <fieldset disabled={sending}>
          <legend>How was your visit?</legend>
          <div className="rating">
            {ratings.map((label, index) => {
              const value = index + 1
              return (
                <label key={value} className={value <= rating ? 'selected' : ''}>
                  <input className="sr-only" type="radio" name="rating" required value={value}
                    checked={rating === value} onChange={() => setRating(value)}
                    aria-label={`${value} ${value === 1 ? 'star' : 'stars'} · ${label}`} />
                  <Icon name="star" />
                </label>
              )
            })}
          </div>
          <p className="rating-label" aria-live="polite">{ratings[rating - 1] || 'Tap a star to rate'}</p>
        </fieldset>
        <label className="notes" htmlFor="feedback-comment">
          Comments <span className="small">(optional)</span>
          <span className="small char-count">{comment.length}/500</span>
        </label>
        <textarea id="feedback-comment" maxLength={500} rows={4} disabled={sending}
          placeholder="What did you enjoy? What could we improve?"
          value={comment} onChange={event => setComment(event.target.value)} />
      </form>
    </Panel>
  )
}
