import { Printer } from 'lucide-react';
import { WEEK_DAYS } from '../data/demoWeek';
import { CopyBundle, fmtHours } from '../i18n/translations';
import {
  AppliedFixRecord,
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
}: PrintableReceiptProps) {
  const engineLabel =
    result.engineSource === 'cpsat-backend'
      ? engineCopy.liveBadge
      : result.engineSource === 'prebaked-cpsat-demo'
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
          <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">{copy.sectionSubtitle}</p>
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
              ? `FEASIBLE (+${fmtHours(result.headroomHours, lang)})`
              : `INFEASIBLE (-${fmtHours(result.shortfallHours, lang)})`}
          </div>
          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#375858] dark:text-[#A9C9C4]">
            {fmtHours(result.requiredHours, lang)} req / {fmtHours(result.availableHours, lang)} avail
          </div>
        </div>

        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/75 p-3.5">
          <div className="text-[#456968] dark:text-[#9EC0BA] font-medium">{copy.engineLabel}</div>
          <div className="mt-1 font-semibold text-[#0B3B3C] dark:text-white">{engineLabel}</div>
          <div className="mt-0.5 font-mono text-[11px] text-[#456968] dark:text-[#8FB4AE]">
            {result.engineSource}
          </div>
        </div>

        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/75 p-3.5">
          <div className="text-[#456968] dark:text-[#9EC0BA] font-medium">{copy.sleepLabel}</div>
          <div className="mt-1 font-mono font-semibold text-[#0B3B3C] dark:text-white tabular-nums">
            {sleep.sleepStart}–{sleep.sleepEnd} ({sleep.sleepHours.toFixed(1)}h/night)
          </div>
          <div className="mt-0.5 text-[11px] text-[#456968] dark:text-[#8FB4AE]">
            {result.sleepCompression.isCompressed
              ? `Compressed -${result.sleepCompression.compressedPerNightHours.toFixed(1)}h/night`
              : 'Baseline 8.0h intact'}
          </div>
        </div>

        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/75 p-3.5">
          <div className="text-[#456968] dark:text-[#9EC0BA] font-medium">{copy.capLabel}</div>
          <div className="mt-1 font-mono font-semibold text-[#0B3B3C] dark:text-white tabular-nums">
            {dailyCapHours.toFixed(1)}h / day
          </div>
          <div className="mt-0.5 text-[11px] text-[#456968] dark:text-[#8FB4AE]">
            Max 3.0h contiguous before break
          </div>
        </div>
      </div>

      {/* Modeled Inputs + Applied Fixes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
        <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-4 space-y-2">
          <div className="font-semibold text-[#0B3B3C] dark:text-white">
            {copy.inputsLabel} ({activeTasks.length} tasks, {enabledFixed.length} fixed)
          </div>
          <ul className="space-y-1 font-mono text-[11px] text-[#254A4B] dark:text-[#C4DDD8]">
            {activeTasks.map((t) => {
              const d = WEEK_DAYS[t.deadlineDay];
              return (
                <li key={t.id}>
                  · {t.title} — {t.effortHours.toFixed(1)}h (due {d.shortEn} {t.deadlineTime})
                  {t.optional ? ' [optional]' : ''}
                </li>
              );
            })}
            {enabledFixed.map((fb) => {
              const d = WEEK_DAYS[fb.day];
              return (
                <li key={fb.id} className="text-[#456968] dark:text-[#8FB4AE]">
                  · [fixed] {fb.title} ({d.shortEn} {fb.startTime}–{fb.endTime})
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
                  {idx + 1}. {lang === 'bn' ? af.titleBn : af.title} — {af.beforeStatus} (
                  {af.beforeShortfallHours.toFixed(1)}h short) → {af.afterStatus} (
                  {af.afterStatus === 'FEASIBLE'
                    ? `+${af.afterHeadroomHours.toFixed(1)}h headroom`
                    : `${af.afterShortfallHours.toFixed(1)}h short`}
                  ) [{af.engineSource}]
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
