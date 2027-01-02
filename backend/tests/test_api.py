import os
from collections.abc import Iterator
from unittest.mock import patch

import pytest

os.environ["SECRET_KEY"] = "test-secret-key-with-at-least-32-bytes-long"
os.environ.setdefault("DATABASE_URL", "sqlite://")

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.database import Base, get_db
from app.main import app
from app.security.auth import validate_auth_settings

test_engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)


def override_get_db() -> Iterator[Session]:
    db = TestSessionLocal()
    try:
        yield db
    finally:
        db.close()


def setup_function() -> None:
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    app.dependency_overrides[get_db] = override_get_db


def teardown_function() -> None:
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=test_engine)


def register(client: TestClient, email: str) -> tuple[str, int]:
    response = client.post(
        "/api/auth/register",
        json={"full_name": "Test User", "email": email, "password": "secure-pass-123"},
    )
    assert response.status_code == 201
    result = response.json()
    return result["access_token"], result["user"]["id"]


def test_frontend_contract_and_mood_user_ownership() -> None:
    client = TestClient(app)
    owner_token, _ = register(client, "owner@example.com")
    other_token, _ = register(client, "other@example.com")

    reading_response = client.post(
        "/api/readings",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={
            "systolic": 135,
            "diastolic": 85,
            "pulse": 78,
            "session": "morning",
            "measured_at": "2026-12-28T07:30:00",
            "notes": "Feeling normal",
        },
    )
    assert reading_response.status_code == 201
    assert reading_response.json()["reading"]["category"] == "high_normal"

    mood_response = client.post(
        "/api/moods",
        headers={"Authorization": f"Bearer {owner_token}"},
        json={"mood": "low", "entry_date": "2026-12-28", "tags": ["stressed"]},
    )
    assert mood_response.status_code == 201
    mood_id = mood_response.json()["id"]

    other_moods = client.get(
        "/api/moods", headers={"Authorization": f"Bearer {other_token}"}
    )
    assert other_moods.status_code == 200
    assert other_moods.json() == []

    unauthorized_delete = client.delete(
        f"/api/moods/{mood_id}",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert unauthorized_delete.status_code == 404

    owner_moods = client.get(
        "/api/moods", headers={"Authorization": f"Bearer {owner_token}"}
    )
    assert len(owner_moods.json()) == 1


def test_health_check_reports_api_and_database_status() -> None:
    response = TestClient(app).get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_health_check_reports_database_unavailable() -> None:
    def failing_get_db() -> Iterator[Session]:
        db = TestSessionLocal()
        with patch.object(
            db, "execute", side_effect=SQLAlchemyError("database unavailable")
        ):
            try:
                yield db
            finally:
                db.close()

    app.dependency_overrides[get_db] = failing_get_db
    try:
        response = TestClient(app).get("/api/health")
    finally:
        app.dependency_overrides[get_db] = override_get_db

    assert response.status_code == 503
    assert response.json()["detail"] == {
        "status": "degraded",
        "database": "unavailable",
    }


def test_advice_requires_authentication_and_remains_unavailable() -> None:
    client = TestClient(app)
    payload = {"question": "How can I reduce salt?"}

    unauthenticated = client.post("/api/advice/ask", json=payload)

    assert unauthenticated.status_code == 401

    token, _ = register(client, "advice-user@example.com")
    authenticated = client.post(
        "/api/advice/ask",
        headers={"Authorization": f"Bearer {token}"},
        json=payload,
    )

    assert authenticated.status_code == 503
    assert (
        authenticated.json()["detail"]
        == "The WHO knowledge service is not connected yet"
    )


def test_auth_settings_reject_short_secret_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SECRET_KEY", "short")

    with pytest.raises(RuntimeError, match="at least 32 bytes"):
        validate_auth_settings()


def test_auth_settings_accept_32_byte_secret_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SECRET_KEY", "x" * 32)

    validate_auth_settings()
