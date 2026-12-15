import { Language } from '../types/planner';

export function fmtNum(n: number, lang: Language, digits = 1): string {
  return new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}

export function fmtHours(n: number, lang: Language): string {
  return `${fmtNum(n, lang, 1)}${lang === 'bn' ? ' ঘণ্টা' : 'h'}`;
}

export interface CopyBundle {
  nav: {
    verdict: string;
    fixes: string;
    schedule: string;
    tasks: string;
    notice: string;
    proof: string;
    receipt: string;
    checkWeek: string;
    checkedFlash: string;
    crunchPreset: string;
    greedyPreset: string;
    undoFix: string;
    themeSystem: string;
    themeLight: string;
    themeDark: string;
  };
  engine: {
    sourceLabel: string;
    liveBadge: string;
    prebakedBadge: string;
    fallbackBadge: string;
    liveDesc: string;
    prebakedDesc: string;
    fallbackDesc: string;
    previewOfflineNote: string;
    checking: string;
  };
  guidedDemo: {
    title: string;
    subtitle: string;
    step1Title: string;
    step1Action: string;
    step2Title: string;
    step2Action: string;
    step3Title: string;
    step3Action: string;
    step4Title: string;
    step4Action: string;
    restartLabel: string;
  };
  hero: {
    kicker: string;
    infeasibleBadge: string;
    feasibleBadge: string;
    previewBanner: string;
    applyPreview: string;
    cancelPreview: string;
    doesntFitPrefix: string;
    shortBySuffix: string;
    fitsPrefix: string;
    headroomSuffix: string;
    applyBestFixPrefix: string;
    bestFixCostPrefix: string;
    beforeAfterTitle: string;
    beforeLabel: string;
    afterLabel: string;
    shortfallUnit: string;
    headroomUnit: string;
    deadlineChipsLabel: string;
    deadlineChipHelp: string;
    deadlineChipFits: string;
    deadlineChipShort: string;
    deadlineChipOptional: string;
    sleepWarningTitle: string;
    sleepRestoreBtn: string;
    requiredLabel: string;
    availableLabel: string;
    shortfallLabel: string;
    headroomLabel: string;
    busyWindowLabel: string;
    certificateTitle: string;
    plainEnglishTitle: string;
    technicalProofTitle: string;
    resetDemo: string;
    partialBannerTitle: string;
    partialBasisNote: string;
    sensitivityTitle: string;
    greedyCompareTitle: string;
    greedyViewBtn: string;
    exactViewBtn: string;
    minimalityProven: string;
    clashTasksLabel: string;
  };
  sleep: {
    title: string;
    subtitle: string;
    protectedBadge: string;
    compressedBadge: string;
    hoursPerNightUnit: string;
    durationLabel: string;
    hardFloorNote: string;
    compressionWarningPrefix: string;
    overlapWarningPrefix: string;
    restoreBaselineBtn: string;
    neverCutNote: string;
    dailyCapLabel: string;
    dailyCapUnit: string;
    presetsLabel: string;
  };
  fixes: {
    sectionTitle: string;
    sectionSubtitle: string;
    rankLabel: string;
    previewBtn: string;
    previewingBtn: string;
    applyBtn: string;
    noFixesNeeded: string;
    noFixesDesc: string;
    costDisclosureLabel: string;
    moreFixesShow: string;
    moreFixesHide: string;
    extTitle: string;
    extSubtitle: string;
    extCourseLabel: string;
    extCopyBtn: string;
    extCopiedBtn: string;
  };
  grid: {
    sectionTitle: string;
    sectionSubtitle: string;
    sleepRibbonLabel: string;
    deadlineGutterLabel: string;
    fixedTag: string;
    optionalTag: string;
    partialTag: string;
    duePrefix: string;
    dayTotalStudy: string;
    legendSleep: string;
    legendFixed: string;
    legendTask: string;
    legendOptional: string;
    legendPartial: string;
    legendDeadline: string;
    slackStripTitle: string;
  };
  tasksPanel: {
    tasksTitle: string;
    tasksSubtitle: string;
    addTaskBtn: string;
    effortLabel: string;
    deadlineLabel: string;
    optionalToggle: string;
    requiredToggle: string;
    splittableToggle: string;
    singleBlockToggle: string;
    restoreBtn: string;
    dropBtn: string;
    scheduledText: string;
    shortText: string;
    droppedText: string;
    fixedTitle: string;
    fixedSubtitle: string;
    addFixedBtn: string;
    newTaskTitlePlaceholder: string;
    newFixedTitlePlaceholder: string;
  };
  noticePanel: {
    title: string;
    subtitle: string;
    parserSourceFastApi: string;
    parserSourceFallback: string;
    sampleLabel: string;
    sampleEn: string;
    sampleBanglish: string;
    sampleBn: string;
    parseBtn: string;
    clearBtn: string;
    placeholder: string;
    sourceLinesTitle: string;
    detectedTitle: string;
    notInNotice: string;
    citedLinePrefix: string;
    confirmCheckbox: string;
    addSelectedBtn: string;
    emptyNoticeHint: string;
    ioTitle: string;
    ioSubtitle: string;
    exportIcs: string;
    exportMd: string;
    importFile: string;
    importSuccess: string;
    honestyTitle: string;
    honestyBody: string;
  };
  proof: {
    sectionTitle: string;
    sectionSubtitle: string;
    methodTitle: string;
    methodItems: { label: string; detail: string }[];
    parserProofTitle: string;
    parserProofSubtitle: string;
    trapToggleLabel: string;
    trapExampleTitle: string;
    trapExplanation: string;
    fieldTitle: string;
    fieldDeadline: string;
    fieldEffort: string;
    fieldOptional: string;
    nullValueLabel: string;
  };
  receipt: {
    sectionTitle: string;
    sectionSubtitle: string;
    printBtn: string;
    verdictLabel: string;
    engineLabel: string;
    inputsLabel: string;
    fixesAppliedLabel: string;
    noFixesApplied: string;
    sleepLabel: string;
    capLabel: string;
    methodologyNoteLabel: string;
    methodologyNoteBody: string;
  };
}

export const COPY: Record<Language, CopyBundle> = {
  en: {
    nav: {
      verdict: 'Verdict',
      fixes: 'Fixes',
      schedule: 'Week Grid',
      tasks: 'Tasks',
      notice: 'Parser',
      proof: 'Methodology',
      receipt: 'Receipt',
      checkWeek: 'Check my week',
      checkedFlash: 'Checked',
      crunchPreset: 'Crunch week',
      greedyPreset: 'See greedy fail',
      undoFix: 'Undo fix',
      themeSystem: 'System',
      themeLight: 'Light',
      themeDark: 'Dark',
    },
    engine: {
      sourceLabel: 'Solver source:',
      liveBadge: 'CP-SAT backend (authoritative)',
      prebakedBadge: 'Pre-solved CP-SAT Demo Snapshot',
      fallbackBadge: 'Offline fallback estimate (not CP-SAT)',
      liveDesc: 'Verified live by FastAPI + OR-Tools CP-SAT (/api/solve).',
      prebakedDesc:
        'FastAPI backend is offline in this preview; showing the verified CP-SAT snapshot from app/static/demo-fallback.json.',
      fallbackDesc:
        'FastAPI backend is unreachable after your custom edit. Showing a labeled browser fallback estimate (not a CP-SAT proof).',
      previewOfflineNote:
        'Live Python OR-Tools backend is not running in this browser preview. Run uvicorn locally to verify custom edits with CP-SAT.',
      checking: 'Checking FastAPI CP-SAT...',
    },
    guidedDemo: {
      title: '45-Second Guided Demo',
      subtitle: 'Walk through the proof using synthetic SUST demo data only.',
      step1Title: '1. Inspect infeasible week (5.0h short)',
      step1Action: 'Reset crunch week',
      step2Title: '2. Apply best fix & compare Before/After',
      step2Action: 'Apply best fix',
      step3Title: '3. Watch Greedy EDF fail vs CP-SAT',
      step3Action: 'Load greedy fail',
      step4Title: '4. Inspect parser proof & print receipt',
      step4Action: 'Jump to proof',
      restartLabel: 'Restart 45s demo',
    },
    hero: {
      kicker: 'Feasibility Verdict · Mon 21 Dec – Sun 27 Dec',
      infeasibleBadge: 'Infeasible',
      feasibleBadge: 'Feasible',
      previewBanner: 'Previewing fix — not yet applied to your week',
      applyPreview: 'Apply this fix',
      cancelPreview: 'Exit preview',
      doesntFitPrefix: "This week doesn't fit — short by",
      shortBySuffix: 'hours',
      fitsPrefix: 'Week fits —',
      headroomSuffix: 'headroom',
      applyBestFixPrefix: 'Apply best fix',
      bestFixCostPrefix: 'Rank #1 repair',
      beforeAfterTitle: 'Last fix Before / After',
      beforeLabel: 'Before',
      afterLabel: 'After',
      shortfallUnit: 'short',
      headroomUnit: 'headroom',
      deadlineChipsLabel: 'Deadlines in week',
      deadlineChipHelp: 'Click a deadline chip to highlight and inspect that task below',
      deadlineChipFits: 'Fits',
      deadlineChipShort: 'Short',
      deadlineChipOptional: 'Optional',
      sleepWarningTitle: 'Sleep compression warning',
      sleepRestoreBtn: 'Restore 8.0h sleep',
      requiredLabel: 'Required in window',
      availableLabel: 'Available focus capacity',
      shortfallLabel: 'Shortfall',
      headroomLabel: 'Headroom',
      busyWindowLabel: 'Busy window',
      certificateTitle: 'Clash Certificate',
      plainEnglishTitle: 'Plain English',
      technicalProofTitle: 'Solver Proof (30-min discrete model)',
      resetDemo: 'Reset crunch week',
      partialBannerTitle: 'Best-effort partial plan (required work first, then optional)',
      partialBasisNote: 'Best effort, not a proof: hatched items show unplaced shortfall.',
      sensitivityTitle: 'If work takes longer (Low / Expected / High)',
      greedyCompareTitle: 'Greedy EDF vs Exact Solver',
      greedyViewBtn: 'Show Greedy EDF on grid',
      exactViewBtn: 'Show Exact Schedule',
      minimalityProven: 'Deletion-minimal clash set proven',
      clashTasksLabel: 'Clashing tasks',
    },
    sleep: {
      title: 'Sleep Shield',
      subtitle: 'Protected sleep is locked first. The solver never borrows from night hours.',
      protectedBadge: 'Locked · Never cut by repairs',
      compressedBadge: 'Compressed below 8.0h',
      hoursPerNightUnit: '/ night',
      durationLabel: 'Nightly duration (6.0h floor)',
      hardFloorNote: '6.0h hard floor enforced; baseline is 8.0h/night.',
      compressionWarningPrefix: 'Compressed by',
      overlapWarningPrefix: 'Fixed block overlaps sleep by',
      restoreBaselineBtn: 'Restore 8.0h baseline',
      neverCutNote: 'Continuous across all 7 nights including Mon 00:00–07:00',
      dailyCapLabel: 'Daily focus cap (max 3.0h contiguous)',
      dailyCapUnit: 'h / day',
      presetsLabel: 'Sleep window presets',
    },
    fixes: {
      sectionTitle: 'Ranked Fixes',
      sectionSubtitle: 'Tested single-step repairs re-solved without touching sleep.',
      rankLabel: 'Option',
      previewBtn: 'Preview',
      previewingBtn: 'Previewing',
      applyBtn: 'Apply',
      noFixesNeeded: 'Your week already fits with protected sleep intact.',
      noFixesDesc: 'You can still adjust effort estimates, add a class notice, or shift deadlines below.',
      costDisclosureLabel: 'How repairs are ranked: split (10) → drop optional (14+h) → +24h extension (20) → -30% scope (28+2×saved).',
      moreFixesShow: 'Show all evaluated fixes',
      moreFixesHide: 'Hide extra fixes',
      extTitle: 'Message You Can Send',
      extSubtitle: 'Grounded in your exact solver bottleneck window and shortfall numbers.',
      extCourseLabel: 'Task to extend (+24h)',
      extCopyBtn: 'Copy message',
      extCopiedBtn: 'Copied',
    },
    grid: {
      sectionTitle: 'Weekly Time Grid',
      sectionSubtitle: '30-minute slots across Mon 21–Sun 27 Dec with continuous protected sleep, 3.0h focus break pacing, and deadline pins.',
      sleepRibbonLabel: 'Protected Sleep · Never Cut',
      deadlineGutterLabel: 'Due',
      fixedTag: 'Fixed',
      optionalTag: 'Optional',
      partialTag: 'Partial',
      duePrefix: 'Due',
      dayTotalStudy: 'focus',
      legendSleep: 'Protected sleep',
      legendFixed: 'Class / fixed',
      legendTask: 'Focus work',
      legendOptional: 'Optional work',
      legendPartial: 'Partial (best-effort)',
      legendDeadline: 'Deadline pin',
      slackStripTitle: 'Free focus time per day (upper bound)',
    },
    tasksPanel: {
      tasksTitle: 'Tasks & Deadlines',
      tasksSubtitle: 'Edit effort in 0.5h steps, toggle optional or splittable, or move deadlines.',
      addTaskBtn: 'Add task',
      effortLabel: 'Effort',
      deadlineLabel: 'Due',
      optionalToggle: 'Optional',
      requiredToggle: 'Required',
      splittableToggle: 'Splittable',
      singleBlockToggle: 'Single block',
      restoreBtn: 'Restore',
      dropBtn: 'Drop',
      scheduledText: 'Placed',
      shortText: 'Unplaced',
      droppedText: 'Dropped',
      fixedTitle: 'Classes & Fixed Blocks',
      fixedSubtitle: 'Hard-locked commitments on the weekly grid.',
      addFixedBtn: 'Add block',
      newTaskTitlePlaceholder: 'e.g. CSE 335 Quiz Prep',
      newFixedTitlePlaceholder: 'e.g. CSE 331 Extra Lab',
    },
    noticePanel: {
      title: 'Paste a Class Notice',
      subtitle: 'Deterministic line-cited parser for English, Banglish, and বাংলা. Missing fields stay blank for you to verify.',
      parserSourceFastApi: 'Parsed by FastAPI /api/parse-notice',
      parserSourceFallback: 'Parsed by client offline fallback parser',
      sampleLabel: 'Load sample:',
      sampleEn: 'English',
      sampleBanglish: 'Banglish',
      sampleBn: 'বাংলা',
      parseBtn: 'Read notice',
      clearBtn: 'Clear',
      placeholder: 'Paste English, Banglish, or বাংলা assignment notice lines here...',
      sourceLinesTitle: 'Original notice lines',
      detectedTitle: 'What we found — verify against cited lines',
      notInNotice: 'Not in notice — fill if known',
      citedLinePrefix: 'From line',
      confirmCheckbox: 'I confirm every extracted/edited field against the highlighted source lines.',
      addSelectedBtn: 'Looks right — add to week',
      emptyNoticeHint: 'Pick a sample above or paste any multi-line class notice.',
      ioTitle: 'Calendar & Markdown Portability',
      ioSubtitle: 'Client-side floating wall-time .ics and Markdown summary export/import.',
      exportIcs: 'Export .ics',
      exportMd: 'Export .md',
      importFile: 'Import .ics / .md',
      importSuccess: 'Imported into your week.',
      honestyTitle: 'Model Honesty Note',
      honestyBody: 'FeasibleWeek checks 30-minute discrete slots (effort rounded up) and only evaluates the modeled tasks, fixed blocks, earliest starts, deadlines, sleep window, daily cap, and 3.0h contiguous break rule. Commute, meals, and unmodeled interruptions are outside the check unless added as fixed blocks.',
    },
    proof: {
      sectionTitle: 'Methodology & Parser Proof',
      sectionSubtitle: 'Every verdict and extracted notice field is deterministic and traceable.',
      methodTitle: 'How OR-Tools CP-SAT decides',
      methodItems: [
        {
          label: '30-minute discrete grid',
          detail: '7 days = 336 slots. Task effort rounds up to 0.5h slots; unmodeled commute/meals stay excluded.',
        },
        {
          label: 'Hard sleep & pacing locks',
          detail: 'Protected sleep (6.0h hard floor), fixed blocks, daily focus cap, and a >=30m break every 3.0h.',
        },
        {
          label: 'Exact DP certificate + MUS',
          detail: 'When INFEASIBLE, deletion-based MUS finds the minimal clashing tasks and DP capacity proves shortfall.',
        },
        {
          label: 'Explicit 4-state honesty',
          detail: 'Timeout returns UNKNOWN (never INFEASIBLE); invalid bounds return INVALID; repairs never cut sleep.',
        },
      ],
      parserProofTitle: 'Live Notice Parser Proof (0-based line citations)',
      parserProofSubtitle: 'Select any sample or trap input to see exact source-line citations and rejected false positives.',
      trapToggleLabel: 'Trap check (event date + negative effort)',
      trapExampleTitle: 'Trap guard: ignores event-only dates ("class on") and negative effort (-3h), leaving unstated fields null.',
      trapExplanation: 'Notice line [1] says "Class on Tuesday" (an event, not a deadline) and "-3 hours", so both remain null instead of silently fabricating a deadline or effort.',
      fieldTitle: 'Title',
      fieldDeadline: 'Deadline',
      fieldEffort: 'Effort',
      fieldOptional: 'Optionality',
      nullValueLabel: 'null (unstated / rejected)',
    },
    receipt: {
      sectionTitle: 'Printable Feasibility Receipt',
      sectionSubtitle: 'Audit-ready summary of verdict, modeled inputs, applied fixes, and solver constraints.',
      printBtn: 'Print receipt',
      verdictLabel: 'Verdict',
      engineLabel: 'Engine provenance',
      inputsLabel: 'Modeled tasks & fixed commitments',
      fixesAppliedLabel: 'Fixes applied this session',
      noFixesApplied: 'None applied yet (showing unmodified scenario or manual edits).',
      sleepLabel: 'Protected sleep',
      capLabel: 'Daily cap',
      methodologyNoteLabel: 'Methodology & limits note',
      methodologyNoteBody:
        '30-minute slot feasibility model (Mon 21 Dec – Sun 27 Dec 2026). Does not model commute, meals, or unlisted interruptions unless entered as fixed blocks. Synthetic demo scenario for SUST Sylhet CSE week.',
    },
  },
  bn: {
    nav: {
      verdict: 'সিদ্ধান্ত',
      fixes: 'সমাধান',
      schedule: 'সাপ্তাহিক ছক',
      tasks: 'কাজসমূহ',
      notice: 'নোটিশ পার্সার',
      proof: 'পদ্ধতি ও প্রমাণ',
      receipt: 'প্রিন্ট রসিদ',
      checkWeek: 'সপ্তাহ যাচাই করুন',
      checkedFlash: 'যাচাই হয়েছে',
      crunchPreset: 'চাপের সপ্তাহ',
      greedyPreset: 'গ্রিডি ব্যর্থ দেখুন',
      undoFix: 'ফিক্স বাতিল',
      themeSystem: 'সিস্টেম',
      themeLight: 'হালকা',
      themeDark: 'গাঢ়',
    },
    engine: {
      sourceLabel: 'সলভারের উৎস:',
      liveBadge: 'CP-SAT ব্যাকএন্ড (প্রামাণিক)',
      prebakedBadge: 'পূর্ব-যাচাইকৃত CP-SAT ডেমো',
      fallbackBadge: 'অফলাইন ফলব্যাক হিসাব (CP-SAT নয়)',
      liveDesc: 'FastAPI + OR-Tools CP-SAT (/api/solve) দ্বারা সরাসরি যাচাইকৃত।',
      prebakedDesc:
        'এই প্রিভিউতে FastAPI সার্ভার চালু নেই; app/static/demo-fallback.json থেকে পূর্ব-সমাধানকৃত CP-SAT ফলাফল দেখানো হচ্ছে।',
      fallbackDesc:
        'ব্যাকএন্ড সংযোগ না থাকায় আপনার পরিবর্তনের পর অপ্রামাণিক ব্রাউজার ফলব্যাক হিসাব দেখানো হচ্ছে (CP-SAT প্রমাণ নয়)।',
      previewOfflineNote:
        'এই ব্রাউজার প্রিভিউতে Python OR-Tools ব্যাকএন্ড চলছে না। কাস্টম পরিবর্তনে CP-SAT প্রমাণ পেতে লোকালি uvicorn চালান।',
      checking: 'FastAPI CP-SAT যাচাই হচ্ছে...',
    },
    guidedDemo: {
      title: '৪৫-সেকেন্ডের গাইডেড ডেমো',
      subtitle: 'শুধুমাত্র সিন্থেটিক SUST ডেমো ডেটা দিয়ে পুরো প্রমাণ দেখুন।',
      step1Title: '১. ঘাটতি দেখুন (৫.০ ঘণ্টা বাকি)',
      step1Action: 'চাপের সপ্তাহ',
      step2Title: '২. সেরা সমাধান প্রয়োগ করে আগে/পরে দেখুন',
      step2Action: 'সেরা সমাধান দিন',
      step3Title: '৩. গ্রিডি ব্যর্থ বনাম CP-SAT দেখুন',
      step3Action: 'গ্রিডি উদাহরণ',
      step4Title: '৪. পার্সার প্রমাণ ও প্রিন্ট রসিদ দেখুন',
      step4Action: 'প্রমাণে যান',
      restartLabel: 'ডেমো পুনরায় শুরু',
    },
    hero: {
      kicker: 'সম্ভাব্যতা যাচাই · সোম ২১ ডিসে – রবি ২৭ ডিসে',
      infeasibleBadge: 'ধরে না',
      feasibleBadge: 'ধরে',
      previewBanner: 'সমাধান প্রিভিউ চলছে — এখনো সপ্তাহে প্রয়োগ করা হয়নি',
      applyPreview: 'এই সমাধান প্রয়োগ করুন',
      cancelPreview: 'প্রিভিউ বন্ধ করুন',
      doesntFitPrefix: 'এই সপ্তাহ ধরছে না — ঘাটতি',
      shortBySuffix: 'ঘণ্টা',
      fitsPrefix: 'সপ্তাহ ধরে — বাড়তি সময়',
      headroomSuffix: 'ঘণ্টা',
      applyBestFixPrefix: 'সেরা সমাধান প্রয়োগ করুন',
      bestFixCostPrefix: 'র‍্যাংক #১ সমাধান',
      beforeAfterTitle: 'সর্বশেষ সমাধান আগে / পরে',
      beforeLabel: 'আগে',
      afterLabel: 'পরে',
      shortfallUnit: 'ঘাটতি',
      headroomUnit: 'বাড়তি',
      deadlineChipsLabel: 'সপ্তাহের ডেডলাইনসমূহ',
      deadlineChipHelp: 'যেকোনো ডেডলাইন চিপে ক্লিক করে নিচে কাজটি হাইলাইট করুন',
      deadlineChipFits: 'ধরে',
      deadlineChipShort: 'ঘাটতি',
      deadlineChipOptional: 'ঐচ্ছিক',
      sleepWarningTitle: 'ঘুম সংকোচন সতর্কতা',
      sleepRestoreBtn: '৮.০ ঘণ্টা ঘুম ফিরিয়ে আনুন',
      requiredLabel: 'প্রয়োজনীয় সময়',
      availableLabel: 'পাওয়া যাবে',
      shortfallLabel: 'ঘাটতি',
      headroomLabel: 'বাড়তি সময়',
      busyWindowLabel: 'ব্যস্ত সময়কাল',
      certificateTitle: 'সংঘর্ষ সনদ (Clash Certificate)',
      plainEnglishTitle: 'সহজ ব্যাখ্যা',
      technicalProofTitle: 'সলভার প্রমাণ (৩০-মিনিট স্লট মডেল)',
      resetDemo: 'চাপের সপ্তাহে ফিরুন',
      partialBannerTitle: 'যতটা সম্ভব আংশিক সূচি (আগে বাধ্যতামূলক, পরে ঐচ্ছিক)',
      partialBasisNote: 'এটি সেরা-চেষ্টা, প্রমাণ নয়: লাল ডোরা অংশগুলো জায়গা পায়নি।',
      sensitivityTitle: 'কাজ বেশি সময় নিলে (কম / প্রত্যাশিত / বেশি)',
      greedyCompareTitle: 'সাধারণ গ্রিডি বনাম সঠিক সলভার',
      greedyViewBtn: 'গ্রিডে গ্রিডি দেখুন',
      exactViewBtn: 'সঠিক সূচি দেখুন',
      minimalityProven: 'ধাক্কার তালিকা ন্যূনতম বলে প্রমাণিত',
      clashTasksLabel: 'যে কাজগুলো ধাক্কা খাচ্ছে',
    },
    sleep: {
      title: 'স্লিপ শিল্ড (ঘুম সুরক্ষা)',
      subtitle: 'সুরক্ষিত ঘুম আগে লক করা হয়। সমাধানগুলো কখনোই ঘুমের সময় কাটে না।',
      protectedBadge: 'সুরক্ষিত · কাটা যাবে না',
      compressedBadge: '৮.০ ঘণ্টার নিচে সংকুচিত',
      hoursPerNightUnit: '/ রাত',
      durationLabel: 'প্রতি রাতের ঘুম (সর্বনিম্ন ৬.০ ঘণ্টা)',
      hardFloorNote: '৬.০ ঘণ্টা হার্ড ফ্লোর কার্যকর; আদর্শ ৮.০ ঘণ্টা/রাত।',
      compressionWarningPrefix: 'সংকোচন:',
      overlapWarningPrefix: 'স্থির ক্লাস ঘুমের সময় ঢুকেছে:',
      restoreBaselineBtn: '৮.০ ঘণ্টা ফিরিয়ে আনুন',
      neverCutNote: 'সোম ০০:০০–০৭:০০ সহ পুরো ৭ রাতে নিরবচ্ছিন্ন ঘুম',
      dailyCapLabel: 'দৈনিক সর্বোচ্চ মনোযোগ (টানা ৩.০ ঘণ্টা পর বিরতি)',
      dailyCapUnit: 'ঘণ্টা / দিন',
      presetsLabel: 'ঘুমের সময় প্রিসেট',
    },
    fixes: {
      sectionTitle: 'সেরা সমাধানসমূহ',
      sectionSubtitle: 'ঘুম না কমিয়ে প্রতিটি সমাধান পুনরায় যাচাই করা হয়েছে।',
      rankLabel: 'বিকল্প',
      previewBtn: 'প্রিভিউ',
      previewingBtn: 'প্রিভিউ চলছে',
      applyBtn: 'প্রয়োগ করুন',
      noFixesNeeded: 'সুরক্ষিত ঘুম বজায় রেখেই আপনার সপ্তাহটি পুরোপুরি ধরে।',
      noFixesDesc: 'আপনি চাইলে নিচে কাজের সময় বদলাতে বা নতুন ক্লাস নোটিশ যোগ করতে পারেন।',
      costDisclosureLabel: 'সমাধানের ক্রম: ভাগ করা (১০) → ঐচ্ছিক বাদ (১৪+ঘণ্টা) → +২৪ ঘণ্টা বাড়ানো (২০) → ৩০% পরিধি কমানো।',
      moreFixesShow: 'সব যাচাইকৃত বিকল্প দেখুন',
      moreFixesHide: 'অতিরিক্ত বিকল্প লুকান',
      extTitle: 'পাঠানোর মতো এক্সটেনশন বার্তা',
      extSubtitle: 'সলভারের সঠিক সময়-ঘাটতি অনুযায়ী তৈরি খসড়া।',
      extCourseLabel: 'সময় বাড়ানোর কাজ (+২৪ ঘণ্টা)',
      extCopyBtn: 'বার্তা কপি করুন',
      extCopiedBtn: 'কপি হয়েছে',
    },
    grid: {
      sectionTitle: 'সাপ্তাহিক সময় ছক',
      sectionSubtitle: 'সোম ২১–রবি ২৭ ডিসে: ৩০-মিনিটের স্লট, নিরবচ্ছিন্ন ঘুমের ফিতা, ৩.০ ঘণ্টা পর বিরতি ও ডেডলাইন পিন।',
      sleepRibbonLabel: 'সুরক্ষিত ঘুম · কাটা যাবে না',
      deadlineGutterLabel: 'জমা',
      fixedTag: 'স্থির',
      optionalTag: 'ঐচ্ছিক',
      partialTag: 'আংশিক',
      duePrefix: 'জমা',
      dayTotalStudy: 'মনোযোগ',
      legendSleep: 'সুরক্ষিত ঘুম',
      legendFixed: 'ক্লাস / স্থির',
      legendTask: 'মনোযোগের কাজ',
      legendOptional: 'ঐচ্ছিক কাজ',
      legendPartial: 'আংশিক (জায়গা পায়নি বাকি)',
      legendDeadline: 'ডেডলাইন পিন',
      slackStripTitle: 'প্রতিদিন খালি মনোযোগের সময়',
    },
    tasksPanel: {
      tasksTitle: 'কাজ ও ডেডলাইন',
      tasksSubtitle: '০.৫ ঘণ্টা ধাপে সময় বদলান, ঐচ্ছিক বা বিভাজ্য ঠিক করুন।',
      addTaskBtn: 'কাজ যোগ করুন',
      effortLabel: 'সময়',
      deadlineLabel: 'জমা',
      optionalToggle: 'ঐচ্ছিক',
      requiredToggle: 'বাধ্যতামূলক',
      splittableToggle: 'ভাগ করা যায়',
      singleBlockToggle: 'একটানা ব্লক',
      restoreBtn: 'ফিরিয়ে আনুন',
      dropBtn: 'বাদ দিন',
      scheduledText: 'বসানো',
      shortText: 'বাকি',
      droppedText: 'বাদ দেওয়া',
      fixedTitle: 'ক্লাস ও স্থির ব্লক',
      fixedSubtitle: 'সময় ছকে স্থায়ীভাবে লক করা সময়।',
      addFixedBtn: 'ব্লক যোগ করুন',
      newTaskTitlePlaceholder: 'যেমন: CSE 335 কুইজ প্রস্তুতি',
      newFixedTitlePlaceholder: 'যেমন: CSE 331 অতিরিক্ত ল্যাব',
    },
    noticePanel: {
      title: 'ক্লাসের নোটিশ পেস্ট করুন',
      subtitle: 'ইংরেজি, বাংলিশ ও বাংলা নোটিশ লাইন-উদ্ধৃতিসহ পড়ে। না-থাকা তথ্য খালি থাকে।',
      parserSourceFastApi: 'FastAPI /api/parse-notice দ্বারা বিশ্লেষিত',
      parserSourceFallback: 'ক্লায়েন্ট অফলাইন ফলব্যাক পার্সার দ্বারা বিশ্লেষিত',
      sampleLabel: 'নমুনা দেখুন:',
      sampleEn: 'English',
      sampleBanglish: 'Banglish',
      sampleBn: 'বাংলা',
      parseBtn: 'নোটিশ পড়ুন',
      clearBtn: 'মুছুন',
      placeholder: 'ইংরেজি, বাংলিশ বা বাংলা অ্যাসাইনমেন্ট নোটিশ এখানে পেস্ট করুন...',
      sourceLinesTitle: 'মূল নোটিশের লাইন',
      detectedTitle: 'যা পাওয়া গেছে — লাইন মিলিয়ে নিশ্চিত করুন',
      notInNotice: 'নোটিশে নেই — জানলে লিখুন',
      citedLinePrefix: 'লাইন',
      confirmCheckbox: 'উদ্ধৃত লাইনের সঙ্গে প্রতিটি তথ্য যাচাই করেছি।',
      addSelectedBtn: 'ঠিক আছে — সপ্তাহে যোগ করুন',
      emptyNoticeHint: 'উপরের নমুনা বেছে নিন অথবা বহু-লাইনের ক্লাস নোটিশ পেস্ট করুন।',
      ioTitle: 'ক্যালেন্ডার ও মার্কডাউন (.ics / .md)',
      ioSubtitle: 'সম্পূর্ণ ব্রাউজারে চলে। সময়সূচি এক্সপোর্ট বা ফাইল ইমপোর্ট করুন।',
      exportIcs: '.ics এক্সপোর্ট',
      exportMd: '.md এক্সপোর্ট',
      importFile: '.ics / .md ইমপোর্ট',
      importSuccess: 'সপ্তাহে যোগ করা হয়েছে।',
      honestyTitle: 'মডেলের স্বচ্ছতা নোট',
      honestyBody: 'FeasibleWeek ৩০-মিনিটের স্লট (উপরের দিকে পূর্ণ করা) ব্যবহার করে শুধু এই পৃষ্ঠায় যুক্ত কাজ, স্থির ব্লক, শুরুর সময়, ডেডলাইন, সুরক্ষিত ঘুম, দৈনিক সীমা এবং টানা ৩.০ ঘণ্টার পর বিরতির নিয়ম যাচাই করে।',
    },
    proof: {
      sectionTitle: 'পদ্ধতি ও পার্সার প্রমাণ',
      sectionSubtitle: 'প্রতিটি সিদ্ধান্ত এবং নোটিশ থেকে পাওয়া তথ্য নির্ধারিত ও লাইন-উদ্ধৃত।',
      methodTitle: 'OR-Tools CP-SAT যেভাবে সিদ্ধান্ত নেয়',
      methodItems: [
        {
          label: '৩০-মিনিটের নির্ধারিত স্লট গ্রিড',
          detail: '৭ দিন = ৩৩৬ স্লট। কাজের সময় ০.৫ ঘণ্টা স্লটে পূর্ণ করা হয়; যাতায়াত বা খাবার মডেল-বহির্ভূত।',
        },
        {
          label: 'কঠোর ঘুম ও বিরতির শর্ত',
          detail: 'সুরক্ষিত ঘুম (৬.০ ঘণ্টা সর্বনিম্ন), স্থির ব্লক, দৈনিক সীমা এবং টানা ৩.০ ঘণ্টা পর ৩০ মিনিট বিরতি।',
        },
        {
          label: 'নিখুঁত DP সনদ + ন্যূনতম সংঘর্ষ (MUS)',
          detail: 'ধরতে না পারলে MUS পদ্ধতিতে ন্যূনতম ধাক্কার কাজ ও DP ক্ষমতা-সনদে ঘাটতি প্রমাণিত হয়।',
        },
        {
          label: 'স্বচ্ছ ৪-অবস্থার নীতি',
          detail: 'সময় শেষ হলে UNKNOWN (কখনো INFEASIBLE নয়); সীমা ভাঙলে INVALID; কোনো সমাধান ঘুম কাটে না।',
        },
      ],
      parserProofTitle: 'সরাসরি নোটিশ পার্সার প্রমাণ (০-ভিত্তিক লাইন উদ্ধৃতি)',
      parserProofSubtitle: 'যেকোনো নমুনা বা ট্র্যাপ উদাহরণ দেখে লাইন-উদ্ধৃতি ও প্রত্যাখ্যাত ভুল তথ্য যাচাই করুন।',
      trapToggleLabel: 'ট্র্যাপ যাচাই (ইভেন্টের তারিখ ও ঋণাত্মক সময়)',
      trapExampleTitle: 'ট্র্যাপ সুরক্ষা: "class on" তারিখ ও ঋণাত্মক সময় (-3h) উপেক্ষা করে null রাখে।',
      trapExplanation: 'লাইন [1]-এ শুধু ক্লাসের তারিখ ও "-3 hours" আছে, কোনো ডেডলাইন বা বৈধ সময় নয় — তাই অনুমান না করে null রাখা হয়েছে।',
      fieldTitle: 'শিরোনাম',
      fieldDeadline: 'ডেডলাইন',
      fieldEffort: 'প্রয়োজনীয় সময়',
      fieldOptional: 'ঐচ্ছিক অবস্থা',
      nullValueLabel: 'null (উল্লেখ নেই / বাতিল)',
    },
    receipt: {
      sectionTitle: 'প্রিন্টযোগ্য সম্ভাব্যতা রসিদ',
      sectionSubtitle: 'সিদ্ধান্ত, ইনপুটসমূহ, প্রয়োগকৃত সমাধান এবং পদ্ধতির নোট এক পৃষ্ঠায়।',
      printBtn: 'রসিদ প্রিন্ট করুন',
      verdictLabel: 'চূড়ান্ত সিদ্ধান্ত',
      engineLabel: 'ইঞ্জিন উৎস',
      inputsLabel: 'মডেলকৃত কাজ ও স্থির ব্লক',
      fixesAppliedLabel: 'এই সেশনে প্রয়োগকৃত সমাধান',
      noFixesApplied: 'এখনো কোনো সমাধান প্রয়োগ করা হয়নি।',
      sleepLabel: 'সুরক্ষিত ঘুম',
      capLabel: 'দৈনিক সীমা',
      methodologyNoteLabel: 'পদ্ধতি ও সীমাবদ্ধতার নোট',
      methodologyNoteBody:
        '৩০-মিনিট স্লট মডেল (সোম ২১ ডিসে – রবি ২৭ ডিসে ২০২৬)। স্থির ব্লক হিসেবে যোগ না করলে যাতায়াত বা বিরতি হিসাবের বাইরে থাকে। SUST সিলেট CSE সপ্তাহের সিন্থেটিক ডেমো।',
    },
  },
};
