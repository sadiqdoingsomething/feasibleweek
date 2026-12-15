import { AnimatedWords } from './AnimatedWords';
import { AlertTriangle, Minus, Plus, ShieldCheck } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SLEEP_PRESETS } from '../data/demoWeek';
import { CopyBundle, fmtNum } from '../i18n/translations';
import { HARD_MIN_SLEEP_HOURS } from '../solver/fallbackEstimator';
import { Language, SleepCompressionInfo, SleepSchedule } from '../types/planner';

interface SleepShieldCardProps {
  sleep: SleepSchedule;
  sleepCompression: SleepCompressionInfo;
  onSelectSleep: (preset: SleepSchedule) => void;
  onChangeSleepDuration: (nextHours: number) => void;
  onRestoreSleepBaseline: () => void;
  dailyCapHours: number;
  onChangeDailyCap: (nextCap: number) => void;
  lang: Language;
  copy: CopyBundle['sleep'];
}

export function SleepShieldCard({
  sleep,
  sleepCompression,
  onSelectSleep,
  onChangeSleepDuration,
  onRestoreSleepBaseline,
  dailyCapHours,
  onChangeDailyCap,
  lang,
  copy,
}: SleepShieldCardProps) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.aside
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { type: 'spring', stiffness: 250, damping: 25, delay: 0.06 }
      }
      className="glass-sleep sheen-hover rounded-2xl p-6 text-[#ECF6F4] flex flex-col justify-between gap-4 h-full"
      aria-labelledby="sleep-shield-heading"
    >
      {/* Ambient breathing moon glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-12 h-44 w-44 rounded-full bg-teal-300/20 blur-2xl animate-sleep-breath"
      />

      <div className="relative z-10 flex items-start justify-between gap-4">
        <div>
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-semibold mb-1.5 ${
              sleepCompression.isCompressed ? 'text-amber-300' : 'text-teal-200'
            }`}
          >
            {sleepCompression.isCompressed ? (
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {sleepCompression.isCompressed ? copy.compressedBadge : copy.protectedBadge}
            </span>
          </div>
          <h2 id="sleep-shield-heading" aria-label={copy.title} className="font-serif text-2xl font-semibold text-white">
            <AnimatedWords text={copy.title} lang={lang} />
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-teal-100/85 leading-relaxed">
            {copy.subtitle}
          </p>
        </div>

        <div className="shrink-0 flex flex-col items-end">
          <svg
            width="48"
            height="48"
            viewBox="0 0 52 52"
            fill="none"
            aria-hidden="true"
            className="text-teal-200"
          >
            <circle
              cx="26"
              cy="26"
              r="22"
              stroke="currentColor"
              strokeOpacity="0.16"
              strokeWidth="1.5"
              strokeDasharray="3 4"
            />
            <path
              d="M32.5 13.5C25.6 14.3 20.5 20.2 20.5 27.2C20.5 34.8 26.7 41 34.3 41C36.4 41 38.4 40.5 40.1 39.6C37.4 42.3 33.6 44 29.5 44C21.2 44 14.5 37.3 14.5 29C14.5 20.7 21.2 14 29.5 14C30.5 14 31.5 14.1 32.5 13.5Z"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="rgba(153, 246, 228, 0.14)"
              className="animate-moon-arc"
            />
          </svg>
        </div>
      </div>

      {/* Active sleep window readout */}
      <div className="relative z-10 flex items-baseline justify-between gap-2 border-y border-teal-200/14 py-3">
        <div>
          <div className="font-mono text-2xl font-semibold tabular-nums text-white">
            {sleep.sleepStart}–{sleep.sleepEnd}
          </div>
          <div className="mt-0.5 text-xs text-teal-100/80">{copy.neverCutNote}</div>
        </div>
        <div
          className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
            sleepCompression.compressedPerNightHours > 0 ? 'text-amber-300' : 'text-teal-200'
          }`}
        >
          {fmtNum(sleep.sleepHours, lang, 1)}h {copy.hoursPerNightUnit}
        </div>
      </div>

      {/* Compressed Sleep Live Disclosure inside Sleep Shield */}
      {sleepCompression.isCompressed && (
        <div
          role="alert"
          className="relative z-10 rounded-xl border border-amber-300/45 bg-amber-950/60 px-3 py-2.5 text-xs text-amber-100 space-y-1.5"
        >
          {sleepCompression.compressedPerNightHours > 0 && (
            <div>
              {copy.compressionWarningPrefix}{' '}
              <strong className="font-mono tabular-nums">
                {sleepCompression.compressedPerNightHours.toFixed(1)}h/night
              </strong>{' '}
              ({sleepCompression.compressedPerWeekHours.toFixed(1)}h/week).
            </div>
          )}
          {sleepCompression.fixedOverlapHours > 0 && (
            <div>
              {copy.overlapWarningPrefix}{' '}
              <strong className="font-mono tabular-nums">
                {sleepCompression.fixedOverlapHours.toFixed(1)}h
              </strong>{' '}
              ({sleepCompression.overlappingBlockTitles.join(', ')}).
            </div>
          )}
          {sleepCompression.compressedPerNightHours > 0 && (
            <button
              type="button"
              onClick={onRestoreSleepBaseline}
              className="no-print min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-300 text-amber-950 hover:bg-amber-200 transition-colors cursor-pointer"
            >
              {copy.restoreBaselineBtn}
            </button>
          )}
        </div>
      )}

      {/* Sleep Duration Stepper (6.0h hard floor) */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-teal-100/90">{copy.durationLabel}</div>
          <div className="text-[11px] text-teal-100/75">{copy.hardFloorNote}</div>
        </div>
        <div className="no-print flex items-center gap-1.5">
          <button
            type="button"
            disabled={sleep.sleepHours <= HARD_MIN_SLEEP_HOURS}
            onClick={() =>
              onChangeSleepDuration(
                Math.max(HARD_MIN_SLEEP_HOURS, Math.round((sleep.sleepHours - 0.5) * 2) / 2)
              )
            }
            aria-label="Decrease sleep hours by 0.5 hours"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-teal-200/22 bg-white/6 text-white hover:bg-white/14 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={sleep.sleepHours >= 9.0}
            onClick={() =>
              onChangeSleepDuration(Math.min(9.0, Math.round((sleep.sleepHours + 0.5) * 2) / 2))
            }
            aria-label="Increase sleep hours by 0.5 hours"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-teal-200/22 bg-white/6 text-white hover:bg-white/14 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Sleep Presets */}
      <div className="relative z-10 space-y-2">
        <div className="text-xs font-medium text-teal-100/85">{copy.presetsLabel}</div>
        <div className="grid grid-cols-2 gap-2">
          {SLEEP_PRESETS.map((preset) => {
            const active = preset.id === sleep.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectSleep(preset)}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-left text-xs font-medium transition-colors border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200 ${
                  active
                    ? 'bg-teal-300 text-[#041718] border-teal-200 font-semibold shadow-sm'
                    : 'bg-white/6 text-teal-50 border-teal-200/18 hover:bg-white/12'
                }`}
              >
                <div className="tabular-nums font-mono text-[11px] opacity-85">
                  {preset.sleepStart}–{preset.sleepEnd}
                </div>
                <div className="truncate">
                  {lang === 'bn' ? preset.labelBn.split(' (')[0] : preset.label.split(' (')[0]}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Daily Study Cap Stepper */}
      <div className="relative z-10 flex items-center justify-between gap-3 pt-1">
        <div>
          <div className="text-xs font-medium text-teal-100/85">{copy.dailyCapLabel}</div>
          <div className="font-mono text-sm font-semibold text-white tabular-nums">
            {dailyCapHours.toFixed(1)} {copy.dailyCapUnit}
          </div>
        </div>
        <div className="no-print flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeDailyCap(Math.max(3.5, Math.round((dailyCapHours - 0.5) * 2) / 2))}
            aria-label="Decrease daily study cap by 0.5 hours"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-teal-200/22 bg-white/6 text-white hover:bg-white/14 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onChangeDailyCap(Math.min(9.5, Math.round((dailyCapHours + 0.5) * 2) / 2))}
            aria-label="Increase daily study cap by 0.5 hours"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-teal-200/22 bg-white/6 text-white hover:bg-white/14 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-200"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </motion.aside>
  );
}
