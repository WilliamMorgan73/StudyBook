"""Assignment page layout (#63) and word limit (#176) on the assignment endpoints, against a throwaway
in-memory SQLite database (never the dev database)."""

from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # registers relationship string refs (the name `app` is rebound below)
from app.core.database import Base, create_sqlite_engine, get_db
from app.main import app
from app.models.assignment import Assignment
from app.models.module import Module

LAYOUT = [
    {"i": "notes", "type": "notes", "x": 0, "y": 0, "w": 6, "h": 14},
    {"i": "checklist", "type": "checklist", "x": 6, "y": 0, "w": 6, "h": 14},
]


@pytest.fixture
def db() -> Iterator[Session]:
    engine = create_sqlite_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


def add_assignment(db: Session, title: str) -> int:
    module = db.query(Module).first()
    if module is None:
        # created_at given explicitly, since the model's server_default "now()" is Postgres-only.
        module = Module(name="Algorithms", created_at=datetime(2026, 1, 1, tzinfo=UTC).replace(tzinfo=None))
        db.add(module)
        db.flush()
    assignment = Assignment(module_id=module.id, title=title, weight_percent=20)
    db.add(assignment)
    db.commit()
    return assignment.id


@pytest.fixture
def assignment_id(db: Session) -> int:
    return add_assignment(db, "Essay")


def test_layout_defaults_to_null(client: TestClient, assignment_id: int) -> None:
    body = client.get(f"/assignments/{assignment_id}").json()
    assert body["dashboard_layout"] is None
    assert body["dashboard_scroll"] is None


def test_layout_and_scroll_round_trip(client: TestClient, assignment_id: int) -> None:
    res = client.patch(f"/assignments/{assignment_id}", json={"dashboard_layout": LAYOUT, "dashboard_scroll": True})
    assert res.status_code == 200
    body = client.get(f"/assignments/{assignment_id}").json()
    assert body["dashboard_layout"] == LAYOUT
    assert body["dashboard_scroll"] is True


def test_layout_is_per_assignment(client: TestClient, db: Session, assignment_id: int) -> None:
    other = add_assignment(db, "Exam")
    client.patch(f"/assignments/{assignment_id}", json={"dashboard_layout": LAYOUT})
    assert client.get(f"/assignments/{other}").json()["dashboard_layout"] is None


def test_other_updates_leave_layout_alone(client: TestClient, assignment_id: int) -> None:
    client.patch(f"/assignments/{assignment_id}", json={"dashboard_layout": LAYOUT})
    client.patch(f"/assignments/{assignment_id}", json={"notes_markdown": "# Plan"})
    assert client.get(f"/assignments/{assignment_id}").json()["dashboard_layout"] == LAYOUT


def test_null_resets_layout(client: TestClient, assignment_id: int) -> None:
    client.patch(f"/assignments/{assignment_id}", json={"dashboard_layout": LAYOUT, "dashboard_scroll": True})
    client.patch(f"/assignments/{assignment_id}", json={"dashboard_layout": None, "dashboard_scroll": None})
    body = client.get(f"/assignments/{assignment_id}").json()
    assert body["dashboard_layout"] is None
    assert body["dashboard_scroll"] is None


def test_rejects_overflowing_item(client: TestClient, assignment_id: int) -> None:
    layout = [{"i": "notes", "x": 6, "y": 0, "w": 8, "h": 4}]
    assert client.patch(f"/assignments/{assignment_id}", json={"dashboard_layout": layout}).status_code == 422


def test_word_limit_sets_clears_and_rejects_non_positive(client: TestClient, assignment_id: int) -> None:
    assert client.get(f"/assignments/{assignment_id}").json()["word_limit"] is None
    assert client.patch(f"/assignments/{assignment_id}", json={"word_limit": 2500}).json()["word_limit"] == 2500
    client.patch(f"/assignments/{assignment_id}", json={"notes_markdown": "Draft"})
    assert client.get(f"/assignments/{assignment_id}").json()["word_limit"] == 2500
    assert client.patch(f"/assignments/{assignment_id}", json={"word_limit": 0}).status_code == 422
    assert client.patch(f"/assignments/{assignment_id}", json={"word_limit": None}).json()["word_limit"] is None
