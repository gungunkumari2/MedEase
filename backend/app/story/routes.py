from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.core.db import get_session
from app.story import service

router = APIRouter(prefix="/story", tags=["story"])


@router.get("/letter")
def letter(session: Session = Depends(get_session)) -> list[dict]:
    return service.letter(session)
