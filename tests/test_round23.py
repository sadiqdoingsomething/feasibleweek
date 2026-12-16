"""Round 23: first-viewport declutter (Gemini judge fixes).

Pitch/export/sensitivity out of the verdict card; verdict + shortfall
+ Apply best fix in one card; 3-item legend; empty days quiet;
proof line visible; 45-second judge demo; README story-first.
No solver semantics, IDs, APIs, or i18n keys removed.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
I18N = (ROOT / "app/static/i18n.js").read_text()
CSS = (ROOT / "app/static/styles.css").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
SW = (ROOT / "app/static/sw.js").read_text()
README = (ROOT / "README.md").read_text()


def _verdict_card():
    start = HTML.index('id="verdict-banner"')
    return HTML[start:HTML.index('class="hero hero-compact', start)]


def test_pitch_hero_removed_method_strip_kept():
    for gone in ("eyebrow", "heroTitle", "heroBody", "hero-chips", "chipSleep"):
        assert gone not in HTML
    # Predicate + methodology survive in the slim method strip.
    assert "formal-predicate" in HTML and 'id="methodology-details"' in HTML
    assert HTML.index('id="verdict-banner"') < HTML.index("hero-compact")


def test_verdict_card_one_action_no_export_no_sensitivity():
    card = _verdict_card()
    assert 'id="btn-apply-best"' in card and "Apply best fix" in card
    assert "btn-import-ics" not in card and "btn-export" not in card
    assert "uncertainty-strip" not in card and "scenario-pill" not in card
    # Import/export re-homed, IDs preserved, after the editors.
    assert HTML.index('class="utility-row"') > HTML.index('id="notice-section"')
    for keep in ("btn-import-ics", "btn-export-md", "btn-export-ics", "ics-file"):
        assert f'id="{keep}"' in HTML


def test_apply_best_fix_wired_to_first_rechecked_repair():
    assert "btnApplyBest" in JS and "fixes_infeasibility" in JS
    assert "runSolve(bestFix.patched_request)" in JS
    # Undo snapshot preserved, hidden when no fixing repair / on error.
    assert "els.btnApplyBest.hidden = !bestFix" in JS
    assert JS.count("applyBestFix:") == 2  # en + bn


def test_sensitivity_behind_disclosure_in_proof_panel():
    assert 'id="sensitivity-details"' in HTML
    assert HTML.index('id="proof-body"') < HTML.index('id="sensitivity-details"')
    assert HTML.index('id="sensitivity-details"') < HTML.index('id="uncertainty-strip"')
    for keep in ("band-low", "band-expected", "band-high", "band-verdict"):
        assert f'id="{keep}"' in HTML


def test_legend_exactly_three_items():
    items = re.findall(r'class="legend-item [^"]+"', HTML)
    assert len(items) == 3
    assert "legend-sleep" in HTML and "legend-fixed" in HTML and "legend-focus" in HTML


def test_proof_line_visible_with_methodology_link_and_print():
    assert 'class="proof-line"' in HTML
    assert "22 English/Bangla/Banglish cases" in HTML
    assert "precision/recall published, 1 known miss" in HTML
    assert 'id="proof-methodology-link"' in HTML
    assert 'id="btn-print-receipt"' in HTML and "window.print()" in JS
    assert JS.count("proofLine:") == 2 and JS.count("printReceipt:") == 2


def test_empty_days_deemphasized_with_note():
    assert "is-empty-day" in JS and "empty-day-note" in JS
    assert ".day-col.is-empty-day" in CSS
    assert JS.count("emptyDay:") == 2


def test_main_flow_jargon_removed():
    assert '"available_hours"' not in I18N  # capacity basis is plain words
    assert "Available time" in I18N
    # Greedy caption is one plain line, only in simple-plan view.
    assert "simplePlanNote" in JS and "isGreedy" in JS
    assert "greedy_missed_tasks" not in JS.split("simplePlanNote")[0][-2000:]
    assert "CP-SAT found a complete" not in JS
    assert "earliest_start, deadlines" not in JS


def test_partial_blocks_informative_not_alarm():
    r23 = CSS[CSS.index("Round 23"):]
    assert ".grid-block-partial" in r23
    assert "status-infeasible" not in r23.split(".grid-block-partial")[1].split("}")[0]


def test_45_second_judge_demo_path():
    assert "45-second guided demo" in HTML
    assert 'guidedDemo:"45-second guided demo"' in JS
    assert "45-Math.floor" in JS
    steps = re.findall(r'"(\d)/5 ·', JS)
    assert steps == ["1", "2", "3", "4", "5"]
    bn_steps = re.findall(r'"([১২৩৪৫])/৫ ·', JS)
    assert bn_steps == ["১", "২", "৩", "৪", "৫"]
    for beat in ("does not fit without cutting sleep", "Apply the best fix",
                 "week now fits", "Bangla, Banglish or English notice",
                 "Print receipt"):
        assert beat in JS
    # Restore contract untouched.
    assert "restoreTourState" in JS and "snapshotTourState" in JS


def test_readme_story_first_counts_reconciled():
    head = README[:README.index("## Architecture")]
    assert head.index("## Problem") < head.index("## 45-second demo")
    assert head.index("## 45-second demo") < head.index("## Proof")
    assert "22 English/Bangla/Banglish" in head
    counts = set(re.findall(r"(\d+) tests", README))
    assert len(counts) == 1, counts
    assert "local" in README.lower() and "CI" in README
    # Round archaeology lives under Changelog, below the story.
    assert README.index("## Development notes") > README.index("## Honest limitations")
    assert "Audit score" not in README


def test_sw_v20():
    assert "feasibleweek-v20" in SW
