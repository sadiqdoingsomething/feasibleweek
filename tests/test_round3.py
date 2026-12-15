"""Round-3 audit fixes: parser single-line, ref_dt, verdict-first UI, export/edit hooks."""
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.models import ParseNoticeRequest
from app.notice_parser import parse_assignment_notice

ROOT = Path(__file__).resolve().parent.parent
REF = datetime(2026, 12, 14, 8, tzinfo=timezone(timedelta(hours=6)))  # Monday


def test_single_line_start_and_deadline_comma():
    r = parse_assignment_notice(ParseNoticeRequest(
        notice_text="Task: OS Lab, starts Wednesday 9am, deadline Friday 5pm, effort 3 hours",
        reference_datetime=REF))
    assert r.valid, r.errors
    t = r.tasks[0]
    assert t.earliest_start.value.startswith("2026-12-16T09:00")
    assert t.deadline.value.startswith("2026-12-18T17:00")
    assert t.effort_hours.value == 3.0


def test_single_line_start_and_deadline_no_comma():
    r = parse_assignment_notice(ParseNoticeRequest(
        notice_text="OS Lab starts Wednesday 9am deadline Friday 5pm effort 3 hours",
        reference_datetime=REF))
    assert r.valid, r.errors
    assert r.tasks[0].earliest_start.value.startswith("2026-12-16T09:00")
    assert r.tasks[0].deadline.value.startswith("2026-12-18T17:00")


def test_reference_datetime_out_of_range_rejected():
    r = parse_assignment_notice(ParseNoticeRequest(
        notice_text="Task: X deadline tomorrow effort 2 hours",
        reference_datetime=datetime(1999, 1, 1)))
    assert not r.valid
    assert any("reference_datetime" in e for e in r.errors)


def test_verdict_before_hero_and_telemetry_collapsed():
    html = (ROOT / "app/static/index.html").read_text()
    assert html.index('id="verdict-banner"') < html.index("hero-compact")
    assert "telemetry-details" in html
    for hook in ("btn-export-md", "btn-export-ics", "add-fixed-form", "fixed-list"):
        assert hook in html


def test_frontend_round3_hooks():
    js = (ROOT / "app/static/app.js").read_text()
    for needle in ("localizedHeadline", "grid-block-partial", "renderFixedBlocks",
                   "exportMarkdown", "exportIcs", "notInNotice",
                   "original:state.originalRequest", "whyFits"):
        assert needle in js, needle
    css = (ROOT / "app/static/styles.css").read_text()
    assert ".hero-compact" in css and ".grid-block-partial" in css
    assert "Newsreader" not in css and "JetBrains" not in css


def test_design_reconciles_glass():
    design = (ROOT / "DESIGN.md").read_text()
    assert "zero glassmorphism" not in design
    assert "Glossy glass" in design
