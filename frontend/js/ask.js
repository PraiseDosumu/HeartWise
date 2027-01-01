// ask.html controller — Ask HeartWise (WHO RAG Q&A)

import { apiRequest } from "./api.js";
import { isDemoMode, requireAuth } from "./auth.js";
import { demoAnswerQuestion } from "./demo.js";
import { renderBulletList, renderSourceChips } from "./utils.js";

function renderAskAnswer(question, data) {
  document.getElementById("ask-question-title").textContent = question;
  renderBulletList(document.getElementById("ask-answer-list"), data.answer);
  renderSourceChips(document.getElementById("ask-sources"), data.sources);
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
  if (trimmed.length > 1000) {
    errEl.textContent = "Question must be 1000 characters or fewer.";
    errEl.classList.remove("hidden");
    return;
  }

  if (isDemoMode()) {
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

if (requireAuth()) {
  ["ask-chip-salt", "ask-chip-exercise", "ask-chip-measure"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("click", () => {
        const q = el.textContent;
        document.getElementById("ask-input").value = q;
        submitQuestion(q);
      });
    }
  });

  const askForm = document.getElementById("ask-form");
  askForm.noValidate = true; // Handle all validation dynamically in JS

  askForm.addEventListener("submit", (e) => {
    e.preventDefault();
    submitQuestion(document.getElementById("ask-input").value);
  });
}
