import { AlertTriangle, CheckCircle2, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { WEEK_DAYS } from '../data/demoWeek';
import { CopyBundle, fmtHours } from '../i18n/translations';
import { DayIndex, FixedBlock, Language, TaskItem, TaskScheduleSummary } from '../types/planner';
import { RevealWindow } from './RevealWindow';

interface TasksAndFixedPanelProps {
  tasks: TaskItem[];
  taskSummaries: Record<string, TaskScheduleSummary>;
  highlightedTaskId?: string | null;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => void;
  onAddTask: (task: TaskItem) => void;
  onRemoveTask: (id: string) => void;
  fixedBlocks: FixedBlock[];
  onToggleFixed: (id: string) => void;
  onAddFixed: (block: FixedBlock) => void;
  onRemoveFixed: (id: string) => void;
  lang: Language;
  copy: CopyBundle['tasksPanel'];
}

const DEADLINE_TIME_OPTIONS = ['12:00', '14:00', '15:00', '17:00', '18:00', '20:00', '22:00', '23:30'];

const CORE_DEMO_FIXED_IDS = new Set([
  'cse331_lec',
  'cse333_lab',
  'cse335_lec',
  'mat305_lec',
  'cse331_lab',
  'sust_jummah',
  'cse335_afternoon',
]);

export function TasksAndFixedPanel({
  tasks,
  taskSummaries,
  highlightedTaskId,
  onUpdateTask,
  onAddTask,
  onRemoveTask,
  fixedBlocks,
  onToggleFixed,
  onAddFixed,
  onRemoveFixed,
  lang,
  copy,
}: TasksAndFixedPanelProps) {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskEffort, setNewTaskEffort] = useState(2.0);
  const [newTaskDay, setNewTaskDay] = useState<DayIndex>(3);
  const [newTaskTime, setNewTaskTime] = useState('18:00');

  const [newFixedTitle, setNewFixedTitle] = useState('');
  const [newFixedDay, setNewFixedDay] = useState<DayIndex>(3);
  const [newFixedStart, setNewFixedStart] = useState('15:00');
  const [newFixedEnd, setNewFixedEnd] = useState('17:00');
  const [newFixedKind, setNewFixedKind] = useState<FixedBlock['kind']>('class');

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTaskTitle.trim();
    if (!clean) return;
    const codeMatch = clean.match(/^([A-Z]{2,5}\s*\d{3}|SUST\s*CP)/i);
    const code = codeMatch
      ? codeMatch[1].toUpperCase()
      : clean.split(' ').slice(0, 2).join(' ').toUpperCase();
    onAddTask({
      id: `task-${Date.now()}`,
      code,
      title: clean,
      effortHours: newTaskEffort,
      earliestDay: 0,
      earliestTime: '08:00',
      deadlineDay: newTaskDay,
      deadlineTime: newTaskTime,
      optional: false,
      splittable: true,
      minBlockSlots: 1,
      dropped: false,
    });
    setNewTaskTitle('');
  };

  const handleCreateFixed = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFixedTitle.trim();
    if (!clean) return;
    onAddFixed({
      id: `fixed-${Date.now()}`,
      title: clean,
      day: newFixedDay,
      startTime: newFixedStart,
      endTime: newFixedEnd,
      kind: newFixedKind,
      enabled: true,
    });
    setNewFixedTitle('');
  };

  return (
    <RevealWindow
      id="tasks"
      ariaLabelledBy="tasks-heading"
      className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
    >
      {/* Left 7 cols: Editable Task Cards */}
      <div className="lg:col-span-7 space-y-4">
        <div>
          <h2
            id="tasks-heading"
            className="font-serif text-2xl font-semibold tracking-tight text-[#0B3B3C] dark:text-[#EEF6F4]"
          >
            {copy.tasksTitle}
          </h2>
          <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">
            {copy.tasksSubtitle}
          </p>
        </div>

        <div className="space-y-3">
          {tasks.map((task) => {
            const summary = taskSummaries[task.id];
            const isDropped = Boolean(task.dropped);
            const fits = summary ? summary.fits : true;

            const isHighlighted = highlightedTaskId === task.id;

            return (
              <article
                key={task.id}
                id={`task-card-${task.id}`}
                data-highlighted={isHighlighted ? 'true' : 'false'}
                className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                  isHighlighted
                    ? 'border-[#0F4C4D] ring-2 ring-[#0F4C4D]/35 dark:border-teal-300 dark:ring-teal-300/35 bg-[#F2F8F6] dark:bg-[#0F3234]'
                    : isDropped
                      ? 'border-[#0B3B3C]/10 dark:border-teal-200/10 bg-[#F4EFE4]/70 dark:bg-[#071D1E]/70 opacity-75'
                      : 'border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#456968] dark:text-[#9EC0BA] mb-1">
                      <span className="font-mono font-semibold text-[#0B3B3C] dark:text-teal-200">
                        {task.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      {isDropped ? (
                        <span className="font-medium text-[#456968] dark:text-[#8FB4AE]">
                          {copy.droppedText}
                        </span>
                      ) : fits ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#0F4C4D] dark:text-teal-300">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {copy.scheduledText} ({fmtHours(summary?.scheduledHours ?? task.effortHours, lang)})
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#C23B2D] dark:text-[#F47B6D]">
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {copy.shortText} {fmtHours(summary?.shortfallHours ?? 0, lang)}
                          </span>
                        </span>
                      )}
                    </div>

                    <h3
                      className={`font-serif text-lg font-semibold text-[#0B3B3C] dark:text-[#F0F7F5] ${
                        isDropped ? 'line-through' : ''
                      }`}
                    >
                      {lang === 'bn' ? task.titleBn ?? task.title : task.title}
                    </h3>
                  </div>

                  {/* Drop / Restore + Delete */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateTask(task.id, { dropped: !isDropped })}
                      className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border border-[#0B3B3C]/16 dark:border-teal-200/18 text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      {isDropped ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{copy.restoreBtn}</span>
                        </>
                      ) : (
                        <span>{copy.dropBtn}</span>
                      )}
                    </button>

                    {(task.id.startsWith('task-') ||
                      task.id.startsWith('parsed-') ||
                      task.id.startsWith('imp-')) && (
                      <button
                        type="button"
                        onClick={() => onRemoveTask(task.id)}
                        aria-label={`Remove ${task.title}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#C23B2D] dark:text-[#F47B6D] hover:bg-[#D14334]/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Controls Row: Effort stepper, Deadline selects, Optional & Splittable toggles */}
                <div className="mt-4 pt-3.5 border-t border-[#0B3B3C]/10 dark:border-teal-200/12 flex flex-wrap items-center justify-between gap-3">
                  {/* Effort stepper */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-[#456968] dark:text-[#9EC0BA] mr-1">
                      {copy.effortLabel}
                    </span>
                    <button
                      type="button"
                      disabled={isDropped || task.effortHours <= 0.5}
                      onClick={() =>
                        onUpdateTask(task.id, {
                          effortHours: Math.max(0.5, Math.round((task.effortHours - 0.5) * 2) / 2),
                        })
                      }
                      aria-label={`Decrease effort for ${task.title}`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FAF6EE] dark:bg-[#061A1B] text-[#0B3B3C] dark:text-white disabled:opacity-40 hover:bg-[#EFE8D8] dark:hover:bg-[#0F2F31] transition-colors cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <span className="font-mono text-sm font-semibold tabular-nums min-w-[54px] text-center text-[#0B3B3C] dark:text-white">
                      {fmtHours(task.effortHours, lang)}
                    </span>
                    <button
                      type="button"
                      disabled={isDropped || task.effortHours >= 16}
                      onClick={() =>
                        onUpdateTask(task.id, {
                          effortHours: Math.min(16, Math.round((task.effortHours + 0.5) * 2) / 2),
                        })
                      }
                      aria-label={`Increase effort for ${task.title}`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FAF6EE] dark:bg-[#061A1B] text-[#0B3B3C] dark:text-white disabled:opacity-40 hover:bg-[#EFE8D8] dark:hover:bg-[#0F2F31] transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Deadline selector */}
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor={`dl-day-${task.id}`}
                      className="text-xs text-[#456968] dark:text-[#9EC0BA]"
                    >
                      {copy.deadlineLabel}
                    </label>
                    <select
                      id={`dl-day-${task.id}`}
                      disabled={isDropped}
                      value={task.deadlineDay}
                      onChange={(e) =>
                        onUpdateTask(task.id, { deadlineDay: Number(e.target.value) as DayIndex })
                      }
                      className="min-h-[44px] rounded-xl border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FAF6EE] dark:bg-[#061A1B] px-2.5 text-xs font-medium text-[#0B3B3C] dark:text-[#E7F2EF]"
                    >
                      {WEEK_DAYS.map((d) => (
                        <option key={d.index} value={d.index}>
                          {lang === 'bn' ? `${d.shortBn} ${d.dateBn}` : `${d.shortEn} ${d.dateEn}`}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Deadline time for ${task.title}`}
                      disabled={isDropped}
                      value={task.deadlineTime}
                      onChange={(e) => onUpdateTask(task.id, { deadlineTime: e.target.value })}
                      className="min-h-[44px] rounded-xl border border-[#0B3B3C]/16 dark:border-teal-200/18 bg-[#FAF6EE] dark:bg-[#061A1B] px-2.5 font-mono text-xs font-medium text-[#0B3B3C] dark:text-[#E7F2EF]"
                    >
                      {DEADLINE_TIME_OPTIONS.map((tm) => (
                        <option key={tm} value={tm}>
                          {tm}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Optional & Splittable Toggles */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isDropped}
                      aria-pressed={task.optional}
                      onClick={() => onUpdateTask(task.id, { optional: !task.optional })}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        task.optional
                          ? 'bg-[#0F4C4D]/12 dark:bg-teal-300/16 border-[#0F4C4D]/45 dark:border-teal-300/45 text-[#0B3B3C] dark:text-teal-200'
                          : 'bg-transparent border-[#0B3B3C]/16 dark:border-teal-200/18 text-[#456968] dark:text-[#9EC0BA]'
                      }`}
                    >
                      {task.optional ? copy.optionalToggle : copy.requiredToggle}
                    </button>

                    <button
                      type="button"
                      disabled={isDropped}
                      aria-pressed={task.splittable}
                      onClick={() => onUpdateTask(task.id, { splittable: !task.splittable })}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        task.splittable
                          ? 'bg-transparent border-[#0B3B3C]/16 dark:border-teal-200/18 text-[#0B3B3C] dark:text-[#D5ECE7]'
                          : 'bg-[#0B3B3C] dark:bg-teal-300 text-[#FAF6EE] dark:text-[#041718] border-transparent'
                      }`}
                    >
                      {task.splittable ? copy.splittableToggle : copy.singleBlockToggle}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Add Task Form */}
        <form
          onSubmit={handleCreateTask}
          className="rounded-2xl border border-dashed border-[#0B3B3C]/22 dark:border-teal-200/22 bg-[#FAF6EE] dark:bg-[#081F21] p-4 flex flex-wrap items-center gap-2.5"
        >
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder={copy.newTaskTitlePlaceholder}
            aria-label={copy.newTaskTitlePlaceholder}
            className="min-h-[44px] flex-1 min-w-[180px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-3 text-sm text-[#0B3B3C] dark:text-white placeholder:text-[#456968]/70 dark:placeholder:text-[#8FB4AE]/70"
          />
          <select
            aria-label="New task effort hours"
            value={newTaskEffort}
            onChange={(e) => setNewTaskEffort(Number(e.target.value))}
            className="min-h-[44px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2.5 font-mono text-xs text-[#0B3B3C] dark:text-white"
          >
            {[0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8].map((h) => (
              <option key={h} value={h}>
                {fmtHours(h, lang)}
              </option>
            ))}
          </select>
          <select
            aria-label="New task deadline day"
            value={newTaskDay}
            onChange={(e) => setNewTaskDay(Number(e.target.value) as DayIndex)}
            className="min-h-[44px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2.5 text-xs text-[#0B3B3C] dark:text-white"
          >
            {WEEK_DAYS.map((d) => (
              <option key={d.index} value={d.index}>
                {lang === 'bn' ? d.shortBn : d.shortEn}
              </option>
            ))}
          </select>
          <select
            aria-label="New task deadline time"
            value={newTaskTime}
            onChange={(e) => setNewTaskTime(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2.5 font-mono text-xs text-[#0B3B3C] dark:text-white"
          >
            {DEADLINE_TIME_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#0B3B3C] text-[#FAF6EE] hover:bg-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:hover:bg-teal-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copy.addTaskBtn}
          </button>
        </form>
      </div>

      {/* Right 5 cols: Fixed Classes & Breaks */}
      <div className="lg:col-span-5 space-y-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold tracking-tight text-[#0B3B3C] dark:text-[#EEF6F4]">
            {copy.fixedTitle}
          </h2>
          <p className="mt-1 text-sm text-[#456968] dark:text-[#9EC0BA]">
            {copy.fixedSubtitle}
          </p>
        </div>

        <div className="rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FFFDF9] dark:bg-[#0B2527] divide-y divide-[#0B3B3C]/10 dark:divide-teal-200/12">
          {fixedBlocks.map((fb) => {
            const day = WEEK_DAYS[fb.day];
            const isRemovable = !CORE_DEMO_FIXED_IDS.has(fb.id);
            return (
              <div
                key={fb.id}
                className={`p-4 flex items-center justify-between gap-3 transition-opacity ${
                  fb.enabled ? 'opacity-100' : 'opacity-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="font-medium text-sm text-[#0B3B3C] dark:text-white">
                    {lang === 'bn' ? fb.titleBn ?? fb.title : fb.title}
                  </div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-[#456968] dark:text-[#9EC0BA]">
                    {lang === 'bn' ? `${day.shortBn} ${day.dateBn}` : `${day.shortEn} ${day.dateEn}`} ·{' '}
                    {fb.startTime}–{fb.endTime} · {fb.kind}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-pressed={fb.enabled}
                    onClick={() => onToggleFixed(fb.id)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      fb.enabled
                        ? 'bg-[#0F4C4D]/12 dark:bg-teal-300/16 border-[#0F4C4D]/40 dark:border-teal-300/40 text-[#0B3B3C] dark:text-teal-200'
                        : 'bg-transparent border-[#0B3B3C]/16 dark:border-teal-200/18 text-[#456968] dark:text-[#8FB4AE]'
                    }`}
                  >
                    {fb.enabled ? 'On' : 'Off'}
                  </button>

                  {isRemovable && (
                    <button
                      type="button"
                      onClick={() => onRemoveFixed(fb.id)}
                      aria-label={`Remove ${fb.title}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#C23B2D] dark:text-[#F47B6D] hover:bg-[#D14334]/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Fixed Block Form */}
        <form
          onSubmit={handleCreateFixed}
          className="rounded-2xl border border-dashed border-[#0B3B3C]/22 dark:border-teal-200/22 bg-[#FAF6EE] dark:bg-[#081F21] p-4 space-y-2.5"
        >
          <input
            type="text"
            value={newFixedTitle}
            onChange={(e) => setNewFixedTitle(e.target.value)}
            placeholder={copy.newFixedTitlePlaceholder}
            aria-label={copy.newFixedTitlePlaceholder}
            className="min-h-[44px] w-full rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-3 text-sm text-[#0B3B3C] dark:text-white placeholder:text-[#456968]/70 dark:placeholder:text-[#8FB4AE]/70"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Fixed block kind"
              value={newFixedKind}
              onChange={(e) => setNewFixedKind(e.target.value as FixedBlock['kind'])}
              className="min-h-[44px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2.5 text-xs text-[#0B3B3C] dark:text-white"
            >
              <option value="class">class</option>
              <option value="lab">lab</option>
              <option value="work">work</option>
              <option value="personal">personal</option>
              <option value="other">other</option>
            </select>
            <select
              aria-label="Fixed block day"
              value={newFixedDay}
              onChange={(e) => setNewFixedDay(Number(e.target.value) as DayIndex)}
              className="min-h-[44px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2.5 text-xs text-[#0B3B3C] dark:text-white"
            >
              {WEEK_DAYS.map((d) => (
                <option key={d.index} value={d.index}>
                  {lang === 'bn' ? d.shortBn : d.shortEn}
                </option>
              ))}
            </select>
            <input
              type="time"
              aria-label="Fixed block start time"
              value={newFixedStart}
              onChange={(e) => setNewFixedStart(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2 font-mono text-xs text-[#0B3B3C] dark:text-white"
            />
            <span className="text-xs text-[#456968]">–</span>
            <input
              type="time"
              aria-label="Fixed block end time"
              value={newFixedEnd}
              onChange={(e) => setNewFixedEnd(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#0B3B3C]/18 dark:border-teal-200/18 bg-[#FFFDF9] dark:bg-[#0B2527] px-2 font-mono text-xs text-[#0B3B3C] dark:text-white"
            />
            <button
              type="submit"
              className="min-h-[44px] ml-auto px-4 py-2 rounded-xl text-sm font-semibold bg-[#0B3B3C] text-[#FAF6EE] hover:bg-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:hover:bg-teal-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copy.addFixedBtn}
            </button>
          </div>
        </form>
      </div>
    </RevealWindow>
  );
}
