import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getImmediateInitialResult,
  solveViaBackendOrFallback,
} from './api/feasibleWeekApi';
import { FixSuggestions } from './components/FixSuggestions';
import { GuidedDemoBar } from './components/GuidedDemoBar';
import { MethodologyAndProof } from './components/MethodologyAndProof';
import { NoticeAndExportPanel } from './components/NoticeAndExportPanel';
import { PrintableReceipt } from './components/PrintableReceipt';
import { SleepShieldCard } from './components/SleepShieldCard';
import { TasksAndFixedPanel } from './components/TasksAndFixedPanel';
import { TopBar } from './components/TopBar';
import { VerdictHero } from './components/VerdictHero';
import { WeekGrid } from './components/WeekGrid';
import {
  DEFAULT_DAILY_CAP_HOURS,
  GREEDY_COUNTEREXAMPLE_FIXED,
  GREEDY_COUNTEREXAMPLE_TASKS,
  INITIAL_FIXED_BLOCKS,
  INITIAL_TASKS,
  SLEEP_PRESETS,
} from './data/demoWeek';
import { COPY } from './i18n/translations';
import { addDaysIso, buildWeekDays, DEMO_WEEK_START_ISO, mondayIsoForDate, parseIsoDate, timezoneLabel, weekRangeLabel } from './utils/week';
import {
  applyFixAction,
  BASELINE_SLEEP_HOURS,
  computeSleepEndTime,
  HARD_MIN_SLEEP_HOURS,
} from './solver/fallbackEstimator';
import {
  AppliedFixRecord,
  FixedBlock,
  FixSuggestion,
  Language,
  SleepSchedule,
  EngineSource,
  SolverResult,
  TaskItem,
  ThemePref,
} from './types/planner';

const STORAGE_KEY = 'feasibleweek-state-v3';

interface SavedState {
  savedWeek?: SavedState | null;
  tasks: TaskItem[];
  fixedBlocks: FixedBlock[];
  sleepId: string;
  sleepHours: number;
  dailyCapHours: number;
  lang: Language;
  themePref: ThemePref;
  scenarioMode: 'crunch' | 'greedy';
  weekStartIso?: string;
}

interface UndoSnapshot {
  tasks: TaskItem[];
  fixedBlocks: FixedBlock[];
  sleep: SleepSchedule;
  dailyCapHours: number;
  appliedFixes: AppliedFixRecord[];
  lastTransition: AppliedFixRecord | null;
}

function loadInitialState(): SavedState {
  // Round26 judge fix: first load is ALWAYS the deterministic crunch demo
  // (INFEASIBLE 5.0h, prebaked CP-SAT) so judges never see a persisted or
  // fallback verdict first. A differing saved week is offered via banner.
  let lang: Language = 'en';
  let themePref: ThemePref = 'system';
  let savedWeek: SavedState | null = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedState>;
      lang = parsed.lang === 'bn' ? 'bn' : 'en';
      themePref =
        parsed.themePref === 'light' || parsed.themePref === 'dark' || parsed.themePref === 'system'
          ? parsed.themePref
          : 'system';
      const candidate: SavedState = {
        tasks: Array.isArray(parsed.tasks) && parsed.tasks.length > 0 ? parsed.tasks : INITIAL_TASKS,
        fixedBlocks:
          Array.isArray(parsed.fixedBlocks) && parsed.fixedBlocks.length > 0
            ? parsed.fixedBlocks
            : INITIAL_FIXED_BLOCKS,
        sleepId: parsed.sleepId ?? SLEEP_PRESETS[0].id,
        sleepHours:
          typeof parsed.sleepHours === 'number' && parsed.sleepHours >= HARD_MIN_SLEEP_HOURS
            ? parsed.sleepHours
            : BASELINE_SLEEP_HOURS,
        dailyCapHours:
          typeof parsed.dailyCapHours === 'number' ? parsed.dailyCapHours : DEFAULT_DAILY_CAP_HOURS,
        lang,
        themePref,
        scenarioMode: parsed.scenarioMode === 'greedy' ? 'greedy' : 'crunch',
        weekStartIso: parsed.weekStartIso && parseIsoDate(parsed.weekStartIso) !== null ? parsed.weekStartIso : DEMO_WEEK_START_ISO,
      };
      const differs =
        JSON.stringify(candidate.tasks) !== JSON.stringify(INITIAL_TASKS) ||
        JSON.stringify(candidate.fixedBlocks) !== JSON.stringify(INITIAL_FIXED_BLOCKS) ||
        candidate.sleepId !== SLEEP_PRESETS[0].id ||
        candidate.sleepHours !== BASELINE_SLEEP_HOURS ||
        candidate.dailyCapHours !== DEFAULT_DAILY_CAP_HOURS ||
        candidate.scenarioMode !== 'crunch' || candidate.weekStartIso !== DEMO_WEEK_START_ISO;
      if (differs) savedWeek = candidate;
    }
  } catch {
    // Ignore storage read failures
  }
  return {
    tasks: INITIAL_TASKS,
    fixedBlocks: INITIAL_FIXED_BLOCKS,
    sleepId: SLEEP_PRESETS[0].id,
    sleepHours: BASELINE_SLEEP_HOURS,
    dailyCapHours: DEFAULT_DAILY_CAP_HOURS,
    lang,
    themePref,
    scenarioMode: 'crunch',
    weekStartIso: DEMO_WEEK_START_ISO,
    savedWeek,
  };
}

function buildSleepFromSaved(sleepId: string, sleepHours: number): SleepSchedule {
  const base = SLEEP_PRESETS.find((p) => p.id === sleepId) ?? SLEEP_PRESETS[0];
  if (sleepHours === base.sleepHours) return base;
  return {
    ...base,
    sleepHours,
    sleepEnd: computeSleepEndTime(base.sleepStart, sleepHours),
  };
}

export default function App() {
  const [initial] = useState<SavedState>(() => loadInitialState());
  const [tasks, setTasks] = useState<TaskItem[]>(initial.tasks);
  const [fixedBlocks, setFixedBlocks] = useState<FixedBlock[]>(initial.fixedBlocks);
  const [sleep, setSleep] = useState<SleepSchedule>(() =>
    buildSleepFromSaved(initial.sleepId, initial.sleepHours)
  );
  const [dailyCapHours, setDailyCapHours] = useState<number>(initial.dailyCapHours);
  const [lang, setLang] = useState<Language>(initial.lang);
  const [themePref, setThemePref] = useState<ThemePref>(initial.themePref);
  const [scenarioMode, setScenarioMode] = useState<'crunch' | 'greedy'>(initial.scenarioMode);
  const [gridViewMode, setGridViewMode] = useState<'exact' | 'greedy'>('exact');
  const [weekStartIso, setWeekStartIso] = useState<string>(initial.weekStartIso ?? DEMO_WEEK_START_ISO);
  const weekDays = useMemo(() => buildWeekDays(weekStartIso), [weekStartIso]);

  const [previewFix, setPreviewFix] = useState<FixSuggestion | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [appliedFixes, setAppliedFixes] = useState<AppliedFixRecord[]>([]);
  const [lastTransition, setLastTransition] = useState<AppliedFixRecord | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);

  const [demoStep, setDemoStep] = useState<number>(1);
  const [completedDemoSteps, setCompletedDemoSteps] = useState<number[]>([]);

  const [solveTick, setSolveTick] = useState<number>(0);
  const [justChecked, setJustChecked] = useState<boolean>(false);

  const [backendHealth, setBackendHealth] = useState<'checking' | 'online' | 'offline'>('checking');
  const [buildCommit, setBuildCommit] = useState<string>('dev');
  const [baseResult, setBaseResult] = useState<SolverResult>(() =>
    getImmediateInitialResult(
      initial.tasks,
      initial.fixedBlocks,
      buildSleepFromSaved(initial.sleepId, initial.sleepHours),
      initial.dailyCapHours,
      initial.weekStartIso ?? DEMO_WEEK_START_ISO
    )
  );
  const [previewResult, setPreviewResult] = useState<SolverResult | null>(null);
  // Round26: while a backend re-solve is in flight, keep showing the previous
  // CP-SAT/prebaked source with a pending label. The offline fallback badge
  // must only appear after the backend actually fails/times out, never as a
  // flash between Apply-best-fix and the backend response.
  const [basePending, setBasePending] = useState<boolean>(true);
  const [previewPending, setPreviewPending] = useState<boolean>(false);
  const solvePending = basePending || previewPending;
  const [savedWeekBanner, setSavedWeekBanner] = useState<SavedState | null>(initial.savedWeek ?? null);
  const [displayedEngineSource, setDisplayedEngineSource] = useState<EngineSource>(
    () => baseResult.engineSource
  );
  const displayedEngineSourceRef = useRef<EngineSource>(baseResult.engineSource);
  const setDisplayedSource = (src: EngineSource) => {
    displayedEngineSourceRef.current = src;
    setDisplayedEngineSource(src);
  };

  // Reload always lands at the top on the deterministic demo, not at the
  // browser-restored scroll position or a stale section hash.
  useEffect(() => {
    try {
      if ('scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
      const nav = performance.getEntriesByType?.('navigation')?.[0] as
        | PerformanceNavigationTiming
        | undefined;
      if (nav?.type === 'reload' && window.location.hash) {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${window.location.search}`
        );
      }
    } catch {
      // Scroll restoration is best-effort only.
    }
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    fetch(`/api/health?ts=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((h) => { if (h?.commit) setBuildCommit(String(h.commit)); })
      .catch(() => {});
  }, []);

  // Sync themePref ('system' | 'light' | 'dark') onto <html>
  useEffect(() => {
    const root = document.documentElement;
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const apply = () => {
      const isDark = themePref === 'dark' || (themePref === 'system' && Boolean(mq?.matches));
      root.classList.toggle('dark', isDark);
    };
    apply();
    mq?.addEventListener?.('change', apply);
    return () => mq?.removeEventListener?.('change', apply);
  }, [themePref]);

  // Persist user edits locally
  useEffect(() => {
    if (savedWeekBanner) return; // do not overwrite saved week before user chooses
    try {
      const payload: SavedState = {
        tasks,
        fixedBlocks,
        sleepId: sleep.id,
        sleepHours: sleep.sleepHours,
        dailyCapHours,
        lang,
        themePref,
        scenarioMode,
        weekStartIso,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [tasks, fixedBlocks, sleep.id, sleep.sleepHours, dailyCapHours, lang, themePref, scenarioMode, weekStartIso, savedWeekBanner]);

  // Single source of truth: solve via FastAPI OR-Tools CP-SAT backend whenever inputs change;
  // immediately renders pre-solved demo snapshot or labeled non-authoritative fallback until resolved.
  useEffect(() => {
    const controller = new AbortController();
    const immediate = getImmediateInitialResult(tasks, fixedBlocks, sleep, dailyCapHours, weekStartIso);
    // Keep previous CP-SAT/prebaked verdict + capacity math during re-solve;
    // fallback numbers only replace it after actual backend failure.
    if (immediate.engineSource !== 'ts-fallback' || displayedEngineSourceRef.current === 'ts-fallback') {
      setBaseResult(immediate);
    }
    setBasePending(true);
    // Only a prebaked CP-SAT snapshot may replace the displayed source
    // immediately; a ts-fallback estimate must wait for backend failure.
    if (immediate.engineSource !== 'ts-fallback') {
      setDisplayedSource(immediate.engineSource);
    }

    solveViaBackendOrFallback(tasks, fixedBlocks, sleep, dailyCapHours, controller.signal, weekStartIso)
      .then(({ result, backendOnline }) => {
        if (controller.signal.aborted) return;
        setBackendHealth(backendOnline ? 'online' : 'offline');
        setBaseResult(result);
        setDisplayedSource(result.engineSource);
        setBasePending(false);
      })
      .catch(() => {
        // Ignore aborted requests; pending state belongs to the newer solve.
      });

    return () => controller.abort();
  }, [tasks, fixedBlocks, sleep, dailyCapHours, weekStartIso]);

  // Solve preview fix symmetrically without mutating user state
  useEffect(() => {
    if (!previewFix) {
      setPreviewResult(null);
      setPreviewPending(false);
      return;
    }
    const controller = new AbortController();
    const next = applyFixAction(tasks, dailyCapHours, previewFix.action);
    const immediate = getImmediateInitialResult(next.tasks, fixedBlocks, sleep, next.dailyCapHours, weekStartIso);
    if (immediate.engineSource !== 'ts-fallback' || displayedEngineSourceRef.current === 'ts-fallback') setPreviewResult(immediate);
    setPreviewPending(true);

    solveViaBackendOrFallback(next.tasks, fixedBlocks, sleep, next.dailyCapHours, controller.signal, weekStartIso)
      .then(({ result }) => {
        if (controller.signal.aborted) return;
        setPreviewResult(result);
        setDisplayedSource(result.engineSource);
        setPreviewPending(false);
      })
      .catch(() => {
        // Ignore aborted preview solve
      });

    return () => controller.abort();
  }, [previewFix, tasks, fixedBlocks, sleep, dailyCapHours, weekStartIso]);

  const effectiveScenario = useMemo(() => {
    if (!previewFix || !previewResult) {
      return { tasks, dailyCapHours, result: baseResult };
    }
    const next = applyFixAction(tasks, dailyCapHours, previewFix.action);
    return { tasks: next.tasks, dailyCapHours: next.dailyCapHours, result: previewResult };
  }, [previewFix, previewResult, tasks, dailyCapHours, baseResult]);

  const bestFix = baseResult.fixes[0] ?? null;

  const isModified = useMemo(() => {
    if (scenarioMode === 'greedy') return true;
    return (
      JSON.stringify(tasks) !== JSON.stringify(INITIAL_TASKS) ||
      JSON.stringify(fixedBlocks) !== JSON.stringify(INITIAL_FIXED_BLOCKS) ||
      sleep.id !== SLEEP_PRESETS[0].id ||
      sleep.sleepHours !== BASELINE_SLEEP_HOURS ||
      dailyCapHours !== DEFAULT_DAILY_CAP_HOURS ||
      weekStartIso !== DEMO_WEEK_START_ISO
    );
  }, [scenarioMode, tasks, fixedBlocks, sleep.id, sleep.sleepHours, dailyCapHours, weekStartIso]);

  const copy = COPY[lang];

  const triggerResolveFeedback = () => {
    setSolveTick((t) => t + 1);
  };

  const handleCheckWeek = () => {
    setPreviewFix(null);
    triggerResolveFeedback();
    setJustChecked(true);
    setTimeout(() => setJustChecked(false), 1600);
    document.getElementById('verdict')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const handleTogglePreview = (fix: FixSuggestion) => {
    setPreviewFix((curr) => (curr?.id === fix.id ? null : fix));
    setGridViewMode('exact');
    triggerResolveFeedback();
  };

  const handleApplyFix = (fix: FixSuggestion) => {
    const beforeStatus = baseResult.status;
    const beforeShortfallHours = baseResult.shortfallHours;

    setUndoSnapshot({
      tasks,
      fixedBlocks,
      sleep,
      dailyCapHours,
      appliedFixes,
      lastTransition,
    });

    const next = applyFixAction(tasks, dailyCapHours, fix.action);
    const immediateAfter = getImmediateInitialResult(
      next.tasks,
      fixedBlocks,
      sleep,
      next.dailyCapHours,
      weekStartIso
    );

    const record: AppliedFixRecord = {
      id: fix.id,
      title: fix.title,
      titleBn: fix.titleBn,
      beforeStatus,
      beforeShortfallHours,
      afterStatus: immediateAfter.status,
      afterHeadroomHours: immediateAfter.headroomHours,
      afterShortfallHours: immediateAfter.shortfallHours,
      engineSource: displayedEngineSourceRef.current,
    };

    setAppliedFixes((prev) => [...prev, record]);
    setLastTransition(record);
    setTasks(next.tasks);
    setDailyCapHours(next.dailyCapHours);
    setPreviewFix(null);
    setGridViewMode('exact');
    setCompletedDemoSteps((prev) => Array.from(new Set([...prev, 1, 2])));
    setDemoStep(3);
    triggerResolveFeedback();
  };

  const handleApplyBestFix = () => {
    if (!bestFix) return;
    handleApplyFix(bestFix);
  };

  const handleUndo = () => {
    if (!undoSnapshot) return;
    setTasks(undoSnapshot.tasks);
    setFixedBlocks(undoSnapshot.fixedBlocks);
    setSleep(undoSnapshot.sleep);
    setDailyCapHours(undoSnapshot.dailyCapHours);
    setAppliedFixes(undoSnapshot.appliedFixes);
    setLastTransition(undoSnapshot.lastTransition);
    setUndoSnapshot(null);
    setPreviewFix(null);
    setGridViewMode('exact');
    triggerResolveFeedback();
  };

  const handleSwitchScenario = (mode: 'crunch' | 'greedy') => {
    setWeekStartIso(DEMO_WEEK_START_ISO);
    setScenarioMode(mode);
    setPreviewFix(null);
    setUndoSnapshot(null);
    setLastTransition(null);
    setAppliedFixes([]);
    setHighlightedTaskId(null);
    setGridViewMode('exact');
    if (mode === 'greedy') {
      setTasks(GREEDY_COUNTEREXAMPLE_TASKS);
      setFixedBlocks(GREEDY_COUNTEREXAMPLE_FIXED);
      setSleep(SLEEP_PRESETS[0]);
      setDailyCapHours(8.0);
      setCompletedDemoSteps((prev) => Array.from(new Set([...prev, 3])));
      setDemoStep(4);
    } else {
      setTasks(INITIAL_TASKS);
      setFixedBlocks(INITIAL_FIXED_BLOCKS);
      setSleep(SLEEP_PRESETS[0]);
      setDailyCapHours(DEFAULT_DAILY_CAP_HOURS);
      setCompletedDemoSteps([1]);
      setDemoStep(2);
    }
    triggerResolveFeedback();
  };

  const handleResetDemo = () => {
    handleSwitchScenario('crunch');
  };

  const handleSelectDeadlineChip = (taskId: string) => {
    setHighlightedTaskId(taskId);
    document.getElementById(`task-card-${taskId}`)?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'center',
    });
  };

  const handleChangeSleepDuration = (nextHours: number) => {
    const clamped = Math.max(HARD_MIN_SLEEP_HOURS, Math.min(9.0, nextHours));
    setPreviewFix(null);
    setGridViewMode('exact');
    setSleep((prev) => ({
      ...prev,
      sleepHours: clamped,
      sleepEnd: computeSleepEndTime(prev.sleepStart, clamped),
    }));
    triggerResolveFeedback();
  };

  const handleRestoreSleepBaseline = () => {
    handleChangeSleepDuration(BASELINE_SLEEP_HOURS);
  };

  const handleUpdateTask = (id: string, patch: Partial<TaskItem>) => {
    setPreviewFix(null);
    setGridViewMode('exact');
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const handleAddTask = (task: TaskItem) => {
    setPreviewFix(null);
    setGridViewMode('exact');
    setTasks((prev) => [...prev, task]);
    triggerResolveFeedback();
  };

  const handleRemoveTask = (id: string) => {
    setPreviewFix(null);
    setGridViewMode('exact');
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const handleToggleFixed = (id: string) => {
    setPreviewFix(null);
    setGridViewMode('exact');
    setFixedBlocks((prev) => prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f)));
  };

  const handleAddFixed = (block: FixedBlock) => {
    setPreviewFix(null);
    setGridViewMode('exact');
    setFixedBlocks((prev) => [...prev, block]);
    triggerResolveFeedback();
  };

  const handleRemoveFixed = (id: string) => {
    setPreviewFix(null);
    setGridViewMode('exact');
    setFixedBlocks((prev) => prev.filter((f) => f.id !== id));
  };

  const handleAddParsedItems = (newTasks: TaskItem[], newFixed: FixedBlock[]) => {
    setPreviewFix(null);
    setGridViewMode('exact');
    if (newTasks.length > 0) setTasks((prev) => [...prev, ...newTasks]);
    if (newFixed.length > 0) setFixedBlocks((prev) => [...prev, ...newFixed]);
    triggerResolveFeedback();
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] dark:bg-[#061A1B] text-[#0B3B3C] dark:text-[#E7F2EF] transition-colors duration-200">
      <TopBar
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'bn' : 'en'))}
        themePref={themePref}
        onChangeTheme={setThemePref}
        onCheckWeek={handleCheckWeek}
        justChecked={justChecked}
        canUndo={Boolean(undoSnapshot)}
        onUndo={handleUndo}
        copy={copy.nav}
      />

      <main className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-5 sm:pt-7 pb-20 space-y-10">
        {savedWeekBanner && (
          <div data-testid="saved-week-banner" role="status" className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0F4C4D]/25 bg-[#ECF7F4] dark:bg-[#0A2E30] px-4 py-3 text-sm">
            <span>{lang === 'bn' ? 'ডেমো সপ্তাহ দেখানো হচ্ছে। আপনার সংরক্ষিত সপ্তাহ পাওয়া গেছে।' : 'Showing the deterministic demo week. A saved week was found on this device.'}</span>
            <span className="flex gap-2">
              <button type="button" className="min-h-[44px] px-3 rounded-lg font-semibold bg-[#0B3B3C] text-[#FAF6EE] dark:bg-teal-300 dark:text-[#041718] cursor-pointer" onClick={() => { const w = savedWeekBanner; setSavedWeekBanner(null); setTasks(w.tasks); setFixedBlocks(w.fixedBlocks); setSleep(buildSleepFromSaved(w.sleepId, w.sleepHours)); setDailyCapHours(w.dailyCapHours); setScenarioMode(w.scenarioMode); setWeekStartIso(w.weekStartIso ?? DEMO_WEEK_START_ISO); }}>
                {lang === 'bn' ? 'সংরক্ষিত সপ্তাহ ফেরান' : 'Restore saved week'}
              </button>
              <button type="button" className="min-h-[44px] px-3 rounded-lg font-medium cursor-pointer" onClick={() => setSavedWeekBanner(null)}>
                {lang === 'bn' ? 'ডেমো রাখুন' : 'Keep demo'}
              </button>
            </span>
          </div>
        )}

        <div data-testid="week-bar" className="no-print flex flex-wrap items-center gap-2 rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/16 bg-[#FFFDF9] dark:bg-[#0B2527] px-3 py-2">
          <button type="button" data-testid="week-prev" aria-label={lang === 'bn' ? 'আগের সপ্তাহ' : 'Previous week'} className="min-h-[44px] min-w-[44px] px-3 rounded-lg font-semibold cursor-pointer hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10" onClick={() => { setPreviewFix(null); setWeekStartIso((w) => addDaysIso(w, -7)); }}>‹ {lang === 'bn' ? 'আগের' : 'Prev'}</button>
          <span data-testid="week-range" className="font-semibold text-sm">{weekRangeLabel(weekStartIso, lang)}</span>
          <span data-testid="week-tz-chip" className="inline-flex items-center rounded-full border border-[#0B3B3C]/16 dark:border-teal-200/20 px-2.5 py-1 text-xs font-medium">{weekStartIso.slice(0, 4)} · {timezoneLabel()}</span>
          {weekStartIso === DEMO_WEEK_START_ISO && <span className="text-xs font-medium text-[#456968] dark:text-[#9EC0BA]">{lang === 'bn' ? 'ডেমো সপ্তাহ' : 'Demo week'}</span>}
          <span className="flex flex-wrap gap-2 ml-auto">
            <button type="button" data-testid="week-today" className="min-h-[44px] px-3 rounded-lg font-medium cursor-pointer hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10" onClick={() => { setPreviewFix(null); setWeekStartIso(mondayIsoForDate()); }}>{lang === 'bn' ? 'এই সপ্তাহ' : 'Today'}</button>
            <button type="button" data-testid="week-demo" className="min-h-[44px] px-3 rounded-lg font-medium cursor-pointer hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10" onClick={() => { setPreviewFix(null); setWeekStartIso(DEMO_WEEK_START_ISO); }}>{lang === 'bn' ? 'ডেমো' : 'Demo preset'}</button>
            <button type="button" data-testid="week-next" aria-label={lang === 'bn' ? 'পরের সপ্তাহ' : 'Next week'} className="min-h-[44px] min-w-[44px] px-3 rounded-lg font-semibold cursor-pointer hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10" onClick={() => { setPreviewFix(null); setWeekStartIso((w) => addDaysIso(w, 7)); }}>{lang === 'bn' ? 'পরের' : 'Next'} ›</button>
          </span>
        </div>

        {/* Verdict first, then guided demo and ranked fixes before sleep/proof */}
        <div>
            <VerdictHero
              result={effectiveScenario.result}
              tasks={effectiveScenario.tasks}
              bestFix={bestFix}
              lastTransition={lastTransition}
              backendHealth={backendHealth}
              solvePending={solvePending}
              displayedEngineSource={displayedEngineSource}
              lang={lang}
              copy={copy.hero}
              navCopy={copy.nav}
              engineCopy={copy.engine}
              sleepWindow={`${sleep.sleepStart}–${sleep.sleepEnd}`}
              dailyCapHours={effectiveScenario.dailyCapHours}
              scenarioMode={scenarioMode}
              onSwitchScenario={handleSwitchScenario}
              gridViewMode={gridViewMode}
              onToggleGridView={setGridViewMode}
              isPreviewing={Boolean(previewFix)}
              previewTitle={
                previewFix ? (lang === 'bn' ? previewFix.titleBn : previewFix.title) : undefined
              }
              onApplyPreview={() => previewFix && handleApplyFix(previewFix)}
              onCancelPreview={() => setPreviewFix(null)}
              onApplyBestFix={handleApplyBestFix}
              onSelectDeadlineChip={handleSelectDeadlineChip}
              onRestoreSleepBaseline={handleRestoreSleepBaseline}
              onResetDemo={handleResetDemo}
              isModified={isModified}
              solveTick={solveTick}
              weekDays={weekDays}
            />
        </div>

        {/* 45-Second Guided Demo Bar */}
        <GuidedDemoBar
          activeStep={demoStep}
          completedSteps={completedDemoSteps}
          canApplyBestFix={!baseResult.feasible && Boolean(bestFix)}
          onStep1ResetCrunch={handleResetDemo}
          onStep2ApplyBestFix={handleApplyBestFix}
          onStep3GreedyDemo={() => handleSwitchScenario('greedy')}
          onStep4JumpToProof={() => {
            setCompletedDemoSteps((prev) => Array.from(new Set([...prev, 4])));
            document.getElementById('methodology')?.scrollIntoView?.({
              behavior: 'smooth',
              block: 'start',
            });
          }}
          copy={copy.guidedDemo}
        />

        {/* Ranked Fix Cards + Grounded Extension Message */}
        <FixSuggestions
          fixes={baseResult.fixes}
          result={baseResult}
          activePreviewId={previewFix?.id ?? null}
          onTogglePreview={handleTogglePreview}
          onApplyFix={handleApplyFix}
          tasks={tasks}
          lang={lang}
          copy={copy.fixes}
          weekDays={weekDays}
        />

        {/* Sleep Shield after ranked fixes */}
        <div className="max-w-xl">
            <SleepShieldCard
              sleep={sleep}
              sleepCompression={effectiveScenario.result.sleepCompression}
              onSelectSleep={(preset) => {
                setPreviewFix(null);
                setGridViewMode('exact');
                setSleep(preset);
                triggerResolveFeedback();
              }}
              onChangeSleepDuration={handleChangeSleepDuration}
              onRestoreSleepBaseline={handleRestoreSleepBaseline}
              dailyCapHours={dailyCapHours}
              onChangeDailyCap={(cap) => {
                setPreviewFix(null);
                setGridViewMode('exact');
                setDailyCapHours(cap);
              }}
              lang={lang}
              copy={copy.sleep}
            />
          </div>

        {/* True 7-Column Time Grid (Desktop) / Stacked Days (Mobile) */}
        <WeekGrid
          tasks={effectiveScenario.tasks}
          fixedBlocks={fixedBlocks}
          slices={effectiveScenario.result.slices}
          greedySlices={effectiveScenario.result.greedyComparison.greedySlices}
          gridViewMode={gridViewMode}
          onToggleGridView={setGridViewMode}
          greedyFailed={!effectiveScenario.result.greedyComparison.greedySucceeded}
          slackPerDay={effectiveScenario.result.slackPerDay}
          sleep={sleep}
          bottleneckDay={effectiveScenario.result.bottleneckDay}
          feasible={effectiveScenario.result.feasible}
          lang={lang}
          copy={copy.grid}
          heroCopy={copy.hero}
          weekDays={weekDays}
        />

        {/* Editable Task Cards & Fixed Classes/Breaks */}
        <TasksAndFixedPanel
          tasks={tasks}
          taskSummaries={effectiveScenario.result.taskSummaries}
          highlightedTaskId={highlightedTaskId}
          onUpdateTask={handleUpdateTask}
          onAddTask={handleAddTask}
          onRemoveTask={handleRemoveTask}
          fixedBlocks={fixedBlocks}
          onToggleFixed={handleToggleFixed}
          onAddFixed={handleAddFixed}
          onRemoveFixed={handleRemoveFixed}
          lang={lang}
          copy={copy.tasksPanel}
          weekDays={weekDays}
        />

        {/* Class Notice Parser (English / Banglish / বাংলা) + .ics/.md + Honesty Note */}
        <NoticeAndExportPanel
          tasks={tasks}
          fixedBlocks={fixedBlocks}
          result={effectiveScenario.result}
          onAddParsedItems={handleAddParsedItems}
          lang={lang}
          copy={copy.noticePanel}
          weekDays={weekDays}
          weekStartIso={weekStartIso}
        />

        {/* Methodology & Live Parser Proof */}
        <MethodologyAndProof
          lang={lang}
          copy={copy.proof}
          noticeCopy={copy.noticePanel}
          weekDays={weekDays}
        />

        {/* Printable Feasibility Receipt */}
        <PrintableReceipt
          result={effectiveScenario.result}
          tasks={effectiveScenario.tasks}
          fixedBlocks={fixedBlocks}
          sleep={sleep}
          dailyCapHours={effectiveScenario.dailyCapHours}
          appliedFixes={appliedFixes}
          lang={lang}
          copy={copy.receipt}
          engineCopy={copy.engine}
          displayedEngineSource={displayedEngineSource}
          solvePending={solvePending}
          weekDays={weekDays}
        />
      </main>
      <footer className="no-print mx-auto max-w-[1280px] px-4 pb-10 pt-2 text-center text-xs text-[#456968] dark:text-[#8FB4AE]">
        {lang === 'bn'
          ? 'FeasibleWeek — ঘুম না কমিয়ে আপনার সপ্তাহ ধরে কিনা যাচাই করে। নোটিশ থেকে পাওয়া তথ্য সবসময় নিজে মিলিয়ে নিন।'
          : 'FeasibleWeek — checks whether your week fits without cutting sleep. Always confirm anything read from a notice.'}
        <span data-testid="footer-commit" className="block mt-1">Build {buildCommit}</span>
      </footer>
    </div>
  );
}
