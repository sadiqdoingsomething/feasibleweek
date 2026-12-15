# FeasibleWeek — DESIGN.md (Tokens First)

Visual direction: **Glossy glass feasibility instrument** (round-3 reconciliation; supersedes the earlier zero-glass ledger): verdict first above a compact hero, frosted-glass panels (`backdrop-filter: blur(18px) saturate(1.35)`, translucent white gradient, 24px radius) over a soft mint/cream mesh, deep botanical accent, proportional time geometry, tabular proof numbers, reversible scroll reveal. Glass is decorative only: text sits on high-opacity surfaces, `prefers-reduced-transparency` and `prefers-reduced-motion` fall back to solid/static, and partial (unplaced) work uses red dashed hatching so it never reads as scheduled.

## 1. Color Tokens (WCAG AA >= 4.5:1 Verified Pairs)

```css
:root {
  /* Surfaces */
  --bg-paper: #FAF7F0;
  --bg-surface: #FFFFFF;
  --bg-muted: #EFEAE0;
  --bg-hover: #E5DEC9;

  /* Ink */
  --ink-primary: #1C1917;     /* ~16.1:1 on --bg-paper */
  --ink-secondary: #44403C;   /* ~9.4:1 on --bg-paper */
  --ink-muted: #57534E;       /* ~6.9:1 on --bg-paper */

  /* Rules & Borders */
  --border-hairline: #D6CFC2;
  --border-strong: #1C1917;

  /* Interactive Primary Accent */
  --accent-primary: #0F4C3A;
  --accent-primary-ink: #FFFFFF; /* ~9.9:1 on --accent-primary */
  --accent-soft: #E6F0EC;
  --accent-soft-ink: #0F4C3A;    /* ~8.5:1 on --accent-soft */

  /* Honest Solver Verdicts (Always paired with distinct SVG icon + text label) */
  --status-feasible-bg: #E6F4EE;
  --status-feasible-fg: #0F4C3A;     /* ~8.8:1 */
  --status-feasible-border: #16654E;

  --status-infeasible-bg: #FDECEC;
  --status-infeasible-fg: #881313;   /* ~8.0:1 */
  --status-infeasible-border: #B91C1C;

  --status-unknown-bg: #FEF3C7;
  --status-unknown-fg: #92400E;      /* ~6.4:1 Amber */
  --status-unknown-border: #D97706;

  --status-invalid-bg: #F3E8FF;
  --status-invalid-fg: #581C87;      /* ~9.1:1 */
  --status-invalid-border: #7E22CE;

  /* Schedule Slot Semantics (Distinguishable in Grayscale via border + label) */
  --slot-sleep-bg: #E4E7EC;
  --slot-sleep-fg: #1E293B;          /* ~11.2:1 */
  --slot-fixed-bg: #EAE4D8;
  --slot-fixed-fg: #292524;          /* ~11.5:1 */
  --slot-focus-bg: #E6F0EC;
  --slot-focus-fg: #0F4C3A;          /* ~8.5:1 */
  --slot-focus-border: #0F4C3A;
  --slot-greedy-bg: #FEF3C7;
  --slot-greedy-fg: #78350F;         /* ~7.8:1 */
}
```

## 2. Typography Tokens

```css
:root {
  /* System fonts only — no webfont download (CSP style-src 'self', fast on low-end phones).
     Bangla falls through to Noto Sans Bengali / SolaimanLipi / Kalpurush when installed. */
  --font-serif: "Noto Serif Bengali", Georgia, "Times New Roman", serif;
  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Bengali", "SolaimanLipi", "Kalpurush", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;

  --text-xs: 0.75rem;    /* 12px - table & slot meta */
  --text-sm: 0.875rem;   /* 14px - secondary labels */
  --text-base: 1rem;     /* 16px - body copy */
  --text-lg: 1.125rem;   /* 18px - section headers */
  --text-xl: 1.5rem;     /* 24px - verdict banner */
  --text-2xl: 2rem;      /* 32px - primary shortfall / proof number */
}
```

- All numeric hours, slot indices, dates, and proof math MUST use `font-variant-numeric: tabular-nums` and `var(--font-mono)`.

## 3. Spacing, Radius & Accessibility Scale (4/8px Grid)

```css
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;

  --radius-sm: 2px;
  --radius-md: 4px;

  --target-min: 44px;    /* Minimum interactive touch target */
  --focus-ring: 2px solid #1C1917;
  --focus-offset: 2px;
}
```

## 4. Instrument Invariants

1. **Verdict first**: The verdict banner is the first section in `<main>` (compact hero below it), sticky under the header on desktop and at the top on mobile, `aria-live="polite"`, icon + state badge, telemetry collapsed in a `<details>`, then week grid and proof. Proof heading is conditional (why it fits / why it cannot fit / what we know so far).
2. **Backend-only truth**: Frontend NEVER computes feasibility, shortfalls, or repair rankings; every number renders directly from `/demo`, `/solve`, and `/parse-notice`.
3. **Grayscale resilience**: Sleep (`dashed border + [SLEEP]`), Fixed (`dotted/double border + [FIXED]`), Focus (`solid 2px left rule + [FOCUS]`), and Greedy (`amber/dashed + [GREEDY]`) stay visually distinct without color.
4. **Reduced motion**: `@media (prefers-reduced-motion: reduce)` disables transitions.

5. **Full Bangla dynamic text**: verdict, certificate, repairs, grid tags, greedy/overflow captions and notice review render in Bangla (bn-BD numerals/dates) when বাংলা is selected; task titles stay as entered.
6. **Editing is first-class**: tasks and fixed blocks edit inline and re-solve; original + current request persist together so Undo survives reload; Reset/demo clears parsed-evidence state.
7. **Export**: Markdown summary and ICS calendar are generated client-side from backend-truth blocks only.

Round 10: Light/Dark/System theme is a token swap (floating glass in both, near-opaque for contrast, reduced-transparency/contrast solid fallbacks); segmented toggle in header, saved preference, system follows OS.
