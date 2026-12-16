from datetime import datetime
from pathlib import Path

from app.demo_data import get_demo_bundle
from app.models import ParseNoticeRequest
from app.notice_parser import parse_assignment_notice

ROOT = Path(__file__).resolve().parents[1]
REF = datetime(2026, 12, 21, 8, 0)
HORIZON = datetime(2026, 12, 21, 0, 0)


def parse(text):
    return parse_assignment_notice(ParseNoticeRequest(
        notice_text=text, reference_datetime=REF,
        horizon_start_datetime=HORIZON, horizon_days=7))


def test_parser_outside_horizon_blanked_warned_never_clamped():
    r = parse("Task: Lab\nDeadline: 2026-12-28 14:00\nEffort: 2 hours")
    assert r.tasks[0].deadline.value is None
    assert "deadline" in r.tasks[0].missing_fields
    assert any("outside the selected week" in w and "not clamped" in w for w in r.warnings)


def test_parser_before_horizon_also_rejected():
    r = parse("Task: Lab\nDeadline: 2026-12-20 14:00\nEffort: 2 hours")
    assert r.tasks[0].deadline.value is None
    assert any("outside the selected week" in w for w in r.warnings)


def test_parser_deadline_floored_to_30min_with_warning():
    r = parse("Task: Lab\nDeadline: 2026-12-23 14:20\nEffort: 2 hours")
    assert r.tasks[0].deadline.value.startswith("2026-12-23T14:00")
    assert any("floored to 14:00" in w for w in r.warnings)


def test_parser_inside_horizon_unchanged_no_warning():
    r = parse("Task: Lab\nDeadline: 2026-12-23 14:30\nEffort: 2 hours")
    assert r.tasks[0].deadline.value.startswith("2026-12-23T14:30")
    assert r.warnings == []


def test_demo_proof_preserved():
    payload = get_demo_bundle()
    sol = payload["scenarios"]["sust_crunch_week"]["initial_solution"]
    assert sol["status"] == "INFEASIBLE"
    assert sol["certificate"]["shortfall_hours"] == 5.0
    assert sol["certificate"]["required_hours"] == 20.0
    assert sol["certificate"]["available_hours"] == 15.0


def test_week_state_and_grid_contracts_in_source():
    app = (ROOT / "src/App.tsx").read_text()
    grid = (ROOT / "src/components/WeekGrid.tsx").read_text()
    css = (ROOT / "src/index.css").read_text()
    for tid in ("week-prev", "week-next", "week-today", "week-demo", "week-tz-chip"):
        assert tid in app
    assert "focus-total-" in grid and "dayTotalStudy" in grid
    assert ":30" in grid  # half-hour axis labels
    assert "scroll-padding-top: 10.5rem" in css
    assert ":focus-visible" in css and "scroll-margin-top: calc(10.5rem + 8px)" in css
