import { useEffect, useState } from "react";
import { api, formatDate } from "../api.js";

export default function InstructorDashboard() {
  const [assignments, setAssignments] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("GET", "/assignments/").then(setAssignments).catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="error">{error}</div>;
  if (!assignments) return <div className="loading">Loading…</div>;

  return (
    <>
      <div className="row-between">
        <h2>Assignments</h2>
        <a className="btn" href="#/new">Create Assignment</a>
      </div>
      <table>
        <thead>
          <tr>
            <th>Assignment</th><th>Class</th><th>Submission Due</th><th>Review Due</th>
            <th>Submissions</th><th>Reviews</th><th>Action</th>
          </tr>
        </thead>
        <tbody>
          {assignments.map((a) => (
            <tr key={a.id}>
              <td>{a.title}</td>
              <td>{a.course}</td>
              <td>{formatDate(a.submission_due)}</td>
              <td>{formatDate(a.review_due)}</td>
              <td>{a.submission_count}</td>
              <td>{a.reviews_submitted} of {a.reviews_total}</td>
              <td><a className="btn small" href={`#/overview/${a.id}`}>Reviews</a></td>
            </tr>
          ))}
          {assignments.length === 0 && (
            <tr><td colSpan="7" className="muted">No assignments yet.</td></tr>
          )}
        </tbody>
      </table>
    </>
  );
}