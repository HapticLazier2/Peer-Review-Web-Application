import { useEffect, useState } from "react";
import { api, formatDate } from "../api.js";

// These match the server's rules. Checking here gives instant feedback;
// the server checks again, because anything in the browser can be bypassed.
const ALLOWED = [".py", ".js", ".java", ".c", ".txt"];
const MAX_BYTES = 10 * 1024 * 1024;

function checkFile(f) {
  const ext = f.name.includes(".") ? f.name.slice(f.name.lastIndexOf(".")).toLowerCase() : "";
  if (!ALLOWED.includes(ext)) return "File type not allowed.";
  if (f.size > MAX_BYTES) return "File is larger than 10 MB.";
  return "";
}

export default function Upload({ assignmentId }) {
  const [assignment, setAssignment] = useState(null);
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("GET", `/assignments/${assignmentId}/`).then(setAssignment).catch((e) => setError(e.message));
  }, [assignmentId]);

  const choose = (f) => {
    setFile(f || null);
    setError("");
    setFileError(f ? checkFile(f) : "");
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      await api("POST", `/assignments/${assignmentId}/submit/`, form);
      window.location.hash = "#/"; // back to the dashboard, which now says "Submitted"
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!assignment) {
    return error ? <div className="error">{error}</div> : <div className="loading">Loading…</div>;
  }

  return (
    <>
      <div className="row-between">
        <h2>Submit: {assignment.title} <span className="muted small-text">{assignment.course}</span></h2>
        <span className="muted">Due: <b>{formatDate(assignment.submission_due)}</b></span>
      </div>

      <div className="panel">
        <b>Instructions</b>
        <p className="pre">{assignment.instructions || "No instructions."}</p>
        Submission type: <b>{assignment.submission_type}</b>
      </div>

      {/* The whole box is a <label>, so clicking anywhere opens the file picker. */}
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files[0]); }}
      >
        <input type="file" hidden accept={ALLOWED.join(",")} onChange={(e) => choose(e.target.files[0])} />
        <div className="drop-arrow">⬆</div>
        Drag your file here or <u><b>Browse</b></u>
        <div className="muted small-text">Allowed: {ALLOWED.join(", ")} · Max size: 10 MB</div>
      </label>

      {file && (
        <div className={`file-row ${fileError ? "bad" : ""}`}>
          <span>📄 {file.name} <span className="muted">{Math.ceil(file.size / 1024)} KB</span></span>
          <span>{fileError || <b className="ok">✓ Ready</b>}</span>
        </div>
      )}
      {error && <div className="error">{error}</div>}

      <div className="banner">
        🔒 Your submission will be protected before reviewers see it. Reviewers will not see your name.
      </div>

      {!assignment.is_open && <div className="error">The due date has passed, so uploads are closed.</div>}

      <div className="actions">
        <a className="btn-outline" href="#/">Cancel</a>
        <button className="btn" disabled={!file || !!fileError || busy || !assignment.is_open} onClick={submit}>
          {busy ? "Uploading…" : "Submit Assignment"}
        </button>
      </div>
    </>
  );
}