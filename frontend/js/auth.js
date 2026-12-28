// Session management, route guard, and auth.html page controller

import { apiRequest } from "./api.js";
import { seedDemoReadings } from "./demo.js";

export function getToken() {
  return localStorage.getItem("hw_token");
}

export function getUser() {
  return JSON.parse(localStorage.getItem("hw_user") || "null");
}

export function isDemoMode() {
  return getToken() === "demo-token";
}

export function saveSession(token, user) {
  localStorage.setItem("hw_token", token);
  localStorage.setItem("hw_user", JSON.stringify(user));
}

export function logout() {
  localStorage.removeItem("hw_token");
  localStorage.removeItem("hw_user");
  window.location.href = "index.html";
}

export function startDemoSession() {
  seedDemoReadings();
  saveSession("demo-token", { id: 1, full_name: "David", email: "david@example.com" });
  window.location.href = "dashboard.html";
}

export function requireAuth() {
  const token = getToken();
  const user = getUser();
  if (!token || !user) {
    window.location.href = "auth.html";
    return null;
  }

  const fullName = user.full_name || "User";
  const firstName = fullName.trim().split(" ")[0];
  const userNameEl = document.getElementById("user-name");
  const userInitEl = document.getElementById("user-initial");
  const logoutBtn = document.getElementById("logout-btn");

  if (userNameEl) userNameEl.textContent = fullName;
  if (userInitEl) userInitEl.textContent = firstName.charAt(0).toUpperCase();
  if (logoutBtn) logoutBtn.addEventListener("click", logout);

  return user;
}

// ---------- auth.html Controller ----------
let authMode = "login";

function setAuthError(message) {
  const errEl = document.getElementById("auth-error");
  if (!errEl) return;
  if (!message) {
    errEl.textContent = "";
    errEl.classList.add("hidden");
    return;
  }
  errEl.textContent = message;
  errEl.classList.remove("hidden");
}

function setAuthMode(mode) {
  authMode = mode;
  const isRegister = mode === "register";

  document.getElementById("auth-tab-login").classList.toggle("active", !isRegister);
  document.getElementById("auth-tab-register").classList.toggle("active", isRegister);
  document.getElementById("auth-name-field").classList.toggle("hidden", !isRegister);
  document.getElementById("auth-submit").textContent = isRegister ? "Create account" : "Log in";
  setAuthError("");
}

function initAuthPage() {
  if (getToken() && getUser()) {
    window.location.href = "dashboard.html";
    return;
  }

  const params = new URLSearchParams(window.location.search);
  setAuthMode(params.get("mode") === "register" ? "register" : "login");

  document.getElementById("auth-tab-login").addEventListener("click", () => setAuthMode("login"));
  document.getElementById("auth-tab-register").addEventListener("click", () => setAuthMode("register"));
  document.getElementById("demo-login-btn").addEventListener("click", startDemoSession);

  document.getElementById("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthError("");

    const fullName = document.getElementById("auth-name").value.trim();
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;

    if (authMode === "register" && !fullName) {
      setAuthError("Please enter your full name.");
      return;
    }
    if (!email || !email.includes("@")) {
      setAuthError("Please enter a valid email address.");
      return;
    }
    if (authMode === "register" && password.length < 8) {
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
      if (authMode === "register") {
        await apiRequest("/register", {
          method: "POST",
          body: { full_name: fullName, email, password },
        });
      }

      const loginResult = await apiRequest("/login", {
        method: "POST",
        body: { email, password },
      });

      const user = loginResult.user || {
        id: 0,
        full_name: fullName || email.split("@")[0],
        email,
      };
      saveSession(loginResult.access_token, user);
      window.location.href = "dashboard.html";
    } catch (err) {
      setAuthError(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });
}

if (document.getElementById("auth-form")) {
  initAuthPage();
}
