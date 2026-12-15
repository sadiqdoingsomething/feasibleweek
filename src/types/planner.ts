export type Language = 'en' | 'bn';
export type ThemePref = 'system' | 'light' | 'dark';
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Mon 21 Dec ... 6 = Sun 27 Dec

export type SolverStatus = 'FEASIBLE' | 'INFEASIBLE' | 'UNKNOWN' | 'INVALID';
export type UncertaintyLabel = 'robustly_feasible' | 'fragile' | 'infeasible' | 'unknown' | 'invalid';
export type EngineSource = 'cpsat-backend' | 'prebaked-cpsat-demo' | 'ts-fallback';

export interface SleepCompressionInfo {
  baselineHoursPerNight: number;
  configuredHoursPerNight: number;
  hardFloorHoursPerNight: number;
  compressedPerNightHours: number;
  compressedPerWeekHours: number;
  fixedOverlapHours: number;
  overlappingBlockTitles: string[];
  isCompressed: boolean;
}

export interface TaskItem {
  id: string;
  code: string;
  title: string;
  titleBn?: string;
  effortHours: number; // ceil to 0.5h slots
  lowEffortHours?: number | null;
  highEffortHours?: number | null;
  earliestDay: DayIndex;
  earliestTime: string; // HH:MM
  deadlineDay: DayIndex;
  deadlineTime: string; // HH:MM
  optional: boolean;
  splittable: boolean;
  minBlockSlots?: number;
  dropped?: boolean;
}

export interface FixedBlock {
  id: string;
  title: string;
  titleBn?: string;
  day: DayIndex;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  kind: 'class' | 'lab' | 'work' | 'personal' | 'other';
  enabled: boolean;
}

export interface SleepSchedule {
  id: string;
  label: string;
  labelBn: string;
  sleepStart: string; // e.g. "23:00"
  sleepEnd: string;   // e.g. "07:00"
  sleepHours: number; // e.g. 8.0 (min 6.0)
}

export interface ScheduledSlice {
  id: string;
  taskId: string;
  code: string;
  title: string;
  day: DayIndex;
  startSlot: number; // 0..47 within the day
  endSlot: number;   // 1..48 within the day
  hours: number;
  optional: boolean;
  isPartial?: boolean;
}

export interface TaskScheduleSummary {
  taskId: string;
  requiredHours: number;
  scheduledHours: number;
  shortfallHours: number;
  fits: boolean;
}

export type InterventionKind =
  | 'split'
  | 'drop_optional'
  | 'extension_24h'
  | 'scope_minus_30'
  | 'increase_cap';

export interface FixAction {
  type: InterventionKind;
  taskId?: string;
  hoursDelta?: number;
  newEffortHours?: number;
  newCapHours?: number;
}

export interface FixSuggestion {
  id: string;
  rank: number;
  kind: InterventionKind;
  title: string;
  titleBn: string;
  rationale: string;
  rationaleBn: string;
  costDisclosure: string;
  costDisclosureBn?: string;
  costScore: number;
  fixesInfeasibility: boolean;
  remainingShortfallHours: number;
  outcomeLabel: string;
  outcomeLabelBn: string;
  newHeadroomHours: number;
  action: FixAction;
  includesExtensionTemplate?: boolean;
  targetTaskId?: string;
  patchedRequest?: unknown;
}

export interface DaySlack {
  day: DayIndex;
  slackHours: number;
  capacityHours: number;
}

export interface UnplacedWork {
  taskId: string;
  title: string;
  hours: number;
  optional: boolean;
}

export interface PartialPlan {
  placedHours: number;
  unplacedHours: number;
  unplaced: UnplacedWork[];
  basis: string;
}

export interface UncertaintyBand {
  lowStatus: SolverStatus;
  expectedStatus: SolverStatus;
  highStatus: SolverStatus;
  label: UncertaintyLabel;
  lowTotalHours: number;
  expectedTotalHours: number;
  highTotalHours: number;
  explanation: string;
}

export interface GreedyComparison {
  greedySucceeded: boolean;
  greedyScheduledHours: number;
  greedyMissedTasks: string[];
  greedySlices: ScheduledSlice[];
  solverSucceeded: boolean;
  explanation: string;
}

export type ProofNote = 'proven_optimal' | 'best_found_feasible' | 'proven_infeasible' | 'unknown_timeout' | 'invalid';

export interface SolverResult {
  engineSource: EngineSource;
  proofNote?: ProofNote | null;
  status: SolverStatus;
  feasible: boolean;
  shortfallHours: number;
  headroomHours: number;
  requiredHours: number;
  availableHours: number;
  busyWindowLabel: string;
  busyWindowLabelBn: string;
  bottleneckStartDay: DayIndex;
  bottleneckStartTime: string;
  bottleneckDay: DayIndex;
  bottleneckTime: string;
  minimalConflictIds: string[];
  minimalConflictTitles: string[];
  minimalityProven: boolean;
  capacityBasis: string;
  modelAssumptions: string[];
  dailyBreakdownText: string;
  dailyBreakdownTextBn: string;
  warnings: string[];
  sleepCompression: SleepCompressionInfo;
  slices: ScheduledSlice[];
  taskSummaries: Record<string, TaskScheduleSummary>;
  partialPlan: PartialPlan | null;
  slackPerDay: DaySlack[];
  focusBlocks: number;
  contextSwitches: number;
  uncertainty: UncertaintyBand;
  greedyComparison: GreedyComparison;
  fixes: FixSuggestion[];
  verdictHeadline?: string;
  verdictDetail?: string;
  wallTimeS?: number;
}

export interface AppliedFixRecord {
  id: string;
  title: string;
  titleBn: string;
  beforeStatus: SolverStatus;
  beforeShortfallHours: number;
  afterStatus: SolverStatus;
  afterHeadroomHours: number;
  afterShortfallHours: number;
  engineSource: EngineSource;
}

export interface CitedField<T> {
  value: T | null;
  sourceLineIndex: number | null;
  sourceLineText: string | null;
}

export interface ParsedNoticeTask {
  id: string;
  kind: 'task' | 'fixed';
  title: CitedField<string>;
  deadlineDay: CitedField<DayIndex>;
  deadlineTime: CitedField<string>;
  effortHours: CitedField<number>;
  earliestDay: CitedField<DayIndex>;
  earliestTime: CitedField<string>;
  optional: CitedField<boolean>;
  startTime?: CitedField<string>;
  endTime?: CitedField<string>;
  missingFields: string[];
  selected: boolean;
}

export interface NoticeParseOutput {
  parserSource?: 'fastapi-deterministic' | 'client-fallback';
  sourceLines: string[];
  items: ParsedNoticeTask[];
  errors: string[];
  warnings: string[];
}
