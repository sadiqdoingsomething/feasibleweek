"""Round 18: audit fixes — DUE lanes, first-paint reveal, sticky focus,
Bangla parity, SW health exclusion, print/12px floor, CI lock install."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
CSS = (ROOT / "app/static/styles.css").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
SW = (ROOT / "app/static/sw.js").read_text()
FLAT = re.sub(r"\s+", "", CSS)
R18 = FLAT[FLAT.rindex("Round18"):] if "Round18" in FLAT else FLAT


def _sleep_y(tmp_path, expr):
    start = JS.index("  function sleepIntervals")
    end = JS.index("  function renderProofReceipt()")
    script = tmp_path / "sleepy.js"
    script.write_text(JS[start:end] +
                      f"console.log(JSON.stringify({expr}));")
    out = subprocess.run(["node", str(script)], capture_output=True,
                         text=True, timeout=30, check=True)
    return json.loads(out.stdout)


def test_sleep_collapse_mapping(tmp_path):
    # Round 21 supersedes DUE lanes: sleep 23:00+8h compresses to a
    # band; waking minutes expand. Monotonic, endpoints exact.
    iv = _sleep_y(tmp_path, "sleepIntervals(23,8)")
    assert iv == [[0, 420], [1380, 1440]]
    ys = _sleep_y(tmp_path,
                  "[0,420,480,840,1380,1440].map(m=>sleepY(m,sleepIntervals(23,8)))")
    assert ys[0] == 0 and abs(ys[-1] - 100) < 1e-9
    assert ys == sorted(ys)
    # 00:00-07:00 sleep band is ~9.7% of height (was 29.17%).
    assert 9 < ys[1] < 10.5
    # A 30-min waking block is taller than the old 18px/864px=2.08%.
    wake30 = _sleep_y(tmp_path,
                      "sleepY(510,sleepIntervals(23,8))-sleepY(480,sleepIntervals(23,8))")
    assert wake30 > 2.5


def test_deadline_grouping_and_strip_wiring():
    assert "dueGroups" in JS and "deadlineItems.push" in JS
    assert "deadline-chip" in JS and "deadlineStrip" in JS
    assert "group.titles" in JS  # grouped titles printed in strip chip
    # No DUE pill element is created inside the grid any more.
    assert "deadline-marker-tag" not in JS


def test_short_block_labels_readable():
    assert ".grid-block.is-short,.grid-block.is-tiny{display:flex" in R18
    assert ".grid-block.is-tiny{font-size:12px;line-height:18px}" in R18
    assert 'box.setAttribute("role","img")' in JS  # aria-label announced
    assert 'heightPct < 1.8 ? "🌙"' in JS  # collapsed sleep: moon only


def test_first_paint_never_blank():
    # Above-fold marked inview before js-anim; only below-fold pending.
    assert JS.index('el.classList.add("inview")') < JS.index(
        'classList.add("js-anim")')
    assert 'el.classList.add("reveal-pending")' in JS
    assert "html.js-anim.reveal{opacity:1;transform:none}" in R18
    assert "html.js-anim.reveal.reveal-pending{opacity:0" in R18
    assert "}),600);" in JS  # fail-safe, not 1500ms
    assert 'classList.remove("js-anim")' in JS  # IO throw -> visible


def test_sticky_scroll_padding_and_focus():
    assert "html{scroll-padding-top:var(--sticky-offset)}" in R18
    assert ":focus-visible{scroll-margin-top:calc(var(--sticky-offset)+8px)" in R18


def test_bangla_parity_sections_kind_deadline():
    assert 'data-i18n-aria="navSections"' in HTML
    assert 'navSections:"Sections"' in JS and 'navSections:"অংশসমূহ"' in JS
    assert 'o.textContent=t("kind_"+k)' in JS  # was raw English value
    assert "o.textContent=k" not in JS
    assert "| শেষ সময়" not in JS and "| Deadline" not in JS
    assert 'deadline:"শেষ সময়ের রেখা"' in JS


def test_no_greedy_jargon_label():
    assert 'greedyTag:"GREEDY"' not in JS
    assert 'greedyTag:"Simple plan"' in JS
    assert 'simpleGreedy:"Simple plan"' in JS


def test_service_worker_health_and_api_network_only():
    assert "feasibleweek-v20" in SW
    guard = SW.index('url.pathname==="/health"')
    assert '"/solve"' in SW and '"/parse-notice"' in SW
    # Guard returns before any cache put for those paths.
    assert SW.index("return;", guard) < SW.index("caches.open", guard)


def test_print_receipt_and_font_floor_and_legend():
    assert "@media print" in CSS
    assert ".verdict-mini,.scroll-progress" in R18
    assert "break-inside:avoid" in R18
    for sel in (".time-tick", ".deadline-marker-tag", ".ledger-tableth"):
        assert sel in R18
    assert "font-size:12px" in R18
    assert ".legend-item{border-radius:4px" in R18  # not pill/button-like
    assert "cursor:default" in R18


def test_no_duplicate_mini_verdict_and_optional_annotation():
    assert ".verdict-mini:not(.show).verdict-mini-headline" in R18
    assert "optionalTitles" in JS and "optionalClashNote" in JS
    assert JS.count("optionalClashNote:") == 2  # en + bn


def test_ci_installs_pinned_lock():
    ci = (ROOT / ".github/workflows/ci.yml").read_text()
    assert "pip install -r requirements.lock" in ci
    assert "cache-dependency-path: requirements.lock" in ci
    lock = (ROOT / "requirements.lock").read_text()
    assert "pytest==" in lock and "httpx==" in lock  # test deps in lock
