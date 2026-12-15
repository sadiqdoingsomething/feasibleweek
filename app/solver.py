"""Deterministic Google OR-Tools CP-SAT workload feasibility and repair engine.

Checks feasibility of the supplied workload under an explicit 30-minute
slot model. Certificates, deletion-minimal conflict subsets (when every
deletion check resolves), ranked tested single-step repairs, uncertainty
bands, and greedy counterexamples are computed deterministically here.
Sleep is always a non-negotiable hard constraint.
"""

from __future__ import annotations

import copy
import math
import time
from collections import defaultdict
from datetime import datetime, timedelta
from typing import Callable

from ortools.sat.python import cp_model

from app.models import (
    Certificate,
    DaySlack,
    GreedyComparison,
    InterventionKind,
    PartialPlan,
    RepairIntervention,
    ScheduledBlock,
    SolveRequest,
    SolveResponse,
    SolverStats,
    SolverStatus,
    TaskInput,
    UncertaintyBand,
    UncertaintyLabel,
    UnplacedWork,
)
from app.partial import best_effort_plan, daily_slack

SLOT_MINUTES = 30
MAX_TASKS = 50
MAX_FIXED_BLOCKS = 100
MAX_HORIZON_DAYS = 14
MAX_TIME_LIMIT_S = 5.0
GLOBAL_BUDGET_S = 8.0
MAX_REPAIR_CANDIDATES = 12
# Optimization objective units are slot indices. Each extra focus-block
# start costs this much, so the polish slice prefers consolidated work
# (fewer context switches / fragments) over alternating 30-min slices,
# while still pulling work earlier overall.
CONTEXT_SWITCH_PENALTY = 48

class _Budget:
    """Request-wide CP-SAT budget. The caller's per-solve limit is honoured
    (never silently capped below it) until the global ceiling is reached."""
    def __init__(self,total=GLOBAL_BUDGET_S):
        self.total=float(total); self.start=time.monotonic(); self.end=self.start+self.total
        self.calls=0; self.last_limit=0.0
    def remaining(self): return max(0.0,self.end-time.monotonic())
    def used(self): return max(0.0,time.monotonic()-self.start)
    def allocate(self,requested):
        self.calls+=1
        self.last_limit=max(0.0,min(float(requested),max(0.0,self.remaining()-0.05)))
        return self.last_limit
    # Backwards-compatible alias
    def limit(self,requested): return self.allocate(requested)
    def exhausted(self): return self.remaining()<=0.01


def _align_dt(dt: datetime, ref: datetime) -> datetime:
    """Normalize dt into the scenario's timezone frame (never rejects).

    Aware scenario start: naive values are read as wall time in that zone,
    aware values are converted to it (instant preserved). Naive scenario
    start: aware values keep their wall time (a parsed "14:00+06:00"
    deadline means 14:00 in the student's week, not 08:00 UTC).
    """
    if ref.tzinfo is not None:
        if dt.tzinfo is None:
            return dt.replace(tzinfo=ref.tzinfo)
        return dt.astimezone(ref.tzinfo)
    return dt.replace(tzinfo=None)


def normalize_request_timezones(req: SolveRequest) -> SolveRequest:
    """Return a copy with every datetime in the start_datetime frame."""
    out = copy.deepcopy(req)
    ref = out.start_datetime
    for blk in out.fixed_blocks:
        blk.start = _align_dt(blk.start, ref)
        blk.end = _align_dt(blk.end, ref)
    for task in out.tasks:
        task.deadline = _align_dt(task.deadline, ref)
        if task.earliest_start is not None:
            task.earliest_start = _align_dt(task.earliest_start, ref)
    return out


def _task_required_slots(effort_hours: float) -> int:
    return int(math.ceil(effort_hours * 2.0 - 1e-9))


def _daily_cap_slots(max_focus_hours_per_day: float) -> int:
    return int(math.floor(max_focus_hours_per_day * 2.0 + 1e-9))


def _is_aligned(dt: datetime) -> bool:
    return dt.minute in (0, 30) and dt.second == 0 and dt.microsecond == 0


def solve_warnings(req: SolveRequest) -> list[str]:
    """Non-fatal honesty warnings (never silently hide a modelling clash)."""
    warnings: list[str] = []
    # Sleep windows touching horizon, same construction as _GridContext.
    base = req.start_datetime.replace(hour=0, minute=0, second=0, microsecond=0)
    windows = []
    for off in range(-1, req.horizon_days + 1):
        st = base + timedelta(days=off, hours=req.sleep_start_hour)
        windows.append((st, st + timedelta(hours=req.sleep_hours_per_night)))
    for blk in req.fixed_blocks:
        bs, be = _align_dt(blk.start, req.start_datetime), _align_dt(blk.end, req.start_datetime)
        overlap = sum(max(0.0, (min(be, we) - max(bs, ws)).total_seconds() / 3600)
                      for ws, we in windows if bs < we and be > ws)
        if overlap > 0:
            warnings.append(
                f'"{blk.title}" overlaps protected sleep by {overlap:.1f}h; '
                "sleep stays protected and that part of the block cannot host focus work. "
                "Move the block or change sleep start if this was not intended.")
    # Overlapping fixed blocks: neither may silently hide the other.
    aligned = [
        (blk, _align_dt(blk.start, req.start_datetime), _align_dt(blk.end, req.start_datetime))
        for blk in req.fixed_blocks
    ]
    for i, (a, a_start, a_end) in enumerate(aligned):
        for b, b_start, b_end in aligned[i + 1:]:
            overlap_h = (min(a_end, b_end) - max(a_start, b_start)).total_seconds() / 3600
            if overlap_h > 0:
                warnings.append(
                    f'Fixed blocks "{a.title}" and "{b.title}" overlap by '
                    f"{overlap_h:.1f}h ({max(a_start, b_start).strftime('%a %H:%M')}–"
                    f"{min(a_end, b_end).strftime('%a %H:%M')}); both are shown in "
                    "the grid and that time cannot host focus work. "
                    "Fix one of them if this was not intended.")
    return warnings


def validate_solve_request(req: SolveRequest) -> list[str]:
    """Validate structural and domain rules; returns error strings if INVALID."""
    errors: list[str] = []

    if len(req.tasks) > MAX_TASKS:
        errors.append(f"Too many tasks ({len(req.tasks)} > {MAX_TASKS}).")
    if len(req.fixed_blocks) > MAX_FIXED_BLOCKS:
        errors.append(
            f"Too many fixed blocks ({len(req.fixed_blocks)} > {MAX_FIXED_BLOCKS})."
        )
    if not (1 <= req.horizon_days <= MAX_HORIZON_DAYS):
        errors.append(f"Horizon must be between 1 and {MAX_HORIZON_DAYS} days.")
    if not (0.0 < req.solver_time_limit_s <= MAX_TIME_LIMIT_S) or not math.isfinite(
        req.solver_time_limit_s
    ):
        errors.append(
            f"Solver time limit must be between 0 and {MAX_TIME_LIMIT_S} seconds."
        )

    if not math.isfinite(req.sleep_hours_per_night) or not (
        6.0 <= req.sleep_hours_per_night <= 12.0
    ):
        errors.append("Sleep each night must be at least 6h (sleep is protected) and at most 12h.")
    if not (0 <= req.sleep_start_hour <= 23):
        errors.append("Sleep start hour must be between 0 and 23.")
    if not math.isfinite(req.max_focus_hours_per_day) or not (
        0.5 <= req.max_focus_hours_per_day <= 16.0
    ):
        errors.append("Max focus per day must be between 0.5h and 16h.")
    if not math.isfinite(req.max_contiguous_focus_hours) or not (
        0.5 <= req.max_contiguous_focus_hours <= 8.0
    ):
        errors.append("Longest focus stretch before a break must be between 0.5h and 8h.")

    def _year_ok(dt: datetime) -> bool:
        return 2020 <= dt.year <= 2100

    if not _year_ok(req.start_datetime):
        errors.append("Week start year must be between 2020 and 2100.")
    if not _is_aligned(req.start_datetime):
        errors.append("Week start must align to a 30-minute slot (minute 00 or 30, no seconds) so fixed blocks are not over-blocked.")
    horizon_end = req.start_datetime + timedelta(days=req.horizon_days)

    seen_block_ids: set[str] = set()
    for blk in req.fixed_blocks:
        if blk.id in seen_block_ids:
            errors.append(f"Two fixed blocks are both called \"{blk.title}\"; rename one.")
        seen_block_ids.add(blk.id)
        try:
            b_start = _align_dt(blk.start, req.start_datetime)
            b_end = _align_dt(blk.end, req.start_datetime)
            if not (_year_ok(b_start) and _year_ok(b_end)):
                errors.append(f"\"{blk.title}\" year must be between 2020 and 2100.")
            if b_end <= b_start:
                errors.append(
                    f"\"{blk.title}\" must end after it starts."
                )
        except ValueError as exc:
            errors.append(f"\"{blk.title}\": {exc}")

    seen_task_ids: set[str] = set()
    for task in req.tasks:
        if task.id in seen_task_ids:
            errors.append(f"Two tasks are both called \"{task.title}\"; rename one.")
        seen_task_ids.add(task.id)

        if not math.isfinite(task.effort_hours) or not (0.0 < task.effort_hours <= 168.0):
            errors.append(
                f"\"{task.title}\" needs effort above 0h and at most 168h (modeled in 30-minute slots)."
            )
        if task.low_effort_hours is not None:
            if not math.isfinite(task.low_effort_hours) or task.low_effort_hours <= 0:
                errors.append(f"\"{task.title}\" low estimate must be positive.")
            elif task.low_effort_hours > 168.0:
                errors.append(f"\"{task.title}\" low estimate must be at most 168h.")
            elif task.low_effort_hours > task.effort_hours + 1e-9:
                errors.append(
                    f"\"{task.title}\" low estimate cannot exceed its expected effort."
                )
        if task.high_effort_hours is not None:
            if not math.isfinite(task.high_effort_hours) or task.high_effort_hours > 168.0:
                errors.append(
                    f"\"{task.title}\" high estimate must be at most 168h."
                )
            elif task.high_effort_hours + 1e-9 < task.effort_hours:
                errors.append(
                    f"\"{task.title}\" high estimate cannot be below its expected effort."
                )
        if task.min_block_slots < 1:
            errors.append(f"\"{task.title}\" minimum block must be at least 30 minutes.")

        try:
            deadline = _align_dt(task.deadline, req.start_datetime)
            eff_start = (
                _align_dt(task.earliest_start, req.start_datetime)
                if task.earliest_start is not None
                else req.start_datetime
            )
            if not _year_ok(deadline) or (
                task.earliest_start is not None and not _year_ok(eff_start)
            ):
                errors.append(f"\"{task.title}\" year must be between 2020 and 2100.")
            if deadline <= eff_start:
                errors.append(
                    f"\"{task.title}\" deadline must be after its earliest start."
                )
            if deadline <= req.start_datetime:
                errors.append(
                    f"\"{task.title}\" deadline is before this week starts — move it into the week."
                )
            if eff_start >= horizon_end:
                errors.append(
                    f"\"{task.title}\" cannot start inside this week; move its earliest start earlier."
                )
            if deadline > horizon_end:
                errors.append(f"\"{task.title}\" deadline is after this week ends — bring it inside the week or add horizon days.")
        except ValueError as exc:
            errors.append(f"\"{task.title}\": {exc}")

    return errors


class _GridContext:
    """Precomputed 30-minute slot timeline with sleep and fixed-block masks."""

    def __init__(self, req: SolveRequest) -> None:
        self.req = req
        self.start = req.start_datetime
        self.total_slots = req.horizon_days * 48
        self.horizon_end = self.start + timedelta(days=req.horizon_days)
        self.slot_starts: list[datetime] = [
            self.start + timedelta(minutes=SLOT_MINUTES * i)
            for i in range(self.total_slots)
        ]
        self.slot_ends: list[datetime] = [
            s + timedelta(minutes=SLOT_MINUTES) for s in self.slot_starts
        ]
        self.slot_dates = [s.date() for s in self.slot_starts]

        self.is_sleep = [False] * self.total_slots
        self.is_fixed = [False] * self.total_slots
        self.fixed_ref: list[tuple[str, str] | None] = [None] * self.total_slots

        # Hard sleep protection across every night touching the horizon
        if req.sleep_hours_per_night > 0:
            base_midnight = self.start.replace(
                hour=0, minute=0, second=0, microsecond=0
            )
            for day_off in range(-1, req.horizon_days + 1):
                s_start = base_midnight + timedelta(
                    days=day_off, hours=req.sleep_start_hour
                )
                s_end = s_start + timedelta(hours=req.sleep_hours_per_night)
                for idx in range(self.total_slots):
                    if self.slot_starts[idx] < s_end and self.slot_ends[idx] > s_start:
                        self.is_sleep[idx] = True

        # Fixed commitments
        for blk in req.fixed_blocks:
            b_start = _align_dt(blk.start, self.start)
            b_end = _align_dt(blk.end, self.start)
            for idx in range(self.total_slots):
                if self.slot_starts[idx] < b_end and self.slot_ends[idx] > b_start:
                    self.is_fixed[idx] = True
                    if self.fixed_ref[idx] is None:
                        self.fixed_ref[idx] = (blk.id, blk.title)
                    elif blk.title not in self.fixed_ref[idx][1].split(" + "):
                        ref_id, label = self.fixed_ref[idx]
                        self.fixed_ref[idx] = (ref_id, f"{label} + {blk.title}")

        self.is_open = [
            not (self.is_sleep[i] or self.is_fixed[i]) for i in range(self.total_slots)
        ]
        self.daily_cap_slots = _daily_cap_slots(req.max_focus_hours_per_day)
        self.max_contiguous_slots = max(1, int(req.max_contiguous_focus_hours * 2))

        self.day_open_slots: dict[object, list[int]] = defaultdict(list)
        for idx in range(self.total_slots):
            if self.is_open[idx]:
                self.day_open_slots[self.slot_dates[idx]].append(idx)

    def allowed_slots_for_task(self, task: TaskInput) -> list[int]:
        eff_start = (
            _align_dt(task.earliest_start, self.start)
            if task.earliest_start is not None
            else self.start
        )
        deadline = _align_dt(task.deadline, self.start)
        return [
            idx
            for idx in range(self.total_slots)
            if self.is_open[idx]
            and self.slot_starts[idx] >= eff_start
            and self.slot_ends[idx] <= deadline
        ]

    def available_slots_in_window(
        self, w_start: datetime, w_end: datetime, apply_break_rule: bool = True,
        exempt_run_lengths: tuple[int, ...] = (),
    ) -> int:
        """Usable slots in [w_start, w_end): sleep, fixed, daily cap, and
        (unless disabled) a >=30-min break after every
        max_contiguous_focus_hours of focus.

        Mixed workloads: a non-splittable task longer than the focus
        stretch is exempt only as that one commitment. Rather than
        dropping the break rule for the whole window (which overstates
        available hours), the DP allows at most len(exempt_run_lengths)
        runs to exceed the stretch, each capped at the longest exempt
        task length. That is a valid capacity upper bound with the same
        exemption semantics as the CP-SAT model, never a looser one.
        DP state: (current_run, taken_today, exempt_runs_used)."""
        idxs = [
            idx for idx in range(self.total_slots)
            if self.slot_starts[idx] >= w_start and self.slot_ends[idx] <= w_end
        ]
        if not apply_break_rule:
            per_day: dict[object, int] = defaultdict(int)
            for idx in idxs:
                if self.is_open[idx]:
                    per_day[self.slot_dates[idx]] += 1
            return sum(min(c, self.daily_cap_slots) for c in per_day.values())
        exempt = sorted(
            (n for n in exempt_run_lengths if n > self.max_contiguous_slots),
            reverse=True,
        )
        max_exempt_run = exempt[0] if exempt else self.max_contiguous_slots
        states: dict[tuple[int, int, int], int] = {(0, 0, 0): 0}
        prev_date = None
        for idx in idxs:
            if prev_date is not None and self.slot_dates[idx] != prev_date:
                collapsed: dict[tuple[int, int, int], int] = {}
                for (run, _today, used), taken in states.items():
                    key = (run, 0, used)
                    collapsed[key] = max(collapsed.get(key, -1), taken)
                states = collapsed
            prev_date = self.slot_dates[idx]
            nxt: dict[tuple[int, int, int], int] = {}
            for (run, today, used), taken in states.items():
                # skip slot = break
                key = (0, today, used)
                nxt[key] = max(nxt.get(key, -1), taken)
                if not self.is_open[idx] or today >= self.daily_cap_slots:
                    continue
                if run < self.max_contiguous_slots:
                    key = (run + 1, today + 1, used)
                    nxt[key] = max(nxt.get(key, -1), taken + 1)
                elif run == self.max_contiguous_slots and used < len(exempt):
                    # Start the one exempt long commitment run.
                    if run + 1 <= max_exempt_run:
                        key = (run + 1, today + 1, used + 1)
                        nxt[key] = max(nxt.get(key, -1), taken + 1)
                elif run > self.max_contiguous_slots and run < max_exempt_run:
                    key = (run + 1, today + 1, used)
                    nxt[key] = max(nxt.get(key, -1), taken + 1)
            states = nxt
        return max(states.values(), default=0)

    def sleep_blocks(self) -> list[ScheduledBlock]:
        return _merge_slot_runs(
            [
                (idx, "sleep", "sleep", "Sleep (Protected)")
                for idx in range(self.total_slots)
                if self.is_sleep[idx]
            ],
            self,
        )

    def fixed_blocks_merged(self) -> list[ScheduledBlock]:
        items: list[tuple[int, str, str | None, str]] = []
        for idx in range(self.total_slots):
            if self.is_fixed[idx] and not self.is_sleep[idx] and self.fixed_ref[idx]:
                ref_id, title = self.fixed_ref[idx]
                items.append((idx, "fixed", ref_id, title))
        return _merge_slot_runs(items, self)


def _merge_slot_runs(
    slot_entries: list[tuple[int, str, str | None, str]], grid: _GridContext
) -> list[ScheduledBlock]:
    if not slot_entries:
        return []
    slot_entries.sort(key=lambda item: item[0])
    blocks: list[ScheduledBlock] = []
    cur_start, cur_kind, cur_ref, cur_label = slot_entries[0]
    cur_end = cur_start + 1

    for idx, kind, ref_id, label in slot_entries[1:]:
        if idx == cur_end and kind == cur_kind and ref_id == cur_ref and label == cur_label:
            cur_end = idx + 1
        else:
            blocks.append(
                ScheduledBlock(
                    kind=cur_kind,  # type: ignore[arg-type]
                    ref_id=cur_ref,
                    label=cur_label,
                    start=grid.slot_starts[cur_start],
                    end=grid.slot_ends[cur_end - 1],
                    slot_start=cur_start,
                    slot_end=cur_end,
                    hours=(cur_end - cur_start) * 0.5,
                )
            )
            cur_start, cur_kind, cur_ref, cur_label = idx, kind, ref_id, label
            cur_end = idx + 1

    blocks.append(
        ScheduledBlock(
            kind=cur_kind,  # type: ignore[arg-type]
            ref_id=cur_ref,
            label=cur_label,
            start=grid.slot_starts[cur_start],
            end=grid.slot_ends[cur_end - 1],
            slot_start=cur_start,
            slot_end=cur_end,
            hours=(cur_end - cur_start) * 0.5,
        )
    )
    return blocks


def _solve_cpsat_core(
    tasks: list[TaskInput],
    grid: _GridContext,
    time_limit_s: float,
    solve_fn: Callable[[cp_model.CpSolver, cp_model.CpModel], int] | None = None,
    budget: _Budget | None = None,
    optimize: bool = True,
) -> tuple[SolverStatus, str, float, dict[str, list[int]]]:
    """Run OR-Tools CP-SAT for a task list on a precomputed grid."""
    if budget is not None:
        time_limit_s = budget.allocate(time_limit_s)
        if time_limit_s <= 0.01:
            return SolverStatus.UNKNOWN, "BUDGET_EXHAUSTED", 0.0, {}
    t0 = time.perf_counter()
    if not tasks:
        return SolverStatus.FEASIBLE, "OPTIMAL", time.perf_counter() - t0, {}

    # Aggregate capacity precheck: total required slots can never exceed
    # usable slots in the whole horizon (open slots capped per day).
    # This is a valid upper bound for every task window, so exceeding it
    # is infeasible without building/searching a model at all.
    total_required = sum(_task_required_slots(t.effort_hours) for t in tasks)
    aggregate_capacity = grid.available_slots_in_window(
        grid.start, grid.horizon_end, apply_break_rule=False
    )
    if total_required > aggregate_capacity:
        return (
            SolverStatus.INFEASIBLE,
            "INFEASIBLE_AGGREGATE_CAPACITY",
            time.perf_counter() - t0,
            {},
        )

    model = cp_model.CpModel()
    x: dict[tuple[str, int], cp_model.IntVar] = {}
    slot_vars: dict[int, list[cp_model.IntVar]] = defaultdict(list)
    objective_terms: list[cp_model.LinearExpr] = []
    block_start_vars: list[cp_model.IntVar] = []
    contig_starts: list[tuple[int, int, cp_model.IntVar]] = []  # (start, length, var)

    for task in tasks:
        req_slots = _task_required_slots(task.effort_hours)
        allowed = grid.allowed_slots_for_task(task)
        if len(allowed) < req_slots:
            return (
                SolverStatus.INFEASIBLE,
                "INFEASIBLE_PRECHECK",
                time.perf_counter() - t0,
                {},
            )

        task_vars: list[cp_model.IntVar] = []
        for idx in allowed:
            var = model.new_bool_var(f"x_{task.id}_{idx}")
            x[(task.id, idx)] = var
            task_vars.append(var)
            slot_vars[idx].append(var)
            objective_terms.append(idx * var)

        model.add(sum(task_vars) == req_slots)

        if not task.splittable:
            allowed_set = set(allowed)
            start_vars: list[cp_model.IntVar] = []
            cover_map: dict[int, list[cp_model.IntVar]] = defaultdict(list)
            for s in allowed:
                if all((s + offset) in allowed_set for offset in range(req_slots)):
                    sv = model.new_bool_var(f"contig_{task.id}_{s}")
                    start_vars.append(sv)
                    contig_starts.append((s, req_slots, sv))
                    for offset in range(req_slots):
                        cover_map[s + offset].append(sv)
            if not start_vars:
                return (
                    SolverStatus.INFEASIBLE,
                    "INFEASIBLE_CONTIGUOUS_PRECHECK",
                    time.perf_counter() - t0,
                    {},
                )
            model.add(sum(start_vars) == 1)
            for idx in allowed:
                if cover_map[idx]:
                    model.add(x[(task.id, idx)] == sum(cover_map[idx]))
                else:
                    model.add(x[(task.id, idx)] == 0)
        elif optimize and task.min_block_slots <= 1:
            # Block-start vars let the polish objective penalize context
            # switches / fragmentation, not just earliest placement.
            allowed_set = set(allowed)
            for idx in allowed:
                start_var = model.new_bool_var(f"start_{task.id}_{idx}")
                block_start_vars.append(start_var)
                cur_var = x[(task.id, idx)]
                if (idx - 1) in allowed_set:
                    prev_var = x[(task.id, idx - 1)]
                    model.add(start_var >= cur_var - prev_var)
                    model.add(start_var <= cur_var)
                    model.add(start_var <= 1 - prev_var)
                else:
                    model.add(start_var == cur_var)
        if task.splittable and task.min_block_slots > 1:
            min_len = min(task.min_block_slots, req_slots)
            allowed_set = set(allowed)
            for idx in allowed:
                run_start = model.new_bool_var(f"run_{task.id}_{idx}")
                block_start_vars.append(run_start)
                cur_var = x[(task.id, idx)]
                prev_in = (idx - 1) in allowed_set
                if prev_in:
                    prev_var = x[(task.id, idx - 1)]
                    model.add(run_start >= cur_var - prev_var)
                    model.add(run_start <= cur_var)
                    model.add(run_start <= 1 - prev_var)
                else:
                    model.add(run_start == cur_var)

                if all((idx + offset) in allowed_set for offset in range(min_len)):
                    for offset in range(min_len):
                        model.add(x[(task.id, idx + offset)] >= run_start)
                else:
                    model.add(run_start == 0)

    # At most one task per 30-min open slot
    for idx, vars_in_slot in slot_vars.items():
        if len(vars_in_slot) > 1:
            model.add(sum(vars_in_slot) <= 1)

    # Daily focus hour cap across each calendar day
    for day, open_indices in grid.day_open_slots.items():
        day_vars = [v for idx in open_indices for v in slot_vars.get(idx, [])]
        if day_vars:
            model.add(sum(day_vars) <= grid.daily_cap_slots)

    # Break rule: in any (max_contiguous+1)-slot window, focus <= max,
    # unless the whole window is one longer non-splittable commitment
    # (a lab/exam cannot pause; adjacent study still may not extend it).
    max_run = grid.max_contiguous_slots
    for w in range(0, grid.total_slots - max_run):
        window_vars = [
            v for idx in range(w, w + max_run + 1) for v in slot_vars.get(idx, [])
        ]
        if len(window_vars) <= max_run:
            continue
        exempt = [
            sv for (st, length, sv) in contig_starts
            if length > max_run and st <= w and st + length >= w + max_run + 1
        ]
        model.add(sum(window_vars) <= max_run + sum(exempt))

    # Feasibility-only subsolves (MUS / uncertainty / repairs) skip the
    # earliest-slot objective: satisfaction returns as soon as a witness or
    # proof exists instead of burning the whole budget proving optimality.
    if optimize and objective_terms:
        model.minimize(
            sum(objective_terms)
            + CONTEXT_SWITCH_PENALTY * sum(block_start_vars)
        )

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(max(0.01,time_limit_s))
    solver.parameters.num_search_workers = 1

    raw_status = solve_fn(solver, model) if solve_fn is not None else solver.solve(model)
    elapsed = time.perf_counter() - t0
    status_name = solver.status_name(raw_status)

    if raw_status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        assignment: dict[str, list[int]] = {}
        for task in tasks:
            assignment[task.id] = [
                idx
                for idx in grid.allowed_slots_for_task(task)
                if solver.value(x[(task.id, idx)]) == 1
            ]
        return SolverStatus.FEASIBLE, status_name, elapsed, assignment
    if raw_status == cp_model.INFEASIBLE:
        return SolverStatus.INFEASIBLE, status_name, elapsed, {}
    if raw_status == cp_model.MODEL_INVALID:
        return SolverStatus.INVALID, status_name, elapsed, {}
    # cp_model.UNKNOWN (e.g. time limit hit before proof) -> NEVER call infeasible
    return SolverStatus.UNKNOWN, status_name, elapsed, {}


COST_FUNCTION_DISCLOSURE = (
    "Lexicographic repair ranking: (1) FEASIBLE before partial/failed fixes, "
    "(2) lowest disruption cost_score [split=10.0, drop_optional=14.0+effort_hours(+5.0 if outside conflict), "
    "extension_24h=20.0, scope_minus_30=28.0+2.0*saved_hours], "
    "(3) lowest remaining_shortfall_hours, (4) task_id. Sleep and fixed blocks are immutable."
)


def _proof_note(status: SolverStatus, status_name: str) -> str:
    if status == SolverStatus.FEASIBLE:
        return "proven_optimal" if status_name == "OPTIMAL" else "best_found_feasible"
    if status == SolverStatus.INFEASIBLE:
        return "proven_infeasible"
    if status == SolverStatus.UNKNOWN:
        return "unknown_timeout"
    return "invalid"


def _extract_minimal_conflict(
    tasks: list[TaskInput], grid: _GridContext, time_limit_s: float,
    budget: _Budget | None = None,
) -> tuple[list[TaskInput], bool]:
    """Deletion-based Minimal Unsatisfiable Subset (MUS) extraction."""
    mus = list(tasks)
    minimality_proven = True
    for candidate in tasks:
        if len(mus) <= 1:
            break
        trial = [t for t in mus if t.id != candidate.id]
        st, _, _, _ = _solve_cpsat_core(trial, grid, time_limit_s, budget=budget, optimize=False)
        if st == SolverStatus.INFEASIBLE:
            mus = trial
        elif st == SolverStatus.UNKNOWN:
            minimality_proven = False
    return mus, minimality_proven


def _build_certificate(
    mus: list[TaskInput], minimality_proven: bool, grid: _GridContext
) -> Certificate:
    """Compute exact bottleneck window math over the minimal conflict task set."""
    def _exempt_lengths(tasks: list[TaskInput]) -> tuple[int, ...]:
        return tuple(
            _task_required_slots(t.effort_hours)
            for t in tasks
            if not t.splittable
            and _task_required_slots(t.effort_hours) > grid.max_contiguous_slots
        )

    has_exempt = bool(_exempt_lengths(mus))
    starts = sorted(
        {
            max(
                grid.start,
                _align_dt(t.earliest_start, grid.start)
                if t.earliest_start is not None
                else grid.start,
            )
            for t in mus
        }
    )
    ends = sorted(
        {min(grid.horizon_end, _align_dt(t.deadline, grid.start)) for t in mus}
    )

    best_tuple: tuple[int, int, datetime, datetime, int, int, list[str]] | None = None
    for w_start in starts:
        for w_end in ends:
            if w_end <= w_start:
                continue
            contained = [
                t
                for t in mus
                if (
                    max(
                        grid.start,
                        _align_dt(t.earliest_start, grid.start)
                        if t.earliest_start is not None
                        else grid.start,
                    )
                    >= w_start
                    and min(grid.horizon_end, _align_dt(t.deadline, grid.start))
                    <= w_end
                )
            ]
            if not contained:
                continue
            req_slots = sum(_task_required_slots(t.effort_hours) for t in contained)
            avail_slots = grid.available_slots_in_window(
                w_start, w_end, exempt_run_lengths=_exempt_lengths(contained))
            shortfall = req_slots - avail_slots
            key = (shortfall, -len(contained), w_start, w_end, req_slots, avail_slots, [t.id for t in contained])
            if best_tuple is None or key[0] > best_tuple[0] or (
                key[0] == best_tuple[0] and key[1] > best_tuple[1]
            ):
                best_tuple = key

    if best_tuple is not None and best_tuple[0] > 0:
        shortfall_slots, _, w_start, w_end, req_slots, avail_slots, task_ids = best_tuple
        shortfall_def = (
            "shortfall_hours = max(0, required_hours - available_hours) in [window_start, window_end], "
            "where available_hours is the exact max focus slots respecting sleep, fixed blocks, the daily focus cap, and a break after every max_contiguous_focus_hours."
        )
        reason = (
            f"Between {w_start.strftime('%a %H:%M')} and {w_end.strftime('%a %H:%M')}, "
            f"{len(task_ids)} task(s) require {req_slots * 0.5:.1f}h, but only "
            f"{avail_slots * 0.5:.1f}h remain after protected sleep, fixed blocks, "
            f"the {grid.req.max_focus_hours_per_day:.1f}h/day focus cap, and a break every {grid.req.max_contiguous_focus_hours:.1f}h "
            f"(shortfall: {shortfall_slots * 0.5:.1f}h)."
        )
    else:
        w_start = starts[0]
        w_end = ends[-1]
        req_slots = sum(_task_required_slots(t.effort_hours) for t in mus)
        avail_slots = grid.available_slots_in_window(
            w_start, w_end, exempt_run_lengths=_exempt_lengths(mus))
        shortfall_slots = max(0, req_slots - avail_slots)
        task_ids = [t.id for t in mus]
        shortfall_def = (
            "Aggregate slot-capacity deficit max(0, required_hours - available_hours) is 0.0h; "
            "conflict arises from non-splittable block contiguity or staggered release/deadline windows."
        )
        reason = (
            f"Conflict across {len(mus)} task(s) between "
            f"{w_start.strftime('%a %H:%M')} and {w_end.strftime('%a %H:%M')}: "
            "non-splittable block contiguity or staggered earliest_start/deadline "
            "windows prevent packing despite aggregate slot count."
        )

    return Certificate(
        window_start=w_start,
        window_end=w_end,
        required_hours=round(req_slots * 0.5, 2),
        available_hours=round(avail_slots * 0.5, 2),
        shortfall_hours=round(shortfall_slots * 0.5, 2),
        shortfall_definition=shortfall_def,
        tasks=task_ids,
        minimal_conflict_tasks=[t.id for t in mus],
        minimal_conflict_titles=[t.title for t in mus],
        conflict_label=(
            "minimal_conflict_set"
            if minimality_proven
            else "conflict_set_unverified_minimality"
        ),
        minimality_proven=minimality_proven,
        reason=reason,
        capacity_basis=(
            "available_hours counts only 30-minute slots inside the busy "
            "window that are outside protected sleep and fixed blocks, "
            f"under the {grid.req.max_focus_hours_per_day:.1f}h/day focus cap"
            + (f" and a break after every {grid.req.max_contiguous_focus_hours:.1f}h of focus; "
               "a longer non-splittable task in the clash is exempt only as that "
               "one commitment, so capacity is not overstated."
               if has_exempt else
               f" and a break after every {grid.req.max_contiguous_focus_hours:.1f}h of focus.")
        ),
        model_assumptions=[
            "Work is modeled in 30-minute slots; effort is rounded up to the next slot.",
            "Sleep is a hard constraint and is never cut to make the week fit.",
            "Only the supplied tasks, fixed blocks, earliest starts, deadlines, and caps are modeled.",
            ("The clash set is deletion-minimal: removing any one listed task was re-solved."
             if minimality_proven else
             "Minimality is NOT proven for this clash set (a re-solve timed out); treat it as a clash set, not the smallest one."),
            "A 0.0h shortfall means the clash is structural (block contiguity or staggered windows), not a capacity deficit."
            if shortfall_slots == 0 else
            "Shortfall is required minus available hours inside the busy window only.",
        ],
    )


def _evaluate_repairs(
    req: SolveRequest,
    mus: list[TaskInput],
    orig_cert: Certificate,
    time_limit_s: float,
    budget: _Budget | None = None,
) -> list[RepairIntervention]:
    """Generate, re-solve, and rank deterministic repairs. Never touches sleep."""
    candidates: list[tuple[InterventionKind, TaskInput, float, str, str, SolveRequest]] = []
    mus_ids = {t.id for t in mus}

    # 1. Split non-splittable tasks in MUS (lowest disruption when valid)
    for task in mus:
        if not task.splittable:
            patched = copy.deepcopy(req)
            for pt in patched.tasks:
                if pt.id == task.id:
                    pt.splittable = True
                    pt.min_block_slots = 1
            candidates.append(
                (
                    InterventionKind.SPLIT,
                    task,
                    10.0,
                    f"Allow splitting '{task.title}' into 30-min focus blocks",
                    "No deadline or scope change; splits continuous session across open slots (sleep untouched).",
                    patched,
                )
            )

    # 2. Drop optional tasks (check optional tasks in request)
    for task in req.tasks:
        if task.optional:
            patched = copy.deepcopy(req)
            patched.tasks = [pt for pt in patched.tasks if pt.id != task.id]
            in_mus_bonus = 0.0 if task.id in mus_ids else 5.0
            candidates.append(
                (
                    InterventionKind.DROP_OPTIONAL,
                    task,
                    14.0 + task.effort_hours + in_mus_bonus,
                    f"Drop optional task '{task.title}' (-{task.effort_hours:.1f}h)",
                    f"Removes optional task '{task.title}' ({task.effort_hours:.1f}h); mandatory deadlines & sleep untouched.",
                    patched,
                )
            )

    # 3. Extension +24h on MUS tasks
    for task in mus:
        patched = copy.deepcopy(req)
        horizon_extended = False
        for pt in patched.tasks:
            if pt.id == task.id:
                new_deadline = _align_dt(pt.deadline, patched.start_datetime) + timedelta(
                    hours=24
                )
                pt.deadline = new_deadline
                h_end = patched.start_datetime + timedelta(days=patched.horizon_days)
                if new_deadline > h_end and patched.horizon_days < MAX_HORIZON_DAYS:
                    patched.horizon_days += 1
                    horizon_extended = True
        horizon_note = " (modeled horizon +1d)" if horizon_extended else ""
        candidates.append(
            (
                InterventionKind.EXTENSION_24H,
                task,
                20.0,
                f"Extend '{task.title}' deadline by +24h{horizon_note}",
                f"Requires instructor/team approval for +24h on '{task.title}'{horizon_note}; sleep & fixed blocks untouched.",
                patched,
            )
        )

    # 4. Scope -30% on MUS tasks
    for task in mus:
        new_effort = max(0.5, round(task.effort_hours * 0.7 * 2.0) / 2.0)
        if new_effort >= task.effort_hours:
            continue
        saved = task.effort_hours - new_effort
        patched = copy.deepcopy(req)
        for pt in patched.tasks:
            if pt.id == task.id:
                pt.effort_hours = new_effort
                if pt.low_effort_hours is not None:
                    pt.low_effort_hours = min(pt.low_effort_hours, new_effort)
                if pt.high_effort_hours is not None:
                    pt.high_effort_hours = max(pt.high_effort_hours, new_effort)
        candidates.append(
            (
                InterventionKind.SCOPE_MINUS_30,
                task,
                28.0 + saved * 2.0,
                f"Reduce '{task.title}' scope by 30% ({task.effort_hours:.1f}h -> {new_effort:.1f}h)",
                f"Cuts {saved:.1f}h of lower-priority scope on '{task.title}'; sleep & deadlines untouched.",
                patched,
            )
        )

    candidates.sort(key=lambda c:c[2]); candidates=candidates[:MAX_REPAIR_CANDIDATES]
    before_summary = (
        f"INFEASIBLE ({orig_cert.shortfall_hours:.1f}h shortfall across "
        f"{len(req.tasks)} task(s); sleep {req.sleep_hours_per_night:.1f}h/night)."
    )
    evaluated: list[tuple[tuple[int, float, float, str], RepairIntervention]] = []
    for kind, task, cost_score, desc, disclosure, patched in candidates:
        # A repair is only real if the patched request itself validates
        # inside its (possibly +1d) horizon. In particular a +24h
        # extension at the 14-day horizon cap must not be re-solved on a
        # truncated grid and reported as "week fits".
        patched_errors = validate_solve_request(normalize_request_timezones(patched))
        if patched_errors:
            st, st_name = SolverStatus.INVALID, "INVALID_PATCHED_REQUEST"
            p_grid = _GridContext(patched)
            proof_note = _proof_note(st, st_name)
            after_summary = (
                "INVALID: this repair cannot be modeled inside the "
                f"{patched.horizon_days}-day horizon ({patched_errors[0]}) "
                "It is not counted as a fix; sleep untouched."
            )
            item = RepairIntervention(
                rank=0, kind=kind, target_task_id=task.id,
                target_task_title=task.title, description=desc,
                cost_disclosure=disclosure, cost_score=round(cost_score, 2),
                resulting_status=st, solver_proof_note=proof_note,  # type: ignore[arg-type]
                fixes_infeasibility=False, remaining_shortfall_hours=None,
                remaining_shortfall_is_estimate=False,
                remaining_shortfall_label="exact",
                before_summary=before_summary, after_summary=after_summary,
                original_preserved=True,
                patched_request=patched.model_dump(mode="json"),
            )
            evaluated.append(((1, cost_score, 999.0, task.id), item))
            continue
        p_grid = _GridContext(patched)
        st, st_name, _, _ = _solve_cpsat_core(patched.tasks, p_grid, time_limit_s, budget=budget, optimize=False)
        proof_note = _proof_note(st, st_name)
        fixes = st == SolverStatus.FEASIBLE
        rem_shortfall = 0.0 if st==SolverStatus.FEASIBLE else None
        rem_is_estimate = False
        if st == SolverStatus.INFEASIBLE and patched.tasks:
            # Budget: no nested MUS for failed repairs. The certificate over
            # ALL remaining tasks is an estimate, never a minimal conflict.
            p_cert = _build_certificate(patched.tasks, False, p_grid)
            rem_shortfall = p_cert.shortfall_hours
            rem_is_estimate = True
        elif st == SolverStatus.INFEASIBLE and not patched.tasks:
            rem_shortfall = 0.0

        after_summary = (
            f"{st.value} ({proof_note}): {'unknown' if rem_shortfall is None else f'{rem_shortfall:.1f}h' + (' estimated' if rem_is_estimate else '')} remaining shortfall across "
            f"{len(patched.tasks)} task(s); sleep {patched.sleep_hours_per_night:.1f}h/night preserved."
        )
        sort_key = (0 if fixes else 1, cost_score, rem_shortfall if rem_shortfall is not None else 999.0, task.id)
        item = RepairIntervention(
            rank=0,
            kind=kind,
            target_task_id=task.id,
            target_task_title=task.title,
            description=desc,
            cost_disclosure=disclosure,
            cost_score=round(cost_score, 2),
            resulting_status=st,
            solver_proof_note=proof_note,  # type: ignore[arg-type]
            fixes_infeasibility=fixes,
            remaining_shortfall_hours=rem_shortfall,
            remaining_shortfall_is_estimate=rem_is_estimate,
            remaining_shortfall_label=("estimate_all_remaining_tasks" if rem_is_estimate else "exact"),
            before_summary=before_summary,
            after_summary=after_summary,
            original_preserved=True,
            patched_request=patched.model_dump(mode="json"),
        )
        evaluated.append((sort_key, item))

    evaluated.sort(key=lambda pair: pair[0])
    ranked: list[RepairIntervention] = []
    for idx, (_, item) in enumerate(evaluated, start=1):
        item.rank = idx
        ranked.append(item)
    return ranked


def _compute_uncertainty_band(
    req: SolveRequest, expected_status: SolverStatus, time_limit_s: float,
    budget: _Budget | None = None,
) -> UncertaintyBand:
    """Evaluate low / expected / high effort scenario band."""
    low_tasks: list[TaskInput] = []
    high_tasks: list[TaskInput] = []
    for task in req.tasks:
        low_eff = (
            task.low_effort_hours
            if task.low_effort_hours is not None
            else min(task.effort_hours, max(0.5, task.effort_hours-0.5))
        )
        high_eff = (
            task.high_effort_hours
            if task.high_effort_hours is not None
            else min(168.0, task.effort_hours+0.5)
        )
        low_tasks.append(task.model_copy(update={"effort_hours": low_eff}))
        high_tasks.append(task.model_copy(update={"effort_hours": high_eff}))

    grid = _GridContext(req)
    low_status, _, _, _ = _solve_cpsat_core(low_tasks, grid, time_limit_s, budget=budget, optimize=False)
    high_status, _, _, _ = _solve_cpsat_core(high_tasks, grid, time_limit_s, budget=budget, optimize=False)

    if SolverStatus.UNKNOWN in (low_status, expected_status, high_status):
        label = UncertaintyLabel.UNKNOWN
        explanation = "One or more effort scenarios timed out before a proof was reached."
    elif expected_status == SolverStatus.FEASIBLE and high_status == SolverStatus.FEASIBLE:
        label = UncertaintyLabel.ROBUSTLY_FEASIBLE
        explanation = "Feasible even under high-effort overrun estimates with sleep protected."
    elif expected_status == SolverStatus.FEASIBLE and high_status == SolverStatus.INFEASIBLE:
        label = UncertaintyLabel.FRAGILE
        explanation = "Fits at expected effort, but breaks if tasks take high-estimate hours."
    else:
        label = UncertaintyLabel.INFEASIBLE
        explanation = "Infeasible at expected effort."

    return UncertaintyBand(
        low_status=low_status,
        expected_status=expected_status,
        high_status=high_status,
        label=label,
        low_total_hours=round(sum(t.effort_hours for t in low_tasks), 2),
        expected_total_hours=round(sum(t.effort_hours for t in req.tasks), 2),
        high_total_hours=round(sum(t.effort_hours for t in high_tasks), 2),
        explanation=explanation,
    )


def _run_greedy_edf(
    req: SolveRequest, grid: _GridContext, solver_succeeded: bool
) -> GreedyComparison:
    """Standard Earliest-Deadline-First greedy baseline without CP-SAT lookahead."""
    ordered = sorted(
        req.tasks,
        key=lambda t: (
            _align_dt(t.deadline, grid.start),
            _align_dt(t.earliest_start, grid.start)
            if t.earliest_start is not None
            else grid.start,
            t.id,
        ),
    )
    used_slots: set[int] = set()
    day_counts: dict[object, int] = defaultdict(int)
    missed: list[str] = []
    entries: list[tuple[int, str, str | None, str]] = []

    def run_ok(new_slots: list[int], exempt: bool = False) -> bool:
        """Break rule for greedy too: no focus run over the cap, unless the
        run is exactly one longer non-splittable commitment with no
        adjacent focus."""
        merged = used_slots | set(new_slots)
        for idx in new_slots:
            lo = idx
            while lo - 1 in merged:
                lo -= 1
            hi = idx
            while hi + 1 in merged:
                hi += 1
            if hi - lo + 1 > grid.max_contiguous_slots:
                if not (exempt and lo == min(new_slots) and hi == max(new_slots)):
                    return False
        return True

    for task in ordered:
        req_slots = _task_required_slots(task.effort_hours)
        allowed = [
            idx
            for idx in grid.allowed_slots_for_task(task)
            if idx not in used_slots
            and day_counts[grid.slot_dates[idx]] < grid.daily_cap_slots
        ]
        chosen: list[int] = []
        if not task.splittable:
            allowed_set = set(allowed)
            for s in allowed:
                run = [s + off for off in range(req_slots)]
                if all(r in allowed_set for r in run):
                    # Verify daily cap across run dates
                    temp_day: dict[object, int] = defaultdict(int)
                    for r in run:
                        temp_day[grid.slot_dates[r]] += 1
                    if all(
                        day_counts[d] + cnt <= grid.daily_cap_slots
                        for d, cnt in temp_day.items()
                    ) and run_ok(run, exempt=req_slots > grid.max_contiguous_slots):
                        chosen = run
                        break
        else:
            min_len=min(task.min_block_slots,req_slots); allowed_set=set(allowed); remaining=req_slots
            for s in allowed:
                if remaining<=0: break
                take=min(remaining, max(min_len, remaining if remaining<min_len else min_len))
                # extend run as far as possible up to remaining, respecting min block for final run
                run=[]
                j=s
                while j in allowed_set and j not in chosen and len(run)<remaining and day_counts[grid.slot_dates[j]]+sum(1 for r in chosen+run if grid.slot_dates[r]==grid.slot_dates[j])<grid.daily_cap_slots and run_ok(chosen+run+[j]):
                    run.append(j); j+=1
                if len(run)>=min_len or (remaining<min_len and len(run)==remaining):
                    # avoid leaving a final fragment smaller than min_len when possible
                    use=len(run)
                    if 0<remaining-use<min_len: use=remaining-min_len
                    if use>=min_len:
                        chosen.extend(run[:use]); remaining-=use
            if len(chosen)<req_slots: chosen=[]

        if len(chosen) < req_slots:
            missed.append(task.id)
        else:
            for idx in chosen:
                used_slots.add(idx)
                day_counts[grid.slot_dates[idx]] += 1
                entries.append((idx, "task", task.id, f"[Greedy] {task.title}"))

    greedy_ok = len(missed) == 0
    missed_titles = [t.title for t in ordered if t.id in set(missed)]
    if not greedy_ok and solver_succeeded:
        explanation = (
            f"Greedy Earliest-Deadline-First failed on {', '.join(missed_titles)} because it "
            "committed early slots greedily without lookahead; CP-SAT found a valid "
            "global schedule."
        )
    elif greedy_ok and solver_succeeded:
        explanation = "Both Greedy EDF and CP-SAT found a feasible schedule for this instance."
    elif greedy_ok and not solver_succeeded:
        # A greedy schedule is itself a feasible witness, so this can only
        # mean the two engines disagree on the rules. Never claim proof.
        explanation = (
            "Greedy EDF placed every task but CP-SAT did not confirm a "
            "schedule; treat this as an inconsistency to investigate, "
            "not as proof either way."
        )
    else:
        explanation = "Workload is mathematically infeasible; neither Greedy EDF nor CP-SAT can satisfy all constraints."

    return GreedyComparison(
        greedy_succeeded=greedy_ok,
        greedy_scheduled_hours=round(len(used_slots) * 0.5, 2),
        greedy_missed_tasks=missed,
        greedy_blocks=_merge_slot_runs(entries, grid),
        solver_succeeded=solver_succeeded,
        explanation=explanation,
    )


SLACK_BASIS = (
    "Upper bound: open slots clipped by the daily focus cap, minus scheduled "
    "focus; the break rule can lower it."
)


def _slack_for(grid: _GridContext, assignment: dict[str, list[int]]) -> list[DaySlack]:
    used = [s for slots in assignment.values() for s in slots]
    return [
        DaySlack(date=d, slack_hours=sl, capacity_hours=cp)
        for d, sl, cp in daily_slack(
            grid.day_open_slots, used, grid.slot_dates, grid.daily_cap_slots
        )
    ]


def _build_partial_plan(req: SolveRequest, grid: _GridContext) -> PartialPlan:
    """Greedy best-effort placement; reports unplaced hours per task."""
    infos = [
        {
            "id": t.id, "req": _task_required_slots(t.effort_hours),
            "optional": t.optional, "splittable": t.splittable,
            "deadline_key": _align_dt(t.deadline, grid.start),
            "allowed": grid.allowed_slots_for_task(t),
        }
        for t in req.tasks
    ]
    placed, unplaced = best_effort_plan(
        infos, grid.slot_dates, grid.daily_cap_slots, grid.max_contiguous_slots
    )
    by_id = {t.id: t for t in req.tasks}
    entries = [
        (s, "task", tid, by_id[tid].title)
        for tid, slots in placed.items() for s in slots
    ]
    gaps = [
        UnplacedWork(
            task_id=tid, title=by_id[tid].title, hours=n * 0.5,
            optional=by_id[tid].optional,
        )
        for tid, n in unplaced.items() if n > 0
    ]
    gaps.sort(key=lambda g: (not g.optional, g.task_id))
    return PartialPlan(
        placed_hours=round(sum(len(v) for v in placed.values()) * 0.5, 2),
        unplaced_hours=round(sum(unplaced.values()) * 0.5, 2),
        unplaced=gaps,
        blocks=_merge_slot_runs(entries, grid),
        basis=(
            "Best effort, not a proof: required work first, then optional, "
            "earliest deadline first; sleep and fixed blocks untouched."
        ),
    )


def _build_renegotiation_draft(
    cert: Certificate, repairs: list[RepairIntervention]
) -> str:
    """Create a grounded extension/scope message referencing exact solver proof numbers."""
    top_ext = next(
        (r for r in repairs if r.kind == InterventionKind.EXTENSION_24H and r.fixes_infeasibility),
        None,
    )
    target = (
        top_ext.target_task_title
        if top_ext is not None
        else (cert.minimal_conflict_titles[0] if cert.minimal_conflict_titles else "this assignment")
    )
    return (
        f"Subject: Request for 24-hour deadline flexibility on {target}\n\n"
        f"Hi,\n\n"
        f"Looking at my fixed class/commitment schedule between "
        f"{cert.window_start.strftime('%a %b %d %H:%M')} and "
        f"{cert.window_end.strftime('%a %b %d %H:%M')}, my active deadlines "
        f"({', '.join(cert.minimal_conflict_titles)}) require {cert.required_hours:.1f}h "
        f"of focus work, while only {cert.available_hours:.1f}h are available "
        f"(a {cert.shortfall_hours:.1f}h shortfall).\n\n"
        f"Would a 24-hour extension on {target} be possible so I can submit complete work "
        f"without colliding with existing fixed commitments?\n\n"
        f"Thank you."
    )


def solve_workload(
    req: SolveRequest,
    *,
    solve_fn: Callable[[cp_model.CpSolver, cp_model.CpModel], int] | None = None,
) -> SolveResponse:
    """Check modeled feasibility; extract certificate and ranked repairs if infeasible."""
    req = normalize_request_timezones(req)
    errors = validate_solve_request(req)
    if errors:
        return SolveResponse(
            status=SolverStatus.INVALID,
            verdict_headline="Invalid workload input",
            verdict_detail="One or more constraints failed validation before solving.",
            validation_errors=errors,
        )

    warnings = solve_warnings(req)
    grid = _GridContext(req)
    budget = _Budget(total=GLOBAL_BUDGET_S)
    # Feasibility first: satisfaction returns as soon as a witness/proof
    # exists. Only then spend a small bounded slice trying to pull work
    # earlier; if that slice times out, the feasible witness is kept --
    # optimization can never turn a proven-feasible week into UNKNOWN.
    status, status_name, wall_time, assignment = _solve_cpsat_core(
        req.tasks, grid, req.solver_time_limit_s, solve_fn=solve_fn,
        budget=budget, optimize=False,
    )
    effective_limit = budget.last_limit
    if status == SolverStatus.FEASIBLE and req.tasks and budget.remaining() > 0.4:
        opt_status, opt_name, opt_wall, opt_assignment = _solve_cpsat_core(
            req.tasks, grid, min(0.35, req.solver_time_limit_s),
            solve_fn=solve_fn, budget=budget, optimize=True,
        )
        wall_time += opt_wall
        if opt_status == SolverStatus.FEASIBLE and opt_assignment:
            status_name, assignment = opt_name, opt_assignment

    def _assignment_quality(assign: dict[str, list[int]]) -> tuple[int, int]:
        slot_task: dict[int, str] = {}
        blocks = 0
        for tid, slots in assign.items():
            ordered = sorted(slots)
            blocks += sum(
                1 for i, s in enumerate(ordered)
                if i == 0 or ordered[i - 1] != s - 1
            )
            for s in ordered:
                slot_task[s] = tid
        switches = sum(
            1 for s, tid in slot_task.items()
            if slot_task.get(s + 1) not in (None, tid)
        )
        return switches, blocks

    _switches, _blocks = (
        _assignment_quality(assignment)
        if status == SolverStatus.FEASIBLE else (0, 0)
    )
    stats = SolverStats(
        status_name=status_name,
        wall_time_s=round(wall_time, 4),
        horizon_days=req.horizon_days,
        total_slots=grid.total_slots,
        sleep_slots_protected=sum(1 for s in grid.is_sleep if s),
        fixed_slots=sum(1 for f in grid.is_fixed if f),
        task_slots_required=sum(_task_required_slots(t.effort_hours) for t in req.tasks),
        requested_time_limit_s=req.solver_time_limit_s,
        effective_time_limit_s=round(effective_limit, 4),
        global_budget_s=budget.total,
        budget_used_s=round(budget.used(), 4),
        budget_remaining_s=round(budget.remaining(), 4),
        subsolve_count=budget.calls,
        budget_exhausted=budget.exhausted(),
        context_switches=_switches,
        focus_blocks=_blocks,
        context_switch_penalty=CONTEXT_SWITCH_PENALTY,
    )

    def _finalize_stats() -> SolverStats:
        stats.budget_used_s = round(budget.used(), 4)
        stats.budget_remaining_s = round(budget.remaining(), 4)
        stats.subsolve_count = budget.calls
        stats.budget_exhausted = budget.exhausted()
        return stats

    sleep_windows = grid.sleep_blocks()
    fixed_merged = grid.fixed_blocks_merged()

    if status == SolverStatus.UNKNOWN:
        return SolveResponse(
            status=SolverStatus.UNKNOWN,
            verdict_headline="No conclusion yet — solver timed out",
            verdict_detail=(
                f"CP-SAT reached its {req.solver_time_limit_s}s budget ({status_name}) "
                "without finding a schedule or proving infeasibility. Increase "
                "solver_time_limit_s; never treat UNKNOWN as infeasible."
            ),
            scheduled_blocks=fixed_merged,
            sleep_windows=sleep_windows,
            warnings=warnings,
            stats=stats,
        )

    if status == SolverStatus.INVALID:
        return SolveResponse(
            status=SolverStatus.INVALID,
            verdict_headline="INVALID — Solver model rejected",
            verdict_detail=f"CP-SAT reported {status_name}.",
            validation_errors=[f"CP-SAT status: {status_name}"],
            warnings=warnings,
            stats=stats,
        )

    uncertainty = (
        _compute_uncertainty_band(req, status, req.solver_time_limit_s, budget=budget)
        if req.include_uncertainty
        else None
    )
    greedy = (
        _run_greedy_edf(req, grid, solver_succeeded=(status == SolverStatus.FEASIBLE))
        if req.include_greedy_comparison
        else None
    )

    if status == SolverStatus.FEASIBLE:
        task_entries: list[tuple[int, str, str | None, str]] = []
        task_lookup = {t.id: t for t in req.tasks}
        for tid, slots in assignment.items():
            for idx in slots:
                task_entries.append((idx, "task", tid, task_lookup[tid].title))
        all_blocks = sorted(
            fixed_merged + _merge_slot_runs(task_entries, grid),
            key=lambda b: b.slot_start,
        )
        total_req_h = sum(_task_required_slots(t.effort_hours) for t in req.tasks) * 0.5
        return SolveResponse(
            status=SolverStatus.FEASIBLE,
            verdict_headline="Your week fits — sleep protected",
            verdict_detail=(
                f"Scheduled {len(req.tasks)} task(s) ({total_req_h:.1f}h) across "
                f"{req.horizon_days} days while protecting {req.sleep_hours_per_night:.1f}h/night "
                f"sleep, <= {req.max_focus_hours_per_day:.1f}h/day focus, and a break every {req.max_contiguous_focus_hours:.1f}h. "
                f"Focus is consolidated into {_blocks} block(s) with {_switches} context switch(es); "
                "the optimizer penalizes extra block starts."
            ),
            scheduled_blocks=all_blocks,
            sleep_windows=sleep_windows,
            original_summary=f"{len(req.tasks)} tasks ({total_req_h:.1f}h), {req.sleep_hours_per_night:.1f}h/night sleep.",
            uncertainty=uncertainty,
            greedy_comparison=greedy,
            warnings=warnings,
            stats=_finalize_stats(),
            slack_per_day=_slack_for(grid, assignment),
            slack_basis=SLACK_BASIS,
        )

    # INFEASIBLE: extract minimal conflict + certificate + ranked repairs
    mus, minimality_proven = _extract_minimal_conflict(
        req.tasks, grid, req.solver_time_limit_s, budget=budget
    )
    cert = _build_certificate(mus, minimality_proven, grid)
    repairs = (
        _evaluate_repairs(req, mus, cert, req.solver_time_limit_s, budget=budget)
        if req.include_repairs
        else []
    )
    draft = _build_renegotiation_draft(cert, repairs)
    total_req_h = sum(_task_required_slots(t.effort_hours) for t in req.tasks) * 0.5

    return SolveResponse(
        status=SolverStatus.INFEASIBLE,
        verdict_headline=(f"This week doesn't fit — short by {cert.shortfall_hours:.1f} hours" if cert.shortfall_hours>0 else "No valid arrangement — tasks clash in time"),
        verdict_detail=cert.reason,
        scheduled_blocks=fixed_merged,
        sleep_windows=sleep_windows,
        certificate=cert,
        repairs=repairs,
        cost_function_disclosure=COST_FUNCTION_DISCLOSURE,
        original_summary=f"{len(req.tasks)} tasks ({total_req_h:.1f}h), {req.sleep_hours_per_night:.1f}h/night sleep.",
        uncertainty=uncertainty,
        greedy_comparison=greedy,
        warnings=warnings,
        renegotiation_draft=draft,
        stats=_finalize_stats(),
        partial_plan=_build_partial_plan(req, grid),
    )
