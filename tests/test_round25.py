"""Round25: React production serving, solver-source honesty, one-stack docs."""
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app

ROOT = Path(__file__).resolve().parents[1]


def read(p: str) -> str:
    return (ROOT / p).read_text(encoding="utf-8")


def _fake_dist(tmp_path: Path) -> Path:
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(
        '<!doctype html><html><head><title>FeasibleWeek</title>'
        '<script type="module" src="/assets/app-abc123.js"></script>'
        '<link rel="stylesheet" href="/assets/app-abc123.css"></head>'
        '<body><div id="root"></div></body></html>',
        encoding="utf-8",
    )
    (dist / "assets" / "app-abc123.js").write_text("console.log('fw')", encoding="utf-8")
    (dist / "assets" / "app-abc123.css").write_text("body{}", encoding="utf-8")
    return dist


def test_react_dist_served_same_origin_with_spa_fallback(tmp_path, monkeypatch):
    monkeypatch.setenv("FEASIBLEWEEK_DIST_DIR", str(_fake_dist(tmp_path)))
    c = TestClient(app)
    r = c.get("/")
    assert r.status_code == 200
    assert r.headers.get("x-feasibleweek-ui") == "react"
    assert 'id="root"' in r.text
    assert "content-security-policy" in r.headers
    assert "script-src 'self'" in r.headers["content-security-policy"]
    # SPA deep link falls back to the React shell.
    deep = c.get("/week/grid")
    assert deep.status_code == 200 and 'id="root"' in deep.text
    # Hashed assets served with immutable caching.
    js = c.get("/assets/app-abc123.js")
    assert js.status_code == 200 and "fw" in js.text
    assert "immutable" in js.headers.get("cache-control", "")
    # Missing file is an honest 404, not HTML.
    assert c.get("/assets/missing-xyz.js").status_code == 404
    assert c.get("/favicon.ico").status_code == 404
    # API precedence: /api/* and API routes never return the SPA shell.
    assert c.get("/api/health").json()["ui"] == "react"
    assert c.get("/api/nope").status_code == 404
    assert c.get("/health").status_code == 200
    assert c.get("/api/demo").status_code == 200
    assert c.get("/methodology").status_code == 200
    # Legacy SPA remains, clearly labelled.
    legacy = c.get("/legacy")
    assert legacy.status_code == 200
    assert legacy.headers.get("x-feasibleweek-ui") == "legacy"


def test_legacy_fallback_when_dist_missing(tmp_path, monkeypatch):
    monkeypatch.setenv("FEASIBLEWEEK_DIST_DIR", str(tmp_path / "no-dist"))
    c = TestClient(app)
    r = c.get("/")
    assert r.status_code == 200
    assert r.headers.get("x-feasibleweek-ui") == "legacy"
    assert c.get("/health").json()["ui"] == "legacy"
    assert c.get("/no-such-page").status_code == 404
    assert c.get("/api/health").status_code == 200


def test_asset_traversal_blocked(tmp_path, monkeypatch):
    monkeypatch.setenv("FEASIBLEWEEK_DIST_DIR", str(_fake_dist(tmp_path)))
    c = TestClient(app)
    assert c.get("/assets/../index.html").status_code in (200, 404)
    # Encoded traversal must not escape dist/assets.
    r = c.get("/assets/%2e%2e%2f%2e%2e%2fapp%2fmain.py")
    assert r.status_code == 404
    assert "FastAPI" not in r.text


def test_dockerfile_multistage_builds_react_then_serves():
    d = read("Dockerfile")
    assert "FROM node:20-slim AS frontend" in d
    assert "npm ci" in d and "npm run build" in d
    assert "COPY --from=frontend /build/dist ./dist" in d
    assert "demo-fallback.json" in d
    assert "USER appuser" in d


def test_no_external_fonts_csp_compatible():
    assert "fonts.g" not in read("index.html")
    assert "font-src 'self'" in read("app/main.py")


def test_solver_source_indicator_en_bn():
    hero = read("src/components/VerdictHero.tsx")
    assert 'data-testid="solver-source-indicator"' in hero
    assert "engineCopy.sourceLabel" in hero
    i18n = read("src/i18n/translations.ts")
    assert "Checked by:" in i18n
    assert "যাচাই করেছে:" in i18n
    assert "Browser estimate only" in i18n


def test_fallback_parity_golden_tests_exist():
    s = read("src/__tests__/fallbackParity.test.ts")
    assert "INFEASIBLE" in s and "ts-fallback" in s and "lab_build" in s


def test_readme_one_stack_story_and_pilot_honesty():
    s = read("README.md")
    assert "one stack" in s.lower() or "single solver truth" in s.lower()
    assert "pilot" in s.lower()
    assert "not yet served" not in s
    assert "/legacy" in s
