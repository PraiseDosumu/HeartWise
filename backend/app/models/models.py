from datetime import datetime

from sqlalchemy import (
    JSON,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.db.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    age = Column(Integer, nullable=True)
    health_info = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    sessions = relationship(
        "ReadingSession", back_populates="user", cascade="all, delete-orphan"
    )
    mood_entries = relationship(
        "MoodEntry", back_populates="user", cascade="all, delete-orphan"
    )
    reports = relationship(
        "Report", back_populates="user", cascade="all, delete-orphan"
    )


class ReadingSession(Base):
    __tablename__ = "reading_sessions"
    __table_args__ = (
        UniqueConstraint("user_id", "session", "session_date"),
        CheckConstraint("session IN ('morning', 'evening')"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    session = Column(String(10), nullable=False)
    session_date = Column(Date, nullable=False)

    user = relationship("User", back_populates="sessions")
    readings = relationship(
        "Reading", back_populates="session", cascade="all, delete-orphan"
    )


class Reading(Base):
    __tablename__ = "readings"
    __table_args__ = (
        UniqueConstraint("session_id"),
        CheckConstraint("systolic > diastolic"),
    )

    id = Column(Integer, primary_key=True)
    session_id = Column(
        Integer, ForeignKey("reading_sessions.id"), nullable=False, index=True
    )
    systolic = Column(Integer, nullable=False)
    diastolic = Column(Integer, nullable=False)
    pulse = Column(Integer, nullable=True)
    recorded_at = Column(DateTime(timezone=True), nullable=False, default=datetime.now)
    notes = Column(String(500), nullable=True)

    session = relationship("ReadingSession", back_populates="readings")


class MoodEntry(Base):
    __tablename__ = "mood_entries"
    __table_args__ = (UniqueConstraint("user_id", "entry_date"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    entry_date = Column(Date, nullable=False)
    mood = Column(String(20), nullable=False)
    tags = Column(JSON, nullable=False, default=list)
    note = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="mood_entries")


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    period_start = Column(Date, nullable=False)
    period_end = Column(Date, nullable=False)
    stats = Column(JSON, nullable=False)
    summary = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="reports")
