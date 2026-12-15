"""Synthetic SUST CSE demo scenarios for FeasibleWeek (AI-off compatible)."""

from __future__ import annotations

import copy
from datetime import date, datetime, time, timedelta
from typing import Any

from app.models import FixedBlockInput, SolveRequest, TaskInput
from app.solver import solve_workload

def demo_base(today: date | None = None) -> datetime:
    """Next Monday 08:00 from today (always in the future)."""
    today = today or date.today()
    days_ahead = (0 - today.weekday()) % 7 or 7
    return datetime.combine(today + timedelta(days=days_ahead), time(8, 0))


# Backwards-compatible name; builders call demo_base() fresh each time.
DEMO_BASE = demo_base()


def build_sust_crunch_request() -> SolveRequest:
    """Synthetic SUST CSE week with an exact 5.0h bottleneck shortfall."""
    DEMO_BASE = demo_base()
    return SolveRequest(
        start_datetime=DEMO_BASE,
        horizon_days=7,
        sleep_hours_per_night=8.0,
        sleep_start_hour=23,
        max_focus_hours_per_day=5.5,
        fixed_blocks=[
            FixedBlockInput(
                id="cse331_lec",
                title="CSE 331 OS Lecture (IICT 302)",
                start=DEMO_BASE + timedelta(hours=1),  # Mon 09:00
                end=DEMO_BASE + timedelta(hours=3),  # Mon 11:00
                kind="class",
            ),
            FixedBlockInput(
                id="cse333_lab",
                title="CSE 333 DBMS Lab",
                start=DEMO_BASE + timedelta(hours=6),  # Mon 14:00
                end=DEMO_BASE + timedelta(hours=9),  # Mon 17:00
                kind="lab",
            ),
            FixedBlockInput(
                id="cse335_lec",
                title="CSE 335 Software Engg",
                start=DEMO_BASE + timedelta(days=1, hours=2),  # Tue 10:00
                end=DEMO_BASE + timedelta(days=1, hours=4),  # Tue 12:00
                kind="class",
            ),
            FixedBlockInput(
                id="mat305_lec",
                title="MAT 305 Numerical Methods",
                start=DEMO_BASE + timedelta(days=1, hours=6),  # Tue 14:00
                end=DEMO_BASE + timedelta(days=1, hours=8),  # Tue 16:00
                kind="class",
            ),
            FixedBlockInput(
                id="cse331_lab",
                title="CSE 331 OS Kernel Lab",
                start=DEMO_BASE + timedelta(days=2, hours=1),  # Wed 09:00
                end=DEMO_BASE + timedelta(days=2, hours=4),  # Wed 12:00
                kind="lab",
            ),
            FixedBlockInput(
                id="sust_jummah",
                title="Friday Prayer & Midday Break",
                start=DEMO_BASE + timedelta(days=4, hours=4, minutes=30),  # Fri 12:30
                end=DEMO_BASE + timedelta(days=4, hours=6, minutes=30),  # Fri 14:30
                kind="personal",
            ),
        ],
        tasks=[
            TaskInput(
                id="os_lab4",
                title="CSE 331 OS Kernel Lab 4",
                effort_hours=7.5,
                low_effort_hours=6.0,
                high_effort_hours=9.0,
                earliest_start=DEMO_BASE,
                deadline=DEMO_BASE + timedelta(days=2, hours=6),  # Wed 14:00
                optional=False,
                splittable=True,
            ),
            TaskInput(
                id="dbms_report",
                title="CSE 333 DBMS Schema & Report",
                effort_hours=7.0,
                low_effort_hours=6.0,
                high_effort_hours=8.5,
                earliest_start=DEMO_BASE,
                deadline=DEMO_BASE + timedelta(days=2, hours=6),  # Wed 14:00
                optional=False,
                splittable=True,
            ),
            TaskInput(
                id="cp_bonus",
                title="SUST CP Weekly Upsolve (Optional)",
                effort_hours=5.5,
                low_effort_hours=4.5,
                high_effort_hours=6.5,
                earliest_start=DEMO_BASE,
                deadline=DEMO_BASE + timedelta(days=2, hours=6),  # Wed 14:00
                optional=True,
                splittable=True,
            ),
            TaskInput(
                id="num_sheet",
                title="MAT 305 Problem Sheet 5",
                effort_hours=4.0,
                low_effort_hours=3.5,
                high_effort_hours=5.0,
                earliest_start=DEMO_BASE + timedelta(days=3),  # Thu 08:00
                deadline=DEMO_BASE + timedelta(days=5, hours=12),  # Sat 20:00
                optional=False,
                splittable=True,
            ),
        ],
    )


def build_greedy_counterexample_request() -> SolveRequest:
    """Synthetic SUST day where Greedy EDF fails and CP-SAT succeeds."""
    DEMO_BASE = demo_base()
    return SolveRequest(
        start_datetime=DEMO_BASE,
        horizon_days=2,
        sleep_hours_per_night=8.0,
        sleep_start_hour=23,
        max_focus_hours_per_day=8.0,
        fixed_blocks=[
            FixedBlockInput(
                id="cse335_afternoon",
                title="CSE 335 Afternoon Lab",
                start=DEMO_BASE + timedelta(hours=4, minutes=30),  # Mon 12:30
                end=DEMO_BASE + timedelta(hours=7),  # Mon 15:00
                kind="lab",
            )
        ],
        tasks=[
            TaskInput(
                id="quiz_prep",
                title="CSE 331 Pop Quiz Prep",
                effort_hours=1.5,
                earliest_start=DEMO_BASE + timedelta(hours=2),  # Mon 10:00
                deadline=DEMO_BASE + timedelta(hours=4, minutes=30),  # Mon 12:30
                splittable=False,
            ),
            TaskInput(
                id="lab_build",
                title="CSE 333 Lab Prototype Build",
                effort_hours=2.5,
                earliest_start=DEMO_BASE,  # Mon 08:00
                deadline=DEMO_BASE + timedelta(hours=7),  # Mon 15:00
                splittable=False,
            ),
        ],
    )


def build_sample_notices(base: datetime | None = None) -> list[dict[str, str]]:
    """Sample notices dated relative to the demo Monday.

    English deadline is the demo Wednesday 14:00. Banglish/Bangla say
    "day after tomorrow" (porshu / পরশু) so, parsed with the demo Monday
    as reference, they also land on Wednesday.
    """
    base = base or demo_base()
    deadline = base + timedelta(days=2, hours=6)  # Wednesday 14:00
    return [
        {
            "id": "english_notice",
            "label": "English — CSE 331 Notice",
            "text": (
                "Task: CSE 331 Kernel Memory Lab\n"
                f"Deadline: {deadline:%Y-%m-%d %H:%M}\n"
                "Estimated effort: 4.5 hours\n"
                "Mandatory submission on SUST e-learning."
            ),
        },
        {
            "id": "banglish_notice",
            "label": "Banglish — Group Assignment",
            "text": (
                "Task: DBMS ER Diagram Report\n"
                "porshu rat 11:59 er moddhe joma dite hobe\n"
                "kompokkhe 3 ghonta lagbe\n"
                "optional bonus part ase"
            ),
        },
        {
            "id": "bangla_notice",
            "label": "Bangla — ল্যাব রিপোর্ট",
            "text": (
                "অ্যাসাইনমেন্ট: অপারেটিং সিস্টেম ল্যাব রিপোর্ট\n"
                "পরশু রাত ১১:৫৯ এর মধ্যে জমা দিতে হবে\n"
                "সময় লাগবে ৩ ঘণ্টা\n"
                "বাধ্যতামূলক"
            ),
        },
    ]


SAMPLE_NOTICES: list[dict[str, str]] = build_sample_notices()


_cache={}
def get_demo_bundle() -> dict[str, Any]:
    """Return a deep copy of synthetic labeled SUST demo scenarios (AI-off)."""
    key=date.today().isoformat()
    if key in _cache: return copy.deepcopy(_cache[key])
    crunch_req = build_sust_crunch_request()
    greedy_req = build_greedy_counterexample_request()
    bundle={
        "synthetic_label": "SYNTHETIC DEMO DATA — Realistic SUST Sylhet CSE student week",
        "ai_required": False,
        "scenarios": {
            "sust_crunch_week": {
                "label": "SUST Crunch Week (Infeasible 5.0h Shortfall + Live Repairs)",
                "request": crunch_req.model_dump(mode="json"),
                "initial_solution": solve_workload(crunch_req).model_dump(mode="json"),
            },
            "greedy_counterexample": {
                "label": "Greedy EDF Failure vs CP-SAT Proof",
                "request": greedy_req.model_dump(mode="json"),
                "initial_solution": solve_workload(greedy_req).model_dump(mode="json"),
            },
        },
        "sample_notices": build_sample_notices(crunch_req.start_datetime),
    }
    _cache[key]=bundle
    return copy.deepcopy(bundle)
