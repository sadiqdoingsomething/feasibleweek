"""Round 19: Dribbble-aligned calendar/bars/todo animation, human UI.

Day-load bars in calendar headers, staggered block/todo entrances,
effort meters — original build, transform/opacity only, reduced
motion + print + forced-colors paths, no copied design assets.
"""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
CSS = (ROOT / "app/static/styles.css").read_text()
SW = (ROOT / "app/static/sw.js").read_text()
FLAT = re.sub(r"\s+", "", CSS)
R19 = FLAT[FLAT.rindex("Round19"):FLAT.rindex("Round20")]


def _ratios(tmp_path, calls):
    start = JS.index("  function dayLoadRatio")
    end = JS.index("  // Round 21 pure helpers")
    script = tmp_path / "ratios.js"
    script.write_text(JS[start:end] +
                      f"console.log(JSON.stringify({calls}));")
    out = subprocess.run(["node", str(script)], capture_output=True,
                         text=True, timeout=30, check=True)
    return json.loads(out.stdout)


def test_day_load_ratio_clamps_and_never_nan(tmp_path):
    got = _ratios(tmp_path, "[dayLoadRatio(330,5.5),dayLoadRatio(660,5.5),"
                            "dayLoadRatio(0,5.5),dayLoadRatio(60,0),"
                            "dayLoadRatio(NaN,5.5),dayLoadRatio(-30,5.5)]")
    assert got == [1, 1, 0, 0, 0, 0]


def test_effort_ratio_relative_and_safe(tmp_path):
    got = _ratios(tmp_path, "[effortRatio(5,10),effortRatio(10,10),"
                            "effortRatio(20,10),effortRatio(0,10),"
                            "effortRatio(5,0)]")
    assert got == [0.5, 1, 1, 0, 0]


def test_day_load_bar_wiring_backend_numbers_only():
    assert "dayLoadRatio(focusMin, capHours)" in JS
    assert 's.blk.kind === "task"' in JS  # sleep/fixed never count
    assert "req.max_focus_hours_per_day" in JS
    assert '"day-load"' in JS and '"day-load-fill"' in JS
    assert "focusLoad" in JS  # EN + Bangla label, aria + tooltip


def test_calendar_block_stagger_capped():
    assert '"--day-i"' in JS and '"--block-i"' in JS
    assert "Math.min(segIdx, 12)" in JS
    assert "@keyframesblock-in" in R19
    assert ".grid-block{animation:block-in" in R19
    assert "var(--day-i,0)*35ms" in R19


def test_todo_effort_meter_and_optional_state():
    assert '"task-row"' in JS and "is-optional" in JS
    assert "effortRatio(task.effort_hours,maxEffort)" in JS
    assert '"effort-meter"' in JS and 'aria-hidden","true"' in JS
    assert ".effort-meter-fill" in R19
    assert ".task-row.is-optional" in R19


def test_motion_transform_opacity_only_no_loops():
    assert "infinite" not in R19
    for banned in ("filter:blur", "backdrop-filter", "linear-gradient(135deg"):
        assert banned not in R19
    assert "animation:bar-grow" in R19
    assert "transform:scaleX(var(--load,0))" in R19


def test_deadline_pill_animation_keeps_lane_offset():
    assert "@keyframesdue-in" in R19
    assert "var(--due-lane,0)*-21px" in R19
    assert "due-in-below" in R19


def test_reduced_motion_print_forced_colors_paths():
    assert "@media(prefers-reduced-motion:reduce)" in R19
    assert ".grid-block,.mobile-day-card" in R19
    assert "@media print" in CSS[CSS.rindex("Round 19"):]
    assert "@media(forced-colors:active)" in R19


def test_human_finish_one_accent_solid_surfaces():
    assert "--radius-human:14px" in R19
    assert "background:var(--accent-primary)" in R19
    assert "is-full" in JS and ".day-load.is-full" in R19


def test_sw_cache_bumped_v16():
    assert "feasibleweek-v20" in SW
