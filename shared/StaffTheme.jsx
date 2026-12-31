import { createContext, useContext, useEffect, useLayoutEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import "./staff-theme.css";

const Theme = createContext({ dark: false, toggle: () => {} });

export function StaffTheme({ storageKey, children }) {
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem(storageKey) === "dark"; }
    catch { return false; }
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    const bar = document.querySelector('meta[name="theme-color"]');
    const previous = bar?.getAttribute("content");
    root.dataset.theme = dark ? "dark" : "light";
    if (dark) bar?.setAttribute("content", "#182234");
    return () => {
      delete root.dataset.theme;
      if (previous) bar?.setAttribute("content", previous);
    };
  }, [dark]);

  useEffect(() => {
    function sync(event) {
      if (event.key === storageKey || event.key === null) setDark(event.newValue === "dark");
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey]);

  function toggle() {
    setDark(!dark);
    try { localStorage.setItem(storageKey, dark ? "light" : "dark"); }
    catch { /* The switch still works for this session when storage is blocked. */ }
  }

  return <Theme.Provider value={{ dark, toggle }}>{children}</Theme.Provider>;
}

export function ThemeToggle() {
  const { dark, toggle } = useContext(Theme);
  const label = dark ? "Use light theme" : "Use dark theme";
  const Icon = dark ? Sun : Moon;
  return <button type="button" className="staff-theme" aria-label={label} title={label} onClick={toggle}>
    <Icon size={19} aria-hidden="true"/>
  </button>;
}
