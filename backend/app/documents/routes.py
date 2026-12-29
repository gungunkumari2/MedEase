from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, Form, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlmodel import Session, select

from app.core.config import MAX_UPLOAD_BYTES
from app.core.db import get_session
from app.core.errors import PortalError
from app.core.models import Document
from app.documents import service
from app.documents.picture import draw

router = APIRouter(prefix="/documents", tags=["documents"])


class Decision(BaseModel):
    kind: Literal["medicine", "result", "appointment"]
    fact_id: int
    accept: bool


def _get(document_id: int, session: Session = Depends(get_session)) -> Document:
    document = session.get(Document, document_id)
    if document is None:
        raise PortalError("NOT_FOUND", "This document no longer exists.", 404)
    return document


@router.get("")
def documents(session: Session = Depends(get_session)) -> list[Document]:
    return session.exec(select(Document).order_by(Document.date.desc(), Document.id)).all()


@router.post("", status_code=201)
def upload(
    file: UploadFile,
    paper_date: date | None = Form(default=None),
    name_ok: bool = Form(default=False),
    session: Session = Depends(get_session),
) -> Document:
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    return service.upload(session, content, paper_date, name_ok)


@router.get("/{document_id}")
def document(document: Document = Depends(_get), session: Session = Depends(get_session)) -> dict:
    return {
        **document.model_dump(exclude={"explanation"}),
        "sections": [
            {"heading": s.heading, "text": s.text, **draw(s.heading, s.text)}
            for s in service.sections_of(session, document.id)
        ],
        "suggestions": service.suggestions(session, document.id),
    }


@router.get("/{document_id}/pdf")
def pdf(document: Document = Depends(_get)) -> FileResponse:
    return FileResponse(service.pdf_path(document), media_type="application/pdf")


@router.post("/{document_id}/explain")
def explain(
    document: Document = Depends(_get), session: Session = Depends(get_session)
) -> list[dict]:
    return service.explain(session, document)


@router.post("/{document_id}/suggest")
def suggest(
    document: Document = Depends(_get), session: Session = Depends(get_session)
) -> list[dict]:
    service.suggest_facts(session, document)
    return service.suggestions(session, document.id)


@router.post("/{document_id}/decide")
def decide(
    body: Decision,
    document: Document = Depends(_get),
    session: Session = Depends(get_session),
) -> list[dict]:
    service.decide(session, document.id, body.kind, body.fact_id, body.accept)
    return service.suggestions(session, document.id)


@router.delete("/{document_id}", status_code=204)
def delete(document: Document = Depends(_get), session: Session = Depends(get_session)) -> None:
    service.delete(session, document)
