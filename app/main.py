"""FastAPI application for FeasibleWeek deterministic workload feasibility engine."""

from __future__ import annotations

import ipaddress, os, re, threading, time
from collections import defaultdict, deque
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.demo_data import get_demo_bundle
from app.models import (
    ParseNoticeRequest,
    ParseNoticeResponse,
    SolveRequest,
    SolveResponse,
    SolverStatus,
)
from app.methodology import get_methodology
from app.notice_parser import ai_extraction_allowed, parse_assignment_notice
from app.solver import solve_workload

load_dotenv()

STATIC_DIR = Path(__file__).resolve().parent / "static"
REPO_ROOT = Path(__file__).resolve().parent.parent


def _dist_dir() -> Path:
    """Built React assets dir. FEASIBLEWEEK_DIST_DIR overrides (tests/deploy);
    default is <repo>/dist produced by `npm run build` / Docker stage 1."""
    raw = os.getenv("FEASIBLEWEEK_DIST_DIR", "").strip()
    return Path(raw).expanduser() if raw else REPO_ROOT / "dist"


def _react_index() -> Path | None:
    index = _dist_dir() / "index.html"
    return index if index.is_file() else None


def _ui_mode() -> str:
    return "react" if _react_index() is not None else "legacy"

APP_VERSION = "0.4.0"


def _build_commit() -> str:
    """Short deployed commit: GIT_COMMIT (or Render's RENDER_GIT_COMMIT),
    sanitized hex only, else the literal 'dev'. Never a secret."""
    raw = (os.getenv("GIT_COMMIT") or os.getenv("RENDER_GIT_COMMIT") or "").strip()
    return raw[:12] if re.fullmatch(r"[0-9a-fA-F]{7,64}", raw) else "dev"


def _is_prod() -> bool:
    return os.getenv("APP_ENV", "").strip().lower() in {"prod", "production"}


def _concurrency_limit() -> int:
    try:
        return max(1, min(8, int(os.getenv("MAX_CONCURRENT_SOLVES", "2"))))
    except ValueError:
        return 2


# CP-SAT is CPU-bound: bound concurrent solve/parse work so a burst
# cannot queue unbounded CPU behind the rate limiter. Excess requests
# get an honest 503 + Retry-After instead of hanging.
_work_semaphore = threading.BoundedSemaphore(_concurrency_limit())


def _allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "").strip()
    if not raw:
        return ["http://localhost:8000", "http://127.0.0.1:8000", "http://localhost:3000", "http://127.0.0.1:3000"]
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


# Swagger/ReDoc load CDN scripts, which our CSP (script-src 'self')
# blocks, leaving /docs blank. Disable them and serve a small
# self-contained API page at /docs instead; /openapi.json stays.
app = FastAPI(
    title="FeasibleWeek",
    description="Checks student workload feasibility under an explicit 30-minute model; ranked tested single-step repairs, sleep protected.",
    version=APP_VERSION,
    docs_url=None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


MAX_BODY_BYTES = 262144
RATE_LIMIT = 30
RATE_WINDOW_S = 60.0
_hits: dict[tuple[str, str], deque] = defaultdict(deque)
_last_prune = 0.0


def _env_flag(name: str) -> bool:
    return os.getenv(name, "false").strip().lower() in {"1", "true", "yes", "on"}


def _client_key(request: Request) -> str:
    """Rate-limit identity. X-Forwarded-For is honoured ONLY when the
    operator sets TRUST_PROXY=true (behind a known proxy such as Render);
    otherwise a client could spoof it to dodge the limit."""
    if _env_flag("TRUST_PROXY"):
        forwarded = request.headers.get("x-forwarded-for", "")
        parts = [p.strip() for p in forwarded.split(",") if p.strip()]
        # The trusted proxy appends the real client; entries before it
        # are client-supplied/spoofable. TRUST_PROXY_HOPS (default 1)
        # counts trusted proxies appended after the client, so the
        # client is that many entries from the right end.
        try:
            hops = max(0, min(5, int(os.getenv("TRUST_PROXY_HOPS", "1"))))
        except ValueError:
            hops = 1
        if parts:
            candidate = parts[max(0, len(parts) - 1 - hops)]
            try:
                return str(ipaddress.ip_address(candidate))
            except ValueError:
                pass
    return request.client.host if request.client else "?"


def _prune_hits(now: float | None = None, force: bool = False) -> int:
    """Drop expired rate-limit buckets so _hits cannot grow without bound."""
    global _last_prune
    now = time.monotonic() if now is None else now
    if not force and now - _last_prune < RATE_WINDOW_S:
        return 0
    _last_prune = now
    removed = 0
    for key in list(_hits):
        q = _hits[key]
        while q and q[0] < now - RATE_WINDOW_S:
            q.popleft()
        if not q:
            del _hits[key]
            removed += 1
    return removed


class BodyLimitMiddleware:
    """Pure-ASGI streaming body cap.

    Counts bytes as they arrive (chunked / missing / lying Content-Length
    cannot bypass it), aborts with 413 past the cap, otherwise replays the
    buffered body downstream unchanged.
    """

    def __init__(self, app, max_bytes: int = MAX_BODY_BYTES):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "http" or scope.get("method") not in (
            "POST", "PUT", "PATCH",
        ):
            await self.app(scope, receive, send)
            return
        chunks: list[bytes] = []
        total = 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            if message["type"] != "http.request":
                continue
            chunk = message.get("body", b"")
            total += len(chunk)
            if total > self.max_bytes:
                body = b'{"detail":"Request too large"}'
                await send({
                    "type": "http.response.start", "status": 413,
                    "headers": [
                        (b"content-type", b"application/json"),
                        (b"content-length", str(len(body)).encode()),
                        (b"x-content-type-options", b"nosniff"),
                        (b"strict-transport-security",
                         b"max-age=31536000; includeSubDomains"),
                    ],
                })
                await send({"type": "http.response.body", "body": body})
                return
            chunks.append(chunk)
            if not message.get("more_body"):
                break
        buffered = b"".join(chunks)
        replayed = False

        async def replay_receive():
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": buffered,
                        "more_body": False}
            return await receive()

        await self.app(scope, replay_receive, send)


app.add_middleware(BodyLimitMiddleware)


@app.middleware("http")
async def limits(request: Request, call_next):
    # Fast path: honest Content-Length. Malformed values fall through to the
    # streaming check below instead of crashing the middleware.
    try:
        declared = int(request.headers.get("content-length") or 0)
    except (TypeError, ValueError):
        declared = 0
    if declared > MAX_BODY_BYTES:
        return JSONResponse(status_code=413, content={"detail": "Request too large"})
    if request.url.path in ("/solve", "/parse-notice", "/demo", "/methodology", "/api/solve", "/api/parse-notice", "/api/demo", "/api/methodology"):
        now = time.monotonic()
        _prune_hits(now)
        q = _hits[(_client_key(request), request.url.path)]
        while q and q[0] < now - RATE_WINDOW_S:
            q.popleft()
        if len(q) >= RATE_LIMIT:
            retry = max(1, int(RATE_WINDOW_S - (now - q[0])) + 1)
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests; wait a minute"},
                headers={"Retry-After": str(retry)},
            )
        q.append(now)
    return await call_next(request)
@app.middleware("http")
async def add_security_headers(request: Request, call_next):  # type: ignore[no-untyped-def]
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Strict-Transport-Security"] = (
        "max-age=31536000; includeSubDomains"
    )
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self'; worker-src 'self'; manifest-src 'self'; connect-src 'self'; "
        "img-src 'self' data:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'"
    )
    if request.url.path in ("/", "/health", "/api/health", "/solve", "/parse-notice", "/api/solve", "/api/parse-notice") or "text/html" in response.headers.get("content-type", ""):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def handle_validation_error(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Return honest INVALID / validation failure payload on malformed inputs."""
    field_labels = {
        "tasks": "Tasks", "fixed_blocks": "Classes & fixed blocks",
        "title": "Title", "effort_hours": "Effort (hours)",
        "deadline": "Deadline", "earliest_start": "Earliest start",
        "start": "Start", "end": "End", "start_datetime": "Week start",
        "horizon_days": "Horizon (days)",
        "sleep_hours_per_night": "Sleep each night",
        "sleep_start_hour": "Sleep starts",
        "max_focus_hours_per_day": "Max focus per day",
        "max_contiguous_focus_hours": "Longest focus stretch",
        "notice_text": "Notice text",
        "reference_datetime": "Reference date",
    }
    errs = []
    for err in exc.errors():
        loc = [p for p in err.get("loc", []) if p != "body"]
        label = " · ".join(
            field_labels.get(str(p), f"#{int(p) + 1}" if str(p).isdigit() else str(p))
            for p in loc
        ) or "Request"
        msg = str(err.get("msg", "invalid"))
        msg = msg.replace("Value error, ", "").replace("field required", "is missing")
        errs.append(f"{label}: {msg}")
    if request.url.path in ("/parse-notice", "/api/parse-notice"):
        payload = ParseNoticeResponse(
            mode="deterministic_offline",
            valid=False,
            errors=errs,
            requires_user_confirmation=True,
        )
        return JSONResponse(
            status_code=422,
            content=payload.model_dump(mode="json"),
        )
    payload_solve = SolveResponse(
        status=SolverStatus.INVALID,
        verdict_headline="Check these fields and try again",
        verdict_detail="A few fields could not be read. Fix the items below — nothing was solved yet.",
        validation_errors=errs,
    )
    return JSONResponse(
        status_code=422,
        content=payload_solve.model_dump(mode="json"),
    )


@app.get("/health")
@app.get("/api/health", include_in_schema=False)
def health() -> dict[str, object]:
    """Read-only health check; never exposes secret values."""
    ai_configured = ai_extraction_allowed() and bool(os.getenv("GEMINI_API_KEY", "").strip())
    return {
        "status": "ok",
        "service": "FeasibleWeek",
        "version": APP_VERSION,
        "commit": _build_commit(),
        "solver": "ortools-cpsat",
        "ai_configured": ai_configured,
        "ai_study_planner": False,
        "max_concurrent_solves": _concurrency_limit(),
        "ui": _ui_mode(),
    }


def _busy_response() -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"detail": "Solver is busy with other weeks; retry in a few seconds."},
        headers={"Retry-After": "2"},
    )


@app.post("/solve", response_model=SolveResponse)
@app.post("/api/solve", response_model=SolveResponse, include_in_schema=False)
def solve_endpoint(req: SolveRequest) -> JSONResponse:
    """Run deterministic CP-SAT check; honest states, certificate, repairs."""
    if not _work_semaphore.acquire(blocking=False):
        return _busy_response()
    try:
        result = solve_workload(req)
    finally:
        _work_semaphore.release()
    http_status = 422 if result.status == SolverStatus.INVALID else 200
    return JSONResponse(
        status_code=http_status,
        content=result.model_dump(mode="json"),
    )


@app.post("/parse-notice", response_model=ParseNoticeResponse)
@app.post("/api/parse-notice", response_model=ParseNoticeResponse, include_in_schema=False)
def parse_notice_endpoint(req: ParseNoticeRequest) -> JSONResponse:
    """Parse pasted assignment notice with strict line-citation verification."""
    if not _work_semaphore.acquire(blocking=False):
        return _busy_response()
    try:
        result = parse_assignment_notice(req)
    finally:
        _work_semaphore.release()
    http_status = 200 if result.valid else 422
    return JSONResponse(
        status_code=http_status,
        content=result.model_dump(mode="json"),
    )


@app.get("/demo")
@app.get("/api/demo", include_in_schema=False)
def demo_endpoint() -> dict[str, object]:
    """Return synthetic labeled SUST demo scenarios (works 100% with AI off)."""
    return get_demo_bundle()


@app.get("/methodology")
@app.get("/api/methodology", include_in_schema=False)
def methodology_endpoint() -> dict[str, object]:
    """Formal predicate, solver contract, benchmark fixtures, and the
    golden parser evaluation (computed once, then cached)."""
    return get_methodology()


@app.get("/docs", include_in_schema=False)
def api_docs() -> HTMLResponse:
    """Self-contained API help (no CDN, CSP-safe; replaces blank Swagger).
    Hidden (404) when APP_ENV=production."""
    if _is_prod():
        raise HTTPException(status_code=404, detail="Not Found")
    return HTMLResponse(
        "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
        "<title>FeasibleWeek API</title></head><body>"
        "<h1>FeasibleWeek API</h1>"
        "<p>Checks whether a supplied workload fits under an explicit "
        "30-minute model. Sleep is never cut to make a week fit.</p>"
        f"<p>Version {APP_VERSION}</p>"
        "<ul>"
        "<li><a href=\"/\">Open the app</a></li>"
        "<li><code>GET /health</code> — service status (AI on/off)</li>"
        "<li><code>GET /demo</code> — synthetic demo scenarios, pre-solved</li>"
        "<li><code>GET /methodology</code> — formal feasibility predicate, "
        "solver contract, benchmark fixtures, golden parser evaluation</li>"
        "<li><code>POST /solve</code> — modeled feasibility check, "
        "certificate, ranked tested single-step repairs "
        "(FEASIBLE / INFEASIBLE / UNKNOWN / INVALID)</li>"
        "<li><code>POST /parse-notice</code> — Bangla/Banglish/English notice "
        "parsing with line citations; confirmation always required</li>"
        "<li><a href=\"/openapi.json\">OpenAPI schema (JSON)</a></li>"
        "</ul>"
        "<p>Interactive Swagger UI is intentionally disabled: it loads CDN "
        "scripts that this service's Content-Security-Policy blocks.</p>"
        "</body></html>"
    )


@app.get("/redoc", include_in_schema=False)
def api_redoc() -> HTMLResponse:
    return api_docs()


@app.get("/manifest.webmanifest", include_in_schema=False)
def manifest() -> FileResponse:
    return FileResponse(STATIC_DIR / "manifest.webmanifest", media_type="application/manifest+json")


@app.get("/sw.js", include_in_schema=False)
def service_worker() -> FileResponse:
    # Root path so the worker controls the whole app scope.
    return FileResponse(STATIC_DIR / "sw.js", media_type="application/javascript",
                        headers={"Cache-Control": "no-store", "Service-Worker-Allowed": "/"})


if STATIC_DIR.is_dir():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/legacy", include_in_schema=False)
def serve_legacy_spa() -> FileResponse:
    """Legacy vanilla SPA, clearly labelled; React is production when built."""
    return FileResponse(
        STATIC_DIR / "index.html",
        headers={"X-FeasibleWeek-UI": "legacy", "Cache-Control": "no-store"},
    )


@app.get("/assets/{asset_path:path}", include_in_schema=False)
def serve_react_asset(asset_path: str) -> FileResponse:
    """Serve Vite hashed assets same-origin; traversal-safe."""
    assets_root = (_dist_dir() / "assets").resolve()
    target = (assets_root / asset_path).resolve()
    if assets_root not in target.parents or not target.is_file():
        raise HTTPException(status_code=404, detail="Not Found")
    return FileResponse(
        target,
        headers={
            "X-FeasibleWeek-UI": "react",
            "Cache-Control": "public, max-age=31536000, immutable",
        },
    )


# SPA fallback LAST: API routes above take precedence. Unknown /api/* stays
# JSON 404 (never HTML), asset-like paths 404, other GET paths serve the
# React shell when dist/ exists, else legacy shell only at /.
@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str) -> FileResponse:
    if full_path.startswith("api/") or full_path in {
        "health", "solve", "parse-notice", "demo", "methodology",
        "docs", "redoc", "openapi.json", "manifest.webmanifest", "sw.js",
    }:
        raise HTTPException(status_code=404, detail="Not Found")
    react_index = _react_index()
    if react_index is not None:
        if "." in Path(full_path).name:
            # Missing file (favicon.ico, stale hashed asset): honest 404,
            # not an HTML shell masquerading as the file.
            candidate = (_dist_dir() / full_path).resolve()
            dist_root = _dist_dir().resolve()
            if dist_root in candidate.parents and candidate.is_file():
                return FileResponse(candidate, headers={"X-FeasibleWeek-UI": "react"})
            raise HTTPException(status_code=404, detail="Not Found")
        return FileResponse(
            react_index,
            headers={"X-FeasibleWeek-UI": "react", "Cache-Control": "no-store"},
        )
    if full_path == "":
        return FileResponse(
            STATIC_DIR / "index.html",
            headers={"X-FeasibleWeek-UI": "legacy", "Cache-Control": "no-store"},
        )
    raise HTTPException(status_code=404, detail="Not Found")
