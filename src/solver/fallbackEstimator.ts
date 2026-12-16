/**
 * NON-AUTHORITATIVE OFFLINE FALLBACK ESTIMATOR
 *
 * The FastAPI OR-Tools CP-SAT backend (/solve) is the single source of truth
 * for FeasibleWeek feasibility verdicts, minimal conflict sets, and repairs.
 *
 * This module exists strictly as a labeled, non-authoritative browser fallback
 * when the FastAPI backend is unreachable (for example in static/AI Studio
 * browser-only previews). Results produced here are always tagged
 * `engineSource: 'ts-fallback'` and must never silently override or be
 * presented as an OR-Tools CP-SAT proof.
 */

import { DEFAULT_MAX_CONTIGUOUS_HOURS, WEEK_DAYS, WeekDayMeta } from '../data/demoWeek';
import {
  DayIndex,
  DaySlack,
  FixedBlock,
  FixSuggestion,
  GreedyComparison,
  InterventionKind,
  PartialPlan,
  ScheduledSlice,
  SleepCompressionInfo,
  SleepSchedule,
  SolverResult,
  SolverStatus,
  TaskItem,
  TaskScheduleSummary,
  UncertaintyBand,
  UncertaintyLabel,
  UnplacedWork,
} from '../types/planner';

export const SLOTS_PER_DAY = 48; // 30-minute discrete slots
export const TOTAL_SLOTS = 7 * SLOTS_PER_DAY; // 336 slots (Mon 00:00 .. Sun 24:00)
export const HORIZON_START_SLOT = 16; // Mon 08:00
export const BASELINE_SLEEP_HOURS = 8.0;
export const HARD_MIN_SLEEP_HOURS = 6.0;

export function timeToSlot(time: string): number {
  const [hStr, mStr] = time.split(':');
  const h = Math.max(0, Math.min(24, Number(hStr) || 0));
  const m = Number(mStr) || 0;
  return Math.round((h * 60 + m) / 30);
}

export function slotToTime(slot: number): string {
  const clamped = ((slot % 48) + 48) % 48;
  const totalMinutes = clamped * 30;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function absSlot(day: DayIndex, time: string): number {
  return day * SLOTS_PER_DAY + timeToSlot(time);
}

export function ceilHalfHour(val: number): number {
  if (!Number.isFinite(val) || val <= 0) return 0.5;
  return Math.max(0.5, Math.ceil(val * 2 - 1e-9) / 2);
}

export function taskRequiredSlots(effortHours: number): number {
  return Math.max(1, Math.ceil(effortHours * 2 - 1e-9));
}

export function computeSleepEndTime(sleepStart: string, sleepHours: number): string {
  const startSlots = timeToSlot(sleepStart);
  const durationSlots = Math.round(Math.max(HARD_MIN_SLEEP_HOURS, sleepHours) * 2);
  return slotToTime((startSlots + durationSlots) % SLOTS_PER_DAY);
}

function isSleepSlot(slotInDay: number, sleep: SleepSchedule): boolean {
  const start = timeToSlot(sleep.sleepStart);
  const end = timeToSlot(sleep.sleepEnd);
  if (start > end) {
    return slotInDay >= start || slotInDay < end;
  }
  return slotInDay >= start && slotInDay < end;
}

/**
 * Computes whether protected sleep is compressed below the 8.0h/night baseline
 * or encroached upon by fixed blocks (e.g. early classes / late shifts).
 */
export function analyzeSleepCompression(
  sleep: SleepSchedule,
  fixedBlocks: FixedBlock[]
): SleepCompressionInfo {
  const isSleep = Array(TOTAL_SLOTS).fill(false);
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (isSleepSlot(i % SLOTS_PER_DAY, sleep)) {
      isSleep[i] = true;
    }
  }

  let fixedOverlapSlots = 0;
  const overlappingTitles = new Set<string>();
  for (const fb of fixedBlocks.filter((f) => f.enabled)) {
    const start = fb.day * SLOTS_PER_DAY + timeToSlot(fb.startTime);
    const end = fb.day * SLOTS_PER_DAY + timeToSlot(fb.endTime);
    let hit = false;
    for (let i = Math.max(0, start); i < Math.min(TOTAL_SLOTS, end); i++) {
      if (isSleep[i]) {
        fixedOverlapSlots++;
        hit = true;
      }
    }
    if (hit) overlappingTitles.add(fb.title);
  }

  const compressedPerNightHours = Math.max(
    0,
    Math.round((BASELINE_SLEEP_HOURS - sleep.sleepHours) * 10) / 10
  );
  const compressedPerWeekHours = Math.round(compressedPerNightHours * 7 * 10) / 10;
  const fixedOverlapHours = Math.round(fixedOverlapSlots * 0.5 * 10) / 10;

  return {
    baselineHoursPerNight: BASELINE_SLEEP_HOURS,
    configuredHoursPerNight: sleep.sleepHours,
    hardFloorHoursPerNight: HARD_MIN_SLEEP_HOURS,
    compressedPerNightHours,
    compressedPerWeekHours,
    fixedOverlapHours,
    overlappingBlockTitles: Array.from(overlappingTitles),
    isCompressed: compressedPerNightHours > 0 || fixedOverlapHours > 0,
  };
}

interface GridContext {
  isSleep: boolean[];
  isFixed: boolean[];
  isOpen: boolean[];
  slotDay: DayIndex[];
  dailyCapSlots: number;
  maxContiguousSlots: number;
  openByDay: Record<DayIndex, number[]>;
  warnings: string[];
}

function buildGridContext(
  fixedBlocks: FixedBlock[],
  sleep: SleepSchedule,
  dailyCapHours: number,
  maxContiguousHours = DEFAULT_MAX_CONTIGUOUS_HOURS
): GridContext {
  const isSleep = Array(TOTAL_SLOTS).fill(false);
  const isFixed = Array(TOTAL_SLOTS).fill(false);
  const slotDay: DayIndex[] = Array.from(
    { length: TOTAL_SLOTS },
    (_, i) => Math.floor(i / SLOTS_PER_DAY) as DayIndex
  );

  for (let i = 0; i < TOTAL_SLOTS; i++) {
    const sInDay = i % SLOTS_PER_DAY;
    if (isSleepSlot(sInDay, sleep)) {
      isSleep[i] = true;
    }
  }

  const enabledFixed = fixedBlocks.filter((f) => f.enabled);
  const warnings: string[] = [];

  const fixedIntervals: { fb: FixedBlock; start: number; end: number }[] = [];
  for (const fb of enabledFixed) {
    const start = fb.day * SLOTS_PER_DAY + timeToSlot(fb.startTime);
    const end = fb.day * SLOTS_PER_DAY + timeToSlot(fb.endTime);
    fixedIntervals.push({ fb, start, end });

    let sleepOverlapSlots = 0;
    for (let i = Math.max(0, start); i < Math.min(TOTAL_SLOTS, end); i++) {
      isFixed[i] = true;
      if (isSleep[i]) sleepOverlapSlots++;
    }
    if (sleepOverlapSlots > 0) {
      warnings.push(
        `"${fb.title}" overlaps protected sleep by ${(sleepOverlapSlots * 0.5).toFixed(1)}h; sleep stays protected and that time cannot host focus work.`
      );
    }
  }

  for (let i = 0; i < fixedIntervals.length; i++) {
    for (let j = i + 1; j < fixedIntervals.length; j++) {
      const a = fixedIntervals[i];
      const b = fixedIntervals[j];
      const ovStart = Math.max(a.start, b.start);
      const ovEnd = Math.min(a.end, b.end);
      if (ovEnd > ovStart) {
        warnings.push(
          `Fixed blocks "${a.fb.title}" and "${b.fb.title}" overlap by ${((ovEnd - ovStart) * 0.5).toFixed(1)}h; both are shown and that time cannot host focus work.`
        );
      }
    }
  }

  const isOpen = Array.from({ length: TOTAL_SLOTS }, (_, i) => {
    if (i < HORIZON_START_SLOT) return false;
    return !isSleep[i] && !isFixed[i];
  });

  const openByDay = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] } as Record<DayIndex, number[]>;
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (isOpen[i]) {
      openByDay[slotDay[i]].push(i);
    }
  }

  return {
    isSleep,
    isFixed,
    isOpen,
    slotDay,
    dailyCapSlots: Math.max(1, Math.floor(dailyCapHours * 2 + 1e-9)),
    maxContiguousSlots: Math.max(1, Math.round(maxContiguousHours * 2)),
    openByDay,
    warnings,
  };
}

function allowedSlotsForTask(task: TaskItem, grid: GridContext): number[] {
  const es = Math.max(HORIZON_START_SLOT, absSlot(task.earliestDay, task.earliestTime));
  const dl = Math.min(TOTAL_SLOTS, absSlot(task.deadlineDay, task.deadlineTime));
  const out: number[] = [];
  for (let i = es; i < dl; i++) {
    if (grid.isOpen[i]) out.push(i);
  }
  return out;
}

function availableSlotsInWindow(
  grid: GridContext,
  wStart: number,
  wEnd: number,
  applyBreakRule = true,
  exemptRunLengths: number[] = []
): number {
  const start = Math.max(HORIZON_START_SLOT, wStart);
  const end = Math.min(TOTAL_SLOTS, wEnd);
  if (end <= start) return 0;

  if (!applyBreakRule) {
    const perDay = [0, 0, 0, 0, 0, 0, 0];
    for (let idx = start; idx < end; idx++) {
      if (grid.isOpen[idx]) perDay[grid.slotDay[idx]]++;
    }
    return perDay.reduce((sum, c) => sum + Math.min(c, grid.dailyCapSlots), 0);
  }

  const exempt = exemptRunLengths
    .filter((n) => n > grid.maxContiguousSlots)
    .sort((a, b) => b - a);
  const maxExemptRun = exempt.length > 0 ? exempt[0] : grid.maxContiguousSlots;

  let states = new Map<string, number>();
  states.set('0|0|0', 0);
  let prevDay: DayIndex | null = null;

  for (let idx = start; idx < end; idx++) {
    const day = grid.slotDay[idx];
    if (prevDay !== null && day !== prevDay) {
      const collapsed = new Map<string, number>();
      for (const [k, taken] of states.entries()) {
        const [run, , used] = k.split('|');
        const nk = `${run}|0|${used}`;
        collapsed.set(nk, Math.max(collapsed.get(nk) ?? -1, taken));
      }
      states = collapsed;
    }
    prevDay = day;

    const nxt = new Map<string, number>();
    for (const [k, taken] of states.entries()) {
      const [runStr, todayStr, usedStr] = k.split('|');
      const run = Number(runStr);
      const today = Number(todayStr);
      const used = Number(usedStr);

      const skipKey = `0|${today}|${used}`;
      nxt.set(skipKey, Math.max(nxt.get(skipKey) ?? -1, taken));

      if (!grid.isOpen[idx] || today >= grid.dailyCapSlots) continue;

      if (run < grid.maxContiguousSlots) {
        const tk = `${run + 1}|${today + 1}|${used}`;
        nxt.set(tk, Math.max(nxt.get(tk) ?? -1, taken + 1));
      } else if (run === grid.maxContiguousSlots && used < exempt.length) {
        if (run + 1 <= maxExemptRun) {
          const tk = `${run + 1}|${today + 1}|${used + 1}`;
          nxt.set(tk, Math.max(nxt.get(tk) ?? -1, taken + 1));
        }
      } else if (run > grid.maxContiguousSlots && run < maxExemptRun) {
        const tk = `${run + 1}|${today + 1}|${used}`;
        nxt.set(tk, Math.max(nxt.get(tk) ?? -1, taken + 1));
      }
    }
    states = nxt;
  }

  let best = 0;
  for (const val of states.values()) {
    if (val > best) best = val;
  }
  return best;
}

function runLenIfAdded(
  occupied: Uint8Array,
  slot: number,
  extraSlots: number[] = []
): number {
  const extraSet = extraSlots.length > 0 ? new Set(extraSlots) : null;
  const has = (i: number) =>
    i >= 0 && i < TOTAL_SLOTS && (occupied[i] === 1 || (extraSet?.has(i) ?? false));
  let lo = slot;
  while (has(lo - 1)) lo--;
  let hi = slot;
  while (has(hi + 1)) hi++;
  return hi - lo + 1;
}

function solveFallbackCore(
  tasks: TaskItem[],
  grid: GridContext
): { feasible: boolean; assignment: Record<string, number[]> } {
  if (tasks.length === 0) {
    return { feasible: true, assignment: {} };
  }

  const totalRequired = tasks.reduce((s, t) => s + taskRequiredSlots(t.effortHours), 0);
  const aggCap = availableSlotsInWindow(grid, HORIZON_START_SLOT, TOTAL_SLOTS, false);
  if (totalRequired > aggCap) {
    return { feasible: false, assignment: {} };
  }

  const taskInfos = tasks.map((t) => {
    const req = taskRequiredSlots(t.effortHours);
    const allowed = allowedSlotsForTask(t, grid);
    return { task: t, req, allowed };
  });

  if (taskInfos.some((info) => info.allowed.length < info.req)) {
    return { feasible: false, assignment: {} };
  }

  const starts = Array.from(
    new Set(
      taskInfos.map((i) => Math.max(HORIZON_START_SLOT, absSlot(i.task.earliestDay, i.task.earliestTime)))
    )
  ).sort((a, b) => a - b);
  const ends = Array.from(
    new Set(taskInfos.map((i) => Math.min(TOTAL_SLOTS, absSlot(i.task.deadlineDay, i.task.deadlineTime))))
  ).sort((a, b) => a - b);

  for (const ws of starts) {
    for (const we of ends) {
      if (we <= ws) continue;
      const contained = taskInfos.filter(
        (i) =>
          Math.max(HORIZON_START_SLOT, absSlot(i.task.earliestDay, i.task.earliestTime)) >= ws &&
          Math.min(TOTAL_SLOTS, absSlot(i.task.deadlineDay, i.task.deadlineTime)) <= we
      );
      if (contained.length === 0) continue;
      const reqSum = contained.reduce((s, i) => s + i.req, 0);
      const exemptLens = contained
        .filter((i) => !i.task.splittable && i.req > grid.maxContiguousSlots)
        .map((i) => i.req);
      const cap = availableSlotsInWindow(grid, ws, we, true, exemptLens);
      if (reqSum > cap) {
        return { feasible: false, assignment: {} };
      }
    }
  }

  const ordered = [...taskInfos].sort((a, b) => {
    if (a.task.splittable !== b.task.splittable) return a.task.splittable ? 1 : -1;
    const dlA = absSlot(a.task.deadlineDay, a.task.deadlineTime);
    const dlB = absSlot(b.task.deadlineDay, b.task.deadlineTime);
    if (dlA !== dlB) return dlA - dlB;
    return a.allowed.length - a.req - (b.allowed.length - b.req);
  });

  const occupied = new Uint8Array(TOTAL_SLOTS);
  const perDay = [0, 0, 0, 0, 0, 0, 0];
  const assignment: Record<string, number[]> = {};
  let steps = 0;
  const MAX_STEPS = 40000;

  function canPlaceRun(run: number[], exemptLong: boolean): boolean {
    const tempDay = [0, 0, 0, 0, 0, 0, 0];
    for (const s of run) {
      if (occupied[s] === 1) return false;
      tempDay[grid.slotDay[s]]++;
    }
    for (let d = 0; d < 7; d++) {
      if (perDay[d] + tempDay[d] > grid.dailyCapSlots) return false;
    }
    if (exemptLong) {
      const first = run[0];
      const last = run[run.length - 1];
      if ((first > 0 && occupied[first - 1] === 1) || (last + 1 < TOTAL_SLOTS && occupied[last + 1] === 1)) {
        return false;
      }
    } else {
      for (const s of run) {
        if (runLenIfAdded(occupied, s, run) > grid.maxContiguousSlots) return false;
      }
    }
    return true;
  }

  function backtrack(idx: number): boolean {
    if (steps++ > MAX_STEPS) return false;
    if (idx === ordered.length) return true;

    const { task, req, allowed } = ordered[idx];

    if (!task.splittable) {
      const allowedSet = new Set(allowed);
      const exemptLong = req > grid.maxContiguousSlots;
      for (const s of allowed) {
        const run: number[] = [];
        let valid = true;
        for (let k = 0; k < req; k++) {
          if (!allowedSet.has(s + k)) {
            valid = false;
            break;
          }
          run.push(s + k);
        }
        if (!valid || !canPlaceRun(run, exemptLong)) continue;

        for (const r of run) {
          occupied[r] = 1;
          perDay[grid.slotDay[r]]++;
        }
        assignment[task.id] = run;
        if (backtrack(idx + 1)) return true;
        for (const r of run) {
          occupied[r] = 0;
          perDay[grid.slotDay[r]]--;
        }
        delete assignment[task.id];
      }
      return false;
    }

    const chosen: number[] = [];
    const allowedSet = new Set(allowed);
    const minBlock = Math.min(req, task.minBlockSlots ?? 1);

    let i = 0;
    while (i < allowed.length && chosen.length < req) {
      const s = allowed[i];
      if (occupied[s] === 1 || perDay[grid.slotDay[s]] >= grid.dailyCapSlots) {
        i++;
        continue;
      }
      const run: number[] = [];
      let cur = s;
      while (
        chosen.length + run.length < req &&
        allowedSet.has(cur) &&
        occupied[cur] === 0 &&
        perDay[grid.slotDay[cur]] + run.filter((r) => grid.slotDay[r] === grid.slotDay[cur]).length <
          grid.dailyCapSlots
      ) {
        if (runLenIfAdded(occupied, cur, [...chosen, ...run, cur]) > grid.maxContiguousSlots) {
          break;
        }
        run.push(cur);
        cur++;
      }

      if (run.length >= minBlock || (req - chosen.length < minBlock && run.length === req - chosen.length)) {
        for (const r of run) {
          chosen.push(r);
          occupied[r] = 1;
          perDay[grid.slotDay[r]]++;
        }
        while (i < allowed.length && allowed[i] < cur) i++;
      } else {
        i++;
      }
    }

    if (chosen.length === req) {
      assignment[task.id] = chosen;
      if (backtrack(idx + 1)) return true;
    }

    for (const r of chosen) {
      occupied[r] = 0;
      perDay[grid.slotDay[r]]--;
    }
    delete assignment[task.id];
    return false;
  }

  const ok = backtrack(0);
  return { feasible: ok, assignment: ok ? assignment : {} };
}

function runBestEffortPartial(
  tasks: TaskItem[],
  grid: GridContext
): {
  placedByTask: Record<string, number[]>;
  unplacedByTask: Record<string, number>;
  partialPlan: PartialPlan;
} {
  const ordered = [...tasks].sort((a, b) => {
    if (a.optional !== b.optional) return a.optional ? 1 : -1;
    const dlA = absSlot(a.deadlineDay, a.deadlineTime);
    const dlB = absSlot(b.deadlineDay, b.deadlineTime);
    if (dlA !== dlB) return dlA - dlB;
    return a.id.localeCompare(b.id);
  });

  const occupied = new Uint8Array(TOTAL_SLOTS);
  const perDay = [0, 0, 0, 0, 0, 0, 0];
  const placedByTask: Record<string, number[]> = {};
  const unplacedByTask: Record<string, number> = {};

  for (const task of ordered) {
    const need = taskRequiredSlots(task.effortHours);
    const allowed = allowedSlotsForTask(task, grid);

    if (!task.splittable) {
      const allowedSet = new Set(allowed);
      const exempt = need > grid.maxContiguousSlots;
      let placedRun: number[] = [];

      for (const s of allowed) {
        const run: number[] = [];
        let ok = true;
        for (let k = 0; k < need; k++) {
          if (!allowedSet.has(s + k) || occupied[s + k] === 1) {
            ok = false;
            break;
          }
          run.push(s + k);
        }
        if (!ok) continue;

        const dayInc = [0, 0, 0, 0, 0, 0, 0];
        for (const r of run) dayInc[grid.slotDay[r]]++;
        if (dayInc.some((c, d) => perDay[d] + c > grid.dailyCapSlots)) continue;

        if (exempt) {
          if ((s > 0 && occupied[s - 1] === 1) || (s + need < TOTAL_SLOTS && occupied[s + need] === 1)) {
            continue;
          }
        } else if (run.some((r) => runLenIfAdded(occupied, r, run) > grid.maxContiguousSlots)) {
          continue;
        }

        placedRun = run;
        break;
      }

      for (const r of placedRun) {
        occupied[r] = 1;
        perDay[grid.slotDay[r]]++;
      }
      placedByTask[task.id] = placedRun;
      unplacedByTask[task.id] = need - placedRun.length;
    } else {
      const got: number[] = [];
      for (const s of allowed) {
        if (got.length >= need) break;
        if (occupied[s] === 1 || perDay[grid.slotDay[s]] >= grid.dailyCapSlots) continue;
        if (runLenIfAdded(occupied, s, [s]) > grid.maxContiguousSlots) continue;
        occupied[s] = 1;
        perDay[grid.slotDay[s]]++;
        got.push(s);
      }
      placedByTask[task.id] = got;
      unplacedByTask[task.id] = need - got.length;
    }
  }

  const unplaced: UnplacedWork[] = tasks
    .filter((t) => (unplacedByTask[t.id] ?? 0) > 0)
    .map((t) => ({
      taskId: t.id,
      title: t.title,
      hours: (unplacedByTask[t.id] ?? 0) * 0.5,
      optional: t.optional,
    }))
    .sort((a, b) => {
      if (a.optional !== b.optional) return a.optional ? -1 : 1;
      return a.taskId.localeCompare(b.taskId);
    });

  const placedSlots = Object.values(placedByTask).reduce((s, arr) => s + arr.length, 0);
  const unplacedSlots = Object.values(unplacedByTask).reduce((s, n) => s + n, 0);

  return {
    placedByTask,
    unplacedByTask,
    partialPlan: {
      placedHours: placedSlots * 0.5,
      unplacedHours: unplacedSlots * 0.5,
      unplaced,
      basis:
        'Best effort, not a proof: required work first, then optional, earliest deadline first; sleep and fixed blocks untouched.',
    },
  };
}

function mergeSlicesFromAssignment(
  tasks: TaskItem[],
  assignment: Record<string, number[]>,
  isPartial = false
): ScheduledSlice[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const slices: ScheduledSlice[] = [];

  for (const [taskId, rawSlots] of Object.entries(assignment)) {
    const task = byId.get(taskId);
    if (!task || rawSlots.length === 0) continue;
    const sorted = [...rawSlots].sort((a, b) => a - b);

    let runStart = sorted[0];
    let prev = sorted[0];

    const flush = (s: number, eInclusive: number) => {
      const day = Math.floor(s / SLOTS_PER_DAY) as DayIndex;
      const startSlot = s % SLOTS_PER_DAY;
      const endSlot = (eInclusive % SLOTS_PER_DAY) + 1;
      slices.push({
        id: `${task.id}-${s}`,
        taskId: task.id,
        code: task.code,
        title: task.title,
        day,
        startSlot,
        endSlot,
        hours: (endSlot - startSlot) * 0.5,
        optional: task.optional,
        isPartial,
      });
    };

    for (let i = 1; i < sorted.length; i++) {
      const cur = sorted[i];
      const sameDay = Math.floor(cur / SLOTS_PER_DAY) === Math.floor(prev / SLOTS_PER_DAY);
      if (cur === prev + 1 && sameDay) {
        prev = cur;
      } else {
        flush(runStart, prev);
        runStart = cur;
        prev = cur;
      }
    }
    flush(runStart, prev);
  }

  return slices.sort((a, b) => a.day - b.day || a.startSlot - b.startSlot);
}

function extractMinimalConflict(tasks: TaskItem[], grid: GridContext): { mus: TaskItem[]; proven: boolean } {
  let mus = [...tasks];
  for (const cand of tasks) {
    if (mus.length <= 1) break;
    const trial = mus.filter((t) => t.id !== cand.id);
    const { feasible } = solveFallbackCore(trial, grid);
    if (!feasible) {
      mus = trial;
    }
  }
  return { mus, proven: false };
}

function buildCertificateInfo(
  tasksForCert: TaskItem[],
  grid: GridContext
): {
  wStart: number;
  wEnd: number;
  reqHours: number;
  availHours: number;
  shortfallHours: number;
  perDayAvailHours: { day: DayIndex; hours: number }[];
  hasExempt: boolean;
} {
  const exemptLens = (list: TaskItem[]) =>
    list
      .filter((t) => !t.splittable && taskRequiredSlots(t.effortHours) > grid.maxContiguousSlots)
      .map((t) => taskRequiredSlots(t.effortHours));

  const starts = Array.from(
    new Set(tasksForCert.map((t) => Math.max(HORIZON_START_SLOT, absSlot(t.earliestDay, t.earliestTime))))
  ).sort((a, b) => a - b);
  const ends = Array.from(
    new Set(tasksForCert.map((t) => Math.min(TOTAL_SLOTS, absSlot(t.deadlineDay, t.deadlineTime))))
  ).sort((a, b) => a - b);

  let best: {
    shortfall: number;
    negCount: number;
    wStart: number;
    wEnd: number;
    reqSlots: number;
    availSlots: number;
    contained: TaskItem[];
  } | null = null;

  for (const ws of starts) {
    for (const we of ends) {
      if (we <= ws) continue;
      const contained = tasksForCert.filter(
        (t) =>
          Math.max(HORIZON_START_SLOT, absSlot(t.earliestDay, t.earliestTime)) >= ws &&
          Math.min(TOTAL_SLOTS, absSlot(t.deadlineDay, t.deadlineTime)) <= we
      );
      if (contained.length === 0) continue;
      const reqSlots = contained.reduce((s, t) => s + taskRequiredSlots(t.effortHours), 0);
      const availSlots = availableSlotsInWindow(grid, ws, we, true, exemptLens(contained));
      const shortfall = reqSlots - availSlots;
      const negCount = -contained.length;
      if (
        best === null ||
        shortfall > best.shortfall ||
        (shortfall === best.shortfall && negCount > best.negCount)
      ) {
        best = { shortfall, negCount, wStart: ws, wEnd: we, reqSlots, availSlots, contained };
      }
    }
  }

  const chosen = best ?? {
    shortfall: 0,
    negCount: -tasksForCert.length,
    wStart: starts[0] ?? HORIZON_START_SLOT,
    wEnd: ends[ends.length - 1] ?? TOTAL_SLOTS,
    reqSlots: tasksForCert.reduce((s, t) => s + taskRequiredSlots(t.effortHours), 0),
    availSlots: availableSlotsInWindow(
      grid,
      starts[0] ?? HORIZON_START_SLOT,
      ends[ends.length - 1] ?? TOTAL_SLOTS,
      true,
      exemptLens(tasksForCert)
    ),
    contained: tasksForCert,
  };

  const startDay = Math.floor(chosen.wStart / SLOTS_PER_DAY) as DayIndex;
  const endDay = Math.min(6, Math.floor((chosen.wEnd - 1) / SLOTS_PER_DAY)) as DayIndex;
  const perDayAvailHours: { day: DayIndex; hours: number }[] = [];
  for (let d = startDay; d <= endDay; d++) {
    const ds = Math.max(chosen.wStart, d * SLOTS_PER_DAY);
    const de = Math.min(chosen.wEnd, (d + 1) * SLOTS_PER_DAY);
    const slots = availableSlotsInWindow(grid, ds, de, true, exemptLens(chosen.contained));
    perDayAvailHours.push({ day: d as DayIndex, hours: slots * 0.5 });
  }

  return {
    wStart: chosen.wStart,
    wEnd: chosen.wEnd,
    reqHours: chosen.reqSlots * 0.5,
    availHours: chosen.availSlots * 0.5,
    shortfallHours: Math.max(0, chosen.shortfall) * 0.5,
    perDayAvailHours,
    hasExempt: exemptLens(tasksForCert).length > 0,
  };
}

function runGreedyEDF(tasks: TaskItem[], grid: GridContext, solverSucceeded: boolean): GreedyComparison {
  const ordered = [...tasks].sort((a, b) => {
    const dlA = absSlot(a.deadlineDay, a.deadlineTime);
    const dlB = absSlot(b.deadlineDay, b.deadlineTime);
    if (dlA !== dlB) return dlA - dlB;
    const esA = absSlot(a.earliestDay, a.earliestTime);
    const esB = absSlot(b.earliestDay, b.earliestTime);
    if (esA !== esB) return esA - esB;
    return a.id.localeCompare(b.id);
  });

  const occupied = new Uint8Array(TOTAL_SLOTS);
  const perDay = [0, 0, 0, 0, 0, 0, 0];
  const missed: string[] = [];
  const assignment: Record<string, number[]> = {};

  for (const task of ordered) {
    const req = taskRequiredSlots(task.effortHours);
    const allowed = allowedSlotsForTask(task, grid).filter(
      (s) => occupied[s] === 0 && perDay[grid.slotDay[s]] < grid.dailyCapSlots
    );
    let chosen: number[] = [];

    if (!task.splittable) {
      const allowedSet = new Set(allowed);
      const exempt = req > grid.maxContiguousSlots;
      for (const s of allowed) {
        const run: number[] = [];
        let ok = true;
        for (let k = 0; k < req; k++) {
          if (!allowedSet.has(s + k)) {
            ok = false;
            break;
          }
          run.push(s + k);
        }
        if (!ok) continue;
        const dayInc = [0, 0, 0, 0, 0, 0, 0];
        for (const r of run) dayInc[grid.slotDay[r]]++;
        if (dayInc.some((c, d) => perDay[d] + c > grid.dailyCapSlots)) continue;
        if (exempt) {
          if ((s > 0 && occupied[s - 1] === 1) || (s + req < TOTAL_SLOTS && occupied[s + req] === 1)) continue;
        } else if (run.some((r) => runLenIfAdded(occupied, r, run) > grid.maxContiguousSlots)) {
          continue;
        }
        chosen = run;
        break;
      }
    } else {
      const got: number[] = [];
      for (const s of allowed) {
        if (got.length >= req) break;
        if (occupied[s] === 1 || perDay[grid.slotDay[s]] >= grid.dailyCapSlots) continue;
        if (runLenIfAdded(occupied, s, got) > grid.maxContiguousSlots) continue;
        got.push(s);
        occupied[s] = 1;
        perDay[grid.slotDay[s]]++;
      }
      if (got.length < req) {
        for (const r of got) {
          occupied[r] = 0;
          perDay[grid.slotDay[r]]--;
        }
      } else {
        chosen = got;
      }
    }

    if (chosen.length < req) {
      missed.push(task.id);
    } else {
      if (!task.splittable) {
        for (const r of chosen) {
          occupied[r] = 1;
          perDay[grid.slotDay[r]]++;
        }
      }
      assignment[task.id] = chosen;
    }
  }

  const greedySucceeded = missed.length === 0;
  const missedTitles = ordered.filter((t) => missed.includes(t.id)).map((t) => t.title);
  const scheduledSlots = Object.values(assignment).reduce((s, a) => s + a.length, 0);

  let explanation: string;
  if (!greedySucceeded && solverSucceeded) {
    explanation = `Greedy Earliest-Deadline-First failed on ${missedTitles.join(', ')} because it committed early slots greedily without lookahead; browser fallback found a valid schedule.`;
  } else if (greedySucceeded && solverSucceeded) {
    explanation = 'Both Greedy EDF and the browser fallback found a feasible schedule for this instance.';
  } else if (greedySucceeded && !solverSucceeded) {
    explanation =
      'Greedy placed every task, so a schedule exists in this estimate; the exact check has not confirmed it yet.';
  } else {
    explanation = 'This browser estimate could not fit the work; that is not a proof. The exact check decides.';
  }

  return {
    greedySucceeded,
    greedyScheduledHours: scheduledSlots * 0.5,
    greedyMissedTasks: missed,
    greedySlices: mergeSlicesFromAssignment(tasks, assignment, false),
    solverSucceeded,
    explanation,
  };
}

export function applyFixAction(
  tasks: TaskItem[],
  dailyCapHours: number,
  action: FixSuggestion['action']
): { tasks: TaskItem[]; dailyCapHours: number } {
  if (action.type === 'split' && action.taskId) {
    return {
      tasks: tasks.map((t) => (t.id === action.taskId ? { ...t, splittable: true, minBlockSlots: 1 } : t)),
      dailyCapHours,
    };
  }
  if (action.type === 'drop_optional' && action.taskId) {
    return {
      tasks: tasks.map((t) => (t.id === action.taskId ? { ...t, dropped: true } : t)),
      dailyCapHours,
    };
  }
  if (action.type === 'extension_24h' && action.taskId) {
    const daysToAdd = Math.max(1, Math.round((action.hoursDelta ?? 24) / 24));
    return {
      tasks: tasks.map((t) =>
        t.id === action.taskId
          ? { ...t, deadlineDay: Math.min(6, t.deadlineDay + daysToAdd) as DayIndex }
          : t
      ),
      dailyCapHours,
    };
  }
  if (action.type === 'scope_minus_30' && action.taskId && action.newEffortHours) {
    return {
      tasks: tasks.map((t) =>
        t.id === action.taskId ? { ...t, effortHours: action.newEffortHours! } : t
      ),
      dailyCapHours,
    };
  }
  if (action.type === 'increase_cap' && action.newCapHours) {
    return {
      tasks,
      dailyCapHours: action.newCapHours,
    };
  }
  return { tasks, dailyCapHours };
}

function evaluateRepairs(
  tasks: TaskItem[],
  fixedBlocks: FixedBlock[],
  sleep: SleepSchedule,
  dailyCapHours: number,
  mus: TaskItem[],
  weekDays: WeekDayMeta[] = WEEK_DAYS
): FixSuggestion[] {
  const grid = buildGridContext(fixedBlocks, sleep, dailyCapHours);
  const musIds = new Set(mus.map((m) => m.id));
  const active = tasks.filter((t) => !t.dropped && t.effortHours > 0);

  interface Candidate {
    kind: InterventionKind;
    task: TaskItem;
    costScore: number;
    title: string;
    titleBn: string;
    rationale: string;
    rationaleBn: string;
    costDisclosure: string;
    action: FixSuggestion['action'];
  }

  const candidates: Candidate[] = [];

  for (const t of mus) {
    if (!t.splittable) {
      candidates.push({
        kind: 'split',
        task: t,
        costScore: 10.0,
        title: `Split '${t.title}' into 30-min blocks`,
        titleBn: `'${t.titleBn ?? t.title}' কাজটি ভাগ করুন`,
        rationale: 'No deadline or scope change; splits continuous session across open slots (sleep untouched).',
        rationaleBn: 'সময়সীমা না বদলে খোলা স্লটে ভাগ করে বসানো যাবে (ঘুম অক্ষুণ্ণ)।',
        costDisclosure: 'Cost 10.0 · No deadline or scope change',
        action: { type: 'split', taskId: t.id },
      });
    }
  }

  for (const t of active) {
    if (t.optional) {
      const inMusBonus = musIds.has(t.id) ? 0 : 5.0;
      candidates.push({
        kind: 'drop_optional',
        task: t,
        costScore: 14.0 + t.effortHours + inMusBonus,
        title: `Drop optional: ${t.title}`,
        titleBn: `ঐচ্ছিক কাজ বাদ দিন: ${t.titleBn ?? t.title}`,
        rationale: `Removes optional task (-${t.effortHours.toFixed(1)}h); mandatory deadlines & sleep untouched.`,
        rationaleBn: `ঐচ্ছিক কাজটি (-${t.effortHours.toFixed(1)} ঘণ্টা) সরালে বাধ্যতামূলক কাজ ও ঘুম অক্ষুণ্ণ থাকে।`,
        costDisclosure: `Cost ${(14 + t.effortHours + inMusBonus).toFixed(1)} · Mandatory work untouched`,
        action: { type: 'drop_optional', taskId: t.id },
      });
    }
  }

  const musOrderedForExt = [...mus].sort((a, b) => {
    if (a.optional !== b.optional) return a.optional ? -1 : 1;
    if (a.code === 'CSE 333' && b.code !== 'CSE 333') return -1;
    if (b.code === 'CSE 333' && a.code !== 'CSE 333') return 1;
    return a.id.localeCompare(b.id);
  });

  for (const t of musOrderedForExt) {
    if (t.deadlineDay >= 6) continue;
    const nextDay = weekDays[t.deadlineDay + 1];
    candidates.push({
      kind: 'extension_24h',
      task: t,
      costScore: 20.0,
      title: `Extend ${t.code} +24h`,
      titleBn: `${t.code} +২৪ ঘণ্টা এক্সটেনশন নিন`,
      rationale: `Shifts ${t.title} deadline to ${nextDay.shortEn} ${t.deadlineTime}; sleep & fixed blocks untouched.`,
      rationaleBn: `জমার সময় ${nextDay.shortBn} ${t.deadlineTime}-এ সরিয়ে ঘুম ও ক্লাস অক্ষুণ্ণ রাখে।`,
      costDisclosure: 'Cost 20.0 · Requires +24h extension approval',
      action: { type: 'extension_24h', taskId: t.id, hoursDelta: 24 },
    });
  }

  for (const t of mus) {
    const newEffort = Math.max(0.5, Math.round(t.effortHours * 0.7 * 2) / 2);
    if (newEffort >= t.effortHours) continue;
    const saved = t.effortHours - newEffort;
    candidates.push({
      kind: 'scope_minus_30',
      task: t,
      costScore: 28.0 + saved * 2.0,
      title: `Reduce ${t.code} scope 30% (${t.effortHours.toFixed(1)}h → ${newEffort.toFixed(1)}h)`,
      titleBn: `${t.code} পরিধি ৩০% কমান (${t.effortHours.toFixed(1)}h → ${newEffort.toFixed(1)}h)`,
      rationale: `Cuts ${saved.toFixed(1)}h of lower-priority scope; sleep & deadlines untouched.`,
      rationaleBn: `${saved.toFixed(1)} ঘণ্টা বাড়তি অংশ কমালে ঘুম ও ডেডলাইন ঠিক থাকে।`,
      costDisclosure: `Cost ${(28 + saved * 2).toFixed(1)} · Cuts ${saved.toFixed(1)}h scope`,
      action: { type: 'scope_minus_30', taskId: t.id, newEffortHours: newEffort },
    });
  }

  const evaluated: FixSuggestion[] = candidates.map((c) => {
    const next = applyFixAction(tasks, dailyCapHours, c.action);
    const nextActive = next.tasks.filter((t) => !t.dropped && t.effortHours > 0);
    const { feasible } = solveFallbackCore(nextActive, grid);
    const cert = buildCertificateInfo(nextActive, grid);
    const headroom = feasible ? Math.max(0.5, Math.round((cert.availHours - cert.reqHours) * 2) / 2) : 0;
    const remShort = feasible ? 0 : cert.shortfallHours;

    return {
      id: `fix-${c.kind}-${c.task.id}`,
      rank: 0,
      kind: c.kind,
      title: c.title,
      titleBn: c.titleBn,
      rationale: c.rationale,
      rationaleBn: c.rationaleBn,
      costDisclosure: c.costDisclosure,
      costScore: c.costScore,
      fixesInfeasibility: feasible,
      remainingShortfallHours: remShort,
      outcomeLabel: feasible
        ? `Week fits — ${headroom.toFixed(1)}h headroom`
        : `Shortfall drops to ${remShort.toFixed(1)}h`,
      outcomeLabelBn: feasible
        ? `সপ্তাহ আঁটবে — ${headroom.toFixed(1)}h বাড়তি সময়`
        : `ঘাটতি কমে ${remShort.toFixed(1)}h`,
      newHeadroomHours: headroom,
      action: c.action,
      includesExtensionTemplate: c.kind === 'extension_24h' && !c.task.optional,
      targetTaskId: c.task.id,
    };
  });

  evaluated.sort((a, b) => {
    if (a.fixesInfeasibility !== b.fixesInfeasibility) return a.fixesInfeasibility ? -1 : 1;
    if (a.costScore !== b.costScore) return a.costScore - b.costScore;
    return a.remainingShortfallHours - b.remainingShortfallHours;
  });

  if (!evaluated.some((e) => e.fixesInfeasibility)) {
    const bump = Math.min(10.0, dailyCapHours + 1.5);
    if (bump > dailyCapHours) {
      const bumpGrid = buildGridContext(fixedBlocks, sleep, bump);
      const { feasible } = solveFallbackCore(active, bumpGrid);
      const cert = buildCertificateInfo(active, bumpGrid);
      const headroom = feasible ? Math.max(0.5, cert.availHours - cert.reqHours) : 0;
      evaluated.unshift({
        id: `fix-cap-${bump}`,
        rank: 1,
        kind: 'increase_cap',
        title: `Raise daily focus cap to ${bump.toFixed(1)}h/day`,
        titleBn: `দৈনিক মনোযোগের সীমা ${bump.toFixed(1)}h করুন`,
        rationale: `Adds focus capacity while keeping ${sleep.sleepStart}–${sleep.sleepEnd} sleep protected.`,
        rationaleBn: `${sleep.sleepStart}–${sleep.sleepEnd} ঘুম সুরক্ষিত রেখে দৈনিক সময় বাড়ায়।`,
        costDisclosure: 'Fallback cap adjustment · Sleep untouched',
        costScore: 25,
        fixesInfeasibility: feasible,
        remainingShortfallHours: feasible ? 0 : cert.shortfallHours,
        outcomeLabel: feasible ? `Week fits — ${headroom.toFixed(1)}h headroom` : `Shortfall ${cert.shortfallHours.toFixed(1)}h`,
        outcomeLabelBn: feasible ? `সপ্তাহ আঁটবে — ${headroom.toFixed(1)}h বাড়তি` : `ঘাটতি ${cert.shortfallHours.toFixed(1)}h`,
        newHeadroomHours: headroom,
        action: { type: 'increase_cap', newCapHours: bump },
      });
    }
  }

  return evaluated.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

function computeUncertaintyBand(
  tasks: TaskItem[],
  grid: GridContext,
  expectedStatus: SolverStatus
): UncertaintyBand {
  const lowTasks = tasks.map((t) => ({
    ...t,
    effortHours: t.lowEffortHours ?? Math.min(t.effortHours, Math.max(0.5, t.effortHours - 0.5)),
  }));
  const highTasks = tasks.map((t) => ({
    ...t,
    effortHours: t.highEffortHours ?? Math.min(168, t.effortHours + 0.5),
  }));

  const lowStatus: SolverStatus = solveFallbackCore(lowTasks, grid).feasible ? 'FEASIBLE' : 'INFEASIBLE';
  const highStatus: SolverStatus = solveFallbackCore(highTasks, grid).feasible ? 'FEASIBLE' : 'INFEASIBLE';

  let label: UncertaintyLabel = 'infeasible';
  let explanation = 'Does not fit at expected effort in this browser estimate.';
  if (expectedStatus === 'FEASIBLE' && highStatus === 'FEASIBLE') {
    label = 'robustly_feasible';
    explanation = 'Feasible even under high-effort overrun estimates with sleep protected.';
  } else if (expectedStatus === 'FEASIBLE' && highStatus === 'INFEASIBLE') {
    label = 'fragile';
    explanation = 'Fits at expected effort, but breaks if tasks take high-estimate hours.';
  }

  return {
    lowStatus,
    expectedStatus,
    highStatus,
    label,
    lowTotalHours: lowTasks.reduce((s, t) => s + t.effortHours, 0),
    expectedTotalHours: tasks.reduce((s, t) => s + t.effortHours, 0),
    highTotalHours: highTasks.reduce((s, t) => s + t.effortHours, 0),
    explanation,
  };
}

/**
 * Non-authoritative browser fallback estimator.
 * Always marks `engineSource: 'ts-fallback'` so the UI never presents it as
 * an OR-Tools CP-SAT proof.
 */
export function estimateWeekFeasibilityFallback(
  tasks: TaskItem[],
  fixedBlocks: FixedBlock[],
  sleep: SleepSchedule,
  dailyCapHours: number,
  weekDays: WeekDayMeta[] = WEEK_DAYS
): SolverResult {
  const grid = buildGridContext(fixedBlocks, sleep, dailyCapHours);
  const sleepCompression = analyzeSleepCompression(sleep, fixedBlocks);
  const active = tasks.filter((t) => !t.dropped && t.effortHours > 0);

  const warnings = [...grid.warnings];
  if (sleepCompression.compressedPerNightHours > 0) {
    warnings.push(
      `Sleep is compressed by ${sleepCompression.compressedPerNightHours.toFixed(1)}h/night (${sleepCompression.compressedPerWeekHours.toFixed(1)}h/week below 8.0h baseline). Sleep remains hard-locked at ${sleep.sleepHours.toFixed(1)}h/night.`
    );
  }

  const { feasible, assignment } = solveFallbackCore(active, grid);
  const status: SolverStatus = feasible ? 'FEASIBLE' : 'INFEASIBLE';

  const uncertainty = computeUncertaintyBand(active, grid, status);
  const greedyComparison = runGreedyEDF(active, grid, feasible);

  if (feasible) {
    const slices = mergeSlicesFromAssignment(active, assignment, false);
    const cert = buildCertificateInfo(active, grid);

    const slotTask = new Map<number, string>();
    let focusBlocks = 0;
    for (const [tid, slots] of Object.entries(assignment)) {
      const ord = [...slots].sort((a, b) => a - b);
      for (let i = 0; i < ord.length; i++) {
        if (i === 0 || ord[i - 1] !== ord[i] - 1) focusBlocks++;
        slotTask.set(ord[i], tid);
      }
    }
    let contextSwitches = 0;
    for (const [s, tid] of slotTask.entries()) {
      const nxt = slotTask.get(s + 1);
      if (nxt !== undefined && nxt !== tid) contextSwitches++;
    }

    const usedPerDay = [0, 0, 0, 0, 0, 0, 0];
    for (const slots of Object.values(assignment)) {
      for (const s of slots) usedPerDay[grid.slotDay[s]]++;
    }
    const slackPerDay: DaySlack[] = weekDays.map((d) => {
      const capSlots = Math.min(grid.openByDay[d.index].length, grid.dailyCapSlots);
      return {
        day: d.index,
        slackHours: Math.max(0, capSlots - usedPerDay[d.index]) * 0.5,
        capacityHours: capSlots * 0.5,
      };
    });

    const summaries: Record<string, TaskScheduleSummary> = {};
    for (const t of tasks) {
      const reqH = taskRequiredSlots(t.effortHours) * 0.5;
      summaries[t.id] = {
        taskId: t.id,
        requiredHours: reqH,
        scheduledHours: t.dropped ? 0 : (assignment[t.id]?.length ?? 0) * 0.5,
        shortfallHours: 0,
        fits: true,
      };
    }

    const startDay = Math.floor(cert.wStart / SLOTS_PER_DAY) as DayIndex;
    const startTime = slotToTime(cert.wStart % SLOTS_PER_DAY);
    const endDay = Math.min(6, Math.floor((cert.wEnd - 1) / SLOTS_PER_DAY)) as DayIndex;
    const endTimeRaw = cert.wEnd % SLOTS_PER_DAY;
    const endTime = endTimeRaw === 0 ? '24:00' : slotToTime(endTimeRaw);

    const sdMeta = weekDays[startDay];
    const edMeta = weekDays[endDay];
    const headroomHours = Math.max(0, Math.round((cert.availHours - cert.reqHours) * 2) / 2);

    return {
      engineSource: 'ts-fallback',
      status: 'FEASIBLE',
      feasible: true,
      shortfallHours: 0,
      headroomHours,
      requiredHours: cert.reqHours,
      availableHours: cert.availHours,
      busyWindowLabel: `${sdMeta.shortEn} ${sdMeta.dateEn} ${startTime}–${edMeta.shortEn} ${edMeta.dateEn} ${endTime}`,
      busyWindowLabelBn: `${sdMeta.shortBn} ${sdMeta.dateBn} ${startTime}–${edMeta.shortBn} ${edMeta.dateBn} ${endTime}`,
      bottleneckStartDay: startDay,
      bottleneckStartTime: startTime,
      bottleneckDay: endDay,
      bottleneckTime: endTime,
      minimalConflictIds: [],
      minimalConflictTitles: [],
      minimalityProven: false,
      capacityBasis: `Non-authoritative browser fallback: counts 30-min slots outside sleep and fixed blocks under ${dailyCapHours.toFixed(1)}h/day cap and >=30-min break every ${DEFAULT_MAX_CONTIGUOUS_HOURS.toFixed(1)}h.`,
      modelAssumptions: [
        'Computed by the offline browser fallback because the FastAPI CP-SAT backend is unreachable.',
        'Work is modeled in 30-minute slots; effort is rounded up to the next slot.',
        'Sleep is locked and never cut to manufacture feasibility.',
      ],
      dailyBreakdownText: cert.perDayAvailHours.map((p) => `${weekDays[p.day].shortEn} ${p.hours.toFixed(1)}h`).join(' + '),
      dailyBreakdownTextBn: cert.perDayAvailHours.map((p) => `${weekDays[p.day].shortBn} ${p.hours.toFixed(1)}h`).join(' + '),
      warnings,
      sleepCompression,
      slices,
      taskSummaries: summaries,
      partialPlan: null,
      slackPerDay,
      focusBlocks,
      contextSwitches,
      uncertainty,
      greedyComparison,
      fixes: [],
    };
  }

  const { mus, proven } = extractMinimalConflict(active, grid);
  const cert = buildCertificateInfo(mus, grid);
  const { placedByTask, unplacedByTask, partialPlan } = runBestEffortPartial(active, grid);
  const slices = mergeSlicesFromAssignment(active, placedByTask, true);
  const fixes = evaluateRepairs(tasks, fixedBlocks, sleep, dailyCapHours, mus, weekDays);

  const summaries: Record<string, TaskScheduleSummary> = {};
  for (const t of tasks) {
    if (t.dropped) {
      summaries[t.id] = { taskId: t.id, requiredHours: t.effortHours, scheduledHours: 0, shortfallHours: 0, fits: true };
    } else {
      const placedH = (placedByTask[t.id]?.length ?? 0) * 0.5;
      const unplacedH = (unplacedByTask[t.id] ?? 0) * 0.5;
      summaries[t.id] = {
        taskId: t.id,
        requiredHours: taskRequiredSlots(t.effortHours) * 0.5,
        scheduledHours: placedH,
        shortfallHours: unplacedH,
        fits: unplacedH === 0,
      };
    }
  }

  const startDay = Math.floor(cert.wStart / SLOTS_PER_DAY) as DayIndex;
  const startTime = slotToTime(cert.wStart % SLOTS_PER_DAY);
  const endDay = Math.min(6, Math.floor((cert.wEnd - 1) / SLOTS_PER_DAY)) as DayIndex;
  const endTimeRaw = cert.wEnd % SLOTS_PER_DAY;
  const endTime = endTimeRaw === 0 ? '24:00' : slotToTime(endTimeRaw);

  const sdMeta = weekDays[startDay];
  const edMeta = weekDays[endDay];

  return {
    engineSource: 'ts-fallback',
    status: 'INFEASIBLE',
    feasible: false,
    shortfallHours: cert.shortfallHours,
    headroomHours: 0,
    requiredHours: cert.reqHours,
    availableHours: cert.availHours,
    busyWindowLabel: `${sdMeta.shortEn} ${sdMeta.dateEn} ${startTime}–${edMeta.shortEn} ${edMeta.dateEn} ${endTime}`,
    busyWindowLabelBn: `${sdMeta.shortBn} ${sdMeta.dateBn} ${startTime}–${edMeta.shortBn} ${edMeta.dateBn} ${endTime}`,
    bottleneckStartDay: startDay,
    bottleneckStartTime: startTime,
    bottleneckDay: endDay,
    bottleneckTime: endTime,
    minimalConflictIds: mus.map((m) => m.id),
    minimalConflictTitles: mus.map((m) => m.title),
    minimalityProven: proven,
    capacityBasis: `Non-authoritative browser fallback: counts 30-min slots outside sleep and fixed blocks under ${dailyCapHours.toFixed(1)}h/day cap and >=30-min break every ${DEFAULT_MAX_CONTIGUOUS_HOURS.toFixed(1)}h.`,
    modelAssumptions: [
      'Computed by the offline browser fallback because the FastAPI CP-SAT backend is unreachable.',
      'Work is modeled in 30-minute slots; effort is rounded up to the next slot.',
      'Sleep is locked and never cut to manufacture feasibility.',
    ],
    dailyBreakdownText: cert.perDayAvailHours.map((p) => `${weekDays[p.day].shortEn} ${p.hours.toFixed(1)}h`).join(' + '),
    dailyBreakdownTextBn: cert.perDayAvailHours.map((p) => `${weekDays[p.day].shortBn} ${p.hours.toFixed(1)}h`).join(' + '),
    warnings,
    sleepCompression,
    slices,
    taskSummaries: summaries,
    partialPlan,
    slackPerDay: [],
    focusBlocks: 0,
    contextSwitches: 0,
    uncertainty,
    greedyComparison,
    fixes,
  };
}
