from collections.abc import Iterator

from sqlalchemy import event
from sqlmodel import Session, SQLModel, create_engine

from app.core import models  # noqa: F401  (registers the tables)
from app.core.config import DATA_DIR

DATA_DIR.mkdir(parents=True, exist_ok=True)
engine = create_engine(
    f"sqlite:///{DATA_DIR / 'portal.db'}", connect_args={"check_same_thread": False}
)


@event.listens_for(engine, "connect")
def _enable_foreign_keys(connection, _record):
    connection.execute("PRAGMA foreign_keys=ON")


# Triggers keep the keyword index in step with `section`, including cascades.
SEARCH_INDEX = """
CREATE VIRTUAL TABLE IF NOT EXISTS section_fts
  USING fts5(heading, text, content='section', content_rowid='id', tokenize='porter');
CREATE TRIGGER IF NOT EXISTS section_added AFTER INSERT ON section BEGIN
  INSERT INTO section_fts(rowid, heading, text)
  VALUES (new.id, new.heading, new.text);
END;
CREATE TRIGGER IF NOT EXISTS section_removed AFTER DELETE ON section BEGIN
  INSERT INTO section_fts(section_fts, rowid, heading, text)
  VALUES ('delete', old.id, old.heading, old.text);
END;
"""


def create_tables() -> None:
    SQLModel.metadata.create_all(engine)
    connection = engine.raw_connection()
    try:
        connection.executescript(SEARCH_INDEX)
        connection.commit()
    finally:
        connection.close()


def get_session() -> Iterator[Session]:
    with Session(engine) as session:
        yield session
