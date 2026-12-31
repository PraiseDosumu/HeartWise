# HeartWise – Project Brief & System Design

**Stack:** HTML / CSS / vanilla JavaScript · FastAPI (Python) · MySQL · RAG for WHO lifestyle guidance

---

## 1. Overview & Architecture

HeartWise is a web application for tracking blood pressure at home. Users record morning and evening readings; the app analyses each reading, provides World Health Organization (WHO)-based lifestyle guidance via a RAG system, compares morning and evening results, tracks history, and generates a 7-day report.

```mermaid
flowchart LR
    UI["Frontend (HTML/CSS/JS)"] -->|REST + JWT (/api/*)| API["FastAPI"]
    API --> DB[("MySQL")]
    API --> SVC["Services (classifier, comparison, report)"]
    API --> RAG["RAG Module"]
    RAG --> VS[("Vector Store (ChromaDB)")]
    RAG --> LLM["LLM (Gemini / OpenAI / Ollama)"]
    DOCS["WHO documents (knowledge_base/)"] -->|ingest: chunk + embed| VS
```

> [!IMPORTANT]
> **Classifying readings is rule-based, never done by the LLM.** Category labels and urgent warnings (e.g. ≥180/110) come from fixed thresholds in `services/classifier.py`, so they are deterministic and testable. The RAG/LLM only writes the explanatory lifestyle advice around that result.

---

## 2. Reading Analysis (`services/classifier.py`)

Uses ISH 2020 categories, aligned with WHO guidance (home readings run lower, so a 7-day home average ≥135/85 is treated as elevated):

| Category | Systolic | | Diastolic | Action |
|---|---|---|---|---|
| Low (hypotension) | < 90 | or | < 60 | Info + advise consulting a clinician if symptomatic |
| Normal | < 130 | and | < 85 | Positive reinforcement |
| High-normal | 130–139 | or | 85–89 | Lifestyle advice (RAG) |
| Grade 1 hypertension | 140–159 | or | 90–99 | Lifestyle advice + recommend clinician review |
| Grade 2 hypertension | ≥ 160 | or | ≥ 100 | Advise seeing a doctor soon |
| **Urgent** | ≥ 180 | or | ≥ 110 | Re-measure after 5 min; if still high or there are symptoms (chest pain, breathlessness, weakness, vision or speech problems), seek emergency care |

When systolic and diastolic fall into different categories, the higher one wins. Validate input ranges (SYS 60–260, DIA 30–160, pulse 30–220, and SYS > DIA).

---

## 3. Core User Flow (David's Day)

```mermaid
sequenceDiagram
    participant D as David
    participant FE as Frontend
    participant API as FastAPI
    participant DB as MySQL
    participant RAG as RAG
    D->>FE: Enters evening reading
    FE->>API: POST /api/readings {systolic, diastolic, pulse, session: "evening"}
    API->>API: validate + classify (services/classifier.py)
    API->>DB: save reading
    API->>RAG: get lifestyle advice for category
    RAG-->>API: advice + WHO sources
    API->>DB: save recommendation & fetch today's morning reading
    API->>API: compare morning vs evening (services/comparison.py)
    API-->>FE: {reading, analysis, advice, sources, comparison}
    FE-->>D: Result card + comparison + updated history
```

**Morning vs evening comparison (`services/comparison.py`):** for the same calendar day, compute Δsystolic, Δdiastolic, and Δpulse plus a short interpretation (e.g. "Evening systolic is 12 mmHg higher than this morning"). Session defaults from the time of day (before 12:00 = morning, 12:00+ = evening) and can be overridden by the user.

---

## 4. Seven-Day Report (`services/report.py`)

Follows the standard home-monitoring protocol: 7 days, morning and evening (14 expected readings).

- Overall and morning/evening averages, ranges, and population standard deviation for
  systolic, diastolic, and available pulse readings (a missing pulse series is `null`)
- Category distribution (count of readings per category)
- Systolic trend (linear slope in mmHg/day over the 7 days)
- Adherence (readings taken ÷ 14 expected)
- Flag when 7-day home average is ≥135/85 mmHg
- RAG-generated personalised lifestyle priorities with WHO sources
- History chart (Chart.js on the frontend); optional PDF export

Generated on demand via `POST /api/reports` (or triggered automatically once 7 days of readings exist).

---

## 5. RAG Design (`app/rag/`)

| Stage | Choice |
|---|---|
| Corpus (`knowledge_base/`) | WHO hypertension fact sheet, WHO HEARTS technical package (Healthy-lifestyle module), WHO guidance on salt, physical activity, tobacco, and alcohol (`.pdf`, `.txt`, `.md`) |
| Ingestion (`ingest.py`) | Offline script (`python -m app.rag.ingest`): load docs → chunk (~250–300 tokens with overlap, keeping source + page metadata) → embed → store in `vector_store/` |
| Vector store | ChromaDB (local persistent store in `rag/vector_store/`, gitignored) |
| Retrieval (`retriever.py`) | Cosine similarity search over `vector_store/`, top-k = 4 |
| Generation (`generator.py`) | Configurable LLM (`gemini`, `openai`, `ollama`, or `none` fallback that returns retrieved WHO passages directly) |
| Output | Short, plain-language lifestyle advice + **citations** (source file and page) |

**Guardrails**
- Answer only from retrieved WHO context; if nothing relevant is found, say so clearly
- No diagnosis and no medication advice; always include a medical disclaimer
- Urgent messages are hard-coded in `services/classifier.py` and never generated by the LLM
- Cache advice per category to reduce LLM latency and cost

---

## 6. Data Model (MySQL)

```mermaid
erDiagram
    USERS ||--o{ READINGS : records
    USERS ||--o{ REPORTS : receives
    READINGS ||--o| RECOMMENDATIONS : has
    USERS {
        int id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        datetime created_at
    }
    READINGS {
        int id PK
        int user_id FK
        smallint systolic
        smallint diastolic
        smallint pulse
        enum session "morning|evening"
        datetime measured_at
        varchar category
        varchar notes
        datetime created_at
    }
    RECOMMENDATIONS {
        int id PK
        int reading_id FK
        text advice
        json sources
        datetime created_at
    }
    REPORTS {
        int id PK
        int user_id FK
        date period_start
        date period_end
        json stats
        text summary
        datetime created_at
    }
```

ORM: SQLAlchemy 2.x + PyMySQL driver. At startup, `Base.metadata.create_all()` creates
missing tables in the configured MySQL database; it does not alter existing tables.

---

## 7. API Endpoints

FastAPI serves the REST API under `/api/*` and the static frontend from `/` so everything runs from one origin during development.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | API and database readiness (`SELECT 1`; 503 if the database is unavailable) |
| POST | `/api/auth/register` | Create account + return JWT |
| POST | `/api/auth/login` | Log in + return JWT |
| GET | `/api/auth/me` | Current authenticated user |
| POST | `/api/readings` | Save + classify + advise + compare |
| GET | `/api/readings?start=&end=` | Reading history |
| GET | `/api/readings/compare?day=` | Morning vs evening comparison |
| DELETE | `/api/readings/{id}` | Remove an erroneous entry |
| POST | `/api/reports` | Generate 7-day report |
| GET | `/api/reports`, `/api/reports/{id}` | List or view saved reports |
| POST | `/api/advice/ask` | Free-text lifestyle question (RAG) |

---

## 8. Project Structure

```
heartwise/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── db/
│   │   │   ├── __init__.py
│   │   │   └── database.py        # MySQL engine, SessionLocal, Base, get_db
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   └── models.py          # User, Reading, Recommendation, Report
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   └── schemas.py         # Pydantic request/response schemas
│   │   ├── security/
│   │   │   ├── __init__.py
│   │   │   └── auth.py            # bcrypt password helpers, JWT tokens, get_current_user
│   │   ├── services/              # Pure business logic (kept out of main.py)
│   │   │   ├── __init__.py
│   │   │   ├── classifier.py      # Rule-based BP category & urgent rules
│   │   │   ├── comparison.py      # Morning vs evening comparison
│   │   │   └── report.py          # 7-day statistics & trend calculation
│   │   ├── rag/                   # WHO lifestyle recommendation system
│   │   │   ├── __init__.py
│   │   │   ├── ingest.py          # Offline: docs → chunks → embeddings
│   │   │   ├── retriever.py       # Similarity search
│   │   │   ├── generator.py       # Prompt + LLM call → advice + sources
│   │   │   ├── knowledge_base/    # WHO source documents (PDF/TXT/MD)
│   │   │   └── vector_store/      # Generated ChromaDB store (gitignored)
│   │   └── main.py                # FastAPI app, CORS, API routes, static frontend mount
│   ├── requirements.txt
│   └── .env.example               # Copy to .env (gitignored)
├── docs/
│   ├── project-brief.md           # This document
│   └── reference/                 # Supplied UI screenshots
├── frontend/
│   ├── css/styles.css
│   ├── js/app.js
│   └── index.html                 # Single-page app (login, dashboard, history, report, ask)
├── .gitignore
└── README.md
```

**Commands (from `backend/`):**
- Build vector store: `python -m app.rag.ingest`
- Run dev server: `uvicorn app.main:app --reload`

---

## 9. Suggested Team Split & Milestones

| Workstream | Suggested Owner | Deliverables |
|---|---|---|
| Backend & Database | Teammate 1 | MySQL setup, `db/`, `models/`, `schemas/`, `security/`, `services/` (classifier, comparison, 7-day report), API routes in `main.py` |
| RAG & Frontend | Teammate 2 | WHO document collection, `rag/` (ingest, retriever, generator, guardrails), `frontend/` (login, dashboard, history chart, report view, Ask HeartWise) |
| QA & Docs | Shared | Demo data (David's 7 days), tests, `README.md`, presentation |

1. **Week 1:** MySQL setup, models/schemas, auth, readings endpoint, and rule-based classifier
2. **Week 2:** Frontend dashboard & history chart; WHO corpus collection and RAG ingestion
3. **Week 3:** RAG integration, morning vs evening comparison, and 7-day report
4. **Week 4:** End-to-end testing, UI polish against `docs/reference/`, and demo script (David's 7 days)

> [!WARNING]
> Add a clear medical disclaimer on every screen and generated response: HeartWise is for general health information only and does not replace professional medical advice.

---

## 10. Backend implementation contract and current frontend alignment

The browser client in `frontend/js/` calls the API under `/api`. The backend exposes the
following routes so request paths and response shapes are shared across the team:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | API and database readiness (`SELECT 1`; 503 if the database is unavailable) |
| POST | `/api/auth/register` | Register and return `{access_token, token_type, user}` |
| POST | `/api/auth/login` | Authenticate and return `{access_token, token_type, user}` |
| GET | `/api/auth/me` | Return the authenticated user's profile |
| POST, GET | `/api/readings` | Save an analyzed measurement or list readings |
| GET | `/api/readings/compare?day=YYYY-MM-DD` | Compare that day's morning/evening readings |
| DELETE | `/api/readings/{id}` | Delete an owned reading |
| POST, GET | `/api/reports` | Generate a saved 7-day report or list saved reports |
| GET | `/api/reports/{id}` | Fetch an owned report |
| POST | `/api/advice/ask` | RAG integration point; unavailable until the RAG service is connected |
| POST, GET | `/api/moods` | Create an optional daily mood entry or list entries |
| PUT | `/api/moods/{entry_date}` | Create or update the authenticated user's entry for that date |
| DELETE | `/api/moods/{id}` | Delete an owned mood entry |

All user-specific routes require a Bearer access token. The frontend stores the returned
`user` object and token; registration therefore returns the same shape as login. Backend
validation is authoritative even when the browser also validates inputs.

### Measurement protocol for the current UI

The current dashboard submits one measurement per morning/evening session, so the MVP API
accepts one measurement in each session and rejects a duplicate session for the same date.
That produces 14 expected measurements over seven days, matching the current report UI.
The AHA recommendation to take two readings one minute apart is valuable, but changing to
two entries per session requires a coordinated frontend/API/report update; it is not
silently treated as implemented by this MVP.

### Mood check-in scope

Mood is a separate, optional user-owned daily record: one of five self-reported mood levels,
up to five optional descriptive tags, and an optional short note. It is not a diagnosis,
mental-health screening, or RAG input. The API supports create, update, date-filtered
history, and deletion. The frontend should explain the purpose and voluntary nature of the
check-in before collecting this sensitive information.

### Ownership and responsibilities

- `security/auth.py` owns password hashing, token creation, and current-user validation.
- `services/classifier.py` deterministically classifies blood-pressure measurements and
  produces hard-coded urgent messaging; it does not call an LLM.
- `services/comparison.py` and `services/report.py` own derived metrics used by the UI.
- `app/rag/` remains the RAG teammate's responsibility. The API makes the handoff explicit;
  until the integration is connected, advice requests return HTTP 503 and reading results
  state that WHO lifestyle guidance is not yet available.
- HeartWise uses MySQL configured through `DATABASE_URL`; backend startup fails if it is
  missing rather than silently selecting SQLite. Set a strong, private `SECRET_KEY` before
  using real accounts. Startup creates missing tables with `Base.metadata.create_all()`
  but does not alter existing schemas. This update changes report calculations only and
  needs no schema change. Tests use an isolated in-memory SQLite database.
