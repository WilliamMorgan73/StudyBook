from datetime import datetime

from pydantic import ConfigDict

from app.schemas.assignment import CoveredSubmodule
from app.schemas.base import ApiModel


class LectureBase(ApiModel):
    title: str
    scheduled_at: datetime
    duration_minutes: int | None = None
    location: str | None = None
    week_number: int | None = None


class LectureCreate(LectureBase):
    module_id: int
    submodule_ids: list[int] = []


class LectureUpdate(ApiModel):
    title: str | None = None
    scheduled_at: datetime | None = None
    duration_minutes: int | None = None
    location: str | None = None
    week_number: int | None = None
    submodule_ids: list[int] | None = None
    """The Submodules this lecture covered; the only field a feed lecture accepts."""


class LectureRead(LectureBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    module_id: int
    feed_id: int | None = None
    """Set when the lecture is synced from a calendar feed; such lectures are read-only apart from `submodules`."""
    submodules: list[CoveredSubmodule] = []


class LecturesSubmodulesUpdate(ApiModel):
    """Gives every listed lecture exactly these Submodules (feed lectures included)."""

    lecture_ids: list[int]
    submodule_ids: list[int]
