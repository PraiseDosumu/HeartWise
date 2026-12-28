
from pydantic import BaseModel, Field, EmailStr, field_validator
from typing import Literal
from datetime import date, datetime


# =====================================
# INPUT SCHEMAS
# =====================================

class RegistrationInput(BaseModel):
    full_name: str = Field(min_length=1)
    email: EmailStr
    password: str = Field(min_length=8)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value):
        if not value.strip():
            raise ValueError("Full name cannot be empty or contain only spaces")

        return value.strip()


class LoginInput(BaseModel):
    email: EmailStr
    password: str


class ReadingSessionInput(BaseModel):
    session: Literal["morning", "evening"]


class BPMeasurementInput(BaseModel):
    systolic: int = Field(gt=0)
    diastolic: int = Field(gt=0)


class SubmitMeasurementsInput(BaseModel):
    session_id: int
    measurements: list[BPMeasurementInput] = Field(
        min_length=2,
        max_length=2
    )


# =====================================
# OUTPUT SCHEMAS
# =====================================

class RegistrationResponse(BaseModel):
    message: str


class UserSummary(BaseModel):
    id: int
    full_name: str
    email: EmailStr


class LoginResponse(BaseModel):
    message: str
    access_token: str
    token_type: str
    user: UserSummary


class ReadingSessionResponse(BaseModel):
    message: str
    session: Literal["morning", "evening"]
    session_date: date
    session_id: int


class BPMeasurementResponse(BaseModel):
    session_id: int
    session: Literal["morning", "evening"]
    session_date: date
    measurement_number: int
    systolic: int
    diastolic: int
    recorded_at: datetime


class ReadingSessionHistory(BaseModel):
    session: Literal["morning", "evening"]
    session_date: date
    measurements: list[BPMeasurementResponse]


class ReadingHistoryResponse(BaseModel):
    sessions: list[ReadingSessionHistory]


class WeeklyPeriodAverage(BaseModel):
    average_systolic: float | None
    average_diastolic: float | None
    measurement_count: int


class DailyBPTrend(BaseModel):
    date: date
    morning_average_systolic: float | None
    morning_average_diastolic: float | None
    evening_average_systolic: float | None
    evening_average_diastolic: float | None


class WeeklySummaryResponse(BaseModel):
    morning_average: WeeklyPeriodAverage
    evening_average: WeeklyPeriodAverage
    daily_trends: list[DailyBPTrend]


class DashboardMeasurement(BaseModel):
    session: Literal["morning", "evening"]
    session_date: date
    measurement_number: int
    systolic: int
    diastolic: int
    recorded_at: datetime


class TodaySessionStatus(BaseModel):
    morning_completed: bool
    evening_completed: bool


class DashboardResponse(BaseModel):
    latest_measurements: list[DashboardMeasurement]
    today_sessions: TodaySessionStatus


class SourceOut(BaseModel):
    source: str
    page: int | None = None


class AnalysisOut(BaseModel):
    category: str
    label: str
    severity: int
    message: str
    is_urgent: bool


class ReadingAdviceResponse(BaseModel):
    analysis: AnalysisOut
    advice: str
    sources: list[SourceOut]


class AdviceRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)


class AdviceResponse(BaseModel):
    answer: str
    sources: list[SourceOut]


class SessionSummaryOut(BaseModel):
    systolic: int
    diastolic: int
    pulse: int | None = None
    category: str


class ComparisonResponse(BaseModel):
    date: date
    morning: SessionSummaryOut
    evening: SessionSummaryOut
    systolic_diff: int
    diastolic_diff: int
    pulse_diff: int | None = None
    summary: str
