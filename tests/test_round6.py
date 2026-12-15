"""Round 6 (Claude audit) regression tests."""
from datetime import datetime, timedelta
from pathlib import Path

from fastapi.testclient import TestClient

import app.main as main_mod
from app.main import app
from app.models import (
    CitedField,
    InterventionKind,
    ParsedNoticeTask,
    ParseNoticeRequest,
    SolveRequest,
    SolverStatus,
    TaskInput,
)
from app.notice_parser import parse_assignment_notice, validate_parsed_tasks
from app.solver import solve_workload

ROOT = Path(__file__).resolve().parents[1]
B = datetime(2026, 12, 21, 8)  # Monday 08:00
client = TestClient(app)


def parse(text):
    return parse_assignment_notice(
        ParseNoticeRequest(notice_text=text, reference_datetime=B)
    )


def req(**kw):
    d = dict(
        start_datetime=B,
        horizon_days=2,
        tasks=[TaskInput(id="a", title="A", effort_hours=1,
                         deadline=B + timedelta(days=1))],
    )
    d.update(kw)
    return SolveRequest(**d)


# --- Bangla kal word boundary: sakal/bikal are times of day, not tomorrow ---
def test_sakal_bikal_not_tomorrow():
    for text in (
        "কাজ: ল্যাব\nজমা: সকাল ৯টা\nসময় লাগবে ২ ঘণ্টা",
        "কাজ: ল্যাব\nজমা: বিকাল ৫টা\nসময় লাগবে ২ ঘণ্টা",
        "Task: Lab\nDeadline: sakal 9\nEffort: 2 hours",
        "Task: Lab\nDeadline: bikal 5\nEffort: 2 hours",
    ):
        r = parse(text)
        assert r.tasks[0].deadline.value is None, text


def test_kal_still_tomorrow():
    r = parse("কাজ: ল্যাব\nজমা: কাল সকাল ৯টা\nসময় লাগবে ২ ঘণ্টা")
    assert r.tasks[0].deadline.value.startswith("2026-12-22T09:00")
    r = parse("Task: Lab\nDeadline: kal bikal 5\nEffort: 2 hours")
    assert r.tasks[0].deadline.value.startswith("2026-12-22T17:00")
    r = parse("কাজ: ল্যাব\nজমা: আগামীকাল বিকাল ৫টা\nসময় লাগবে ২ ঘণ্টা")
    assert r.tasks[0].deadline.value.startswith("2026-12-22T17:00")


# --- Greedy daily cap across multiple split runs of the same task ---
def test_greedy_daily_cap_across_split_runs():
    r = solve_workload(req(
        horizon_days=1,
        max_focus_hours_per_day=1.0,
        tasks=[TaskInput(id="a", title="A", effort_hours=2.0,
                         deadline=datetime(2026, 12, 21, 23))],
    ))
    assert r.status == SolverStatus.INFEASIBLE
    assert r.greedy_comparison is not None
    assert r.greedy_comparison.greedy_succeeded is False
    per_day = {}
    for blk in r.greedy_comparison.greedy_blocks:
        per_day[blk.start.date()] = per_day.get(blk.start.date(), 0) + blk.hours
    assert all(h <= 1.0 for h in per_day.values())


# --- Hidden CSS, invalid persistence, version footer, softened claims ---
def test_hidden_css_and_invalid_persistence_and_footer():
    css = (ROOT / "app/static/styles.css").read_text()
    assert "[hidden]" in css and "display: none !important" in css
    js = (ROOT / "app/static/app.js").read_text()
    assert "validRequestShape" in js and "clearPersistedRequest();" in js
    html = (ROOT / "app/static/index.html").read_text()
    assert 'id="app-version"' in html and "v0.3.0" in html
    for text in (html, js, (ROOT / "README.md").read_text()):
        assert "proves whether" not in text
        assert "smallest fix" not in text.lower()
    assert "ranked tested single-step" in (ROOT / "README.md").read_text()


def test_health_version():
    h = client.get("/health").json()
    assert h["version"] == main_mod.APP_VERSION == "0.3.0"
    assert h["commit"] is None or isinstance(h["commit"], str)
    assert h["max_concurrent_solves"] >= 1


# --- Feasibility first + aggregate capacity precheck ---
def test_feasibility_first_still_feasible_with_assignment():
    r = solve_workload(req())
    assert r.status == SolverStatus.FEASIBLE
    assert any(b.kind == "task" for b in r.scheduled_blocks)


def test_aggregate_capacity_precheck():
    r = solve_workload(req(
        horizon_days=1,
        max_focus_hours_per_day=2.0,
        include_repairs=False, include_uncertainty=False,
        include_greedy_comparison=False,
        tasks=[
            TaskInput(id="a", title="A", effort_hours=2.0,
                      deadline=B + timedelta(hours=12)),
            TaskInput(id="b", title="B", effort_hours=2.0,
                      deadline=B + timedelta(hours=12)),
        ],
    ))
    assert r.status == SolverStatus.INFEASIBLE
    assert r.stats is not None
    assert r.stats.status_name == "INFEASIBLE_AGGREGATE_CAPACITY"


# --- Year bounds ---
def test_year_bounds_solver_and_parser():
    r = solve_workload(req(start_datetime=datetime(2019, 12, 21, 8)))
    assert r.status == SolverStatus.INVALID
    assert any("2020 and 2100" in e for e in r.validation_errors)
    for bad in ("2019-12-23 14:00", "2101-12-23 14:00"):
        r = parse(f"Task: Lab\nDeadline: {bad}\nEffort: 2 hours")
        assert r.tasks[0].deadline.value is None, bad


# --- Semaphore: busy solver returns honest 503 ---
def test_semaphore_busy_503():
    acquired = []
    while main_mod._work_semaphore.acquire(blocking=False):
        acquired.append(True)
    try:
        resp = client.post("/solve", json={
            "start_datetime": "2026-12-21T08:00:00", "horizon_days": 1,
            "tasks": [{"id": "a", "title": "A", "effort_hours": 1,
                       "deadline": "2026-12-21T20:00:00"}],
        })
        assert resp.status_code == 503
        assert resp.headers.get("retry-after") == "2"
    finally:
        for _ in acquired:
            main_mod._work_semaphore.release()
    assert client.get("/health").status_code == 200


# --- Gemini cited VALUES are semantically validated ---
def _task(title, deadline, effort, optional, lines):
    def cf(value, idx):
        return CitedField(value=value, source_line_index=idx,
                          source_line_text=lines[idx])
    return ParsedNoticeTask(
        title=cf(title, 0), deadline=cf(deadline, 1),
        effort_hours=cf(effort, 2), earliest_start=CitedField(),
        optional=cf(optional, 3),
    )


def test_cited_values_semantic_validation():
    lines = ["Task: OS Lab Report", "Deadline: 2026-12-23 14:00",
             "Effort: 3 hours", "Mandatory"]
    good = _task("OS Lab Report", "2026-12-23T14:00:00", 3.0, False, lines)
    ok, errs = validate_parsed_tasks(lines, [good], B)
    assert ok, errs
    for bad in (
        _task("Invented Title", "2026-12-23T14:00:00", 3.0, False, lines),
        _task("OS Lab Report", "2030-12-23T14:00:00", 3.0, False, lines),
        _task("OS Lab Report", "2026-12-23T09:00:00", 3.0, False, lines),
        _task("OS Lab Report", "2026-12-23T14:00:00", 9.0, False, lines),
        _task("OS Lab Report", "2026-12-23T14:00:00", 3.0, True, lines),
    ):
        ok, errs = validate_parsed_tasks(lines, [bad], B)
        assert not ok and errs


# --- Effort precision: always ceil to next 30 minutes ---
def test_effort_ceil_never_down():
    cases = {
        "Effort: 1.1 hours": 1.5,
        "Effort: 65 minutes": 1.5,
        "Effort: 2 hours 10 minutes": 2.5,
        "সময় লাগবে ৩ ঘণ্টা ১০ মিনিট": 3.5,
        "Effort: 1.5 hours": 1.5,
    }
    for line, expected in cases.items():
        r = parse(f"Task: Lab\nDeadline: 2026-12-23 14:00\n{line}")
        assert r.tasks[0].effort_hours.value == expected, line


# --- Repair horizon validation at the 14-day cap ---
def test_extension_beyond_max_horizon_not_a_fix():
    r = solve_workload(req(
        horizon_days=14,
        tasks=[TaskInput(id="a", title="Huge", effort_hours=168.0,
                         deadline=B + timedelta(days=14))],
    ))
    assert r.status == SolverStatus.INFEASIBLE
    ext = [x for x in r.repairs if x.kind == InterventionKind.EXTENSION_24H]
    assert ext
    assert all(x.resulting_status == SolverStatus.INVALID for x in ext)
    assert all(x.fixes_infeasibility is False for x in ext)
    assert all("cannot be modeled" in x.after_summary for x in ext)
