// dashboard.html controller — 2-Measurement Clinical Session Form, Instant Analysis & Morning vs Evening Comparison

import { apiRequest } from "./api.js";
import { isDemoMode, requireAuth } from "./auth.js";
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

function updateGreeting(firstName, statusSuffix) {
  const hour = new Date().getHours();
  const timeWord = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  const sessionLabel = statusSuffix || (hour < 12 ? "Morning Check-in" : "Evening Check-in");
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

function validateMeasurement(label, sys, dia) {
  if (!sys || sys < 60 || sys > 260) return label + ": Systolic must be between 60 and 260 mmHg.";
  if (!dia || dia < 30 || dia > 160) return label + ": Diastolic must be between 30 and 160 mmHg.";
  if (sys <= dia) return label + ": Systolic (upper number) must be higher than diastolic.";
  return null;
}

// ---------- Instant Analysis & WHO Guidance ----------
function renderAnalysis(result) {
  const { reading, analysis, advice, sources } = result;
  const cssKey = CATEGORY_CSS[analysis.category] || "normal";
  const sessionLabel = reading.session === "morning" ? "Morning" : "Evening";

  document.getElementById("analysis-meta").textContent =
    sessionLabel + " average · " + formatDateTime(reading.measured_at);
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
    comparison.pulse_diff !== null && comparison.pulse_diff !== undefined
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

async function loadDashboardStatus(firstName) {
  if (isDemoMode()) return;
  try {
    const data = await apiRequest("/dashboard");
    const ts = data.today_sessions;
    if (ts.morning_completed && ts.evening_completed) {
      updateGreeting(firstName, "Morning & Evening Completed ✓");
    } else if (ts.morning_completed) {
      updateGreeting(firstName, "Morning Done · Evening Pending");
      setSession("evening");
    } else if (ts.evening_completed) {
      updateGreeting(firstName, "Evening Done");
    }
  } catch {
    // Ignore if backend is starting up
  }
}

// ---------- Page Init ----------
const user = requireAuth();
if (user) {
  const firstName = (user.full_name || "User").trim().split(" ")[0];
  updateGreeting(firstName);
  resetReadingForm();
  loadDashboardStatus(firstName);
  loadTodayComparison();

  document.getElementById("sess-morning").addEventListener("click", () => setSession("morning"));
  document.getElementById("sess-evening").addEventListener("click", () => setSession("evening"));

  document.getElementById("reading-time").addEventListener("change", (e) => {
    const picked = new Date(e.target.value);
    if (!isNaN(picked.getTime())) {
      setSession(picked.getHours() < 12 ? "morning" : "evening");
    }
  });

  document.getElementById("reading-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setReadingMessage(null, "");

    const sys1 = Number(document.getElementById("reading-sys-1").value);
    const dia1 = Number(document.getElementById("reading-dia-1").value);
    const sys2 = Number(document.getElementById("reading-sys-2").value);
    const dia2 = Number(document.getElementById("reading-dia-2").value);
    const pulseRaw = document.getElementById("reading-pulse").value.trim();
    const pulse = pulseRaw ? Number(pulseRaw) : null;
    const measuredAt = document.getElementById("reading-time").value || localDateTimeString(new Date());
    const notes = document.getElementById("reading-notes").value.trim() || null;

    const err1 = validateMeasurement("Measurement 1", sys1, dia1);
    if (err1) { setReadingMessage("error", err1); return; }
    const err2 = validateMeasurement("Measurement 2", sys2, dia2);
    if (err2) { setReadingMessage("error", err2); return; }
    if (pulse !== null && (pulse < 30 || pulse > 220)) {
      setReadingMessage("error", "Pulse must be between 30 and 220 bpm.");
      return;
    }

    const avgSys = Math.round((sys1 + sys2) / 2);
    const avgDia = Math.round((dia1 + dia2) / 2);

    if (isDemoMode()) {
      const demoResult = demoAnalyzeReading({
        systolic: avgSys,
        diastolic: avgDia,
        pulse,
        session: currentSession,
        measured_at: measuredAt,
        notes: notes || "Readings: " + sys1 + "/" + dia1 + " & " + sys2 + "/" + dia2,
      });
      const list = getDemoReadings();
      list.unshift(demoResult.reading);
      saveDemoReadings(list);

      const dayKey = String(demoResult.reading.measured_at).slice(0, 10);
      demoResult.comparison = demoBuildComparison(dayKey);
      renderAnalysis(demoResult);
      renderComparison(demoResult.comparison);
      resetReadingForm();
      setReadingMessage("success", "Session saved and analysed (offline demo).");
      return;
    }

    const submitBtn = document.getElementById("reading-submit");
    const originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Saving…";

    try {
      // Step 1: Create today's reading session
      const sessionRes = await apiRequest("/sessions", {
        method: "POST",
        body: { session: currentSession },
      });

      // Step 2: Submit the 2 clinical measurements for that session
      const saved = await apiRequest("/measurements", {
        method: "POST",
        body: {
          session_id: sessionRes.session_id,
          measurements: [
            { systolic: sys1, diastolic: dia1 },
            { systolic: sys2, diastolic: dia2 },
          ],
        },
      });

      // Step 3: Get deterministic classification + WHO RAG guidance
      const adviceRes = await apiRequest(
        "/advice/reading?systolic=" + avgSys + "&diastolic=" + avgDia
      );

      renderAnalysis({
        reading: {
          systolic: avgSys,
          diastolic: avgDia,
          pulse,
          session: currentSession,
          measured_at: saved[0] ? saved[0].recorded_at : measuredAt,
        },
        analysis: adviceRes.analysis,
        advice: adviceRes.advice,
        sources: adviceRes.sources,
      });

      await loadTodayComparison();
      await loadDashboardStatus(firstName);
      resetReadingForm();
      setReadingMessage("success", "Session saved and analysed.");
    } catch (err) {
      setReadingMessage("error", err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = originalLabel;
    }
  });
}
