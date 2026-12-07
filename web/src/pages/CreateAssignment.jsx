import { useEffect, useState } from "react";
import { api } from "../api.js";

export default function CreateAssignment() {
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState({
    course: "", title: "", instructions: "", submission_type: "code",
    submission_due: "", review_due: "", reviewers_per_submission: 2,
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Only the courses this instructor teaches (the API returns 403 for students).
  useEffect(() => {
    api("GET", "/courses/")
      .then((c) => {
        setCourses(c);
        if (c.length) setForm((f) => ({ ...f, course: c[0].id }));
      })
      .catch((e) => setError(e.message));
  }, []);

  // One change handler for every field: set("title") updates form.title, and so on.
  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("POST", "/assignments/", {
        ...form,
        // The date pickers give local time; convert to a full timestamp with time zone.
        submission_due: new Date(form.submission_due).toISOString(),
        review_due: new Date(form.review_due).toISOString(),
        reviewers_per_submission: Number(form.reviewers_per_submission),
      });
      window.location.hash = "#/";
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="form">
      <h2>Create Assignment</h2>

      <div className="section">Assignment Details</div>
      <label>Class
        <select value={form.course} onChange={set("course")}>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.code} – {c.name}</option>)}
        </select>
      </label>
      <label>Title
        <input value={form.title} onChange={set("title")} required maxLength={200} />
      </label>
      <label>Instructions
        <textarea value={form.instructions} onChange={set("instructions")} />
      </label>
      <div className="label">Submission type</div>
      <div className="radios">
        {[["code", "Code"], ["written", "Written response"], ["other", "Other"]].map(([value, text]) => (
          <label key={value} className="radio">
            <input type="radio" name="type" value={value}
                   checked={form.submission_type === value} onChange={set("submission_type")} />
            {text}
          </label>
        ))}
      </div>

      <div className="section">Due Dates</div>
      <div className="two">
        <label>Submission due
          <input type="datetime-local" value={form.submission_due} onChange={set("submission_due")} required />
        </label>
        <label>Review due
          <input type="datetime-local" value={form.review_due} onChange={set("review_due")} required />
        </label>
      </div>

      <div className="section">Peer Review</div>
      <label className="inline">Reviewers per submission
        <select value={form.reviewers_per_submission} onChange={set("reviewers_per_submission")}>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <p className="muted small-text">
        Reviewers are assigned automatically when the submission due date passes.
        Students never review their own work, and reviews are spread evenly.
      </p>

      {error && <div className="error">{error}</div>}
      <div className="actions">
        <a className="btn-outline" href="#/">Cancel</a>
        <button className="btn" disabled={busy || !courses.length}>Save Assignment</button>
      </div>
    </form>
  );
}