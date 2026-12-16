"""Pydantic v2 data models for FeasibleWeek solver, API, and citation-verified notice parser."""

from __future__ import annotations

from datetime import date, datetime
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


# Single source of truth for numeric bounds. Solver validation, the SPA
# (BOUNDS in app.js), and the HTML input min/max attributes mirror these
# exact values; tests/test_round9.py asserts they cannot drift apart.
BOUNDS = {
    "sleep_hours_per_night": (6.0, 12.0),
    "sleep_start_hour": (0, 23),
    "max_focus_hours_per_day": (0.5, 16.0),
    "max_contiguous_focus_hours": (0.5, 8.0),
    "horizon_days": (1, 14),
    "solver_time_limit_s": (0.0, 5.0),  # exclusive lower bound
    "effort_hours": (0.0, 168.0),  # exclusive lower bound; modeled in 0.5h slots
    "title_max_chars": 160,
    "max_tasks": 50,
    "max_fixed_blocks": 100,
    "min_block_slots": (1, 48),
}


class SolverStatus(str, Enum):
    """Honest solver states. Timeout is always UNKNOWN, never INFEASIBLE."""

    FEASIBLE = "FEASIBLE"
    INFEASIBLE = "INFEASIBLE"
    UNKNOWN = "UNKNOWN"
    INVALID = "INVALID"


class UncertaintyLabel(str, Enum):
    """Workload stability across low / expected / high effort estimates."""

    ROBUSTLY_FEASIBLE = "robustly_feasible"
    FRAGILE = "fragile"
    INFEASIBLE = "infeasible"
    UNKNOWN = "unknown"
    INVALID = "invalid"


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class TaskInput(StrictModel):
    """A single academic or project workload task."""

    id: str = Field(..., min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=160)
    effort_hours: float
    low_effort_hours: float | None = None
    high_effort_hours: float | None = None
    earliest_start: datetime | None = None
    deadline: datetime
    optional: bool = False
    splittable: bool = True
    min_block_slots: int = Field(default=1, ge=1, le=48)


class FixedBlockInput(StrictModel):
    """An immovable calendar commitment (lecture, lab, job shift, etc.)."""

    id: str = Field(..., min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=160)
    start: datetime
    end: datetime
    kind: Literal["class", "lab", "work", "personal", "other"] = "other"


class SolveRequest(StrictModel):
    """Input payload for deterministic workload feasibility solving."""

    tasks: list[TaskInput] = Field(default_factory=list, max_length=50)
    fixed_blocks: list[FixedBlockInput] = Field(default_factory=list, max_length=100)
    sleep_hours_per_night: float = 8.0  # >=6 enforced as INVALID in solver
    sleep_start_hour: int = Field(default=23, ge=0, le=23)
    max_focus_hours_per_day: float = Field(default=8.0, ge=0.5, le=16.0)
    # Break rule: no focus run longer than this without a >=30-min break
    # (sleep/fixed/free slot). Non-splittable tasks are exempt as single
    # commitments (e.g. a lab), but still count toward runs around them.
    max_contiguous_focus_hours: float = Field(default=3.0, ge=0.5, le=8.0)
    start_datetime: datetime
    horizon_days: int = Field(default=7, ge=1, le=14)
    solver_time_limit_s: float = Field(default=2.0, gt=0, le=5.0)
    include_greedy_comparison: bool = True
    include_repairs: bool = True
    include_uncertainty: bool = True


class ScheduledSlot(BaseModel):
    """A single 30-minute slot in the week grid."""

    slot_index: int
    start: datetime
    end: datetime
    kind: Literal["sleep", "fixed", "task", "free"]
    ref_id: str | None = None
    label: str


class ScheduledBlock(BaseModel):
    """Contiguous scheduled block for display in the week grid."""

    kind: Literal["sleep", "fixed", "task"]
    ref_id: str | None = None
    label: str
    start: datetime
    end: datetime
    slot_start: int
    slot_end: int
    hours: float


class Certificate(BaseModel):
    """Mathematical proof certificate explaining infeasibility."""

    window_start: datetime
    window_end: datetime
    required_hours: float
    available_hours: float
    shortfall_hours: float
    shortfall_definition: str
    tasks: list[str]
    minimal_conflict_tasks: list[str]
    minimal_conflict_titles: list[str]
    conflict_label: Literal[
        "minimal_conflict_set", "conflict_set_unverified_minimality"
    ]
    minimality_proven: bool
    reason: str
    # Plain-language disclosure of exactly what the numbers mean, so a
    # judge/student never has to guess the model behind the certificate.
    capacity_basis: str = ""
    model_assumptions: list[str] = Field(default_factory=list)


class InterventionKind(str, Enum):
    """Supported repair interventions. Sleep reduction is strictly excluded."""

    EXTENSION_24H = "extension_24h"
    DROP_OPTIONAL = "drop_optional"
    SCOPE_MINUS_30 = "scope_minus_30"
    SPLIT = "split"


class RepairIntervention(BaseModel):
    """A candidate repair evaluated by re-running CP-SAT."""

    rank: int
    kind: InterventionKind
    target_task_id: str
    target_task_title: str
    description: str
    cost_disclosure: str
    cost_score: float
    resulting_status: SolverStatus
    solver_proof_note: Literal[
        "proven_optimal",
        "best_found_feasible",
        "proven_infeasible",
        "unknown_timeout",
        "invalid",
    ]
    fixes_infeasibility: bool
    remaining_shortfall_hours: float | None
    remaining_shortfall_is_estimate: bool = False
    remaining_shortfall_label: str = "exact"
    before_summary: str
    after_summary: str
    original_preserved: bool = True
    patched_request: dict[str, Any]


class UncertaintyBand(BaseModel):
    """Feasibility across low / expected / high effort estimates."""

    low_status: SolverStatus
    expected_status: SolverStatus
    high_status: SolverStatus
    label: UncertaintyLabel
    low_total_hours: float
    expected_total_hours: float
    high_total_hours: float
    explanation: str


class GreedyComparison(BaseModel):
    """Deterministic Earliest-Deadline-First greedy baseline vs CP-SAT."""

    greedy_succeeded: bool
    greedy_scheduled_hours: float
    greedy_missed_tasks: list[str]
    greedy_blocks: list[ScheduledBlock] = Field(default_factory=list)
    solver_succeeded: bool
    explanation: str


class SolverStats(BaseModel):
    """Transparent CP-SAT execution telemetry."""

    status_name: str
    wall_time_s: float
    horizon_days: int
    total_slots: int
    sleep_slots_protected: int
    fixed_slots: int
    task_slots_required: int
    requested_time_limit_s: float = 0.0
    effective_time_limit_s: float = 0.0
    global_budget_s: float = 0.0
    budget_used_s: float = 0.0
    budget_remaining_s: float = 0.0
    subsolve_count: int = 0
    budget_exhausted: bool = False
    # Schedule-quality telemetry for the returned assignment (0 when no
    # feasible assignment is returned). A context switch is two adjacent
    # focus slots belonging to different tasks; focus_blocks counts runs.
    context_switches: int = 0
    focus_blocks: int = 0
    context_switch_penalty: int = 0


class UnplacedWork(BaseModel):
    """Work that has no slot in the best-effort partial plan."""

    task_id: str
    title: str
    hours: float
    optional: bool = False


class PartialPlan(BaseModel):
    """Best-effort placement for an INFEASIBLE week. Not a proof: required
    work is placed before optional work, then earliest deadline first."""

    placed_hours: float
    unplaced_hours: float
    unplaced: list[UnplacedWork] = Field(default_factory=list)
    blocks: list[ScheduledBlock] = Field(default_factory=list)
    basis: str = ""


class DaySlack(BaseModel):
    """Free focus capacity left on one day after the schedule."""

    date: date
    slack_hours: float
    capacity_hours: float


class SolveResponse(BaseModel):
    """Complete deterministic output returned by FeasibleWeek."""

    status: SolverStatus
    verdict_headline: str
    verdict_detail: str
    validation_errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    scheduled_blocks: list[ScheduledBlock] = Field(default_factory=list)
    sleep_windows: list[ScheduledBlock] = Field(default_factory=list)
    certificate: Certificate | None = None
    repairs: list[RepairIntervention] = Field(default_factory=list)
    cost_function_disclosure: str | None = None
    original_summary: str | None = None
    uncertainty: UncertaintyBand | None = None
    greedy_comparison: GreedyComparison | None = None
    renegotiation_draft: str | None = None
    stats: SolverStats | None = None
    partial_plan: PartialPlan | None = None
    slack_per_day: list[DaySlack] = Field(default_factory=list)
    slack_basis: str = ""


# --- Notice Parser Models (used in Slice 2, defined cleanly here) ---

class CitedField(StrictModel):
    """A single extracted field paired with its exact source line citation."""

    value: Any = None
    source_line_index: int | None = None
    source_line_text: str | None = None


class ParsedNoticeTask(StrictModel):
    """Task extracted from an assignment notice requiring user confirmation."""

    title: CitedField
    deadline: CitedField
    effort_hours: CitedField
    earliest_start: CitedField
    optional: CitedField
    missing_fields: list[str] = Field(default_factory=list)
    requires_user_confirmation: bool = True


class ParseNoticeRequest(StrictModel):
    """Request to parse a pasted Bangla/Banglish/English assignment notice."""

    notice_text: str = Field(..., min_length=1, max_length=8000)
    use_ai: bool = False
    reference_datetime: datetime | None = None
    horizon_start_datetime: datetime | None = None
    horizon_days: int = Field(default=7, ge=1, le=14)


class ParseNoticeResponse(BaseModel):
    """Citation-validated notice parse output."""

    mode: Literal["ai_gemini", "deterministic_offline"]
    valid: bool
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    source_lines: list[str] = Field(default_factory=list)
    tasks: list[ParsedNoticeTask] = Field(default_factory=list)
    requires_user_confirmation: bool = True
