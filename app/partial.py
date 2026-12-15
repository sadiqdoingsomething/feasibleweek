"""Best-effort partial placement + daily slack (pure Python, no solver).

When CP-SAT proves a week INFEASIBLE, students still need to see *what
would fit*. This module places work greedily by priority (required before
optional, then earliest deadline, then id) and reports the hours that have
no slot. It is explicitly NOT a proof of anything: the certificate and the
tested repairs remain the only claims the solver makes.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Iterable


def best_effort_plan(
    tasks: list[dict],
    slot_date: list,
    daily_cap: int,
    max_contiguous: int,
) -> tuple[dict[str, list[int]], dict[str, int]]:
    """Return (placed_slots_by_task, unplaced_slot_count_by_task).

    Each task dict: id, req (slots), optional, deadline_key, splittable,
    allowed (sorted open slot indices inside the task window).
    Non-splittable work is placed whole or not at all; splittable work may
    be placed partially. Daily cap and the focus-run cap are respected.
    """
    ordered = sorted(
        tasks, key=lambda t: (bool(t["optional"]), t["deadline_key"], t["id"])
    )
    used: set[int] = set()
    per_day: dict[object, int] = defaultdict(int)
    placed: dict[str, list[int]] = {t["id"]: [] for t in tasks}

    def run_len_if_added(slot: int, extra: Iterable[int] = ()) -> int:
        occ = used | set(extra) | {slot}
        lo = slot
        while lo - 1 in occ:
            lo -= 1
        hi = slot
        while hi + 1 in occ:
            hi += 1
        return hi - lo + 1

    for t in ordered:
        need = t["req"]
        if not t["splittable"]:
            allowed = set(t["allowed"])
            exempt = need > max_contiguous
            for s in t["allowed"]:
                run = [s + k for k in range(need)]
                if not all(r in allowed and r not in used for r in run):
                    continue
                days: dict[object, int] = defaultdict(int)
                for r in run:
                    days[slot_date[r]] += 1
                if any(per_day[d] + c > daily_cap for d, c in days.items()):
                    continue
                if not exempt and any(
                    run_len_if_added(r, run) > max_contiguous for r in run
                ):
                    continue
                if exempt and (s - 1 in used or s + need in used):
                    continue
                for r in run:
                    used.add(r)
                    per_day[slot_date[r]] += 1
                placed[t["id"]] = run
                break
            continue
        got: list[int] = []
        for s in t["allowed"]:
            if len(got) >= need:
                break
            if s in used or per_day[slot_date[s]] >= daily_cap:
                continue
            if run_len_if_added(s) > max_contiguous:
                continue
            used.add(s)
            per_day[slot_date[s]] += 1
            got.append(s)
        placed[t["id"]] = got

    unplaced = {t["id"]: t["req"] - len(placed[t["id"]]) for t in tasks}
    return placed, unplaced


def daily_slack(
    open_by_day: dict, used_slots: Iterable[int], slot_date: list, daily_cap: int
) -> list[tuple[object, float, float]]:
    """(date, slack_hours, capacity_hours) per day. Capacity is the
    open-slot count clipped by the daily focus cap (an upper bound: the
    break rule can lower it), slack is capacity minus scheduled slots."""
    used_per_day: dict[object, int] = defaultdict(int)
    for s in used_slots:
        used_per_day[slot_date[s]] += 1
    out = []
    for day in sorted(open_by_day):
        cap = min(len(open_by_day[day]), daily_cap)
        out.append((day, max(0, cap - used_per_day[day]) * 0.5, cap * 0.5))
    return out
