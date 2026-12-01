"""GET /search, against a throwaway in-memory SQLite database (never the dev database)."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # registers relationship string refs (the name `app` is rebound below)
from app.api.routes.search import plain, query_words, snippet
from app.core.database import Base, create_sqlite_engine, get_db
from app.main import app
from app.models import Assignment, Flashcard, Module, Submodule
from app.models.year import Year


@pytest.fixture
def db() -> Iterator[Session]:
    engine = create_sqlite_engine("sqlite://", poolclass=StaticPool)
    tables = [Year.__table__, Module.__table__, Submodule.__table__, Assignment.__table__, Flashcard.__table__]
    Base.metadata.create_all(engine, tables=tables)
    session = sessionmaker(bind=engine)()
    alg = Module(name="Algorithms", code="COMP2001", color="#8b5cf6")
    net = Module(name="Computer Networks", code="COMP2021", color="#0ea5e9")
    session.add_all([alg, net])
    session.flush()
    session.add_all(
        [
            Submodule(module_id=alg.id, title="Graph algorithms", content_markdown="Dijkstra finds shortest paths."),
            Submodule(
                module_id=alg.id,
                title="Sorting",
                content_markdown="Quicksort picks a pivot.\n\nIts **worst case** is O(n^2) when the pivot is bad.",
            ),
            Submodule(module_id=net.id, title="Routing", content_markdown="Routers use shortest path (OSPF)."),
            Assignment(module_id=alg.id, title="Coursework 1: Sorting", weight_percent=20, notes_markdown=""),
            Assignment(
                module_id=net.id, title="Lab 3", weight_percent=10, notes_markdown="Remember the 100% discount_code"
            ),
            Flashcard(module_id=alg.id, front="What is a pivot?", back="The element quicksort partitions around."),
        ]
    )
    session.commit()
    yield session
    session.close()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_finds_every_kind_and_puts_title_matches_first(client: TestClient) -> None:
    body = client.get("/search", params={"q": "sorting"}).json()
    assert [t["title"] for t in body["topics"]] == ["Sorting"]
    assert body["topics"][0]["snippet"] is None  # matched on the title
    assert [a["title"] for a in body["assignments"]] == ["Coursework 1: Sorting"]
    assert body["assignments"][0]["module_name"] == "Algorithms"


def test_note_text_matches_come_with_a_highlighted_snippet(client: TestClient) -> None:
    topics = client.get("/search", params={"q": "worst CASE"}).json()["topics"]
    assert [t["title"] for t in topics] == ["Sorting"]
    snip = topics[0]["snippet"]
    marked = [snip["text"][a:b].lower() for a, b in snip["highlights"]]
    assert marked == ["worst", "case"]


def test_every_word_must_appear_somewhere(client: TestClient) -> None:
    # "shortest" is in two topics, "dijkstra" only in one.
    topics = client.get("/search", params={"q": "shortest dijkstra"}).json()["topics"]
    assert [t["title"] for t in topics] == ["Graph algorithms"]


def test_modules_match_on_name_or_code(client: TestClient) -> None:
    assert [m["name"] for m in client.get("/search", params={"q": "comp2021"}).json()["modules"]] == [
        "Computer Networks"
    ]


def test_cards_match_front_or_back(client: TestClient) -> None:
    cards = client.get("/search", params={"q": "partitions"}).json()["flashcards"]
    assert [c["front"] for c in cards] == ["What is a pivot?"]
    assert cards[0]["snippet"]["text"].startswith("The element")


def test_like_wildcards_are_literal(client: TestClient) -> None:
    assert client.get("/search", params={"q": "%"}).json()["assignments"][0]["title"] == "Lab 3"
    # Unescaped, "_" would match the space in "Lab 3".
    assert client.get("/search", params={"q": "b_3"}).json()["assignments"] == []


def test_blank_query_finds_nothing(client: TestClient) -> None:
    body = client.get("/search", params={"q": "   "}).json()
    assert body == {"modules": [], "topics": [], "assignments": [], "flashcards": []}


def test_snippet_trims_to_whole_words_around_the_match() -> None:
    text = "word " * 30 + "needle " + "after " * 40
    snip = snippet(text, query_words("needle"))
    assert snip is not None
    assert snip.text.startswith("…word")
    assert snip.text.endswith("…")
    (a, b), = snip.highlights
    assert snip.text[a:b] == "needle"


def test_snippets_drop_markdown_syntax() -> None:
    assert plain("# Heading\n- a **bold** [link](http://x) and [[Topic|alias]] `code`") == "Heading\na bold link and alias code"
