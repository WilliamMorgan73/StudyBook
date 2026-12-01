"""Years (#101): which one is current, and per-year totals."""

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.app_settings import AppSettings
from app.models.module import Module
from app.models.year import DEFAULT_YEAR_NAME, Year
from app.schemas.year import YearRead


def first_year(db: Session) -> Year | None:
    return db.scalars(select(Year).order_by(Year.position, Year.id).limit(1)).first()


def create_default_year(db: Session) -> Year:
    """The first year of a database that has none. It always gets id 1, so when several requests race to
    create it, the losers' inserts fail and they read the winner's row instead."""
    year = Year(id=1, name=DEFAULT_YEAR_NAME, position=0)
    db.add(year)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        return db.get(Year, 1)
    db.refresh(year)
    return year


def current_year(db: Session, settings: AppSettings) -> Year:
    """The year the app shows: `settings.current_year_id`, else (that year was deleted) the first year by
    position. Creates "Year 1" when there are no years at all."""
    if settings.current_year_id is not None:
        year = db.get(Year, settings.current_year_id)
        if year is not None:
            return year
    return first_year(db) or create_default_year(db)


def year_reads(db: Session) -> list[YearRead]:
    """Every year in order, with its module count and the credits its modules add up to."""
    stmt = select(Module.year_id, func.count(Module.id), func.coalesce(func.sum(Module.credits), 0)).group_by(
        Module.year_id
    )
    totals = {year_id: (count, int(credits)) for year_id, count, credits in db.execute(stmt)}
    years = db.scalars(select(Year).order_by(Year.position, Year.id)).all()
    reads = []
    for year in years:
        count, credits = totals.get(year.id, (0, 0))
        reads.append(YearRead.model_validate(year).model_copy(update={"module_count": count, "credits_used": credits}))
    return reads
