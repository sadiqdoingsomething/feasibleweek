"""Round 14: workbench layout utilization, no bottom overlap."""
import re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
CSS=(ROOT/"app/static/styles.css").read_text(); HTML=(ROOT/"app/static/index.html").read_text()
JS=(ROOT/"app/static/app.js").read_text(); FLAT=CSS.replace(" ","")
def test_context_bar_in_flow_not_fixed_bottom():
    bodies=[b.replace(" ","") for b in re.findall(r"\.verdict-mini\s*\{([^}]*)\}",CSS)]
    last=[b for b in bodies if "width:100%" in b][-1]
    assert "position:sticky" in last and "bottom:auto" in last and "width:100%" in last
    assert "position:fixed" not in last
def test_verdict_and_hero_share_row_no_side_void():
    assert HTML.index('class="verdict-row"') < HTML.index('id="verdict-banner"') < HTML.index("hero-compact") < HTML.index('id="verdict-mini"')
    assert ".verdict-row{display:grid" in FLAT and "1.65fr" in FLAT
def test_columns_fill_width():
    assert ".primary-grid{grid-template-columns:minmax(0,1.85fr)minmax(330px,.95fr)" in FLAT
    assert ".bottom-grid{grid-template-columns:minmax(0,1.3fr)minmax(0,.9fr)" in FLAT
    assert "max-width:1600px" in FLAT
def test_fixed_rows_are_aligned_grid():
    assert ".fixed-row{display:grid" in FLAT
    assert ".fixed-row.inline-edit,.fixed-rowselect{width:100%" in FLAT or ".fixed-row .inline-edit" in CSS
def test_context_nav_anchors_exist():
    for anchor in ("week-section","fixes-section","tasks-section","notice-section"):
        assert f'href="#{anchor}"' in HTML and f'id="{anchor}"' in HTML
    assert "navWeek" in JS and "সপ্তাহ" in JS
def test_neutral_dark_surfaces_colour_for_meaning():
    assert "--bg-paper:#101312" in FLAT and "--status-infeasible-bg:#2B1B1B" in FLAT
def test_sw_cache_bumped():
    assert "feasibleweek-v16" in (ROOT/"app/static/sw.js").read_text()
