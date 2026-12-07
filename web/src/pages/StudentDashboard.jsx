import { useEffect, useState } from "react";
import { api, formatDate, STATUS_LABELS } from "../api.js";

// Works out the Status and Action columns for one of the student's own assignments.
function assignmentState(a) {
  if (a.feedback_count > 0) {
    return {
      status: `Feedback ready (${a.feedback_count})`,
      action: <a className="btn small" href={`#/feedback/${a.submission_id}`}>View Feedback</a>,
    };
  }
  if (a.submission_id) {
    return {
      status: "Submitted",
      action: a.is_open
        ? <a className="btn-outline small" href={`#/submit/${a.id}`}>Replace file</a>
        : <span className="muted">Waiting for reviews</span>,
    };
  }
  return {
    status: a.is_open ? "Not submitted" : "Missed",
    action: a.is_open
      ? <a className="btn small" href={`#/submit/${a.id}`}>Upload</a>
      : <span className="muted">Closed</span>,
  };
}

function reviewAction(r) {
  if (r.locked) return <span className="muted">Locked after due date</span>;
  const label = r.status === "not_started" ? "Start Review" : r.status === "submitted" ? "View" : "Continue";
  return <a className="btn small" href={`#/review/${r.id}`}>{label}</a>;
}

export default function StudentDashboard() {
  const [assignments, setAssignments] = useState(null);
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // Load both tables at the same time.
    Promise.all([api("GET", "/assignments/"), api("GET", "/reviews/")])
      .then(([a, r]) => { setAssignments(a); setReviews(r); })
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="error">{error}</div>;
  if (!assignments) return <div className="loading">Loading…</div>;

  return (
    <>
      <h2>My Assignments</h2>
      <table>
        <thead>
          <tr><th>Assignment</th><th>Class</th><th>Due</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {assignments.map((a) => {
            const { status, action } = assignmentState(a);
            return (
              <tr key={a.id}>
                <td>{a.title}</td>
                <td>{a.course}</td>
                <td>{formatDate(a.submission_due)}</td>
                <td><span className="tag">{status}</span></td>
                <td>{action}</td>
              </tr>
            );
          })}
          {assignments.length === 0 && (
            <tr><td colSpan="5" className="muted">No assignments yet.</td></tr>
          )}
        </tbody>
      </table>

      <h2>Reviews Assigned to Me</h2>
      <table>
        <thead>
          <tr><th>Submission</th><th>Assignment</th><th>Review Due</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {reviews.map((r) => (
            <tr key={r.id}>
              <td>{r.submission}</td>
              <td>{r.assignment}</td>
              <td>{formatDate(r.review_due)}</td>
              <td>
                <span className="tag">
                  {STATUS_LABELS[r.status]}
                  {r.status === "in_progress"
                    ? ` (${r.comment_count} comment${r.comment_count === 1 ? "" : "s"})`
                    : ""}
                </span>
              </td>
              <td>{reviewAction(r)}</td>
            </tr>
          ))}
          {reviews.length === 0 && (
            <tr><td colSpan="5" className="muted">No reviews assigned yet. Reviewers are assigned when submissions close.</td></tr>
          )}
        </tbody>
      </table>
    </>
  );
}