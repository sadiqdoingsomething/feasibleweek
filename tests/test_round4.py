"""Round 4: Grok P0 — notice anchoring, timezone normalization, friendly
INVALID (no internal ids), /docs under CSP, break/max-contiguous rule."""

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from app.demo_data import get_demo_bundle
from app.main import app
from app.models import ParseNoticeRequest, SolveRequest, SolverStatus, TaskInput
from app.notice_parser import parse_assignment_notice
from app.solver import solve_workload

ROOT = Path(__file__).resolve().parent.parent
DHAKA = timezone(timedelta(hours=6))


def _anchor_into_window(deadline: datetime, start: datetime, horizon_days: int):
    """Mirror of the frontend anchorParsedTaskDates whole-day shift."""
    dl = deadline.replace(tzinfo=None)
    end = start + timedelta(days=horizon_days)
    while dl <= start:
        dl += timedelta(days=1)
    while dl > end:
        dl -= timedelta(days=1)
    return dl


def test_sample_notices_add_to_every_scenario():
    bundle = get_demo_bundle()
    for scenario in bundle["scenarios"].values():
        req = SolveRequest.model_validate(scenario["request"])
        # Frontend anchors relative dates ("porshu") to the week's start.
        reference = req.start_datetime.replace(tzinfo=DHAKA)
        for sample in bundle["sample_notices"]:
            parsed = parse_assignment_notice(
                ParseNoticeRequest(
                    notice_text=sample["text"], reference_datetime=reference
                )
            )
            assert parsed.valid, (sample["id"], parsed.errors)
            task = parsed.tasks[0]
            deadline = _anchor_into_window(
                datetime.fromisoformat(str(task.deadline.value)),
                req.start_datetime,
                req.horizon_days,
            )
            patched = req.model_copy(deep=True)
            patched.tasks.append(
                TaskInput(
                    id="parsed_deadbeef",
                    title=str(task.title.value),
                    effort_hours=float(task.effort_hours.value),
                    deadline=deadline,
                )
            )
            result = solve_workload(patched)
            assert result.status != SolverStatus.INVALID, (
                sample["id"],
                result.validation_errors,
            )
            assert result.validation_errors == []


def test_frontend_anchors_and_normalizes_notice_dates():
    js = (ROOT / "app/static/app.js").read_text()
    for needle in (
        "noticeReferenceIso",
        "anchorParsedTaskDates",
        "withScenarioFrame",
        "notice-anchor-note",
    ):
        assert needle in js or needle in (ROOT / "app/static/index.html").read_text()


def test_timezone_normalization_both_frames():
    base = datetime(2026, 12, 21, 8, 0)
    # Naive scenario + aware deadline: wall time is preserved (14:00, not UTC).
    req = SolveRequest(
        start_datetime=base,
        horizon_days=7,
        tasks=[
            TaskInput(
                id="parsed_x",
                title="Lab Report",
                effort_hours=2.0,
                deadline=datetime(2026, 12, 23, 14, 0, tzinfo=DHAKA),
            )
        ],
    )
    assert solve_workload(req).status == SolverStatus.FEASIBLE
    # Aware scenario + naive deadline/earliest: read in the scenario zone.
    req2 = SolveRequest(
        start_datetime=base.replace(tzinfo=DHAKA),
        horizon_days=7,
        tasks=[
            TaskInput(
                id="parsed_y",
                title="Lab Report",
                effort_hours=2.0,
                earliest_start=datetime(2026, 12, 21, 9, 0),
                deadline=datetime(2026, 12, 23, 14, 0),
            )
        ],
    )
    assert solve_workload(req2).status == SolverStatus.FEASIBLE


def test_friendly_invalid_names_task_not_internal_id():
    base = datetime(2026, 12, 21, 8, 0)
    for deadline in (base - timedelta(days=2), base + timedelta(days=30)):
        req = SolveRequest(
            start_datetime=base,
            horizon_days=7,
            tasks=[
                TaskInput(
                    id="parsed_deadbeef",
                    title="OS Lab Report",
                    effort_hours=3.0,
                    deadline=deadline,
                )
            ],
        )
        result = solve_workload(req)
        assert result.status == SolverStatus.INVALID
        joined = " ".join(result.validation_errors)
        assert "OS Lab Report" in joined
        assert "parsed_deadbeef" not in joined
        assert "start_datetime" not in joined
        assert "horizon_days" not in joined


def test_schema_validation_errors_are_friendly():
    client = TestClient(app)
    resp = client.post(
        "/solve",
        json={
            "start_datetime": "2026-12-21T08:00:00",
            "tasks": [
                {
                    "id": "parsed_deadbeef",
                    "title": "Lab",
                    "effort_hours": "lots",
                    "deadline": "2026-12-23T14:00:00",
                }
            ],
        },
    )
    assert resp.status_code == 422
    body = resp.json()
    assert body["status"] == "INVALID"
    assert "parsed_deadbeef" not in str(body["validation_errors"])
    assert "Effort" in body["validation_errors"][0]


def test_docs_page_works_under_csp():
    client = TestClient(app)
    for path in ("/docs", "/redoc"):
        resp = client.get(path)
        assert resp.status_code == 200
        assert "FeasibleWeek API" in resp.text
        assert "/openapi.json" in resp.text
        # No CDN scripts for the CSP to block (the old blank-Swagger bug).
        assert "src=\"http" not in resp.text.lower()
        assert "<script" not in resp.text.lower()
        assert "script-src 'self'" in resp.headers["content-security-policy"]
    assert client.get("/openapi.json").status_code == 200


def _max_focus_run(blocks) -> int:
    slots = sorted(
        {i for b in blocks if b.kind == "task" for i in range(b.slot_start, b.slot_end)}
    )
    best = run = 0
    prev = None
    for idx in slots:
        run = run + 1 if prev is not None and idx == prev + 1 else 1
        best = max(best, run)
        prev = idx
    return best


def test_break_rule_caps_contiguous_focus():
    base = datetime(2026, 12, 21, 8, 0)  # Monday
    req = SolveRequest(
        start_datetime=base,
        horizon_days=1,
        max_focus_hours_per_day=8.0,
        tasks=[
            TaskInput(
                id="deep",
                title="Deep Work",
                effort_hours=6.0,
                deadline=base + timedelta(hours=14),
            )
        ],
    )
    result = solve_workload(req)
    assert result.status == SolverStatus.FEASIBLE
    assert _max_focus_run(result.scheduled_blocks) <= 6  # 3h, then a break
    assert result.greedy_comparison is not None
    assert _max_focus_run(result.greedy_comparison.greedy_blocks) <= 6


def test_break_rule_certificate_and_nonsplittable_exemption():
    base = datetime(2026, 12, 21, 8, 0)
    # 5h needed in a 4h window: break rule leaves only 3.5h usable.
    req = SolveRequest(
        start_datetime=base,
        horizon_days=1,
        max_focus_hours_per_day=8.0,
        tasks=[
            TaskInput(
                id="exam",
                title="Exam Prep",
                effort_hours=5.0,
                earliest_start=base,
                deadline=base + timedelta(hours=4),
            )
        ],
    )
    result = solve_workload(req)
    assert result.status == SolverStatus.INFEASIBLE
    assert result.certificate is not None
    assert result.certificate.available_hours == 3.5
    # A single 4h non-splittable lab is exempt (it cannot pause).
    lab = SolveRequest(
        start_datetime=base,
        horizon_days=1,
        max_focus_hours_per_day=8.0,
        tasks=[
            TaskInput(
                id="lab",
                title="Long Lab",
                effort_hours=4.0,
                splittable=False,
                deadline=base + timedelta(hours=8),
            )
        ],
    )
    assert solve_workload(lab).status == SolverStatus.FEASIBLE


def test_ci_license_readme_present():
    ci = (ROOT / ".github/workflows/ci.yml").read_text()
    assert "pytest" in ci and "node --check" in ci
    assert "MIT License" in (ROOT / "LICENSE").read_text()
    readme = (ROOT / "README.md").read_text()
    assert "https://feasibleweek.onrender.com" in readme
    assert "actions/workflows/ci.yml/badge.svg" in readme
