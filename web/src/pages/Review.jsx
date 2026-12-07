import { useEffect, useState } from "react";
import { api, formatDate } from "../api.js";
import CodeView from "../components/CodeView.jsx";
import Thread from "../components/Thread.jsx";

export default function Review({ reviewId }) {
  const [review, setReview] = useState(null);
  const [selection, setSelection] = useState(null); // { start, end } line numbers
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    api("GET", `/reviews/${reviewId}/`).then(setReview).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [reviewId]);

  if (!review) {
    return error ? <div className="error">{error}</div> : <div className="loading">Loading…</div>;
  }

  const editable = review.is_reviewer && !review.locked && review.status !== "submitted";
  const canReply = review.is_reviewer && !review.locked;
  const highlights = review.comments.map((c) => ({
    start: c.start_line, end: c.end_line, color: "hl", commentId: c.id,
  }));

  // Runs an action, showing any server error and disabling buttons while it runs.
  const run = async (fn) => {
    setBusy(true);
    setError("");
    try { await fn(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const addComment = () => run(async () => {
    await api("POST", `/reviews/${reviewId}/comments/`, {
      body, start_line: selection.start, end_line: selection.end,
    });
    setBody("");
    setSelection(null);
    await load();
  });

  const reply = async (parent, text) => {
    await api("POST", `/reviews/${reviewId}/comments/`, { body: text, parent });
    await load();
  };

  const submit = () => run(async () => {
    await api("POST", `/reviews/${reviewId}/submit/`);
    await load();
  });

  const selLabel = !selection ? "none selected"
    : selection.start === selection.end ? `line ${selection.start}`
    : `lines ${selection.start}–${selection.end}`;
  const jump = (id) => document.getElementById(`c-${id}`)?.scrollIntoView({ behavior: "smooth" });

  return (
    <>
      <div className="row-between">
        <h2>Reviewing {review.submission} <span className="muted small-text">{review.assignment}</span></h2>
        <span className="muted">Review due: <b>{formatDate(review.review_due)}</b></span>
      </div>

      <div className="split">
        <div className="left">
          {review.is_reviewer && (
            <div className="banner">🔒 Protected view: this submission is displayed for reading only.</div>
          )}
          <CodeView
            lines={review.lines}
            highlights={highlights}
            selection={selection}
            onSelect={setSelection}
            selectable={editable}
            protectedView={review.is_reviewer}
            onJump={jump}
          />
          {editable && (
            <>
              <p className="muted small-text">
                Click a line number to highlight it. Shift-click to highlight a range, then add a comment.
              </p>
              <b>New comment on selected lines ({selLabel})</b>
              <textarea
                value={body}
                maxLength={5000}
                placeholder="Write a comment…"
                onChange={(e) => setBody(e.target.value)}
              />
              <button className="btn" disabled={!selection || !body.trim() || busy} onClick={addComment}>
                Add Comment
              </button>
            </>
          )}
        </div>

        <div className="right">
          <div className="panel comments">
            <div className="panel-head"><b>Comments ({review.comments.length})</b></div>
            {review.comments.map((c) => (
              <Thread key={c.id} comment={c} canReply={canReply} onReply={reply} />
            ))}
            {review.comments.length === 0 && <p className="muted pad">No comments yet.</p>}
          </div>

          {review.is_reviewer && (
            <div className="actions">
              {review.status === "submitted" ? (
                <span className="tag">Submitted {formatDate(review.submitted_at)}</span>
              ) : (
                <button className="btn" disabled={!editable || review.comments.length === 0 || busy} onClick={submit}>
                  Submit Review
                </button>
              )}
            </div>
          )}
          <p className="muted small-text right-text">
            Requires at least one comment. Locked after {formatDate(review.review_due)}.
          </p>
          {error && <div className="error">{error}</div>}
        </div>
      </div>
    </>
  );
}