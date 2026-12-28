// Shared formatting and safe DOM rendering helpers

export const CATEGORY_CSS = {
  low: "low",
  normal: "normal",
  high_normal: "high-normal",
  grade_1: "grade-1",
  grade_2: "grade-2",
  urgent: "urgent",
};

export function localDateTimeString(date) {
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

export function formatDateTime(isoString) {
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "Just now";
  return d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function signedNumber(n) {
  return n > 0 ? "+" + n : String(n);
}

export function renderBulletList(listEl, text) {
  listEl.innerHTML = "";
  String(text || "")
    .split("\n")
    .map((line) => line.replace(/^[•\-*]\s*/, "").trim())
    .filter(Boolean)
    .forEach((line) => {
      const li = document.createElement("li");
      li.textContent = line;
      listEl.appendChild(li);
    });
}

export function renderSourceChips(containerEl, sources) {
  containerEl.innerHTML = "";
  (sources || []).forEach((item) => {
    const chip = document.createElement("span");
    chip.className = "source-chip";
    chip.textContent = item.page ? item.source + ", p. " + item.page : item.source;
    containerEl.appendChild(chip);
  });
}
