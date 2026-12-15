"""Authored Greedy EDF vs CP-SAT comparison fixtures.

This is deliberately small, deterministic evidence, not a claim about
real students or all planners.  Every fixture has an expected status
fixed by construction before either engine runs.  Greedy's implied
verdict is FEASIBLE only when it places every selected task; otherwise
its implied verdict is INFEASIBLE.  That makes a greedy failure on a
feasible fixture a false negative, while a greedy success on a proven
infeasible fixture would expose a rule mismatch between the engines.

The suite mixes cases greedy should pass, cases it is expected to miss,
and proven-infeasible cases.  It is authored with the product, so the
aggregate rates describe this fixture set only -- never a population.
"""

from __future__ import annotations

import math
import statistics
import time
from datetime import datetime, timedelta
from typing import Any

from app.demo_data import build_sust_crunch_request
from app.models import FixedBlockInput, SolveRequest, TaskInput
from app.solver import solve_workload

BASE = datetime(2026, 12, 21, 8, 0)  # Monday, fixed for reproducibility
SUITE_VERSION = "greedy-vs-cpsat-v1"


def _task(
    task_id: str,
    effort_hours: float,
    deadline_h: float,
    *,
    earliest_h: float = 0.0,
    **kwargs: Any,
) -> TaskInput:
    return TaskInput(
        id=task_id,
        title=task_id.replace("_", " ").title(),
        effort_hours=effort_hours,
        earliest_start=BASE + timedelta(hours=earliest_h),
        deadline=BASE + timedelta(hours=deadline_h),
        **kwargs,
    )


def _fixed(block_id: str, start_h: float, end_h: float) -> FixedBlockInput:
    return FixedBlockInput(
        id=block_id,
        title=block_id.replace("_", " ").title(),
        start=BASE + timedelta(hours=start_h),
        end=BASE + timedelta(hours=end_h),
        kind="class",
    )


def _request(
    tasks: list[TaskInput],
    *,
    fixed_blocks: list[FixedBlockInput] | None = None,
    horizon_days: int = 2,
    daily_cap_h: float = 8.0,
    contiguous_h: float = 3.0,
    include_repairs: bool = False,
) -> SolveRequest:
    return SolveRequest(
        start_datetime=BASE,
        horizon_days=horizon_days,
        sleep_hours_per_night=8.0,
        sleep_start_hour=23,
        max_focus_hours_per_day=daily_cap_h,
        max_contiguous_focus_hours=contiguous_h,
        tasks=tasks,
        fixed_blocks=fixed_blocks or [],
        solver_time_limit_s=1.0,
        include_greedy_comparison=True,
        include_repairs=include_repairs,
        # The comparison is about the expected-effort verdict.  The
        # low/high band is published separately and would only slow
        # this endpoint down.
        include_uncertainty=False,
    )


def _trap(shift_h: float, quiz_h: float, lab_h: float) -> SolveRequest:
    """Non-splittable lab fragmented by an earlier-deadline quiz.

    At shift 0 greedy takes the quiz at its earliest slot and leaves no
    contiguous lab run; CP-SAT delays the quiz.  At shift 1 the lab can
    finish before the quiz window, so greedy is expected to pass --
    included so the family is not selected only where greedy fails.
    """
    return _request(
        [
            _task(
                "quiz_prep", quiz_h, 4.5 + shift_h,
                earliest_h=2.0 + shift_h, splittable=False,
            ),
            _task("lab_build", lab_h, 7.0 + shift_h, splittable=False),
        ],
        fixed_blocks=[_fixed("afternoon_lab", 4.5 + shift_h, 7.0 + shift_h)],
    )


def benchmark_fixtures() -> list[dict[str, Any]]:
    """(id, category, expected_status, request) authored fixtures."""
    crunch = build_sust_crunch_request().model_copy(
        update={"include_uncertainty": False, "solver_time_limit_s": 1.0}
    )
    return [
        {
            "id": "light_week",
            "category": "ordinary feasible",
            "expected_status": "FEASIBLE",
            "request": _request(
                [_task("reading", 2.0, 30.0), _task("problem_sheet", 3.0, 54.0)],
                horizon_days=7,
                daily_cap_h=5.5,
            ),
        },
        {
            "id": "splittable_deadlines",
            "category": "ordinary feasible",
            "expected_status": "FEASIBLE",
            "request": _request(
                [_task("report", 4.0, 7.0), _task("quiz", 2.0, 4.0)]
            ),
        },
        {
            "id": "many_small_tasks",
            "category": "ordinary feasible",
            "expected_status": "FEASIBLE",
            "request": _request(
                [_task(f"task_{i}", 1.0, 7.0) for i in range(6)],
                contiguous_h=8.0,
            ),
        },
        {
            "id": "fixed_and_sleep_feasible",
            "category": "fixed blocks + sleep",
            "expected_status": "FEASIBLE",
            "request": _request(
                [_task("assignment", 3.0, 15.0)],
                fixed_blocks=[_fixed("lecture", 1.0, 3.0)],
                horizon_days=1,
            ),
        },
        {
            "id": "greedy_trap_original",
            "category": "greedy fragmentation trap",
            "expected_status": "FEASIBLE",
            "request": _trap(0.0, 1.5, 2.5),
        },
        {
            "id": "greedy_trap_short_quiz",
            "category": "greedy fragmentation trap",
            "expected_status": "FEASIBLE",
            "request": _trap(0.0, 1.0, 3.0),
        },
        {
            "id": "greedy_trap_equal_blocks",
            "category": "greedy fragmentation trap",
            "expected_status": "FEASIBLE",
            "request": _trap(0.0, 2.0, 2.0),
        },
        {
            "id": "trap_family_greedy_passes",
            "category": "greedy fragmentation trap",
            "expected_status": "FEASIBLE",
            "request": _trap(1.0, 1.5, 2.5),
        },
        {
            "id": "sust_crunch_week",
            "category": "synthetic demo overload",
            "expected_status": "INFEASIBLE",
            "request": crunch,
        },
        {
            "id": "daily_cap_overload",
            "category": "daily focus cap",
            "expected_status": "INFEASIBLE",
            "request": _request(
                [_task("project", 6.0, 15.0)],
                daily_cap_h=5.5,
                include_repairs=True,
            ),
        },
        {
            "id": "break_rule_overload",
            "category": "break rule",
            "expected_status": "INFEASIBLE",
            "request": _request([_task("essay", 4.0, 4.0)]),
        },
        {
            "id": "fragmented_non_splittable",
            "category": "fixed-block fragmentation",
            "expected_status": "INFEASIBLE",
            "request": _request(
                [_task("lab_build", 3.0, 6.0, splittable=False)],
                fixed_blocks=[_fixed("lecture", 2.0, 4.0)],
            ),
        },
        {
            "id": "optional_selected_overload",
            "category": "optional work while selected",
            "expected_status": "INFEASIBLE",
            "request": _request(
                [
                    _task("required_report", 4.0, 6.0),
                    _task("optional_bonus", 4.0, 6.0, optional=True),
                ],
                include_repairs=True,
            ),
        },
        {
            "id": "shared_deadline_window",
            "category": "deadline window",
            "expected_status": "INFEASIBLE",
            "request": _request(
                [_task("report_a", 3.0, 4.0), _task("report_b", 3.0, 4.0)]
            ),
        },
    ]


def _modeled_hours(req: SolveRequest) -> float:
    return sum(math.ceil(t.effort_hours * 2 - 1e-9) / 2 for t in req.tasks)


def _run_fixture(fixture: dict[str, Any]) -> dict[str, Any]:
    req: SolveRequest = fixture["request"]
    started = time.perf_counter()
    result = solve_workload(req)
    wall_ms = (time.perf_counter() - started) * 1000.0

    greedy = result.greedy_comparison
    greedy_status = (
        "FEASIBLE" if greedy is not None and greedy.greedy_succeeded
        else "INFEASIBLE"
    )
    expected = fixture["expected_status"]
    modeled = _modeled_hours(req)
    missed = list(greedy.greedy_missed_tasks) if greedy else []
    missed_hours = sum(
        math.ceil(t.effort_hours * 2 - 1e-9) / 2
        for t in req.tasks
        if t.id in set(missed)
    )
    fixing_repairs = [r for r in result.repairs if r.fixes_infeasibility]
    best_repair = fixing_repairs[0] if fixing_repairs else None

    return {
        "id": fixture["id"],
        "category": fixture["category"],
        "expected_status": expected,
        "cpsat_status": result.status.value,
        "cpsat_matches_expected": result.status.value == expected,
        "greedy_implied_status": greedy_status,
        "greedy_matches_expected": greedy_status == expected,
        "greedy_false_negative": expected == "FEASIBLE" and greedy_status != expected,
        "greedy_false_positive": expected == "INFEASIBLE" and greedy_status != expected,
        "tasks": len(req.tasks),
        "modeled_effort_hours": modeled,
        "greedy_scheduled_hours": greedy.greedy_scheduled_hours if greedy else None,
        "greedy_missed_task_ids": missed,
        # Greedy is all-or-nothing per task, so this is the modeled
        # effort it failed to place -- not an exact shortfall proof.
        "greedy_unplaced_modeled_hours": missed_hours,
        "certificate_shortfall_hours": (
            result.certificate.shortfall_hours if result.certificate else None
        ),
        "repairs_evaluated": len(result.repairs),
        "best_fixing_repair": (
            {
                "kind": best_repair.kind.value,
                "target_task_id": best_repair.target_task_id,
                "cost_score": best_repair.cost_score,
                "resulting_status": best_repair.resulting_status.value,
                "remaining_shortfall_hours": best_repair.remaining_shortfall_hours,
            }
            if best_repair is not None
            else None
        ),
        "wall_ms_single_warm_run": round(wall_ms, 1),
    }


def run_greedy_comparison() -> dict[str, Any]:
    rows = [_run_fixture(f) for f in benchmark_fixtures()]
    feasible = [r for r in rows if r["expected_status"] == "FEASIBLE"]
    infeasible = [r for r in rows if r["expected_status"] == "INFEASIBLE"]
    walls = [r["wall_ms_single_warm_run"] for r in rows]
    return {
        "version": SUITE_VERSION,
        "fixtures": rows,
        "summary": {
            "fixture_count": len(rows),
            "expected_feasible": len(feasible),
            "expected_infeasible": len(infeasible),
            "cpsat_correct": sum(r["cpsat_matches_expected"] for r in rows),
            "greedy_correct": sum(r["greedy_matches_expected"] for r in rows),
            "greedy_false_negatives": sum(r["greedy_false_negative"] for r in rows),
            "greedy_false_positives": sum(r["greedy_false_positive"] for r in rows),
            "greedy_feasible_recall": (
                round(
                    sum(r["greedy_matches_expected"] for r in feasible) / len(feasible),
                    3,
                )
                if feasible
                else None
            ),
            "wall_ms_median_single_run_each": round(statistics.median(walls), 1),
            "wall_ms_max_single_run_each": round(max(walls), 1),
        },
        "method": (
            "Authored deterministic fixtures with expected status fixed by "
            "construction. Each request runs once through production "
            "solve_workload with the greedy comparison enabled and the "
            "low/high uncertainty band disabled; repairs are evaluated "
            "only where a fixture enables them. Greedy's implied verdict "
            "is FEASIBLE only if it places every selected task."
        ),
        "limits": (
            "Synthetic authored suite, including traps designed to expose "
            "greedy fragmentation and a trap-family case greedy passes. "
            "Rates describe these fixtures only: not real students, not "
            "all planners, and not a population accuracy estimate. "
            "CP-SAT is exact only under the modeled 30-minute rules; "
            "timings are single warm runs, not p50/p95 or cold start."
        ),
        "reading_the_numbers": (
            "Certificate shortfall is the busy-window proof quantity. "
            "Greedy unplaced modeled hours are all-or-nothing per missed "
            "task and can overstate the exact shortfall. A fixing repair "
            "is a single-step intervention re-solved by CP-SAT and ranked "
            "by the disclosed disruption-cost heuristic; greedy offers no "
            "repair or infeasibility proof."
        ),
    }
