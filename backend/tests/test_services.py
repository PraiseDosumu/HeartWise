from datetime import date, timedelta

from app.services.classifier import classify_reading
from app.services.comparison import build_comparison
from app.services.report import build_weekly_report


def test_classifier_uses_the_more_severe_pressure_value() -> None:
    analysis = classify_reading(150, 58)

    assert analysis.category == "grade_1"
    assert not analysis.is_urgent


def test_classifier_uses_deterministic_urgent_thresholds() -> None:
    assert classify_reading(180, 80).is_urgent
    assert classify_reading(120, 110).is_urgent


def test_comparison_returns_deltas_and_no_result_for_missing_session() -> None:
    morning = {"systolic": 120, "diastolic": 80, "pulse": 70}
    evening = {"systolic": 128, "diastolic": 82, "pulse": 75}

    result = build_comparison(date(2026, 12, 28), morning, evening)

    assert result is not None
    assert result["systolic_diff"] == 8
    assert result["diastolic_diff"] == 2
    assert result["pulse_diff"] == 5
    assert build_comparison(date.today(), morning, None) is None


def test_weekly_report_matches_frontend_shape_and_adherence() -> None:
    period_end = date(2026, 12, 28)
    readings = [
        {
            "session": "morning",
            "session_date": period_end - timedelta(days=1),
            "systolic": 130,
            "diastolic": 84,
            "pulse": 72,
        },
        {
            "session": "evening",
            "session_date": period_end - timedelta(days=1),
            "systolic": 126,
            "diastolic": 82,
            "pulse": 70,
        },
    ]

    report = build_weekly_report(readings, period_end)

    assert report["stats"]["readings_count"] == 2
    assert report["stats"]["expected_readings"] == 14
    assert report["stats"]["adherence_pct"] == 14.3
    assert report["stats"]["morning_vs_evening"]["systolic_diff"] == -4
    assert report["stats"]["above_home_threshold"] is False
    assert report["stats"]["overall"]["pulse"] == {
        "avg": 71.0,
        "min": 70,
        "max": 72,
        "std_dev": 1.0,
    }
    assert report["stats"]["overall"]["systolic"]["std_dev"] == 2.0
    assert report["stats"]["overall"]["diastolic"]["std_dev"] == 1.0


def test_weekly_report_handles_missing_pulse_and_single_reading() -> None:
    report = build_weekly_report(
        [
            {
                "session": "morning",
                "session_date": date(2026, 12, 27),
                "systolic": 130,
                "diastolic": 84,
                "pulse": None,
            }
        ],
        date(2026, 12, 28),
    )

    assert report["stats"]["overall"]["pulse"] is None
    assert report["stats"]["overall"]["systolic"]["std_dev"] == 0.0
