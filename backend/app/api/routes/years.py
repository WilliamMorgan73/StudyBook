"""Years (#101). The rules live here, not in DB constraints: weightings sum to at most 100%, and a year
can't be deleted while it holds modules or when it's the last one."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.crud.years import year_reads
from app.models.module import Module
from app.models.year import Year
from app.schemas.undo import DeleteResult
from app.schemas.year import YearCreate, YearOrder, YearRead, YearUpdate
from app.services.undo import delete_with_undo

router = APIRouter(prefix="/years", tags=["years"])


def _read(db: Session, year_id: int) -> YearRead:
    return next(y for y in year_reads(db) if y.id == year_id)


def _get(db: Session, year_id: int) -> Year:
    year = db.get(Year, year_id)
    if year is None:
        raise HTTPException(404, "Year not found")
    return year


def _check_total_weighting(
    db: Session, new_weighting: float | None, exclude_year_id: int | None = None
) -> None:
    if new_weighting is None:
        return
    stmt = select(func.coalesce(func.sum(Year.weighting), 0))
    if exclude_year_id is not None:
        stmt = stmt.where(Year.id != exclude_year_id)
    others = float(db.scalar(stmt) or 0)
    if others + new_weighting > 100:
        raise HTTPException(
            400,
            f"Year weightings would total {others + new_weighting:g}%, over 100% "
            f"(the other years already total {others:g}%)",
        )


@router.get("", response_model=list[YearRead])
def list_years(db: Session = Depends(get_db)) -> list[YearRead]:
    return year_reads(db)


@router.post("", response_model=YearRead, status_code=201)
def create_year(payload: YearCreate, db: Session = Depends(get_db)) -> YearRead:
    _check_total_weighting(db, payload.weighting)
    last = db.scalar(select(func.max(Year.position)))
    year = Year(**payload.model_dump(), position=0 if last is None else last + 1)
    db.add(year)
    db.commit()
    return _read(db, year.id)


@router.put("/order", response_model=list[YearRead])
def reorder_years(payload: YearOrder, db: Session = Depends(get_db)) -> list[YearRead]:
    years = {year.id: year for year in db.scalars(select(Year))}
    if sorted(payload.ids) != sorted(years):
        raise HTTPException(422, "The order must list every year exactly once")
    for position, year_id in enumerate(payload.ids):
        years[year_id].position = position
    db.commit()
    return year_reads(db)


@router.patch("/{year_id}", response_model=YearRead)
def update_year(
    year_id: int, payload: YearUpdate, db: Session = Depends(get_db)
) -> YearRead:
    year = _get(db, year_id)
    changes = payload.model_dump(exclude_unset=True)
    if changes.get("name", "") is None:  # not nullable: null means "leave it"
        del changes["name"]
    if "weighting" in changes:
        _check_total_weighting(db, changes["weighting"], exclude_year_id=year_id)
    for field, value in changes.items():
        setattr(year, field, value)
    db.commit()
    return _read(db, year_id)


@router.delete("/{year_id}", response_model=DeleteResult)
def delete_year(year_id: int, db: Session = Depends(get_db)) -> DeleteResult:
    """Deleting the current year leaves `current_year_id` null (SET NULL), so the first year becomes
    current; the undo puts it back."""
    year = _get(db, year_id)
    module_count = (
        db.scalar(select(func.count(Module.id)).where(Module.year_id == year_id)) or 0
    )
    if module_count:
        noun = "module" if module_count == 1 else "modules"
        raise HTTPException(409, f"Move or delete its {module_count} {noun} first")
    if db.scalar(select(func.count(Year.id))) == 1:
        raise HTTPException(409, "You need at least one year")
    return DeleteResult(undo_token=delete_with_undo(db, [year]))
