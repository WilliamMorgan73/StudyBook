"""Years (#101) against a throwaway in-memory SQLite database (never the dev database): CRUD and order, the
100% weighting cap, the delete rules, the current year, and new modules landing in it."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # registers every table (the name `app` is rebound below)
from app.core.database import Base, create_sqlite_engine, get_db
from app.main import app


@pytest.fixture
def db() -> Iterator[Session]:
    engine = create_sqlite_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False)()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def add_year(client: TestClient, name: str, **fields) -> dict:
    response = client.post("/years", json={"name": name, **fields})
    assert response.status_code == 201, response.text
    return response.json()


def test_a_new_install_starts_with_year_1_as_current(client):
    settings = client.get("/settings").json()
    years = client.get("/years").json()

    assert [(y["id"], y["name"], y["weighting"], y["credit_cap"]) for y in years] == [(1, "Year 1", None, None)]
    assert settings["current_year_id"] == 1
    assert "max_credits" not in settings


def test_years_are_added_at_the_end_and_reordered(client):
    client.get("/settings")
    two = add_year(client, "Year 2", weighting=33, credit_cap=120)
    three = add_year(client, "Year 3")
    assert (two["position"], three["position"]) == (1, 2)

    response = client.put("/years/order", json={"ids": [three["id"], 1, two["id"]]})

    assert response.status_code == 200
    assert [y["name"] for y in response.json()] == ["Year 3", "Year 1", "Year 2"]
    assert [y["name"] for y in client.get("/years").json()] == ["Year 3", "Year 1", "Year 2"]


@pytest.mark.parametrize("ids", [[1], [1, 2, 2], [1, 2, 99]])
def test_an_order_must_list_every_year_once(client, ids):
    client.get("/settings")
    add_year(client, "Year 2")
    assert client.put("/years/order", json={"ids": ids}).status_code == 422


def test_patch_renames_and_clears(client):
    client.get("/settings")
    year = add_year(client, "Yr 2", weighting=40, credit_cap=120)

    response = client.patch(f"/years/{year['id']}", json={"name": "Year 2", "credit_cap": None})

    assert response.status_code == 200
    assert (response.json()["name"], response.json()["weighting"], response.json()["credit_cap"]) == (
        "Year 2",
        40,
        None,
    )


def test_weightings_cannot_total_over_100(client):
    client.get("/settings")
    client.patch("/years/1", json={"weighting": 33})
    year = add_year(client, "Year 2", weighting=67)

    assert client.post("/years", json={"name": "Year 3", "weighting": 1}).status_code == 400
    over = client.patch(f"/years/{year['id']}", json={"weighting": 68})
    assert over.status_code == 400
    assert "101%" in over.json()["detail"]
    # Its own old value doesn't count against it, and an unweighted year is always fine.
    assert client.patch(f"/years/{year['id']}", json={"weighting": 60}).status_code == 200
    assert client.post("/years", json={"name": "Year 3"}).status_code == 201


def test_new_modules_go_in_the_current_year_and_can_move(client):
    client.get("/settings")
    two = add_year(client, "Year 2")
    assert client.post("/modules", json={"name": "Algebra"}).json()["year_id"] == 1

    client.patch("/settings", json={"current_year_id": two["id"]})
    module = client.post("/modules", json={"name": "Topology"}).json()
    assert module["year_id"] == two["id"]

    assert client.patch(f"/modules/{module['id']}", json={"year_id": 1}).json()["year_id"] == 1
    assert client.patch(f"/modules/{module['id']}", json={"year_id": 99}).status_code == 422
    assert client.post("/modules", json={"name": "X", "year_id": 99}).status_code == 422
    # Null leaves it where it is: every module has a year.
    assert client.patch(f"/modules/{module['id']}", json={"year_id": None}).json()["year_id"] == 1


def test_year_list_counts_modules_and_credits(client):
    client.get("/settings")
    client.post("/modules", json={"name": "A", "credits": 20})
    client.post("/modules", json={"name": "B", "credits": 40})
    client.post("/modules", json={"name": "C"})

    year = client.get("/years").json()[0]

    assert (year["module_count"], year["credits_used"]) == (3, 60)


def test_current_year_must_exist(client):
    client.get("/settings")
    assert client.patch("/settings", json={"current_year_id": 99}).status_code == 422
    # Null is ignored, like the other settings that can't be cleared.
    assert client.patch("/settings", json={"current_year_id": None}).json()["current_year_id"] == 1


def test_a_year_with_modules_cannot_be_deleted(client):
    client.get("/settings")
    two = add_year(client, "Year 2")
    client.post("/modules", json={"name": "A", "year_id": two["id"]})
    client.post("/modules", json={"name": "B", "year_id": two["id"]})

    response = client.delete(f"/years/{two['id']}")

    assert response.status_code == 409
    assert response.json()["detail"] == "Move or delete its 2 modules first"


def test_the_last_year_cannot_be_deleted(client):
    client.get("/settings")
    response = client.delete("/years/1")
    assert response.status_code == 409
    assert response.json()["detail"] == "You need at least one year"


def test_deleting_the_current_year_falls_back_to_the_first_and_undo_restores_it(client):
    client.get("/settings")
    two = add_year(client, "Year 2", weighting=50)
    client.patch("/settings", json={"current_year_id": two["id"]})

    token = client.delete(f"/years/{two['id']}").json()["undo_token"]

    assert [y["id"] for y in client.get("/years").json()] == [1]
    assert client.get("/settings").json()["current_year_id"] is None
    assert client.post("/modules", json={"name": "A"}).json()["year_id"] == 1  # the first year is current

    assert client.post(f"/undo/{token}").status_code == 204
    assert [(y["name"], y["weighting"]) for y in client.get("/years").json()] == [("Year 1", None), ("Year 2", 50)]
    assert client.get("/settings").json()["current_year_id"] == two["id"]


def test_upcoming_assignments_can_be_kept_to_one_year(client):
    client.get("/settings")
    two = add_year(client, "Year 2")
    old = client.post("/modules", json={"name": "Old", "year_id": 1}).json()
    new = client.post("/modules", json={"name": "New", "year_id": two["id"]}).json()
    for module in (old, new):
        client.post("/assignments", json={"module_id": module["id"], "title": module["name"], "weight_percent": 50})

    titles = [a["title"] for a in client.get(f"/assignments?upcoming=true&year_id={two['id']}").json()]

    assert titles == ["New"]
    assert len(client.get("/assignments?upcoming=true").json()) == 2
