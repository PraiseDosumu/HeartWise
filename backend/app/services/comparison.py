from datetime import date
from typing import Any


def build_comparison(
    day: date,
    morning: dict[str, Any] | None,
    evening: dict[str, Any] | None,
) -> dict[str, Any] | None:
    if morning is None or evening is None:
        return None

    systolic_diff = evening["systolic"] - morning["systolic"]
    diastolic_diff = evening["diastolic"] - morning["diastolic"]
    morning_pulse = morning.get("pulse")
    evening_pulse = evening.get("pulse")
    pulse_diff = (
        evening_pulse - morning_pulse
        if morning_pulse is not None and evening_pulse is not None
        else None
    )

    def describe(diff: int) -> str:
        if diff > 0:
            return f"{diff} mmHg higher"
        if diff < 0:
            return f"{abs(diff)} mmHg lower"
        return "the same"

    summary = (
        f"Evening systolic is {describe(systolic_diff)} and diastolic is "
        f"{describe(diastolic_diff)} compared with this morning."
    )
    if pulse_diff is not None:
        summary += f" Pulse changed by {pulse_diff:+d} bpm."

    return {
        "date": day.isoformat(),
        "morning": morning,
        "evening": evening,
        "systolic_diff": systolic_diff,
        "diastolic_diff": diastolic_diff,
        "pulse_diff": pulse_diff,
        "summary": summary,
    }