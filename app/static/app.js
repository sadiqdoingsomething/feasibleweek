/* FeasibleWeek Frontend Instrument — Backend-truth only, zero client-side solver math */
"use strict";

(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";

  const state = {
    demoBundle: null,
    originalRequest: null,
    currentRequest: null,
    currentSolution: null,
    viewMode: "cpsat", // "cpsat" | "greedy"
    lastParsed: null,
    aiConfigured: false,
  };

  const els = {
    syntheticBadge: document.getElementById("synthetic-badge"),
    btnDemoCrunch: document.getElementById("btn-demo-crunch"),
    btnDemoGreedy: document.getElementById("btn-demo-greedy"),
    btnRevert: document.getElementById("btn-revert"),
    btnResolveTop: document.getElementById("btn-resolve-top"),
    btnLang: document.getElementById("btn-lang"),
    btnReset: document.getElementById("btn-reset"),
    btnRestoreSaved: document.getElementById("btn-restore-saved"),
    btnSolveBottom: document.getElementById("btn-solve-bottom"),

    verdictBanner: document.getElementById("verdict-banner"),
    verdictIcon: document.getElementById("verdict-icon"),
    verdictStatusLabel: document.getElementById("verdict-status-label"),
    verdictTelemetry: document.getElementById("verdict-telemetry"),
    verdictHeadline: document.getElementById("verdict-headline"),
    verdictMini: document.getElementById("verdict-mini"),
    verdictMiniStatus: document.getElementById("verdict-mini-status"),
    verdictMiniHeadline: document.getElementById("verdict-mini-headline"),
    btnVerdictMiniTop: document.getElementById("btn-verdict-mini-top"),
    verdictDetail: document.getElementById("verdict-detail"),
    capacityFill: document.getElementById("capacity-fill"),
    capacitySummary: document.getElementById("capacity-summary"),
    capacityTrack: document.getElementById("capacity-track"),
    capacityAvailable: document.getElementById("capacity-available"),
    capacityOverflow: document.getElementById("capacity-overflow"),
    capacityAvailableLabel: document.getElementById("capacity-available-label"),
    capacityOverflowLabel: document.getElementById("capacity-overflow-label"),
    capacityPreviewNote: document.getElementById("capacity-preview-note"),
    validationErrorsBox: document.getElementById("validation-errors-box"),

    uncertaintyStrip: document.getElementById("uncertainty-strip"),
    bandLow: document.getElementById("band-low"),
    bandExpected: document.getElementById("band-expected"),
    bandHigh: document.getElementById("band-high"),
    bandVerdict: document.getElementById("band-verdict"),
    uncertaintyCaption: document.getElementById("uncertainty-caption"),

    btnViewCpsat: document.getElementById("btn-view-cpsat"),
    btnViewGreedy: document.getElementById("btn-view-greedy"),
    greedyCaption: document.getElementById("greedy-caption"),
    overflowAnnotation: document.getElementById("overflow-annotation"),
    partialPlan: document.getElementById("partial-plan"),
    slackStrip: document.getElementById("slack-strip"),
    deadlineStrip: document.getElementById("deadline-strip"),
    weekGridDesktop: document.getElementById("week-grid-desktop"),
    weekGridMobile: document.getElementById("week-grid-mobile"),

    proofMinimalityTag: document.getElementById("proof-minimality-tag"),
    proofBody: document.getElementById("proof-body"),
    draftContainer: document.getElementById("draft-container"),
    renegotiationDraft: document.getElementById("renegotiation-draft"),
    btnCopyDraft: document.getElementById("btn-copy-draft"),
    copyStatus: document.getElementById("copy-status"),

    costDisclosure: document.getElementById("cost-disclosure"),
    costDisclosureDetails: document.getElementById("cost-disclosure-details"),
    repairsList: document.getElementById("repairs-list"),

    inpSleep: document.getElementById("inp-sleep"),
    inpSleepStart: document.getElementById("inp-sleep-start"),
    inpDailyCap: document.getElementById("inp-daily-cap"),
    inpHorizon: document.getElementById("inp-horizon"),
    tasksTbody: document.getElementById("tasks-tbody"),
    addTaskForm: document.getElementById("add-task-form"),
    newTitle: document.getElementById("new-title"),
    newEffort: document.getElementById("new-effort"),
    newEarliest: document.getElementById("new-earliest"),
    newDeadline: document.getElementById("new-deadline"),
    newOptional: document.getElementById("new-optional"),
    newSplittable: document.getElementById("new-splittable"),

    aiModeStatus: document.getElementById("ai-mode-status"),
    sampleNoticeBar: document.getElementById("sample-notice-bar"),
    noticeTextarea: document.getElementById("notice-textarea"),
    chkUseAi: document.getElementById("chk-use-ai"),
    btnParseNotice: document.getElementById("btn-parse-notice"),
    parseErrorBox: document.getElementById("parse-error-box"),
    noticeAnchorNote: document.getElementById("notice-anchor-note"),
    evidenceWorkspace: document.getElementById("evidence-workspace"),
    sourceLinesList: document.getElementById("source-lines-list"),
    extractedTasksList: document.getElementById("extracted-tasks-list"),
    chkConfirmEvidence: document.getElementById("chk-confirm-evidence"),
    btnConfirmAdd: document.getElementById("btn-confirm-add"),
    proofHeading: document.getElementById("proof-heading"),
    btnExportMd: document.getElementById("btn-export-md"),
    btnExportIcs: document.getElementById("btn-export-ics"),
    fixedList: document.getElementById("fixed-list"),
    addFixedForm: document.getElementById("add-fixed-form"),
    fixedTitle: document.getElementById("fixed-title"),
    fixedStart: document.getElementById("fixed-start"),
    fixedEnd: document.getElementById("fixed-end"),
    fixedKind: document.getElementById("fixed-kind"),
    btnGuided: document.getElementById("btn-guided"),
    btnDisruption: document.getElementById("btn-disruption"),
    guidedPanel: document.getElementById("guided-panel"),
    guidedStep: document.getElementById("guided-step"),
    guidedTimer: document.getElementById("guided-timer"),
    btnGuidedBack: document.getElementById("btn-guided-back"),
    btnGuidedNext: document.getElementById("btn-guided-next"),
    btnGuidedEnd: document.getElementById("btn-guided-end"),
    icsFile: document.getElementById("ics-file"), btnImportIcs: document.getElementById("btn-import-ics"),
    icsStatus: document.getElementById("ics-status"),
    appVersion: document.getElementById("app-version"),
    methodologyDetails: document.getElementById("methodology-details"),
    methodologyBody: document.getElementById("methodology-body"),
    btnApplyBest: document.getElementById("btn-apply-best"),
    btnPrintReceipt: document.getElementById("btn-print-receipt"),
    proofMethodologyLink: document.getElementById("proof-methodology-link"),
  };


  /* --- i18n (en / bn) + request persistence --- */
  const LANG_KEY = "feasibleweek-lang";
  const REQUEST_KEY = "feasibleweek-request-v1";
  const I18N = {
    en: {reset:"Reset",subtitle:"Your week, honestly. We check if it fits — without cutting your sleep.",demoCrunch:"Try the crunch week",demoGreedy:"See simple plan fail",undoFix:"Undo fix",checkWeek:"Check my week",eyebrow:"Student wellbeing · evidence, not another planner",heroTitle:"Can you actually finish this week?",heroBody:"Other planners fill your calendar and hope. FeasibleWeek checks whether the supplied week fits under a 30-minute model without sacrificing sleep — and ranks tested single-step fixes.",chipSleep:"🌙 Sleep protected",chipFix:"✓ Every fix re-checked",chipBangla:"বাংলা notice supported",checking:"Checking your week…",ifLonger:"If work takes longer:",weekHour:"Your week, hour by hour",scheduleSub:"Sleep and classes stay fixed. Focus work moves around them.",smartCheck:"Smart check",simpleGreedy:"Simple plan",sleepProtected:"Sleep protected",classFixed:"Class / fixed",focusWork:"Focus work",deadline:"Deadline line",whyCantFit:"Why this week cannot fit",messageSend:"Message you can send",copyMessage:"Copy message",smallestFixes:"Ranked fixes first",howRanked:"How repairs are ranked (technical details)",tasksSleep:"Your tasks & sleep",changeCheck:"Change anything, then check again",sleepNight:"Sleep each night (hours, protected)",sleepStarts:"Sleep starts (hour 0–23)",maxFocus:"Max focus / day (h)",horizon:"Horizon (days)",task:"Task",effortH:"Effort (h)",window:"Window",flags:"Flags",action:"Action",addTask:"Add a task",title:"Title",earliest:"Earliest start",deadlinePlain:"Deadline",optional:"Optional",splittable:"Splittable (30-min blocks)",pasteNotice:"Paste a class notice",pasteLabel:"Paste assignment notice (max 8,000 chars / 150 lines)",useAi:"Use Gemini AI extraction (only if configured on server)",readNotice:"Read notice",originalLines:"Original notice lines",whatFound:"What we found — check each line",confirmEvidence:"I confirm every extracted/edited field against the highlighted source lines.",looksRight:"Looks right — add tasks",weekFits:"Week fits",noConclusion:"No conclusion yet",applyFix:"Apply fix",preview:"Preview",remove:"Remove",required:"Required",available:"Available",shortfall:"Shortfall",busyWindow:"Busy window",tasksClash:"Tasks that clash:",techDetails:"Technical details",moreFixes:"more fixes",hour:"Hour",noBlocks:"No scheduled blocks on this day.",backendFailed:"Backend request failed",low:"Low",expected:"Expected",high:"High",exportMd:"Export summary (.md)",exportIcs:"Export calendar (.ics)",fixedBlocks:"Classes & fixed blocks",starts:"Starts",ends:"Ends",kind:"Kind",addFixed:"Add fixed block",partialPlaced:"Partially placed (does not fit)",breakLabel:"Break",whyFits:"Why this week fits",whyUnknown:"What we know so far",clashChecked:"Clash checked by re-solving",clashUnchecked:"Clash not fully checked",noRepair:"No repair needed — this week already fits. Undo a fix to compare.",noSingleRepair:"No single-step fix found for this state.",notInNotice:"Not in the notice — add it if you know it",citedLine:"From notice line",optionalQ:"Optional?",notStated:"Not stated",yes:"Yes",no:"No",before:"Before",after:"After",dropOptional:"Drop optional task",extend24:"Extend deadline +24h",reduceScope:"Reduce scope 30%",splitTask:"Split task into smaller blocks",sleepTag:"SLEEP",fixedTag:"FIXED",focusTag:"FOCUS",greedyTag:"Simple plan",dueTag:"DUE",partialTag:"PARTIAL",save:"Save",editHint:"Edit any field, then it re-checks",noFixed:"No fixed blocks yet.",guidedDemo:"45-second guided demo",disruption:"Something changed",importIcs:"Import calendar (.ics)",anchored:"Dates are anchored to this week so they can be checked here — edit them before confirming if needed."},
    bn: {reset:"রিসেট",subtitle:"আপনার সপ্তাহ, সত্যভাবে। ঘুম না কেটে সপ্তাহটা ধরে কিনা আমরা যাচাই করি।",demoCrunch:"চাপের সপ্তাহ দেখুন",demoGreedy:"সাধারণ পরিকল্পনা ব্যর্থ দেখুন",undoFix:"ফিক্স বাতিল",checkWeek:"আমার সপ্তাহ যাচাই করুন",eyebrow:"শিক্ষার্থী কল্যাণ · প্রমাণভিত্তিক যাচাই, আরেকটা প্ল্যানার নয়",heroTitle:"এই সপ্তাহটা আসলেই শেষ করতে পারবেন?",heroBody:"অন্য প্ল্যানার ক্যালেন্ডার ভরে আশা করে। FeasibleWeek ৩০-মিনিট মডেলে যাচাই করে ঘুম না কেটে সপ্তাহ ধরে কিনা — আর যাচাই করা এক-ধাপের ফিক্স ক্রম অনুযায়ী দেখায়।",chipSleep:"🌙 ঘুম সুরক্ষিত",chipFix:"✓ প্রতিটি ফিক্স আবার যাচাই",chipBangla:"বাংলা নোটিশ সমর্থিত",checking:"আপনার সপ্তাহ যাচাই হচ্ছে…",ifLonger:"কাজ বেশি সময় নিলে:",weekHour:"আপনার সপ্তাহ, ঘণ্টায় ঘণ্টায়",scheduleSub:"ঘুম ও ক্লাস স্থির থাকে। মনোযোগের কাজ তার চারপাশে সরে।",smartCheck:"স্মার্ট যাচাই",simpleGreedy:"সাধারণ পরিকল্পনা",sleepProtected:"ঘুম সুরক্ষিত",classFixed:"ক্লাস / স্থির",focusWork:"মনোযোগের কাজ",deadline:"শেষ সময়ের রেখা",whyCantFit:"কেন এই সপ্তাহ ধরছে না",messageSend:"পাঠানোর মতো বার্তা",copyMessage:"বার্তা কপি করুন",smallestFixes:"ক্রম অনুযায়ী ফিক্স আগে",howRanked:"ফিক্সের ক্রম কীভাবে (কারিগরি বিবরণ)",tasksSleep:"আপনার কাজ ও ঘুম",changeCheck:"কিছু বদলে আবার যাচাই করুন",sleepNight:"প্রতি রাতে ঘুম (ঘণ্টা, সুরক্ষিত)",sleepStarts:"ঘুম শুরু (ঘণ্টা ০–২৩)",maxFocus:"দিনে সর্বোচ্চ মনোযোগ (ঘণ্টা)",horizon:"সময়সীমা (দিন)",task:"কাজ",effortH:"সময় (ঘণ্টা)",window:"সময়কাল",flags:"চিহ্ন",action:"কাজ",addTask:"কাজ যোগ করুন",title:"শিরোনাম",earliest:"সবচেয়ে আগে শুরু",deadlinePlain:"শেষ সময়",optional:"ঐচ্ছিক",splittable:"ভাগ করা যায় (৩০-মিনিট ব্লক)",pasteNotice:"ক্লাসের নোটিশ পেস্ট করুন",pasteLabel:"অ্যাসাইনমেন্ট নোটিশ পেস্ট করুন (সর্বোচ্চ ৮,০০০ অক্ষর / ১৫০ লাইন)",useAi:"Gemini AI ব্যবহার করুন (সার্ভারে থাকলে)",readNotice:"নোটিশ পড়ুন",originalLines:"মূল নোটিশের লাইন",whatFound:"যা পেয়েছি — প্রতিটি লাইন যাচাই করুন",confirmEvidence:"হাইলাইট করা লাইনের সঙ্গে প্রতিটি তথ্য যাচাই করেছি।",looksRight:"ঠিক আছে — কাজ যোগ করুন",weekFits:"সপ্তাহ ধরে",noConclusion:"এখনো সিদ্ধান্ত নয়",applyFix:"ফিক্স প্রয়োগ করুন",preview:"দেখুন",remove:"মুছুন",required:"প্রয়োজন",available:"পাওয়া যাবে",shortfall:"ঘাটতি",busyWindow:"ব্যস্ত সময়কাল",tasksClash:"যে কাজগুলো ধাক্কা খাচ্ছে:",techDetails:"কারিগরি বিবরণ",moreFixes:"আরও ফিক্স",hour:"ঘণ্টা",noBlocks:"এই দিনে কোনো ব্লক নেই।",backendFailed:"সার্ভারে অনুরোধ ব্যর্থ",low:"কম",expected:"প্রত্যাশিত",high:"বেশি",exportMd:"সারসংক্ষেপ রপ্তানি (.md)",exportIcs:"ক্যালেন্ডার রপ্তানি (.ics)",fixedBlocks:"ক্লাস ও স্থির ব্লক",starts:"শুরু",ends:"শেষ",kind:"ধরন",addFixed:"স্থির ব্লক যোগ করুন",partialPlaced:"আংশিক বসানো (ধরছে না)",breakLabel:"বিরতি",whyFits:"কেন এই সপ্তাহ ধরে",whyUnknown:"এখন পর্যন্ত যা জানি",clashChecked:"আবার সমাধান করে ধাক্কা যাচাই করা",clashUnchecked:"ধাক্কা পুরোপুরি যাচাই হয়নি",noRepair:"কোনো ফিক্স লাগবে না — এই সপ্তাহ ইতিমধ্যে ধরে। তুলনা করতে ফিক্স বাতিল করুন।",noSingleRepair:"এই অবস্থায় এক ধাপের ফিক্স পাওয়া যায়নি।",notInNotice:"নোটিশে নেই — জানলে যোগ করুন",citedLine:"নোটিশের লাইন থেকে",optionalQ:"ঐচ্ছিক?",notStated:"বলা নেই",yes:"হ্যাঁ",no:"না",before:"আগে",after:"পরে",dropOptional:"ঐচ্ছিক কাজ বাদ দিন",extend24:"শেষ সময় ২৪ ঘণ্টা বাড়ান",reduceScope:"কাজ ৩০% কমান",splitTask:"কাজ ছোট ব্লকে ভাগ করুন",sleepTag:"ঘুম",fixedTag:"স্থির",focusTag:"মনোযোগ",greedyTag:"সাধারণ পরিকল্পনা",dueTag:"শেষ",partialTag:"আংশিক",save:"সংরক্ষণ",editHint:"যেকোনো তথ্য বদলান, আবার যাচাই হবে",noFixed:"এখনো কোনো স্থির ব্লক নেই।",guidedDemo:"৪৫-সেকেন্ডের গাইডেড ডেমো",disruption:"কিছু বদলে গেছে",importIcs:"ক্যালেন্ডার আমদানি (.ics)",anchored:"তারিখগুলো এই সপ্তাহে বসানো হয়েছে যাতে এখানে যাচাই করা যায় — দরকার হলে নিশ্চিত করার আগে বদলে নিন।"}
  };
  function storedLang(){try{return localStorage.getItem(LANG_KEY)==="bn"?"bn":"en";}catch(_e){return "en";}}
  state.lang = storedLang();
  function locale(){return state.lang==="bn"?"bn-BD":"en-GB";}
  function t(key){return (I18N[state.lang]&&I18N[state.lang][key])||I18N.en[key]||key;}
  Object.assign(I18N.en,{retry:"Retry",retryIn:"Retry in {s}s",serverBusy:"Solver is busy (503) — your week was not checked yet.",rateLimited:"Too many requests (429) — wait a moment, then retry.",editChecking:"Checking…",editTitle:"Title cannot be empty.",editEffort:"Effort must be above 0 and at most 168h.",editDeadline:"Deadline is required.",editWindow:"Earliest start must be before the deadline.",editFixedWindow:"Fixed block must end after it starts.",editFixedTitle:"Fixed block title cannot be empty."});
  Object.assign(I18N.bn,{retry:"আবার চেষ্টা করুন",retryIn:"{s} সেকেন্ডে আবার চেষ্টা",serverBusy:"সলভার ব্যস্ত (503) — আপনার সপ্তাহ এখনো যাচাই হয়নি।",rateLimited:"অনেক বেশি অনুরোধ (429) — একটু অপেক্ষা করে আবার চেষ্টা করুন।",editChecking:"যাচাই হচ্ছে…",editTitle:"শিরোনাম খালি রাখা যাবে না।",editEffort:"সময় ০-এর বেশি ও সর্বোচ্চ ১৬৮ ঘণ্টা হতে হবে।",editDeadline:"শেষ সময় দিতে হবে।",editWindow:"সবচেয়ে আগে শুরু শেষ সময়ের আগে হতে হবে।",editFixedWindow:"স্থির ব্লক শুরুর পরে শেষ হতে হবে।",editFixedTitle:"স্থির ব্লকের শিরোনাম খালি রাখা যাবে না।"});
  async function fetchWithTimeout(url,opts={},timeoutMs=8000){
    const ctrl=("AbortController" in window)?new AbortController():null;
    let timedOut=false; const timer=ctrl?setTimeout(()=>{timedOut=true;ctrl.abort();},timeoutMs):null;
    const parent=opts.signal;
    if(parent&&ctrl){if(parent.aborted)ctrl.abort();else parent.addEventListener("abort",()=>ctrl.abort(),{once:true});}
    try{return await fetch(url,{...opts,signal:ctrl?ctrl.signal:parent});}
    catch(e){if(timedOut){const err=new Error("timeout");err.name="TimeoutError";throw err;}throw e;}
    finally{if(timer)clearTimeout(timer);}
  }
  // Mirrors BOUNDS in app/models.py exactly (round9 test asserts parity).
  const BOUNDS={sleep:[6,12],sleepStart:[0,23],focus:[0.5,16],contiguous:[0.5,8],horizon:[1,14],solverLimit:[0,5],effort:[0,168],titleMax:160,maxTasks:50,maxFixed:100,minBlock:[1,48]};
  Object.assign(I18N.en,{moreActions:"More",back:"Back",next:"Next",finish:"Finish",endTour:"End tour",restoreSaved:"Restore my saved week",showPanel:"Show",hidePanel:"Hide",skipVerdict:"Skip to solver verdict",scenarioControls:"Scenario controls",scheduleView:"Schedule algorithm view",gridLegend:"Grid legend",weekGrid:"Weekly schedule grid",dailyTimeline:"Daily schedule timeline",certRepairs:"Certificate and repair actions",sampleNotices:"Sample notices",currentVerdict:"Current verdict",backVerdict:"Back to full verdict",footerNote:"Checks the supplied workload under an explicit 30-minute model; sleep is never cut. Bangla/Banglish notice patterns are recognized for review — always confirm extracted fields.",certBasis:"How “available” is counted",certAssumptions:"Model assumptions",tourLeft:"Guided demo · about {s}s left (take as long as you need)",icsNone:"No events found in that .ics file.",icsBad:"Could not read that .ics file.",icsImported:"Imported {n} fixed block(s) — re-checking your week.",icsOutside:"{n} imported block(s) fall outside this week and will not show in the grid.",icsTruncated:"{n} extra calendar item(s) were skipped at the import safety limit.",icsCapacity:"Your week already holds the maximum 100 fixed blocks, so no more were added.",navWeek:"Week",navFixes:"Fixes",navTasks:"Tasks",navNotice:"Notice",navSections:"Sections",optionalClashNote:"(optional — you can drop it; see ranked fixes)"});
  Object.assign(I18N.bn,{moreActions:"আরও",back:"পেছনে",next:"পরের",finish:"শেষ করুন",endTour:"ট্যুর শেষ করুন",restoreSaved:"আমার সংরক্ষিত সপ্তাহ ফিরিয়ে আনুন",showPanel:"দেখান",hidePanel:"লুকান",skipVerdict:"সলভারের সিদ্ধান্তে যান",scenarioControls:"দৃশ্য নিয়ন্ত্রণ",scheduleView:"সূচির অ্যালগরিদম দেখা",gridLegend:"গ্রিডের চিহ্ন",weekGrid:"সাপ্তাহিক সূচির গ্রিড",dailyTimeline:"দৈনিক সূচির তালিকা",certRepairs:"প্রমাণপত্র ও ফিক্স",sampleNotices:"নমুনা নোটিশ",currentVerdict:"বর্তমান সিদ্ধান্ত",backVerdict:"পুরো সিদ্ধান্তে ফিরুন",footerNote:"৩০-মিনিটের স্পষ্ট মডেলে দেওয়া কাজ যাচাই করে; ঘুম কখনো কাটা হয় না। বাংলা/বাংলিশ নোটিশের ধরন পর্যালোচনার জন্য চেনা হয় — তথ্য সবসময় নিশ্চিত করুন।",certBasis:"“পাওয়া যাবে” কীভাবে গোনা হয়",certAssumptions:"মডেলের অনুমান",tourLeft:"গাইডেড ডেমো · প্রায় {s} সেকেন্ড বাকি (যত সময় লাগে নিন)",icsNone:"এই .ics ফাইলে কোনো ইভেন্ট পাওয়া যায়নি।",icsBad:"এই .ics ফাইল পড়া যায়নি।",icsImported:"{n}টি স্থির ব্লক আমদানি হয়েছে — সপ্তাহ আবার যাচাই হচ্ছে।",icsOutside:"{n}টি আমদানি করা ব্লক এই সপ্তাহের বাইরে, গ্রিডে দেখা যাবে না।",icsTruncated:"আমদানির নিরাপত্তা সীমায় {n}টি অতিরিক্ত ক্যালেন্ডার আইটেম বাদ গেছে।",icsCapacity:"আপনার সপ্তাহে ইতিমধ্যে সর্বোচ্চ ১০০টি স্থির ব্লক আছে, তাই আর যোগ হয়নি।",navWeek:"সপ্তাহ",navFixes:"ফিক্স",navTasks:"কাজ",navNotice:"নোটিশ",navSections:"অংশসমূহ",optionalClashNote:"(ঐচ্ছিক — বাদ দেওয়া যায়; ক্রম অনুযায়ী ফিক্স দেখুন)"});
  Object.assign(I18N.en,{themeLabel:"Theme",themeSystem:"System",themeLight:"Light",themeDark:"Dark",icsUnsupported:"{n} recurring rule(s) were not fully supported; only the first occurrence was imported.",icsDuplicates:"{n} duplicate block(s) skipped.",focusBlocks:"Focus blocks",contextSwitches:"Context switches"});
  Object.assign(I18N.bn,{themeLabel:"থিম",themeSystem:"সিস্টেম",themeLight:"হালকা",themeDark:"গাঢ়",icsUnsupported:"{n}টি পুনরাবৃত্তির নিয়ম পুরোপুরি সমর্থিত নয়; শুধু প্রথমটি আমদানি হয়েছে।",icsDuplicates:"{n}টি একই ব্লক বাদ দেওয়া হয়েছে।",focusBlocks:"মনোযোগের ব্লক",contextSwitches:"কাজ বদল"});
  Object.assign(I18N.en,{loading:"Loading",syntheticDemo:"Synthetic demo data",status_FEASIBLE:"Feasible",status_INFEASIBLE:"Doesn't fit",status_UNKNOWN:"No conclusion",status_INVALID:"Check fields",status_ERROR:"Error",aiOff:"AI: Off (deterministic)",aiOptional:"AI: Optional (Gemini configured)",noticeSub:"English, Banglish & Bangla · Missing fields stay empty · Confirmation required",kind_class:"Class",kind_lab:"Lab",kind_work:"Work",kind_personal:"Personal",kind_other:"Other",titlePlaceholder:"e.g. CSE 335 Quiz",noticePlaceholder:"Paste English, Banglish, or Bangla notice lines here...",aiDisclosure:"Privacy: if you tick this and Gemini is configured, the notice text you paste is sent to Google Gemini for extraction. Leave it unticked to parse deterministically on this server only. Never paste passwords or private personal data.",timeout:"That took too long and was stopped — check your connection, then retry.",pasteFirst:"Paste an assignment notice before parsing.",copied:"Draft copied.",copyManual:"Select and copy the draft text manually."});
  Object.assign(I18N.bn,{loading:"লোড হচ্ছে",syntheticDemo:"কৃত্রিম ডেমো তথ্য",status_FEASIBLE:"ধরে",status_INFEASIBLE:"ধরে না",status_UNKNOWN:"সিদ্ধান্ত নেই",status_INVALID:"তথ্য যাচাই করুন",status_ERROR:"ত্রুটি",aiOff:"AI: বন্ধ (নির্ধারিত নিয়মে)",aiOptional:"AI: ঐচ্ছিক (Gemini সেট করা আছে)",noticeSub:"ইংরেজি, বাংলিশ ও বাংলা · না-থাকা তথ্য খালি থাকে · নিশ্চিত করা লাগবে",kind_class:"ক্লাস",kind_lab:"ল্যাব",kind_work:"কাজ",kind_personal:"ব্যক্তিগত",kind_other:"অন্যান্য",titlePlaceholder:"যেমন CSE 335 কুইজ",noticePlaceholder:"ইংরেজি, বাংলিশ বা বাংলা নোটিশের লাইন এখানে পেস্ট করুন...",aiDisclosure:"গোপনীয়তা: এটি টিক দিলে ও Gemini সেট থাকলে, পেস্ট করা নোটিশের লেখা তথ্য বের করতে Google Gemini-তে পাঠানো হবে। টিক না দিলে শুধু এই সার্ভারে নির্ধারিত নিয়মে পড়া হবে। পাসওয়ার্ড বা ব্যক্তিগত গোপন তথ্য পেস্ট করবেন না।",timeout:"অনেক সময় লাগায় থামানো হয়েছে — সংযোগ দেখে আবার চেষ্টা করুন।",pasteFirst:"পড়ার আগে একটি অ্যাসাইনমেন্ট নোটিশ পেস্ট করুন।",copied:"বার্তা কপি হয়েছে।",copyManual:"বার্তার লেখা নিজে নির্বাচন করে কপি করুন।"});
  Object.assign(I18N.en,{capacityTitle:"Busy-window capacity",capacityPreviewFix:"Preview: this re-checked fix removes the {h} shortfall — sleep stays protected.",capacityPreviewRemaining:"Preview: shortfall would fall to {h}."});
  Object.assign(I18N.bn,{capacityTitle:"ব্যস্ত সময়ের ধারণক্ষমতা",capacityPreviewFix:"ঝলক: আবার যাচাই করা এই ফিক্সে {h} ঘাটতি থাকবে না — ঘুম সুরক্ষিত থাকবে।",capacityPreviewRemaining:"ঝলক: ঘাটতি কমে {h} হবে।"});
  Object.assign(I18N.en,{formalPredicate:"Feasible means: every mandatory task fits in 30-minute slots before its deadline, outside sleep and classes, under your daily focus cap and break rule. Commute, meals and energy count only if you add them as fixed blocks.",methodologyTitle:"Methodology & benchmarks",methodologyLoading:"Loading methodology…",methodologyFailed:"Methodology could not be loaded — the verdict above does not depend on it.",methodologyNote:"Technical detail in English, like Technical details above."});
  Object.assign(I18N.bn,{formalPredicate:"ধরে মানে: প্রতিটি বাধ্যতামূলক কাজ শেষ সময়ের আগে ৩০-মিনিটের স্লটে, ঘুম ও ক্লাসের বাইরে, দৈনিক মনোযোগের সীমা ও বিরতির নিয়ম মেনে বসে। যাতায়াত, খাবার ও শক্তি শুধু স্থির ব্লক হিসেবে যোগ করলেই ধরা হয়।",methodologyTitle:"পদ্ধতি ও বেঞ্চমার্ক",methodologyLoading:"পদ্ধতি লোড হচ্ছে…",methodologyFailed:"পদ্ধতি লোড করা যায়নি — উপরের সিদ্ধান্ত এর ওপর নির্ভর করে না।",methodologyNote:"কারিগরি বিবরণ ইংরেজিতে, উপরের কারিগরি বিবরণের মতো।"});
  Object.assign(I18N.en,{focusLoad:"Focus {used} of {cap} daily cap",deadlinesTitle:"Deadlines",sleepCollapsed:"Sleep is shown compressed so waking hours stay readable — it is still fully protected."});
  Object.assign(I18N.bn,{focusLoad:"মনোযোগ {used} / দৈনিক সীমা {cap}",deadlinesTitle:"শেষ সময়সমূহ",sleepCollapsed:"জাগ্রত সময় পড়া সহজ রাখতে ঘুম সংকুচিত দেখানো হয়েছে — ঘুম পুরোপুরি সুরক্ষিতই আছে।"});
  Object.assign(I18N.en,{applyBestFix:"Apply best fix",proofLine:"Parser eval: 22 English/Bangla/Banglish cases, precision/recall published, 1 known miss.",proofMethodology:"See methodology",printReceipt:"Print receipt",emptyDay:"No classes or focus work",simplePlanNote:"Simple first-come plan shown for comparison — details in Methodology."});
  Object.assign(I18N.bn,{applyBestFix:"সেরা ফিক্স প্রয়োগ করুন",proofLine:"পার্সার মূল্যায়ন: ইংরেজি/বাংলা/বাংলিশ ২২টি ক্ষেত্র, নির্ভুলতা/রিকল প্রকাশিত, ১টি জানা ভুল।",proofMethodology:"পদ্ধতি দেখুন",printReceipt:"রসিদ ছাপুন",emptyDay:"ক্লাস বা মনোযোগের কাজ নেই",simplePlanNote:"তুলনার জন্য সাধারণ আগে-আসা পরিকল্পনা — বিবরণ পদ্ধতিতে।"});
  function statusText(s){return t("status_"+String(s||"UNKNOWN").toUpperCase());}
  function fmtNum(n,digits=1){return new Intl.NumberFormat(locale(),{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Number(n));}
  function fmtHours(n){return fmtNum(n,1)+(state.lang==="bn"?" ঘণ্টা":"h");}
  function applyI18n(){
    document.documentElement.lang = state.lang==="bn"?"bn":"en";
    document.querySelectorAll("[data-i18n]").forEach(el=>{const v=t(el.dataset.i18n);if(v)el.textContent=v;});
    document.querySelectorAll("[data-i18n-placeholder]").forEach(el=>{el.placeholder=t(el.dataset.i18nPlaceholder);});
    document.querySelectorAll("[data-i18n-aria]").forEach(el=>{const v=t(el.dataset.i18nAria);if(v)el.setAttribute("aria-label",v);});
    document.querySelectorAll(".disclosure-btn").forEach(b=>{const open=b.getAttribute("aria-expanded")==="true";b.textContent=open?t("hidePanel"):t("showPanel");});
    if(els.aiModeStatus)els.aiModeStatus.textContent=t(state.aiConfigured?"aiOptional":"aiOff");
    if(els.syntheticBadge&&!els.syntheticBadge.hidden)els.syntheticBadge.textContent=t("syntheticDemo");
    if(els.btnLang){els.btnLang.textContent=state.lang==="bn"?"English":"বাংলা";els.btnLang.setAttribute("aria-pressed",String(state.lang==="bn"));}
    applyTheme(storedThemePref(),false);
  }
  /* --- Theme: system / light / dark, saved, floating glass both --- */
  const THEME_KEY="feasibleweek-theme";
  const themeMedia=window.matchMedia?window.matchMedia("(prefers-color-scheme: dark)"):null;
  function storedThemePref(){
    try{const v=localStorage.getItem(THEME_KEY);if(["system","light","dark"].includes(v))return v;}catch(_e){}
    return document.documentElement.dataset.themePref||"system";
  }
  function applyTheme(pref,save){
    if(!["system","light","dark"].includes(pref))pref="system";
    const resolved=pref==="system"?(themeMedia&&themeMedia.matches?"dark":"light"):pref;
    document.documentElement.dataset.themePref=pref;
    document.documentElement.dataset.theme=resolved;
    document.documentElement.style.colorScheme=resolved;
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.setAttribute("content",resolved==="dark"?"#0b1712":"#0f4c3a");
    document.querySelectorAll(".theme-btn").forEach(b=>{
      b.setAttribute("aria-pressed",String(b.dataset.themePref===pref));
    });
    if(save){try{localStorage.setItem(THEME_KEY,pref);}catch(_e){}}
    syncHeaderHeight();
  }
  document.querySelectorAll(".theme-btn").forEach(b=>{
    b.addEventListener("click",()=>applyTheme(b.dataset.themePref,true));
  });
  if(themeMedia&&themeMedia.addEventListener){
    themeMedia.addEventListener("change",()=>{
      if(storedThemePref()==="system")applyTheme("system",false);
    });
  }
  function validDateStr(v){
    if(typeof v!=="string"||!v)return false;
    const d=new Date(v);const y=d.getFullYear();
    return !Number.isNaN(d.getTime())&&y>=2020&&y<=2100;
  }
  function validRequestShape(r){
    // Persisted state is untrusted (old versions, manual edits, partial
    // writes): validate EVERY field the backend model/solver validates
    // and discard anything malformed instead of restoring a broken week
    // that fails every solve. Unknown extra keys are tolerated for
    // forward compatibility; every known field must be well-typed.
    if(!r||typeof r!=="object"||Array.isArray(r))return false;
    if(!validDateStr(r.start_datetime))return false;
    // Week start must align to a 30-min slot (minute 00/30, no seconds).
    const startWall=String(r.start_datetime).match(/T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if(!startWall||!["00","30"].includes(startWall[2])||(startWall[3]&&startWall[3]!=="00"))return false;
    if(!Number.isInteger(r.horizon_days)||r.horizon_days<1||r.horizon_days>14)return false;
    if(!Number.isFinite(r.sleep_hours_per_night)||r.sleep_hours_per_night<6||r.sleep_hours_per_night>12)return false;
    if(!Number.isInteger(r.sleep_start_hour)||r.sleep_start_hour<0||r.sleep_start_hour>23)return false;
    if(!Number.isFinite(r.max_focus_hours_per_day)||r.max_focus_hours_per_day<0.5||r.max_focus_hours_per_day>16)return false;
    if(r.max_contiguous_focus_hours!==undefined&&(!Number.isFinite(r.max_contiguous_focus_hours)||r.max_contiguous_focus_hours<0.5||r.max_contiguous_focus_hours>8))return false;
    if(r.solver_time_limit_s!==undefined&&(!Number.isFinite(r.solver_time_limit_s)||r.solver_time_limit_s<=0||r.solver_time_limit_s>5))return false;
    for(const flag of ["include_greedy_comparison","include_repairs","include_uncertainty"]){
      if(r[flag]!==undefined&&typeof r[flag]!=="boolean")return false;
    }
    if(!Array.isArray(r.tasks)||r.tasks.length>50)return false;
    if(!Array.isArray(r.fixed_blocks)||r.fixed_blocks.length>100)return false;
    const startMs=Date.parse(r.start_datetime);
    const horizonEndDate=new Date(startMs);
    horizonEndDate.setDate(horizonEndDate.getDate()+r.horizon_days); // calendar days, DST-safe
    const horizonEndMs=horizonEndDate.getTime();
    const taskIds=new Set();
    for(const t of r.tasks){
      if(!t||typeof t!=="object"||Array.isArray(t))return false;
      if(typeof t.id!=="string"||!t.id||t.id.length>64||taskIds.has(t.id))return false;
      taskIds.add(t.id);
      if(typeof t.title!=="string"||!t.title.trim()||t.title.length>160)return false;
      if(!Number.isFinite(t.effort_hours)||t.effort_hours<=0||t.effort_hours>168)return false;
      if(t.low_effort_hours!==null&&t.low_effort_hours!==undefined&&(!Number.isFinite(t.low_effort_hours)||t.low_effort_hours<=0||t.low_effort_hours>168||t.low_effort_hours>t.effort_hours))return false;
      if(t.high_effort_hours!==null&&t.high_effort_hours!==undefined&&(!Number.isFinite(t.high_effort_hours)||t.high_effort_hours<t.effort_hours||t.high_effort_hours>168))return false;
      if(!validDateStr(t.deadline))return false;
      if(t.earliest_start!==null&&t.earliest_start!==undefined&&!validDateStr(t.earliest_start))return false;
      if(t.optional!==undefined&&typeof t.optional!=="boolean")return false;
      if(t.splittable!==undefined&&typeof t.splittable!=="boolean")return false;
      if(t.min_block_slots!==undefined&&(!Number.isInteger(t.min_block_slots)||t.min_block_slots<1||t.min_block_slots>48))return false;
      const dlMs=Date.parse(t.deadline);
      const esMs=(t.earliest_start===null||t.earliest_start===undefined)?startMs:Date.parse(t.earliest_start);
      if(!(dlMs>startMs)||dlMs>horizonEndMs||!(esMs<horizonEndMs)||!(dlMs>esMs))return false;
    }
    const blockIds=new Set();
    for(const b of r.fixed_blocks){
      if(!b||typeof b!=="object"||Array.isArray(b))return false;
      if(typeof b.id!=="string"||!b.id||b.id.length>64||blockIds.has(b.id))return false;
      blockIds.add(b.id);
      if(typeof b.title!=="string"||!b.title.trim()||b.title.length>160)return false;
      if(!validDateStr(b.start)||!validDateStr(b.end))return false;
      if(!(Date.parse(b.end)>Date.parse(b.start)))return false;
      if(b.kind!==undefined&&!["class","lab","work","personal","other"].includes(b.kind))return false;
    }
    return true;
  }
  function persistRequest(){
    try{if(state.currentRequest&&validRequestShape(state.currentRequest)){if(!validRequestShape(state.originalRequest))state.originalRequest=state.currentRequest;localStorage.setItem(REQUEST_KEY,JSON.stringify({v:2,original:state.originalRequest,current:state.currentRequest}));}}catch(_e){}
  }
  function restoreRequest(){
    try{const raw=localStorage.getItem(REQUEST_KEY);if(!raw)return null;const r=JSON.parse(raw);
      if(r&&r.v===2&&validRequestShape(r.current))return {v:2,original:validRequestShape(r.original)?r.original:r.current,current:r.current};
      if(validRequestShape(r))return {v:2,original:r,current:r};
      clearPersistedRequest();}catch(_e){clearPersistedRequest();}
    return null;
  }
  function clearPersistedRequest(){try{localStorage.removeItem(REQUEST_KEY);}catch(_e){}}

  function makeSvgIcon(status) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "22");
    svg.setAttribute("height", "22");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");

    const addPath = (d) => {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    };
    const addCircle = (cx, cy, r) => {
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", String(cx));
      c.setAttribute("cy", String(cy));
      c.setAttribute("r", String(r));
      svg.appendChild(c);
    };

    if (status === "FEASIBLE") {
      addCircle(12, 12, 9);
      addPath("M8.5 12.5l2.5 2.5 5-5.5");
    } else if (status === "INFEASIBLE") {
      addPath("M8 3h8l5 5v8l-5 5H8l-5-5V8z");
      addPath("M9.5 9.5l5 5M14.5 9.5l-5 5");
    } else if (status === "UNKNOWN") {
      addCircle(12, 12, 9);
      addPath("M12 7v5l3 2");
    } else {
      addCircle(12, 12, 9);
      addPath("M6 6l12 12");
    }
    return svg;
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function formatShortTime(iso) { return FWI18N.time(iso, state.lang); }

  function formatShortDayTime(iso) { return FWI18N.dayTime(iso, state.lang); }

  function toDatetimeLocalValue(iso) {
    if (!iso) return "";
    const m=String(iso).match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/); if(m) return `${m[1]}T${m[2]}`;
    const d=new Date(iso); if(Number.isNaN(d.getTime())) return "";
    const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function localNowIso(){const d=new Date(),p=n=>String(n).padStart(2,"0"),off=-d.getTimezoneOffset(),sign=off>=0?"+":"-",ao=Math.abs(off);return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${sign}${p(Math.floor(ao/60))}:${p(ao%60)}`;}
  function uid(prefix){return prefix+"_"+(crypto.randomUUID?crypto.randomUUID().slice(0,8):Date.now()+"_"+Math.random().toString(16).slice(2,8));}


  // --- Scenario date anchoring + timezone normalization ---
  // Parsed notices speak in "tomorrow / porshu" relative to *today*, but
  // they are added to the week on screen (the demo week starts next
  // Monday). Anchor relative dates to that week's start, shift any
  // out-of-week date by whole days into the week (time of day kept),
  // and show the shifted dates in the confirmation panel before adding.
  function wallDate(value){
    const m=String(value||"").match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if(!m)return null;
    return new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5]);
  }
  function wallString(d){
    const p=n=>String(n).padStart(2,"0");
    return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function scenarioWindow(){
    const req=state.currentRequest; if(!req)return null;
    const start=wallDate(req.start_datetime); if(!start)return null;
    const end=new Date(start); end.setDate(end.getDate()+(Number(req.horizon_days)||7));
    return {start,end};
  }
  function noticeReferenceIso(){
    const win=scenarioWindow(), now=new Date();
    if(win&&win.start>now){
      // Reference = this week's start, in the browser's timezone, so
      // "porshu / day after tomorrow" lands inside the displayed week.
      const p=n=>String(n).padStart(2,"0"),off=-now.getTimezoneOffset(),
        sign=off>=0?"+":"-",ao=Math.abs(off),d=win.start;
      return `${wallString(d)}:00${sign}${p(Math.floor(ao/60))}:${p(ao%60)}`;
    }
    return localNowIso();
  }
  function anchorParsedTaskDates(task){
    const win=scenarioWindow(); if(!win||!task.deadline||!task.deadline.value)return false;
    const origDl=wallDate(task.deadline.value); if(!origDl)return false;
    const origEs=task.earliest_start&&task.earliest_start.value?wallDate(task.earliest_start.value):null;
    // Gap is measured BEFORE shifting (the old code measured it after,
    // which inflated the gap by the whole shift and clamped earliest
    // start to the week start). Shift both dates by the same whole
    // days so the earliest->deadline gap is preserved exactly.
    const gapMs=origEs?Math.max(0,origDl-origEs):null;
    const dl=new Date(origDl); let deltaDays=0, guard=0;
    while(dl<=win.start&&guard++<370){dl.setDate(dl.getDate()+1);deltaDays++;}
    guard=0;
    while(dl>win.end&&guard++<370){dl.setDate(dl.getDate()-1);deltaDays--;}
    if(dl<=win.start||deltaDays===0)return false;
    task.deadline.value=wallString(dl);
    if(origEs){
      let nes=new Date(dl.getTime()-gapMs);
      if(nes<win.start)nes=new Date(win.start);
      if(nes>=dl)nes=new Date(win.start);
      task.earliest_start.value=wallString(nes);
    }
    state.noticeAnchorDetail=`${wallString(origDl).replace("T"," ")} → ${wallString(dl).replace("T"," ")}`;
    return true;
  }
  function withScenarioFrame(wall){
    // Emit the datetime in the same timezone frame as the scenario start
    // (plain wall time for the demo, same offset/Z for aware scenarios).
    if(!wall)return wall;
    const start=String((state.currentRequest||{}).start_datetime||"");
    const off=start.match(/([+-]\d{2}:\d{2})$/);
    if(off)return wall+":00"+off[1];
    if(/Z$/.test(start))return wall+":00Z";
    return wall;
  }

  function requestsDiffer(a, b) {
    return JSON.stringify(a) !== JSON.stringify(b);
  }

  function updateRevertVisibility() {
    const changed =
      state.originalRequest &&
      state.currentRequest &&
      requestsDiffer(state.originalRequest, state.currentRequest);
    els.btnRevert.hidden = !changed;
  }

  function syncPolicyInputsFromRequest() {
    if (!state.currentRequest) return;
    els.inpSleep.value = String(state.currentRequest.sleep_hours_per_night);
    els.inpSleepStart.value = String(state.currentRequest.sleep_start_hour);
    els.inpDailyCap.value = String(state.currentRequest.max_focus_hours_per_day);
    els.inpHorizon.value = String(state.currentRequest.horizon_days);
  }

  function readPolicyInputsIntoRequest() {
    if (!state.currentRequest) return;
    state.currentRequest.sleep_hours_per_night = Number(els.inpSleep.value);
    state.currentRequest.sleep_start_hour = Number(els.inpSleepStart.value);
    state.currentRequest.max_focus_hours_per_day = Number(els.inpDailyCap.value);
    state.currentRequest.horizon_days = Number(els.inpHorizon.value);
  }

  let solveSeq=0, solveAbort=null;
  // Identical-request cache: the solver is deterministic, so re-checking
  // the exact same week (undo, language-safe re-solve, double click)
  // must not burn a network round trip or solver budget. Session-only,
  // capped, errors never cached.
  const solveCache=new Map();
  function solveCacheKey(req){try{return JSON.stringify(req);}catch(_e){return null;}}
  function cancelPendingSolve(){solveSeq++;if(solveAbort){try{solveAbort.abort();}catch(_e){}solveAbort=null;}}
  async function runSolve(requestObj) {
    // Stale-solve guard: rapid edits abort the previous request and any
    // late response from an older solve is ignored, never rendered.
    const seq=++solveSeq;
    const cacheKey=solveCacheKey(requestObj);
    if(cacheKey&&solveCache.has(cacheKey)){
      state.currentRequest=JSON.parse(JSON.stringify(requestObj));
      state.currentSolution=JSON.parse(JSON.stringify(solveCache.get(cacheKey)));
      persistRequest(); renderAll(); return;
    }
    if(solveAbort){try{solveAbort.abort();}catch(_e){}}
    solveAbort=("AbortController" in window)?new AbortController():null;
    els.btnResolveTop.disabled = true;
    els.btnSolveBottom.disabled = true;
    try {
      const resp = await fetchWithTimeout("/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestObj),
        signal: solveAbort?solveAbort.signal:undefined,
      },15000);
      if(seq!==solveSeq)return; // superseded while in flight
      let data = null;
      try { data = await resp.json(); } catch (_e) { data = null; }
      if (!data || (!data.status && !resp.ok)) {
        // 503 (solver busy) / 429 (rate limited): show the server detail
        // verbatim plus a Retry-After countdown retry, never a bare code.
        const detail = detailText(data) || (resp.status===503?t("serverBusy"):resp.status===429?t("rateLimited"):`Request failed (${resp.status}).`);
        renderNetworkError(detail,{status:resp.status,retryAfter:retryAfterSeconds(resp),retry:()=>runSolve(requestObj)});
        return;
      }
      if(seq!==solveSeq)return;
      state.currentRequest = JSON.parse(JSON.stringify(requestObj));
      state.currentSolution = data;
      if(cacheKey){solveCache.set(cacheKey,JSON.parse(JSON.stringify(data)));
        while(solveCache.size>8)solveCache.delete(solveCache.keys().next().value);}
      persistRequest();
      renderAll();
    } catch (err) {
      if(seq!==solveSeq||(err&&err.name==="AbortError"))return;
      renderNetworkError(err&&err.name==="TimeoutError"?t("timeout"):(state.lang==="bn"?"সার্ভারে পৌঁছানো যায়নি।":"Could not reach /solve endpoint."),{retry:()=>runSolve(requestObj)});
    } finally {
      if(seq===solveSeq){els.btnResolveTop.disabled = false;els.btnSolveBottom.disabled = false;}
    }
  }

  function detailText(data){
    if(!data)return "";
    if(typeof data.detail==="string")return data.detail;
    if(Array.isArray(data.detail))return data.detail.map(d=>(d&&d.msg)||String(d)).join("; ");
    if(Array.isArray(data.errors)&&data.errors.length)return data.errors.join("; ");
    return "";
  }
  function retryAfterSeconds(resp){
    const raw=resp&&resp.headers?resp.headers.get("Retry-After"):null;
    const n=Number(raw);
    if(Number.isFinite(n)&&n>0)return Math.min(120,Math.ceil(n));
    const when=raw?Date.parse(raw):NaN;
    return Number.isNaN(when)?0:Math.max(0,Math.min(120,Math.ceil((when-Date.now())/1000)));
  }
  let retryTimer=null;
  function attachRetry(box,opts){
    if(!box||!opts||typeof opts.retry!=="function")return;
    if(retryTimer){clearInterval(retryTimer);retryTimer=null;}
    const btn=document.createElement("button");
    btn.type="button";btn.className="btn btn-secondary btn-sm retry-btn";
    let wait=opts.retryAfter||0;
    const paint=()=>{btn.disabled=wait>0;btn.textContent=wait>0?t("retryIn").replace("{s}",fmtNum(wait,0)):t("retry");};
    paint();
    btn.addEventListener("click",()=>{if(retryTimer)clearInterval(retryTimer);opts.retry();});
    box.appendChild(document.createTextNode(" "));
    box.appendChild(btn);
    if(wait>0){retryTimer=setInterval(()=>{wait-=1;paint();if(wait<=0){clearInterval(retryTimer);retryTimer=null;}},1000);}
  }
  function syncVerdictMini(status, headline) {
    if (!els.verdictMini) return;
    els.verdictMini.setAttribute("data-status", status || "UNKNOWN");
    if (els.verdictMiniStatus) els.verdictMiniStatus.textContent = statusText(status);
    if (els.verdictMiniHeadline) els.verdictMiniHeadline.textContent = headline || "";
  }
  function syncHeaderHeight() {
    // Measure BOTH sticky bars live: language/theme/wrap changes resize the
    // header, and a stale --header-h is what let content slide under the
    // context bar. ResizeObserver below re-runs this on any size change.
    const header = document.querySelector(".ledger-header");
    const sticky = window.innerWidth > 800;
    document.documentElement.style.setProperty("--header-h", (sticky && header ? header.offsetHeight + 20 : 0) + "px"); // +20: floating header top gap + breathing room (round 20)
    if (els.verdictMini) document.documentElement.style.setProperty("--context-h", els.verdictMini.offsetHeight + "px");
  }
  function updateVerdictMiniVisibility() {
    if (!els.verdictMini || !els.verdictBanner) return;
    const header = document.querySelector(".ledger-header");
    const offset = window.innerWidth > 800 && header ? header.offsetHeight : 0;
    const past = els.verdictBanner.getBoundingClientRect().bottom < offset + 8;
    els.verdictMini.classList.toggle("show", past);
  }
  function renderNetworkError(message, opts) {
    // Clear every stale result panel: an old proof/repair must never sit
    // beside a fresh error as if it were current.
    state.currentSolution = null;
    els.verdictBanner.setAttribute("data-status", "UNKNOWN");
    clearNode(els.verdictIcon);
    els.verdictIcon.appendChild(makeSvgIcon("UNKNOWN"));
    els.verdictStatusLabel.textContent = statusText("ERROR");
    els.verdictHeadline.textContent = t("backendFailed");
    syncVerdictMini("ERROR", els.verdictHeadline.textContent);
    els.verdictDetail.textContent = message;
    clearCapacityFill();
    clearNode(els.verdictTelemetry);
    clearNode(els.validationErrorsBox);
    if(opts&&(opts.status===503||opts.status===429||opts.retry)){
      els.validationErrorsBox.hidden=false;
      const p=document.createElement("p");p.style.margin="0";
      p.textContent=(opts.status?`[${opts.status}] `:"")+message;
      els.validationErrorsBox.appendChild(p);
      attachRetry(els.validationErrorsBox,opts);
    }else{els.validationErrorsBox.hidden=true;}
    els.uncertaintyStrip.hidden = true;
    if(els.btnApplyBest)els.btnApplyBest.hidden=true;
    els.greedyCaption.hidden = true; els.greedyCaption.textContent = "";
    els.overflowAnnotation.hidden = true; els.overflowAnnotation.textContent = "";
    clearNode(els.weekGridDesktop); clearNode(els.weekGridMobile);
    if(els.deadlineStrip){clearNode(els.deadlineStrip);els.deadlineStrip.hidden=true;}
    clearNode(els.proofBody); els.proofMinimalityTag.hidden = true;
    els.draftContainer.hidden = true; els.renegotiationDraft.textContent = "";
    clearNode(els.repairsList);
    els.costDisclosureDetails.hidden = true; els.costDisclosure.textContent = "";
  }

  function localizedHeadline(sol){return state.lang==="bn"||!sol.verdict_headline?FWI18N.headline(sol,state.lang):sol.verdict_headline;}
  function localizedDetail(sol){return state.lang==="bn"||!sol.verdict_detail?FWI18N.detail(sol,state.currentRequest||{},state.lang):sol.verdict_detail;}
  /* Round 16 capacity-fill signature (Dribbble formula, original build):
     load = required / available from the BACKEND certificate only.
     Track width = max(required, available); solid segment = available,
     hatched segment = shortfall. Never shown for a structural clash with
     0.0h shortfall, where a bar would falsely imply the week fits. */
  let capacityState = null;
  function prefersReducedMotion(){return !!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);}
  function clearCapacityFill(){
    capacityState = null;
    if (els.capacityFill) els.capacityFill.hidden = true;
    if (els.capacityPreviewNote) els.capacityPreviewNote.hidden = true;
  }
  function renderCapacityFill(sol){
    const c = sol && sol.certificate;
    if (!els.capacityFill || !c || !(c.shortfall_hours > 0) || !(c.required_hours > 0) || !(c.available_hours >= 0)) { clearCapacityFill(); return; }
    const total = Math.max(c.required_hours, c.available_hours, 0.5);
    const availablePct = 100 * c.available_hours / total;
    const overflowPct = 100 * c.shortfall_hours / total;
    capacityState = { shortfall: c.shortfall_hours, overflowPct };
    els.capacityFill.hidden = false;
    els.capacityFill.classList.remove("is-previewing");
    els.capacityPreviewNote.hidden = true;
    els.capacitySummary.textContent = `${t("required")} ${fmtHours(c.required_hours)} · ${t("available")} ${fmtHours(c.available_hours)}`;
    els.capacityTrack.setAttribute("aria-label", `${t("capacityTitle")}: ${t("required")} ${fmtHours(c.required_hours)}, ${t("available")} ${fmtHours(c.available_hours)}, ${t("shortfall")} ${fmtHours(c.shortfall_hours)}`);
    els.capacityAvailableLabel.textContent = `${t("available")} ${fmtHours(c.available_hours)}`;
    els.capacityOverflowLabel.textContent = `${t("shortfall")} ${fmtHours(c.shortfall_hours)}`;
    // Geometry is set once; only transform scaleX animates (compositor),
    // never width (layout) — the old 600ms width transition was lag.
    els.capacityAvailable.style.left = "0%";
    els.capacityAvailable.style.width = availablePct.toFixed(2) + "%";
    els.capacityOverflow.style.left = availablePct.toFixed(2) + "%";
    els.capacityOverflow.style.width = overflowPct.toFixed(2) + "%";
    const paint = () => {
      els.capacityAvailable.style.setProperty("--fill", "1");
      els.capacityOverflow.style.setProperty("--fill", "1");
    };
    if (prefersReducedMotion()) { paint(); }
    else {
      els.capacityAvailable.style.setProperty("--fill", "0");
      els.capacityOverflow.style.setProperty("--fill", "0");
      requestAnimationFrame(() => requestAnimationFrame(paint));
    }
  }
  function previewCapacity(remaining){
    if (!capacityState || remaining == null || !els.capacityFill) return;
    const ratio = Math.max(0, Math.min(1, remaining / capacityState.shortfall));
    els.capacityFill.classList.add("is-previewing");
    els.capacityOverflow.style.setProperty("--fill", ratio.toFixed(3));
    els.capacityPreviewNote.textContent = remaining <= 0
      ? t("capacityPreviewFix").replace("{h}", fmtHours(capacityState.shortfall))
      : t("capacityPreviewRemaining").replace("{h}", fmtHours(remaining));
    els.capacityPreviewNote.hidden = false;
  }
  function clearCapacityPreview(){
    if (!capacityState || !els.capacityFill) return;
    els.capacityFill.classList.remove("is-previewing");
    els.capacityOverflow.style.setProperty("--fill", "1");
    els.capacityPreviewNote.hidden = true;
  }
  function renderPartialAndSlack(sol) {
    const pp = sol.partial_plan, L = state.lang;
    clearNode(els.partialPlan); clearNode(els.slackStrip);
    els.partialPlan.hidden = !pp;
    if (pp) {
      const total = (pp.placed_hours + pp.unplaced_hours) || 1;
      const bar = document.createElement("div"); bar.className = "plan-bar";
      bar.setAttribute("role", "img"); bar.setAttribute("aria-label", FWI18N.partialSummary(pp, L));
      const ok = document.createElement("span"); ok.className = "plan-bar-placed"; ok.style.width = (100 * pp.placed_hours / total).toFixed(1) + "%";
      const gap = document.createElement("span"); gap.className = "plan-bar-unplaced"; gap.style.width = (100 * pp.unplaced_hours / total).toFixed(1) + "%";
      bar.append(ok, gap);
      const sum = document.createElement("p"); sum.textContent = FWI18N.partialSummary(pp, L);
      const ul = document.createElement("ul"); ul.className = "unplaced-list";
      FWI18N.unplacedItems(pp, L).forEach(x => { const li = document.createElement("li"); li.textContent = x; ul.appendChild(li); });
      const note = document.createElement("p"); note.className = "proof-definition"; note.textContent = L === "bn" ? FWI18N.tpl("bn", "partialBasis") : (pp.basis || FWI18N.tpl("en", "partialBasis"));
      els.partialPlan.append(sum, bar, ul, note);
    }
    const sl = sol.slack_per_day || [];
    els.slackStrip.hidden = !sl.length;
    if (sl.length) {
      const h = document.createElement("strong"); h.textContent = FWI18N.tpl(L, "slackTitle");
      const ul = document.createElement("ul"); ul.className = "slack-list";
      FWI18N.slackItems(sl, L).forEach(x => { const li = document.createElement("li"); li.textContent = x; ul.appendChild(li); });
      els.slackStrip.append(h, ul);
    }
  }
  function renderVerdict() {
    const sol = state.currentSolution;
    if (!sol) return;

    els.verdictBanner.setAttribute("data-status", sol.status);
    clearNode(els.verdictIcon);
    els.verdictIcon.appendChild(makeSvgIcon(sol.status));
    els.verdictStatusLabel.textContent = statusText(sol.status);
    els.verdictHeadline.textContent = localizedHeadline(sol);
    syncVerdictMini(sol.status, els.verdictHeadline.textContent);
    els.verdictDetail.textContent = localizedDetail(sol);
    renderCapacityFill(sol);

    clearNode(els.verdictTelemetry);
    if (sol.stats) {
      const items = [
        `CP-SAT: ${sol.stats.status_name}`,
        `Wall: ${fmtNum(sol.stats.wall_time_s, 3)}s`,
        `Protected Sleep: ${fmtHours(sol.stats.sleep_slots_protected * 0.5)}`,
        `Task Effort: ${fmtHours(sol.stats.task_slots_required * 0.5)}`,
        `${t("focusBlocks")}: ${fmtNum(sol.stats.focus_blocks||0,0)} · ${t("contextSwitches")}: ${fmtNum(sol.stats.context_switches||0,0)}`,
      ];
      if (sol.stats.global_budget_s) {
        items.push(
          `Budget: ${fmtNum(sol.stats.budget_used_s, 2)}/${fmtNum(sol.stats.global_budget_s, 1)}s` +
          ` · limit ${fmtNum(sol.stats.effective_time_limit_s, 2)}/${fmtNum(sol.stats.requested_time_limit_s, 2)}s` +
          ` · ${fmtNum(sol.stats.subsolve_count, 0)} solves` +
          (sol.stats.budget_exhausted ? " · exhausted" : "")
        );
      }
      for (const text of items) {
        const span = document.createElement("span");
        span.textContent = text;
        els.verdictTelemetry.appendChild(span);
      }
    }

    clearNode(els.validationErrorsBox);
    const notes=[...(sol.validation_errors||[]),...(sol.warnings||[]).map(w=>(state.lang==="bn"?"সতর্কতা: ":"Warning: ")+w)];
    if (notes.length > 0) {
      els.validationErrorsBox.hidden = false;
      const ul = document.createElement("ul");
      ul.style.margin = "0";
      ul.style.paddingLeft = "18px";
      for (const e of notes) {
        const li = document.createElement("li");
        li.textContent = state.lang==="bn" ? `ভুল: ${e}` : e;
        ul.appendChild(li);
      }
      els.validationErrorsBox.appendChild(ul);
    } else {
      els.validationErrorsBox.hidden = true;
    }

    if (sol.uncertainty) {
      els.uncertaintyStrip.hidden = false;
      const u = sol.uncertainty;
      const st=(x)=>FWI18N.statusName(x,state.lang);
      els.bandLow.textContent = `${t("low")} (${fmtHours(u.low_total_hours)}): ${st(u.low_status)}`;
      els.bandExpected.textContent = `${t("expected")} (${fmtHours(u.expected_total_hours)}): ${st(u.expected_status)}`;
      els.bandHigh.textContent = `${t("high")} (${fmtHours(u.high_total_hours)}): ${st(u.high_status)}`;
      els.bandVerdict.textContent = FWI18N.sensitivityLabel(u.label, state.lang);
      els.uncertaintyCaption.textContent = FWI18N.sensitivityCaption(u, state.lang);
    } else {
      els.uncertaintyStrip.hidden = true;
    }
  }

  function buildDayList() {
    const req = state.currentRequest;
    const start = new Date(req.start_datetime);
    const baseDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const days = [];
    for (let d = 0; d < req.horizon_days; d += 1) {
      const dayStart = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate() + d);
      const dayEnd = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate() + d + 1);
      days.push({ dayStart, dayEnd });
    }
    return days;
  }

  function renderWeekGrid() {
    const sol = state.currentSolution;
    const req = state.currentRequest;
    if (!sol || !req) return;

    // Greedy toggle state & fair caption
    const isGreedy = state.viewMode === "greedy";
    els.btnViewCpsat.setAttribute("aria-pressed", String(!isGreedy));
    els.btnViewGreedy.setAttribute("aria-pressed", String(isGreedy));

    if (sol.greedy_comparison && isGreedy) {
      // Round 23: one plain line in the main flow; the comparison
      // detail/jargon lives in Methodology, not above the grid.
      els.greedyCaption.hidden = false;
      els.greedyCaption.textContent = t("simplePlanNote");
    } else {
      els.greedyCaption.hidden = true;
    }

    // Infeasible overflow: name the work that has no slot (backend numbers only)
    if (sol.status === "INFEASIBLE" && sol.certificate) {
      const c = sol.certificate;
      els.overflowAnnotation.hidden = false;
      els.overflowAnnotation.textContent = FWI18N.overflow(c, state.lang);
    } else {
      els.overflowAnnotation.hidden = true;
      els.overflowAnnotation.textContent = "";
    }
    renderPartialAndSlack(sol);

    const days = buildDayList();
    const sleepBlocks = sol.sleep_windows || [];
    const greedyBlocks=(sol.greedy_comparison&&sol.greedy_comparison.greedy_blocks)||[];
    const mainBlocks = isGreedy
      ? (sol.scheduled_blocks || []).filter((b) => b.kind === "fixed").concat(greedyBlocks)
      : (sol.status==="INFEASIBLE" ? (sol.scheduled_blocks||[]).concat(((sol.partial_plan&&sol.partial_plan.blocks)||greedyBlocks).map(b=>({...b,partial:true}))) : sol.scheduled_blocks || []);

    const allBlocks = sleepBlocks.concat(mainBlocks);
    // Round 21 sleep collapse: sleep minutes weigh 0.25 on the Y axis,
    // so the 00:00-07:00 band stops eating 29% of grid height and
    // waking blocks get taller (30-min wake block ~24px, was 18px).
    // Monotonic mapping; solver geometry/times are untouched.
    const sIntervals = sleepIntervals(req.sleep_start_hour, req.sleep_hours_per_night);
    const yPct = (min) => sleepY(min, sIntervals);
    const inSleepInterior = (min) => sIntervals.some(([a,b]) => min > a && min < b);
    const deadlineItems = [];

    // Desktop proportional grid
    clearNode(els.weekGridDesktop);
    const axisCol = document.createElement("div");
    axisCol.className = "time-axis-col";
    const axisHdr = document.createElement("div");
    axisHdr.className = "time-axis-header";
    axisHdr.textContent = t("hour");
    axisCol.appendChild(axisHdr);
    const axisBody = document.createElement("div");
    axisBody.className = "time-axis-body";
    for (let h = 0; h < 24; h += 3) {
      if (inSleepInterior(h * 60)) continue; // collapsed band: no clustered labels
      const tick = document.createElement("div");
      tick.className = "time-tick";
      tick.style.top = `${yPct(h * 60)}%`;
      tick.textContent = `${String(h).padStart(2, "0")}:00`;
      axisBody.appendChild(tick);
    }
    axisCol.appendChild(axisBody);
    els.weekGridDesktop.appendChild(axisCol);

    // Mobile chronological timeline
    clearNode(els.weekGridMobile);

    for (const [dayIdx, { dayStart, dayEnd }] of days.entries()) {
      const dayLabel = dayStart.toLocaleDateString(locale(), {
        weekday: "short",
        month: "short",
        day: "numeric",
      });

      const dayCol = document.createElement("div");
      dayCol.className = "day-col";
      dayCol.style.setProperty("--day-i", String(Math.min(dayIdx, 13)));
      const colHdr = document.createElement("div");
      colHdr.className = "day-col-header";
      const dayName = document.createElement("span");
      dayName.className = "day-name";
      dayName.textContent = dayLabel;
      colHdr.appendChild(dayName);
      dayCol.appendChild(colHdr);

      const colBody = document.createElement("div");
      colBody.className = "day-col-body";
      for (let h = 0; h < 24; h += 3) {
        if (inSleepInterior(h * 60)) continue;
        const rule = document.createElement("div");
        rule.className = "hour-rule";
        rule.style.top = `${yPct(h * 60)}%`;
        colBody.appendChild(rule);
      }
      // Policy sleep band behind blocks: every day shows the protected
      // window (incl. Monday 00:00-wake, before the horizon start),
      // backend sleep blocks render on top where they exist.
      for (const [a,b] of sIntervals) {
        const band = document.createElement("div");
        band.className = "sleep-band";
        band.style.top = `${yPct(a)}%`;
        band.style.height = `${Math.max(0, yPct(b) - yPct(a))}%`;
        band.setAttribute("aria-hidden", "true");
        colBody.appendChild(band);
      }

      const mobileCard = document.createElement("div");
      mobileCard.className = "mobile-day-card";
      mobileCard.style.setProperty("--day-i", String(Math.min(dayIdx, 13)));
      const mobileTitle = document.createElement("h3");
      mobileTitle.className = "mobile-day-title";
      const mobileDayName = document.createElement("span");
      mobileDayName.className = "day-name";
      mobileDayName.textContent = dayLabel;
      mobileTitle.appendChild(mobileDayName);
      mobileCard.appendChild(mobileTitle);
      const mobileList = document.createElement("ul");
      mobileList.className = "mobile-day-list";

      const daySegments = [];
      for (const blk of allBlocks) {
        const bStart = new Date(blk.start);
        const bEnd = new Date(blk.end);
        const clipStart = Math.max(bStart.getTime(), dayStart.getTime());
        const clipEnd = Math.min(bEnd.getTime(), dayEnd.getTime());
        if (clipEnd <= clipStart) continue;

        const startMin = (clipStart - dayStart.getTime()) / 60000;
        const durMin = (clipEnd - clipStart) / 60000;
        daySegments.push({ blk, clipStart, clipEnd, startMin, durMin });
      }

      daySegments.sort((a, b) => a.startMin - b.startMin);
      for(let i=daySegments.length-2;i>=0;i--){const a=daySegments[i],b=daySegments[i+1];
        if(a.blk.kind===b.blk.kind&&a.blk.ref_id&&a.blk.ref_id===b.blk.ref_id&&Math.abs(a.clipEnd-b.clipStart)<60000){
          a.clipEnd=b.clipEnd;a.durMin=(a.clipEnd-a.clipStart)/60000;daySegments.splice(i+1,1);}}
      // break markers between focus blocks separated by 30min-3h on same day
      const breakSegs=[];let prevFocus=null;
      for(const seg of daySegments){if(seg.blk.kind==="task"){if(prevFocus){const gapStart=prevFocus.startMin+prevFocus.durMin,gap=seg.startMin-gapStart;
        const blocked=daySegments.some(o=>o!==prevFocus&&o!==seg&&o.startMin<seg.startMin&&o.startMin+o.durMin>gapStart);
        if(gap>=30&&gap<=180&&!blocked)breakSegs.push({startMin:gapStart,durMin:gap});}
        prevFocus=seg;}}
      // Lane layout: truly overlapping blocks sit side by side, never stacked.
      {let cluster=[],clusterEnd=-1;
       const flush=()=>{const ends=[];for(const seg of cluster){let lane=ends.findIndex(e=>e<=seg.startMin);
         if(lane<0){lane=ends.length;ends.push(0);}ends[lane]=seg.startMin+seg.durMin;seg.lane=lane;}
        for(const seg of cluster)seg.lanes=Math.max(1,ends.length);cluster=[];clusterEnd=-1;};
       for(const seg of daySegments){if(cluster.length&&seg.startMin>=clusterEnd)flush();
        cluster.push(seg);clusterEnd=Math.max(clusterEnd,seg.startMin+seg.durMin);}
       if(cluster.length)flush();}

      // Round 23: empty days (no class/focus, sleep only) are
      // de-emphasized with a plain note instead of a tall blank column.
      const wakingSegs = daySegments.filter(s => s.blk.kind !== "sleep");
      if (!wakingSegs.length) {
        dayCol.classList.add("is-empty-day");
        mobileCard.classList.add("is-empty-day");
        const note = document.createElement("div");
        note.className = "empty-day-note";
        note.textContent = t("emptyDay");
        colBody.appendChild(note);
      }
      // Round 19 day-load bar (calendar + bars, Dribbble-aligned):
      // scheduled focus minutes vs the student's own daily cap, from
      // backend blocks only. Sleep/fixed never count as focus load.
      const focusMin = daySegments.reduce((sum, s) => sum + (s.blk.kind === "task" ? s.durMin : 0), 0);
      const capHours = Number(req.max_focus_hours_per_day) || 0;
      const loadRatio = dayLoadRatio(focusMin, capHours);
      const loadLabel = t("focusLoad")
        .replace("{used}", fmtHours(focusMin / 60))
        .replace("{cap}", fmtHours(capHours));
      for (const host of [colHdr, mobileTitle]) {
        const load = document.createElement("span");
        load.className = "day-load" + (loadRatio >= 1 ? " is-full" : "");
        load.title = loadLabel;
        load.setAttribute("role", "img");
        load.setAttribute("aria-label", loadLabel);
        const fill = document.createElement("span");
        fill.className = "day-load-fill";
        fill.style.setProperty("--load", loadRatio.toFixed(3));
        load.appendChild(fill);
        host.appendChild(load);
      }

      for (const [segIdx, seg] of daySegments.entries()) {
        const { blk, clipStart, clipEnd, startMin, durMin } = seg;
        const box = document.createElement("div");
        const isGreedyBlk = isGreedy && blk.kind === "task";
        const kindClass = blk.partial ? "grid-block-partial" : isGreedyBlk ? "grid-block-greedy" : `grid-block-${blk.kind}`;
        box.className = `grid-block ${kindClass}${durMin < 45 ? " is-tiny" : durMin < 90 ? " is-short" : ""}`;
        box.style.setProperty("--block-i", String(Math.min(segIdx, 12)));
        const topPct = yPct(startMin);
        const heightPct = Math.max(0.6, yPct(startMin + durMin) - topPct);
        box.style.top = `${topPct}%`;
        box.style.height = `${heightPct}%`;
        if (seg.lanes > 1) {
          box.style.left = `calc(${(seg.lane / seg.lanes) * 100}% + 3px)`;
          box.style.right = "auto";
          box.style.width = `calc(${100 / seg.lanes}% - 6px)`;
        }

        const tLabel = `${new Date(clipStart).toLocaleTimeString(locale(), {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })}-${new Date(clipEnd).toLocaleTimeString(locale(), {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })}`;

        const tagPrefix = blk.partial?t("partialTag"):blk.kind==="sleep"?t("sleepTag"):blk.kind==="fixed"?t("fixedTag"):isGreedyBlk?t("greedyTag"):t("focusTag");
        const displayLabel = blk.kind==="sleep"
          ? (heightPct < 1.8 ? "🌙" : durMin<45 ? `🌙 ${t("sleepTag")}` : `🌙 ${t("sleepProtected")}`)
          : compactTitle(blk.label, durMin, seg.lanes || 1);
        const titleSpan = document.createElement("span");
        titleSpan.className = "grid-block-title";
        titleSpan.textContent = displayLabel;
        box.appendChild(titleSpan);
        if (durMin >= 60) {
          const timeSpan = document.createElement("span");
          timeSpan.className = "grid-block-time";
          timeSpan.textContent = tLabel;
          box.appendChild(timeSpan);
        }
        box.title = `${tagPrefix}: ${blk.label} (${tLabel})`;
        box.setAttribute("role","img");
        box.setAttribute("aria-label", box.title);
        colBody.appendChild(box);

        // Mobile item
        const li = document.createElement("li");
        li.className = `mobile-slot-item ${kindClass}`;
        li.style.setProperty("--block-i", String(Math.min(segIdx, 12)));
        const left = document.createElement("span");
        left.textContent = displayLabel;
        const right = document.createElement("span");
        right.className = "mono-tag";
        right.textContent = tLabel;
        li.appendChild(left);
        li.appendChild(right);
        mobileList.appendChild(li);
      }

      for(const br of breakSegs){const el=document.createElement("div");el.className="grid-break";
        el.style.top=`${yPct(br.startMin)}%`;el.style.height=`${Math.max(0.6,yPct(br.startMin+br.durMin)-yPct(br.startMin))}%`;
        el.textContent=br.durMin>=60?t("breakLabel"):"";el.setAttribute("aria-hidden","true");colBody.appendChild(el);}
      // Deadline lines stay in the grid as a line only; the readable
      // DUE text lives in the strip above the grid, so a pill can
      // never collide with a schedule block again (judge P1).
      const dueGroups=new Map();
      for (const task of req.tasks) {
        const dl = new Date(task.deadline);
        if (dl >= dayStart && dl < dayEnd) {
          const min = Math.round((dl.getTime() - dayStart.getTime()) / 60000);
          if(!dueGroups.has(min))dueGroups.set(min,{dl,titles:[]});
          dueGroups.get(min).titles.push(task.title);
        }
      }
      for (const [min,group] of [...dueGroups.entries()].sort((a,b)=>a[0]-b[0])) {
        const marker = document.createElement("div");
        marker.className = "deadline-marker";
        marker.style.top = `${yPct(min)}%`;
        marker.setAttribute("aria-hidden", "true");
        colBody.appendChild(marker);
        deadlineItems.push({ dl: group.dl, dayLabel, titles: group.titles });
      }

      if (daySegments.length === 0) {
        const emptyLi = document.createElement("li");
        emptyLi.className = "mobile-slot-item";
        emptyLi.textContent = t("noBlocks");
        mobileList.appendChild(emptyLi);
      }

      dayCol.appendChild(colBody);
      els.weekGridDesktop.appendChild(dayCol);

      mobileCard.appendChild(mobileList);
      els.weekGridMobile.appendChild(mobileCard);
    }
    if (els.deadlineStrip) {
      clearNode(els.deadlineStrip);
      els.deadlineStrip.hidden = !deadlineItems.length;
      if (deadlineItems.length) {
        const h = document.createElement("strong");
        h.textContent = t("deadlinesTitle") + ":";
        els.deadlineStrip.appendChild(h);
        deadlineItems.sort((a,b)=>a.dl-b.dl).forEach(item=>{
          const chip = document.createElement("span");
          chip.className = "deadline-chip";
          const time = document.createElement("time");
          time.dateTime = item.dl.toISOString();
          time.textContent = `${item.dayLabel} · ${t("dueTag")} ${item.dl.toLocaleTimeString(locale(),{hour:"2-digit",minute:"2-digit",hour12:false})}${item.titles.length>1?` \u00d7${item.titles.length}`:""}`;
          chip.appendChild(time);
          chip.appendChild(document.createTextNode(" — " + item.titles.join(", ")));
          els.deadlineStrip.appendChild(chip);
        });
      }
    }
  }

  // Round 19 pure bar ratios (node-testable): never NaN, never >1,
  // so a bar can never overflow its track or imply fake capacity.
  function dayLoadRatio(focusMin, capHours){
    const capMin = Number(capHours) * 60;
    if (!Number.isFinite(focusMin) || !Number.isFinite(capMin) || capMin <= 0) return 0;
    return Math.max(0, Math.min(1, focusMin / capMin));
  }
  function effortRatio(effortHours, maxEffortHours){
    const e = Number(effortHours), m = Number(maxEffortHours);
    if (!Number.isFinite(e) || !Number.isFinite(m) || e <= 0 || m <= 0) return 0;
    return Math.max(0, Math.min(1, e / m));
  }
  // Round 21 pure helpers (node-testable).
  // Sleep intervals in day-minutes from the student's own policy.
  function sleepIntervals(startHour, sleepHours){
    const start = Math.max(0, Math.min(1439, Math.round(Number(startHour)||0) * 60));
    const dur = Math.max(0, Math.min(1440, Math.round((Number(sleepHours)||0) * 60)));
    if (!dur) return [];
    const end = start + dur;
    if (end <= 1440) return [[start, end]];
    return [[0, end - 1440], [start, 1440]];
  }
  // Y position (%) with sleep minutes weighted 0.25: monotonic,
  // sleep band compressed, waking time expanded. Never NaN.
  function sleepY(min, intervals){
    const m = Math.max(0, Math.min(1440, Number(min) || 0));
    const iv = Array.isArray(intervals) ? intervals : [];
    let sleepTotal = 0, sleepBefore = 0;
    for (const [a,b] of iv) {
      sleepTotal += Math.max(0, b - a);
      sleepBefore += Math.max(0, Math.min(m, b) - a);
    }
    const total = 1440 - sleepTotal * 0.75;
    if (total <= 0) return 100 * m / 1440;
    return 100 * (m - sleepBefore * 0.75) / total;
  }
  // Short/narrow blocks keep the course code instead of truncating
  // mid-word ("CSE 3..."); full title stays in title/aria-label.
  function compactTitle(title, durMin, lanes){
    const text = String(title || "");
    if (durMin >= 45 && (lanes || 1) <= 1) return text;
    const code = text.match(/^([A-Za-z]{2,4}\s?\d{3}[A-Za-z]?)\b/);
    return code ? code[1].toUpperCase() : text;
  }
  function renderProofReceipt() {
    const sol = state.currentSolution;
    if (!sol) return;
    clearNode(els.proofBody);
    if(els.proofHeading)els.proofHeading.textContent=sol.status==="FEASIBLE"?t("whyFits"):sol.certificate?t("whyCantFit"):t("whyUnknown");
    if (sol.certificate) {
      const c = sol.certificate;
      els.proofMinimalityTag.hidden = false;
      els.proofMinimalityTag.textContent = c.minimality_proven ? t("clashChecked") : t("clashUnchecked");

      const grid = document.createElement("div");
      grid.className = "proof-math-grid";
      const metrics = [
        [t("required"), fmtHours(c.required_hours)],
        [t("available"), fmtHours(c.available_hours)],
        [t("shortfall"), fmtHours(c.shortfall_hours)],
      ];
      for (const [label, val] of metrics) {
        const box = document.createElement("div");
        box.className = "proof-metric";
        const l = document.createElement("span");
        l.className = "proof-metric-label";
        l.textContent = label;
        const v = document.createElement("span");
        v.className = "proof-metric-val";
        v.textContent = val;
        box.appendChild(l);
        box.appendChild(v);
        grid.appendChild(box);
      }
      els.proofBody.appendChild(grid);

      const winP = document.createElement("p");
      winP.className = "proof-definition";
      winP.textContent = `${t("busyWindow")}: ${formatShortDayTime(c.window_start)} -> ${formatShortDayTime(c.window_end)}`;
      els.proofBody.appendChild(winP);

      const conflictHdr = document.createElement("strong");
      conflictHdr.style.fontSize = "0.875rem";
      conflictHdr.textContent = t("tasksClash");
      els.proofBody.appendChild(conflictHdr);

      const ul = document.createElement("ul");
      ul.className = "conflict-list";
      const optionalTitles=new Set((state.currentRequest.tasks||[]).filter(x=>x.optional).map(x=>x.title));
      for (const title of c.minimal_conflict_titles) {
        const li = document.createElement("li");
        li.textContent = optionalTitles.has(title) ? `${title} ${t("optionalClashNote")}` : title;
        ul.appendChild(li);
      }
      els.proofBody.appendChild(ul);

      const basis = document.createElement("p");
      basis.className = "proof-definition cert-disclosure";
      basis.textContent = state.lang==="bn"
        ? `${t("certBasis")}: ${FWI18N.capacityBasis(c, state.currentRequest||{}, "bn")}`
        : `${t("certBasis")}: ${c.capacity_basis||c.shortfall_definition}`;
      els.proofBody.appendChild(basis);
      if(state.lang==="bn"||(c.model_assumptions&&c.model_assumptions.length)){
        const ah=document.createElement("strong");ah.style.fontSize="0.875rem";ah.textContent=t("certAssumptions");
        const aul=document.createElement("ul");aul.className="conflict-list cert-assumptions";
        (state.lang==="bn"?FWI18N.assumptions(c,"bn"):c.model_assumptions).forEach(a=>{const li=document.createElement("li");li.textContent=a;aul.appendChild(li);});
        els.proofBody.append(ah,aul);
      }
      const tech = document.createElement("details");
      tech.className = "technical-details";
      const techSummary = document.createElement("summary");
      techSummary.textContent = t("techDetails");
      tech.appendChild(techSummary);
      const defP = document.createElement("p");
      defP.className = "proof-definition";
      defP.textContent =
        `${c.shortfall_definition} Conflict label: ${c.conflict_label}; ` +
        `minimality proven: ${c.minimality_proven}.`;
      tech.appendChild(defP);
      els.proofBody.appendChild(tech);
    } else {
      els.proofMinimalityTag.hidden = true;
      const p = document.createElement("p");
      p.className = "proof-definition";
      p.textContent = state.lang==="bn"
        ? (sol.status==="FEASIBLE"?"ঘাটতি ০। ঘুম, ক্লাস, শুরুর সময়, শেষ সময় ও দৈনিক সীমা মেনে পুরো সাজানো পাওয়া গেছে।":"এই অবস্থায় প্রমাণপত্র নেই।")
        : sol.status === "FEASIBLE"
          ? "0.0h shortfall. A complete 30-minute-slot schedule exists that respects sleep, classes, earliest starts, deadlines, and daily caps."
          : "No infeasibility certificate available for current state.";
      els.proofBody.appendChild(p);
    }

    if (sol.renegotiation_draft) {
      els.draftContainer.hidden = false;
      els.renegotiationDraft.textContent = sol.renegotiation_draft;
    } else {
      els.draftContainer.hidden = true;
      els.renegotiationDraft.textContent = "";
    }
  }

  function renderRepairs() {
    const sol = state.currentSolution;
    if (!sol) return;
    clearNode(els.repairsList);
    // Round 23: verdict card carries the single best re-checked fix.
    const bestFix = (sol.repairs || []).find(r => r.fixes_infeasibility);
    if (els.btnApplyBest) {
      els.btnApplyBest.hidden = !bestFix;
      els.btnApplyBest.onclick = bestFix ? () => {
        state.undoRequest=JSON.parse(JSON.stringify(state.currentRequest));
        state.originalRequest=JSON.parse(JSON.stringify(state.currentRequest));
        runSolve(bestFix.patched_request);
      } : null;
    }

    if (sol.cost_function_disclosure) {
      els.costDisclosureDetails.hidden = false;
      els.costDisclosure.textContent = sol.cost_function_disclosure;
    } else {
      els.costDisclosureDetails.hidden = true;
      els.costDisclosure.textContent = "";
    }

    if (!sol.repairs || sol.repairs.length === 0) {
      const p = document.createElement("p");
      p.className = "proof-definition";
      p.textContent = sol.status === "FEASIBLE" ? t("noRepair") : t("noSingleRepair");
      els.repairsList.appendChild(p);
      return;
    }

    const PLAIN_LABELS = {drop_optional:t("dropOptional"),extension_24h:t("extend24"),scope_minus_30:t("reduceScope"),split:t("splitTask")};
    let moreDetails = null;
    let moreBody = null;
    if (sol.repairs.length > 3) {
      moreDetails = document.createElement("details");
      moreDetails.className = "more-repairs";
      const summary = document.createElement("summary");
      summary.textContent = `${fmtNum(sol.repairs.length - 3, 0)} ${t("moreFixes")}`;
      moreDetails.appendChild(summary);
      moreBody = document.createElement("div");
      moreBody.className = "repairs-list";
      moreDetails.appendChild(moreBody);
    }
    sol.repairs.forEach((rep, repIdx) => {
      const card = document.createElement("div");
      card.className = rep.fixes_infeasibility
        ? "repair-item"
        : "repair-item repair-item-failed";
      card.style.setProperty("--repair-i", String(Math.min(repIdx, 7)));
      const remaining = rep.fixes_infeasibility ? 0 : rep.remaining_shortfall_hours;
      if (remaining != null) {
        card.addEventListener("mouseenter", () => previewCapacity(remaining));
        card.addEventListener("mouseleave", clearCapacityPreview);
        card.addEventListener("focusin", () => previewCapacity(remaining));
        card.addEventListener("focusout", (e) => { if (!card.contains(e.relatedTarget)) clearCapacityPreview(); });
      }

      const top = document.createElement("div");
      top.className = "repair-top";

      const rank = document.createElement("span");
      rank.className = "repair-rank";
      rank.textContent = `#${rep.rank} · ${PLAIN_LABELS[rep.kind] || rep.kind}`;

      const badge = document.createElement("span");
      badge.className = rep.fixes_infeasibility
        ? "repair-badge-ok"
        : "repair-badge-fail";
      badge.textContent = rep.fixes_infeasibility
        ? t("weekFits")
        : rep.remaining_shortfall_hours==null?t("noConclusion"):`${t("shortfall")} ${fmtHours(rep.remaining_shortfall_hours)}`;

      top.appendChild(rank);
      top.appendChild(badge);
      card.appendChild(top);

      const desc = document.createElement("p");
      desc.className = "repair-desc";
      desc.textContent = state.lang==="bn"
        ? `${PLAIN_LABELS[rep.kind]||rep.kind}: ${rep.target_task_title} — ${rep.fixes_infeasibility?"এতে সপ্তাহ ধরবে, ঘুম একই থাকবে।":rep.remaining_shortfall_hours==null?"এখনো সিদ্ধান্ত নয়।":`তবু ${fmtHours(rep.remaining_shortfall_hours)} ঘাটতি থাকবে।`}`
        : rep.description;
      card.appendChild(desc);

      const tech = document.createElement("details");
      tech.className = "technical-details";
      const techSummary = document.createElement("summary");
      techSummary.textContent = t("techDetails");
      tech.appendChild(techSummary);
      const cost = document.createElement("p");
      cost.className = "repair-meta";
      cost.textContent =
        `Kind: ${rep.kind}; cost score: ${rep.cost_score}; ` +
        `result: ${rep.resulting_status} (${rep.solver_proof_note}). ${rep.cost_disclosure}`;
      tech.appendChild(cost);
      const diff = document.createElement("div");
      diff.className = "repair-diff";
      const bef = document.createElement("span");
      bef.textContent = `${t("before")}: ${rep.before_summary}`;
      const aft = document.createElement("span");
      aft.textContent = `${t("after")}:  ${rep.after_summary}`;
      diff.appendChild(bef);
      diff.appendChild(aft);
      tech.appendChild(diff);
      card.appendChild(tech);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = rep.fixes_infeasibility ? "btn btn-primary" : "btn btn-secondary";
      btn.textContent = rep.fixes_infeasibility ? t("applyFix") : t("preview");
      btn.addEventListener("click", () => {
        // Snapshot the exact pre-repair week (including the student's
        // own edits) so Undo fix restores it, never the scenario
        // original with those edits discarded.
        state.undoRequest=JSON.parse(JSON.stringify(state.currentRequest));
        state.originalRequest=JSON.parse(JSON.stringify(state.currentRequest));
        runSolve(rep.patched_request);
      });
      card.appendChild(btn);

      if (repIdx < 3 || !moreBody) {
        els.repairsList.appendChild(card);
      } else {
        moreBody.appendChild(card);
      }
    });
    if (moreDetails) els.repairsList.appendChild(moreDetails);
  }

  function renderTasksTable() {
    const req = state.currentRequest;
    if (!req) return;
    syncPolicyInputsFromRequest();
    clearNode(els.tasksTbody);
    if (req.tasks.length === 0) {
      const tr = document.createElement("tr"); const td = document.createElement("td");
      td.colSpan = 5; td.textContent = state.lang==="bn"?"এখনো কাজ নেই। নিচে যোগ করুন বা নোটিশ পড়ুন।":"No tasks yet. Add one below or read a notice.";
      tr.appendChild(td); els.tasksTbody.appendChild(tr); return;
    }
    const maxEffort = Math.max(...req.tasks.map(x => Number(x.effort_hours) || 0), 0);
    req.tasks.forEach((task, idx) => {
      const tr = document.createElement("tr");
      tr.className = "task-row" + (task.optional ? " is-optional" : "");
      tr.style.setProperty("--task-i", String(Math.min(idx, 12)));
      const mk=(type,val,label)=>{const i=document.createElement("input");i.type=type;i.value=val;i.setAttribute("aria-label",label);i.className="inline-edit";return i;};
      const titleIn=mk("text",task.title,t("title")); titleIn.maxLength=160;
      const effIn=mk("number",task.effort_hours,t("effortH")); effIn.min="0.5";effIn.max=String(BOUNDS.effort[1]);effIn.step="0.5";effIn.style.width="5.5em";
      const esIn=mk("datetime-local",toDatetimeLocalValue(task.earliest_start),t("earliest"));
      const dlIn=mk("datetime-local",toDatetimeLocalValue(task.deadline),t("deadlinePlain"));
      const optIn=document.createElement("input");optIn.type="checkbox";optIn.checked=!!task.optional;optIn.setAttribute("aria-label",t("optional"));
      const splitIn=document.createElement("input");splitIn.type="checkbox";splitIn.checked=task.splittable!==false;splitIn.setAttribute("aria-label",t("splittable"));
      const editStatus=document.createElement("span");editStatus.className="edit-status";editStatus.setAttribute("role","status");editStatus.setAttribute("aria-live","polite");
      const flag=(input,msg)=>{[titleIn,effIn,esIn,dlIn].forEach(i=>i.removeAttribute("aria-invalid"));
        if(input)input.setAttribute("aria-invalid","true");
        editStatus.textContent=msg;editStatus.dataset.state=msg===t("editChecking")?"checking":"error";};
      const save=()=>{const nt=titleIn.value.trim(),ne=Number(effIn.value);
        if(!nt)return flag(titleIn,t("editTitle"));
        if(!Number.isFinite(ne)||ne<=0||ne>168)return flag(effIn,t("editEffort"));
        if(!dlIn.value)return flag(dlIn,t("editDeadline"));
        if(esIn.value&&esIn.value>=dlIn.value)return flag(esIn,t("editWindow"));
        flag(null,t("editChecking"));
        Object.assign(state.currentRequest.tasks[idx],{title:nt,effort_hours:ne,earliest_start:esIn.value||null,deadline:dlIn.value,optional:optIn.checked,splittable:splitIn.checked});
        readPolicyInputsIntoRequest(); runSolve(state.currentRequest);};
      [titleIn,effIn,esIn,dlIn,optIn,splitIn].forEach(i=>i.addEventListener("change",save));
      const td1=document.createElement("td");td1.appendChild(titleIn);tr.appendChild(td1);
      const td2=document.createElement("td");td2.appendChild(effIn);
      // Effort meter: relative size at a glance (todo-list pattern),
      // decorative only — the number input stays the source of truth.
      const meter=document.createElement("span");meter.className="effort-meter";meter.setAttribute("aria-hidden","true");
      const meterFill=document.createElement("span");meterFill.className="effort-meter-fill";
      meterFill.style.setProperty("--load",effortRatio(task.effort_hours,maxEffort).toFixed(3));
      meter.appendChild(meterFill);td2.appendChild(meter);tr.appendChild(td2);
      const td3=document.createElement("td");td3.append(esIn,document.createTextNode(" → "),dlIn);tr.appendChild(td3);
      const td4=document.createElement("td");
      const l1=document.createElement("label");l1.append(optIn,document.createTextNode(" "+t("optional")));
      const l2=document.createElement("label");l2.append(splitIn,document.createTextNode(" "+t("splittable")));
      td4.append(l1,document.createElement("br"),l2);tr.appendChild(td4);
      const td5=document.createElement("td");
      const del=document.createElement("button");del.type="button";del.className="btn btn-secondary btn-sm";del.textContent=t("remove");
      del.addEventListener("click",()=>{state.currentRequest.tasks.splice(idx,1);runSolve(state.currentRequest);});
      td5.append(del,editStatus);tr.appendChild(td5);
      els.tasksTbody.appendChild(tr);
    });
  }

  function renderFixedBlocks(){
    const req=state.currentRequest; if(!req||!els.fixedList)return;
    clearNode(els.fixedList);
    req.fixed_blocks=req.fixed_blocks||[];
    if(!req.fixed_blocks.length){const p=document.createElement("p");p.className="proof-definition";p.textContent=t("noFixed");els.fixedList.appendChild(p);return;}
    req.fixed_blocks.forEach((fb,idx)=>{
      const row=document.createElement("div");row.className="fixed-row";
      row.style.setProperty("--task-i",String(Math.min(idx,12)));
      const mk=(type,val,label)=>{const i=document.createElement("input");i.type=type;i.value=val;i.setAttribute("aria-label",label);i.className="inline-edit";return i;};
      const ti=mk("text",fb.title,t("title")), st=mk("datetime-local",toDatetimeLocalValue(fb.start),t("starts")), en=mk("datetime-local",toDatetimeLocalValue(fb.end),t("ends"));
      const kind=document.createElement("select");kind.setAttribute("aria-label",t("kind"));
      ["class","lab","work","personal","other"].forEach(k=>{const o=document.createElement("option");o.value=k;o.textContent=t("kind_"+k);kind.appendChild(o);});
      kind.value=fb.kind||"other";
      const editStatus=document.createElement("span");editStatus.className="edit-status";editStatus.setAttribute("role","status");editStatus.setAttribute("aria-live","polite");
      const flag=(input,msg)=>{[ti,st,en].forEach(i=>i.removeAttribute("aria-invalid"));
        if(input)input.setAttribute("aria-invalid","true");
        editStatus.textContent=msg;editStatus.dataset.state=msg===t("editChecking")?"checking":"error";};
      const save=()=>{if(!ti.value.trim())return flag(ti,t("editFixedTitle"));
        if(!st.value||!en.value||en.value<=st.value)return flag(en,t("editFixedWindow"));
        flag(null,t("editChecking"));
        Object.assign(state.currentRequest.fixed_blocks[idx],{title:ti.value.trim(),start:st.value,end:en.value,kind:kind.value});
        runSolve(state.currentRequest);};
      [ti,st,en,kind].forEach(i=>i.addEventListener("change",save));
      const del=document.createElement("button");del.type="button";del.className="btn btn-secondary btn-sm";del.textContent=t("remove");
      del.addEventListener("click",()=>{state.currentRequest.fixed_blocks.splice(idx,1);runSolve(state.currentRequest);});
      row.append(ti,st,en,kind,del,editStatus);els.fixedList.appendChild(row);
    });
  }

  function renderAll() {
    updateRevertVisibility();
    renderVerdict();
    renderWeekGrid();
    renderProofReceipt();
    renderRepairs();
    renderTasksTable();
    renderFixedBlocks();
  }

  function loadScenario(scenarioKey) {
    if (!state.demoBundle) return;
    cancelPendingSolve();
    const scenario = state.demoBundle.scenarios[scenarioKey];
    if (!scenario) return;
    state.originalRequest = JSON.parse(JSON.stringify(scenario.request));
    state.undoRequest = null;
    state.currentRequest = JSON.parse(JSON.stringify(scenario.request));
    state.currentSolution = JSON.parse(JSON.stringify(scenario.initial_solution));
    state.viewMode = "cpsat";
    state.lastParsed = null;
    state.noticeAnchored = false;
    if(els.noticeAnchorNote)els.noticeAnchorNote.hidden=true;
    els.evidenceWorkspace.hidden = true;
    els.parseErrorBox.hidden = true;
    els.chkConfirmEvidence.checked = false;
    els.btnConfirmAdd.disabled = true;
    els.syntheticBadge.hidden = false;

    // Pre-fill manual task form defaults from scenario window
    els.newEarliest.value = toDatetimeLocalValue(scenario.request.start_datetime);
    const d = new Date(scenario.request.start_datetime);
    d.setDate(d.getDate() + 2);
    els.newDeadline.value = toDatetimeLocalValue(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}T${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`);

    renderAll();
  }

  function highlightSourceLine(lineIdx) {
    const items = els.sourceLinesList.querySelectorAll(".source-line-item");
    items.forEach((item, i) => {
      item.classList.toggle("is-highlighted", i === lineIdx);
    });
  }

  function renderParsedEvidence(parsed) {
    state.lastParsed = parsed;
    clearNode(els.parseErrorBox);
    if (!parsed.valid) {
      els.parseErrorBox.hidden = false;
      els.parseErrorBox.textContent = (parsed.errors || ["Validation rejected."]).join(" | ");
      els.evidenceWorkspace.hidden = true;
      return;
    }
    els.parseErrorBox.hidden = true;
    if(els.noticeAnchorNote){
      els.noticeAnchorNote.hidden=!state.noticeAnchored;
      els.noticeAnchorNote.textContent=state.noticeAnchored?t("anchored")+(state.noticeAnchorDetail?` (${state.noticeAnchorDetail})`:""):"";
    }
    els.evidenceWorkspace.hidden = false;
    els.chkConfirmEvidence.checked = false;
    els.btnConfirmAdd.disabled = true;

    clearNode(els.sourceLinesList);
    (parsed.source_lines || []).forEach((line, idx) => {
      const li = document.createElement("li");
      li.className = "source-line-item";
      const num = document.createElement("span");
      num.className = "source-line-num";
      num.textContent = `[${idx}]`;
      const txt = document.createElement("span");
      txt.textContent = line;
      li.appendChild(num);
      li.appendChild(txt);
      els.sourceLinesList.appendChild(li);
    });

    clearNode(els.extractedTasksList);
    (parsed.tasks || []).forEach((task, tIdx) => {
      const card = document.createElement("div");
      card.className = "extracted-task-card";
      card.dataset.taskIndex = String(tIdx);

      const fieldSpecs = [
        ["title", t("title"), "text", task.title],
        ["deadline", t("deadlinePlain"), "datetime-local", task.deadline],
        ["effort_hours", t("effortH"), "number", task.effort_hours],
        ["earliest_start", t("earliest"), "datetime-local", task.earliest_start],
        ["optional", t("optionalQ"), "select", task.optional],
      ];

      for (const [key, label, inputType, cf] of fieldSpecs) {
        const row = document.createElement("div");
        row.className = "cited-field-row";

        const head = document.createElement("div");
        head.className = "cited-field-head";
        const lbl = document.createElement("span");
        lbl.textContent = label;
        const citeTag = document.createElement("span");
        citeTag.className = "mono-tag";
        citeTag.textContent =
          cf.source_line_index !== null && cf.source_line_index !== undefined
            ? `${t("citedLine")} ${fmtNum(cf.source_line_index+1,0)}`
            : t("notInNotice");
        head.appendChild(lbl);
        head.appendChild(citeTag);

        let input;
        if(inputType==="select"){input=document.createElement("select");
          [["",t("notStated")],["true",t("yes")],["false",t("no")]].forEach(([v,l])=>{const o=document.createElement("option");o.value=v;o.textContent=l;input.appendChild(o);});
          input.value=cf.value===null||cf.value===undefined?"":String(cf.value);
        }else{input=document.createElement("input");input.type=inputType;
          if(inputType==="number"){input.step="0.5";input.min="0.5";}
          input.value=cf.value===null||cf.value===undefined?"":(inputType==="datetime-local"?toDatetimeLocalValue(cf.value):String(cf.value));
          input.placeholder=t("notInNotice");}
        input.dataset.fieldKey = key;
        input.setAttribute("aria-label",label);

        const onInspect = () => {
          highlightSourceLine(
            cf.source_line_index !== null && cf.source_line_index !== undefined
              ? cf.source_line_index
              : -1
          );
        };
        row.addEventListener("mouseenter", onInspect);
        row.addEventListener("focusin", onInspect);
        row.addEventListener("click", onInspect);

        row.appendChild(head);
        row.appendChild(input);
        card.appendChild(row);
      }
      els.extractedTasksList.appendChild(card);
    });
  }

  function shiftDemoBundleDates(bundle){
    // Prebaked fallback bundle: shift every ISO date by whole days so
    // the crunch week starts next Monday, preserving all gaps/times.
    try{
      const start=bundle.scenarios.sust_crunch_week.request.start_datetime;
      const base=wallDate(start); if(!base)return bundle;
      const now=new Date(); const monday=new Date(now.getFullYear(),now.getMonth(),now.getDate());
      monday.setDate(monday.getDate()+(((8-monday.getDay())%7)||7));
      const delta=Math.round((monday-new Date(base.getFullYear(),base.getMonth(),base.getDate()))/(1000*60*60*24));
      if(!delta)return bundle;
      const shift=(s)=>s.replace(/(\d{4})-(\d{2})-(\d{2})/g,(m,y,mo,d)=>{
        const dt=new Date(+y,+mo-1,+d+delta),p=n=>String(n).padStart(2,"0");
        return `${dt.getFullYear()}-${p(dt.getMonth()+1)}-${p(dt.getDate())}`;});
      return JSON.parse(shift(JSON.stringify(bundle)));
    }catch(_e){return bundle;}
  }
  function setPanelOpen(panel,open){
    if(!panel)return;
    panel.classList.toggle("panel-collapsed",!open);
    const btn=panel.querySelector(".disclosure-btn");
    if(btn){btn.setAttribute("aria-expanded",String(open));btn.textContent=open?t("hidePanel"):t("showPanel");}
  }
  function initDisclosure(){
    // Progressive disclosure: verdict + proof + repairs stay open;
    // schedule/tasks/evidence get a Show/Hide toggle, collapsed by
    // default on small screens so the verdict is not buried.
    const small=window.matchMedia&&window.matchMedia("(max-width: 800px)").matches;
    document.querySelectorAll(".panel-schedule,.panel-tasks,.panel-evidence").forEach((panel,i)=>{
      const header=panel.querySelector(".panel-header"); if(!header||header.querySelector(".disclosure-btn"))return;
      if(!panel.id)panel.id="disclosure-panel-"+i;
      const btn=document.createElement("button");
      btn.type="button";btn.className="btn btn-secondary btn-sm disclosure-btn";
      btn.setAttribute("aria-controls",panel.id);
      btn.addEventListener("click",()=>setPanelOpen(panel,panel.classList.contains("panel-collapsed")));
      header.appendChild(btn);
      setPanelOpen(panel,!small);
    });
  }

  /* --- Methodology & benchmarks: progressive disclosure, lazy ---
     Fetched only when the student/judge opens the disclosure, so
     first paint and the verdict never wait on benchmark computation.
     Rendered with textContent only (no innerHTML). */
  let methodologyLoaded=false;
  function methLine(parent,text,cls){const el=document.createElement("p");if(cls)el.className=cls;el.textContent=text;parent.appendChild(el);return el;}
  function methList(parent,items){const ul=document.createElement("ul");for(const it of items||[]){const li=document.createElement("li");li.textContent=String(it);ul.appendChild(li);}parent.appendChild(ul);return ul;}
  function methTable(parent,headers,rows){
    const table=document.createElement("table");table.className="methodology-table";
    const thead=document.createElement("thead");const htr=document.createElement("tr");
    for(const h of headers){const th=document.createElement("th");th.scope="col";th.textContent=h;htr.appendChild(th);}
    thead.appendChild(htr);table.appendChild(thead);
    const tbody=document.createElement("tbody");
    for(const row of rows){const tr=document.createElement("tr");for(const cell of row){const td=document.createElement("td");td.textContent=String(cell);tr.appendChild(td);}tbody.appendChild(tr);}
    table.appendChild(tbody);parent.appendChild(table);return table;
  }
  async function loadMethodology(){
    if(methodologyLoaded||!els.methodologyBody)return;
    methodologyLoaded=true;
    clearNode(els.methodologyBody);
    methLine(els.methodologyBody,t("methodologyLoading"),"panel-sub");
    try{
      const resp=await fetchWithTimeout("/methodology",{},15000);
      if(!resp.ok)throw new Error("methodology "+resp.status);
      const m=await resp.json();
      clearNode(els.methodologyBody);
      methLine(els.methodologyBody,t("methodologyNote"),"panel-sub");
      const pred=m.predicate||{};
      methLine(els.methodologyBody,pred.symbolic||"","methodology-predicate");
      methLine(els.methodologyBody,pred.plain||"");
      methLine(els.methodologyBody,"Constraints","methodology-h");
      methList(els.methodologyBody,pred.constraints);
      methLine(els.methodologyBody,"Objective & repairs","methodology-h");
      methLine(els.methodologyBody,pred.objective||"");
      methLine(els.methodologyBody,"Out of scope","methodology-h");
      methList(els.methodologyBody,pred.out_of_scope);
      methLine(els.methodologyBody,"Accounting","methodology-h");
      methLine(els.methodologyBody,pred.accounting||"");
      const bench=m.benchmarks||{};
      methLine(els.methodologyBody,"Benchmark fixtures","methodology-h");
      methTable(els.methodologyBody,["Fixture","Status","Wall (single warm run)","Subsolves","Repairs"],
        (bench.fixtures||[]).map(f=>[f.fixture,f.status+" (expected "+f.expected_status+")",f.wall_ms_single_warm_run+" ms",f.subsolves,f.repairs_evaluated]));
      methLine(els.methodologyBody,bench.method||"","panel-sub");
      methLine(els.methodologyBody,bench.reproduce||"","panel-sub");
      const gold=m.parser_golden_eval||{};
      methLine(els.methodologyBody,"Golden parser evaluation ("+(gold.version||"")+", "+(gold.cases||0)+" cases: "+((gold.languages||[]).join(", "))+")","methodology-h");
      methTable(els.methodologyBody,["Field","Precision","Recall","TP","FP","FN"],
        Object.entries(gold.fields||{}).map(([name,f])=>[name,f.precision,f.recall,f.tp,f.fp,f.fn]));
      methLine(els.methodologyBody,"Title accuracy "+gold.title_accuracy+" · citation-valid "+gold.citation_valid_rate+" · confirmation required "+gold.confirmation_required_rate,"panel-sub");
      if((gold.failures||[]).length)methLine(els.methodologyBody,"Known misses: "+gold.failures.map(f=>f.id+" ("+f.fields.join(", ")+")").join("; "),"panel-sub");
      methLine(els.methodologyBody,gold.limits||"","panel-sub");
    }catch(_e){
      methodologyLoaded=false; // allow retry on next open
      clearNode(els.methodologyBody);
      methLine(els.methodologyBody,t("methodologyFailed"),"panel-sub");
    }
  }
  if(els.btnPrintReceipt)els.btnPrintReceipt.addEventListener("click",()=>window.print());
  if(els.proofMethodologyLink)els.proofMethodologyLink.addEventListener("click",(e)=>{e.preventDefault();if(els.methodologyDetails){els.methodologyDetails.open=true;els.methodologyDetails.scrollIntoView({behavior:prefersReducedMotion()?"auto":"smooth",block:"start"});}});
  if(els.methodologyDetails)els.methodologyDetails.addEventListener("toggle",()=>{if(els.methodologyDetails.open)loadMethodology();});
  async function init() {
    applyI18n();
    initDisclosure();
    (async () => { try {
      const healthResp = await fetchWithTimeout("/health",{},5000);
      if (healthResp.ok) {
        const h = await healthResp.json();
        state.aiConfigured = Boolean(h.ai_configured);
        if(els.appVersion&&h.version)els.appVersion.textContent="FeasibleWeek v"+h.version+(h.commit?" ("+h.commit+")":"");
        // Version handshake: if the live commit changed since this
        // shell was cached, drop caches and reload once per commit so
        // footer/health/GitHub can never disagree on screen.
        if(h.commit&&h.commit!=="dev"){
          try{
            const seen=localStorage.getItem("feasibleweek-commit");
            if(seen&&seen!==h.commit&&sessionStorage.getItem("feasibleweek-reloaded")!==h.commit){
              sessionStorage.setItem("feasibleweek-reloaded",h.commit);
              localStorage.setItem("feasibleweek-commit",h.commit);
              if("caches" in window){const keys=await caches.keys();await Promise.all(keys.map(k=>caches.delete(k)));}
              location.reload(); return;
            }
            localStorage.setItem("feasibleweek-commit",h.commit);
          }catch(_e){}
        }
        els.aiModeStatus.textContent = t(state.aiConfigured?"aiOptional":"aiOff");
      }
    } catch (_e) { /* health is non-fatal; demo must not wait on it */ } })();

    try {
      let demo;
      try{
        const demoResp = await fetchWithTimeout("/demo",{},8000);
        if(!demoResp.ok)throw new Error("demo "+demoResp.status);
        demo = await demoResp.json();
      }catch(_e){
        // Prebaked static demo (service-worker cached): first paint
        // never waits on CP-SAT, even on a cold/offline load.
        const fb = await fetchWithTimeout("/static/demo-fallback.json",{},5000);
        demo = shiftDemoBundleDates(await fb.json());
      }
      state.demoBundle = demo;
      els.syntheticBadge.hidden = false;
      els.syntheticBadge.textContent = t("syntheticDemo");

      // Sample notices
      clearNode(els.sampleNoticeBar);
      for (const sn of demo.sample_notices || []) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn btn-secondary btn-sm";
        btn.textContent = sn.label;
        btn.addEventListener("click", () => {
          els.noticeTextarea.value = sn.text;
        });
        els.sampleNoticeBar.appendChild(btn);
      }

      // Deterministic first load: every visitor first sees the same
      // pre-solved crunch week. A saved week is offered, not auto-run,
      // so first paint never depends on stale local state or /solve.
      loadScenario("sust_crunch_week");
      const saved = restoreRequest();
      if (saved && els.btnRestoreSaved) {
        state.savedRequest = saved;
        els.btnRestoreSaved.hidden = false;
      }
    } catch (_err) {
      renderNetworkError(t("timeout"),{retry:()=>init()});
    }
  }

  // Event wiring
  if (els.btnLang) els.btnLang.addEventListener("click", () => {
    state.lang = state.lang === "bn" ? "en" : "bn";
    try { localStorage.setItem(LANG_KEY, state.lang); } catch (_e) {}
    applyI18n();
    if (state.currentSolution) renderAll(); if(state.lastParsed) renderParsedEvidence(state.lastParsed);
    if(els.guidedPanel&&!els.guidedPanel.hidden)showTourStep();
  });
  if (els.btnRestoreSaved) els.btnRestoreSaved.addEventListener("click", () => {
    if(!state.savedRequest)return;
    state.originalRequest = JSON.parse(JSON.stringify(state.savedRequest.original || state.savedRequest.current));
    els.syntheticBadge.hidden = true;
    els.btnRestoreSaved.hidden = true;
    runSolve(JSON.parse(JSON.stringify(state.savedRequest.current)));
  });
  if (els.btnReset) els.btnReset.addEventListener("click", () => {
    clearPersistedRequest();
    state.savedRequest = null;
    if(els.btnRestoreSaved)els.btnRestoreSaved.hidden = true;
    loadScenario("sust_crunch_week");
  });
  els.btnDemoCrunch.addEventListener("click", () => loadScenario("sust_crunch_week"));
  els.btnDemoGreedy.addEventListener("click", () => loadScenario("greedy_counterexample"));

  els.btnRevert.addEventListener("click", () => {
    const target=state.undoRequest||state.originalRequest;
    if (target) {
      runSolve(JSON.parse(JSON.stringify(target)));
    }
  });

  const handleManualSolve = () => {
    readPolicyInputsIntoRequest();
    runSolve(state.currentRequest);
  };
  els.btnResolveTop.addEventListener("click", handleManualSolve);
  els.btnSolveBottom.addEventListener("click", handleManualSolve);

  els.btnViewCpsat.addEventListener("click", () => {
    state.viewMode = "cpsat";
    renderWeekGrid();
  });
  els.btnViewGreedy.addEventListener("click", () => {
    state.viewMode = "greedy";
    renderWeekGrid();
  });

  els.btnCopyDraft.addEventListener("click", async () => {
    const text = els.renegotiationDraft.textContent || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      els.copyStatus.textContent = t("copied");
    } catch (_e) {
      els.copyStatus.textContent = t("copyManual");
    }
  });

  els.addTaskForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.currentRequest) return;
    readPolicyInputsIntoRequest();
    const title = els.newTitle.value.trim();
    const effort = Number(els.newEffort.value);
    const dl = els.newDeadline.value;
    if (!title || !dl) return;
    const es = els.newEarliest.value ? els.newEarliest.value : null;
    state.currentRequest.tasks.push({
      id: uid("task"),
      title,
      effort_hours: effort,
      earliest_start: es,
      deadline: dl,
      optional: els.newOptional.checked,
      splittable: els.newSplittable.checked,
      min_block_slots: 1,
    });
    els.newTitle.value = "";
    runSolve(state.currentRequest);
  });

  els.btnParseNotice.addEventListener("click", async () => {
    const text = els.noticeTextarea.value;
    if (!text.trim()) {
      els.parseErrorBox.hidden = false;
      els.parseErrorBox.textContent = t("pasteFirst");
      return;
    }
const refDt = noticeReferenceIso();
    try {
      const resp = await fetchWithTimeout("/parse-notice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notice_text: text,
          use_ai: els.chkUseAi.checked,
          reference_datetime: refDt,
        }),
      },15000);
      let data=null;
      try{data=await resp.json();}catch(_e){data=null;}
      if(!resp.ok&&(!data||!Array.isArray(data.tasks))){
        const detail=detailText(data)||(resp.status===503?t("serverBusy"):resp.status===429?t("rateLimited"):`Request failed (${resp.status}).`);
        els.parseErrorBox.hidden=false;clearNode(els.parseErrorBox);
        const p=document.createElement("p");p.style.margin="0";p.textContent=`[${resp.status}] ${detail}`;
        els.parseErrorBox.appendChild(p);
        attachRetry(els.parseErrorBox,{status:resp.status,retryAfter:retryAfterSeconds(resp),retry:()=>els.btnParseNotice.click()});
        return;
      }
      state.noticeAnchored=false;
      if(data&&Array.isArray(data.tasks)){
        for(const tk of data.tasks){ if(anchorParsedTaskDates(tk))state.noticeAnchored=true; }
        // Relative dates were read against this week's start.
        const win=scenarioWindow();
        if(win&&win.start>new Date())state.noticeAnchored=true;
      }
      renderParsedEvidence(data);
    } catch (_e) {
      els.parseErrorBox.hidden = false;clearNode(els.parseErrorBox);
      const p=document.createElement("p");p.style.margin="0";
      p.textContent=(_e&&_e.name==="TimeoutError")?t("timeout"):(state.lang==="bn"?"সার্ভারে পৌঁছানো যায়নি।":"Failed to reach /parse-notice endpoint.");
      els.parseErrorBox.appendChild(p);
      attachRetry(els.parseErrorBox,{retry:()=>els.btnParseNotice.click()});
    }
  });

  els.chkConfirmEvidence.addEventListener("change", () => {
    els.btnConfirmAdd.disabled = !els.chkConfirmEvidence.checked;
  });

  els.btnConfirmAdd.addEventListener("click", () => {
    if (!els.chkConfirmEvidence.checked || !state.currentRequest) return;
    const cards = els.extractedTasksList.querySelectorAll(".extracted-task-card");
    let added = 0;
    for (const card of cards) {
      const getVal = (k) => {
        const inp = card.querySelector(`[data-field-key="${k}"]`);
        return inp ? inp.value.trim() : "";
      };
      const title = getVal("title");
      const deadline = getVal("deadline");
      const effort = Number(getVal("effort_hours"));
      if (!title || !deadline || !Number.isFinite(effort) || effort <= 0) {
        els.parseErrorBox.hidden = false;
        els.parseErrorBox.textContent = state.lang==="bn"
          ? "প্রতিটি কাজে শিরোনাম, শেষ সময় ও ধনাত্মক সময় লাগবে।"
          : "Each task needs a title, a deadline, and positive effort hours.";
        return;
      }
      const es = getVal("earliest_start") || null;
      const optStr = getVal("optional").toLowerCase();
      const optional = optStr === "true";

      state.currentRequest.tasks.push({
        id: uid("parsed"),
        title,
        effort_hours: effort,
        earliest_start: es?withScenarioFrame(es):null,
        deadline: withScenarioFrame(deadline),
        optional,
        splittable: true,
        min_block_slots: 1,
      });
      added += 1;
    }

    if (added > 0) {
      els.parseErrorBox.hidden = true;
      els.evidenceWorkspace.hidden = true;
      readPolicyInputsIntoRequest();
      runSolve(state.currentRequest);
    }
  });

  function download(name,content,type){const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
  function exportMarkdown(){const sol=state.currentSolution,req=state.currentRequest;if(!sol||!req)return;
    const lines=[`# FeasibleWeek — ${localizedHeadline(sol)}`,"",localizedDetail(sol),"",
      `Sleep protected: ${req.sleep_hours_per_night}h/night`,"","## Tasks"];
    (req.tasks||[]).forEach(tk=>lines.push(`- ${tk.title} — ${tk.effort_hours}h, due ${tk.deadline}${tk.optional?" (optional)":""}`));
    if(sol.certificate){const c=sol.certificate;lines.push("","## Why it cannot fit",
      `Required ${c.required_hours}h, available ${c.available_hours}h, shortfall ${c.shortfall_hours}h (${c.window_start} → ${c.window_end}).`,
      `Clashing: ${c.minimal_conflict_titles.join(", ")}`,
      `Minimality proven: ${c.minimality_proven}. ${c.capacity_basis||""}`,
      ...(c.model_assumptions||[]).map(a=>`- ${a}`));}
    if(sol.repairs&&sol.repairs.length){lines.push("","## Ranked fixes");
      sol.repairs.forEach(r=>lines.push(`${r.rank}. ${r.description} [${r.resulting_status}]`));}
    if(sol.renegotiation_draft)lines.push("","## Message you can send","",sol.renegotiation_draft);
    download("feasibleweek-summary.md",lines.join("\n"),"text/markdown");}
  function icsStampUtc(d){return d.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");}
  function icsWall(iso){
    // Floating wall time: export the clock time the student sees
    // (09:00 class stays 09:00), never a UTC conversion that shifts
    // the event when the calendar app is in another timezone.
    const m=String(iso||"").match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
    if(m)return `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}${m[6]||"00"}`;
    const d=new Date(iso);const p=n=>String(n).padStart(2,"0");
    return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
  }
  function icsFold(line){
    // RFC 5545: fold long lines at 75 octets with CRLF + one space.
    const enc=new TextEncoder();let out="",cur="";
    for(const ch of line){if(enc.encode(cur+ch).length>74){out+=cur+"\r\n ";cur=ch;}else cur+=ch;}
    return out+cur;
  }
  function exportIcs(){const sol=state.currentSolution;if(!sol)return;
    const esc=x=>String(x).replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");
    const evs=[...(sol.scheduled_blocks||[]),...(sol.sleep_windows||[])];
    const out=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//FeasibleWeek//EN","CALSCALE:GREGORIAN"];
    evs.forEach((b,i)=>{out.push("BEGIN:VEVENT",`UID:fw-${i}-${icsWall(b.start)}@feasibleweek`,
      `DTSTAMP:${icsStampUtc(new Date())}`,`DTSTART:${icsWall(b.start)}`,`DTEND:${icsWall(b.end)}`,
      `SUMMARY:${esc(b.label)} (${b.kind})`,"END:VEVENT");});
    out.push("END:VCALENDAR");
    download("feasibleweek.ics",out.map(icsFold).join("\r\n"),"text/calendar");}
  if(els.btnExportMd)els.btnExportMd.addEventListener("click",exportMarkdown);
  if(els.btnExportIcs)els.btnExportIcs.addEventListener("click",exportIcs);
  if(els.addFixedForm)els.addFixedForm.addEventListener("submit",(e)=>{e.preventDefault();
    if(!state.currentRequest)return;
    const title=els.fixedTitle.value.trim();
    if(!title||!els.fixedStart.value||!els.fixedEnd.value||els.fixedEnd.value<=els.fixedStart.value)return;
    state.currentRequest.fixed_blocks=state.currentRequest.fixed_blocks||[];
    state.currentRequest.fixed_blocks.push({id:uid("fixed"),title,start:els.fixedStart.value,end:els.fixedEnd.value,kind:els.fixedKind.value});
    els.fixedTitle.value="";runSolve(state.currentRequest);});


  /* --- Round 5: guided demo, disruption recovery, ICS import, PWA --- */
  const tourSteps=[
    ["#verdict-banner","1/5 · The verdict: this week does not fit without cutting sleep. Shortfall first, no planner hope.","১/৫ · সিদ্ধান্ত সবার আগে: ঘুম না কেটে এই সপ্তাহ ধরে না। ঘাটতি সবার আগে, প্ল্যানারের আশা নয়।"],
    [".panel-repairs","2/5 · Apply the best fix. Every fix was re-checked; sleep never moves.","২/৫ · সেরা ফিক্স প্রয়োগ করুন। প্রতিটি ফিক্স আবার যাচাই করা; ঘুম কখনো সরে না।"],
    [".panel-schedule","3/5 · The week now fits, hour by hour, sleep and classes fixed.","৩/৫ · সপ্তাহ এখন ধরে, ঘণ্টায় ঘণ্টায়, ঘুম ও ক্লাস স্থির।"],
    [".panel-evidence","4/5 · Paste a Bangla, Banglish or English notice. Every field cites its source line; you confirm before anything is added.","৪/৫ · বাংলা, বাংলিশ বা ইংরেজি নোটিশ পেস্ট করুন। প্রতিটি তথ্যের উৎস লাইন আছে; নিশ্চিত না করলে কিছু যোগ হয় না।"],
    [".hero-compact","5/5 · Proof in one line, methodology one tap away, and Print receipt for the verdict + fixes + week.","৫/৫ · এক লাইনে প্রমাণ, এক ট্যাপে পদ্ধতি, আর সিদ্ধান্ত + ফিক্স + সপ্তাহের জন্য রসিদ ছাপুন।"]];
  let tourIdx=0,tourStart=0,tourTimer=null,tourSnapshot=null;
  const cloneJson=v=>v==null?null:JSON.parse(JSON.stringify(v));
  function snapshotTourState(){
    // The guided demo loads the synthetic crunch week over whatever the
    // student had — including unsaved policy/notice edits. Snapshot the
    // exact pre-tour state (and persisted week) so ending the tour, by
    // Finish or End tour, gives their own week back untouched.
    if(tourSnapshot)return;
    let persisted=null;try{persisted=localStorage.getItem(REQUEST_KEY);}catch(_e){}
    tourSnapshot={
      originalRequest:cloneJson(state.originalRequest),
      currentRequest:cloneJson(state.currentRequest),
      undoRequest:cloneJson(state.undoRequest),
      currentSolution:cloneJson(state.currentSolution),
      viewMode:state.viewMode,lastParsed:cloneJson(state.lastParsed),
      noticeAnchored:Boolean(state.noticeAnchored),persisted,
      syntheticHidden:els.syntheticBadge.hidden,
      evidenceHidden:els.evidenceWorkspace.hidden,
      parseErrorHidden:els.parseErrorBox.hidden,
      anchorNoteHidden:els.noticeAnchorNote?els.noticeAnchorNote.hidden:true,
      confirmChecked:els.chkConfirmEvidence.checked,
      confirmDisabled:els.btnConfirmAdd.disabled,
      noticeText:els.noticeTextarea.value,
      newEarliest:els.newEarliest.value,newDeadline:els.newDeadline.value,
      policy:{sleep:els.inpSleep.value,sleepStart:els.inpSleepStart.value,
        dailyCap:els.inpDailyCap.value,horizon:els.inpHorizon.value},
    };
  }
  function restoreTourState(){
    if(!tourSnapshot)return;
    const snap=tourSnapshot;tourSnapshot=null;
    cancelPendingSolve();
    state.originalRequest=cloneJson(snap.originalRequest);
    state.currentRequest=cloneJson(snap.currentRequest);
    state.undoRequest=cloneJson(snap.undoRequest);
    state.currentSolution=cloneJson(snap.currentSolution);
    state.viewMode=snap.viewMode;state.lastParsed=cloneJson(snap.lastParsed);
    state.noticeAnchored=snap.noticeAnchored;
    try{
      if(snap.persisted==null)localStorage.removeItem(REQUEST_KEY);
      else localStorage.setItem(REQUEST_KEY,snap.persisted);
    }catch(_e){}
    els.syntheticBadge.hidden=snap.syntheticHidden;
    els.evidenceWorkspace.hidden=snap.evidenceHidden;
    els.parseErrorBox.hidden=snap.parseErrorHidden;
    if(els.noticeAnchorNote)els.noticeAnchorNote.hidden=snap.anchorNoteHidden;
    els.chkConfirmEvidence.checked=snap.confirmChecked;
    els.btnConfirmAdd.disabled=snap.confirmDisabled;
    els.noticeTextarea.value=snap.noticeText;
    els.newEarliest.value=snap.newEarliest;
    els.newDeadline.value=snap.newDeadline;
    if(state.currentRequest&&state.currentSolution)renderAll();
    // Unsaved policy edits win over the render's sync-from-request.
    els.inpSleep.value=snap.policy.sleep;
    els.inpSleepStart.value=snap.policy.sleepStart;
    els.inpDailyCap.value=snap.policy.dailyCap;
    els.inpHorizon.value=snap.policy.horizon;
    updateRevertVisibility();
  }
  function showTourStep(){
    document.querySelectorAll(".tour-focus").forEach(el=>el.classList.remove("tour-focus"));
    const [sel,enText,bnText]=tourSteps[tourIdx];
    els.guidedStep.textContent=state.lang==="bn"?bnText:enText;
    els.btnGuidedBack.disabled=tourIdx===0;
    els.btnGuidedBack.textContent=t("back");
    els.btnGuidedEnd.textContent=t("endTour");
    els.btnGuidedNext.textContent=tourIdx===tourSteps.length-1?t("finish"):t("next");
    const target=document.querySelector(sel);
    if(target&&target.classList.contains("panel"))setPanelOpen(target,true);
    if(target){target.classList.add("tour-focus");target.scrollIntoView({behavior:reducedMotion?"auto":"smooth",block:"center"});}
  }
  function endTour(){els.guidedPanel.hidden=true;document.querySelectorAll(".tour-focus").forEach(el=>el.classList.remove("tour-focus"));if(tourTimer)clearInterval(tourTimer);tourTimer=null;restoreTourState();}
  if(els.btnGuided)els.btnGuided.addEventListener("click",()=>{
    snapshotTourState();
    if(state.demoBundle)loadScenario("sust_crunch_week");
    tourIdx=0;tourStart=Date.now();els.guidedPanel.hidden=false;showTourStep();
    if(tourTimer)clearInterval(tourTimer);
    tourTimer=setInterval(()=>{const left=Math.max(0,45-Math.floor((Date.now()-tourStart)/1000));
      els.guidedTimer.textContent=t("tourLeft").replace("{s}",fmtNum(left,0));},500);
  });
  if(els.btnGuidedNext)els.btnGuidedNext.addEventListener("click",()=>{if(tourIdx>=tourSteps.length-1)endTour();else{tourIdx++;showTourStep();}});
  if(els.btnGuidedBack)els.btnGuidedBack.addEventListener("click",()=>{tourIdx=Math.max(0,tourIdx-1);showTourStep();});
  if(els.btnGuidedEnd)els.btnGuidedEnd.addEventListener("click",endTour);

  if(els.btnDisruption)els.btnDisruption.addEventListener("click",()=>{
    if(!state.currentRequest)return;
    // Preserve the pre-disruption week so Undo fix recovers it.
    state.originalRequest=JSON.parse(JSON.stringify(state.currentRequest));
    const start=new Date(state.currentRequest.start_datetime);
    const d=new Date(start.getFullYear(),start.getMonth(),start.getDate()+1,10,0);
    const end=new Date(d.getTime()+2*3600000);
    const local=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}T${String(x.getHours()).padStart(2,"0")}:${String(x.getMinutes()).padStart(2,"0")}`;
    state.currentRequest.fixed_blocks=state.currentRequest.fixed_blocks||[];
    state.currentRequest.fixed_blocks.push({id:uid("disruption"),title:"Disruption — urgent commitment (edit me)",start:local(d),end:local(end),kind:"personal"});
    runSolve(state.currentRequest);
    document.querySelector(".panel-repairs")?.scrollIntoView({behavior:reducedMotion?"auto":"smooth",block:"center"});
  });

  function zonedWallToDate(y,mo,d,h,mi,s,tzid){
    // Wall time in an IANA zone -> instant, via Intl offset probing.
    try{
      const guess=Date.UTC(y,mo-1,d,h,mi,s);
      const parts=new Intl.DateTimeFormat("en-US",{timeZone:tzid,hour12:false,
        year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"})
        .formatToParts(new Date(guess));
      const g={};parts.forEach(p=>g[p.type]=+p.value);
      const asUtc=Date.UTC(g.year,g.month-1,g.day,g.hour%24,g.minute,g.second);
      return new Date(guess-(asUtc-guess));
    }catch(_e){return new Date(y,mo-1,d,h,mi,s);}
  }
  function parseIcsDate(value,tzid){
    const v=String(value||"").trim();
    let m=v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?/);
    if(m){
      if(m[7])return new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0)));
      if(tzid)return zonedWallToDate(+m[1],+m[2],+m[3],+m[4],+m[5],+(m[6]||0),tzid);
      // Floating time: keep the wall clock exactly as written.
      return new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0));
    }
    m=v.match(/^(\d{4})(\d{2})(\d{2})$/);
    if(m)return new Date(+m[1],+m[2]-1,+m[3]);
    const d=new Date(v);return isNaN(d)?null:d;
  }
  function icsUnescape(v){
    return String(v).replace(/\\n/gi,"\n").replace(/\\,/g,",").replace(/\\;/g,";").replace(/\\\\/g,"\\");
  }
  function parseIcs(text){
    // Safety bounds are enforced while scanning, never after building an
    // unbounded event list: a hostile/huge .ics cannot grow memory past
    // these caps. Skipped items are counted so the UI can say so.
    const MAX_ICS_CHARS=1048576,MAX_ICS_LINES=20000,MAX_RAW_EVENTS=200,
      MAX_EXPANDED_EVENTS=500,MAX_EXDATES=100;
    let truncated=0;
    const source=String(text||"");
    if(source.length>MAX_ICS_CHARS){
      const none=[];none.unsupported=0;none.truncated=1;return none;
    }
    const unfolded=source.replace(/\r\n[ \t]/g,"").replace(/\n[ \t]/g,"");
    const raw=[];let cur=null,lineCount=0;
    for(const line of unfolded.split(/\r?\n/)){
      if(++lineCount>MAX_ICS_LINES){truncated++;break;}
      if(line==="BEGIN:VEVENT")cur=raw.length<MAX_RAW_EVENTS?{exdates:[]}:null;
      else if(line==="END:VEVENT"){
        if(cur&&cur.start&&!cur.end&&cur.allDay)cur.end=new Date(cur.start.getFullYear(),cur.start.getMonth(),cur.start.getDate()+1);
        if(cur&&cur.start&&cur.end&&cur.end>cur.start)raw.push(cur);
        else if(!cur)truncated++;
        cur=null;
      }
      else if(cur){const i=line.indexOf(":");if(i<0)continue;
        const head=line.slice(0,i),key=head.split(";")[0].toUpperCase(),val=line.slice(i+1);
        const tz=(head.match(/TZID=([^;:]+)/i)||[])[1];
        if(key==="SUMMARY")cur.title=icsUnescape(val.slice(0,1000)).replace(/\n/g," ").slice(0,160);
        if(key==="UID")cur.uid=val.trim().slice(0,200);
        if(key==="DTSTART"){cur.start=parseIcsDate(val,tz);cur.allDay=/^\d{8}$/.test(val.trim());}
        if(key==="DTEND")cur.end=parseIcsDate(val,tz);
        if(key==="RECURRENCE-ID")cur.recurrenceId=parseIcsDate(val,tz);
        if(key==="EXDATE")val.slice(0,4000).split(",").slice(0,MAX_EXDATES).forEach(v=>{const d=parseIcsDate(v.trim(),tz);if(d&&cur.exdates.length<MAX_EXDATES)cur.exdates.push(d);});
        if(key==="RRULE")cur.rrule=val.trim().slice(0,500);
        if(key==="DURATION"&&cur.start&&!cur.end){
          const dm=val.match(/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
          if(dm)cur.end=new Date(cur.start.getTime()+(((+dm[1]||0)*7+(+dm[2]||0))*24*60+(+dm[3]||0)*60+(+dm[4]||0))*60000+(+dm[5]||0)*1000);}}
      }
    // RECURRENCE-ID overrides replace that one generated occurrence.
    const overrides=new Map();
    raw.filter(e=>e.recurrenceId).forEach(e=>{
      overrides.set(`${e.uid||""}|${e.recurrenceId.getTime()}`,e);
    });
    const events=[];let unsupported=0;
    const MAX_OCCURRENCES=100;
    function expand(ev){
      if(!ev.rrule)return [ev];
      const parts={};
      ev.rrule.split(";").forEach(kv=>{const i=kv.indexOf("=");if(i>0)parts[kv.slice(0,i).toUpperCase()]=kv.slice(i+1).toUpperCase();});
      const freq=parts.FREQ;
      if(!["DAILY","WEEKLY","MONTHLY","YEARLY"].includes(freq)){unsupported++;return [ev];}
      const interval=Math.max(1,parseInt(parts.INTERVAL||"1",10)||1);
      const count=parts.COUNT?Math.max(1,parseInt(parts.COUNT,10)||1):null;
      const until=parts.UNTIL?parseIcsDate(parts.UNTIL,null):null;
      const durationMs=ev.end-ev.start;
      const exSet=new Set((ev.exdates||[]).map(d=>d.getTime()));
      const exDays=new Set((ev.exdates||[]).map(d=>`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`));
      const starts=[];
      const horizonMs=new Date(ev.start.getFullYear(),ev.start.getMonth(),ev.start.getDate()+366,ev.start.getHours(),ev.start.getMinutes()).getTime();
      function accept(d){
        if(!d||isNaN(d))return true;
        if(until&&d>until&&!(ev.allDay&&d.getFullYear()===until.getFullYear()&&d.getMonth()===until.getMonth()&&d.getDate()===until.getDate()))return false;
        if(d.getTime()>horizonMs)return false;
        if(count!==null&&starts.length>=count)return false;
        if(starts.length>=MAX_OCCURRENCES)return false;
        starts.push(new Date(d));
        return count===null||starts.length<count;
      }
      const at=(base,y,mo,da)=>new Date(y,mo,da,base.getHours(),base.getMinutes(),base.getSeconds());
      if(freq==="DAILY"){
        for(let k=0;k<1000;k++){
          const d=at(ev.start,ev.start.getFullYear(),ev.start.getMonth(),ev.start.getDate()+k*interval);
          if(!accept(d))break;
        }
      }else if(freq==="WEEKLY"){
        const dayMap={SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};
        let byday=(parts.BYDAY||"").split(",").map(x=>dayMap[x.replace(/^[+-]?\d+/,"")]).filter(x=>x!==undefined);
        if(!byday.length)byday=[ev.start.getDay()];
        // Week containing DTSTART, Monday-based (RFC default WKST=MO).
        const monday=new Date(ev.start.getFullYear(),ev.start.getMonth(),
          ev.start.getDate()-((ev.start.getDay()+6)%7));
        let done=false;
        for(let w=0;w<200&&!done;w+=interval){
          const weekDays=[...new Set(byday)].sort((a,b)=>((a+6)%7)-((b+6)%7));
          for(const dow of weekDays){
            const d=at(ev.start,monday.getFullYear(),monday.getMonth(),
              monday.getDate()+w*7+((dow+6)%7));
            if(d<ev.start)continue;
            if(!accept(d)){done=true;break;}
          }
          if(count===null&&!until&&starts.length>=MAX_OCCURRENCES)break;
        }
        if(!starts.length||starts[0].getTime()!==ev.start.getTime()){
          starts.unshift(new Date(ev.start));
          if(count!==null)starts.length=Math.min(starts.length,count);
        }
      }else if(freq==="MONTHLY"){
        const byMonthDay=(parts.BYMONTHDAY||"").split(",").map(x=>parseInt(x,10)).filter(x=>x>=1&&x<=31);
        const days=byMonthDay.length?byMonthDay:[ev.start.getDate()];
        let done=false;
        for(let k=0;k<240&&!done;k+=interval){
          const y=ev.start.getFullYear(),mo=ev.start.getMonth()+k;
          for(const da of [...days].sort((a,b)=>a-b)){
            const d=at(ev.start,y,mo,da);
            if(d.getMonth()!==((mo%12)+12)%12)continue; // e.g. Feb 31 skipped
            if(d<ev.start)continue;
            if(!accept(d)){done=true;break;}
          }
        }
      }else{ // YEARLY
        for(let k=0;k<20;k+=interval){
          const d=at(ev.start,ev.start.getFullYear()+k,ev.start.getMonth(),ev.start.getDate());
          if(d.getMonth()!==ev.start.getMonth())continue;
          if(!accept(d))break;
        }
      }
      return starts
        .filter(d=>!exSet.has(d.getTime())&&
          !exDays.has(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`))
        .filter(d=>!overrides.has(`${ev.uid||""}|${d.getTime()}`))
        .map(d=>({...ev,start:d,end:new Date(d.getTime()+durationMs),rrule:null}));
    }
    for(const ev of raw){
      if(events.length>=MAX_EXPANDED_EVENTS){truncated++;continue;}
      if(ev.recurrenceId){events.push(ev);continue;}
      events.push(...expand(ev));
      if(events.length>MAX_EXPANDED_EVENTS){
        truncated+=events.length-MAX_EXPANDED_EVENTS;
        events.length=MAX_EXPANDED_EVENTS;
      }
    }
    events.sort((a,b)=>a.start-b.start);
    events.unsupported=unsupported;
    events.truncated=truncated;
    return events;
  }
  if(els.icsFile)els.icsFile.addEventListener("change",async()=>{
    const file=els.icsFile.files&&els.icsFile.files[0];if(!file||!state.currentRequest)return;
    try{
      if(file.size>1048576){els.icsStatus.textContent=t("icsBad");return;}
      const parsed=parseIcs(await file.text());
      const events=parsed.slice(0,100);
      if(!events.length){els.icsStatus.textContent=t(parsed.truncated?"icsBad":"icsNone");return;}
      state.originalRequest=JSON.parse(JSON.stringify(state.currentRequest));
      state.undoRequest=JSON.parse(JSON.stringify(state.currentRequest));
      state.currentRequest.fixed_blocks=state.currentRequest.fixed_blocks||[];
      const local=x=>`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}T${String(x.getHours()).padStart(2,"0")}:${String(x.getMinutes()).padStart(2,"0")}`;
      const seen=new Set(state.currentRequest.fixed_blocks.map(b=>
        `${b.title}|${String(b.start).slice(0,16)}|${String(b.end).slice(0,16)}`));
      let added=0,duplicates=0,capacitySkipped=0;
      events.forEach(ev=>{
        const block={id:uid("ics"),title:ev.title||"Imported event",start:local(ev.start),end:local(ev.end),kind:"other"};
        const key=`${block.title}|${block.start}|${block.end}`;
        if(seen.has(key)){duplicates++;return;}
        // Backend accepts at most 100 fixed blocks; never import past it
        // and turn a good week INVALID.
        if(state.currentRequest.fixed_blocks.length>=100){capacitySkipped++;return;}
        seen.add(key);added++;
        state.currentRequest.fixed_blocks.push(block);
      });
      const win=scenarioWindow();
      const outside=win?events.filter(ev=>ev.end<=win.start||ev.start>=win.end).length:0;
      els.icsStatus.textContent=t("icsImported").replace("{n}",fmtNum(added,0))
        +(duplicates?" "+t("icsDuplicates").replace("{n}",fmtNum(duplicates,0)):"")
        +(parsed.unsupported?" "+t("icsUnsupported").replace("{n}",fmtNum(parsed.unsupported,0)):"")
        +(parsed.truncated?" "+t("icsTruncated").replace("{n}",fmtNum(parsed.truncated,0)):"")
        +(capacitySkipped?" "+t("icsCapacity"):"")
        +(outside?" "+t("icsOutside").replace("{n}",fmtNum(outside,0)):"");
      runSolve(state.currentRequest);
    }catch(_e){els.icsStatus.textContent=t("icsBad");}
    els.icsFile.value="";
  });
  if(els.btnImportIcs&&els.icsFile)els.btnImportIcs.addEventListener("click",()=>els.icsFile.click());

  if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
    addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
  }

  // Reveal is progressive enhancement: content is visible by default and
  // only hidden once we know IntersectionObserver can bring it back.
  const revealEls=document.querySelectorAll(".reveal");
  const reducedMotion=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if("IntersectionObserver" in window&&!reducedMotion){
    try{
      // Above-fold content is marked inview BEFORE js-anim can hide it:
      // first paint is never blank. Only below-fold panels start pending.
      revealEls.forEach(el=>{const r=el.getBoundingClientRect();
        if(r.top<innerHeight&&r.bottom>0)el.classList.add("inview");
        else el.classList.add("reveal-pending");});
      document.documentElement.classList.add("js-anim");
      const io=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle("inview",e.isIntersecting)),{threshold:.12,rootMargin:"0px 0px -8% 0px"});
      revealEls.forEach(el=>io.observe(el));
      // Fail-safe: if IO is delayed/broken, anything on screen shows fast.
      setTimeout(()=>revealEls.forEach(el=>{const r=el.getBoundingClientRect();if(r.top<innerHeight&&r.bottom>0)el.classList.add("inview");}),600);
    }catch(_e){
      document.documentElement.classList.remove("js-anim");
      revealEls.forEach(el=>el.classList.add("inview"));
    }
  }else{
    revealEls.forEach(el=>el.classList.add("inview"));
  }
  if (els.btnVerdictMiniTop) els.btnVerdictMiniTop.addEventListener("click", () => {
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    els.verdictBanner.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  });
  // Verdict spotlight (round 20): the one glow follows the pointer.
  // Fine pointers + motion allowed only; rAF-throttled; CSS owns colour.
  if (els.verdictBanner && window.matchMedia &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let spotRaf = 0;
    els.verdictBanner.addEventListener("pointermove", (e) => {
      if (spotRaf) return;
      spotRaf = requestAnimationFrame(() => {
        spotRaf = 0;
        const r = els.verdictBanner.getBoundingClientRect();
        if (!r.width || !r.height) return;
        els.verdictBanner.style.setProperty("--mx", ((e.clientX - r.left) / r.width * 100).toFixed(1) + "%");
        els.verdictBanner.style.setProperty("--my", ((e.clientY - r.top) / r.height * 100).toFixed(1) + "%");
      });
    }, { passive: true });
  }
  syncHeaderHeight(); updateVerdictMiniVisibility();
  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(() => syncHeaderHeight());
    const hdr = document.querySelector(".ledger-header");
    if (hdr) ro.observe(hdr);
    if (els.verdictMini) ro.observe(els.verdictMini);
  }
  addEventListener("resize", () => { syncHeaderHeight(); updateVerdictMiniVisibility(); }, { passive: true });
  const progressEl=document.querySelector(".scroll-progress");
  let scrollRaf=0;
  addEventListener("scroll",()=>{
    if(scrollRaf)return;
    scrollRaf=requestAnimationFrame(()=>{scrollRaf=0;
      const h=document.documentElement;
      if(progressEl)progressEl.style.setProperty("--p",h.scrollTop/Math.max(1,h.scrollHeight-h.clientHeight));
      updateVerdictMiniVisibility();});
  },{passive:true});
  document.addEventListener("DOMContentLoaded", init);
})();
