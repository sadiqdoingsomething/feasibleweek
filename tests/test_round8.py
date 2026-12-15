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


def test_compact_bar_is_in_flow_sticky_never_fixed():
    # Round 14: no floating overlay at all (bottom dock covered repairs).
    bodies=[b.replace(" ","") for b in _rules(".verdict-mini")]
    assert any("position:sticky" in b for b in bodies)
    # Last (round14) rule wins the cascade: sticky, in flow, always visible.
    last=[b for b in bodies if "width:100%" in b][-1]
    assert "position:sticky" in last and "bottom:auto" in last
    assert "opacity:1" in last and "visibility:visible" in last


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


def test_mobile_context_bar_wraps_in_flow():
    mobile = CSS.split("@media(max-width:800px){",1)[-1]
    assert ".verdict-mini{top:8px" in mobile.replace(" ","")
    assert ".context-nav{order:3" in mobile.replace(" ","")
