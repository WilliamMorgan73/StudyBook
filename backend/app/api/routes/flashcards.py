from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.crud.spaced_repetition import preview_intervals, review_card
from app.models.flashcard import Flashcard, FlashcardReview
from app.models.module import Module
from app.models.submodule import Submodule
from app.schemas.flashcard import (
    FlashcardCreate,
    FlashcardDue,
    FlashcardRead,
    FlashcardReviewCreate,
    FlashcardReviewRead,
    FlashcardUpdate,
)
from app.schemas.undo import DeleteResult
from app.services.undo import delete_with_undo

router = APIRouter(prefix="/flashcards", tags=["flashcards"])


@router.get("", response_model=list[FlashcardRead])
def list_flashcards(
    module_id: int | None = None, submodule_id: int | None = None, db: Session = Depends(get_db)
) -> list[Flashcard]:
    stmt = select(Flashcard)
    if module_id is not None:
        stmt = stmt.where(Flashcard.module_id == module_id)
    if submodule_id is not None:
        stmt = stmt.where(Flashcard.submodule_id == submodule_id)
    return list(db.scalars(stmt).all())


@router.get("/due", response_model=list[FlashcardDue])
def list_due(
    module_id: int | None = None,
    submodule_id: int | None = None,
    submodule_ids: list[int] | None = Query(default=None),
    no_submodule: bool = False,
    db: Session = Depends(get_db),
) -> list[FlashcardDue]:
    """Due cards, optionally within a Module, one Submodule, any of several (`submodule_ids`, repeated: an
    assignment's covered topics), or (`no_submodule`) those on no topic.

    Without a Module or Submodule (the Overview's lists), paused Modules' cards are left out (#146); asking for
    a Module or Submodules still returns their cards, which is how a paused Module is studied anyway.
    """
    stmt = select(Flashcard).where(Flashcard.due_at <= datetime.now(UTC).replace(tzinfo=None))
    if module_id is None and submodule_id is None and submodule_ids is None:
        stmt = stmt.join(Module, Flashcard.module_id == Module.id).where(Module.flashcards_paused.is_(False))
    if module_id is not None:
        stmt = stmt.where(Flashcard.module_id == module_id)
    if submodule_id is not None:
        stmt = stmt.where(Flashcard.submodule_id == submodule_id)
    if submodule_ids is not None:
        stmt = stmt.where(Flashcard.submodule_id.in_(submodule_ids))
    if no_submodule:
        stmt = stmt.where(Flashcard.submodule_id.is_(None))
    cards = db.scalars(stmt.order_by(Flashcard.due_at, Flashcard.id)).all()
    return [
        FlashcardDue(**FlashcardRead.model_validate(card).model_dump(), next_intervals=preview_intervals(card))
        for card in cards
    ]


# Enough for the browser's ratings strip; the revision planner reads the same window.
REVIEW_HISTORY_LIMIT = 20


@router.get("/{flashcard_id}/reviews", response_model=list[FlashcardReviewRead])
def list_reviews(flashcard_id: int, db: Session = Depends(get_db)) -> list[FlashcardReview]:
    """The card's latest reviews, newest first."""
    if db.get(Flashcard, flashcard_id) is None:
        raise HTTPException(404, "Flashcard not found")
    stmt = (
        select(FlashcardReview)
        .where(FlashcardReview.flashcard_id == flashcard_id)
        .order_by(FlashcardReview.reviewed_at.desc(), FlashcardReview.id.desc())
        .limit(REVIEW_HISTORY_LIMIT)
    )
    return list(db.scalars(stmt).all())


@router.post("", response_model=FlashcardRead, status_code=201)
def create_flashcard(payload: FlashcardCreate, db: Session = Depends(get_db)) -> Flashcard:
    card = Flashcard(**payload.model_dump())
    db.add(card)
    db.commit()
    db.refresh(card)
    return card


@router.patch("/{flashcard_id}", response_model=FlashcardRead)
def update_flashcard(flashcard_id: int, payload: FlashcardUpdate, db: Session = Depends(get_db)) -> Flashcard:
    card = db.get(Flashcard, flashcard_id)
    if card is None:
        raise HTTPException(404, "Flashcard not found")
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("front", "") is None or changes.get("back", "") is None:
        raise HTTPException(422, "A card needs both a front and a back")
    submodule_id = changes.get("submodule_id")
    if submodule_id is not None:
        submodule = db.get(Submodule, submodule_id)
        if submodule is None or submodule.module_id != card.module_id:
            raise HTTPException(400, "Submodule must belong to the card's module")
    for field, value in changes.items():
        setattr(card, field, value)
    db.commit()
    db.refresh(card)
    return card


@router.post("/{flashcard_id}/review", response_model=FlashcardRead)
def review_flashcard(flashcard_id: int, payload: FlashcardReviewCreate, db: Session = Depends(get_db)) -> Flashcard:
    card = db.get(Flashcard, flashcard_id)
    if card is None:
        raise HTTPException(404, "Flashcard not found")
    db.add(review_card(card, payload.quality))
    db.commit()
    db.refresh(card)
    return card


@router.delete("/{flashcard_id}", response_model=DeleteResult)
def delete_flashcard(flashcard_id: int, db: Session = Depends(get_db)) -> DeleteResult:
    card = db.get(Flashcard, flashcard_id)
    if card is None:
        raise HTTPException(404, "Flashcard not found")
    return DeleteResult(undo_token=delete_with_undo(db, [card]))
