import { ThemeToggle } from "../../shared/StaffTheme.jsx";
import { useState } from "react";
import { api, errorMessage, setToken } from "./api.js";
import { Button, Field } from "./ui.jsx";

export async function adminProfile(signal) {
  const profile = await api("me/", { signal });
  if (profile.user.role !== "admin") throw new Error("Sign in with a restaurant admin account.");
  return profile;
}

function SignInForm({ reason, authenticated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [byUsername, setByUsername] = useState(false);

  async function signIn(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const identifier = byUsername ? "username" : "email";
    setBusy(true);
    setError("");
    try {
      const session = await api("auth/login/", {
        useToken: false,
        method: "POST",
        payload: {
          [identifier]: fields.get(identifier),
          password: fields.get("password"),
          role: "admin",
        },
      });
      setToken(session.token);
      authenticated(await adminProfile());
    } catch (failure) {
      setToken(null);
      form.elements.password.value = "";
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="signin-card">
      <div className="signin-heading"><h1 id="signin-title">Sign in</h1><p>Use the account provided by your platform admin.</p></div>
      <form id="signin-form" method="post" onSubmit={signIn}>
        {byUsername
          ? <Field key="username" label="Username" name="username" autoComplete="username" maxLength={150} required />
          : <Field key="email" label="Email" name="email" type="email" autoComplete="username" maxLength={254} required />}
        <Field label="Password" name="password" type="password" autoComplete="current-password" maxLength={256} required />
        {(error || reason) && <p className="notice error" id="signin-error" role="alert">{error || reason}</p>}
        <Button type="submit" className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
      <div className="auth-links">
        <Button className="text-button" disabled={busy} onClick={() => { setByUsername(value => !value); setError(""); }}>
          {byUsername ? "Sign in with email" : "Sign in with username"}
        </Button>
      </div>
    </div>
  );
}

export default function Auth({ restore, reason, authenticated }) {
  return (
    <section className="signin" id="signin" aria-label="Restaurant admin access">
      <div className="signin-brand"><img src="/app-192.png" alt="" width="40" height="40" />Restaurant admin<ThemeToggle /></div>
      {restore
        ? <p className="signin-loading" role="status">Checking your session…</p>
        : <SignInForm reason={reason} authenticated={authenticated} />}
    </section>
  );
}
