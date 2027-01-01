// Daily Mood Check-in module (optional, user-owned daily record via /api/moods)

import { apiRequest } from "./api.js";
import { isDemoMode } from "./auth.js";
import { localDateTimeString } from "./utils.js";

const MOOD_LEVELS = [
  { key: "very_low", label: "Very low", badge: "badge-grade-2" },
  { key: "low", label: "Low", badge: "badge-grade-1" },
  { key: "neutral", label: "Neutral", badge: "badge-high-normal" },
  { key: "good", label: "Good", badge: "badge-normal" },
  { key: "very_good", label: "Very good", badge: "badge-low" },
];

const MOOD_TAGS = ["calm", "stressed", "anxious", "sad", "irritable", "tired"];
const MAX_TAGS = 5;

let selectedMood = null;
let selectedTags = new Set();

function todayDateString() {
  return localDateTimeString(new Date()).slice(0, 10);
}

function moodInfo(key) {
  return MOOD_LEVELS.find((m) => m.key === key) || { label: key, badge: "badge-low" };
}

function getDemoMoods() {
  return JSON.parse(localStorage.getItem("hw_demo_moods") || "[]");
}

function saveDemoMoods(list) {
  localStorage.setItem("hw_demo_moods", JSON.stringify(list));
}

function setMoodMessage(type, message) {
  const errEl = document.getElementById("mood-error");
  const okEl = document.getElementById("mood-success");
  errEl.classList.add("hidden");
  okEl.classList.add("hidden");
  errEl.textContent = "";
  okEl.textContent = "";

  if (!message) return;
  const target = type === "error" ? errEl : okEl;
  target.textContent = message;
  target.classList.remove("hidden");
}

function syncMoodSelectionUI() {
  MOOD_LEVELS.forEach(({ key }) => {
    const btn = document.getElementById("mood-opt-" + key);
    if (btn) btn.classList.toggle("active", selectedMood === key);
  });

  MOOD_TAGS.forEach((tag) => {
    const chip = document.getElementById("mood-tag-" + tag);
    if (chip) chip.classList.toggle("active", selectedTags.has(tag));
  });
}

function renderMoodList(entries) {
  const listEl = document.getElementById("mood-list");
  const emptyEl = document.getElementById("mood-empty");
  listEl.innerHTML = "";

  if (!entries.length) {
    emptyEl.classList.remove("hidden");
    return;
  }
  emptyEl.classList.add("hidden");

  entries.slice(0, 7).forEach((entry) => {
    const li = document.createElement("li");
    li.className = "report-list-item";

    const main = document.createElement("div");
    main.className = "mood-entry-main";

    const dateSpan = document.createElement("span");
    dateSpan.textContent = entry.entry_date;

    const info = moodInfo(entry.mood);
    const badge = document.createElement("span");
    badge.className = "badge " + info.badge;
    badge.textContent = info.label;

    main.append(dateSpan, badge);

    (entry.tags || []).forEach((tag) => {
      const tagChip = document.createElement("span");
      tagChip.className = "source-chip";
      tagChip.textContent = tag;
      main.appendChild(tagChip);
    });

    if (entry.note) {
      const noteSpan = document.createElement("span");
      noteSpan.className = "small-text muted";
      noteSpan.textContent = "— " + entry.note;
      main.appendChild(noteSpan);
    }

    const delBtn = document.createElement("button");
    delBtn.className = "btn-delete";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => deleteMood(entry.id));

    li.append(main, delBtn);
    listEl.appendChild(li);
  });
}

function updateTriggerButton(todayEntry) {
  const triggerBtn = document.getElementById("open-mood-btn");
  if (!triggerBtn) return;
  if (todayEntry) {
    const info = moodInfo(todayEntry.mood);
    triggerBtn.textContent = "Mood: " + info.label + " ✓";
    triggerBtn.classList.add("done");
  } else {
    triggerBtn.textContent = "+ Mood Check-in";
    triggerBtn.classList.remove("done");
  }
}

function openMoodModal() {
  const modal = document.getElementById("mood-modal");
  if (!modal) return;
  setMoodMessage(null, "");
  modal.classList.remove("hidden");
}

function closeMoodModal(markDismissed = false) {
  const modal = document.getElementById("mood-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  if (markDismissed) {
    sessionStorage.setItem("hw_mood_dismissed_" + todayDateString(), "1");
  }
}

async function loadMoods(autoPromptIfMissing = false) {
  let entries = [];
  if (isDemoMode()) {
    entries = getDemoMoods();
  } else {
    try {
      entries = await apiRequest("/moods");
    } catch {
      entries = [];
    }
  }

  renderMoodList(entries);

  // Pre-fill today's entry if already logged
  const today = todayDateString();
  const todayEntry = entries.find((e) => e.entry_date === today);
  updateTriggerButton(todayEntry);

  if (todayEntry) {
    selectedMood = todayEntry.mood;
    selectedTags = new Set(todayEntry.tags || []);
    document.getElementById("mood-note").value = todayEntry.note || "";
    syncMoodSelectionUI();
  } else if (
    autoPromptIfMissing &&
    !sessionStorage.getItem("hw_mood_dismissed_" + today)
  ) {
    setTimeout(openMoodModal, 450);
  }
}

async function deleteMood(entryId) {
  if (!confirm("Delete this mood check-in?")) return;

  if (isDemoMode()) {
    const remaining = getDemoMoods().filter((e) => e.id !== entryId);
    saveDemoMoods(remaining);
    renderMoodList(remaining);
    updateTriggerButton(remaining.find((e) => e.entry_date === todayDateString()));
    return;
  }

  try {
    await apiRequest("/moods/" + entryId, { method: "DELETE" });
    await loadMoods();
  } catch (err) {
    setMoodMessage("error", err.message);
  }
}

export function initMoodCheckin() {
  if (!document.getElementById("mood-form")) return;

  const openBtn = document.getElementById("open-mood-btn");
  const closeBtn = document.getElementById("close-mood-btn");
  const skipBtn = document.getElementById("skip-mood-btn");
  const modal = document.getElementById("mood-modal");

  if (openBtn) openBtn.addEventListener("click", openMoodModal);
  if (closeBtn) closeBtn.addEventListener("click", () => closeMoodModal(true));
  if (skipBtn) skipBtn.addEventListener("click", () => closeMoodModal(true));
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeMoodModal(true);
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && !modal.classList.contains("hidden")) {
      closeMoodModal(true);
    }
  });

  MOOD_LEVELS.forEach(({ key }) => {
    const btn = document.getElementById("mood-opt-" + key);
    if (btn) {
      btn.addEventListener("click", () => {
        selectedMood = key;
        setMoodMessage(null, "");
        syncMoodSelectionUI();
      });
    }
  });

  MOOD_TAGS.forEach((tag) => {
    const chip = document.getElementById("mood-tag-" + tag);
    if (chip) {
      chip.addEventListener("click", () => {
        if (selectedTags.has(tag)) {
          selectedTags.delete(tag);
          setMoodMessage(null, "");
        } else if (selectedTags.size >= MAX_TAGS) {
          setMoodMessage("error", "You can select up to 5 tags.");
          return;
        } else {
          selectedTags.add(tag);
          setMoodMessage(null, "");
        }
        syncMoodSelectionUI();
      });
    }
  });

  const moodForm = document.getElementById("mood-form");
  moodForm.noValidate = true; // Handle all validation dynamically in JS

  moodForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setMoodMessage(null, "");

    if (!selectedMood) {
      setMoodMessage("error", "Please pick a mood level first.");
      return;
    }

    const today = todayDateString();
    const note = document.getElementById("mood-note").value.trim() || null;
    if (note && note.length > 500) {
      setMoodMessage("error", "Mood note must be 500 characters or fewer.");
      return;
    }
    const payload = {
      mood: selectedMood,
      entry_date: today,
      tags: Array.from(selectedTags),
      note,
    };

    if (isDemoMode()) {
      const list = getDemoMoods().filter((item) => item.entry_date !== today);
      list.unshift({
        id: Date.now(),
        ...payload,
        created_at: localDateTimeString(new Date()),
      });
      saveDemoMoods(list);
      renderMoodList(list);
      updateTriggerButton(list[0]);
      setMoodMessage("success", "Today's mood saved (offline demo).");
      return;
    }

    const submitBtn = document.getElementById("mood-submit");
    const original = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = "Saving…";

    try {
      await apiRequest("/moods/" + today, { method: "PUT", body: payload });
      await loadMoods();
      setMoodMessage("success", "Today's mood check-in saved.");
    } catch (err) {
      setMoodMessage("error", err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = original;
    }
  });

  loadMoods(true);
}
