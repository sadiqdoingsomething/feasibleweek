import type { WeekDayMeta } from '../data/demoWeek';
import type { DayIndex } from '../types/planner';

export const DEMO_WEEK_START_ISO = '2026-12-21';
const DAY_MS = 86400000;
const SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHORT_BN = ['সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি', 'রবি'];
const MONTH_EN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTH_BN = ['জানু','ফেব্রু','মার্চ','এপ্রি','মে','জুন','জুলা','আগ','সেপ্টে','অক্টো','নভে','ডিসে'];
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const toBnDigits = (v: string | number) => String(v).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

export function parseIsoDate(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isoFromMs(ms) === iso ? ms : null;
}
export function isoFromMs(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
export function addDaysIso(iso: string, days: number): string {
  const ms = parseIsoDate(iso) ?? parseIsoDate(DEMO_WEEK_START_ISO)!;
  return isoFromMs(ms + days * DAY_MS);
}
/** Monday (local calendar date) of the week containing `date`. */
export function mondayIsoForDate(date = new Date()): string {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const dow = new Date(local).getUTCDay(); // 0 Sun
  return isoFromMs(local - ((dow + 6) % 7) * DAY_MS);
}
export function buildWeekDays(startIso: string): WeekDayMeta[] {
  const start = parseIsoDate(startIso) ?? parseIsoDate(DEMO_WEEK_START_ISO)!;
  return Array.from({ length: 7 }, (_, i) => {
    const ms = start + i * DAY_MS;
    const d = new Date(ms);
    return {
      index: i as DayIndex,
      shortEn: SHORT_EN[i], shortBn: SHORT_BN[i],
      dateEn: `${d.getUTCDate()} ${MONTH_EN[d.getUTCMonth()]}`,
      dateBn: `${toBnDigits(d.getUTCDate())} ${MONTH_BN[d.getUTCMonth()]}`,
      isoDate: isoFromMs(ms),
    };
  });
}
export function weekRangeLabel(startIso: string, lang: 'en' | 'bn'): string {
  const days = buildWeekDays(startIso);
  const year = days[0].isoDate.slice(0, 4);
  const endYear = days[6].isoDate.slice(0, 4);
  if (lang === 'bn') return `${days[0].shortBn} ${days[0].dateBn} – ${days[6].shortBn} ${days[6].dateBn} ${toBnDigits(endYear)}`;
  return `${days[0].shortEn} ${days[0].dateEn}${year !== endYear ? ` ${year}` : ''} – ${days[6].shortEn} ${days[6].dateEn} ${endYear}`;
}
export function timezoneLabel(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time'; }
  catch { return 'local time'; }
}
/** Minutes from selected-week Monday 00:00, or null if unparseable. No clamping. */
export function minutesFromWeekStart(isoDateTime: string, weekStartIso: string): number | null {
  const startMs = parseIsoDate(weekStartIso);
  if (startMs === null) return null;
  // Treat naive ISO as wall-clock in the selected week (solver contract).
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(isoDateTime);
  if (m) {
    const dateMs = parseIsoDate(m[1]);
    if (dateMs === null) return null;
    return (dateMs - startMs) / 60000 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4] ?? 0) / 60;
  }
  const t = new Date(isoDateTime).getTime();
  return Number.isFinite(t) ? (t - startMs) / 60000 : null;
}
export const WEEK_MINUTES = 7 * 24 * 60;
