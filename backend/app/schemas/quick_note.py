from pydantic import ConfigDict

from app.schemas.base import ApiModel


class QuickNoteRead(ApiModel):
    model_config = ConfigDict(from_attributes=True)

    content: str | None = None


class QuickNoteUpdate(ApiModel):
    content: str | None = None
