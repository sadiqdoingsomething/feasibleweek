"""Round 17: ChatGPT P1s — guided-demo state restore, ICS import bounds
enforced during scan, README/evidence test-count reconciliation."""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / "app/static/app.js").read_text()
README = (ROOT / "README.md").read_text()
EVIDENCE = (ROOT / "TEST_EVIDENCE.md").read_text()


# --- guided demo must give the student's own week back ---
def test_tour_snapshots_before_loading_demo_and_restores_on_end():
    snap_at = JS.index("snapshotTourState();")
    load_at = JS.index('loadScenario("sust_crunch_week");', snap_at)
    assert snap_at < load_at  # snapshot strictly before demo replaces state
    end = JS[JS.index("function endTour()"):]
    assert "restoreTourState();" in end[:400]
    # Finish and End tour both route through endTour.
    assert "tourIdx>=tourSteps.length-1)endTour()" in JS
    assert "btnGuidedEnd.addEventListener(\"click\",endTour)" in JS


def test_tour_snapshot_covers_unsaved_state_and_persistence():
    snap = JS[JS.index("function snapshotTourState()"):
              JS.index("function restoreTourState()")]
    for field in ("originalRequest", "currentRequest", "undoRequest",
                  "currentSolution", "viewMode", "lastParsed",
                  "noticeText", "policy", "persisted"):
        assert field in snap, field
    restore = JS[JS.index("function restoreTourState()"):
                 JS.index("function showTourStep()")]
    # Exact persisted week restored (or removed), pending demo solve
    # cancelled so a late response cannot overwrite the restored week,
    # and unsaved policy edits re-applied after render.
    assert "localStorage.removeItem(REQUEST_KEY)" in restore
    assert "localStorage.setItem(REQUEST_KEY,snap.persisted)" in restore
    assert "cancelPendingSolve();" in restore
    assert restore.index("renderAll()") < restore.index("snap.policy.sleep")
    assert "tourSnapshot=null" in restore  # one-shot, no stale restore


# --- ICS bounds enforced while scanning (executed in Node) ---
def _run_ics(tmp_path, ics_text, extra=""):
    start = JS.index("  function zonedWallToDate")
    end = JS.index("  if(els.icsFile)els.icsFile.addEventListener")
    harness = JS[start:end] + """
const fs=require("fs");
const events=parseIcs(fs.readFileSync(process.argv[2],"utf8"));
console.log(JSON.stringify({
  n:events.length,
  truncated:events.truncated||0,
  unsupported:events.unsupported||0,
  titles:events.map(e=>e.title),
  exdates:events.map(e=>(e.exdates||[]).length),
}));
""" + extra
    script = tmp_path / "ics_harness.js"
    data = tmp_path / "in.ics"
    script.write_text(harness)
    data.write_text(ics_text)
    out = subprocess.run(["node", str(script), str(data)],
                         capture_output=True, text=True, timeout=30, check=True)
    return json.loads(out.stdout)


def _event(i, extra=()):
    return ["BEGIN:VEVENT", f"UID:e{i}", f"SUMMARY:Event {i}",
            "DTSTART:20261221T100000", "DTEND:20261221T110000",
            *extra, "END:VEVENT"]


def test_ics_raw_event_list_is_capped_during_scan(tmp_path):
    lines = ["BEGIN:VCALENDAR"]
    for i in range(1000):
        lines += _event(i)
    lines.append("END:VCALENDAR")
    result = _run_ics(tmp_path, "\r\n".join(lines))
    assert result["n"] == 200          # MAX_RAW_EVENTS, not 1000
    assert result["truncated"] == 800  # skipped items are counted


def test_ics_expansion_and_exdate_bounds(tmp_path):
    lines = ["BEGIN:VCALENDAR"]
    for i in range(10):
        lines += _event(i, ["RRULE:FREQ=DAILY;COUNT=100000"])
    exdates = ",".join("20261221T100000" for _ in range(5000))
    lines += _event(99, [f"EXDATE:{exdates}"])
    lines.append("END:VCALENDAR")
    result = _run_ics(tmp_path, "\r\n".join(lines))
    assert result["n"] <= 500          # MAX_EXPANDED_EVENTS hard cap
    assert result["truncated"] > 0
    assert max(result["exdates"]) <= 100


def test_ics_oversized_text_rejected_and_normal_file_unaffected(tmp_path):
    big = "BEGIN:VCALENDAR\r\n" + ("X" * 1_100_000)
    result = _run_ics(tmp_path, big)
    assert result["n"] == 0 and result["truncated"] == 1
    normal = "\r\n".join(["BEGIN:VCALENDAR", *_event(1), "END:VCALENDAR"])
    result = _run_ics(tmp_path, normal)
    assert result["n"] == 1 and result["truncated"] == 0
    assert result["titles"] == ["Event 1"]


def test_ics_import_respects_fixed_block_capacity_and_reports_skips():
    assert "state.currentRequest.fixed_blocks.length>=100" in JS
    assert "capacitySkipped" in JS and "icsCapacity" in JS
    assert "icsTruncated" in JS
    # Both languages carry the new status messages.
    assert JS.count("icsTruncated:") == 2
    assert JS.count("icsCapacity:") == 2


# --- README / evidence counts reconciled ---
def test_readme_and_evidence_test_counts_agree():
    badge = re.search(r"tests-(\d+)%20passing", README).group(1)
    intro = re.search(r"— (\d+) tests passing", README).group(1)
    run = re.search(r"full test suite \((\d+) tests\)", README).group(1)
    latest = re.search(r"Round 17: \*\*(\d+) passed\*\*", EVIDENCE).group(1)
    assert badge == intro == run
    assert latest == "209"  # round-17 historical count
    assert "feasibleweek-v16" in (ROOT / "app/static/sw.js").read_text()
