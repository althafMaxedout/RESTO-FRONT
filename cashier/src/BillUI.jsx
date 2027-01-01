import { useMemo, useState } from "react";
import { Copy } from "lucide-react";

// Preserve fractional charges while omitting the redundant fraction on whole amounts.
export function useBillMoney(currency) {
  return useMemo(() => new Intl.NumberFormat(undefined, {
    ...(currency ? { style: "currency", currency } : {}),
    minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format, [currency]);
}

export function AmountDue({ amount, label = "Amount due", supportsSplit, splitLabel = "Split bill", onSplit = null }) {
  return <div className="due">
    <span>{label}</span>
    <strong><span style={{ fontSize: "min(1em, " + 145 / amount.length + "cqw)" }}>{amount}</span></strong>
    {supportsSplit && <button type="button" disabled={!onSplit} onClick={onSplit}>
      <Copy size={18}/>{splitLabel}
    </button>}
  </div>;
}

export function ItemPhoto({ url }) {
  const [failed, fail] = useState(false);
  if (failed || !url || !/^(\/api\/images\/|https?:\/\/)/i.test(url)) return null;
  return <img className="dish" alt="" src={url} referrerPolicy="no-referrer" loading="lazy" onError={() => fail(true)}/>;
}

export function TableIcon({ size = 24, strokeWidth = 1.65 }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none"
    stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <rect x="2.6" y="4" width="18.8" height="8.5" rx="3"/>
    <path d="M4.5 12L3 20m16.5-8 1.5 8M4 15h16"/>
  </svg>;
}

export function tableSeat(order) {
  return "Table " + String(order.table).padStart(2, "0") + " · Seat " + String(order.seat_number).padStart(2, "0");
}

export function CounterIcon({ size = 24, strokeWidth = 1.7 }) {
  return <svg aria-hidden="true" viewBox="0 0 32 24" width={size} height={size} fill="none"
    stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 20.5h30M3.5 20.5a12.5 12.5 0 0 1 25 0"/>
    <circle cx="16" cy="6" r="1.8"/>
  </svg>;
}
