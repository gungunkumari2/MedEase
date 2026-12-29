from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.core.db import get_session
from app.profile import service

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("")
def card(session: Session = Depends(get_session)) -> dict:
    return service.card(session)
