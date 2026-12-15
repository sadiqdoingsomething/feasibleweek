"""Round 27: security audit invariants + greedy proof integrity."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


def test_no_env_file_and_key_only_by_name():
    assert not list(ROOT.glob(".env*"))
    for rel in ("app/main.py", "app/notice_parser.py"):
        src = read(rel)
        assert 'os.getenv("GEMINI_API_KEY"' in src
    # No credential-shaped literals anywhere in source (tests use fakes).
    shapes = [
        r"AIza[0-9A-Za-z_-]{20,}",
        r"(ghp|gho|ghs|ghr)_[0-9A-Za-z]{20,}",
        r"sk-[0-9A-Za-z_-]{20,}",
        r"AKIA[0-9A-Z]{16}",
        r"BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY",
    ]
    for path in list((ROOT / "src").rglob("*.ts*")) + list((ROOT / "app").rglob("*.py")):
        text = path.read_text(encoding="utf-8", errors="ignore")
        for shape in shapes:
            assert not re.search(shape, text), f"{shape} in {path}"


def test_security_audit_report_exists_without_values():
    report = read("SECURITY_AUDIT.md")
    assert "GEMINI_API_KEY" in report
    assert "Owner checks still needed" in report


def test_greedy_counterexample_1230_deadline_consistent():
    from app.demo_data import build_greedy_counterexample_request
    from app.solver import solve_workload

    result = solve_workload(build_greedy_counterexample_request())
    assert result.status.value == "FEASIBLE"
    assert result.greedy_comparison is not None
    assert result.greedy_comparison.greedy_succeeded is False
    assert "lab_build" in result.greedy_comparison.greedy_missed_tasks
    # Quiz deadline is exactly the fixed lab start (12:30); the exact
    # schedule must finish it by then, never inside the fixed block.
    quiz_blocks = [b for b in result.scheduled_blocks if b.ref_id == "quiz_prep"]
    assert quiz_blocks and max(b.end.hour * 60 + b.end.minute for b in quiz_blocks) <= 12 * 60 + 30


def test_greedy_explanation_never_claims_proof_on_disagreement():
    src = read("app/solver.py")
    assert "inconsistency to investigate" in src
    fb = read("src/solver/fallbackEstimator.ts")
    assert "not a proof" in fb


def test_plain_provenance_and_no_sparkles():
    hero = read("src/components/VerdictHero.tsx")
    assert "Sparkles" not in hero and "Cpu" not in hero
    i18n = read("src/i18n/translations.ts")
    assert "authoritative" not in i18n
    assert "Checked by:" in i18n and "যাচাই করেছে:" in i18n
    assert "certificateScope" in i18n
    api = read("src/api/feasibleWeekApi.ts")
    assert "humanProofNote(r.solver_proof_note" in api
    assert "· ${r.solver_proof_note}" not in api
