import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAILY_CAP_HOURS,
  GREEDY_COUNTEREXAMPLE_FIXED,
  GREEDY_COUNTEREXAMPLE_TASKS,
  INITIAL_FIXED_BLOCKS,
  INITIAL_TASKS,
  SLEEP_PRESETS,
} from '../data/demoWeek';
import { COPY } from '../i18n/translations';
import {
  applyFixAction,
  estimateWeekFeasibilityFallback,
} from '../solver/fallbackEstimator';

/**
 * Golden parity: the offline fallback must agree with the Python CP-SAT
 * demo verdicts (app/static/demo-fallback.json / demo_data.py) on these
 * cases, while always tagging itself ts-fallback / non-authoritative.
 * It is an estimator for labelled offline use, never a CP-SAT proof.
 */
describe('fallback parity golden cases (labelled estimation only)', () => {
  it('crunch week: INFEASIBLE, 5.0h short, 20 required / 15 available', () => {
    const r = estimateWeekFeasibilityFallback(
      INITIAL_TASKS, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS[0], DEFAULT_DAILY_CAP_HOURS,
    );
    expect(r.engineSource).toBe('ts-fallback');
    expect(r.status).toBe('INFEASIBLE');
    expect(r.shortfallHours).toBe(5.0);
    expect(r.requiredHours).toBe(20.0);
    expect(r.availableHours).toBe(15.0);
    expect(r.minimalityProven).toBe(false);
  });

  it('after dropping the optional task (rank-1 fix): FEASIBLE, sleep intact', () => {
    const crunch = estimateWeekFeasibilityFallback(
      INITIAL_TASKS, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS[0], DEFAULT_DAILY_CAP_HOURS,
    );
    const fix = crunch.fixes[0];
    expect(fix.kind).toBe('drop_optional');
    const next = applyFixAction(INITIAL_TASKS, DEFAULT_DAILY_CAP_HOURS, fix.action);
    const r = estimateWeekFeasibilityFallback(
      next.tasks, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS[0], next.dailyCapHours,
    );
    expect(r.status).toBe('FEASIBLE');
    expect(r.shortfallHours).toBe(0);
    expect(r.sleepCompression.isCompressed).toBe(false);
  });

  it('greedy counterexample: exact FEASIBLE while greedy misses lab_build', () => {
    const r = estimateWeekFeasibilityFallback(
      GREEDY_COUNTEREXAMPLE_TASKS, GREEDY_COUNTEREXAMPLE_FIXED, SLEEP_PRESETS[0], 8.0,
    );
    expect(r.status).toBe('FEASIBLE');
    expect(r.greedyComparison.greedySucceeded).toBe(false);
    expect(r.greedyComparison.greedyMissedTasks).toContain('lab_build');
  });

  it('light week (only MAT sheet): FEASIBLE with headroom', () => {
    const light = INITIAL_TASKS.filter((t) => t.id === 'num_sheet');
    const r = estimateWeekFeasibilityFallback(
      light, INITIAL_FIXED_BLOCKS, SLEEP_PRESETS[0], DEFAULT_DAILY_CAP_HOURS,
    );
    expect(r.status).toBe('FEASIBLE');
    expect(r.headroomHours).toBeGreaterThan(0);
  });

  it('solver-source labels exist in EN and Bangla and never call fallback CP-SAT', () => {
    expect(COPY.en.engine.sourceLabel).toBe('Checked by:');
    expect(COPY.bn.engine.sourceLabel).toBe('যাচাই করেছে:');
    expect(COPY.en.engine.fallbackBadge).toMatch(/browser estimate only/i);
    expect(COPY.en.engine.liveBadge).toMatch(/exact solver/i);
    expect(COPY.bn.engine.fallbackBadge).toContain('ব্রাউজারের হিসাব');
  });
});
