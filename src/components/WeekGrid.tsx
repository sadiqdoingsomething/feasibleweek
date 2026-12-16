import { AnimatedWords } from './AnimatedWords';
import { Flag, Lock, Moon } from 'lucide-react';
import { motion } from 'motion/react';
import { WEEK_DAYS, WeekDayMeta } from '../data/demoWeek';
import { timezoneLabel, weekRangeLabel } from '../utils/week';
import { CopyBundle, fmtHours, fmtNum } from '../i18n/translations';
import { slotToTime, timeToSlot } from '../solver/fallbackEstimator';
import { DaySlack, FixedBlock, Language, ScheduledSlice, SleepSchedule, TaskItem } from '../types/planner';
import { RevealWindow } from './RevealWindow';

interface WeekGridProps {
  tasks: TaskItem[];
  fixedBlocks: FixedBlock[];
  slices: ScheduledSlice[];
  greedySlices: ScheduledSlice[];
  gridViewMode: 'exact' | 'greedy';
  onToggleGridView: (mode: 'exact' | 'greedy') => void;
  greedyFailed: boolean;
  slackPerDay: DaySlack[];
  sleep: SleepSchedule;
  bottleneckDay: number;
  feasible: boolean;
  lang: Language;
  copy: CopyBundle['grid'];
  heroCopy: CopyBundle['hero'];
  weekDays?: WeekDayMeta[];
}

const SLOT_PX = 24; // waking 30 minutes = 24px so a 30-min label fits one line
const SLEEP_SLOT_PX = 7; // sleep slots compressed so waking blocks get room
const HOURS = Array.from({ length: 24 }, (_, i) => i);

interface PositionedFixedBlock {
  fb: FixedBlock;
  startSlot: number;
  endSlot: number;
  lane: number;
  laneCount: number;
}

// Compute side-by-side lanes when fixed blocks overlap on the same day
function layoutFixedLanes(dayBlocks: FixedBlock[]): PositionedFixedBlock[] {
  const items = dayBlocks
    .map((fb) => ({
      fb,
      startSlot: timeToSlot(fb.startTime),
      endSlot: Math.max(timeToSlot(fb.startTime) + 1, timeToSlot(fb.endTime)),
    }))
    .sort((a, b) => a.startSlot - b.startSlot || a.endSlot - b.endSlot);

  const laneEnds: number[] = [];
  const raw = items.map((item) => {
    let lane = laneEnds.findIndex((end) => end <= item.startSlot);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.endSlot);
    } else {
      laneEnds[lane] = item.endSlot;
    }
    return { ...item, lane };
  });

  // Compute connected cluster laneCount per block
  return raw.map((item) => {
    let maxLane = item.lane;
    for (const other of raw) {
      if (other.startSlot < item.endSlot && item.startSlot < other.endSlot) {
        if (other.lane > maxLane) maxLane = other.lane;
      }
    }
    return { ...item, laneCount: maxLane + 1 };
  });
}

export function WeekGrid({
  tasks,
  fixedBlocks,
  slices,
  greedySlices,
  gridViewMode,
  onToggleGridView,
  greedyFailed,
  slackPerDay,
  sleep,
  bottleneckDay,
  feasible,
  lang,
  copy,
  heroCopy,
  weekDays = WEEK_DAYS,
}: WeekGridProps) {
  const sleepStartSlot = timeToSlot(sleep.sleepStart);
  const sleepEndSlot = timeToSlot(sleep.sleepEnd);
  const sleepWraps = sleepStartSlot > sleepEndSlot;
  const isSleepSlot = (slot: number) =>
    sleepWraps ? slot < sleepEndSlot || slot >= sleepStartSlot : slot >= sleepStartSlot && slot < sleepEndSlot;
  const slotY = (slot: number) => {
    let y = 0;
    for (let i = 0; i < Math.min(slot, 48); i += 1) y += isSleepSlot(i) ? SLEEP_SLOT_PX : SLOT_PX;
    return y;
  };
  const slotSpan = (start: number, end: number) => Math.max(14, slotY(end) - slotY(start));

  const activeTasks = tasks.filter((t) => !t.dropped);
  const enabledFixed = fixedBlocks.filter((f) => f.enabled);
  const displaySlices = gridViewMode === 'greedy' ? greedySlices : slices;
  const hasPartialSlices = displaySlices.some((s) => s.isPartial);

  // Compute scheduled study hours per day
  const studyHoursByDay = weekDays.map((d) =>
    displaySlices
      .filter((s) => s.day === d.index)
      .reduce((acc, s) => acc + s.hours, 0)
  );

  // Deadlines grouped by day for the dedicated deadline pin gutter
  const deadlinesByDay = weekDays.map((d) =>
    activeTasks
      .filter((t) => t.deadlineDay === d.index)
      .sort((a, b) => timeToSlot(a.deadlineTime) - timeToSlot(b.deadlineTime))
  );

  return (
    <RevealWindow id="schedule" ariaLabelledBy="schedule-heading" className="p-5 sm:p-7 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2
            id="schedule-heading" aria-label={copy.sectionTitle}
            className="font-serif text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[#0B3B3C] dark:text-[#EEF6F4]"
          >
            <AnimatedWords text={copy.sectionTitle} lang={lang} />
          </h2>
          <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">
            {lang === 'bn' ? '৩০-মিনিটের স্লট' : '30-minute slots'} · {weekRangeLabel(weekDays[0].isoDate, lang)} · {timezoneLabel()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {greedyFailed && feasible && (
            <div
              role="group"
              aria-label="Schedule comparison view"
              className="inline-flex items-center rounded-lg border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] p-0.5"
            >
              <button
                type="button"
                onClick={() => onToggleGridView('exact')}
                aria-pressed={gridViewMode === 'exact'}
                className={`min-h-[38px] px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  gridViewMode === 'exact'
                    ? 'bg-[#0B3B3C] text-[#FAF6EE] dark:bg-teal-300 dark:text-[#041718]'
                    : 'text-[#375858] dark:text-[#A9C9C4]'
                }`}
              >
                {heroCopy.exactViewBtn}
              </button>
              <button
                type="button"
                onClick={() => onToggleGridView('greedy')}
                aria-pressed={gridViewMode === 'greedy'}
                className={`min-h-[38px] px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  gridViewMode === 'greedy'
                    ? 'bg-[#C23B2D] text-[#FAF6EE] dark:bg-[#F47B6D] dark:text-[#041718]'
                    : 'text-[#375858] dark:text-[#A9C9C4]'
                }`}
              >
                {heroCopy.greedyViewBtn}
              </button>
            </div>
          )}

          {/* Clean inline legend (no pills) */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#375858] dark:text-[#A9C9C4]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-[#0A2D2F] dark:bg-[#041416] border border-teal-300/30" aria-hidden="true" />
              <span>{copy.legendSleep}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-[#E5DDD0] dark:bg-[#194042] border border-[#0B3B3C]/20" aria-hidden="true" />
              <span>{copy.legendFixed}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-[#0F4C4D] dark:bg-teal-400" aria-hidden="true" />
              <span>{copy.legendTask}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-[#1F6F6D]/20 dark:bg-teal-300/20 border border-dashed border-[#0F4C4D]" aria-hidden="true" />
              <span>{copy.legendOptional}</span>
            </span>
            {hasPartialSlices && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-4 rounded-sm bg-[#0F4C4D]/15 border border-dashed border-[#D14334] dark:border-[#F47B6D]" aria-hidden="true" />
                <span>{copy.legendPartial}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <Flag className="w-3.5 h-3.5 text-[#D14334] dark:text-[#F47B6D]" aria-hidden="true" />
              <span>{copy.legendDeadline}</span>
            </span>
          </div>
        </div>
      </div>

      {/* DESKTOP / TABLET: TRUE 7-COLUMN TIME GRID (>= 768px) */}
      <div className="hidden md:block rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/16 bg-[#FFFDF9] dark:bg-[#0B2527] overflow-hidden">
        <div className="max-h-[680px] overflow-y-auto overflow-x-auto">
          <div className="min-w-[700px] lg:min-w-0">
            {/* Sticky Day Headers + Dedicated Deadline Gutter INSIDE the Grid */}
            <div className="sticky top-0 z-30 grid grid-cols-[54px_repeat(7,minmax(0,1fr))] border-b border-[#0B3B3C]/14 dark:border-teal-200/16 bg-[#FAF6EE] dark:bg-[#081F21]">
              {/* Time axis corner */}
              <div className="px-2 py-2.5 text-[11px] font-mono text-[#456968] dark:text-[#8FB4AE] border-r border-[#0B3B3C]/10 dark:border-teal-200/12 flex flex-col justify-between">
                <span>24h</span>
                <span className="text-[10px] opacity-80">{copy.deadlineGutterLabel}</span>
              </div>

              {weekDays.map((day, idx) => {
                const dayDeadlines = deadlinesByDay[idx];
                const isBottleneckDay = !feasible && idx === bottleneckDay;
                return (
                  <div
                    key={day.index}
                    className={`border-r last:border-r-0 border-[#0B3B3C]/10 dark:border-teal-200/12 flex flex-col justify-between ${
                      isBottleneckDay ? 'bg-[#D14334]/6 dark:bg-[#F06A5B]/10' : ''
                    }`}
                  >
                    <div className="px-2.5 py-2 flex items-baseline justify-between gap-1">
                      <div className="min-w-0">
                        <span className="font-semibold text-xs text-[#0B3B3C] dark:text-white">
                          {lang === 'bn' ? day.shortBn : day.shortEn}
                        </span>{' '}
                        <span className="text-[11px] text-[#456968] dark:text-[#9EC0BA]">
                          {lang === 'bn' ? day.dateBn : day.dateEn}
                        </span>
                      </div>
                      <span data-testid={`focus-total-${idx}`} title={`${copy.dayTotalStudy}: ${fmtHours(studyHoursByDay[idx], lang)}`} aria-label={`${copy.dayTotalStudy}: ${fmtHours(studyHoursByDay[idx], lang)}`} className="font-mono text-[11px] tabular-nums text-[#0F4C4D] dark:text-teal-300 shrink-0">
                        {fmtHours(studyHoursByDay[idx], lang)} {copy.dayTotalStudy}
                      </span>
                    </div>

                    {/* Dedicated Deadline Pin Gutter */}
                    <div className="min-h-[26px] px-2 py-1 border-t border-[#0B3B3C]/8 dark:border-teal-200/10 flex flex-col gap-0.5 bg-[#F5EFE3]/60 dark:bg-[#061A1B]/50">
                      {dayDeadlines.length === 0 ? (
                        <span className="text-[10px] text-[#456968]/45 dark:text-[#8FB4AE]/40 select-none">
                          —
                        </span>
                      ) : (
                        dayDeadlines.map((dl) => (
                          <div
                            key={dl.id}
                            className="flex items-start gap-1 text-[10px] leading-tight font-medium text-[#B83325] dark:text-[#F89C91]"
                          >
                            <Flag className="w-2.5 h-2.5 shrink-0 mt-0.5" aria-hidden="true" />
                            <span className="break-words min-w-0">
                              {dl.code} · {dl.deadlineTime}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 24-Hour Body Grid */}
            <div
              className="relative grid grid-cols-[54px_repeat(7,minmax(0,1fr))]"
              style={{ height: `${slotY(48)}px` }}
            >
              {/* Left Time Axis Column */}
              <div className="relative border-r border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FAF6EE]/60 dark:bg-[#071D1E]/60">
                {HOURS.filter((hr) => !isSleepSlot(hr * 2 + 1)).map((hr) => (
                  <div key={`half-${hr}`} aria-hidden="true" className="absolute inset-x-0 px-1.5 text-right font-mono text-[9px] tabular-nums text-[#456968]/70 dark:text-[#8FB4AE]/70 -translate-y-1.5" style={{ top: `${slotY(hr * 2 + 1)}px` }}>
                    {String(hr).padStart(2, '0')}:30
                  </div>
                ))}
                {HOURS.filter((hr) => !isSleepSlot(hr * 2) || hr * 2 === sleepEndSlot || hr * 2 === sleepStartSlot).map((hr) => (
                  <div
                    key={hr}
                    className="absolute inset-x-0 px-1.5 text-right font-mono text-[10px] tabular-nums text-[#456968] dark:text-[#8FB4AE] -translate-y-1.5"
                    style={{ top: `${slotY(hr * 2)}px` }}
                  >
                    {hr === 0 ? '' : `${String(hr).padStart(2, '0')}:00`}
                  </div>
                ))}
              </div>

              {/* Background Horizontal Hour Lines spanning all 7 columns */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-[54px] right-0 z-0"
              >
                {HOURS.map((hr) => (
                  <div
                    key={hr}
                    className="absolute inset-x-0 border-t border-[#0B3B3C]/7 dark:border-teal-200/8"
                    style={{ top: `${slotY(hr * 2)}px` }}
                  />
                ))}
              </div>

              {/* ONE CONTINUOUS DARK NIGHT SLEEP RIBBON ACROSS ALL 7 DAYS */}
              {sleepWraps ? (
                <>
                  {/* Morning continuous ribbon: 00:00 -> sleepEnd (e.g. 07:00) including Mon 00:00–07:00 */}
                  <div
                    aria-label={`${copy.sleepRibbonLabel} 00:00–${sleep.sleepEnd}`}
                    className="pointer-events-none absolute left-[54px] right-0 z-10 sleep-ribbon-band flex items-center justify-center px-4"
                    style={{
                      top: 0,
                      height: `${slotY(sleepEndSlot)}px`,
                    }}
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-teal-100/90 tracking-wide">
                      <Moon className="w-3.5 h-3.5 text-teal-200 shrink-0" aria-hidden="true" />
                      <span>
                        {copy.sleepRibbonLabel} · 00:00–{sleep.sleepEnd}
                      </span>
                    </div>
                  </div>

                  {/* Night continuous ribbon: sleepStart (e.g. 23:00) -> 24:00 */}
                  <div
                    aria-label={`${copy.sleepRibbonLabel} ${sleep.sleepStart}–24:00`}
                    className="pointer-events-none absolute left-[54px] right-0 z-10 sleep-ribbon-band flex items-center justify-center px-4"
                    style={{
                      top: `${slotY(sleepStartSlot)}px`,
                      height: `${slotY(48) - slotY(sleepStartSlot)}px`,
                    }}
                  >
                    <div className="flex items-center gap-2 text-[11px] font-medium text-teal-100/90 tracking-wide">
                      <Moon className="w-3 h-3 text-teal-200 shrink-0" aria-hidden="true" />
                      <span>
                        {copy.sleepRibbonLabel} · {sleep.sleepStart}–24:00
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div
                  aria-label={`${copy.sleepRibbonLabel} ${sleep.sleepStart}–${sleep.sleepEnd}`}
                  className="pointer-events-none absolute left-[54px] right-0 z-10 sleep-ribbon-band flex items-center justify-center px-4"
                  style={{
                    top: `${slotY(sleepStartSlot)}px`,
                    height: `${slotY(sleepEndSlot) - slotY(sleepStartSlot)}px`,
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-teal-100/90 tracking-wide">
                    <Moon className="w-3.5 h-3.5 text-teal-200 shrink-0" aria-hidden="true" />
                    <span>
                      {copy.sleepRibbonLabel} · {sleep.sleepStart}–{sleep.sleepEnd}
                    </span>
                  </div>
                </div>
              )}

              {/* 7 Day Columns with Fixed Blocks, Scheduled Study Slices, and Exact Deadline Lines */}
              {weekDays.map((day, dayIdx) => {
                const dayFixed = layoutFixedLanes(enabledFixed.filter((f) => f.day === day.index));
                const daySlices = displaySlices.filter((s) => s.day === day.index);
                const dayDeadlines = deadlinesByDay[dayIdx];
                const isBottleneckDay = !feasible && dayIdx === bottleneckDay;

                return (
                  <div
                    key={day.index}
                    className={`relative border-r last:border-r-0 border-[#0B3B3C]/10 dark:border-teal-200/12 ${
                      isBottleneckDay ? 'bg-[#D14334]/[0.025] dark:bg-[#F06A5B]/[0.03]' : ''
                    }`}
                  >
                    {/* Mon 07:00–08:00 subtle pre-horizon morning buffer */}
                    {dayIdx === 0 && sleepEndSlot < 16 && (
                      <div
                        className="absolute inset-x-1 rounded-md border border-dashed border-[#0B3B3C]/15 dark:border-teal-200/15 bg-[#F3EDE0]/55 dark:bg-[#071D1E]/55 z-10 flex items-center px-2 text-[10px] text-[#456968] dark:text-[#8FB4AE]"
                        style={{
                          top: `${slotY(sleepEndSlot) + 1}px`,
                          height: `${slotSpan(sleepEndSlot, 16) - 2}px`,
                        }}
                      >
                        <span className="truncate">07:00–08:00</span>
                      </div>
                    )}

                    {/* Exact Deadline Cutoff Pin Lines inside column */}
                    {Array.from(new Set(dayDeadlines.map((d) => d.deadlineTime))).map((dlTime) => {
                      const dlSlot = timeToSlot(dlTime);
                      return (
                        <div
                          key={dlTime}
                          className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-dashed border-[#D14334]/75 dark:border-[#F47B6D]/80"
                          style={{ top: `${slotY(dlSlot)}px` }}
                        />
                      );
                    })}

                    {/* Fixed Classes & Breaks (with lane layout if overlapping) */}
                    {dayFixed.map(({ fb, startSlot, endSlot, lane, laneCount }) => {
                      const heightPx = Math.max(20, slotSpan(startSlot, endSlot) - 2);
                      const widthPct = 100 / laneCount;
                      const leftPct = lane * widthPct;
                      return (
                        <motion.div
                          key={fb.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.28, delay: dayIdx * 0.04 }}
                          className="absolute z-20 rounded-lg border border-[#0B3B3C]/18 dark:border-teal-200/20 bg-[#EAE2D3] dark:bg-[#153A3C] px-2 py-0.5 overflow-hidden flex flex-col justify-center" title={`${lang === 'bn' ? fb.titleBn ?? fb.title : fb.title} ${fb.startTime}–${fb.endTime}`} aria-label={`${lang === 'bn' ? fb.titleBn ?? fb.title : fb.title} ${fb.startTime}–${fb.endTime}`}
                          style={{
                            top: `${slotY(startSlot) + 1}px`,
                            height: `${heightPx}px`,
                            left: `calc(${leftPct}% + 3px)`,
                            width: `calc(${widthPct}% - 6px)`,
                          }}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span className="text-[11px] font-semibold leading-[18px] text-[#0B3B3C] dark:text-[#E7F2EF] truncate">
                              {lang === 'bn' ? fb.titleBn ?? fb.title : fb.title}
                            </span>
                            <Lock className="w-2.5 h-2.5 shrink-0 text-[#456968] dark:text-[#9EC0BA] mt-0.5" aria-hidden="true" />
                          </div>
                          {heightPx >= 36 && (
                            <span className="font-mono text-[10px] tabular-nums text-[#456968] dark:text-[#9EC0BA]">
                              {fb.startTime}–{fb.endTime}
                            </span>
                          )}
                        </motion.div>
                      );
                    })}

                    {/* Scheduled Study Slices (Exact, Partial, or Greedy EDF comparison) */}
                    {daySlices.map((sl) => {
                      const heightPx = Math.max(18, slotSpan(sl.startSlot, sl.endSlot) - 2);
                      const startStr = slotToTime(sl.startSlot);
                      const endStr = slotToTime(sl.endSlot);
                      const isGreedy = gridViewMode === 'greedy';

                      const sliceStyleClass = isGreedy
                        ? 'border border-dashed border-amber-700/75 dark:border-amber-300/75 bg-amber-100/90 dark:bg-amber-900/50 text-amber-950 dark:text-amber-100'
                        : sl.isPartial
                          ? 'border border-dashed border-[#D14334]/75 dark:border-[#F47B6D]/80 bg-[#0F4C4D]/14 dark:bg-teal-300/18 text-[#0B3B3C] dark:text-teal-100'
                          : sl.optional
                            ? 'border border-dashed border-[#0F4C4D]/65 dark:border-teal-300/65 bg-[#0F4C4D]/14 dark:bg-teal-300/16 text-[#0B3B3C] dark:text-teal-100'
                            : 'bg-[#0F4C4D] dark:bg-teal-400 text-[#FAF6EE] dark:text-[#041718] shadow-xs';

                      const metaColorClass = isGreedy
                        ? 'text-amber-900/80 dark:text-amber-200/90'
                        : sl.isPartial || sl.optional
                          ? 'text-[#375858] dark:text-teal-200/90'
                          : 'text-[#D6EAE6] dark:text-[#062426]';

                      return (
                        <motion.div
                          key={sl.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            type: 'spring',
                            stiffness: 280,
                            damping: 26,
                            delay: 0.05 + dayIdx * 0.045,
                          }}
                          className={`absolute inset-x-1 z-20 rounded-lg px-2 py-0.5 overflow-hidden flex flex-col justify-center ${sliceStyleClass}`} title={`${sl.title} ${startStr}–${endStr}`} aria-label={`${sl.title} ${startStr}–${endStr}`}
                          style={{
                            top: `${slotY(sl.startSlot) + 1}px`,
                            height: `${heightPx}px`,
                          }}
                        >
                          <div className="text-[11px] font-semibold leading-[18px] truncate">
                            {sl.title}
                          </div>
                          {heightPx >= 34 && (
                            <div
                              className={`font-mono text-[10px] tabular-nums flex items-center justify-between gap-1 ${metaColorClass}`}
                            >
                              <span>
                                {startStr}–{endStr}
                              </span>
                              <span>{fmtHours(sl.hours, lang)}</span>
                            </div>
                          )}
                        </motion.div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Per-day Free Focus Time Strip (when feasible) */}
      {feasible && slackPerDay.length > 0 && (
        <div className="rounded-2xl border border-[#0B3B3C]/12 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-semibold text-[#375858] dark:text-[#A9C9C4]">
            {copy.slackStripTitle}
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-xs tabular-nums">
            {slackPerDay.map((ds) => {
              const d = weekDays[ds.day];
              return (
                <span key={ds.day} className="text-[#0B3B3C] dark:text-[#DCECE8]">
                  <span className="text-[#456968] dark:text-[#8FB4AE]">
                    {lang === 'bn' ? d.shortBn : d.shortEn}:
                  </span>{' '}
                  <strong className="font-semibold text-[#0F4C4D] dark:text-teal-300">
                    {fmtHours(ds.slackHours, lang)}
                  </strong>
                </span>
              );
            })}
          </div>
        </div>
      )}

      {/* MOBILE: STACKED DAYS (< 768px, e.g. 390px) */}
      <div className="md:hidden space-y-3">
        {weekDays.map((day, dayIdx) => {
          const dayFixed = enabledFixed.filter((f) => f.day === day.index);
          const daySlices = displaySlices.filter((s) => s.day === day.index);
          const dayDeadlines = deadlinesByDay[dayIdx];
          const items = [
            ...dayFixed.map((f) => ({
              id: f.id,
              start: timeToSlot(f.startTime),
              timeLabel: `${f.startTime}–${f.endTime}`,
              title: lang === 'bn' ? f.titleBn ?? f.title : f.title,
              kind: 'fixed' as const,
            })),
            ...daySlices.map((s) => ({
              id: s.id,
              start: s.startSlot,
              timeLabel: `${slotToTime(s.startSlot)}–${slotToTime(s.endSlot)} (${fmtHours(s.hours, lang)})`,
              title: s.title,
              kind:
                gridViewMode === 'greedy'
                  ? ('greedy' as const)
                  : s.isPartial
                    ? ('partial' as const)
                    : s.optional
                      ? ('optional' as const)
                      : ('task' as const),
            })),
          ].sort((a, b) => a.start - b.start);

          return (
            <div
              key={day.index}
              className="rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/16 bg-[#FFFDF9] dark:bg-[#0B2527] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="font-serif text-lg font-semibold text-[#0B3B3C] dark:text-white">
                    {lang === 'bn' ? day.shortBn : day.shortEn}
                  </span>{' '}
                  <span className="text-sm text-[#456968] dark:text-[#9EC0BA]">
                    {lang === 'bn' ? day.dateBn : day.dateEn}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#0F4C4D] dark:text-teal-300">
                  {fmtNum(studyHoursByDay[dayIdx], lang, 1)}h {copy.dayTotalStudy}
                </span>
              </div>

              {/* Continuous Sleep Ribbon representation per stacked mobile day */}
              <div className="rounded-lg sleep-ribbon-band px-3 py-2 text-xs text-teal-100 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-teal-200" aria-hidden="true" />
                  <span>{copy.legendSleep}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {sleepWraps ? `00:00–${sleep.sleepEnd} · ${sleep.sleepStart}–24:00` : `${sleep.sleepStart}–${sleep.sleepEnd}`}
                </span>
              </div>

              {dayDeadlines.length > 0 && (
                <div className="space-y-1 border-t border-[#0B3B3C]/10 dark:border-teal-200/12 pt-2">
                  {dayDeadlines.map((dl) => (
                    <div
                      key={dl.id}
                      className="flex items-center gap-1.5 text-xs font-medium text-[#C23B2D] dark:text-[#F47B6D]"
                    >
                      <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {copy.duePrefix} {dl.deadlineTime}: {dl.title}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {items.length > 0 && (
                <div className="space-y-2">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-xl px-3 py-2.5 text-xs flex flex-col gap-0.5 ${
                        item.kind === 'fixed'
                          ? 'bg-[#EAE2D3] dark:bg-[#153A3C] text-[#0B3B3C] dark:text-[#E7F2EF]'
                          : item.kind === 'greedy'
                            ? 'border border-dashed border-amber-700/75 bg-amber-100/90 dark:bg-amber-900/50 text-amber-950 dark:text-amber-100'
                            : item.kind === 'partial'
                              ? 'border border-dashed border-[#D14334]/75 dark:border-[#F47B6D]/80 bg-[#0F4C4D]/12 dark:bg-teal-300/15 text-[#0B3B3C] dark:text-teal-100'
                              : item.kind === 'optional'
                                ? 'border border-dashed border-[#0F4C4D]/65 dark:border-teal-300/65 bg-[#0F4C4D]/12 dark:bg-teal-300/15 text-[#0B3B3C] dark:text-teal-100'
                                : 'bg-[#0F4C4D] dark:bg-teal-400 text-[#FAF6EE] dark:text-[#041718]'
                      }`}
                    >
                      <span className="font-semibold">{item.title}</span>
                      <span className="font-mono text-[11px] opacity-85 tabular-nums">
                        {item.timeLabel}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </RevealWindow>
  );
}
