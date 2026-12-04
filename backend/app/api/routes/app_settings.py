from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.crud.app_settings import get_or_create_settings
from app.models.year import Year
from app.schemas.app_settings import AppSettingsRead, AppSettingsUpdate

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=AppSettingsRead)
def get_settings(db: Session = Depends(get_db)) -> AppSettingsRead:
    return AppSettingsRead.from_row(get_or_create_settings(db))


@router.patch("", response_model=AppSettingsRead)
def update_settings(payload: AppSettingsUpdate, db: Session = Depends(get_db)) -> AppSettingsRead:
    settings = get_or_create_settings(db)
    changes = payload.model_dump(exclude_unset=True)
    not_nullable = (
        "current_year_id",
        "ai_model",
        "dashboard_scroll",
        "default_module_scroll",
        "setup_completed",
        "auto_backup_enabled",
        "auto_backup_interval_days",
        "auto_backup_keep",
        "check_for_updates",
    )
    for field in not_nullable:  # not nullable: null means "leave it"
        if changes.get(field, "") is None:
            del changes[field]
    if "current_year_id" in changes and db.get(Year, changes["current_year_id"]) is None:
        raise HTTPException(422, "That year doesn't exist")
    for field, value in changes.items():
        setattr(settings, field, value)
    db.commit()
    db.refresh(settings)
    return AppSettingsRead.from_row(settings)
