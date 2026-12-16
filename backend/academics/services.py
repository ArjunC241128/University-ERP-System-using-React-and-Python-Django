"""Shared GPA calculations used by the student API, the dashboards and the results screens."""
from .grading import weighted_gpa
from .models import Enrollment, Result


def published_results(student):
    return Result.objects.filter(
        enrollment__student=student,
        enrollment__status=Enrollment.Status.REGISTERED,
        is_published=True,
        marks__isnull=False,
    )


def cgpa_for(student):
    rows = published_results(student).values_list("grade_point", "enrollment__offering__course__credit")
    return weighted_gpa(rows)


def credits_earned(student):
    """Credits of every course passed (grade point above zero)."""
    rows = published_results(student).filter(grade_point__gt=0).values_list(
        "enrollment__offering__course__credit", flat=True
    )
    return sum(rows)


def term_gpas(student):
    """[{term, gpa, credits}] oldest term first — drives the GPA trend chart."""
    rows = published_results(student).values_list(
        "enrollment__offering__term__name",
        "enrollment__offering__term__start_date",
        "grade_point",
        "enrollment__offering__course__credit",
    )
    terms = {}
    for name, start, point, credit in rows:
        terms.setdefault((start, name), []).append((point, credit))
    out = []
    for (start, name), items in sorted(terms.items()):
        out.append(
            {
                "term": name,
                "gpa": float(weighted_gpa(items) or 0),
                "credits": float(sum(credit for _, credit in items)),
            }
        )
    return out
