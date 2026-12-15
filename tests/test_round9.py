"""Round 9: DeepSeek + UI/UX audit fixes.

ICS wall time, parser effort/title, certificate disclosure, anchoring
gap, Bangla tour/aria, stale-solve abort, unified bounds, PWA icons,
touch targets, glass contrast, deterministic prebaked first load,
progressive disclosure.
"""
import json
import re
import struct
from datetime import datetime
from pathlib import Path

from app.demo_data import get_demo_bundle
from app.models import BOUNDS, ParseNoticeRequest
from app.notice_parser import parse_assignment_notice

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
CSS = (ROOT / "app/static/styles.css").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
REF = datetime(2026, 12, 15, 9, 0)


def _parse(text):
    return parse_assignment_notice(
        ParseNoticeRequest(notice_text=text, reference_datetime=REF))


# --- parser effort/title ---
def test_negative_effort_is_not_positive():
    r = _parse("Task: X\nDeadline: Friday 5pm\nEffort: -3 hours")
    assert r.tasks[0].effort_hours.value is None


def test_effort_range_uses_high_end_and_word_effort():
    assert _parse("Task: X\nDeadline: Friday 5pm\nEffort: 2-3 hours").tasks[0].effort_hours.value == 3.0
    assert _parse("Task: X\nDeadline: Friday 5pm\nEffort: half an hour").tasks[0].effort_hours.value == 0.5
    assert _parse("Task: X\nDeadline: Friday 5pm\nEffort: an hour").tasks[0].effort_hours.value == 1.0
    assert _parse("Task: X\nDeadline: Friday 5pm\nEffort: 1 hour 30").tasks[0].effort_hours.value == 1.5


def test_deadline_line_is_not_the_title_and_title_bounded():
    r = _parse("Deadline: Friday 5pm\nEffort: 3 hours")
    assert r.tasks[0].title.value is None
    assert "title" in r.tasks[0].missing_fields
    r = _parse("Task: " + "A" * 200 + "\nDeadline: Friday 5pm\nEffort: 3 hours")
    assert len(r.tasks[0].title.value) == 160


# --- bounds unify ---
def test_bounds_single_source_of_truth():
    assert BOUNDS["max_focus_hours_per_day"] == (0.5, 16.0)
    assert BOUNDS["effort_hours"] == (0.0, 168.0)
    assert 'id="inp-daily-cap" min="0.5" max="16"' in HTML
    assert 'id="new-effort" required min="0.5" max="168"' in HTML
    assert "focus:[0.5,16]" in JS and "effort:[0,168]" in JS
    solver = (ROOT / "app/solver.py").read_text()
    assert "0.5 <= req.max_focus_hours_per_day <= 16.0" in solver
    assert "<= 24.0" not in solver.split("max_focus_hours_per_day")[1][:200]


# --- certificate disclosure ---
def test_certificate_discloses_basis_and_assumptions():
    sol = get_demo_bundle()["scenarios"]["sust_crunch_week"]["initial_solution"]
    cert = sol["certificate"]
    assert cert["shortfall_hours"] == 5.0
    assert "30-minute slots" in cert["capacity_basis"]
    assert any("never cut" in a for a in cert["model_assumptions"])
    assert any("deletion-minimal" in a or "NOT proven" in a
               for a in cert["model_assumptions"])
    assert "certBasis" in JS and "capacity_basis" in JS
    assert "model_assumptions" in JS  # rendered + exported


# --- anchoring gap / stale solve / ICS wall time (JS wiring) ---
def test_anchoring_gap_measured_before_shift():
    body = JS[JS.index("function anchorParsedTaskDates"):JS.index("function withScenarioFrame")]
    assert body.index("gapMs") < body.index("deltaDays++")
    assert "noticeAnchorDetail" in JS


def test_stale_solve_aborted_and_ignored():
    assert "AbortController" in JS and "solveSeq" in JS
    assert "signal: solveAbort?solveAbort.signal:undefined" in JS
    assert "if(seq!==solveSeq)return" in JS
    assert "cancelPendingSolve" in JS  # scenario load cancels in-flight


def test_ics_export_floating_wall_time_and_import_tzid():
    assert "function icsWall" in JS
    assert "`DTSTART:${icsWall(b.start)}`" in JS
    assert "DTSTART:${icsDate" not in JS  # no UTC-shifted export
    assert "icsFold" in JS  # RFC 5545 line folding
    assert "TZID=" in JS and "zonedWallToDate" in JS
    assert "allDay" in JS and "icsUnescape" in JS


# --- Bangla tour / aria ---
def test_bangla_tour_and_aria_labels():
    assert "সিদ্ধান্ত সবার আগে" in JS and "bnText" in JS
    assert 't("tourLeft")' in JS and 't("finish")' in JS
    assert "data-i18n-aria" in HTML and "data-i18n-aria" in JS
    for key in ("skipVerdict", "scenarioControls", "weekGrid", "certRepairs"):
        assert key in HTML and key in JS
    assert 'role="dialog"' in HTML


# --- deterministic first load / prebaked demo / disclosure ---
def test_deterministic_first_load_saved_is_opt_in():
    init = JS[JS.index("async function init()"):JS.index("// Event wiring")]
    assert init.index('loadScenario("sust_crunch_week")') < init.index("restoreRequest()")
    assert "await runSolve(saved.current)" not in init
    assert "btn-restore-saved" in HTML and "btnRestoreSaved" in JS
    assert "demo-fallback.json" in JS and "shiftDemoBundleDates" in JS


def test_prebaked_fallback_bundle_is_presolved():
    bundle = json.loads((ROOT / "app/static/demo-fallback.json").read_text())
    sol = bundle["scenarios"]["sust_crunch_week"]["initial_solution"]
    assert sol["status"] == "INFEASIBLE"
    assert sol["certificate"]["shortfall_hours"] == 5.0
    assert bundle["sample_notices"]


def test_progressive_disclosure():
    assert "initDisclosure" in JS and "disclosure-btn" in JS
    assert "aria-expanded" in JS and "aria-controls" in JS
    assert ".panel-collapsed>*:not(.panel-header)" in CSS.replace(" ", "")
    assert "setPanelOpen(target,true)" in JS  # tour opens its panel


# --- PWA icons ---
def _png_size(path):
    data = path.read_bytes()[:24]
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    return struct.unpack(">II", data[16:24])


def test_pwa_icons_png_and_maskable_separate():
    manifest = json.loads((ROOT / "app/static/manifest.webmanifest").read_text())
    by_purpose = {(i["sizes"], i["purpose"]) for i in manifest["icons"]}
    assert ("192x192", "any") in by_purpose
    assert ("512x512", "any") in by_purpose
    assert ("512x512", "maskable") in by_purpose
    assert _png_size(ROOT / "app/static/icon-192.png") == (192, 192)
    assert _png_size(ROOT / "app/static/icon-512.png") == (512, 512)
    assert _png_size(ROOT / "app/static/icon-maskable-512.png") == (512, 512)
    assert "apple-touch-icon" in HTML
    sw = (ROOT / "app/static/sw.js").read_text()
    assert "icon-512.png" in sw and "demo-fallback.json" in sw


# --- touch targets + glass contrast ---
def test_touch_targets_at_least_44px():
    flat = CSS.replace(" ", "")
    for rule in (".btn-sm{min-height:44px", ".inline-edit{min-height:44px",
                 ".retry-btn{min-height:44px", ".verdict-mini-btn{width:44px;height:44px",
                 ".telemetry-detailssummary{min-height:44px"):
        assert rule in flat, rule


def _contrast(fg, bg):
    def lum(rgb):
        def f(c):
            c = c / 255
            return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
        r, g, b = (f(c) for c in rgb)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
    l1, l2 = lum(fg), lum(bg)
    return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)


def test_glass_contrast_over_worst_gradient():
    # Glass is rgba(255,255,255,.90) at its most transparent; composite
    # over the strongest background tint (#bbf7d0) and check muted ink.
    assert "rgba(255,255,255,.90)" in CSS
    bg = tuple(round(0.90 * 255 + 0.10 * c) for c in (0xBB, 0xF7, 0xD0))
    assert _contrast((0x44, 0x40, 0x3C), bg) >= 4.5   # --ink-muted
    assert _contrast((0x1C, 0x19, 0x17), bg) >= 7.0   # --ink-primary
    assert "prefers-contrast:more" in CSS.replace(" ", "")


def test_evidence_file_present():
    ev = (ROOT / "TEST_EVIDENCE.md").read_text()
    assert "pytest -q" in ev and "node --check" in ev
    assert "Round 9" in ev
