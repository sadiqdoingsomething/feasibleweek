"""Round 16: Dribbble-formula motion + anti-slop budget.

Capacity fill is the signature: backend certificate numbers only,
hatched overflow, repair hover/focus previews the shortfall draining.
No bounce on data, glass only on chrome+verdict, reduced-motion safe.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "app/static/styles.css").read_text()
JS = (ROOT / "app/static/app.js").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
FLAT = CSS.replace(" ", "")
R16 = CSS[CSS.rindex("Round 16"):CSS.rindex("Round 20")]


def test_capacity_fill_markup_in_verdict():
    assert 'id="capacity-fill"' in HTML and 'id="capacity-track"' in HTML
    assert HTML.index('id="verdict-detail"') < HTML.index('id="capacity-fill"')
    assert 'role="img"' in HTML[HTML.index('id="capacity-track"') - 80:HTML.index('id="capacity-track"') + 80]


def test_capacity_uses_backend_certificate_only():
    assert "const c = sol && sol.certificate" in JS
    assert "c.required_hours" in JS and "c.available_hours" in JS and "c.shortfall_hours" in JS
    # Structural clash (0.0h shortfall) must not show a fits-looking bar.
    assert "!(c.shortfall_hours > 0)" in JS
    assert "renderCapacityFill(sol)" in JS and "clearCapacityFill()" in JS


def test_capacity_formula_track_is_max_of_required_available():
    assert "Math.max(c.required_hours, c.available_hours, 0.5)" in JS
    assert "100 * c.available_hours / total" in JS
    assert "100 * c.shortfall_hours / total" in JS


def test_repair_preview_ghost_drains_overflow():
    assert "previewCapacity(remaining)" in JS and "clearCapacityPreview" in JS
    assert 'addEventListener("mouseenter"' in JS and 'addEventListener("focusin"' in JS
    assert "remaining / capacityState.shortfall" in JS
    assert "capacityPreviewFix" in JS and "capacityPreviewRemaining" in JS
    # Bangla preview copy exists too.
    assert "ঝলক:" in JS


def test_motion_tokens_one_easing_family():
    assert "--ease-out:cubic-bezier(.22,1,.36,1)" in FLAT
    for d in ("--dur-1:150ms", "--dur-2:240ms", "--dur-3:420ms", "--dur-4:600ms"):
        assert d in FLAT
    assert "cubic-bezier(.34,1.56" not in R16  # no bounce on data


def test_repair_cascade_stagger_and_lift():
    assert "@keyframes repair-in" in R16
    assert "animation-delay:calc(var(--repair-i,0)*50ms)" in R16.replace(" ", "")
    assert '"--repair-i"' in JS
    assert ".repair-item:hover,.repair-item:focus-within{transform:translateY(-2px)" in R16.replace(" ", "")


def test_glass_budget_panels_solid_verdict_glass():
    flat16 = R16.replace(" ", "")
    assert ".panel.glass{backdrop-filter:none" in flat16
    assert ".hero{backdrop-filter:none" in flat16
    assert ".verdict-banner.glass{backdrop-filter:blur(14px)" in flat16


def test_reveal_calmer_and_reversible():
    assert "html.js-anim .reveal{transform:translateY(14px)" in R16
    assert "scale(.985)" not in R16
    # IO toggles both ways (scroll up reverses), visible-by-default kept.
    assert 'classList.toggle("inview",e.isIntersecting)' in JS


def test_scroll_progress_compositor_only_solid():
    flat16 = R16.replace(" ", "")
    assert "transform:scaleX(var(--p,0))" in flat16
    assert "background:var(--accent-primary)" in flat16
    assert "progress-gradient" not in R16


def test_reduced_motion_and_forced_colors():
    assert "@media(prefers-reduced-motion:reduce)" in R16.replace(" ", "")
    assert ".capacity-seg,.repair-item" in R16.replace(" ", "")
    assert "animation:none!important" in R16.replace(" ", "")
    assert "prefersReducedMotion()" in JS
    assert "@media(forced-colors:active)" in R16.replace(" ", "")
    assert ".capacity-available{background:Highlight}" in R16.replace(" ", "")


def test_no_slop_in_round16():
    import re
    low = re.sub(r"/\*.*?\*/", "", R16.split("*/", 1)[-1], flags=re.S).lower()
    for banned in ("purple", "orb", "blob", "glow", "lorem", "testimonial"):
        assert banned not in low


def test_sw_cache_bumped():
    assert "feasibleweek-v20" in (ROOT / "app/static/sw.js").read_text()
