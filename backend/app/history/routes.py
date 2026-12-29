from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, StringConstraints
from sqlmodel import Session

from app.core.db import get_session
from app.core.models import Category, HistoryEntry
from app.history import service

router = APIRouter(prefix="/history", tags=["history"])


class EntryIn(BaseModel):
    category: Category
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    details: str = Field(default="", max_length=1000)
    strength_mg: float | None = Field(default=None, gt=0, le=5000)


@router.get("")
def entries(session: Session = Depends(get_session)) -> list[HistoryEntry]:
    return service.list_entries(session)


@router.get("/differences")
def differences(session: Session = Depends(get_session)) -> list[dict]:
    return service.differences(session)


@router.post("", status_code=201)
def add(body: EntryIn, session: Session = Depends(get_session)) -> HistoryEntry:
    return service.save(session, body.model_dump())


@router.put("/{entry_id}")
def update(entry_id: int, body: EntryIn, session: Session = Depends(get_session)) -> HistoryEntry:
    return service.save(session, body.model_dump(), entry_id)


@router.delete("/{entry_id}", status_code=204)
def delete(entry_id: int, session: Session = Depends(get_session)) -> None:
    service.delete(session, entry_id)
