// HeartWise Frontend — Part 1 (Navigation) + Part 2 (Authentication)

const API_BASE = location.protocol === "file:" ? "http://localhost:8000/api" : "/api";
const VIEWS = ["today", "history", "report", "ask"];

const state = {
  token: localStorage.getItem("hw_token"),
  user: JSON.parse(localStorage.getItem("hw_user") || "null"),
  authMode: "login", // "login" | "register"
  session: "evening", // "morning" | "evening"
  demoReadings: [],
};

// ---------- Shared API Helper ----------
async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json" };
  if (state.token) {
    headers.Authorization = "Bearer " + state.token;
  }

  let response;
  try {
    response = await fetch(API_BASE + path, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the HeartWise server. Is FastAPI running?");
  }

  if (response.status === 401 && state.token) {
    logout();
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

// ---------- Part 1: Navigation ----------
function showView(activeView) {
  VIEWS.forEach((name) => {
    const section = document.getElementById("view-" + name);
    const desktopBtn = document.getElementById("nav-" + name);
    const mobileBtn = document.getElementById("mnav-" + name);

    const isActive = name === activeView;

    if (section) {
      section.classList.toggle("hidden", !isActive);
    }
    if (desktopBtn) {
      desktopBtn.classList.toggle("active", isActive);
    }
    if (mobileBtn) {
      mobileBtn.classList.toggle("active", isActive);
    }
  });
}

function initNavigation() {
  VIEWS.forEach((name) => {
    const desktopBtn = document.getElementById("nav-" + name);
    const mobileBtn = document.getElementById("mnav-" + name);

    if (desktopBtn) {
      desktopBtn.addEventListener("click", () => showView(name));
    }
    if (mobileBtn) {
      mobileBtn.addEventListener("click", () => showView(name));
    }
  });
}

// ---------- Part 2: Authentication ----------
function setAuthError(message) {
  const errEl = document.getElementById("auth-error");
  if (!message) {
    errEl.textContent = "";
    errEl.classList.add("hidden");
    return;
  }
  errEl.textContent = message;
  errEl.classList.remove("hidden");
}

function setAuthMode(mode) {
  state.authMode = mode;
  const isRegister = mode === "register";

  document.getElementById("auth-tab-login").classList.toggle("active", !isRegister);
  document.getElementById("auth-tab-register").classList.toggle("active", isRegister);
  document.getElementById("auth-name-field").classList.toggle("hidden", !isRegister);
  document.getElementById("auth-submit").textContent = isRegister ? "Create account" : "Log in";
  setAuthError("");
}

function saveSession(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem("hw_token", token);
  localStorage.setItem("hw_user", JSON.stringify(user));
}

function showApp() {
  const fullName = state.user && state.user.full_name ? state.user.full_name : "User";
  const firstName = fullName.trim().split(" ")[0];
  document.getElementById("user-name").textContent = fullName;
  document.getElementById("user-initial").textContent = firstName.charAt(0).toUpperCase();

  updateGreeting(firstName);
  resetReadingForm();

  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-screen").classList.remove("hidden");
  showView("today");
}

function logout() {
  state.token = null;
  state.user = null;
  localStorage.removeItem("hw_token");
  localStorage.removeItem("hw_user");

  document.getElementById("app-screen").classList.add("hidden");
  document.getElementById("auth-screen").classList.remove("hidden");
  setAuthMode("login");
}

function initAuth() {
  document.getElementById("auth-tab-login").addEventListener("click", () => setAuthMode("login"));
  document.getElementById("auth-tab-register").addEventListener("click", () => setAuthMode("register"));
  document.getElementById("logout-btn").addEventListener("click", logout);

  // Offline demo login so the frontend can be tested before FastAPI is running
  document.getElementById("demo-login-btn").addEventListener("click", () => {
    saveSession("demo-token", { id: 1, full_name: "David", email: "david@example.com" });
    showApp();
  });

  document.getElementById("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthError("");

    const fullName = document.getElementById("auth-name").value.trim();
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;

    // Basic client-side validation
    if (state.authMode === "register" && !fullName) {
      setAuthError("Please enter your full name.");
      return;
    }
    if (!email || !email.includes("@")) {
      setAuthError("Please enter a valid email address.");
      return;
    }
    if (state.authMode === "register" && password.length < 8) {
      setAuthError("Password must be at least 8 characters.");
      return;
    }
    if (!password) {
      setAuthError("Please enter your password.");
      return;
    }

    const submitBtn = document.getElementById("auth-submit");
    const originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Please wait…";

    try {
      const path = state.authMode === "register" ? "/auth/register" : "/auth/login";
      const body =
        state.authMode === "register"
          ? { full_name: fullName, email, password }
          : { email, password };

      const result = await apiRequest(path, { method: "POST", body });
      saveSession(result.access_token, result.user);
      document.getElementById("auth-form").reset();
      showApp();
    } catch (err) {
      setAuthError(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });
}

// ---------- Part 3: Record a Reading Form ----------
function localDateTimeString(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    date.getFullYear() +
    "-" +
    pad(date.getMonth() + 1) +
    "-" +
    pad(date.getDate()) +
    "T" +
    pad(date.getHours()) +
    ":" +
    pad(date.getMinutes())
  );
}

function updateGreeting(firstName) {
  const hour = new Date().getHours();
  const timeWord = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const sessionLabel = hour < 12 ? "Morning Check-in" : "Evening Check-in";
  document.getElementById("today-greeting").textContent = "Good " + timeWord + ", " + firstName;
  document.getElementById("today-subtitle").textContent = "Daily Blood Pressure · " + sessionLabel;
}

function setSession(session) {
  state.session = session;
  document.getElementById("sess-morning").classList.toggle("active", session === "morning");
  document.getElementById("sess-evening").classList.toggle("active", session === "evening");
}

function setReadingMessage(type, message) {
  const errEl = document.getElementById("reading-error");
  const okEl = document.getElementById("reading-success");
  errEl.classList.add("hidden");
  okEl.classList.add("hidden");
  errEl.textContent = "";
  okEl.textContent = "";

  if (!message) return;
  const target = type === "error" ? errEl : okEl;
  target.textContent = message;
  target.classList.remove("hidden");
}

function resetReadingForm() {
  const now = new Date();
  document.getElementById("reading-form").reset();
  document.getElementById("reading-time").value = localDateTimeString(now);
  setSession(now.getHours() < 12 ? "morning" : "evening");
  setReadingMessage(null, "");
}

function initReadingForm() {
  document.getElementById("sess-morning").addEventListener("click", () => setSession("morning"));
  document.getElementById("sess-evening").addEventListener("click", () => setSession("evening"));
  document.getElementById("goto-report-btn").addEventListener("click", () => showView("report"));

  document.getElementById("reading-time").addEventListener("change", (e) => {
    const picked = new Date(e.target.value);
    if (!isNaN(picked.getTime())) {
      setSession(picked.getHours() < 12 ? "morning" : "evening");
    }
  });

  document.getElementById("reading-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setReadingMessage(null, "");

    const systolic = Number(document.getElementById("reading-sys").value);
    const diastolic = Number(document.getElementById("reading-dia").value);
    const pulseRaw = document.getElementById("reading-pulse").value.trim();
    const pulse = pulseRaw ? Number(pulseRaw) : null;
    const measuredAt = document.getElementById("reading-time").value || localDateTimeString(new Date());
    const notes = document.getElementById("reading-notes").value.trim() || null;

    // Client-side validation matching backend schemas.py
    if (!systolic || systolic < 60 || systolic > 260) {
      setReadingMessage("error", "Systolic must be between 60 and 260 mmHg.");
      return;
    }
    if (!diastolic || diastolic < 30 || diastolic > 160) {
      setReadingMessage("error", "Diastolic must be between 30 and 160 mmHg.");
      return;
    }
    if (systolic <= diastolic) {
      setReadingMessage("error", "Systolic (upper number) must be higher than diastolic.");
      return;
    }
    if (pulse !== null && (pulse < 30 || pulse > 220)) {
      setReadingMessage("error", "Pulse must be between 30 and 220 bpm.");
      return;
    }

    const payload = {
      systolic,
      diastolic,
      pulse,
      session: state.session,
      measured_at: measuredAt,
      notes,
    };

    // Offline demo mode (when logged in with "Continue with offline demo")
    if (state.token === "demo-token") {
      state.demoReadings.unshift(payload);
      const pulseText = pulse ? " · " + pulse + " bpm" : "";
      document.getElementById("analysis-placeholder-text").textContent =
        "Saved " + state.session + " reading: " + systolic + "/" + diastolic + " mmHg" + pulseText +
        ". Part 4 will display your full classification and WHO lifestyle guidance here.";
      resetReadingForm();
      setReadingMessage("success", "Reading saved (offline demo).");
      return;
    }

    const submitBtn = document.getElementById("reading-submit");
    const originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Saving…";

    try {
      const result = await apiRequest("/readings", { method: "POST", body: payload });
      const r = result.reading;
      document.getElementById("analysis-placeholder-text").textContent =
        "Saved " + r.session + " reading: " + r.systolic + "/" + r.diastolic + " mmHg (" + result.analysis.label + ").";
      resetReadingForm();
      setReadingMessage("success", "Reading saved and analysed.");
    } catch (err) {
      setReadingMessage("error", err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });
}

// ---------- Start ----------
document.addEventListener("DOMContentLoaded", () => {
  initNavigation();
  initAuth();
  initReadingForm();

  if (state.token && state.user) {
    showApp();
  }
});
