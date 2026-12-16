import { WEEK_DAYS, WeekDayMeta } from '../data/demoWeek';
import { DEMO_WEEK_START_ISO, parseIsoDate, weekRangeLabel } from './week';
import { ceilHalfHour } from '../solver/fallbackEstimator';
import {
  CitedField,
  DayIndex,
  FixedBlock,
  Language,
  NoticeParseOutput,
  ParsedNoticeTask,
  SolverResult,
  TaskItem,
} from '../types/planner';

const BANGLA_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

function normDigits(text: string): string {
  return text.replace(/[০-৯]/g, (ch) => BANGLA_DIGITS[ch] ?? ch);
}

function emptyCited<T>(): CitedField<T> {
  return { value: null, sourceLineIndex: null, sourceLineText: null };
}

const WEEKDAY_MAP: { day: DayIndex; pattern: RegExp }[] = [
  { day: 0, pattern: /\b(monday|mon|shombar|sombar)\b|সোমবার|সোম/i },
  { day: 1, pattern: /\b(tuesday|tue|mongolbar)\b|মঙ্গলবার|মঙ্গল/i },
  { day: 2, pattern: /\b(wednesday|wed|budhbar)\b|বুধবার|বুধ/i },
  { day: 3, pattern: /\b(thursday|thu|thurs|brihospotibar)\b|বৃহস্পতিবার|বৃহঃ/i },
  { day: 4, pattern: /\b(friday|fri|shukrobar)\b|শুক্রবার|শুক্র/i },
  { day: 5, pattern: /\b(saturday|sat|shonibar)\b|শনিবার|শনি/i },
  { day: 6, pattern: /\b(sunday|sun|robibar)\b|রবিবার|রবি/i },
];

function extractTimeRaw(normLine: string): string | null {
  const lower = normLine.toLowerCase();

  // 12h with am/pm
  const mAmPm = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (mAmPm) {
    let hr = Number(mAmPm[1]);
    const mn = Number(mAmPm[2] ?? 0);
    const ap = mAmPm[3];
    if (hr >= 1 && hr <= 12 && mn >= 0 && mn <= 59) {
      if (ap === 'pm' && hr !== 12) hr += 12;
      if (ap === 'am' && hr === 12) hr = 0;
      const snappedMin = mn >= 45 ? 59 : mn >= 30 ? 30 : 0;
      return `${String(hr).padStart(2, '0')}:${String(snappedMin === 59 ? 30 : snappedMin).padStart(2, '0')}`;
    }
  }

  // Bangla / Banglish time-of-day hints + hour(:min)
  const mBn = lower.match(
    /(?:rat|raat|bikal|bikel|shondha|sondha|sokal|dupur|রাত|বিকাল|সন্ধ্যা|সকাল|দুপুর)\s*(\d{1,2})(?:[:.](\d{2}))?/
  );
  if (mBn) {
    let hr = Number(mBn[1]);
    const mn = Number(mBn[2] ?? 0);
    const phrase = mBn[0];
    const isPm = /(rat|raat|bikal|bikel|shondha|sondha|রাত|বিকাল|সন্ধ্যা)/.test(phrase);
    if ((phrase.includes('rat') || phrase.includes('raat') || phrase.includes('রাত')) && hr === 12) {
      hr = 0;
    } else if (isPm && hr >= 1 && hr <= 11) {
      hr += 12;
    } else if ((phrase.includes('dupur') || phrase.includes('দুপুর')) && hr >= 1 && hr <= 5) {
      hr += 12;
    }
    if (hr === 23 && mn >= 30) return '23:30';
    return `${String(hr).padStart(2, '0')}:${mn >= 30 ? '30' : '00'}`;
  }

  // 24h HH:MM
  const m24 = lower.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m24) {
    const hr = Number(m24[1]);
    const mn = Number(m24[2]);
    return `${String(hr).padStart(2, '0')}:${mn >= 30 ? '30' : '00'}`;
  }

  return null;
}

function extractTimeResult(normLine: string): { time: string | null; flooredFrom: string | null } {
  const time = extractTimeRaw(normLine);
  if (!time) return { time, flooredFrom: null };
  const m = normLine.toLowerCase().match(/\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b/);
  if (m && Number(m[2]) % 30 !== 0) {
    let hr = Number(m[1]);
    if (m[3] === 'pm' && hr < 12) hr += 12;
    if (m[3] === 'am' && hr === 12) hr = 0;
    return { time, flooredFrom: `${String(hr).padStart(2, '0')}:${m[2]}` };
  }
  return { time, flooredFrom: null };
}
function extractTimeFromLine(normLine: string): string | null { return extractTimeResult(normLine).time; }

const MONTHS: Record<string, number> = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,sept:8,oct:9,nov:10,dec:11,january:0,february:1,march:2,april:3,june:5,july:6,august:7,september:8,october:9,november:10,december:11 };
function explicitDateIso(normLine: string, weekStartIso: string): string | null {
  const lower = normLine.toLowerCase();
  const iso = lower.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2,'0')}-${iso[3].padStart(2,'0')}`;
  const dmy = lower.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\b(?:\s*,?\s*(\d{4}))?/);
  const mdy = lower.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:\s*,?\s*(\d{4}))?/);
  const day = dmy ? Number(dmy[1]) : mdy ? Number(mdy[2]) : null;
  const mon = dmy ? MONTHS[dmy[2]] : mdy ? MONTHS[mdy[1]] : null;
  const year = Number((dmy?.[3] ?? mdy?.[3]) ?? weekStartIso.slice(0, 4));
  if (day === null || mon === null || mon === undefined) return null;
  return `${year}-${String(mon + 1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
function extractDayResult(normLine: string, weekStartIso = DEMO_WEEK_START_ISO): { day: DayIndex | null; outsideIso: string | null } {
  const explicit = explicitDateIso(normLine, weekStartIso);
  if (explicit) {
    const diff = ((parseIsoDate(explicit) ?? 0) - (parseIsoDate(weekStartIso) ?? 0)) / 86400000;
    return diff >= 0 && diff <= 6 ? { day: diff as DayIndex, outsideIso: null } : { day: null, outsideIso: explicit };
  }
  return { day: extractDayFromLine(normLine, weekStartIso), outsideIso: null };
}
function extractDayFromLine(normLine: string, weekStartIso = DEMO_WEEK_START_ISO): DayIndex | null {
  const lower = normLine.toLowerCase();

  // Explicit dates are never weekday-mapped/clamped into the selected week.
  const explicit = explicitDateIso(normLine, weekStartIso);
  if (explicit) {
    const diff = ((parseIsoDate(explicit) ?? 0) - (parseIsoDate(weekStartIso) ?? 0)) / 86400000;
    return diff >= 0 && diff <= 6 ? (diff as DayIndex) : null;
  }

  // Relative days relative to scenario Monday (day 0):
  // Word boundaries prevent "সকাল"/"বিকাল"/"sakal"/"bikal" from matching "কাল"/"kal"
  if (/(?<![a-z])(?:day after tomorrow|porshu)(?![a-z])/i.test(lower) || /(?<![\u0980-\u09FF])পরশু(?![\u0980-\u09FF])/.test(lower)) {
    return 2; // Wed (Mon + 2 days)
  }
  if (/(?<![a-z])(?:tomorrow|agomikal|agamikal|kal)(?![a-z])/i.test(lower) || /(?<![\u0980-\u09FF])(?:আগামীকাল|কাল)(?![\u0980-\u09FF])/.test(lower)) {
    return 1; // Tue (Mon + 1 day)
  }
  if (/(?<![a-z])(?:today|ajke|aaj)(?![a-z])/i.test(lower) || /(?<![\u0980-\u09FF])(?:আজকে|আজ)(?![\u0980-\u09FF])/.test(lower)) {
    return 0; // Mon
  }

  for (const w of WEEKDAY_MAP) {
    if (w.pattern.test(lower)) return w.day;
  }
  return null;
}

function extractEffortFromClause(clause: string): number | null {
  const lower = clause.toLowerCase();

  // Reject negative effort
  if (/(?<![\w.])-\s*\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|ghonta|ঘণ্টা|মিনিট)/.test(lower)) {
    return null;
  }
  // Trap guard: extension window / due in 24h
  if (
    /(extension|extend|window)/.test(lower) &&
    !/(effort|lagbe|লাগবে|সময় লাগবে|estimated|takes)/.test(lower)
  ) {
    return null;
  }
  if (
    /(deadline|due |submit|joma|জমা)/.test(lower) &&
    !/(effort|lagbe|লাগবে|সময় লাগবে|estimated|takes|of work|work)/.test(lower)
  ) {
    if (
      /\b(?:in|within|left|remaining)\b[^,;]*\d+\s*(?:hours?|hrs?|h)\b/.test(lower) ||
      /\d+\s*(?:hours?|hrs?|h)\s+(?:left|remaining|before)\b/.test(lower) ||
      !/(?:effort|estimated|takes|lagbe|লাগবে)/.test(lower)
    ) {
      return null;
    }
  }

  // Range takes high end (conservative)
  const mRange = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h\b|ghonta|ghanta|ঘণ্টা|ঘন্টা)/
  );
  if (mRange) {
    const hi = Math.max(Number(mRange[1]), Number(mRange[2]));
    return ceilHalfHour(hi);
  }

  // Word effort
  if (/\bhalf\s+(?:an\s+)?hour\b|আধা\s*ঘণ্টা/.test(lower)) return 0.5;
  if (/\b(?:an|one)\s+hour\b|এক\s*ঘণ্টা/.test(lower)) return 1.0;

  // "1 hour 30"
  const mHrMin = lower.match(
    /(\d+(?:\.\d+)?)\s*(?:h|hours?|ghonta|ghanta|ঘণ্টা|ঘন্টা)\s*(\d{1,2})\s*(?:m|min|minutes?|minit|মিনিট)?/
  );
  if (mHrMin && Number(mHrMin[2]) < 60) {
    return ceilHalfHour(Number(mHrMin[1]) + Number(mHrMin[2]) / 60);
  }

  // Minutes only
  const mMin = lower.match(/(\d{1,3})\s*(?:minutes?|mins?|minit|মিনিট)/);
  if (mMin && !/(ঘণ্টা|ঘন্টা|hours?|ghonta)/.test(lower)) {
    return ceilHalfHour(Number(mMin[1]) / 60);
  }

  // Standard effort (no \b after Bangla Unicode)
  const mStd = lower.match(/(?<!:)(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h\b|ghonta|ghanta|ঘণ্টা|ঘন্টা|ঘঃ)/);
  if (mStd) {
    const val = Number(mStd[1]);
    if (val > 0 && val <= 168) return ceilHalfHour(val);
  }

  return null;
}

function extractEffortFromLine(normLine: string): number | null {
  const clauses = normLine.split(/[,;]|(?<!\d)\.(?!\d)/).filter((c) => c.trim().length > 0);
  for (const clause of clauses) {
    const val = extractEffortFromClause(clause);
    if (val !== null) return val;
  }
  return null;
}

function extractOptionality(lower: string): boolean | null {
  if (
    /(not optional|non-optional|non optional|not a bonus|not bonus|no bonus|not extra credit|no extra credit|ঐচ্ছিক নয়|ঐচ্ছিক না)/.test(
      lower
    )
  ) {
    return false;
  }
  if (
    /(mandatory|required|compulsory|বাধ্যতামূলক)/.test(lower) &&
    !/(not mandatory|not required|not compulsory|বাধ্যতামূলক নয়)/.test(lower)
  ) {
    return false;
  }
  if (/(not mandatory|not required|not compulsory|বাধ্যতামূলক নয়|optional|bonus|extra credit|অপশনাল|ঐচ্ছিক)/.test(lower)) {
    return true;
  }
  return null;
}

function splitNoticeBlocks(lines: string[]): { idx: number; raw: string }[][] {
  const headerRe = /^\s*(?:\d+[.)]\s+|(?:task|title|assignment|project|lab|quiz|কাজ|অ্যাসাইনমেন্ট|ল্যাব|প্রজেক্ট)\s*[:-])/i;
  const paragraphs: { idx: number; raw: string }[][] = [];
  let cur: { idx: number; raw: string }[] = [];

  lines.forEach((raw, idx) => {
    if (raw.trim()) {
      cur.push({ idx, raw });
    } else if (cur.length > 0) {
      paragraphs.push(cur);
      cur = [];
    }
  });
  if (cur.length > 0) paragraphs.push(cur);

  const finalBlocks: { idx: number; raw: string }[][] = [];
  for (const para of paragraphs) {
    const hits = para.filter((p) => headerRe.test(p.raw)).length;
    if (hits > 1) {
      let sub: { idx: number; raw: string }[] = [];
      for (const line of para) {
        if (headerRe.test(line.raw) && sub.length > 0) {
          finalBlocks.push(sub);
          sub = [line];
        } else {
          sub.push(line);
        }
      }
      if (sub.length > 0) finalBlocks.push(sub);
    } else {
      finalBlocks.push(para);
    }
  }
  return finalBlocks;
}

export function parseClassNotice(rawText: string, weekStartIso = DEMO_WEEK_START_ISO): NoticeParseOutput {
  const text = rawText.normalize('NFC');
  const sourceLines = text.split(/\r?\n/);

  if (!sourceLines.some((l) => l.trim())) {
    return { parserSource: 'client-fallback', sourceLines, items: [], errors: [], warnings: [] };
  }

  const blocks = splitNoticeBlocks(sourceLines);
  const items: ParsedNoticeTask[] = [];
  const warnings: string[] = [];
  const metaLineRe = /^\s*(?:deadline|due|submit|submission|effort|estimated|mandatory|optional|required|earliest|starts?|release|শেষ|জমা|সময় লাগবে|কমপক্ষে|বাধ্যতামূলক|ঐচ্ছিক)\b/i;

  blocks.forEach((blk, blkIdx) => {
    // First check if a line contains an explicit class time range (e.g., "Thu 15:00-17:00 CSE 331 lecture")
    const rangeLine = blk.find((l) => /(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/.test(normDigits(l.raw)));
    if (rangeLine && blk.length === 1) {
      const norm = normDigits(rangeLine.raw);
      const rm = norm.match(/(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/)!;
      const dayResult = extractDayResult(norm, weekStartIso);
      if (dayResult.outsideIso) warnings.push(`Date ${dayResult.outsideIso} is outside the selected week (${weekRangeLabel(weekStartIso, 'en')}); it was not moved into this week.`);
      const day = dayResult.day ?? 3;
      const st = `${String(Number(rm[1])).padStart(2, '0')}:${Number(rm[2]) >= 30 ? '30' : '00'}`;
      const en = `${String(Number(rm[3])).padStart(2, '0')}:${Number(rm[4]) >= 30 ? '30' : '00'}`;
      const cleanTitle = rangeLine.raw
        .replace(rm[0], '')
        .replace(/^(notice|also|kal|ar)\s*[:-]?\s*/i, '')
        .trim()
        .slice(0, 160);
      items.push({
        id: `parsed-fixed-${blkIdx}-${Date.now()}`,
        kind: 'fixed',
        title: { value: cleanTitle || 'Class session', sourceLineIndex: rangeLine.idx, sourceLineText: rangeLine.raw },
        deadlineDay: { value: day, sourceLineIndex: rangeLine.idx, sourceLineText: rangeLine.raw },
        deadlineTime: { value: en, sourceLineIndex: rangeLine.idx, sourceLineText: rangeLine.raw },
        effortHours: emptyCited<number>(),
        earliestDay: emptyCited<DayIndex>(),
        earliestTime: emptyCited<string>(),
        optional: emptyCited<boolean>(),
        startTime: { value: st, sourceLineIndex: rangeLine.idx, sourceLineText: rangeLine.raw },
        endTime: { value: en, sourceLineIndex: rangeLine.idx, sourceLineText: rangeLine.raw },
        missingFields: dayResult.outsideIso ? ['deadline'] : [],
        selected: !dayResult.outsideIso,
      });
      return;
    }

    let title = emptyCited<string>();
    let deadlineDay = emptyCited<DayIndex>();
    let deadlineTime = emptyCited<string>();
    let effortHours = emptyCited<number>();
    let earliestDay = emptyCited<DayIndex>();
    let earliestTime = emptyCited<string>();
    let optional = emptyCited<boolean>();

    for (const { idx, raw } of blk) {
      const norm = normDigits(raw);
      const lower = norm.toLowerCase();

      // Explicit labeled title
      const mTitle = raw.trim().match(
        /^(?:\d+[.)]\s+|[-*]\s+)?(?:title|task|assignment|project|lab|quiz|subject|কাজ|বিষয়|অ্যাসাইনমেন্ট)\s*[:-]\s*(.+)$/i
      );
      if (title.value === null && mTitle) {
        const cleaned = mTitle[1].trim().slice(0, 160);
        if (cleaned) {
          title = { value: cleaned, sourceLineIndex: idx, sourceLineText: raw };
        }
      }

      // Event date trap: "class on", "lecture on", "অনুষ্ঠান" is NOT a deadline
      const isEventLine = /\b(event date|event time|event on|class on|lecture on|lab on|held on)\b|অনুষ্ঠান|ক্লাস হবে/.test(lower) &&
        !/\b(deadline|due|submit|joma)\b|জমা|শেষ/.test(lower);

      if (!isEventLine && deadlineDay.value === null) {
        const dayResult = extractDayResult(norm, weekStartIso);
        if (dayResult.outsideIso) {
          warnings.push(`Deadline ${dayResult.outsideIso} is outside the selected week (${weekRangeLabel(weekStartIso, 'en')}); it was left blank, not clamped. Move the week or edit the date.`);
        }
        const d = dayResult.day;
        if (d !== null) {
          const timeResult = extractTimeResult(norm);
          const t = timeResult.time ?? '23:30';
          if (timeResult.flooredFrom) warnings.push(`Deadline ${timeResult.flooredFrom} was floored to ${t} for the 30-minute model.`);
          if (/\b(start|starts|earliest|release|shuru)\b|শুরু/.test(lower) && !/\b(deadline|due|submit|joma)\b|জমা|শেষ/.test(lower)) {
            earliestDay = { value: d, sourceLineIndex: idx, sourceLineText: raw };
            earliestTime = { value: t, sourceLineIndex: idx, sourceLineText: raw };
          } else {
            deadlineDay = { value: d, sourceLineIndex: idx, sourceLineText: raw };
            deadlineTime = { value: t, sourceLineIndex: idx, sourceLineText: raw };
          }
        }
      }

      if (effortHours.value === null) {
        const eff = extractEffortFromLine(norm);
        if (eff !== null) {
          effortHours = { value: eff, sourceLineIndex: idx, sourceLineText: raw };
        }
      }

      if (optional.value === null) {
        const opt = extractOptionality(lower);
        if (opt !== null) {
          optional = { value: opt, sourceLineIndex: idx, sourceLineText: raw };
        }
      }
    }

    // Fallback title: first non-metadata line (never title after deadline line)
    if (title.value === null) {
      for (const { idx, raw } of blk) {
        if (metaLineRe.test(raw.trim())) continue;
        const cleaned = raw.replace(/^\s*(?:\d+[.)]\s+|[-*]\s+)/, '').trim().slice(0, 160);
        if (cleaned) {
          title = { value: cleaned, sourceLineIndex: idx, sourceLineText: raw };
          break;
        }
      }
    }

    const missingFields: string[] = [];
    if (title.value === null) missingFields.push('title');
    if (deadlineDay.value === null) missingFields.push('deadline');
    if (effortHours.value === null) missingFields.push('effort_hours');
    if (earliestDay.value === null) missingFields.push('earliest_start');
    if (optional.value === null) missingFields.push('optional');

    items.push({
      id: `parsed-task-${blkIdx}-${Date.now()}`,
      kind: 'task',
      title,
      deadlineDay,
      deadlineTime,
      effortHours,
      earliestDay,
      earliestTime,
      optional,
      missingFields,
      selected: true,
    });
  });

  return { parserSource: 'client-fallback', sourceLines, items, errors: [], warnings: Array.from(new Set(warnings)) };
}

export function buildExtensionMessage(task: TaskItem, result: SolverResult, lang: Language, weekDays: WeekDayMeta[] = WEEK_DAYS): string {
  const currDay = weekDays[task.deadlineDay];
  const nextDay = weekDays[Math.min(6, task.deadlineDay + 1)];
  const clashList =
    result.minimalConflictTitles.length > 0
      ? result.minimalConflictTitles.join(', ')
      : task.title;

  if (lang === 'bn') {
    return `বিষয়: ${task.titleBn ?? task.title}-এর জমার সময় ২৪ ঘণ্টা বাড়ানোর অনুরোধ

আসসালামু আলাইকুম / শুভেচ্ছা,

${result.busyWindowLabelBn} সময়সীমার মধ্যে আমার নির্ধারিত ক্লাস ও কাজগুলোর (${clashList}) জন্য মোট ${result.requiredHours.toFixed(1)} ঘণ্টা মনোযোগের কাজ প্রয়োজন, কিন্তু ঘুম ও ক্লাস বাদে হাতে আছে ${result.availableHours.toFixed(1)} ঘণ্টা (${result.shortfallHours.toFixed(1)} ঘণ্টা ঘাটতি)।

যদি সম্ভব হয়, ${task.titleBn ?? task.title} (বর্তমান জমা: ${currDay.shortBn} ${currDay.dateBn} ${task.deadlineTime}) ২৪ ঘণ্টা বাড়িয়ে ${nextDay.shortBn} ${nextDay.dateBn} ${task.deadlineTime} পর্যন্ত করলে আমি সম্পূর্ণ কাজটি ঠিকভাবে জমা দিতে পারব।

ধন্যবাদ।`;
  }

  return `Subject: Request for 24-hour deadline flexibility on ${task.title}

Hi,

Looking at my fixed class/commitment schedule between ${result.busyWindowLabel}, my active deadlines (${clashList}) require ${result.requiredHours.toFixed(1)}h of focus work, while only ${result.availableHours.toFixed(1)}h are available (a ${result.shortfallHours.toFixed(1)}h shortfall) without cutting protected sleep.

Would a 24-hour extension on ${task.title} (from ${currDay.shortEn} ${currDay.dateEn} ${task.deadlineTime} to ${nextDay.shortEn} ${nextDay.dateEn} ${task.deadlineTime}) be possible so I can submit complete work without colliding with existing fixed commitments?

Thank you.`;
}

export function exportWeekAsIcs(fixedBlocks: FixedBlock[], result: SolverResult, weekDays: WeekDayMeta[] = WEEK_DAYS): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FeasibleWeek//Student Planner//EN',
    'CALSCALE:GREGORIAN',
  ];

  const formatDt = (isoDate: string, hhmm: string) => {
    const compactDate = isoDate.replace(/-/g, '');
    const [h, m] = hhmm.split(':');
    return `${compactDate}T${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  };

  for (const fb of fixedBlocks.filter((f) => f.enabled)) {
    const date = weekDays[fb.day].isoDate;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${fb.id}@feasibleweek.local`,
      `DTSTART:${formatDt(date, fb.startTime)}`,
      `DTEND:${formatDt(date, fb.endTime)}`,
      `SUMMARY:[FIXED] ${fb.title}`,
      'END:VEVENT'
    );
  }

  for (const sl of result.slices) {
    const date = weekDays[sl.day].isoDate;
    const startH = Math.floor((sl.startSlot * 30) / 60);
    const startM = (sl.startSlot * 30) % 60;
    const endH = Math.floor((sl.endSlot * 30) / 60);
    const endM = (sl.endSlot * 30) % 60;
    const st = `${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}`;
    const en = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${sl.id}@feasibleweek.local`,
      `DTSTART:${formatDt(date, st)}`,
      `DTEND:${formatDt(date, en)}`,
      `SUMMARY:[${sl.isPartial ? 'PARTIAL' : 'FOCUS'}] ${sl.title}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function exportWeekAsMarkdown(tasks: TaskItem[], fixedBlocks: FixedBlock[], result: SolverResult, weekDays: WeekDayMeta[] = WEEK_DAYS): string {
  const verdict = result.feasible
    ? `Week fits — ${result.headroomHours.toFixed(1)}h headroom`
    : `This week doesn't fit — short by ${result.shortfallHours.toFixed(1)} hours`;

  const taskRows = tasks
    .map((t) => {
      const day = weekDays[t.deadlineDay];
      const status = t.dropped ? 'Dropped' : result.taskSummaries[t.id]?.fits ? 'Fits' : 'Short';
      return `- [${status}] **${t.title}** — ${t.effortHours.toFixed(1)}h (Due ${day.shortEn} ${day.dateEn} ${t.deadlineTime})${t.optional ? ' [Optional]' : ''}`;
    })
    .join('\n');

  const fixedRows = fixedBlocks
    .filter((f) => f.enabled)
    .map((f) => {
      const day = weekDays[f.day];
      return `- **${f.title}**: ${day.shortEn} ${day.dateEn} ${f.startTime}–${f.endTime}`;
    })
    .join('\n');

  const assumptions = result.modelAssumptions.map((a) => `- ${a}`).join('\n');

  return `# FeasibleWeek Report (${weekRangeLabel(weekDays[0].isoDate, 'en')})\n\n## Verdict\n**${verdict}**\n- Tightest window: ${result.busyWindowLabel}\n- Required vs Available: ${result.requiredHours.toFixed(1)}h vs ${result.availableHours.toFixed(1)}h\n- Capacity basis: ${result.capacityBasis}\n\n## Model Assumptions\n${assumptions}\n\n## Tasks\n${taskRows}\n\n## Fixed Classes & Breaks\n${fixedRows}\n`;
}

export function importFromIcsOrMd(content: string, weekStartIso = DEMO_WEEK_START_ISO): { tasks: TaskItem[]; fixed: FixedBlock[]; skippedOutside: number } {
  // Unfold RFC 5545 folded lines
  const unfolded = content.replace(/\r?\n[ \t]/g, '');
  const importedTasks: TaskItem[] = [];
  const importedFixed: FixedBlock[] = [];
  let skippedOutside = 0;

  if (unfolded.includes('BEGIN:VEVENT')) {
    const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
    blocks.forEach((b, idx) => {
      const summaryRaw = b.match(/SUMMARY:(.+)/)?.[1]?.trim() ?? `Imported Event ${idx + 1}`;
      const summary = summaryRaw.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/g, ' ');
      const dtStart = b.match(/DTSTART[^:]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
      const dtEnd = b.match(/DTEND[^:]*:(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
      if (dtStart) {
        const iso = `${dtStart[1]}-${dtStart[2]}-${dtStart[3]}`;
        const diff = ((parseIsoDate(iso) ?? 0) - (parseIsoDate(weekStartIso) ?? 0)) / 86400000;
        if (diff < 0 || diff > 6) { skippedOutside += 1; return; }
        const mappedDay = diff as DayIndex;
        const st = dtStart[4] ? `${dtStart[4]}:${dtStart[5]}` : '09:00';
        const en = dtEnd?.[4] ? `${dtEnd[4]}:${dtEnd[5]}` : '11:00';
        importedFixed.push({
          id: `imp-ics-${Date.now()}-${idx}`,
          title: summary.replace(/^\[(Class|Study|FIXED|FOCUS|PARTIAL)\]\s*/i, ''),
          day: mappedDay,
          startTime: st,
          endTime: en,
          kind: 'other',
          enabled: true,
        });
      }
    });
    return { tasks: importedTasks, fixed: importedFixed, skippedOutside };
  }

  // Markdown task line parser
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    const m = line.match(/[-*]\s+(?:\[[^\]]+\]\s*)?\*\*([^*]+)\*\*\s*[—-]\s*(\d+(?:\.\d+)?)h(?:\s*\(Due\s+([A-Za-z]+)\s+\d+\s+[A-Za-z]+\s+(\d{2}:\d{2})\))?/i);
    if (m) {
      const day = extractDayFromLine(m[3] ?? 'Thu') ?? 3;
      importedTasks.push({
        id: `imp-md-${Date.now()}-${idx}`,
        code: m[1].split(' ').slice(0, 2).join(' ').toUpperCase(),
        title: m[1].trim(),
        effortHours: ceilHalfHour(Number(m[2])),
        earliestDay: 0,
        earliestTime: '08:00',
        deadlineDay: day,
        deadlineTime: m[4] ?? '18:00',
        optional: /optional/i.test(line),
        splittable: true,
        minBlockSlots: 1,
        dropped: false,
      });
    }
  });

  return { tasks: importedTasks, fixed: importedFixed, skippedOutside };
}
