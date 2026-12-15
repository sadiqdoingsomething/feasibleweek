"""Slice 1 unit tests for FeasibleWeek deterministic CP-SAT solver."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from ortools.sat.python import cp_model

from app.models import (
    FixedBlockInput,
    InterventionKind,
    SolveRequest,
    SolverStatus,
    TaskInput,
    UncertaintyLabel,
)
from app.solver import solve_workload

BASE = datetime(2026, 12, 14, 8, 0, 0)  # Monday 08:00


def test_feasible_schedule_respects_caps_and_fixed_blocks() -> None:
    req = SolveRequest(
        start_datetime=BASE,
        horizon_days=3,
        sleep_hours_per_night=8.0,
        sleep_start_hour=23,
        max_focus_hours_per_day=4.0,
        fixed_blocks=[
            FixedBlockInput(
                id="cls1",
                title="Algorithms Lecture",
                start=BASE + timedelta(hours=1),  # 09:00
                end=BASE + timedelta(hours=3),  # 11:00
                kind="class",
            )
        ],
        tasks=[
            TaskInput(
                id="t1",
                title="OS Lab",
                effort_hours=3.0,
                deadline=BASE + timedelta(days=1, hours=10),  # Tue 18:00
            ),
            TaskInput(
                id="t2",
                title="DBMS Quiz Prep",
                effort_hours=2.0,
                deadline=BASE + timedelta(days=2, hours=10),  # Wed 18:00
            ),
        ],
    )

    res = solve_workload(req)
    assert res.status == SolverStatus.FEASIBLE
    assert res.certificate is None

    task_blocks = [b for b in res.scheduled_blocks if b.kind == "task"]
    assert sum(b.hours for b in task_blocks) == 5.0

    # Fixed block overlap check
    cls_start = BASE + timedelta(hours=1)
    cls_end = BASE + timedelta(hours=3)
    for b in task_blocks:
        assert not (b.start < cls_end and b.end > cls_start)

    # Daily cap <= 4.0h
    hours_by_day: dict[object, float] = {}
    for b in task_blocks:
        hours_by_day[b.start.date()] = hours_by_day.get(b.start.date(), 0.0) + b.hours
    assert all(h <= 4.0 for h in hours_by_day.values())


def test_infeasible_exact_shortfall_and_minimal_conflict() -> None:
    # Day 0 (Mon): open from 08:00 to 23:00 (15h), cap = 4.0h/day.
    # Day 1 (Tue): deadline 12:00 -> open 07:00-12:00 (5h), cap = 4.0h/day -> max 8.0h total across Mon+Tue.
    # Tasks t1 (5h) + t2 (5h) = 10h due Tue 12:00 -> exact shortfall = 2.0h.
    # Unrelated task t3 (2h) due Wed 20:00 should be excluded by deletion-based MUS!
    req = SolveRequest(
        start_datetime=BASE,
        horizon_days=4,
        sleep_hours_per_night=8.0,
        sleep_start_hour=23,
        max_focus_hours_per_day=4.0,
        tasks=[
            TaskInput(
                id="t1",
                title="Compiler Lab",
                effort_hours=5.0,
                deadline=BASE + timedelta(days=1, hours=4),  # Tue 12:00
            ),
            TaskInput(
                id="t2",
                title="Networks Report",
                effort_hours=5.0,
                deadline=BASE + timedelta(days=1, hours=4),  # Tue 12:00
            ),
            TaskInput(
                id="t3",
                title="Unrelated Reading",
                effort_hours=2.0,
                earliest_start=BASE + timedelta(days=2),  # Wed 08:00
                deadline=BASE + timedelta(days=2, hours=12),  # Wed 20:00
            ),
        ],
    )

    res = solve_workload(req)
    assert res.status == SolverStatus.INFEASIBLE
    assert res.certificate is not None
    assert res.certificate.required_hours == 10.0
    assert res.certificate.available_hours == 8.0
    assert res.certificate.shortfall_hours == 2.0
    assert set(res.certificate.minimal_conflict_tasks) == {"t1", "t2"}
    assert "t3" not in res.certificate.minimal_conflict_tasks
    assert res.certificate.minimality_proven is True
    assert res.certificate.conflict_label == "minimal_conflict_set"
    assert "required_hours - available_hours" in res.certificate.shortfall_definition
    assert res.cost_function_disclosure is not None
    assert res.renegotiation_draft is not None
    assert "2.0h" in res.renegotiation_draft

    # Deletion minimality proof: dropping ANY single task in minimal_conflict_tasks restores FEASIBLE
    conflict_tasks = [t for t in req.tasks if t.id in res.certificate.minimal_conflict_tasks]
    for drop_id in res.certificate.minimal_conflict_tasks:
        sub_req = req.model_copy(
            update={"tasks": [t for t in conflict_tasks if t.id != drop_id]}
        )
        assert solve_workload(sub_req).status == SolverStatus.FEASIBLE


def test_extension_24h_and_other_repairs_fix_infeasibility() -> None:
    req = SolveRequest(
        start_datetime=BASE,
        horizon_days=4,
        sleep_hours_per_night=8.0,
        sleep_start_hour=23,
        max_focus_hours_per_day=4.0,
        tasks=[
            TaskInput(
                id="t1",
                title="Systems Assignment",
                effort_hours=5.0,
                deadline=BASE + timedelta(days=1, hours=4),  # Tue 12:00
            ),
            TaskInput(
                id="t2",
                title="Bonus Seminar",
                effort_hours=5.0,
                deadline=BASE + timedelta(days=1, hours=4),  # Tue 12:00
                optional=True,
            ),
        ],
    )

    res = solve_workload(req)
    assert res.status == SolverStatus.INFEASIBLE
    assert len(res.repairs) > 0

    ext_repairs = [
        r
        for r in res.repairs
        if r.kind == InterventionKind.EXTENSION_24H and r.fixes_infeasibility
    ]
    assert len(ext_repairs) >= 1
    assert ext_repairs[0].resulting_status == SolverStatus.FEASIBLE
    assert ext_repairs[0].solver_proof_note in ("proven_optimal", "best_found_feasible")
    assert ext_repairs[0].original_preserved is True
    assert "INFEASIBLE" in ext_repairs[0].before_summary
    assert "FEASIBLE" in ext_repairs[0].after_summary

    # Failed/partial repairs must remain visible in ranked list (e.g. scope -30% on 5h -> 3.5h still leaves 8.5h > 8h!)
    failed_repairs = [r for r in res.repairs if not r.fixes_infeasibility]
    assert len(failed_repairs) >= 1
    assert failed_repairs[0].remaining_shortfall_hours > 0.0

    drop_repairs = [
        r
        for r in res.repairs
        if r.kind == InterventionKind.DROP_OPTIONAL and r.fixes_infeasibility
    ]
    assert len(drop_repairs) == 1
    assert drop_repairs[0].target_task_id == "t2"

    # Re-solve the patched_request directly to confirm it actually produces FEASIBLE
    patched = SolveRequest.model_validate(ext_repairs[0].patched_request)
    assert patched.sleep_hours_per_night == req.sleep_hours_per_night
    assert solve_workload(patched).status == SolverStatus.FEASIBLE


def test_sleep_protection_is_never_violated_or_cut() -> None:
    # Only 4 hours of waking time before deadline (Mon 20:00 -> Tue 08:00 has 23:00-07:00 sleep!)
    # Mon 20:00 -> 23:00 is 3h, Tue 07:00 -> 08:00 is 1h => 4h waking total.
    # Requiring 6h must be INFEASIBLE, never scheduled during 23:00-07:00, never suggesting sleep cut.
    start = datetime(2026, 12, 14, 20, 0, 0)
    req = SolveRequest(
        start_datetime=start,
        horizon_days=2,
        sleep_hours_per_night=8.0,
        sleep_start_hour=23,
        max_focus_hours_per_day=8.0,
        tasks=[
            TaskInput(
                id="night_crunch",
                title="Overnight Project",
                effort_hours=6.0,
                deadline=start + timedelta(hours=12),  # Tue 08:00
            )
        ],
    )

    res = solve_workload(req)
    assert res.status == SolverStatus.INFEASIBLE
    assert res.certificate is not None
    assert res.certificate.available_hours == 4.0
    assert res.certificate.shortfall_hours == 2.0
    for repair in res.repairs:
        assert repair.patched_request["sleep_hours_per_night"] == 8.0
        assert "sleep" in repair.cost_disclosure.lower()


def test_earliest_start_respected_and_enforced() -> None:
    # Mon 08:00 -> Tue 12:00, cap 6h/day, sleep 23:00-07:00.
    # Task cannot start until Tue 08:00, needs 5h before Tue 12:00 (4h window;
    # break rule leaves 3.5h usable focus).
    # Even though Mon has 15 open hours, earliest_start makes it INFEASIBLE.
    req = SolveRequest(
        start_datetime=BASE,
        horizon_days=2,
        sleep_hours_per_night=8.0,
        sleep_start_hour=23,
        max_focus_hours_per_day=6.0,
        tasks=[
            TaskInput(
                id="released_late",
                title="Timed Exam Prep",
                effort_hours=5.0,
                earliest_start=BASE + timedelta(days=1),  # Tue 08:00
                deadline=BASE + timedelta(days=1, hours=4),  # Tue 12:00
            )
        ],
    )
    res_infeasible = solve_workload(req)
    assert res_infeasible.status == SolverStatus.INFEASIBLE
    assert res_infeasible.certificate is not None
    assert res_infeasible.certificate.available_hours == 3.5
    assert res_infeasible.certificate.shortfall_hours == 1.5

    # With 3.5h effort, it is FEASIBLE and every scheduled slot is >= earliest_start
    req_ok = req.model_copy(
        update={
            "tasks": [req.tasks[0].model_copy(update={"effort_hours": 3.5})]
        }
    )
    res_ok = solve_workload(req_ok)
    assert res_ok.status == SolverStatus.FEASIBLE
    task_blocks = [b for b in res_ok.scheduled_blocks if b.kind == "task"]
    assert all(b.start >= BASE + timedelta(days=1) for b in task_blocks)


def test_uncertainty_band_robust_fragile_and_infeasible() -> None:
    # Mon 08:00 -> Tue 20:00, daily cap 4h/day => max 8h across Mon+Tue.
    # Task 1: expected 6h, low 5h, high 7h -> robustly feasible (<= 8h).
    robust_req = SolveRequest(
        start_datetime=BASE,
        horizon_days=2,
        sleep_hours_per_night=8.0,
        max_focus_hours_per_day=4.0,
        include_greedy_comparison=False,
        tasks=[
            TaskInput(
                id="t_rob",
                title="Robust Task",
                effort_hours=6.0,
                low_effort_hours=5.0,
                high_effort_hours=7.0,
                deadline=BASE + timedelta(days=1, hours=12),
            )
        ],
    )
    res_rob = solve_workload(robust_req)
    assert res_rob.uncertainty is not None
    assert res_rob.uncertainty.label == UncertaintyLabel.ROBUSTLY_FEASIBLE

    # Fragile: expected 7h (fits in 8h), high 9h (breaks 8h)
    fragile_req = robust_req.model_copy(
        update={
            "tasks": [
                TaskInput(
                    id="t_frag",
                    title="Fragile Task",
                    effort_hours=7.0,
                    low_effort_hours=5.5,
                    high_effort_hours=9.0,
                    deadline=BASE + timedelta(days=1, hours=12),
                )
            ]
        }
    )
    res_frag = solve_workload(fragile_req)
    assert res_frag.uncertainty is not None
    assert res_frag.uncertainty.label == UncertaintyLabel.FRAGILE
    assert res_frag.uncertainty.expected_status == SolverStatus.FEASIBLE
    assert res_frag.uncertainty.high_status == SolverStatus.INFEASIBLE

    # Infeasible: expected 9h (> 8h)
    inf_req = robust_req.model_copy(
        update={
            "tasks": [
                TaskInput(
                    id="t_inf",
                    title="Infeasible Task",
                    effort_hours=9.0,
                    low_effort_hours=7.0,
                    high_effort_hours=11.0,
                    deadline=BASE + timedelta(days=1, hours=12),
                )
            ]
        }
    )
    res_inf = solve_workload(inf_req)
    assert res_inf.uncertainty is not None
    assert res_inf.uncertainty.label == UncertaintyLabel.INFEASIBLE


def test_timeout_returns_unknown_never_infeasible() -> None:
    req = SolveRequest(
        start_datetime=BASE,
        horizon_days=2,
        tasks=[
            TaskInput(
                id="t1",
                title="Task 1",
                effort_hours=2.0,
                deadline=BASE + timedelta(days=1),
            )
        ],
    )
    res = solve_workload(req, solve_fn=lambda _solver, _model: cp_model.UNKNOWN)
    assert res.status == SolverStatus.UNKNOWN
    assert res.certificate is None
    assert "never treat UNKNOWN as infeasible" in res.verdict_detail


def test_invalid_inputs_return_invalid_status() -> None:
    # 1. Negative effort
    r1 = SolveRequest(
        start_datetime=BASE,
        tasks=[
            TaskInput(
                id="t1",
                title="Bad Effort",
                effort_hours=-2.0,
                deadline=BASE + timedelta(days=1),
            )
        ],
    )
    assert solve_workload(r1).status == SolverStatus.INVALID

    # 2. Deadline <= earliest_start
    r2 = SolveRequest(
        start_datetime=BASE,
        tasks=[
            TaskInput(
                id="t1",
                title="Inverted Window",
                effort_hours=2.0,
                earliest_start=BASE + timedelta(hours=6),
                deadline=BASE + timedelta(hours=4),
            )
        ],
    )
    assert solve_workload(r2).status == SolverStatus.INVALID

    # 3. Invalid sleep_hours_per_night
    r3 = SolveRequest(
        start_datetime=BASE,
        sleep_hours_per_night=25.0,
        tasks=[],
    )
    assert solve_workload(r3).status == SolverStatus.INVALID

    # 4. Mixed timezone naive/aware is normalized, not rejected:
    # aware deadline keeps its wall time in the naive scenario frame.
    r4 = SolveRequest(
        start_datetime=BASE,
        tasks=[
            TaskInput(
                id="t1",
                title="Mixed TZ",
                effort_hours=1.0,
                deadline=(BASE + timedelta(hours=4)).replace(tzinfo=timezone.utc),
            )
        ],
    )
    assert solve_workload(r4).status == SolverStatus.FEASIBLE


def test_greedy_edf_fails_where_cpsat_succeeds() -> None:
    # Open morning window: 08:00 - 12:30 (4.5h), then fixed block 12:30 - 15:00.
    # Greedy EDF processes t_early (deadline 12:30, earliest_start 10:00, 1.5h, non-splittable)
    # first and places it at 10:00-11:30, splitting 08:00-12:30 into 2.0h + 1.0h so
    # t_long (earliest_start 08:00, deadline 15:00, 2.5h, non-splittable) cannot fit.
    # CP-SAT places t_long at 08:00-10:30 and t_early at 10:30-12:00.
    req = SolveRequest(
        start_datetime=BASE,
        horizon_days=1,
        sleep_hours_per_night=8.0,
        max_focus_hours_per_day=8.0,
        fixed_blocks=[
            FixedBlockInput(
                id="afternoon_lab",
                title="Afternoon Lab",
                start=BASE + timedelta(hours=4, minutes=30),  # 12:30
                end=BASE + timedelta(hours=7),  # 15:00
                kind="lab",
            )
        ],
        tasks=[
            TaskInput(
                id="t_early",
                title="Short Quiz",
                effort_hours=1.5,
                earliest_start=BASE + timedelta(hours=2),  # 10:00
                deadline=BASE + timedelta(hours=4, minutes=30),  # 12:30
                splittable=False,
            ),
            TaskInput(
                id="t_long",
                title="Lab Build",
                effort_hours=2.5,
                earliest_start=BASE,  # 08:00
                deadline=BASE + timedelta(hours=7),  # 15:00
                splittable=False,
            ),
        ],
    )
    res = solve_workload(req)
    assert res.status == SolverStatus.FEASIBLE
    assert res.greedy_comparison is not None
    assert res.greedy_comparison.solver_succeeded is True
    assert res.greedy_comparison.greedy_succeeded is False
    assert "t_long" in res.greedy_comparison.greedy_missed_tasks


def test_split_and_scope_repairs_resolve_contiguity_conflict() -> None:
    # Open slots on Mon: 08:00-10:00 (2.0h) and 11:00-13:00 (2.0h) separated by fixed class 10:00-11:00.
    # Task requires 3.5h non-splittable before Mon 13:00 -> INFEASIBLE because no 3.5h contiguous block exists,
    # even though total open hours = 4.0h >= 3.5h.
    # Split repair (allowing 30-min blocks) fixes it immediately with lowest disruption cost!
    req = SolveRequest(
        start_datetime=BASE,
        horizon_days=1,
        sleep_hours_per_night=8.0,
        max_focus_hours_per_day=8.0,
        fixed_blocks=[
            FixedBlockInput(
                id="mid_cls",
                title="Midday Lecture",
                start=BASE + timedelta(hours=2),  # 10:00
                end=BASE + timedelta(hours=3),  # 11:00
                kind="class",
            )
        ],
        tasks=[
            TaskInput(
                id="t_contig",
                title="Long Problem Set",
                effort_hours=3.5,
                deadline=BASE + timedelta(hours=5),  # 13:00
                splittable=False,
            )
        ],
    )
    res = solve_workload(req)
    assert res.status == SolverStatus.INFEASIBLE
    assert res.certificate is not None
    assert set(res.certificate.minimal_conflict_tasks) == {"t_contig"}
    split_repairs = [
        r for r in res.repairs if r.kind == InterventionKind.SPLIT and r.fixes_infeasibility
    ]
    assert len(split_repairs) == 1
    assert split_repairs[0].rank == 1
    patched_split = SolveRequest.model_validate(split_repairs[0].patched_request)
    assert solve_workload(patched_split).status == SolverStatus.FEASIBLE

    # Scope -30% on a 6.0h task when only 4.5h is available also fixes infeasibility
    req_scope = SolveRequest(
        start_datetime=BASE,
        horizon_days=1,
        sleep_hours_per_night=8.0,
        max_focus_hours_per_day=4.5,
        tasks=[
            TaskInput(
                id="t_big",
                title="Dense Essay",
                effort_hours=6.0,
                deadline=BASE + timedelta(hours=12),  # 20:00
            )
        ],
    )
    res_scope = solve_workload(req_scope)
    assert res_scope.status == SolverStatus.INFEASIBLE
    scope_repairs = [
        r
        for r in res_scope.repairs
        if r.kind == InterventionKind.SCOPE_MINUS_30 and r.fixes_infeasibility
    ]
    assert len(scope_repairs) == 1
    patched_scope = SolveRequest.model_validate(scope_repairs[0].patched_request)
    assert solve_workload(patched_scope).status == SolverStatus.FEASIBLE

