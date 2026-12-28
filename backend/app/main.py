
import os

from datetime import date, datetime, timedelta, timezone

from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from jose import jwt, JWTError
from pwdlib import PasswordHash

from app.db.database import get_db
from app.models import User, ReadingSession, Reading

from app.schemas import (
    RegistrationInput,
    RegistrationResponse,
    LoginInput,
    LoginResponse,
    ReadingSessionInput,
    ReadingSessionResponse,
    SubmitMeasurementsInput,
    BPMeasurementResponse,
    ReadingHistoryResponse,
    WeeklySummaryResponse,
    DashboardResponse,
)


# =====================================
# APPLICATION CONFIGURATION
# =====================================

app = FastAPI(title="HeartWise API")

password_hash = PasswordHash.recommended()

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = os.getenv("ALGORITHM")
ACCESS_TOKEN_EXPIRE_MINUTES = int(
    os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES")
)

oauth2_scheme = HTTPBearer()


# =====================================
# JWT TOKEN CREATION
# =====================================

def create_access_token(data: dict):

    to_encode = data.copy()

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    to_encode.update({"exp": expire})

    encoded_jwt = jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return encoded_jwt


# =====================================
# AUTHENTICATION
# =====================================

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):

    credentials_exception = HTTPException(
        status_code=401,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"}
    )

    token = credentials.credentials

    try:

        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        user_id = payload.get("sub")

        if user_id is None:
            raise credentials_exception

        user_id = int(user_id)

    except (JWTError, ValueError):
        raise credentials_exception

    current_user = db.query(User).filter(
        User.id == user_id
    ).first()

    if current_user is None:
        raise credentials_exception

    return current_user


# =====================================
# 1. REGISTER USER
# =====================================

@app.post(
    "/register",
    response_model=RegistrationResponse,
    status_code=201
)
def register_user(
    new_user: RegistrationInput,
    db: Session = Depends(get_db)
):

    existing_user = db.query(User).filter(
        User.email == new_user.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    hashed_password = password_hash.hash(
        new_user.password
    )

    user = User(
        full_name=new_user.full_name,
        email=new_user.email,
        hashed_password=hashed_password
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "message": "Registration successful"
    }


# =====================================
# 2. LOGIN USER
# =====================================

@app.post(
    "/login",
    response_model=LoginResponse,
    status_code=200
)
def login_user(
    login_details: LoginInput,
    db: Session = Depends(get_db)
):

    existing_user = db.query(User).filter(
        User.email == login_details.email
    ).first()

    if not existing_user:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    password_is_valid = password_hash.verify(
        login_details.password,
        existing_user.hashed_password
    )

    if not password_is_valid:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    access_token = create_access_token(
        data={"sub": str(existing_user.id)}
    )

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer"
    }


# =====================================
# 3. CREATE READING SESSION
# =====================================

@app.post(
    "/sessions",
    response_model=ReadingSessionResponse,
    status_code=201
)
def create_reading_session(
    session_details: ReadingSessionInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    today = date.today()

    existing_session = db.query(ReadingSession).filter(
        ReadingSession.user_id == current_user.id,
        ReadingSession.session == session_details.session,
        ReadingSession.session_date == today
    ).first()

    if existing_session:
        raise HTTPException(
            status_code=400,
            detail="This reading session has already been created today"
        )

    new_session = ReadingSession(
        user_id=current_user.id,
        session=session_details.session,
        session_date=today
    )

    db.add(new_session)
    db.commit()
    db.refresh(new_session)

    return {
        "message": "Reading session created successfully",
        "session": new_session.session,
        "session_date": new_session.session_date,
        "session_id": new_session.id
    }


# =====================================
# 4. SUBMIT BP MEASUREMENTS
# =====================================

@app.post(
    "/measurements",
    response_model=list[BPMeasurementResponse],
    status_code=201
)
def submit_measurements(
    measurement_details: SubmitMeasurementsInput,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    existing_session = db.query(ReadingSession).filter(
        ReadingSession.id == measurement_details.session_id
    ).first()

    if (
        not existing_session
        or existing_session.user_id != current_user.id
    ):
        raise HTTPException(
            status_code=404,
            detail="Reading session not found"
        )

    existing_readings = db.query(Reading).filter(
        Reading.session_id == existing_session.id
    ).count()

    if existing_readings > 0:
        raise HTTPException(
            status_code=400,
            detail="Measurements have already been submitted for this session"
        )

    new_readings = []

    for number, measurement in enumerate(
        measurement_details.measurements,
        start=1
    ):

        new_reading = Reading(
            session_id=existing_session.id,
            measurement_number=number,
            systolic=measurement.systolic,
            diastolic=measurement.diastolic
        )

        db.add(new_reading)
        new_readings.append(new_reading)

    db.commit()

    for reading in new_readings:
        db.refresh(reading)

    return [
        {
            "session_id": existing_session.id,
            "session": existing_session.session,
            "session_date": existing_session.session_date,
            "measurement_number": reading.measurement_number,
            "systolic": reading.systolic,
            "diastolic": reading.diastolic,
            "recorded_at": reading.recorded_at
        }
        for reading in new_readings
    ]


# =====================================
# 5. GET READING HISTORY
# =====================================

@app.get(
    "/readings/history",
    response_model=ReadingHistoryResponse,
    status_code=200
)
def get_reading_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    sessions = db.query(ReadingSession).filter(
        ReadingSession.user_id == current_user.id
    ).order_by(
        ReadingSession.session_date.desc(),
        ReadingSession.id.desc()
    ).all()

    session_history = []

    for session in sessions:

        readings = db.query(Reading).filter(
            Reading.session_id == session.id
        ).order_by(
            Reading.measurement_number.asc()
        ).all()

        session_history.append({
            "session": session.session,
            "session_date": session.session_date,
            "measurements": [
                {
                    "session_id": session.id,
                    "session": session.session,
                    "session_date": session.session_date,
                    "measurement_number": reading.measurement_number,
                    "systolic": reading.systolic,
                    "diastolic": reading.diastolic,
                    "recorded_at": reading.recorded_at
                }
                for reading in readings
            ]
        })

    return {
        "sessions": session_history
    }


# =====================================
# 6. GET WEEKLY SUMMARY
# =====================================

@app.get(
    "/weekly-summary",
    response_model=WeeklySummaryResponse,
    status_code=200
)
def get_weekly_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    today = date.today()
    start_date = today - timedelta(days=6)

    results = db.query(
        Reading, ReadingSession
    ).join(
        ReadingSession,
        Reading.session_id == ReadingSession.id
    ).filter(
        ReadingSession.user_id == current_user.id,
        ReadingSession.session_date >= start_date,
        ReadingSession.session_date <= today
    ).all()

    morning_readings = []
    evening_readings = []

    daily_readings = {}

    for reading, session in results:

        if session.session == "morning":
            morning_readings.append(reading)
        else:
            evening_readings.append(reading)

        key = (session.session_date, session.session)

        if key not in daily_readings:
            daily_readings[key] = []

        daily_readings[key].append(reading)

    def calculate_systolic_average(readings):

        if not readings:
            return None

        return round(
            sum(r.systolic for r in readings) / len(readings),
            2
        )

    def calculate_diastolic_average(readings):

        if not readings:
            return None

        return round(
            sum(r.diastolic for r in readings) / len(readings),
            2
        )

    daily_trends = []

    for day_offset in range(7):

        current_date = start_date + timedelta(
            days=day_offset
        )

        morning_daily = daily_readings.get(
            (current_date, "morning"), []
        )

        evening_daily = daily_readings.get(
            (current_date, "evening"), []
        )

        daily_trends.append({
            "date": current_date,

            "morning_average_systolic":
                calculate_systolic_average(morning_daily),

            "morning_average_diastolic":
                calculate_diastolic_average(morning_daily),

            "evening_average_systolic":
                calculate_systolic_average(evening_daily),

            "evening_average_diastolic":
                calculate_diastolic_average(evening_daily)
        })

    return {
        "morning_average": {
            "average_systolic":
                calculate_systolic_average(morning_readings),

            "average_diastolic":
                calculate_diastolic_average(morning_readings),

            "measurement_count": len(morning_readings)
        },

        "evening_average": {
            "average_systolic":
                calculate_systolic_average(evening_readings),

            "average_diastolic":
                calculate_diastolic_average(evening_readings),

            "measurement_count": len(evening_readings)
        },

        "daily_trends": daily_trends
    }


# =====================================
# 7. GET DASHBOARD
# =====================================

@app.get(
    "/dashboard",
    response_model=DashboardResponse,
    status_code=200
)
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    latest_readings = db.query(
        Reading, ReadingSession
    ).join(
        ReadingSession,
        Reading.session_id == ReadingSession.id
    ).filter(
        ReadingSession.user_id == current_user.id
    ).order_by(
        Reading.recorded_at.desc(),
        Reading.id.desc()
    ).limit(2).all()

    latest_measurements = []

    for reading, session in latest_readings:

        latest_measurements.append({
            "session": session.session,
            "session_date": session.session_date,
            "measurement_number": reading.measurement_number,
            "systolic": reading.systolic,
            "diastolic": reading.diastolic,
            "recorded_at": reading.recorded_at
        })

    today = date.today()

    today_sessions = db.query(ReadingSession).filter(
        ReadingSession.user_id == current_user.id,
        ReadingSession.session_date == today
    ).all()

    morning_completed = False
    evening_completed = False

    for session in today_sessions:

        measurement_count = db.query(Reading).filter(
            Reading.session_id == session.id
        ).count()

        if measurement_count >= 2:

            if session.session == "morning":
                morning_completed = True

            elif session.session == "evening":
                evening_completed = True

    return {
        "latest_measurements": latest_measurements,

        "today_sessions": {
            "morning_completed": morning_completed,
            "evening_completed": evening_completed
        }
    }
