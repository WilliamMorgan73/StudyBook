
from app.models.enums import AssignmentKind
from app.schemas.base import ApiModel


class Snippet(ApiModel):
    """A stretch of text around a match, with the matched words' [start, end) offsets in it."""

    text: str
    highlights: list[tuple[int, int]]


class SearchModule(ApiModel):
    id: int
    name: str
    code: str | None
    color: str


class _InModule(ApiModel):
    id: int
    module_id: int
    module_name: str
    module_color: str
    #: Set when the match is in the body (note text, card back), not the title.
    snippet: Snippet | None = None


class SearchTopic(_InModule):
    title: str


class SearchAssignment(_InModule):
    title: str
    kind: AssignmentKind


class SearchFlashcard(_InModule):
    submodule_id: int | None
    front: str


class SearchResults(ApiModel):
    modules: list[SearchModule]
    topics: list[SearchTopic]
    assignments: list[SearchAssignment]
    flashcards: list[SearchFlashcard]
