import { useEffect, useRef, useState } from "react";

export function StaffGate({ client, title, hint, initials, role, paths, allowEmail, className, loginAction = null, reconnectHref,
  sessionFallback = <p role="status">Checking your session…</p>, children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(client.hasSession);
  const [message, setMessage] = useState("");
  const [connectionError, setConnectionError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(false);
  const authenticate = profile => {
    const account = profile.user || profile;
    if (account.role !== role) throw new Error("Use an account with access to this app.");
    setUser({ ...account, restaurant: profile.restaurant });
  };

  useEffect(() => client.onExpired(detail => {
    setUser(null);
    setMessage(detail);
    setConnectionError(false);
  }), [client]);

  useEffect(() => {
    if (!client.hasSession()) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    client.request(paths.profile, { signal })
      .then(data => { if (!controller.signal.aborted) authenticate(data); })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error.code !== "connection") client.save(null);
        setConnectionError(error.code === "connection");
        setMessage(error.message);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [client, paths.profile, role]);

  async function signIn(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const key = email ? "email" : "username";
    setBusy(true);
    setMessage("");
    setConnectionError(false);
    const signal = AbortSignal.timeout(15000);
    try {
      const session = await client.request(paths.login, {
        authenticated: false, method: "POST", signal,
        payload: { [key]: data.get("login"), password: data.get("password"), role },
      });
      client.save(session.token);
      const profile = await client.request(paths.profile, { signal });
      authenticate(profile);
    } catch (error) {
      if (error.code !== "connection") client.save(null);
      form.elements.password.value = "";
      setConnectionError(error.code === "connection");
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    // The request captures the current token synchronously. Lock the local UI
    // immediately even when the server is unreachable.
    const logout = client.request(paths.logout, { method: "POST", signal: AbortSignal.timeout(10000) });
    client.save(null);
    setUser(null);
    await logout;
  }

  if (user) return <div className={className}>{children(user, signOut)}</div>;
  if (loading) return <div className={className}>{sessionFallback}</div>;
  return (
    <div className={className}>
      <main className="staff-access">
        <div className="staff-brand"><strong>{initials}</strong><span>{title}</span>{loginAction}</div>
        <section className="staff-login">
          <h1>Sign in</h1>
          <p>{hint}</p>
          <form onSubmit={signIn}>
            <label>{email ? "Email" : "Username"}<input key={email ? "email" : "username"} name="login" type={email ? "email" : "text"} autoComplete="username" maxLength={email ? 254 : 150} required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" maxLength={256} required /></label>
            {message && <p className="error-message" role="alert">{message}</p>}
            <button className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
            {connectionError && reconnectHref && <a className="text-action" href={reconnectHref}>Reconnect to VS Code</a>}
            {allowEmail && <button className="text-action" type="button" onClick={() => setEmail(!email)} disabled={busy}>
              {email ? "Use username" : "Use email"}
            </button>}
          </form>
        </section>
      </main>
    </div>
  );
}

export function Modal({ title, children, close, busy }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="modal-title" onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
      <div className="dialog-heading">
        <h2 id="modal-title">{title}</h2>
        <button type="button" onClick={close} disabled={busy}>Close</button>
      </div>
      {children}
    </dialog>
  );
}

export function Topbar({ initials, title, account, signOut, children }) {
  return (
    <header className="staff-topbar">
      <div className="staff-brand"><strong>{initials}</strong><span>{title}</span></div>
      <div className="top-actions">
        {children}
        <span className="staff-account">{account}</span>
        <button onClick={() => { void signOut().catch(() => {}); }}>Sign out</button>
      </div>
    </header>
  );
}
