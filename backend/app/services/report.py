from collections import Counter, defaultdict
from datetime import date, timedelta
from statistics import mean, pstdev
from typing import Any

from app.services.classifier import classify_reading


def _average(values: list[int]) -> float | None:
    return round(mean(values), 1) if values else None


def _metric_stats(values: list[int]) -> dict[str, float | int] | None:
    if not values:
        return None
    return {
        "avg": _average(values),
        "min": min(values),
        "max": max(values),
        "std_dev": round(pstdev(values), 1),
    }


def _measure_stats(readings: list[dict[str, Any]]) -> dict[str, Any] | None:
    if not readings:
        return None
    systolic = [reading["systolic"] for reading in readings]
    diastolic = [reading["diastolic"] for reading in readings]
    pulse = [
        reading["pulse"]
        for reading in readings
        if reading.get("pulse") is not None
    ]
    return {
        "count": len(readings),
        "systolic": _metric_stats(systolic),
        "diastolic": _metric_stats(diastolic),
        "pulse": _metric_stats(pulse),
    }


def build_weekly_report(
    readings: list[dict[str, Any]], period_end: date
) -> dict[str, Any]:
    period_start = period_end - timedelta(days=6)
    morning = [item for item in readings if item["session"] == "morning"]
    evening = [item for item in readings if item["session"] == "evening"]
    overall_stats = _measure_stats(readings)
    morning_stats = _measure_stats(morning)
    evening_stats = _measure_stats(evening)

    daily_systolic: dict[date, list[int]] = defaultdict(list)
    category_counts: Counter[str] = Counter()
    for item in readings:
        daily_systolic[item["session_date"]].append(item["systolic"])
        category_counts[
            classify_reading(item["systolic"], item["diastolic"]).category
        ] += 1

    daily_means = [
        ((day - period_start).days, mean(values))
        for day, values in sorted(daily_systolic.items())
    ]
    trend = None
    if len(daily_means) >= 2:
        x_mean = mean(point[0] for point in daily_means)
        y_mean = mean(point[1] for point in daily_means)
        denominator = sum((point[0] - x_mean) ** 2 for point in daily_means)
        if denominator:
            trend = round(
                sum(
                    (point[0] - x_mean) * (point[1] - y_mean)
                    for point in daily_means
                )
                / denominator,
                2,
            )

    avg_sys = overall_stats["systolic"]["avg"] if overall_stats else None
    avg_dia = overall_stats["diastolic"]["avg"] if overall_stats else None
    average_category = (
        classify_reading(round(avg_sys), round(avg_dia)).category
        if avg_sys is not None and avg_dia is not None
        else None
    )
    morning_evening = None
    if morning_stats and evening_stats:
        morning_evening = {
            "systolic_diff": round(
                evening_stats["systolic"]["avg"] - morning_stats["systolic"]["avg"],
                1,
            ),
            "diastolic_diff": round(
                evening_stats["diastolic"]["avg"] - morning_stats["diastolic"]["avg"],
                1,
            ),
        }

    count = len(readings)
    stats = {
        "days": 7,
        "readings_count": count,
        "expected_readings": 14,
        "adherence_pct": round(min(count, 14) / 14 * 100, 1),
        "overall": overall_stats,
        "morning": morning_stats,
        "evening": evening_stats,
        "morning_vs_evening": morning_evening,
        "average_category": average_category,
        "average_category_label": (
            classify_reading(round(avg_sys), round(avg_dia)).label
            if avg_sys is not None and avg_dia is not None
            else None
        ),
        "category_counts": dict(category_counts),
        "systolic_trend_per_day": trend,
        "above_home_threshold": (
            avg_sys >= 135 or avg_dia >= 85
            if avg_sys is not None and avg_dia is not None
            else False
        ),
        "sources": [],
    }
    if avg_sys is None or avg_dia is None:
        summary = "No blood pressure readings were recorded in this reporting period."
    else:
        summary = (
            f"Over 7 days, you recorded {count} of 14 expected readings. "
            f"Your average blood pressure was {round(avg_sys)}/{round(avg_dia)} mmHg. "
            "This summary is informational and is not a diagnosis. Share persistent "
            "concerns or elevated readings with a healthcare professional."
        )

    return {
        "period_start": period_start,
        "period_end": period_end,
        "stats": stats,
        "summary": summary,
    }