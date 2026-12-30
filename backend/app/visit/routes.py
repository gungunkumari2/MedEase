from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, StringConstraints
from sqlmodel import Session, select

from app.ask.facts import coming_visits
from app.core.config import today
from app.core.db import get_session
from app.core.errors import PortalError
from app.core.models import Section, VisitQuestion
from app.history.service import recorded_allergies
from app.medicines.service import source

router = APIRouter(prefix="/visit", tags=["visit"])


class QuestionIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=500)]


class AskedIn(BaseModel):
    asked: bool


def _get(session: Session, question_id: int) -> VisitQuestion:
    question = session.get(VisitQuestion, question_id)
    if question is None:
        raise PortalError("NOT_FOUND", "This question no longer exists.", 404)
    return question


@router.get("")
def visit(session: Session = Depends(get_session)) -> dict:
    visits = coming_visits(session)
    upcoming = visits[0] if visits else None
    prepare = []
    if upcoming:
        # Follow-up and advice from the same paper that set the visit.
        prepare = [
            {"heading": s.heading, "text": s.text}
            for s in session.exec(
                select(Section)
                .where(
                    Section.document_id == upcoming.document_id,
                    Section.heading.in_(("Advice given", "Follow-up")),
                )
                .order_by(Section.id.desc())
            )
        ]
    return {
        "today": today(),
        "date": upcoming.date if upcoming else None,
        "days_left": (upcoming.date - today()).days if upcoming else None,
        "source": source(session, upcoming) if upcoming else None,
        "later": [{"date": v.date, "source": source(session, v)} for v in visits[1:]],
        "prepare": prepare,
        "allergies": recorded_allergies(session),
        "questions": session.exec(select(VisitQuestion).order_by(VisitQuestion.id)).all(),
    }


@router.post("/questions", status_code=201)
def add(body: QuestionIn, session: Session = Depends(get_session)) -> VisitQuestion:
    same = session.exec(select(VisitQuestion).where(VisitQuestion.text == body.text)).first()
    if same:
        return same
    question = VisitQuestion(text=body.text)
    session.add(question)
    session.commit()
    session.refresh(question)
    return question


@router.patch("/questions/{question_id}")
def mark(question_id: int, body: AskedIn, session: Session = Depends(get_session)) -> VisitQuestion:
    question = _get(session, question_id)
    question.asked = body.asked
    session.add(question)
    session.commit()
    session.refresh(question)
    return question


@router.delete("/questions/{question_id}", status_code=204)
def delete(question_id: int, session: Session = Depends(get_session)) -> None:
    session.delete(_get(session, question_id))
    session.commit()
