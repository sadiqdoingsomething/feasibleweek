from fastapi.testclient import TestClient
from pathlib import Path
from app.main import app
from app.methodology import PREDICATE
client=TestClient(app)
ROOT=Path(__file__).resolve().parents[1]
def test_no_store_health_root():
    for path in ('/health','/api/health','/'):
        r=client.get(path); assert r.headers.get('cache-control')=='no-store', (path,r.headers)
def test_optional_copy_truthful():
    text=PREDICATE['plain']+PREDICATE['symbolic']
    assert 'selected task' in text and 'never make a week infeasible' not in text
    assert 'optional hours count while selected' in (ROOT/'README.md').read_text()
def test_order_and_footer_commit():
    s=(ROOT/'src/App.tsx').read_text()
    assert s.index('<VerdictHero') < s.index('<GuidedDemoBar') < s.index('<FixSuggestions') < s.index('<SleepShieldCard') < s.index('<MethodologyAndProof')
    assert 'footer-commit' not in s and "cache: 'no-store'" in s
def test_counts_consistent():
    r=(ROOT/'README.md').read_text(); e=(ROOT/'TEST_EVIDENCE.md').read_text()
    assert 'tests-315%20passing' in r and '315 tests' in r and '40 Vitest' in r
    assert 'Round 31' in e and '315' in e and '40 Vitest' in e
