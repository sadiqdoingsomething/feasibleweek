"""Round26: header crowding/overlap + pending solver-source (no fallback flash)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(p: str) -> str:
    return (ROOT / p).read_text(encoding="utf-8")


def test_topbar_wraps_and_nav_collapses_below_wide_widths():
    top = read("src/components/TopBar.tsx")
    assert 'data-testid="topbar"' in top
    assert "flex-wrap" in top
    assert 'data-testid="topbar-controls"' in top
    # Section nav must not crowd controls at ~837-1024px.
    assert "min-[1180px]:flex" in top
    assert "hidden lg:flex" not in top
    # Theme group collapses to one cycle button on narrow screens; 44px targets.
    assert "min-[720px]:flex" in top
    assert "min-[720px]:hidden" in top
    assert "min-h-[44px] min-w-[44px]" in top
    assert "min-h-[40px] min-w-[40px]" not in top


def test_guided_demo_buttons_wrap_with_44px_targets():
    bar = read("src/components/GuidedDemoBar.tsx")
    assert "min-h-[44px] min-w-[44px]" in bar
    assert "min-[560px]:grid-cols-2" in bar
    assert "min-[1100px]:grid-cols-4" in bar


def test_anchor_scroll_margin_clears_wrapped_sticky_header():
    css = read("src/index.css")
    assert "scroll-padding-top" in css
    assert "scroll-margin-top" in css


def test_pending_source_never_flashes_fallback_before_backend_failure():
    app = read("src/App.tsx")
    hero = read("src/components/VerdictHero.tsx")
    i18n = read("src/i18n/translations.ts")
    assert "solvePending" in app and "displayedEngineSource" in app
    # Immediate ts-fallback estimate must not replace displayed CP-SAT source.
    assert "immediate.engineSource !== 'ts-fallback'" in app
    assert "setDisplayedSource(result.engineSource)" in app
    assert "pendingBadge" in hero and "data-pending" in hero
    assert "Re-checking…" in i18n
    assert "আবার যাচাই হচ্ছে" in i18n


def test_judge_live_bugs_round26_expanded():
    app = read("src/App.tsx")
    api = read("src/api/feasibleWeekApi.ts")
    grid = read("src/components/WeekGrid.tsx")
    hero = read("src/components/VerdictHero.tsx")
    notice = read("src/components/NoticeAndExportPanel.tsx")
    receipt = read("src/components/PrintableReceipt.tsx")
    i18n = read("src/i18n/translations.ts")
    # Deterministic first load + saved-week banner, pending skeleton
    assert "saved-week-banner" in app and "deterministic crunch demo" in app
    assert "solve-skeleton" in hero and "aria-busy" in hero
    # Capacity/sensitivity single source
    assert "fallbackMetrics.requiredHours" in api
    assert "expectedStatus: apiRes.status" in api
    # No false offline preview copy; accurate parser privacy label + mount check
    assert "backend is offline in this preview" not in i18n
    assert "Read in your browser — nothing was sent" in i18n
    assert "Reading on the server" in notice
    # Grid sleep compression, no [Partial] labels, solid header
    assert "SLEEP_SLOT_PX" in grid and "[${copy.partialTag}]" not in grid
    assert "rgba(250, 246, 238, 0.96)" in read("src/index.css")
    # No count-up verdict numbers; chips Placed/Unplaced; receipt source
    assert "useCountUp" not in hero
    assert "deadlineChipPlaced" in hero and "deadlineChipUnplaced" in hero
    assert "displayedEngineSource" in receipt
