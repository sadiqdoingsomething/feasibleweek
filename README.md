# FeasibleWeek

**Deterministic Student Workload Feasibility & Repair Engine**

FeasibleWeek is a constraint-satisfaction proof and schedule repair instrument built with FastAPI and Google OR-Tools CP-SAT. It proves whether a student's assignments, fixed classes, daily focus caps, and protected sleep actually fit into 30-minute time slots—and when they do not, produces a mathematical conflict certificate and re-solved repair options.

> **Important:** FeasibleWeek is **not** an AI study planner. All scheduling, infeasibility proofs, shortfall math, repair rankings, and uncertainty bands are computed deterministically by Google OR-Tools CP-SAT. Gemini is optional and strictly limited to extracting structured JSON from pasted assignment notices under line-citation validation.

---

## Problem Statement

Students frequently overload short deadline windows without realizing that fixed classes, sleep needs, and daily focus limits leave fewer usable hours than their assignments require. Heuristic "to-do" or AI study planners either:
1. Confuse greedy packing failure with impossibility,
2. Silently erode sleep to make schedules fit, or
3. Invent unverified advice when a week is mathematically overcommitted.

FeasibleWeek treats time feasibility as an exact combinatorial proof problem.

---

## Mathematical Proof Claims

Every solve runs on discrete **30-minute slots** over the modeled horizon (`horizon_days <= 14`) and returns one of four honest states:

- **`FEASIBLE`**: CP-SAT found a valid slot assignment satisfying every task's `effort_hours`, `earliest_start`, `deadline`, `splittable`/`min_block_slots`, all `fixed_blocks`, `max_focus_hours_per_day`, and hard-protected `sleep_hours_per_night`.
- **`INFEASIBLE`**: CP-SAT proved no valid schedule exists under the modeled constraints. FeasibleWeek then extracts:
  - **Conflict Set**: Deletion-based Minimal Unsatisfiable Subset (`minimal_conflict_set`) when every deletion check resolves cleanly, or `conflict_set_unverified_minimality` if any deletion trial hits `UNKNOWN`.
  - **Bottleneck Certificate**: Exact `window_start`, `window_end`, `required_hours`, `available_hours`, and `shortfall_hours = max(0, required_hours - available_hours)` respecting sleep, fixed blocks, and daily focus caps.
  - **Ranked Repairs**: `split`, `drop_optional`, `extension_24h`, and `scope_minus_30` candidates are each patched onto a copy of the original request (sleep untouched) and re-solved with CP-SAT. Both passing and failed/partial repairs remain visible with cost disclosures and before/after summaries.
- **`UNKNOWN`**: CP-SAT reached `solver_time_limit_s` before proving feasibility or infeasibility. **Timeouts are never mislabeled `INFEASIBLE`.**
- **`INVALID`**: Structural or domain validation failed (e.g., negative effort, `deadline <= earliest_start`, `sleep_hours_per_night >= 24`, mixed naive/aware timezones).

---

## Architecture

- [`app/models.py`](app/models.py) — Pydantic v2 schemas for requests, honest solver states, certificates, ranked repairs, uncertainty bands, greedy comparisons, and cited notice fields.
- [`app/solver.py`](app/solver.py) — Deterministic OR-Tools CP-SAT engine, deletion-based MUS extractor, bottleneck certificate builder, repair re-solver, low/expected/high scenario band evaluator, Greedy EDF counterexample runner, and grounded renegotiation draft generator.
- [`app/notice_parser.py`](app/notice_parser.py) — English, Banglish, and Bangla notice parser with strict deterministic citation verification (`validate_parsed_tasks`): rejects uncited deadlines or effort estimates, keeps missing fields `null`, and requires `requires_user_confirmation=True`.
- [`app/demo_data.py`](app/demo_data.py) — Labeled **SYNTHETIC DEMO DATA** modeling a SUST (Sylhet) CSE week and a Greedy-vs-CP-SAT counterexample.
- [`app/main.py`](app/main.py) — FastAPI service (`GET /health`, `POST /solve`, `POST /parse-notice`, `GET /demo`) with security headers, restrictive `ALLOWED_ORIGINS` CORS, and single-page static frontend.
- [`app/static/`](app/static/) — Accessible one-screen Academic Ledger SPA built directly from [`DESIGN.md`](DESIGN.md) tokens.

---

## AI Disclosure

- **Manual and demo modes work 100% with AI off** (`GEMINI_API_KEY` unset).
- When `GEMINI_API_KEY` is configured in host environment settings and the user enables notice AI extraction, Gemini is used solely to propose JSON fields citing exact 0-based line indices and verbatim line text.
- Every Gemini response passes through the same deterministic validator that rejects any uncited `deadline` or `effort_hours`.
- Secrets are never committed, logged, or returned in API responses.

---

## Local Run & Test

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Run full test suite
pytest -v

# Start local server (AI off by default)
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/`.

### Render / Docker Deployment

The included [`Dockerfile`](Dockerfile) targets `python:3.12-slim`, runs as non-root `appuser`, binds `${PORT:-8000}`, and includes a `/health` `HEALTHCHECK`. Set any optional environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS`) in Render's dashboard environment settings rather than `.env` files.

---

## Synthetic Demo Data

Built-in demo presets (`sust_crunch_week`, `greedy_counterexample`, and sample English/Banglish/Bangla notices) are **synthetic** scenarios created solely to demonstrate infeasibility certificates, sleep protection, live repairs, and greedy failure modes.

---

## Honest Limitations

1. **30-minute discretization**: Tasks are rounded up to 30-minute slots (`ceil(effort_hours * 2)`), and slot boundaries align with `start_datetime`.
2. **Modeled horizon & inputs**: Feasibility proofs apply strictly to the declared `horizon_days` (1–14), tasks (max 50), fixed blocks (max 100), and self-reported effort estimates.
3. **Single-intervention repairs**: Built-in repair buttons evaluate single-task interventions (`split`, `drop_optional`, `extension_24h`, `scope_minus_30`); severe multi-task deficits may require combining multiple repairs manually.
4. **Offline deterministic notice parser**: Without Gemini enabled, free-form prose outside common English/Banglish/Bangla patterns leaves unparsed fields as `null` for manual completion.
