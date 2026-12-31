import { useEffect, useState } from "react";

let deferred;
function available(event) {
  event.preventDefault();
  deferred = event;
  window.dispatchEvent(new Event("pos-install"));
}
window.addEventListener("beforeinstallprompt", available);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || Boolean(navigator["standalone"]);

export function useInstall() {
  const [prompt, change] = useState(deferred);
  const [installed, done] = useState(standalone);
  const [update, set] = useState(null);
  useEffect(() => {
    let live = true;
    const ready = () => change(deferred);
    const complete = () => { deferred = null; change(null); done(true); };
    window.addEventListener("pos-install",ready);
    window.addEventListener("appinstalled",complete);
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").then(reg => {
        const check = () => { if (live && reg.waiting) set(reg.waiting); };
        check();
        reg.addEventListener("updatefound", () => reg.installing?.addEventListener("statechange",check));
      }).catch(() => { /* Browser installation remains optional. */ });
    }
    return () => {
      live = false;
      window.removeEventListener("pos-install",ready);
      window.removeEventListener("appinstalled",complete);
    };
  }, []);
  return { prompt, standalone: installed, update,
    open: async () => { await prompt.prompt(); deferred = null; change(null); },
    apply: () => {
      navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
      update.postMessage("activate");
    },
  };
}
