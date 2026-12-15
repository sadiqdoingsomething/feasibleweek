"""Round 2 (Gemini re-audit 68) regression tests."""
import time
from collections import deque
from datetime import datetime, timedelta
from pathlib import Path

from fastapi.testclient import TestClient

import app.main as main
from app.main import app
from app.models import SolveRequest, SolverStatus, TaskInput
from app.solver import _Budget, solve_workload

B = datetime(2026, 12, 14, 8)
STATIC = Path(__file__).resolve().parent.parent / "app" / "static"


def req(**kw):
    d = dict(
        start_datetime=B, horizon_days=2, sleep_hours_per_night=8,
        tasks=[TaskInput(id="a", title="A", effort_hours=1,
                         deadline=B + timedelta(days=1))],
    )
    d.update(kw)
    return SolveRequest(**d)


# --- solver time limit honoured + budget surfaced in stats ---
def test_budget_allocate_honours_requested_not_capped_035():
    b = _Budget(total=8.0)
    assert b.allocate(2.5) == 2.5  # previously silently capped at 0.35
    assert b.calls == 1 and b.last_limit == 2.5


def test_budget_never_exceeds_global_ceiling():
    b = _Budget(total=0.05)
    assert b.allocate(5.0) <= 0.05
    time.sleep(0.06)
    assert b.allocate(5.0) == 0.0 and b.exhausted()


def test_stats_surface_budget():
    r = solve_workload(req(solver_time_limit_s=1.25))
    assert r.status == SolverStatus.FEASIBLE
    st = r.stats
    assert st.requested_time_limit_s == 1.25
    assert st.effective_time_limit_s == 1.25  # honoured, not 0.35
    assert st.global_budget_s == 8.0
    assert 0 <= st.budget_used_s <= st.global_budget_s
    assert st.budget_remaining_s >= 0
    assert st.subsolve_count >= 1
    assert st.budget_exhausted is False


def test_stats_budget_counts_subsolves_infeasible():
    r = solve_workload(req(tasks=[TaskInput(
        id="a", title="A", effort_hours=20, deadline=B + timedelta(hours=10))]))
    assert r.status == SolverStatus.INFEASIBLE
    assert r.stats.subsolve_count > 1  # main + MUS/repairs/uncertainty
    assert r.stats.budget_used_s <= r.stats.global_budget_s + 0.5


# --- body streaming limit / rate prune / HSTS ---
def test_hsts_include_subdomains():
    r = TestClient(app).get("/health")
    assert "includeSubDomains" in r.headers["strict-transport-security"]


def test_streaming_body_limit_chunked():
    def gen():
        for _ in range(4):
            yield b"x" * 100_000
    r = TestClient(app).post("/solve", content=gen(),
                              headers={"content-type": "application/json"})
    assert r.status_code == 413
    assert "includeSubDomains" in r.headers["strict-transport-security"]


def test_malformed_content_length_does_not_crash():
    r = TestClient(app).post(
        "/solve", content=b"{}",
        headers={"content-type": "application/json", "content-length": "abc"})
    assert r.status_code in (200, 422)  # validation, not 500


def test_rate_prune_drops_expired_buckets():
    now = time.monotonic()
    main._hits[("203.0.113.1", "/solve")] = deque([now - 3600])
    main._hits[("203.0.113.2", "/solve")] = deque([now])
    removed = main._prune_hits(now, force=True)
    assert removed >= 1
    assert ("203.0.113.1", "/solve") not in main._hits
    assert ("203.0.113.2", "/solve") in main._hits
    del main._hits[("203.0.113.2", "/solve")]


def test_small_body_still_reaches_endpoint():
    r = TestClient(app).post("/solve", json={
        "start_datetime": "2026-12-14T08:00:00", "horizon_days": 2,
        "tasks": [{"id": "a", "title": "A", "effort_hours": 1,
                   "deadline": "2026-12-15T08:00:00"}]})
    assert r.status_code == 200
    assert r.json()["stats"]["global_budget_s"] == 8.0


# --- frontend: i18n / persistence / reveal fallback / network clear ---
def _js():
    return (STATIC / "app.js").read_text(encoding="utf-8")


def _html():
    return (STATIC / "index.html").read_text(encoding="utf-8")


def _css():
    return (STATIC / "styles.css").read_text(encoding="utf-8")


def test_bangla_i18n_toggle_and_locale():
    html, js = _html(), _js()
    assert 'id="btn-lang"' in html and "data-i18n" in html
    assert "bn-BD" in js and "feasibleweek-lang" in js
    assert "আমার সপ্তাহ যাচাই করুন" in js  # bn dictionary present
    assert "Intl.NumberFormat(locale()" in js
    assert "toLocaleDateString(locale()" in js


def test_persist_request_and_reset():
    html, js = _html(), _js()
    assert 'id="btn-reset"' in html
    assert "feasibleweek-request-v1" in js
    assert "persistRequest()" in js and "restoreRequest()" in js
    assert "clearPersistedRequest()" in js


def test_reveal_visible_without_js_or_io():
    css, js = _css(), _js()
    # Default (no js-anim class) reveal content is visible.
    assert ".reveal{opacity:1;transform:none}" in css
    assert "html.js-anim .reveal{opacity:0" in css
    assert '"IntersectionObserver" in window' in js
    assert "prefers-reduced-motion" in js


def test_sticky_offsets():
    css = _css()
    assert "--sticky-offset" in css and "scroll-margin-top:var(--sticky-offset)" in css


def test_network_error_clears_stale_panels():
    js = _js()
    body = js.split("function renderNetworkError")[1].split("function renderVerdict")[0]
    for token in ("state.currentSolution = null", "clearNode(els.repairsList)",
                  "clearNode(els.proofBody)", "clearNode(els.weekGridDesktop)",
                  "els.uncertaintyStrip.hidden = true"):
        assert token in body
