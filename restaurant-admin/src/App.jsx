import { useCallback, useEffect, useState } from "react";
import { api, errorMessage, hasToken, setToken } from "./api.js";
import { CurrencyProvider } from "../../shared/Currency.jsx";
import Auth, { adminProfile } from "./Auth.jsx";
import { EditDialog, QrDialog } from "./dialogs.jsx";
import { pages } from "./pages.jsx";
import { Navigation, PageActions } from "./Navigation.jsx";

function useInstallPrompt() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => (
    window.matchMedia("(display-mode: standalone)").matches || Boolean(navigator.standalone)
  ));
  useEffect(() => {
    function ready(event) {
      event.preventDefault();
      setPrompt(event);
    }
    function done() {
      setPrompt(null);
      setInstalled(true);
    }
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  if (installed) return null;
  return async function install(showHelp) {
    if (!prompt) return showHelp();
    setPrompt(null);
    try {
      const result = await prompt.prompt();
      if (result.outcome === "accepted") setInstalled(true);
    } catch {
      showHelp();
    }
  };
}

function currentRoute() {
  const hash = window.location.hash.slice(1).split("?")[0];
  return Object.hasOwn(pages, hash) ? hash : "overview";
}

function Page({ route, restaurant, onRefresh, revision, edit, showQr, handleExpired, quickAdd, onSaved }) {
  const page = pages[route];
  const [index, setIndex] = useState(1);
  const [date, setDate] = useState(() => window.location.hash.split("?")[1] || "");
  const [loaded, setLoaded] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const filters = index + ":" + date;
  const data = loaded?.filters === filters && loaded.restaurant === restaurant ? loaded.data : null;
  const overview = route === "overview";

  useEffect(() => {
    const request = new AbortController();
    let timer;
    async function read(background = false) {
      if (!background) setBusy(true);
      try {
        const result = await page.load({ signal: request.signal, restaurant, page: index, date });
        if (!request.signal.aborted) {
          setLoaded({ filters, restaurant, data: result });
          setError("");
        }
      } catch (failure) {
        if (request.signal.aborted || handleExpired(failure)) return;
        if (failure.status === 404 && index > 1) {
          setIndex(1);
          return;
        }
        setError(errorMessage(failure));
      } finally {
        if (!request.signal.aborted) {
          setBusy(false);
          if (page.live) timer = window.setTimeout(() => read(true), overview ? 15000 : 5000);
        }
      }
    }
    read();
    return () => { request.abort(); window.clearTimeout(timer); };
  }, [page, filters, index, date, revision, restaurant, handleExpired, overview]);

  const today = data?.analytics?.end;
  const start = data?.analytics?.start;
  const description = overview
    ? start && start !== today ? start + " – " + today : today && new Date(today + "T00:00:00Z").toLocaleDateString(undefined, { dateStyle: "full", timeZone: "UTC" })
    : page.description;

  return (
    <div id="view">
      <header className="page-heading">
        <div><h1>{page.title}</h1>{description && <p>{description}</p>}</div>
        <PageActions action={overview ? "Quick add" : page.action?.label} busy={busy} onRefresh={onRefresh}
          onCreate={overview ? quickAdd : () => edit(page.action.form(restaurant))} />
      </header>
      {error && <p className="notice error" role="alert">
        {error} <button className="retry" onClick={onRefresh}>Retry</button>
      </p>}
      {error && !data && date && <button className="button secondary" onClick={() => { setDate(""); setIndex(1); }}>Reset filters</button>}
      {data ? (
        <page.Component data={data} page={index} goToPage={setIndex} query={new URLSearchParams(date)} filter={value => { setDate(value); setIndex(1); }}
          restaurant={restaurant} refresh={onRefresh} edit={edit} showQr={showQr} onSaved={onSaved} handleExpired={handleExpired} />
      ) : busy && <div className="skeleton" role="status">Loading…</div>}
    </div>
  );
}

function Workspace({ profile, updateRestaurant, signOut, handleExpired, install }) {
  const [route, setRoute] = useState(currentRoute);
  const [revision, bumpRevision] = useState(0);
  const [modal, setModal] = useState(null);
  const [confirmation, setConfirmation] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const { user, restaurant } = profile;

  useEffect(() => {
    function navigate() {
      setRoute(currentRoute());
      setConfirmation("");
      setModal(null);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);

  useEffect(() => {
    document.title = `${pages[route].title} · Restaurant admin`;
    return () => { document.title = "Restaurant admin"; };
  }, [route]);

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    setLogoutError("");
    try {
      await api("auth/logout/", { method: "POST" });
      signOut();
    } catch (failure) {
      if (!handleExpired(failure)) setLogoutError(errorMessage(failure));
    } finally {
      setSigningOut(false);
    }
  }

  function saved(action, data) {
    if (action.path === "restaurant/") updateRestaurant(data);
    setModal(null);
    setConfirmation(action.success);
    bumpRevision(value => value + 1);
  }

  const closeModal = () => setModal(null);
  const edit = action => setModal({ action });
  return (
    <Navigation route={route} restaurant={restaurant} user={user} logout={logout} signingOut={signingOut} edit={edit} install={install}>
      {quickAdd => <div className="page">
        {logoutError && <p className="notice error" role="alert">{logoutError}</p>}
        <p id="confirmation" className="notice success" role="status" hidden={!confirmation}>{confirmation}</p>
        <Page key={route} route={route} restaurant={restaurant} revision={revision}
          onRefresh={() => { setConfirmation(""); bumpRevision(value => value + 1); }}
          edit={edit} quickAdd={quickAdd} onSaved={saved}
          showQr={(table, seat) => setModal({ table, seat })}
          handleExpired={handleExpired} />
        {modal?.action && <EditDialog action={modal.action} close={closeModal} onSaved={saved} handleExpired={handleExpired} />}
        {modal?.seat && <QrDialog table={modal.table} seat={modal.seat} close={closeModal} handleExpired={handleExpired} />}
      </div>}
    </Navigation>
  );
}

export default function App() {
  const install = useInstallPrompt();
  const [profile, setProfile] = useState(null);
  const [restoring, setRestoring] = useState(hasToken);
  const [reason, setReason] = useState("");

  const signOut = useCallback((message = "") => {
    setToken(null);
    setProfile(null);
    setReason(message);
  }, []);

  const handleExpired = useCallback(failure => {
    if (failure.status !== 401) return false;
    signOut("Your session ended. Sign in again.");
    return true;
  }, [signOut]);

  useEffect(() => {
    if (!hasToken()) return undefined;
    const request = new AbortController();
    adminProfile(request.signal).then(
      account => {
        if (request.signal.aborted) return;
        setProfile(account);
        setRestoring(false);
      },
      failure => {
        if (request.signal.aborted) return;
        if (!handleExpired(failure)) signOut(errorMessage(failure));
        setRestoring(false);
      },
    );
    return () => request.abort();
  }, [handleExpired, signOut]);

  if (!profile) return <Auth restore={restoring} reason={reason} authenticated={setProfile} />;
  return (
    <CurrencyProvider currency={profile.restaurant.currency}>
      <Workspace profile={profile} signOut={signOut} handleExpired={handleExpired} install={install}
        updateRestaurant={restaurant => setProfile(current => ({ ...current, restaurant }))} />
    </CurrencyProvider>
  );
}
