from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel import Session

from app.ask import ollama, service
from app.ask.search import embed_missing
from app.core.db import get_session

router = APIRouter(prefix="/ask", tags=["ask"])


class Question(BaseModel):
    question: str = Field(min_length=2, max_length=500)
    previous: str = Field(default="", max_length=600)


@router.post("")
def ask(body: Question, session: Session = Depends(get_session)) -> dict:
    return service.answer(session, body.question, body.previous)


@router.post("/ready", status_code=204)
def ready(session: Session = Depends(get_session)) -> None:
    """Called when she opens the chat: the AI loads while she thinks of her question."""
    embed_missing(session)
    ollama.warm_up()
