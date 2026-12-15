/* FeasibleWeek render templates (en <-> bn). Pure functions: every
   user-facing sentence about a solve result is built client-side from the
   backend's STRUCTURED fields (status, hours, titles, dates). The backend's
   English prose is shown only inside "Technical details". UMD so Node tests
   can load it without a browser. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FWI18N = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DICT = {
    en: {
      headFits: "Your week fits — sleep protected",
      headShort: "This week doesn't fit — short by {h}",
      headClash: "No valid arrangement — tasks clash in time",
      headUnknown: "No conclusion yet — solver timed out",
      headInvalid: "Check these fields and try again",
      detFits: "Scheduled {n} task(s) with {sleep} of sleep protected each night. Focus is in {blocks} block(s) with {sw} context switch(es).",
      detShort: "{titles} need {req}, but only {avail} is free without cutting sleep.",
      detClash: "{titles} cannot all be packed: block contiguity or staggered windows, not a capacity deficit.",
      detUnknown: "No proof within the time budget. This is not treated as infeasible.",
      detInvalid: "Some fields failed validation. Fix the items below.",
      overflow: "No slot for {short} of work before {when} — {titles} need {req} but only {avail} is free without cutting sleep. See ranked fixes.",
      certBasisT: "{avail} counts only 30-minute slots in the busy window outside sleep and fixed blocks, under the {cap} daily focus cap and a break after every {run} of focus.",
      asm30: "Work is modeled in 30-minute slots; effort is rounded up to the next slot.",
      asmSleep: "Sleep is a hard constraint and is never cut to make the week fit.",
      asmScope: "Only the supplied tasks, fixed blocks, earliest starts, deadlines and caps are modeled.",
      asmMinYes: "The clash set is deletion-minimal: removing any one listed task was re-solved.",
      asmMinNo: "Minimality is NOT proven for this clash set; treat it as a clash set, not the smallest one.",
      asmShort0: "A 0.0h shortfall means the clash is structural, not a capacity deficit.",
      asmShort: "Shortfall is required minus available hours inside the busy window only.",
      sensCap: "Honesty note: checked only over modeled tasks, fixed blocks, sleep and daily caps; a timeout is never treated as infeasible.",
      sFEASIBLE: "FEASIBLE", sINFEASIBLE: "INFEASIBLE", sUNKNOWN: "UNKNOWN", sINVALID: "INVALID",
      uLabel_robustly_feasible: "ROBUSTLY FEASIBLE", uLabel_fragile: "FRAGILE", uLabel_infeasible: "INFEASIBLE", uLabel_unknown: "UNKNOWN", uLabel_invalid: "INVALID",
      partialLine: "Best effort: {placed} placed, {unplaced} unplaced.",
      unplacedItem: "{title}: {h} unplaced{opt}",
      optTag: " (optional)",
      partialBasis: "Best effort, not a proof: required work first, then optional, earliest deadline first.",
      slackTitle: "Free focus time per day",
      slackItem: "{day}: {h} free",
      slackBasis: "Upper bound: open slots under the daily cap minus scheduled focus; the break rule can lower it.",
      unitH: "h", sep: ", "
    },
    bn: {
      headFits: "আপনার সপ্তাহ ধরে — ঘুম সুরক্ষিত",
      headShort: "এই সপ্তাহ ধরছে না — {h} ঘাটতি",
      headClash: "কোনো বৈধ সাজানো নেই — কাজগুলো সময়ে ধাক্কা খাচ্ছে",
      headUnknown: "এখনো সিদ্ধান্ত নয় — সময় শেষ",
      headInvalid: "এই ঘরগুলো দেখে আবার চেষ্টা করুন",
      detFits: "প্রতি রাতে {sleep} ঘুম সুরক্ষিত রেখে {n}টি কাজ সাজানো হয়েছে। মনোযোগ {blocks}টি ব্লকে, কাজ বদল {sw}বার।",
      detShort: "{titles} কাজে {req} লাগবে, কিন্তু ঘুম না কেটে মাত্র {avail} খালি।",
      detClash: "{titles} একসাথে বসানো যাচ্ছে না: ব্লক পরপর বসানো বা আলাদা সময়কালের কারণে, ঘণ্টার ঘাটতি নয়।",
      detUnknown: "সময়সীমার মধ্যে প্রমাণ পাওয়া যায়নি। এটাকে অসম্ভব ধরা হয়নি।",
      detInvalid: "কিছু তথ্য যাচাইয়ে ব্যর্থ হয়েছে। নিচের ভুলগুলো ঠিক করুন।",
      overflow: "{when} এর আগে {short} কাজের জায়গা নেই — {titles} কাজে {req} লাগবে, ঘুম না কেটে মাত্র {avail} খালি। ক্রম অনুযায়ী ফিক্স দেখুন।",
      certBasisT: "{avail} বলতে ব্যস্ত সময়কালের ভেতরে ঘুম ও স্থির ব্লকের বাইরের ৩০-মিনিট স্লট ধরা হয়েছে, দৈনিক মনোযোগের সীমা {cap} ও প্রতি {run} মনোযোগের পর বিরতি মেনে।",
      asm30: "কাজ ৩০-মিনিটের স্লটে মডেল করা হয়; সময় পরের স্লটে উপরে তোলা হয়।",
      asmSleep: "ঘুম কঠোর শর্ত — সপ্তাহ মেলাতে ঘুম কখনো কাটা হয় না।",
      asmScope: "শুধু দেওয়া কাজ, স্থির ব্লক, শুরুর সময়, শেষ সময় ও সীমা মডেল করা হয়েছে।",
      asmMinYes: "ধাক্কার তালিকা ন্যূনতম: যেকোনো একটি কাজ বাদ দিয়ে আবার সমাধান করা হয়েছে।",
      asmMinNo: "এই তালিকার ন্যূনতমতা প্রমাণিত নয়; এটাকে ধাক্কার তালিকা ধরুন, সবচেয়ে ছোট নয়।",
      asmShort0: "০.০ ঘণ্টা ঘাটতি মানে ধাক্কাটা কাঠামোগত, ঘণ্টার ঘাটতি নয়।",
      asmShort: "ঘাটতি = প্রয়োজনীয় ঘণ্টা বাদ পাওয়া যাবে এমন ঘণ্টা, শুধু ব্যস্ত সময়কালের ভেতরে।",
      sensCap: "সততা নোট: শুধু দেওয়া কাজ, স্থির ব্লক, ঘুম ও দৈনিক সীমার উপর যাচাই। সময় শেষ হলে অসম্ভব ধরা হয় না।",
      sFEASIBLE: "ধরে", sINFEASIBLE: "ধরে না", sUNKNOWN: "অজানা", sINVALID: "ভুল",
      uLabel_robustly_feasible: "শক্তভাবে ধরে", uLabel_fragile: "নড়বড়ে", uLabel_infeasible: "ধরে না", uLabel_unknown: "অজানা", uLabel_invalid: "ভুল",
      partialLine: "যতটা সম্ভব: {placed} বসানো, {unplaced} বসানো যায়নি।",
      unplacedItem: "{title}: {h} বসানো যায়নি{opt}",
      optTag: " (ঐচ্ছিক)",
      partialBasis: "যতটা সম্ভব বসানো, প্রমাণ নয়: আগে আবশ্যিক কাজ, তারপর ঐচ্ছিক, কাছের শেষ সময় আগে।",
      slackTitle: "প্রতিদিন খালি মনোযোগের সময়",
      slackItem: "{day}: {h} খালি",
      slackBasis: "ঊর্ধ্বসীমা: দৈনিক সীমার মধ্যে খালি স্লট বাদ সাজানো কাজ; বিরতির নিয়মে কমতে পারে।",
      unitH: "ঘণ্টা", sep: ", "
    }
  };

  function loc(lang) { return lang === "bn" ? "bn-BD" : "en-GB"; }
  function dict(lang) { return DICT[lang === "bn" ? "bn" : "en"]; }
  function tpl(lang, key, vars) {
    var s = dict(lang)[key] || DICT.en[key] || key;
    return s.replace(/\{(\w+)\}/g, function (_m, k) { return vars && vars[k] != null ? String(vars[k]) : ""; });
  }
  function num(n, lang, d) {
    d = d == null ? 1 : d;
    return new Intl.NumberFormat(loc(lang), { minimumFractionDigits: d, maximumFractionDigits: d }).format(Number(n));
  }
  function hours(n, lang) {
    var u = dict(lang).unitH;
    return num(n, lang, 1) + (lang === "bn" ? " " + u : u);
  }
  function day(iso, lang) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString(loc(lang), { weekday: "short", month: "short", day: "numeric" });
  }
  function time(iso, lang) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleTimeString(loc(lang), { hour: "2-digit", minute: "2-digit", hour12: false });
  }
  function dayTime(iso, lang) { return day(iso, lang) + " " + time(iso, lang); }
  function titles(c, lang) { return (c.minimal_conflict_titles || []).join(dict(lang).sep); }

  function headline(sol, lang) {
    if (sol.status === "FEASIBLE") return tpl(lang, "headFits");
    if (sol.status === "INFEASIBLE") {
      var c = sol.certificate;
      return c && c.shortfall_hours > 0 ? tpl(lang, "headShort", { h: hours(c.shortfall_hours, lang) }) : tpl(lang, "headClash");
    }
    return tpl(lang, sol.status === "UNKNOWN" ? "headUnknown" : "headInvalid");
  }
  function detail(sol, req, lang) {
    var st = sol.stats || {};
    if (sol.status === "FEASIBLE") {
      return tpl(lang, "detFits", {
        n: num((req.tasks || []).length, lang, 0), sleep: hours(req.sleep_hours_per_night || 0, lang),
        blocks: num(st.focus_blocks || 0, lang, 0), sw: num(st.context_switches || 0, lang, 0)
      });
    }
    if (sol.status === "INFEASIBLE" && sol.certificate) {
      var c = sol.certificate;
      return c.shortfall_hours > 0
        ? tpl(lang, "detShort", { titles: titles(c, lang), req: hours(c.required_hours, lang), avail: hours(c.available_hours, lang) })
        : tpl(lang, "detClash", { titles: titles(c, lang) });
    }
    return tpl(lang, sol.status === "UNKNOWN" ? "detUnknown" : "detInvalid");
  }
  function overflow(c, lang) {
    return tpl(lang, "overflow", {
      short: hours(c.shortfall_hours, lang), when: dayTime(c.window_end, lang), titles: titles(c, lang),
      req: hours(c.required_hours, lang), avail: hours(c.available_hours, lang)
    });
  }
  function capacityBasis(c, req, lang) {
    return tpl(lang, "certBasisT", {
      avail: lang === "bn" ? "পাওয়া যাবে" : "available_hours",
      cap: hours(req.max_focus_hours_per_day, lang), run: hours(req.max_contiguous_focus_hours, lang)
    });
  }
  function assumptions(c, lang) {
    return ["asm30", "asmSleep", "asmScope", c.minimality_proven ? "asmMinYes" : "asmMinNo",
      c.shortfall_hours === 0 ? "asmShort0" : "asmShort"].map(function (k) { return tpl(lang, k); });
  }
  function statusName(s, lang) { return dict(lang)["s" + s] || s; }
  function sensitivityLabel(l, lang) { return dict(lang)["uLabel_" + l] || String(l).toUpperCase(); }
  function sensitivityCaption(u, lang) {
    return (lang === "bn" ? "" : u.explanation + " ") + tpl(lang, "sensCap");
  }
  function partialSummary(pp, lang) {
    return tpl(lang, "partialLine", { placed: hours(pp.placed_hours, lang), unplaced: hours(pp.unplaced_hours, lang) });
  }
  function unplacedItems(pp, lang) {
    return (pp.unplaced || []).map(function (u) {
      return tpl(lang, "unplacedItem", { title: u.title, h: hours(u.hours, lang), opt: u.optional ? tpl(lang, "optTag") : "" });
    });
  }
  function slackItems(list, lang) {
    return (list || []).map(function (d) {
      return tpl(lang, "slackItem", { day: day(d.date + "T00:00:00", lang), h: hours(d.slack_hours, lang) });
    });
  }

  return {
    DICT: DICT, tpl: tpl, num: num, hours: hours, day: day, time: time, dayTime: dayTime,
    headline: headline, detail: detail, overflow: overflow, capacityBasis: capacityBasis,
    assumptions: assumptions, statusName: statusName, sensitivityLabel: sensitivityLabel,
    sensitivityCaption: sensitivityCaption, partialSummary: partialSummary,
    unplacedItems: unplacedItems, slackItems: slackItems
  };
});
