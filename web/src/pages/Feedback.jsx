import { useEffect, useState } from "react";
import { api } from "../api.js";
import CodeView from "../components/CodeView.jsx";
import Thread from "../components/Thread.jsx";

// Each reviewer gets their own highlight color.
const COLORS = [
  { cls: "hl", accent: "#e6cf4a", swatch: "#fff1a8" },
  { cls: "hl2", accent: "#7fb5e6", swatch: "#d7ecff" },
  { cls: "hl3", accent: "#8fd19e", swatch: "#d9f2df" },
];

export default function Feedback({ submissionId }) {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("all"); // "all" or one review's id
  const [error, setError] = useState("");

  const load = () =>
    api("GET", `/submissions/${submissionId}/feedback/`).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [submissionId]);

  if (!data) {
    return error ? <div className="error">{error}</div> : <div className="loading">Loading…</div>;
  }

  const reviews = data.reviews.map((r, i) => ({ ...r, color: COLORS[i % COLORS.length] }));
  const shown = reviews.filter((r) => filter === "all" || r.id === filter);
  const highlights = shown.flatMap((r) =>
    r.comments.map((c) => ({ start: c.start_line, end: c.end_line, color: r.color.cls, commentId: c.id }))
  );
  const total = reviews.reduce((n, r) => n + r.comments.length, 0);

  // Replies go to the review the comment belongs to.
  const reply = (reviewId) => async (parent, text) => {
    await api("POST", `/reviews/${reviewId}/comments/`, { body: text, parent });
    await load();
  };
  const jump = (id) => document.getElementById(`c-${id}`)?.scrollIntoView({ behavior: "smooth" });

  return (
    <>
      <div className="row-between">
        <h2>Feedback on Your Submission <span className="muted small-text">{data.assignment}</span></h2>
        <span className="muted"><b>{reviews.length} review{reviews.length === 1 ? "" : "s"}</b> received</span>
      </div>

      <div className="split">
        <div className="left">
          <div className="key">
            {reviews.map((r) => (
              <span key={r.id}><i style={{ background: r.color.swatch }} />{r.label}</span>
            ))}
            <span className="muted">(your original file)</span>
          </div>
          <CodeView lines={data.lines} highlights={highlights} onJump={jump} />
          <p className="muted small-text">
            Click a highlighted line to jump to its comment. You can reply, but you cannot add new highlights.
          </p>
        </div>

        <div className="right">
          <div className="panel comments">
            <div className="panel-head">
              <b>Comments ({total})</b>
              <span>
                <button className={`chip ${filter === "all" ? "on" : ""}`} onClick={() => setFilter("all")}>All</button>
                {reviews.map((r) => (
                  <button key={r.id} className={`chip ${filter === r.id ? "on" : ""}`} onClick={() => setFilter(r.id)}>
                    {r.label}
                  </button>
                ))}
              </span>
            </div>
            {shown.map((r) =>
              r.comments.map((c) => (
                <Thread key={c.id} comment={c} canReply onReply={reply(r.id)} accent={r.color.accent} />
              ))
            )}
            {total === 0 && <p className="muted pad">No feedback yet.</p>}
          </div>
        </div>
      </div>
    </>
  );
}