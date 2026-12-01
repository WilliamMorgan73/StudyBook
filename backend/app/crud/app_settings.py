from sqlalchemy import exists, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.app_settings import AppSettings
from app.models.module import Module
from app.models.year import DEFAULT_YEAR_NAME, Year


def get_or_create_settings(db: Session) -> AppSettings:
    """The single AppSettings row (id=1), created with defaults on first access.

    A database that already has modules is an existing install, not a first run, so its new row
    starts with setup already completed. On a new install the frontend asks for settings several times
    at once, so every request but one loses the race to create the row; those read the winner's row.
    """
    settings = db.get(AppSettings, 1)
    if settings is None:
        has_modules = db.scalar(select(exists().where(Module.id.isnot(None))))
        # A new install's first year is created with the row (`current_year_id` must point at one).
        # There's no relationship between the two, so flush the year first to keep the foreign key happy.
        try:
            if db.get(Year, 1) is None:
                db.add(Year(id=1, name=DEFAULT_YEAR_NAME, position=0))
                db.flush()
            settings = AppSettings(id=1, current_year_id=1, setup_completed=bool(has_modules))
            db.add(settings)
            db.commit()
        except IntegrityError:
            db.rollback()
            return db.get(AppSettings, 1)
        db.refresh(settings)
    return settings
