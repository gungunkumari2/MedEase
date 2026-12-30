from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import JSON
from sqlmodel import Field, SQLModel


class Action(StrEnum):
    STARTED = "started"
    CHANGED = "changed"
    CONTINUED = "continued"
    STOPPED = "stopped"
    COURSE = "course"  # a short course with an end
    REPORTED = "reported"  # said by the patient, not a prescriber


class Category(StrEnum):
    ILLNESS = "illness"
    ALLERGY = "allergy"
    MEDICINE = "medicine"  # a strip she has at home
    FAMILY = "family"
    SYMPTOM = "symptom"
    HABIT = "habit"


class Document(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    title: str
    place: str = ""
    date: date
    filename: str
    sha256: str = Field(unique=True)
    added_by_maya: bool = False
    explanation: str | None = None

    @property
    def origin(self) -> str:
        """Said beside every fact: from her documents, or from a paper she added."""
        return "added" if self.added_by_maya else "document"


class Section(SQLModel, table=True):
    """A searchable passage: part of a document, or one of Maya's entries."""

    id: int | None = Field(default=None, primary_key=True)
    document_id: int | None = Field(
        default=None, foreign_key="document.id", index=True, ondelete="CASCADE"
    )
    history_id: int | None = Field(
        default=None, foreign_key="historyentry.id", index=True, ondelete="CASCADE"
    )
    heading: str
    text: str
    embedding: bytes | None = None
    embedded_by: str = ""  # vectors from different models cannot be compared


class FactBase(SQLModel):
    """A fact always keeps the exact words it came from."""

    document_id: int = Field(foreign_key="document.id", index=True, ondelete="CASCADE")
    quote: str
    confirmed: bool = False


class MedicineEvent(FactBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    medicine: str
    action: Action
    date: date
    dose_mg: float | None = None
    how_often: str = ""
    timing: str = ""
    days: int | None = None


class TestResult(FactBase, table=True):
    __test__ = False  # not a pytest class
    id: int | None = Field(default=None, primary_key=True)
    test: str
    date: date
    value: str
    unit: str = ""


class Appointment(FactBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    date: date


class HistoryEntry(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    category: Category = Field(index=True)
    title: str
    details: str = ""
    strength_mg: float | None = None
    updated_at: datetime


class VisitQuestion(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    text: str
    asked: bool = False


class Feeling(StrEnum):
    GOOD = "good"
    OKAY = "okay"
    UNWELL = "unwell"


class CheckIn(SQLModel, table=True):
    """How she says one day was. Always her words, never a fact from a paper."""

    day: date = Field(primary_key=True)
    feeling: Feeling
    sweet_tea: int | None = None
    walk_minutes: int | None = None
    symptoms: list[str] = Field(default_factory=list, sa_type=JSON)
    bp_high: int | None = None
    bp_low: int | None = None
    note: str = ""
