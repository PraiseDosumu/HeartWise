from dataclasses import dataclass


@dataclass(frozen=True)
class ReadingAnalysis:
    category: str
    label: str
    severity: int
    message: str
    is_urgent: bool


_CATEGORY_ORDER = ("low", "normal", "high_normal", "grade_1", "grade_2", "urgent")
_LABELS = {
    "low": "Low blood pressure",
    "normal": "Normal",
    "high_normal": "High-normal",
    "grade_1": "Grade 1 hypertension range",
    "grade_2": "Grade 2 hypertension range",
    "urgent": "Very high - Act now",
}
_MESSAGES = {
    "low": "This reading is low. If you feel dizzy, faint, or unwell, contact a healthcare professional.",
    "normal": "This reading is in the normal range. Keep monitoring as recommended.",
    "high_normal": "This reading is above the normal range. Continue monitoring and discuss persistent elevations with a healthcare professional.",
    "grade_1": "This reading is in a range that deserves attention. A single reading does not establish a diagnosis; discuss repeated elevated readings with a healthcare professional.",
    "grade_2": "This reading is high. Arrange a timely discussion with a healthcare professional. A single reading does not establish a diagnosis.",
    "urgent": "This reading is very high. Rest quietly and recheck after 5 minutes. If it remains at or above 180/110 mmHg, or you have concerning symptoms, seek emergency medical care.",
}


def _systolic_category(value: int) -> str:
    if value >= 180:
        return "urgent"
    if value >= 160:
        return "grade_2"
    if value >= 140:
        return "grade_1"
    if value >= 130:
        return "high_normal"
    if value < 90:
        return "low"
    return "normal"


def _diastolic_category(value: int) -> str:
    if value >= 110:
        return "urgent"
    if value >= 100:
        return "grade_2"
    if value >= 90:
        return "grade_1"
    if value >= 85:
        return "high_normal"
    if value < 60:
        return "low"
    return "normal"


def classify_reading(systolic: int, diastolic: int) -> ReadingAnalysis:
    """Classify a validated reading deterministically; never use an LLM here."""
    category = max(
        (_systolic_category(systolic), _diastolic_category(diastolic)),
        key=_CATEGORY_ORDER.index,
    )
    return ReadingAnalysis(
        category=category,
        label=_LABELS[category],
        severity=_CATEGORY_ORDER.index(category),
        message=_MESSAGES[category],
        is_urgent=category == "urgent",
    )