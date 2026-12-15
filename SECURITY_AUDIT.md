# Security audit (local, 16 Dec 2026)

Scope: this working tree only. No secret values were read or printed; checks
looked for file names, environment-variable names, and credential shapes.
GitHub/Render dashboards were not inspected in this pass, so account-side
settings still need the owner's eyes.

## Findings

- No `.env` file (or `.env.*`) exists in the tree. `.gitignore` and
  `.dockerignore` both exclude `.env` / `.env.*` (allowing a future
  `.env.example` with names only).
- The optional Gemini key is referenced only by the environment-variable
  name `GEMINI_API_KEY` in `app/main.py` and `app/notice_parser.py`, read
  with `os.getenv` at runtime. No key value is in code, tests use obvious
  fake values (`test-key-not-real`, `k`, a do-not-log sentinel), and the
  health endpoint reports only a boolean `ai_configured`, never the value.
  AI extraction additionally requires `ALLOW_AI_NOTICE_EXTRACTION=true`
  and per-request opt-in; a key alone never enables it.
- Shape scan found zero matches for Google API keys, GitHub tokens, OpenAI
  keys, AWS access keys, private-key blocks, bearer literals, JWTs, email
  addresses, or a labelled Submission ID.
- Other environment names read at runtime (names only): `APP_ENV`,
  `ALLOWED_ORIGINS`, `FEASIBLEWEEK_DIST_DIR`, `GEMINI_MAX_OUTPUT_TOKENS`,
  `GEMINI_MODEL`, `GEMINI_TIMEOUT_S`, `GIT_COMMIT`, `RENDER_GIT_COMMIT`,
  `MAX_CONCURRENT_SOLVES`, `TRUST_PROXY`, `TRUST_PROXY_HOPS`, plus
  `DISABLE_HMR` / `VITE_BACKEND_URL` in the Vite dev config. The deployed
  commit shown by `/health` is sanitized to hex only, else `dev`.
- No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function` in
  the React app; user text renders as React text. The only browser storage
  is the saved week in `localStorage` (no credentials).
- Server guards already present: strict CSP (`script-src 'self'`),
  `X-Content-Type-Options`, `X-Frame-Options: DENY`, HSTS, no-referrer,
  restrictive CORS (localhost by default, credentials off), 256 KB
  streaming body cap, per-IP rate limit, bounded solve concurrency with
  honest 503, and `Cache-Control: no-store` on solve/parse responses.
  `X-Forwarded-For` is honoured only with `TRUST_PROXY=true`, using the
  trusted-hop position so spoofed entries cannot dodge the limit.

## Owner checks still needed (not done here)

- Render dashboard: confirm no unexpected environment variables and that
  any key present there is one you created for this service.
- GitHub repo settings: confirm no committed secret in history (this pass
  scanned the working tree, not full history) and that Actions secrets
  are only ones you recognise.
- Rotate/revoke any key that was ever pasted into chat, a screenshot, or
  another tool, even if it never reached this repo.
