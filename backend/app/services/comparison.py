"""Morning vs evening comparison for a single calendar day."""


def _direction(diff: int) -> str:
    if diff > 0:
        return f"{diff} mmHg higher"
    if diff < 0:
        return f"{abs(diff)} mmHg lower"
    return "the same"


def compare_session_averages(m_sys: int, m_dia: int, e_sys: int, e_dia: int) -> dict:
    sys_diff = e_sys - m_sys
    dia_diff = e_dia - m_dia

    summary = (
        f"Evening average {e_sys}/{e_dia} vs morning {m_sys}/{m_dia}: "
        f"systolic is {_direction(sys_diff)}, diastolic is {_direction(dia_diff)}."
    )
    if abs(sys_diff) >= 20 or abs(dia_diff) >= 10:
        summary += (
            " This is a noticeable difference between morning and evening. "
            "Rest quietly for 5 minutes before measuring, and mention it to a healthcare professional if it keeps happening."
        )

    return {
        "systolic_diff": sys_diff,
        "diastolic_diff": dia_diff,
        "pulse_diff": None,
        "summary": summary,
    }
