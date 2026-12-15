/* FeasibleWeek theme bootstrap — runs in <head> before CSS paint so a
   saved dark/system choice never flashes light. Same-origin file, so
   the strict CSP (script-src 'self') allows it; no inline script. */
(function () {
  "use strict";
  var KEY = "feasibleweek-theme";
  var pref = "system";
  try {
    var saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark" || saved === "system") pref = saved;
  } catch (_e) { /* private mode: fall back to system */ }
  var systemDark = false;
  try {
    systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch (_e) { /* older browser: light */ }
  var resolved = pref === "system" ? (systemDark ? "dark" : "light") : pref;
  document.documentElement.dataset.themePref = pref;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
})();
