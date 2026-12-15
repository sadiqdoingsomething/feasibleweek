"""Round13: ChatGPT/Gemini P1 parser, loading, Gemini, XFF, Bangla, ICS, contrast."""
from datetime import datetime, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app, _client_key
import app.main as main_mod
from app.models import CitedField, ParseNoticeRequest, ParsedNoticeTask, SolveRequest
from app.notice_parser import (
    MAX_AI_TASKS, gemini_max_output_tokens, parse_assignment_notice,
    validate_parsed_tasks,
)

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
CSS = (ROOT / "app/static/styles.css").read_text()
REF = datetime(2026, 12, 21, 8, 0, tzinfo=timezone.utc)  # Monday


def parse(text):
    return parse_assignment_notice(ParseNoticeRequest(notice_text=text, reference_datetime=REF))


def test_event_date_is_not_deadline():
    r = parse("Task: CSE lab report\nEvent date: Friday 5pm\nEffort: 3 hours")
    assert r.tasks[0].deadline.value is None
    r = parse("CSE lab on Thursday 10:00 AM\nEffort: 2 hours")
    assert r.tasks[0].deadline.value is None
    # Real deadline still parses, event clause does not steal it.
    r = parse("Task: Report\nEvent date: Thursday 10am, deadline Friday 5pm\nEffort: 3 hours")
    assert r.tasks[0].deadline.value.startswith("2026-12-25T17:00")


def test_validator_rejects_event_date_as_deadline():
    lines = ["Event date: Friday 5pm"]
    task = ParsedNoticeTask(
        title=CitedField(), effort_hours=CitedField(), earliest_start=CitedField(),
        optional=CitedField(),
        deadline=CitedField(value="2026-12-25T17:00:00+00:00",
                            source_line_index=0, source_line_text=lines[0]))
    ok, errors = validate_parsed_tasks(lines, [task], REF)
    assert not ok and any("deadline" in e for e in errors)


@pytest.mark.parametrize("line,expected", [
    ("This is not optional", False), ("Not a bonus task", False),
    ("No extra credit for this", False), ("not bonus", False),
    ("Mandatory", False), ("Optional bonus", True), ("Not required", True),
])
def test_negated_optionality(line, expected):
    r = parse(f"Task: X\nDeadline: Friday 5pm\nEffort: 2 hours\n{line}")
    assert r.tasks[0].optional.value is expected


def test_extra_fields_forbidden():
    with pytest.raises(ValidationError):
        SolveRequest(start_datetime=REF, typo_field=1)
    with pytest.raises(ValidationError):
        ParseNoticeRequest(notice_text="x", bogus=True)
    client = TestClient(app)
    assert client.post("/parse-notice", json={"notice_text": "Task: X", "bogus": 1}).status_code == 422
    assert client.post("/solve", json={"start_datetime": REF.isoformat(), "tasks": [
        {"id": "a", "title": "A", "effort_hours": 1,
         "deadline": "2026-12-25T17:00:00+00:00", "surprise": 1}]}).status_code == 422


def test_xff_rightmost_trusted_hop(monkeypatch):
    class C: host = "10.0.0.1"
    class R:
        client = C()
        headers = {"x-forwarded-for": "1.1.1.1, 2.2.2.2, 9.9.9.9"}
    monkeypatch.setenv("TRUST_PROXY", "true")
    assert _client_key(R()) == "2.2.2.2"  # spoofed left ignored; 9.9.9.9 is proxy hop
    R.headers = {"x-forwarded-for": "1.1.1.1, garbage"}
    assert _client_key(R()) == "1.1.1.1"
    monkeypatch.setenv("TRUST_PROXY_HOPS", "0")
    R.headers = {"x-forwarded-for": "1.1.1.1, 9.9.9.9"}
    assert _client_key(R()) == "9.9.9.9"  # rightmost when no proxy hop
    monkeypatch.delenv("TRUST_PROXY")
    assert _client_key(R()) == "10.0.0.1"


def test_gemini_output_cap_and_task_cap(monkeypatch):
    monkeypatch.setenv("GEMINI_MAX_OUTPUT_TOKENS", "99999")
    assert gemini_max_output_tokens() == 4096
    monkeypatch.setenv("GEMINI_MAX_OUTPUT_TOKENS", "x")
    assert gemini_max_output_tokens() == 2048
    src = (ROOT / "app/notice_parser.py").read_text()
    assert "max_output_tokens=gemini_max_output_tokens()" in src
    assert MAX_AI_TASKS == 20 and "MAX_AI_RESPONSE_CHARS" in src


def test_loading_timeouts_and_nonblocking_health():
    assert "fetchWithTimeout" in JS and "TimeoutError" in JS
    assert 'fetchWithTimeout("/demo",{},8000)' in JS
    assert 'fetchWithTimeout("/health",{},5000)' in JS
    assert '},15000)' in JS  # solve + parse
    assert "demo must not wait" in JS


def test_gemini_disclosure_bilingual():
    assert 'id="ai-disclosure"' in HTML and "sent to Google Gemini" in HTML
    assert "Google Gemini-তে পাঠানো হবে" in JS
    assert "deterministically on this server only" in JS


def test_bangla_remaining_strings():
    for token in ["কৃত্রিম ডেমো তথ্য", "ধরে না", "AI: বন্ধ", "kind_class",
                  "noticePlaceholder", "titlePlaceholder", "status_INFEASIBLE"]:
        assert token in JS or token in HTML
    assert 'data-i18n="syntheticDemo"' in HTML
    assert 'data-i18n-placeholder="noticePlaceholder"' in HTML
    assert "SYNTHETIC DEMO DATA" not in JS


def test_ics_import_keyboard_button():
    assert '<button type="button" id="btn-import-ics"' in HTML
    assert 'for="ics-file"' not in HTML
    assert "btnImportIcs" in JS and "els.icsFile.click()" in JS


def _lum(hexv):
    rgb = [int(hexv[i:i+2], 16) / 255 for i in (1, 3, 5)]
    rgb = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]


def _contrast(a, b):
    la, lb = _lum(a), _lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


def test_contrast_input_border_disabled_forced_colors():
    assert _contrast("#6B6257", "#FFFFFF") >= 3.0
    assert _contrast("#9FC4AC", "#0E1D15") >= 3.0
    assert _contrast("#3F3A33", "#E7E2D6") >= 4.5
    assert _contrast("#E4F0E7", "#23402F") >= 4.5
    assert "forced-colors:active" in CSS and "--input-border" in CSS
    assert ".btn:disabled {\n  opacity: 1;" in CSS
