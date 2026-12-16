import { AnimatedWords } from './AnimatedWords';
import { ArrowRight, Check, CheckCircle2, ChevronDown, ChevronUp, Copy, Eye } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { WEEK_DAYS, WeekDayMeta } from '../data/demoWeek';
import { CopyBundle } from '../i18n/translations';
import { FixSuggestion, Language, SolverResult, TaskItem } from '../types/planner';
import { buildExtensionMessage } from '../utils/noticeParser';
import { RevealWindow } from './RevealWindow';

interface FixSuggestionsProps {
  fixes: FixSuggestion[];
  result: SolverResult;
  activePreviewId: string | null;
  onTogglePreview: (fix: FixSuggestion) => void;
  onApplyFix: (fix: FixSuggestion) => void;
  tasks: TaskItem[];
  lang: Language;
  copy: CopyBundle['fixes'];
  weekDays?: WeekDayMeta[];
}

export function FixSuggestions({
  fixes,
  result,
  activePreviewId,
  onTogglePreview,
  onApplyFix,
  tasks,
  lang,
  copy,
  weekDays = WEEK_DAYS,
}: FixSuggestionsProps) {
  const reducedMotion = useReducedMotion();
  const defaultExtTask =
    tasks.find((t) => t.code === 'CSE 333' && !t.dropped) ??
    tasks.find((t) => !t.dropped) ??
    tasks[0];

  const [selectedExtTaskId, setSelectedExtTaskId] = useState<string>(defaultExtTask?.id ?? '');
  const [copied, setCopied] = useState(false);
  const [showAllFixes, setShowAllFixes] = useState(false);

  const activeExtTask = tasks.find((t) => t.id === selectedExtTaskId) ?? defaultExtTask;
  const messageText = activeExtTask ? buildExtensionMessage(activeExtTask, result, lang, weekDays) : '';

  const topFixes = fixes.slice(0, 3);
  const extraFixes = fixes.slice(3);

  const handleCopy = async () => {
    if (!messageText) return;
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <RevealWindow id="fixes" ariaLabelledBy="fixes-heading" className="p-5 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            id="fixes-heading" aria-label={copy.sectionTitle}
            className="font-serif text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[#0B3B3C] dark:text-[#EEF6F4]"
          >
            <AnimatedWords text={copy.sectionTitle} lang={lang} />
          </h2>
          <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">
            {copy.sectionSubtitle}
          </p>
        </div>

        {fixes.length > 0 && (
          <p className="text-xs text-[#456968] dark:text-[#8FB4AE] max-w-md">
            {copy.costDisclosureLabel}
          </p>
        )}
      </div>

      {fixes.length === 0 ? (
        <div className="rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/16 bg-[#FFFDF9] dark:bg-[#0B2527] p-6 flex items-start gap-3.5">
          <CheckCircle2 className="w-5 h-5 text-[#0F4C4D] dark:text-teal-300 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <div className="font-semibold text-[#0B3B3C] dark:text-white">{copy.noFixesNeeded}</div>
            <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">{copy.noFixesDesc}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {topFixes.map((fix, idx) => {
              const isPreviewing = activePreviewId === fix.id;
              return (
                <motion.article
                  key={fix.id}
                  initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                  whileInView={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                  viewport={{ once: false, amount: 0.1 }}
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : {
                          type: 'spring',
                          stiffness: 260,
                          damping: 26,
                          delay: 0.04 + idx * 0.05,
                        }
                  }
                  className={`fix-card-interactive sheen-hover rounded-2xl border p-5 flex flex-col justify-between gap-5 ${
                    isPreviewing
                      ? 'border-[#0F4C4D] dark:border-teal-300 bg-[#F2F8F6] dark:bg-[#0F3234] shadow-sm'
                      : 'border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#456968] dark:text-[#9EC0BA]">
                      <span className="font-mono tabular-nums">
                        {copy.rankLabel} 0{fix.rank}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          fix.fixesInfeasibility
                            ? 'text-[#0F4C4D] dark:text-teal-300'
                            : 'text-[#C23B2D] dark:text-[#F47B6D]'
                        }`}
                      >
                        {lang === 'bn' ? fix.outcomeLabelBn : fix.outcomeLabel}
                      </span>
                    </div>

                    <h3 className="font-serif text-lg font-semibold leading-snug text-[#0B3B3C] dark:text-[#F0F7F5]">
                      {lang === 'bn' ? fix.titleBn : fix.title}
                    </h3>

                    <p className="text-sm leading-relaxed text-[#375858] dark:text-[#A9C9C4]">
                      {lang === 'bn' ? fix.rationaleBn : fix.rationale}
                    </p>

                    <div className="font-mono text-[11px] text-[#456968] dark:text-[#8FB4AE]">
                      {lang === 'bn' ? (fix.costDisclosureBn ?? fix.costDisclosure) : fix.costDisclosure}
                    </div>
                  </div>

                  <div className="no-print flex items-center gap-2.5 pt-2 border-t border-[#0B3B3C]/10 dark:border-teal-200/12">
                    <button
                      type="button"
                      onClick={() => onTogglePreview(fix)}
                      aria-pressed={isPreviewing}
                      className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] dark:focus-visible:ring-teal-300 ${
                        isPreviewing
                          ? 'bg-[#0F4C4D] text-[#FAF6EE] border-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:border-teal-300'
                          : 'bg-transparent text-[#0B3B3C] dark:text-[#D5ECE7] border-[#0B3B3C]/18 dark:border-teal-200/20 hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10'
                      }`}
                    >
                      <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{isPreviewing ? copy.previewingBtn : copy.previewBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onApplyFix(fix)}
                      className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold bg-[#0B3B3C] text-[#FAF6EE] hover:bg-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:hover:bg-teal-200 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] dark:focus-visible:ring-teal-300"
                    >
                      <span>{copy.applyBtn}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </div>

          {extraFixes.length > 0 && (
            <div className="no-print">
              <button
                type="button"
                onClick={() => setShowAllFixes((s) => !s)}
                aria-expanded={showAllFixes}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#0B3B3C] dark:text-teal-200 border border-[#0B3B3C]/16 dark:border-teal-200/18 hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer"
              >
                {showAllFixes ? (
                  <>
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                    <span>{copy.moreFixesHide}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {copy.moreFixesShow} ({extraFixes.length})
                    </span>
                  </>
                )}
              </button>

              {showAllFixes && (
                <div className="mt-3 rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] divide-y divide-[#0B3B3C]/10 dark:divide-teal-200/12">
                  {extraFixes.map((fix) => {
                    const isPreviewing = activePreviewId === fix.id;
                    return (
                      <div
                        key={fix.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-[#456968] dark:text-[#9EC0BA]">
                              #{fix.rank}
                            </span>
                            <span className="font-semibold text-[#0B3B3C] dark:text-white">
                              {lang === 'bn' ? fix.titleBn : fix.title}
                            </span>
                            <span
                              className={`font-mono font-semibold ${
                                fix.fixesInfeasibility
                                  ? 'text-[#0F4C4D] dark:text-teal-300'
                                  : 'text-[#C23B2D] dark:text-[#F47B6D]'
                              }`}
                            >
                              · {lang === 'bn' ? fix.outcomeLabelBn : fix.outcomeLabel}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-[#456968] dark:text-[#8FB4AE]">
                            {lang === 'bn' ? (fix.costDisclosureBn ?? fix.costDisclosure) : fix.costDisclosure}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onTogglePreview(fix)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium border border-[#0B3B3C]/18 dark:border-teal-200/20 text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/6 cursor-pointer"
                          >
                            {isPreviewing ? copy.previewingBtn : copy.previewBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => onApplyFix(fix)}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0B3B3C] text-[#FAF6EE] dark:bg-teal-300 dark:text-[#041718] cursor-pointer"
                          >
                            {copy.applyBtn}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {activeExtTask && (
        <div className="no-print rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="font-serif text-lg font-semibold text-[#0B3B3C] dark:text-white">
                {copy.extTitle}
              </h3>
              <p className="text-xs sm:text-sm text-[#456968] dark:text-[#9EC0BA]">
                {copy.extSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="ext-task-select" className="sr-only">
                {copy.extCourseLabel}
              </label>
              <select
                id="ext-task-select"
                value={activeExtTask.id}
                onChange={(e) => setSelectedExtTaskId(e.target.value)}
                className="min-h-[44px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/20 bg-[#FAF6EE] dark:bg-[#061A1B] px-3 py-2 text-sm font-medium text-[#0B3B3C] dark:text-[#E7F2EF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D]"
              >
                {tasks.filter((t) => !t.dropped).map((t) => (
                  <option key={t.id} value={t.id}>
                    {lang === 'bn' ? t.titleBn ?? t.title : t.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-[#0B3B3C] text-[#FAF6EE] hover:bg-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:hover:bg-teal-200 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D]"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{copy.extCopiedBtn}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>{copy.extCopyBtn}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-[#254A4B] dark:text-[#C4DDD8] bg-[#FAF6EE] dark:bg-[#061A1B] rounded-xl border border-[#0B3B3C]/10 dark:border-teal-200/12 p-4">
            {messageText}
          </pre>
        </div>
      )}
    </RevealWindow>
  );
}
