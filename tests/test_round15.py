"""Round 15: context-bar overlap + grid clipping debug."""
import re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CSS=(ROOT/"app/static/styles.css").read_text(); JS=(ROOT/"app/static/app.js").read_text()
FLAT=CSS.replace(" ","")
def test_bar_docks_flush_under_measured_header():
    assert ".verdict-mini{top:var(--header-h);z-index:49" in FLAT
    assert FLAT.rindex(".verdict-mini{top:var(--header-h)") > FLAT.rindex("top:calc(var(--header-h)+8px)")
def test_scroll_margin_includes_both_sticky_bars():
    assert "--sticky-offset:calc(var(--header-h)+var(--context-h)+16px)" in FLAT
    assert "scroll-margin-top:var(--sticky-offset)" in FLAT
def test_chrome_heights_measured_live():
    assert "ResizeObserver" in JS and '"--context-h"' in JS and "els.verdictMini.offsetHeight" in JS
def test_hour_height_fits_30min_block_label():
    m=re.search(r"Round 15.*?:root\{--hour-px:(\d+)px",CSS,re.S)
    assert m and int(m.group(1))//2>=18  # 30-min block >= one 18px line
def test_tiny_and_short_block_modes():
    assert 'durMin < 45 ? " is-tiny"' in JS and 'durMin < 90 ? " is-short"' in JS
    assert ".grid-block.is-tiny{" in FLAT and "line-height:18px" in FLAT
def test_grid_headers_pinned_inside_scrolling_grid():
    assert ".day-col-header,.time-axis-header{position:sticky;top:0" in FLAT
    assert ".week-grid-desktop{overflow:auto" in FLAT
def test_deadline_tag_not_clipped_at_grid_top():
    # Round 21: no DUE tag inside the grid at all, so nothing clips.
    assert "deadline-marker-tag" not in JS
    assert "deadlineItems.push" in JS
def test_sw_cache_bumped():
    assert "feasibleweek-v20" in (ROOT/"app/static/sw.js").read_text()
