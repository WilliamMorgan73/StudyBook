from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Everything the app stores lives here: the SQLite database, uploaded files and backups. `.` (the
    # backend folder) in development; the desktop app passes the OS's per-user data folder.
    data_dir: Path = Path(".")
    # Each of these defaults to its place inside `data_dir` (filled in below) unless set explicitly.
    database_url: str = ""
    upload_dir: str = ""
    # Automatic backups, and the copies a restore or schema upgrade saves of the data it replaces.
    backup_dir: str = ""
    # What a delete removed, kept for a couple of minutes so it can be undone (app/services/undo.py).
    undo_dir: str = ""
    cors_origins: list[str] = ["http://localhost:5173"]
    # Fallback Anthropic key (env var ANTHROPIC_API_KEY or .env), used when the key saved in
    # AppSettings is empty. The saved key wins.
    anthropic_api_key: str | None = None
    # Same for Gemini (env var GEMINI_API_KEY).
    gemini_api_key: str | None = None
    # The desktop app's version (env var APP_VERSION, set by `src-tauri/src/backend.rs`); None in development.
    # Written into backups' manifests so a pre-upgrade backup can say which update it came before.
    app_version: str | None = None

    @model_validator(mode="after")
    def _paths_inside_data_dir(self) -> "Settings":
        if not self.database_url:
            self.database_url = f"sqlite:///{self.data_dir / 'studybook.db'}"
        if not self.upload_dir:
            self.upload_dir = str(self.data_dir / "uploads")
        if not self.backup_dir:
            self.backup_dir = str(self.data_dir / "backups")
        if not self.undo_dir:
            self.undo_dir = str(self.data_dir / "undo")
        return self


settings = Settings()
