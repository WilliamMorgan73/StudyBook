from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.crud.attachments import store_upload
from app.crud.revision_plans import submodule_weakness
from app.crud.submodule_links import resolve_wikilink
from app.models.attachment import Attachment
from app.models.flashcard import Flashcard
from app.models.module import Module
from app.models.submodule import Submodule
from app.schemas.attachment import AttachmentRead
from app.schemas.submodule import (
    SubmoduleCreate,
    SubmoduleDetail,
    SubmoduleIndexEntry,
    SubmoduleLinkTarget,
    SubmoduleUpdate,
    WeakTopic,
)
from app.schemas.undo import DeleteResult
from app.services.undo import delete_with_undo

router = APIRouter(prefix="/submodules", tags=["submodules"])


@router.get("", response_model=list[SubmoduleIndexEntry])
def list_submodules(search: str | None = None, db: Session = Depends(get_db)) -> list[SubmoduleIndexEntry]:
    """Lightweight cross-module listing (no content_markdown/attachments) for the wikilink picker."""
    query = select(Submodule.id, Submodule.title, Submodule.module_id, Module.name.label("module_name")).join(Module)
    if search:
        query = query.where(Submodule.title.ilike(f"%{search}%"))
    rows = db.execute(query.order_by(Submodule.title)).all()
    return [
        SubmoduleIndexEntry(id=r.id, title=r.title, module_id=r.module_id, module_name=r.module_name) for r in rows
    ]


@router.get("/weakest", response_model=list[WeakTopic])
def list_weakest_submodules(
    limit: int = Query(5, ge=1, le=50),
    module_id: int | None = None,
    submodule_ids: list[int] | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[WeakTopic]:
    """Topics with the worst weakness scores (the revision planner's), weakest first, optionally only
    among `submodule_ids` (repeated: an assignment's covered topics). Topics with no Flashcards are
    left out: there's nothing to score them on."""
    query = (
        select(
            Submodule.id, Submodule.title, Submodule.module_id, Module.name.label("module_name"), func.count(Flashcard.id).label("cards")
        )
        .select_from(Submodule)
        .join(Module, Module.id == Submodule.module_id)
        .join(Flashcard, Flashcard.submodule_id == Submodule.id)
        .group_by(Submodule.id, Module.name)
    )
    if module_id is not None:
        query = query.where(Submodule.module_id == module_id)
    if submodule_ids is not None:
        query = query.where(Submodule.id.in_(submodule_ids))
    rows = db.execute(query).all()
    weakness = submodule_weakness(db, [r.id for r in rows])
    topics = [
        WeakTopic(
            id=r.id,
            title=r.title,
            module_id=r.module_id,
            module_name=r.module_name,
            weakness=weakness[r.id],
            card_count=r.cards,
        )
        for r in rows
    ]
    topics.sort(key=lambda t: (-t.weakness, t.title))
    return topics[:limit]


@router.get("/resolve", response_model=SubmoduleLinkTarget)
def resolve_submodule_link(title: str, module_id: int, db: Session = Depends(get_db)) -> SubmoduleLinkTarget:
    target = resolve_wikilink(db, title, module_id)
    if target is None:
        raise HTTPException(404, "No submodule matches that wikilink")
    return SubmoduleLinkTarget(id=target.id, module_id=target.module_id)


@router.post("", response_model=SubmoduleDetail, status_code=201)
def create_submodule(payload: SubmoduleCreate, db: Session = Depends(get_db)) -> SubmoduleDetail:
    submodule = Submodule(**payload.model_dump())
    db.add(submodule)
    db.commit()
    db.refresh(submodule)
    return SubmoduleDetail.from_submodule(submodule)


@router.get("/{submodule_id}", response_model=SubmoduleDetail)
def get_submodule(submodule_id: int, db: Session = Depends(get_db)) -> SubmoduleDetail:
    """The Submodule page's payload: includes the AI summary and whether it's stale."""
    submodule = db.get(Submodule, submodule_id)
    if submodule is None:
        raise HTTPException(404, "Submodule not found")
    return SubmoduleDetail.from_submodule(submodule)


@router.patch("/{submodule_id}", response_model=SubmoduleDetail)
def update_submodule(submodule_id: int, payload: SubmoduleUpdate, db: Session = Depends(get_db)) -> SubmoduleDetail:
    submodule = db.get(Submodule, submodule_id)
    if submodule is None:
        raise HTTPException(404, "Submodule not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(submodule, field, value)
    db.commit()
    db.refresh(submodule)
    return SubmoduleDetail.from_submodule(submodule)


@router.delete("/{submodule_id}", response_model=DeleteResult)
def delete_submodule(submodule_id: int, db: Session = Depends(get_db)) -> DeleteResult:
    submodule = db.get(Submodule, submodule_id)
    if submodule is None:
        raise HTTPException(404, "Submodule not found")
    return DeleteResult(undo_token=delete_with_undo(db, [submodule]))


@router.post("/{submodule_id}/attachments", response_model=AttachmentRead, status_code=201)
def upload_attachment(submodule_id: int, file: UploadFile, db: Session = Depends(get_db)) -> Attachment:
    submodule = db.get(Submodule, submodule_id)
    if submodule is None:
        raise HTTPException(404, "Submodule not found")

    kind, filename, file_path = store_upload(file, f"submodules/{submodule_id}")
    attachment = Attachment(submodule_id=submodule_id, kind=kind, filename=filename, file_path=file_path)
    db.add(attachment)
    db.commit()
    db.refresh(attachment)
    return attachment
