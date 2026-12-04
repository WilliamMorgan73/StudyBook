"""Build `tests/fixtures/v0.1.0/`: a data folder as StudyBook v0.1.0 left it, for the upgrade test in
`tests/test_migrate.py`.

It must run against v0.1.0's own code, since that's what built every real 0.1.0 database (`ensure_schema`
on an empty file: `create_all` from the models, stamped at that release's head):

    git worktree add --detach /tmp/studybook-v010 v0.1.0
    cd /tmp/studybook-v010/backend && uv sync
    PYTHONPATH=. DATA_DIR=<repo>/backend/tests/fixtures/v0.1.0 uv run python <repo>/backend/scripts/make_v010_fixture.py
    git worktree remove /tmp/studybook-v010

Rows go in through v0.1.0's ORM models, one or more of every kind a student would have.
"""

import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import engine
from app.core.migrate import ensure_schema
from app.models import (
    AppSettings,
    Assignment,
    AssignmentTodo,
    Attachment,
    CalendarFeed,
    CalendarFeedEvent,
    CalendarFeedLink,
    Flashcard,
    FlashcardReview,
    Lecture,
    Module,
    PersonalEvent,
    QuickNote,
    QuickTodo,
    RevisionSession,
    Submodule,
)
from app.models.enums import (
    AssignmentKind,
    AssignmentStatus,
    AttachmentKind,
    FlashcardSource,
)

T0 = datetime(2026, 10, 12, 9, 0)  # noqa: DTZ001  (the app stores naive UTC)


def main() -> None:
    data_dir = Path(settings.data_dir)
    if (data_dir / "studybook.db").exists():
        sys.exit(f"{data_dir / 'studybook.db'} already exists; delete the fixture folder first.")
    data_dir.mkdir(parents=True, exist_ok=True)
    ensure_schema(engine)

    with Session(engine) as db:
        db.add(AppSettings(id=1, max_credits=120, theme_mode="dark", setup_completed=True))
        db.add(QuickNote(id=1, content="Buy a new notebook"))
        db.add(QuickTodo(id=1, text="Email tutor", done=False))

        algebra = Module(id=1, name="Linear Algebra", code="MATH101", color="#3b82f6", credits=20, notes="Office hours Tue")
        physics = Module(id=2, name="Mechanics", code="PHYS102", color="#ef4444", credits=15)
        db.add_all([algebra, physics])
        db.flush()

        vectors = Submodule(
            id=1,
            module_id=1,
            title="Vectors",
            content_markdown="# Vectors\n\nSee [[Matrices]]. ==key idea== and $a \\cdot b$.\n\n![[slides.pdf]]",
        )
        matrices = Submodule(id=2, module_id=1, title="Matrices", content_markdown="Row reduction.")
        db.add_all([vectors, matrices])
        db.flush()

        coursework = Assignment(
            id=1,
            module_id=1,
            title="Problem sheet 1",
            status=AssignmentStatus.graded,
            weight_percent=30,
            grade_earned=72,
            grade_max=100,
            notes_markdown="Q3 was hard.",
            kind=AssignmentKind.coursework,
            due_at=T0 + timedelta(days=7),
        )
        exam = Assignment(
            id=2,
            module_id=1,
            title="Final exam",
            status=AssignmentStatus.not_started,
            weight_percent=70,
            notes_markdown="",
            kind=AssignmentKind.exam,
            due_at=T0 + timedelta(days=60),
            duration_minutes=120,
            location="Main hall",
        )
        db.add_all([coursework, exam])
        db.flush()
        exam.covered_submodules = [vectors, matrices]
        session = RevisionSession(id=1, assignment_id=2, starts_at=T0 + timedelta(days=50), duration_minutes=60)
        session.submodules = [vectors]
        db.add(session)
        db.add(AssignmentTodo(id=1, assignment_id=1, text="Check Q3", done=True))

        uploads = Path(settings.upload_dir) / "submodules" / "1"
        uploads.mkdir(parents=True, exist_ok=True)
        (uploads / "slides.pdf").write_bytes(b"%PDF-1.4\n% StudyBook v0.1.0 fixture\n")
        db.add(
            Attachment(
                id=1,
                submodule_id=1,
                kind=AttachmentKind.pdf,
                filename="slides.pdf",
                file_path="submodules/1/slides.pdf",
                extracted_markdown="Slide 1: vectors",
            )
        )

        card = Flashcard(
            id=1,
            module_id=1,
            submodule_id=1,
            front="What is a dot product?",
            back="$a \\cdot b = |a||b|\\cos\\theta$",
            source=FlashcardSource.manual,
            ease_factor=2.6,
            interval_days=6,
            repetitions=2,
            due_at=T0 + timedelta(days=6),
            last_reviewed_at=T0,
        )
        db.add_all([card, Flashcard(id=2, module_id=2, front="F = ?", back="ma", source=FlashcardSource.ai, due_at=T0)])
        db.flush()
        db.add(FlashcardReview(id=1, flashcard_id=1, quality=4, reviewed_at=T0))

        feed = CalendarFeed(id=1, name="Timetable", source_text="BEGIN:VCALENDAR\nEND:VCALENDAR\n", color="#22c55e")
        db.add(feed)
        db.flush()
        db.add(CalendarFeedEvent(id=1, feed_id=1, title="MATH101 Lecture", starts_at=T0, ends_at=T0 + timedelta(hours=1)))
        db.add(CalendarFeedLink(id=1, feed_id=1, title="MATH101 Lecture", module_id=1))
        lecture = Lecture(id=1, module_id=1, title="Lecture 1", scheduled_at=T0, duration_minutes=60, feed_id=1)
        lecture.submodules = [vectors]
        db.add(lecture)
        db.add(
            PersonalEvent(
                id=1, title="Gym", weekdays=[0, 2], start_time=time(18), end_time=time(19), valid_from=date(2026, 10, 1)
            )
        )
        db.commit()
    print(f"Wrote {data_dir}")


if __name__ == "__main__":
    main()
