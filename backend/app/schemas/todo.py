from datetime import datetime

from pydantic import ConfigDict

from app.schemas.base import ApiModel


class TodoCreate(ApiModel):
    text: str


class TodoUpdate(ApiModel):
    text: str | None = None
    done: bool | None = None


class TodoRead(ApiModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    assignment_id: int
    text: str
    done: bool
    created_at: datetime
