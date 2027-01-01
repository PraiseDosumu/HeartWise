// dashboard.html controller — Record a Reading, Instant Analysis & Morning vs Evening Comparison

import { apiRequest } from "./api.js";
import { isDemoMode, requireAuth } from "./auth.js";
import { initMoodCheckin } from "./mood.js";
import {
  categoryLabel,
  demoAnalyzeReading,
  demoBuildComparison,
  getDemoReadings,
  saveDemoReadings,
  seedDemoReadings,
} from "./demo.js";
import {
  CATEGORY_CSS,
  formatDateTime,
  localDateTimeString,
  renderBulletList,
  renderSourceChips,
  signedNumber,
} from "./utils.js";

let currentSession = "evening";

function updateGreeting(firstName) {
  const hour = new Date().getHours();
  const timeWord = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const sessionLabel = hour < 12 ? "Morning Check-in" : "Evening Check-in";
  document.getElementById("today-greeting").textContent = "Good " + timeWord + ", " + firstName;
  document.getElementById("today-subtitle").textContent = "Daily Blood Pressure · " + sessionLabel;
}

function setSession(session) {
  currentSession = session;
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

// ---------- Instant Analysis & WHO Guidance ----------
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

  renderBulletList(document.getElementById("analysis-advice"), advice);
  renderSourceChips(document.getElementById("analysis-sources"), sources);

  document.getElementById("analysis-empty").classList.add("hidden");
  document.getElementById("analysis-content").classList.remove("hidden");
}

// ---------- Morning vs Evening Comparison ----------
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
  mBadge.textContent = categoryLabel(m.category);
  mBadge.className = "badge badge-" + mCss;

  document.getElementById("cmp-diff-bp").textContent =
    signedNumber(comparison.systolic_diff) + " / " + signedNumber(comparison.diastolic_diff);
  document.getElementById("cmp-pulse-diff").textContent =
    comparison.pulse_diff !== null
      ? "Pulse " + signedNumber(comparison.pulse_diff) + " bpm"
      : "mmHg";

  document.getElementById("cmp-evening-bp").textContent = e.systolic + " / " + e.diastolic;
  const eBadge = document.getElementById("cmp-evening-badge");
  eBadge.textContent = categoryLabel(e.category);
  eBadge.className = "badge badge-" + eCss;

  document.getElementById("cmp-summary").textContent = comparison.summary;

  emptyEl.classList.add("hidden");
  contentEl.classList.remove("hidden");
}

async function loadTodayComparison() {
  const todayStr = localDateTimeString(new Date()).slice(0, 10);
  if (isDemoMode()) {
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

// ---------- Page Init ----------
const user = requireAuth();
if (user) {
  const firstName = (user.full_name || "User").trim().split(" ")[0];
  updateGreeting(firstName);
  resetReadingForm();
  loadTodayComparison();
  initMoodCheckin();

  document.getElementById("sess-morning").addEventListener("click", () => setSession("morning"));
  document.getElementById("sess-evening").addEventListener("click", () => setSession("evening"));

  document.getElementById("reading-time").addEventListener("change", (e) => {
    const picked = new Date(e.target.value);
    if (!isNaN(picked.getTime())) {
      setSession(picked.getHours() < 12 ? "morning" : "evening");
    }
  });

  const readingForm = document.getElementById("reading-form");
  readingForm.noValidate = true; // Handle all validation dynamically in JS

  readingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setReadingMessage(null, "");

    const sysRaw = document.getElementById("reading-sys").value.trim();
    const diaRaw = document.getElementById("reading-dia").value.trim();
    const systolic = Number(sysRaw);
    const diastolic = Number(diaRaw);
    const pulseRaw = document.getElementById("reading-pulse").value.trim();
    const pulse = pulseRaw ? Number(pulseRaw) : null;
    const measuredAt = document.getElementById("reading-time").value || localDateTimeString(new Date());
    const notes = document.getElementById("reading-notes").value.trim() || null;

    if (!sysRaw || isNaN(systolic) || systolic < 60 || systolic > 260) {
      setReadingMessage("error", "Systolic must be a number between 60 and 260 mmHg.");
      return;
    }
    if (!diaRaw || isNaN(diastolic) || diastolic < 30 || diastolic > 160) {
      setReadingMessage("error", "Diastolic must be a number between 30 and 160 mmHg.");
      return;
    }
    if (systolic <= diastolic) {
      setReadingMessage("error", "Systolic (upper number) must be higher than diastolic.");
      return;
    }
    if (pulse !== null && (isNaN(pulse) || pulse < 30 || pulse > 220)) {
      setReadingMessage("error", "Pulse must be a number between 30 and 220 bpm.");
      return;
    }
    if (notes && notes.length > 500) {
      setReadingMessage("error", "Notes must be 500 characters or fewer.");
      return;
    }

    const payload = {
      systolic,
      diastolic,
      pulse,
      session: currentSession,
      measured_at: measuredAt,
      notes,
    };

    if (isDemoMode()) {
      const demoResult = demoAnalyzeReading(payload);
      const list = getDemoReadings();
      list.unshift(demoResult.reading);
      saveDemoReadings(list);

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
