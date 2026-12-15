"""Round 10: startup UI/UX + theme, ChatGPT P1s, context-switch cost.

Light/dark/system theme (saved, Bangla, floating glass both), mixed
non-splittable certificate capacity, overlapping fixed blocks, undo
snapshot, ICS RRULE expansion, context-switch-penalized optimization.
"""
import json
import subprocess
from datetime import datetime
from pathlib import Path

from app.models import FixedBlockInput, SolveRequest, TaskInput
from app.solver import CONTEXT_SWITCH_PENALTY, solve_workload, solve_warnings

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
CSS = (ROOT / "app/static/styles.css").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
THEME_JS = (ROOT / "app/static/theme.js").read_text()
MON = datetime(2026, 12, 21, 8, 0)  # Monday


def _req(tasks, fixed=None, **kw):
    base = dict(
        tasks=tasks, fixed_blocks=fixed or [], start_datetime=MON,
        horizon_days=1, sleep_hours_per_night=8.0, sleep_start_hour=23,
        max_focus_hours_per_day=16.0, max_contiguous_focus_hours=3.0,
        include_uncertainty=False, include_greedy_comparison=False,
        include_repairs=False,
    )
    base.update(kw)
    return SolveRequest(**base)


# --- certificate: mixed non-splittable must not drop the break rule ---
def test_certificate_mixed_exempt_capacity_not_overstated():
    long_lab = TaskInput(
        id="lab", title="Long Lab", effort_hours=4.0, splittable=False,
        deadline=datetime(2026, 12, 22, 8, 0))
    study = TaskInput(
        id="study", title="Study", effort_hours=12.0, splittable=True,
        deadline=datetime(2026, 12, 22, 8, 0))
    sol = solve_workload(_req([long_lab, study]))
    assert sol.status.value == "INFEASIBLE"
    cert = sol.certificate
    # Open time is 16h, but break rule (one exempt 4h run only) caps
    # usable focus at 14h. Dropping the rule for the whole window
    # would claim 16h available / 0h shortfall.
    assert cert.required_hours == 16.0
    assert cert.available_hours == 14.0
    assert cert.shortfall_hours == 2.0
    assert "exempt only as that one commitment" in cert.capacity_basis
    assert "not overstated" in cert.capacity_basis


# --- overlapping fixed blocks warn + both shown ---
def test_overlapping_fixed_blocks_warn_and_label():
    fixed = [
        FixedBlockInput(id="a", title="CSE Class",
                        start=datetime(2026, 12, 21, 10, 0),
                        end=datetime(2026, 12, 21, 12, 0), kind="class"),
        FixedBlockInput(id="b", title="Lab Section",
                        start=datetime(2026, 12, 21, 11, 0),
                        end=datetime(2026, 12, 21, 13, 0), kind="lab"),
    ]
    req = _req([], fixed=fixed)
    warnings = solve_warnings(req)
    assert any('"CSE Class" and "Lab Section" overlap by 1.0h' in w
               for w in warnings)
    sol = solve_workload(req)
    labels = [b.label for b in sol.scheduled_blocks]
    assert any("CSE Class + Lab Section" in label for label in labels)
    assert sol.warnings == warnings


# --- context-switch cost consolidates focus blocks ---
def test_context_switch_penalty_consolidates_blocks():
    tasks = [
        TaskInput(id="a", title="Task A", effort_hours=2.0,
                  deadline=datetime(2026, 12, 21, 13, 0)),
        TaskInput(id="b", title="Task B", effort_hours=2.0,
                  deadline=datetime(2026, 12, 21, 13, 0)),
    ]
    sol = solve_workload(_req(tasks, max_focus_hours_per_day=8.0))
    assert sol.status.value == "FEASIBLE"
    assert sol.stats.context_switch_penalty == CONTEXT_SWITCH_PENALTY == 48
    assert sol.stats.focus_blocks == 2
    assert sol.stats.context_switches <= 1
    assert "context switch" in sol.verdict_detail
    solver = (ROOT / "app/solver.py").read_text()
    assert "CONTEXT_SWITCH_PENALTY * sum(block_start_vars)" in solver


# --- theme: system/light/dark, saved, Bangla, glass both ---
def test_theme_toggle_saved_system_bangla():
    for pref in ("system", "light", "dark"):
        assert f'data-theme-pref="{pref}"' in HTML
    assert 'src="/static/theme.js"' in HTML
    assert HTML.index("theme.js") < HTML.index("styles.css")  # no flash
    assert "feasibleweek-theme" in THEME_JS and "feasibleweek-theme" in JS
    assert "prefers-color-scheme: dark" in THEME_JS
    assert 'addEventListener("change"' in JS  # system follows OS live
    assert "localStorage.setItem(THEME_KEY,pref)" in JS
    for bn in ("সিস্টেম", "হালকা", "গাঢ়", "থিম"):
        assert bn in JS
    assert 'data-i18n="themeDark"' in HTML


def test_dark_glass_tokens_and_contrast_surfaces():
    assert 'html[data-theme="dark"]' in CSS
    assert "--glass-bg:linear-gradient(145deg,rgba(24,42,33,.94)" in CSS
    assert ".glass,.hero{background:var(--glass-bg)" in CSS
    assert "backdrop-filter:blur(18px)" in CSS
    assert "color-scheme:dark" in CSS.replace(" ", "")
    # Dark ink on dark surface must clear WCAG AA for body text.
    def lum(rgb):
        def f(c):
            c = c / 255
            return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
        r, g, b = (f(c) for c in rgb)
        return 0.2126 * r + 0.7152 * g + 0.0722 * b

    def contrast(fg, bg):
        l1, l2 = lum(fg), lum(bg)
        return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)

    assert contrast((0xF2, 0xF7, 0xF3), (0x12, 0x21, 0x1A)) >= 7.0
    assert contrast((0xB9, 0xCC, 0xC0), (0x12, 0x21, 0x1A)) >= 4.5
    assert ".theme-btn{min-height:44px" in CSS.replace(" ", "")
    sw = (ROOT / "app/static/sw.js").read_text()
    assert "theme.js" in sw and "feasibleweek-v20" in sw


# --- undo snapshot preserves pre-repair edits ---
def test_undo_snapshot_before_apply():
    apply_at = JS.index("state.undoRequest=JSON.parse(JSON.stringify(state.currentRequest));")
    patched_at = JS.index("runSolve(rep.patched_request);")
    assert apply_at < patched_at
    assert "const target=state.undoRequest||state.originalRequest;" in JS


# --- ICS RRULE expansion (executed in Node, not substring-only) ---
def _run_ics(tmp_path, ics_text):
    start = JS.index("  function zonedWallToDate")
    end = JS.index("  if(els.icsFile)els.icsFile.addEventListener")
    harness = JS[start:end] + """
const fs=require("fs");
const events=parseIcs(fs.readFileSync(process.argv[2],"utf8"));
console.log(JSON.stringify({
  starts:events.map(e=>e.start.toISOString()),
  titles:events.map(e=>e.title),
  unsupported:events.unsupported||0,
}));
"""
    script = tmp_path / "ics_harness.js"
    data = tmp_path / "in.ics"
    script.write_text(harness)
    data.write_text(ics_text)
    out = subprocess.run(
        ["node", str(script), str(data)],
        capture_output=True, text=True, timeout=30, check=True)
    return json.loads(out.stdout)


def test_ics_rrule_weekly_byday_count_exdate(tmp_path):
    ics = "\r\n".join([
        "BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:class1",
        "SUMMARY:CSE Class",
        "DTSTART:20261221T100000", "DTEND:20261221T110000",
        "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4",
        "EXDATE:20261223T100000",
        "END:VEVENT", "END:VCALENDAR",
    ])
    result = _run_ics(tmp_path, ics)
    # Mon 21, Wed 23 (excluded), Mon 28, Wed 30 -> 3 occurrences.
    assert len(result["starts"]) == 3
    assert result["unsupported"] == 0


def test_ics_rrule_daily_until_monthly_and_override(tmp_path):
    ics = "\r\n".join([
        "BEGIN:VCALENDAR",
        "BEGIN:VEVENT", "UID:d1", "SUMMARY:Daily standup",
        "DTSTART:20261221T090000", "DTEND:20261221T093000",
        "RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20261225T090000",
        "END:VEVENT",
        "BEGIN:VEVENT", "UID:m1", "SUMMARY:Monthly review",
        "DTSTART:20261221T140000", "DTEND:20261221T150000",
        "RRULE:FREQ=MONTHLY;COUNT=3",
        "END:VEVENT",
        "BEGIN:VEVENT", "UID:d1", "SUMMARY:Moved standup",
        "RECURRENCE-ID:20261223T090000",
        "DTSTART:20261223T160000", "DTEND:20261223T163000",
        "END:VEVENT",
        "BEGIN:VEVENT", "UID:h1", "SUMMARY:Hourly thing",
        "DTSTART:20261221T080000", "DTEND:20261221T083000",
        "RRULE:FREQ=HOURLY;COUNT=5",
        "END:VEVENT",
        "END:VCALENDAR",
    ])
    result = _run_ics(tmp_path, ics)
    titles = result["titles"]
    assert titles.count("Daily standup") == 2       # 21, 25 (23 overridden)
    assert titles.count("Moved standup") == 1
    assert titles.count("Monthly review") == 3
    assert titles.count("Hourly thing") == 1        # unsupported: first only
    assert result["unsupported"] == 1
    assert "icsUnsupported" in JS and "icsDuplicates" in JS
