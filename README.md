# FeasibleWeek

[![CI](https://github.com/sadiqdoingsomething/feasibleweek/actions/workflows/ci.yml/badge.svg)](https://github.com/sadiqdoingsomething/feasibleweek/actions/workflows/ci.yml)
![Python 3.12](https://img.shields.io/badge/python-3.12-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-CP--SAT-0F4C3A)
![Tests](https://img.shields.io/badge/tests-315%20passing-brightgreen)
![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)

**Live demo:** https://feasibleweek.onrender.com · **API help:** https://feasibleweek.onrender.com/docs

**Can you actually finish this week — without cutting sleep?** FeasibleWeek checks whether a student's supplied assignments, fixed classes, daily focus cap, and protected sleep fit under an explicit 30-minute model. If they do not fit, it shows the exact shortfall, the tasks that clash, and ranked tested single-step fixes, each re-solved before being offered. English/বাংলা UI, AI-off by default — 315 tests passing in the local suite (CI runs the same suite on every push; the live deploy can lag local rounds until redeployed).

FeasibleWeek is **not** an AI study planner. Scheduling, infeasibility checks, shortfall math, repair ranking, and uncertainty bands are computed deterministically with Google OR-Tools CP-SAT. Gemini is optional and only extracts structured fields from pasted notices under line-citation validation.

## Problem

Students overload short deadline windows without seeing that classes, sleep, and daily focus limits leave fewer usable hours than assignments require. To-do lists and AI planners fill a calendar and hope: they confuse greedy packing failure with impossibility, silently erode sleep, or invent advice when a week is overcommitted. FeasibleWeek treats feasibility as an exact question over a declared model — not a guarantee about real life, where effort estimates vary.

## 45-second demo

1. Open the app: the synthetic crunch week loads pre-solved. The verdict comes first — **"This week doesn't fit — short by 5.0 hours"** — with sleep protected.
2. Click **Apply best fix** in the verdict card. Every fix was re-solved before being offered; the week turns feasible and sleep never moves. Undo restores your exact previous week.
3. Look at the week grid: sleep (compressed, still protected), classes, and focus work, with deadline chips above the grid.
4. Paste a Bangla, Banglish, or English class notice. Every extracted field cites its source line; nothing is added until you confirm.
5. Open **Methodology & benchmarks** for the solver contract and parser evaluation, or **Print receipt** for a one-page verdict + fixes + week summary.

## Proof

- **Formal predicate, on first paint:** feasible means every selected task (mandatory and optional; optional hours count while selected and may be dropped as a repair) fits in 30-minute slots before its deadline, outside sleep and classes, under the daily focus cap and break rule. Commute, meals, and energy count only as fixed blocks you add.
- **Honest states:** `FEASIBLE` (a valid schedule exists), `INFEASIBLE` (proved none exists under the model, with a bottleneck certificate: required vs available vs shortfall in the busy window, plus a deletion-minimal clash set when every deletion check resolves), `UNKNOWN` (solver timed out — never relabeled infeasible), `INVALID` (fields failed validation).
- **Parser eval:** 22 English/Bangla/Banglish golden cases (`golden-v1`), per-field precision/recall published in Methodology — deadline/optional/earliest 1.0/1.0, effort precision 1.0 recall 0.952, 1 known miss (`en-couple-hours-hard`, "a couple of hours") published rather than tuned away. Fixture limits are stated; this is not a real-world accuracy claim.
- **Accounting invariant:** placed + unplaced = modeled effort (demo: 19.0 + 5.0 = 24.0h) while the busy-window certificate reads 20.0 required / 15.0 available / 5.0 shortfall — both views are explained in Methodology.
- **Benchmarks:** three fixtures (crunch infeasible, greedy-counterexample feasible, light feasible) solved through the production path in `GET /methodology`, with single-warm-run timings labelled as such (not p50/p95, not cold-start).

## Pilot status (honest)

No student pilot has been run yet: every demo week above is synthetic and labelled as such, and no outcome, adoption, or wellbeing claim is made. The next evidence step is a small consented pilot (5–8 students, real anonymized weeks, verdict comprehension + action taken + one consented quote); until then, Impact evidence is the problem analysis and methodology above, not user data.

## Architecture — one stack, single solver truth

Production is one stack served same-origin by FastAPI: the React build (`dist/`, built by the Dockerfile frontend stage or `npm run build`) is the UI at `/`, calling `/api/*` on the same origin; Python OR-Tools CP-SAT is the single solver truth. The browser estimator is only a labelled offline fallback, and the UI always shows a visible **Solver source** indicator (EN/বাংলা): CP-SAT backend, pre-solved CP-SAT demo snapshot, or offline fallback estimate (not CP-SAT) — never a silent substitution. The legacy vanilla SPA remains at `/legacy`, clearly labelled, and is the fallback shell when no React build exists (local tests).


- [`app/models.py`](app/models.py) — Pydantic v2 schemas for requests, honest solver states, certificates, ranked repairs, uncertainty bands, greedy comparisons, and cited notice fields.
- [`app/solver.py`](app/solver.py) — Deterministic OR-Tools CP-SAT engine, deletion-based MUS extractor, bottleneck certificate builder, repair re-solver, low/expected/high scenario band evaluator, Greedy EDF counterexample runner, and grounded renegotiation draft generator.
- [`app/notice_parser.py`](app/notice_parser.py) — English, Banglish, and Bangla notice parser with strict deterministic citation verification (`validate_parsed_tasks`): rejects uncited deadlines or effort estimates, keeps missing fields `null`, and requires `requires_user_confirmation=True`.
- [`app/demo_data.py`](app/demo_data.py) — Labeled **SYNTHETIC DEMO DATA** modeling a SUST (Sylhet) CSE week and a Greedy-vs-CP-SAT counterexample.
- [`app/main.py`](app/main.py) — FastAPI service (`GET /health`, `POST /solve`, `POST /parse-notice`, `GET /demo`, self-contained `GET /docs`, `GET /openapi.json`) with security headers/CSP, rate + body limits, restrictive `ALLOWED_ORIGINS` CORS, and single-page static frontend.
- [`app/static/`](app/static/) — Legacy vanilla SPA (see [`DESIGN.md`](DESIGN.md)), served at `/legacy` and as the no-build fallback shell; also holds the pre-solved CP-SAT demo fixture and PWA assets.
- [`src/`](src/) — Production React 19/Vite/Tailwind 4 frontend (RevealWindow scroll pop-up glass windows, GuidedDemoBar, MethodologyAndProof, PrintableReceipt, visible Solver source indicator EN/বাংলা). The Dockerfile builds it (`npm ci && npm run build`) and FastAPI serves `dist/` same-origin with SPA fallback; `/api/*` routes take precedence and unknown `/api/*` stays JSON 404. Fallback parity golden tests pin the offline estimator to the CP-SAT demo verdicts while tagging it non-authoritative.

---

## AI Disclosure

- **Manual and demo modes work 100% with AI off** (`GEMINI_API_KEY` unset).
- AI extraction is **off by default**: it runs only when the operator sets `ALLOW_AI_NOTICE_EXTRACTION=true` **and** configures `GEMINI_API_KEY` in host environment settings and the user enables notice AI extraction. A key alone never enables it; Gemini is used solely to propose JSON fields citing exact 0-based line indices and verbatim line text.
- Every Gemini response passes through the same deterministic validator that rejects any uncited `deadline` or `effort_hours`.
- Secrets are never committed, logged, or returned in API responses.

---

## Local run & test

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Run full test suite (315 tests)
pytest -q
node --check app/static/app.js
node --check app/static/sw.js

# Frontend (separate count): 40 Vitest tests
npm install
npm test
npm run lint
npm run build

# Build React UI, then start local server (AI off by default)
npm run build
uvicorn app.main:app --host 127.0.0.1 --port 8000
# Without dist/, / serves the legacy SPA (also at /legacy)
```

Open `http://127.0.0.1:8000/`. The 315 tests are the local suite result; GitHub Actions CI runs the same suite on push (badge above shows the last pushed commit, which may lag local-only rounds).

### Render / Docker Deployment

The included [`Dockerfile`](Dockerfile) is multi-stage: Node 20 builds the React frontend, then `python:3.12-slim` serves API + `dist/` same-origin as non-root `appuser`, binds `${PORT:-8000}`, and includes a `/health` `HEALTHCHECK` (`/health` also reports `"ui": "react"` or `"legacy"`). Set any optional environment variables (`ALLOW_AI_NOTICE_EXTRACTION` default `false`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `ALLOWED_ORIGINS`, `GIT_COMMIT` (shown in `/health` and the footer, default `dev`), `APP_ENV=production` (hides `/docs` and `/redoc`), `MAX_CONCURRENT_SOLVES`, `GEMINI_TIMEOUT_S` (default 8, max 20), `TRUST_PROXY` default `false` — set `true` only behind a trusted proxy such as Render so rate limiting uses `X-Forwarded-For`) in Render's dashboard environment settings rather than `.env` files.

---

## Synthetic demo data

Built-in presets (`sust_crunch_week`, `greedy_counterexample`, sample English/Banglish/Bangla notices) are **synthetic** scenarios demonstrating infeasibility certificates, sleep protection, live repairs, and greedy failure. They are labelled synthetic in the UI and are not real student data.

## Honest limitations

1. **30-minute discretization**: Tasks are rounded up to 30-minute slots (`ceil(effort_hours * 2)`), and slot boundaries align with `start_datetime`.
2. **Modeled horizon & inputs**: Feasibility results apply strictly to the declared `horizon_days` (1–14), tasks (max 50), fixed blocks (max 100), supported years (2020–2100), and self-reported effort estimates.
3. **Single-intervention repairs**: Built-in repair buttons evaluate single-task interventions (`split`, `drop_optional`, `extension_24h`, `scope_minus_30`); severe multi-task deficits may require combining multiple repairs manually.
4. **Offline deterministic notice parser**: The parser recognizes selected English/Banglish/Bangla notice patterns; free-form prose outside those patterns leaves unparsed fields as `null` for manual completion. Extracted fields always require user confirmation, and cited values are semantically validated against their source lines.

5. **Notice dates anchor to the displayed week**: relative dates ("tomorrow", "porshu", "পরশু") are read against the scenario week's start, and out-of-week dates shift by whole days into the week — always shown in the confirmation panel before anything is added.

## Development notes

Built iteratively during Ryze Hacks 2026 with deterministic solver tests, Bangla parser evaluation, security hardening, guided demo, week navigation, and judge-audit fixes. Full test evidence is in [`TEST_EVIDENCE.md`](TEST_EVIDENCE.md).
