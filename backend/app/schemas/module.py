from datetime import datetime
from typing import Literal

from pydantic import ConfigDict, Field, field_validator

from app.schemas.assignment import AssignmentRead
from app.schemas.base import ApiModel
from app.schemas.dashboard_layout import MAX_WIDGETS, DashboardLayout
from app.schemas.flashcard import FlashcardRead
from app.schemas.lecture import LectureRead
from app.schemas.submodule import SubmoduleRead


class ModuleBanner(ApiModel):
    """The module page banner: which stats it shows, in order, and how it looks. Stat ids belong to
    the frontend and aren't validated beyond their shape."""

    stats: list[str] = Field(max_length=6)
    ring: bool = True
    tint: Literal["none", "soft", "strong"] = "soft"
    size: Literal["compact", "comfortable"] = "comfortable"

    @field_validator("stats")
    @classmethod
    def _stat_ids(cls, stats: list[str]) -> list[str]:
        if any(not 1 <= len(s) <= 32 for s in stats):
            raise ValueError("Stat ids must be 1-32 characters")
        return stats


class ModuleBase(ApiModel):
    name: str
    code: str | None = None
    color: str = "#6366f1"
    term: str | None = None
    credits: int | None = None


class ModuleCreate(ModuleBase):
    # Omit for the current year.
    year_id: int | None = None


class ModuleUpdate(ApiModel):
    name: str | None = None
    code: str | None = None
    color: str | None = None
    term: str | None = None
    credits: int | None = None
    # A list sets the module page's layout; null resets it to the default; omit to leave it unchanged.
    dashboard_layout: DashboardLayout | None = Field(default=None, max_length=MAX_WIDGETS)
    # A bool sets whether the module page's board scrolls; null resets it to the default; omit to leave it.
    dashboard_scroll: bool | None = None
    # Like dashboard_layout: a value sets it, null clears it, omit to leave it unchanged.
    notes: str | None = None
    banner: ModuleBanner | None = None
    # A time marks the module completed; null reopens it.
    completed_at: datetime | None = None
    # Moves the module to another year; null is ignored (every module has a year).
    year_id: int | None = None
    # Pauses or resumes its flashcards; null is ignored.
    flashcards_paused: bool | None = None


class ModuleRead(ModuleBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    completed_at: datetime | None = None
    year_id: int | None = None
    flashcards_paused: bool = False


class AssignmentProgress(ApiModel):
    graded: int
    in_progress: int
    not_started: int
    total: int


class CompletionProgress(ApiModel):
    """Weight-based (not count-based) progress, for the module progress ring."""

    completed_fraction: float
    achieved_fraction: float


class ModuleSummary(ModuleRead):
    """Module plus derived fields for the home/dashboard views."""

    current_grade: float | None = None
    next_lecture_at: str | None = None
    assignment_progress: AssignmentProgress
    completion_progress: CompletionProgress


class ModuleDetail(ModuleSummary):
    """Full module page payload: lectures, assignments, submodules, flashcards, related modules."""

    lectures: list[LectureRead] = []
    assignments: list[AssignmentRead] = []
    submodules: list[SubmoduleRead] = []
    flashcards: list[FlashcardRead] = []
    related_modules: list[ModuleRead] = []
    # Null: the frontend's default module layout.
    dashboard_layout: DashboardLayout | None = None
    # Null: follows the app settings' `default_module_scroll`.
    dashboard_scroll: bool | None = None
    notes: str | None = None
    # Null: the frontend's default banner.
    banner: ModuleBanner | None = None


class ModuleLecturesRefreshed(ApiModel):
    """`POST /modules/{id}/refresh-lectures`: lectures the module gained, the calendar series newly
    linked to it by course code, and the calendars (by name) that couldn't be fetched."""

    added: int
    linked: list[str]
    failed: list[str]
