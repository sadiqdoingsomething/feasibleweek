"""Round 11 API checks: F7 (503, proxy IP, prod docs, /demo limit) and
F9 (/health version + commit, README demo script + metrics)."""
import re
from pathlib import Path

from fastapi.testclient import TestClient
from starlette.requests import Request

import app.main as m

ROOT = Path(__file__).resolve().parents[1]
client = TestClient(m.app)


def _req(xff=None, host="10.0.0.1"):
    headers = [(b"x-forwarded-for", xff.encode())] if xff else []
    return Request({"type": "http", "headers": headers, "client": (host, 1234)})


def test_busy_solver_returns_503_with_retry_after(monkeypatch):
    sem = m.threading.BoundedSemaphore(1)
    sem.acquire()
    monkeypatch.setattr(m, "_work_semaphore", sem)
    r = client.post("/solve", json={"start_datetime": "2026-12-21T08:00:00"})
    assert r.status_code == 503 and r.headers["retry-after"] == "2"
    r = client.post("/parse-notice", json={"notice_text": "x"})
    assert r.status_code == 503 and r.headers["retry-after"] == "2"


def test_client_key_ignores_xff_unless_trusted(monkeypatch):
    monkeypatch.delenv("TRUST_PROXY", raising=False)
    assert m._client_key(_req("1.2.3.4, 9.9.9.9")) == "10.0.0.1"
    monkeypatch.setenv("TRUST_PROXY", "true")
    assert m._client_key(_req("1.2.3.4, 9.9.9.9")) == "1.2.3.4"  # client before 1 trusted proxy hop
    assert m._client_key(_req("not-an-ip")) == "10.0.0.1"
    assert m._client_key(_req(None)) == "10.0.0.1"


def test_docs_and_redoc_are_404_in_production(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    assert client.get("/docs").status_code == 404
    assert client.get("/redoc").status_code == 404
    monkeypatch.delenv("APP_ENV")
    assert client.get("/docs").status_code == 200


def test_demo_is_rate_limited(monkeypatch):
    m._hits.clear()
    codes = [client.get("/demo").status_code for _ in range(m.RATE_LIMIT + 1)]
    assert codes[:m.RATE_LIMIT] == [200] * m.RATE_LIMIT and codes[-1] == 429
    m._hits.clear()


def test_health_version_and_commit(monkeypatch):
    monkeypatch.delenv("GIT_COMMIT", raising=False)
    monkeypatch.delenv("RENDER_GIT_COMMIT", raising=False)
    h = client.get("/health").json()
    assert h["version"] == m.APP_VERSION and h["commit"] == "dev"
    monkeypatch.setenv("GIT_COMMIT", "abc1234def5678")
    assert client.get("/health").json()["commit"] == "abc1234def56"
    monkeypatch.setenv("GIT_COMMIT", "$(rm -rf /)")
    assert client.get("/health").json()["commit"] == "dev"


def test_footer_shows_version_and_commit_and_readme_has_demo_and_metrics():
    js = (ROOT / "app/static/app.js").read_text()
    assert 'h.version' in js and 'h.commit' in js and 'id="app-version"' in (
        ROOT / "app/static/index.html").read_text()
    readme = (ROOT / "README.md").read_text()
    assert "45-second demo" in readme
    for needle in ("22 English/Bangla/Banglish", "precision/recall", "1 known miss"):
        assert needle in readme
    assert len(re.findall(r"^\d+\. ", readme.split("45-second demo")[1].split("## Proof")[0], re.M)) >= 5
