import { Modal } from "../../shared/StaffGate.jsx";
import { dateTime } from "./register.js";
import { useMoney } from "../../shared/Currency.jsx";
import { Printer } from "lucide-react";
import { useBillMoney } from "./BillUI.jsx";

export default function Receipt({ receipt, width, close }) {
  const money = useMoney();
  const { bill, details, issued, reprint } = receipt;
  const final = bill.status === "paid";
  const refundMoney = useBillMoney(bill.refund?.currency);
  return <Modal title="Print preview" close={close} busy={false}>
    <style>{"@media print { @page { margin: 0; } .paper { width: " + width + "mm; } }"}</style>
    <article className="paper" style={{ maxWidth: width + "mm" }}>
      <header>
        {details.logo && <img alt="" width="48" src={"/api/images/" + details.logo + "/"}/>}
        <h2>{details.name}</h2>
        <div>{details.address}</div>
        {details.phone && <div>{details.phone}</div>}
        {details.registration && <div>{details.registration}</div>}
        <strong>{final ? reprint ? "Receipt copy" : "Paid receipt" : "Preliminary bill"} #{bill.id}</strong>
      </header>
      <p>Table {bill.table} · Seat {bill.seat_number}</p>
      <p>{dateTime(bill.closed_at || issued,details.zone)}</p><p>Cashier · {details.cashier}</p>
      <hr/>
      {bill.rounds.filter(r => r.status !== "cancelled").flatMap(r => r.items.map(i =>
        <div key={i.id}><b>{i.name} {i.variant_name}</b>
          {i.addons.map((a,n) => <div key={n}>+ {a.quantity} × {a.name}</div>)}
          <div className="pair"><span>{i.quantity} × {money(i.unit_price)}</span><b>{money(i.line_total)}</b></div>
        </div>))}
      <hr/>
      <div className="pair"><b>Total</b><b>{money(bill.total)}</b></div>
      {bill.payments.map(p => <div key={p.id}>
        <div className="pair"><span>{p.method.toUpperCase()} #{p.collection}</span><span>{money(p.amount)}</span></div>
        {p.reference && <div>Ref {p.reference}</div>}
        {p.received && <p>{p.tender_amount !== p.amount && "Combined "}Cash {money(p.received)} · Change {money(p.change)}</p>}
      </div>)}
      <div className="pair"><span>Paid</span><span>{money(bill.collected)}</span></div>
      {!final && <div className="pair"><b>Outstanding</b><b>{money(bill.outstanding)}</b></div>}
      {bill.refund && <>
        <hr/>
        <div className="pair"><b>Refunded</b><b>{refundMoney(bill.refund.amount)}</b></div>
        <p>Refund #{bill.refund.id} · {dateTime(bill.refund.at,details.zone)}</p>
        {bill.refund.reference && <p>Refund reference {bill.refund.reference}</p>}
      </>}
      {details.footer && <footer>{details.footer}</footer>}
    </article>
    <button className="primary" onClick={() => window.print()}><Printer size={16}/>Print / Save PDF · {width} mm</button>
  </Modal>;
}
