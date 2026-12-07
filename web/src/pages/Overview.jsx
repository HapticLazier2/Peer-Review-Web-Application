import { Fragment, useEffect, useState } from "react";
import { api, formatDate, STATUS_LABELS } from "../api.js";
import CodeView from "../components/CodeView.jsx";

export default function Overview({ assignmentId }) {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null); // id of the review being read
  const [detail, setDetail] = useState(null);     // that review's code and comments
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    api("GET", `/assignments/${assignmentId}/reviews/`).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [assignmentId]);

  const open = async (reviewId) => {
    setSelected(reviewId);
    setError("");
    try {
      setDetail(await api("GET", `/reviews/${reviewId}/`));
    } catch (e) {
      setError(e.message);
    }
  };

  const assignNow = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await api("POST", `/assignments/${assignmentId}/assign-reviewers/`);
      if (r.reviews_created === 0) setError("At least two submissions are needed before reviewers can be assigned.");
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!data) return error ? <div className="error">{error}</div> : <div className="loading">Loading…</div>;

  const all = data.submissions.flatMap((s) => s.reviews);
  const submitted = all.filter((r) => r.status === "submitted").length;

  return (
    <>
      <div className="row-between">
        <h2>Reviews: {data.title} <span className="muted small-text">{data.course}</span></h2>
        <span className="muted">
          {data.submissions.length} submissions · <b>{submitted} of {all.length}</b> reviews submitted ·
          Review due {formatDate(data.review_due)}
        </span>
      </div>

      {!data.reviewers_assigned && (
        <div className="banner row-between">
          <span>Reviewers are assigned automatically after {formatDate(data.submission_due)}.</span>
          <button className="btn small" disabled={busy} onClick={assignNow}>Assign reviewers now</button>
        </div>
      )}
      {error && <div className="error">{error}</div>}

      <table>
        <thead>
          <tr><th>Submission / Reviewer</th><th>Status</th><th>Comments</th><th>Action</th></tr>
        </thead>
        <tbody>
          {data.submissions.map((s) => (
            <Fragment key={s.id}>
              <tr className="grp"><td colSpan="4">Submission #{s.anon_id} · Author: {s.author}</td></tr>
              {s.reviews.map((r) => (
                <tr key={r.id} className={selected === r.id ? "sel-row" : ""}>
                  <td className="indent">Reviewer: {r.reviewer}</td>
                  <td><span className="tag">{STATUS_LABELS[r.status]}</span></td>
                  <td>{r.comment_count}</td>
                  <td>
                    {r.status === "submitted" ? (
                      <button className={selected === r.id ? "btn small" : "btn-outline small"} onClick={() => open(r.id)}>
                        {selected === r.id ? "Viewing" : "View"}
                      </button>
                    ) : (
                      <span className="muted">Not submitted yet</span>
                    )}
                  </td>
                </tr>
              ))}
              {s.reviews.length === 0 && (
                <tr><td colSpan="4" className="indent muted">No reviewers assigned yet.</td></tr>
              )}
            </Fragment>
          ))}
          {data.submissions.length === 0 && (
            <tr><td colSpan="4" className="muted">No submissions yet.</td></tr>
          )}
        </tbody>
      </table>

      {detail && (
        <div className="panel preview">
          <div className="row-between">
            <b>Review by {detail.reviewer} on {detail.submission}</b>
            <span className="muted small-text">Submitted {formatDate(detail.submitted_at)}</span>
          </div>
          <div className="split">
            <div className="left">
              <CodeView
                lines={detail.lines}
                highlights={detail.comments.map((c) => ({ start: c.start_line, end: c.end_line, color: "hl" }))}
              />
            </div>
            <div className="right">
              {detail.comments.map((c) => (
                <div className="cmt" key={c.id}>
                  <div className="who">
                    Line {c.start_line}{c.end_line !== c.start_line ? `–${c.end_line}` : ""}
                  </div>
                  <div className="pre">{c.body}</div>
                  {c.replies.map((r) => (
                    <div className="reply" key={r.id}>
                      <div className="who">{r.who}</div>
                      <div className="pre">{r.body}</div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}