from pathlib import Path

from fastapi.testclient import TestClient

from app.greedy_benchmark import benchmark_fixtures, run_greedy_comparison
from app.main import app

ROOT = Path(__file__).resolve().parents[1]


def test_greedy_benchmark_is_balanced_and_honestly_labelled():
    fixtures = benchmark_fixtures()
    assert len(fixtures) == 14
    assert sum(f["expected_status"] == "FEASIBLE" for f in fixtures) == 8
    assert sum(f["expected_status"] == "INFEASIBLE" for f in fixtures) == 6
    # The trap family includes a case greedy passes, not only failures.
    assert any(f["id"] == "trap_family_greedy_passes" for f in fixtures)

    result = run_greedy_comparison()
    assert result["version"] == "greedy-vs-cpsat-v1"
    assert result["summary"] == {
        **result["summary"],
        "fixture_count": 14,
        "expected_feasible": 8,
        "expected_infeasible": 6,
        "cpsat_correct": 14,
        "greedy_correct": 11,
        "greedy_false_negatives": 3,
        "greedy_false_positives": 0,
        "greedy_feasible_recall": 0.625,
    }
    assert "not real students" in result["limits"]
    assert "not a population accuracy estimate" in result["limits"]
    assert "single warm runs" in result["limits"]


def test_greedy_benchmark_rows_keep_shortfall_and_repair_scopes_separate():
    rows = {row["id"]: row for row in run_greedy_comparison()["fixtures"]}

    crunch = rows["sust_crunch_week"]
    assert crunch["cpsat_status"] == "INFEASIBLE"
    assert crunch["greedy_implied_status"] == "INFEASIBLE"
    assert crunch["greedy_unplaced_modeled_hours"] == 7.5
    assert crunch["certificate_shortfall_hours"] == 5.0
    assert crunch["best_fixing_repair"]["kind"] == "drop_optional"
    assert crunch["best_fixing_repair"]["resulting_status"] == "FEASIBLE"

    trap = rows["greedy_trap_original"]
    assert trap["expected_status"] == "FEASIBLE"
    assert trap["cpsat_status"] == "FEASIBLE"
    assert trap["greedy_implied_status"] == "INFEASIBLE"
    assert trap["greedy_false_negative"] is True
    assert trap["certificate_shortfall_hours"] is None

    assert rows["trap_family_greedy_passes"]["greedy_matches_expected"] is True
    assert all(row["cpsat_matches_expected"] for row in rows.values())
    assert not any(row["greedy_false_positive"] for row in rows.values())


def test_methodology_endpoint_publishes_greedy_benchmark():
    response = TestClient(app).get("/api/methodology")
    assert response.status_code == 200
    benchmark = response.json()["benchmarks"]["greedy_vs_cpsat"]
    assert benchmark["summary"]["fixture_count"] == 14
    assert benchmark["summary"]["cpsat_correct"] == 14
    assert benchmark["summary"]["greedy_correct"] == 11
    assert len(benchmark["fixtures"]) == 14


def test_methodology_ui_renders_benchmark_table_from_endpoint():
    source = (ROOT / "src/components/MethodologyAndProof.tsx").read_text()
    assert "data-testid=\"greedy-benchmark-panel\"" in source
    assert "fetch('/api/methodology'" in source
    assert "greedy_false_negatives" in source
    assert "authored test cases" in source
