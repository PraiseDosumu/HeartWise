import os
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from app.db.database import Base, engine, get_db
from app.models import MoodEntry, Reading, ReadingSession, Report, User
from app.schemas import (
    AdviceQuestionInput,
    AuthResponse,
    LoginInput,
    MoodInput,
    ReadingInput,
    RegistrationInput,
    UserResponse,
)
from app.security.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
    validate_auth_settings,
)
from app.services.classifier import classify_reading
from app.services.comparison import build_comparison
from app.services.report import build_weekly_report

load_dotenv()

app = FastAPI(title="HeartWise API", version="1.0.0")
api = APIRouter(prefix="/api")
frontend_dir = Path(__file__).resolve().parents[2] / "frontend" / "html"
frontend_root = frontend_dir.parent
allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:5500,http://127.0.0.1:5500",
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.on_event("startup")
def create_database_tables() -> None:
    validate_auth_settings()
    Base.metadata.create_all(bind=engine)


def _user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "age": user.age,
    }


def _reading_payload(reading: Reading) -> dict[str, Any]:
    session = reading.session
    analysis = classify_reading(reading.systolic, reading.diastolic)
    return {
        "id": reading.id,
        "systolic": reading.systolic,
        "diastolic": reading.diastolic,
        "pulse": reading.pulse,
        "session": session.session,
        "measured_at": reading.recorded_at,
        "category": analysis.category,
        "notes": reading.notes,
    }


def _reading_result(
    reading: Reading, comparison: dict[str, Any] | None = None
) -> dict[str, Any]:
    analysis = classify_reading(reading.systolic, reading.diastolic)
    return {
        "reading": _reading_payload(reading),
        "analysis": {
            "category": analysis.category,
            "label": analysis.label,
            "severity": analysis.severity,
            "message": analysis.message,
            "is_urgent": analysis.is_urgent,
        },
        "advice": (
            "Lifestyle guidance from the WHO knowledge service is not connected yet. "
            "This reading category is informational and is not a diagnosis."
        ),
        "sources": [],
        "comparison": comparison,
    }


def _serialize_report(report: Report) -> dict[str, Any]:
    return {
        "id": report.id,
        "period_start": report.period_start,
        "period_end": report.period_end,
        "stats": report.stats,
        "summary": report.summary,
        "created_at": report.created_at,
    }


def _serialize_mood(entry: MoodEntry) -> dict[str, Any]:
    return {
        "id": entry.id,
        "entry_date": entry.entry_date,
        "mood": entry.mood,
        "tags": entry.tags,
        "note": entry.note,
        "created_at": entry.created_at,
    }


def _session_reading(
    db: Session, user_id: int, session_name: str, day: date
) -> Reading | None:
    return (
        db.query(Reading)
        .join(ReadingSession)
        .filter(
            ReadingSession.user_id == user_id,
            ReadingSession.session == session_name,
            ReadingSession.session_date == day,
        )
        .first()
    )


@api.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"status": "degraded", "database": "unavailable"},
        ) from None
    return {"status": "ok", "database": "ok"}


@api.post(
    "/auth/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(
    data: RegistrationInput, db: Session = Depends(get_db)
) -> dict[str, Any]:
    normalized_email = str(data.email).lower()
    if db.query(User).filter(User.email == normalized_email).first():
        raise HTTPException(status_code=409, detail="Email already registered")

    user = User(
        full_name=data.full_name,
        email=normalized_email,
        hashed_password=hash_password(data.password),
        age=data.age,
        health_info=data.health_info,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email already registered") from None
    db.refresh(user)
    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
        "user": _user_payload(user),
    }


@api.post("/auth/login", response_model=AuthResponse)
def login_user(data: LoginInput, db: Session = Depends(get_db)) -> dict[str, Any]:
    user = (
        db.query(User)
        .filter(User.email == str(data.email).lower())
        .first()
    )
    if user is None or not verify_password(data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {
        "access_token": create_access_token(user.id),
        "token_type": "bearer",
        "user": _user_payload(user),
    }


@api.get("/auth/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)) -> dict[str, Any]:
    return _user_payload(current_user)


@api.post("/readings", status_code=status.HTTP_201_CREATED)
def create_reading(
    data: ReadingInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    session_date = data.measured_at.date()
    existing_session = (
        db.query(ReadingSession)
        .filter(
            ReadingSession.user_id == current_user.id,
            ReadingSession.session == data.session,
            ReadingSession.session_date == session_date,
        )
        .first()
    )
    if existing_session is not None:
        raise HTTPException(
            status_code=409,
            detail=f"A {data.session} reading is already recorded for this date",
        )

    reading_session = ReadingSession(
        user_id=current_user.id,
        session=data.session,
        session_date=session_date,
    )
    reading = Reading(
        session=reading_session,
        systolic=data.systolic,
        diastolic=data.diastolic,
        pulse=data.pulse,
        recorded_at=data.measured_at,
        notes=data.notes,
    )
    db.add(reading)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"A {data.session} reading is already recorded for this date",
        ) from None
    db.refresh(reading)

    morning = _session_reading(db, current_user.id, "morning", session_date)
    evening = _session_reading(db, current_user.id, "evening", session_date)
    comparison = None
    if morning is not None and evening is not None:
        comparison = build_comparison(
            session_date,
            _reading_payload(morning),
            _reading_payload(evening),
        )
    return _reading_result(reading, comparison)


@api.get("/readings")
def list_readings(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    query = (
        db.query(Reading)
        .join(ReadingSession)
        .filter(ReadingSession.user_id == current_user.id)
    )
    if start is not None:
        query = query.filter(ReadingSession.session_date >= start)
    if end is not None:
        query = query.filter(ReadingSession.session_date <= end)
    return [
        _reading_payload(reading)
        for reading in query.order_by(Reading.recorded_at.desc(), Reading.id.desc())
    ]


@api.get("/readings/compare")
def compare_readings(
    day: date | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any] | None:
    comparison_day = day or date.today()
    morning = _session_reading(db, current_user.id, "morning", comparison_day)
    evening = _session_reading(db, current_user.id, "evening", comparison_day)
    if morning is None or evening is None:
        return None
    return build_comparison(
        comparison_day, _reading_payload(morning), _reading_payload(evening)
    )


@api.delete("/readings/{reading_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reading(
    reading_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    reading = (
        db.query(Reading)
        .join(ReadingSession)
        .filter(
            Reading.id == reading_id,
            ReadingSession.user_id == current_user.id,
        )
        .first()
    )
    if reading is None:
        raise HTTPException(status_code=404, detail="Reading not found")
    reading_session = reading.session
    db.delete(reading)
    db.delete(reading_session)
    db.commit()


@api.get("/dashboard")
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    today = date.today()
    latest = (
        db.query(Reading)
        .join(ReadingSession)
        .filter(ReadingSession.user_id == current_user.id)
        .order_by(Reading.recorded_at.desc(), Reading.id.desc())
        .limit(2)
        .all()
    )
    today_sessions = (
        db.query(ReadingSession)
        .filter(
            ReadingSession.user_id == current_user.id,
            ReadingSession.session_date == today,
        )
        .all()
    )
    completed = {item.session for item in today_sessions}
    return {
        "latest_measurements": [
            {
                **_reading_payload(reading),
                "measurement_number": 1,
                "session_date": reading.session.session_date,
            }
            for reading in latest
        ],
        "today_sessions": {
            "morning_completed": "morning" in completed,
            "evening_completed": "evening" in completed,
        },
    }


@api.post("/reports", status_code=status.HTTP_201_CREATED)
def create_report(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    period_end = date.today()
    period_start = period_end - timedelta(days=6)
    readings = (
        db.query(Reading)
        .join(ReadingSession)
        .filter(
            ReadingSession.user_id == current_user.id,
            ReadingSession.session_date >= period_start,
            ReadingSession.session_date <= period_end,
        )
        .order_by(Reading.recorded_at.asc())
        .all()
    )
    if not readings:
        raise HTTPException(
            status_code=400,
            detail="Record at least one reading in the last 7 days before generating a report",
        )
    report_data = build_weekly_report(
        [
            {
                "session": item.session.session,
                "session_date": item.session.session_date,
                "systolic": item.systolic,
                "diastolic": item.diastolic,
                "pulse": item.pulse,
            }
            for item in readings
        ],
        period_end,
    )
    report = Report(
        user_id=current_user.id,
        period_start=report_data["period_start"],
        period_end=report_data["period_end"],
        stats=report_data["stats"],
        summary=report_data["summary"],
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return _serialize_report(report)


@api.get("/reports")
def list_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    reports = (
        db.query(Report)
        .filter(Report.user_id == current_user.id)
        .order_by(Report.created_at.desc(), Report.id.desc())
        .all()
    )
    return [_serialize_report(report) for report in reports]


@api.get("/reports/{report_id}")
def get_report(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    report = (
        db.query(Report)
        .filter(Report.id == report_id, Report.user_id == current_user.id)
        .first()
    )
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return _serialize_report(report)


@api.post("/advice/ask")
def ask_advice(
    data: AdviceQuestionInput,
    current_user: User = Depends(get_current_user),
) -> None:
    raise HTTPException(
        status_code=503,
        detail="The WHO knowledge service is not connected yet",
    )


@api.post("/moods", status_code=status.HTTP_201_CREATED)
def create_mood_entry(
    data: MoodInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    entry_date = data.entry_date or date.today()
    if (
        db.query(MoodEntry)
        .filter(
            MoodEntry.user_id == current_user.id,
            MoodEntry.entry_date == entry_date,
        )
        .first()
    ):
        raise HTTPException(
            status_code=409,
            detail="A mood check-in already exists for this date; use PUT to update it",
        )
    entry = MoodEntry(
        user_id=current_user.id,
        entry_date=entry_date,
        mood=data.mood,
        tags=data.tags,
        note=data.note,
    )
    db.add(entry)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="A mood check-in already exists for this date"
        ) from None
    db.refresh(entry)
    return _serialize_mood(entry)


@api.put("/moods/{entry_date}")
def upsert_mood_entry(
    entry_date: date,
    data: MoodInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    if data.entry_date is not None and data.entry_date != entry_date:
        raise HTTPException(
            status_code=422,
            detail="entry_date in the request body must match the URL date",
        )
    entry = (
        db.query(MoodEntry)
        .filter(
            MoodEntry.user_id == current_user.id,
            MoodEntry.entry_date == entry_date,
        )
        .first()
    )
    if entry is None:
        entry = MoodEntry(user_id=current_user.id, entry_date=entry_date)
        db.add(entry)
    entry.mood = data.mood
    entry.tags = data.tags
    entry.note = data.note
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="A mood check-in already exists for this date"
        ) from None
    db.refresh(entry)
    return _serialize_mood(entry)


@api.get("/moods")
def list_mood_entries(
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[dict[str, Any]]:
    query = db.query(MoodEntry).filter(MoodEntry.user_id == current_user.id)
    if start is not None:
        query = query.filter(MoodEntry.entry_date >= start)
    if end is not None:
        query = query.filter(MoodEntry.entry_date <= end)
    return [
        _serialize_mood(entry)
        for entry in query.order_by(MoodEntry.entry_date.desc())
    ]


@api.delete("/moods/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_mood_entry(
    entry_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    entry = (
        db.query(MoodEntry)
        .filter(
            MoodEntry.id == entry_id,
            MoodEntry.user_id == current_user.id,
        )
        .first()
    )
    if entry is None:
        raise HTTPException(status_code=404, detail="Mood check-in not found")
    db.delete(entry)
    db.commit()


app.include_router(api)
if frontend_dir.is_dir():
    app.mount(
        "/css",
        StaticFiles(directory=frontend_root / "css"),
        name="frontend-css",
    )
    app.mount(
        "/js",
        StaticFiles(directory=frontend_root / "js"),
        name="frontend-js",
    )
    app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")
