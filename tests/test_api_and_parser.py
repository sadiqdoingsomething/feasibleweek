"""Slice 2 tests for FastAPI endpoints, SUST demo data, and citation-verified parser."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from app.main import app
from app.models import (
    CitedField,
    ParsedNoticeTask,
    ParseNoticeRequest,
    SolveRequest,
    SolverStatus,
)
from app.notice_parser import parse_assignment_notice, validate_parsed_tasks
from app.solver import solve_workload

client = TestClient(app)


def test_health_security_headers_and_restrictive_cors(monkeypatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    res = client.get("/health", headers={"Origin": "https://untrusted.example"})
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["solver"] == "ortools-cpsat"
    assert body["ai_configured"] is False
    assert body["ai_study_planner"] is False

    # Security headers
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "no-referrer"
    assert "default-src 'self'" in res.headers.get("content-security-policy", "")
    # Restrictive CORS: untrusted origin is not echoed or wildcarded
    assert res.headers.get("access-control-allow-origin") is None

    res_ok_origin = client.get("/health", headers={"Origin": "http://localhost:8000"})
    assert res_ok_origin.headers.get("access-control-allow-origin") == "http://localhost:8000"


def test_demo_works_with_ai_off_and_meets_sust_spec(monkeypatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    res = client.get("/demo")
    assert res.status_code == 200
    data = res.json()
    assert "SYNTHETIC" in data["synthetic_label"]
    assert data["ai_required"] is False

    crunch = data["scenarios"]["sust_crunch_week"]
    sol = crunch["initial_solution"]
    assert sol["status"] == "INFEASIBLE"
    cert = sol["certificate"]
    assert 4.0 <= cert["shortfall_hours"] <= 8.0
    assert cert["shortfall_hours"] == 5.0
    assert cert["minimality_proven"] is True
    assert cert["conflict_label"] == "minimal_conflict_set"
    assert sol["cost_function_disclosure"] is not None

    repairs = sol["repairs"]
    assert len(repairs) >= 2
    assert repairs[0]["rank"] == 1
    assert repairs[0]["fixes_infeasibility"] is True
    assert repairs[0]["resulting_status"] == "FEASIBLE"
    assert repairs[0]["original_preserved"] is True

    # Sleep invariant across EVERY repair (feasible or failed)
    orig_sleep = crunch["request"]["sleep_hours_per_night"]
    assert orig_sleep == 8.0
    for rep in repairs:
        assert rep["patched_request"]["sleep_hours_per_night"] == orig_sleep

    # Re-solve rank 1 patched_request via /solve to confirm FEASIBLE
    re_res = client.post("/solve", json=repairs[0]["patched_request"])
    assert re_res.status_code == 200
    assert re_res.json()["status"] == "FEASIBLE"

    # Greedy counterexample preset
    greedy_sol = data["scenarios"]["greedy_counterexample"]["initial_solution"]
    assert greedy_sol["status"] == "FEASIBLE"
    assert greedy_sol["greedy_comparison"]["solver_succeeded"] is True
    assert greedy_sol["greedy_comparison"]["greedy_succeeded"] is False


def test_api_solve_feasible_infeasible_invalid_and_unknown(monkeypatch) -> None:
    base = datetime(2026, 12, 14, 8, 0, 0)
    feasible_payload = {
        "start_datetime": base.isoformat(),
        "horizon_days": 2,
        "sleep_hours_per_night": 8.0,
        "max_focus_hours_per_day": 6.0,
        "tasks": [
            {
                "id": "t1",
                "title": "Read Paper",
                "effort_hours": 2.0,
                "deadline": (base + timedelta(days=1)).isoformat(),
            }
        ],
    }
    r_ok = client.post("/solve", json=feasible_payload)
    assert r_ok.status_code == 200
    assert r_ok.json()["status"] == "FEASIBLE"
    assert r_ok.headers.get("cache-control") == "no-store"

    # Domain-invalid input -> 422 + status INVALID
    bad_domain = dict(feasible_payload)
    bad_domain["sleep_hours_per_night"] = 25.0
    r_inv = client.post("/solve", json=bad_domain)
    assert r_inv.status_code == 422
    assert r_inv.json()["status"] == "INVALID"
    assert len(r_inv.json()["validation_errors"]) >= 1

    # Schema-invalid input -> 422 + status INVALID
    r_schema = client.post("/solve", json={"tasks": "not_a_list"})
    assert r_schema.status_code == 422
    assert r_schema.json()["status"] == "INVALID"

    # UNKNOWN state via /solve
    from ortools.sat.python import cp_model
    import app.main as main_mod

    monkeypatch.setattr(
        main_mod,
        "solve_workload",
        lambda req: solve_workload(req, solve_fn=lambda _s, _m: cp_model.UNKNOWN),
    )
    r_unk = client.post("/solve", json=feasible_payload)
    assert r_unk.status_code == 200
    assert r_unk.json()["status"] == "UNKNOWN"


def test_parser_rejects_uncited_deadline_and_effort() -> None:
    lines = [
        "Task: CSE 331 OS Lab",
        "Submit next week",
    ]
    uncited_deadline = ParsedNoticeTask(
        title=CitedField(value="CSE 331 OS Lab", source_line_index=0, source_line_text=lines[0]),
        deadline=CitedField(value="2026-12-20T23:59:00", source_line_index=None, source_line_text=None),
        effort_hours=CitedField(),
        earliest_start=CitedField(),
        optional=CitedField(),
        requires_user_confirmation=True,
    )
    ok_dl, errs_dl = validate_parsed_tasks(lines, [uncited_deadline])
    assert ok_dl is False
    assert any("uncited 'deadline'" in e.lower() for e in errs_dl)

    mismatched_effort = ParsedNoticeTask(
        title=CitedField(value="CSE 331 OS Lab", source_line_index=0, source_line_text=lines[0]),
        deadline=CitedField(),
        effort_hours=CitedField(value=4.0, source_line_index=1, source_line_text="Fabricated line text"),
        earliest_start=CitedField(),
        optional=CitedField(),
        requires_user_confirmation=True,
    )
    ok_ef, errs_ef = validate_parsed_tasks(lines, [mismatched_effort])
    assert ok_ef is False
    assert any("does not match line 1" in e.lower() for e in errs_ef)


def test_parser_missing_fields_are_null_and_requires_confirmation() -> None:
    res = client.post(
        "/parse-notice",
        json={
            "notice_text": "Title: Graph Theory Problem Set\nCheck e-learning for instructions.",
            "use_ai": False,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "deterministic_offline"
    assert body["valid"] is True
    assert body["requires_user_confirmation"] is True
    assert len(body["tasks"]) == 1
    task = body["tasks"][0]
    assert task["title"]["value"] == "Graph Theory Problem Set"
    assert task["title"]["source_line_index"] == 0
    assert task["deadline"]["value"] is None
    assert task["effort_hours"]["value"] is None
    assert "deadline" in task["missing_fields"]
    assert "effort_hours" in task["missing_fields"]


def test_parser_english_banglish_and_bangla_exact_citations() -> None:
    ref = datetime(2026, 12, 15, 8, 0, 0)

    # Banglish
    r_banglish = client.post(
        "/parse-notice",
        json={
            "notice_text": (
                "Task: DBMS ER Diagram Report\n"
                "kal rat 11:59 er moddhe joma dite hobe\n"
                "kompokkhe 3 ghonta lagbe\n"
                "optional bonus part ase"
            ),
            "use_ai": False,
            "reference_datetime": ref.isoformat(),
        },
    )
    assert r_banglish.status_code == 200
    b_task = r_banglish.json()["tasks"][0]
    assert b_task["title"]["value"] == "DBMS ER Diagram Report"
    assert b_task["deadline"]["value"] == "2026-12-16T23:59:00"
    assert b_task["deadline"]["source_line_index"] == 1
    assert b_task["effort_hours"]["value"] == 3.0
    assert b_task["effort_hours"]["source_line_index"] == 2
    assert b_task["optional"]["value"] is True
    assert b_task["optional"]["source_line_index"] == 3

    # Bangla Unicode with Bangla numerals
    r_bangla = client.post(
        "/parse-notice",
        json={
            "notice_text": (
                "অ্যাসাইনমেন্ট: অপারেটিং সিস্টেম ল্যাব রিপোর্ট\n"
                "আগামীকাল রাত ১১:৫৯ এর মধ্যে জমা দিতে হবে\n"
                "সময় লাগবে ৩ ঘণ্টা\n"
                "বাধ্যতামূলক"
            ),
            "use_ai": False,
            "reference_datetime": ref.isoformat(),
        },
    )
    assert r_bangla.status_code == 200
    bn_task = r_bangla.json()["tasks"][0]
    assert bn_task["title"]["value"] == "অ্যাসাইনমেন্ট: অপারেটিং সিস্টেম ল্যাব রিপোর্ট" or "অপারেটিং সিস্টেম ল্যাব রিপোর্ট" in bn_task["title"]["value"]
    assert bn_task["deadline"]["value"] == "2026-12-16T23:59:00"
    assert bn_task["deadline"]["source_line_index"] == 1
    assert bn_task["effort_hours"]["value"] == 3.0
    assert bn_task["effort_hours"]["source_line_index"] == 2
    assert bn_task["optional"]["value"] is False
    assert bn_task["optional"]["source_line_index"] == 3


def test_parser_ai_hallucination_rejected_and_no_secret_logged(monkeypatch, caplog) -> None:
    secret = "SUPER_SECRET_KEY_DO_NOT_LOG"
    monkeypatch.setenv("GEMINI_API_KEY", secret)
    monkeypatch.setenv("ALLOW_AI_NOTICE_EXTRACTION", "true")
    import app.notice_parser as np_mod

    # 1. AI returns uncited deadline -> rejected with 422
    monkeypatch.setattr(
        np_mod,
        "_call_gemini_parser",
        lambda lines, ref: [
            ParsedNoticeTask(
                title=CitedField(value="Lab 1", source_line_index=0, source_line_text=lines[0]),
                deadline=CitedField(value="2026-12-20T23:59:00", source_line_index=None, source_line_text=None),
                effort_hours=CitedField(),
                earliest_start=CitedField(),
                optional=CitedField(),
                requires_user_confirmation=True,
            )
        ],
    )
    r_halluc = client.post(
        "/parse-notice",
        json={"notice_text": "Task: Lab 1\nDo it soon", "use_ai": True},
    )
    assert r_halluc.status_code == 422
    assert r_halluc.json()["valid"] is False

    # 2. AI raises exception containing secret -> secret never leaked in response or logs
    def _boom(lines, ref):
        raise RuntimeError(f"auth failed for {secret}")

    monkeypatch.setattr(np_mod, "_call_gemini_parser", _boom)
    with caplog.at_level(logging.DEBUG):
        r_err = client.post(
            "/parse-notice",
            json={"notice_text": "Task: Lab 1", "use_ai": True},
        )
    assert r_err.status_code == 422
    assert secret not in r_err.text
    assert secret not in caplog.text


def test_parser_input_size_limits_and_empty_rejected() -> None:
    r_empty = client.post("/parse-notice", json={"notice_text": "   \n  "})
    assert r_empty.status_code == 422

    r_too_many_lines = parse_assignment_notice(
        ParseNoticeRequest(notice_text="\n".join(["line"] * 151), use_ai=False)
    )
    assert r_too_many_lines.valid is False
    assert any("line count" in e.lower() for e in r_too_many_lines.errors)


def test_spa_routes_served_with_security_headers() -> None:
    r_index = client.get("/")
    assert r_index.status_code == 200
    assert "text/html" in r_index.headers.get("content-type", "")
    assert "FeasibleWeek" in r_index.text
    assert r_index.headers.get("x-frame-options") == "DENY"

    r_css = client.get("/static/styles.css")
    assert r_css.status_code == 200
    assert "#FAF7F0" in r_css.text

    r_js = client.get("/static/app.js")
    assert r_js.status_code == 200
    assert "/solve" in r_js.text

