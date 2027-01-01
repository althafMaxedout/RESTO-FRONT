import { useEffect, useRef, useState } from "react";

export function StaffGate({ client, title, hint, initials, role, paths, allowEmail, className, loginAction = null,
  sessionFallback = <p role="status">Checking your session…</p>, children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(client.hasSession);
  const [message, setMessage] = useState("");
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
  }), [client]);

  useEffect(() => {
    if (!client.hasSession()) return;
    const controller = new AbortController();
    client.request(paths.profile, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) authenticate(data); })
      .catch(error => {
        if (controller.signal.aborted) return;
        client.save(null);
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
    try {
      const session = await client.request(paths.login, {
        authenticated: false, method: "POST",
        payload: { [key]: data.get("login"), password: data.get("password"), role },
      });
      client.save(session.token);
      const profile = await client.request(paths.profile);
      authenticate(profile);
    } catch (error) {
      client.save(null);
      form.elements.password.value = "";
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
