// report.html controller — 7-Day Weekly Blood Pressure Report

import { apiRequest } from "./api.js";
import { isDemoMode, requireAuth } from "./auth.js";
import {
  categoryLabel,
  demoBuildReport,
  demoClassify,
  getDemoReports,
  saveDemoReports,
} from "./demo.js";
import { CATEGORY_CSS, renderSourceChips, signedNumber } from "./utils.js";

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

  const bar = document.getElementById("rep-dist-bar");
  const legend = document.getElementById("rep-dist-legend");
  bar.innerHTML = "";
  legend.innerHTML = "";
  const counts = s.category_counts || {};
  const total = s.readings_count || 1;

  Object.keys(counts).forEach((cat) => {
    const count = counts[cat];
    const cssKey = CATEGORY_CSS[cat] || "normal";

    const seg = document.createElement("div");
    seg.className = "dist-seg dist-" + cssKey;
    seg.style.width = ((count / total) * 100).toFixed(1) + "%";
    bar.appendChild(seg);

    const pill = document.createElement("span");
    pill.className = "badge badge-" + cssKey;
    pill.textContent = categoryLabel(cat) + " (" + count + ")";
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
  renderSourceChips(document.getElementById("rep-sources"), s.sources);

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
      if (isDemoMode()) {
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
  if (isDemoMode()) {
    renderReportList(getDemoReports());
    return;
  }
  renderReportList([]);
}

async function fetchLiveWeeklyReport() {
  const data = await apiRequest("/weekly-summary");
  const m = data.morning_average;
  const e = data.evening_average;
  const trends = data.daily_trends || [];

  const totalMeasurements = (m.measurement_count || 0) + (e.measurement_count || 0);
  if (totalMeasurements === 0) {
    throw new Error("No readings recorded in the last 7 days.");
  }

  const mSessions = Math.round((m.measurement_count || 0) / 2);
  const eSessions = Math.round((e.measurement_count || 0) / 2);
  const totalSessions = mSessions + eSessions;

  const sysValues = [];
  const diaValues = [];
  const categoryCounts = {};

  trends.forEach((day) => {
    if (day.morning_average_systolic !== null) {
      sysValues.push(day.morning_average_systolic);
      diaValues.push(day.morning_average_diastolic);
      const c = demoClassify(day.morning_average_systolic, day.morning_average_diastolic);
      categoryCounts[c] = (categoryCounts[c] || 0) + 1;
    }
    if (day.evening_average_systolic !== null) {
      sysValues.push(day.evening_average_systolic);
      diaValues.push(day.evening_average_diastolic);
      const c = demoClassify(day.evening_average_systolic, day.evening_average_diastolic);
      categoryCounts[c] = (categoryCounts[c] || 0) + 1;
    }
  });

  const avgSys = Math.round(sysValues.reduce((a, v) => a + v, 0) / sysValues.length);
  const avgDia = Math.round(diaValues.reduce((a, v) => a + v, 0) / diaValues.length);
  const adviceRes = await apiRequest("/advice/reading?systolic=" + avgSys + "&diastolic=" + avgDia);

  const periodStart = trends.length ? trends[0].date : "";
  const periodEnd = trends.length ? trends[trends.length - 1].date : "";
  const aboveHome = avgSys >= 135 || avgDia >= 85;

  const headline =
    "Over 7 days you completed " +
    totalSessions +
    " of 14 expected sessions (" +
    totalMeasurements +
    " measurements). Your average blood pressure was " +
    avgSys +
    "/" +
    avgDia +
    " mmHg (" +
    adviceRes.analysis.label +
    ").";

  return {
    period_start: periodStart,
    period_end: periodEnd,
    summary: headline + "\n\n" + adviceRes.advice,
    stats: {
      readings_count: totalSessions,
      expected_readings: 14,
      adherence_pct: Math.round((1000 * totalSessions) / 14) / 10,
      overall: {
        systolic: {
          avg: avgSys,
          min: Math.round(Math.min(...sysValues)),
          max: Math.round(Math.max(...sysValues)),
        },
        diastolic: { avg: avgDia },
      },
      morning: {
        count: mSessions,
        systolic: m.average_systolic !== null ? { avg: m.average_systolic } : null,
        diastolic: m.average_diastolic !== null ? { avg: m.average_diastolic } : null,
      },
      evening: {
        count: eSessions,
        systolic: e.average_systolic !== null ? { avg: e.average_systolic } : null,
        diastolic: e.average_diastolic !== null ? { avg: e.average_diastolic } : null,
      },
      morning_vs_evening:
        m.average_systolic !== null && e.average_systolic !== null
          ? {
              systolic_diff: Math.round((e.average_systolic - m.average_systolic) * 10) / 10,
              diastolic_diff: Math.round((e.average_diastolic - m.average_diastolic) * 10) / 10,
            }
          : null,
      average_category: adviceRes.analysis.category,
      average_category_label: adviceRes.analysis.label,
      category_counts: categoryCounts,
      systolic_trend_per_day: null,
      above_home_threshold: aboveHome,
      sources: adviceRes.sources,
    },
  };
}

if (requireAuth()) {
  document.getElementById("print-report-btn").addEventListener("click", () => window.print());

  document.getElementById("generate-report-btn").addEventListener("click", async () => {
    setReportError("");

    if (isDemoMode()) {
      const rep = demoBuildReport();
      if (!rep) {
        setReportError("Record at least one reading before generating a report.");
        return;
      }
      const list = getDemoReports();
      list.unshift(rep);
      saveDemoReports(list);
      renderReport(rep);
      renderReportList(list);
      return;
    }

    const btn = document.getElementById("generate-report-btn");
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Generating…";

    try {
      const report = await fetchLiveWeeklyReport();
      renderReport(report);
    } catch (err) {
      setReportError(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  });

  loadReports();
}
