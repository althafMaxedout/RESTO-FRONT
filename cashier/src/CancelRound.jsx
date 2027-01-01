import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { tableSeat } from "./BillUI.jsx";
import { decimal, minor } from "./money.js";

const reasons = ["Customer requested", "Item unavailable", "Duplicate order", "Other"];

export default function CancelRound({ order, batch, number, money, close, confirm, busy }) {
  const [reason, choose] = useState("");
  const [note, write] = useState("");
  const heading = useRef(null);
  useEffect(() => { heading.current.focus({ preventScroll: true }); }, []);
  const noteLimit = 300 - reason.length - 3;
  const total = batch.items.reduce((sum, item) => sum + minor(item.line_total), 0);
  return <section className="box checkout cancel-panel" aria-labelledby="cancel-round-heading"
    onKeyDown={event => { if (event.key === "Escape" && !busy) close(); }}>
    <form onSubmit={event => {
      event.preventDefault();
      if (!reason || busy) return;
      const detail = note.slice(0, noteLimit).trim();
      confirm(detail ? reason + " — " + detail : reason);
    }}>
      <header className="pair">
        <h2 id="cancel-round-heading" ref={heading} tabIndex={-1}>Cancel round {number}?</h2>
        <button type="button" aria-label="Close cancellation" disabled={busy} onClick={close}><X size={20}/></button>
      </header>
      <div className="cancel-panel-body">
        <div className="cancel-round-summary">
          <strong>{tableSeat(order)}</strong>
          <small>Order #{order.id} · Round {number} · {money(decimal(total))}</small>
        </div>
        <p>This cancels the items in round {number}.</p>
        <fieldset className="cancel-reasons" disabled={busy}>
          <legend>Reason</legend>
          {reasons.map(option => <label key={option}>
            <input type="radio" name="cancellation-reason" checked={option === reason} onChange={() => choose(option)} required/>
            {option}
          </label>)}
        </fieldset>
        <label>Notes (optional)
          <textarea rows={3} value={note} maxLength={noteLimit} disabled={busy}
            onChange={event => write(event.currentTarget.value)}/>
        </label>
      </div>
      <footer>
        <button type="button" disabled={busy} onClick={close}>Keep round</button>
        <button type="submit" className="cancel-confirm" disabled={!reason || busy}>Confirm cancellation</button>
      </footer>
    </form>
  </section>;
}
