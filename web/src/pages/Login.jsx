import { useState } from "react";
import { api } from "../api.js";

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await api("POST", "/auth/login/", { username, password });
      await api("GET", "/auth/csrf/"); // Django issues a new CSRF token after login
      onLogin(user);
    } catch (err) {
      const left = err.data?.attempts_left;
      setError(
        left
          ? `${err.message} ${left} attempt${left === 1 ? "" : "s"} left before a 15-minute account lock.`
          : err.message
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form onSubmit={submit} className="login-card">
        <h1>PeerProof</h1>
        <p className="muted">Sign in to your account</p>
        <label>
          Username
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn wide" disabled={busy}>Log In</button>
      </form>
    </div>
  );
}