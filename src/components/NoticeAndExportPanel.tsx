import { Calendar, Check, Download, FileText, Info, Plus, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NOTICE_SAMPLES, WEEK_DAYS, WeekDayMeta } from '../data/demoWeek';
import { DEMO_WEEK_START_ISO } from '../utils/week';
import { CopyBundle, fmtHours } from '../i18n/translations';
import {
  DayIndex,
  FixedBlock,
  Language,
  NoticeParseOutput,
  ParsedNoticeTask,
  SolverResult,
  TaskItem,
} from '../types/planner';
import { parseNoticeViaApiOrFallback } from '../api/feasibleWeekApi';
import {
  exportWeekAsIcs,
  exportWeekAsMarkdown,
  importFromIcsOrMd,
  parseClassNotice,
} from '../utils/noticeParser';
import { RevealWindow } from './RevealWindow';

interface NoticeAndExportPanelProps {
  tasks: TaskItem[];
  fixedBlocks: FixedBlock[];
  result: SolverResult;
  onAddParsedItems: (newTasks: TaskItem[], newFixed: FixedBlock[]) => void;
  lang: Language;
  copy: CopyBundle['noticePanel'];
  weekDays?: WeekDayMeta[];
  weekStartIso?: string;
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function NoticeAndExportPanel({
  tasks,
  fixedBlocks,
  result,
  onAddParsedItems,
  lang,
  copy,
  weekDays = WEEK_DAYS,
  weekStartIso = DEMO_WEEK_START_ISO,
}: NoticeAndExportPanelProps) {
  const [noticeText, setNoticeText] = useState(NOTICE_SAMPLES.en);
  const [parseOutput, setParseOutput] = useState<NoticeParseOutput>(() =>
    parseClassNotice(NOTICE_SAMPLES.en, weekStartIso)
  );
  const [confirmed, setConfirmed] = useState(false);
  const [parserPending, setParserPending] = useState(true);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const runParse = async (raw: string) => {
    setConfirmed(false);
    setParserPending(true);
    setParseOutput(parseClassNotice(raw, weekStartIso));
    try {
      const apiOut = await parseNoticeViaApiOrFallback(raw, undefined, weekStartIso);
      setParseOutput(apiOut);
    } catch {
      // Keep accurate local-privacy-labelled result if request aborts/fails
    } finally {
      setParserPending(false);
    }
  };

  // Backend parser is authoritative when online: check on first load too,
  // instead of leaving the initial sample labelled as local fallback.
  useEffect(() => {
    void runParse(NOTICE_SAMPLES.en);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadSample = (sampleKey: keyof typeof NOTICE_SAMPLES) => {
    const text = NOTICE_SAMPLES[sampleKey];
    setNoticeText(text);
    runParse(text);
  };

  const updateItem = (id: string, updater: (item: ParsedNoticeTask) => ParsedNoticeTask) => {
    setParseOutput((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? updater(it) : it)),
    }));
  };

  const citedLineIndices = new Set<number>();
  parseOutput.items.forEach((it) => {
    [
      it.title.sourceLineIndex,
      it.deadlineDay.sourceLineIndex,
      it.deadlineTime.sourceLineIndex,
      it.effortHours.sourceLineIndex,
      it.earliestDay.sourceLineIndex,
      it.optional.sourceLineIndex,
      it.startTime?.sourceLineIndex,
    ].forEach((idx) => {
      if (idx !== null && idx !== undefined) citedLineIndices.add(idx);
    });
  });

  const selectedItems = parseOutput.items.filter((p) => p.selected);
  const canCommit =
    confirmed &&
    selectedItems.length > 0 &&
    selectedItems.every((p) => {
      if (p.kind === 'fixed') {
        return Boolean(p.title.value?.trim() && p.startTime?.value && p.endTime?.value);
      }
      return Boolean(
        p.title.value?.trim() &&
          p.deadlineDay.value !== null &&
          p.deadlineTime.value &&
          p.effortHours.value !== null &&
          p.effortHours.value > 0
      );
    });

  const handleCommitParsed = () => {
    if (!canCommit) return;

    const newTasks: TaskItem[] = [];
    const newFixed: FixedBlock[] = [];

    selectedItems.forEach((p, idx) => {
      const cleanTitle = (p.title.value ?? '').trim();
      if (!cleanTitle) return;

      if (p.kind === 'fixed' && p.startTime?.value && p.endTime?.value) {
        newFixed.push({
          id: `parsed-fixed-${Date.now()}-${idx}`,
          title: cleanTitle,
          day: p.deadlineDay.value ?? 3,
          startTime: p.startTime.value,
          endTime: p.endTime.value,
          kind: 'class',
          enabled: true,
        });
      } else if (p.kind === 'task' && p.deadlineDay.value !== null && p.effortHours.value !== null) {
        const codeMatch = cleanTitle.match(/^([A-Z]{2,5}\s*\d{3}|SUST\s*CP)/i);
        const code = codeMatch
          ? codeMatch[1].toUpperCase()
          : cleanTitle.split(' ').slice(0, 2).join(' ').toUpperCase();

        newTasks.push({
          id: `parsed-task-${Date.now()}-${idx}`,
          code,
          title: cleanTitle,
          effortHours: p.effortHours.value,
          earliestDay: p.earliestDay.value ?? 0,
          earliestTime: p.earliestTime.value ?? '08:00',
          deadlineDay: p.deadlineDay.value,
          deadlineTime: p.deadlineTime.value ?? '23:30',
          optional: p.optional.value ?? false,
          splittable: true,
          minBlockSlots: 1,
          dropped: false,
        });
      }
    });

    if (newTasks.length === 0 && newFixed.length === 0) return;

    onAddParsedItems(newTasks, newFixed);
    setParseOutput({ sourceLines: [], items: [], errors: [], warnings: [] });
    setNoticeText('');
    setConfirmed(false);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const { tasks: impTasks, fixed: impFixed, skippedOutside } = importFromIcsOrMd(text, weekStartIso);
    if (skippedOutside > 0 && impTasks.length === 0 && impFixed.length === 0) {
      setImportFeedback(`${skippedOutside} event(s) outside the selected week were skipped, not moved into this week.`);
      setTimeout(() => setImportFeedback(null), 5000);
    }
    if (impTasks.length > 0 || impFixed.length > 0) {
      onAddParsedItems(impTasks, impFixed);
      setImportFeedback(`${copy.importSuccess} (+${impTasks.length} tasks, +${impFixed.length} blocks)${skippedOutside ? ` · ${skippedOutside} outside selected week skipped, not moved` : ''}`);
      setTimeout(() => setImportFeedback(null), 3500);
    }
    e.target.value = '';
  };

  return (
    <RevealWindow id="notice" ariaLabelledBy="notice-heading" className="p-5 sm:p-7 space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Paste a Class Notice Parser */}
        <div className="lg:col-span-7 rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-5 sm:p-6 space-y-4">
          <div>
            <h2
              id="notice-heading"
              className="font-serif text-2xl font-semibold text-[#0B3B3C] dark:text-[#EEF6F4]"
            >
              {copy.title}
            </h2>
            <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">
              {copy.subtitle}
            </p>
            <p
              data-testid="notice-parser-source"
              className="mt-1.5 font-mono text-[11px] text-[#0F4C4D] dark:text-teal-300"
            >
              {parserPending
                ? lang === 'bn'
                  ? 'সার্ভারে পড়া হচ্ছে…'
                  : 'Reading on the server…'
                : parseOutput.parserSource === 'fastapi-deterministic'
                  ? copy.parserSourceFastApi
                  : copy.parserSourceFallback}
            </p>
          </div>

          {/* Sample switcher (English / Banglish / বাংলা) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[#456968] dark:text-[#9EC0BA] mr-1">
              {copy.sampleLabel}
            </span>
            <button
              type="button"
              onClick={() => handleLoadSample('en')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border border-[#0B3B3C]/16 dark:border-teal-200/18 text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer"
            >
              {copy.sampleEn}
            </button>
            <button
              type="button"
              onClick={() => handleLoadSample('banglish')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border border-[#0B3B3C]/16 dark:border-teal-200/18 text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer"
            >
              {copy.sampleBanglish}
            </button>
            <button
              type="button"
              onClick={() => handleLoadSample('bn')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium border border-[#0B3B3C]/16 dark:border-teal-200/18 text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer"
            >
              {copy.sampleBn}
            </button>
          </div>

          <div>
            <label htmlFor="class-notice-textarea" className="sr-only">
              {copy.title}
            </label>
            <textarea
              id="class-notice-textarea"
              rows={4}
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              placeholder={copy.placeholder}
              className="w-full rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FAF6EE] dark:bg-[#061A1B] p-3.5 text-sm leading-relaxed text-[#0B3B3C] dark:text-[#E7F2EF] placeholder:text-[#456968]/65 dark:placeholder:text-[#8FB4AE]/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => runParse(noticeText)}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#0B3B3C] text-[#FAF6EE] hover:bg-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:hover:bg-teal-200 transition-colors cursor-pointer"
            >
              {copy.parseBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setNoticeText('');
                setParseOutput({ sourceLines: [], items: [], errors: [], warnings: [] });
                setConfirmed(false);
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-sm font-medium text-[#456968] dark:text-[#9EC0BA] hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer"
            >
              {copy.clearBtn}
            </button>
          </div>

          {parseOutput.warnings.length > 0 && (
            <div data-testid="parser-warnings" role="alert" className="rounded-xl border border-amber-600/40 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-100 space-y-1">
              {parseOutput.warnings.map((w) => <p key={w}>{w}</p>)}
            </div>
          )}
          {parseOutput.items.length > 0 ? (
            <div className="pt-4 border-t border-[#0B3B3C]/10 dark:border-teal-200/12 space-y-4">
              {/* Highlighted 0-based source lines */}
              <div className="rounded-xl border border-[#0B3B3C]/10 dark:border-teal-200/12 bg-[#FAF6EE] dark:bg-[#061A1B] p-3 space-y-1">
                <div className="text-[11px] font-semibold text-[#456968] dark:text-[#9EC0BA] mb-1.5">
                  {copy.sourceLinesTitle}
                </div>
                {parseOutput.sourceLines.map((line, i) => (
                  <div
                    key={i}
                    className={`font-mono text-xs px-2 py-0.5 rounded ${
                      citedLineIndices.has(i)
                        ? 'bg-[#0F4C4D]/12 dark:bg-teal-300/14 text-[#0B3B3C] dark:text-teal-100'
                        : 'text-[#456968] dark:text-[#8FB4AE]'
                    }`}
                  >
                    <span className="opacity-65 mr-2">{lang === 'bn' ? 'লাইন' : 'Line'} {i + 1}</span>
                    <span>{line || ' '}</span>
                  </div>
                ))}
              </div>

              <div className="text-xs font-semibold text-[#456968] dark:text-[#9EC0BA]">
                {copy.detectedTitle} ({selectedItems.length}/{parseOutput.items.length})
              </div>

              <div className="space-y-3">
                {parseOutput.items.map((item) => {
                  const isMissing = (val: unknown) => val === null || val === '';
                  return (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-4 space-y-3 transition-colors ${
                        item.selected
                          ? 'border-[#0F4C4D]/45 dark:border-teal-300/45 bg-[#0F4C4D]/[0.05] dark:bg-teal-300/[0.08]'
                          : 'border-[#0B3B3C]/12 dark:border-teal-200/12 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <label className="text-[11px] font-medium text-[#456968] dark:text-[#9EC0BA] block">
                            {item.title.sourceLineIndex !== null
                              ? `${copy.citedLinePrefix} ${(item.title.sourceLineIndex ?? 0) + 1}`
                              : copy.notInNotice}
                          </label>
                          <input
                            type="text"
                            value={item.title.value ?? ''}
                            placeholder={copy.notInNotice}
                            onChange={(e) =>
                              updateItem(item.id, (prev) => ({
                                ...prev,
                                title: { ...prev.title, value: e.target.value },
                              }))
                            }
                            className={`min-h-[40px] w-full rounded-lg border px-2.5 text-sm font-semibold text-[#0B3B3C] dark:text-white bg-[#FFFDF9] dark:bg-[#0B2527] ${
                              isMissing(item.title.value)
                                ? 'border-[#D14334]/60'
                                : 'border-[#0B3B3C]/16 dark:border-teal-200/18'
                            }`}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.id, (prev) => ({ ...prev, selected: !prev.selected }))
                          }
                          aria-pressed={item.selected}
                          aria-label={item.selected ? 'Exclude parsed item' : 'Include parsed item'}
                          className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer shrink-0 ${
                            item.selected
                              ? 'bg-[#0F4C4D] dark:bg-teal-300 border-transparent text-white dark:text-[#041718]'
                              : 'border-[#0B3B3C]/25 dark:border-teal-200/25'
                          }`}
                        >
                          {item.selected && <Check className="w-4 h-4" aria-hidden="true" />}
                        </button>
                      </div>

                      {item.kind === 'fixed' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                          <div>
                            <span className="block text-[11px] text-[#456968] dark:text-[#9EC0BA] mb-1">
                              {item.deadlineDay.sourceLineIndex !== null
                                ? `${copy.citedLinePrefix} ${(item.deadlineDay.sourceLineIndex ?? 0) + 1}`
                                : copy.notInNotice}
                            </span>
                            <select
                              value={item.deadlineDay.value ?? 3}
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  deadlineDay: {
                                    ...prev.deadlineDay,
                                    value: Number(e.target.value) as DayIndex,
                                  },
                                }))
                              }
                              className="min-h-[40px] w-full rounded-lg border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2 text-[#0B3B3C] dark:text-white"
                            >
                              {weekDays.map((d) => (
                                <option key={d.index} value={d.index}>
                                  {lang === 'bn' ? `${d.shortBn} ${d.dateBn}` : `${d.shortEn} ${d.dateEn}`}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <span className="block text-[11px] text-[#456968] dark:text-[#9EC0BA] mb-1">
                              {lang === 'bn' ? 'শুরু' : 'Start'}
                            </span>
                            <input
                              type="time"
                              value={item.startTime?.value ?? ''}
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  startTime: {
                                    ...(prev.startTime ?? { sourceLineIndex: null, sourceLineText: null }),
                                    value: e.target.value,
                                  },
                                }))
                              }
                              className="min-h-[40px] w-full rounded-lg border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2 font-mono text-[#0B3B3C] dark:text-white"
                            />
                          </div>
                          <div>
                            <span className="block text-[11px] text-[#456968] dark:text-[#9EC0BA] mb-1">
                              {lang === 'bn' ? 'শেষ' : 'End'}
                            </span>
                            <input
                              type="time"
                              value={item.endTime?.value ?? ''}
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  endTime: {
                                    ...(prev.endTime ?? { sourceLineIndex: null, sourceLineText: null }),
                                    value: e.target.value,
                                  },
                                }))
                              }
                              className="min-h-[40px] w-full rounded-lg border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2 font-mono text-[#0B3B3C] dark:text-white"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                          <div>
                            <span className="block text-[11px] text-[#456968] dark:text-[#9EC0BA] mb-1">
                              {item.deadlineDay.sourceLineIndex !== null
                                ? `${lang === 'bn' ? 'জমা' : 'Due'} · ${copy.citedLinePrefix} ${(item.deadlineDay.sourceLineIndex ?? 0) + 1}`
                                : `${lang === 'bn' ? 'জমা' : 'Due'} · ${copy.notInNotice}`}
                            </span>
                            <select
                              value={item.deadlineDay.value ?? ''}
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  deadlineDay: {
                                    ...prev.deadlineDay,
                                    value: e.target.value === '' ? null : (Number(e.target.value) as DayIndex),
                                  },
                                }))
                              }
                              className={`min-h-[40px] w-full rounded-lg border bg-[#FFFDF9] dark:bg-[#0B2527] px-2 text-[#0B3B3C] dark:text-white ${
                                item.deadlineDay.value === null
                                  ? 'border-[#D14334]/60'
                                  : 'border-[#0B3B3C]/16 dark:border-teal-200/18'
                              }`}
                            >
                              <option value="">{copy.notInNotice}</option>
                              {weekDays.map((d) => (
                                <option key={d.index} value={d.index}>
                                  {lang === 'bn' ? `${d.shortBn} ${d.dateBn}` : `${d.shortEn} ${d.dateEn}`}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <span className="block text-[11px] text-[#456968] dark:text-[#9EC0BA] mb-1">
                              {lang === 'bn' ? 'সময়' : 'Time'}
                            </span>
                            <input
                              type="time"
                              step={1800}
                              aria-label={lang === 'bn' ? 'জমার সময়' : 'Deadline time'}
                              value={item.deadlineTime.value ?? '23:30'}
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  deadlineTime: { ...prev.deadlineTime, value: e.target.value },
                                }))
                              }
                              className="min-h-[44px] w-full rounded-lg border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2 font-mono text-[#0B3B3C] dark:text-white"
                            />
                          </div>

                          <div>
                            <span className="block text-[11px] text-[#456968] dark:text-[#9EC0BA] mb-1">
                              {item.effortHours.sourceLineIndex !== null
                                ? `${lang === 'bn' ? 'সময়' : 'Effort'} · ${copy.citedLinePrefix} ${(item.effortHours.sourceLineIndex ?? 0) + 1}`
                                : `${lang === 'bn' ? 'সময়' : 'Effort'} · ${copy.notInNotice}`}
                            </span>
                            <select
                              value={item.effortHours.value ?? ''}
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  effortHours: {
                                    ...prev.effortHours,
                                    value: e.target.value === '' ? null : Number(e.target.value),
                                  },
                                }))
                              }
                              className={`min-h-[40px] w-full rounded-lg border bg-[#FFFDF9] dark:bg-[#0B2527] px-2 font-mono text-[#0B3B3C] dark:text-white ${
                                item.effortHours.value === null
                                  ? 'border-[#D14334]/60'
                                  : 'border-[#0B3B3C]/16 dark:border-teal-200/18'
                              }`}
                            >
                              <option value="">{copy.notInNotice}</option>
                              {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8].map((h) => (
                                <option key={h} value={h}>
                                  {fmtHours(h, lang)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <span className="block text-[11px] text-[#456968] dark:text-[#9EC0BA] mb-1">
                              {item.optional.sourceLineIndex !== null
                                ? `${lang === 'bn' ? 'ধরন' : 'Type'} · ${copy.citedLinePrefix} ${(item.optional.sourceLineIndex ?? 0) + 1}`
                                : lang === 'bn' ? 'ধরন (ধরে নেওয়া: বাধ্যতামূলক)' : 'Type (assumed required)'}
                            </span>
                            <select
                              value={
                                item.optional.value === null
                                  ? 'required'
                                  : item.optional.value
                                    ? 'optional'
                                    : 'required'
                              }
                              onChange={(e) =>
                                updateItem(item.id, (prev) => ({
                                  ...prev,
                                  optional: {
                                    ...prev.optional,
                                    value: e.target.value === 'optional',
                                  },
                                }))
                              }
                              className="min-h-[40px] w-full rounded-lg border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2 text-[#0B3B3C] dark:text-white"
                            >
                              <option value="required">{lang === 'bn' ? 'বাধ্যতামূলক' : 'Required'}</option>
                              <option value="optional">{lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'}</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Explicit Confirmation Gate before committing parsed notice */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-start gap-2.5 text-xs text-[#254A4B] dark:text-[#C4DDD8] cursor-pointer min-h-[44px] py-1">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#0B3B3C]/30 text-[#0F4C4D] focus:ring-[#0F4C4D]"
                  />
                  <span>{copy.confirmCheckbox}</span>
                </label>

                <button
                  type="button"
                  disabled={!canCommit}
                  onClick={handleCommitParsed}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#0F4C4D] text-[#FAF6EE] hover:bg-[#0B3B3C] disabled:opacity-45 disabled:cursor-not-allowed dark:bg-teal-300 dark:text-[#041718] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copy.addSelectedBtn}</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#456968] dark:text-[#8FB4AE] pt-1">
              {copy.emptyNoticeHint}
            </p>
          )}
        </div>

        {/* Right 5 cols: .ics / .md Import-Export + Honesty Note */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="font-serif text-xl font-semibold text-[#0B3B3C] dark:text-white">
                {copy.ioTitle}
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-[#456968] dark:text-[#9EC0BA]">
                {copy.ioSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    'feasibleweek-schedule.ics',
                    exportWeekAsIcs(fixedBlocks, result, weekDays),
                    'text/calendar;charset=utf-8'
                  )
                }
                className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border border-[#0B3B3C]/18 dark:border-teal-200/20 text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer"
              >
                <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.exportIcs}</span>
                <Download className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadBlob(
                    'feasibleweek-report.md',
                    exportWeekAsMarkdown(tasks, fixedBlocks, result, weekDays),
                    'text/markdown;charset=utf-8'
                  )
                }
                className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border border-[#0B3B3C]/18 dark:border-teal-200/20 text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.exportMd}</span>
                <Download className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".ics,.md,.txt"
                onChange={handleFileImport}
                className="hidden"
                aria-label={copy.importFile}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#0B3B3C] text-[#FAF6EE] hover:bg-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:hover:bg-teal-200 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{copy.importFile}</span>
              </button>
            </div>

            {importFeedback && (
              <p className="text-xs font-medium text-[#0F4C4D] dark:text-teal-300" role="status">
                {importFeedback}
              </p>
            )}
          </div>

          {/* Honesty Note */}
          <div className="rounded-2xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#F3EDE0]/80 dark:bg-[#081F21] p-5 space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3B3C] dark:text-teal-200">
              <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{copy.honestyTitle}</span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed text-[#375858] dark:text-[#A9C9C4]">
              {copy.honestyBody}
            </p>
          </div>
        </div>
      </div>
    </RevealWindow>
  );
}
