from datetime import datetime

from sqlalchemy import String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# What the first year is called on a new install, an upgraded one, and a restored pre-years backup.
DEFAULT_YEAR_NAME = "Year 1"


class Year(Base):
    """A year of study ("Year 1", "Placement", "Final year"). Every Module belongs to one (#101).

    `weighting` is the year's share of the degree in percent; null means it isn't weighted. The sum over
    all years is capped at 100 in `api/routes/years.py`, not here. `credit_cap` replaces the old single
    `AppSettings.max_credits`; null means no limit.
    """

    __tablename__ = "years"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    position: Mapped[int] = mapped_column(default=0)
    weighting: Mapped[float | None]
    credit_cap: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    # No delete cascade: a year that still holds modules can't be deleted (the route refuses).
    modules: Mapped[list["Module"]] = relationship(back_populates="year")  # noqa: F821
