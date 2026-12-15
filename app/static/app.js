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
    btnSolveBottom: document.getElementById("btn-solve-bottom"),

    verdictBanner: document.getElementById("verdict-banner"),
    verdictIcon: document.getElementById("verdict-icon"),
    verdictStatusLabel: document.getElementById("verdict-status-label"),
    verdictTelemetry: document.getElementById("verdict-telemetry"),
    verdictHeadline: document.getElementById("verdict-headline"),
    verdictDetail: document.getElementById("verdict-detail"),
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
    evidenceWorkspace: document.getElementById("evidence-workspace"),
    sourceLinesList: document.getElementById("source-lines-list"),
    extractedTasksList: document.getElementById("extracted-tasks-list"),
    chkConfirmEvidence: document.getElementById("chk-confirm-evidence"),
    btnConfirmAdd: document.getElementById("btn-confirm-add"),
  };


  /* --- i18n (en / bn) + request persistence --- */
  const LANG_KEY = "feasibleweek-lang";
  const REQUEST_KEY = "feasibleweek-request-v1";
  const I18N = {
    en: {reset:"Reset",subtitle:"Your week, honestly. We check if it fits — without cutting your sleep.",demoCrunch:"Try the crunch week",demoGreedy:"See greedy fail",undoFix:"Undo fix",checkWeek:"Check my week",eyebrow:"Student wellbeing · proof, not another planner",heroTitle:"Can you actually finish this week?",heroBody:"Other planners fill your calendar and hope. FeasibleWeek proves whether the week fits without sacrificing sleep — and shows the smallest fix.",chipSleep:"🌙 Sleep protected",chipFix:"✓ Every fix re-checked",chipBangla:"বাংলা notice supported",checking:"Checking your week…",ifLonger:"If work takes longer:",weekHour:"Your week, hour by hour",scheduleSub:"Sleep and classes stay fixed. Focus work moves around them.",smartCheck:"Smart check",simpleGreedy:"Simple greedy",sleepProtected:"Sleep protected",classFixed:"Class / fixed",focusWork:"Focus work",deadline:"| Deadline",whyCantFit:"Why this week cannot fit",messageSend:"Message you can send",copyMessage:"Copy message",smallestFixes:"Smallest fixes first",howRanked:"How repairs are ranked (technical details)",tasksSleep:"Your tasks & sleep",changeCheck:"Change anything, then check again",sleepNight:"Sleep each night (hours, protected)",sleepStarts:"Sleep starts (hour 0–23)",maxFocus:"Max focus / day (h)",horizon:"Horizon (days)",task:"Task",effortH:"Effort (h)",window:"Window",flags:"Flags",action:"Action",addTask:"Add a task",title:"Title",earliest:"Earliest start",deadlinePlain:"Deadline",optional:"Optional",splittable:"Splittable (30-min blocks)",pasteNotice:"Paste a class notice",pasteLabel:"Paste assignment notice (max 8,000 chars / 150 lines)",useAi:"Use Gemini AI extraction (only if configured on server)",readNotice:"Read notice",originalLines:"Original notice lines",whatFound:"What we found — check each line",confirmEvidence:"I confirm every extracted/edited field against the highlighted source lines.",looksRight:"Looks right — add tasks",weekFits:"Week fits",noConclusion:"No conclusion yet",applyFix:"Apply fix",preview:"Preview",remove:"Remove",required:"Required",available:"Available",shortfall:"Shortfall",busyWindow:"Busy window",tasksClash:"Tasks that clash:",techDetails:"Technical details",moreFixes:"more fixes",hour:"Hour",noBlocks:"No scheduled blocks on this day.",backendFailed:"Backend request failed",low:"Low",expected:"Expected",high:"High"},
    bn: {reset:"রিসেট",subtitle:"আপনার সপ্তাহ, সত্যভাবে। ঘুম না কেটে সপ্তাহটা ধরে কিনা আমরা যাচাই করি।",demoCrunch:"চাপের সপ্তাহ দেখুন",demoGreedy:"গ্রিডি ব্যর্থ দেখুন",undoFix:"ফিক্স বাতিল",checkWeek:"আমার সপ্তাহ যাচাই করুন",eyebrow:"শিক্ষার্থী কল্যাণ · প্রমাণ, আরেকটা প্ল্যানার নয়",heroTitle:"এই সপ্তাহটা আসলেই শেষ করতে পারবেন?",heroBody:"অন্য প্ল্যানার ক্যালেন্ডার ভরে আশা করে। FeasibleWeek প্রমাণ করে ঘুম না কেটে সপ্তাহ ধরে কিনা — আর সবচেয়ে ছোট ফিক্স দেখায়।",chipSleep:"🌙 ঘুম সুরক্ষিত",chipFix:"✓ প্রতিটি ফিক্স আবার যাচাই",chipBangla:"বাংলা নোটিশ সমর্থিত",checking:"আপনার সপ্তাহ যাচাই হচ্ছে…",ifLonger:"কাজ বেশি সময় নিলে:",weekHour:"আপনার সপ্তাহ, ঘণ্টায় ঘণ্টায়",scheduleSub:"ঘুম ও ক্লাস স্থির থাকে। মনোযোগের কাজ তার চারপাশে সরে।",smartCheck:"স্মার্ট যাচাই",simpleGreedy:"সাধারণ গ্রিডি",sleepProtected:"ঘুম সুরক্ষিত",classFixed:"ক্লাস / স্থির",focusWork:"মনোযোগের কাজ",deadline:"| শেষ সময়",whyCantFit:"কেন এই সপ্তাহ ধরছে না",messageSend:"পাঠানোর মতো বার্তা",copyMessage:"বার্তা কপি করুন",smallestFixes:"সবচেয়ে ছোট ফিক্স আগে",howRanked:"ফিক্সের ক্রম কীভাবে (কারিগরি বিবরণ)",tasksSleep:"আপনার কাজ ও ঘুম",changeCheck:"কিছু বদলে আবার যাচাই করুন",sleepNight:"প্রতি রাতে ঘুম (ঘণ্টা, সুরক্ষিত)",sleepStarts:"ঘুম শুরু (ঘণ্টা ০–২৩)",maxFocus:"দিনে সর্বোচ্চ মনোযোগ (ঘণ্টা)",horizon:"সময়সীমা (দিন)",task:"কাজ",effortH:"সময় (ঘণ্টা)",window:"সময়কাল",flags:"চিহ্ন",action:"কাজ",addTask:"কাজ যোগ করুন",title:"শিরোনাম",earliest:"সবচেয়ে আগে শুরু",deadlinePlain:"শেষ সময়",optional:"ঐচ্ছিক",splittable:"ভাগ করা যায় (৩০-মিনিট ব্লক)",pasteNotice:"ক্লাসের নোটিশ পেস্ট করুন",pasteLabel:"অ্যাসাইনমেন্ট নোটিশ পেস্ট করুন (সর্বোচ্চ ৮,০০০ অক্ষর / ১৫০ লাইন)",useAi:"Gemini AI ব্যবহার করুন (সার্ভারে থাকলে)",readNotice:"নোটিশ পড়ুন",originalLines:"মূল নোটিশের লাইন",whatFound:"যা পেয়েছি — প্রতিটি লাইন যাচাই করুন",confirmEvidence:"হাইলাইট করা লাইনের সঙ্গে প্রতিটি তথ্য যাচাই করেছি।",looksRight:"ঠিক আছে — কাজ যোগ করুন",weekFits:"সপ্তাহ ধরে",noConclusion:"এখনো সিদ্ধান্ত নয়",applyFix:"ফিক্স প্রয়োগ করুন",preview:"দেখুন",remove:"মুছুন",required:"প্রয়োজন",available:"পাওয়া যাবে",shortfall:"ঘাটতি",busyWindow:"ব্যস্ত সময়কাল",tasksClash:"যে কাজগুলো ধাক্কা খাচ্ছে:",techDetails:"কারিগরি বিবরণ",moreFixes:"আরও ফিক্স",hour:"ঘণ্টা",noBlocks:"এই দিনে কোনো ব্লক নেই।",backendFailed:"সার্ভারে অনুরোধ ব্যর্থ",low:"কম",expected:"প্রত্যাশিত",high:"বেশি"}
  };
  function storedLang(){try{return localStorage.getItem(LANG_KEY)==="bn"?"bn":"en";}catch(_e){return "en";}}
  state.lang = storedLang();
  function locale(){return state.lang==="bn"?"bn-BD":"en-GB";}
  function t(key){return (I18N[state.lang]&&I18N[state.lang][key])||I18N.en[key]||key;}
  function fmtNum(n,digits=1){return new Intl.NumberFormat(locale(),{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Number(n));}
  function fmtHours(n){return fmtNum(n,1)+(state.lang==="bn"?" ঘণ্টা":"h");}
  function applyI18n(){
    document.documentElement.lang = state.lang==="bn"?"bn":"en";
    document.querySelectorAll("[data-i18n]").forEach(el=>{const v=t(el.dataset.i18n);if(v)el.textContent=v;});
    if(els.btnLang){els.btnLang.textContent=state.lang==="bn"?"English":"বাংলা";els.btnLang.setAttribute("aria-pressed",String(state.lang==="bn"));}
  }
  function persistRequest(){
    try{if(state.currentRequest)localStorage.setItem(REQUEST_KEY,JSON.stringify(state.currentRequest));}catch(_e){/* quota/private mode: non-fatal */}
  }
  function restoreRequest(){
    try{const raw=localStorage.getItem(REQUEST_KEY);if(!raw)return null;const r=JSON.parse(raw);
      if(r&&Array.isArray(r.tasks)&&r.start_datetime)return r;}catch(_e){/* corrupted: ignore */}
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

  function formatShortTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function formatShortDayTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const day = d.toLocaleDateString(locale(), { weekday: "short", month: "short", day: "numeric" });
    const tm = d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", hour12: false });
    return `${day} ${tm}`;
  }

  function toDatetimeLocalValue(iso) {
    if (!iso) return "";
    const m=String(iso).match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/); if(m) return `${m[1]}T${m[2]}`;
    const d=new Date(iso); if(Number.isNaN(d.getTime())) return "";
    const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function localNowIso(){const d=new Date(),p=n=>String(n).padStart(2,"0"),off=-d.getTimezoneOffset(),sign=off>=0?"+":"-",ao=Math.abs(off);return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${sign}${p(Math.floor(ao/60))}:${p(ao%60)}`;}
  function uid(prefix){return prefix+"_"+(crypto.randomUUID?crypto.randomUUID().slice(0,8):Date.now()+"_"+Math.random().toString(16).slice(2,8));}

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

  async function runSolve(requestObj) {
    els.btnResolveTop.disabled = true;
    els.btnSolveBottom.disabled = true;
    try {
      const resp = await fetch("/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestObj),
      });
      let data = null;
      try { data = await resp.json(); } catch (_e) { data = null; }
      if (!data || (!data.status && !resp.ok)) {
        renderNetworkError((data && data.detail) || `Request failed (${resp.status}).`);
        return;
      }
      state.currentRequest = JSON.parse(JSON.stringify(requestObj));
      state.currentSolution = data;
      persistRequest();
      renderAll();
    } catch (err) {
      renderNetworkError("Could not reach /solve endpoint.");
    } finally {
      els.btnResolveTop.disabled = false;
      els.btnSolveBottom.disabled = false;
    }
  }

  function renderNetworkError(message) {
    // Clear every stale result panel: an old proof/repair must never sit
    // beside a fresh error as if it were current.
    state.currentSolution = null;
    els.verdictBanner.setAttribute("data-status", "UNKNOWN");
    clearNode(els.verdictIcon);
    els.verdictIcon.appendChild(makeSvgIcon("UNKNOWN"));
    els.verdictStatusLabel.textContent = "ERROR";
    els.verdictHeadline.textContent = t("backendFailed");
    els.verdictDetail.textContent = message;
    clearNode(els.verdictTelemetry);
    clearNode(els.validationErrorsBox); els.validationErrorsBox.hidden = true;
    els.uncertaintyStrip.hidden = true;
    els.greedyCaption.hidden = true; els.greedyCaption.textContent = "";
    els.overflowAnnotation.hidden = true; els.overflowAnnotation.textContent = "";
    clearNode(els.weekGridDesktop); clearNode(els.weekGridMobile);
    clearNode(els.proofBody); els.proofMinimalityTag.hidden = true;
    els.draftContainer.hidden = true; els.renegotiationDraft.textContent = "";
    clearNode(els.repairsList);
    els.costDisclosureDetails.hidden = true; els.costDisclosure.textContent = "";
  }

  function renderVerdict() {
    const sol = state.currentSolution;
    if (!sol) return;

    els.verdictBanner.setAttribute("data-status", sol.status);
    clearNode(els.verdictIcon);
    els.verdictIcon.appendChild(makeSvgIcon(sol.status));
    els.verdictStatusLabel.textContent = sol.status;
    els.verdictHeadline.textContent = sol.verdict_headline;
    els.verdictDetail.textContent = sol.verdict_detail;

    clearNode(els.verdictTelemetry);
    if (sol.stats) {
      const items = [
        `CP-SAT: ${sol.stats.status_name}`,
        `Wall: ${fmtNum(sol.stats.wall_time_s, 3)}s`,
        `Protected Sleep: ${fmtHours(sol.stats.sleep_slots_protected * 0.5)}`,
        `Task Effort: ${fmtHours(sol.stats.task_slots_required * 0.5)}`,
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
    if (sol.validation_errors && sol.validation_errors.length > 0) {
      els.validationErrorsBox.hidden = false;
      const ul = document.createElement("ul");
      ul.style.margin = "0";
      ul.style.paddingLeft = "18px";
      for (const e of sol.validation_errors) {
        const li = document.createElement("li");
        li.textContent = e;
        ul.appendChild(li);
      }
      els.validationErrorsBox.appendChild(ul);
    } else {
      els.validationErrorsBox.hidden = true;
    }

    if (sol.uncertainty) {
      els.uncertaintyStrip.hidden = false;
      const u = sol.uncertainty;
      els.bandLow.textContent = `${t("low")} (${fmtHours(u.low_total_hours)}): ${u.low_status}`;
      els.bandExpected.textContent = `${t("expected")} (${fmtHours(u.expected_total_hours)}): ${u.expected_status}`;
      els.bandHigh.textContent = `${t("high")} (${fmtHours(u.high_total_hours)}): ${u.high_status}`;
      els.bandVerdict.textContent = u.label.toUpperCase();
      els.uncertaintyCaption.textContent =
        `${u.explanation} Honesty note: CP-SAT proves feasibility only over modeled tasks, fixed blocks, sleep, and daily caps; UNKNOWN timeouts are never treated as infeasible.`;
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
      const dayStart = new Date(baseDay.getTime() + d * 86400000);
      const dayEnd = new Date(dayStart.getTime() + 86400000);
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

    if (sol.greedy_comparison) {
      const g = sol.greedy_comparison;
      els.greedyCaption.hidden = false;
      const missedText =
        g.greedy_missed_tasks.length > 0
          ? ` | Greedy missed: ${g.greedy_missed_tasks.join(", ")}`
          : "";
      els.greedyCaption.textContent =
        `Algorithm Comparison — CP-SAT: ${g.solver_succeeded ? "FEASIBLE" : "FAILED"} | Greedy EDF: ${g.greedy_succeeded ? "FEASIBLE" : "FAILED"} (${g.greedy_scheduled_hours}h placed${missedText}). ${g.explanation}`;
    } else {
      els.greedyCaption.hidden = true;
    }

    // Infeasible overflow: name the work that has no slot (backend numbers only)
    if (sol.status === "INFEASIBLE" && sol.certificate) {
      const c = sol.certificate;
      els.overflowAnnotation.hidden = false;
      els.overflowAnnotation.textContent =
        `No slot for ${c.shortfall_hours.toFixed(1)}h of work before ` +
        `${formatShortDayTime(c.window_end)} — ${c.minimal_conflict_titles.join(", ")} ` +
        `need ${c.required_hours.toFixed(1)}h but only ${c.available_hours.toFixed(1)}h ` +
        `are free without cutting sleep. See smallest fixes.`;
    } else {
      els.overflowAnnotation.hidden = true;
      els.overflowAnnotation.textContent = "";
    }

    const days = buildDayList();
    const sleepBlocks = sol.sleep_windows || [];
    const mainBlocks = isGreedy
      ? (sol.scheduled_blocks || []).filter((b) => b.kind === "fixed").concat(
          (sol.greedy_comparison && sol.greedy_comparison.greedy_blocks) || []
        )
      : sol.scheduled_blocks || [];

    const allBlocks = sleepBlocks.concat(mainBlocks);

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
      const tick = document.createElement("div");
      tick.className = "time-tick";
      tick.style.top = `${(h / 24) * 100}%`;
      tick.textContent = `${String(h).padStart(2, "0")}:00`;
      axisBody.appendChild(tick);
    }
    axisCol.appendChild(axisBody);
    els.weekGridDesktop.appendChild(axisCol);

    // Mobile chronological timeline
    clearNode(els.weekGridMobile);

    for (const { dayStart, dayEnd } of days) {
      const dayLabel = dayStart.toLocaleDateString(locale(), {
        weekday: "short",
        month: "short",
        day: "numeric",
      });

      const dayCol = document.createElement("div");
      dayCol.className = "day-col";
      const colHdr = document.createElement("div");
      colHdr.className = "day-col-header";
      colHdr.textContent = dayLabel;
      dayCol.appendChild(colHdr);

      const colBody = document.createElement("div");
      colBody.className = "day-col-body";
      for (let h = 0; h < 24; h += 3) {
        const rule = document.createElement("div");
        rule.className = "hour-rule";
        rule.style.top = `${(h / 24) * 100}%`;
        colBody.appendChild(rule);
      }

      const mobileCard = document.createElement("div");
      mobileCard.className = "mobile-day-card";
      const mobileTitle = document.createElement("h3");
      mobileTitle.className = "mobile-day-title";
      mobileTitle.textContent = dayLabel;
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

      for (const seg of daySegments) {
        const { blk, clipStart, clipEnd, startMin, durMin } = seg;
        const box = document.createElement("div");
        const isGreedyBlk = isGreedy && blk.kind === "task";
        const kindClass = isGreedyBlk ? "grid-block-greedy" : `grid-block-${blk.kind}`;
        box.className = `grid-block ${kindClass}`;
        box.style.top = `${(startMin / 1440) * 100}%`;
        box.style.height = `max(16px, ${(durMin / 1440) * 100}%)`;

        const tLabel = `${new Date(clipStart).toLocaleTimeString(locale(), {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })}-${new Date(clipEnd).toLocaleTimeString(locale(), {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })}`;

        const tagPrefix =
          blk.kind === "sleep"
            ? "[SLEEP]"
            : blk.kind === "fixed"
            ? "[FIXED]"
            : isGreedyBlk
            ? "[GREEDY]"
            : "[FOCUS]";

        const timeSpan = document.createElement("span");
        timeSpan.className = "grid-block-time";
        timeSpan.textContent = `${tagPrefix} ${tLabel}`;
        const titleSpan = document.createElement("span");
        titleSpan.textContent = blk.label;
        box.appendChild(timeSpan);
        box.appendChild(titleSpan);
        box.title = `${tagPrefix} ${blk.label} (${tLabel})`;
        colBody.appendChild(box);

        // Mobile item
        const li = document.createElement("li");
        li.className = `mobile-slot-item ${kindClass}`;
        const left = document.createElement("span");
        left.textContent = `${tagPrefix} ${blk.label}`;
        const right = document.createElement("span");
        right.className = "mono-tag";
        right.textContent = tLabel;
        li.appendChild(left);
        li.appendChild(right);
        mobileList.appendChild(li);
      }

      // Deadline lines on proportional geometry
      for (const task of req.tasks) {
        const dl = new Date(task.deadline);
        if (dl >= dayStart && dl < dayEnd) {
          const min = (dl.getTime() - dayStart.getTime()) / 60000;
          const marker = document.createElement("div");
          marker.className = "deadline-marker";
          marker.style.top = `${(min / 1440) * 100}%`;
          const tag = document.createElement("span");
          tag.className = "deadline-marker-tag";
          tag.textContent = `DUE ${task.id}`;
          marker.appendChild(tag);
          colBody.appendChild(marker);
        }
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
  }

  function renderProofReceipt() {
    const sol = state.currentSolution;
    if (!sol) return;
    clearNode(els.proofBody);

    if (sol.certificate) {
      const c = sol.certificate;
      els.proofMinimalityTag.hidden = false;
      els.proofMinimalityTag.textContent = c.minimality_proven
        ? "Clash checked by re-solving"
        : "Clash not fully checked";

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
      for (const title of c.minimal_conflict_titles) {
        const li = document.createElement("li");
        li.textContent = title;
        ul.appendChild(li);
      }
      els.proofBody.appendChild(ul);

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
      p.textContent =
        sol.status === "FEASIBLE"
          ? "0.0h shortfall. CP-SAT found a complete 30-min slot assignment respecting sleep, fixed commitments, earliest_start, deadlines, and daily caps."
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
      p.textContent =
        sol.status === "FEASIBLE"
          ? "No repair needed — current workload is feasible. Use Revert to Original if inspecting a patched state."
          : "No single-step candidate repairs generated for this state.";
      els.repairsList.appendChild(p);
      return;
    }

    const PLAIN_LABELS = {
      drop_optional: "Drop optional task",
      extension_24h: "Extend deadline +24h",
      scope_minus_30: "Reduce scope 30%",
      split: "Split task into smaller blocks",
    };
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
      desc.textContent = rep.description;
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
      bef.textContent = `Before: ${rep.before_summary}`;
      const aft = document.createElement("span");
      aft.textContent = `After:  ${rep.after_summary}`;
      diff.appendChild(bef);
      diff.appendChild(aft);
      tech.appendChild(diff);
      card.appendChild(tech);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = rep.fixes_infeasibility ? "btn btn-primary" : "btn btn-secondary";
      btn.textContent = rep.fixes_infeasibility ? t("applyFix") : t("preview");
      btn.addEventListener("click", () => {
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
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 5;
      td.textContent = "No tasks in ledger yet. Add a task below or parse a notice.";
      tr.appendChild(td);
      els.tasksTbody.appendChild(tr);
      return;
    }

    req.tasks.forEach((task, idx) => {
      const tr = document.createElement("tr");

      const tdTitle = document.createElement("td");
      tdTitle.textContent = task.title;
      tr.appendChild(tdTitle);

      const tdEff = document.createElement("td");
      tdEff.style.fontFamily = "var(--font-mono)";
      tdEff.textContent = fmtHours(task.effort_hours);
      tr.appendChild(tdEff);

      const tdWin = document.createElement("td");
      tdWin.style.fontFamily = "var(--font-mono)";
      tdWin.style.fontSize = "12px";
      const es = task.earliest_start ? formatShortDayTime(task.earliest_start) : "Start";
      const dl = formatShortDayTime(task.deadline);
      tdWin.textContent = `${es} -> ${dl}`;
      tr.appendChild(tdWin);

      const tdFlags = document.createElement("td");
      const flags = [];
      if (task.optional) flags.push("optional");
      if (!task.splittable) flags.push("non-splittable");
      tdFlags.textContent = flags.length ? flags.join(", ") : "mandatory";
      tr.appendChild(tdFlags);

      const tdAct = document.createElement("td");
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-secondary btn-sm";
      delBtn.textContent = t("remove");
      delBtn.addEventListener("click", () => {
        state.currentRequest.tasks.splice(idx, 1);
        runSolve(state.currentRequest);
      });
      tdAct.appendChild(delBtn);
      tr.appendChild(tdAct);

      els.tasksTbody.appendChild(tr);
    });
  }

  function renderAll() {
    updateRevertVisibility();
    renderVerdict();
    renderWeekGrid();
    renderProofReceipt();
    renderRepairs();
    renderTasksTable();
  }

  function loadScenario(scenarioKey) {
    if (!state.demoBundle) return;
    const scenario = state.demoBundle.scenarios[scenarioKey];
    if (!scenario) return;
    state.originalRequest = JSON.parse(JSON.stringify(scenario.request));
    state.currentRequest = JSON.parse(JSON.stringify(scenario.request));
    state.currentSolution = JSON.parse(JSON.stringify(scenario.initial_solution));
    state.viewMode = "cpsat";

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
        ["title", "Title", "text", task.title],
        ["deadline", "Deadline (ISO)", "text", task.deadline],
        ["effort_hours", "Effort (hours)", "number", task.effort_hours],
        ["earliest_start", "Earliest Start (ISO)", "text", task.earliest_start],
        ["optional", "Optional (true/false)", "text", task.optional],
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
            ? `Cited Line [${cf.source_line_index}]`
            : "null (missing)";
        head.appendChild(lbl);
        head.appendChild(citeTag);

        const input = document.createElement("input");
        input.type = inputType;
        if (inputType === "number") input.step = "0.5";
        input.dataset.fieldKey = key;
        input.value = cf.value === null || cf.value === undefined ? "" : String(cf.value);
        input.placeholder = "null — enter manually if needed";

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

  async function init() {
    applyI18n();
    try {
      const healthResp = await fetch("/health");
      if (healthResp.ok) {
        const h = await healthResp.json();
        state.aiConfigured = Boolean(h.ai_configured);
        els.aiModeStatus.textContent = state.aiConfigured
          ? "AI: Optional (Gemini configured)"
          : "AI: Off (Deterministic)";
      }
    } catch (_e) {
      // Non-fatal
    }

    try {
      const demoResp = await fetch("/demo");
      const demo = await demoResp.json();
      state.demoBundle = demo;
      els.syntheticBadge.hidden = false;
      els.syntheticBadge.textContent = "SYNTHETIC DEMO DATA";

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

      const saved = restoreRequest();
      if (saved) {
        state.originalRequest = JSON.parse(JSON.stringify(saved));
        state.currentRequest = JSON.parse(JSON.stringify(saved));
        els.syntheticBadge.hidden = true;
        await runSolve(saved);
      } else {
        loadScenario("sust_crunch_week");
      }
    } catch (_err) {
      renderNetworkError("Failed to load initial demo from /demo.");
    }
  }

  // Event wiring
  if (els.btnLang) els.btnLang.addEventListener("click", () => {
    state.lang = state.lang === "bn" ? "en" : "bn";
    try { localStorage.setItem(LANG_KEY, state.lang); } catch (_e) {}
    applyI18n();
    if (state.currentSolution) renderAll();
  });
  if (els.btnReset) els.btnReset.addEventListener("click", () => {
    clearPersistedRequest();
    loadScenario("sust_crunch_week");
  });
  els.btnDemoCrunch.addEventListener("click", () => loadScenario("sust_crunch_week"));
  els.btnDemoGreedy.addEventListener("click", () => loadScenario("greedy_counterexample"));

  els.btnRevert.addEventListener("click", () => {
    if (state.originalRequest) {
      runSolve(JSON.parse(JSON.stringify(state.originalRequest)));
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
      els.copyStatus.textContent = "Renegotiation draft copied to clipboard.";
    } catch (_e) {
      els.copyStatus.textContent = "Select and copy the draft text manually.";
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
      els.parseErrorBox.textContent = "Paste an assignment notice before parsing.";
      return;
    }
const refDt = localNowIso();
    try {
      const resp = await fetch("/parse-notice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notice_text: text,
          use_ai: els.chkUseAi.checked,
          reference_datetime: refDt,
        }),
      });
      const data = await resp.json();
      renderParsedEvidence(data);
    } catch (_e) {
      els.parseErrorBox.hidden = false;
      els.parseErrorBox.textContent = "Failed to reach /parse-notice endpoint.";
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
        const inp = card.querySelector(`input[data-field-key="${k}"]`);
        return inp ? inp.value.trim() : "";
      };
      const title = getVal("title");
      const deadline = getVal("deadline");
      const effort = Number(getVal("effort_hours"));
      if (!title || !deadline || !Number.isFinite(effort) || effort <= 0) {
        els.parseErrorBox.hidden = false;
        els.parseErrorBox.textContent =
          "Confirmed tasks require non-empty title, valid deadline (ISO), and positive effort_hours.";
        return;
      }
      const es = getVal("earliest_start") || null;
      const optStr = getVal("optional").toLowerCase();
      const optional = optStr === "true";

      state.currentRequest.tasks.push({
        id: uid("parsed"),
        title,
        effort_hours: effort,
        earliest_start: es,
        deadline,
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

  // Reveal is progressive enhancement: content is visible by default and
  // only hidden once we know IntersectionObserver can bring it back.
  const revealEls=document.querySelectorAll(".reveal");
  const reducedMotion=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if("IntersectionObserver" in window&&!reducedMotion){
    document.documentElement.classList.add("js-anim");
    const io=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle("inview",e.isIntersecting)),{threshold:.12,rootMargin:"0px 0px -8% 0px"});
    revealEls.forEach((el,i)=>{el.style.transitionDelay=(i%4*45)+"ms";io.observe(el);});
    // Safety net: never leave content hidden if IO misbehaves.
    setTimeout(()=>revealEls.forEach(el=>{const r=el.getBoundingClientRect();if(r.top<innerHeight&&r.bottom>0)el.classList.add("inview");}),1500);
  }else{
    revealEls.forEach(el=>el.classList.add("inview"));
  }
  addEventListener("scroll",()=>{const h=document.documentElement,p=h.scrollTop/Math.max(1,h.scrollHeight-h.clientHeight);document.querySelector(".scroll-progress")?.style.setProperty("--p",p);},{passive:true});
  document.addEventListener("DOMContentLoaded", init);
})();
