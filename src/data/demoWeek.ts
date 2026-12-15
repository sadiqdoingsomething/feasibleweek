import { DayIndex, FixedBlock, SleepSchedule, TaskItem } from '../types/planner';

export interface WeekDayMeta {
  index: DayIndex;
  shortEn: string;
  shortBn: string;
  dateEn: string;
  dateBn: string;
  isoDate: string;
}

export const WEEK_DAYS: WeekDayMeta[] = [
  { index: 0, shortEn: 'Mon', shortBn: 'সোম', dateEn: '21 Dec', dateBn: '২১ ডিসে', isoDate: '2026-12-21' },
  { index: 1, shortEn: 'Tue', shortBn: 'মঙ্গল', dateEn: '22 Dec', dateBn: '২২ ডিসে', isoDate: '2026-12-22' },
  { index: 2, shortEn: 'Wed', shortBn: 'বুধ', dateEn: '23 Dec', dateBn: '২৩ ডিসে', isoDate: '2026-12-23' },
  { index: 3, shortEn: 'Thu', shortBn: 'বৃহঃ', dateEn: '24 Dec', dateBn: '২৪ ডিসে', isoDate: '2026-12-24' },
  { index: 4, shortEn: 'Fri', shortBn: 'শুক্র', dateEn: '25 Dec', dateBn: '২৫ ডিসে', isoDate: '2026-12-25' },
  { index: 5, shortEn: 'Sat', shortBn: 'শনি', dateEn: '26 Dec', dateBn: '২৬ ডিসে', isoDate: '2026-12-26' },
  { index: 6, shortEn: 'Sun', shortBn: 'রবি', dateEn: '27 Dec', dateBn: '২৭ ডিসে', isoDate: '2026-12-27' },
];

export const SLEEP_PRESETS: SleepSchedule[] = [
  {
    id: 'standard',
    label: 'Balanced (23:00–07:00)',
    labelBn: 'সুষম (২৩:০০–০৭:০০)',
    sleepStart: '23:00',
    sleepEnd: '07:00',
    sleepHours: 8.0,
  },
  {
    id: 'early',
    label: 'Early Bird (22:30–06:30)',
    labelBn: 'ভোরের রুটিন (২২:৩০–০৬:৩০)',
    sleepStart: '22:30',
    sleepEnd: '06:30',
    sleepHours: 8.0,
  },
  {
    id: 'late-owl',
    label: 'Late Owl (23:30–07:30)',
    labelBn: 'রাতজাগা (২৩:৩০–০৭:৩০)',
    sleepStart: '23:30',
    sleepEnd: '07:30',
    sleepHours: 8.0,
  },
  {
    id: 'midnight',
    label: 'Midnight Shift (00:00–08:00)',
    labelBn: 'মধ্যরাত (০০:০০–০৮:০০)',
    sleepStart: '00:00',
    sleepEnd: '08:00',
    sleepHours: 8.0,
  },
];

export const DEFAULT_DAILY_CAP_HOURS = 5.5;
export const DEFAULT_MAX_CONTIGUOUS_HOURS = 3.0;

// Exact SUST Crunch Week from app/demo_data.py
export const INITIAL_TASKS: TaskItem[] = [
  {
    id: 'os_lab4',
    code: 'CSE 331',
    title: 'CSE 331 OS Kernel Lab 4',
    titleBn: 'CSE 331 অপারেটিং সিস্টেম ল্যাব ৪',
    effortHours: 7.5,
    lowEffortHours: 6.0,
    highEffortHours: 9.0,
    earliestDay: 0,
    earliestTime: '08:00',
    deadlineDay: 2, // Wed 23 Dec
    deadlineTime: '14:00',
    optional: false,
    splittable: true,
    minBlockSlots: 1,
    dropped: false,
  },
  {
    id: 'dbms_report',
    code: 'CSE 333',
    title: 'CSE 333 DBMS Schema & Report',
    titleBn: 'CSE 333 ডেটাবেজ স্কিমা ও রিপোর্ট',
    effortHours: 7.0,
    lowEffortHours: 6.0,
    highEffortHours: 8.5,
    earliestDay: 0,
    earliestTime: '08:00',
    deadlineDay: 2, // Wed 23 Dec
    deadlineTime: '14:00',
    optional: false,
    splittable: true,
    minBlockSlots: 1,
    dropped: false,
  },
  {
    id: 'cp_bonus',
    code: 'SUST CP',
    title: 'SUST CP Weekly Upsolve (Optional)',
    titleBn: 'SUST CP সাপ্তাহিক আপসলভ (ঐচ্ছিক)',
    effortHours: 5.5,
    lowEffortHours: 4.5,
    highEffortHours: 6.5,
    earliestDay: 0,
    earliestTime: '08:00',
    deadlineDay: 2, // Wed 23 Dec
    deadlineTime: '14:00',
    optional: true,
    splittable: true,
    minBlockSlots: 1,
    dropped: false,
  },
  {
    id: 'num_sheet',
    code: 'MAT 305',
    title: 'MAT 305 Problem Sheet 5',
    titleBn: 'MAT 305 প্রবলেম শিট ৫',
    effortHours: 4.0,
    lowEffortHours: 3.5,
    highEffortHours: 5.0,
    earliestDay: 3, // Thu 24 Dec
    earliestTime: '08:00',
    deadlineDay: 5, // Sat 26 Dec
    deadlineTime: '20:00',
    optional: false,
    splittable: true,
    minBlockSlots: 1,
    dropped: false,
  },
];

// Exact 6 fixed blocks from app/demo_data.py
export const INITIAL_FIXED_BLOCKS: FixedBlock[] = [
  {
    id: 'cse331_lec',
    title: 'CSE 331 OS Lecture (IICT 302)',
    titleBn: 'CSE 331 অপারেটিং সিস্টেম লেকচার (IICT 302)',
    day: 0, // Mon
    startTime: '09:00',
    endTime: '11:00',
    kind: 'class',
    enabled: true,
  },
  {
    id: 'cse333_lab',
    title: 'CSE 333 DBMS Lab',
    titleBn: 'CSE 333 ডেটাবেজ ল্যাব',
    day: 0, // Mon
    startTime: '14:00',
    endTime: '17:00',
    kind: 'lab',
    enabled: true,
  },
  {
    id: 'cse335_lec',
    title: 'CSE 335 Software Engg',
    titleBn: 'CSE 335 সফটওয়্যার ইঞ্জিনিয়ারিং',
    day: 1, // Tue
    startTime: '10:00',
    endTime: '12:00',
    kind: 'class',
    enabled: true,
  },
  {
    id: 'mat305_lec',
    title: 'MAT 305 Numerical Methods',
    titleBn: 'MAT 305 নিউমেরিক্যাল মেথডস',
    day: 1, // Tue
    startTime: '14:00',
    endTime: '16:00',
    kind: 'class',
    enabled: true,
  },
  {
    id: 'cse331_lab',
    title: 'CSE 331 OS Kernel Lab',
    titleBn: 'CSE 331 ওএস কার্নেল ল্যাব',
    day: 2, // Wed
    startTime: '09:00',
    endTime: '12:00',
    kind: 'lab',
    enabled: true,
  },
  {
    id: 'sust_jummah',
    title: 'Friday Prayer & Midday Break',
    titleBn: 'জুমার নামাজ ও মধ্যাহ্ন বিরতি',
    day: 4, // Fri
    startTime: '12:30',
    endTime: '14:30',
    kind: 'personal',
    enabled: true,
  },
];

// Greedy Counterexample scenario from app/demo_data.py
export const GREEDY_COUNTEREXAMPLE_TASKS: TaskItem[] = [
  {
    id: 'quiz_prep',
    code: 'CSE 331',
    title: 'CSE 331 Pop Quiz Prep',
    titleBn: 'CSE 331 পপ কুইজ প্রস্তুতি',
    effortHours: 1.5,
    lowEffortHours: null,
    highEffortHours: null,
    earliestDay: 0,
    earliestTime: '10:00',
    deadlineDay: 0,
    deadlineTime: '12:30',
    optional: false,
    splittable: false,
    minBlockSlots: 1,
    dropped: false,
  },
  {
    id: 'lab_build',
    code: 'CSE 333',
    title: 'CSE 333 Lab Prototype Build',
    titleBn: 'CSE 333 ল্যাব প্রোটোটাইপ তৈরি',
    effortHours: 2.5,
    lowEffortHours: null,
    highEffortHours: null,
    earliestDay: 0,
    earliestTime: '08:00',
    deadlineDay: 0,
    deadlineTime: '15:00',
    optional: false,
    splittable: false,
    minBlockSlots: 1,
    dropped: false,
  },
];

export const GREEDY_COUNTEREXAMPLE_FIXED: FixedBlock[] = [
  {
    id: 'cse335_afternoon',
    title: 'CSE 335 Afternoon Lab',
    titleBn: 'CSE 335 বিকালের ল্যাব',
    day: 0,
    startTime: '12:30',
    endTime: '15:00',
    kind: 'lab',
    enabled: true,
  },
];

// Exact sample notices from app/demo_data.py
export const NOTICE_SAMPLES = {
  en: `Task: CSE 331 Kernel Memory Lab
Deadline: 2026-12-23 14:00
Estimated effort: 4.5 hours
Mandatory submission on SUST e-learning.`,
  banglish: `Task: DBMS ER Diagram Report
porshu rat 11:59 er moddhe joma dite hobe
kompokkhe 3 ghonta lagbe
optional bonus part ase`,
  bn: `অ্যাসাইনমেন্ট: অপারেটিং সিস্টেম ল্যাব রিপোর্ট
পরশু রাত ১১:৫৯ এর মধ্যে জমা দিতে হবে
সময় লাগবে ৩ ঘণ্টা
বাধ্যতামূলক`,
};
