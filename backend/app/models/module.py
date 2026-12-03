from datetime import datetime

from sqlalchemy import JSON, ForeignKey, String, Text, func
from sqlalchemy import false as sa_false
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Module(Base):
    __tablename__ = "modules"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    code: Mapped[str | None] = mapped_column(String(50))
    color: Mapped[str] = mapped_column(String(20), default="#6366f1")
    term: Mapped[str | None] = mapped_column(String(50))
    credits: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    # The module page's widget layout; null means the frontend default.
    dashboard_layout: Mapped[list | None] = mapped_column(JSON)
    # Whether the module page's board grows downwards and scrolls; null follows
    # `app_settings.default_module_scroll`.
    dashboard_scroll: Mapped[bool | None]
    # The module page's notepad.
    notes: Mapped[str | None] = mapped_column(Text)
    # The module page banner's stats and look; null means the frontend default.
    banner: Mapped[dict | None] = mapped_column(JSON)
    # When the module was marked completed (local time); null while it's open.
    completed_at: Mapped[datetime | None]
    # Always set through the API (new modules default to the current year). Nullable in the schema only
    # because SQLite can't add a NOT NULL foreign key column without rebuilding `modules`, and a rebuild
    # with foreign keys on would cascade-delete everything that belongs to a module.
    year_id: Mapped[int | None] = mapped_column(ForeignKey("years.id"))

    # Its cards stay out of the cross-module due lists and counts (#146), but can still be studied from the
    # module itself. Scheduling isn't touched, so resuming makes anything overdue due straight away.
    flashcards_paused: Mapped[bool] = mapped_column(default=False, server_default=sa_false())

    year: Mapped["Year | None"] = relationship(back_populates="modules")  # noqa: F821

    lectures: Mapped[list["Lecture"]] = relationship(back_populates="module", cascade="all, delete-orphan")  # noqa: F821
    assignments: Mapped[list["Assignment"]] = relationship(back_populates="module", cascade="all, delete-orphan")  # noqa: F821
    submodules: Mapped[list["Submodule"]] = relationship(back_populates="module", cascade="all, delete-orphan")  # noqa: F821
    flashcards: Mapped[list["Flashcard"]] = relationship(back_populates="module", cascade="all, delete-orphan")  # noqa: F821


class ModuleLink(Base):
    """Undirected 'related module' relationship, stored as a single directed row per pair."""

    __tablename__ = "module_links"

    id: Mapped[int] = mapped_column(primary_key=True)
    module_id: Mapped[int] = mapped_column(ForeignKey("modules.id", ondelete="CASCADE"))
    related_module_id: Mapped[int] = mapped_column(ForeignKey("modules.id", ondelete="CASCADE"))

    module: Mapped["Module"] = relationship(foreign_keys=[module_id])
    related_module: Mapped["Module"] = relationship(foreign_keys=[related_module_id])
