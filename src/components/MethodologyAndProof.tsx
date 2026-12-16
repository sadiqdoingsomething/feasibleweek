import { AnimatedWords } from './AnimatedWords';
import { FileSearch, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NOTICE_SAMPLES, WEEK_DAYS, WeekDayMeta } from '../data/demoWeek';
import { CopyBundle, fmtHours } from '../i18n/translations';
import { Language } from '../types/planner';
import { parseClassNotice } from '../utils/noticeParser';
import { RevealWindow } from './RevealWindow';

interface MethodologyAndProofProps {
  lang: Language;
  copy: CopyBundle['proof'];
  noticeCopy: CopyBundle['noticePanel'];
  weekDays?: WeekDayMeta[];
}

export const TRAP_NOTICE_SAMPLE = `Task: Physics Assignment
Class on Tuesday
Estimated penalty: -3 hours`;

type ProofSampleKey = 'en' | 'banglish' | 'bn' | 'trap';

interface GreedyBenchmark {
  version: string;
  summary: {
    fixture_count: number;
    cpsat_correct: number;
    greedy_correct: number;
    greedy_false_negatives: number;
    greedy_false_positives: number;
  };
  fixtures: {
    id: string;
    expected_status: string;
    cpsat_status: string;
    greedy_implied_status: string;
    greedy_unplaced_modeled_hours: number;
    certificate_shortfall_hours: number | null;
  }[];
  limits: string;
}

export function MethodologyAndProof({ lang, copy, noticeCopy, weekDays = WEEK_DAYS }: MethodologyAndProofProps) {
  const [sampleKey, setSampleKey] = useState<ProofSampleKey>('en');
  const [benchmark, setBenchmark] = useState<GreedyBenchmark | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/methodology', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const found = data?.benchmarks?.greedy_vs_cpsat;
        if (!cancelled && found?.summary && Array.isArray(found.fixtures)) {
          setBenchmark(found as GreedyBenchmark);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const rawText = sampleKey === 'trap' ? TRAP_NOTICE_SAMPLE : NOTICE_SAMPLES[sampleKey];
  const parsed = parseClassNotice(rawText);
  const firstItem = parsed.items[0];

  const deadlineText =
    firstItem && firstItem.deadlineDay.value !== null
      ? `${lang === 'bn' ? weekDays[firstItem.deadlineDay.value].shortBn : weekDays[firstItem.deadlineDay.value].shortEn} ${firstItem.deadlineTime.value ?? ''}`
      : copy.nullValueLabel;

  const effortText =
    firstItem && firstItem.effortHours.value !== null
      ? fmtHours(firstItem.effortHours.value, lang)
      : copy.nullValueLabel;

  const optionalText =
    firstItem && firstItem.optional.value !== null
      ? firstItem.optional.value
        ? lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'
        : lang === 'bn' ? 'বাধ্যতামূলক' : 'Required'
      : copy.nullValueLabel;

  return (
    <RevealWindow id="methodology" ariaLabelledBy="methodology-heading" className="p-5 sm:p-7 space-y-6">
      <div>
        <h2
          id="methodology-heading" aria-label={copy.sectionTitle}
          className="font-serif text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[#0B3B3C] dark:text-[#EEF6F4]"
        >
          <AnimatedWords text={copy.sectionTitle} lang={lang} />
        </h2>
        <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">{copy.sectionSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5 cols: CP-SAT Methodology */}
        <div className="lg:col-span-5 rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0B3B3C] dark:text-white">
            <span>{copy.methodTitle}</span>
          </div>

          <dl className="space-y-3">
            {copy.methodItems.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[#0B3B3C]/10 dark:border-teal-200/12 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/75 p-3"
              >
                <dt className="text-xs font-semibold text-[#0B3B3C] dark:text-teal-200">
                  {item.label}
                </dt>
                <dd className="mt-1 text-xs leading-relaxed text-[#375858] dark:text-[#A9C9C4]">
                  {item.detail}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Right 7 cols: Parser Proof (Example text -> 0-based line citations) */}
        <div
          data-testid="parser-proof-panel"
          className="lg:col-span-7 rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#0B3B3C] dark:text-white">
                <FileSearch className="w-4 h-4 text-[#0F4C4D] dark:text-teal-300" aria-hidden="true" />
                <span>{copy.parserProofTitle}</span>
              </div>
              <p className="mt-0.5 text-xs text-[#456968] dark:text-[#9EC0BA]">
                {copy.parserProofSubtitle}
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap gap-2">
            {(
              [
                { key: 'en', label: noticeCopy.sampleEn },
                { key: 'banglish', label: noticeCopy.sampleBanglish },
                { key: 'bn', label: noticeCopy.sampleBn },
                { key: 'trap', label: copy.trapToggleLabel },
              ] as { key: ProofSampleKey; label: string }[]
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSampleKey(opt.key)}
                aria-pressed={sampleKey === opt.key}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  sampleKey === opt.key
                    ? 'bg-[#0B3B3C] text-[#FAF6EE] border-[#0B3B3C] dark:bg-teal-300 dark:text-[#041718] dark:border-teal-300'
                    : 'bg-transparent text-[#0B3B3C] dark:text-[#D5ECE7] border-[#0B3B3C]/16 dark:border-teal-200/18 hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {sampleKey === 'trap' && (
            <div className="rounded-xl border border-amber-700/25 bg-amber-50/85 dark:border-amber-300/25 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold">{copy.trapExampleTitle}</div>
                <p className="mt-0.5 opacity-90">{copy.trapExplanation}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Numbered verbatim input lines */}
            <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE] dark:bg-[#061A1B] p-3.5 space-y-1">
              <div className="text-[11px] font-semibold text-[#456968] dark:text-[#9EC0BA] mb-2">
                {noticeCopy.sourceLinesTitle}
              </div>
              {parsed.sourceLines.map((line, i) => (
                <div
                  key={i}
                  className="font-mono text-xs text-[#0B3B3C] dark:text-[#DCECE8] leading-relaxed"
                >
                  <span className="text-[#456968] dark:text-[#8FB4AE] mr-2">{lang === 'bn' ? 'লাইন' : 'Line'} {i + 1}</span>
                  <span>{line}</span>
                </div>
              ))}
            </div>

            {/* Line-cited structured fields */}
            <div className="rounded-xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE] dark:bg-[#061A1B] p-3.5 space-y-2.5">
              <div className="text-[11px] font-semibold text-[#456968] dark:text-[#9EC0BA]">
                {lang === 'bn' ? 'যা পাওয়া গেছে' : 'What was found'}
              </div>
              {firstItem && (
                <dl className="space-y-2 text-xs font-mono">
                  <div className="flex justify-between gap-2 border-b border-[#0B3B3C]/8 dark:border-teal-200/10 pb-1.5">
                    <dt className="text-[#456968] dark:text-[#8FB4AE]">{copy.fieldTitle}:</dt>
                    <dd className="text-right text-[#0B3B3C] dark:text-white font-semibold">
                      {firstItem.title.value ?? copy.nullValueLabel}{' '}
                      <span className="text-[#0F4C4D] dark:text-teal-300">
                        ({firstItem.title.sourceLineIndex !== null ? `${lang === 'bn' ? 'লাইন' : 'line'} ${(firstItem.title.sourceLineIndex ?? 0) + 1}` : 'null'})
                      </span>
                    </dd>
                  </div>

                  <div className="flex justify-between gap-2 border-b border-[#0B3B3C]/8 dark:border-teal-200/10 pb-1.5">
                    <dt className="text-[#456968] dark:text-[#8FB4AE]">{copy.fieldDeadline}:</dt>
                    <dd
                      className={`text-right font-semibold ${
                        firstItem.deadlineDay.value === null
                          ? 'text-[#C23B2D] dark:text-[#F47B6D]'
                          : 'text-[#0B3B3C] dark:text-white'
                      }`}
                    >
                      {deadlineText}{' '}
                      <span className="text-[#0F4C4D] dark:text-teal-300">
                        ({firstItem.deadlineDay.sourceLineIndex !== null ? `${lang === 'bn' ? 'লাইন' : 'line'} ${(firstItem.deadlineDay.sourceLineIndex ?? 0) + 1}` : 'null'})
                      </span>
                    </dd>
                  </div>

                  <div className="flex justify-between gap-2 border-b border-[#0B3B3C]/8 dark:border-teal-200/10 pb-1.5">
                    <dt className="text-[#456968] dark:text-[#8FB4AE]">{copy.fieldEffort}:</dt>
                    <dd
                      className={`text-right font-semibold ${
                        firstItem.effortHours.value === null
                          ? 'text-[#C23B2D] dark:text-[#F47B6D]'
                          : 'text-[#0B3B3C] dark:text-white'
                      }`}
                    >
                      {effortText}{' '}
                      <span className="text-[#0F4C4D] dark:text-teal-300">
                        ({firstItem.effortHours.sourceLineIndex !== null ? `${lang === 'bn' ? 'লাইন' : 'line'} ${(firstItem.effortHours.sourceLineIndex ?? 0) + 1}` : 'null'})
                      </span>
                    </dd>
                  </div>

                  <div className="flex justify-between gap-2">
                    <dt className="text-[#456968] dark:text-[#8FB4AE]">{copy.fieldOptional}:</dt>
                    <dd className="text-right text-[#0B3B3C] dark:text-white font-semibold">
                      {optionalText}{' '}
                      <span className="text-[#0F4C4D] dark:text-teal-300">
                        ({firstItem.optional.sourceLineIndex !== null ? `${lang === 'bn' ? 'লাইন' : 'line'} ${(firstItem.optional.sourceLineIndex ?? 0) + 1}` : 'null'})
                      </span>
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </div>
        </div>
      </div>

      {benchmark && (
        <div
          data-testid="greedy-benchmark-panel"
          className="rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] p-5 space-y-3"
        >
          <div>
            <h3 className="text-sm font-semibold text-[#0B3B3C] dark:text-white">
              {lang === 'bn'
                ? 'সাধারণ greedy পদ্ধতি বনাম exact solver'
                : 'Simple greedy planning vs the exact solver'}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#456968] dark:text-[#9EC0BA]">
              {lang === 'bn'
                ? `${benchmark.summary.fixture_count}টি তৈরি পরীক্ষামূলক ক্ষেত্রে exact solver ${benchmark.summary.cpsat_correct}টি এবং greedy ${benchmark.summary.greedy_correct}টি সঠিক ধরেছে। Greedy ${benchmark.summary.greedy_false_negatives}টি সম্ভব সপ্তাহকে অসম্ভব বলেছে; কোনো অসম্ভব সপ্তাহকে সম্ভব বলেনি।`
                : `On ${benchmark.summary.fixture_count} authored test cases, the exact solver matched the expected verdict ${benchmark.summary.cpsat_correct} times and greedy ${benchmark.summary.greedy_correct} times. Greedy called ${benchmark.summary.greedy_false_negatives} feasible weeks infeasible and never called an infeasible week feasible.`}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <caption className="sr-only">
                {lang === 'bn' ? 'Greedy ও exact solver তুলনা' : 'Greedy and exact solver comparison'}
              </caption>
              <thead>
                <tr className="border-b border-[#0B3B3C]/12 dark:border-teal-200/14 text-[#456968] dark:text-[#9EC0BA]">
                  <th scope="col" className="py-2 pr-3 font-semibold">{lang === 'bn' ? 'ক্ষেত্র' : 'Case'}</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">{lang === 'bn' ? 'আসলে' : 'Expected'}</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Exact solver</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Greedy</th>
                  <th scope="col" className="py-2 font-semibold">
                    {lang === 'bn' ? 'Greedy বসাতে পারেনি / প্রমাণিত ঘাটতি' : 'Greedy unplaced / proven shortfall'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {benchmark.fixtures.map((row) => (
                  <tr key={row.id} className="border-b border-[#0B3B3C]/8 dark:border-teal-200/10">
                    <th scope="row" className="py-2 pr-3 font-medium text-[#0B3B3C] dark:text-white">
                      {row.id.replaceAll('_', ' ')}
                    </th>
                    <td className="py-2 pr-3">{row.expected_status}</td>
                    <td className="py-2 pr-3">{row.cpsat_status}</td>
                    <td className="py-2 pr-3">{row.greedy_implied_status}</td>
                    <td className="py-2">
                      {fmtHours(row.greedy_unplaced_modeled_hours, lang)}
                      {' / '}
                      {row.certificate_shortfall_hours === null
                        ? '—'
                        : fmtHours(row.certificate_shortfall_hours, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] leading-relaxed text-[#456968] dark:text-[#9EC0BA]">
            {lang === 'bn'
              ? 'সীমা: এগুলো তৈরি synthetic ক্ষেত্র, বাস্তব শিক্ষার্থীর তথ্য নয়। Greedy-র বসাতে না পারা ঘণ্টা exact ঘাটতির প্রমাণ নয়।'
              : benchmark.limits}
          </p>
        </div>
      )}
    </RevealWindow>
  );
}
