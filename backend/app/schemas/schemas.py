from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


class RegistrationInput(BaseModel):
    full_name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    age: int | None = Field(default=None, ge=1, le=120)
    health_info: str | None = Field(default=None, max_length=2000)

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Full name cannot be blank")
        return value

    @field_validator("health_info")
    @classmethod
    def clean_health_info(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    age: int | None = None


class AuthResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserResponse


class ReadingInput(BaseModel):
    systolic: int = Field(ge=60, le=260)
    diastolic: int = Field(ge=30, le=160)
    pulse: int | None = Field(default=None, ge=30, le=220)
    session: Literal["morning", "evening"]
    measured_at: datetime
    notes: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_pressure_pair(self) -> "ReadingInput":
        if self.systolic <= self.diastolic:
            raise ValueError("Systolic must be higher than diastolic")
        return self


class MoodInput(BaseModel):
    mood: Literal["very_low", "low", "neutral", "good", "very_good"]
    entry_date: date | None = None
    tags: list[
        Literal[
            "calm",
            "stressed",
            "anxious",
            "sad",
            "irritable",
            "tired",
            "hopeful",
            "energized",
        ]
    ] = Field(default_factory=list, max_length=5)
    note: str | None = Field(default=None, max_length=500)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("tags")
    @classmethod
    def unique_tags(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("Mood tags must not contain duplicates")
        return value


class AdviceQuestionInput(BaseModel):
    question: str = Field(min_length=3, max_length=1000)

    @field_validator("question")
    @classmethod
    def clean_question(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 3:
            raise ValueError("Question must be at least 3 characters")
        return value
