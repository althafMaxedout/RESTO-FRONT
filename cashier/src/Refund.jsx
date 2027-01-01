import { useEffect, useRef, useState } from "react";
import { dateTime } from "./register.js";
import { useBillMoney } from "./BillUI.jsx";

const methods = { cash: "Cash", card: "Card", upi: "UPI" };

function RefundAmounts({ entry, money }) {
  return <div className="refund-amounts">
    {entry.methods.map(tender => <div key={tender.method} className="pair">
      <span>{methods[tender.method]}</span><strong>{money(tender.amount)}</strong>
    </div>)}
    <div className="pair"><strong>Total refund</strong><strong>{money(entry.amount)}</strong></div>
  </div>;
}

export function RefundInfo({ refund, zone }) {
  const money = useBillMoney(refund.currency);
  return <section className="refund-summary" aria-label="Refund details">
    <h4>Refund #{refund.id}</h4>
    <RefundAmounts entry={refund} money={money}/>
    <small>{refund.operator} · {dateTime(refund.at,zone)}</small>
    <p>{refund.reason}</p>
    {refund.reference && <small>Reference {refund.reference}</small>}
  </section>;
}

export function RefundForm({ bill, actions, cancel, onRefund }) {
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, confirm] = useState(false);
  const [error, fail] = useState("");
  const heading = useRef(null);
  const quote = bill.refund_quote;
  const money = useBillMoney(quote.currency);
  useEffect(() => { heading.current.focus(); }, []);

  return <form className="refund-summary refund-form" aria-label="Record refund" onSubmit={async event => {
    event.preventDefault();
    if (actions.busy || !confirmed || !reason.trim()) return;
    fail("");
    const result = await actions.refund(bill.id, { reason: reason.trim(), reference: reference.trim(), confirmed });
    if (result?.bill) onRefund(result.bill);
    else if (result?.error) fail(result.error);
  }}>
    <h4 ref={heading} tabIndex={-1}>Record full refund</h4>
    <p>Return the funds through the original payment methods, then record the refund here.</p>
    <RefundAmounts entry={quote} money={money}/>
    <label>Refund reason
      <textarea required maxLength={300} rows={2} value={reason}
        onChange={event => setReason(event.currentTarget.value)} disabled={actions.busy}/>
    </label>
    <label>Refund reference (optional)
      <input value={reference} maxLength={64} autoComplete="off"
        onChange={event => setReference(event.currentTarget.value)} disabled={actions.busy}/>
    </label>
    <label className="check">
      <input type="checkbox" required checked={confirmed}
        onChange={event => confirm(event.currentTarget.checked)} disabled={actions.busy}/>
      I have returned the full amount
    </label>
    {error && <p className="refund-error" role="alert">{error}</p>}
    <div className="pair">
      <button type="button" disabled={actions.busy} onClick={cancel}>Keep bill</button>
      <button type="submit" className="primary" disabled={actions.busy || !confirmed || !reason.trim()}>Record refund</button>
    </div>
  </form>;
}
