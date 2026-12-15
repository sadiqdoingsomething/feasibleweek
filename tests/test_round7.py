"""Round 7 (Gemini audit) regression tests."""
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

import app.main as main_mod
from app.main import app
from app.models import ParseNoticeRequest
from app.notice_parser import parse_assignment_notice

ROOT = Path(__file__).resolve().parents[1]
REF = datetime(2026, 12, 15, 10, 0, tzinfo=timezone(timedelta(hours=6)))  # Tue
client = TestClient(app)


def parse(text):
    return parse_assignment_notice(
        ParseNoticeRequest(notice_text=text, reference_datetime=REF)
    )


# --- Parser clause pairing: date may precede its role keyword ---
def test_clause_pairing_date_before_keyword():
    cases = {
        "Lab: Wednesday 9am start, Friday 5pm deadline, 3 hours": 3.0,
        "Lab: Friday 5pm deadline, Wednesday 9am start": None,
        "Lab window: Wednesday 9am to Friday 5pm, effort 3 hours": 3.0,
        "Lab from Wednesday 9am until Friday 5pm effort 3 hours": 3.0,
        "Lab start date Wednesday, submission date Friday": None,
        "Release Wednesday, submission Friday 5pm": None,
    }
    for text, effort in cases.items():
        r = parse(text)
        assert r.valid, (text, r.errors)
        t = r.tasks[0]
        assert t.earliest_start.value.startswith("2026-12-16T09:00") or \
            t.earliest_start.value.startswith("2026-12-16T23:59"), text
        assert t.deadline.value.startswith("2026-12-18T"), text
        assert t.effort_hours.value == effort, text


def test_effort_in_own_clause_beside_deadline():
    r = parse("Lab due Friday 5pm, 3 hours of work")
    assert r.tasks[0].effort_hours.value == 3.0
    assert r.tasks[0].deadline.value.startswith("2026-12-18T17:00")
    # Trap clauses still rejected.
    r = parse("Task: Lab\nExtension window: 24 hours\nDeadline: 2026-12-20 14:00")
    assert r.tasks[0].effort_hours.value is None


# --- 503/429: detail + Retry-After from the API, retry UI in the SPA ---
def _solve_payload():
    return {
        "start_datetime": "2026-12-21T08:00:00",
        "horizon_days": 2,
        "tasks": [{
            "id": "a", "title": "A", "effort_hours": 1,
            "deadline": "2026-12-22T08:00:00",
        }],
        "fixed_blocks": [],
    }


def test_503_busy_detail_and_retry_after(monkeypatch):
    class Busy:
        def acquire(self, blocking=False):
            return False

        def release(self):
            pass

    monkeypatch.setattr(main_mod, "_work_semaphore", Busy())
    for path, payload in (("/solve", _solve_payload()),
                          ("/parse-notice", {"notice_text": "Lab due Friday"})):
        resp = client.post(path, json=payload)
        assert resp.status_code == 503
        assert "busy" in resp.json()["detail"]
        assert resp.headers["Retry-After"] == "2"


def test_429_rate_limit_detail_and_retry_after():
    main_mod._hits.clear()
    codes = [client.post("/solve", json=_solve_payload()).status_code
             for _ in range(main_mod.RATE_LIMIT + 1)]
    assert codes[-1] == 429
    resp = client.post("/solve", json=_solve_payload())
    assert resp.status_code == 429
    assert "Too many requests" in resp.json()["detail"]
    assert int(resp.headers["Retry-After"]) >= 1
    main_mod._hits.clear()


def test_spa_retry_and_inline_feedback_wiring():
    js = (ROOT / "app/static/app.js").read_text()
    for needle in ("detailText", "retryAfterSeconds", "attachRetry",
                   'resp.status===503', 'resp.status===429',
                   "Retry-After", "edit-status", "aria-invalid",
                   "editWindow", "editFixedWindow"):
        assert needle in js, needle
    css = (ROOT / "app/static/styles.css").read_text()
    assert ".edit-status" in css and 'aria-invalid="true"' in css


def test_valid_request_shape_is_complete():
    js = (ROOT / "app/static/app.js").read_text()
    shape = js[js.index("function validRequestShape"):js.index("function persistRequest")]
    for field in ("solver_time_limit_s", "include_greedy_comparison",
                  "include_repairs", "include_uncertainty",
                  "low_effort_hours", "high_effort_hours", "optional",
                  "splittable", "min_block_slots", "kind", "taskIds",
                  "blockIds", "horizonEndMs"):
        assert field in shape, field


# --- Pinned dependencies + lockfile ---
def test_requirements_exactly_pinned_and_locked():
    req = (ROOT / "requirements.txt").read_text()
    pins = {}
    for line in req.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        assert ">=" not in line and "<" not in line and "~=" not in line, line
        m = re.fullmatch(r"([A-Za-z0-9_.-]+)(\[[^\]]+\])?==([^\s;]+)", line)
        assert m, line
        pins[m.group(1).lower()] = m.group(3)
    lock = {}
    for line in (ROOT / "requirements.lock").read_text().splitlines():
        m = re.fullmatch(r"([A-Za-z0-9_.-]+)==([^\s;]+)", line.strip())
        assert m, line
        lock[m.group(1).lower()] = m.group(2)
    for name, version in pins.items():
        assert lock.get(name) == version, name
    docker = (ROOT / "Dockerfile").read_text()
    assert "requirements.lock" in docker
