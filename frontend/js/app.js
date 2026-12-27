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
  loadTodayComparison();

  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-screen").classList.remove("hidden");
  showView("today");
}

function logout() {
  state.token = null;
  state.user = null;
  localStorage.removeItem("hw_token");
  localStorage.removeItem("hw_user");

  resetAnalysisCard();
  renderComparison(null);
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
      const demoResult = demoAnalyzeReading(payload);
      state.demoReadings.unshift(demoResult.reading);
      const dayKey = String(demoResult.reading.measured_at).slice(0, 10);
      demoResult.comparison = demoBuildComparison(dayKey);
      renderAnalysis(demoResult);
      renderComparison(demoResult.comparison);
      resetReadingForm();
      setReadingMessage("success", "Reading saved and analysed (offline demo).");
      return;
    }

    const submitBtn = document.getElementById("reading-submit");
    const originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Saving…";

    try {
      const result = await apiRequest("/readings", { method: "POST", body: payload });
      renderAnalysis(result);
      renderComparison(result.comparison);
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

// ---------- Part 4: Instant Analysis & WHO Guidance ----------
const CATEGORY_CSS = {
  low: "low",
  normal: "normal",
  high_normal: "high-normal",
  grade_1: "grade-1",
  grade_2: "grade-2",
  urgent: "urgent",
};

const DEMO_GUIDANCE = {
  low: {
    label: "Low blood pressure",
    severity: 0,
    is_urgent: false,
    message:
      "Your reading is lower than usual. If you feel dizzy, faint, or unwell, sit or lie down and contact a healthcare professional.",
    advice:
      "• Stay hydrated throughout the day and stand up slowly from seated positions.\n• Monitor for symptoms such as dizziness or lightheadedness.",
    sources: [{ source: "WHO Hypertension Fact Sheet", page: null }],
  },
  normal: {
    label: "Normal",
    severity: 1,
    is_urgent: false,
    message: "Your blood pressure is in the normal range. Keep up your healthy daily habits.",
    advice:
      "• Maintain a balanced diet rich in fruits, vegetables, and whole grains.\n• Keep daily salt intake under 5 g (less than 1 teaspoon) and stay active for at least 150 minutes per week.",
    sources: [
      { source: "WHO Hypertension Fact Sheet", page: null },
      { source: "WHO HEARTS Healthy-Lifestyle Module", page: 14 },
    ],
  },
  high_normal: {
    label: "High-normal",
    severity: 2,
    is_urgent: false,
    message:
      "Your blood pressure is slightly above normal. Consistent lifestyle changes can help bring it down.",
    advice:
      "• Aim for less than 5 g of salt (under 1 teaspoon) per day and cut back on processed foods.\n• Get at least 30 minutes of brisk walking or moderate activity most days of the week.\n• Avoid tobacco use and limit alcohol intake.",
    sources: [
      { source: "WHO Salt Reduction Fact Sheet", page: null },
      { source: "WHO HEARTS Healthy-Lifestyle Module", page: 14 },
    ],
  },
  grade_1: {
    label: "Grade 1 hypertension",
    severity: 3,
    is_urgent: false,
    message:
      "Your reading is in the high range. If readings stay at this level, talk to a healthcare professional and focus on lifestyle changes.",
    advice:
      "• Reduce sodium by limiting packaged snacks, salty sauces, and processed meals.\n• Eat more potassium-rich fruits and vegetables and aim for regular aerobic exercise.\n• Keep recording morning and evening readings for 7 days to review with your doctor.",
    sources: [
      { source: "WHO Hypertension Fact Sheet", page: null },
      { source: "WHO HEARTS Technical Package", page: 18 },
    ],
  },
  grade_2: {
    label: "Grade 2 hypertension",
    severity: 4,
    is_urgent: false,
    message: "Your reading is high. Please arrange to see a healthcare professional soon.",
    advice:
      "• Rest quietly and re-check at your next scheduled morning or evening session.\n• Avoid caffeine, tobacco, and heavy exertion for 30 minutes before measuring.\n• Share your HeartWise 7-day log with a healthcare professional.",
    sources: [{ source: "WHO HEARTS Technical Package", page: 22 }],
  },
  urgent: {
    label: "Very high – Act now",
    severity: 5,
    is_urgent: true,
    message:
      "Your blood pressure is very high (≥180/110). Sit quietly for 5 minutes and measure again. If it is still 180/110 or higher, or if you have chest pain, shortness of breath, numbness or weakness, vision changes, or difficulty speaking, seek emergency medical care immediately.",
    advice:
      "• Follow the urgent re-measurement and emergency care steps above without delay.\n• Do not start, stop, or change prescribed medication without guidance from a doctor.",
    sources: [{ source: "WHO HEARTS Technical Package", page: 24 }],
  },
};

function demoClassify(systolic, diastolic) {
  if (systolic >= 180 || diastolic >= 110) return "urgent";
  if (systolic >= 160 || diastolic >= 100) return "grade_2";
  if (systolic >= 140 || diastolic >= 90) return "grade_1";
  if (systolic >= 130 || diastolic >= 85) return "high_normal";
  if (systolic < 90 || diastolic < 60) return "low";
  return "normal";
}

function demoAnalyzeReading(payload) {
  const category = demoClassify(payload.systolic, payload.diastolic);
  const info = DEMO_GUIDANCE[category];
  return {
    reading: {
      id: Date.now(),
      systolic: payload.systolic,
      diastolic: payload.diastolic,
      pulse: payload.pulse,
      session: payload.session,
      measured_at: payload.measured_at,
      category,
      notes: payload.notes,
    },
    analysis: {
      category,
      label: info.label,
      severity: info.severity,
      message: info.message,
      is_urgent: info.is_urgent,
    },
    advice: info.advice,
    sources: info.sources,
    comparison: null,
  };
}

function formatDateTime(isoString) {
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "Just now";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function resetAnalysisCard() {
  document.getElementById("analysis-content").classList.add("hidden");
  document.getElementById("analysis-empty").classList.remove("hidden");
}

function renderAnalysis(result) {
  const { reading, analysis, advice, sources } = result;
  const cssKey = CATEGORY_CSS[analysis.category] || "normal";
  const sessionLabel = reading.session === "morning" ? "Morning" : "Evening";

  document.getElementById("analysis-meta").textContent =
    sessionLabel + " · " + formatDateTime(reading.measured_at);
  document.getElementById("analysis-bp").textContent = reading.systolic + " / " + reading.diastolic;
  document.getElementById("analysis-pulse").textContent = reading.pulse ? "· " + reading.pulse + " bpm" : "";

  const badgeEl = document.getElementById("analysis-badge");
  badgeEl.textContent = analysis.label;
  badgeEl.className = "badge badge-" + cssKey;

  const bannerEl = document.getElementById("analysis-banner");
  bannerEl.textContent = analysis.message;
  bannerEl.className = "banner banner-" + cssKey;

  // Render WHO advice lines cleanly as list items
  const adviceList = document.getElementById("analysis-advice");
  adviceList.innerHTML = "";
  const lines = String(advice || "")
    .split("\n")
    .map((line) => line.replace(/^[•\-*]\s*/, "").trim())
    .filter(Boolean);

  lines.forEach((line) => {
    const li = document.createElement("li");
    li.textContent = line;
    adviceList.appendChild(li);
  });

  // Render WHO source chips
  const sourceList = document.getElementById("analysis-sources");
  sourceList.innerHTML = "";
  (sources || []).forEach((item) => {
    const chip = document.createElement("span");
    chip.className = "source-chip";
    chip.textContent = item.page ? item.source + ", p. " + item.page : item.source;
    sourceList.appendChild(chip);
  });

  document.getElementById("analysis-empty").classList.add("hidden");
  document.getElementById("analysis-content").classList.remove("hidden");
}

// ---------- Part 5: Morning vs Evening Comparison ----------
function signedNumber(n) {
  return n > 0 ? "+" + n : String(n);
}

function diffPhrase(diff) {
  if (diff > 0) return diff + " mmHg higher";
  if (diff < 0) return Math.abs(diff) + " mmHg lower";
  return "the same";
}

function demoBuildComparison(dayStr) {
  const sameDay = state.demoReadings.filter((r) => String(r.measured_at).slice(0, 10) === dayStr);
  const morning = sameDay.find((r) => r.session === "morning");
  const evening = sameDay.find((r) => r.session === "evening");
  if (!morning || !evening) return null;

  const sysDiff = evening.systolic - morning.systolic;
  const diaDiff = evening.diastolic - morning.diastolic;
  const pulseDiff =
    evening.pulse !== null && morning.pulse !== null ? evening.pulse - morning.pulse : null;

  let summary =
    "Evening reading " +
    evening.systolic +
    "/" +
    evening.diastolic +
    " vs morning " +
    morning.systolic +
    "/" +
    morning.diastolic +
    ": systolic is " +
    diffPhrase(sysDiff) +
    ", diastolic is " +
    diffPhrase(diaDiff) +
    ".";

  if (pulseDiff !== null) {
    summary += " Pulse changed by " + signedNumber(pulseDiff) + " bpm.";
  }
  if (Math.abs(sysDiff) >= 20 || Math.abs(diaDiff) >= 10) {
    summary +=
      " This is a noticeable difference between morning and evening. Mention it to a healthcare professional if it keeps happening.";
  }

  return {
    date: dayStr,
    morning,
    evening,
    systolic_diff: sysDiff,
    diastolic_diff: diaDiff,
    pulse_diff: pulseDiff,
    summary,
  };
}

function renderComparison(comparison) {
  const emptyEl = document.getElementById("comparison-empty");
  const contentEl = document.getElementById("comparison-content");

  if (!comparison) {
    contentEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    return;
  }

  const m = comparison.morning;
  const e = comparison.evening;
  const mCss = CATEGORY_CSS[m.category] || "normal";
  const eCss = CATEGORY_CSS[e.category] || "normal";
  const mLabel = DEMO_GUIDANCE[m.category] ? DEMO_GUIDANCE[m.category].label : m.category;
  const eLabel = DEMO_GUIDANCE[e.category] ? DEMO_GUIDANCE[e.category].label : e.category;

  const dateObj = new Date(comparison.date + "T00:00:00");
  document.getElementById("cmp-date").textContent = isNaN(dateObj.getTime())
    ? comparison.date
    : dateObj.toLocaleDateString(undefined, { dateStyle: "medium" });

  const deltaPill = document.getElementById("cmp-delta-pill");
  deltaPill.textContent =
    signedNumber(comparison.systolic_diff) +
    " / " +
    signedNumber(comparison.diastolic_diff) +
    " mmHg in evening";
  deltaPill.className =
    "badge " + (comparison.systolic_diff > 5 ? "badge-high-normal" : "badge-normal");

  document.getElementById("cmp-morning-bp").textContent = m.systolic + " / " + m.diastolic;
  const mBadge = document.getElementById("cmp-morning-badge");
  mBadge.textContent = mLabel;
  mBadge.className = "badge badge-" + mCss;

  document.getElementById("cmp-diff-bp").textContent =
    signedNumber(comparison.systolic_diff) + " / " + signedNumber(comparison.diastolic_diff);
  document.getElementById("cmp-pulse-diff").textContent =
    comparison.pulse_diff !== null
      ? "Pulse " + signedNumber(comparison.pulse_diff) + " bpm"
      : "mmHg";

  document.getElementById("cmp-evening-bp").textContent = e.systolic + " / " + e.diastolic;
  const eBadge = document.getElementById("cmp-evening-badge");
  eBadge.textContent = eLabel;
  eBadge.className = "badge badge-" + eCss;

  document.getElementById("cmp-summary").textContent = comparison.summary;

  emptyEl.classList.add("hidden");
  contentEl.classList.remove("hidden");
}

async function loadTodayComparison() {
  const todayStr = localDateTimeString(new Date()).slice(0, 10);
  if (state.token === "demo-token") {
    renderComparison(demoBuildComparison(todayStr));
    return;
  }
  try {
    const comparison = await apiRequest("/readings/compare?day=" + todayStr);
    renderComparison(comparison);
  } catch {
    renderComparison(null);
  }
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
