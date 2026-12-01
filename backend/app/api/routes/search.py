"""GET /search: the command palette's (#119) search over modules, topics, assignments and flashcards.

Every word of the query must appear, each in the title or the body (note text, an assignment's notes
and description, a card's back), case-insensitively. Title matches rank first. A plain LIKE scan is
fast enough for one student's notes (a few MB at most), and unlike FTS5 needs no index kept in sync.
"""

import re

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models import Assignment, Flashcard, Module, Submodule
from app.schemas.search import (
    SearchAssignment,
    SearchFlashcard,
    SearchModule,
    SearchResults,
    SearchTopic,
    Snippet,
)

router = APIRouter(prefix="/search", tags=["search"])

#: Characters of context before and after the first match in a snippet.
BEFORE, AFTER = 40, 100
MAX_WORDS = 8
#: Rows fetched per kind before title matches are sorted first and the list cut to `limit`.
FETCH = 50


def query_words(q: str) -> list[str]:
    """The distinct lowercased words of `q`, longest first (so highlights prefer the longer word)."""
    words = list(dict.fromkeys(w.lower() for w in q.split()))[:MAX_WORDS]
    return sorted(words, key=len, reverse=True)


def _like(word: str) -> str:
    escaped = word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _matches(words: list[str], *columns):
    """Every word appears in at least one of `columns`."""
    return and_(*(or_(*(col.ilike(_like(w), escape="\\") for col in columns)) for w in words))


def _has_all(text: str | None, words: list[str]) -> bool:
    lowered = (text or "").lower()
    return all(w in lowered for w in words)


_MARKUP = [
    (re.compile(r"!?\[([^\]]*)\]\([^)]*\)"), r"\1"),  # [text](url) and images → text
    (re.compile(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]"), r"\1"),  # [[target|alias]] → alias, [[target]] → target
    (re.compile(r"^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+", re.MULTILINE), ""),  # headings, quotes, list markers
    (re.compile(r"\*\*|__|~~|`|\$\$"), ""),  # emphasis, code and math fences
]


def plain(markdown: str) -> str:
    """Markdown with its commonest syntax taken out, for reading in a one-line snippet."""
    for pattern, replacement in _MARKUP:
        markdown = pattern.sub(replacement, markdown)
    return markdown


def snippet(body: str | None, words: list[str]) -> Snippet | None:
    """The text around the first match of any word in `body` (whitespace collapsed), with every
    word's occurrences in that stretch marked. None when no word is in `body`."""
    text = " ".join(plain(body or "").split())
    lowered = text.lower()
    hits = [i for i in (lowered.find(w) for w in words) if i >= 0]
    if not hits:
        return None
    first = min(hits)
    start, end = max(0, first - BEFORE), min(len(text), first + AFTER)
    # Don't cut a word in half at either end.
    if start > 0:
        space = text.find(" ", start)
        start = space + 1 if 0 <= space < first else start
    if end < len(text):
        space = text.rfind(" ", first, end)
        end = space if space > first else end
    piece = text[start:end]
    prefix = "…" if start > 0 else ""
    suffix = "…" if end < len(text) else ""
    lowered_piece = piece.lower()
    taken: list[tuple[int, int]] = []
    for w in words:
        at = lowered_piece.find(w)
        while at >= 0:
            span = (at + len(prefix), at + len(prefix) + len(w))
            if not any(a < span[1] and span[0] < b for a, b in taken):
                taken.append(span)
            at = lowered_piece.find(w, at + len(w))
    return Snippet(text=prefix + piece + suffix, highlights=sorted(taken))


def _title_first[T](rows: list[T], title_of, limit: int) -> list[T]:
    """Rows whose title has every word first, shorter titles before longer; stable otherwise."""
    return sorted(rows, key=lambda row: (not row[1], len(title_of(row[0]))))[:limit]


@router.get("", response_model=SearchResults)
def search(
    q: str = Query(..., max_length=200),
    limit: int = Query(8, ge=1, le=50),
    db: Session = Depends(get_db),
) -> SearchResults:
    words = query_words(q)
    if not words:
        return SearchResults(modules=[], topics=[], assignments=[], flashcards=[])

    modules = db.scalars(
        select(Module).where(_matches(words, Module.name, Module.code)).order_by(Module.name).limit(limit)
    ).all()

    def in_module(module: Module) -> dict:
        return {"module_id": module.id, "module_name": module.name, "module_color": module.color}

    topic_rows = db.execute(
        select(Submodule, Module)
        .join(Module, Submodule.module_id == Module.id)
        .where(_matches(words, Submodule.title, Submodule.content_markdown))
        .order_by(Submodule.updated_at.desc())
        .limit(FETCH)
    ).all()
    topics = _title_first(
        [((s, m), _has_all(s.title, words)) for s, m in topic_rows], lambda sm: sm[0].title, limit
    )

    assignment_rows = db.execute(
        select(Assignment, Module)
        .join(Module, Assignment.module_id == Module.id)
        .where(_matches(words, Assignment.title, Assignment.notes_markdown, Assignment.description))
        .order_by(Assignment.id.desc())
        .limit(FETCH)
    ).all()
    assignments = _title_first(
        [((a, m), _has_all(a.title, words)) for a, m in assignment_rows], lambda am: am[0].title, limit
    )

    card_rows = db.execute(
        select(Flashcard, Module)
        .join(Module, Flashcard.module_id == Module.id)
        .where(_matches(words, Flashcard.front, Flashcard.back))
        .order_by(Flashcard.id.desc())
        .limit(FETCH)
    ).all()
    cards = _title_first([((c, m), _has_all(c.front, words)) for c, m in card_rows], lambda cm: cm[0].front, limit)

    return SearchResults(
        modules=[SearchModule(id=m.id, name=m.name, code=m.code, color=m.color) for m in modules],
        topics=[
            SearchTopic(
                id=s.id,
                title=s.title,
                snippet=None if in_title else snippet(s.content_markdown, words),
                **in_module(m),
            )
            for (s, m), in_title in topics
        ],
        assignments=[
            SearchAssignment(
                id=a.id,
                title=a.title,
                kind=a.kind,
                snippet=None if in_title else snippet(f"{a.description or ''}\n{a.notes_markdown}", words),
                **in_module(m),
            )
            for (a, m), in_title in assignments
        ],
        flashcards=[
            SearchFlashcard(
                id=c.id,
                front=c.front,
                submodule_id=c.submodule_id,
                snippet=None if in_title else snippet(c.back, words),
                **in_module(m),
            )
            for (c, m), in_title in cards
        ],
    )
