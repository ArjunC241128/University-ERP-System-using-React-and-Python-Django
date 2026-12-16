"""
Grading scale and GPA helpers.

The scale below is the common 4.00 letter-grade scale used by Bangladeshi
universities. If your university's scale differs, edit SCALE only.
"""
from decimal import ROUND_HALF_UP, Decimal

# (minimum marks, letter, grade point) — highest first
SCALE = [
    (Decimal("80"), "A+", Decimal("4.00")),
    (Decimal("75"), "A", Decimal("3.75")),
    (Decimal("70"), "A-", Decimal("3.50")),
    (Decimal("65"), "B+", Decimal("3.25")),
    (Decimal("60"), "B", Decimal("3.00")),
    (Decimal("55"), "B-", Decimal("2.75")),
    (Decimal("50"), "C+", Decimal("2.50")),
    (Decimal("45"), "C", Decimal("2.25")),
    (Decimal("40"), "D", Decimal("2.00")),
    (Decimal("0"), "F", Decimal("0.00")),
]

GRADE_ORDER = [row[1] for row in SCALE]


def grade_for(marks):
    """Return (letter, grade_point) for a mark out of 100, or ("", None) if no marks yet."""
    if marks is None:
        return "", None
    marks = Decimal(marks)
    for minimum, letter, point in SCALE:
        if marks >= minimum:
            return letter, point
    return "F", Decimal("0.00")


def weighted_gpa(rows):
    """rows: iterable of (grade_point, credit). Returns a Decimal GPA (2 places) or None."""
    total_points = Decimal("0")
    total_credits = Decimal("0")
    for point, credit in rows:
        if point is None:
            continue
        total_points += Decimal(point) * Decimal(credit)
        total_credits += Decimal(credit)
    if total_credits == 0:
        return None
    return (total_points / total_credits).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
