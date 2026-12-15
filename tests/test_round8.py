"""Round 8: sticky verdict overlap regression (screenshot bug).

The full verdict card was position:sticky, so on scroll it floated over
the task table / notice panel. It must scroll away; only a compact pill
may stay visible, and only after the card has scrolled past.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "app/static/styles.css").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
JS = (ROOT / "app/static/app.js").read_text()


def _rules(selector):
    return re.findall(re.escape(selector) + r"\s*\{([^}]*)\}", CSS)


def test_full_verdict_card_is_never_sticky_or_fixed():
    for body in _rules(".verdict-banner"):
        assert "position:sticky" not in body.replace(" ", "")
        assert "position:fixed" not in body.replace(" ", "")
    assert ".verdict-banner{position:static" in CSS.replace(" ", "")


def test_compact_pill_hidden_until_shown_and_below_header():
    (mini,) = [b for b in _rules(".verdict-mini") if "position:fixed" in b.replace(" ", "")]
    flat = mini.replace(" ", "")
    assert "visibility:hidden" in flat
    assert "opacity:0" in flat
    assert "pointer-events:none" in flat
    assert "min-height:44px" in flat  # compact bar, not the tall card
    z = int(re.search(r"z-index:(\d+)", flat).group(1))
    assert z < 50  # under the sticky header (z-index:50)
    show = " ".join(_rules(".verdict-mini.show")).replace(" ", "")
    assert "visibility:visible" in show
    assert "opacity:1" in show


def test_pill_markup_and_js_sync():
    for element_id in ("verdict-mini", "verdict-mini-status",
                       "verdict-mini-headline", "btn-verdict-mini-top"):
        assert f'id="{element_id}"' in HTML
    # Pill mirrors backend verdict in both success and error renders.
    assert "syncVerdictMini(sol.status" in JS
    assert 'syncVerdictMini("ERROR"' in JS
    # Shown only once the full card is above the header; header height is
    # measured (it wraps taller than the old fixed 76px assumption).
    assert "getBoundingClientRect().bottom" in JS
    assert "header.offsetHeight" in JS
    assert "updateVerdictMiniVisibility" in JS


def test_mobile_pill_is_full_width_strip():
    # Round 12: pill is a bottom dock, never a top overlay on content.
    mobile = CSS.split("@media(max-width:800px){.verdict-mini{", 1)[1]
    assert "bottom:10px" in mobile.split("}", 1)[0]
    assert "left:10px" in mobile.split("}", 1)[0]
