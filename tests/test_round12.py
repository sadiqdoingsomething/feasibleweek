"""Round 12: screenshot overlap / label / font clutter regression.

Ahnaf's screenshot: verdict pill floated top-center over proof text and
grid; grid blocks showed mono [TAG] time + title clipped into neighbours,
Break labels sat on fixed classes, serif+mono everywhere, header was a
wall of equal pills.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "app/static/styles.css").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
JS = (ROOT / "app/static/app.js").read_text()


def test_no_floating_bottom_dock():
    # Round 14 supersedes the bottom dock: it still covered repair cards.
    flat=CSS.replace(" ","")
    assert ".verdict-mini{position:sticky" in flat
    assert ".app-footer{padding-bottom:24px}" in flat


def test_one_sans_family_no_serif_or_mono_ui():
    assert '--font-serif: var(--font-sans);' in CSS
    assert '--font-mono: var(--font-sans);' in CSS
    assert "Georgia" not in CSS
    # Mono survives only as the explicit code token.
    assert "--font-code: ui-monospace" in CSS
    assert ".draft-pre{font-family:var(--font-sans)" in CSS.replace(" ", "")


def test_grid_labels_title_first_no_tag_prefix():
    assert 'titleSpan.className = "grid-block-title"' in JS
    assert "if (durMin >= 60)" in JS  # time line only when block is tall
    assert '"["+(blk.partial' not in JS  # no [PARTIAL] grid prefixes
    assert ".grid-block-title{" in CSS.replace(" ", "")
    assert "--hour-px: 32px" in CSS  # taller hour => labels fit


def test_breaks_never_over_other_blocks_and_lanes_for_overlaps():
    assert "constblocked=daySegments.some" in JS.replace(" ", "")
    assert "seg.lanes" in JS and "seg.lane" in JS
    assert 'br.durMin>=60?t("breakLabel"):""' in JS.replace(" ", "")


def test_header_secondary_actions_in_more_menu():
    assert 'class="more-menu"' in HTML
    assert 'data-i18n="moreActions"' in HTML
    assert 'moreActions:"More"' in JS and 'moreActions:"আরও"' in JS
    for btn in ("btn-demo-crunch", "btn-disruption", "btn-demo-greedy",
                "btn-reset", "btn-guided", "btn-resolve-top"):
        assert f'id="{btn}"' in HTML
    # Primary + guided stay visible; menu buttons come after the summary.
    assert HTML.index('id="btn-guided"') < HTML.index('class="more-menu"')
    assert HTML.index('class="more-menu"') < HTML.index('id="btn-reset"')


def test_deadline_tag_short_with_full_tooltip():
    # Round 21: readable DUE text moved to the strip above the grid;
    # grouped titles are printed in the chip, not hidden in a tooltip.
    assert 'item.titles.join(", ")' in JS
    assert "deadline-chip" in JS and 'id="deadline-strip"' in HTML
