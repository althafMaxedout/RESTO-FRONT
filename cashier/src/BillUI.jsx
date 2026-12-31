import { useMemo } from "react";

// Preserve fractional charges while omitting the redundant fraction on whole amounts.
export function useBillMoney(currency) {
  return useMemo(() => new Intl.NumberFormat(undefined, {
    ...(currency ? { style: "currency", currency } : {}),
    minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format, [currency]);
}

export function TableIcon({ size = 24, strokeWidth = 1.65 }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} fill="none"
    stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <rect x="2.6" y="4" width="18.8" height="8.5" rx="3"/>
    <path d="M4.5 12L3 20m16.5-8 1.5 8M4 15h16"/>
  </svg>;
}
