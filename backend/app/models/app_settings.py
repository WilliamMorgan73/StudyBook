from sqlalchemy import JSON, ForeignKey, String, Text
from sqlalchemy import false as sa_false
from sqlalchemy import true as sa_true
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.services.ai_models import DEFAULT_AI_MODEL


class AppSettings(Base):
    """Single-row table (id is always 1) for app-wide settings. Single-user app, no auth."""

    __tablename__ = "app_settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    # The year the app shows (#101). Null after that year is deleted; `crud/years.py::current_year`
    # then falls back to the first year.
    current_year_id: Mapped[int | None] = mapped_column(ForeignKey("years.id", ondelete="SET NULL"))
    theme_mode: Mapped[str] = mapped_column(String(10), default="system")
    skin: Mapped[str] = mapped_column(String(20), default="default")
    table_alignment: Mapped[str] = mapped_column(String(10), default="left")
    note_font_size: Mapped[int] = mapped_column(default=15)
    # CodeMirror keymap-string format (e.g. "Mod-b", "Mod-Shift-k") — see
    # frontend/src/components/MarkdownEditor.tsx's formattingKeymap.
    keybind_bold: Mapped[str] = mapped_column(String(20), default="Mod-b")
    keybind_italic: Mapped[str] = mapped_column(String(20), default="Mod-i")
    keybind_code: Mapped[str] = mapped_column(String(20), default="Mod-e")
    keybind_wikilink: Mapped[str] = mapped_column(String(20), default="Mod-Shift-k")
    # Write-only over the API: never serialised back, only reported as `has_anthropic_api_key` /
    # `has_gemini_api_key`. Stored in plain text; this is a local single-user database.
    anthropic_api_key: Mapped[str | None] = mapped_column(Text)
    gemini_api_key: Mapped[str | None] = mapped_column(Text)
    # Also decides the provider (`services/ai_models.py::provider_of`).
    ai_model: Mapped[str] = mapped_column(String(64), default=DEFAULT_AI_MODEL)
    # Overview widget placement: a list of {i, x, y, w, h} grid items (react-grid-layout shape).
    # Null means the frontend's default layout. Widget ids are owned by the frontend
    # (frontend/src/lib/dashboardLayout.ts), so they aren't validated here.
    dashboard_layout: Mapped[list | None] = mapped_column(JSON)
    # Starting layout for module pages that haven't been customised (`modules.dashboard_layout` is
    # null). Null means the frontend's built-in module layout (frontend/src/lib/moduleLayout.ts).
    default_module_layout: Mapped[list | None] = mapped_column(JSON)
    # Whether the Overview board grows downwards and scrolls instead of fitting the screen (#106).
    dashboard_scroll: Mapped[bool] = mapped_column(default=False, server_default=sa_false())
    # Same, for module pages that haven't set their own (`modules.dashboard_scroll` is null).
    default_module_scroll: Mapped[bool] = mapped_column(default=False, server_default=sa_false())
    # False until the first-run setup page is finished or skipped; the frontend redirects to it.
    setup_completed: Mapped[bool] = mapped_column(default=False, server_default=sa_false())
    # Scheduled backups to `settings.backup_dir` (`services/auto_backup.py`): on by default, daily, newest
    # 7 kept. The server defaults turn them on for existing installs too.
    auto_backup_enabled: Mapped[bool] = mapped_column(default=True, server_default=sa_true())
    auto_backup_interval_days: Mapped[int] = mapped_column(default=1, server_default="1")
    auto_backup_keep: Mapped[int] = mapped_column(default=7, server_default="7")
    # The desktop app checks GitHub for a newer release at launch and daily (#117); off stops it checking.
    check_for_updates: Mapped[bool] = mapped_column(default=True, server_default=sa_true())
