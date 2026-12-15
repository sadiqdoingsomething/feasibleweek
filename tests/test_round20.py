"""Round 20: modern futuristic glass/glow/floating layer, original build.

Floating glass chrome (header/context/verdict/menu), one status-semantic
verdict spotlight glow, ambient stage light, reversible scroll pop.
Anti-slop budget: <=4 backdrop surfaces in the round-20 layer, solid
panels, no purple/neon blobs, reduced-motion/transparency/print/
forced-colors fallbacks, sticky-stack float gap measured in JS.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
CSS = (ROOT / "app/static/styles.css").read_text()
SW = (ROOT / "app/static/sw.js").read_text()
FLAT = re.sub(r"\s+", "", CSS)
R20 = FLAT[FLAT.rindex("Round20"):]


def test_floating_glass_chrome():
    assert ".ledger-header{position:sticky;top:var(--float-gap)" in R20
    assert "margin:var(--float-gap)14px0;border-radius:18px" in R20
    assert ".verdict-mini{border-radius:16px;background:var(--glass-float-bg)" in R20
    assert "backdrop-filter:blur(18px)saturate(1.5)" in R20
    assert "inset01px0" in R20  # specular top edge


def test_glass_budget_and_solid_panels():
    # Backdrop blur only on floating chrome in this layer.
    blurred = re.findall(r"([^{}]+)\{[^}]*backdrop-filter:blur", R20)
    joined = " ".join(blurred)
    for ok in (".ledger-header", ".verdict-mini"):
        assert ok in joined
    for banned in (".panel{", ".grid-block", ".task-row", "input"):
        assert banned not in joined
    assert ".panel{border-radius:20px;box-shadow:var(--panel-shadow)" in R20


def test_one_glow_status_semantic_spotlight():
    assert ".verdict-banner::before" in R20
    assert "radial-gradient(520px300pxatvar(--mx,72%)var(--my,-10%),var(--spot)" in R20
    assert '[data-status="INFEASIBLE"]{--spot:var(--spot-infeasible)}' in R20
    assert "--spot-infeasible:rgba(201,66,50,.24)" in R20
    assert '[data-status="UNKNOWN"]{--spot:var(--spot-unknown)}' in R20
    # No purple/neon gradient blobs anywhere in the layer.
    assert "purple" not in R20 and "#7c3aed" not in R20.lower()


def test_spotlight_js_guards():
    assert "(hover: hover) and (pointer: fine)" in JS
    assert "prefers-reduced-motion: reduce" in JS
    assert "requestAnimationFrame" in JS
    assert 'setProperty("--mx"' in JS and 'setProperty("--my"' in JS


def test_sticky_stack_includes_float_gap():
    assert "header.offsetHeight + 20" in JS
    assert "--sticky-offset:calc(var(--context-h)+24px)" in R20


def test_scroll_pop_reversible_visible_by_default():
    assert "html.js-anim.reveal.reveal-pending{opacity:0;transform:translateY(18px)scale(.985)}" in R20
    assert "html.js-anim.reveal.reveal-pending.inview{opacity:1;transform:none}" in R20
    assert "transition:opacityvar(--dur-5)" in R20


def test_ambient_stage_and_primary_sheen():
    assert "radial-gradient(900px520pxat12%-8%,var(--stage-glow-a)" in R20
    assert ".btn-primary::after" in R20
    assert ".btn-primary:hover::after{transform:translateX(120%)}" in R20
    assert "@keyframesglass-pop" in R20


def test_fallbacks_reduced_transparency_motion_print_forced():
    assert "@media(prefers-reduced-transparency:reduce)" in R20
    assert "@media(prefers-reduced-motion:reduce)" in R20
    assert ".btn-primary::after{display:none}" in R20
    assert "@media(forced-colors:active)" in R20
    assert "@mediaprint{" in R20
    assert "@supportsnot((backdrop-filter:blur(1px))" in R20


def test_dark_theme_glass_tokens():
    assert 'html[data-theme="dark"]{' in R20
    assert "--glass-float-bg:linear-gradient(145deg,rgba(28,42,40,.88)" in R20


def test_sw_v17():
    assert "feasibleweek-v20" in SW
