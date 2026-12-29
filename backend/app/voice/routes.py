from typing import Annotated

from fastapi import APIRouter, Response
from pydantic import BaseModel, StringConstraints

from app.voice import service

router = APIRouter(prefix="/voice", tags=["voice"])


class Words(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=6000)]


@router.get("")
def ready() -> dict:
    return {"ready": service.voice() is not None}


@router.post("")
def speak(body: Words) -> Response:
    return Response(service.speak(body.text), media_type="audio/wav")
