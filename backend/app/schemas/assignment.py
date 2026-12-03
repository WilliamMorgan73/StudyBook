from datetime import datetime

from pydantic import ConfigDict, Field

from app.models.enums import AssignmentKind, AssignmentStatus
from app.schemas.attachment import AttachmentRead
from app.schemas.base import ApiModel
from app.schemas.dashboard_layout import MAX_WIDGETS, DashboardLayout
from app.schemas.todo import TodoRead


class AssignmentBase(ApiModel):
    title: str
    description: str | None = None
    due_at: datetime | None = None
    status: AssignmentStatus = AssignmentStatus.not_started
    weight_percent: float = Field(gt=0, le=100)
    grade_earned: float | None = None
    grade_max: float | None = None
    notes_markdown: str = ""
    kind: AssignmentKind = AssignmentKind.coursework
    duration_minutes: int | None = Field(default=None, gt=0)
    location: str | None = None
    # Null: no limit.
    word_limit: int | None = Field(default=None, gt=0)


class CoveredSubmodule(ApiModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str


class AssignmentCreate(AssignmentBase):
    module_id: int
    # None means "use the default": all of the Module's Submodules for an exam, none for coursework.
    covered_submodule_ids: list[int] | None = None


class AssignmentUpdate(ApiModel):
    title: str | None = None
    description: str | None = None
    due_at: datetime | None = None
    status: AssignmentStatus | None = None
    weight_percent: float | None = Field(default=None, gt=0, le=100)
    grade_earned: float | None = None
    grade_max: float | None = None
    notes_markdown: str | None = None
    kind: AssignmentKind | None = None
    duration_minutes: int | None = Field(default=None, gt=0)
    location: str | None = None
    # A number sets the word limit; null removes it; omit to leave it unchanged.
    word_limit: int | None = Field(default=None, gt=0)
    covered_submodule_ids: list[int] | None = None
    # A list sets the assignment page's layout; null resets it to the default; omit to leave it unchanged.
    dashboard_layout: DashboardLayout | None = Field(default=None, max_length=MAX_WIDGETS)
    # A bool sets whether that board scrolls; null resets it to the default; omit to leave it.
    dashboard_scroll: bool | None = None


class AssignmentRead(AssignmentBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    module_id: int
    attachments: list[AttachmentRead] = []
    todos: list[TodoRead] = []
    covered_submodules: list[CoveredSubmodule] = []
    # Null: the frontend's default layout for the assignment's kind.
    dashboard_layout: DashboardLayout | None = None
    # Null: the default (a board that fits the screen).
    dashboard_scroll: bool | None = None
