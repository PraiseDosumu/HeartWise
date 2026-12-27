// HeartWise Frontend — Part 1 (Navigation) + Part 2 (Authentication)

const API_BASE = location.protocol === "file:" ? "http://localhost:8000/api" : "/api";
const VIEWS = ["today", "history", "report", "ask"];

const state = {
  token: localStorage.getItem("hw_token"),
  user: JSON.parse(localStorage.getItem("hw_user") || "null"),
  authMode: "login", // "login" | "register"
  session: "evening", // "morning" | "evening"
  historyFilter: "all", // "all" | "morning" | "evening"
  readings: [],
  demoReadings: [],
  demoReports: [],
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

  if (activeView === "history") {
    loadHistory();
  }
  if (activeView === "report") {
    loadReports();
  }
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

function showScreen(screenId) {
  ["landing-screen", "auth-screen", "app-screen"].forEach((id) => {
    document.getElementById(id).classList.toggle("hidden", id !== screenId);
  });
}

function showApp() {
  const fullName = state.user && state.user.full_name ? state.user.full_name : "User";
  const firstName = fullName.trim().split(" ")[0];
  document.getElementById("user-name").textContent = fullName;
  document.getElementById("user-initial").textContent = firstName.charAt(0).toUpperCase();

  updateGreeting(firstName);
  resetReadingForm();
  loadTodayComparison();

  showScreen("app-screen");
  showView("today");
}

function logout() {
  state.token = null;
  state.user = null;
  localStorage.removeItem("hw_token");
  localStorage.removeItem("hw_user");

  resetAnalysisCard();
  renderComparison(null);
  document.getElementById("report-output").classList.add("hidden");
  document.getElementById("report-empty").classList.remove("hidden");
  document.getElementById("ask-result").classList.add("hidden");
  setAuthMode("login");
  showScreen("landing-screen");
}

function startDemoSession() {
  seedDemoReadings();
  saveSession("demo-token", { id: 1, full_name: "David", email: "david@example.com" });
  showApp();
}

function initLanding() {
  document.getElementById("landing-login-btn").addEventListener("click", () => {
    setAuthMode("login");
    showScreen("auth-screen");
  });
  document.getElementById("landing-register-btn").addEventListener("click", () => {
    setAuthMode("register");
    showScreen("auth-screen");
  });
  document.getElementById("hero-start-btn").addEventListener("click", () => {
    setAuthMode("register");
    showScreen("auth-screen");
  });
  document.getElementById("hero-demo-btn").addEventListener("click", startDemoSession);
  document.getElementById("auth-back-btn").addEventListener("click", () => showScreen("landing-screen"));
}

function initAuth() {
  document.getElementById("auth-tab-login").addEventListener("click", () => setAuthMode("login"));
  document.getElementById("auth-tab-register").addEventListener("click", () => setAuthMode("register"));
  document.getElementById("logout-btn").addEventListener("click", logout);

  // Offline demo login so the frontend can be tested before FastAPI is running
  document.getElementById("demo-login-btn").addEventListener("click", startDemoSession);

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
    seedDemoReadings();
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

// ---------- Part 6: History View (Trend Chart & Filterable Table) ----------
function seedDemoReadings() {
  if (state.demoReadings.length > 0) return;

  const sample = [
    { daysAgo: 0, hour: 7, min: 30, session: "morning", sys: 124, dia: 80, pulse: 70, notes: "Before breakfast" },
    { daysAgo: 1, hour: 19, min: 40, session: "evening", sys: 138, dia: 87, pulse: 75, notes: "After dinner" },
    { daysAgo: 1, hour: 7, min: 20, session: "morning", sys: 126, dia: 80, pulse: 69, notes: "Rested 5 min" },
    { daysAgo: 2, hour: 20, min: 0, session: "evening", sys: 141, dia: 89, pulse: 78, notes: "Busy workday" },
    { daysAgo: 2, hour: 7, min: 35, session: "morning", sys: 128, dia: 82, pulse: 71, notes: "" },
    { daysAgo: 3, hour: 19, min: 30, session: "evening", sys: 140, dia: 88, pulse: 77, notes: "" },
    { daysAgo: 3, hour: 7, min: 15, session: "morning", sys: 131, dia: 83, pulse: 72, notes: "" },
    { daysAgo: 4, hour: 19, min: 50, session: "evening", sys: 144, dia: 91, pulse: 79, notes: "Salty meal" },
    { daysAgo: 4, hour: 7, min: 40, session: "morning", sys: 133, dia: 84, pulse: 73, notes: "" },
  ];

  const now = new Date();
  state.demoReadings = sample.map((item, idx) => {
    const d = new Date(now);
    d.setDate(now.getDate() - item.daysAgo);
    d.setHours(item.hour, item.min, 0, 0);
    return {
      id: 1000 - idx,
      systolic: item.sys,
      diastolic: item.dia,
      pulse: item.pulse,
      session: item.session,
      measured_at: localDateTimeString(d),
      category: demoClassify(item.sys, item.dia),
      notes: item.notes || null,
    };
  });
}

function setHistoryFilter(filter) {
  state.historyFilter = filter;
  ["all", "morning", "evening"].forEach((key) => {
    document.getElementById("hist-filter-" + key).classList.toggle("active", key === filter);
  });
  renderHistory();
}

async function loadHistory() {
  if (state.token === "demo-token") {
    seedDemoReadings();
    state.readings = [...state.demoReadings];
    renderHistory();
    return;
  }

  try {
    state.readings = await apiRequest("/readings");
    renderHistory();
  } catch (err) {
    document.getElementById("history-body").innerHTML = "";
    document.getElementById("history-chart").innerHTML = "";
    const emptyEl = document.getElementById("history-empty");
    emptyEl.textContent = err.message;
    emptyEl.classList.remove("hidden");
  }
}

function renderHistory() {
  const list =
    state.historyFilter === "all"
      ? state.readings
      : state.readings.filter((r) => r.session === state.historyFilter);

  renderHistoryChart(list);
  renderHistoryTable(list);
}

function renderHistoryChart(list) {
  const wrap = document.getElementById("history-chart");
  if (!list.length) {
    wrap.innerHTML = '<p class="empty-note muted">No readings to chart yet.</p>';
    return;
  }

  const pts = [...list].reverse(); // oldest -> newest left to right
  const W = 680;
  const H = 210;
  const padL = 40;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const minY = 55;
  const maxY = 175;

  const x = (i) =>
    padL + (pts.length > 1 ? (i / (pts.length - 1)) * (W - padL - padR) : (W - padL - padR) / 2);
  const y = (v) =>
    padT + ((maxY - Math.max(minY, Math.min(maxY, v))) / (maxY - minY)) * (H - padT - padB);

  const sysPoints = pts.map((p, i) => x(i).toFixed(1) + "," + y(p.systolic).toFixed(1)).join(" ");
  const diaPoints = pts.map((p, i) => x(i).toFixed(1) + "," + y(p.diastolic).toFixed(1)).join(" ");
  const limitY = y(135).toFixed(1);

  const gridLines = [70, 90, 110, 130, 150, 170]
    .map(
      (v) =>
        '<line x1="' + padL + '" y1="' + y(v).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y(v).toFixed(1) + '" stroke="#e2e8f0" stroke-width="1" />' +
        '<text x="' + (padL - 8) + '" y="' + (y(v) + 4).toFixed(1) + '" text-anchor="end" fill="#64748b" font-size="12">' + v + "</text>"
    )
    .join("");

  const dots = pts
    .map(
      (p, i) =>
        '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.systolic).toFixed(1) + '" r="4" fill="#e11d48" />' +
        '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(p.diastolic).toFixed(1) + '" r="4" fill="#3b82f6" />'
    )
    .join("");

  wrap.innerHTML =
    '<svg class="history-svg" viewBox="0 0 ' + W + " " + H + '">' +
    gridLines +
    '<line x1="' + padL + '" y1="' + limitY + '" x2="' + (W - padR) + '" y2="' + limitY + '" stroke="#f59e0b" stroke-dasharray="5,4" stroke-width="1.5" />' +
    '<polyline fill="none" stroke="#e11d48" stroke-width="2.5" stroke-linejoin="round" points="' + sysPoints + '" />' +
    '<polyline fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-linejoin="round" points="' + diaPoints + '" />' +
    dots +
    "</svg>";
}

function renderHistoryTable(list) {
  const tbody = document.getElementById("history-body");
  const emptyEl = document.getElementById("history-empty");
  tbody.innerHTML = "";

  if (!list.length) {
    emptyEl.textContent = "No readings found for this filter.";
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");

  list.forEach((r) => {
    const tr = document.createElement("tr");
    const cssKey = CATEGORY_CSS[r.category] || "normal";
    const label = DEMO_GUIDANCE[r.category] ? DEMO_GUIDANCE[r.category].label : r.category;

    const tdDate = document.createElement("td");
    tdDate.textContent = formatDateTime(r.measured_at);

    const tdSess = document.createElement("td");
    tdSess.className = "session-cell";
    tdSess.textContent = r.session;

    const tdBp = document.createElement("td");
    tdBp.className = "bp-cell";
    tdBp.textContent = r.systolic + " / " + r.diastolic;

    const tdPulse = document.createElement("td");
    tdPulse.textContent = r.pulse !== null && r.pulse !== undefined ? String(r.pulse) : "–";

    const tdCat = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "badge badge-" + cssKey;
    badge.textContent = label;
    tdCat.appendChild(badge);

    const tdNotes = document.createElement("td");
    tdNotes.className = "notes-cell";
    tdNotes.textContent = r.notes || "–";

    const tdAct = document.createElement("td");
    const delBtn = document.createElement("button");
    delBtn.className = "btn-delete";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => deleteReading(r.id));
    tdAct.appendChild(delBtn);

    tr.append(tdDate, tdSess, tdBp, tdPulse, tdCat, tdNotes, tdAct);
    tbody.appendChild(tr);
  });
}

async function deleteReading(readingId) {
  if (!confirm("Delete this reading?")) return;

  if (state.token === "demo-token") {
    state.demoReadings = state.demoReadings.filter((r) => r.id !== readingId);
    state.readings = [...state.demoReadings];
    renderHistory();
    loadTodayComparison();
    return;
  }

  try {
    await apiRequest("/readings/" + readingId, { method: "DELETE" });
    await loadHistory();
    loadTodayComparison();
  } catch (err) {
    alert(err.message);
  }
}

function initHistory() {
  ["all", "morning", "evening"].forEach((key) => {
    document.getElementById("hist-filter-" + key).addEventListener("click", () => setHistoryFilter(key));
  });
}

// ---------- Part 7A: 7-Day Report ----------
function setReportError(message) {
  const errEl = document.getElementById("report-error");
  if (!message) {
    errEl.textContent = "";
    errEl.classList.add("hidden");
    return;
  }
  errEl.textContent = message;
  errEl.classList.remove("hidden");
}

function avgValues(nums) {
  if (!nums.length) return null;
  const sum = nums.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / nums.length) * 10) / 10;
}

function demoBuildReport() {
  seedDemoReadings();
  const list = [...state.demoReadings];
  if (!list.length) return null;

  const end = new Date();
  const start = new Date(end);
  start.setDate(end.getDate() - 6);
  const startStr = localDateTimeString(start).slice(0, 10);
  const endStr = localDateTimeString(end).slice(0, 10);

  const morning = list.filter((r) => r.session === "morning");
  const evening = list.filter((r) => r.session === "evening");

  const avgSys = avgValues(list.map((r) => r.systolic));
  const avgDia = avgValues(list.map((r) => r.diastolic));
  const mSys = avgValues(morning.map((r) => r.systolic));
  const mDia = avgValues(morning.map((r) => r.diastolic));
  const eSys = avgValues(evening.map((r) => r.systolic));
  const eDia = avgValues(evening.map((r) => r.diastolic));

  const avgCat = demoClassify(Math.round(avgSys), Math.round(avgDia));
  const avgLabel = DEMO_GUIDANCE[avgCat].label;
  const aboveHome = avgSys >= 135 || avgDia >= 85;

  const categoryCounts = {};
  list.forEach((r) => {
    categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;
  });

  const sysList = list.map((r) => r.systolic);
  const stats = {
    days: 7,
    readings_count: list.length,
    expected_readings: 14,
    adherence_pct: Math.round((1000 * list.length) / 14) / 10,
    overall: {
      count: list.length,
      systolic: { avg: avgSys, min: Math.min(...sysList), max: Math.max(...sysList) },
      diastolic: { avg: avgDia },
    },
    morning: {
      count: morning.length,
      systolic: mSys !== null ? { avg: mSys } : null,
      diastolic: mDia !== null ? { avg: mDia } : null,
    },
    evening: {
      count: evening.length,
      systolic: eSys !== null ? { avg: eSys } : null,
      diastolic: eDia !== null ? { avg: eDia } : null,
    },
    morning_vs_evening:
      mSys !== null && eSys !== null
        ? {
            systolic_diff: Math.round((eSys - mSys) * 10) / 10,
            diastolic_diff: Math.round((eDia - mDia) * 10) / 10,
          }
        : null,
    average_category: avgCat,
    average_category_label: avgLabel,
    category_counts: categoryCounts,
    systolic_trend_per_day: -1.2,
    above_home_threshold: aboveHome,
    sources: [
      { source: "WHO HEARTS Healthy-Lifestyle Module", page: 14 },
      { source: "WHO Salt Reduction Fact Sheet", page: null },
    ],
  };

  const summary =
    "Over 7 days you recorded " +
    list.length +
    " of 14 expected readings. Your average blood pressure was " +
    Math.round(avgSys) +
    "/" +
    Math.round(avgDia) +
    " mmHg (" +
    avgLabel +
    ").\n\n" +
    "WHO Priorities for Next Week:\n" +
    "• Keep salt intake below 5 g (under 1 teaspoon) per day, especially at evening meals.\n" +
    "• Rest quietly for 5 minutes before measuring to keep morning and evening conditions consistent.\n" +
    "• Aim for 150 minutes of moderate physical activity (such as brisk walking) across the week.";

  return {
    id: Date.now(),
    period_start: startStr,
    period_end: endStr,
    stats,
    summary,
    created_at: localDateTimeString(end),
  };
}

function renderReport(report) {
  const s = report.stats;
  const fmtAvg = (block) =>
    block && block.systolic && block.diastolic
      ? Math.round(block.systolic.avg) + " / " + Math.round(block.diastolic.avg)
      : "–";

  document.getElementById("report-period").textContent =
    report.period_start + " → " + report.period_end + " · 7-Day Home Protocol";

  document.getElementById("rep-avg-bp").textContent = fmtAvg(s.overall);
  const avgCss = CATEGORY_CSS[s.average_category] || "normal";
  const avgBadge = document.getElementById("rep-avg-badge");
  avgBadge.textContent = s.average_category_label || "–";
  avgBadge.className = "badge badge-" + avgCss;

  document.getElementById("rep-morning-bp").textContent = fmtAvg(s.morning);
  document.getElementById("rep-morning-note").textContent =
    (s.morning ? s.morning.count : 0) + " morning reading(s)";

  document.getElementById("rep-evening-bp").textContent = fmtAvg(s.evening);
  document.getElementById("rep-evening-note").textContent =
    s.morning_vs_evening
      ? signedNumber(Math.round(s.morning_vs_evening.systolic_diff)) + " mmHg vs morning"
      : (s.evening ? s.evening.count : 0) + " evening reading(s)";

  document.getElementById("rep-adherence").textContent =
    s.readings_count + " / " + s.expected_readings;
  document.getElementById("rep-adherence-note").textContent = s.adherence_pct + "% complete";

  document
    .getElementById("rep-threshold-alert")
    .classList.toggle("hidden", !s.above_home_threshold);

  // Stacked category distribution bar
  const bar = document.getElementById("rep-dist-bar");
  const legend = document.getElementById("rep-dist-legend");
  bar.innerHTML = "";
  legend.innerHTML = "";
  const counts = s.category_counts || {};
  const total = s.readings_count || 1;

  Object.keys(counts).forEach((cat) => {
    const count = counts[cat];
    const cssKey = CATEGORY_CSS[cat] || "normal";
    const label = DEMO_GUIDANCE[cat] ? DEMO_GUIDANCE[cat].label : cat;

    const seg = document.createElement("div");
    seg.className = "dist-seg dist-" + cssKey;
    seg.style.width = ((count / total) * 100).toFixed(1) + "%";
    bar.appendChild(seg);

    const pill = document.createElement("span");
    pill.className = "badge badge-" + cssKey;
    pill.textContent = label + " (" + count + ")";
    legend.appendChild(pill);
  });

  const rangeText =
    s.overall && s.overall.systolic
      ? "Systolic range: " + s.overall.systolic.min + "–" + s.overall.systolic.max + " mmHg"
      : "";
  const trendText =
    s.systolic_trend_per_day !== null && s.systolic_trend_per_day !== undefined
      ? " · Trend: " + signedNumber(s.systolic_trend_per_day) + " mmHg/day"
      : "";
  document.getElementById("rep-range-trend").textContent = rangeText + trendText;

  document.getElementById("rep-summary").textContent = report.summary || "";

  const srcWrap = document.getElementById("rep-sources");
  srcWrap.innerHTML = "";
  (s.sources || []).forEach((item) => {
    const chip = document.createElement("span");
    chip.className = "source-chip";
    chip.textContent = item.page ? item.source + ", p. " + item.page : item.source;
    srcWrap.appendChild(chip);
  });

  document.getElementById("report-empty").classList.add("hidden");
  document.getElementById("report-output").classList.remove("hidden");
}

function renderReportList(reports) {
  const listEl = document.getElementById("report-list");
  const emptyEl = document.getElementById("report-list-empty");
  listEl.innerHTML = "";

  if (!reports.length) {
    emptyEl.classList.remove("hidden");
    return;
  }
  emptyEl.classList.add("hidden");

  reports.forEach((rep) => {
    const li = document.createElement("li");
    li.className = "report-list-item";

    const span = document.createElement("span");
    span.textContent = rep.period_start + " → " + rep.period_end;

    const btn = document.createElement("button");
    btn.className = "btn-link";
    btn.textContent = "View report";
    btn.addEventListener("click", async () => {
      if (state.token === "demo-token") {
        renderReport(rep);
        return;
      }
      try {
        renderReport(await apiRequest("/reports/" + rep.id));
      } catch (err) {
        setReportError(err.message);
      }
    });

    li.append(span, btn);
    listEl.appendChild(li);
  });
}

async function loadReports() {
  setReportError("");
  if (state.token === "demo-token") {
    renderReportList(state.demoReports);
    return;
  }
  try {
    renderReportList(await apiRequest("/reports"));
  } catch (err) {
    setReportError(err.message);
  }
}

function initReport() {
  document.getElementById("print-report-btn").addEventListener("click", () => window.print());

  document.getElementById("generate-report-btn").addEventListener("click", async () => {
    setReportError("");

    if (state.token === "demo-token") {
      const rep = demoBuildReport();
      if (!rep) {
        setReportError("Record at least one reading before generating a report.");
        return;
      }
      state.demoReports.unshift(rep);
      renderReport(rep);
      renderReportList(state.demoReports);
      return;
    }

    const btn = document.getElementById("generate-report-btn");
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Generating…";

    try {
      const report = await apiRequest("/reports", { method: "POST", body: {} });
      renderReport(report);
      await loadReports();
    } catch (err) {
      setReportError(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  });
}

// ---------- Part 7B: Ask HeartWise (RAG Q&A) ----------
const DEMO_QA = {
  salt: {
    answer:
      "• WHO recommends consuming less than 5 grams of salt (just under 1 teaspoon, or under 2 g of sodium) per day for adults.\n• Limit processed foods, packaged snacks, and salty condiments; season meals with herbs, spices, or lemon instead.\n• HeartWise provides general health information and does not replace advice from a healthcare professional.",
    sources: [{ source: "WHO Salt Reduction Fact Sheet", page: null }],
  },
  exercise: {
    answer:
      "• WHO recommends 150–300 minutes of moderate aerobic activity (such as brisk walking or cycling) per week for adults.\n• Add muscle-strengthening activities on 2 or more days each week and limit prolonged sitting.\n• HeartWise provides general health information and does not replace advice from a healthcare professional.",
    sources: [{ source: "WHO Guidelines on Physical Activity (2020)", page: null }],
  },
  measure: {
    answer:
      "• Sit quietly for 5 minutes with your back supported and feet flat on the floor before measuring.\n• Rest your arm on a flat surface at heart level and avoid caffeine, exercise, or tobacco for 30 minutes beforehand.\n• Take readings at roughly the same time each morning and evening.\n• HeartWise provides general health information and does not replace advice from a healthcare professional.",
    sources: [{ source: "WHO HEARTS Technical Package", page: 12 }],
  },
  default: {
    answer:
      "• WHO recommends five key lifestyle measures to manage blood pressure: reducing salt under 5 g/day, eating more fruits and vegetables, getting regular physical activity, avoiding tobacco, and limiting alcohol.\n• HeartWise provides general health information and does not replace advice from a healthcare professional.",
    sources: [{ source: "WHO Hypertension Fact Sheet", page: null }],
  },
};

function demoAnswerQuestion(question) {
  const q = question.toLowerCase();
  if (q.includes("salt") || q.includes("sodium")) return DEMO_QA.salt;
  if (q.includes("exerc") || q.includes("walk") || q.includes("activ")) return DEMO_QA.exercise;
  if (q.includes("measur") || q.includes("cuff") || q.includes("accurat")) return DEMO_QA.measure;
  return DEMO_QA.default;
}

function renderAskAnswer(question, data) {
  document.getElementById("ask-question-title").textContent = question;

  const listEl = document.getElementById("ask-answer-list");
  listEl.innerHTML = "";
  String(data.answer || "")
    .split("\n")
    .map((line) => line.replace(/^[•\-*]\s*/, "").trim())
    .filter(Boolean)
    .forEach((line) => {
      const li = document.createElement("li");
      li.textContent = line;
      listEl.appendChild(li);
    });

  const srcWrap = document.getElementById("ask-sources");
  srcWrap.innerHTML = "";
  (data.sources || []).forEach((item) => {
    const chip = document.createElement("span");
    chip.className = "source-chip";
    chip.textContent = item.page ? item.source + ", p. " + item.page : item.source;
    srcWrap.appendChild(chip);
  });

  document.getElementById("ask-result").classList.remove("hidden");
}

async function submitQuestion(question) {
  const errEl = document.getElementById("ask-error");
  errEl.classList.add("hidden");
  errEl.textContent = "";

  const trimmed = question.trim();
  if (trimmed.length < 3) {
    errEl.textContent = "Please enter at least 3 characters.";
    errEl.classList.remove("hidden");
    return;
  }

  if (state.token === "demo-token") {
    renderAskAnswer(trimmed, demoAnswerQuestion(trimmed));
    return;
  }

  const btn = document.getElementById("ask-submit");
  const original = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Asking…";

  try {
    const data = await apiRequest("/advice/ask", { method: "POST", body: { question: trimmed } });
    renderAskAnswer(trimmed, data);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = original;
  }
}

function initAsk() {
  const chips = [
    "ask-chip-salt",
    "ask-chip-exercise",
    "ask-chip-measure",
  ];
  chips.forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("click", () => {
        const q = el.textContent;
        document.getElementById("ask-input").value = q;
        submitQuestion(q);
      });
    }
  });

  document.getElementById("ask-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("ask-input");
    submitQuestion(input.value);
  });
}

// ---------- Start ----------
document.addEventListener("DOMContentLoaded", () => {
  initNavigation();
  initLanding();
  initAuth();
  initReadingForm();
  initHistory();
  initReport();
  initAsk();

  if (state.token && state.user) {
    showApp();
  } else {
    showScreen("landing-screen");
  }
});
