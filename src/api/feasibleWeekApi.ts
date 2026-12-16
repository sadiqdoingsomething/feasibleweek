import demoFallbackRaw from '../../app/static/demo-fallback.json';
import { WEEK_DAYS, WeekDayMeta } from '../data/demoWeek';
import { addDaysIso, buildWeekDays, DEMO_WEEK_START_ISO, minutesFromWeekStart, WEEK_MINUTES, weekRangeLabel } from '../utils/week';
import {
  analyzeSleepCompression,
  BASELINE_SLEEP_HOURS,
  ceilHalfHour,
  estimateWeekFeasibilityFallback,
  taskRequiredSlots,
} from '../solver/fallbackEstimator';
import {
  CitedField,
  DayIndex,
  DaySlack,
  EngineSource,
  FixedBlock,
  FixSuggestion,
  GreedyComparison,
  InterventionKind,
  NoticeParseOutput,
  ParsedNoticeTask,
  PartialPlan,
  ProofNote,
  ScheduledSlice,
  SleepSchedule,
  SolverResult,
  SolverStatus,
  TaskItem,
  TaskScheduleSummary,
  UncertaintyBand,
} from '../types/planner';
import { parseClassNotice } from '../utils/noticeParser';

// ---------------------------------------------------------------------------
// Exact Pydantic schema mirror of app/models.py (ConfigDict(extra="forbid"))
// ---------------------------------------------------------------------------

export interface ApiTaskInput {
  id: string;
  title: string;
  effort_hours: number;
  low_effort_hours: number | null;
  high_effort_hours: number | null;
  earliest_start: string | null;
  deadline: string;
  optional: boolean;
  splittable: boolean;
  min_block_slots: number;
}

export interface ApiFixedBlockInput {
  id: string;
  title: string;
  start: string;
  end: string;
  kind: 'class' | 'lab' | 'work' | 'personal' | 'other';
}

export interface ApiSolveRequest {
  tasks: ApiTaskInput[];
  fixed_blocks: ApiFixedBlockInput[];
  sleep_hours_per_night: number;
  sleep_start_hour: number;
  max_focus_hours_per_day: number;
  max_contiguous_focus_hours: number;
  start_datetime: string;
  horizon_days: number;
  solver_time_limit_s: number;
  include_greedy_comparison: boolean;
  include_repairs: boolean;
  include_uncertainty: boolean;
}

export interface ApiScheduledBlock {
  kind: 'sleep' | 'fixed' | 'task';
  ref_id: string | null;
  label: string;
  start: string;
  end: string;
  slot_start: number;
  slot_end: number;
  hours: number;
}

export interface ApiCertificate {
  window_start: string;
  window_end: string;
  required_hours: number;
  available_hours: number;
  shortfall_hours: number;
  shortfall_definition?: string;
  tasks: string[];
  minimal_conflict_tasks: string[];
  minimal_conflict_titles: string[];
  conflict_label: 'minimal_conflict_set' | 'conflict_set_unverified_minimality';
  minimality_proven: boolean;
  reason: string;
  capacity_basis?: string;
  model_assumptions?: string[];
}

export interface ApiRepairIntervention {
  rank: number;
  kind: 'extension_24h' | 'drop_optional' | 'scope_minus_30' | 'split';
  target_task_id: string;
  target_task_title: string;
  description: string;
  cost_disclosure: string;
  cost_score: number;
  resulting_status: SolverStatus;
  solver_proof_note: string;
  fixes_infeasibility: boolean;
  remaining_shortfall_hours: number | null;
  remaining_shortfall_is_estimate?: boolean;
  remaining_shortfall_label?: string;
  before_summary: string;
  after_summary: string;
  original_preserved: boolean;
  patched_request?: ApiSolveRequest;
}

export interface ApiSolveResponse {
  status: SolverStatus;
  verdict_headline: string;
  verdict_detail: string;
  validation_errors: string[];
  warnings: string[];
  scheduled_blocks: ApiScheduledBlock[];
  sleep_windows: ApiScheduledBlock[];
  certificate: ApiCertificate | null;
  repairs: ApiRepairIntervention[];
  cost_function_disclosure: string | null;
  original_summary: string | null;
  uncertainty: {
    low_status: SolverStatus;
    expected_status: SolverStatus;
    high_status: SolverStatus;
    label: UncertaintyBand['label'];
    low_total_hours: number;
    expected_total_hours: number;
    high_total_hours: number;
    explanation: string;
  } | null;
  greedy_comparison: {
    greedy_succeeded: boolean;
    greedy_scheduled_hours: number;
    greedy_missed_tasks: string[];
    greedy_blocks?: ApiScheduledBlock[];
    solver_succeeded: boolean;
    explanation: string;
  } | null;
  renegotiation_draft: string | null;
  stats: {
    status_name: string;
    wall_time_s: number;
    horizon_days: number;
    total_slots: number;
    sleep_slots_protected: number;
    fixed_slots: number;
    task_slots_required: number;
    context_switches?: number;
    focus_blocks?: number;
  } | null;
  partial_plan: {
    placed_hours: number;
    unplaced_hours: number;
    unplaced: { task_id: string; title: string; hours: number; optional: boolean }[];
    blocks?: ApiScheduledBlock[];
    basis?: string;
  } | null;
  slack_per_day: { date: string; slack_hours: number; capacity_hours: number }[];
  slack_basis?: string;
}

export interface DemoFallbackBundle {
  synthetic_label: string;
  ai_required: boolean;
  scenarios: {
    sust_crunch_week: {
      label: string;
      request: ApiSolveRequest;
      initial_solution: ApiSolveResponse;
    };
    greedy_counterexample: {
      label: string;
      request: ApiSolveRequest;
      initial_solution: ApiSolveResponse;
    };
  };
}

export const DEMO_FALLBACK_BUNDLE = demoFallbackRaw as unknown as DemoFallbackBundle;

const HORIZON_START_ISO = `${DEMO_WEEK_START_ISO}T08:00:00`;

function dayAndTimeToIso(day: DayIndex, time: string, weekDays: WeekDayMeta[] = WEEK_DAYS): string {
  const isoDate = weekDays[day]?.isoDate ?? weekDays[0].isoDate;
  if (time === '24:00') return `${addDaysIso(isoDate, 1)}T00:00:00`;
  const [hRaw, mRaw] = time.split(':');
  const h = String(Math.max(0, Math.min(23, Number(hRaw) || 0))).padStart(2, '0');
  const m = String(Math.max(0, Math.min(59, Number(mRaw) || 0))).padStart(2, '0');
  return `${isoDate}T${h}:${m}:00`;
}

/** Null when outside the selected week — never clamped into it. */
function isoToDayAndSlot(
  isoStr: string,
  weekStartIso = DEMO_WEEK_START_ISO,
  mode: 'floor' | 'ceil' = 'floor'
): { day: DayIndex; slotInDay: number; timeStr: string; flooredFrom: string | null } | null {
  const diffMin = minutesFromWeekStart(isoStr, weekStartIso);
  if (diffMin === null || diffMin < 0 || diffMin > WEEK_MINUTES) return null;
  const exactSlots = diffMin / 30;
  const totalSlots = mode === 'ceil' ? Math.ceil(exactSlots) : Math.floor(exactSlots);
  if (totalSlots > 7 * 48) return null;
  const flooredFrom = mode === 'floor' && exactSlots !== totalSlots
    ? isoStr.slice(11, 16) : null;
  if (totalSlots === 7 * 48) return { day: 6, slotInDay: 48, timeStr: '24:00', flooredFrom };
  const day = Math.floor(totalSlots / 48) as DayIndex;
  const slotInDay = totalSlots % 48;
  const hh = String(Math.floor((slotInDay * 30) / 60)).padStart(2, '0');
  const mm = String((slotInDay * 30) % 60).padStart(2, '0');
  return { day, slotInDay, timeStr: `${hh}:${mm}`, flooredFrom };
}

function formatDayTimeLabel(isoStr: string, lang: 'en' | 'bn', weekStartIso = DEMO_WEEK_START_ISO): string {
  const weekDays = buildWeekDays(weekStartIso);
  const diffMin = minutesFromWeekStart(isoStr, weekStartIso);
  if (diffMin === null || diffMin < 0 || diffMin > WEEK_MINUTES) return isoStr.slice(0, 16).replace('T', ' ');
  if (diffMin > 0 && diffMin % (24 * 60) === 0) {
    const prevDay = (diffMin / (24 * 60) - 1) as DayIndex;
    const meta = weekDays[prevDay];
    return `${lang === 'bn' ? meta.shortBn : meta.shortEn} ${lang === 'bn' ? meta.dateBn : meta.dateEn} 24:00`;
  }
  const parsed = isoToDayAndSlot(isoStr, weekStartIso);
  if (!parsed) return isoStr.slice(0, 16).replace('T', ' ');
  const meta = weekDays[parsed.day];
  return `${lang === 'bn' ? meta.shortBn : meta.shortEn} ${lang === 'bn' ? meta.dateBn : meta.dateEn} ${parsed.timeStr}`;
}

export function toApiSolveRequest(
  tasks: TaskItem[],
  fixedBlocks: FixedBlock[],
  sleep: SleepSchedule,
  dailyCapHours: number,
  horizonDays = 7,
  weekStartIso = DEMO_WEEK_START_ISO
): ApiSolveRequest {
  const weekDays = buildWeekDays(weekStartIso);
  const startHr = Math.max(0, Math.min(23, Number(sleep.sleepStart.split(':')[0]) || 23));
  const activeTasks = tasks.filter((t) => !t.dropped && t.effortHours > 0);
  const enabledFixed = fixedBlocks.filter((f) => f.enabled);

  return {
    tasks: activeTasks.map((t) => ({
      id: t.id,
      title: t.title,
      effort_hours: t.effortHours,
      low_effort_hours: t.lowEffortHours ?? null,
      high_effort_hours: t.highEffortHours ?? null,
      earliest_start: dayAndTimeToIso(t.earliestDay, t.earliestTime, weekDays),
      deadline: dayAndTimeToIso(t.deadlineDay, t.deadlineTime, weekDays),
      optional: Boolean(t.optional),
      splittable: Boolean(t.splittable),
      min_block_slots: Math.max(1, Math.min(48, t.minBlockSlots ?? 1)),
    })),
    fixed_blocks: enabledFixed.map((f) => ({
      id: f.id,
      title: f.title,
      start: dayAndTimeToIso(f.day, f.startTime, weekDays),
      end: dayAndTimeToIso(f.day, f.endTime, weekDays),
      kind: f.kind,
    })),
    sleep_hours_per_night: sleep.sleepHours,
    sleep_start_hour: startHr,
    max_focus_hours_per_day: dailyCapHours,
    max_contiguous_focus_hours: 3.0,
    start_datetime: `${weekStartIso}T08:00:00`,
    horizon_days: horizonDays,
    solver_time_limit_s: 2.0,
    include_greedy_comparison: true,
    include_repairs: true,
    include_uncertainty: true,
  };
}

function mapScheduledBlocksToSlices(
  blocks: ApiScheduledBlock[],
  tasksById: Map<string, TaskItem>,
  isPartial: boolean,
  weekStartIso = DEMO_WEEK_START_ISO
): ScheduledSlice[] {
  const out: ScheduledSlice[] = [];
  for (const blk of blocks) {
    if (blk.kind !== 'task' || !blk.ref_id) continue;
    const task = tasksById.get(blk.ref_id);
    const startMin = minutesFromWeekStart(blk.start, weekStartIso);
    const endMin = minutesFromWeekStart(blk.end, weekStartIso);
    if (startMin === null || endMin === null || endMin <= startMin) continue;
    // Outside-week segments are skipped, never clamped onto Mon/Sun.
    let curMin = Math.max(0, startMin);
    const clippedEnd = Math.min(WEEK_MINUTES, endMin);
    while (curMin < clippedEnd) {
      const dayIdx = Math.floor(curMin / (24 * 60)) as DayIndex;
      const dayStartMin = dayIdx * 24 * 60;
      const segEndMin = Math.min(clippedEnd, dayStartMin + 24 * 60);
      const startSlot = Math.round((curMin - dayStartMin) / 30);
      const endSlot = Math.max(startSlot + 1, Math.round((segEndMin - dayStartMin) / 30));
      out.push({
        id: `${blk.ref_id}-${dayIdx}-${startSlot}${isPartial ? '-p' : ''}`,
        taskId: blk.ref_id,
        code: task?.code ?? blk.ref_id.toUpperCase(),
        title: task?.title ?? blk.label.replace(/^\[Greedy\]\s*/i, ''),
        day: dayIdx, startSlot, endSlot,
        hours: (endSlot - startSlot) * 0.5,
        optional: task?.optional ?? false, isPartial,
      });
      curMin = segEndMin;
    }
  }
  return out.sort((a, b) => a.day - b.day || a.startSlot - b.startSlot);
}

function mapRepairKind(kind: ApiRepairIntervention['kind']): InterventionKind {
  return kind;
}

function localizeRepairTitleBn(r: ApiRepairIntervention, task?: TaskItem): string {
  const title = task?.titleBn ?? r.target_task_title;
  if (r.kind === 'drop_optional') return `ঐচ্ছিক কাজ বাদ দিন: ${title}`;
  if (r.kind === 'extension_24h') return `${task?.code ?? title} +২৪ ঘণ্টা এক্সটেনশন নিন`;
  if (r.kind === 'split') return `'${title}' কাজটি ভাগ করুন`;
  return `${task?.code ?? title} পরিধি ৩০% কমান`;
}

function localizeRepairRationaleBn(r: ApiRepairIntervention): string {
  if (r.kind === 'drop_optional') {
    return 'ঐচ্ছিক কাজটি সরালে বাধ্যতামূলক কাজ ও ঘুম অক্ষুণ্ণ থাকে।';
  }
  if (r.kind === 'extension_24h') {
    return 'জমার সময় +২৪ ঘণ্টা সরিয়ে ঘুম ও ক্লাস অক্ষুণ্ণ রাখে।';
  }
  if (r.kind === 'split') {
    return 'সময়সীমা না বদলে খোলা স্লটে ভাগ করে বসানো যাবে (ঘুম অক্ষুণ্ণ)।';
  }
  return 'কম গুরুত্বপূর্ণ অংশ ৩০% কমালে ঘুম ও ডেডলাইন ঠিক থাকে।';
}

const PROOF_NOTE_COPY: Record<string, { en: string; bn: string }> = {
  proven_optimal: { en: 'best schedule, proven best', bn: 'সেরা সূচি, প্রমাণিত' },
  best_found_feasible: {
    en: 'a working schedule, not proven best',
    bn: 'চলনসই সূচি, সেরা কিনা প্রমাণিত নয়',
  },
  proven_infeasible: { en: 'still cannot fit', bn: 'তবু ধরবে না' },
  unknown_timeout: { en: 'check ran out of time', bn: 'যাচাইয়ের সময় শেষ' },
  invalid: { en: 'needs fixing first', bn: 'আগে তথ্য ঠিক করতে হবে' },
};

export function humanProofNote(note: string | null | undefined, lang: 'en' | 'bn'): string {
  return PROOF_NOTE_COPY[note ?? '']?.[lang] ?? (lang === 'bn' ? 'যাচাই করা হয়েছে' : 'checked');
}

function proofNoteFromStatusName(
  statusName: string | undefined,
  status: SolverStatus
): ProofNote | null {
  if (statusName === 'OPTIMAL') return 'proven_optimal';
  if (status === 'FEASIBLE') return 'best_found_feasible';
  if (status === 'INFEASIBLE') return 'proven_infeasible';
  if (status === 'UNKNOWN') return 'unknown_timeout';
  if (status === 'INVALID') return 'invalid';
  return null;
}

export function fromApiSolveResponse(
  apiRes: ApiSolveResponse,
  tasks: TaskItem[],
  fixedBlocks: FixedBlock[],
  sleep: SleepSchedule,
  dailyCapHours: number,
  engineSource: Exclude<EngineSource, 'ts-fallback'>,
  weekStartIso = DEMO_WEEK_START_ISO
): SolverResult {
  const weekDays = buildWeekDays(weekStartIso);
  const tasksById = new Map(tasks.map((t) => [t.id, t]));
  const activeTasks = tasks.filter((t) => !t.dropped && t.effortHours > 0);
  const sleepCompression = analyzeSleepCompression(sleep, fixedBlocks);
  const feasible = apiRes.status === 'FEASIBLE';

  const rawSlackPerDay = apiRes.slack_per_day ?? [];
  const rawScheduledBlocks = apiRes.scheduled_blocks ?? [];
  const partialBlocks = apiRes.partial_plan?.blocks ?? [];
  const rawTaskBlocks = feasible
    ? rawScheduledBlocks.filter((b) => b.kind === 'task')
    : partialBlocks.length > 0
      ? partialBlocks
      : [];

  let slices = mapScheduledBlocksToSlices(rawTaskBlocks, tasksById, !feasible, weekStartIso);

  // If prebaked/backend infeasible response had no partial_plan.blocks (e.g. legacy JSON),
  // compute visual slice placement via fallback helper ONLY for grid display while keeping CP-SAT metrics untouched
  const fallbackMetrics = estimateWeekFeasibilityFallback(tasks, fixedBlocks, sleep, dailyCapHours, weekDays);
  if (!feasible && slices.length === 0) {
    slices = fallbackMetrics.slices;
  }

  const slackPerDay: DaySlack[] = weekDays.map((wd) => {
    const found = rawSlackPerDay.find((s) => s.date === wd.isoDate);
    if (found) {
      return {
        day: wd.index,
        slackHours: found.slack_hours,
        capacityHours: found.capacity_hours,
      };
    }
    return fallbackMetrics.slackPerDay[wd.index] ?? { day: wd.index, slackHours: 0, capacityHours: 0 };
  });

  const cert = apiRes.certificate;
  // Capacity math: one busy-window definition shared with the fallback
  // estimator (parity-tested), certificate overrides when present. Never
  // mix whole-week slack sums with busy-window required hours.
  const requiredHours = cert ? cert.required_hours : fallbackMetrics.requiredHours;
  const availableHours = cert ? cert.available_hours : fallbackMetrics.availableHours;
  const shortfallHours = cert ? cert.shortfall_hours : feasible ? 0 : fallbackMetrics.shortfallHours;
  const headroomHours = feasible ? fallbackMetrics.headroomHours : 0;

  let bStartDay: DayIndex = fallbackMetrics.bottleneckStartDay;
  let bStartTime = fallbackMetrics.bottleneckStartTime;
  let bEndDay: DayIndex = fallbackMetrics.bottleneckDay;
  let bEndTime = fallbackMetrics.bottleneckTime;

  if (cert) {
    const startParsed = isoToDayAndSlot(cert.window_start, weekStartIso);
    const endMin = minutesFromWeekStart(cert.window_end, weekStartIso);
    const endParsed = endMin !== null && endMin > 0
      ? isoToDayAndSlot(cert.window_end, weekStartIso) : null;
    if (startParsed) { bStartDay = startParsed.day; bStartTime = startParsed.timeStr; }
    if (endParsed) { bEndDay = endParsed.day; bEndTime = endParsed.timeStr; }
  }

  const busyWindowLabel = cert
    ? `${formatDayTimeLabel(cert.window_start, 'en', weekStartIso)}–${formatDayTimeLabel(cert.window_end, 'en', weekStartIso)}`
    : fallbackMetrics.busyWindowLabel;
  const busyWindowLabelBn = cert
    ? `${formatDayTimeLabel(cert.window_start, 'bn', weekStartIso)}–${formatDayTimeLabel(cert.window_end, 'bn', weekStartIso)}`
    : fallbackMetrics.busyWindowLabelBn;

  // Build task summaries
  const scheduledHoursByTask: Record<string, number> = {};
  for (const sl of slices) {
    scheduledHoursByTask[sl.taskId] = (scheduledHoursByTask[sl.taskId] ?? 0) + sl.hours;
  }
  const unplacedByTask: Record<string, number> = {};
  for (const u of apiRes.partial_plan?.unplaced ?? []) {
    unplacedByTask[u.task_id] = u.hours;
  }

  const taskSummaries: Record<string, TaskScheduleSummary> = {};
  for (const t of tasks) {
    if (t.dropped) {
      taskSummaries[t.id] = {
        taskId: t.id,
        requiredHours: t.effortHours,
        scheduledHours: 0,
        shortfallHours: 0,
        fits: true,
      };
    } else {
      const reqH = taskRequiredSlots(t.effortHours) * 0.5;
      const schedH = feasible ? reqH : scheduledHoursByTask[t.id] ?? fallbackMetrics.taskSummaries[t.id]?.scheduledHours ?? 0;
      const shortH = feasible
        ? 0
        : unplacedByTask[t.id] ?? Math.max(0, reqH - schedH);
      taskSummaries[t.id] = {
        taskId: t.id,
        requiredHours: reqH,
        scheduledHours: schedH,
        shortfallHours: shortH,
        fits: feasible || shortH === 0,
      };
    }
  }

  const partialPlan: PartialPlan | null = apiRes.partial_plan
    ? {
        placedHours: apiRes.partial_plan.placed_hours,
        unplacedHours: apiRes.partial_plan.unplaced_hours,
        unplaced: apiRes.partial_plan.unplaced.map((u) => ({
          taskId: u.task_id,
          title: u.title,
          hours: u.hours,
          optional: u.optional,
        })),
        basis:
          apiRes.partial_plan.basis ||
          'Best effort, not a proof: required work first, then optional, earliest deadline first; sleep and fixed blocks untouched.',
      }
    : feasible
      ? null
      : fallbackMetrics.partialPlan;

  const uncertainty: UncertaintyBand = apiRes.uncertainty
    ? {
        lowStatus: apiRes.uncertainty.low_status,
        // Expected band must agree with the authoritative verdict status.
        expectedStatus: apiRes.status,
        highStatus: apiRes.uncertainty.high_status,
        label: apiRes.uncertainty.label,
        lowTotalHours: apiRes.uncertainty.low_total_hours,
        expectedTotalHours: requiredHours,
        highTotalHours: apiRes.uncertainty.high_total_hours,
        explanation: apiRes.uncertainty.explanation,
      }
    : fallbackMetrics.uncertainty;

  const greedyComparison: GreedyComparison = apiRes.greedy_comparison
    ? {
        greedySucceeded: apiRes.greedy_comparison.greedy_succeeded,
        greedyScheduledHours: apiRes.greedy_comparison.greedy_scheduled_hours,
        greedyMissedTasks: apiRes.greedy_comparison.greedy_missed_tasks,
        greedySlices: mapScheduledBlocksToSlices(
          apiRes.greedy_comparison.greedy_blocks ?? [],
          tasksById,
          false,
          weekStartIso
        ),
        solverSucceeded: apiRes.greedy_comparison.solver_succeeded,
        explanation: apiRes.greedy_comparison.explanation,
      }
    : fallbackMetrics.greedyComparison;

  const fixes: FixSuggestion[] = (apiRes.repairs ?? []).map((r) => {
    const targetTask = tasksById.get(r.target_task_id);
    const kind = mapRepairKind(r.kind);
    const fixesIt = r.fixes_infeasibility;
    const remShort = r.remaining_shortfall_hours ?? 0;

    let action: FixSuggestion['action'] = { type: kind, taskId: r.target_task_id };
    if (kind === 'extension_24h') {
      action = { type: 'extension_24h', taskId: r.target_task_id, hoursDelta: 24 };
    } else if (kind === 'scope_minus_30') {
      const newEff = Math.max(
        0.5,
        Math.round((targetTask?.effortHours ?? 2.0) * 0.7 * 2) / 2
      );
      action = { type: 'scope_minus_30', taskId: r.target_task_id, newEffortHours: newEff };
    }

    return {
      id: `cpsat-fix-${r.rank}-${r.kind}-${r.target_task_id}`,
      rank: r.rank,
      kind,
      title: r.description,
      titleBn: localizeRepairTitleBn(r, targetTask),
      rationale: r.cost_disclosure,
      rationaleBn: localizeRepairRationaleBn(r),
      costDisclosure: `Disruption score ${r.cost_score.toFixed(1)} · ${humanProofNote(r.solver_proof_note, 'en')}`,
      costDisclosureBn: `ব্যাঘাতের স্কোর ${r.cost_score.toFixed(1)} · ${humanProofNote(r.solver_proof_note, 'bn')}`,
      costScore: r.cost_score,
      fixesInfeasibility: fixesIt,
      remainingShortfallHours: remShort,
      outcomeLabel: fixesIt
        ? 'Week fits after this change'
        : `Shortfall drops to ${remShort.toFixed(1)}h`,
      outcomeLabelBn: fixesIt
        ? 'সপ্তাহ আঁটবে (CP-SAT প্রমাণিত)'
        : `ঘাটতি কমে ${remShort.toFixed(1)}h`,
      newHeadroomHours: fixesIt ? 0.5 : 0,
      action,
      includesExtensionTemplate: kind === 'extension_24h' && !(targetTask?.optional ?? false),
      targetTaskId: r.target_task_id,
      patchedRequest: r.patched_request,
    };
  });

  const warnings = [...(apiRes.warnings ?? [])];
  if (sleepCompression.compressedPerNightHours > 0) {
    warnings.push(
      `Sleep is compressed by ${sleepCompression.compressedPerNightHours.toFixed(1)}h/night (${sleepCompression.compressedPerWeekHours.toFixed(1)}h/week below ${BASELINE_SLEEP_HOURS.toFixed(1)}h baseline). Sleep stays protected at ${sleep.sleepHours.toFixed(1)}h/night.`
    );
  }
  if (sleepCompression.fixedOverlapHours > 0) {
    warnings.push(
      `Fixed block(s) (${sleepCompression.overlappingBlockTitles.join(', ')}) overlap your sleep window by ${sleepCompression.fixedOverlapHours.toFixed(1)}h.`
    );
  }

  return {
    engineSource,
    proofNote: proofNoteFromStatusName(apiRes.stats?.status_name, apiRes.status),
    status: apiRes.status,
    feasible,
    shortfallHours,
    headroomHours,
    requiredHours,
    availableHours,
    busyWindowLabel,
    busyWindowLabelBn,
    bottleneckStartDay: bStartDay,
    bottleneckStartTime: bStartTime,
    bottleneckDay: bEndDay,
    bottleneckTime: bEndTime,
    minimalConflictIds: cert?.minimal_conflict_tasks ?? [],
    minimalConflictTitles: cert?.minimal_conflict_titles ?? [],
    minimalityProven: cert?.minimality_proven ?? false,
    capacityBasis: cert?.capacity_basis || fallbackMetrics.capacityBasis,
    modelAssumptions:
      cert?.model_assumptions && cert.model_assumptions.length > 0
        ? cert.model_assumptions
        : [
            engineSource === 'cpsat-backend'
              ? 'Solved live by FastAPI + OR-Tools CP-SAT.'
              : 'Loaded from pre-solved FastAPI + OR-Tools CP-SAT demo fixture (app/static/demo-fallback.json).',
            'Work is modeled in 30-minute slots; effort is rounded up to the next slot.',
            'Sleep is a hard constraint and is never cut to make the week fit.',
          ],
    dailyBreakdownText: fallbackMetrics.dailyBreakdownText,
    dailyBreakdownTextBn: fallbackMetrics.dailyBreakdownTextBn,
    warnings: Array.from(new Set(warnings)),
    sleepCompression,
    slices,
    taskSummaries,
    partialPlan,
    slackPerDay,
    focusBlocks: apiRes.stats?.focus_blocks ?? fallbackMetrics.focusBlocks,
    contextSwitches: apiRes.stats?.context_switches ?? fallbackMetrics.contextSwitches,
    uncertainty,
    greedyComparison,
    fixes,
    verdictHeadline: apiRes.verdict_headline,
    verdictDetail: apiRes.verdict_detail,
    wallTimeS: apiRes.stats?.wall_time_s,
  };
}

function stableRequestSignature(req: ApiSolveRequest): string {
  return JSON.stringify({
    tasks: req.tasks,
    fixed_blocks: req.fixed_blocks,
    sleep_hours_per_night: req.sleep_hours_per_night,
    sleep_start_hour: req.sleep_start_hour,
    max_focus_hours_per_day: req.max_focus_hours_per_day,
    max_contiguous_focus_hours: req.max_contiguous_focus_hours,
    start_datetime: req.start_datetime,
  });
}

export function matchPrebakedDemoSolution(
  tasks: TaskItem[],
  fixedBlocks: FixedBlock[],
  sleep: SleepSchedule,
  dailyCapHours: number,
  weekStartIso = DEMO_WEEK_START_ISO
): SolverResult | null {
  const currentReq = toApiSolveRequest(tasks, fixedBlocks, sleep, dailyCapHours, 7, weekStartIso);
  const currentSig = stableRequestSignature(currentReq);

  const scenarios = [
    DEMO_FALLBACK_BUNDLE.scenarios.sust_crunch_week,
    DEMO_FALLBACK_BUNDLE.scenarios.greedy_counterexample,
  ];

  for (const sc of scenarios) {
    if (stableRequestSignature(sc.request) === currentSig) {
      return fromApiSolveResponse(
        sc.initial_solution,
        tasks,
        fixedBlocks,
        sleep,
        dailyCapHours,
        'prebaked-cpsat-demo',
        weekStartIso
      );
    }
    // Also match applied rank-1..rank-N prebaked CP-SAT repairs on SUST crunch week
    for (const repair of sc.initial_solution.repairs ?? []) {
      if (repair.patched_request && stableRequestSignature(repair.patched_request) === currentSig) {
        // Still fall through to live backend if online, or keep deterministic fallback with honest label
        return null;
      }
    }
  }

  return null;
}

/**
 * Synchronous immediate result used on first paint before async FastAPI /solve completes.
 * Uses pre-solved CP-SAT demo fixture for exact unmodified demo scenarios,
 * and labeled non-authoritative browser fallback otherwise.
 */
export function getImmediateInitialResult(
  tasks: TaskItem[],
  fixedBlocks: FixedBlock[],
  sleep: SleepSchedule,
  dailyCapHours: number,
  weekStartIso = DEMO_WEEK_START_ISO
): SolverResult {
  const prebaked = matchPrebakedDemoSolution(tasks, fixedBlocks, sleep, dailyCapHours, weekStartIso);
  if (prebaked) return prebaked;
  return estimateWeekFeasibilityFallback(tasks, fixedBlocks, sleep, dailyCapHours, buildWeekDays(weekStartIso));
}

export async function checkBackendHealth(signal?: AbortSignal): Promise<{
  online: boolean;
  solver?: string;
}> {
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return { online: false };
    const data = (await res.json()) as { status?: string; solver?: string };
    if (data && data.status === 'ok' && data.solver === 'ortools-cpsat') {
      return { online: true, solver: data.solver };
    }
    return { online: false };
  } catch {
    return { online: false };
  }
}

export async function solveViaBackendOrFallback(
  tasks: TaskItem[],
  fixedBlocks: FixedBlock[],
  sleep: SleepSchedule,
  dailyCapHours: number,
  signal?: AbortSignal,
  weekStartIso = DEMO_WEEK_START_ISO
): Promise<{ result: SolverResult; backendOnline: boolean }> {
  const payload = toApiSolveRequest(tasks, fixedBlocks, sleep, dailyCapHours, 7, weekStartIso);

  try {
    const res = await fetch('/api/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (res.ok) {
      const apiRes = (await res.json()) as ApiSolveResponse;
      // Validate shape minimally before trusting it as CP-SAT output
      if (apiRes && typeof apiRes.status === 'string' && Array.isArray(apiRes.scheduled_blocks)) {
        return {
          result: fromApiSolveResponse(
            apiRes,
            tasks,
            fixedBlocks,
            sleep,
            dailyCapHours,
            'cpsat-backend',
            weekStartIso
          ),
          backendOnline: true,
        };
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
  }

  const prebaked = matchPrebakedDemoSolution(tasks, fixedBlocks, sleep, dailyCapHours, weekStartIso);
  if (prebaked) {
    return { result: prebaked, backendOnline: false };
  }

  return {
    result: estimateWeekFeasibilityFallback(tasks, fixedBlocks, sleep, dailyCapHours, buildWeekDays(weekStartIso)),
    backendOnline: false,
  };
}

interface ApiParseNoticeResponse {
  mode: 'ai_gemini' | 'deterministic_offline';
  valid: boolean;
  errors: string[];
  warnings: string[];
  source_lines: string[];
  tasks: {
    title: { value: string | null; source_line_index: number | null; source_line_text: string | null };
    deadline: { value: string | null; source_line_index: number | null; source_line_text: string | null };
    effort_hours: { value: number | null; source_line_index: number | null; source_line_text: string | null };
    earliest_start: { value: string | null; source_line_index: number | null; source_line_text: string | null };
    optional: { value: boolean | null; source_line_index: number | null; source_line_text: string | null };
    missing_fields: string[];
  }[];
}

export async function parseNoticeViaApiOrFallback(
  rawText: string,
  signal?: AbortSignal,
  weekStartIso = DEMO_WEEK_START_ISO
): Promise<NoticeParseOutput> {
  if (!rawText.trim()) {
    return {
      parserSource: 'client-fallback',
      sourceLines: rawText.split(/\r?\n/),
      items: [],
      errors: [],
      warnings: [],
    };
  }

  try {
    const res = await fetch('/api/parse-notice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        notice_text: rawText,
        use_ai: false,
        reference_datetime: `${weekStartIso}T08:00:00`,
        horizon_start_datetime: `${weekStartIso}T00:00:00`,
        horizon_days: 7,
      }),
      signal,
    });

    if (res.ok) {
      const data = (await res.json()) as ApiParseNoticeResponse;
      if (data && Array.isArray(data.source_lines) && Array.isArray(data.tasks)) {
        const parseWarnings: string[] = [...(data.warnings ?? [])];
        const items: ParsedNoticeTask[] = data.tasks.map((t, idx) => {
          let deadlineDay: CitedField<DayIndex> = {
            value: null,
            sourceLineIndex: t.deadline.source_line_index,
            sourceLineText: t.deadline.source_line_text,
          };
          let deadlineTime: CitedField<string> = {
            value: null,
            sourceLineIndex: t.deadline.source_line_index,
            sourceLineText: t.deadline.source_line_text,
          };
          if (typeof t.deadline.value === 'string') {
            const parsed = isoToDayAndSlot(t.deadline.value, weekStartIso, 'floor');
            if (!parsed) {
              parseWarnings.push(`Deadline ${t.deadline.value.slice(0, 16).replace('T', ' ')} is outside the selected week (${weekRangeLabel(weekStartIso, 'en')}); it was left blank, not clamped.`);
            } else {
              if (parsed.flooredFrom) parseWarnings.push(`Deadline ${parsed.flooredFrom} was floored to ${parsed.timeStr} for the 30-minute model.`);
            deadlineDay = {
              value: parsed.day,
              sourceLineIndex: t.deadline.source_line_index,
              sourceLineText: t.deadline.source_line_text,
            };
            deadlineTime = {
              value: parsed.timeStr,
              sourceLineIndex: t.deadline.source_line_index,
              sourceLineText: t.deadline.source_line_text,
            };
            }
          }

          let earliestDay: CitedField<DayIndex> = {
            value: null,
            sourceLineIndex: t.earliest_start.source_line_index,
            sourceLineText: t.earliest_start.source_line_text,
          };
          let earliestTime: CitedField<string> = {
            value: null,
            sourceLineIndex: t.earliest_start.source_line_index,
            sourceLineText: t.earliest_start.source_line_text,
          };
          if (typeof t.earliest_start.value === 'string') {
            const parsed = isoToDayAndSlot(t.earliest_start.value, weekStartIso, 'ceil');
            if (!parsed) {
              parseWarnings.push(`Earliest start ${t.earliest_start.value.slice(0, 16).replace('T', ' ')} is outside the selected week (${weekRangeLabel(weekStartIso, 'en')}); it was left blank, not clamped.`);
            } else {
            earliestDay = {
              value: parsed.day,
              sourceLineIndex: t.earliest_start.source_line_index,
              sourceLineText: t.earliest_start.source_line_text,
            };
            earliestTime = {
              value: parsed.timeStr,
              sourceLineIndex: t.earliest_start.source_line_index,
              sourceLineText: t.earliest_start.source_line_text,
            };
            }
          }

          return {
            id: `api-parsed-${idx}-${Date.now()}`,
            kind: 'task',
            title: {
              value: t.title.value,
              sourceLineIndex: t.title.source_line_index,
              sourceLineText: t.title.source_line_text,
            },
            deadlineDay,
            deadlineTime,
            effortHours: {
              value:
                typeof t.effort_hours.value === 'number'
                  ? ceilHalfHour(t.effort_hours.value)
                  : null,
              sourceLineIndex: t.effort_hours.source_line_index,
              sourceLineText: t.effort_hours.source_line_text,
            },
            earliestDay,
            earliestTime,
            optional: {
              value: t.optional.value,
              sourceLineIndex: t.optional.source_line_index,
              sourceLineText: t.optional.source_line_text,
            },
            missingFields: Array.from(new Set([...(t.missing_fields ?? []), ...(deadlineDay.value === null ? ['deadline'] : [])])),
            selected: true,
          };
        });

        return {
          parserSource: 'fastapi-deterministic',
          sourceLines: data.source_lines,
          items,
          errors: data.errors ?? [],
          warnings: Array.from(new Set(parseWarnings)),
        };
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
  }

  return parseClassNotice(rawText, weekStartIso);
}
