import { Printer } from 'lucide-react';
import { WEEK_DAYS, WeekDayMeta } from '../data/demoWeek';
import { timezoneLabel, weekRangeLabel } from '../utils/week';
import { CopyBundle, fmtHours } from '../i18n/translations';
import {
  AppliedFixRecord,
  EngineSource,
  FixedBlock,
  Language,
  SleepSchedule,
  SolverResult,
  TaskItem,
} from '../types/planner';
import { RevealWindow } from './RevealWindow';

interface PrintableReceiptProps {
  result: SolverResult;
  tasks: TaskItem[];
  fixedBlocks: FixedBlock[];
  sleep: SleepSchedule;
  dailyCapHours: number;
  appliedFixes: AppliedFixRecord[];
  lang: Language;
  copy: CopyBundle['receipt'];
  engineCopy: CopyBundle['engine'];
  displayedEngineSource?: EngineSource;
  solvePending?: boolean;
  weekDays?: WeekDayMeta[];
}

export function PrintableReceipt({
  result,
  tasks,
  fixedBlocks,
  sleep,
  dailyCapHours,
  appliedFixes,
  lang,
  copy,
  engineCopy,
  displayedEngineSource,
  solvePending = false,
  weekDays = WEEK_DAYS,
}: PrintableReceiptProps) {
  const shownSource = displayedEngineSource ?? result.engineSource;
  const engineLabel = solvePending
    ? engineCopy.pendingBadge
    : shownSource === 'cpsat-backend'
      ? engineCopy.liveBadge
      : shownSource === 'prebaked-cpsat-demo'
        ? engineCopy.prebakedBadge
        : engineCopy.fallbackBadge;

  const activeTasks = tasks.filter((t) => !t.dropped);
  const enabledFixed = fixedBlocks.filter((f) => f.enabled);

  return (
    <RevealWindow
      id="printable-receipt"
      ariaLabelledBy="receipt-heading"
      className="p-5 sm:p-7 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#0B3B3C]/12 dark:border-teal-200/14 pb-4">
        <div>
          <h2
            id="receipt-heading"
            className="font-serif text-2xl font-semibold tracking-tight text-[#0B3B3C] dark:text-[#EEF6F4]"
          >
            {copy.sectionTitle}
          </h2>
          <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">{copy.sectionSubtitle} · {weekRangeLabel(weekDays[0].isoDate, lang)} · {timezoneLabel()}</p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-[#0B3B3C] text-[#FAF6EE] hover:bg-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:hover:bg-teal-200 transition-colors cursor-pointer"
        >
          <Printer className="w-4 h-4" aria-hidden="true" />
          <span>{copy.printBtn}</span>
        </button>
      </div>

      {/* Verdict + Engine + Sleep/Cap summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/75 p-3.5">
          <div className="text-[#456968] dark:text-[#9EC0BA] font-medium">{copy.verdictLabel}</div>
          <div
            className={`mt-1 font-serif text-base font-semibold ${
              result.feasible
                ? 'text-[#0F4C4D] dark:text-teal-300'
                : 'text-[#C23B2D] dark:text-[#F47B6D]'
            }`}
          >
            {result.feasible
              ? `${lang === 'bn' ? 'ধরে' : 'Fits'} (+${fmtHours(result.headroomHours, lang)})`
              : `${lang === 'bn' ? 'ধরে না' : 'Does not fit'} (-${fmtHours(result.shortfallHours, lang)})`}
          </div>
          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#375858] dark:text-[#A9C9C4]">
            {fmtHours(result.requiredHours, lang)} {lang === 'bn' ? 'দরকার' : 'needed'} / {fmtHours(result.availableHours, lang)} {lang === 'bn' ? 'পাওয়া যাবে' : 'available'}
          </div>
        </div>

        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/75 p-3.5">
          <div className="text-[#456968] dark:text-[#9EC0BA] font-medium">{copy.engineLabel}</div>
          <div className="mt-1 font-semibold text-[#0B3B3C] dark:text-white">{engineLabel}</div>
          <div className="mt-0.5 text-[11px] text-[#456968] dark:text-[#8FB4AE]">
            {solvePending
              ? lang === 'bn' ? 'আবার যাচাই হচ্ছে' : 'Re-checking now'
              : shownSource === 'ts-fallback'
                ? lang === 'bn' ? 'ব্রাউজারের হিসাব, প্রমাণ নয়' : 'Browser estimate, not a proof'
                : lang === 'bn' ? 'নির্ভুল সলভারে যাচাই করা' : 'Checked with the exact solver'}
          </div>
        </div>

        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/75 p-3.5">
          <div className="text-[#456968] dark:text-[#9EC0BA] font-medium">{copy.sleepLabel}</div>
          <div className="mt-1 font-mono font-semibold text-[#0B3B3C] dark:text-white tabular-nums">
            {sleep.sleepStart}–{sleep.sleepEnd} ({fmtHours(sleep.sleepHours, lang)}{lang === 'bn' ? '/রাত' : '/night'})
          </div>
          <div className="mt-0.5 text-[11px] text-[#456968] dark:text-[#8FB4AE]">
            {result.sleepCompression.isCompressed
              ? lang === 'bn' ? `প্রতি রাতে ${fmtHours(result.sleepCompression.compressedPerNightHours, lang)} কম` : `Compressed by ${result.sleepCompression.compressedPerNightHours.toFixed(1)}h/night`
              : lang === 'bn' ? '৮ ঘণ্টা ঘুম অক্ষুণ্ণ' : '8.0h sleep intact'}
          </div>
        </div>

        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/75 p-3.5">
          <div className="text-[#456968] dark:text-[#9EC0BA] font-medium">{copy.capLabel}</div>
          <div className="mt-1 font-mono font-semibold text-[#0B3B3C] dark:text-white tabular-nums">
            {fmtHours(dailyCapHours, lang)} {lang === 'bn' ? '/ দিন' : '/ day'}
          </div>
          <div className="mt-0.5 text-[11px] text-[#456968] dark:text-[#8FB4AE]">
            {lang === 'bn' ? 'টানা ৩ ঘণ্টা পর বিরতি' : 'Break after 3.0h of focus'}
          </div>
        </div>
      </div>

      {/* Modeled Inputs + Applied Fixes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-4 space-y-2">
          <div className="font-semibold text-[#0B3B3C] dark:text-white">
            {copy.inputsLabel} ({activeTasks.length} {lang === 'bn' ? 'কাজ' : 'tasks'}, {enabledFixed.length} {lang === 'bn' ? 'স্থির ব্লক' : 'fixed blocks'})
          </div>
          <ul className="space-y-1 font-mono text-[11px] text-[#254A4B] dark:text-[#C4DDD8]">
            {activeTasks.map((t) => {
              const d = weekDays[t.deadlineDay];
              return (
                <li key={t.id}>
                  · {t.title} — {fmtHours(t.effortHours, lang)} ({lang === 'bn' ? 'জমা' : 'due'} {lang === 'bn' ? d.shortBn : d.shortEn} {t.deadlineTime})
                  {t.optional ? (lang === 'bn' ? ' [ঐচ্ছিক]' : ' [optional]') : ''}
                </li>
              );
            })}
            {enabledFixed.map((fb) => {
              const d = weekDays[fb.day];
              return (
                <li key={fb.id} className="text-[#456968] dark:text-[#8FB4AE]">
                  · [{lang === 'bn' ? 'স্থির' : 'fixed'}] {fb.title} ({lang === 'bn' ? d.shortBn : d.shortEn} {fb.startTime}–{fb.endTime})
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-4 space-y-2">
          <div className="font-semibold text-[#0B3B3C] dark:text-white">
            {copy.fixesAppliedLabel}
          </div>
          {appliedFixes.length === 0 ? (
            <p className="text-[#456968] dark:text-[#9EC0BA]">{copy.noFixesApplied}</p>
          ) : (
            <ul className="space-y-1.5 font-mono text-[11px] text-[#254A4B] dark:text-[#C4DDD8]">
              {appliedFixes.map((af, idx) => (
                <li key={`${af.id}-${idx}`}>
                  {idx + 1}. {lang === 'bn' ? af.titleBn : af.title} — {lang === 'bn' ? 'আগে' : 'before'} {fmtHours(af.beforeShortfallHours, lang)} {lang === 'bn' ? 'ঘাটতি' : 'short'} → {lang === 'bn' ? 'পরে' : 'after'}{' '}
                  {af.afterStatus === 'FEASIBLE'
                    ? `+${fmtHours(af.afterHeadroomHours, lang)} ${lang === 'bn' ? 'বাড়তি' : 'spare'}`
                    : `${fmtHours(af.afterShortfallHours, lang)} ${lang === 'bn' ? 'ঘাটতি' : 'short'}`}
                  {' '}({af.engineSource === 'ts-fallback' ? (lang === 'bn' ? 'ব্রাউজারের হিসাব' : 'browser estimate') : (lang === 'bn' ? 'নির্ভুল সলভার' : 'exact solver')})
                </li>
              ))}
            </ul>
          )}

          <div className="pt-2 border-t border-[#0B3B3C]/10 dark:border-teal-200/12">
            <div className="font-semibold text-[#0B3B3C] dark:text-teal-200">
              {copy.methodologyNoteLabel}
            </div>
            <p className="mt-0.5 text-[#375858] dark:text-[#A9C9C4] leading-relaxed">
              {copy.methodologyNoteBody}
            </p>
          </div>
        </div>
      </div>
    </RevealWindow>
  );
}
