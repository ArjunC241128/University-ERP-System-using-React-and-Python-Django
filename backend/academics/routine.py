"""
Class-routine time grid. Change the numbers here and the whole system follows.

Teaching days Saturday-Wednesday, 10:40 AM - 4:20 PM, 50-minute classes.
The break & prayer time ends at 1:00 PM, so it sits between period 2 and period 3.
"""
DAYS = [
    ("sat", "Saturday"),
    ("sun", "Sunday"),
    ("mon", "Monday"),
    ("tue", "Tuesday"),
    ("wed", "Wednesday"),
]

PERIODS = [
    (1, "10:40", "11:30"),
    (2, "11:30", "12:20"),
    (3, "13:00", "13:50"),
    (4, "13:50", "14:40"),
    (5, "14:40", "15:30"),
    (6, "15:30", "16:20"),
]

BREAK = {"label": "Break & Prayer", "start": "12:20", "end": "13:00", "after_period": 2}


def _label(hhmm):
    h, m = map(int, hhmm.split(":"))
    return f"{(h - 1) % 12 + 1}:{m:02d} {'AM' if h < 12 else 'PM'}"


def meta():
    return {
        "days": [{"value": v, "label": l} for v, l in DAYS],
        "periods": [
            {"period": n, "start": s, "end": e, "label": f"{_label(s)} - {_label(e)}"}
            for n, s, e in PERIODS
        ],
        "break": {**BREAK, "label": BREAK["label"],
                  "time": f"{_label(BREAK['start'])} - {_label(BREAK['end'])}"},
    }
