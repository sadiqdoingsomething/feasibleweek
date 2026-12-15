# FeasibleWeek

[![CI](https://github.com/sadiqdoingsomething/feasibleweek/actions/workflows/ci.yml/badge.svg)](https://github.com/sadiqdoingsomething/feasibleweek/actions/workflows/ci.yml)
![Python 3.12](https://img.shields.io/badge/python-3.12-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-CP--SAT-0F4C3A)
![Tests](https://img.shields.io/badge/tests-309%20passing-brightgreen)
![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)

**Live demo:** https://feasibleweek.onrender.com · **API help:** https://feasibleweek.onrender.com/docs

**Can you actually finish this week — without cutting sleep?** FeasibleWeek checks whether a student's supplied assignments, fixed classes, daily focus cap, and protected sleep fit under an explicit 30-minute model. If they do not fit, it shows the exact shortfall, the tasks that clash, and ranked tested single-step fixes, each re-solved before being offered. English/বাংলা UI, AI-off by default — 309 tests passing in the local suite (CI runs the same suite on every push; the live deploy can lag local rounds until redeployed).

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

# Run full test suite (309 tests)
pytest -q
node --check app/static/app.js
node --check app/static/sw.js

# Frontend (separate count): 34 Vitest tests
npm install
npm test
npm run lint
npm run build

# Build React UI, then start local server (AI off by default)
npm run build
uvicorn app.main:app --host 127.0.0.1 --port 8000
# Without dist/, / serves the legacy SPA (also at /legacy)
```

Open `http://127.0.0.1:8000/`. The 309 tests are the local suite result; GitHub Actions CI runs the same suite on push (badge above shows the last pushed commit, which may lag local-only rounds).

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

## Changelog

Development rounds, newest last. Full evidence in [`TEST_EVIDENCE.md`](TEST_EVIDENCE.md).

Round 5: guided 60-second demo, “Something changed” disruption recovery, `.ics` import, and installable PWA shell (manifest + service worker; solve/parse POSTs are never cached).

Round 6: Bangla কাল word-boundary fix (সকাল/বিকাল are times of day, not tomorrow), greedy daily-cap across split runs, `[hidden]` CSS precedence, invalid persisted-state discard, feasibility-first solve with bounded optimization slice, aggregate-capacity precheck, year bounds (2020–2100), version/commit in `/health` and page footer, bounded solve/parse concurrency (503 + `Retry-After` when busy), semantic cited-value validation for Gemini output, effort always rounded up to the next 30 minutes, and repair horizon validation.

Round 9: DeepSeek + UI/UX fixes — ICS floating wall-time export and TZID/all-day import, parser negative/range/word effort and title bounds, certificate capacity-basis/model-assumption disclosure, anchoring gap preservation, Bangla guided tour and aria-labels, stale-solve abort, unified numeric bounds, PNG/maskable PWA icons, 44px touch targets, near-opaque glass contrast, deterministic prebaked first load (saved week opt-in), and progressive disclosure. Evidence: [`TEST_EVIDENCE.md`](TEST_EVIDENCE.md).

Round 10: startup UI/UX + Light/Dark/System theme toggle (saved, Bangla labels, floating glass in both themes, no-flash head bootstrap), mixed non-splittable certificate capacity (break rule kept, exempt only as that one commitment), overlapping fixed-block warnings with both titles in the grid, undo snapshot preserving pre-repair edits, ICS RRULE expansion (DAILY/WEEKLY/MONTHLY/YEARLY, INTERVAL/COUNT/UNTIL/BYDAY/BYMONTHDAY, EXDATE, RECURRENCE-ID overrides, duplicate skip, unsupported-rule notice), and context-switch cost in the optimizer (block-start penalty, focus_blocks/context_switches telemetry). Version 0.4.0.

Round 11 (Claude): best-effort partial plan + per-day slack for infeasible weeks, full Bangla client templates (`i18n.js`), Gemini prompt-injection fence + timeout, `/demo` rate limiting, production-hidden `/docs`, commit `dev` fallback, dark-theme token completeness, service-worker shell v8. Evidence: [`TEST_EVIDENCE.md`](TEST_EVIDENCE.md).

Round 12: screenshot overlap/label/font fix — verdict pill is now a bottom dock (never over proof/grid), grid labels title-first with time only on tall blocks, lane layout for truly overlapping blocks, break markers never over fixed classes, one clean sans family (no serif/mono UI), calmer header with secondary actions in a More menu, service-worker shell v9.

Round 22: formal feasibility predicate on first paint (EN/বাংলা, out-of-scope stated), progressive-disclosure Methodology & benchmarks panel (lazy `GET /methodology`: solver contract, benchmark fixtures with placed+unplaced=modeled invariant, versioned golden-v1 parser evaluation — 22 EN/Bangla/Banglish cases, per-field precision/recall, citation-valid and confirmation rates, known misses published), parser month-name/ordinal dates + `Optional: no`, SW v19. Evidence: [`TEST_EVIDENCE.md`](TEST_EVIDENCE.md).

Round 23: first-viewport declutter — pitch hero, import/export, and sensitivity pills removed from the verdict card (verdict + shortfall + Apply best fix in one card; import/export re-homed to a utility row; sensitivity behind a disclosure in the proof panel), legend cut to 3 items, empty days de-emphasized with a plain note, simple-plan caption one plain line (detail in Methodology), main-flow jargon removed (`available_hours`, CP-SAT wording), partial blocks muted instead of alarm-red, visible parser-eval proof line + Print receipt, 45-second guided demo (verdict → apply best fix → feasible week → Bangla notice → print receipt, state restored on exit), README story-first with reconciled counts, SW v20. Local only, not pushed/deployed; not screenshot-verified.

Round 24: polished React merge — RevealWindow reversible scroll pop-up glass windows, GuidedDemoBar, MethodologyAndProof, PrintableReceipt, `/api/*` aliases, labelled non-authoritative browser fallback, 13 Vitest tests. Local only at that point; React production serving was still pending.

Round 25: one-stack production path — Dockerfile multi-stage builds React, FastAPI serves `dist/` same-origin with SPA fallback and API precedence, legacy SPA at `/legacy` (fallback shell when no build), visible Solver source indicator EN/বাংলা, fallback parity golden tests, external fonts removed for strict CSP, CI runs frontend test/lint/build. Local only, not pushed/deployed; screenshot/browser matrix still required before claiming the deployed score.

Round 26: sticky header wraps/collapses at 360–1024px (nav only ≥1180px, 44px targets, anchor scroll-margin), guided-demo buttons wrap with 44px targets, and Apply-best-fix keeps the previous CP-SAT source with a pending “Re-checking with CP-SAT…” label (EN/বাংলা) during the backend re-solve — the offline fallback badge appears only after actual backend failure. Local only, not pushed/deployed.
