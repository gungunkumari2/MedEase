from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, StringConstraints
from sqlmodel import Session

from app.checkin import service
from app.core.db import get_session
from app.core.models import Feeling

router = APIRouter(prefix="/checkins", tags=["checkins"])


class CheckInIn(BaseModel):
    feeling: Feeling
    sweet_tea: int | None = Field(default=None, ge=0, le=20)
    walk_minutes: int | None = Field(default=None, ge=0, le=600)
    symptoms: list[str] = Field(default=[], max_length=20)
    bp_high: int | None = Field(default=None, ge=50, le=300)
    bp_low: int | None = Field(default=None, ge=20, le=200)
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] = ""


@router.get("")
def overview(session: Session = Depends(get_session)) -> dict:
    return service.overview(session)


@router.put("/{day}")
def save(day: date, body: CheckInIn, session: Session = Depends(get_session)) -> dict:
    return service.save(session, day, body.model_dump())


@router.delete("/{day}")
def delete(day: date, session: Session = Depends(get_session)) -> dict:
    return service.delete(session, day)
