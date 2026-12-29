from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.core.db import get_session
from app.results import service

router = APIRouter(prefix="/results", tags=["results"])


@router.get("")
def results(session: Session = Depends(get_session)) -> dict:
    return {
        "tests": service.results_over_time(session),
        "assessment": service.latest_assessment(session),
    }
