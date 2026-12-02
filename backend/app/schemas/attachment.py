from datetime import datetime

from pydantic import ConfigDict

from app.models.enums import AttachmentKind
from app.schemas.base import ApiModel


class AttachmentRead(ApiModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    submodule_id: int | None
    assignment_id: int | None
    kind: AttachmentKind
    filename: str
    file_path: str
    url: str
    uploaded_at: datetime
    size_bytes: int | None
    text_extractable: bool


class AttachmentExtractedText(ApiModel):
    attachment_id: int
    kind: AttachmentKind
    markdown: str
    near_empty: bool
