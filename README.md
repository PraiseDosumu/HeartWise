# HeartWise

HeartWise is a health-education application for logging blood pressure and reviewing
personal trends. It does not diagnose conditions or prescribe treatment.

## Run the backend

From the repository root in PowerShell:

```powershell
py -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
```

Set `SECRET_KEY` in `backend\.env` to a private random value of at least 32 bytes.
The backend rejects shorter keys at startup. Generate a suitable value with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

HeartWise uses MySQL. Copy `backend\.env.example` to `backend\.env`, set `DATABASE_URL`
to your MySQL connection, and create the `heartwise` database before starting the API.
The application requires `DATABASE_URL`; it will not silently fall back to SQLite.
At startup, SQLAlchemy creates missing tables in that MySQL database. It does not alter
existing tables; this update changes report calculations only and requires no schema migration.

Run the API and frontend from the repository root:

```powershell
Set-Location backend
python -m uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/`. The API is available under `/api/`; interactive API
documentation is at `/docs`. `GET /api/health` reports API/database readiness and returns
HTTP 503 when the database probe fails.

## Verify

From `backend\`:

```powershell
python -m pytest
```

The API currently aligns with the existing browser contract for registration, login,
readings, comparisons, and saved weekly reports. The WHO RAG service is a separate
integration; advice questions return an explicit `503` until it is connected. Mood check-ins
are optional, private daily records and are not mental-health diagnoses or screenings.

See [docs/project-brief.md](docs/project-brief.md) for the architecture, route contract, and
team boundaries.
