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

Set `SECRET_KEY` in `backend\.env` to a private random value. Generate one with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

The development database defaults to `backend\heartwise.db` (SQLite). To use MySQL,
configure `DATABASE_URL` in `backend\.env` and create the database before starting the API.

Run the API and frontend from the repository root:

```powershell
Set-Location backend
python -m uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/`. The API is available under `/api/`; interactive API
documentation is at `/docs`.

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
