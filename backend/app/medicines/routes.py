from fastapi import APIRouter, Depends, UploadFile
from sqlmodel import Session

from app.core.config import MAX_UPLOAD_BYTES
from app.core.db import get_session
from app.core.errors import PortalError
from app.medicines import service
from app.medicines.photo import read_strip

router = APIRouter(prefix="/medicines", tags=["medicines"])


@router.get("")
def medicines(session: Session = Depends(get_session)) -> list[dict]:
    return service.list_medicines(session)


@router.get("/strips")
def strips(session: Session = Depends(get_session)) -> list[dict]:
    return service.list_strips(session)


@router.post("/photo")
def photo(file: UploadFile, session: Session = Depends(get_session)) -> dict:
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise PortalError("TOO_LARGE", "This picture is too big. The limit is 10 MB.", 413)
    return read_strip(content, list(service.load_states(session)))


@router.get("/papers")
def papers(session: Session = Depends(get_session)) -> list[dict]:
    return service.by_paper(session)
