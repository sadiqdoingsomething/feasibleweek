# FeasibleWeek

[![CI](https://github.com/sadiqdoingsomething/feasibleweek/actions/workflows/ci.yml/badge.svg)](https://github.com/sadiqdoingsomething/feasibleweek/actions/workflows/ci.yml)
![Python 3.12](https://img.shields.io/badge/python-3.12-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-CP--SAT-0F4C3A)
![Tests](https://img.shields.io/badge/tests-230%20passing-brightgreen)
![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)

**Live demo:** https://feasibleweek.onrender.com · **API help:** https://feasibleweek.onrender.com/docs

**Deterministic Student Workload Feasibility & Repair Engine** — 230 tests passing, AI-off by default, English/বাংলা UI.

FeasibleWeek is a constraint-satisfaction and schedule-repair instrument built with FastAPI and Google OR-Tools CP-SAT. It checks whether a student's supplied assignments, fixed classes, daily focus caps, and protected sleep fit under an explicit 30-minute slot model—and when they do not, produces a conflict certificate and ranked tested single-step repair options (each re-solved).

> **Important:** FeasibleWeek is **not** an AI study planner. All scheduling, modeled infeasibility checks, shortfall math, repair rankings, and uncertainty bands are computed deterministically by Google OR-Tools CP-SAT. Gemini is optional and strictly limited to extracting structured JSON from pasted assignment notices under line-citation validation.

---

## Problem Statement

Students frequently overload short deadline windows without realizing that fixed classes, sleep needs, and daily focus limits leave fewer usable hours than their assignments require. Heuristic "to-do" or AI study planners either:
1. Confuse greedy packing failure with impossibility,
2. Silently erode sleep to make schedules fit, or
3. Invent unverified advice when a week is mathematically overcommitted.

FeasibleWeek treats time feasibility as an exact combinatorial problem over the declared model — not as a guarantee about real life, where effort estimates and interruptions vary.

---

## What the Solver States Mean

Every solve runs on discrete **30-minute slots** over the modeled horizon (`horizon_days <= 14`) and returns one of four honest states:

- **`FEASIBLE`**: CP-SAT found a valid slot assignment satisfying every task's `effort_hours`, `earliest_start`, `deadline`, `splittable`/`min_block_slots`, all `fixed_blocks`, `max_focus_hours_per_day`, a break after every `max_contiguous_focus_hours` (default 3h; a single longer non-splittable lab/exam is exempt), and hard-protected `sleep_hours_per_night` (minimum 6h). Mixed timezone-aware/naive inputs are normalized into the scenario frame instead of rejected.
- **`INFEASIBLE`**: CP-SAT proved no valid schedule exists under the modeled constraints. FeasibleWeek then extracts:
  - **Conflict Set**: A deletion-minimal conflict subset (`minimal_conflict_set`) only when every deletion check resolves cleanly; otherwise `conflict_set_unverified_minimality`.
  - **Bottleneck Certificate**: Exact `window_start`, `window_end`, `required_hours`, `available_hours`, and `shortfall_hours = max(0, required_hours - available_hours)` respecting sleep, fixed blocks, and daily focus caps.
  - **Ranked Repairs**: `split`, `drop_optional`, `extension_24h`, and `scope_minus_30` candidates are each patched onto a copy of the original request (sleep untouched), validated inside the modeled horizon, and re-solved with CP-SAT. They are ranked by a disclosed disruption-cost heuristic — tested single-step repairs, not a proven global minimum. Both passing and failed/partial repairs remain visible with cost disclosures and before/after summaries.
- **`UNKNOWN`**: CP-SAT reached `solver_time_limit_s` before proving feasibility or infeasibility. **Timeouts are never mislabeled `INFEASIBLE`.**
- **`INVALID`**: Structural or domain validation failed (e.g., negative effort, `deadline <= earliest_start`, `sleep_hours_per_night >= 24`, mixed naive/aware timezones).

---

## Architecture

- [`app/models.py`](app/models.py) — Pydantic v2 schemas for requests, honest solver states, certificates, ranked repairs, uncertainty bands, greedy comparisons, and cited notice fields.
- [`app/solver.py`](app/solver.py) — Deterministic OR-Tools CP-SAT engine, deletion-based MUS extractor, bottleneck certificate builder, repair re-solver, low/expected/high scenario band evaluator, Greedy EDF counterexample runner, and grounded renegotiation draft generator.
- [`app/notice_parser.py`](app/notice_parser.py) — English, Banglish, and Bangla notice parser with strict deterministic citation verification (`validate_parsed_tasks`): rejects uncited deadlines or effort estimates, keeps missing fields `null`, and requires `requires_user_confirmation=True`.
- [`app/demo_data.py`](app/demo_data.py) — Labeled **SYNTHETIC DEMO DATA** modeling a SUST (Sylhet) CSE week and a Greedy-vs-CP-SAT counterexample.
- [`app/main.py`](app/main.py) — FastAPI service (`GET /health`, `POST /solve`, `POST /parse-notice`, `GET /demo`, self-contained `GET /docs`, `GET /openapi.json`) with security headers/CSP, rate + body limits, restrictive `ALLOWED_ORIGINS` CORS, and single-page static frontend.
- [`app/static/`](app/static/) — Glossy-glass, verdict-first SPA (see [`DESIGN.md`](DESIGN.md)): reversible scroll animation, English/বাংলা toggle, fixed-block & task editing, cited notice confirmation with scenario date anchoring, Markdown/ICS export.

---

## AI Disclosure

- **Manual and demo modes work 100% with AI off** (`GEMINI_API_KEY` unset).
- AI extraction is **off by default**: it runs only when the operator sets `ALLOW_AI_NOTICE_EXTRACTION=true` **and** configures `GEMINI_API_KEY` in host environment settings and the user enables notice AI extraction. A key alone never enables it; Gemini is used solely to propose JSON fields citing exact 0-based line indices and verbatim line text.
- Every Gemini response passes through the same deterministic validator that rejects any uncited `deadline` or `effort_hours`.
- Secrets are never committed, logged, or returned in API responses.

---

## Local Run & Test

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Run full test suite (230 tests)
pytest -q
node --check app/static/app.js

# Start local server (AI off by default)
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/`.

### Render / Docker Deployment

The included [`Dockerfile`](Dockerfile) targets `python:3.12-slim`, runs as non-root `appuser`, binds `${PORT:-8000}`, and includes a `/health` `HEALTHCHECK`. Set any optional environment variables (`ALLOW_AI_NOTICE_EXTRACTION` default `false`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS`, `GIT_COMMIT` (shown in `/health` and the footer, default `dev`), `APP_ENV=production` (hides `/docs` and `/redoc`), `MAX_CONCURRENT_SOLVES`, `GEMINI_TIMEOUT_S` (default 8, max 20), `TRUST_PROXY` default `false` — set `true` only behind a trusted proxy such as Render so rate limiting uses `X-Forwarded-For`) in Render's dashboard environment settings rather than `.env` files.

---

## Synthetic Demo Data

Built-in demo presets (`sust_crunch_week`, `greedy_counterexample`, and sample English/Banglish/Bangla notices) are **synthetic** scenarios created solely to demonstrate infeasibility certificates, sleep protection, live repairs, and greedy failure modes.

---

## 90-second demo

1. Open the app (system theme is applied before first paint; toggle System / Light / Dark in the header). The pre-solved crunch week loads first.
2. Read the verdict banner: **"This week doesn't fit — short by X hours"**, with the sleep-protected note. The verdict is the first thing on screen and announced to screen readers.
3. Open **Why this week cannot fit**: required vs available hours, the clash set, and the capacity basis.
4. Look at the grid: sleep (dashed), classes (dotted) and focus work (solid, thick edge) stay distinguishable in both themes; **hatched red work is the best-effort partial plan**, and the bar under the verdict shows hours placed vs unplaced (optional work goes unplaced first).
5. Apply the top ranked fix. Every fix was re-solved; the week turns green and the per-day **free focus time** strip appears.
6. Switch to বাংলা: verdict, certificate, sensitivity band, grid labels, dates and numerals all switch; backend English stays inside Technical details.
7. Click **See simple plan fail** to compare against Earliest-Deadline-First, then paste a Bangla/Banglish notice to see line-cited extraction.

## Measured results

| Metric | Before | After |
|---|---|---|
| Audit score (reviewer rubric) | 61 | 72 |
| Fix #1 repair evaluation | 2.03 s | 0.27 s |
| N8 worst-case solve | 8.19 s | 0.048 s |

Figures are the maintainer's recorded benchmark runs; the "Audit score" row is the reviewer rubric figure supplied with the round-11 brief.

(Plain-text form: 61 → 72, 2.03 s → 0.27 s, 8.19 s → 0.048 s.)

## Honest Limitations

1. **30-minute discretization**: Tasks are rounded up to 30-minute slots (`ceil(effort_hours * 2)`), and slot boundaries align with `start_datetime`.
2. **Modeled horizon & inputs**: Feasibility results apply strictly to the declared `horizon_days` (1–14), tasks (max 50), fixed blocks (max 100), supported years (2020–2100), and self-reported effort estimates.
3. **Single-intervention repairs**: Built-in repair buttons evaluate single-task interventions (`split`, `drop_optional`, `extension_24h`, `scope_minus_30`); severe multi-task deficits may require combining multiple repairs manually.
4. **Offline deterministic notice parser**: The parser recognizes selected English/Banglish/Bangla notice patterns; free-form prose outside those patterns leaves unparsed fields as `null` for manual completion. Extracted fields always require user confirmation, and cited values are semantically validated against their source lines.

5. **Notice dates anchor to the displayed week**: relative dates ("tomorrow", "porshu", "পরশু") are read against the scenario week's start, and out-of-week dates shift by whole days into the week — always shown in the confirmation panel before anything is added.


Round 5: guided 60-second demo, “Something changed” disruption recovery, `.ics` import, and installable PWA shell (manifest + service worker; solve/parse POSTs are never cached).

Round 6: Bangla কাল word-boundary fix (সকাল/বিকাল are times of day, not tomorrow), greedy daily-cap across split runs, `[hidden]` CSS precedence, invalid persisted-state discard, feasibility-first solve with bounded optimization slice, aggregate-capacity precheck, year bounds (2020–2100), version/commit in `/health` and page footer, bounded solve/parse concurrency (503 + `Retry-After` when busy), semantic cited-value validation for Gemini output, effort always rounded up to the next 30 minutes, and repair horizon validation.

Round 9: DeepSeek + UI/UX fixes — ICS floating wall-time export and TZID/all-day import, parser negative/range/word effort and title bounds, certificate capacity-basis/model-assumption disclosure, anchoring gap preservation, Bangla guided tour and aria-labels, stale-solve abort, unified numeric bounds, PNG/maskable PWA icons, 44px touch targets, near-opaque glass contrast, deterministic prebaked first load (saved week opt-in), and progressive disclosure. Evidence: [`TEST_EVIDENCE.md`](TEST_EVIDENCE.md).

Round 10: startup UI/UX + Light/Dark/System theme toggle (saved, Bangla labels, floating glass in both themes, no-flash head bootstrap), mixed non-splittable certificate capacity (break rule kept, exempt only as that one commitment), overlapping fixed-block warnings with both titles in the grid, undo snapshot preserving pre-repair edits, ICS RRULE expansion (DAILY/WEEKLY/MONTHLY/YEARLY, INTERVAL/COUNT/UNTIL/BYDAY/BYMONTHDAY, EXDATE, RECURRENCE-ID overrides, duplicate skip, unsupported-rule notice), and context-switch cost in the optimizer (block-start penalty, focus_blocks/context_switches telemetry). Version 0.4.0.

Round 11 (Claude): best-effort partial plan + per-day slack for infeasible weeks, full Bangla client templates (`i18n.js`), Gemini prompt-injection fence + timeout, `/demo` rate limiting, production-hidden `/docs`, commit `dev` fallback, dark-theme token completeness, service-worker shell v8. Evidence: [`TEST_EVIDENCE.md`](TEST_EVIDENCE.md).

Round 12: screenshot overlap/label/font fix — verdict pill is now a bottom dock (never over proof/grid), grid labels title-first with time only on tall blocks, lane layout for truly overlapping blocks, break markers never over fixed classes, one clean sans family (no serif/mono UI), calmer header with secondary actions in a More menu, service-worker shell v9.
