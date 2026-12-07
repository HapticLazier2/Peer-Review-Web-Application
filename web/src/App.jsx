import { useEffect, useState } from "react";
import { api } from "./api.js";
import Login from "./pages/Login.jsx";
import StudentDashboard from "./pages/StudentDashboard.jsx";
import InstructorDashboard from "./pages/InstructorDashboard.jsx";
import Upload from "./pages/Upload.jsx";
import Review from "./pages/Review.jsx";
import Feedback from "./pages/Feedback.jsx";
import CreateAssignment from "./pages/CreateAssignment.jsx";
import Overview from "./pages/Overview.jsx";

// A tiny router: the part of the address after # picks the page.
// "#/review/12" becomes ["review", "12"].
function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export default function App() {
  // undefined = still checking, null = logged out, object = logged in
  const [user, setUser] = useState(undefined);
  const [page, id] = useRoute();

  useEffect(() => {
    api("GET", "/auth/csrf/")              // get the CSRF cookie first
      .then(() => api("GET", "/auth/me/")) // then ask who is logged in
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  const logout = async () => {
    await api("POST", "/auth/logout/");
    await api("GET", "/auth/csrf/");
    window.location.hash = "";
    setUser(null);
  };

  if (user === undefined) return <div className="loading">Loading…</div>;
  if (!user) return <Login onLogin={setUser} />;

  const isInstructor = user.role === "instructor";

  // Pick the page from the address. Unknown addresses fall back to the dashboard.
  let content;
  switch (page) {
    case "submit":
      content = <Upload assignmentId={id} />;
      break;
    case "review":
      content = <Review reviewId={id} />;
      break;
    case "feedback":
      content = <Feedback submissionId={id} />;
      break;
    case "new":
      content = isInstructor ? <CreateAssignment /> : null;
      break;
    case "overview":
      content = isInstructor ? <Overview assignmentId={id} /> : null;
      break;
    default:
      content = isInstructor ? <InstructorDashboard /> : <StudentDashboard />;
  }

  // Instructor-only addresses show the dashboard to students. The server also refuses them.
  if (content === null) content = <StudentDashboard />;

  return (
    <div className="app">
      <header className="nav">
        <a className="brand" href="#/">PeerProof</a>
        <span>
          <a href="#/">Dashboard</a> &nbsp;|&nbsp; {user.username} ({isInstructor ? "Instructor" : "Student"})
          &nbsp;|&nbsp; <button className="link" onClick={logout}>Log out</button>
        </span>
      </header>
      <main>{content}</main>
    </div>
  );
}