"""WHO lifestyle guidance generator (RAG + LLM with clean WHO fallback)."""
import logging
import os

from dotenv import load_dotenv

from app.rag.retriever import retrieve, unique_sources

load_dotenv()
logger = logging.getLogger(__name__)

DISCLAIMER = (
    "HeartWise provides general health information and does not replace advice "
    "from a doctor or other healthcare professional."
)

SYSTEM_PROMPT = f"""You are HeartWise, a friendly assistant that gives lifestyle guidance for managing blood pressure.
Rules:
- Use ONLY the provided WHO CONTEXT.
- Do not diagnose or recommend, change, or stop any medication.
- Keep answers short (at most 4 bullet points) in plain language.
- End with: "{DISCLAIMER}"
"""

DEFAULT_MODELS = {"gemini": "gemini-2.5-flash", "openai": "gpt-4o-mini", "ollama": "llama3.2"}

FALLBACK_BY_CATEGORY = {
    "low": (
        "• Stay hydrated throughout the day and stand up slowly from seated positions.\n"
        "• Contact a healthcare professional if you experience dizziness or fainting.\n"
        f"• {DISCLAIMER}",
        [{"source": "WHO Hypertension Fact Sheet", "page": None}],
    ),
    "normal": (
        "• Maintain a balanced diet rich in fruits, vegetables, and whole grains.\n"
        "• Keep daily salt intake under 5 g (less than 1 teaspoon) and stay active for at least 150 minutes per week.\n"
        f"• {DISCLAIMER}",
        [{"source": "WHO Hypertension Fact Sheet", "page": None}, {"source": "WHO HEARTS Module", "page": 14}],
    ),
    "high_normal": (
        "• Aim for less than 5 g of salt (under 1 teaspoon) per day and limit processed foods.\n"
        "• Get at least 30 minutes of brisk walking or moderate physical activity most days.\n"
        "• Avoid tobacco use and limit alcohol intake.\n"
        f"• {DISCLAIMER}",
        [{"source": "WHO Salt Reduction Fact Sheet", "page": None}, {"source": "WHO HEARTS Module", "page": 14}],
    ),
    "grade_1": (
        "• Reduce sodium by cutting back on packaged snacks, salty sauces, and processed meals.\n"
        "• Eat more fruits and vegetables and aim for 150 minutes of moderate aerobic activity per week.\n"
        "• Continue recording morning and evening readings for 7 days to share with a healthcare professional.\n"
        f"• {DISCLAIMER}",
        [{"source": "WHO Hypertension Fact Sheet", "page": None}, {"source": "WHO HEARTS Technical Package", "page": 18}],
    ),
    "grade_2": (
        "• Rest quietly and continue taking scheduled morning and evening readings.\n"
        "• Avoid caffeine, tobacco, and strenuous exercise for 30 minutes before measuring.\n"
        "• Share your HeartWise 7-day summary with a healthcare professional soon.\n"
        f"• {DISCLAIMER}",
        [{"source": "WHO HEARTS Technical Package", "page": 22}],
    ),
    "urgent": (
        "• Follow the urgent re-measurement and emergency care steps above without delay.\n"
        "• Never start, stop, or change prescribed medication without guidance from a doctor.\n"
        f"• {DISCLAIMER}",
        [{"source": "WHO HEARTS Technical Package", "page": 24}],
    ),
}


def _call_llm(system: str, user: str) -> str | None:
    provider = os.getenv("LLM_PROVIDER", "none").lower()
    if provider == "none":
        return None
    model = os.getenv("LLM_MODEL") or DEFAULT_MODELS.get(provider)

    try:
        import httpx

        if provider == "gemini":
            r = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"]},
                json={
                    "system_instruction": {"parts": [{"text": system}]},
                    "contents": [{"role": "user", "parts": [{"text": user}]}],
                    "generationConfig": {"temperature": 0.2},
                },
                timeout=60,
            )
            r.raise_for_status()
            return r.json()["candidates"][0]["content"]["parts"][0]["text"].strip()

        if provider == "openai":
            r = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}"},
                json={
                    "model": model,
                    "temperature": 0.2,
                    "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                },
                timeout=60,
            )
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"].strip()

        if provider == "ollama":
            base = os.getenv("OLLAMA_URL", "http://localhost:11434").rstrip("/")
            r = httpx.post(
                f"{base}/api/chat",
                json={
                    "model": model,
                    "stream": False,
                    "options": {"temperature": 0.2},
                    "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                },
                timeout=120,
            )
            r.raise_for_status()
            return r.json()["message"]["content"].strip()
    except Exception:
        logger.exception("LLM call failed; falling back to WHO passages")
    return None


def _format_context(chunks: list[dict]) -> str:
    parts = []
    for i, c in enumerate(chunks, start=1):
        where = f"{c['source']}, p.{c['page']}" if c["page"] else c["source"]
        parts.append(f"[{i}] ({where})\n{c['text']}")
    return "\n\n".join(parts)


def advice_for_reading(category: str, label: str) -> tuple[str, list[dict]]:
    chunks = retrieve(f"WHO blood pressure lifestyle advice for {label}")
    if chunks:
        prompt = (
            f"CONTEXT:\n{_format_context(chunks)}\n\n"
            f"TASK:\nThe user's reading is '{label}'. Give practical WHO lifestyle recommendations."
        )
        answer = _call_llm(SYSTEM_PROMPT, prompt)
        if answer:
            return answer, unique_sources(chunks)
        snippets = "\n".join(f"• {c['text'][:280]}…" if len(c["text"]) > 280 else f"• {c['text']}" for c in chunks[:3])
        return f"{snippets}\n• {DISCLAIMER}", unique_sources(chunks)

    return FALLBACK_BY_CATEGORY.get(category, FALLBACK_BY_CATEGORY["normal"])


def answer_question(question: str) -> tuple[str, list[dict]]:
    chunks = retrieve(question)
    if chunks:
        prompt = f"CONTEXT:\n{_format_context(chunks)}\n\nTASK:\nAnswer the user's question: {question}"
        answer = _call_llm(SYSTEM_PROMPT, prompt)
        if answer:
            return answer, unique_sources(chunks)
        snippets = "\n".join(f"• {c['text'][:280]}…" if len(c["text"]) > 280 else f"• {c['text']}" for c in chunks[:3])
        return f"{snippets}\n• {DISCLAIMER}", unique_sources(chunks)

    q = question.lower()
    if "salt" in q or "sodium" in q:
        return (
            "• WHO recommends consuming less than 5 grams of salt (under 1 teaspoon, or <2 g sodium) per day for adults.\n"
            "• Limit processed foods and salty condiments; season meals with herbs, spices, or lemon instead.\n"
            f"• {DISCLAIMER}",
            [{"source": "WHO Salt Reduction Fact Sheet", "page": None}],
        )
    if "exerc" in q or "walk" in q or "activ" in q:
        return (
            "• WHO recommends 150–300 minutes of moderate aerobic activity (such as brisk walking or cycling) per week.\n"
            "• Include muscle-strengthening activities on 2 or more days a week.\n"
            f"• {DISCLAIMER}",
            [{"source": "WHO Guidelines on Physical Activity (2020)", "page": None}],
        )
    if "measur" in q or "cuff" in q or "accurat" in q:
        return (
            "• Sit quietly for 5 minutes with your back supported and feet flat on the floor before measuring.\n"
            "• Take 2 measurements spaced 1–2 minutes apart with your arm supported at heart level.\n"
            "• Avoid caffeine, exercise, and tobacco for 30 minutes beforehand.\n"
            f"• {DISCLAIMER}",
            [{"source": "WHO HEARTS Technical Package", "page": 12}],
        )
    return FALLBACK_BY_CATEGORY["high_normal"]
