"""FastAPI application for FeasibleWeek deterministic workload feasibility engine."""

from __future__ import annotations

import os, time
from collections import defaultdict, deque
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.demo_data import get_demo_bundle
from app.models import (
    ParseNoticeRequest,
    ParseNoticeResponse,
    SolveRequest,
    SolveResponse,
    SolverStatus,
)
from app.notice_parser import parse_assignment_notice
from app.solver import solve_workload

load_dotenv()

STATIC_DIR = Path(__file__).resolve().parent / "static"


def _allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "").strip()
    if not raw:
        return ["http://localhost:8000", "http://127.0.0.1:8000"]
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


app = FastAPI(
    title="FeasibleWeek",
    description="Deterministic student workload feasibility proof and repair engine.",
    version="0.2.0",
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
    if request.url.path in ("/solve", "/parse-notice"):
        now = time.monotonic()
        _prune_hits(now)
        q = _hits[(request.client.host if request.client else "?", request.url.path)]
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
        "default-src 'self'; script-src 'self'; style-src 'self'; "
        "img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'"
    )
    if request.url.path in ("/solve", "/parse-notice"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def handle_validation_error(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Return honest INVALID / validation failure payload on malformed inputs."""
    errs = [
        f"{'.'.join(str(p) for p in err.get('loc', []))}: {err.get('msg', 'invalid')}"
        for err in exc.errors()
    ]
    if request.url.path == "/parse-notice":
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
        verdict_headline="INVALID — Request schema validation failed",
        verdict_detail="Input JSON failed structural type or field validation.",
        validation_errors=errs,
    )
    return JSONResponse(
        status_code=422,
        content=payload_solve.model_dump(mode="json"),
    )


@app.get("/health")
def health() -> dict[str, object]:
    """Read-only health check; never exposes secret values."""
    ai_configured = bool(os.getenv("GEMINI_API_KEY", "").strip())
    return {
        "status": "ok",
        "service": "FeasibleWeek",
        "solver": "ortools-cpsat",
        "ai_configured": ai_configured,
        "ai_study_planner": False,
    }


@app.post("/solve", response_model=SolveResponse)
def solve_endpoint(req: SolveRequest) -> JSONResponse:
    """Run deterministic CP-SAT solver and return honest proof + repairs."""
    result = solve_workload(req)
    http_status = 422 if result.status == SolverStatus.INVALID else 200
    return JSONResponse(
        status_code=http_status,
        content=result.model_dump(mode="json"),
    )


@app.post("/parse-notice", response_model=ParseNoticeResponse)
def parse_notice_endpoint(req: ParseNoticeRequest) -> JSONResponse:
    """Parse pasted assignment notice with strict line-citation verification."""
    result = parse_assignment_notice(req)
    http_status = 200 if result.valid else 422
    return JSONResponse(
        status_code=http_status,
        content=result.model_dump(mode="json"),
    )


@app.get("/demo")
def demo_endpoint() -> dict[str, object]:
    """Return synthetic labeled SUST demo scenarios (works 100% with AI off)."""
    return get_demo_bundle()


if STATIC_DIR.is_dir():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

    @app.get("/", include_in_schema=False)
    def serve_spa() -> FileResponse:
        return FileResponse(STATIC_DIR / "index.html")
