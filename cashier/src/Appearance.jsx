import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { ThemeToggle } from "../../shared/StaffTheme.jsx";

const paletteKey = "cashier-palette";
const palettes = [
  ["classic", "Classic"],
  ["teal", "Coastal"],
  ["blue", "Cobalt"],
  ["violet", "Orchid"],
  ["amber", "Coffee"],
  ["ember", "Ember"],
];

function readPalette() {
  try {
    const saved = localStorage.getItem(paletteKey);
    return palettes.some(([id]) => id === saved) ? saved : "classic";
  } catch {
    return "classic";
  }
}

const colorsKey = "cashier-custom-colors";
const colorFields = [
  { id: "background", label: "Page background", token: "--base" },
  { id: "panel", label: "Panels", token: "--panel" },
  { id: "field", label: "Input fields", token: "--panel" },
];
const hexColor = /^#[0-9a-f]{6}$/i;

function readColors() {
  try {
    const saved = JSON.parse(localStorage.getItem(colorsKey) || "{}");
    return Object.fromEntries(palettes.map(([palette]) => [palette, Object.fromEntries(
      colorFields.map(({ id }) => [id, saved?.[palette]?.[id]]).filter(([, value]) => hexColor.test(value)),
    )]));
  } catch {
    return {};
  }
}

function readableInk(color) {
  const channel = offset => {
    const value = parseInt(color.slice(offset, offset + 2), 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  };
  const luminance = .2126 * channel(1) + .7152 * channel(3) + .0722 * channel(5);
  return luminance > .179 ? "#000000" : "#ffffff";
}

export function useCashierAppearance() {
  const [palette, setPalette] = useState(readPalette);
  const [saved, setSaved] = useState(readColors);
  const colors = saved[palette] || {};
  const style = {};
  for (const { id } of colorFields) {
    if (!colors[id]) continue;
    style["--custom-" + id] = colors[id];
    style["--custom-" + id + "-ink"] = readableInk(colors[id]);
  }
  if (colors.panel) style["--custom-panel-surface"] = style["--custom-panel-ink"] === "#000000" ? "#ffffff" : "#000000";
  if (colors.field) style["--custom-field-scheme"] = style["--custom-field-ink"] === "#000000" ? "light" : "dark";

  useEffect(() => {
    try { localStorage.setItem(colorsKey, JSON.stringify(saved)); }
    catch { /* Changes still apply for this visit. */ }
  }, [saved]);

  function choosePalette(next) {
    setPalette(next);
    try { localStorage.setItem(paletteKey, next); }
    catch { /* The preset still applies for this visit. */ }
  }

  function customize(id, color) {
    setSaved(previous => ({
      ...previous,
      [palette]: id ? { ...previous[palette], [id]: color } : {},
    }));
  }

  return { palette, choosePalette, colors, customize, registerProps: {
    style,
    "data-custom-background": colors.background ? "" : undefined,
    "data-custom-panel": colors.panel ? "" : undefined,
    "data-custom-field": colors.field ? "" : undefined,
  }};
}

export function AppearancePanel({ palette, choosePalette, colors, customize }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    ref.current.closest("dialog").querySelector(".dialog-heading button").focus({ preventScroll: true });
  }, []);

  return <>
    <figure className="appearance-preview" ref={ref}>
      <div className="pair">
        <figcaption>Live preview</figcaption>
        <ThemeToggle/>
      </div>
      <div className="appearance-sample" aria-hidden="true">
        <div className="sample-bar"><strong>Counter</strong><span>Billing</span></div>
        <div className="sample-panels">
          <div><strong>Open orders</strong><span className="sample-field">Search orders</span></div>
          <div><strong>Payment</strong><span className="sample-field sample-cash">Cash received</span></div>
        </div>
      </div>
    </figure>
    <ThemePresets palette={palette} choosePalette={choosePalette}/>
    <CustomColors palette={palette} colors={colors} customize={customize}/>
  </>;
}

function ThemePresets({ palette, choosePalette }) {
  return <fieldset className="theme-presets">
    <legend>Cashier theme</legend>
    <div className="palette-grid">
      {palettes.map(([id, label]) => <button type="button" className="palette-choice" key={id}
        data-palette={id} aria-pressed={palette === id} onClick={() => choosePalette(id)}>
        <span className="theme-preview" aria-hidden="true">
          <span className="preview-bar"/>
          <span className="preview-panel"/>
          <span className="preview-action">{palette === id && <Check size={12} strokeWidth={3}/>}</span>
        </span>
        {label}
      </button>)}
    </div>
  </fieldset>;
}

function CustomColors({ palette, colors, customize }) {
  const ref = useRef(null);
  const [defaults, setDefaults] = useState({});

  useLayoutEffect(() => {
    const register = ref.current.closest(".register");
    function readDefaults() {
      const style = getComputedStyle(register);
      setDefaults(Object.fromEntries(colorFields.map(({ id, token }) => [
        id, style.getPropertyValue(token).trim(),
      ])));
    }
    readDefaults();
    const observer = new MutationObserver(readDefaults);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [palette, colors.panel]);

  return <fieldset className="custom-colors" ref={ref}>
    <legend>Customize colors</legend>
    <div className="custom-color-grid">
      {colorFields.map(({ id, label }) => <label key={id}>
        <span>{label}</span>
        <input type="color" value={colors[id] || (hexColor.test(defaults[id]) ? defaults[id] : "#ffffff")}
          onChange={e => customize(id, e.currentTarget.value)}/>
      </label>)}
    </div>
    <button type="button" className="reset-colors" disabled={!Object.keys(colors).length}
      onClick={() => customize(null, null)}>Reset colors</button>
  </fieldset>;
}
