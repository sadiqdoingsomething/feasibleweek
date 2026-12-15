import { describe, expect, it } from 'vitest';
import {
  DEMO_FALLBACK_BUNDLE,
  fromApiSolveResponse,
  matchPrebakedDemoSolution,
  toApiSolveRequest,
} from '../api/feasibleWeekApi';
import { TRAP_NOTICE_SAMPLE } from '../components/MethodologyAndProof';
import {
  DEFAULT_DAILY_CAP_HOURS,
  GREEDY_COUNTEREXAMPLE_FIXED,
  GREEDY_COUNTEREXAMPLE_TASKS,
  INITIAL_FIXED_BLOCKS,
  INITIAL_TASKS,
  NOTICE_SAMPLES,
  SLEEP_PRESETS,
} from '../data/demoWeek';
import {
  analyzeSleepCompression,
  estimateWeekFeasibilityFallback,
} from '../solver/fallbackEstimator';
import { parseClassNotice } from '../utils/noticeParser';

describe('One-stack contract & frontend/backend parity', () => {
  it('builds a strict FastAPI SolveRequest matching app/models.py without extra keys', () => {
    const req = toApiSolveRequest(
      INITIAL_TASKS,
      INITIAL_FIXED_BLOCKS,
      SLEEP_PRESETS[0],
      DEFAULT_DAILY_CAP_HOURS
    );

    const allowedTopKeys = new Set([
      'tasks',
      'fixed_blocks',
      'sleep_hours_per_night',
      'sleep_start_hour',
      'max_focus_hours_per_day',
      'max_contiguous_focus_hours',
      'start_datetime',
      'horizon_days',
      'solver_time_limit_s',
      'include_greedy_comparison',
      'include_repairs',
      'include_uncertainty',
    ]);

    for (const k of Object.keys(req)) {
      expect(allowedTopKeys.has(k)).toBe(true);
    }

    expect(req.tasks).toHaveLength(4);
    expect(req.fixed_blocks).toHaveLength(6);
    expect(req.sleep_hours_per_night).toBe(8.0);
    expect(req.sleep_start_hour).toBe(23);
    expect(req.max_focus_hours_per_day).toBe(5.5);

    // Contract equality against canonical demo-fallback.json request
    expect(req.tasks).toEqual(DEMO_FALLBACK_BUNDLE.scenarios.sust_crunch_week.request.tasks);
    expect(req.fixed_blocks).toEqual(
      DEMO_FALLBACK_BUNDLE.scenarios.sust_crunch_week.request.fixed_blocks
    );
  });

  it('matches prebaked CP-SAT fixture on unmodified demo scenarios and labels them prebaked-cpsat-demo', () => {
    const crunch = matchPrebakedDemoSolution(
      INITIAL_TASKS,
      INITIAL_FIXED_BLOCKS,
      SLEEP_PRESETS[0],
      DEFAULT_DAILY_CAP_HOURS
    );
    expect(crunch).not.toBeNull();
    expect(crunch?.engineSource).toBe('prebaked-cpsat-demo');
    expect(crunch?.status).toBe('INFEASIBLE');
    expect(crunch?.shortfallHours).toBe(5.0);
    expect(crunch?.requiredHours).toBe(20.0);
    expect(crunch?.availableHours).toBe(15.0);
    expect(crunch?.minimalityProven).toBe(true);
    expect(crunch?.fixes[0]?.action.taskId).toBe('cp_bonus');
    expect(crunch?.fixes[0]?.kind).toBe('drop_optional');

    const greedy = matchPrebakedDemoSolution(
      GREEDY_COUNTEREXAMPLE_TASKS,
      GREEDY_COUNTEREXAMPLE_FIXED,
      SLEEP_PRESETS[0],
      8.0
    );
    expect(greedy).not.toBeNull();
    expect(greedy?.engineSource).toBe('prebaked-cpsat-demo');
    expect(greedy?.status).toBe('FEASIBLE');
    expect(greedy?.greedyComparison.greedySucceeded).toBe(false);
    expect(greedy?.greedyComparison.greedyMissedTasks).toContain('lab_build');
  });

  it('proves fallback estimator agrees with CP-SAT demo-fallback.json verdicts while tagging ts-fallback', () => {
    const fbCrunch = estimateWeekFeasibilityFallback(
      INITIAL_TASKS,
      INITIAL_FIXED_BLOCKS,
      SLEEP_PRESETS[0],
      DEFAULT_DAILY_CAP_HOURS
    );
    const cpCrunch = fromApiSolveResponse(
      DEMO_FALLBACK_BUNDLE.scenarios.sust_crunch_week.initial_solution,
      INITIAL_TASKS,
      INITIAL_FIXED_BLOCKS,
      SLEEP_PRESETS[0],
      DEFAULT_DAILY_CAP_HOURS,
      'cpsat-backend'
    );

    expect(fbCrunch.engineSource).toBe('ts-fallback');
    expect(fbCrunch.minimalityProven).toBe(false); // Only CP-SAT backend proves minimality
    expect(cpCrunch.engineSource).toBe('cpsat-backend');
    expect(fbCrunch.status).toBe(cpCrunch.status);
    expect(fbCrunch.shortfallHours).toBe(cpCrunch.shortfallHours);
    expect(fbCrunch.requiredHours).toBe(cpCrunch.requiredHours);
    expect(fbCrunch.availableHours).toBe(cpCrunch.availableHours);
    expect(fbCrunch.minimalConflictIds.sort()).toEqual(cpCrunch.minimalConflictIds.sort());
    expect(fbCrunch.fixes[0]?.action.taskId).toBe(cpCrunch.fixes[0]?.action.taskId);

    const fbGreedy = estimateWeekFeasibilityFallback(
      GREEDY_COUNTEREXAMPLE_TASKS,
      GREEDY_COUNTEREXAMPLE_FIXED,
      SLEEP_PRESETS[0],
      8.0
    );
    expect(fbGreedy.status).toBe('FEASIBLE');
    expect(fbGreedy.greedyComparison.greedySucceeded).toBe(false);
    expect(fbGreedy.greedyComparison.greedyMissedTasks).toContain('lab_build');
  });

  it('detects sleep compression below 8.0h baseline and fixed-block sleep overlaps', () => {
    const compressedSleep = {
      ...SLEEP_PRESETS[0],
      sleepHours: 6.5,
      sleepEnd: '05:30',
    };
    const info = analyzeSleepCompression(compressedSleep, [
      ...INITIAL_FIXED_BLOCKS,
      {
        id: 'late-shift',
        title: 'Midnight Lab Duty',
        day: 1,
        startTime: '23:00',
        endTime: '24:00',
        kind: 'work',
        enabled: true,
      },
    ]);
    expect(info.isCompressed).toBe(true);
    expect(info.compressedPerNightHours).toBe(1.5);
    expect(info.compressedPerWeekHours).toBe(10.5);
    expect(info.fixedOverlapHours).toBe(1.0);
    expect(info.overlappingBlockTitles).toContain('Midnight Lab Duty');
  });

  it('parses English, Banglish, Bangla notices with 0-based line citations and rejects trap inputs', () => {
    const enOut = parseClassNotice(NOTICE_SAMPLES.en);
    expect(enOut.items[0].title.value).toBe('CSE 331 Kernel Memory Lab');
    expect(enOut.items[0].title.sourceLineIndex).toBe(0);
    expect(enOut.items[0].deadlineDay.value).toBe(2); // Wed 2026-12-23
    expect(enOut.items[0].deadlineDay.sourceLineIndex).toBe(1);
    expect(enOut.items[0].effortHours.value).toBe(4.5);
    expect(enOut.items[0].optional.value).toBe(false);

    const banglishOut = parseClassNotice(NOTICE_SAMPLES.banglish);
    expect(banglishOut.items[0].deadlineDay.value).toBe(2); // porshu
    expect(banglishOut.items[0].effortHours.value).toBe(3.0);
    expect(banglishOut.items[0].optional.value).toBe(true);

    const bnOut = parseClassNotice(NOTICE_SAMPLES.bn);
    expect(bnOut.items[0].deadlineDay.value).toBe(2); // পরশু
    expect(bnOut.items[0].effortHours.value).toBe(3.0);
    expect(bnOut.items[0].optional.value).toBe(false);

    const trapOut = parseClassNotice(TRAP_NOTICE_SAMPLE);
    expect(trapOut.items[0].title.value).toBe('Physics Assignment');
    expect(trapOut.items[0].deadlineDay.value).toBeNull();
    expect(trapOut.items[0].effortHours.value).toBeNull();
  });
});
