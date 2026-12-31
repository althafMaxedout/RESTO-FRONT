import { useRef, useState } from "react";
import { ArrowRight, UserRound, LockKeyhole } from "lucide-react";
import { api, client, problem } from "./api.js";
import { Brand, Button, Field, Theme, ErrorBox } from "./ui.jsx";
import "./login.css";

export default function Login({ ready, message, theme, toggle }) {
  const [error, fail] = useState(message);
  const [issues, validate] = useState({username:'',password:''});
  const [busy, wait] = useState(false);
  const lock = useRef(false);
  async function signIn(e) {
    e.preventDefault();
    if (lock.current) return;
    const form = e.currentTarget;
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    const errors = { username: username ? "" : "Enter your username.", password: password ? "" : "Enter your password." };
    validate(errors);
    fail("");
    if (!username || !password) return form.elements[!username ? "username" : "password"].focus();
    lock.current = true;
    wait(true);
    try {
      const session = await api("login/", { method:"POST", authenticated:false, payload:{ username, password } });
      if (!session.token || session.user?.role !== "platform") throw new Error();
      client.save(session.token);
      ready(session.user);
    } catch (err) {
      client.save(null);
      form.elements.password.value = "";
      fail([400,401,403].includes(err.status) ? "Sign-in failed. Check your username, password and platform access." : problem(err));
    } finally { wait(false); lock.current = false; }
  }
  return <main className="login">
    <section className="welcome">
      <Brand dark/>
      <div className="story">
        <img src="/network.svg" alt="" draggable="false"/>
        <h1>Your restaurant network,<br/>in one place.</h1>
        <p>Manage restaurants, administrators and ordering access from a single workspace.</p>
      </div>
    </section>
    <section className="sign-in">
      <Theme theme={theme} toggle={toggle}/>
      <form onSubmit={signIn} noValidate>
        <Brand/>
        <h2>Welcome back</h2>
        <p>Sign in to your administration workspace.</p>
        {error && <ErrorBox error={error}/>}
        <Field label="Username" name="username" placeholder="Enter your username" icon={UserRound}
          required autoComplete="username" maxLength={150} error={issues.username}/>
        <Field label="Password" name="password" type="password" placeholder="Enter your password" icon={LockKeyhole}
          required autoComplete="current-password" maxLength={256} error={issues.password}/>
        <Button type="submit" busy={busy} className="primary">{busy ? "Signing in…" : <>Sign in <ArrowRight size={18}/></>}</Button>
      </form>
    </section>
  </main>;
}
