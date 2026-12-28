// Centralized API helper for FastAPI endpoints

// Same-origin when served by FastAPI on port 8000; otherwise call local FastAPI directly
export const API_BASE =
  location.protocol !== "file:" && location.port === "8000"
    ? ""
    : "http://localhost:8000";

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem("hw_token");
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers.Authorization = "Bearer " + token;
  }

  let response;
  try {
    response = await fetch(API_BASE + path, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the HeartWise server at " + (API_BASE || location.origin) + ". Is FastAPI running?");
  }

  if (response.status === 401 && token) {
    localStorage.removeItem("hw_token");
    localStorage.removeItem("hw_user");
    window.location.href = "auth.html";
    throw new Error("Your session has expired. Please log in again.");
  }

  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof data.detail === "string"
        ? data.detail
        : Array.isArray(data.detail)
          ? data.detail.map((d) => String(d.msg).replace(/^Value error, /, "")).join(" ")
          : "Something went wrong. Please try again.";
    throw new Error(message);
  }

  return data;
}
