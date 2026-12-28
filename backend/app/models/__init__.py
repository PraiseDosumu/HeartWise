
from sqlalchemy import Column, Integer, String, DateTime, Date, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship

from app.db.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    sessions = relationship(
        "ReadingSession",
        back_populates="user"
    )


class ReadingSession(Base):
    __tablename__ = "reading_sessions"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    session = Column(String(10), nullable=False)
    session_date = Column(Date, nullable=False)

    user = relationship(
        "User",
        back_populates="sessions"
    )

    readings = relationship(
        "Reading",
        back_populates="session"
    )


class Reading(Base):
    __tablename__ = "readings"

    id = Column(Integer, primary_key=True)
    session_id = Column(
        Integer,
        ForeignKey("reading_sessions.id"),
        nullable=False
    )
    measurement_number = Column(Integer, nullable=False)
    systolic = Column(Integer, nullable=False)
    diastolic = Column(Integer, nullable=False)
    recorded_at = Column(DateTime(timezone=True), server_default=func.now())
    notes = Column(String(500), nullable=True)

    session = relationship(
        "ReadingSession",
        back_populates="readings"
    )
