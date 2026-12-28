"""Deterministic rule-based blood pressure classification (ISH 2020 / WHO aligned)."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Classification:
    category: str
    label: str
    severity: int
    message: str
    is_urgent: bool = False


URGENT_MESSAGE = (
    "Your blood pressure is very high (≥180/110). Sit quietly for 5 minutes and measure again. "
    "If it is still 180/110 or higher, or if you have chest pain, shortness of breath, "
    "numbness or weakness, vision changes, or difficulty speaking, seek emergency medical care immediately."
)

CATEGORIES = {
    "low": Classification(
        "low",
        "Low blood pressure",
        0,
        "Your reading is lower than usual. If you feel dizzy, faint, or unwell, "
        "sit or lie down and contact a healthcare professional.",
    ),
    "normal": Classification(
        "normal",
        "Normal",
        1,
        "Your blood pressure is in the normal range. Keep up your healthy daily habits.",
    ),
    "high_normal": Classification(
        "high_normal",
        "High-normal",
        2,
        "Your blood pressure is slightly above normal. Consistent lifestyle changes can help bring it down.",
    ),
    "grade_1": Classification(
        "grade_1",
        "Grade 1 hypertension",
        3,
        "Your reading is in the high range. If readings stay at this level, "
        "talk to a healthcare professional and focus on lifestyle changes.",
    ),
    "grade_2": Classification(
        "grade_2",
        "Grade 2 hypertension",
        4,
        "Your reading is high. Please arrange to see a healthcare professional soon.",
    ),
    "urgent": Classification("urgent", "Very high – Act now", 5, URGENT_MESSAGE, is_urgent=True),
}


def classify(systolic: float, diastolic: float) -> Classification:
    if systolic >= 180 or diastolic >= 110:
        return CATEGORIES["urgent"]
    if systolic >= 160 or diastolic >= 100:
        return CATEGORIES["grade_2"]
    if systolic >= 140 or diastolic >= 90:
        return CATEGORIES["grade_1"]
    if systolic >= 130 or diastolic >= 85:
        return CATEGORIES["high_normal"]
    if systolic < 90 or diastolic < 60:
        return CATEGORIES["low"]
    return CATEGORIES["normal"]
