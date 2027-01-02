import { createContext, useContext, useMemo } from "react";

const Currency = createContext(null);

export function CurrencyProvider({ currency, children, hideWholeDecimals = false }) {
  const formats = useMemo(() => {
    // Only show a currency symbol when the current restaurant supplied a code.
    /** @type {Intl.NumberFormatOptions} */
    const options = currency ? { style: "currency", currency } : {};
    const standard = new Intl.NumberFormat(undefined, {
      ...options, minimumFractionDigits: 2, maximumFractionDigits: 2,
      trailingZeroDisplay: hideWholeDecimals ? "stripIfInteger" : "auto",
    });
    const compact = new Intl.NumberFormat(undefined, {
      ...options, notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1,
    });
    return { standard: standard.format, compact: compact.format };
  }, [currency, hideWholeDecimals]);
  return <Currency.Provider value={formats}>{children}</Currency.Provider>;
}

export function useMoney(compact = false) {
  const formats = useContext(Currency);
  return compact ? formats.compact : formats.standard;
}
