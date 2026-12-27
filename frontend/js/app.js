// HeartWise Frontend — Part 1 (Navigation) + Part 2 (Authentication)

const API_BASE = location.protocol === "file:" ? "http://localhost:8000/api" : "/api";
const VIEWS = ["today", "history", "report", "ask"];

const state = {
  token: localStorage.getItem("hw_token"),
  user: JSON.parse(localStorage.getItem("hw_user") || "null"),
  authMode: "login", // "login" | "register"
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
  document.getElementById("user-name").textContent = fullName;
  document.getElementById("user-initial").textContent = fullName.trim().charAt(0).toUpperCase();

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

// ---------- Start ----------
document.addEventListener("DOMContentLoaded", () => {
  initNavigation();
  initAuth();

  if (state.token && state.user) {
    showApp();
  }
});
