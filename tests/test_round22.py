"""Round 22: formal predicate, progressive disclosure, methodology
benchmarks, golden parser eval (judge critique -> proof artifacts).

Predicate on first paint (EN/BN), methodology lazy behind a native
disclosure, /methodology publishes the solver contract + benchmark
fixtures + versioned golden parser precision/recall, parser learns
month-name/ordinal dates and 'Optional: no'.
"""
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.methodology import GOLDEN_CASES, get_methodology, run_golden_parser_eval

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
CSS = (ROOT / "app/static/styles.css").read_text()
HTML = (ROOT / "app/static/index.html").read_text()
SW = (ROOT / "app/static/sw.js").read_text()
client = TestClient(app)


def test_formal_predicate_on_first_paint_en_bn():
    assert 'class="formal-predicate" data-i18n="formalPredicate"' in HTML
    # Predicate sits in the hero strip, after the verdict banner.
    assert HTML.index('id="verdict-banner"') < HTML.index("formal-predicate")
    assert JS.count("formalPredicate:") == 2  # en + bn
    assert "30-minute slots before its deadline" in JS
    assert "fixed blocks" in JS  # out-of-scope stated, not implied


def test_methodology_progressive_disclosure_lazy():
    assert 'id="methodology-details"' in HTML
    assert 'data-i18n="methodologyTitle"' in HTML
    assert JS.count("methodologyTitle:") == 2
    # Fetched only on disclosure open, never during init/first paint.
    assert 'addEventListener("toggle"' in JS
    assert 'fetchWithTimeout("/methodology"' in JS
    assert JS.index("loadMethodology") < JS.index("async function init()")
    assert "methodologyLoaded=false" in JS  # retry after failure
    # textContent-only rendering of server payload.
    assert "methodologyBody.innerHTML" not in JS
    assert ".methodology-table{" in re.sub(r"\s+", "", CSS)


def test_methodology_endpoint_contract():
    resp = client.get("/methodology")
    assert resp.status_code == 200
    m = resp.json()
    pred = m["predicate"]
    assert "ceil(effort_hours*2)" in pred["symbolic"]
    assert "never reported as infeasible" in pred["states"]["INFEASIBLE"]
    assert any("Sleep" in c for c in pred["constraints"])
    assert "context-switch" in pred["objective"]
    assert any("Commute" in o for o in pred["out_of_scope"])
    # Accounting invariant explains 19+5=24 vs 20/15 busy window.
    assert "19.0h + unplaced 5.0h = 24.0h" in pred["accounting"]


def test_benchmark_fixtures_status_and_invariant():
    bench = get_methodology()["benchmarks"]
    fixtures = {f["fixture"]: f for f in bench["fixtures"]}
    crunch = fixtures["sust_crunch_week (synthetic demo)"]
    assert crunch["status"] == "INFEASIBLE" and crunch["status_matches_expected"]
    inv = crunch["invariant"]
    assert inv["placed_hours"] == 19.0 and inv["unplaced_hours"] == 5.0
    assert inv["placed_plus_unplaced_equals_modeled"] is True
    assert inv["busy_window_required_hours"] == 20.0
    assert inv["busy_window_available_hours"] == 15.0
    assert inv["busy_window_shortfall_hours"] == 5.0
    greedy = fixtures["greedy_counterexample (synthetic demo)"]
    assert greedy["status"] == "FEASIBLE" and greedy["greedy_succeeded"] is False
    assert all(f["wall_ms_single_warm_run"] > 0 for f in bench["fixtures"])
    assert "not p50/p95" in bench["method"]  # timing honesty


def test_golden_parser_eval_metrics():
    gold = run_golden_parser_eval()
    assert gold["version"] == "golden-v1"
    assert gold["cases"] == len(GOLDEN_CASES) >= 20
    assert set(gold["languages"]) == {"en", "bn", "banglish"}
    assert gold["citation_valid_rate"] == 1.0
    assert gold["confirmation_required_rate"] == 1.0
    assert gold["title_accuracy"] == 1.0
    for field in ("deadline", "effort_hours", "earliest_start", "optional"):
        f = gold["fields"][field]
        assert f["fp"] == 0, field  # never invents a field
        assert f["precision"] == 1.0, field
    # Honest known miss stays visible instead of being tuned away.
    assert gold["fields"]["effort_hours"]["recall"] < 1.0
    assert gold["failures"] == [
        {"id": "en-couple-hours-hard", "lang": "en", "fields": ["effort_hours"]}
    ]
    assert "not real-world accuracy" in gold["limits"]


def test_parser_month_name_ordinal_and_optional_no():
    ref = "2026-12-14T08:00:00"
    for notice, deadline in [
        ("Task: X\nDeadline: December 16, 2026 2:00 PM\nEffort: 1 hour",
         "2026-12-16T14:00:00"),
        ("Task: X\nDeadline: 16th December 2026 14:00\nEffort: 90 minutes",
         "2026-12-16T14:00:00"),
        ("কাজ: গণিত\nশেষ সময়: ১৬ ডিসেম্বর ২০২৬ রাত ৯:০০\nসময় লাগবে: ৩ ঘণ্টা",
         "2026-12-16T21:00:00"),
    ]:
        r = client.post("/parse-notice", json={
            "notice_text": notice, "reference_datetime": ref})
        assert r.status_code == 200, r.text
        assert r.json()["tasks"][0]["deadline"]["value"] == deadline
    r = client.post("/parse-notice", json={
        "notice_text": "Task: X\nDeadline: 2026-12-16 14:00\n"
                       "Effort: 1 hour\nOptional: no",
        "reference_datetime": ref})
    assert r.json()["tasks"][0]["optional"]["value"] is False


def test_sw_v19_methodology_network_only():
    assert "feasibleweek-v20" in SW
    assert 'url.pathname==="/methodology"' in SW
