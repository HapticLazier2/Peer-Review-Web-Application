// One helper for every request to the Django API.
// It sends the login cookie, and the CSRF token on anything that changes data.

function getCookie(name) {
  const match = document.cookie.split("; ").find((c) => c.startsWith(name + "="));
  return match ? decodeURIComponent(match.split("=")[1]) : "";
}

export class ApiError extends Error {
  constructor(status, data) {
    super(firstMessage(data) || `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }
}

// Django returns errors in a few shapes; pull out the first readable message.
function firstMessage(data) {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (data.detail) return String(data.detail);
  const v = Object.values(data)[0];
  return Array.isArray(v) ? String(v[0]) : typeof v === "string" ? v : "";
}

export async function api(method, url, body) {
  const opts = { method, credentials: "same-origin", headers: {} };
  if (method !== "GET") opts.headers["X-CSRFToken"] = getCookie("csrftoken");
  if (body instanceof FormData) {
    opts.body = body; // file uploads
  } else if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch("/api" + url, opts);
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      // The server sent something that isn't JSON, usually a Django error page.
      throw new ApiError(res.status, `Server error (${res.status}) on ${url}`);
    }
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

// Show dates like "Nov 14, 11:59 PM" in the viewer's own time zone.
export function formatDate(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

export const STATUS_LABELS = {
  not_started: "Not started",
  in_progress: "In progress",
  submitted: "Submitted",
};