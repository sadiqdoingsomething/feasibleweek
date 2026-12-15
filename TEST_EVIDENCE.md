# FeasibleWeek — Test Evidence

Reproducible checks (run from the repository root):

```bash
python -m pytest -q
node --check app/static/app.js
node --check app/static/sw.js
node --check app/static/theme.js
node --check app/static/i18n.js
```

## Round 9 (DeepSeek + UI/UX audit)

Covered by `tests/test_round9.py`:

- Parser: negative effort rejected, effort ranges use the high end,
  word effort ("half an hour" / "an hour"), "1 hour 30" = 1.5h,
  deadline line never becomes the title, titles bounded to 160 chars.
- Bounds unified: `BOUNDS` in `app/models.py` mirrors solver validation,
  SPA `BOUNDS`, and HTML input min/max (focus 0.5–16h, effort ≤168h).
- Certificate disclosure: `capacity_basis` + `model_assumptions`
  (30-minute slots, sleep never cut, minimality proven or explicitly
  not proven) rendered in the proof panel and Markdown export.
- Anchoring: earliest→deadline gap measured before the whole-day shift
  and preserved; anchored dates shown with original → anchored detail.
- Stale solve: `AbortController` + sequence guard; superseded solves
  are aborted and late responses ignored.
- ICS: export uses floating wall time (09:00 stays 09:00) with RFC 5545
  line folding; import handles `TZID`, all-day events, `DURATION`
  (weeks/days/time), and escaped text; outside-week blocks reported.
- Bangla tour steps, tour buttons/timer, and aria-labels localize.
- Deterministic first load: pre-solved crunch week first for every
  visitor; saved week is opt-in via "Restore my saved week"; prebaked
  `demo-fallback.json` (dates shifted client-side) covers cold/offline.
- Progressive disclosure: schedule/tasks/evidence Show/Hide toggles
  (`aria-expanded`/`aria-controls`), collapsed by default on mobile.
- PWA: PNG 192/512 `any` + 512 `maskable` icons, apple-touch-icon,
  service-worker shell cache v6.
- Touch targets ≥44px; glass contrast ≥4.5:1 for muted ink over the
  strongest background tint, `prefers-contrast` solid fallback.

Result (local, Round 9): **105 passed** (`pytest -q`), `node --check`
clean for `app.js` and `sw.js`, smoke 200 for `/`, `/health`, `/demo`,
`/docs`, manifest, service worker, fallback demo, and PNG icons.

## Round 10 (startup UI/UX + theme + ChatGPT P1s)

Covered by `tests/test_round10.py`:

- Theme: System/Light/Dark segmented toggle, saved in localStorage,
  system follows OS live, Bangla labels (সিস্টেম/হালকা/গাঢ়), no-flash
  same-origin `theme.js` bootstrap before CSS, dark floating-glass
  tokens with AA contrast checks, service-worker shell v7.
- Certificate: mixed long non-splittable + splittable clash keeps the
  break rule (14.0h available / 2.0h shortfall, not 16h/0h).
- Overlapping fixed blocks warn with both titles/times and the grid
  label shows both.
- Undo fix snapshots the exact pre-repair week (edits preserved).
- ICS RRULE executed in Node: WEEKLY BYDAY+COUNT+EXDATE, DAILY
  INTERVAL+UNTIL, MONTHLY, RECURRENCE-ID override, unsupported FREQ
  reported with first occurrence only; duplicate import skipped.
- Context-switch cost: optimizer penalizes block starts (48), stats
  report focus_blocks/context_switches, verdict detail discloses them.

Result (local, Round 10): **113 passed** (`pytest -q`), `node --check`
clean for `app.js`, `theme.js`, and `sw.js`, smoke 200 for `/`,
`/health` (v0.4.0, AI off), `/demo` (INFEASIBLE, 5.0h shortfall),
`/docs`, manifest, service worker, and theme bootstrap.

## Round 11 (Claude integration)

Covered by `tests/test_round11.py`, `tests/test_round11_api.py`, and
`tests/test_theme_round11.py`:

- Partial plan + slack: infeasible weeks return placed/unplaced hours,
  unplaced work (optional first), partial blocks, and per-day slack
  with an explicit basis (best-effort, not a proof).
- Bangla client templates in `app/static/i18n.js`; service-worker
  shell v8 caches it.
- Gemini notice text is fenced as untrusted data (delimiter
  look-alikes neutralized) with a bounded timeout
  (`GEMINI_TIMEOUT_S`, default 8s, max 20s).
- `/demo` is rate-limited like `/solve` and `/parse-notice`;
  `/docs` returns 404 when `APP_ENV=production`; `/health` commit
  falls back to `dev` when no host commit is provided.
- Dark theme: every light color token is reset in dark mode with
  AA contrast checks.

Result (local, Round 11): **152 passed** (`pytest -q`), `node --check`
clean for `app.js`, `i18n.js`, `theme.js`, and `sw.js`.

## Round 12 (overlap/label/font fix)

Result (local, Round 12): **158 passed** (`pytest -q`), `node --check` clean for `app.js`/`sw.js`. Not screenshot-verified locally — eyeball bottom dock, grid labels, More menu after deploy.

Round 13: **175 passed** (`pytest -q`), node --check clean. Parser event-date/negation, loading timeouts, Gemini disclosure/output+task caps, extra=forbid, XFF trusted-hop, Bangla remaining, ICS keyboard button, contrast/forced-colors. Not screenshot-verified locally.

Round 14: **182 passed** (`pytest -q`), node --check clean. Workbench layout: in-flow sticky context bar with section nav (no floating bottom dock), verdict+hero side-by-side, wider filled columns, aligned fixed-block grid rows, neutral dark surfaces. Not screenshot-verified locally.
Round 15: **190 passed** (`pytest -q`), node --check clean. Context bar docks flush under live-measured header (ResizeObserver header+bar), scroll-margin includes both bars, grid scrolls internally with pinned day headers, hour 36px + is-tiny/is-short block labels, deadline tag flips below line near grid top. Not screenshot-verified locally.
Round 16: **202 passed** (`pytest -q`), node --check clean. Dribbble-formula motion, original build: capacity-fill signature in verdict (backend certificate required/available/shortfall only, 75%/25% on demo 20.0/15.0/5.0h, hidden for 0.0h structural clash), repair hover/focus preview drains hatched overflow to the re-solved remaining shortfall (EN/বাংলা note), repair cascade 50ms stagger, partial-plan grow, calmer reversible reveal (14px, 420ms, no scale), solid scaleX scroll progress, glass budget (blur header+verdict only, panels/hero solid), one easing family 150/240/420/600ms, reduced-motion + forced-colors safe, SW v13. Not screenshot-verified locally.
Round 17: **209 passed** (`pytest -q`), node --check clean. ChatGPT P1s: guided demo snapshots exact pre-tour state (requests, solution, view, parsed evidence, unsaved policy/notice edits, persisted week) before loading the synthetic week and restores it on Finish/End tour, cancelling any pending demo solve; ICS import bounds enforced during scan (1MB chars / 20k lines / 200 raw events / 500 expanded / 100 EXDATEs, field slices, skipped items counted and reported EN/বাংলা) and import never exceeds the backend 100 fixed-block cap; README badge/intro/run counts reconciled with this file (209). SW v14. Not screenshot-verified locally.

Round 18: **220 passed** (`pytest -q`), node --check clean. Local-only audit fixes (not pushed/deployed): collision-aware DUE lanes with same-minute grouping, short-block one-line labels, above-fold reveal never blank (below-fold pending only, 600ms fail-safe), root scroll-padding-top + focus scroll-margin under sticky bars, Bangla parity (Sections nav, dynamic fixed-kind options, deadline-line legend), SW v15 network-only /health+/solve+/parse-notice, print receipt CSS, 12px essential-text floor, legend de-buttoned, GREEDY jargon renamed Simple plan, optional tasks annotated in clash list, duplicate mini-verdict hidden while banner visible, CI installs requirements.lock. Not screenshot-verified locally; CI green not claimed until pushed.
Round 19: **230 passed** (`pytest -q`), node --check clean. Local-only Dribbble-aligned calendar/bars/todo animation (not pushed/deployed): per-day focus-load bars in desktop+mobile calendar headers (backend task minutes vs daily cap, EN/বাংলা aria label, full state coral), staggered calendar-block/mobile/todo entrances capped at 12, todo effort meters + optional-row state, deadline-pill entrance preserving DUE lanes, repair cascade tightened to 240ms/30ms, reveal gentler 8px, human radius finish, transform/opacity only, reduced-motion/print/forced-colors paths, SW v16. Not screenshot-verified locally.
