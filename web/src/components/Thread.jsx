import { useState } from "react";

// One comment with its replies. React shows text as plain text, never as HTML,
// so a comment containing <script> is displayed, not run.
export default function Thread({ comment, canReply, onReply, accent }) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const lines = comment.start_line === comment.end_line
    ? `Line ${comment.start_line}`
    : `Lines ${comment.start_line}–${comment.end_line}`;

  const send = async () => {
    if (!reply.trim()) return;
    setBusy(true);
    try {
      await onReply(comment.id, reply);
      setReply("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cmt" id={`c-${comment.id}`} style={accent ? { borderLeft: `4px solid ${accent}` } : undefined}>
      <div className="who">{comment.who} · {lines}</div>
      <div className="pre">{comment.body}</div>
      {comment.replies.map((r) => (
        <div className="reply" key={r.id}>
          <div className="who">{r.who}</div>
          <div className="pre">{r.body}</div>
        </div>
      ))}
      {canReply && (
        <div className="reply-box">
          <input
            placeholder="Reply…"
            value={reply}
            maxLength={5000}
            onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
          />
          <button className="btn small" disabled={busy || !reply.trim()} onClick={send}>Reply</button>
        </div>
      )}
    </div>
  );
}