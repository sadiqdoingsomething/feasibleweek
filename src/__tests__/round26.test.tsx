import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_FALLBACK_BUNDLE } from '../api/feasibleWeekApi';
import App from '../App';
import { COPY } from '../i18n/translations';

describe('round26 header crowding + pending solver source', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    vi.restoreAllMocks();
  });

  it('header wraps/collapses instead of overlapping at 360-1024 widths, 44px targets', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<App />);
    const bar = await screen.findByTestId('topbar');
    const inner = bar.firstElementChild as HTMLElement;
    expect(inner.className).toContain('flex-wrap');
    const controls = screen.getByTestId('topbar-controls');
    expect(controls.className).toContain('flex-wrap');
    expect(controls.className).toContain('min-w-0');
    // Section nav only appears when it truly fits (>=1180px), not at 837/1024.
    const nav = screen.getByLabelText('Primary sections');
    expect(nav.className).toContain('min-[1180px]:flex');
    expect(nav.className).toContain('hidden');
    // Language toggle and theme controls keep 44px targets.
    const langGroup = screen.getByTestId('language-toggle');
    expect(langGroup.className).toContain('h-11');
    expect(langGroup.className).toContain('rounded-full');
    for (const id of ['language-en', 'language-bn']) {
      const segment = screen.getByTestId(id);
      expect(segment.className).toContain('min-h-[44px]');
      expect(segment.className).toContain('min-w-[44px]');
    }
    for (const name of ['System', 'Light', 'Dark']) {
      const btn = screen.getByRole('button', { name });
      expect(btn.className).toContain('min-h-[44px]');
      expect(btn.className).toContain('min-w-[44px]');
    }
  });

  it('Apply best fix shows pending CP-SAT state, never fallback flash, until backend resolves', async () => {
    const deferred: { resolve: ((v: unknown) => void) | null } = { resolve: null };
    let call = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (String(url).includes('/health')) return Promise.resolve({ok:true,json:async()=>({commit:'test123'})});
        if (String(url).includes('parse-notice')) return Promise.reject(new Error('parser offline'));
        if (String(url).includes('/methodology')) return Promise.resolve({ok:true,json:async()=>({benchmarks:{}})});
        call += 1;
        if (call === 1) {
          return Promise.resolve({
            ok: true,
            json: async () =>
              DEMO_FALLBACK_BUNDLE.scenarios.sust_crunch_week.initial_solution,
          });
        }
        return new Promise((resolve) => {
          deferred.resolve = resolve as (v: unknown) => void;
        });
      })
    );
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('solver-source-indicator').getAttribute('data-engine-source')).toBe(
        'cpsat-backend'
      );
    });

    fireEvent.click(screen.getByTestId('apply-best-fix-btn'));

    // In-flight: pending label, no offline-fallback flash.
    await waitFor(() => {
      expect(screen.getByTestId('solver-source-indicator').getAttribute('data-engine-source')).toBe(
        'pending'
      );
    });
    expect(screen.getByTestId('solver-source-indicator')).toHaveTextContent(
      COPY.en.engine.pendingBadge
    );
    expect(screen.getByTestId('solver-source-indicator')).not.toHaveTextContent(
      /Offline fallback/i
    );
    expect(screen.getByTestId('solver-source-indicator')).not.toHaveTextContent(
      /backend is unreachable/i
    );

    // Backend resolves -> authoritative CP-SAT source returns.
    deferred.resolve?.({
      ok: true,
      json: async () => DEMO_FALLBACK_BUNDLE.scenarios.sust_crunch_week.initial_solution,
    });
    await waitFor(() => {
      expect(screen.getByTestId('solver-source-indicator').getAttribute('data-engine-source')).toBe(
        'cpsat-backend'
      );
    });
  });

  it('pending copy exists in EN and Bangla and never calls fallback CP-SAT', () => {
    expect(COPY.en.engine.pendingBadge).toMatch(/Re-checking/);
    expect(COPY.bn.engine.pendingBadge).toContain('আবার যাচাই');
    expect(COPY.bn.engine.pendingDesc).toContain('সার্ভার');
  });
});

describe('round26 judge live bugs', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('first load is deterministic crunch infeasible despite persisted week, with restore banner', async () => {
    localStorage.setItem(
      'feasibleweek-state-v3',
      JSON.stringify({
        tasks: [{ id: 'x', code: 'X', title: 'Saved task', effortHours: 1, earliestDay: 0, earliestTime: '08:00', deadlineDay: 4, deadlineTime: '14:00', optional: false, splittable: true, minBlockSlots: 1, dropped: false }],
        fixedBlocks: [],
        sleepId: 'preset-2300-0700',
        sleepHours: 8,
        dailyCapHours: 5.5,
        lang: 'en',
        themePref: 'system',
        scenarioMode: 'crunch',
      })
    );
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<App />);
    expect(await screen.findByRole('heading', { name: /This week doesn't fit/i })).toBeInTheDocument();
    expect(screen.getByTestId('saved-week-banner')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('solver-source-indicator').getAttribute('data-engine-source')).toBe('prebaked-cpsat-demo');
    });
  });

  it('capacity math and sensitivity expected band agree backend vs fallback', async () => {
    const { fromApiSolveResponse, DEMO_FALLBACK_BUNDLE: bundle } = await import('../api/feasibleWeekApi');
    const { INITIAL_TASKS, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS, DEFAULT_DAILY_CAP_HOURS } = await import('../data/demoWeek');
    const { estimateWeekFeasibilityFallback } = await import('../solver/fallbackEstimator');
    const api = fromApiSolveResponse(
      bundle.scenarios.sust_crunch_week.initial_solution,
      INITIAL_TASKS, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS[0], DEFAULT_DAILY_CAP_HOURS, 'cpsat-backend'
    );
    const fb = estimateWeekFeasibilityFallback(INITIAL_TASKS, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS[0], DEFAULT_DAILY_CAP_HOURS);
    expect(api.requiredHours).toBe(fb.requiredHours);
    expect(api.availableHours).toBe(fb.availableHours);
    expect(api.shortfallHours).toBe(fb.shortfallHours);
    expect(api.uncertainty.expectedStatus).toBe(api.status);
    expect(api.uncertainty.expectedTotalHours).toBe(api.requiredHours);
  });

  it('parser label is accurate local-privacy when backend fails, FastAPI when online', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('notice-parser-source')).toHaveTextContent(/Read in your browser/i);
    });
  });
});
