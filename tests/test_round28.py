from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HERO = (ROOT / "src/components/VerdictHero.tsx").read_text()
TRANS = (ROOT / "src/i18n/translations.ts").read_text()
CSS = (ROOT / "src/index.css").read_text()
APP = (ROOT / "src/App.tsx").read_text()


def test_feasible_heading():
    assert "certificateTitleFeasible: 'Why it fits'" in TRANS
    assert "result.feasible ? copy.certificateTitleFeasible" in HERO


def test_capacity_headroom_not_clipped():
    assert "capacity-headroom-segment" in HERO
    assert "minWidth: '3.5rem'" in HERO


def test_sensitivity_explained():
    assert "If your estimates are off" in TRANS
    assert "matches the verdict" in TRANS
    assert "sensitivity-band" in HERO


def test_sticky_scroll_margin():
    assert "scroll-margin-top: 10.5rem" in CSS
    assert "@media (min-width: 1180px)" in CSS


def test_reload_scroll_top_demo():
    assert "scrollRestoration = 'manual'" in APP
    assert "window.scrollTo(0, 0)" in APP
    assert "nav?.type === 'reload'" in APP
