import { useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./pages/Login.jsx";

export default function App() {
  // undefined = still checking, null = logged out, object = logged in
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    api("GET", "/auth/csrf/")              // get the CSRF cookie first
      .then(() => api("GET", "/auth/me/")) // then ask who is logged in
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  const logout = async () => {
    await api("POST", "/auth/logout/");
    await api("GET", "/auth/csrf/");
    setUser(null);
  };

  if (user === undefined) return <div className="loading">Loading…</div>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app">
      <header className="nav">
        <span className="brand">PeerProof</span>
        <span>
          {user.username} ({user.role === "instructor" ? "Instructor" : "Student"}) &nbsp;|&nbsp;
          <button className="link" onClick={logout}>Log out</button>
        </span>
      </header>
      <main>
        <h2>Welcome, {user.name}</h2>
        <p className="muted">Dashboard coming in the next step.</p>
      </main>
    </div>
  );
}