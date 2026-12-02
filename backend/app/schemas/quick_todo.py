from datetime import datetime

from pydantic import ConfigDict

from app.schemas.base import ApiModel


class QuickTodoCreate(ApiModel):
    text: str
    # Null: a General to-do.
    module_id: int | None = None


class QuickTodoUpdate(ApiModel):
    text: str | None = None
    done: bool | None = None


class QuickTodoRead(ApiModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    text: str
    done: bool
    module_id: int | None
    created_at: datetime
