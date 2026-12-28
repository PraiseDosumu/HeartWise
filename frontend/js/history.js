// history.html controller — Trend Chart & Filterable Readings Table

import { apiRequest } from "./api.js";
import { isDemoMode, requireAuth } from "./auth.js";
import {
  categoryLabel,
  demoClassify,
  getDemoReadings,
  saveDemoReadings,
  seedDemoReadings,
} from "./demo.js";
import { CATEGORY_CSS, formatDateTime } from "./utils.js";

let allReadings = [];
let activeFilter = "all";

function setFilter(filter) {
  activeFilter = filter;
  ["all", "morning", "evening"].forEach((key) => {
    document.getElementById("hist-filter-" + key).classList.toggle("active", key === filter);
  });
  renderHistory();
}

function renderChart(list) {
  const wrap = document.getElementById("history-chart");
  if (!list.length) {
    wrap.innerHTML = '<p class="empty-note muted">No readings to chart yet.</p>';
    return;
  }

  const pts = [...list].reverse();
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

function renderTable(list) {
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
    badge.textContent = categoryLabel(r.category);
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

function renderHistory() {
  const filtered =
    activeFilter === "all"
      ? allReadings
      : allReadings.filter((r) => r.session === activeFilter);
  renderChart(filtered);
  renderTable(filtered);
}

async function loadHistory() {
  if (isDemoMode()) {
    seedDemoReadings();
    allReadings = getDemoReadings();
    renderHistory();
    return;
  }

  try {
    const data = await apiRequest("/readings/history");
    allReadings = (data.sessions || [])
      .filter((s) => s.measurements && s.measurements.length > 0)
      .map((s) => {
        const ms = s.measurements;
        const avgSys = Math.round(ms.reduce((a, m) => a + m.systolic, 0) / ms.length);
        const avgDia = Math.round(ms.reduce((a, m) => a + m.diastolic, 0) / ms.length);
        const detail = ms.map((m) => m.systolic + "/" + m.diastolic).join(" & ");
        return {
          id: ms[0].session_id,
          systolic: avgSys,
          diastolic: avgDia,
          pulse: null,
          session: s.session,
          measured_at: ms[0].recorded_at || s.session_date,
          category: demoClassify(avgSys, avgDia),
          notes: "Readings: " + detail,
        };
      });
    renderHistory();
  } catch (err) {
    document.getElementById("history-body").innerHTML = "";
    document.getElementById("history-chart").innerHTML = "";
    const emptyEl = document.getElementById("history-empty");
    emptyEl.textContent = err.message;
    emptyEl.classList.remove("hidden");
  }
}

async function deleteReading(readingId) {
  if (!confirm("Delete this reading?")) return;

  if (isDemoMode()) {
    allReadings = getDemoReadings().filter((r) => r.id !== readingId);
    saveDemoReadings(allReadings);
    renderHistory();
    return;
  }

  try {
    await apiRequest("/sessions/" + readingId, { method: "DELETE" });
    await loadHistory();
  } catch (err) {
    alert(err.message);
  }
}

if (requireAuth()) {
  ["all", "morning", "evening"].forEach((key) => {
    document.getElementById("hist-filter-" + key).addEventListener("click", () => setFilter(key));
  });
  loadHistory();
}
